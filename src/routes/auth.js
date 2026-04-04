/**
 * Auth Routes - Multi-provider authentication
 *
 * Supports: EMAIL, GOOGLE, WECHAT, ALIPAY
 * Modes: login, register, reset-password
 *
 * All responses structured for Header auth modal consumption.
 */

const bcrypt = require('bcryptjs')
const { v4: uuidv4 } = require('uuid')
const { generateToken, authMiddleware } = require('../middleware/auth')
const { validateEmail, validatePassword, sanitizeInput } = require('../lib/validation')
const { users, resetTokens, registerCodes } = require('../lib/db')
const { isMailConfigured, sendRegisterCodeEmail, REGISTER_CODE_EXPIRES_MINUTES } = require('../lib/mail')
const { generateCaptcha, verifyCaptcha } = require('../lib/captcha')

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
  return String(Math.floor(Math.random() * 10 ** REGISTER_CODE_LENGTH)).padStart(REGISTER_CODE_LENGTH, '0')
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
  const { provider = 'EMAIL', email, password, providerId } = req.body

  if (!VALID_PROVIDERS.includes(provider)) {
    return res.status(400).json(authResponse(false, {
      error: 'Invalid provider',
      code: 'INVALID_PROVIDER'
    }))
  }

  if (provider === 'EMAIL') {
    if (!email || !password) {
      return res.status(400).json(authResponse(false, {
        error: 'Missing email or password',
        code: 'MISSING_CREDENTIALS',
        field: !email ? 'email' : 'password'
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
      const cleanEmail = sanitizeInput(email).toLowerCase()
      user = users.getByEmail(cleanEmail)

      if (!user) {
        return res.status(401).json(authResponse(false, {
          error: 'Account not found',
          code: 'ACCOUNT_NOT_FOUND',
          message: 'No account found with this email. Please register first.',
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
      user = users.getByProvider(provider, providerId)

      if (!user) {
        return res.status(401).json(authResponse(false, {
          error: 'Account not found',
          code: 'ACCOUNT_NOT_FOUND',
          message: `No account linked with ${provider}. Please register first.`
        }))
      }
    }

    users.update(user.id, {
      lastLoginAt: new Date().toISOString(),
      lastLoginProvider: provider
    })

    const updatedUser = users.getById(user.id)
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

module.exports = router
