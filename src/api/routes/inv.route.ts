import { Router } from 'express'
import { InvController } from '../controllers/inv.controller'
import { requirePermissions, requireInventoryLocationPermissions } from '../middlewares/permission.middleware'

const router = Router()

const inventoryController = new InvController()

router.get(
    '/',
    requirePermissions('inventory.read'),
    requireInventoryLocationPermissions('query'),
    inventoryController.getInventory.bind( inventoryController )
)

router.get(
    '/:id',
    requirePermissions(['inventory.read', 'inventory.main.read']),
    inventoryController.getInventoryById.bind( inventoryController )
)

router.post(
    '/transfer',
    requirePermissions('inventory.transfer'),
    requireInventoryLocationPermissions('transfer'),
    inventoryController.transferInventory.bind( inventoryController )
)

router.post(
    '/new-item',
    requirePermissions(['inventory.create', 'inventory.main.read']),
    inventoryController.createArticle.bind( inventoryController )
)

router.patch(
    '/edit-item/:id',
    requirePermissions(['inventory.update', 'inventory.main.read']),
    inventoryController.patchArticle.bind( inventoryController )
)

router.delete(
    '/:id',
    requirePermissions(['inventory.delete', 'inventory.main.read']),
    inventoryController.deleteArticle.bind(inventoryController)
)

export { router as invRoutes }
