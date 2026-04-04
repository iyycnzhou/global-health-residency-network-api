// Health Residency Network API - Main Entry
require('dotenv').config()
const express = require('express')
const cors = require('cors')

const authRoutes = require('./routes/auth')
const consultationRoutes = require('./routes/consultations')
const membershipRoutes = require('./routes/memberships')
const membershipPlanRoutes = require('./routes/membershipPlans')
const userRoutes = require('./routes/users')
const profileRoutes = require('./routes/profile')
const servicesRoutes = require('./routes/services')
const packagesRoutes = require('./routes/packages')
const orderRoutes = require('./routes/orders')

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://172.29.208.82:5173',
    'http://172.29.208.82:3000',
    'http://host.docker.internal:5173',
    // Production domains
    'http://med-link.cn',
    'http://www.med-link.cn',
    'http://admin.med-link.cn'
  ],
  credentials: true
}))
app.use(express.json())

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    database: 'json-file'
  })
})

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/consultations', consultationRoutes)
app.use('/api/memberships', membershipRoutes)
app.use('/api/membership-plans', membershipPlanRoutes)
app.use('/api/users', userRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/services', servicesRoutes)
app.use('/api/packages', packagesRoutes)
app.use('/api/orders', orderRoutes)

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' })
})

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err)
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  })
})

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n✅ Health Residency API running on http://0.0.0.0:${PORT}`)
  console.log(`   Health: http://0.0.0.0:${PORT}/api/health`)
  console.log(`   Auth:   http://0.0.0.0:${PORT}/api/auth`)
  console.log(`   Consultations: http://0.0.0.0:${PORT}/api/consultations\n`)
  console.log(`   WSL IP:  http://172.29.208.82:${PORT}\n`)
})

module.exports = app