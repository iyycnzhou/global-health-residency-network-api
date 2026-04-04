/**
 * Consultation Routes - Enhanced for frontend business needs
 * All field names use camelCase consistently
 */
const { v4: uuidv4 } = require('uuid')
const { authMiddleware, optionalAuth } = require('../middleware/auth')
const { requireApiKey, apiKeyOrAuth } = require('../middleware/apiKey')
const { validateEmail, validatePhone, sanitizeInput } = require('../lib/validation')
const { consultations, assessments } = require('../lib/db')

const router = require('express').Router()

// ============================================
// POST /api/consultations/quick - 预约咨询（需要 API Key）
// ============================================
router.post('/quick', requireApiKey, optionalAuth, (req, res) => {
  const { name, email, phone, direction, description } = req.body

  if (!name || !email) {
    return res.status(400).json({ error: 'Missing required fields: name, email' })
  }

  const cleanEmail = sanitizeInput(email).toLowerCase()
  if (!validateEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Invalid email format' })
  }

  const directionMap = {
    'residency': 'RESIDENCY',
    'medical': 'MEDICAL',
    'family': 'FAMILY',
    'tcm': 'RECOVERY',
    'other': 'OTHER'
  }

  const serviceType = direction && directionMap[direction]
    ? directionMap[direction]
    : null

  try {
    const consultation = consultations.create({
      id: uuidv4(),
      name: sanitizeInput(name),
      email: cleanEmail,
      phone: phone ? sanitizeInput(phone) : null,
      serviceType,
      message: description ? sanitizeInput(description) : null,
      consentGiven: true,
      userId: req.user?.id || null
    })

    res.status(201).json({
      success: true,
      message: 'Consultation submitted successfully',
      consultation: {
        id: consultation.id,
        name: consultation.name,
        email: consultation.email,
        status: consultation.status,
        createdAt: consultation.createdAt
      }
    })

  } catch (err) {
    console.error('Create quick consultation error:', err)
    res.status(500).json({ error: 'Failed to submit consultation' })
  }
})

// ============================================
// POST /api/consultations/assessment - 需求评估（需要 API Key）
// ============================================
router.post('/assessment', requireApiKey, optionalAuth, (req, res) => {
  const { name, email, phone, type, healthStatus, stayDuration, familyAccompanied, priorities, outputFormat } = req.body

  if (!name || !email || !phone) {
    return res.status(400).json({ error: 'Missing required fields: name, email, phone' })
  }

  const cleanEmail = sanitizeInput(email).toLowerCase()
  if (!validateEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Invalid email format' })
  }

  if (phone && !validatePhone(sanitizeInput(phone))) {
    return res.status(400).json({ error: 'Invalid phone format' })
  }

  const typeMap = {
    'personal': 'PERSONAL',
    'family': 'FAMILY',
    'recovery': 'RECOVERY',
    'senior': 'SENIOR'
  }

  const stayDurationMap = {
    'short': 'SHORT',
    'mid': 'MID',
    'long': 'LONG'
  }

  const familyMap = {
    'alone': 'ALONE',
    'withFamily': 'WITH_FAMILY'
  }

  const outputMap = {
    'report': 'REPORT',
    'call': 'CALL'
  }

  try {
    const assessment = assessments.create({
      id: uuidv4(),
      name: sanitizeInput(name),
      email: cleanEmail,
      phone: sanitizeInput(phone),
      type: type && typeMap[type] ? typeMap[type] : 'PERSONAL',
      healthStatus: healthStatus ? sanitizeInput(healthStatus) : null,
      stayDuration: stayDuration && stayDurationMap[stayDuration] ? stayDurationMap[stayDuration] : 'SHORT',
      familyAccompanied: familyAccompanied && familyMap[familyAccompanied] ? familyMap[familyAccompanied] : 'ALONE',
      priorities: priorities || [],
      outputFormat: outputFormat && outputMap[outputFormat] ? outputMap[outputFormat] : 'REPORT',
      userId: req.user?.id || null
    })

    res.status(201).json({
      success: true,
      message: 'Assessment submitted successfully',
      assessment: {
        id: assessment.id,
        name: assessment.name,
        email: assessment.email,
        type: assessment.type,
        status: assessment.status,
        createdAt: assessment.createdAt
      }
    })

  } catch (err) {
    console.error('Create assessment error:', err)
    res.status(500).json({ error: 'Failed to submit assessment' })
  }
})

// ============================================
// GET /api/consultations/assessments (admin/staff)
// ============================================
router.get('/assessments', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden: Admin or Staff required' })
  }

  const { status, type, limit = 20, offset = 0 } = req.query

  const list = assessments.list({ status, type, limit: parseInt(limit), offset: parseInt(offset) })
  const total = assessments.count({ status, type })

  res.json({
    success: true,
    assessments: list,
    pagination: { total, limit: parseInt(limit), offset: parseInt(offset) }
  })
})

// ============================================
// GET /api/consultations/assessments/my
// ============================================
router.get('/assessments/my', authMiddleware, (req, res) => {
  const list = assessments.list({ userId: req.user.id, limit: 20 })
  res.json({ success: true, assessments: list })
})

// Valid enums
const VALID_SERVICE_TYPES = ['RESIDENCY', 'MEDICAL', 'FAMILY', 'RECOVERY', 'OTHER']
const VALID_IDENTITY_TYPES = ['INDIVIDUAL', 'FAMILY', 'CORPORATE']
const VALID_CONTACT_METHODS = ['EMAIL', 'PHONE', 'WECHAT']
const VALID_BUDGET_RANGES = ['LOW', 'MEDIUM', 'HIGH', 'CUSTOM']
const VALID_DURATION_RANGES = ['SHORT', 'MEDIUM', 'LONG', 'CUSTOM']
const VALID_STATUSES = ['PENDING', 'REVIEWING', 'REPLIED', 'CLOSED']

