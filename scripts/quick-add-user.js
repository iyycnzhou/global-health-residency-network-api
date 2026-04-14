require('dotenv').config({ path: __dirname + '/../.env' })
const bcrypt = require('bcryptjs')
const mysql = require('mysql2/promise')
const { v4: uuidv4 } = require('uuid')

const phone = '+86150010352365'
const password = 'iyyzhou'
const passwordHash = bcrypt.hashSync(password, 10)
const id = uuidv4()
const now = new Date().toISOString().replace('T', ' ').replace('Z', '')

async function main() {
  const pool = await mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'vitares',
    password: process.env.DB_PASSWORD || 'dev-password-not-for-production',
    database: process.env.DB_NAME || 'health_residency',
    port: process.env.DB_PORT || 3306
  })

  await pool.execute(
    `INSERT INTO users (id, phone, passwordHash, name, role, language, providers, providerIds, emailVerified, emailVerifiedAt, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, phone, passwordHash, '15010352365', 'CLIENT', 'ZH', JSON.stringify(['EMAIL']), JSON.stringify({}), true, now, now, now]
  )

  console.log(JSON.stringify({ ok: true, userId: id, phone, password, action: 'inserted' }, null, 2))
  await pool.end()
}

main().catch(e => { console.error(e); process.exit(1) })