import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VisitsService } from '../application/services/visits.service'
import { TenantContext } from '../infrastructure/database/TenantContext'

test('care visits never add an automatic service and retain explicitly used supply charges', async () => {
  const originalLock = TenantContext.withLock
  TenantContext.withLock = async (_scope, run) => run()
  try {
    for (const origin of ['visits', 'emergency', 'oroom', 'hospitalization']) {
      for (const supplyAmount of [0, 125]) {
        let invoiceAmount: number | undefined
        let movements = 0
        const unexpectedService = async () => { throw new Error('Automatic service billing must not run') }
        const service = new VisitsService({} as any,
          { findOnePatient: async () => ({ name: 'Test', lastName: 'Patient' }) } as any,
          { readAmountByStockQty: async () => supplyAmount,
            reduceStockQuantities: async () => {}, insertStockInvoice: async () => {}, insertStockHistory: async () => {},
          } as any,
          { createInvoice: async (data: any) => {
            invoiceAmount = data.amount
            return { id: 'invoice', invoiceNumber: '1' }
          } } as any,
          { getDefaultConsultaService: unexpectedService,
            registerEncounterForInvoice: async () => ({ id: 'encounter' }),
            createMovement: async () => { movements++ },
            addConsultaServiceLedgerItem: unexpectedService,
          } as any,
          { create: async (data: any) => {
            assert.equal(data.FacturaID, 'invoice')
            return 'visit'
          } } as any, {} as any, {} as any)
        assert.deepEqual(await service.createVisit({ doctor: 'doctor', patient: 'patient', origin,
          ...(supplyAmount ? { stockItems: [{ id: 'stock', qty: 1 }] } : {}),
        } as any), { visit: 'visit' })
        assert.equal(invoiceAmount, supplyAmount)
        assert.equal(movements, 1)
      }
    }
  } finally { TenantContext.withLock = originalLock }
})
