/**
 * MySQL Database - Production Implementation
 * 
 * All fields use camelCase naming convention throughout the system.
 * Supports multiple auth providers and password reset flow.
 * 
 * Database: health_residency
 * Host: localhost
 * Port: 3306
 */

const mysql = require('mysql2/promise')
require('dotenv').config()

// Connection pool
let pool = null

function getPool() {
  if (!pool) {
    // 强制要求生产环境配置数据库密码
    const dbPassword = process.env.DB_PASSWORD
    if (!dbPassword && process.env.NODE_ENV === 'production') {
      throw new Error('DB_PASSWORD must be set in production environment')
    }
    
    pool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'vitares',
      password: dbPassword || 'dev-password-not-for-production',
      database: process.env.DB_NAME || 'health_residency',
      port: process.env.DB_PORT || 3306,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0
    })
  }
  return pool
}

async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params)
  return rows
}

function timestamp() {
  return new Date().toISOString()
}

function toMySQLDate(isoDate) {
  if (!isoDate) return null
  return isoDate.replace('T', ' ').replace('Z', '')
}

function generateId() {
  return require('uuid').v4()
}

// ============================================
// Users - Multi-provider auth support
// ============================================
const users = {
  async create(data) {
    const user = {
      id: data.id || generateId(),
      email: data.email || null,
      phone: data.phone || null,
      passwordHash: data.passwordHash || null,
      name: data.name,
      avatar: data.avatar || null,
      role: data.role || 'CLIENT',
      language: data.language || 'ZH',
      providers: JSON.stringify(data.providers || []),
      providerIds: JSON.stringify(data.providerIds || {}),
      emailVerified: data.emailVerified || false,
      emailVerifiedAt: toMySQLDate(data.emailVerifiedAt),
      createdAt: toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp()),
      lastLoginAt: null,
      lastLoginProvider: null
    }
    
    await query(
      `INSERT INTO users (id, email, phone, passwordHash, name, avatar, role, language, providers, providerIds, emailVerified, emailVerifiedAt, createdAt, updatedAt, lastLoginAt, lastLoginProvider)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Object.values(user)
    )
    
    return this.getById(user.id)
  },
  
  async getById(id) {
    const rows = await query('SELECT * FROM users WHERE id = ?', [id])
    const user = rows[0]
    if (!user) return null
    
    // mysql2 auto-parses JSON fields, check type before parsing
    user.providers = typeof user.providers === 'string' ? JSON.parse(user.providers) : (user.providers || [])
    user.providerIds = typeof user.providerIds === 'string' ? JSON.parse(user.providerIds) : (user.providerIds || {})
    return user
  },
  
  async getByEmail(email) {
    const rows = await query('SELECT * FROM users WHERE email = ?', [email.toLowerCase()])
    const user = rows[0]
    if (!user) return null
    
    // mysql2 auto-parses JSON fields, check type before parsing
    user.providers = typeof user.providers === 'string' ? JSON.parse(user.providers) : (user.providers || [])
    user.providerIds = typeof user.providerIds === 'string' ? JSON.parse(user.providerIds) : (user.providerIds || {})
    return user
  },
  
  async getByPhone(phone) {
    const rows = await query('SELECT * FROM users WHERE phone = ?', [phone])
    const user = rows[0]
    if (!user) return null
    
    // mysql2 auto-parses JSON fields, check type before parsing
    user.providers = typeof user.providers === 'string' ? JSON.parse(user.providers) : (user.providers || [])
    user.providerIds = typeof user.providerIds === 'string' ? JSON.parse(user.providerIds) : (user.providerIds || {})
    return user
  },
  
  async getByProvider(provider, providerId) {
    const rows = await query('SELECT * FROM users')
    const user = rows.find(u => {
      // mysql2 auto-parses JSON fields, check type before parsing
      const providers = typeof u.providers === 'string' ? JSON.parse(u.providers) : (u.providers || [])
      const providerIds = typeof u.providerIds === 'string' ? JSON.parse(u.providerIds) : (u.providerIds || {})
      return providers.includes(provider) && providerIds[provider.toLowerCase()] === providerId
    })
    if (!user) return null
    
    // mysql2 auto-parses JSON fields, check type before parsing
    user.providers = typeof user.providers === 'string' ? JSON.parse(user.providers) : (user.providers || [])
    user.providerIds = typeof user.providerIds === 'string' ? JSON.parse(user.providerIds) : (user.providerIds || {})
    return user
  },
  
  async update(id, data) {
    const user = await this.getById(id)
    if (!user) return null
    
    const updates = []
    const values = []
    
    if (data.email !== undefined) { updates.push('email = ?'); values.push(data.email) }
    if (data.phone !== undefined) { updates.push('phone = ?'); values.push(data.phone) }
    if (data.passwordHash !== undefined) { updates.push('passwordHash = ?'); values.push(data.passwordHash) }
    if (data.name !== undefined) { updates.push('name = ?'); values.push(data.name) }
    if (data.avatar !== undefined) { updates.push('avatar = ?'); values.push(data.avatar) }
    if (data.role !== undefined) { updates.push('role = ?'); values.push(data.role) }
    if (data.language !== undefined) { updates.push('language = ?'); values.push(data.language) }
    if (data.providers !== undefined) { updates.push('providers = ?'); values.push(JSON.stringify(data.providers)) }
    if (data.providerIds !== undefined) { updates.push('providerIds = ?'); values.push(JSON.stringify(data.providerIds)) }
    if (data.emailVerified !== undefined) { updates.push('emailVerified = ?'); values.push(data.emailVerified) }
    if (data.emailVerifiedAt !== undefined) { updates.push('emailVerifiedAt = ?'); values.push(toMySQLDate(data.emailVerifiedAt)) }
    if (data.lastLoginAt !== undefined) { updates.push('lastLoginAt = ?'); values.push(toMySQLDate(data.lastLoginAt)) }
    if (data.lastLoginProvider !== undefined) { updates.push('lastLoginProvider = ?'); values.push(data.lastLoginProvider) }
    
    if (updates.length === 0) return user
    
    updates.push('updatedAt = ?')
    values.push(toMySQLDate(timestamp()))
    values.push(id)
    
    await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values)
    return this.getById(id)
  },
  
  async addProvider(id, provider, providerId) {
    const user = await this.getById(id)
    if (!user) return null
    
    if (!user.providers.includes(provider)) {
      user.providers.push(provider)
    }
    if (!user.providerIds) user.providerIds = {}
    user.providerIds[provider.toLowerCase()] = providerId
    
    await this.update(id, { providers: user.providers, providerIds: user.providerIds })
    return this.getById(id)
  },
  
  async list(options = {}) {
    let sql = 'SELECT id, name, email, phone, avatar, role, language, providers, emailVerified, createdAt, lastLoginAt FROM users'
    const params = []
    
    if (options.role) {
      sql += ' WHERE role = ?'
      params.push(options.role)
    }
    
    sql += ' LIMIT ? OFFSET ?'
    params.push(options.limit || 20, options.offset || 0)
    
    const rows = await query(sql, params)
    return rows.map(u => ({
      ...u,
      // mysql2 auto-parses JSON fields, check type before parsing
      providers: typeof u.providers === 'string' ? JSON.parse(u.providers) : (u.providers || [])
    }))
  },
  
  async count(options = {}) {
    let sql = 'SELECT COUNT(*) as count FROM users'
    const params = []
    
    if (options.role) {
      sql += ' WHERE role = ?'
      params.push(options.role)
    }
    
    const rows = await query(sql, params)
    return rows[0].count
  }
}

// ============================================
// Reset Tokens - Password reset flow
// ============================================
const resetTokens = {
  async create(userId, token, expiresHours = 24) {
    const resetToken = {
      id: generateId(),
      userId,
      token,
      expiresAt: toMySQLDate(new Date(Date.now() + expiresHours * 60 * 60 * 1000).toISOString()),
      usedAt: null,
      createdAt: toMySQLDate(timestamp())
    }
    
    await query(
      `INSERT INTO resetTokens (id, userId, token, expiresAt, usedAt, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      Object.values(resetToken)
    )
    return resetToken
  },
  
  async getByToken(token) {
    const rows = await query('SELECT * FROM resetTokens WHERE token = ? AND usedAt IS NULL', [token])
    const resetToken = rows[0]
    if (!resetToken) return null
    
    if (new Date(resetToken.expiresAt) < new Date()) {
      return null
    }
    
    return resetToken
  },
  
  async markUsed(id) {
    await query('UPDATE resetTokens SET usedAt = ? WHERE id = ?', [toMySQLDate(timestamp()), id])
    return true
  },
  
  async deleteByUser(userId) {
    await query('DELETE FROM resetTokens WHERE userId = ?', [userId])
  }
}

