import { invoiceTotals } from '../../domain/invoice-totals'
import { TenantContext } from '../../infrastructure/database/TenantContext'
import { generateShortenedUuid } from '../../helper/uuidGen'
import { InvoiceRepository } from '../ports/invoice.repository'
import { InvoiceMapper } from '../../domain/mappers/InvoiceMapper'
import { PatientsService } from './patients.service'
import { BillingService } from './billing.service'
import { renderPdfFromHtml } from '../../utils/pdfRenderer'

interface Delimiters {
    limit: number,
    offset: number,
    term: string,
}

export class InvoiceService {

    private patientService: PatientsService
    private billingService?: BillingService

    constructor(patientService: PatientsService, private readonly invoiceRepo: InvoiceRepository, billingService?: BillingService) {
        this.patientService = patientService
        this.billingService = billingService
    }

    private validatedDiscount(payload: Record<string, any>, current: Record<string, any> = {}) {
        const type = payload.discountType ?? current.discountType ?? 'percentage'
        const elderly = Number(payload.elderlyDiscount ?? current.DescuentoElderly ?? 0)
        const value = type === 'amount' ? Number(payload.discountAmount ?? current.fixedDiscountAmount ?? 0)
            : Number(payload.discount ?? current.DescuentoPromocional ?? 0)
        if (!['percentage', 'amount'].includes(type) || !Number.isFinite(elderly) || elderly < 0 || elderly > 100
            || !Number.isFinite(value) || value < 0 || (type === 'percentage' && value > 100)
            || (type === 'percentage' && Math.abs(value * 100 - Math.round(value * 100)) > 0.0001)
            || (type === 'amount' && (value > 9999999999.99 || Math.abs(value * 100 - Math.round(value * 100)) > 0.0001))) {
            throw Object.assign(new Error('Descuento invalido.'), { name: 'validation_errors',
                errors: [{ msg: 'Usa un porcentaje entre 0 y 100 o un monto no negativo con hasta dos decimales.' }] })
        }
        return { type: type as 'percentage' | 'amount', elderly, value }
    }

    getInvoices = async (args: Delimiters): Promise<any> => {
        try {
            const invoiceResp = await this.invoiceRepo.findAll(args)
            const totalRegistries = invoiceResp.length > 0 ? invoiceResp[0].total_registries : 0
            return {
                invoiceResp,
                totalRegistries
            }
        } catch (err: any) {
            console.log('error reading invoices ::: ', err.message)
            throw err
        }
    }

    createInvoice = async (createInvoicePayload: any): Promise<any> => {
        if (createInvoicePayload.origin && createInvoicePayload.lineItems !== undefined) {
            return this.createInvoiceWithCharges(createInvoicePayload)
        }
        this.validatedDiscount(createInvoicePayload)
        const invoiceNum = generateShortenedUuid()

        if (createInvoicePayload.origin)
            delete createInvoicePayload.service

        const mappedFields = InvoiceMapper.toDbForm({
            ...createInvoicePayload,
            invoiceNum,
            IsActive: true,
            state: createInvoicePayload.origin ? 'Pagado' : 'Pendiente',
        })

        const translatedFields = this.removeUndefined(mappedFields)

        try {
            const id = await this.invoiceRepo.create(translatedFields)
            return { id, invoiceNumber: invoiceNum }
        } catch (err: any) {
            console.log('error creating invoice ::: ', err.message)
            throw err
        }
    }

