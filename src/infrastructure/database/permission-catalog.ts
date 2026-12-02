import { isNull } from 'drizzle-orm'
import { ALL_PERMISSIONS } from '../../api/permissions/permissions'
import { TenantDatabase } from './drizzle'
import { permissions } from './schema/tenant'

/** Register supported keys in the current tenant, preserving IDs and assignments. */
export async function ensurePermissionCatalog(db: Pick<TenantDatabase, 'insert' | 'select'>) {
  await db.insert(permissions).values(ALL_PERMISSIONS.map(key => ({ key })))
    .onDuplicateKeyUpdate({ set: { deletedAt: null } })
  const rows = await db.select().from(permissions).where(isNull(permissions.deletedAt))
  return new Map(rows.map(row => [row.key, row.id]))
}
