/**
 * JSON File Database - Development Prototype
 * 
 * All fields use camelCase naming convention throughout the system.
 * Supports multiple auth providers and password reset flow.
 */

const fs = require('fs')
const path = require('path')

const dbPath = path.join(__dirname, '../../prisma/data.json')

function loadDB() {
  if (!fs.existsSync(dbPath)) {
    const initialData = {
      users: [],
      consultations: [],
      memberships: [],
      partners: [],
      orders: [],
      resetTokens: [],
      registerCodes: []
    }
    fs.writeFileSync(dbPath, JSON.stringify(initialData, null, 2))
    return initialData
  }
  return JSON.parse(fs.readFileSync(dbPath, 'utf8'))
}

function saveDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))
  console.log(`[DB] Saved, consultations: ${(data.consultations || []).length}, assessments: ${(data.assessments || []).length}`)
}

function timestamp() {
  return new Date().toISOString()
}

function generateId() {
  return require('uuid').v4()
}

// ============================================
// Users - Multi-provider auth support
// ============================================
const users = {
  create(data) {
    const db = loadDB()
    const user = {
      id: data.id || generateId(),
      email: data.email,
      phone: data.phone || null,
      passwordHash: data.passwordHash || null,
      name: data.name,
      avatar: data.avatar || null,
      role: data.role || 'CLIENT',
      language: data.language || 'ZH',
      // Auth providers
      providers: data.providers || [],     // ['EMAIL', 'GOOGLE', 'WECHAT', 'ALIPAY']
      providerIds: data.providerIds || {}, // { google: 'xxx', wechat: 'openid' }
      // Email verification
      emailVerified: data.emailVerified || false,
      emailVerifiedAt: data.emailVerifiedAt || null,
      // Timestamps
      createdAt: timestamp(),
      updatedAt: timestamp(),
      lastLoginAt: null,
      lastLoginProvider: null
    }
    db.users.push(user)
    saveDB(db)
    return user
  },
  
  getById(id) {
    const db = loadDB()
    return db.users.find(u => u.id === id) || null
  },
  
  getByEmail(email) {
    const db = loadDB()
    return db.users.find(u => u.email && u.email.toLowerCase() === email.toLowerCase()) || null
  },
  
  getByProvider(provider, providerId) {
    const db = loadDB()
    return db.users.find(u => 
      u.providers && u.providers.includes(provider) && 
      u.providerIds && u.providerIds[provider.toLowerCase()] === providerId
    ) || null
  },
  
  update(id, data) {
    const db = loadDB()
    const index = db.users.findIndex(u => u.id === id)
    if (index === -1) return null
    
    Object.assign(db.users[index], data, { updatedAt: timestamp() })
    saveDB(db)
    return db.users[index]
  },
  
  addProvider(id, provider, providerId) {
    const db = loadDB()
    const user = db.users.find(u => u.id === id)
    if (!user) return null
    
    if (!user.providers.includes(provider)) {
      user.providers.push(provider)
    }
    if (!user.providerIds) user.providerIds = {}
    user.providerIds[provider.toLowerCase()] = providerId
    user.updatedAt = timestamp()
    
    saveDB(db)
    return user
  },
  
  list(options = {}) {
    const db = loadDB()
    let filtered = db.users
    if (options.role) filtered = filtered.filter(u => u.role === options.role)
    
    return filtered.slice(options.offset || 0, (options.offset || 0) + (options.limit || 20))
      .map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        avatar: u.avatar,
        role: u.role,
        language: u.language,
        providers: u.providers,
        emailVerified: u.emailVerified,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt
      }))
  },
  
  count(options = {}) {
    const db = loadDB()
    let filtered = db.users
    if (options.role) filtered = filtered.filter(u => u.role === options.role)
    return filtered.length
  }
}

