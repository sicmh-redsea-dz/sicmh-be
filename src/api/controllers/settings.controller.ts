import { Request } from 'express'
import { ServiceContainer } from '../../infrastructure/container/service.container'
import { SettingsService } from '../../application/services/settings.service'
import { asyncHandler } from '../decorators/asyncHandler'
import { TokenPayload } from '../../utils/jwtUtils'
import { InvoiceNumberSequencesService } from '../../application/services/invoice-number-sequences.service'
import { MedicalSpecialtiesService } from '../../application/services/medical-specialties.service'
import { DrizzleMedicalSpecialtiesRepository } from '../../infrastructure/repositories/drizzle-medical-specialties.repository'

export class SettingsController {
  private readonly specialties = new MedicalSpecialtiesService(new DrizzleMedicalSpecialtiesRepository())

  @asyncHandler()
  async listSpecialties(): Promise<any> {
    return this.specialties.list()
  }

  @asyncHandler()
  async getUserSpecialties(req: Request): Promise<any> {
    return this.specialties.forUser(String(req.params.id))
  }

  @asyncHandler()
  async replaceUserSpecialties(req: Request): Promise<any> {
    return this.specialties.replaceForUser(String(req.params.id), req.body)
  }

  @asyncHandler()
  async listInvoiceNumberSequences(): Promise<any> {
    return new InvoiceNumberSequencesService().list()
  }

  @asyncHandler({ statusCode: 201 })
  async createInvoiceNumberSequence(req: Request): Promise<any> {
    return new InvoiceNumberSequencesService().create(req.body ?? {})
  }

  private settingsService: SettingsService

  constructor() {
    this.settingsService = ServiceContainer.getSettingsService()
  }

  @asyncHandler()
  async getProfile(req: Request): Promise<any> {
    const currentUser = (req as any).currentUser
    return await this.settingsService.getProfile(String(currentUser?._id))
  }

  @asyncHandler()
  async updateProfile(req: Request): Promise<any> {
    const currentUser = (req as any).currentUser
    const payload = req.body ?? {}
    return await this.settingsService.updateProfile(String(currentUser?._id), currentUser?.fireUID, payload)
  }

  @asyncHandler()
  async getCompany(req: Request): Promise<any> {
    const user = (req as any).user as TokenPayload
    return await this.settingsService.getCompany(user.codigoEmpresa)
  }

  @asyncHandler()
  async updateCompany(req: Request): Promise<any> {
    const user = (req as any).user as TokenPayload
    return await this.settingsService.updateCompany(user.codigoEmpresa, String(req.body?.name ?? ''))
  }

  @asyncHandler()
  async listRoles(): Promise<any> {
    const roles = await this.settingsService.listRoles()
    return { roles }
  }

  @asyncHandler()
  async listUsers(): Promise<any> {
    const users = await this.settingsService.listUsers()
    return { users }
  }

  @asyncHandler()
  async updateUserRole(req: Request): Promise<any> {
    const { id } = req.params
    const roleId = String(req.body?.roleId)
    return await this.settingsService.updateUserRole(String(id), roleId)
  }

  @asyncHandler()
  async inviteUser(req: Request): Promise<any> {
    const payload = req.body ?? {}
    return await this.settingsService.inviteUser(payload)
  }

  @asyncHandler()
  async getRolePermissions(): Promise<any> {
    return await this.settingsService.getRolePermissions()
  }

  @asyncHandler()
  async updateRolePermissions(req: Request): Promise<any> {
    const { roleKey } = req.params as { roleKey: string }
    const { grants = [], revokes = [] } = req.body ?? {}
    const actorId = String((req as any).currentUser?._id || '')
    return await this.settingsService.updateRolePermissions(roleKey, grants, revokes, actorId || undefined)
  }

  @asyncHandler()
  async getUserPermissions(): Promise<any> {
    return await this.settingsService.getUserPermissions()
  }

  @asyncHandler()
  async updateUserPermissions(req: Request): Promise<any> {
    const { userId } = req.params as { userId: string }
    const { grants = [], revokes = [] } = req.body ?? {}
    const actorId = String((req as any).currentUser?._id || '')
    return await this.settingsService.updateUserPermissions(String(userId), grants, revokes, actorId || undefined)
  }

  @asyncHandler()
  async deleteUser(req: Request): Promise<any> {
    const { id } = req.params
    return await this.settingsService.deleteUser(String(id))
  }

  @asyncHandler()
  async changeUserPassword(req: Request): Promise<any> {
    const { id } = req.params
    const { newPassword } = req.body ?? {}
    return await this.settingsService.changeUserPassword(String(id), newPassword)
  }
}
