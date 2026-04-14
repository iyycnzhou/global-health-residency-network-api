# 会员权益数据库设计文档

**版本**: v1.0  
**日期**: 2026-04-05  
**数据库**: PostgreSQL + Prisma ORM

---

## 📊 ER 图

```
┌─────────────────────┐       ┌─────────────────────┐
│  MembershipTierInfo │       │   BenefitCategory   │
│  (会员等级表)        │       │   (权益分类表)       │
├─────────────────────┤       ├─────────────────────┤
│ id                  │       │ id                  │
│ code                │       │ code                │
│ nameZh              │       │ nameZh              │
│ nameEn              │       │ nameEn              │
│ price               │       │ icon                │
│ priceUnit           │       │ sortOrder           │
│ descriptionZh       │       │ isActive            │
│ descriptionEn       │       │ createdAt           │
│ sortOrder           │       │ updatedAt           │
│ isActive            │       └──────────┬──────────┘
│ createdAt           │                  │
│ updatedAt           │                  │ 1:N
└──────────┬──────────┘                  │
           │ 1:N                         │
           │                             ▼
           │                    ┌─────────────────────┐
           │                    │      Benefit        │
           │                    │    (权益项目表)      │
           │                    ├─────────────────────┤
           │                    │ id                  │
           │                    │ categoryId          │──┐
           │                    │ code                │  │
           │                    │ nameZh              │  │
           │                    │ nameEn              │  │
           │                    │ descriptionZh       │  │
           │                    │ descriptionEn       │  │
           │                    │ unitType            │  │
           │                    │ valueDefault        │  │
           │                    │ isUnlimited         │  │
           │                    │ hasDuration         │  │
           │                    │ durationDays        │  │
           │                    │ estimatedValueCny   │  │
           │                    │ estimatedValueUsd   │  │
           │                    │ icon                │  │
           │                    │ sortOrder           │  │
           │                    │ isActive            │  │
           │                    │ createdAt           │  │
           │                    │ updatedAt           │  │
           │                    └──────────┬──────────┘
           │                               │
           │                               │ N:M (via MembershipBenefit)
           │                               │
           ▼                               ▼
┌─────────────────────────────────────────────────────┐
│              MembershipBenefit                      │
│            (会员权益关联表)                          │
├─────────────────────────────────────────────────────┤
│ id                                                  │
│ tierId ─────────────────────────────────────────────┤
│ benefitId ──────────────────────────────────────────┤
│ isEnabled                                           │
│ quantity                                            │
│ isUnlimited                                         │
│ unitOverride                                        │
│ notesZh                                             │
│ notesEn                                             │
│ sortOrder                                           │
│ createdAt                                           │
│ updatedAt                                           │
└─────────────────────────────────────────────────────┘
```

---

## 📋 表结构详细说明

### 1. MembershipTierInfo (会员等级表)

存储三级会员的基本信息。

| 字段 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| id | UUID | ✅ | uuid() | 主键 |
| code | String | ✅ | - | 唯一标识：BASIC, PREMIUM, VIP |
| nameZh | String | ✅ | - | 中文名称：基础会员，中级会员，高级会员 |
| nameEn | String | ✅ | - | 英文名称：Basic Membership, Premium Membership, VIP Membership |
| price | Int | ✅ | - | 价格（美元）：1999, 9999, 29999 |
| priceUnit | String | ✅ | "USD/year" | 价格单位 |
| descriptionZh | String | ❌ | null | 中文描述 |
| descriptionEn | String | ❌ | null | 英文描述 |
| sortOrder | Int | ✅ | 0 | 显示顺序：1, 2, 3 |
| isActive | Boolean | ✅ | true | 是否启用 |
| createdAt | DateTime | ✅ | now() | 创建时间 |
| updatedAt | DateTime | ✅ | now() | 更新时间 |

**示例数据**：
```json
{
  "code": "BASIC",
  "nameZh": "基础会员",
  "nameEn": "Basic Membership",
  "price": 1999,
  "priceUnit": "USD/year",
  "descriptionZh": "入门体验，轻松开启健康驻留之旅",
  "descriptionEn": "Entry-level experience for health residency journey",
  "sortOrder": 1
}
```

---

### 2. BenefitCategory (权益分类表)

存储权益的分类，用于前端分组展示。

