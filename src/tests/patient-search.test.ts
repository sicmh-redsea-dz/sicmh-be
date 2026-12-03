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


test('outpatient landing grid loads only latest 20 lightweight rows without a total count', async () => {
 const original = TenantContext.getDb
 let selections = 0
 let ordering: any[] = []
 const query = {
  from: () => query, innerJoin: () => query, leftJoin: () => query,
  where: () => query,
  orderBy: (...values: any[]) => { ordering = values; return query },
  limit: async (limit: number) => { assert.equal(limit, 20); return [] },
 }
 TenantContext.getDb = (() => ({ select: (fields: any) => {
  selections++
  assert.equal(fields.encounter.notes, undefined)
  assert.equal(fields.encounter.treatment, undefined)
  assert.ok(fields.encounter.diagnosis)
  return query
 } })) as any
 try {
  assert.deepEqual(await new MysqlVisitsRepository().findAll({ limit: 100, offset: 100, term: '', ext: 'visits' }), [])
  assert.equal(selections, 1)
  assert.equal(ordering.length, 2, 'date ties have a deterministic order')
 } finally { TenantContext.getDb = original }
})
