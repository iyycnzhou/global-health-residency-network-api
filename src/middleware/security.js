/**
 * Security Headers Middleware
 * 添加 HTTP 安全头防止常见攻击
 */

function securityHeaders(req, res, next) {
  // 防止点击劫持
  res.setHeader('X-Frame-Options', 'DENY')

  // 防止 MIME 类型嗅探
  res.setHeader('X-Content-Type-Options', 'nosniff')

  // XSS 保护
  res.setHeader('X-XSS-Protection', '1; mode=block')

  // 禁用客户端缓存敏感数据
  if (req.path.includes('/auth/') || req.path.includes('/user/') || req.path.includes('/admin/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')
    res.setHeader('Surrogate-Control', 'no-store')
  }

  // Referrer Policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')

  // Permissions Policy (formerly Feature-Policy)
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')

  // Content Security Policy (基础版)
  // 注意：API 服务不需要完整的 CSP，但可以设置基础防护
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'")

  next()
}

/**
 * HSTS 中间件（仅用于 HTTPS）
 */
function hsts(req, res, next) {
  // 只有在 HTTPS 下才设置 HSTS
  if (req.secure || req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
  }
  next()
}

/**
 CORS 增强配置
 */
function corsEnhancement(allowedOrigins) {
  return (req, res, next) => {
    const origin = req.headers.origin

    if (allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
    } else if (allowedOrigins.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', '*')
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin')
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Max-Age', '86400') // 24 小时

    // 处理 OPTIONS 预检请求
    if (req.method === 'OPTIONS') {
      return res.status(204).end()
    }

    next()
  }
}

/**
 * 请求大小限制
 */
function requestSizeLimit(maxSize = '1mb') {
  const maxBytes = parseSize(maxSize)

  return (req, res, next) => {
    const contentLength = parseInt(req.headers['content-length'] || '0', 10)

    if (contentLength > maxBytes) {
      return res.status(413).json({
        error: 'Request entity too large',
        message: `Request body must be less than ${maxSize}`
      })
    }

    next()
  }
}

function parseSize(size) {
  const units = {
    'b': 1,
    'kb': 1024,
    'mb': 1024 * 1024,
    'gb': 1024 * 1024 * 1024
  }

  const match = size.toLowerCase().match(/^(\d+)(b|kb|mb|gb)?$/)
  if (!match) return 1024 * 1024 // 默认 1MB

  const value = parseInt(match[1], 10)
  const unit = match[2] || 'b'

  return value * units[unit]
}

module.exports = {
  securityHeaders,
  hsts,
  corsEnhancement,
  requestSizeLimit
}