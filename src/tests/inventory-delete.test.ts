import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MysqlInvRepository } from '../infrastructure/repositories/mysql-inv.repository'
import { InvService } from '../application/services/inv.service'
import { TenantContext } from '../infrastructure/database/TenantContext'
import { products, inventoryStock, encounterProducts } from '../infrastructure/database/schema/tenant'
import { ALL_PERMISSIONS, getPermissionsForRoles } from '../api/permissions/permissions'
import { invRoutes } from '../api/routes/inv.route'

test('deletion locks the product, rejects balances/clinical use and only soft deletes eligible products', async () => {
  for (const scenario of ['missing', 'balance', 'used', 'eligible']) {
    let locked = false
    const writes: any[] = []
    const db: any = {
      transaction: async (run: any) => run(db),
      select: () => ({ from: (table: any) => ({ where: () => ({
        for: async (mode: string) => {
          assert.equal(table, products)
          assert.equal(mode, 'update')
          locked = true
          return scenario === 'missing' ? [] : [{ id: 'product-id' }]
        },
        limit: async () => {
          assert.ok(locked, 'balance/use checks must follow the shared product lock')
          assert.ok(table === inventoryStock || table === encounterProducts)
          return (table === inventoryStock && scenario === 'balance') ||
            (table === encounterProducts && scenario === 'used') ? [{ id: 'related-row' }] : []
        }
      }) }) }),
      update: (table: any) => ({ set: (data: any) => ({ where: async () => writes.push({ table, data }) }) }),
      delete: () => { throw new Error('Physical deletion is forbidden') }
    }
    await TenantContext.run({} as any, db, async () => {
      const repository = new MysqlInvRepository()
      if (scenario === 'balance' || scenario === 'used') {
        await assert.rejects(repository.delete('product-id'), { name: 'validation_errors' })
      } else assert.equal(await repository.delete('product-id'), scenario === 'missing' ? 0 : 1)
    })
    assert.equal(writes.length, scenario === 'eligible' ? 1 : 0)
    if (writes.length) {
      assert.equal(writes[0].table, products)
      assert.deepEqual(Object.keys(writes[0].data), ['deletedAt'])
      assert.ok(writes[0].data.deletedAt instanceof Date)
    }
  }
})

test('delete permission defaults to admin and doctor; actual route requires it and General access', async () => {
  assert.ok(ALL_PERMISSIONS.includes('inventory.delete'))
  for (const role of ['admin', 'doctor', 'enfermera', 'recepcionista', 'asistente']) {
    assert.equal(getPermissionsForRoles([role]).has('inventory.delete'), ['admin', 'doctor'].includes(role))
  }
  const layer = (invRoutes as any).stack.find((item: any) => item.route?.path === '/:id' && item.route.methods.delete)
  assert.ok(layer)
  const guard = layer.route.stack[0].handle
  for (const permissions of [[], ['inventory.update', 'inventory.main.read'], ['inventory.delete'], ['inventory.delete', 'inventory.main.read']]) {
    let status = 200, continued = false
    const req = { currentUser: { permissions } }
    const res = { status(code: number) { status = code; return this }, json() {} }
    await guard(req, res, () => { continued = true })
    const allowed = permissions.includes('inventory.delete') && permissions.includes('inventory.main.read')
    assert.equal(continued, allowed)
    assert.equal(status, allowed ? 200 : 403)
  }
})

test('service reports missing/already removed products and returns the deleted id for auditing', async () => {
  const missing = new InvService({ delete: async () => 0 } as any)
  await assert.rejects(missing.deleteArticle('missing'), { name: 'not_found_error' })
  const service = new InvService({ delete: async () => 1 } as any)
  assert.deepEqual(await service.deleteArticle('product-id'), { id: 'product-id', deleted: true })
})
