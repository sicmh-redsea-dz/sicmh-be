import { ensurePermissionCatalog } from '../database/permission-catalog'
import { and, eq, isNull } from 'drizzle-orm'
import { UserPermissionsRepository } from '../../application/ports/user-permissions.repository'
import { UserPermissionsStore } from '../../domain/entities/AccessControl'
import { TenantContext } from '../database/TenantContext'
import { permissions, userPermissions, users } from '../database/schema/tenant'

export class DrizzleUserPermissionsRepository implements UserPermissionsRepository {
  async load(): Promise<UserPermissionsStore> {
    const rows = await TenantContext.getDb()
      .select({
        userId: userPermissions.userId,
        permissionKey: permissions.key,
        effect: userPermissions.effect,
        updatedAt: userPermissions.updatedAt,
      })
      .from(userPermissions)
      .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
      .where(and(isNull(userPermissions.deletedAt), isNull(permissions.deletedAt)))

    const users = new Map<string, UserPermissionsStore['users'][number]>()
    for (const row of rows) {
      const override = users.get(row.userId) ?? { userId: row.userId, grants: [], revokes: [] }
      if (row.effect === 'grant') override.grants.push(row.permissionKey)
      else override.revokes.push(row.permissionKey)
      override.updatedAt = row.updatedAt.toISOString()
      users.set(row.userId, override)
    }
    const entries = Array.from(users.values())
    const updatedAt = entries.reduce(
      (latest, entry) => entry.updatedAt && entry.updatedAt > latest ? entry.updatedAt : latest,
      new Date(0).toISOString(),
    )
    return { users: entries, updatedAt }
  }

  async save(store: UserPermissionsStore): Promise<void> {
    await TenantContext.getDb().transaction(async db => {
      const permissionByKey = await ensurePermissionCatalog(db)
      for (const override of store.users) {
        const [target] = await db.select({ id: users.id }).from(users)
          .where(and(eq(users.id, override.userId), isNull(users.deletedAt))).limit(1).for('update')
        if (!target) throw Object.assign(new Error('El destinatario de permisos no existe.'), {
          name: 'validation_errors', errors: [{ msg: 'El destinatario de permisos no existe.' }],
        })
        await db.update(userPermissions).set({ deletedAt: new Date() })
          .where(and(eq(userPermissions.userId, target.id), isNull(userPermissions.deletedAt)))
        for (const [effect, keys] of [['grant', override.grants], ['revoke', override.revokes]] as const) {
          for (const key of keys ?? []) {
            const permissionId = permissionByKey.get(key)
            if (!permissionId) throw new Error(`Permiso no registrado: ${key}`)
            await db.insert(userPermissions).values({ userId: target.id, permissionId, effect })
              .onDuplicateKeyUpdate({ set: { effect, deletedAt: null } })
          }
        }
      }
    })
  }
}
