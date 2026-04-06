// Validation helpers
function validateEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return re.test(email)
}

function validatePhone(phone) {
  if (!phone) return true // Optional
  // Chinese phone or international format
  const re = /^(\+?86)?1[3-9]\d{9}$|^(\+\d{1,3})?\d{6,14}$/
  return re.test(phone.replace(/\s/g, ''))
}

function sanitizeInput(str) {
  if (!str) return ''
  // 移除危险字符，防止 XSS
  return str.trim()
    .replace(/[<>]/g, '')
    .substring(0, 1000)
}

function validatePassword(password) {
  // 密码复杂度要求：至少 8 位，包含大小写和数字
  if (!password || password.length < 8) return false
  const hasUpper = /[A-Z]/.test(password)
  const hasLower = /[a-z]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  return hasUpper && hasLower && hasNumber
}

module.exports = {
  validateEmail,
  validatePhone,
  sanitizeInput,
  validatePassword
}