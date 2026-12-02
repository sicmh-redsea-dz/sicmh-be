import { MedicalSpecialtyDefinition } from '../catalogs/medical-specialties'

export interface EncounterSpecialty {
  specialtyId: string
  definition: MedicalSpecialtyDefinition
  values: Record<string, string>
}

export interface EncounterSpecialtyView {
  code: string
  name: string
  sections: MedicalSpecialtyDefinition['sections']
  values: Record<string, string>
}
