/**
 * Auth Routes - Multi-provider authentication
 *
 * Supports: EMAIL, GOOGLE, WECHAT, ALIPAY
 * Modes: login, register, reset-password
 *
 * All responses structured for Header auth modal consumption.
 */

const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const { v4: uuidv4 } = require('uuid')
const { generateToken, authMiddleware } = require('../middleware/auth')
const { validateEmail, validatePassword, sanitizeInput } = require('../lib/validation')
const { users, resetTokens, registerCodes, phoneVerifyCodes } = require('../lib/db')
const { isMailConfigured, sendRegisterCodeEmail, REGISTER_CODE_EXPIRES_MINUTES } = require('../lib/mail')
const { generateCaptcha, verifyCaptcha } = require('../lib/captcha')
const { generateSmsCode, sendSmsCode, SMS_CODE_EXPIRES_MINUTES, SMS_CODE_RESEND_SECONDS } = require('../lib/sms')

const router = require('express').Router()

const VALID_PROVIDERS = ['EMAIL', 'GOOGLE', 'WECHAT', 'ALIPAY']
const REGISTER_CODE_LENGTH = 6
const REGISTER_CODE_RESEND_SECONDS = Number(process.env.REGISTER_CODE_RESEND_SECONDS || 60)
const REGISTER_CODE_MAX_ATTEMPTS = Number(process.env.REGISTER_CODE_MAX_ATTEMPTS || 5)

function authResponse(success, options = {}) {
  const { user, token, message, error, code, field, ...rest } = options
  return {
    success,
    ...(message && { message }),
    ...(error && { error }),
    ...(code && { code }),
    ...(field && { field }),
    ...(user && { user }),
    ...(token && { token }),
    ...rest
  }
}

function serializeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatar: user.avatar,
    language: user.language,
    role: user.role,
    providers: user.providers,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt
  }
}

function normalizeLanguage(language) {
  return language === 'EN' || language === 'en' ? 'EN' : 'ZH'
}

function generateRegisterCode() {
  // 使用 crypto 生成安全的随机验证码
  const max = 10 ** REGISTER_CODE_LENGTH
  const code = crypto.randomInt(0, max)
  return code.toString().padStart(REGISTER_CODE_LENGTH, '0')
}

function getFutureISOString(minutes) {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString()
}

function formatSecondsRemaining(dateString) {
  return Math.max(1, Math.ceil((new Date(dateString).getTime() - Date.now()) / 1000))
}

function validateRegisterPayload({ name, email, password, confirmPassword, phone }) {
  if (!name || !email || !password || !confirmPassword) {
    return {
      ok: false,
      status: 400,
      response: authResponse(false, {
        error: 'Missing required fields',
        code: 'MISSING_FIELDS',
        message: 'Name, email, password, and confirm password are required.',
        field: !name ? 'name' : !email ? 'email' : !password ? 'password' : 'confirmPassword'
      })
    }
  }

  if (!validateEmail(email)) {
    return {
      ok: false,
      status: 400,
      response: authResponse(false, {
        error: 'Invalid email format',
        code: 'INVALID_EMAIL',
        field: 'email'
      })
    }
  }

  if (!validatePassword(password)) {
    return {
      ok: false,
      status: 400,
      response: authResponse(false, {
        error: 'Password must be at least 6 characters',
        code: 'INVALID_PASSWORD',
        field: 'password'
      })
    }
  }

  if (password !== confirmPassword) {
    return {
      ok: false,
      status: 400,
      response: authResponse(false, {
        error: 'Passwords do not match',
        code: 'PASSWORD_MISMATCH',
        field: 'confirmPassword'
      })
    }
  }

  if (phone && String(phone).trim().length > 40) {
    return {
      ok: false,
      status: 400,
      response: authResponse(false, {
        error: 'Phone is too long',
        code: 'INVALID_PHONE',
        field: 'phone'
      })
    }
  }

  return { ok: true }
}

async function createEmailUserFromDraft(draft) {
  const user = users.create({
    id: uuidv4(),
    name: draft.name,
    email: draft.email,
    phone: draft.phone,
    passwordHash: draft.passwordHash,
    language: draft.language || 'ZH',
    role: 'CLIENT',
    providers: ['EMAIL'],
    providerIds: {},
    emailVerified: true,
    emailVerifiedAt: new Date().toISOString()
  })

  users.update(user.id, {
    lastLoginAt: new Date().toISOString(),
    lastLoginProvider: 'EMAIL'
  })

  return users.getById(user.id)
}