// ============================================
// Reset Tokens - Password reset flow
// ============================================
const resetTokens = {
  create(userId, token, expiresHours = 24) {
    const db = loadDB()
    const resetToken = {
      id: generateId(),
      userId,
      token,
      expiresAt: new Date(Date.now() + expiresHours * 60 * 60 * 1000).toISOString(),
      usedAt: null,
      createdAt: timestamp()
    }
    db.resetTokens = db.resetTokens || []
    db.resetTokens.push(resetToken)
    saveDB(db)
    return resetToken
  },
  
  getByToken(token) {
    const db = loadDB()
    const resetToken = (db.resetTokens || []).find(t => t.token === token && !t.usedAt)
    if (!resetToken) return null
    
    // Check expiration
    if (new Date(resetToken.expiresAt) < new Date()) {
      return null
    }
    
    return resetToken
  },
  
  markUsed(id) {
    const db = loadDB()
    const index = (db.resetTokens || []).findIndex(t => t.id === id)
    if (index === -1) return false
    
    db.resetTokens[index].usedAt = timestamp()
    saveDB(db)
    return true
  },
  
  deleteByUser(userId) {
    const db = loadDB()
    db.resetTokens = (db.resetTokens || []).filter(t => t.userId !== userId)
    saveDB(db)
  }
}

// ============================================
// Consultations
// ============================================
const consultations = {
  create(data) {
    const db = loadDB()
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
      configuratorData: data.configuratorData || null,
      consentGiven: data.consentGiven || false,
      consentTimestamp: data.consentGiven ? timestamp() : null,
      message: data.message || null,
      status: 'PENDING',
      notes: null,
      notesArr: [],  // 新增：备注记录数组
      assignedTo: null,
      userId: data.userId || null,
      createdAt: timestamp(),
      updatedAt: timestamp(),
      repliedAt: null
    }
    db.consultations.push(consultation)
    saveDB(db)
    return consultation
  },
  
  getById(id) {
    const db = loadDB()
    return db.consultations.find(c => c.id === id) || null
  },
  
  update(id, data) {
    const db = loadDB()
    const index = db.consultations.findIndex(c => c.id === id)
    if (index === -1) return null
    
    Object.assign(db.consultations[index], data, { updatedAt: timestamp() })
    saveDB(db)
    return db.consultations[index]
  },
  
  list(options = {}) {
    const db = loadDB()
    let filtered = db.consultations
    
    if (options.status) filtered = filtered.filter(c => c.status === options.status)
    if (options.userId) filtered = filtered.filter(c => c.userId === options.userId)
    if (options.serviceType) filtered = filtered.filter(c => c.serviceType === options.serviceType)
    
    return filtered.slice(options.offset || 0, (options.offset || 0) + (options.limit || 20))
  },
  
  count(options = {}) {
    const db = loadDB()
    let filtered = db.consultations
    if (options.status) filtered = filtered.filter(c => c.status === options.status)
    if (options.userId) filtered = filtered.filter(c => c.userId === options.userId)
    return filtered.length
  }
}

// ============================================
// Memberships
// ============================================
const memberships = {
  create(data) {
    const db = loadDB()
    const membership = {
      id: data.id || generateId(),
      userId: data.userId,
      tier: data.tier,
      status: 'APPLIED',
      notes: data.notes || null,
      startDate: null,
      endDate: null,
      adminNotes: null,
      createdAt: timestamp(),
      updatedAt: timestamp(),
      approvedAt: null
    }
    db.memberships.push(membership)
    saveDB(db)
    return membership
  },
  
  getById(id) {
    const db = loadDB()
    const m = db.memberships.find(m => m.id === id)
    if (!m) return null
    const user = users.getById(m.userId)
    return { ...m, user }
  },
  
  update(id, data) {
    const db = loadDB()
    const index = db.memberships.findIndex(m => m.id === id)
    if (index === -1) return null
    
    Object.assign(db.memberships[index], data, { updatedAt: timestamp() })
    saveDB(db)
    return memberships.getById(id)
  },
  
  list(options = {}) {
    const db = loadDB()
    let filtered = db.memberships
    
    if (options.status) filtered = filtered.filter(m => m.status === options.status)
    if (options.userId) filtered = filtered.filter(m => m.userId === options.userId)
    
    return filtered.slice(options.offset || 0, (options.offset || 0) + (options.limit || 20))
      .map(m => ({ ...m, user: users.getById(m.userId) }))
  },
  
  findFirst(options = {}) {
    const db = loadDB()
    let filtered = db.memberships.filter(m => m.userId === options.userId)
    if (options.statuses) filtered = filtered.filter(m => options.statuses.includes(m.status))
    return filtered[0] || null
  },
  
  count(options = {}) {
    const db = loadDB()
    let filtered = db.memberships
    if (options.status) filtered = filtered.filter(m => m.status === options.status)
    return filtered.length
  }
}