    private createInvoiceWithCharges = async (payload: any): Promise<any> => {
        const invalid = (message: string): never => {
            const error = new Error(message)
            error.name = 'validation_errors'
            ;(error as any).errors = [{ msg: message }]
            throw error
        }
        if (!Array.isArray(payload.lineItems) || !payload.lineItems.length || payload.lineItems.length > 100) {
            invalid('Agrega al menos un servicio o cargo a la factura (máximo 100).')
        }
        if (!this.billingService) throw new Error('Billing service unavailable')
        const billing = this.billingService
        return TenantContext.withLock('clinical_workflows', async () => {
            const charges: { description: string; quantity: number; unitPrice: number }[] = []
            for (const item of payload.lineItems) {
                if (!item || typeof item !== 'object') invalid('Cargo inválido.')
                const quantity = Number(item.quantity ?? 1)
                let description = String(item.description ?? '').trim()
                let unitPrice = Number(item.unitPrice)
                if (item.serviceId) {
                    const service = await this.invoiceRepo.fetchServiceById(String(item.serviceId))
                    if (!service) invalid('El servicio seleccionado ya no está disponible.')
                    description = service!.NombreServicio
                    unitPrice = Number(service!.Precio)
                }
                if (!description || description.length > 500 || !Number.isSafeInteger(quantity) || quantity < 1
                    || !Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(quantity * unitPrice)) {
                    invalid('Cada cargo requiere descripción, cantidad entera positiva y precio no negativo.')
                }
                charges.push({ description, quantity, unitPrice })
            }
            const selectedDiscount = this.validatedDiscount(payload)
            const subtotal = charges.reduce((sum, item) => sum + Math.round(item.quantity * item.unitPrice * 100), 0) / 100
            const { total: amount } = invoiceTotals(subtotal, selectedDiscount.elderly, selectedDiscount.value, selectedDiscount.type)
            const invoice = await this.createInvoice({ ...payload, origin: false, lineItems: undefined, amount: 0 })
            for (const charge of charges) {
                await billing.createManualCharge({ ...charge, patientId: payload.patient, invoiceNumber: invoice.invoiceNumber,
                    station: 'otros', category: 'servicio', occurredAt: payload.date, status: 'Pendiente' })
            }
            await this.updateInvById(invoice.invoiceNumber, { ...payload, amount })
            return invoice
        })
    }

    getInvByFacturaId = async (facturaId: string, lockForUpdate = false): Promise<Record<string, any> | null> => {
        try {
            return await this.invoiceRepo.findById(facturaId, lockForUpdate)
        } catch (err: any) {
            console.log('error reading invoice by FacturaID ::: ', err.message)
            throw err
        }
    }

    getInvById = async (invNumber: string): Promise<any> => {
        try {
            const invoice = await this.invoiceRepo.findByInvoiceNumber(invNumber)
            if (!invoice) {
                const error = new Error(`Invoice with Id ${invNumber} not found`)
                error.name = 'not_found_error'
                throw error
            }

            return InvoiceMapper.toResp(invoice)
        } catch (err: any) {
            throw new Error(err.message)
        }
    }

    savePendingDiscounts = async (id: string, payload: Record<string, any>) => {
        return TenantContext.withLock('clinical_workflows', async () => {
            const invoice = await this.invoiceRepo.findByInvoiceNumberForUpdate(id)
            if (!invoice) throw Object.assign(new Error('Factura no encontrada.'), { name: 'not_found_error' })
            const invalid = (message: string): never => { throw Object.assign(new Error(message), {
                name: 'validation_errors', errors: [{ msg: message }],
            }) }
            if (String(invoice.Estado).toLowerCase() !== 'pendiente') invalid('Solo se puede modificar el descuento de una factura pendiente.')
            if (!this.billingService) throw new Error('Billing service unavailable')
            const selected = this.validatedDiscount(payload, invoice)
            const snapshot = await this.billingService.getInvoiceSnapshot(id)
            if (!snapshot.charges.length && Number(invoice.Monto) > 0) invalid('Registra el detalle de cargos antes de modificar el descuento.')
            const totals = invoiceTotals(snapshot.summary.subtotal, selected.elderly, selected.value, selected.type)
            // Deliberately exclude status, payment method, patient and doctor: this is not checkout.
            const fields = this.removeUndefined(InvoiceMapper.toDbForm({
                discountType: selected.type, discountAmount: selected.type === 'amount' ? selected.value : 0,
                discount: selected.type === 'percentage' ? selected.value : 0,
                elderlyDiscount: selected.elderly, amount: totals.total,
            }))
            await this.invoiceRepo.updateByInvoiceNumber(id, fields)
            return { invoiceNumber: id, amount: totals.total, subtotal: totals.subtotal, discountAmount: totals.discountAmount }
        })
    }