router.post('/send-register-code', async (req, res) => {
  // 只验证邮箱（两步注册第一步只需要邮箱）
  const cleanEmail = sanitizeInput(req.body.email).toLowerCase()
  const language = normalizeLanguage(req.body.language)

  if (!cleanEmail) {
    return res.status(400).json(authResponse(false, {
      error: 'Email is required',
      code: 'MISSING_EMAIL',
      field: 'email'
    }))
  }

  if (!validateEmail(cleanEmail)) {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid email format',
      code: 'INVALID_EMAIL',
      field: 'email'
    }))
  }

  if (users.getByEmail(cleanEmail)) {
    return res.status(409).json(authResponse(false, {
      error: 'Account already exists',
      code: 'ACCOUNT_EXISTS',
      message: 'This email is already registered. Please login instead.',
      field: 'email'
    }))
  }

  const existingDraft = registerCodes.getByEmail(cleanEmail)
  if (existingDraft?.sentAt) {
    const resendAt = new Date(existingDraft.sentAt).getTime() + REGISTER_CODE_RESEND_SECONDS * 1000
    if (Date.now() < resendAt) {
      return res.status(429).json(authResponse(false, {
        error: 'Please wait before requesting another code',
        code: 'REGISTER_CODE_RATE_LIMIT',
        field: 'verificationCode',
        retryAfterSeconds: Math.max(1, Math.ceil((resendAt - Date.now()) / 1000))
      }))
    }
  }

  const code = generateRegisterCode()

  // 只存储验证码，不存储密码等（等第二步提交）
  const draft = registerCodes.upsert(cleanEmail, {
    code,
    language,
    expiresAt: getFutureISOString(REGISTER_CODE_EXPIRES_MINUTES)
  })

  let mailSent = false
  let mailError = null

  try {
    if (isMailConfigured()) {
      await sendRegisterCodeEmail({
        to: cleanEmail,
        code,
        locale: language === 'EN' ? 'en' : 'zh-CN'
      })
      mailSent = true
    } else {
      throw new Error('MAIL_NOT_CONFIGURED')
    }
  } catch (err) {
    console.error('Send register code error:', err.message)
    mailError = err.message
    mailSent = false
  }

  const isDev = process.env.NODE_ENV === 'development'

  if (!mailSent && !isDev) {
    return res.status(500).json(authResponse(false, {
      error: 'Failed to send verification code',
      code: 'EMAIL_SEND_FAILED',
      message: 'We could not send the verification email just now. Please try again.'
    }))
  }

  return res.json(authResponse(true, {
    message: mailSent ? 'Verification code sent successfully' : 'Verification code generated (email delivery skipped in development)',
    code: 'REGISTER_CODE_SENT',
    expiresInMinutes: REGISTER_CODE_EXPIRES_MINUTES,
    resendAfterSeconds: REGISTER_CODE_RESEND_SECONDS,
    ...(isDev && { devCode: code }),
    ...(mailError && isDev && { mailError: mailError })
  }))
})

// 两步注册：第一步 - 验证邮箱验证码（只验证，不创建用户）
router.post('/verify-email-code', async (req, res) => {
  const email = req.body.email ? sanitizeInput(req.body.email).toLowerCase() : ''
  const verificationCode = req.body.verificationCode ? String(req.body.verificationCode).trim() : ''

  if (!email || !verificationCode) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing email or verification code',
      code: 'MISSING_FIELDS',
      field: !email ? 'email' : 'verificationCode'
    }))
  }

  const draft = registerCodes.getByEmail(email)
  if (!draft) {
    return res.status(404).json(authResponse(false, {
      error: 'Registration draft not found',
      code: 'REGISTER_DRAFT_NOT_FOUND',
      message: 'Please request a new verification code and try again.',
      field: 'email'
    }))
  }

  if (users.getByEmail(email)) {
    registerCodes.deleteByEmail(email)
    return res.status(409).json(authResponse(false, {
      error: 'Account already exists',
      code: 'ACCOUNT_EXISTS',
      message: 'This email is already registered. Please login instead.',
      field: 'email'
    }))
  }

  if (new Date(draft.expiresAt).getTime() < Date.now()) {
    registerCodes.deleteByEmail(email)
    return res.status(400).json(authResponse(false, {
      error: 'Verification code expired',
      code: 'REGISTER_CODE_EXPIRED',
      message: 'Your verification code has expired. Please request a new one.',
      field: 'verificationCode'
    }))
  }

  if ((draft.attempts || 0) >= REGISTER_CODE_MAX_ATTEMPTS) {
    registerCodes.deleteByEmail(email)
    return res.status(400).json(authResponse(false, {
      error: 'Too many failed attempts',
      code: 'REGISTER_CODE_TOO_MANY_ATTEMPTS',
      message: 'Too many failed attempts. Please request a new verification code.',
      field: 'verificationCode'
    }))
  }

  if (draft.code !== verificationCode) {
    registerCodes.incrementAttempts(email)
    return res.status(400).json(authResponse(false, {
      error: 'Incorrect verification code',
      code: 'INVALID_REGISTER_CODE',
      message: 'The verification code you entered is incorrect.',
      field: 'verificationCode'
    }))
  }

  // 验证成功，标记邮箱已验证，返回临时 token
  registerCodes.markVerified(email)
  
  // 生成临时 token（用于第二步提交）
  const tempToken = uuidv4() + '-pending-' + email
  
  return res.json(authResponse(true, {
    message: 'Email verified successfully',
    code: 'EMAIL_VERIFIED',
    tempToken,
    expiresInMinutes: REGISTER_CODE_EXPIRES_MINUTES
  }))
})