| 字段 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| id | UUID | ✅ | uuid() | 主键 |
| code | String | ✅ | - | 唯一标识 |
| nameZh | String | ✅ | - | 中文名称 |
| nameEn | String | ✅ | - | 英文名称 |
| icon | String | ❌ | null | 图标名称 |
| sortOrder | Int | ✅ | 0 | 显示顺序 |
| isActive | Boolean | ✅ | true | 是否启用 |
| createdAt | DateTime | ✅ | now() | 创建时间 |
| updatedAt | DateTime | ✅ | now() | 更新时间 |

**分类列表**：

| code | nameZh | nameEn | icon |
|------|--------|--------|------|
| HEALTH_SCREENING | 健康筛查 | Health Screening | 🏥 |
| WELLNESS_STAY | 康养住宿 | Wellness Stay | 🏨 |
| TRAVEL | 来华服务 | Travel Services | ✈️ |
| LANGUAGE | 语言服务 | Language Services | 🗣️ |
| MEDICAL_COORD | 医疗协调 | Medical Coordination | 🩺 |
| SECOND_OPINION | 第二诊疗意见 | Second Opinion | 📋 |
| FAMILY | 家庭共享 | Family Sharing | 👨‍👩‍👧‍👦 |
| FOLLOW_UP | 后续跟进 | Follow-up | 📞 |
| EXCLUSIVE | 专属服务 | Exclusive Services | ⭐ |

---

### 3. Benefit (权益项目表)

存储所有可能的权益项目，可复用。

| 字段 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| id | UUID | ✅ | uuid() | 主键 |
| categoryId | UUID | ✅ | - | 关联分类 ID |
| code | String | ✅ | - | 唯一标识 |
| nameZh | String | ✅ | - | 中文名称 |
| nameEn | String | ✅ | - | 英文名称 |
| descriptionZh | String | ❌ | null | 中文详细说明 |
| descriptionEn | String | ❌ | null | 英文详细说明 |
| unitType | String | ❌ | null | 单位：次/年，天/年，项/年，人，不限次 |
| valueDefault | Int | ❌ | 0 | 默认数量值 |
| isUnlimited | Boolean | ✅ | false | 是否不限次数 |
| hasDuration | Boolean | ✅ | false | 是否有时间限制 |
| durationDays | Int | ❌ | null | 时间限制天数 |
| estimatedValueCny | Int | ❌ | null | 价值估算（人民币） |
| estimatedValueUsd | Int | ❌ | null | 价值估算（美元） |
| icon | String | ❌ | null | 图标 |
| sortOrder | Int | ✅ | 0 | 显示顺序 |
| isActive | Boolean | ✅ | true | 是否启用 |
| createdAt | DateTime | ✅ | now() | 创建时间 |
| updatedAt | DateTime | ✅ | now() | 更新时间 |

**权益项目示例**：

| code | nameZh | nameEn | categoryId | unitType | valueDefault | isUnlimited |
|------|--------|--------|------------|----------|--------------|-------------|
| FULL_BODY_CHECKUP | 全身体检 | Full Body Checkup | HEALTH_SCREENING | 次/年 | 1 | false |
| SPECIALIST_CHECKUP | 专科检查 | Specialist Checkup | HEALTH_SCREENING | 项/年 | 0 | false |
| WELLNESS_BED | 康养床位 | Wellness Bed | WELLNESS_STAY | 天/年 | 0 | false |
| AIRPORT_PICKUP | 机场接送 | Airport Pickup | TRAVEL | 次 | 0 | false |
| MEDICAL_TRANSLATION | 医疗翻译 | Medical Translation | LANGUAGE | 次 | 0 | false |
| SECOND_OPINION_SERVICE | 第二诊疗意见 | Second Opinion Service | SECOND_OPINION | 次/年 | 0 | false |
| FAMILY_SHARE | 家庭共享 | Family Sharing | FAMILY | 人 | 0 | false |
| REMOTE_CONSULT | 远程咨询 | Remote Consultation | FOLLOW_UP | 次/年 | 0 | false |
| HEALTH_ADVISOR | 专属健康顾问 | Exclusive Health Advisor | EXCLUSIVE | 个 | 0 | false |

---

### 4. MembershipBenefit (会员权益关联表)

存储每个会员等级对应的具体权益配置。

