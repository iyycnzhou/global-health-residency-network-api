/**
 * API Key Middleware
 * 验证请求头中的 X-API-Key
 */

// API Keys 列表（可以从环境变量或数据库加载）
const VALID_API_KEYS = [
  process.env.API_KEY_PUBLIC,  // 公开接口使用的 Key
  process.env.API_KEY_ADMIN,   // 管理接口使用的 Key
].filter(Boolean)

// 开发环境默认 Key
const DEV_API_KEY = 'vitares-dev-api-key-2024'

function getValidKeys() {
  // 生产环境使用环境变量配置的 Keys
  if (process.env.NODE_ENV === 'production' && VALID_API_KEYS.length > 0) {
    return VALID_API_KEYS
  }
  // 开发环境使用默认 Key
  return [DEV_API_KEY]
}

/**
 * API Key 认证中间件（必须提供有效的 Key）
 */
function requireApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key']

  if (!apiKey) {
    return res.status(401).json({
      error: 'Missing API Key',
      message: 'Please provide X-API-Key in request headers'
    })
  }

  const validKeys = getValidKeys()
  if (!validKeys.includes(apiKey)) {
    return res.status(403).json({
      error: 'Invalid API Key',
      message: 'The provided API Key is not valid'
    })
  }

  // 标记请求已通过 API Key 认证
  req.apiKeyVerified = true
  next()
}

/**
 * 可选 API Key 认证（有 Key 则验证，无 Key 也允许）
 * 用于公开接口，但有 Key 时可以关联用户
 */
function optionalApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key']

  if (apiKey) {
    const validKeys = getValidKeys()
    if (validKeys.includes(apiKey)) {
      req.apiKeyVerified = true
    } else {
      // Key 无效但不阻止请求，只记录警告
      console.warn(`Invalid API Key attempted: ${apiKey.substring(0, 8)}...`)
    }
  }

  next()
}

/**
 * 组合中间件：API Key + JWT Auth
 * 优先验证 API Key，如果没有则验证 JWT
 */
function apiKeyOrAuth(req, res, next) {
  const apiKey = req.headers['x-api-key']
  const authHeader = req.headers.authorization

  // 如果有 API Key，验证它
  if (apiKey) {
    const validKeys = getValidKeys()
    if (validKeys.includes(apiKey)) {
      req.apiKeyVerified = true
      return next()
    }
  }

  // 如果没有 API Key，则需要 JWT
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Please provide X-API-Key or Authorization token'
    })
  }

  // 验证 JWT
  const jwt = require('jsonwebtoken')
  const token = authHeader.substring(7)
  const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret'

  try {
    const decoded = jwt.verify(token, JWT_SECRET)
    req.user = decoded
    next()
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' })
  }
}

module.exports = {
  requireApiKey,
  optionalApiKey,
  apiKeyOrAuth,
  getValidKeys,
  DEV_API_KEY
}