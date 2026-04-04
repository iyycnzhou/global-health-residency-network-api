/**
 * Database Seed Script
 */

const fs = require('fs')
const path = require('path')
const bcrypt = require('bcryptjs')
const { v4: uuidv4 } = require('uuid')

const dbPath = path.join(__dirname, 'data.json')

function timestamp() {
  return new Date().toISOString()
}

console.log('\n🔧 Initializing database...\n')

// Clear existing data
if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath)
  console.log('✅ Cleared existing database.')
}

// Create initial data
const data = {
  users: [],
  resetTokens: [],  // 新增
  consultations: [],
  memberships: [],
  partners: []
}

// Password for test accounts
const testPassword = 'test123456'
const passwordHash = bcrypt.hashSync(testPassword, 10)

// ============================================
// Users
// ============================================

// Client user (Chinese)
data.users.push({
  id: uuidv4(),
  email: 'test@example.com',
  phone: '+86 13800138000',
  passwordHash,
  name: 'Test User',
  avatar: null,
  role: 'CLIENT',
  language: 'ZH',
  providers: ['EMAIL'],
  providerIds: {},
  emailVerified: false,
  emailVerifiedAt: null,
  createdAt: timestamp(),
  updatedAt: timestamp(),
  lastLoginAt: null,
  lastLoginProvider: null
})

// Admin user
data.users.push({
  id: uuidv4(),
  email: 'admin@example.com',
  phone: '+86 13900139000',
  passwordHash,
  name: 'Admin User',
  avatar: null,
  role: 'ADMIN',
  language: 'ZH',
  providers: ['EMAIL'],
  providerIds: {},
  emailVerified: true,
  emailVerifiedAt: timestamp(),
  createdAt: timestamp(),
  updatedAt: timestamp(),
  lastLoginAt: null,
  lastLoginProvider: null
})

// Staff user (English)
data.users.push({
  id: uuidv4(),
  email: 'staff@example.com',
  phone: null,
  passwordHash,
  name: 'Staff Member',
  avatar: null,
  role: 'STAFF',
  language: 'EN',
  providers: ['EMAIL'],
  providerIds: {},
  emailVerified: true,
  emailVerifiedAt: timestamp(),
  createdAt: timestamp(),
  updatedAt: timestamp(),
  lastLoginAt: null,
  lastLoginProvider: null
})

// Multi-provider user (模拟已关联 Google)
const googleUserId = uuidv4()
data.users.push({
  id: googleUserId,
  email: 'google@example.com',
  phone: null,
  passwordHash: null,  // 无密码，纯第三方登录
  name: 'Google User',
  avatar: 'https://lh3.googleusercontent.com/a/default-user',
  role: 'CLIENT',
  language: 'EN',
  providers: ['GOOGLE'],
  providerIds: { google: 'google-user-12345' },
  emailVerified: true,  // Google 登录默认已验证
  emailVerifiedAt: timestamp(),
  createdAt: timestamp(),
  updatedAt: timestamp(),
  lastLoginAt: null,
  lastLoginProvider: null
})

// ============================================
// Consultations
// ============================================

data.consultations.push({
  id: uuidv4(),
  name: '张三',
  email: 'zhangsan@example.com',
  phone: '+86 13700137000',
  country: 'CN',
  region: '北京',
  identityType: '个人',
  preferredContact: 'EMAIL',
  serviceType: 'VIP_HEALTH',
  budget: '高级',
  duration: '年度',
  configuratorData: null,
  consentGiven: true,
  consentTimestamp: timestamp(),
  message: '需要 VIP 健康权益服务',
  status: 'PENDING',
  notes: null,
  assignedTo: null,
  userId: null,
  createdAt: timestamp(),
  updatedAt: timestamp(),
  repliedAt: null
})

data.consultations.push({
  id: uuidv4(),
  name: '李四',
  email: 'lisi@example.com',
  phone: null,
  country: 'US',
  region: 'California',
  identityType: '企业',
  preferredContact: 'EMAIL',
  serviceType: 'VIP_LIFESTYLE',
  budget: '标准',
  duration: '季度',
  configuratorData: { services: ['机场接送', '酒店预订'] },
  consentGiven: true,
  consentTimestamp: timestamp(),
  message: '企业员工福利咨询',
  status: 'REPLIED',
  notes: '已发送方案文档',
  assignedTo: data.users.find(u => u.role === 'STAFF').id,
  userId: null,
  createdAt: timestamp(),
  updatedAt: timestamp(),
  repliedAt: timestamp()
})

// ============================================
// Memberships
// ============================================

data.memberships.push({
  id: uuidv4(),
  userId: data.users.find(u => u.email === 'test@example.com').id,
  tier: 'FAMILY',
  status: 'APPLIED',
  notes: '家庭会员申请',
  startDate: null,
  endDate: null,
  adminNotes: null,
  createdAt: timestamp(),
  updatedAt: timestamp(),
  approvedAt: null
})

// ============================================
// Partners (预留)
// ============================================

data.partners.push({
  id: uuidv4(),
  name: '北京协和医院',
  nameEn: 'Peking Union Medical College Hospital',
  type: 'HOSPITAL',
  city: '北京',
  description: '顶尖医疗机构',
  website: 'https://www.pumch.cn',
  contact: null,
  isActive: true,
  createdAt: timestamp(),
  updatedAt: timestamp()
})

// Save database
fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))

console.log('\n✅ Created client user: test@example.com')
console.log('✅ Created admin user: admin@example.com')
console.log('✅ Created staff user: staff@example.com')
console.log('✅ Created Google-only user: google@example.com')
console.log('✅ Created consultation: 张三')
console.log('✅ Created consultation: 李四')
console.log('✅ Created membership: FAMILY')
console.log('✅ Created partner: 北京协和医院')

console.log('\n🎉 Seeding completed!\n')

console.log('═══════════════════════════════════════════════════════')
console.log('Test Accounts (password: test123456)')
console.log('═══════════════════════════════════════════════════════')
console.log('  test@example.com   - Client (ZH)')
console.log('  admin@example.com  - Admin')
console.log('  staff@example.com  - Staff (EN)')
console.log('═══════════════════════════════════════════════════════')
console.log('  google@example.com - Google-only (no password)')
console.log('  Provider: GOOGLE, ID: google-user-12345')
console.log('═══════════════════════════════════════════════════════\n')