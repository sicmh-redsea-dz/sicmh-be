import { EncounterSpecialty } from '../../domain/entities/EncounterSpecialty'
import { MedicalSpecialtyDefinition } from '../../domain/catalogs/medical-specialties'

export interface EncounterSpecialtyRepository {
  findByEncounter(encounterId: string, lock?: boolean): Promise<EncounterSpecialty | null>
  findAvailable(staffId: string, code: string): Promise<{ id: string; definition: MedicalSpecialtyDefinition } | null>
  save(encounterId: string, data: EncounterSpecialty): Promise<void>
  remove(encounterId: string): Promise<void>
}