// 两步注册：第二步 - 完成注册（提交密码和基本信息）
router.post('/complete-registration', async (req, res) => {
  const tempToken = req.body.tempToken
  const password = req.body.password
  const confirmPassword = req.body.confirmPassword
  const name = req.body.name ? sanitizeInput(req.body.name) : ''
  const phone = req.body.phone ? sanitizeInput(req.body.phone) : null
  const language = normalizeLanguage(req.body.language)

  if (!tempToken) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing temporary token',
      code: 'MISSING_TEMP_TOKEN'
    }))
  }

  // 解析临时 token 获取邮箱
  const tokenParts = tempToken.split('-pending-')
  if (tokenParts.length !== 2) {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid temporary token',
      code: 'INVALID_TEMP_TOKEN'
    }))
  }
  const email = tokenParts[1]

  // 检查邮箱验证状态
  const draft = registerCodes.getByEmail(email)
  if (!draft || !draft.verified) {
    return res.status(400).json(authResponse(false, {
      error: 'Email not verified or session expired',
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email first.'
    }))
  }

  // 验证必填字段
  if (!name) {
    return res.status(400).json(authResponse(false, {
      error: 'Name is required',
      code: 'MISSING_NAME',
      field: 'name'
    }))
  }

  if (!password || !confirmPassword) {
    return res.status(400).json(authResponse(false, {
      error: 'Password is required',
      code: 'MISSING_PASSWORD',
      field: 'password'
    }))
  }

  if (!validatePassword(password)) {
    return res.status(400).json(authResponse(false, {
      error: 'Password must be at least 6 characters',
      code: 'INVALID_PASSWORD',
      field: 'password'
    }))
  }

  if (password !== confirmPassword) {
    return res.status(400).json(authResponse(false, {
      error: 'Passwords do not match',
      code: 'PASSWORD_MISMATCH',
      field: 'confirmPassword'
    }))
  }

  // 检查用户是否已存在
  if (users.getByEmail(email)) {
    registerCodes.deleteByEmail(email)
    return res.status(409).json(authResponse(false, {
      error: 'Account already exists',
      code: 'ACCOUNT_EXISTS',
      message: 'This email is already registered. Please login instead.'
    }))
  }

  try {
    const passwordHash = bcrypt.hashSync(password, 10)
    const user = users.create({
      name,
      email,
      passwordHash,
      phone,
      language,
      role: 'CLIENT',
      providers: ['EMAIL'],
      emailVerified: true
    })

    registerCodes.deleteByEmail(email)
    const token = generateToken(user)

    return res.status(201).json(authResponse(true, {
      message: 'Registration successful',
      user: serializeUser(user),
      token
    }))
  } catch (err) {
    console.error('Complete registration error:', err)
    return res.status(500).json(authResponse(false, {
      error: 'Registration failed',
      code: 'INTERNAL_ERROR'
    }))
  }
})

// 旧版一次性注册接口（保留兼容）
router.post('/verify-register-code', async (req, res) => {
  const email = req.body.email ? sanitizeInput(req.body.email).toLowerCase() : ''
  const verificationCode = req.body.verificationCode ? String(req.body.verificationCode).trim() : ''

  if (!email || !verificationCode) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing email or verification code',
      code: 'MISSING_FIELDS',
      field: !email ? 'email' : 'verificationCode'
    }))
  }

  const draft = registerCodes.getByEmail(email)
  if (!draft) {
    return res.status(404).json(authResponse(false, {
      error: 'Registration draft not found',
      code: 'REGISTER_DRAFT_NOT_FOUND',
      message: 'Please request a new verification code and try again.',
      field: 'email'
    }))
  }

  if (users.getByEmail(email)) {
    registerCodes.deleteByEmail(email)
    return res.status(409).json(authResponse(false, {
      error: 'Account already exists',
      code: 'ACCOUNT_EXISTS',
      message: 'This email is already registered. Please login instead.',
      field: 'email'
    }))
  }

  if (new Date(draft.expiresAt).getTime() < Date.now()) {
    registerCodes.deleteByEmail(email)
    return res.status(400).json(authResponse(false, {
      error: 'Verification code expired',
      code: 'REGISTER_CODE_EXPIRED',
      message: 'Your verification code has expired. Please request a new one.',
      field: 'verificationCode'
    }))
  }

  if ((draft.attempts || 0) >= REGISTER_CODE_MAX_ATTEMPTS) {
    registerCodes.deleteByEmail(email)
    return res.status(400).json(authResponse(false, {
      error: 'Too many failed attempts',
      code: 'REGISTER_CODE_TOO_MANY_ATTEMPTS',
      message: 'Too many failed attempts. Please request a new verification code.',
      field: 'verificationCode'
    }))
  }

  if (draft.code !== verificationCode) {
    const updatedDraft = registerCodes.incrementAttempts(email)
    return res.status(400).json(authResponse(false, {
      error: 'Incorrect verification code',
      code: 'INVALID_REGISTER_CODE',
      message: 'The verification code you entered is incorrect.',
      field: 'verificationCode',
      attemptsRemaining: Math.max(0, REGISTER_CODE_MAX_ATTEMPTS - (updatedDraft?.attempts || 0))
    }))
  }

  try {
    registerCodes.markVerified(email)
    const user = await createEmailUserFromDraft(draft)
    registerCodes.deleteByEmail(email)
    const token = generateToken(user)

    return res.status(201).json(authResponse(true, {
      message: 'Registration successful',
      user: serializeUser(user),
      token
    }))
  } catch (err) {
    console.error('Verify register code error:', err)
    return res.status(500).json(authResponse(false, {
      error: 'Registration failed',
      code: 'INTERNAL_ERROR'
    }))
  }
})