// ============================================
// Consultations
// ============================================
const consultations = {
  async create(data) {
    const consultation = {
      id: data.id || generateId(),
      name: data.name,
      email: data.email,
      phone: data.phone || null,
      country: data.country || null,
      region: data.region || null,
      identityType: data.identityType || null,
      preferredContact: data.preferredContact || 'EMAIL',
      serviceType: data.serviceType || null,
      budget: data.budget || null,
      duration: data.duration || null,
      configuratorData: JSON.stringify(data.configuratorData || null),
      consentGiven: data.consentGiven || false,
      consentTimestamp: data.consentGiven ? toMySQLDate(timestamp()) : null,
      message: data.message || null,
      status: 'PENDING',
      notes: null,
      notesArr: JSON.stringify([]),
      assignedTo: null,
      userId: data.userId || null,
      createdAt: toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp()),
      repliedAt: null
    }
    
    await query(
      `INSERT INTO consultations (id, name, email, phone, country, region, identityType, preferredContact, serviceType, budget, duration, configuratorData, consentGiven, consentTimestamp, message, status, notes, notesArr, assignedTo, userId, createdAt, updatedAt, repliedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Object.values(consultation)
    )
    return this.getById(consultation.id)
  },
  
  async getById(id) {
    const rows = await query('SELECT * FROM consultations WHERE id = ?', [id])
    const c = rows[0]
    if (!c) return null
    
    // mysql2 auto-parses JSON fields, check type before parsing
    c.configuratorData = typeof c.configuratorData === 'string' ? JSON.parse(c.configuratorData) : (c.configuratorData || null)
    c.notesArr = typeof c.notesArr === 'string' ? JSON.parse(c.notesArr) : (c.notesArr || [])
    return c
  },
  
  async update(id, data) {
    const consultation = await this.getById(id)
    if (!consultation) return null
    
    const updates = []
    const values = []
    
    if (data.name !== undefined) { updates.push('name = ?'); values.push(data.name) }
    if (data.email !== undefined) { updates.push('email = ?'); values.push(data.email) }
    if (data.phone !== undefined) { updates.push('phone = ?'); values.push(data.phone) }
    if (data.status !== undefined) { updates.push('status = ?'); values.push(data.status) }
    if (data.notes !== undefined) { updates.push('notes = ?'); values.push(data.notes) }
    if (data.notesArr !== undefined) { updates.push('notesArr = ?'); values.push(JSON.stringify(data.notesArr)) }
    if (data.assignedTo !== undefined) { updates.push('assignedTo = ?'); values.push(data.assignedTo) }
    if (data.repliedAt !== undefined) { updates.push('repliedAt = ?'); values.push(toMySQLDate(data.repliedAt)) }
    if (data.serviceType !== undefined) { updates.push('serviceType = ?'); values.push(data.serviceType) }
    if (data.configuratorData !== undefined) { updates.push('configuratorData = ?'); values.push(JSON.stringify(data.configuratorData)) }
    
    if (updates.length === 0) return consultation
    
    updates.push('updatedAt = ?')
    values.push(toMySQLDate(timestamp()))
    values.push(id)
    
    await query(`UPDATE consultations SET ${updates.join(', ')} WHERE id = ?`, values)
    return this.getById(id)
  },
  
  async list(options = {}) {
    let sql = 'SELECT * FROM consultations WHERE 1=1'
    const params = []
    
    if (options.status) {
      sql += ' AND status = ?'
      params.push(options.status)
    }
    if (options.userId) {
      sql += ' AND userId = ?'
      params.push(options.userId)
    }
    if (options.serviceType) {
      sql += ' AND serviceType = ?'
      params.push(options.serviceType)
    }
    
    sql += ' LIMIT ? OFFSET ?'
    params.push(options.limit || 20, options.offset || 0)
    
    const rows = await query(sql, params)
    return rows.map(c => ({
      ...c,
      // mysql2 auto-parses JSON fields, check type before parsing
      configuratorData: typeof c.configuratorData === 'string' ? JSON.parse(c.configuratorData) : (c.configuratorData || null),
      notesArr: typeof c.notesArr === 'string' ? JSON.parse(c.notesArr) : (c.notesArr || [])
    }))
  },
  
  async count(options = {}) {
    let sql = 'SELECT COUNT(*) as count FROM consultations WHERE 1=1'
    const params = []
    
    if (options.status) {
      sql += ' AND status = ?'
      params.push(options.status)
    }
    if (options.userId) {
      sql += ' AND userId = ?'
      params.push(options.userId)
    }
    
    const rows = await query(sql, params)
    return rows[0].count
  }
}

// ============================================
// Memberships
// ============================================
const memberships = {
  async create(data) {
    const membership = {
      id: data.id || generateId(),
      userId: data.userId,
      tier: data.tier,
      status: 'APPLIED',
      notes: data.notes || null,
      startDate: toMySQLDate(data.startDate),
      endDate: toMySQLDate(data.endDate),
      adminNotes: null,
      createdAt: toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp()),
      approvedAt: null
    }
    
    await query(
      `INSERT INTO memberships (id, userId, tier, status, notes, startDate, endDate, adminNotes, createdAt, updatedAt, approvedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Object.values(membership)
    )
    return this.getById(membership.id)
  },
  
  async getById(id) {
    // 使用 JOIN 一次性获取 membership 和 user 信息
    const rows = await query(
      `SELECT m.*, u.id as userId_, u.name as userName, u.email as userEmail, u.phone as userPhone, u.avatar as userAvatar, u.role as userRole
       FROM memberships m
       LEFT JOIN users u ON m.userId = u.id
       WHERE m.id = ?`,
      [id]
    )
    const m = rows[0]
    if (!m) return null
    
    // 构造 user 对象
    const user = {
      id: m.userId_,
      name: m.userName,
      email: m.userEmail,
      phone: m.userPhone,
      avatar: m.userAvatar,
      role: m.userRole
    }
    // 移除临时字段
    delete m.userId_
    delete m.userName
    delete m.userEmail
    delete m.userPhone
    delete m.userAvatar
    delete m.userRole
    
    return { ...m, user }
  },
  
  async update(id, data) {
    const membership = await this.getById(id)
    if (!membership) return null
    
    const updates = []
    const values = []
    
    if (data.tier !== undefined) { updates.push('tier = ?'); values.push(data.tier) }
    if (data.status !== undefined) { updates.push('status = ?'); values.push(data.status) }
    if (data.notes !== undefined) { updates.push('notes = ?'); values.push(data.notes) }
    if (data.adminNotes !== undefined) { updates.push('adminNotes = ?'); values.push(data.adminNotes) }
    if (data.startDate !== undefined) { updates.push('startDate = ?'); values.push(toMySQLDate(data.startDate)) }
    if (data.endDate !== undefined) { updates.push('endDate = ?'); values.push(toMySQLDate(data.endDate)) }
    if (data.approvedAt !== undefined) { updates.push('approvedAt = ?'); values.push(toMySQLDate(data.approvedAt)) }
    
    if (updates.length === 0) return membership
    
    updates.push('updatedAt = ?')
    values.push(toMySQLDate(timestamp()))
    values.push(id)
    
    await query(`UPDATE memberships SET ${updates.join(', ')} WHERE id = ?`, values)
    return this.getById(id)
  },
  
  async list(options = {}) {
    // 使用 JOIN 一次性获取 membership 和 user 信息
    let sql = `SELECT m.*, u.id as userId_, u.name as userName, u.email as userEmail, u.phone as userPhone, u.avatar as userAvatar, u.role as userRole
               FROM memberships m
               LEFT JOIN users u ON m.userId = u.id
               WHERE 1=1`
    const params = []
    
    if (options.status) {
      sql += ' AND m.status = ?'
      params.push(options.status)
    }
    if (options.userId) {
      sql += ' AND m.userId = ?'
      params.push(options.userId)
    }
    
    sql += ' LIMIT ? OFFSET ?'
    params.push(options.limit || 20, options.offset || 0)
    
    const rows = await query(sql, params)
    return rows.map(m => {
      const user = {
        id: m.userId_,
        name: m.userName,
        email: m.userEmail,
        phone: m.userPhone,
        avatar: m.userAvatar,
        role: m.userRole
      }
      // 移除临时字段
      delete m.userId_
      delete m.userName
      delete m.userEmail
      delete m.userPhone
      delete m.userAvatar
      delete m.userRole
      
      return { ...m, user }
    })
  },
  
  async findFirst(options = {}) {
    // 使用 JOIN 一次性获取 membership 和 user 信息
    let sql = `SELECT m.*, u.id as userId_, u.name as userName, u.email as userEmail, u.phone as userPhone, u.avatar as userAvatar, u.role as userRole
               FROM memberships m
               LEFT JOIN users u ON m.userId = u.id
               WHERE m.userId = ?`
    const params = [options.userId]
    
    if (options.statuses && options.statuses.length > 0) {
      sql += ' AND m.status IN (' + options.statuses.map(() => '?').join(',') + ')'
      params.push(...options.statuses)
    }
    
    sql += ' LIMIT 1'
    
    const rows = await query(sql, params)
    const m = rows[0]
    if (!m) return null
    
    const user = {
      id: m.userId_,
      name: m.userName,
      email: m.userEmail,
      phone: m.userPhone,
      avatar: m.userAvatar,
      role: m.userRole
    }
    // 移除临时字段
    delete m.userId_
    delete m.userName
    delete m.userEmail
    delete m.userPhone
    delete m.userAvatar
    delete m.userRole
    
    return { ...m, user }
  },
  
  async count(options = {}) {
    let sql = 'SELECT COUNT(*) as count FROM memberships WHERE 1=1'
    const params = []
    
    if (options.status) {
      sql += ' AND status = ?'
      params.push(options.status)
    }
    
    const rows = await query(sql, params)
    return rows[0].count
  }
}

