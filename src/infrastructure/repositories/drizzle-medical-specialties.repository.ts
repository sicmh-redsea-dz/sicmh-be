import { and, eq, inArray, isNull } from 'drizzle-orm'
import { normalizeRoleName } from '../../api/permissions/permissions'
import { MedicalSpecialtiesRepository, SpecialtyView, StaffSpecialties, UserSpecialties } from '../../application/ports/medical-specialties.repository'
import { TenantContext } from '../database/TenantContext'
import { medicalSpecialties, roles, staffMembers, staffSpecialties, users } from '../database/schema/tenant'

const validation = (message: string) => Object.assign(new Error(message), {
  name: 'validation_errors', errors: [{ msg: message }],
})
const notFound = (message: string) => Object.assign(new Error(message), { name: 'not_found_error' })

export class DrizzleMedicalSpecialtiesRepository implements MedicalSpecialtiesRepository {
  async listActive(): Promise<SpecialtyView[]> {
    const rows = await TenantContext.getDb().select().from(medicalSpecialties)
      .where(and(eq(medicalSpecialties.isActive, true), isNull(medicalSpecialties.deletedAt)))
      .orderBy(medicalSpecialties.name, medicalSpecialties.code)
    return rows.map(({ code, name, sections }) => ({ code, name, sections, isActive: true }))
  }

  private async staffForUser(userId: string, lock: boolean): Promise<string> {
    const db = TenantContext.getDb()
    const userQuery = db.select({ id: users.id, roleKey: roles.key, roleName: roles.name }).from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(users.id, userId), isNull(users.deletedAt), isNull(roles.deletedAt))).limit(1)
    const [user] = await (lock ? userQuery.for('update') : userQuery)
    if (!user) throw notFound('Usuario no encontrado.')
    if (normalizeRoleName(user.roleKey) !== 'doctor' && normalizeRoleName(user.roleName) !== 'doctor') {
      throw validation('El usuario debe tener el rol de médico para asignar especialidades.')
    }
    const staffQuery = db.select({ id: staffMembers.id }).from(staffMembers)
      .where(and(eq(staffMembers.userId, userId), isNull(staffMembers.deletedAt))).limit(1)
    const [staff] = await (lock ? staffQuery.for('update') : staffQuery)
    if (!staff) throw validation('El usuario no tiene un registro de personal médico asociado.')
    return staff.id
  }

  private async assigned(userId: string, staffId: string): Promise<UserSpecialties> {
    const rows = await TenantContext.getDb().select({
      code: medicalSpecialties.code, name: medicalSpecialties.name, sections: medicalSpecialties.sections,
      isActive: medicalSpecialties.isActive, specialtyDeletedAt: medicalSpecialties.deletedAt,
    }).from(staffSpecialties).innerJoin(medicalSpecialties, eq(staffSpecialties.specialtyId, medicalSpecialties.id))
      .where(and(eq(staffSpecialties.staffMemberId, staffId), isNull(staffSpecialties.deletedAt)))
      .orderBy(medicalSpecialties.name, medicalSpecialties.code)
    return { userId, staffId, specialties: rows.map(row => ({
      code: row.code, name: row.name, sections: row.sections,
      isActive: row.isActive && row.specialtyDeletedAt === null,
    })) }
  }

  async findByUser(userId: string): Promise<UserSpecialties> {
    const staffId = await this.staffForUser(userId, false)
    return this.assigned(userId, staffId)
  }

  async findAvailableByStaff(staffId: string): Promise<StaffSpecialties> {
    const db = TenantContext.getDb()
    const [staff] = await db.select({ id: staffMembers.id }).from(staffMembers)
      .where(and(eq(staffMembers.id, staffId), isNull(staffMembers.deletedAt))).limit(1)
    if (!staff) throw notFound('Personal médico no encontrado.')
    const rows = await db.select({
      code: medicalSpecialties.code, name: medicalSpecialties.name, sections: medicalSpecialties.sections,
    }).from(staffSpecialties).innerJoin(medicalSpecialties, eq(staffSpecialties.specialtyId, medicalSpecialties.id))
      .where(and(eq(staffSpecialties.staffMemberId, staff.id), isNull(staffSpecialties.deletedAt),
        eq(medicalSpecialties.isActive, true), isNull(medicalSpecialties.deletedAt)))
      .orderBy(medicalSpecialties.name, medicalSpecialties.code)
    return { staffId: staff.id, specialties: rows.map(row => ({ ...row, isActive: true })) }
  }

  async replaceForUser(userId: string, codes: string[]): Promise<UserSpecialties> {
    return TenantContext.transaction(async () => {
      const staffId = await this.staffForUser(userId, true)
      const db = TenantContext.getDb()
      const existing = await db.select().from(staffSpecialties)
        .where(eq(staffSpecialties.staffMemberId, staffId)).for('update')
      const requested = codes.length ? await db.select().from(medicalSpecialties)
        .where(inArray(medicalSpecialties.code, codes)).orderBy(medicalSpecialties.id).for('update') : []
      const activeIds = new Set(existing.filter(row => row.deletedAt === null).map(row => row.specialtyId))
      if (requested.length !== codes.length || requested.some(row => !codes.includes(row.code)
        || ((!row.isActive || row.deletedAt !== null) && !activeIds.has(row.id)))) {
        throw validation('Una o más especialidades no existen o no están disponibles para asignar.')
      }
      const selectedIds = new Set(requested.map(row => row.id))
      const removed = existing.filter(row => row.deletedAt === null && !selectedIds.has(row.specialtyId)).map(row => row.id)
      if (removed.length) await db.update(staffSpecialties).set({ deletedAt: new Date() }).where(inArray(staffSpecialties.id, removed))
      const previous = new Map(existing.map(row => [row.specialtyId, row]))
      for (const specialty of requested) {
        const assignment = previous.get(specialty.id)
        if (!assignment) await db.insert(staffSpecialties).values({ staffMemberId: staffId, specialtyId: specialty.id })
        else if (assignment.deletedAt !== null) {
          await db.update(staffSpecialties).set({ deletedAt: null }).where(eq(staffSpecialties.id, assignment.id))
        }
      }
      return this.assigned(userId, staffId)
    })
  }
}
