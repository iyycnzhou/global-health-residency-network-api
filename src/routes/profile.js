/**
 * Profile Routes - User profile management
 * All field names use camelCase consistently
 */
const { authMiddleware } = require('../middleware/auth')
const { users, orders } = require('../lib/db')
const bcrypt = require('bcryptjs')

const router = require('express').Router()

// GET /api/profile - Get current user profile
router.get('/', authMiddleware, (req, res) => {
  const user = users.getById(req.user.id)

  if (!user) {
    return res.status(404).json({
      success: false,
      error: 'User not found'
    })
  }

  res.json({
    success: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      avatar: user.avatar,
      language: user.language,
      role: user.role,
      providers: user.providers,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt
    }
  })
})

// PUT /api/profile - Update current user profile
router.put('/', authMiddleware, async (req, res) => {
  try {
    const { name, phone, language } = req.body

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Name is required',
        field: 'name'
      })
    }

    if (phone && phone.trim() !== '' && !/^1[3-9]\d{9}$/.test(phone.trim())) {
      return res.status(400).json({
        success: false,
        error: 'Invalid phone number',
        field: 'phone'
      })
    }

    const updateData = {
      name: name.trim(),
      phone: phone ? phone.trim() : null,
      language: language === 'EN' || language === 'en' ? 'EN' : 'ZH'
    }

    const updatedUser = users.update(req.user.id, updateData)

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      })
    }

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
        phone: updatedUser.phone,
        avatar: updatedUser.avatar,
        language: updatedUser.language,
        role: updatedUser.role,
        providers: updatedUser.providers,
        emailVerified: updatedUser.emailVerified,
        createdAt: updatedUser.createdAt,
        updatedAt: updatedUser.updatedAt,
        lastLoginAt: updatedUser.lastLoginAt
      }
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    })
  }
})

// POST /api/profile/change-password - Change user password
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        error: 'Current password and new password are required',
        field: !currentPassword ? 'currentPassword' : 'newPassword'
      })
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'New password must be at least 6 characters',
        field: 'newPassword'
      })
    }

    const user = users.getById(req.user.id)

    if (!user || !user.passwordHash) {
      return res.status(400).json({
        success: false,
        error: 'User not found or invalid password setup',
        field: 'currentPassword'
      })
    }

    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash)

    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        error: 'Current password is incorrect',
        field: 'currentPassword'
      })
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10)

    users.update(req.user.id, { passwordHash: newPasswordHash })

    res.json({
      success: true,
      message: 'Password changed successfully'
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    })
  }
})

// GET /api/profile/orders - Get current user orders
router.get('/orders', authMiddleware, (req, res) => {
  try {
    const { status, limit = 20, offset = 0 } = req.query

    const ordersList = orders.list({
      userId: req.user.id,
      status: status,
      limit: parseInt(limit),
      offset: parseInt(offset)
    })

    const total = orders.count({
      userId: req.user.id,
      status: status
    })

    res.json({
      success: true,
      orders: ordersList,
      pagination: {
        total,
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    })
  }
})


module.exports = router