| 字段 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| id | UUID | ✅ | uuid() | 主键 |
| tierId | UUID | ✅ | - | 会员等级 ID |
| benefitId | UUID | ✅ | - | 权益项目 ID |
| isEnabled | Boolean | ✅ | true | 是否包含此权益 |
| quantity | Int | ✅ | 0 | 数量（0 表示不包含） |
| isUnlimited | Boolean | ✅ | false | 是否不限次数 |
| unitOverride | String | ❌ | null | 单位覆盖（如"每次≤7 天"） |
| notesZh | String | ❌ | null | 备注（中文） |
| notesEn | String | ❌ | null | 备注（英文） |
| sortOrder | Int | ✅ | 0 | 显示顺序 |
| createdAt | DateTime | ✅ | now() | 创建时间 |
| updatedAt | DateTime | ✅ | now() | 更新时间 |

**唯一约束**：(tierId, benefitId) - 每个等级 + 权益组合唯一

**配置示例**：

| tierId | benefitId | isEnabled | quantity | isUnlimited | unitOverride | notesZh |
|--------|-----------|-----------|----------|-------------|--------------|---------|
| BASIC | FULL_BODY_CHECKUP | true | 1 | false | - | - |
| BASIC | WELLNESS_BED | true | 15 | false | - | - |
| BASIC | FAMILY_SHARE | false | 0 | false | - | 需升级高级会员 |
| PREMIUM | FULL_BODY_CHECKUP | true | 2 | false | - | - |
| PREMIUM | WELLNESS_BED | true | 30 | false | - | - |
| PREMIUM | SECOND_OPINION_SERVICE | true | 1 | false | - | 国内外专家二次诊断 |
| PREMIUM | FAMILY_SHARE | false | 0 | false | - | 需升级高级会员 |
| VIP | FULL_BODY_CHECKUP | true | 0 | true | - | 不限次数 |
| VIP | WELLNESS_BED | true | 60 | false | - | - |
| VIP | SECOND_OPINION_SERVICE | true | 0 | true | - | 不限次数 |
| VIP | FAMILY_SHARE | true | 5 | false | 人 | 最多 5 人 |

---

## 🔧 数据库迁移

### 步骤 1: 更新 Schema

```bash
cd /mnt/d/openclaw/workspace/projects/global-health-residency-network/api
# schema.prisma 已更新
```

### 步骤 2: 生成 Prisma Client

```bash
npx prisma generate
```

### 步骤 3: 创建迁移

```bash
npx prisma migrate dev --name add_membership_benefits
```

### 步骤 4: 初始化数据

创建 seed 脚本：`prisma/seed.js`