// ============================================
// Partners
// ============================================
const partners = {
  async create(data) {
    const partner = {
      id: data.id || generateId(),
      name: data.name,
      nameEn: data.nameEn || null,
      type: data.type,
      city: data.city || null,
      description: data.description || null,
      website: data.website || null,
      contact: data.contact || null,
      isActive: data.isActive !== false,
      createdAt: toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp())
    }
    
    await query(
      `INSERT INTO partners (id, name, nameEn, type, city, description, website, contact, isActive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Object.values(partner)
    )
    return partner
  },
  
  async list(options = {}) {
    let sql = 'SELECT * FROM partners WHERE isActive = TRUE'
    const params = []
    
    if (options.type) {
      sql += ' AND type = ?'
      params.push(options.type)
    }
    
    const rows = await query(sql, params)
    return rows
  }
}

// ============================================
// Register Codes
// ============================================
const registerCodes = {
  async upsert(email, data) {
    const normalizedEmail = email.toLowerCase()
    const existing = await this.getByEmail(normalizedEmail)
    
    const payload = {
      id: existing ? existing.id : generateId(),
      email: normalizedEmail,
      code: data.code,
      name: data.name || null,
      phone: data.phone || null,
      passwordHash: data.passwordHash || null,
      language: data.language || 'ZH',
      attempts: existing ? (existing.attempts || 0) : 0,
      resendCount: existing ? (existing.resendCount || 0) + 1 : 1,
      expiresAt: toMySQLDate(data.expiresAt),
      verifiedAt: null,
      createdAt: existing ? existing.createdAt : toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp()),
      sentAt: toMySQLDate(timestamp())
    }
    
    if (existing) {
      await query(
        `UPDATE registerCodes SET code = ?, name = ?, phone = ?, passwordHash = ?, language = ?, attempts = ?, resendCount = ?, expiresAt = ?, verifiedAt = ?, updatedAt = ?, sentAt = ? WHERE id = ?`,
        [payload.code, payload.name, payload.phone, payload.passwordHash, payload.language, payload.attempts, payload.resendCount, payload.expiresAt, payload.verifiedAt, payload.updatedAt, payload.sentAt, payload.id]
      )
    } else {
      await query(
        `INSERT INTO registerCodes (id, email, code, name, phone, passwordHash, language, attempts, resendCount, expiresAt, verifiedAt, createdAt, updatedAt, sentAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        Object.values(payload)
      )
    }
    
    return payload
  },

  async getByEmail(email) {
    const rows = await query('SELECT * FROM registerCodes WHERE email = ?', [email.toLowerCase()])
    return rows[0] || null
  },

  async incrementAttempts(email) {
    const code = await this.getByEmail(email)
    if (!code) return null
    
    const newAttempts = (code.attempts || 0) + 1
    await query(
      'UPDATE registerCodes SET attempts = ?, updatedAt = ? WHERE email = ?',
      [newAttempts, toMySQLDate(timestamp()), email.toLowerCase()]
    )
    return this.getByEmail(email)
  },

  async markVerified(email) {
    const code = await this.getByEmail(email)
    if (!code) return null
    
    await query(
      'UPDATE registerCodes SET verifiedAt = ?, updatedAt = ? WHERE email = ?',
      [toMySQLDate(timestamp()), toMySQLDate(timestamp()), email.toLowerCase()]
    )
    return this.getByEmail(email)
  },

  async deleteByEmail(email) {
    await query('DELETE FROM registerCodes WHERE email = ?', [email.toLowerCase()])
  }
}

