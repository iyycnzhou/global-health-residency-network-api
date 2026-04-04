/**
 * Order Routes - Admin order management
 * All field names use camelCase consistently
 */
const { authMiddleware } = require('../middleware/auth')
const { orders, users } = require('../lib/db')

const router = require('express').Router()

// Valid order statuses
const VALID_STATUSES = ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled', 'refunded']

// GET /api/orders (admin/staff)
router.get('/', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden: Admin or Staff required' })
  }
  
  const { status, userId, serviceType, limit = 20, offset = 0 } = req.query
  
  const list = orders.list({ status, userId, serviceType, limit: parseInt(limit), offset: parseInt(offset) })
  const total = orders.count({ status, userId, serviceType })
  
  // Attach user info to each order
  const ordersWithUser = list.map(order => {
    const user = users.getById(order.userId)
    return {
      ...order,
      user: user ? {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone
      } : null
    }
  })
  
  res.json({
    success: true,
    orders: ordersWithUser,
    pagination: { total, limit: parseInt(limit), offset: parseInt(offset) }
  })
})

// GET /api/orders/:id
router.get('/:id', authMiddleware, (req, res) => {
  const order = orders.getById(req.params.id)
  
  if (!order) {
    return res.status(404).json({ error: 'Order not found' })
  }
  
  const isOwner = order.userId === req.user.id
  const isStaff = req.user.role === 'ADMIN' || req.user.role === 'STAFF'
  
  if (!isOwner && !isStaff) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const user = users.getById(order.userId)
  
  res.json({
    success: true,
    order: {
      ...order,
      user: user ? {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role
      } : null
    }
  })
})

// PUT /api/orders/:id (admin/staff) - Update order status
router.put('/:id', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const { status, notes, metadata } = req.body
  
  if (status && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ 
      error: 'Invalid status',
      validStatuses: VALID_STATUSES
    })
  }
  
  const order = orders.getById(req.params.id)
  if (!order) {
    return res.status(404).json({ error: 'Order not found' })
  }
  
  try {
    const updateData = {}
    if (status) updateData.status = status
    if (notes !== undefined) updateData.notes = notes
    if (metadata) updateData.metadata = { ...order.metadata, ...metadata }
    
    const updated = orders.update(order.id, updateData)
    
    const user = users.getById(updated.userId)
    
    res.json({
      success: true,
      message: 'Order updated successfully',
      order: {
        ...updated,
        user: user ? {
          id: user.id,
          name: user.name,
          email: user.email
        } : null
      }
    })
    
  } catch (err) {
    console.error('Update order error:', err)
    res.status(500).json({ error: 'Failed to update order' })
  }
})

// POST /api/orders/:id/refund (admin only) - Process refund
router.post('/:id/refund', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Forbidden: Admin only' })
  }
  
  const { reason, refundAmount } = req.body
  
  if (!reason) {
    return res.status(400).json({ error: 'Refund reason required' })
  }
  
  const order = orders.getById(req.params.id)
  if (!order) {
    return res.status(404).json({ error: 'Order not found' })
  }
  
  // Check if order can be refunded
  if (order.status === 'refunded') {
    return res.status(400).json({ error: 'Order already refunded' })
  }
  
  if (order.status === 'cancelled') {
    return res.status(400).json({ error: 'Cannot refund cancelled order' })
  }
  
  try {
    const actualRefundAmount = refundAmount || order.amount
    
    const updated = orders.update(order.id, {
      status: 'refunded',
      notes: `退款原因: ${reason}`,
      metadata: {
        ...order.metadata,
        refundReason: reason,
        refundAmount: actualRefundAmount,
        refundedAt: new Date().toISOString(),
        refundedBy: req.user.id
      }
    })
    
    const user = users.getById(updated.userId)
    
    res.json({
      success: true,
      message: 'Refund processed successfully',
      order: {
        ...updated,
        user: user ? {
          id: user.id,
          name: user.name,
          email: user.email
        } : null
      },
      refund: {
        amount: actualRefundAmount,
        currency: order.currency,
        reason: reason
      }
    })
    
  } catch (err) {
    console.error('Refund error:', err)
    res.status(500).json({ error: 'Failed to process refund' })
  }
})

module.exports = router