import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import mysql from 'mysql2/promise'
import { migrate } from 'drizzle-orm/mysql2/migrator'

// Opt-in only: this uses a dedicated disposable MySQL on 127.0.0.1:33317.
// It never connects to the application's configured MySQL or uses real user data.
test('specialty workflow through authenticated HTTP and isolated tenant databases', {
  skip: process.env.RUN_SPECIALTY_API_TESTS !== '1', timeout: 180_000,
}, async () => {
  const suffix = randomUUID().replace(/-/g, '')
  const globalName = `medit_api_global_${suffix}`
  const tenantName = `medit_api_tenant_${suffix}`
  const otherName = `medit_api_other_${suffix}`
  const options = { host: '127.0.0.1', port: 33317, user: 'root', password: 'local-test-password' }
  const connection = await mysql.createConnection(options)
  const pools: mysql.Pool[] = []
  let server: import('node:http').Server | undefined
  let manager: typeof import('../infrastructure/database/PoolManager').PoolManager | undefined
  const poolFor = (database: string) => {
    const pool = mysql.createPool({ ...options, database, connectionLimit: 8 })
    pools.push(pool)
    return pool
  }
  try {
    for (const name of [globalName, tenantName, otherName]) await connection.query(`CREATE DATABASE \`${name}\``)
    Object.assign(process.env, { DB_HOST: options.host, DB_PORT: String(options.port), DB_USER: options.user,
      DB_PASSWORD: options.password, DB_GLOBAL_SCHEMA: globalName, DB_TENANT_SCHEMA: tenantName,
      DEFAULT_COMPANY_CODE: 'TEST', DEFAULT_COMPANY_NAME: 'Test company', SECRET_JWT_TOKEN: 'isolated-specialty-api-test-secret',
      JWT_EXPIRES_IN: '30m' })

    const { createGlobalDatabase, createTenantDatabase } = await import('../infrastructure/database/drizzle')
    const globalPool = poolFor(globalName), tenantPool = poolFor(tenantName), otherPool = poolFor(otherName)
    const globalDb = createGlobalDatabase(globalPool), db = createTenantDatabase(tenantPool), otherDb = createTenantDatabase(otherPool)
    await migrate(globalDb, { migrationsFolder: 'drizzle/global' })
    await migrate(db, { migrationsFolder: 'drizzle/tenant' })
    await migrate(otherDb, { migrationsFolder: 'drizzle/tenant' })
    const { seedDatabases } = await import('../scripts/seed')
    await seedDatabases()
    process.env.DB_TENANT_SCHEMA = otherName
    process.env.DEFAULT_COMPANY_CODE = 'TEST2'
    await seedDatabases()
    process.env.DB_TENANT_SCHEMA = tenantName
    process.env.DEFAULT_COMPANY_CODE = 'TEST'

    const schema = await import('../infrastructure/database/schema/tenant')
    const { eq } = await import('drizzle-orm')
    const { hashPassword } = await import('../utils/passwordUtils')
    manager = (await import('../infrastructure/database/PoolManager')).PoolManager
    manager.init()
    const app = (await import('../app')).default
    server = await new Promise<import('node:http').Server>(resolve => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
    })
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const base = `http://127.0.0.1:${address.port}`
    const request = async (path: string, method = 'GET', body?: unknown, token?: string) => {
      const response = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json',
        connection: 'close', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
      return { status: response.status, data: await response.json() as any }
    }
    const expectStatus = (actual: { status: number; data: any }, expected: number) =>
      assert.equal(actual.status, expected, JSON.stringify(actual.data))

    expectStatus(await request('/app/settings/specialties'), 401)
    const admin = await request('/auth/register', 'POST', { name: 'Admin Test', email: 'admin@test.local',
      password: 'localtest123', codigoEmpresa: 'TEST' })
    expectStatus(admin, 202)
    const adminToken: string = admin.data.token
    assert.ok(adminToken)
    const [doctorRole] = await db.select().from(schema.roles).where(eq(schema.roles.key, 'doctor'))
    const [doctor] = await db.insert(schema.users).values({ roleId: doctorRole.id, name: 'Doctor Test',
      email: 'doctor@test.local', passwordHash: await hashPassword('localtest123') }).$returningId()
    const [staff] = await db.insert(schema.staffMembers).values({ userId: doctor.id, firstName: 'Doctor', lastName: 'Test' }).$returningId()
    const [unassigned] = await db.insert(schema.staffMembers).values({ firstName: 'Sin', lastName: 'Especialidad' }).$returningId()
    const [patient] = await db.insert(schema.patients).values({ firstName: 'Paciente', lastName: 'Prueba' }).$returningId()
    const login = await request('/auth/login', 'POST', { email: 'doctor@test.local', password: 'localtest123', codigoEmpresa: 'TEST' })
    expectStatus(login, 202)
    const doctorToken: string = login.data.token
    assert.ok(doctorToken)

    const catalog = await request('/app/settings/specialties', 'GET', undefined, adminToken)
    expectStatus(catalog, 200)
    assert.equal(catalog.data.data.specialties.length, 10)
    assert.equal(catalog.data.data.specialties.reduce((n: number, specialty: any) => n + specialty.sections.reduce(
      (sum: number, section: any) => sum + section.fields.length, 0), 0), 147)
    expectStatus(await request(`/app/settings/users/${doctor.id}/specialties`, 'PUT', { specialtyCodes: ['cardiologia'] }, doctorToken), 403)
    expectStatus(await request(`/app/settings/users/${doctor.id}/specialties`, 'PUT', { specialtyCodes: ['cardiologia', 'cardiologia'] }, adminToken), 400)
    expectStatus(await request(`/app/settings/users/${doctor.id}/specialties`, 'PUT', { specialtyCodes: ['cardiologia', 'medicina_interna'] }, adminToken), 200)
    const available = await request(`/app/visits/doctors/${staff.id}/specialties`, 'GET', undefined, doctorToken)
    expectStatus(available, 200)
    assert.deepEqual(available.data.data.specialties.map((item: any) => item.code).sort(), ['cardiologia', 'medicina_interna'])
    assert.ok(available.data.data.specialties.every((item: any) => item.sections.length))
    const noSpecialties = await request(`/app/visits/doctors/${unassigned.id}/specialties`, 'GET', undefined, doctorToken)
    expectStatus(noSpecialties, 200)
    assert.deepEqual(noSpecialties.data.data.specialties, [])

    const baseline = { doctor: staff.id, patient: patient.id, origin: 'visits' }
    const bad = await request('/app/visits/create', 'POST', { ...baseline, specialty: { code: 'pediatria', values: {} } }, doctorToken)
    expectStatus(bad, 400)
    assert.equal((await db.select().from(schema.clinicalEncounters)).length, 0)
    assert.equal((await db.select().from(schema.invoices)).length, 0)
    const created = await request('/app/visits/create', 'POST', { ...baseline, specialty: { code: 'cardiologia',
      values: { dolor_toracico: 'Leve', disnea: 'Al caminar' } } }, doctorToken)
    expectStatus(created, 200)
    const visitId: string = created.data.data.visit
    assert.ok(visitId)
    const getVisit = () => request(`/app/visits/${visitId}`, 'GET', undefined, doctorToken)
    const first = await getVisit()
    expectStatus(first, 200)
    assert.equal(first.data.data.visit.specialty.code, 'cardiologia')
    assert.deepEqual(first.data.data.visit.specialty.values, { dolor_toracico: 'Leve', disnea: 'Al caminar' })
    const patch = (specialty: unknown) => request(`/app/visits/edit/${visitId}`, 'PATCH', { specialty }, doctorToken)
    const simultaneous = await Promise.all(['Primera edición', 'Segunda edición'].map(disnea =>
      patch({ code: 'cardiologia', values: { disnea } })))
    simultaneous.forEach(result => expectStatus(result, 200))
    assert.ok(['Primera edición', 'Segunda edición'].includes((await getVisit()).data.data.visit.specialty.values.disnea))
    expectStatus(await patch({ code: 'cardiologia', values: { disnea: 'Al caminar' } }), 200)
    const plain = await request('/app/visits/create', 'POST', { doctor: unassigned.id, patient: patient.id, origin: 'visits' }, doctorToken)
    expectStatus(plain, 200)
    const plainVisit = await request(`/app/visits/${plain.data.data.visit}`, 'GET', undefined, doctorToken)
    expectStatus(plainVisit, 200)
    assert.equal(plainVisit.data.data.visit.specialty, null)

    expectStatus(await request(`/app/settings/users/${doctor.id}/specialties`, 'PUT', { specialtyCodes: [] }, adminToken), 200)
    await db.update(schema.medicalSpecialties).set({ name: 'Nombre cambiado', sections: [], isActive: false })
      .where(eq(schema.medicalSpecialties.code, 'cardiologia'))
    const historical = await getVisit()
    expectStatus(historical, 200)
    assert.deepEqual(historical.data.data.visit.specialty, first.data.data.visit.specialty)
    expectStatus(await patch({ code: 'cardiologia', values: { disnea: 'En reposo' } }), 200)
    expectStatus(await patch({ code: 'cardiologia', values: { desconocido: 'x' } }), 400)
    expectStatus(await patch({ code: 'cardiologia', values: { disnea: 15 } }), 400)
    expectStatus(await patch({ code: 'medicina_interna', values: {} }), 400)
    expectStatus(await patch(null), 400)
    assert.equal((await getVisit()).data.data.visit.specialty.values.disnea, 'En reposo')
    expectStatus(await patch({ code: 'cardiologia', values: { dolor_toracico: null, disnea: null } }), 200)
    expectStatus(await patch(null), 200)
    assert.equal((await getVisit()).data.data.visit.specialty, null)

    const otherAdmin = await request('/auth/register', 'POST', { name: 'Other Admin', email: 'other@test.local',
      password: 'localtest123', codigoEmpresa: 'TEST2' })
    expectStatus(otherAdmin, 202)
    expectStatus(await request(`/app/visits/doctors/${staff.id}/specialties`, 'GET', undefined, otherAdmin.data.token), 404)
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()))
    if (manager) {
      for (const code of ['TEST', 'TEST2']) manager.evictCompany(code)
      await manager.globalPool().end()
    }
    for (const pool of pools) await pool.end()
    for (const name of [globalName, tenantName, otherName]) await connection.query(`DROP DATABASE IF EXISTS \`${name}\``)
    await connection.end()
  }
})