```javascript
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

async function main() {
  // 1. 创建会员等级
  const basic = await prisma.membershipTierInfo.create({
    data: {
      code: 'BASIC',
      nameZh: '基础会员',
      nameEn: 'Basic Membership',
      price: 1999,
      priceUnit: 'USD/year',
      descriptionZh: '入门体验，轻松开启健康驻留之旅',
      descriptionEn: 'Entry-level experience for health residency journey',
      sortOrder: 1,
    },
  })

  const premium = await prisma.membershipTierInfo.create({
    data: {
      code: 'PREMIUM',
      nameZh: '中级会员',
      nameEn: 'Premium Membership',
      price: 9999,
      priceUnit: 'USD/year',
      descriptionZh: '进阶服务，全面健康管理',
      descriptionEn: 'Advanced services with comprehensive health management',
      sortOrder: 2,
    },
  })

  const vip = await prisma.membershipTierInfo.create({
    data: {
      code: 'VIP',
      nameZh: '高级会员',
      nameEn: 'VIP Membership',
      price: 29999,
      priceUnit: 'USD/year',
      descriptionZh: '高端体验，专家级专属服务',
      descriptionEn: 'Premium experience with exclusive expert services',
      sortOrder: 3,
    },
  })

  // 2. 创建权益分类
  const categories = await Promise.all([
    prisma.benefitCategory.create({
      data: { code: 'HEALTH_SCREENING', nameZh: '健康筛查', nameEn: 'Health Screening', icon: '🏥', sortOrder: 1 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'WELLNESS_STAY', nameZh: '康养住宿', nameEn: 'Wellness Stay', icon: '🏨', sortOrder: 2 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'TRAVEL', nameZh: '来华服务', nameEn: 'Travel Services', icon: '✈️', sortOrder: 3 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'LANGUAGE', nameZh: '语言服务', nameEn: 'Language Services', icon: '🗣️', sortOrder: 4 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'MEDICAL_COORD', nameZh: '医疗协调', nameEn: 'Medical Coordination', icon: '🩺', sortOrder: 5 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'SECOND_OPINION', nameZh: '第二诊疗意见', nameEn: 'Second Opinion', icon: '📋', sortOrder: 6 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'FAMILY', nameZh: '家庭共享', nameEn: 'Family Sharing', icon: '👨‍👩‍👧‍👦', sortOrder: 7 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'FOLLOW_UP', nameZh: '后续跟进', nameEn: 'Follow-up', icon: '📞', sortOrder: 8 },
    }),
    prisma.benefitCategory.create({
      data: { code: 'EXCLUSIVE', nameZh: '专属服务', nameEn: 'Exclusive Services', icon: '⭐', sortOrder: 9 },
    }),
  ])

  // 3. 创建权益项目
  const benefits = await Promise.all([
    // 健康筛查
    prisma.benefit.create({
      data: {
        categoryId: categories[0].id,
        code: 'FULL_BODY_CHECKUP',
        nameZh: '全身体检',
        nameEn: 'Full Body Checkup',
        descriptionZh: '三甲医院标准套餐（血液、影像、心电）',
        descriptionEn: 'Standard hospital package (blood, imaging, ECG)',
        unitType: '次/年',
        valueDefault: 1,
        estimatedValueCny: 5000,
        estimatedValueUsd: 700,
        sortOrder: 1,
      },
    }),
    prisma.benefit.create({
      data: {
        categoryId: categories[0].id,
        code: 'SPECIALIST_CHECKUP',
        nameZh: '专科检查',
        nameEn: 'Specialist Checkup',
        descriptionZh: '心血管/肿瘤早筛/消化系统/睡眠/内分泌',
        descriptionEn: 'Cardiovascular/Cancer screening/Digestive/Sleep/Endocrine',
        unitType: '项/年',
        valueDefault: 0,
        estimatedValueCny: 3000,
        estimatedValueUsd: 420,
        sortOrder: 2,
      },
    }),
    // 康养住宿
    prisma.benefit.create({
      data: {
        categoryId: categories[1].id,
        code: 'WELLNESS_BED',
        nameZh: '康养床位',
        nameEn: 'Wellness Bed',
        descriptionZh: '康养基地住宿',
        descriptionEn: 'Wellness base accommodation',
        unitType: '天/年',
        valueDefault: 0,
        estimatedValueCny: 300,
        estimatedValueUsd: 42,
        sortOrder: 1,
      },
    }),
    // 来华服务
    prisma.benefit.create({
      data: {
        categoryId: categories[2].id,
        code: 'AIRPORT_PICKUP',
        nameZh: '机场接送',
        nameEn: 'Airport Pickup',
        descriptionZh: '机场往返接送服务',
        descriptionEn: 'Airport transfer service',
        unitType: '次',
        valueDefault: 0,
        estimatedValueCny: 200,
        estimatedValueUsd: 28,
        sortOrder: 1,
      },
    }),
    // 语言服务
    prisma.benefit.create({
      data: {
        categoryId: categories[3].id,
        code: 'MEDICAL_TRANSLATION',
        nameZh: '医疗翻译',
        nameEn: 'Medical Translation',
        descriptionZh: '体检当日医疗翻译陪同',
        descriptionEn: 'Medical translator accompaniment',
        unitType: '次',
        valueDefault: 0,
        estimatedValueCny: 500,
        estimatedValueUsd: 70,
        sortOrder: 1,
      },
    }),
    // 第二诊疗意见
    prisma.benefit.create({
      data: {
        categoryId: categories[5].id,
        code: 'SECOND_OPINION_SERVICE',
        nameZh: '第二诊疗意见',
        nameEn: 'Second Opinion Service',
        descriptionZh: '国内外专家二次诊断',
        descriptionEn: 'Second diagnosis from domestic/international experts',
        unitType: '次/年',
        valueDefault: 0,
        estimatedValueCny: 5000,
        estimatedValueUsd: 700,
        sortOrder: 1,
      },
    }),
    // 家庭共享
    prisma.benefit.create({
      data: {
        categoryId: categories[6].id,
        code: 'FAMILY_SHARE',
        nameZh: '家庭共享',
        nameEn: 'Family Sharing',
        descriptionZh: '家庭成员共享会员权益',
        descriptionEn: 'Share membership benefits with family members',
        unitType: '人',
        valueDefault: 0,
        estimatedValueCny: 5000,
        estimatedValueUsd: 700,
        sortOrder: 1,
      },
    }),
    // 后续跟进
    prisma.benefit.create({
      data: {
        categoryId: categories[7].id,
        code: 'REMOTE_CONSULT',
        nameZh: '远程咨询',
        nameEn: 'Remote Consultation',
        descriptionZh: '检查后远程跟进咨询',
        descriptionEn: 'Remote follow-up consultation after checkup',
        unitType: '次/年',
        valueDefault: 0,
        estimatedValueCny: 300,
        estimatedValueUsd: 42,
        sortOrder: 1,
      },
    }),
    // 专属服务
    prisma.benefit.create({
      data: {
        categoryId: categories[8].id,
        code: 'HEALTH_ADVISOR',
        nameZh: '专属健康顾问',
        nameEn: 'Exclusive Health Advisor',
        descriptionZh: '一对一健康顾问服务',
        descriptionEn: 'One-on-one health advisor service',
        unitType: '个',
        valueDefault: 0,
        estimatedValueCny: 10000,
        estimatedValueUsd: 1400,
        sortOrder: 1,
      },
    }),
  ])

  // 4. 创建会员权益关联
  // BASIC 会员权益
  await prisma.membershipBenefit.createMany({
    data: [
      { tierId: basic.id, benefitId: benefits[0].id, isEnabled: true, quantity: 1 }, // FULL_BODY_CHECKUP
      { tierId: basic.id, benefitId: benefits[2].id, isEnabled: true, quantity: 15 }, // WELLNESS_BED
      { tierId: basic.id, benefitId: benefits[3].id, isEnabled: true, quantity: 4 }, // AIRPORT_PICKUP (2 次来华×2)
      { tierId: basic.id, benefitId: benefits[4].id, isEnabled: true, quantity: 1 }, // MEDICAL_TRANSLATION
      { tierId: basic.id, benefitId: benefits[5].id, isEnabled: false, quantity: 0, notesZh: '需升级中级会员' }, // SECOND_OPINION
      { tierId: basic.id, benefitId: benefits[6].id, isEnabled: false, quantity: 0, notesZh: '需升级高级会员' }, // FAMILY_SHARE
      { tierId: basic.id, benefitId: benefits[7].id, isEnabled: true, quantity: 1 }, // REMOTE_CONSULT
      { tierId: basic.id, benefitId: benefits[8].id, isEnabled: false, quantity: 0, notesZh: '需升级高级会员' }, // HEALTH_ADVISOR
    ],
  })

  // PREMIUM 会员权益
  await prisma.membershipBenefit.createMany({
    data: [
      { tierId: premium.id, benefitId: benefits[0].id, isEnabled: true, quantity: 2 }, // FULL_BODY_CHECKUP
      { tierId: premium.id, benefitId: benefits[1].id, isEnabled: true, quantity: 1 }, // SPECIALIST_CHECKUP
      { tierId: premium.id, benefitId: benefits[2].id, isEnabled: true, quantity: 30 }, // WELLNESS_BED
      { tierId: premium.id, benefitId: benefits[3].id, isEnabled: true, quantity: 8 }, // AIRPORT_PICKUP (4 次来华×2)
      { tierId: premium.id, benefitId: benefits[4].id, isEnabled: true, quantity: 4 }, // MEDICAL_TRANSLATION
      { tierId: premium.id, benefitId: benefits[5].id, isEnabled: true, quantity: 1, notesZh: '国内外专家二次诊断' }, // SECOND_OPINION
      { tierId: premium.id, benefitId: benefits[6].id, isEnabled: false, quantity: 0, notesZh: '需升级高级会员' }, // FAMILY_SHARE
      { tierId: premium.id, benefitId: benefits[7].id, isEnabled: true, quantity: 3 }, // REMOTE_CONSULT
      { tierId: premium.id, benefitId: benefits[8].id, isEnabled: false, quantity: 0, notesZh: '需升级高级会员' }, // HEALTH_ADVISOR
    ],
  })

  // VIP 会员权益
  await prisma.membershipBenefit.createMany({
    data: [
      { tierId: vip.id, benefitId: benefits[0].id, isEnabled: true, quantity: 0, isUnlimited: true }, // FULL_BODY_CHECKUP
      { tierId: vip.id, benefitId: benefits[1].id, isEnabled: true, quantity: 3 }, // SPECIALIST_CHECKUP
      { tierId: vip.id, benefitId: benefits[2].id, isEnabled: true, quantity: 60 }, // WELLNESS_BED
      { tierId: vip.id, benefitId: benefits[3].id, isEnabled: true, quantity: 0, isUnlimited: true }, // AIRPORT_PICKUP
      { tierId: vip.id, benefitId: benefits[4].id, isEnabled: true, quantity: 0, isUnlimited: true }, // MEDICAL_TRANSLATION
      { tierId: vip.id, benefitId: benefits[5].id, isEnabled: true, quantity: 0, isUnlimited: true, notesZh: '不限次数' }, // SECOND_OPINION
      { tierId: vip.id, benefitId: benefits[6].id, isEnabled: true, quantity: 5, notesZh: '最多 5 人' }, // FAMILY_SHARE
      { tierId: vip.id, benefitId: benefits[7].id, isEnabled: true, quantity: 0, isUnlimited: true }, // REMOTE_CONSULT
      { tierId: vip.id, benefitId: benefits[8].id, isEnabled: true, quantity: 1 }, // HEALTH_ADVISOR
    ],
  })

  console.log('✅ Seed data created successfully!')
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
```

