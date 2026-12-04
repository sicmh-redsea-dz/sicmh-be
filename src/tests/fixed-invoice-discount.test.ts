import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InvoiceService } from '../application/services/invoice.service'
import { BillingService } from '../application/services/billing.service'
import { TenantContext } from '../infrastructure/database/TenantContext'
import { invoiceTotals } from '../domain/invoice-totals'

test('money totals subtract fixed amounts exactly, combine elderly discounts and cap at the subtotal', () => {
  assert.deepEqual(invoiceTotals(3000, 0, 500, 'amount'), { subtotal: 3000, discountAmount: 500, total: 2500 })
  assert.deepEqual(invoiceTotals(100.10, 0, 0.15, 'amount'), { subtotal: 100.10, discountAmount: 0.15, total: 99.95 })
  assert.equal(invoiceTotals(3000, 25, 500, 'amount').total, 1750)
  assert.equal(invoiceTotals(3000, 25, 4000, 'amount').total, 0)
  assert.equal(invoiceTotals(3000, 25, 10, 'percentage').total, 1950)
})

test('fixed discounts survive creation, reopening and print snapshots; existing totals are calculated server-side', async () => {
  const originalLock = TenantContext.withLock
  TenantContext.withLock = async (_scope, run) => run()
  try {
    let stored: any
    const charges: any[] = []
    const repo: any = {
      create: async (fields: any) => { stored = { ...fields, FacturaID: 'invoice' }; return 'invoice' },
      findByInvoiceNumber: async () => stored,
      findByInvoiceNumberForUpdate: async () => stored,
      updateByInvoiceNumber: async (_id: string, fields: any) => { Object.assign(stored, fields) },
    }
    const reader = new BillingService({} as any, { findInvoiceItems: async () => [] } as any,
      { fetchInvoiceLedger: async () => [{ ...stored, Paciente: 'Patient', Doctor: 'Doctor' }] } as any,
      { load: async () => ({ items: charges }) } as any, {} as any,
      { load: async () => ({ encounters: [] }) } as any, repo)
    const service = new InvoiceService({} as any, repo, {
      createManualCharge: async (payload: any) => { charges.push({ ...payload, id: 'charge',
        total: payload.unitPrice * payload.quantity, source: 'manual' }) },
      getInvoiceSnapshot: reader.getInvoiceSnapshot,
      updateEncounterStatusByInvoice: async () => {},
    } as any)
    const created = await service.createInvoice({ origin: true, patient: 'patient', date: '2026-12-03',
      amount: 123, discountType: 'amount', discountAmount: 500, discount: 16.667,
      lineItems: [{ description: 'Procedure', quantity: 1, unitPrice: 3000 }] })
    assert.equal(stored.Monto, 2500)
    assert.equal(stored.DescuentoPromocional, 0)
    const reopened = await service.getInvById(created.invoiceNumber)
    assert.equal(reopened.discountType, 'amount')
    assert.equal(reopened.fixedDiscountAmount, 500)
    const print = await reader.getInvoiceSnapshot(created.invoiceNumber)
    assert.deepEqual(print.summary, { subtotal: 3000, discountAmount: 500, total: 2500 })
    assert.equal(print.invoice.discounts.fixedDiscountAmount, 500)
    stored.Estado = 'Pendiente'
    await service.updateInvById(created.invoiceNumber, { amount: 1, discountType: 'amount', discountAmount: 500 })
    assert.equal(stored.Monto, 2500, 'ignore client total when closing an existing invoice')
    stored.Estado = 'Pendiente'
    await service.updateInvById(created.invoiceNumber, { discountType: 'percentage', discount: 10, amount: 1 })
    assert.equal(stored.Monto, 2700)
    assert.equal(stored.fixedDiscountAmount, 0)
    charges.length = 0
    stored.Estado = 'Pendiente'
    await assert.rejects(service.updateInvById(created.invoiceNumber, { discountType: 'amount', discountAmount: 500 }), { name: 'validation_errors' })
    assert.equal(stored.Monto, 2700, 'a missing charge breakdown must not turn a legacy invoice into zero')
    for (const payload of [{ discountType: 'other' }, { discountType: 'amount', discountAmount: -1 },
      { discountType: 'amount', discountAmount: 500.001 }, { discountType: 'percentage', discount: 16.667 }]) {
      stored.Estado = 'Pendiente'
      await assert.rejects(service.updateInvById(created.invoiceNumber, payload), { name: 'validation_errors' })
    }
  } finally { TenantContext.withLock = originalLock }
})


test('saving a pending discount updates grid amounts without checkout or payment mutations', async () => {
  const originalLock = TenantContext.withLock
  TenantContext.withLock = async (_scope, run) => run()
  try {
    const invoice: any = { FacturaID: 'invoice', InvoiceNumber: 'number', Estado: 'Pendiente', Monto: 3000,
      TipoPagoID: null, PacienteID: 'patient', DescuentoElderly: 0, DescuentoPromocional: 0 }
    const repo: any = { findByInvoiceNumberForUpdate: async () => invoice,
      updateByInvoiceNumber: async (_id: string, fields: any) => {
        assert.equal(fields.Estado, undefined)
        assert.equal(fields.TipoPagoID, undefined)
        assert.equal(fields.PacienteID, undefined)
        Object.assign(invoice, fields)
      } }
    const service = new InvoiceService({} as any, repo, {
      getInvoiceSnapshot: async () => ({ charges: [{ total: 3000 }], summary: { subtotal: 3000 } }),
      updateEncounterStatusByInvoice: async () => { throw new Error('Must not finalize encounter') },
    } as any)
    const result = await service.savePendingDiscounts('number', { discountType: 'amount', discountAmount: 500,
      elderlyDiscount: 0, amount: 1, state: 'Pagado', pMethod: 'cash' })
    assert.equal(result.amount, 2500)
    assert.equal(invoice.Monto, 2500)
    assert.equal(invoice.Estado, 'Pendiente')
    assert.equal(invoice.TipoPagoID, null)
    assert.equal(invoice.fixedDiscountAmount, 500)
    await service.savePendingDiscounts('number', { discountType: 'percentage', discount: 10 })
    assert.equal(invoice.Monto, 2700)
    for (const status of ['Pagado', 'Anulado']) {
      invoice.Estado = status
      await assert.rejects(service.savePendingDiscounts('number', { discountType: 'amount', discountAmount: 100 }), { name: 'validation_errors' })
      assert.equal(invoice.Monto, 2700)
    }
  } finally { TenantContext.withLock = originalLock }
})
