/**
 * Membership Plans API Routes
 * 会员计划管理 API
 */

const express = require('express')
const router = express.Router()
const { membershipPlans, supportedLocales, query } = require('../lib/db')
const { authMiddleware } = require('../middleware/auth')

// ============================================
// Public Routes - 前端展示用
// ============================================

/**
 * GET /api/membership-plans
 * 获取所有激活的会员计划（公开接口，无需认证）
 * Query params: locale (zh-CN, en, etc.) - defaults to zh-CN
 */
router.get('/', async (req, res) => {
  try {
    const locale = req.query.locale || 'zh-CN'
    
    // Use locale-aware method to get plans with translated content
    const plans = await membershipPlans.listWithLocale({ activeOnly: true, locale })
    
    res.json({
      success: true,
      locale,
      plans: plans.map(p => ({
        id: p.id,
        code: p.code,
        name: p.name,
        price: p.price,
        currency: p.currency,
        period: p.period,
        services: p.services,
        benefits: p.benefits,
        excluded: p.excluded,
        sortOrder: p.sortOrder
      }))
    })
  } catch (error) {
    console.error('[MembershipPlans API] Error:', error)
    res.status(500).json({ success: false, error: '获取会员计划失败' })
  }
})

/**
 * GET /api/membership-plans/:code
 * 根据代码获取单个会员计划（公开接口）
 * Query params: locale (zh-CN, en, etc.) - defaults to zh-CN
 */
/**
 * GET /api/membership-plans/locales
 * 获取支持的语言列表
 */
router.get('/locales', async (req, res) => {
  try {
    const locales = await supportedLocales.list({ activeOnly: true })
    
    res.json({
      success: true,
      locales: locales.map(l => ({
        code: l.code,
        name: l.name,
        nativeName: l.nativeName,
        region: l.region
      }))
    })
  } catch (error) {
    console.error('[Locales API] Error:', error)
    res.status(500).json({ success: false, error: '获取语言列表失败' })
  }
})

router.get('/:code', async (req, res) => {
  try {
    const locale = req.query.locale || 'zh-CN'
    const plan = await membershipPlans.getByCodeWithLocale(req.params.code, locale)
    
    if (!plan) {
      return res.status(404).json({ success: false, error: '会员计划不存在' })
    }
    
    res.json({
      success: true,
      locale,
      plan: {
        id: plan.id,
        code: plan.code,
        name: plan.name,
        price: plan.price,
        currency: plan.currency,
        period: plan.period,
        services: plan.services,
        benefits: plan.benefits,
        excluded: plan.excluded,
        sortOrder: plan.sortOrder
      }
    })
  } catch (error) {
    console.error('[MembershipPlans API] Error:', error)
    res.status(500).json({ success: false, error: '获取会员计划失败' })
  }
})

// ============================================
// Admin Routes - 后台管理用
// ============================================

/**
 * GET /api/membership-plans/admin/list
 * 获取所有会员计划（包括未激活的）- 需要管理员权限
 */
router.get('/admin/list', authMiddleware, async (req, res) => {
  try {
    // 检查权限
    if (req.user.role !== 'ADMIN' && req.user.role !== 'STAFF') {
      return res.status(403).json({ success: false, error: '权限不足' })
    }
    
    const plans = await membershipPlans.list({})
    
    res.json({
      success: true,
      plans: plans.map(p => ({
        ...p,
        isActive: p.isActive
      })),
      total: plans.length
    })
  } catch (error) {
    console.error('[MembershipPlans API] Admin list error:', error)
    res.status(500).json({ success: false, error: '获取会员计划列表失败' })
  }
})

/**
 * POST /api/membership-plans/admin/create
 * 创建新会员计划 - 仅管理员
 */
