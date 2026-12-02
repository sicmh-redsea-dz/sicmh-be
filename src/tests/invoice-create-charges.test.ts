import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InvoiceService } from '../application/services/invoice.service'
import { TenantContext } from '../infrastructure/database/TenantContext'

test('new paid invoices persist selected services and manual charges before closing with a server-calculated total', async () => {
  const original = TenantContext.withLock
  let locked = false
  TenantContext.withLock = async (_scope, run) => { const previous = locked; locked = true; try { return await run() } finally { locked = previous } }
  try {
    let invoice: any
    const charges: any[] = []
    const repo = {
      fetchServiceById: async (id: string) => id === 'service' ? { ServicioID: id, NombreServicio: 'Consulta', Precio: 350 } : null,
      create: async (data: any) => { assert.ok(locked); invoice = { ...data, FacturaID: 'invoice' }; return 'invoice' },
      findByInvoiceNumberForUpdate: async () => invoice,
      updateByInvoiceNumber: async (_id: string, fields: any) => { assert.equal(charges.length, 2); Object.assign(invoice, fields) },
    }
    const billing = {
      createManualCharge: async (charge: any) => {
        assert.ok(locked)
        assert.equal(invoice.Estado, 'Pendiente')
        assert.equal(charge.invoiceNumber, invoice.InvoiceNumber)
        charges.push(charge)
      },
      updateEncounterStatusByInvoice: async (_id: string, status: string) => { assert.equal(status, 'Pagado') },
    }
    const service = new InvoiceService({} as any, repo as any, billing as any)
    const payload = { origin: true, patient: 'patient', doctor: 'doctor', date: '2026-12-02', amount: 1,
      elderlyDiscount: 25, discount: 0, lineItems: [
        { serviceId: 'service', unitPrice: 1, quantity: 1 },
        { description: 'Procedimiento', unitPrice: 100, quantity: 2 },
      ] }
    const created = await service.createInvoice(payload)
    assert.equal(created.id, 'invoice')
    assert.equal(invoice.Estado, 'Pagado')
    assert.equal(invoice.Monto, 412.5)
    assert.equal(charges[0].unitPrice, 350)
    assert.equal(charges[0].description, 'Consulta')
    assert.equal(charges[1].quantity, 2)
    for (const lineItems of [[], [{ description: 'Invalid', unitPrice: -1 }], [{ serviceId: 'missing' }], [null]]) {
      await assert.rejects(service.createInvoice({ ...payload, lineItems }), { name: 'validation_errors' })
    }
  } finally { TenantContext.withLock = original }
})

test('a failed charge propagates from the shared transaction and never closes the invoice', async () => {
  const original = TenantContext.withLock
  TenantContext.withLock = async (_scope, run) => run()
  try {
    let closed = false
    const service = new InvoiceService({} as any, { create: async () => 'invoice',
      updateByInvoiceNumber: async () => { closed = true } } as any,
      { createManualCharge: async () => { throw new Error('Ledger failed') } } as any)
    await assert.rejects(service.createInvoice({ origin: true, patient: 'patient', date: '2026-12-02',
      lineItems: [{ description: 'Cargo', unitPrice: 100 }] }), /Ledger failed/)
    assert.equal(closed, false)
  } finally { TenantContext.withLock = original }
})
