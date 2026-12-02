import { Request } from 'express'
import { ServiceContainer } from '../../infrastructure/container/service.container'
import { InvService } from '../../application/services/inv.service'
import { asyncHandler } from '../decorators/asyncHandler'

export class InvController {
    private readonly invService: InvService

    constructor() {
        this.invService = ServiceContainer.getInvService()
    }

    @asyncHandler()
    getInventory( req: Request): Promise< any > {
        const limit = Number(req.query.limit) || 25
        const offset = Number(req.query.offset) || 0
        const term = String(req.query.term ?? '')
        const subinvId = String(req.query.subinvId ?? 'main')

        const paginationTerms = { limit, offset, term }
        return this.invService.getInventory( paginationTerms, subinvId )
    }

    @asyncHandler()
    getInventoryById( req: Request): Promise< any > {
        const id = req.params.id
        
        return this.invService.getInventoryById( id )
    }

    @asyncHandler()
    transferInventory( req: Request ) {
        const data = req.body
        const { itemId, subinv, qty, origin } = data

        return this.invService.transferInventory({
            prodId: String(itemId ?? ''),
            prodQty: Number( qty ),
            fromLocId: String(origin ?? 'main'),
            toLocId: String(subinv ?? ''),
            actorId: (req as any).user?.uid
        })
    }

    @asyncHandler()
    createArticle( req: Request ) {
        const body = req.body
        
        return this.invService.create( body )
    }

    @asyncHandler()
    deleteArticle(req: Request): Promise<any> {
        return this.invService.deleteArticle(String(req.params.id))
    }

    @asyncHandler()
    patchArticle( req: Request ) {
        const { id } = req.params
        const body = req.body

        return this.invService.patchArticle( body, String(id) )
    }
}