// ============================================
// Phone Verify Codes - 手机验证码
// ============================================
const phoneVerifyCodes = {
  async upsert(phone, data) {
    const existing = await this.getByPhone(phone)
    
    const payload = {
      id: existing ? existing.id : generateId(),
      phone,
      code: data.code,
      attempts: existing ? (existing.attempts || 0) : 0,
      resendCount: existing ? (existing.resendCount || 0) + 1 : 1,
      expiresAt: toMySQLDate(data.expiresAt instanceof Date ? data.expiresAt.toISOString() : data.expiresAt),
      verifiedAt: null,
      createdAt: existing ? existing.createdAt : toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp()),
      sentAt: toMySQLDate(timestamp())
    }
    
    if (existing) {
      await query(
        `UPDATE phoneVerifyCodes SET code = ?, attempts = ?, resendCount = ?, expiresAt = ?, verifiedAt = ?, updatedAt = ?, sentAt = ? WHERE id = ?`,
        [payload.code, payload.attempts, payload.resendCount, payload.expiresAt, payload.verifiedAt, payload.updatedAt, payload.sentAt, payload.id]
      )
    } else {
      await query(
        `INSERT INTO phoneVerifyCodes (id, phone, code, attempts, resendCount, expiresAt, verifiedAt, createdAt, updatedAt, sentAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        Object.values(payload)
      )
    }
    
    return payload
  },

  async getByPhone(phone) {
    const rows = await query('SELECT * FROM phoneVerifyCodes WHERE phone = ?', [phone])
    return rows[0] || null
  },

  async incrementAttempts(phone) {
    const code = await this.getByPhone(phone)
    if (!code) return null
    
    const newAttempts = (code.attempts || 0) + 1
    await query(
      'UPDATE phoneVerifyCodes SET attempts = ?, updatedAt = ? WHERE phone = ?',
      [newAttempts, toMySQLDate(timestamp()), phone]
    )
    return this.getByPhone(phone)
  },

  async markVerified(phone) {
    const code = await this.getByPhone(phone)
    if (!code) return null
    
    await query(
      'UPDATE phoneVerifyCodes SET verifiedAt = ?, updatedAt = ? WHERE phone = ?',
      [toMySQLDate(timestamp()), toMySQLDate(timestamp()), phone]
    )
    return this.getByPhone(phone)
  },

  async updateSentAt(phone, sentAt) {
    await query(
      'UPDATE phoneVerifyCodes SET sentAt = ?, updatedAt = ? WHERE phone = ?',
      [sentAt, toMySQLDate(timestamp()), phone]
    )
    return this.getByPhone(phone)
  },

  async deleteByPhone(phone) {
    await query('DELETE FROM phoneVerifyCodes WHERE phone = ?', [phone])
  },

  async cleanupExpired() {
    await query('DELETE FROM phoneVerifyCodes WHERE expiresAt < ?', [toMySQLDate(timestamp())])
  }
}

// ============================================
// Assessments
// ============================================
const assessments = {
  async create(data) {
    const assessment = {
      id: data.id || generateId(),
      name: data.name,
      email: data.email,
      phone: data.phone || null,
      type: data.type || 'PERSONAL',
      healthStatus: data.healthStatus || null,
      stayDuration: data.stayDuration || 'SHORT',
      familyAccompanied: data.familyAccompanied || 'ALONE',
      priorities: JSON.stringify(data.priorities || []),
      outputFormat: data.outputFormat || 'REPORT',
      status: 'PENDING',
      notes: null,
      assignedTo: null,
      userId: data.userId || null,
      createdAt: toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp()),
      repliedAt: null
    }
    
    await query(
      `INSERT INTO assessments (id, name, email, phone, type, healthStatus, stayDuration, familyAccompanied, priorities, outputFormat, status, notes, assignedTo, userId, createdAt, updatedAt, repliedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Object.values(assessment)
    )
    return this.getById(assessment.id)
  },

  async getById(id) {
    const rows = await query('SELECT * FROM assessments WHERE id = ?', [id])
    const a = rows[0]
    if (!a) return null
    
    // mysql2 auto-parses JSON fields, check type before parsing
    a.priorities = typeof a.priorities === 'string' ? JSON.parse(a.priorities) : (a.priorities || [])
    return a
  },

  async update(id, data) {
    const assessment = await this.getById(id)
    if (!assessment) return null
    
    const updates = []
    const values = []
    
    if (data.name !== undefined) { updates.push('name = ?'); values.push(data.name) }
    if (data.email !== undefined) { updates.push('email = ?'); values.push(data.email) }
    if (data.phone !== undefined) { updates.push('phone = ?'); values.push(data.phone) }
    if (data.status !== undefined) { updates.push('status = ?'); values.push(data.status) }
    if (data.notes !== undefined) { updates.push('notes = ?'); values.push(data.notes) }
    if (data.assignedTo !== undefined) { updates.push('assignedTo = ?'); values.push(data.assignedTo) }
    if (data.repliedAt !== undefined) { updates.push('repliedAt = ?'); values.push(toMySQLDate(data.repliedAt)) }
    if (data.type !== undefined) { updates.push('type = ?'); values.push(data.type) }
    if (data.healthStatus !== undefined) { updates.push('healthStatus = ?'); values.push(data.healthStatus) }
    if (data.stayDuration !== undefined) { updates.push('stayDuration = ?'); values.push(data.stayDuration) }
    if (data.familyAccompanied !== undefined) { updates.push('familyAccompanied = ?'); values.push(data.familyAccompanied) }
    if (data.priorities !== undefined) { updates.push('priorities = ?'); values.push(JSON.stringify(data.priorities)) }
    if (data.outputFormat !== undefined) { updates.push('outputFormat = ?'); values.push(data.outputFormat) }
    
    if (updates.length === 0) return assessment
    
    updates.push('updatedAt = ?')
    values.push(toMySQLDate(timestamp()))
    values.push(id)
    
    await query(`UPDATE assessments SET ${updates.join(', ')} WHERE id = ?`, values)
    return this.getById(id)
  },

  async list(options = {}) {
    let sql = 'SELECT * FROM assessments WHERE 1=1'
    const params = []
    
    if (options.status) {
      sql += ' AND status = ?'
      params.push(options.status)
    }
    if (options.userId) {
      sql += ' AND userId = ?'
      params.push(options.userId)
    }
    if (options.type) {
      sql += ' AND type = ?'
      params.push(options.type)
    }
    
    sql += ' LIMIT ? OFFSET ?'
    params.push(options.limit || 20, options.offset || 0)
    
    const rows = await query(sql, params)
    return rows.map(a => ({
      ...a,
      // mysql2 auto-parses JSON fields, check type before parsing
      priorities: typeof a.priorities === 'string' ? JSON.parse(a.priorities) : (a.priorities || [])
    }))
  },

  async count(options = {}) {
    let sql = 'SELECT COUNT(*) as count FROM assessments WHERE 1=1'
    const params = []
    
    if (options.status) {
      sql += ' AND status = ?'
      params.push(options.status)
    }
    if (options.userId) {
      sql += ' AND userId = ?'
      params.push(options.userId)
    }
    
    const rows = await query(sql, params)
    return rows[0].count
  }
}

// ============================================
// Membership Plans
// ============================================
const membershipPlans = {
  async create(data) {
    const plan = {
      id: data.id || generateId(),
      code: data.code,
      name: data.name,
      nameEn: data.nameEn || data.name,
      price: data.price,
      currency: data.currency || 'USD',
      period: data.period || 'YEAR',
      services: JSON.stringify({
        tripsPerYear: data.services?.tripsPerYear || 0,
        daysPerTrip: data.services?.daysPerTrip || 0,
        totalDays: data.services?.totalDays || 0,
        airportPickup: data.services?.airportPickup || false,
        beds: data.services?.beds || 0,
        roomType: data.services?.roomType || 'STANDARD',
        checkupsPerYear: data.services?.checkupsPerYear || 0,
        checkupType: data.services?.checkupType || 'STANDARD',
        tcmSessions: data.services?.tcmSessions || 0,
        familyMembers: data.services?.familyMembers || 0,
        medicalCoordination: data.services?.medicalCoordination || false,
        secondOpinion: data.services?.secondOpinion || 0,
        greenChannel: data.services?.greenChannel || false,
        greenChannelDays: data.services?.greenChannelDays || 0,
        escortDays: data.services?.escortDays || 0,
        surgeryCoordination: data.services?.surgeryCoordination || false,
        insuranceAmount: data.services?.insuranceAmount || 0,
        healthAdvisor: data.services?.healthAdvisor || false,
        dedicatedStaff: data.services?.dedicatedStaff || false,
        privateButler: data.services?.privateButler || false
      }),
      benefits: JSON.stringify(data.benefits || []),
      excluded: JSON.stringify(data.excluded || []),
      sortOrder: data.sortOrder || 0,
      isActive: data.isActive !== false,
      createdAt: toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp())
    }
    
    await query(
      `INSERT INTO membershipPlans (id, code, name, nameEn, price, currency, period, services, benefits, excluded, sortOrder, isActive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Object.values(plan)
    )
    return this.getById(plan.id)
  },

  async getById(id) {
    const rows = await query('SELECT * FROM membershipPlans WHERE id = ?', [id])
    const p = rows[0]
    if (!p) return null
    
    // mysql2 auto-parses JSON fields
    if (typeof p.services === 'string') p.services = JSON.parse(p.services || '{}')
    if (typeof p.benefits === 'string') p.benefits = JSON.parse(p.benefits || '[]')
    if (typeof p.excluded === 'string') p.excluded = JSON.parse(p.excluded || '[]')
    
    p.services = p.services || {}
    p.benefits = p.benefits || []
    p.excluded = p.excluded || []
    return p
  },

  async getByCode(code) {
    const rows = await query('SELECT * FROM membershipPlans WHERE code = ? AND isActive = TRUE', [code])
    const p = rows[0]
    if (!p) return null
    
    // mysql2 auto-parses JSON fields
    if (typeof p.services === 'string') p.services = JSON.parse(p.services || '{}')
    if (typeof p.benefits === 'string') p.benefits = JSON.parse(p.benefits || '[]')
    if (typeof p.excluded === 'string') p.excluded = JSON.parse(p.excluded || '[]')
    
    p.services = p.services || {}
    p.benefits = p.benefits || []
    p.excluded = p.excluded || []
    return p
  },

  async list(options = {}) {
    let sql = 'SELECT * FROM membershipPlans WHERE 1=1'
    const params = []
    
    if (options.activeOnly) {
      sql += ' AND isActive = TRUE'
    }
    
    sql += ' ORDER BY sortOrder ASC'
    
    if (options.limit) {
      sql += ' LIMIT ?'
      params.push(options.limit)
    }
    if (options.offset) {
      sql += ' OFFSET ?'
      params.push(options.offset)
    }
    
    const rows = await query(sql, params)
    return rows.map(p => {
      // mysql2 auto-parses JSON fields, but handle both string and object cases
      let services = p.services
      let benefits = p.benefits
      let excluded = p.excluded
      
      if (typeof services === 'string') services = JSON.parse(services || '{}')
      if (typeof benefits === 'string') benefits = JSON.parse(benefits || '[]')
      if (typeof excluded === 'string') excluded = JSON.parse(excluded || '[]')
      
      return {
        ...p,
        services: services || {},
        benefits: benefits || [],
        excluded: excluded || []
      }
    })
  },

  async update(id, data) {
    const plan = await this.getById(id)
    if (!plan) return null
    
    const updates = []
    const values = []
    
    if (data.code !== undefined) { updates.push('code = ?'); values.push(data.code) }
    if (data.name !== undefined) { updates.push('name = ?'); values.push(data.name) }
    if (data.nameEn !== undefined) { updates.push('nameEn = ?'); values.push(data.nameEn) }
    if (data.price !== undefined) { updates.push('price = ?'); values.push(data.price) }
    if (data.currency !== undefined) { updates.push('currency = ?'); values.push(data.currency) }
    if (data.period !== undefined) { updates.push('period = ?'); values.push(data.period) }
    if (data.services !== undefined) { updates.push('services = ?'); values.push(JSON.stringify({ ...(plan.services || {}), ...(data.services || {}) })) }
    if (data.benefits !== undefined) { updates.push('benefits = ?'); values.push(JSON.stringify(data.benefits || [])) }
    if (data.excluded !== undefined) { updates.push('excluded = ?'); values.push(JSON.stringify(data.excluded || [])) }
    if (data.sortOrder !== undefined) { updates.push('sortOrder = ?'); values.push(data.sortOrder) }
    if (data.isActive !== undefined) { updates.push('isActive = ?'); values.push(data.isActive) }
    
    if (updates.length === 0) return plan
    
    updates.push('updatedAt = ?')
    values.push(toMySQLDate(timestamp()))
    values.push(id)
    
    await query(`UPDATE membershipPlans SET ${updates.join(', ')} WHERE id = ?`, values)
    return this.getById(id)
  },

  async delete(id) {
    const result = await query('DELETE FROM membershipPlans WHERE id = ?', [id])
    return result.affectedRows > 0
  },

  async updateSortOrder(orderMap) {
    for (const [id, sortOrder] of Object.entries(orderMap)) {
      await query('UPDATE membershipPlans SET sortOrder = ?, updatedAt = ? WHERE id = ?', [sortOrder, toMySQLDate(timestamp()), id])
    }
    return true
  },

  // ============================================
  // Multi-language support methods
  // ============================================
  
  /**
   * Get membership plan with translations for specific locale
   * @param {string} id - Plan ID
   * @param {string} locale - Locale code (zh-CN, en, etc.)
   * @returns {Object|null} Plan with translated fields
   */
  async getByIdWithLocale(id, locale = 'zh-CN') {
    const plan = await this.getById(id)
    if (!plan) return null
    
    // Get translation for requested locale
    const translations = await query(
      'SELECT * FROM membership_plan_translations WHERE planId = ? AND locale = ?',
      [id, locale]
    )
    
    if (translations.length > 0) {
      const t = translations[0]
      // Override with translated fields
      plan.name = t.name
      plan.benefits = typeof t.benefits === 'string' ? JSON.parse(t.benefits) : (t.benefits || [])
      plan.excluded = typeof t.excluded === 'string' ? JSON.parse(t.excluded) : (t.excluded || [])
      plan.description = t.description
    }
    
    return plan
  },

  /**
   * List membership plans with translations for specific locale
   * @param {Object} options - Query options
   * @param {string} options.locale - Locale code (default: zh-CN)
   * @returns {Array} Plans with translated fields
   */
  async listWithLocale(options = {}) {
    const { locale = 'zh-CN', ...listOptions } = options
    const plans = await this.list(listOptions)
    
    if (plans.length === 0) return []
    
    // Get all translations for requested locale
    const planIds = plans.map(p => p.id)
    const placeholders = planIds.map(() => '?').join(',')
    
    const translations = await query(
      `SELECT * FROM membership_plan_translations WHERE planId IN (${placeholders}) AND locale = ?`,
      [...planIds, locale]
    )
    
    // Create translation map
    const translationMap = {}
    for (const t of translations) {
      translationMap[t.planId] = t
    }
    
    // Apply translations to plans
    return plans.map(p => {
      const t = translationMap[p.id]
      if (t) {
        return {
          ...p,
          name: t.name,
          benefits: typeof t.benefits === 'string' ? JSON.parse(t.benefits) : (t.benefits || []),
          excluded: typeof t.excluded === 'string' ? JSON.parse(t.excluded) : (t.excluded || []),
          description: t.description
        }
      }
      return p
    })
  },

  /**
   * Get plan by code with locale support
   * @param {string} code - Plan code
   * @param {string} locale - Locale code
   * @returns {Object|null}
   */
  async getByCodeWithLocale(code, locale = 'zh-CN') {
    const plan = await this.getByCode(code)
    if (!plan) return null
    
    const translations = await query(
      'SELECT * FROM membership_plan_translations WHERE planId = ? AND locale = ?',
      [plan.id, locale]
    )
    
    if (translations.length > 0) {
      const t = translations[0]
      plan.name = t.name
      plan.benefits = typeof t.benefits === 'string' ? JSON.parse(t.benefits) : (t.benefits || [])
      plan.excluded = typeof t.excluded === 'string' ? JSON.parse(t.excluded) : (t.excluded || [])
      plan.description = t.description
    }
    
    return plan
  }
}

// ============================================
// Orders
// ============================================
const orders = {
  async create(data) {
    const order = {
      id: data.id || generateId(),
      userId: data.userId,
      orderNumber: data.orderNumber || `ORD-${Date.now().toString().slice(-6)}`,
      serviceType: data.serviceType || 'CONSULTATION',
      serviceName: data.serviceName,
      serviceId: data.serviceId || null,
      status: data.status || 'pending',
      amount: data.amount || 0,
      currency: data.currency || 'CNY',
      metadata: JSON.stringify(data.metadata || {}),
      notes: data.notes || null,
      createdAt: toMySQLDate(timestamp()),
      updatedAt: toMySQLDate(timestamp()),
      completedAt: null,
      cancelledAt: null
    }
    
    await query(
      `INSERT INTO orders (id, userId, orderNumber, serviceType, serviceName, serviceId, status, amount, currency, metadata, notes, createdAt, updatedAt, completedAt, cancelledAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Object.values(order)
    )
    return this.getById(order.id)
  },

  async getById(id) {
    const rows = await query('SELECT * FROM orders WHERE id = ?', [id])
    const o = rows[0]
    if (!o) return null
    
    o.metadata = JSON.parse(o.metadata || '{}')
    return o
  },

  async getByOrderNumber(orderNumber) {
    const rows = await query('SELECT * FROM orders WHERE orderNumber = ?', [orderNumber])
    const o = rows[0]
    if (!o) return null
    
    o.metadata = JSON.parse(o.metadata || '{}')
    return o
  },

  async list(options = {}) {
    let sql = 'SELECT * FROM orders WHERE 1=1'
    const params = []
    
    if (options.userId) {
      sql += ' AND userId = ?'
      params.push(options.userId)
    }
    if (options.status) {
      sql += ' AND status = ?'
      params.push(options.status)
    }
    if (options.serviceType) {
      sql += ' AND serviceType = ?'
      params.push(options.serviceType)
    }
    
    sql += ' ORDER BY createdAt DESC'
    
    const totalRows = await query(sql, params)
    const total = totalRows.length
    
    sql += ' LIMIT ? OFFSET ?'
    params.push(options.limit || 20, options.offset || 0)
    
    const rows = await query(sql, params)
    return rows.map(o => ({
      ...o,
      metadata: JSON.parse(o.metadata || '{}')
    }))
  },

  async count(options = {}) {
    let sql = 'SELECT COUNT(*) as count FROM orders WHERE 1=1'
    const params = []
    
    if (options.userId) {
      sql += ' AND userId = ?'
      params.push(options.userId)
    }
    if (options.status) {
      sql += ' AND status = ?'
      params.push(options.status)
    }
    
    const rows = await query(sql, params)
    return rows[0].count
  },

  async update(id, data) {
    const order = await this.getById(id)
    if (!order) return null
    
    const updates = []
    const values = []
    
    if (data.status !== undefined) { updates.push('status = ?'); values.push(data.status) }
    if (data.amount !== undefined) { updates.push('amount = ?'); values.push(data.amount) }
    if (data.currency !== undefined) { updates.push('currency = ?'); values.push(data.currency) }
    if (data.metadata !== undefined) { updates.push('metadata = ?'); values.push(JSON.stringify(data.metadata)) }
    if (data.notes !== undefined) { updates.push('notes = ?'); values.push(data.notes) }
    if (data.serviceName !== undefined) { updates.push('serviceName = ?'); values.push(data.serviceName) }
    if (data.serviceType !== undefined) { updates.push('serviceType = ?'); values.push(data.serviceType) }
    
    if (data.status === 'completed' && order.status !== 'completed') {
      updates.push('completedAt = ?')
      values.push(toMySQLDate(timestamp()))
    }
    if (data.status === 'cancelled' && order.status !== 'cancelled') {
      updates.push('cancelledAt = ?')
      values.push(toMySQLDate(timestamp()))
    }
    
    if (updates.length === 0) return order
    
    updates.push('updatedAt = ?')
    values.push(toMySQLDate(timestamp()))
    values.push(id)
    
    await query(`UPDATE orders SET ${updates.join(', ')} WHERE id = ?`, values)
    return this.getById(id)
  },

  async delete(id) {
    const result = await query('DELETE FROM orders WHERE id = ?', [id])
    return result.affectedRows > 0
  }
}

// ============================================
// Supported Locales
// ============================================
const supportedLocales = {
  async list(options = {}) {
    let sql = 'SELECT * FROM supported_locales WHERE 1=1'
    const params = []
    
    if (options.activeOnly !== false) {
      sql += ' AND isActive = TRUE'
    }
    
    sql += ' ORDER BY sortOrder ASC'
    
    const rows = await query(sql, params)
    return rows
  },

  async getByCode(code) {
    const rows = await query('SELECT * FROM supported_locales WHERE code = ?', [code])
    return rows[0] || null
  },

  async isActive(code) {
    const locale = await this.getByCode(code)
    return locale?.isActive === true
  }
}

module.exports = {
  getPool,
  query,
  users,
  resetTokens,
  registerCodes,
  phoneVerifyCodes,
  consultations,
  assessments,
  memberships,
  membershipPlans,
  supportedLocales,
  partners,
  orders
}
