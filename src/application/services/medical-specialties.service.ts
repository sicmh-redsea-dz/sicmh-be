import { MedicalSpecialtiesRepository } from '../ports/medical-specialties.repository'

const validation = (message: string) => Object.assign(new Error(message), {
  name: 'validation_errors', errors: [{ msg: message }],
})

export class MedicalSpecialtiesService {
  constructor(private readonly repository: MedicalSpecialtiesRepository) {}

  async list() {
    return { specialties: await this.repository.listActive() }
  }

  async forUser(userId: string) {
    return this.repository.findByUser(userId)
  }

  async availableForStaff(staffId: string) {
    return this.repository.findAvailableByStaff(staffId)
  }

  async replaceForUser(userId: string, body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw validation('El cuerpo de la solicitud debe ser un objeto.')
    const codes = (body as Record<string, unknown>).specialtyCodes
    if (!Array.isArray(codes)) throw validation('specialtyCodes debe ser una lista de códigos de especialidad.')
    if (codes.length > 100 || codes.some(code => typeof code !== 'string' || code.length > 100 || !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(code))) {
      throw validation('Los códigos de especialidad no son válidos.')
    }
    if (new Set(codes).size !== codes.length) throw validation('No se permiten especialidades duplicadas.')
    return this.repository.replaceForUser(userId, codes)
  }
}
