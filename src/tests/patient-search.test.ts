import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MySqlDialect } from 'drizzle-orm/mysql-core'
import { MysqlVisitsRepository } from '../infrastructure/repositories/mysql-visits.repository'
import { TenantContext } from '../infrastructure/database/TenantContext'

test('patient autocomplete searches normalized full names with bound parameters', async () => {
 const original = TenantContext.getDb
 let filter: any
 TenantContext.getDb = (() => ({ select: () => ({ from: () => ({ where: (value: any) => {
  filter = value
  return { limit: async (limit: number) => { assert.equal(limit, 20); return [] } }
 } }) }) })) as any
 try {
  await new MysqlVisitsRepository().findPatients('  Juan   Perez  ')
  const query = new MySqlDialect().sqlToQuery(filter)
  assert.match(query.sql, /concat_ws\(' ', `patients`.`first_name`, `patients`.`last_name`\) like \?/)
  assert.ok(query.params.includes('%Juan%Perez%'), 'name fragments must match even when stored names contain extra spaces')
  assert.ok(!query.sql.includes('Juan'))
 } finally { TenantContext.getDb = original }
})