// ============================================
// Partners (Reserved for future)
// ============================================
const partners = {
  create(data) {
    const db = loadDB()
    const partner = {
      id: data.id || generateId(),
      name: data.name,
      nameEn: data.nameEn || null,
      type: data.type,
      city: data.city || null,
      description: data.description || null,
      website: data.website || null,
      contact: data.contact || null,
      isActive: true,
      createdAt: timestamp(),
      updatedAt: timestamp()
    }
    db.partners.push(partner)
    saveDB(db)
    return partner
  },
  
  list(options = {}) {
    const db = loadDB()
    let filtered = db.partners.filter(p => p.isActive)
    if (options.type) filtered = filtered.filter(p => p.type === options.type)
    return filtered
  }
}

const registerCodes = {
  upsert(email, data) {
    const db = loadDB()
    db.registerCodes = db.registerCodes || []
    const normalizedEmail = email.toLowerCase()
    const index = db.registerCodes.findIndex(item => item.email === normalizedEmail)
    const payload = {
      id: index >= 0 ? db.registerCodes[index].id : generateId(),
      email: normalizedEmail,
      code: data.code,
      name: data.name,
      phone: data.phone || null,
      passwordHash: data.passwordHash,
      language: data.language || 'ZH',
      attempts: index >= 0 ? db.registerCodes[index].attempts || 0 : 0,
      resendCount: index >= 0 ? (db.registerCodes[index].resendCount || 0) + 1 : 1,
      expiresAt: data.expiresAt,
      verifiedAt: null,
      createdAt: index >= 0 ? db.registerCodes[index].createdAt : timestamp(),
      updatedAt: timestamp(),
      sentAt: timestamp()
    }

    if (index >= 0) {
      db.registerCodes[index] = payload
    } else {
      db.registerCodes.push(payload)
    }

    saveDB(db)
    return payload
  },

  getByEmail(email) {
    const db = loadDB()
    db.registerCodes = db.registerCodes || []
    return db.registerCodes.find(item => item.email === email.toLowerCase()) || null
  },

  incrementAttempts(email) {
    const db = loadDB()
    db.registerCodes = db.registerCodes || []
    const index = db.registerCodes.findIndex(item => item.email === email.toLowerCase())
    if (index === -1) return null
    db.registerCodes[index].attempts = (db.registerCodes[index].attempts || 0) + 1
    db.registerCodes[index].updatedAt = timestamp()
    saveDB(db)
    return db.registerCodes[index]
  },

  markVerified(email) {
    const db = loadDB()
    db.registerCodes = db.registerCodes || []
    const index = db.registerCodes.findIndex(item => item.email === email.toLowerCase())
    if (index === -1) return null
    db.registerCodes[index].verified = true
    db.registerCodes[index].verifiedAt = timestamp()
    db.registerCodes[index].updatedAt = timestamp()
    saveDB(db)
    return db.registerCodes[index]
  },

  deleteByEmail(email) {
    const db = loadDB()
    db.registerCodes = (db.registerCodes || []).filter(item => item.email !== email.toLowerCase())
    saveDB(db)
  }
}

// ============================================
// Assessments - Needs assessment submissions
// ============================================
const assessments = {
  create(data) {
    const db = loadDB()
    const assessment = {
      id: data.id || generateId(),
      name: data.name,
      email: data.email,
      phone: data.phone,
      type: data.type || 'PERSONAL', // PERSONAL, FAMILY, RECOVERY, SENIOR
      healthStatus: data.healthStatus || null,
      stayDuration: data.stayDuration || 'SHORT', // SHORT, MID, LONG
      familyAccompanied: data.familyAccompanied || 'ALONE', // ALONE, WITH_FAMILY
      priorities: data.priorities || [],
      outputFormat: data.outputFormat || 'REPORT', // REPORT, CALL
      status: 'PENDING',
      notes: null,
      assignedTo: null,
      userId: data.userId || null,
      createdAt: timestamp(),
      updatedAt: timestamp(),
      repliedAt: null
    }
    db.assessments = db.assessments || []
    db.assessments.push(assessment)
    saveDB(db)
    return assessment
  },

  getById(id) {
    const db = loadDB()
    return (db.assessments || []).find(a => a.id === id) || null
  },

  update(id, data) {
    const db = loadDB()
    db.assessments = db.assessments || []
    const index = db.assessments.findIndex(a => a.id === id)
    if (index === -1) return null

    Object.assign(db.assessments[index], data, { updatedAt: timestamp() })
    saveDB(db)
    return db.assessments[index]
  },

  list(options = {}) {
    const db = loadDB()
    let filtered = db.assessments || []

    if (options.status) filtered = filtered.filter(a => a.status === options.status)
    if (options.userId) filtered = filtered.filter(a => a.userId === options.userId)
    if (options.type) filtered = filtered.filter(a => a.type === options.type)

    return filtered.slice(options.offset || 0, (options.offset || 0) + (options.limit || 20))
  },

  count(options = {}) {
    const db = loadDB()
    let filtered = db.assessments || []
    if (options.status) filtered = filtered.filter(a => a.status === options.status)
    if (options.userId) filtered = filtered.filter(a => a.userId === options.userId)
    return filtered.length
  }
}

