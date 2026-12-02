// Synchronize supported permission keys without changing any assignments.
const mysql = require('mysql2/promise')
const { randomUUID, createHash } = require('node:crypto')
const env = require('dotenv').config().parsed
const { ALL_PERMISSIONS } = require('../dist/api/permissions/permissions')
const apply = process.argv.includes('--apply')
const expected = process.argv.find(arg => arg.startsWith('--global-schema='))?.split('=')[1]
const digest = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex')
async function main() {
  if (!expected || env.DB_GLOBAL_SCHEMA !== expected) throw new Error('Specify --global-schema matching the configured registry.')
  const connection = await mysql.createConnection({ host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER,
    password: env.DB_PASSWORD, database: expected, connectTimeout: 10000 })
  try {
    const [identity] = await connection.query('SELECT DATABASE() registry, @@hostname server')
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'plan', ...identity[0] }))
    const [tenants] = await connection.query('SELECT code, database_name FROM companies WHERE is_active = 1 AND deleted_at IS NULL ORDER BY code')
    for (const tenant of tenants) {
      const schema = mysql.escapeId(tenant.database_name)
      await connection.beginTransaction()
      try {
        const [existing] = await connection.query(`SELECT id, \`key\`, deleted_at FROM ${schema}.permissions ORDER BY id FOR UPDATE`)
        const missing = ALL_PERMISSIONS.filter(key => !existing.some(row => row.key === key && row.deleted_at === null))
        const snapshot = async () => {
          const [users] = await connection.query(`SELECT * FROM ${schema}.user_permissions ORDER BY id`)
          const [roles] = await connection.query(`SELECT * FROM ${schema}.role_permissions ORDER BY id`)
          return { users: digest(users), roles: digest(roles), userRows: users.length, roleRows: roles.length }
        }
        const before = await snapshot()
        if (apply) {
          for (const key of missing) {
            await connection.query(`INSERT INTO ${schema}.permissions (id, \`key\`) VALUES (?, ?) ON DUPLICATE KEY UPDATE deleted_at = NULL`, [randomUUID(), key])
          }
          const [registered] = await connection.query(`SELECT \`key\` FROM ${schema}.permissions WHERE deleted_at IS NULL`)
          if (ALL_PERMISSIONS.some(key => !registered.some(row => row.key === key))) throw new Error('Catalog verification failed')
          for (const row of existing) {
            const [matches] = await connection.query(`SELECT id FROM ${schema}.permissions WHERE \`key\` = ?`, [row.key])
            if (matches.length !== 1 || matches[0].id !== row.id) throw new Error('Existing permission identity changed')
          }
          if (JSON.stringify(before) !== JSON.stringify(await snapshot())) throw new Error('Assignments changed; rolling back')
          await connection.commit()
        } else await connection.rollback()
        console.log(JSON.stringify({ company: tenant.code, schema: tenant.database_name, supportedKeys: ALL_PERMISSIONS.length,
          missingKeys: missing, assignmentsPreserved: before, applied: apply }))
      } catch (error) { await connection.rollback(); throw error }
    }
  } finally { await connection.end() }
}
main().catch(error => { console.error('Catalog synchronization failed:', error.code || error.message); process.exitCode = 1 })
