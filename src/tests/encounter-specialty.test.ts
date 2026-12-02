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


test('pregnancy calculation persists in JSON and upgrades historical gynecology definitions', async () => {
  const definition = clone(initialMedicalSpecialties.find(item => item.code === 'ginecologia_y_obstetricia')!)
  let record: EncounterSpecialty | null = { specialtyId: 'gyn', definition, values: { edad_de_menarquia: '12' } }
  const repository: EncounterSpecialtyRepository = {
    findByEncounter: async () => record && clone(record), findAvailable: async () => null,
    save: async (_id, data) => { record = clone(data) }, remove: async () => {},
  }
  const service = new EncounterSpecialtyService(repository)
  const save = (values: Record<string, string | null>) => service.save('visit', 'doctor', { code: definition.code, values })
  await save({ embarazo_aplicable: 'true', fecha_de_ultima_menstruacion: '2024-02-29', fecha_probable_de_parto: '2000-01-01' })
  assert.equal(record!.values.fecha_probable_de_parto, '2024-12-05')
  assert.equal(record!.values.edad_de_menarquia, '12')
  assert.ok(record!.definition.sections.flatMap(section => section.fields).some(field => field.code === 'embarazo_aplicable'))
  await save({ fecha_de_ultima_menstruacion: '2026-12-02' })
  assert.equal(record!.values.fecha_probable_de_parto, '2027-09-08')
  await assert.rejects(save({ fecha_de_ultima_menstruacion: '2026-02-30' }), { name: 'validation_errors' })
  await save({ embarazo_aplicable: 'false' })
  assert.equal(record!.values.fecha_probable_de_parto, undefined)
  assert.equal(record!.values.fecha_de_ultima_menstruacion, '2026-12-02')
  await save({ embarazo_aplicable: 'true', fecha_de_ultima_menstruacion: null })
  assert.equal(record!.values.fecha_probable_de_parto, undefined)
})


test('all seven ultrasound answers survive save and readback on a historical template', async () => {
  const definition = clone(initialMedicalSpecialties.find(item => item.code === 'ginecologia_y_obstetricia')!)
  const historical = { ...definition, sections: definition.sections.filter(section => section.code !== 'ultrasonido_obstetrico') }
  let record: EncounterSpecialty = { specialtyId: 'gyn', definition: historical, values: { edad_de_menarquia: '12 años' } }
  const repository: EncounterSpecialtyRepository = {
    findByEncounter: async () => clone(record), findAvailable: async () => null,
    save: async (_id, data) => { record = clone(data) }, remove: async () => {},
  }
  const service = new EncounterSpecialtyService(repository)
  const values = { arteria_uterina: 'Derecha e izquierda', arteria_umbilical: 'Flujo conservado',
    arteria_cerebral_media: 'Sin alteraciones', indice_cerebro_placentario: '1.25', longitud_cervical: '35',
    ubicacion_placentaria: 'Anterior', cantidad_liquido_amniotico: 'Normal' }
  assert.ok(service.view(record)!.sections.some(section => section.code === 'ultrasonido_obstetrico'))
  await service.save('visit', 'doctor', { code: definition.code, values })
  const readback = service.view(await service.find('visit'))!
  assert.deepEqual(readback.values, { edad_de_menarquia: '12 años', ...values })
  await service.save('visit', 'doctor', { code: definition.code, values: { longitud_cervical: '0', arteria_uterina: null } })
  assert.equal(record.values.longitud_cervical, '0')
  assert.equal(record.values.arteria_uterina, undefined)
  assert.equal(record.values.arteria_umbilical, values.arteria_umbilical)
})