// ============================================
// Membership Plans - Configurable membership tiers
// ============================================
const membershipPlans = {
  create(data) {
    const db = loadDB()
    const plan = {
      id: data.id || generateId(),
      code: data.code, // TRIAL, BASIC, PREMIUM, VIP
      name: data.name,
      nameEn: data.nameEn || data.name,
      price: data.price,
      currency: data.currency || 'USD',
      period: data.period || 'YEAR', // YEAR, MONTH, TRIAL
      // 核心服务配置
      services: {
        // 来华服务
        tripsPerYear: data.services?.tripsPerYear || 0, // 每年来华次数
        daysPerTrip: data.services?.daysPerTrip || 0, // 每次天数
        totalDays: data.services?.totalDays || 0, // 年度总驻留天数
        airportPickup: data.services?.airportPickup || false,
        // 住宿服务
        beds: data.services?.beds || 0, // 床位数
        roomType: data.services?.roomType || 'STANDARD', // STANDARD, DOUBLE, SUITE, VILLA
        // 体检服务
        checkupsPerYear: data.services?.checkupsPerYear || 0,
        checkupType: data.services?.checkupType || 'STANDARD', // STANDARD, DEEP, BOTH
        // 中医理疗
        tcmSessions: data.services?.tcmSessions || 0,
        // 家庭共享
        familyMembers: data.services?.familyMembers || 0, // 家庭成员数
        // 医疗服务
        medicalCoordination: data.services?.medicalCoordination || false,
        secondOpinion: data.services?.secondOpinion || 0, // 次数
        greenChannel: data.services?.greenChannel || false,
        greenChannelDays: data.services?.greenChannelDays || 0,
        escortDays: data.services?.escortDays || 0, // 陪诊天数
        surgeryCoordination: data.services?.surgeryCoordination || false,
        // 保险
        insuranceAmount: data.services?.insuranceAmount || 0, // 保险金额（美元）
        // 服务人员
        healthAdvisor: data.services?.healthAdvisor || false,
        dedicatedStaff: data.services?.dedicatedStaff || false,
        privateButler: data.services?.privateButler || false
      },
      // 详细权益描述（数组，用于前端展示）
      benefits: data.benefits || [],
      // 不包含的服务（用于对比展示）
      excluded: data.excluded || [],
      // 排序权重
      sortOrder: data.sortOrder || 0,
      // 状态
      isActive: data.isActive !== false,
      // 时间戳
      createdAt: timestamp(),
      updatedAt: timestamp()
    }
    db.membershipPlans = db.membershipPlans || []
    db.membershipPlans.push(plan)
    saveDB(db)
    return plan
  },

  getById(id) {
    const db = loadDB()
    return (db.membershipPlans || []).find(p => p.id === id) || null
  },

  getByCode(code) {
    const db = loadDB()
    return (db.membershipPlans || []).find(p => p.code === code && p.isActive) || null
  },

  list(options = {}) {
    const db = loadDB()
    let filtered = db.membershipPlans || []

    if (options.activeOnly) {
      filtered = filtered.filter(p => p.isActive)
    }

    // 按排序权重排序
    filtered.sort((a, b) => a.sortOrder - b.sortOrder)

    return filtered
  },

  update(id, data) {
    const db = loadDB()
    db.membershipPlans = db.membershipPlans || []
    const index = db.membershipPlans.findIndex(p => p.id === id)
    if (index === -1) return null

    // 合并更新，保持 services 结构完整
    const existing = db.membershipPlans[index]
    const updated = {
      ...existing,
      ...data,
      services: {
        ...existing.services,
        ...(data.services || {})
      },
      updatedAt: timestamp()
    }

    db.membershipPlans[index] = updated
    saveDB(db)
    return updated
  },

  delete(id) {
    const db = loadDB()
    db.membershipPlans = db.membershipPlans || []
    const index = db.membershipPlans.findIndex(p => p.id === id)
    if (index === -1) return false

    db.membershipPlans.splice(index, 1)
    saveDB(db)
    return true
  },

  // 批量更新排序
  updateSortOrder(orderMap) {
    const db = loadDB()
    db.membershipPlans = db.membershipPlans || []

    for (const [id, sortOrder] of Object.entries(orderMap)) {
      const index = db.membershipPlans.findIndex(p => p.id === id)
      if (index >= 0) {
        db.membershipPlans[index].sortOrder = sortOrder
        db.membershipPlans[index].updatedAt = timestamp()
      }
    }

    saveDB(db)
    return true
  }
}

