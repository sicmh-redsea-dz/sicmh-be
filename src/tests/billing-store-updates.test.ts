import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MySqlDialect, getTableConfig } from 'drizzle-orm/mysql-core'
import { TenantContext } from '../infrastructure/database/TenantContext'
import { DrizzleBillingLedgerRepository } from '../infrastructure/repositories/drizzle-billing-ledger.repository'
import { DrizzlePatientEncountersRepository } from '../infrastructure/repositories/drizzle-patient-encounters.repository'
import { DrizzlePatientMovementsRepository } from '../infrastructure/repositories/drizzle-patient-movements.repository'

const date = '2026-12-03T12:00:00.000Z'
const variants = [
  { Repo: DrizzleBillingLedgerRepository, key: 'items', table: 'billing_ledger_entries',
    row: (id: string) => ({ id, patientId: 'patient', invoiceNumber: 'invoice', category: 'servicio',
      description: 'Charge', quantity: 1, unitPrice: 100, total: 100, occurredAt: date, source: 'manual', status: 'Pendiente' }),
    edit: (row: any) => { row.description = 'Edited charge' } },
  { Repo: DrizzlePatientEncountersRepository, key: 'encounters', table: 'care_episodes',
    row: (id: string) => ({ id, patientId: 'patient', invoiceId: 'invoice', invoiceNumber: 'invoice',
      status: 'Pendiente', createdAt: date, updatedAt: date }),
    edit: (row: any) => { row.updatedAt = '2026-12-03T13:00:00.000Z' } },
  { Repo: DrizzlePatientMovementsRepository, key: 'events', table: 'patient_movements',
    row: (id: string) => ({ id, patientId: 'patient', toStation: 'consulta', occurredAt: date, source: 'visit' }),
    edit: (row: any) => { row.notes = 'Edited movement' } },
]

for (const variant of variants) {
  test(`${variant.key}: updates write only changed rows even with 5000 existing records`, async () => {
    const originals = { getDb: TenantContext.getDb, transaction: TenantContext.transaction, withLock: TenantContext.withLock }
    const writes: any[] = [], updates: any[] = []
    let lookups = 0
    const db = {
      select: () => { lookups++; return { from: () => ({ where: () => ({ limit: async () => [{ id: 'invoice' }] }) }) } },
      insert: (table: any) => ({ values: (values: any) => ({ onDuplicateKeyUpdate: async () => { writes.push({ table: getTableConfig(table).name, values }) } }) }),
      update: (table: any) => ({ set: (values: any) => ({ where: async (filter: any) => { updates.push({ table: getTableConfig(table).name, values, filter }) } }) }),
    }
    TenantContext.getDb = (() => db) as any
    TenantContext.transaction = async fn => fn()
    TenantContext.withLock = async (scope, fn) => { assert.equal(scope, 'clinical_workflows'); return fn() }
    try {
      const repo = new variant.Repo()
      let rows: any[] = Array.from({ length: 5000 }, (_, index) => variant.row(`row-${index}`))
      ;(repo as any).load = async () => ({ [variant.key]: rows, updatedAt: date })
      await repo.update((store: any) => { store[variant.key].unshift(variant.row('new-row')) })
      assert.equal(writes.length, 1)
      assert.equal(writes[0].values.id, 'new-row')
      assert.equal(updates.filter(row => row.table === variant.table).length, 0, 'adding a row must not archive unrelated rows')
      writes.length = 0; updates.length = 0; lookups = 0
      await repo.update((store: any) => variant.edit(store[variant.key][10]))
      assert.equal(writes.length, 1)
      assert.equal(writes[0].values.id, 'row-9')
      assert.equal(updates.length, 0, 'unchanged invoice associations must not be rebound on encounter touches')
      assert.ok(lookups <= 1, 'resolve at most the changed ledger row invoice')
      writes.length = 0; updates.length = 0; lookups = 0
      const returned = await repo.update((store: any) => store[variant.key][0].id)
      assert.equal(returned, 'new-row')
      assert.equal(writes.length + updates.length + lookups, 0, 'no-op mutations must not persist the entire store')
      await repo.update((store: any) => { store[variant.key].splice(2, 1) })
      assert.equal(writes.length, 0)
      assert.equal(updates.length, 1)
      const query = new MySqlDialect().sqlToQuery(updates[0].filter)
      assert.deepEqual(query.params, ['row-1'], 'archive only the record actually removed by the mutator')
      updates.length = 0
      await assert.rejects(repo.update(() => { throw new Error('Abort') }), /Abort/)
      assert.equal(writes.length + updates.length, 0)
    } finally { Object.assign(TenantContext, originals) }
  })
}