router.post('/register', async (req, res) => {
  const { provider = 'EMAIL', name, email, phone, password, language, providerId, providerData } = req.body

  if (!VALID_PROVIDERS.includes(provider)) {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid provider',
      code: 'INVALID_PROVIDER',
      message: `Provider must be one of: ${VALID_PROVIDERS.join(', ')}`
    }))
  }

  if (provider === 'EMAIL') {
    return res.status(400).json(authResponse(false, {
      error: 'Email registration requires verification',
      code: 'EMAIL_REGISTER_REQUIRES_VERIFICATION',
      message: 'Please request and verify an email code before creating an account.'
    }))
  }

  if (!providerId) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing provider ID',
      code: 'MISSING_PROVIDER_ID',
      message: `${provider} registration requires providerId`
    }))
  }

  if (!name) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing name',
      code: 'MISSING_NAME',
      field: 'name'
    }))
  }

  try {
    const cleanEmail = email ? sanitizeInput(email).toLowerCase() : null
    const cleanName = sanitizeInput(name)
    const cleanPhone = phone ? sanitizeInput(phone) : null

    let existingUser = users.getByProvider(provider, providerId)
    if (!existingUser && cleanEmail) {
      existingUser = users.getByEmail(cleanEmail)
    }

    if (existingUser) {
      return res.status(409).json(authResponse(false, {
        error: 'Account already exists',
        code: 'ACCOUNT_EXISTS',
        message: cleanEmail && existingUser.email === cleanEmail
          ? 'This email is already registered. Please login instead.'
          : `This ${provider} account is already linked. Please login instead.`
      }))
    }

    const user = users.create({
      id: uuidv4(),
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash: null,
      language: normalizeLanguage(language),
      role: 'CLIENT',
      providers: [provider],
      providerIds: { [provider.toLowerCase()]: providerId },
      ...(providerData && { avatar: providerData.avatar }),
      emailVerified: true,
      emailVerifiedAt: new Date().toISOString()
    })

    const token = generateToken(user)

    res.status(201).json(authResponse(true, {
      message: 'Registration successful',
      user: serializeUser(user),
      token
    }))
  } catch (err) {
    console.error('Register error:', err)
    res.status(500).json(authResponse(false, {
      error: 'Registration failed',
      code: 'INTERNAL_ERROR'
    }))
  }
})

router.post('/login', async (req, res) => {
  const { provider = 'EMAIL', email, phone, password, providerId } = req.body

  if (!VALID_PROVIDERS.includes(provider)) {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid provider',
      code: 'INVALID_PROVIDER'
    }))
  }

  if (provider === 'EMAIL') {
    // 支持邮箱或手机号登录
    const loginId = email || phone
    if (!loginId || !password) {
      return res.status(400).json(authResponse(false, {
        error: 'Missing email/phone or password',
        code: 'MISSING_CREDENTIALS',
        field: !loginId ? 'email' : 'password'
      }))
    }
  } else if (!providerId) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing provider ID',
      code: 'MISSING_PROVIDER_ID'
    }))
  }

  try {
    let user = null

    if (provider === 'EMAIL') {
      const loginId = (email || phone || '').toLowerCase().trim()
      
      // 判断是邮箱还是手机号
      const isEmail = loginId.includes('@')
      const isPhone = /^\+?[0-9]{10,15}$/.test(loginId.replace(/[\s-]/g, ''))
      
      if (isEmail) {
        // 邮箱登录
        user = await users.getByEmail(loginId)
      } else if (isPhone) {
        // 手机号登录 - 需要添加区号
        const phoneWithCountry = loginId.startsWith('+') ? loginId : `+86${loginId}`
        user = await users.getByPhone(phoneWithCountry)
      } else {
        // 尝试两种方式
        user = await users.getByEmail(loginId) || await users.getByPhone(`+86${loginId}`)
      }

      if (!user) {
        return res.status(401).json(authResponse(false, {
          error: 'Account not found',
          code: 'ACCOUNT_NOT_FOUND',
          message: 'No account found with this email/phone. Please register first.',
          field: 'email'
        }))
      }

      if (!user.passwordHash || !bcrypt.compareSync(password, user.passwordHash)) {
        return res.status(401).json(authResponse(false, {
          error: 'Incorrect password',
          code: 'INVALID_PASSWORD',
          message: 'The password you entered is incorrect.',
          field: 'password'
        }))
      }
    } else {
      user = await users.getByProvider(provider, providerId)

      if (!user) {
        return res.status(401).json(authResponse(false, {
          error: 'Account not found',
          code: 'ACCOUNT_NOT_FOUND',
          message: `No account linked with ${provider}. Please register first.`
        }))
      }
    }

    await users.update(user.id, {
      lastLoginAt: new Date().toISOString(),
      lastLoginProvider: provider
    })

    const updatedUser = await users.getById(user.id)
    const token = generateToken(updatedUser)

    res.json(authResponse(true, {
      message: 'Login successful',
      user: serializeUser(updatedUser),
      token
    }))
  } catch (err) {
    console.error('Login error:', err)
    res.status(500).json(authResponse(false, {
      error: 'Login failed',
      code: 'INTERNAL_ERROR'
    }))
  }
})

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body

  if (!email) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing email',
      code: 'MISSING_EMAIL',
      field: 'email'
    }))
  }

  if (!validateEmail(email)) {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid email format',
      code: 'INVALID_EMAIL',
      field: 'email'
    }))
  }

  try {
    const cleanEmail = sanitizeInput(email).toLowerCase()
    const user = users.getByEmail(cleanEmail)

    if (user) {
      const resetToken = uuidv4() + '-' + Date.now().toString(36)
      resetTokens.create(user.id, resetToken, 24)

      console.log(`\n📧 Password reset token for ${email}:`)
      console.log(`   Token: ${resetToken}`)
      console.log(`   Reset URL: http://localhost:5173/reset-password?token=${resetToken}\n`)

      global.__lastResetToken = resetToken
    }

    res.json(authResponse(true, {
      message: 'If an account exists with this email, you will receive a password reset link.',
      code: 'RESET_EMAIL_SENT',
      ...(process.env.NODE_ENV === 'development' && global.__lastResetToken && { devToken: global.__lastResetToken })
    }))
  } catch (err) {
    console.error('Forgot password error:', err)
    res.status(500).json(authResponse(false, {
      error: 'Failed to process request',
      code: 'INTERNAL_ERROR'
    }))
  }
})