// ============================================
// Orders - User orders management
// ============================================
const orders = {
  create(data) {
    const db = loadDB()
    const order = {
      id: data.id || generateId(),
      userId: data.userId,
      orderNumber: data.orderNumber || `ORD-${Date.now().toString().slice(-6)}`,
      serviceType: data.serviceType || 'CONSULTATION',
      serviceName: data.serviceName,
      serviceId: data.serviceId || null,
      status: data.status || 'pending', // pending, confirmed, in-progress, completed, cancelled
      amount: data.amount || 0,
      currency: data.currency || 'CNY',
      metadata: data.metadata || {},
      notes: data.notes || null,
      createdAt: timestamp(),
      updatedAt: timestamp(),
      completedAt: null,
      cancelledAt: null
    }
    db.orders = db.orders || []
    db.orders.push(order)
    saveDB(db)
    return order
  },

  getById(id) {
    const db = loadDB()
    return (db.orders || []).find(o => o.id === id) || null
  },

  getByOrderNumber(orderNumber) {
    const db = loadDB()
    return (db.orders || []).find(o => o.orderNumber === orderNumber) || null
  },

  list(options = {}) {
    const db = loadDB()
    let result = db.orders || []

    if (options.userId) {
      result = result.filter(o => o.userId === options.userId)
    }

    if (options.status) {
      result = result.filter(o => o.status === options.status)
    }

    if (options.serviceType) {
      result = result.filter(o => o.serviceType === options.serviceType)
    }

    // Sort by createdAt DESC
    result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

    // Pagination
    const limit = parseInt(options.limit) || 20
    const offset = parseInt(options.offset) || 0
    const total = result.length

    result = result.slice(offset, offset + limit)

    return result
  },

  count(options = {}) {
    const db = loadDB()
    let result = db.orders || []

    if (options.userId) {
      result = result.filter(o => o.userId === options.userId)
    }

    if (options.status) {
      result = result.filter(o => o.status === options.status)
    }

    return result.length
  },

  update(id, data) {
    const db = loadDB()
    db.orders = db.orders || []
    const index = db.orders.findIndex(o => o.id === id)
    if (index === -1) return null

    const updatedOrder = { ...db.orders[index], ...data, updatedAt: timestamp() }

    // Auto-set timestamps for status changes
    if (data.status === 'completed' && db.orders[index].status !== 'completed') {
      updatedOrder.completedAt = timestamp()
    }
    if (data.status === 'cancelled' && db.orders[index].status !== 'cancelled') {
      updatedOrder.cancelledAt = timestamp()
    }

    db.orders[index] = updatedOrder
    saveDB(db)
    return updatedOrder
  },

  delete(id) {
    const db = loadDB()
    db.orders = db.orders || []
    const index = db.orders.findIndex(o => o.id === id)
    if (index === -1) return false

    db.orders.splice(index, 1)
    saveDB(db)
    return true
  }
}

module.exports = {
  loadDB,
  saveDB,
  users,
  resetTokens,
  registerCodes,
  consultations,
  assessments,
  memberships,
  membershipPlans,
  partners,
  orders
}