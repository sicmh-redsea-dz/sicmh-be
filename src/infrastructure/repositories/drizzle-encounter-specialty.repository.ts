import { and, eq, isNull } from 'drizzle-orm'
import { EncounterSpecialtyRepository } from '../../application/ports/encounter-specialty.repository'
import { EncounterSpecialty } from '../../domain/entities/EncounterSpecialty'
import { TenantContext } from '../database/TenantContext'
import { encounterSpecialtyData, medicalSpecialties, staffMembers, staffSpecialties } from '../database/schema/tenant'

export class DrizzleEncounterSpecialtyRepository implements EncounterSpecialtyRepository {
  async findByEncounter(encounterId: string, lock = false): Promise<EncounterSpecialty | null> {
    const query = TenantContext.getDb().select().from(encounterSpecialtyData)
      .where(and(eq(encounterSpecialtyData.clinicalEncounterId, encounterId), isNull(encounterSpecialtyData.deletedAt))).limit(1)
    const [row] = await (lock ? query.for('update') : query)
    return row ? { specialtyId: row.specialtyId, definition: row.definitionSnapshot, values: row.values as Record<string, string> } : null
  }

  async findAvailable(staffId: string, code: string) {
    const db = TenantContext.getDb()
    // Assignment updates also lock this staff row before changing associations.
    const [staff] = await db.select({ id: staffMembers.id }).from(staffMembers)
      .where(and(eq(staffMembers.id, staffId), isNull(staffMembers.deletedAt))).limit(1).for('update')
    if (!staff) return null
    const [row] = await db.select({ id: medicalSpecialties.id, code: medicalSpecialties.code,
      name: medicalSpecialties.name, sections: medicalSpecialties.sections })
      .from(staffSpecialties).innerJoin(medicalSpecialties, eq(staffSpecialties.specialtyId, medicalSpecialties.id))
      .where(and(eq(staffSpecialties.staffMemberId, staffId), isNull(staffSpecialties.deletedAt),
        eq(medicalSpecialties.code, code), eq(medicalSpecialties.isActive, true), isNull(medicalSpecialties.deletedAt)))
      .limit(1).for('update')
    return row && row.code === code ? { id: row.id, definition: { code: row.code, name: row.name, sections: row.sections } } : null
  }

  async save(encounterId: string, data: EncounterSpecialty): Promise<void> {
    const values = { clinicalEncounterId: encounterId, specialtyId: data.specialtyId,
      definitionSnapshot: data.definition, values: data.values, deletedAt: null }
    await TenantContext.getDb().insert(encounterSpecialtyData).values(values)
      .onDuplicateKeyUpdate({ set: values })
  }

  async remove(encounterId: string): Promise<void> {
    await TenantContext.getDb().update(encounterSpecialtyData).set({ deletedAt: new Date() })
      .where(and(eq(encounterSpecialtyData.clinicalEncounterId, encounterId), isNull(encounterSpecialtyData.deletedAt)))
  }
}