router.post('/reset-password', async (req, res) => {
  const { token, password, confirmPassword } = req.body

  if (!token || !password || !confirmPassword) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing required fields',
      code: 'MISSING_FIELDS'
    }))
  }

  if (password !== confirmPassword) {
    return res.status(400).json(authResponse(false, {
      error: 'Passwords do not match',
      code: 'PASSWORD_MISMATCH',
      field: 'confirmPassword'
    }))
  }

  if (!validatePassword(password)) {
    return res.status(400).json(authResponse(false, {
      error: 'Password must be at least 6 characters',
      code: 'INVALID_PASSWORD',
      field: 'password'
    }))
  }

  try {
    const resetToken = resetTokens.getByToken(token)

    if (!resetToken) {
      return res.status(400).json(authResponse(false, {
        error: 'Invalid or expired reset token',
        code: 'INVALID_TOKEN',
        message: 'This reset link has expired or already been used. Please request a new one.'
      }))
    }

    const user = users.getById(resetToken.userId)
    if (!user) {
      return res.status(400).json(authResponse(false, {
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      }))
    }

    const passwordHash = bcrypt.hashSync(password, 10)
    users.update(user.id, { passwordHash })
    resetTokens.markUsed(resetToken.id)

    const updatedUser = users.getById(user.id)
    const newToken = generateToken(updatedUser)

    res.json(authResponse(true, {
      message: 'Password reset successful',
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        language: updatedUser.language,
        role: updatedUser.role
      },
      token: newToken
    }))
  } catch (err) {
    console.error('Reset password error:', err)
    res.status(500).json(authResponse(false, {
      error: 'Failed to reset password',
      code: 'INTERNAL_ERROR'
    }))
  }
})

router.post('/verify-reset-token', async (req, res) => {
  const { token } = req.body

  if (!token) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing token',
      code: 'MISSING_TOKEN'
    }))
  }

  const resetToken = resetTokens.getByToken(token)

  if (!resetToken) {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid or expired token',
      code: 'INVALID_TOKEN'
    }))
  }

  res.json(authResponse(true, {
    message: 'Token is valid',
    code: 'VALID_TOKEN'
  }))
})

router.post('/link-provider', authMiddleware, async (req, res) => {
  const { provider, providerId, providerData } = req.body

  if (!VALID_PROVIDERS.includes(provider) || provider === 'EMAIL') {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid provider',
      code: 'INVALID_PROVIDER',
      message: 'Only GOOGLE, WECHAT, ALIPAY can be linked'
    }))
  }

  if (!providerId) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing provider ID',
      code: 'MISSING_PROVIDER_ID'
    }))
  }

  try {
    const existingUser = users.getByProvider(provider, providerId)
    if (existingUser && existingUser.id !== req.user.id) {
      return res.status(409).json(authResponse(false, {
        error: 'Provider already linked',
        code: 'PROVIDER_LINKED',
        message: `This ${provider} account is already linked to another user.`
      }))
    }

    const user = users.addProvider(req.user.id, provider, providerId)

    if (providerData?.avatar && !user.avatar) {
      users.update(user.id, { avatar: providerData.avatar })
    }

    res.json(authResponse(true, {
      message: `${provider} linked successfully`,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        providers: user.providers
      }
    }))
  } catch (err) {
    console.error('Link provider error:', err)
    res.status(500).json(authResponse(false, {
      error: 'Failed to link provider',
      code: 'INTERNAL_ERROR'
    }))
  }
})

// 图形验证码接口
router.get('/captcha', (req, res) => {
  const captcha = generateCaptcha()
  
  res.json(authResponse(true, {
    captchaId: captcha.captchaId,
    svg: captcha.svg
  }))
})

// 别名：send-code -> send-register-code（兼容性）
router.post('/send-code', async (req, res, next) => {
  req.url = '/send-register-code'
  return router.handle(req, res, next)
})

router.get('/profile', authMiddleware, (req, res) => {
  const user = users.getById(req.user.id)

  if (!user) {
    return res.status(404).json(authResponse(false, {
      error: 'User not found',
      code: 'USER_NOT_FOUND'
    }))
  }

  res.json(authResponse(true, {
    user: serializeUser(user)
  }))
})

router.put('/profile', authMiddleware, (req, res) => {
  const { name, phone, language } = req.body
  const updates = {}

  if (name) updates.name = sanitizeInput(name)
  if (phone !== undefined) updates.phone = phone ? sanitizeInput(phone) : null
  if (language) updates.language = normalizeLanguage(language)

  const updatedUser = users.update(req.user.id, updates)

  if (!updatedUser) {
    return res.status(404).json(authResponse(false, {
      error: 'User not found',
      code: 'USER_NOT_FOUND'
    }))
  }

  res.json(authResponse(true, {
    message: 'Profile updated successfully',
    user: serializeUser(updatedUser)
  }))
})

