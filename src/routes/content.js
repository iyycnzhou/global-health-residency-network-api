// Content API - i18n messages endpoint
const express = require('express')
const router = express.Router()
const fs = require('fs')
const path = require('path')

// Content data file path
const CONTENT_FILE = path.join(__dirname, '../data/content.json')

// GET /api/content/messages - Get all i18n messages
router.get('/messages', (req, res) => {
  try {
    if (!fs.existsSync(CONTENT_FILE)) {
      return res.status(404).json({ error: 'Content data not found' })
    }
    
    const contentData = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'))
    res.json(contentData.messages)
  } catch (err) {
    console.error('Error reading content data:', err)
    res.status(500).json({ error: 'Failed to read content data' })
  }
})

// GET /api/content/messages/:locale - Get messages for specific locale
router.get('/messages/:locale', (req, res) => {
  try {
    const { locale } = req.params
    
    if (!fs.existsSync(CONTENT_FILE)) {
      return res.status(404).json({ error: 'Content data not found' })
    }
    
    const contentData = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'))
    const localeMessages = contentData.messages[locale]
    
    if (!localeMessages) {
      return res.status(404).json({ error: `Locale '${locale}' not found` })
    }
    
    res.json(localeMessages)
  } catch (err) {
    console.error('Error reading content data:', err)
    res.status(500).json({ error: 'Failed to read content data' })
  }
})

// GET /api/content/:key - Get specific content by key path (e.g., /api/content/nav.home)
router.get('/:key', (req, res) => {
  try {
    const { key } = req.params
    const locale = req.query.locale || 'zh-CN'
    
    if (!fs.existsSync(CONTENT_FILE)) {
      return res.status(404).json({ error: 'Content data not found' })
    }
    
    const contentData = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'))
    const localeMessages = contentData.messages[locale]
    
    if (!localeMessages) {
      return res.status(404).json({ error: `Locale '${locale}' not found` })
    }
    
    // Navigate through nested object using key path
    const value = key.split('.').reduce((obj, k) => obj?.[k], localeMessages)
    
    if (value === undefined) {
      return res.status(404).json({ error: `Key '${key}' not found in locale '${locale}'` })
    }
    
    res.json({ key, locale, value })
  } catch (err) {
    console.error('Error reading content data:', err)
    res.status(500).json({ error: 'Failed to read content data' })
  }
})

module.exports = router