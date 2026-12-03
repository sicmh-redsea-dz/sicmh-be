import { visitReloadRequired } from '../../application/services/visit-revision'
import { Request } from 'express';
import { VisitsService } from '../../application/services/visits.service';
import { asyncHandler } from '../decorators/asyncHandler';
import { ServiceContainer } from '../../infrastructure/container/service.container';
import { MedicalSpecialtiesService } from '../../application/services/medical-specialties.service'
import { DrizzleMedicalSpecialtiesRepository } from '../../infrastructure/repositories/drizzle-medical-specialties.repository'



export class VisitsController {
    private readonly visitsService: VisitsService
    private readonly specialties = new MedicalSpecialtiesService(new DrizzleMedicalSpecialtiesRepository())

    constructor() {
        this.visitsService = ServiceContainer.getVisitsService()
    }

    @asyncHandler()
    async getVisits(req:Request): Promise<any> {
        const limit = Number(req.query.limit) || 25
        const offset = Number(req.query.offset) || 0
        const term = String(req.query.term) || ''
        const ext = String ( req.query.ext ) || ''

        return this.visitsService.findAllVisits({ limit, offset, term, ext })
    }

    @asyncHandler()
    async getVisit(req:Request): Promise<any> {
        const { id } = req.params
        return this.visitsService.findVisitById(id)
    }

    @asyncHandler()
    async createVisit(req:Request) {
        const { body } = req
        return this.visitsService.createVisit( body, String((req as any).currentUser?._id ?? '') )
    }

    @asyncHandler()
    async editVisit(req:Request) {
        const { body, params } = req
        if (typeof body.expectedRevision !== 'string' || !/^[a-f0-9]{64}$/.test(body.expectedRevision)) throw visitReloadRequired()
        return this.visitsService.editVisit({ id: params.id, body })
    }

    @asyncHandler()
    async deleteVisit(req:Request) {
        const { id } = req.params
        return this.visitsService.deleteVisit(id)
    }

    @asyncHandler()
    async getDoctorSpecialties(req: Request): Promise<any> {
        return this.specialties.availableForStaff(String(req.params.staffId))
    }

    @asyncHandler()
    async getDoctors( req:Request ) {
        const term = String(req.query.term ?? '')

        return this.visitsService.getDoctors( term )
    }

    @asyncHandler()
    async getPatients( req:Request ) {
        const term = String(req.query.term) || ''

        return this.visitsService.getPatients( term )
    }

    @asyncHandler()
    async getStockItems( req:Request ) {
        const term = String(req.query.term || '')

        return this.visitsService.getStockItems( term )
    }
}