    updateInvById = async (id: string, updInvoicePayload: Record<string, any>): Promise<any> => {
        return TenantContext.withLock('clinical_workflows', async () => {
            const currentInvoice = await this.invoiceRepo.findByInvoiceNumberForUpdate(id)
            if (!currentInvoice) {
                const error = new Error(`Invoice with Id ${id} not found`)
                error.name = 'not_found_error'
                throw error
            }
            const normalizedStatus = String(currentInvoice.Estado || '').toLowerCase()
            if (normalizedStatus.includes('pag')) {
                const error = new Error('Invoice already paid')
                error.name = 'validation_errors'
                    ; (error as any).errors = [{ msg: 'No se puede editar una factura pagada.' }]
                throw error
            }
            if (normalizedStatus.includes('anul')) {
                const error = new Error('Invoice already annulled')
                error.name = 'validation_errors'
                    ; (error as any).errors = [{ msg: 'No se puede editar una factura anulada.' }]
                throw error
            }

            const selectedDiscount = this.validatedDiscount(updInvoicePayload, currentInvoice)
            let calculatedAmount: number | undefined
            if (this.billingService && typeof this.billingService.getInvoiceSnapshot === 'function') {
                const snapshot = await this.billingService.getInvoiceSnapshot(id)
                if (selectedDiscount.type === 'amount' && !snapshot.charges.length && Number(currentInvoice.Monto) > 0) {
                    throw Object.assign(new Error('La factura no tiene detalle de cargos.'), { name: 'validation_errors',
                        errors: [{ msg: 'Registra el detalle de cargos antes de aplicar un descuento fijo a esta factura.' }] })
                }
                if (snapshot.charges.length || selectedDiscount.type === 'amount') {
                    calculatedAmount = invoiceTotals(snapshot.summary.subtotal, selectedDiscount.elderly,
                        selectedDiscount.value, selectedDiscount.type).total
                }
            }
            if (selectedDiscount.type === 'amount' && calculatedAmount === undefined) {
                throw Object.assign(new Error('No se pudo calcular el descuento fijo.'), { name: 'validation_errors',
                    errors: [{ msg: 'No se pudo obtener el subtotal de cargos para calcular el descuento fijo.' }] })
            }
            const mappedFields = InvoiceMapper.toDbForm({
                ...updInvoicePayload,
                discountType: selectedDiscount.type,
                discountAmount: selectedDiscount.type === 'amount' ? selectedDiscount.value : 0,
                discount: selectedDiscount.type === 'percentage' ? selectedDiscount.value : 0,
                ...(calculatedAmount === undefined ? {} : { amount: calculatedAmount }),
                invoiceNum: id,
                state: 'Pagado'
            })

            const translatedFields = this.removeUndefined(mappedFields)

            delete translatedFields.invoiceNum
            delete translatedFields['InvoiceNumber']

            try {
                await this.invoiceRepo.updateByInvoiceNumber(id, translatedFields)
                if (this.billingService) {
                    try {
                        await this.billingService.updateEncounterStatusByInvoice(id, 'Pagado')
                    } catch (err) {
                        throw err
                    }
                }
                return {
                    id
                }
            } catch (err) {
                console.error('Error en updateInvById:', err)
                throw new Error((err as any)?.message || 'Error desconocido')
            }
        })
    }

    incrementAmountById = async (invoiceId: string, delta: number): Promise<void> => {
        if (!delta) return
        try {
            await this.invoiceRepo.incrementAmountById(invoiceId, delta)
        } catch (err: any) {
            console.error('Error updating invoice amount ::::: ', err)
            throw err
        }
    }

    annulInvoiceById = async (invoiceId: string): Promise<any> => {
        return TenantContext.withLock('clinical_workflows', async () => {
            const invoice = await this.invoiceRepo.findByInvoiceNumber(invoiceId)
            if (!invoice) {
                const error = new Error(`Invoice with Id ${invoiceId} not found`)
                error.name = 'not_found_error'
                throw error
            }

            if (String(invoice.Estado || '').toLowerCase().includes('anul')) {
                return { invoiceId, newInvoiceId: null }
            }

            await this.invoiceRepo.updateByInvoiceNumber(invoiceId, { Estado: 'Anulado' })

            if (this.billingService) {
                try {
                    await this.billingService.updateEncounterStatusByInvoice(invoiceId, 'Anulado')
                } catch (err) {
                    throw err
                }
                try {
                    await this.billingService.voidLedgerItemsByInvoice(invoiceId)
                } catch (err) {
                    throw err
                }
            }

            return { invoiceId, newInvoiceId: null }
        })
    }