// POST /api/consultations
router.post('/', optionalAuth, (req, res) => {
  const { name, email, phone, country, region, identityType, preferredContact, service, budget, duration, configuratorData, consent, message } = req.body
  
  if (!name || !email) {
    return res.status(400).json({ error: 'Missing required fields: name, email' })
  }
  
  const cleanEmail = sanitizeInput(email).toLowerCase()
  if (!validateEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Invalid email format' })
  }
  
  const serviceType = service && VALID_SERVICE_TYPES.includes(service.toUpperCase()) 
    ? service.toUpperCase() 
    : null
  
  try {
    const consultation = consultations.create({
      id: uuidv4(),
      name: sanitizeInput(name),
      email: cleanEmail,
      phone: phone ? sanitizeInput(phone) : null,
      country: country ? sanitizeInput(country) : null,
      region: region ? sanitizeInput(region) : null,
      identityType: identityType && VALID_IDENTITY_TYPES.includes(identityType.toUpperCase())
        ? identityType.toUpperCase() : null,
      preferredContact: preferredContact && VALID_CONTACT_METHODS.includes(preferredContact.toUpperCase())
        ? preferredContact.toUpperCase() : 'EMAIL',
      serviceType,
      budget: budget && VALID_BUDGET_RANGES.includes(budget.toUpperCase())
        ? budget.toUpperCase() : null,
      duration: duration && VALID_DURATION_RANGES.includes(duration.toUpperCase())
        ? duration.toUpperCase() : null,
      configuratorData: configuratorData || null,
      consentGiven: consent === true,
      message: message ? sanitizeInput(message) : null,
      userId: req.user?.id || null
    })
    
    res.status(201).json({
      success: true,
      message: 'Consultation submitted successfully',
      consultation: {
        id: consultation.id,
        name: consultation.name,
        email: consultation.email,
        phone: consultation.phone,
        country: consultation.country,
        region: consultation.region,
        identityType: consultation.identityType,
        preferredContact: consultation.preferredContact,
        serviceType: consultation.serviceType,
        budget: consultation.budget,
        duration: consultation.duration,
        status: consultation.status,
        createdAt: consultation.createdAt
      }
    })
    
  } catch (err) {
    console.error('Create consultation error:', err)
    res.status(500).json({ error: 'Failed to submit consultation' })
  }
})

// GET /api/consultations (admin/staff)
router.get('/', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden: Admin or Staff required' })
  }
  
  const { status, serviceType, limit = 20, offset = 0 } = req.query
  
  const list = consultations.list({ status, serviceType, limit: parseInt(limit), offset: parseInt(offset) })
  const total = consultations.count({ status, serviceType })
  
  res.json({
    success: true,
    consultations: list,
    pagination: { total, limit: parseInt(limit), offset: parseInt(offset) }
  })
})

// GET /api/consultations/my
router.get('/my', authMiddleware, (req, res) => {
  const list = consultations.list({ userId: req.user.id, limit: 20 })
  res.json({ success: true, consultations: list })
})

// GET /api/consultations/:id
router.get('/:id', authMiddleware, (req, res) => {
  const consultation = consultations.getById(req.params.id)
  
  if (!consultation) {
    return res.status(404).json({ error: 'Consultation not found' })
  }
  
  const isOwner = consultation.userId === req.user.id
  const isStaff = req.user.role === 'ADMIN' || req.user.role === 'STAFF'
  
  if (!isOwner && !isStaff) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  res.json({ success: true, consultation })
})

// PUT /api/consultations/:id (admin/staff)
router.put('/:id', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const { status, notes, assignedTo } = req.body
  
  if (status && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' })
  }
  
  const consultation = consultations.getById(req.params.id)
  if (!consultation) {
    return res.status(404).json({ error: 'Consultation not found' })
  }
  
  try {
    const updateData = {}
    if (status) {
      updateData.status = status
      if (status === 'REPLIED') updateData.repliedAt = new Date().toISOString()
    }
    if (notes) updateData.notes = sanitizeInput(notes)
    if (assignedTo) updateData.assignedTo = assignedTo
    
    const updated = consultations.update(consultation.id, updateData)
    
    res.json({ success: true, consultation: updated })
    
  } catch (err) {
    console.error('Update error:', err)
    res.status(500).json({ error: 'Failed to update consultation' })
  }
})

// POST /api/consultations/:id/notes (admin/staff) - 添加备注
router.post('/:id/notes', authMiddleware, (req, res) => {
  if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden' })
  }
  
  const { content } = req.body
  
  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Note content required' })
  }
  
  const consultation = consultations.getById(req.params.id)
  if (!consultation) {
    return res.status(404).json({ error: 'Consultation not found' })
  }
  
  try {
    // 初始化 notes 数组（如果不存在）
    const existingNotes = consultation.notesArr || []
    
    const newNote = {
      id: uuidv4(),
      content: sanitizeInput(content),
      authorId: req.user.id,
      authorName: req.user.name,
      createdAt: new Date().toISOString()
    }
    
    const updatedNotes = [...existingNotes, newNote]
    
    const updated = consultations.update(consultation.id, { notesArr: updatedNotes })
    
    res.json({ success: true, note: newNote, consultation: updated })
    
  } catch (err) {
    console.error('Add note error:', err)
    res.status(500).json({ error: 'Failed to add note' })
  }
})

module.exports = router