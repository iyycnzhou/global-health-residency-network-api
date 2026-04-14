require('dotenv').config({ path: __dirname + '/../.env' })
const bcrypt = require('bcryptjs')
const { users } = require('../src/lib/db')

async function main() {
  const loginId = '15010352365'
  const phone = '+86150010352365'
  const password = 'iyyzhou'

  const existing = await users.getByPhone(phone)
  if (existing) {
    const updated = await users.update(existing.id, {
      name: existing.name || loginId,
      email: existing.email || null,
      phone,
      passwordHash: bcrypt.hashSync(password, 10),
      role: existing.role || 'CLIENT',
      language: existing.language || 'ZH',
      providers: Array.isArray(existing.providers) && existing.providers.length ? existing.providers : ['EMAIL'],
      providerIds: existing.providerIds || {},
      emailVerified: true,
      emailVerifiedAt: existing.emailVerifiedAt ? new Date(existing.emailVerifiedAt).toISOString() : new Date().toISOString()
    })

    console.log(JSON.stringify({
      ok: true,
      action: 'updated-existing-user',
      loginId,
      phone,
      password,
      loginMethod: 'phone',
      userId: updated.id,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt
    }, null, 2))
    return
  }

  const passwordHash = bcrypt.hashSync(password, 10)
  const user = await users.create({
    name: loginId,
    phone,
    passwordHash,
    role: 'CLIENT',
    language: 'ZH',
    providers: ['EMAIL'],
    providerIds: {},
    emailVerified: true,
    emailVerifiedAt: new Date().toISOString()
  })

  console.log(JSON.stringify({
    ok: true,
    action: 'created-user',
    loginId,
    phone,
    password,
    loginMethod: 'phone',
    userId: user.id,
    createdAt: user.createdAt
  }, null, 2))
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
