import { captureRows, changedRows } from './store-changes'
import { and, desc, eq, isNull, inArray, notInArray } from 'drizzle-orm'
import { PatientEncountersRepository } from '../../application/ports/patient-encounters.repository'
import { PatientEncountersStore } from '../../domain/entities/Billing'
import { TenantContext } from '../database/TenantContext'
import { careEpisodes, invoices, patients, staffMembers } from '../database/schema'

export class DrizzlePatientEncountersRepository implements PatientEncountersRepository {
  async load(): Promise<PatientEncountersStore> {
    const rows = await TenantContext.getDb()
      .select({
        episode: careEpisodes,
        patientFirstName: patients.firstName,
        patientLastName: patients.lastName,
        doctorFirstName: staffMembers.firstName,
        doctorLastName: staffMembers.lastName,
        invoiceId: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        invoiceStatus: invoices.status,
      })
      .from(careEpisodes)
      .innerJoin(patients, eq(careEpisodes.patientId, patients.id))
      .leftJoin(staffMembers, eq(careEpisodes.staffMemberId, staffMembers.id))
      .leftJoin(invoices, eq(careEpisodes.id, invoices.careEpisodeId))
      .where(and(isNull(careEpisodes.deletedAt), isNull(patients.deletedAt)))
      .orderBy(desc(careEpisodes.openedAt))

    return {
      encounters: rows.map(({ episode, patientFirstName, patientLastName, doctorFirstName, doctorLastName, invoiceId, invoiceNumber, invoiceStatus }) => ({
        id: episode.id,
        patientId: episode.patientId,
        patientName: `${patientFirstName} ${patientLastName}`.trim(),
        doctorId: episode.staffMemberId ?? undefined,
        doctorName: doctorFirstName ? `${doctorFirstName} ${doctorLastName ?? ''}`.trim() : undefined,
        origin: episode.origin ?? undefined,
        invoiceNumber: invoiceNumber ?? '',
        invoiceId: invoiceId ?? undefined,
        status: invoiceStatus ?? 'Pendiente',
        createdAt: episode.openedAt.toISOString(),
        updatedAt: episode.updatedAt.toISOString(),
        closedAt: episode.closedAt?.toISOString(),
        previousEncounterId: episode.previousEpisodeId ?? undefined,
      })),
      updatedAt: new Date().toISOString(),
    }
  }

  async save(store: PatientEncountersStore): Promise<void> {
    return this.persist(store)
  }

  private async persist(store: PatientEncountersStore, before?: ReadonlyMap<string, string>): Promise<void> {
    const delta = before ? changedRows(before, store.encounters) : null
    const writes = delta?.changed ?? store.encounters
    if (delta && !writes.length && !delta.removed.length) return
    await TenantContext.transaction(async () => {
      const tx = TenantContext.getDb()
      if (!delta || delta.removed.length) {
        await tx.update(careEpisodes).set({ deletedAt: new Date(), updatedAt: new Date() })
          .where(and(isNull(careEpisodes.deletedAt), delta
            ? inArray(careEpisodes.id, delta.removed)
            : store.encounters.length ? notInArray(careEpisodes.id, store.encounters.map(item => item.id)) : undefined))
      }
      for (const encounter of writes) {
        const values = {
          id: encounter.id,
          patientId: encounter.patientId,
          staffMemberId: encounter.doctorId ?? null,
          previousEpisodeId: encounter.previousEncounterId ?? null,
          origin: encounter.origin ?? null,
          openedAt: new Date(encounter.createdAt),
          closedAt: encounter.closedAt ? new Date(encounter.closedAt) : null,
          deletedAt: null,
          updatedAt: encounter.updatedAt ? new Date(encounter.updatedAt) : new Date(),
        }
        await tx.insert(careEpisodes).values(values).onDuplicateKeyUpdate({ set: values })
        const previousInvoiceId = before?.has(encounter.id) ? JSON.parse(before.get(encounter.id)!).invoiceId : undefined
        if (encounter.invoiceId && (!before || previousInvoiceId !== encounter.invoiceId)) {
          await tx.update(invoices).set({ careEpisodeId: encounter.id, updatedAt: new Date() })
            .where(eq(invoices.id, encounter.invoiceId))
        }
      }
    })
  }

  async update<T>(mutator: (store: PatientEncountersStore) => T | Promise<T>): Promise<T> {
    return TenantContext.withLock('clinical_workflows', async () => {
      const store = await this.load()
      const before = captureRows(store.encounters)
      const result = await mutator(store)
      await this.persist(store, before)
      return result
    })
  }
}
