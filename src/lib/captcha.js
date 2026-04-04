/**
 * 图形验证码模块
 * 使用 svg-captcha 生成验证码图片
 */

const svgCaptcha = require('svg-captcha')

// 验证码临时存储（生产环境应使用 Redis）
const captchaStore = new Map()

// 验证码过期时间（5分钟）
const CAPTCHA_EXPIRES_MS = 5 * 60 * 1000

/**
 * 生成图形验证码
 */
function generateCaptcha() {
  const captcha = svgCaptcha.create({
    size: 4,              // 4个字符
    noise: 3,             // 3条干扰线
    color: true,          // 彩色
    background: '#f6f1ea', // 背景色（匹配网站风格）
    fontSize: 60,
    width: 120,
    height: 40,
    charPreset: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // 排除易混淆字符
  })

  const captchaId = require('uuid').v4()
  
  // 存储验证码
  captchaStore.set(captchaId, {
    text: captcha.text.toLowerCase(), // 统一转小写比较
    createdAt: Date.now()
  })

  // 清理过期验证码
  cleanExpiredCaptchas()

  return {
    captchaId,
    svg: captcha.data
  }
}

/**
 * 验证图形验证码
 */
function verifyCaptcha(captchaId, userInput) {
  if (!captchaId || !userInput) {
    return { valid: false, error: '验证码不能为空' }
  }

  const stored = captchaStore.get(captchaId)
  
  if (!stored) {
    return { valid: false, error: '验证码已过期，请重新获取' }
  }

  // 检查是否过期
  if (Date.now() - stored.createdAt > CAPTCHA_EXPIRES_MS) {
    captchaStore.delete(captchaId)
    return { valid: false, error: '验证码已过期，请重新获取' }
  }

  // 验证（忽略大小写）
  const isValid = stored.text === userInput.toLowerCase()
  
  // 验证后删除（一次性使用）
  captchaStore.delete(captchaId)

  if (!isValid) {
    return { valid: false, error: '验证码错误，请重新输入' }
  }

  return { valid: true }
}

/**
 * 清理过期验证码
 */
function cleanExpiredCaptchas() {
  const now = Date.now()
  for (const [id, data] of captchaStore.entries()) {
    if (now - data.createdAt > CAPTCHA_EXPIRES_MS) {
      captchaStore.delete(id)
    }
  }
}

module.exports = {
  generateCaptcha,
  verifyCaptcha,
  CAPTCHA_EXPIRES_MS
}