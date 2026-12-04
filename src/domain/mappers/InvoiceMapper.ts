export class InvoiceMapper {
    static toResp = ( invoice: Record<string, any> ) => {
        const {
            FacturaID: id,
            PacienteID: patientId,
            PersonalID: doctorId,
            FechaFactura: date,
            Monto: amount,
            TipoVisita: visitType,
            Estado: status,
            DescuentoElderly: elderlyDiscount,
            CodigoPromocional: promoCode,
            DescuentoPromocional: promoDiscount,
            AseguradoraID: ensurance,
            RTN: rtn,
            CAI: cai,
            SarNumber: sarNumber,
        } = invoice

        return {
            id,
            patientId,
            doctorId,
            date,
            amount,
            visitType,
            status,
            elderlyDiscount,
            promoCode,
            promoDiscount,
            discountType: invoice.discountType ?? 'percentage',
            fixedDiscountAmount: Number(invoice.fixedDiscountAmount ?? 0),
            ensurance,
            rtn,
            cai,
            sarNumber: sarNumber ?? null,
        }
    }

    static toDbForm = ( newInv: any ) => {
        
        const {
            patient: PacienteID,
            date: FechaFactura,
            amount: Monto,
            state: Estado,
            ensurance: AseguradoraID,
            elderlyDiscount: DescuentoElderly,
            promCode: CodigoPromocional,
            discount: DescuentoPromocional,
            rtn: RTN,
            cai: CAI,
            invoiceNum: InvoiceNumber,
            pMethod: TipoPagoID,
            IsActive,
            doctor: PersonalID
        } = newInv
    
        return {
            PacienteID,
            FechaFactura,
            Monto,
            Estado,
            AseguradoraID,
            DescuentoElderly,
            CodigoPromocional,
            DescuentoPromocional: newInv.discountType === 'amount' ? 0 : DescuentoPromocional,
            discountType: newInv.discountType,
            fixedDiscountAmount: newInv.discountType === 'amount' ? newInv.discountAmount : newInv.discountType === 'percentage' ? 0 : undefined,
            RTN,
            CAI,
            InvoiceNumber,
            TipoPagoID,
            IsActive,
            PersonalID
        }
    }
}
