/**
 * Rate Limiting Middleware
 * 防止 API 被滥用
 */

const rateLimitStore = new Map()

// 清理过期记录（每分钟）
setInterval(() => {
  const now = Date.now()
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetTime) {
      rateLimitStore.delete(key)
    }
  }
}, 60000)

/**
 * 创建速率限制中间件
 * @param {Object} options - 配置选项
 * @param {number} options.windowMs - 时间窗口（毫秒）
 * @param {number} options.max - 最大请求次数
 * @param {string} options.message - 超限错误消息
 * @param {Function} options.keyGenerator - 自定义 key 生成函数
 */
function createRateLimiter(options = {}) {
  const {
    windowMs = 60000, // 1 分钟
    max = 100, // 每分钟最多 100 次
    message = 'Too many requests, please try again later',
    keyGenerator = (req) => req.ip || req.connection.remoteAddress || 'unknown'
  } = options

  return (req, res, next) => {
    const key = keyGenerator(req)
    const now = Date.now()
    const resetTime = now + windowMs

    let record = rateLimitStore.get(key)

    if (!record || now > record.resetTime) {
      record = {
        count: 1,
        resetTime,
        firstRequest: now
      }
      rateLimitStore.set(key, record)
      return next()
    }

    record.count++

    // 设置响应头
    res.setHeader('X-RateLimit-Limit', max)
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - record.count))
    res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetTime / 1000))

    if (record.count > max) {
      const retryAfter = Math.ceil((record.resetTime - now) / 1000)
      res.setHeader('Retry-After', retryAfter)
      return res.status(429).json({
        error: 'Rate limit exceeded',
        message,
        retryAfter
      })
    }

    next()
  }
}

// 预定义的限制器
const strictLimiter = createRateLimiter({
  windowMs: 60000, // 1 分钟
  max: 100, // 每分钟 100 次
  message: 'Too many attempts, please wait a minute'
})

const authLimiter = createRateLimiter({
  windowMs: 300000, // 5 分钟
  max: 100, // 5 分钟 100 次
  message: 'Too many authentication attempts, please try again later',
  keyGenerator: (req) => {
    // 对于登录/注册，结合 IP 和邮箱/手机号
    const identifier = req.body?.email || req.body?.phone || ''
    return `${req.ip}:${identifier}`
  }
})

const apiLimiter = createRateLimiter({
  windowMs: 60000, // 1 分钟
  max: 1000 // 每分钟 1000 次
})

module.exports = {
  createRateLimiter,
  strictLimiter,
  authLimiter,
  apiLimiter
}