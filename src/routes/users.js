/**
 * User Routes - Admin user management
 * All field names use camelCase consistently
 */
const { authMiddleware } = require('../middleware/auth')
const { users, consultations, memberships } = require('../lib/db')

const router = require('express').Router()

// GET /api/users (admin)
router.get('/', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Forbidden: Admin only' })
  }
  
  const { role, limit = 20, offset = 0 } = req.query
  
  const list = users.list({ role, limit: parseInt(limit), offset: parseInt(offset) })
  const total = users.count({ role })
  
  res.json({
    success: true,
    users: list,
    pagination: { total, limit: parseInt(limit), offset: parseInt(offset) }
  })
})

// GET /api/users/:id
router.get('/:id', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.id !== req.params.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const user = users.getById(req.params.id)
  
  if (!user) {
    return res.status(404).json({ error: 'User not found' })
  }
  
  const userConsultations = consultations.list({ userId: user.id, limit: 5 })
  const userMemberships = memberships.list({ userId: user.id, limit: 5 })
  
  res.json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      language: user.language,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt,
      consultations: userConsultations,
      memberships: userMemberships
    }
  })
})

// GET /api/users/:id/consultations - 获取用户咨询记录
router.get('/:id/consultations', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.id !== req.params.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const { limit = 20, offset = 0 } = req.query
  const list = consultations.list({ userId: req.params.id, limit: parseInt(limit), offset: parseInt(offset) })
  
  res.json({
    success: true,
    consultations: list,
    pagination: { total: list.length, limit: parseInt(limit), offset: parseInt(offset) }
  })
})

// GET /api/users/:id/orders - 获取用户订单
router.get('/:id/orders', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.id !== req.params.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const { limit = 20, offset = 0, status } = req.query
  const { orders } = require('../lib/db')
  
  const list = orders.list({ userId: req.params.id, status, limit: parseInt(limit), offset: parseInt(offset) })
  const total = orders.count({ userId: req.params.id, status })
  
  res.json({
    success: true,
    orders: list,
    pagination: { total, limit: parseInt(limit), offset: parseInt(offset) }
  })
})

// PUT /api/users/:id - 更新用户信息
router.put('/:id', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.id !== req.params.id) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const { name, phone, language, role } = req.body
  const updates = {}
  
  if (name) updates.name = name
  if (phone !== undefined) updates.phone = phone
  if (language) updates.language = language
  if (role && req.user.role === 'ADMIN') updates.role = role
  
  const updated = users.update(req.params.id, updates)
  
  if (!updated) {
    return res.status(404).json({ error: 'User not found' })
  }
  
  res.json({
    success: true,
    message: 'User updated successfully',
    user: {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      phone: updated.phone,
      role: updated.role,
      language: updated.language,
      updatedAt: updated.updatedAt
    }
  })
})

module.exports = router