运行 seed:
```bash
npx prisma db seed
```

---

## 📡 API 接口设计

### GET /api/membership/tiers

获取所有会员等级及权益。

**响应**：
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "code": "BASIC",
      "nameZh": "基础会员",
      "nameEn": "Basic Membership",
      "price": 1999,
      "priceUnit": "USD/year",
      "descriptionZh": "入门体验，轻松开启健康驻留之旅",
      "descriptionEn": "Entry-level experience...",
      "benefits": [
        {
          "category": {
            "code": "HEALTH_SCREENING",
            "nameZh": "健康筛查",
            "nameEn": "Health Screening",
            "icon": "🏥"
          },
          "items": [
            {
              "code": "FULL_BODY_CHECKUP",
              "nameZh": "全身体检",
              "nameEn": "Full Body Checkup",
              "descriptionZh": "三甲医院标准套餐",
              "isEnabled": true,
              "quantity": 1,
              "isUnlimited": false,
              "unitType": "次/年",
              "unitOverride": null,
              "notesZh": null,
              "estimatedValueUsd": 700
            }
          ]
        }
      ]
    }
  ]
}
```

### GET /api/membership/tiers/:code

获取指定会员等级详情。

### POST /api/admin/membership/tiers

创建会员等级（管理员）。

### PUT /api/admin/membership/tiers/:id

更新会员等级（管理员）。

### DELETE /api/admin/membership/tiers/:id

删除会员等级（管理员）。

### POST /api/admin/membership/benefits

创建权益项目（管理员）。

### PUT /api/admin/membership/benefits/:id

更新权益项目（管理员）。

### POST /api/admin/membership/tiers/:tierId/benefits

配置会员等级权益（管理员）。

---

## 🎯 前端使用示例

### Vue 组件获取会员权益

```javascript
// src/views/membership/Basic.vue
import { ref, onMounted } from 'vue'

