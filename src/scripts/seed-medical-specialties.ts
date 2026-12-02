import 'dotenv/config'
import mysql from 'mysql2/promise'
import { sql } from 'drizzle-orm'
import { initialMedicalSpecialties } from '../domain/catalogs/medical-specialties'
import { createTenantDatabase, TenantDatabase } from '../infrastructure/database/drizzle'
import { medicalSpecialties } from '../infrastructure/database/schema/tenant'

/** Insert missing catalog entries without changing existing tenant definitions or status. */
export async function seedMedicalSpecialties(db: TenantDatabase): Promise<void> {
  await db.transaction(async tx => {
    for (const specialty of initialMedicalSpecialties) {
      await tx.insert(medicalSpecialties).values({
        code: specialty.code,
        name: specialty.name,
        sections: specialty.sections,
      }).onDuplicateKeyUpdate({ set: { code: sql`${medicalSpecialties.code}` } })
    }
  })
}

async function main() {
  const database = process.env.DB_TENANT_SCHEMA?.trim()
  if (!database) throw new Error('DB_TENANT_SCHEMA is required.')
  const pool = mysql.createPool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database, connectionLimit: 1 })
  try {
    await seedMedicalSpecialties(createTenantDatabase(pool))
    console.log(`Medical specialty catalog seeded for tenant ${database}.`)
  } finally { await pool.end() }
}

if (require.main === module) void main().catch((error: unknown) => { console.error(error); process.exitCode = 1 })
