/**
 * 初始化会员计划数据
 * 根据商业分析调整后的定价和服务内容
 */

const fs = require('fs')
const path = require('path')
const { v4: uuidv4 } = require('uuid')

const dbPath = path.join(__dirname, '../prisma/data.json')

// 读取数据库
function loadDB() {
  return JSON.parse(fs.readFileSync(dbPath, 'utf8'))
}

// 保存数据库
function saveDB(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))
}

// 会员计划数据（基于商业分析调整）
const membershipPlans = [
  {
    id: uuidv4(),
    code: 'TRIAL',
    name: '体验套餐',
    nameEn: 'Trial Package',
    price: 999,
    currency: 'USD',
    period: 'TRIAL',
    services: {
      // 来华服务
      tripsPerYear: 1,
      daysPerTrip: 7,
      totalDays: 7,
      airportPickup: true,
      // 住宿服务
      beds: 1,
      roomType: 'STANDARD',
      // 体检服务
      checkupsPerYear: 1,
      checkupType: 'STANDARD',
      // 中医理疗
      tcmSessions: 0,
      // 家庭共享
      familyMembers: 0,
      // 医疗服务
      medicalCoordination: true,
      secondOpinion: 0,
      greenChannel: false,
      greenChannelDays: 0,
      escortDays: 0,
      surgeryCoordination: false,
      // 保险
      insuranceAmount: 0,
      // 服务人员
      healthAdvisor: false,
      dedicatedStaff: false,
      privateButler: false
    },
    benefits: [
      '单次来华体检体验（7天）',
      '标准住宿安排',
      '1次标准体检套餐',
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
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: uuidv4(),
    code: 'BASIC',
    name: '基础会员',
    nameEn: 'Basic Membership',
    price: 1999,
    currency: 'USD',
    period: 'YEAR',
    services: {
      // 来华服务 - 改为"天数绑定"而非"次数绑定"
      tripsPerYear: 2,
      daysPerTrip: 15,
      totalDays: 30, // 年度30天驻留
      airportPickup: true,
      // 住宿服务
      beds: 1,
      roomType: 'STANDARD',
      // 体检服务
      checkupsPerYear: 1,
      checkupType: 'STANDARD',
      // 中医理疗
      tcmSessions: 0,
      // 家庭共享
      familyMembers: 1,
      // 医疗服务
      medicalCoordination: true,
      secondOpinion: 1, // 1次第二诊疗意见
      greenChannel: false,
      greenChannelDays: 0,
      escortDays: 0,
      surgeryCoordination: false,
      // 保险
      insuranceAmount: 50000, // $50K 医疗保险
      // 服务人员
      healthAdvisor: false,
      dedicatedStaff: false,
      privateButler: false
    },
    benefits: [
      '年度30天驻留权益',
      '2次来华安排（每次不超过15天）',
      '1张床位标准间住宿',
      '1次标准体检套餐',
      '机场接送服务',
      '医疗协调服务',
      '1次第二诊疗意见',
      '$50,000 医疗保险',
      '中文/英文协调服务',
      '体检报告解读'
    ],
    excluded: [
      '中医理疗',
      '绿色通道',
      '陪诊服务',
      '专属健康顾问',
      '专属客服',
      '手术安排'
    ],
    sortOrder: 2,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: uuidv4(),
    code: 'PREMIUM',
    name: '中级会员',
    nameEn: 'Premium Membership',
    price: 4999, // 降低价格（原 $9,999）
    currency: 'USD',
    period: 'YEAR',
    services: {
      // 来华服务
      tripsPerYear: 3,
      daysPerTrip: 20,
      totalDays: 60, // 年度60天驻留
      airportPickup: true,
      // 住宿服务
      beds: 2,
      roomType: 'DOUBLE',
      // 体检服务
      checkupsPerYear: 1,
      checkupType: 'DEEP',
      // 中医理疗
      tcmSessions: 1,
      // 家庭共享
      familyMembers: 3,
      // 医疗服务
      medicalCoordination: true,
      secondOpinion: 2,
      greenChannel: true,
      greenChannelDays: 5,
      escortDays: 5,
      surgeryCoordination: false,
      // 保险
      insuranceAmount: 100000, // $100K 医疗保险
      // 服务人员
      healthAdvisor: true,
      dedicatedStaff: false,
      privateButler: false
    },
    benefits: [
      '年度60天驻留权益',
      '3次来华安排（每次不超过20天）',
      '2张床位双人间住宿',
      '1次深度体检套餐',
      '1次中医理疗服务',
      '机场接送服务',
      '医疗路径协调',
      '2次第二诊疗意见',
      '医疗绿色通道（5天）',
      '5天陪诊服务',
      '$100,000 医疗保险',
      '专属健康顾问',
      '中文/英文协调服务',
      '3人家庭共享'
    ],
    excluded: [
      '手术安排',
      '全程陪诊',
      '私人管家',
      '顶级医疗资源对接'
    ],
    sortOrder: 3,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: uuidv4(),
    code: 'VIP',
    name: '高级会员',
    nameEn: 'VIP Membership',
    price: 29999, // 大幅降低价格（原 $59,999）
    currency: 'USD',
    period: 'YEAR',
    services: {
      // 来华服务
      tripsPerYear: 6,
      daysPerTrip: 15,
      totalDays: 90, // 年度90天驻留
      airportPickup: true,
      // 住宿服务
      beds: 3,
      roomType: 'SUITE',
      // 体检服务
      checkupsPerYear: 2,
      checkupType: 'DEEP',
      // 中医理疗
      tcmSessions: 2,
      // 家庭共享
      familyMembers: 5,
      // 医疗服务
      medicalCoordination: true,
      secondOpinion: 999, // 不限次
      greenChannel: true,
      greenChannelDays: 999, // 不限天
      escortDays: 999, // 不限天
      surgeryCoordination: true,
      // 保险
      insuranceAmount: 500000, // $500K 医疗保险
      // 服务人员
      healthAdvisor: true,
      dedicatedStaff: true,
      privateButler: true
    },
    benefits: [
      '年度90天驻留权益',
      '不限来华次数',
      '套房住宿安排',
      '2次深度体检套餐',
      '2次中医理疗服务',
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
      '专属客服（7x24小时）',
      '私人管家',
      '顶级医疗资源对接',
      '5人家庭共享'
    ],
    excluded: [],
    sortOrder: 4,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
]

// 执行初始化
function init() {
  console.log('=== 初始化会员计划数据 ===')
  
  const db = loadDB()
  
  // 检查是否已存在会员计划
  if (db.membershipPlans && db.membershipPlans.length > 0) {
    console.log('会员计划已存在，跳过初始化')
    console.log('现有计划数量:', db.membershipPlans.length)
    return
  }
  
  // 添加会员计划
  db.membershipPlans = membershipPlans
  
  // 保存
  saveDB(db)
  
  console.log('会员计划初始化完成！')
  console.log('')
  console.log('已创建会员计划：')
  membershipPlans.forEach(plan => {
    console.log(`  ${plan.code}: ${plan.name} - $${plan.price}`)
    console.log(`    驻留天数: ${plan.services.totalDays}天/年`)
    console.log(`    体检次数: ${plan.services.checkupsPerYear}次`)
    console.log(`    家庭共享: ${plan.services.familyMembers}人`)
  })
  console.log('')
  console.log('文件已保存至: prisma/data.json')
}

init()