const membershipData = ref(null)

onMounted(async () => {
  const response = await fetch('/api/membership/tiers/BASIC')
  const data = await response.json()
  membershipData.value = data.data
})
```

### 按分类显示权益

```vue
<template>
  <div v-for="category in membershipData.benefits" :key="category.category.code">
    <h3>{{ t(`membership.categories.${category.category.code}`) }}</h3>
    <div v-for="item in category.items" :key="item.code">
      <span v-if="item.isEnabled">
        {{ item.nameZh }}: 
        <span v-if="item.isUnlimited">不限次</span>
        <span v-else>{{ item.quantity }}{{ item.unitType }}</span>
      </span>
      <span v-else class="text-gray-400">
        {{ item.notesZh || '需升级' }}
      </span>
    </div>
  </div>
</template>
```

---

## 📝 后台管理功能

### 1. 会员等级管理
- ✅ 创建/编辑/删除会员等级
- ✅ 设置价格和描述
- ✅ 调整显示顺序
- ✅ 启用/禁用等级

### 2. 权益分类管理
- ✅ 创建/编辑/删除分类
- ✅ 设置分类图标
- ✅ 调整显示顺序

### 3. 权益项目管理
- ✅ 创建/编辑/删除权益
- ✅ 设置默认数量和价值估算
- ✅ 关联到分类

### 4. 会员权益配置
- ✅ 为每个等级配置权益
- ✅ 设置数量/是否 unlimited
- ✅ 添加备注说明
- ✅ 启用/禁用特定权益

---

## ✅ 设计优势

1. **灵活性**：权益可动态增删改，无需修改代码
2. **可扩展**：新增会员等级只需添加记录
3. **多语言**：中英文完全分离
4. **后台友好**：完整的 CRUD 支持
5. **数据一致**：外键约束保证数据完整性
6. **性能优化**：合理的索引设计

---

_文档版本：v1.0 | 最后更新：2026-04-05_