router.post('/admin/create', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可创建会员计划' })
    }
    
    const { code, name, nameEn, price, currency, period, services, benefits, excluded, sortOrder, isActive } = req.body
    
    // 验证必填字段
    if (!code || !name || !price) {
      return res.status(400).json({ success: false, error: '缺少必填字段：code, name, price' })
    }
    
    // 检查代码是否已存在
    const existing = await membershipPlans.getByCode(code)
    if (existing) {
      return res.status(400).json({ success: false, error: '会员计划代码已存在' })
    }
    
    const plan = await membershipPlans.create({
      code,
      name,
      nameEn,
      price,
      currency,
      period,
      services,
      benefits,
      excluded,
      sortOrder: sortOrder || 0,
      isActive: isActive !== false
    })
    
    res.json({ success: true, plan })
  } catch (error) {
    console.error('[MembershipPlans API] Create error:', error)
    res.status(500).json({ success: false, error: '创建会员计划失败' })
  }
})

/**
 * PUT /api/membership-plans/admin/:id
 * 更新会员计划 - 仅管理员
 */
router.put('/admin/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可更新会员计划' })
    }
    
    const { id } = req.params
    const updateData = req.body
    
    // 移除不可修改的字段
    delete updateData.id
    delete updateData.createdAt
    
    const plan = await membershipPlans.update(id, updateData)
    
    if (!plan) {
      return res.status(404).json({ success: false, error: '会员计划不存在' })
    }
    
    res.json({ success: true, plan })
  } catch (error) {
    console.error('[MembershipPlans API] Update error:', error)
    res.status(500).json({ success: false, error: '更新会员计划失败' })
  }
})

/**
 * DELETE /api/membership-plans/admin/:id
 * 删除会员计划 - 仅管理员
 */
router.delete('/admin/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可删除会员计划' })
    }
    
    const { id } = req.params
    
    const result = await membershipPlans.delete(id)
    
    if (!result) {
      return res.status(404).json({ success: false, error: '会员计划不存在' })
    }
    
    res.json({ success: true, message: '会员计划已删除' })
  } catch (error) {
    console.error('[MembershipPlans API] Delete error:', error)
    res.status(500).json({ success: false, error: '删除会员计划失败' })
  }
})

/**
 * PUT /api/membership-plans/admin/:id/toggle
 * 启用/禁用会员计划 - 仅管理员
 */
router.put('/admin/:id/toggle', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可修改会员计划状态' })
    }
    
    const { id } = req.params
    
    const plan = await membershipPlans.getById(id)
    if (!plan) {
      return res.status(404).json({ success: false, error: '会员计划不存在' })
    }
    
    const updated = await membershipPlans.update(id, { isActive: !plan.isActive })
    
    res.json({ 
      success: true, 
      plan: updated,
      message: updated.isActive ? '会员计划已启用' : '会员计划已禁用'
    })
  } catch (error) {
    console.error('[MembershipPlans API] Toggle error:', error)
    res.status(500).json({ success: false, error: '修改会员计划状态失败' })
  }
})

// ============================================
// Translation Management APIs
// ============================================

/**
 * GET /api/membership-plans/admin/:id/translations
 * 获取会员计划的所有翻译 - 仅管理员
 */
router.get('/admin/:id/translations', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可查看翻译' })
    }
    
    const { id } = req.params
    
    // Check if plan exists
    const plan = await membershipPlans.getById(id)
    if (!plan) {
      return res.status(404).json({ success: false, error: '会员计划不存在' })
    }
    
    // Get all translations for this plan
    const translations = await query(
      'SELECT * FROM membership_plan_translations WHERE planId = ?',
      [id]
    )
    
    // Parse JSON fields
    const parsedTranslations = translations.map(t => ({
      ...t,
      benefits: typeof t.benefits === 'string' ? JSON.parse(t.benefits) : (t.benefits || []),
      excluded: typeof t.excluded === 'string' ? JSON.parse(t.excluded) : (t.excluded || [])
    }))
    
    res.json({ success: true, translations: parsedTranslations })
  } catch (error) {
    console.error('[MembershipPlans API] Get translations error:', error)
    res.status(500).json({ success: false, error: '获取翻译失败' })
  }
})

/**
 * PUT /api/membership-plans/admin/:id/translations/:locale
 * 更新会员计划的指定语言翻译 - 仅管理员
 */