router.post('/change-password', authMiddleware, (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body
  const user = users.getById(req.user.id)

  if (!user || !user.passwordHash) {
    return res.status(400).json(authResponse(false, {
      error: 'Password login not enabled',
      code: 'PASSWORD_LOGIN_DISABLED'
    }))
  }

  if (!currentPassword || !newPassword || !confirmPassword) {
    return res.status(400).json(authResponse(false, {
      error: 'Missing required fields',
      code: 'MISSING_FIELDS'
    }))
  }

  if (!bcrypt.compareSync(currentPassword, user.passwordHash)) {
    return res.status(400).json(authResponse(false, {
      error: 'Incorrect current password',
      code: 'INVALID_CURRENT_PASSWORD',
      field: 'currentPassword'
    }))
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json(authResponse(false, {
      error: 'Passwords do not match',
      code: 'PASSWORD_MISMATCH',
      field: 'confirmPassword'
    }))
  }

  if (!validatePassword(newPassword)) {
    return res.status(400).json(authResponse(false, {
      error: 'Password must be at least 6 characters',
      code: 'INVALID_PASSWORD',
      field: 'newPassword'
    }))
  }

  const passwordHash = bcrypt.hashSync(newPassword, 10)
  users.update(user.id, { passwordHash })

  res.json(authResponse(true, {
    message: 'Password changed successfully'
  }))
})

// ============================================
// Phone Verification - 手机验证码
// ============================================

/**
 * 发送短信验证码
 * POST /auth/send-phone-code
 * Body: { phone }
 */
