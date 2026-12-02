import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MedicalSpecialtiesService } from '../application/services/medical-specialties.service'
import { MedicalSpecialtiesRepository } from '../application/ports/medical-specialties.repository'
import { settingsRoutes } from '../api/routes/settings.route'
import { visitsRoutes } from '../api/routes/visits.route'
import { validateVisitStaffId } from '../api/validators/visits.validator'
import { validationResult } from 'express-validator'

test('specialty replacement rejects malformed or duplicated codes before changing assignments', async () => {
  const calls: unknown[] = []
  const service = new MedicalSpecialtiesService({ replaceForUser: async (...args: unknown[]) => { calls.push(args); return {} } } as unknown as MedicalSpecialtiesRepository)
  for (const body of [undefined, null, [], {}, { specialtyCodes: null }, { specialtyCodes: 'cardiologia' },
    { specialtyCodes: [1] }, { specialtyCodes: [''] }, { specialtyCodes: ['Cardiologia'] },
    { specialtyCodes: ['cardiologia', 'cardiologia'] }, { specialtyCodes: ['a'.repeat(101)] },
    { specialtyCodes: Array.from({ length: 101 }, (_, i) => `field_${i}`) }]) {
    await assert.rejects(service.replaceForUser('doctor', body), { name: 'validation_errors' })
  }
  assert.equal(calls.length, 0)
  await service.replaceForUser('doctor', { specialtyCodes: [] })
  await service.replaceForUser('doctor', { specialtyCodes: ['medicina_interna', 'cardiologia'] })
  assert.deepEqual(calls, [['doctor', []], ['doctor', ['medicina_interna', 'cardiologia']]])
})

const guardFor = (method: 'get' | 'put', path: string, router = settingsRoutes) => {
  const layer = (router as any).stack.find((entry: any) => entry.route?.path === path && entry.route.methods[method])
  assert.ok(layer, `${method} ${path}`)
  return layer.route.stack[0].handle
}

const authorized = async (guard: any, permissions: string[]) => {
  let allowed = false, status = 200
  await guard({ currentUser: { permissions } }, { status(code: number) { status = code; return this }, json() {} }, () => { allowed = true })
  return { allowed, status }
}

test('specialty routes restrict assignment and support clinical catalog access', async () => {
  const catalog = guardFor('get', '/specialties')
  const read = guardFor('get', '/users/:id/specialties')
  const write = guardFor('put', '/users/:id/specialties')
  assert.equal((await authorized(catalog, ['visits.outpatient.update'])).allowed, true)
  assert.equal((await authorized(catalog, ['settings.staff.read'])).allowed, true)
  assert.equal((await authorized(read, ['settings.staff.read'])).allowed, true)
  assert.equal((await authorized(read, ['visits.outpatient.read'])).status, 403)
  assert.equal((await authorized(write, ['settings.staff.read'])).status, 403)
  assert.equal((await authorized(write, ['settings.staff.update'])).allowed, true)
  assert.equal((await authorized(write, ['settings.permissions.manage'])).allowed, true)
  assert.equal((await authorized(write, [])).status, 403)
})

test('doctor specialty lookup requires outpatient permissions and a valid staff UUID', async () => {
  const guard = guardFor('get', '/doctors/:staffId/specialties', visitsRoutes)
  assert.equal((await authorized(guard, ['visits.outpatient.read'])).allowed, true)
  assert.equal((await authorized(guard, ['visits.outpatient.update'])).allowed, true)
  assert.equal((await authorized(guard, ['settings.staff.read'])).status, 403)
  assert.equal((await authorized(guard, ['visits.emergency.read'])).status, 403)
  for (const [staffId, valid] of [['invalid', false], ['550e8400-e29b-41d4-a716-446655440000', true]] as const) {
    const req: any = { params: { staffId } }
    await (validateVisitStaffId[0] as any).run(req)
    assert.equal(validationResult(req).isEmpty(), valid)
  }
})
