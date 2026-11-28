import { SpecialtySectionDefinition } from '../../domain/catalogs/medical-specialties'

export interface SpecialtyView {
  code: string
  name: string
  sections: readonly SpecialtySectionDefinition[]
  isActive: boolean
}

export interface UserSpecialties {
  userId: string
  staffId: string
  specialties: SpecialtyView[]
}

export interface StaffSpecialties {
  staffId: string
  specialties: SpecialtyView[]
}

export interface MedicalSpecialtiesRepository {
  listActive(): Promise<SpecialtyView[]>
  findByUser(userId: string): Promise<UserSpecialties>
  findAvailableByStaff(staffId: string): Promise<StaffSpecialties>
  replaceForUser(userId: string, codes: string[]): Promise<UserSpecialties>
}