router.post('/send-phone-code', async (req, res) => {
  try {
    const { phone } = req.body

    if (!phone) {
      return res.status(400).json(authResponse(false, {
        error: 'Phone number is required',
        code: 'MISSING_PHONE'
      }))
    }

    // 检查是否已有验证码且未过期
    const existing = await phoneVerifyCodes.getByPhone(phone)
    const now = Date.now()
    
    if (existing) {
      // 60秒内不能重发（基于上次发送时间）
      if (existing.sentAt) {
        const lastSentTime = new Date(existing.sentAt).getTime()
        const secondsSinceSent = Math.floor((now - lastSentTime) / 1000)
        if (secondsSinceSent < SMS_CODE_RESEND_SECONDS) {
          const waitSeconds = SMS_CODE_RESEND_SECONDS - secondsSinceSent
          return res.status(429).json(authResponse(false, {
            error: `Please wait ${waitSeconds} seconds before requesting a new code`,
            code: 'RATE_LIMITED',
            secondsRemaining: waitSeconds
          }))
        }
      }
      
      // 如果验证码还没过期，直接使用之前的验证码
      if (new Date(existing.expiresAt) > new Date()) {
        // 更新发送时间
        const sentAt = new Date(now - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ')
        await phoneVerifyCodes.updateSentAt(phone, sentAt)
        
        // 发送短信（使用之前的验证码）
        const result = await sendSmsCode(phone, existing.code)
        if (!result.success) {
          return res.status(500).json(authResponse(false, {
            error: result.error || 'Failed to send SMS',
            code: 'SMS_SEND_FAILED'
          }))
        }
        
        return res.json(authResponse(true, {
          message: result.message || 'Verification code sent',
          expiresIn: SMS_CODE_EXPIRES_MINUTES * 60
        }))
      }
    }

    // 生成验证码
    const code = generateSmsCode()
    // 使用服务器本地时间（MySQL NOW() 对应的时区）
    const expiresDate = new Date(Date.now() + SMS_CODE_EXPIRES_MINUTES * 60 * 1000)
    const expiresAt = new Date(expiresDate.getTime() - expiresDate.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ')

    // 存储
    await phoneVerifyCodes.upsert(phone, { code, expiresAt })

    // 发送短信
    const result = await sendSmsCode(phone, code)
    
    if (!result.success) {
      return res.status(500).json(authResponse(false, {
        error: result.error || 'Failed to send SMS',
        code: 'SMS_SEND_FAILED'
      }))
    }

    res.json(authResponse(true, {
      message: result.message || 'Verification code sent',
      expiresIn: SMS_CODE_EXPIRES_MINUTES * 60
    }))
  } catch (error) {
    console.error('[Auth] Send code error:', error)
    res.status(500).json(authResponse(false, {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }))
  }
})

/**
 * 验证短信验证码
 * POST /auth/verify-phone-code
 * Body: { phone, code }
 */
router.post('/verify-phone-code', async (req, res) => {
  try {
    const { phone, code } = req.body

    if (!phone || !code) {
      return res.status(400).json(authResponse(false, {
        error: 'Phone and code are required',
        code: 'MISSING_FIELDS'
      }))
    }

    // 获取存储的验证码
    const stored = await phoneVerifyCodes.getByPhone(phone)
    
    if (!stored) {
      return res.status(400).json(authResponse(false, {
        error: 'No verification code found for this phone',
        code: 'NO_CODE_FOUND'
      }))
    }

    // 检查是否已验证
    if (stored.verifiedAt) {
      return res.status(400).json(authResponse(false, {
        error: 'Code already used',
        code: 'CODE_ALREADY_USED'
      }))
    }

    // 检查是否过期
    if (new Date(stored.expiresAt) < new Date()) {
      return res.status(400).json(authResponse(false, {
        error: 'Verification code expired',
        code: 'CODE_EXPIRED'
      }))
    }

    // 检查验证码
    if (stored.code !== code) {
      // 增加尝试次数
      const updated = await phoneVerifyCodes.incrementAttempts(phone)
      
      if (updated && updated.attempts >= 5) {
        await phoneVerifyCodes.deleteByPhone(phone)
        return res.status(400).json(authResponse(false, {
          error: 'Too many failed attempts, please request a new code',
          code: 'TOO_MANY_ATTEMPTS'
        }))
      }

      return res.status(400).json(authResponse(false, {
        error: 'Invalid verification code',
        code: 'INVALID_CODE',
        attemptsRemaining: 5 - (updated?.attempts || 0)
      }))
    }

    // 验证成功
    await phoneVerifyCodes.markVerified(phone)

    res.json(authResponse(true, {
      message: 'Phone verified successfully',
      verified: true
    }))
  } catch (error) {
    console.error('[Auth] Verify code error:', error)
    res.status(500).json(authResponse(false, {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }))
  }
})

/**
 * 手机号验证码登录
 * POST /auth/login-phone
 * Body: { phone, code }
 */
router.post('/login-phone', async (req, res) => {
  try {
    const { phone, code } = req.body

    if (!phone || !code) {
      return res.status(400).json(authResponse(false, {
        error: 'Phone and code are required',
        code: 'MISSING_FIELDS'
      }))
    }

    // 获取存储的验证码
    const stored = await phoneVerifyCodes.getByPhone(phone)
    
    if (!stored) {
      return res.status(400).json(authResponse(false, {
        error: 'No verification code found',
        code: 'NO_CODE_FOUND'
      }))
    }

    // 检查验证码
    if (stored.code !== code) {
      const updated = await phoneVerifyCodes.incrementAttempts(phone)
      
      if (updated && updated.attempts >= 5) {
        await phoneVerifyCodes.deleteByPhone(phone)
        return res.status(400).json(authResponse(false, {
          error: 'Too many failed attempts',
          code: 'TOO_MANY_ATTEMPTS'
        }))
      }

      return res.status(400).json(authResponse(false, {
        error: 'Invalid verification code',
        code: 'INVALID_CODE',
        attemptsRemaining: 5 - (updated?.attempts || 0)
      }))
    }

    // 验证成功，查找用户
    const user = await users.getByPhone(phone)
    
    if (!user) {
      return res.status(404).json(authResponse(false, {
        error: 'No account found with this phone number',
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Please register first or use phone verification to join.'
      }))
    }

    // 清理验证码
    await phoneVerifyCodes.deleteByPhone(phone)

    // 生成 JWT token
    const token = generateToken(user)

    res.json(authResponse(true, {
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        role: user.role,
        nationality: user.nationality,
        birthday: user.birthday,
        address: user.address
      }
    }))
  } catch (error) {
    console.error('[Auth] Phone login error:', error)
    res.status(500).json(authResponse(false, {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }))
  }
})

// ===================== 手机号注册 API =====================

/**
 * POST /auth/register-phone-code
 * 发送手机注册验证码
 * 
 * 请求体: { phone }
 * 返回: { success, message, code?, retryAfterSeconds? }
 */
router.post('/register-phone-code', async (req, res) => {
  try {
    const { phone } = req.body
    
    // 手机号验证
    if (!phone || !phone.trim()) {
      return res.json(authResponse(false, {
        error: '请输入手机号码',
        code: 'MISSING_PHONE'
      }))
    }
    
    // 验证手机号格式（中国手机号必须11位且以1开头）
    const phoneDigits = phone.startsWith('+86') ? phone.slice(3) : phone.replace(/^\+\d+/, '')
    if (phone.startsWith('+86')) {
      // 中国手机号：11位，第一位是1，第二位是3-9
      if (!/^1[3-9]\d{9}$/.test(phoneDigits)) {
        return res.json(authResponse(false, {
          error: '手机号码格式不正确',
          code: 'PHONE_INVALID_FORMAT'
        }))
      }
    } else {
      // 其他国家手机号：最少10位数字
      if (phoneDigits.length < 10 || !/^\d+$/.test(phoneDigits)) {
        return res.json(authResponse(false, {
          error: '手机号码格式不正确',
          code: 'PHONE_INVALID_FORMAT'
        }))
      }
    }
    
    // 检查手机号是否已注册
    const existingUser = await users.getByPhone(phone)
    if (existingUser) {
      return res.json(authResponse(false, {
        error: '该手机号已注册，请直接登录',
        code: 'PHONE_ALREADY_REGISTERED'
      }))
    }
    
    // 检查发送频率限制
    const existingCode = await phoneVerifyCodes.getByPhone(phone)
    if (existingCode && existingCode.sentAt) {
      const elapsedSeconds = Math.floor((Date.now() - new Date(existingCode.sentAt).getTime()) / 1000)
      if (elapsedSeconds < SMS_CODE_RESEND_SECONDS) {
        return res.json(authResponse(false, {
          error: `请等待 ${SMS_CODE_RESEND_SECONDS - elapsedSeconds} 秒后再试`,
          code: 'RATE_LIMITED',
          retryAfterSeconds: SMS_CODE_RESEND_SECONDS - elapsedSeconds
        }))
      }
    }
    
    // 生成验证码
    const code = generateSmsCode()
    const expiresAt = new Date(Date.now() + SMS_CODE_EXPIRES_MINUTES * 60 * 1000 + 8 * 60 * 60 * 1000) // 加8小时调整为本地时间

    // 存储验证码
    await phoneVerifyCodes.upsert(phone, { code, expiresAt })
    
    // 发送短信
    const smsResult = await sendSmsCode(phone, code)
    if (!smsResult.success) {
      return res.json(authResponse(false, {
        error: '短信发送失败，请稍后重试',
        code: 'SMS_SEND_FAILED'
      }))
    }
    
    console.log(`[Auth] 注册验证码已发送到 ${phone}: ${code}`)
    
    return res.json(authResponse(true, {
      message: '验证码已发送',
      expiresIn: SMS_CODE_EXPIRES_MINUTES * 60
    }))
    
  } catch (error) {
    console.error('[Auth] register-phone-code error:', error.message, error.stack)
    return res.json(authResponse(false, {
      error: '服务器错误',
      code: 'INTERNAL_ERROR'
    }))
  }
})

/**
 * POST /auth/register-phone
 * 手机验证码注册
 * 
 * 请求体: { phone, code, password }
 * 返回: { success, user?, token?, error?, code? }
 */
router.post('/register-phone', async (req, res) => {
  try {
    const { phone, code, password } = req.body
    
    // 字段验证
    if (!phone || !code || !password) {
      return res.json(authResponse(false, {
        error: '请填写完整信息',
        code: 'MISSING_FIELDS'
      }))
    }
    
    // 手机号格式验证
    const phoneDigits = phone.startsWith('+86') ? phone.slice(3) : phone.replace(/^\+\d+/, '')
    if (phone.startsWith('+86')) {
      if (!/^1[3-9]\d{9}$/.test(phoneDigits)) {
        return res.json(authResponse(false, {
          error: '手机号码格式不正确',
          code: 'PHONE_INVALID_FORMAT'
        }))
      }
    } else {
      if (phoneDigits.length < 10 || !/^\d+$/.test(phoneDigits)) {
        return res.json(authResponse(false, {
          error: '手机号码格式不正确',
          code: 'PHONE_INVALID_FORMAT'
        }))
      }
    }
    
    // 密码验证
    if (password.length < 6) {
      return res.json(authResponse(false, {
        error: '密码至少需要6位',
        code: 'INVALID_PASSWORD',
        field: 'password'
      }))
    }
    
    // 检查手机号是否已注册
    const existingUser = await users.getByPhone(phone)
    if (existingUser) {
      return res.json(authResponse(false, {
        error: '该手机号已注册，请直接登录',
        code: 'ACCOUNT_EXISTS'
      }))
    }
    
    // 验证码校验
    const storedCode = await phoneVerifyCodes.getByPhone(phone)
    if (!storedCode) {
      return res.json(authResponse(false, {
        error: '请先获取验证码',
        code: 'NO_CODE_FOUND'
      }))
    }
    
    // 验证码过期检查
    if (new Date(storedCode.expiresAt) < new Date()) {
      await phoneVerifyCodes.deleteByPhone(phone)
      return res.json(authResponse(false, {
        error: '验证码已过期，请重新获取',
        code: 'CODE_EXPIRED'
      }))
    }
    
    // 验证码已使用检查
    if (storedCode.verifiedAt) {
      return res.json(authResponse(false, {
        error: '验证码已失效',
        code: 'CODE_ALREADY_USED'
      }))
    }
    
    // 验证码匹配检查
    if (storedCode.code !== code) {
      // 增加尝试次数
      await phoneVerifyCodes.incrementAttempts(phone)
      const newAttempts = (storedCode.attempts || 0) + 1
      
      if (newAttempts >= 5) {
        await phoneVerifyCodes.deleteByPhone(phone)
        return res.json(authResponse(false, {
          error: '尝试次数过多，请重新获取验证码',
          code: 'TOO_MANY_ATTEMPTS'
        }))
      }
      
      return res.json(authResponse(false, {
        error: `验证码不正确，剩余 ${5 - newAttempts} 次尝试`,
        code: 'INVALID_CODE',
        attemptsRemaining: 5 - newAttempts
      }))
    }
    
    // 标记验证码已使用
    await phoneVerifyCodes.markVerified(phone)
    
    // 创建用户
    const userId = uuidv4()
    const hashedPassword = await bcrypt.hash(password, 10)
    const now = new Date().toISOString()
    
    const newUser = await users.create({
      id: userId,
      name: '',
      phone,
      passwordHash: hashedPassword,
      role: 'CLIENT',
      providers: ['PHONE'],
      phoneVerified: true,
      createdAt: now,
      updatedAt: now
    })
    
    // 生成 JWT token
    const token = generateToken(newUser)
    
    console.log(`[Auth] 手机注册成功: ${phone}`)
    
    return res.json(authResponse(true, {
      message: '注册成功',
      user: serializeUser(newUser),
      token
    }))
    
  } catch (error) {
    console.error('[Auth] register-phone error:', error.message, error.stack)
    return res.json(authResponse(false, {
      error: '服务器错误',
      code: 'INTERNAL_ERROR'
    }))
  }
})

module.exports = router
