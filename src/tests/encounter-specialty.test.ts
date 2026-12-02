import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EncounterSpecialtyService } from '../application/services/encounter-specialty.service'
import { EncounterSpecialtyRepository } from '../application/ports/encounter-specialty.repository'
import { EncounterSpecialty } from '../domain/entities/EncounterSpecialty'
import { initialMedicalSpecialties } from '../domain/catalogs/medical-specialties'

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const setup = () => {
  const definition = initialMedicalSpecialties.find(item => item.code === 'cardiologia')!
  let record: EncounterSpecialty | null = null
  let available = true, saved = 0
  const repository: EncounterSpecialtyRepository = {
    findByEncounter: async () => record && clone(record),
    findAvailable: async (_staff, code) => available && code === definition.code ? { id: 'specialty', definition: clone(definition) } : null,
    save: async (_encounter, data) => { record = clone(data); saved++ },
    remove: async () => { record = null },
  }
  return { service: new EncounterSpecialtyService(repository), current: () => record, count: () => saved,
    disable: () => { available = false } }
}

test('specialty answers validate against the selected definition and retain its snapshot', async () => {
  const { service, current, count, disable } = setup()
  for (const input of [[], {}, { code: 'Cardiologia' }, { code: 'cardiologia', values: [] },
    { code: 'cardiologia', values: { dolor_toracico: 3 } },
    { code: 'cardiologia', values: { dolor_toracico: 'a'.repeat(20001) } },
    { code: 'cardiologia', values: { desconocido: 'valor' } },
    { code: 'cardiologia', definition: {} }]) {
    await assert.rejects(service.save('visit', 'doctor', input), { name: 'validation_errors' })
  }
  assert.equal(count(), 0)
  await service.save('visit', 'doctor', { code: 'cardiologia', values: { dolor_toracico: 'Dolor', disnea: ' ' } })
  assert.deepEqual(current()!.values, { dolor_toracico: 'Dolor' })
  const definition = clone(current()!.definition)
  disable()
  await service.save('visit', 'doctor', { code: 'cardiologia', values: { disnea: 'Al caminar' } })
  assert.deepEqual(current()!.definition, definition)
  assert.deepEqual(current()!.values, { dolor_toracico: 'Dolor', disnea: 'Al caminar' })
  assert.equal(service.view(current())!.code, 'cardiologia')
})

test('a specialty with answers cannot be removed or replaced until answers are explicitly cleared', async () => {
  const { service, current } = setup()
  await service.save('visit', 'doctor', { code: 'cardiologia', values: { dolor_toracico: 'Dolor' } })
  await assert.rejects(service.save('visit', 'doctor', null), /quitar una especialidad/)
  await assert.rejects(service.save('visit', 'doctor', { code: 'pediatria', values: {} }), /cambiar una especialidad/)
  assert.deepEqual(current()!.values, { dolor_toracico: 'Dolor' })
  await service.save('visit', 'doctor', { code: 'cardiologia', values: { dolor_toracico: null } })
  assert.deepEqual(current()!.values, {})
  await service.save('visit', 'doctor', null)
  assert.equal(current(), null)
  await assert.rejects(service.save('visit', 'doctor', { code: 'pediatria' }), /no está activa/)
})
