// Health Residency Network API - Main Entry
require('dotenv').config({ path: __dirname + '/../.env' })
const express = require('express')

const authRoutes = require('./routes/auth')
const consultationRoutes = require('./routes/consultations')
const membershipRoutes = require('./routes/memberships')
const membershipPlanRoutes = require('./routes/membershipPlans')
const userRoutes = require('./routes/users')
const profileRoutes = require('./routes/profile')
const servicesRoutes = require('./routes/services')
const packagesRoutes = require('./routes/packages')
const orderRoutes = require('./routes/orders')
const contentRoutes = require('./routes/content')

// 安全中间件
const { securityHeaders, hsts, requestSizeLimit } = require('./middleware/security')
const { apiLimiter, authLimiter, strictLimiter } = require('./middleware/rateLimit')

const app = express()
const PORT = process.env.PORT || 3001

// ============================================
// 安全中间件（全局）
// ============================================
app.use(securityHeaders)
app.use(hsts)
app.use(requestSizeLimit('1mb'))

// CORS 配置（增强版）
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:3002',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  'http://127.0.0.1:3002',
  'http://172.29.208.82:5173',
  'http://172.29.208.82:3000',
  'http://host.docker.internal:5173',
  // Production domains
  'http://med-link.cn',
  'http://www.med-link.cn',
  'http://admin.med-link.cn',
  'https://med-link.cn',
  'https://www.med-link.cn',
  'https://admin.med-link.cn'
]

app.use((req, res, next) => {
  const origin = req.headers.origin
  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, X-Api-Key')
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Max-Age', '86400')

  if (req.method === 'OPTIONS') {
    return res.status(204).end()
  }
  next()
})

// JSON 解析（带大小限制）
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true, limit: '1mb' }))

// ============================================
// API 速率限制
// ============================================
// 全局 API 限制
app.use('/api', apiLimiter)

// 认证接口严格限制
app.use('/api/auth/login', strictLimiter)
app.use('/api/auth/register', strictLimiter)
app.use('/api/auth/forgot-password', strictLimiter)
app.use('/api/auth/reset-password', strictLimiter)
app.use('/api/auth/send-register-code', authLimiter)

// ============================================
// Health check（无限制）
// ============================================
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    database: 'json-file',
    security: {
      rateLimit: 'enabled',
      securityHeaders: 'enabled',
      cors: 'enabled'
    }
  })
})

// ============================================
// Routes
// ============================================
app.use('/api/auth', authRoutes)
app.use('/api/consultations', consultationRoutes)
app.use('/api/memberships', membershipRoutes)
app.use('/api/membership-plans', membershipPlanRoutes)
app.use('/api/users', userRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/services', servicesRoutes)
app.use('/api/packages', packagesRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/content', contentRoutes)

// ============================================
// 错误处理
// ============================================

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: `Endpoint ${req.method} ${req.path} does not exist`,
    availableEndpoints: [
      '/api/health',
      '/api/auth/*',
      '/api/consultations/*',
      '/api/memberships/*',
      '/api/membership-plans/*',
      '/api/users/*',
      '/api/profile/*',
      '/api/services/*',
      '/api/packages/*',
      '/api/orders/*',
      '/api/content/*'
    ]
  })
})

// Global error handler
app.use((err, req, res, next) => {
  console.error('Error:', err)

  // 处理 JSON 解析错误
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON',
      message: 'Request body contains invalid JSON'
    })
  }

  // 处理请求体过大
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Request too large',
      message: 'Request body exceeds size limit (1MB)'
    })
  }

  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  })
})

// ============================================
// Start server
// ============================================
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n✅ Health Residency API running on http://0.0.0.0:${PORT}`)
  console.log(`   Health: http://0.0.0.0:${PORT}/api/health`)
  console.log(`   Auth:   http://0.0.0.0:${PORT}/api/auth`)
  console.log(`   Consultations: http://0.0.0.0:${PORT}/api/consultations`)
  console.log(`   Content: http://0.0.0.0:${PORT}/api/content/messages\n`)
  console.log(`🔒 Security: Rate limiting enabled, Security headers enabled`)
  console.log(`   WSL IP:  http://172.29.208.82:${PORT}\n`)
})

module.exports = app