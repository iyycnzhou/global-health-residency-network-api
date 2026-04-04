const nodemailer = require('nodemailer')

const SMTP_HOST = process.env.SMTP_HOST || 'smtpdm.aliyun.com'
const SMTP_PORT = Number(process.env.SMTP_PORT || 465)
const SMTP_USER = process.env.SMTP_USER || ''
const SMTP_PASS = process.env.SMTP_PASS || ''
const MAIL_FROM = process.env.MAIL_FROM || SMTP_USER || ''
const MAIL_FROM_NAME = process.env.MAIL_FROM_NAME || 'VITARES'
const MAIL_SECURE = String(process.env.SMTP_SECURE || (SMTP_PORT === 465)).toLowerCase() === 'true'
const REGISTER_CODE_EXPIRES_MINUTES = Number(process.env.REGISTER_CODE_EXPIRES_MINUTES || 10)

function isMailConfigured() {
  return Boolean(SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS && MAIL_FROM)
}

function createTransporter() {
  if (!isMailConfigured()) {
    return null
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: MAIL_SECURE,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS
    },
    connectionTimeout: 3000,
    socketTimeout: 5000
  })
}

function buildRegisterCodeTemplate({ code, locale = 'zh-CN', name }) {
  const isZh = locale !== 'en'
  const subject = isZh ? 'VITARES 注册验证码' : 'Your VITARES verification code'
  const greeting = isZh ? `您好${name ? `，${name}` : ''}` : `Hello${name ? `, ${name}` : ''}`
  const intro = isZh
    ? '您正在注册 VITARES 账户，请使用以下验证码完成邮箱验证：'
    : 'You are creating a VITARES account. Use the verification code below to confirm your email:'
  const note = isZh
    ? `验证码 ${REGISTER_CODE_EXPIRES_MINUTES} 分钟内有效。若非本人操作，请忽略此邮件。`
    : `This code expires in ${REGISTER_CODE_EXPIRES_MINUTES} minutes. If this was not you, please ignore this email.`

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f6f1ea;padding:32px;color:#17312a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;padding:36px;border:1px solid rgba(23,49,42,0.08);box-shadow:0 18px 50px rgba(23,49,42,0.08);">
        <div style="font-size:12px;letter-spacing:0.24em;color:#8a7b63;text-transform:uppercase;margin-bottom:16px;">VITARES ACCESS</div>
        <h1 style="margin:0 0 12px;font-size:28px;color:#17312a;">${subject}</h1>
        <p style="margin:0 0 16px;line-height:1.7;color:#4d5b57;">${greeting}</p>
        <p style="margin:0 0 24px;line-height:1.7;color:#4d5b57;">${intro}</p>
        <div style="margin:0 0 24px;padding:18px 20px;border-radius:16px;background:#17312a;color:#f9f6f1;font-size:34px;font-weight:700;letter-spacing:0.28em;text-align:center;">${code}</div>
        <p style="margin:0;line-height:1.7;color:#6b7280;">${note}</p>
      </div>
    </div>
  `

  const text = `${subject}\n\n${greeting}\n${intro}\n\n${code}\n\n${note}`

  return { subject, html, text }
}

async function sendRegisterCodeEmail({ to, code, locale, name }) {
  const transporter = createTransporter()
  if (!transporter) {
    throw new Error('MAIL_NOT_CONFIGURED')
  }

  const template = buildRegisterCodeTemplate({ code, locale, name })

  return transporter.sendMail({
    from: `${MAIL_FROM_NAME} <${MAIL_FROM}>`,
    to,
    subject: template.subject,
    text: template.text,
    html: template.html,
    replyTo: process.env.MAIL_REPLY_TO || MAIL_FROM
  })
}

module.exports = {
  isMailConfigured,
  sendRegisterCodeEmail,
  REGISTER_CODE_EXPIRES_MINUTES
}