    removeInvoiceById = async (invoiceId: string): Promise<any> => {
        try {
            await this.invoiceRepo.softDeleteByInvoiceNumber(invoiceId)
            return true
        } catch (err: any) {
            console.error('Error deleting Invoice by Id ::::: ', err)
            throw err
        }
    }


    getRawData = async (): Promise<any> => {
        try {

            const resp = await Promise.all([
                this.patientService.findAllPatients({ limit: 25, offset: 0 }),
                this.invoiceRepo.fetchServices(),
                this.invoiceRepo.fetchPaymentMethods(),
                this.invoiceRepo.fetchDoctors()
            ])

            const [patientsResp, servicesResp, paymentMethodsResp, doctorsResp] = resp

            const services = (servicesResp as object[]).map((s: any) => {
                const price = parseFloat(s.Precio)
                return {
                    id: s.ServicioID,
                    serviceName: s.NombreServicio ?? s.Nombre,
                    serviceDescription: s.Descripcion,
                    servicePrice: isNaN(price) ? 0 : price
                }
            })

            const paymentMethods = (paymentMethodsResp as object[]).map((p: any) => ({
                id: p.TipoPagoID,
                paymentDescription: p.Descripcion
            }))

            const doctors = (doctorsResp as object[]).map((d: any) => ({
                id: d.PersonalID,
                name: d.NombreDoctor
            }))

            return {
                patients: patientsResp.patients,
                services,
                paymentMethods,
                doctors
            }
        } catch (err: any) {
            throw new Error(err.message)
        }
    }

    generateCloseReportPdf = async (term?: string): Promise<any> => {
        try {
            const [headerData, summaryData, paymentsData, cashbox] = await Promise.all([
                this.invoiceRepo.fetchReportHeader(term),
                this.invoiceRepo.fetchReportSummary(term),
                this.invoiceRepo.fetchReportPayments(term),
                this.invoiceRepo.fetchReportCashbox(term),
            ])

            if (!headerData || !Array.isArray(summaryData) || !Array.isArray(paymentsData) || !Array.isArray(cashbox)) {
                throw new Error('Invalid data structure received from database - unable to generate report')
            }

            const html = this.renderCloseReportTemplate({
                header: headerData[0] || {},
                summary: summaryData || [],
                payments: paymentsData || [],
                cashbox: cashbox || []
            })

            if (!html || html.trim().length === 0) {
                throw new Error('Failed to render PDF template - HTML content is empty')
            }

            return renderPdfFromHtml(html)
        } catch (err: any) {
            console.error('Error generando PDF: ', {
                message: err?.message,
                code: err?.code,
                stack: err?.stack
            })
            throw err
        }
    }

    private removeUndefined(obj: Record<string, any>): Record<string, any> {
        return Object.fromEntries(
            Object.entries(obj).filter(([_, value]) => value !== undefined)
        );
    }

