import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AccessControlService } from '../application/services/access-control.service'
import { DrizzleUserPermissionsRepository } from '../infrastructure/repositories/drizzle-user-permissions.repository'
import { DrizzleRolePermissionsRepository } from '../infrastructure/repositories/drizzle-role-permissions.repository'
import { TenantContext } from '../infrastructure/database/TenantContext'
import { ALL_PERMISSIONS } from '../api/permissions/permissions'
import { permissions, userPermissions, rolePermissions } from '../infrastructure/database/schema/tenant'

test('saving one user or role never rewrites unrelated overrides', async () => {
  const saved: any[] = []
  const repo: any = { load: () => { throw new Error('Saving must not read and rewrite the entire store') }, save: async (value: any) => { saved.push(value) } }
  const service = new AccessControlService(repo, repo)
  await service.updateUserOverride('selected-user', ['inventory.main.read'], ['inventory.emergency.read'])
  assert.deepEqual(saved[0].users.map((u: any) => u.userId), ['selected-user'])
  await service.updateRoleOverride('doctor', ['inventory.main.read'], [])
  assert.deepEqual(Object.keys(saved[1].roles), ['doctor'])
  await service.updateUserOverride('selected-user', [], [])
  assert.deepEqual(saved[2].users[0].grants, [], 'inherit is persisted as removal of explicit overrides')
})

test('unknown and contradictory permissions fail before writing', async () => {
  let writes = 0
  const repo: any = { save: async () => { writes++ } }
  const service = new AccessControlService(repo, repo)
  await assert.rejects(service.updateUserOverride('u', ['unknown' as any], []), { name: 'validation_errors' })
  await assert.rejects(service.updateRoleOverride('doctor', ['inventory.read'], ['inventory.read']), { name: 'validation_errors' })
  assert.equal(writes, 0)
})

// Exercise the actual repository transaction boundaries against a transactional store.
async function repositoryScenario(kind: 'user' | 'role', fail: boolean, targetExists = true) {
  const original = TenantContext.getDb
  let committed: any[] = []
  let rolledBack = false
  let locked = false
  const overrides = kind === 'user' ? userPermissions : rolePermissions
  const db: any = { transaction: async (run: any) => {
    const staged: any[] = []
    const tx: any = {
      insert: (table: any) => ({ values: (values: any) => ({ onDuplicateKeyUpdate: async () => {
        staged.push({ table, values })
        if (fail && table === overrides) throw new Error('simulated insert failure')
      } }) }),
      select: () => ({ from: (table: any) => ({ where: () => {
        if (table === permissions) return Promise.resolve(ALL_PERMISSIONS.map(key => ({ key, id: key })))
        return { limit: () => ({ for: async (mode: string) => {
          locked = mode === 'update'
          return targetExists ? [{ id: 'selected-target' }] : []
        } }) }
      } }) }),
      update: (table: any) => ({ set: (values: any) => ({ where: async () => { staged.push({ table, values }) } }) }),
    }
    try { await run(tx); committed = staged } catch (error) { rolledBack = true; throw error }
  } }
  TenantContext.getDb = () => db
  try {
    const repository = kind === 'user' ? new DrizzleUserPermissionsRepository() : new DrizzleRolePermissionsRepository()
    const store: any = kind === 'user'
      ? { users: [{ userId: 'selected-target', grants: ['inventory.emergency.read'], revokes: [] }] }
      : { roles: { doctor: { grants: ['inventory.emergency.read'], revokes: [] } } }
    if (fail || !targetExists) await assert.rejects(repository.save(store))
    else await repository.save(store)
    assert.equal(locked, true)
    if (fail || !targetExists) {
      assert.equal(rolledBack, true)
      assert.deepEqual(committed, [], 'catalog and assignment updates roll back together')
    } else {
      assert.deepEqual(committed[0].values.map((value: any) => value.key), ALL_PERMISSIONS)
      assert.equal(committed[2].values.permissionId, 'inventory.emergency.read')
      assert.equal(committed[2].values.effect, 'grant')
    }
  } finally { TenantContext.getDb = original }
}

test('user and role saves register the catalog and commit assignments atomically', async () => {
  for (const kind of ['user', 'role'] as const) {
    await repositoryScenario(kind, false)
    await repositoryScenario(kind, true)
    await repositoryScenario(kind, false, false)
  }
})


test('role overrides replace defaults and user overrides have final precedence', async () => {
  const service = new AccessControlService(
    { load: async () => ({ roles: { doctor: { grants: ['visits.emergency.create'], revokes: ['patients.delete'] } } }) } as any,
    { load: async () => ({ users: [{ userId: 'u', grants: ['patients.delete'], revokes: ['visits.outpatient.create', 'visits.emergency.create'] }] }) } as any
  )
  const role = await service.resolvePermissions(['doctor'])
  assert.equal(role.has('patients.delete'), false)
  assert.equal(role.has('visits.emergency.create'), true)
  const user = await service.resolvePermissions(['doctor'], 'u')
  assert.equal(user.has('patients.delete'), true)
  assert.equal(user.has('visits.outpatient.create'), false)
  assert.equal(user.has('visits.emergency.create'), false)
  assert.equal(user.has('visits.outpatient.update'), true)
})
