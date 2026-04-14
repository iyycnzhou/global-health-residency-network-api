/**
 * 阿里云短信服务集成
 * 
 * 用于发送验证码短信
 * 
 * 配置环境变量：
 * - ALIYUN_SMS_ACCESS_KEY_ID
 * - ALIYUN_SMS_ACCESS_KEY_SECRET
 * - ALIYUN_SMS_SIGN_NAME (短信签名)
 * - ALIYUN_SMS_TEMPLATE_CODE (模板CODE)
 */

// 验证码配置
const SMS_CODE_LENGTH = 6
const SMS_CODE_EXPIRES_MINUTES = 10
const SMS_CODE_RESEND_SECONDS = 60

/**
 * 生成6位数字验证码
 */
function generateSmsCode() {
  return String(Math.floor(Math.random() * 10 ** SMS_CODE_LENGTH)).padStart(SMS_CODE_LENGTH, '0')
}

/**
 * 发送短信验证码（阿里云 SMS API）
 * @param {string} phone - 手机号（含国际区号，如 +8613800138000）
 * @param {string} code - 6位验证码
 * @returns {Promise<{success: boolean, message?: string, error?: string}>}
 */
async function sendSmsCode(phone, code) {
  // 检查配置
  if (!process.env.ALIYUN_SMS_ACCESS_KEY_ID || !process.env.ALIYUN_SMS_ACCESS_KEY_SECRET) {
    console.warn('[SMS] 阿里云短信服务未配置，使用模拟模式')
    console.log(`[SMS Mock] 发送验证码 ${code} 到 ${phone}`)
    return { success: true, message: '验证码已发送（开发模式）' }
  }

  // 提取手机号（去掉国际区号前缀）
  const phoneNumber = phone.startsWith('+86') ? phone.slice(3) : phone.replace(/^\+\d+/, '')

  try {
    // 使用阿里云 SDK v4
    const DysmsapiModule = require('@alicloud/dysmsapi20170525')
    const Dysmsapi = DysmsapiModule.default
    const SendSmsRequest = DysmsapiModule.SendSmsRequest
    
    // 创建客户端
    const client = new Dysmsapi({
      accessKeyId: process.env.ALIYUN_SMS_ACCESS_KEY_ID,
      accessKeySecret: process.env.ALIYUN_SMS_ACCESS_KEY_SECRET,
      endpoint: 'dysmsapi.aliyuncs.com',
    })
    
    // 创建请求对象
    const request = new SendSmsRequest({
      phoneNumbers: phoneNumber,
      signName: process.env.ALIYUN_SMS_SIGN_NAME || 'medlink',
      templateCode: process.env.ALIYUN_SMS_TEMPLATE_CODE || 'SMS_123456789',
      templateParam: JSON.stringify({ code }),
    })
    
    const result = await client.sendSms(request)

    if (result.statusCode === 200 && result.body?.code === 'OK') {
      console.log(`[SMS] 验证码已发送到 ${phone}`)
      return { success: true, message: '验证码已发送' }
    } else {
      console.error('[SMS] 发送失败:', result.body?.message || 'Unknown error')
      return { success: false, error: result.body?.message || '发送失败' }
    }
  } catch (error) {
    console.error('[SMS] 发送异常:', error.message)
    // 如果 SDK 加载失败，返回模拟成功（开发模式）
    if (error.code === 'MODULE_NOT_FOUND') {
      console.warn('[SMS] SDK 未安装，使用模拟模式')
      return { success: true, message: '验证码已发送（开发模式）' }
    }
    return { success: false, error: error.message }
  }
}

module.exports = {
  generateSmsCode,
  sendSmsCode,
  SMS_CODE_LENGTH,
  SMS_CODE_EXPIRES_MINUTES,
  SMS_CODE_RESEND_SECONDS,
}