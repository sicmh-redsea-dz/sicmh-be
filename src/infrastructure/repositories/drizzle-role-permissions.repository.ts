import { ensurePermissionCatalog } from '../database/permission-catalog'
import { and, eq, isNull } from 'drizzle-orm'
import { RolePermissionsRepository } from '../../application/ports/role-permissions.repository'
import { RolePermissionsStore } from '../../domain/entities/AccessControl'
import { TenantContext } from '../database/TenantContext'
import { permissions, rolePermissions, roles } from '../database/schema/tenant'

export class DrizzleRolePermissionsRepository implements RolePermissionsRepository {
  async load(): Promise<RolePermissionsStore> {
    const rows = await TenantContext.getDb()
      .select({
        roleKey: roles.key,
        permissionKey: permissions.key,
        effect: rolePermissions.effect,
        updatedAt: rolePermissions.updatedAt,
      })
      .from(rolePermissions)
      .innerJoin(roles, eq(rolePermissions.roleId, roles.id))
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(and(
        isNull(rolePermissions.deletedAt),
        isNull(roles.deletedAt),
        isNull(permissions.deletedAt),
      ))

    const store: RolePermissionsStore = { roles: {}, updatedAt: new Date(0).toISOString() }
    for (const row of rows) {
      const override = store.roles[row.roleKey] ?? { grants: [], revokes: [] }
      if (row.effect === 'grant') override.grants.push(row.permissionKey)
      else override.revokes.push(row.permissionKey)
      override.updatedAt = row.updatedAt.toISOString()
      store.roles[row.roleKey] = override
      if (row.updatedAt.toISOString() > store.updatedAt) store.updatedAt = row.updatedAt.toISOString()
    }
    return store
  }

  async save(store: RolePermissionsStore): Promise<void> {
    await TenantContext.getDb().transaction(async db => {
      const permissionByKey = await ensurePermissionCatalog(db)
      for (const [roleKey, override] of Object.entries(store.roles)) {
        const [target] = await db.select({ id: roles.id }).from(roles)
          .where(and(eq(roles.key, roleKey), isNull(roles.deletedAt))).limit(1).for('update')
        if (!target) throw Object.assign(new Error('El destinatario de permisos no existe.'), {
          name: 'validation_errors', errors: [{ msg: 'El destinatario de permisos no existe.' }],
        })
        await db.update(rolePermissions).set({ deletedAt: new Date() })
          .where(and(eq(rolePermissions.roleId, target.id), isNull(rolePermissions.deletedAt)))
        for (const [effect, keys] of [['grant', override.grants], ['revoke', override.revokes]] as const) {
          for (const key of keys ?? []) {
            const permissionId = permissionByKey.get(key)
            if (!permissionId) throw new Error(`Permiso no registrado: ${key}`)
            await db.insert(rolePermissions).values({ roleId: target.id, permissionId, effect })
              .onDuplicateKeyUpdate({ set: { effect, deletedAt: null } })
          }
        }
      }
    })
  }
}
