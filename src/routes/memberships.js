/**
 * Membership Routes
 * All field names use camelCase consistently
 */
const { v4: uuidv4 } = require('uuid')
const { authMiddleware } = require('../middleware/auth')
const { sanitizeInput } = require('../lib/validation')
const { memberships } = require('../lib/db')

const router = require('express').Router()

const VALID_TIERS = ['BASIC', 'FAMILY', 'CUSTOM']
const VALID_STATUSES = ['APPLIED', 'REVIEWING', 'APPROVED', 'ACTIVE', 'EXPIRED', 'CANCELLED']

// POST /api/memberships
router.post('/', authMiddleware, (req, res) => {
  const { tier, notes } = req.body
  
  if (!tier || !VALID_TIERS.includes(tier)) {
    return res.status(400).json({ error: 'Invalid tier. Must be BASIC, FAMILY, or CUSTOM' })
  }
  
  const existing = memberships.findFirst({
    userId: req.user.id,
    statuses: ['APPLIED', 'REVIEWING', 'APPROVED', 'ACTIVE']
  })
  
  if (existing) {
    return res.status(409).json({ 
      error: 'You already have an active membership application',
      membership: {
        id: existing.id,
        tier: existing.tier,
        status: existing.status,
        createdAt: existing.createdAt
      }
    })
  }
  
  try {
    const membership = memberships.create({
      id: uuidv4(),
      userId: req.user.id,
      tier,
      notes: notes ? sanitizeInput(notes) : null
    })
    
    res.status(201).json({
      success: true,
      message: 'Membership application submitted',
      membership: {
        id: membership.id,
        tier: membership.tier,
        status: membership.status,
        createdAt: membership.createdAt
      }
    })
    
  } catch (err) {
    console.error('Create membership error:', err)
    res.status(500).json({ error: 'Failed to apply for membership' })
  }
})

// GET /api/memberships (admin/staff)
router.get('/', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const { status, limit = 20, offset = 0 } = req.query
  
  const list = memberships.list({ status, limit: parseInt(limit), offset: parseInt(offset) })
  const total = memberships.count({ status })
  
  res.json({
    success: true,
    memberships: list.map(m => ({
      id: m.id,
      tier: m.tier,
      status: m.status,
      notes: m.notes,
      createdAt: m.createdAt,
      startDate: m.startDate,
      endDate: m.endDate,
      user: m.user ? {
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        phone: m.user.phone,
        language: m.user.language
      } : null
    })),
    pagination: { total, limit: parseInt(limit), offset: parseInt(offset) }
  })
})

// GET /api/memberships/my
router.get('/my', authMiddleware, (req, res) => {
  const list = memberships.list({ userId: req.user.id })
  res.json({ success: true, memberships: list })
})

// PUT /api/memberships/:id (admin)
router.put('/:id', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Forbidden: Admin only' })
  }
  
  const { status, startDate, endDate, adminNotes } = req.body
  
  if (status && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' })
  }
  
  const membership = memberships.getById(req.params.id)
  if (!membership) {
    return res.status(404).json({ error: 'Membership not found' })
  }
  
  try {
    const updateData = {}
    if (status) {
      updateData.status = status
      if (status === 'APPROVED') updateData.approvedAt = new Date().toISOString()
    }
    if (startDate) updateData.startDate = new Date(startDate).toISOString()
    if (endDate) updateData.endDate = new Date(endDate).toISOString()
    if (adminNotes) updateData.adminNotes = sanitizeInput(adminNotes)
    
    const updated = memberships.update(membership.id, updateData)
    
    res.json({ success: true, membership: updated })
    
  } catch (err) {
    console.error('Update error:', err)
    res.status(500).json({ error: 'Failed to update membership' })
  }
})

module.exports = router