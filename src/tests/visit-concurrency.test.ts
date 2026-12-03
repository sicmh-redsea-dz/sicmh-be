import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VisitsService } from '../application/services/visits.service'
import { ClinicalProfileService } from '../application/services/clinical-profile.service'
import { TenantContext } from '../infrastructure/database/TenantContext'
import { visitRevision, visitConflict } from '../application/services/visit-revision'
import { VisitsController } from '../api/controllers/visits.controller'
import { errorHandler } from '../api/middlewares/errorHandler'

test('record revisions cover module data and vitals and ignore object key order', () => {
  assert.equal(visitRevision({ notes: 'A', module: { referrals: 'B' } }), visitRevision({ module: { referrals: 'B' }, notes: 'A' }))
  assert.notEqual(visitRevision({ notes: 'A' }), visitRevision({ notes: 'B' }))
  assert.notEqual(visitRevision({ module: { referrals: 'A' } }), visitRevision({ module: { referrals: 'B' } }))
  assert.notEqual(visitRevision({ weight: '70' }), visitRevision({ weight: '71' }))
})

test('two editors of the same record cannot silently overwrite each other', async () => {
  const originalLock = TenantContext.withLock
  const originalSnapshot = ClinicalProfileService.prototype.snapshot
  let queue: Promise<unknown> = Promise.resolve()
  TenantContext.withLock = (_scope, fn) => {
    const next = queue.then(fn)
    queue = next.catch(() => undefined)
    return next
  }
  ClinicalProfileService.prototype.snapshot = (async () => null) as any
  try {
    let writes = 0
    const record: any = { HistoriaID: 'visit', PacienteID: 'patient', PersonalID: 'doctor', TipoVisita: 'Consulta',
      Notas: 'Initial', FechaVisita: new Date('2026-12-03'), FechaUltimaVisita: new Date('2026-12-03'), InventarioUsado: [] }
    const service = new VisitsService({} as any, {} as any, {} as any, {} as any, {} as any,
      { findById: async () => ({ ...record }), update: async (_id: string, data: any) => {
        writes++; Object.assign(record, data); return 1
      } } as any, { findByHistoryId: async () => null } as any,
      { find: async () => null, view: () => null } as any)
    const first = await service.findVisitById('visit')
    const second = await service.findVisitById('visit')
    const results = await Promise.allSettled([
      service.editVisit({ id: 'visit', body: { notes: 'First editor', expectedRevision: first.visit.revision } }),
      service.editVisit({ id: 'visit', body: { notes: 'Second editor', expectedRevision: second.visit.revision } }),
    ])
    assert.equal(results[0].status, 'fulfilled')
    assert.equal(results[1].status, 'rejected')
    if (results[1].status === 'rejected') assert.equal(results[1].reason.code, 'VISIT_CONFLICT')
    assert.equal(writes, 1)
    assert.equal(record.Notas, 'First editor')
    const current = await service.findVisitById('visit')
    assert.notEqual(current.visit.revision, first.visit.revision)
    await service.editVisit({ id: 'visit', body: { notes: 'Reviewed current version', expectedRevision: current.visit.revision } })
    assert.equal(writes, 2)
  } finally {
    TenantContext.withLock = originalLock
    ClinicalProfileService.prototype.snapshot = originalSnapshot
  }
})

test('stale edits receive HTTP 409 with a specific conflict code', () => {
  let status: number | undefined, body: any
  const response = { status: (value: number) => { status = value; return response }, json: (value: any) => { body = value } }
  errorHandler(visitConflict(), response as any, (() => {}) as any)
  assert.equal(status, 409)
  assert.equal(body.code, 'VISIT_CONFLICT')
})


test('the HTTP edit entry point rejects missing revisions before calling the save service', async () => {
  const controller = Object.create(VisitsController.prototype) as any
  let saves = 0, error: any
  controller.visitsService = { editVisit: async () => { saves++; return { visit: { id: 'visit' } } } }
  const response: any = { locals: {}, status: () => response, json: () => {} }
  await controller.editVisit({ body: { notes: 'Old browser' }, params: { id: 'visit' } }, response, (err: any) => { error = err })
  assert.equal(saves, 0)
  assert.equal(error.code, 'VISIT_RELOAD_REQUIRED')
  await controller.editVisit({ body: { expectedRevision: 'a'.repeat(64) }, params: { id: 'visit' } }, response, (err: any) => { throw err })
  assert.equal(saves, 1)
})


test('specialty template presentation changes do not cause false clinical conflicts', () => {
  const original = { notes: 'Same notes', specialty: { code: 'ginecologia_y_obstetricia', name: 'Old name',
    sections: [{ code: 'section', fields: [{ code: 'answer', label: 'Old label' }] }], values: { answer: 'Saved answer' } } }
  const changedTemplate = { ...original, specialty: { ...original.specialty, name: 'New name',
    sections: [{ code: 'section', fields: [{ code: 'answer', label: 'New label' }, { code: 'new_optional_field' }] }] } }
  assert.equal(visitRevision(original), visitRevision(changedTemplate))
  assert.notEqual(visitRevision(original), visitRevision({ ...changedTemplate,
    specialty: { ...changedTemplate.specialty, values: { answer: 'Another user edited this' } } }))
})


test('a single editor can save specialty fields repeatedly using the returned revision', async () => {
  const originalLock = TenantContext.withLock
  const originalSnapshot = ClinicalProfileService.prototype.snapshot
  TenantContext.withLock = async (_scope, fn) => fn()
  ClinicalProfileService.prototype.snapshot = (async () => null) as any
  try {
    const record: any = { HistoriaID: 'visit', PacienteID: 'patient', PersonalID: 'doctor', TipoVisita: 'Consulta',
      Notas: 'Initial', FechaVisita: new Date('2026-12-03'), FechaUltimaVisita: new Date('2026-12-03'), InventarioUsado: [] }
    let values = { answer: 'Initial answer' }
    const service = new VisitsService({} as any, {} as any, {} as any, {} as any, {} as any,
      { findById: async () => ({ ...record }), update: async (_id: string, data: any) => { Object.assign(record, data); return 1 } } as any,
      { findByHistoryId: async () => null } as any,
      { find: async () => ({ values }), view: () => ({ code: 'medicina_general', sections: [], values }),
        save: async (_id: string, _staff: string, input: any) => { values = { ...values, ...input.values } } } as any)
    let loaded = await service.findVisitById('visit')
    for (const answer of ['First edit', 'Second edit', 'Third edit']) {
      loaded = await service.editVisit({ id: 'visit', body: { expectedRevision: loaded.visit.revision,
        specialty: { code: 'medicina_general', values: { answer } } } })
      assert.equal(loaded.visit.specialty.values.answer, answer)
    }
  } finally {
    TenantContext.withLock = originalLock
    ClinicalProfileService.prototype.snapshot = originalSnapshot
  }
})
