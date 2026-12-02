import { upgradeSpecialty } from '../../domain/catalogs/specialty-template-revisions'
import { GYNECOLOGY, PREGNANCY, LMP, DUE_DATE, estimatedDueDate } from '../../domain/entities/pregnancy'
import { EncounterSpecialtyRepository } from '../ports/encounter-specialty.repository'
import { EncounterSpecialty, EncounterSpecialtyView } from '../../domain/entities/EncounterSpecialty'

const validation = (message: string) => Object.assign(new Error(message), {
  name: 'validation_errors', errors: [{ msg: message }],
})

const parseInput = (input: unknown): { code: string; values: Record<string, string | null> } => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw validation('La especialidad debe ser un objeto válido o null.')
  const data = input as Record<string, unknown>
  if (Object.keys(data).some(key => !['code', 'values'].includes(key))) throw validation('La especialidad contiene propiedades no permitidas.')
  if (typeof data.code !== 'string' || data.code.length > 100 || !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(data.code)) {
    throw validation('El código de especialidad no es válido.')
  }
  const values = data.values === undefined ? {} : data.values
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw validation('Los valores de especialidad deben ser un objeto.')
  const entries = Object.entries(values)
  if (entries.length > 500 || entries.some(([key, value]) => !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(key)
    || key.length > 100 || (value !== null && (typeof value !== 'string' || value.length > 20000)))) {
    throw validation('Los valores clínicos deben ser texto de hasta 20000 caracteres o null.')
  }
  return { code: data.code, values: Object.fromEntries(entries) as Record<string, string | null> }
}

export class EncounterSpecialtyService {
  constructor(private readonly repository: EncounterSpecialtyRepository) {}

  async find(encounterId: string): Promise<EncounterSpecialty | null> {
    return this.repository.findByEncounter(encounterId)
  }

  view(record: EncounterSpecialty | null): EncounterSpecialtyView | null {
    return record ? { ...upgradeSpecialty(record.definition), values: record.values } : null
  }

  /** Must run in the same transaction as the encounter write. */
  async save(encounterId: string, staffId: string, input: unknown): Promise<void> {
    const previous = await this.repository.findByEncounter(encounterId, true)
    if (input === null) {
      if (previous && Object.keys(previous.values).length) throw validation('No se puede quitar una especialidad con respuestas registradas.')
      if (previous) await this.repository.remove(encounterId)
      return
    }
    const incoming = parseInput(input)
    if (previous && previous.definition.code !== incoming.code && Object.keys(previous.values).length) {
      throw validation('No se puede cambiar una especialidad con respuestas registradas.')
    }
    let record: EncounterSpecialty
    if (previous && previous.definition.code === incoming.code) {
      record = { ...previous, values: { ...previous.values } }
    } else {
      const available = await this.repository.findAvailable(staffId, incoming.code)
      if (!available) throw validation('La especialidad no está activa o no está asignada al médico de la consulta.')
      record = { specialtyId: available.id, definition: available.definition, values: {} }
    }
    record.definition = upgradeSpecialty(record.definition)
    const fieldCodes = new Set(record.definition.sections.flatMap(section => section.fields.map(field => field.code)))
    for (const [key, value] of Object.entries(incoming.values)) {
      if (!fieldCodes.has(key)) throw validation(`El campo ${key} no pertenece a la especialidad de esta consulta.`)
      if (value === null || value.trim() === '') delete record.values[key]
      else record.values[key] = value
    }
    if (record.definition.code === GYNECOLOGY && (PREGNANCY in incoming.values || LMP in incoming.values)) {
      const applies = record.values[PREGNANCY]
      if (applies !== undefined && !['true', 'false'].includes(applies)) throw validation('Embarazo aplicable debe ser true o false.')
      if (applies === 'true') {
        const lmp = record.values[LMP]
        const due = lmp ? estimatedDueDate(lmp) : null
        if (lmp && !due) throw validation('La fecha de ?ltima menstruaci?n debe ser una fecha v?lida (AAAA-MM-DD).')
        if (due) record.values[DUE_DATE] = due
        else delete record.values[DUE_DATE]
      } else if (applies === 'false') delete record.values[DUE_DATE]
    }
    await this.repository.save(encounterId, record)
  }
}
