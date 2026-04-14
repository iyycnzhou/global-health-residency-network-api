// Convert messages.js to JSON
const fs = require('fs')
const path = require('path')

// Read the messages.js file
const messagesPath = path.join(__dirname, '../../../vue-app/src/i18n/messages.js')
const outputPath = path.join(__dirname, 'content.json')

// Read and parse
const messagesContent = fs.readFileSync(messagesPath, 'utf8')

// Extract the messages object by removing the export statement
const jsonStr = messagesContent
  .replace('export const messages = ', '')
  .trim()

// Parse to JSON
const messages = eval('(' + jsonStr + ')')

// Write to JSON file
const contentData = {
  messages,
  lastUpdated: new Date().toISOString()
}

fs.writeFileSync(outputPath, JSON.stringify(contentData, null, 2), 'utf8')

console.log('✅ Converted messages.js to content.json')
console.log(`   Size: ${(fs.statSync(outputPath).size / 1024).toFixed(2)} KB`)
console.log(`   Locales: ${Object.keys(messages).join(', ')}`)