router.put('/admin/:id/translations/:locale', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可修改翻译' })
    }
    
    const { id, locale } = req.params
    const { name, description, benefits, excluded } = req.body
    
    // Check if plan exists
    const plan = await membershipPlans.getById(id)
    if (!plan) {
      return res.status(404).json({ success: false, error: '会员计划不存在' })
    }
    
    // Check if locale is supported
    const localeValid = await supportedLocales.isActive(locale)
    if (!localeValid) {
      return res.status(400).json({ success: false, error: '不支持的语言代码' })
    }
    
    // Check if translation exists
    const existing = await query(
      'SELECT * FROM membership_plan_translations WHERE planId = ? AND locale = ?',
      [id, locale]
    )
    
    if (existing.length > 0) {
      // Update existing translation
      await query(
        `UPDATE membership_plan_translations 
         SET name = ?, description = ?, benefits = ?, excluded = ?, updatedAt = NOW()
         WHERE planId = ? AND locale = ?`,
        [name, description, JSON.stringify(benefits || []), JSON.stringify(excluded || []), id, locale]
      )
    } else {
      // Create new translation
      await query(
        `INSERT INTO membership_plan_translations (id, planId, locale, name, description, benefits, excluded)
         VALUES (UUID(), ?, ?, ?, ?, ?, ?)`,
        [id, locale, name, description, JSON.stringify(benefits || []), JSON.stringify(excluded || [])]
      )
    }
    
    res.json({ success: true, message: '翻译已更新' })
  } catch (error) {
    console.error('[MembershipPlans API] Update translation error:', error)
    res.status(500).json({ success: false, error: '更新翻译失败' })
  }
})

/**
 * POST /api/membership-plans/admin/:id/translations
 * 为会员计划创建新翻译 - 仅管理员
 */
router.post('/admin/:id/translations', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可创建翻译' })
    }
    
    const { id } = req.params
    const { locale, name, description, benefits, excluded } = req.body
    
    // Check if plan exists
    const plan = await membershipPlans.getById(id)
    if (!plan) {
      return res.status(404).json({ success: false, error: '会员计划不存在' })
    }
    
    // Check if locale is supported
    const localeValid = await supportedLocales.isActive(locale)
    if (!localeValid) {
      return res.status(400).json({ success: false, error: '不支持的语言代码' })
    }
    
    // Check if translation already exists
    const existing = await query(
      'SELECT * FROM membership_plan_translations WHERE planId = ? AND locale = ?',
      [id, locale]
    )
    
    if (existing.length > 0) {
      return res.status(400).json({ success: false, error: '该语言的翻译已存在' })
    }
    
    // Create new translation
    await query(
      `INSERT INTO membership_plan_translations (id, planId, locale, name, description, benefits, excluded)
       VALUES (UUID(), ?, ?, ?, ?, ?, ?)`,
      [id, locale, name, description, JSON.stringify(benefits || []), JSON.stringify(excluded || [])]
    )
    
    res.json({ success: true, message: '翻译已创建' })
  } catch (error) {
    console.error('[MembershipPlans API] Create translation error:', error)
    res.status(500).json({ success: false, error: '创建翻译失败' })
  }
})

/**
 * DELETE /api/membership-plans/admin/:id/translations/:locale
 * 删除会员计划的指定语言翻译 - 仅管理员
 */
router.delete('/admin/:id/translations/:locale', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: '仅管理员可删除翻译' })
    }
    
    const { id, locale } = req.params
    
    // Don't allow deleting zh-CN or en (core languages)
    if (locale === 'zh-CN' || locale === 'en') {
      return res.status(400).json({ success: false, error: '不能删除中文或英文翻译' })
    }
    
    const result = await query(
      'DELETE FROM membership_plan_translations WHERE planId = ? AND locale = ?',
      [id, locale]
    )
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, error: '翻译不存在' })
    }
    
    res.json({ success: true, message: '翻译已删除' })
  } catch (error) {
    console.error('[MembershipPlans API] Delete translation error:', error)
    res.status(500).json({ success: false, error: '删除翻译失败' })
  }
})

module.exports = router