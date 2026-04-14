/**
 * Migrate data from JSON to MySQL
 * Run: node migrations/migrate-data.js
 */

const mysql = require('mysql2/promise')
const fs = require('fs')
const path = require('path')

const JSON_DB_PATH = path.join(__dirname, '../prisma/data.json')

// Convert ISO date to MySQL datetime format
function toMySQLDate(isoDate) {
  if (!isoDate) return null
  return isoDate.replace('T', ' ').replace('Z', '')
}

async function migrate() {
  // Connect to MySQL
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'vitares',
    password: 'vitares2024password',
    database: 'health_residency'
  })

  console.log('Connected to MySQL')

  // Load JSON data
  const jsonData = JSON.parse(fs.readFileSync(JSON_DB_PATH, 'utf8'))

  // Clear existing data (in reverse order of dependencies)
  await connection.execute('SET FOREIGN_KEY_CHECKS = 0')
  await connection.execute('DELETE FROM orders')
  await connection.execute('DELETE FROM memberships')
  await connection.execute('DELETE FROM assessments')
  await connection.execute('DELETE FROM consultations')
  await connection.execute('DELETE FROM registerCodes')
  await connection.execute('DELETE FROM resetTokens')
  await connection.execute('DELETE FROM users')
  await connection.execute('DELETE FROM membershipPlans')
  await connection.execute('DELETE FROM partners')
  await connection.execute('SET FOREIGN_KEY_CHECKS = 1')
  console.log('Cleared existing data')

  // Migrate users
  for (const user of (jsonData.users || [])) {
    await connection.execute(
      `INSERT INTO users (id, email, phone, passwordHash, name, avatar, role, language, providers, providerIds, emailVerified, emailVerifiedAt, createdAt, updatedAt, lastLoginAt, lastLoginProvider)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        user.email || null,
        user.phone || null,
        user.passwordHash || null,
        user.name,
        user.avatar || null,
        user.role || 'CLIENT',
        user.language || 'ZH',
        JSON.stringify(user.providers || []),
        JSON.stringify(user.providerIds || {}),
        user.emailVerified || false,
        toMySQLDate(user.emailVerifiedAt),
        toMySQLDate(user.createdAt),
        toMySQLDate(user.updatedAt),
        toMySQLDate(user.lastLoginAt),
        user.lastLoginProvider || null
      ]
    )
  }
  console.log(`Migrated ${jsonData.users?.length || 0} users`)

  // Migrate resetTokens
  for (const token of (jsonData.resetTokens || [])) {
    await connection.execute(
      `INSERT INTO resetTokens (id, userId, token, expiresAt, usedAt, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [token.id, token.userId, token.token, toMySQLDate(token.expiresAt), toMySQLDate(token.usedAt), toMySQLDate(token.createdAt)]
    )
  }
  console.log(`Migrated ${jsonData.resetTokens?.length || 0} resetTokens`)

  // Migrate registerCodes
  for (const code of (jsonData.registerCodes || [])) {
    await connection.execute(
      `INSERT INTO registerCodes (id, email, code, name, phone, passwordHash, language, attempts, resendCount, expiresAt, verifiedAt, createdAt, updatedAt, sentAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code.id,
        code.email,
        code.code,
        code.name || null,
        code.phone || null,
        code.passwordHash || null,
        code.language || 'ZH',
        code.attempts || 0,
        code.resendCount || 0,
        toMySQLDate(code.expiresAt),
        toMySQLDate(code.verifiedAt),
        toMySQLDate(code.createdAt),
        toMySQLDate(code.updatedAt),
        toMySQLDate(code.sentAt)
      ]
    )
  }
  console.log(`Migrated ${jsonData.registerCodes?.length || 0} registerCodes`)

  // Migrate consultations
  for (const consultation of (jsonData.consultations || [])) {
    await connection.execute(
      `INSERT INTO consultations (id, name, email, phone, country, region, identityType, preferredContact, serviceType, budget, duration, configuratorData, consentGiven, consentTimestamp, message, status, notes, notesArr, assignedTo, userId, createdAt, updatedAt, repliedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        consultation.id,
        consultation.name,
        consultation.email,
        consultation.phone || null,
        consultation.country || null,
        consultation.region || null,
        consultation.identityType || null,
        consultation.preferredContact || 'EMAIL',
        consultation.serviceType || null,
        consultation.budget || null,
        consultation.duration || null,
        JSON.stringify(consultation.configuratorData || null),
        consultation.consentGiven || false,
        toMySQLDate(consultation.consentTimestamp),
        consultation.message || null,
        consultation.status || 'PENDING',
        consultation.notes || null,
        JSON.stringify(consultation.notesArr || []),
        consultation.assignedTo || null,
        consultation.userId || null,
        toMySQLDate(consultation.createdAt),
        toMySQLDate(consultation.updatedAt),
        toMySQLDate(consultation.repliedAt)
      ]
    )
  }
  console.log(`Migrated ${jsonData.consultations?.length || 0} consultations`)

  // Migrate assessments
  for (const assessment of (jsonData.assessments || [])) {
    await connection.execute(
      `INSERT INTO assessments (id, name, email, phone, type, healthStatus, stayDuration, familyAccompanied, priorities, outputFormat, status, notes, assignedTo, userId, createdAt, updatedAt, repliedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        assessment.id,
        assessment.name,
        assessment.email,
        assessment.phone || null,
        assessment.type || 'PERSONAL',
        assessment.healthStatus || null,
        assessment.stayDuration || 'SHORT',
        assessment.familyAccompanied || 'ALONE',
        JSON.stringify(assessment.priorities || []),
        assessment.outputFormat || 'REPORT',
        assessment.status || 'PENDING',
        assessment.notes || null,
        assessment.assignedTo || null,
        assessment.userId || null,
        toMySQLDate(assessment.createdAt),
        toMySQLDate(assessment.updatedAt),
        toMySQLDate(assessment.repliedAt)
      ]
    )
  }
  console.log(`Migrated ${jsonData.assessments?.length || 0} assessments`)

  // Migrate memberships
  for (const membership of (jsonData.memberships || [])) {
    await connection.execute(
      `INSERT INTO memberships (id, userId, tier, status, notes, startDate, endDate, adminNotes, createdAt, updatedAt, approvedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        membership.id,
        membership.userId,
        membership.tier,
        membership.status || 'APPLIED',
        membership.notes || null,
        toMySQLDate(membership.startDate),
        toMySQLDate(membership.endDate),
        membership.adminNotes || null,
        toMySQLDate(membership.createdAt),
        toMySQLDate(membership.updatedAt),
        toMySQLDate(membership.approvedAt)
      ]
    )
  }
  console.log(`Migrated ${jsonData.memberships?.length || 0} memberships`)

  // Migrate partners
  for (const partner of (jsonData.partners || [])) {
    await connection.execute(
      `INSERT INTO partners (id, name, nameEn, type, city, description, website, contact, isActive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        partner.id,
        partner.name,
        partner.nameEn || null,
        partner.type || 'OTHER',
        partner.city || null,
        partner.description || null,
        partner.website || null,
        partner.contact || null,
        partner.isActive !== false,
        toMySQLDate(partner.createdAt),
        toMySQLDate(partner.updatedAt)
      ]
    )
  }
  console.log(`Migrated ${jsonData.partners?.length || 0} partners`)

  // Migrate membershipPlans - WITH CORRECTED BENEFITS
  const correctedPlans = [
    {
      id: '0a0d90b2-cf58-4bff-9326-4d6dd3d8fc28',
      code: 'TRIAL',
      name: '体验套餐',
      nameEn: 'Trial Package',
      price: 999,
      currency: 'USD',
      period: 'TRIAL',
      services: {
        tripsPerYear: 1,
        daysPerTrip: 7,
        totalDays: 7,
        airportPickup: true,
        beds: 1,
        roomType: 'STANDARD',
        checkupsPerYear: 1,
        checkupType: 'STANDARD',
        tcmSessions: 0,
        familyMembers: 0,
        medicalCoordination: true,
        secondOpinion: 0,
        greenChannel: false,
        greenChannelDays: 0,
        escortDays: 0,
        surgeryCoordination: false,
        insuranceAmount: 0,
        healthAdvisor: false,
        dedicatedStaff: false,
        privateButler: false
      },
      benefits: [
        '单次来华体检体验（7 天）',
        '标准住宿安排',
        '1 次标准体检套餐',
        '机场接送服务',
        '中文/英文协调服务',
        '体检报告解读'
      ],
      excluded: [
        '医疗保险',
        '中医理疗',
        '第二诊疗意见',
        '绿色通道',
        '陪诊服务',
        '专属健康顾问',
        '家庭共享'
      ],
      sortOrder: 1,
      isActive: true
    },
    {
      id: '9f9f6338-6088-43c2-9c13-7d57ef5122c9',
      code: 'BASIC',
      name: '基础会员',
      nameEn: 'Basic Membership',
      price: 1999,
      currency: 'USD',
      period: 'YEAR',
      services: {
        tripsPerYear: 1,
        daysPerTrip: 15,
        totalDays: 15,
        airportPickup: true,
        beds: 1,
        roomType: 'STANDARD',
        checkupsPerYear: 1,
        checkupType: 'STANDARD',
        tcmSessions: 0,
        familyMembers: 0,
        medicalCoordination: true,
        secondOpinion: 0,
        greenChannel: false,
        greenChannelDays: 0,
        escortDays: 0,
        surgeryCoordination: false,
        insuranceAmount: 50000,
        healthAdvisor: false,
        dedicatedStaff: false,
        privateButler: false
      },
      benefits: [
        '年度 15 天康养住宿权益',
        '1 次来华安排（不超过 15 天）',
        '1 张床位标准间住宿',
        '1 次标准体检套餐',
        '机场接送服务',
        '医疗协调服务',
        '$50,000 医疗保险',
        '中文/英文协调服务',
        '体检报告解读'
      ],
      excluded: [
        '家庭共享',
        '中医理疗',
        '第二诊疗意见',
        '绿色通道',
        '陪诊服务',
        '专属健康顾问',
        '专属客服',
        '手术安排'
      ],
      sortOrder: 2,
      isActive: true
    },
    {
      id: '3fc2ea36-0149-47ea-835e-d62e7c2c2e97',
      code: 'PREMIUM',
      name: '中级会员',
      nameEn: 'Premium Membership',
      price: 9999,
      currency: 'USD',
      period: 'YEAR',
      services: {
        tripsPerYear: 2,
        daysPerTrip: 15,
        totalDays: 30,
        airportPickup: true,
        beds: 1,
        roomType: 'STANDARD',
        checkupsPerYear: 1,
        checkupType: 'DEEP',
        tcmSessions: 1,
        familyMembers: 0,
        medicalCoordination: true,
        secondOpinion: 1,
        greenChannel: true,
        greenChannelDays: 5,
        escortDays: 3,
        surgeryCoordination: false,
        insuranceAmount: 100000,
        healthAdvisor: true,
        dedicatedStaff: false,
        privateButler: false
      },
      benefits: [
        '年度 30 天康养住宿权益',
        '2 次来华安排（每次不超过 15 天）',
        '1 张床位标准间住宿',
        '1 次深度体检套餐',
        '1 次中医理疗服务',
        '机场接送服务',
        '医疗路径协调',
        '1 次第二诊疗意见',
        '医疗绿色通道（5 天）',
        '3 天陪诊服务',
        '$100,000 医疗保险',
        '专属健康顾问',
        '中文/英文协调服务'
      ],
      excluded: [
        '家庭共享',
        '手术安排',
        '全程陪诊',
        '私人管家',
        '顶级医疗资源对接'
      ],
      sortOrder: 3,
      isActive: true
    },
    {
      id: '4d079855-1635-4c69-9b48-d963439635c6',
      code: 'VIP',
      name: '高级会员',
      nameEn: 'VIP Membership',
      price: 29999,
      currency: 'USD',
      period: 'YEAR',
      services: {
        tripsPerYear: 4,
        daysPerTrip: 15,
        totalDays: 60,
        airportPickup: true,
        beds: 1,
        roomType: 'SUITE',
        checkupsPerYear: 2,
        checkupType: 'DEEP',
        tcmSessions: 2,
        familyMembers: 5,
        medicalCoordination: true,
        secondOpinion: 999,
        greenChannel: true,
        greenChannelDays: 999,
        escortDays: 999,
        surgeryCoordination: true,
        insuranceAmount: 500000,
        healthAdvisor: true,
        dedicatedStaff: true,
        privateButler: true
      },
      benefits: [
        '年度 60 天康养住宿权益',
        '4 次来华安排（每次不超过 15 天）',
        '套房住宿安排',
        '2 次深度体检套餐',
        '2 次中医理疗服务',
        '机场接送服务',
        '不限次医疗路径协调',
        '不限次第二诊疗意见',
        '不限天医疗绿色通道',
        '全程陪诊服务',
        '手术安排协调',
        '多科室会诊',
        '术后康复跟踪',
        '$500,000 医疗保险',
        '专属健康顾问',
        '专属客服（7x24 小时）',
        '私人管家',
        '顶级医疗资源对接',
        '5 人家庭共享（本人 +4 位家属）'
      ],
      excluded: [],
      sortOrder: 4,
      isActive: true
    }
  ]

  for (const plan of correctedPlans) {
    await connection.execute(
      `INSERT INTO membershipPlans (id, code, name, nameEn, price, currency, period, services, benefits, excluded, sortOrder, isActive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        plan.id, plan.code, plan.name, plan.nameEn, plan.price, plan.currency,
        plan.period, JSON.stringify(plan.services), JSON.stringify(plan.benefits),
        JSON.stringify(plan.excluded), plan.sortOrder, plan.isActive
      ]
    )
  }
  console.log(`Migrated ${correctedPlans.length} membershipPlans (with corrected benefits)`)

  await connection.end()
  console.log('\n✅ Migration completed successfully!')
}

migrate().catch(err => {
  console.error('Migration failed:', err)
  process.exit(1)
})