    private renderCloseReportTemplate = (args: {
        header: any,
        summary: any,
        payments: any,
        cashbox: any,
    }) => {
        const { header = {}, summary = [], payments = [], cashbox = [] } = args

        const sanitizeHtml = (str: any): string => {
            if (!str && str !== 0) return ''
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;')
        }

        const summaryRows = (Array.isArray(summary) ? summary : []).map((r: any) => {
            if (!r) return ''
            return `
            <tr>
                <td>${sanitizeHtml(r.estado_factura || 'N/A')}</td>
                <td>${sanitizeHtml(r.cantidad_facturas || 0)}</td>
                <td>${Number(r.total_monto || 0).toFixed(2)}</td>
            </tr>`
        }).join('')

        const paymentRows = (Array.isArray(payments) ? payments : []).map((r: any) => {
            if (!r) return ''
            return `
            <tr>
                <td>${sanitizeHtml(r.metodo_pago || 'N/A')}</td>
                <td>${sanitizeHtml(r.cantidad || 0)}</td>
                <td>${Number(r.total_monto || 0).toFixed(2)}</td>
            </tr>`
        }).join('')

        const cashboxRows = (Array.isArray(cashbox) ? cashbox : []).map((r: any) => {
            if (!r) return ''
            return `
            <tr>
                <td>${sanitizeHtml(r.descripcion || 'N/A')}</td>
                <td>${Number(r.total_sistema || 0).toFixed(2)}</td>
                <td>${sanitizeHtml(r.conteo_manual ?? '')}</td>
                <td>${sanitizeHtml(r.diferencia ?? '')}</td>
            </tr>`
        }).join('')

        return `
        <!DOCTYPE html>
        <html>
            <head>
            <meta charset="UTF-8">
            <style>
                * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
                font-family: 'Roboto', sans-serif;
                }
                body {
                margin: 2cm;
                font-size: 12px;
                }
                h1 {
                text-align: left;
                font-size: 2rem;
                font-weight: 500;
                margin-bottom: 1rem;
                color: #17365D;
                }
                .divider {
                border-top: 2px solid #B1C7E2;
                margin: 1rem 0 2rem 0;
                }
                .section { margin-bottom: 1.5rem; }
                .section.no-border .info-pair {
                display: flex;
                margin-bottom: 4px;
                font-size: 16px;
                }
                .section.no-border .label { margin-right: 16px; }
                .section.no-border .value {
                font-weight: bold;
                text-align: right;
                margin-left: auto;
                }
                .section-title {
                font-weight: bold;
                margin-bottom: 0.5rem;
                text-decoration: underline;
                font-size: 16px;
                }
                table {
                width: 100%;
                border-collapse: collapse;
                margin-bottom: 0.5rem;
                }
                th, td {
                border: 1px solid #999;
                padding: 6px;
                text-align: left;
                font-size: 14px;
                }
                .no-border td {
                border: none;
                padding: 4px;
                }
                .signature-line {
                margin-top: 4rem;
                display: flex;
                justify-content: space-between;
                }
                .signature-line div {
                width: 45%;
                border-top: 1px solid #000;
                text-align: center;
                font-size: 11px;
                padding-top: 0.2rem;
                }
            </style>
            </head>
            <body>
            <h1>MedIT - Reporte de Cierre de Caja</h1>
            <div class="divider"></div>

            <div class="section no-border">
                <div class="info-pair"><span class="label" style="margin-right: 34px;">Fecha:</span><span class="value">${header?.fecha_actual}</span></div>
                <div class="info-pair"><span class="label" style="margin-right: 34px;">Rango:</span><span class="value">${header?.rango_fechas}</span></div>
                <div class="info-pair"><span class="label">Cajero/a:</span><span class="value">${header?.cajero}</span></div>
                <div class="info-pair"><span class="label" style="margin-right: 34px;">Turno:</span><span class="value">${header?.turno}</span></div>
            </div>

            <div class="section">
                <div class="section-title">Resumen de Ventas</div>
                <table>
                <thead>
                    <tr><th>Categoría</th><th>Cantidad</th><th>Total (L.)</th></tr>
                </thead>
                <tbody>
                    ${summaryRows}
                </tbody>
                </table>
            </div>

            <div class="section">
                <div class="section-title">Detalle de Métodos de Pago</div>
                <table>
                <thead>
                    <tr><th>Método de Pago</th><th>Monto (L.)</th><th>Notas</th></tr>
                </thead>
                <tbody>
                    ${paymentRows}
                </tbody>
                </table>
            </div>

            <div class="section">
                <div class="section-title">Caja y Reconciliación</div>
                <table>
                <thead>
                    <tr>
                    <th>Descripción</th><th>Total del Sistema</th><th>Conteo Manual</th><th>Diferencia</th>
                    </tr>
                </thead>
                <tbody>
                    ${cashboxRows}
                </tbody>
                </table>
            </div>

            <div class="section">
                <div class="section-title">Observaciones</div>
                <p>[Diferencias, explicaciones o incidencias observadas]</p>
            </div>

            <div class="signature-line">
                <div>Firma Cajero/a</div>
                <div>Firma Supervisor/a</div>
            </div>
            </body>
        </html>
        `
    }
}
