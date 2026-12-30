import request from 'supertest'
import { createApp } from '../src/app.js'
import { connectTestDB, clearTestDB, disconnectTestDB } from './testDb.js'
import { registerClinicAgent } from './helpers.js'
import { PlatformAdmin } from '../src/models/PlatformAdmin.js'
import { PlatformAuditLog } from '../src/models/PlatformAuditLog.js'
import { Clinic } from '../src/models/Clinic.js'
import { resolveWhatsappCrmEnabled } from '../src/services/featureFlags.service.js'
import { runDailyAutomations } from '../src/jobs/whatsappAutomation.job.js'

const app = createApp()

beforeAll(async () => {
  await connectTestDB()
})

afterEach(async () => {
  await clearTestDB()
})

afterAll(async () => {
  await disconnectTestDB()
})

async function createPlatformAgent() {
  const email = 'ops@clinopd.test'
  const password = 'platform-secret-123'
  await PlatformAdmin.create({
    name: 'Platform Ops',
    email,
    passwordHash: await PlatformAdmin.hashPassword(password),
  })
  const agent = request.agent(app)
  const login = await agent.post('/api/v1/platform/auth/login').send({ email, password })
  expect(login.status).toBe(200)
  return agent
}

describe('resolveWhatsappCrmEnabled matrix', () => {
  it.each([
    ['off', null, false],
    ['off', true, false],
    ['off', false, false],
    ['beta', null, false],
    ['beta', true, true],
    ['beta', false, false],
    ['on', null, true],
    ['on', true, true],
    ['on', false, false],
  ])('global=%s + clinicOverride=%s => %s', (mode, override, expected) => {
    expect(resolveWhatsappCrmEnabled(mode, override)).toBe(expected)
  })
})

describe('Platform WhatsApp CRM feature flag API & enforcement', () => {
  it('requires a platform session for feature endpoints', async () => {
    const { agent: clinicAgent, clinic } = await registerClinicAgent(app)

    expect((await request(app).get('/api/v1/platform/features')).status).toBe(401)
    expect((await clinicAgent.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'on' })).status).toBe(401)
    expect((await clinicAgent.patch(`/api/v1/platform/clinics/${clinic._id}/features`).send({ whatsappCrm: true })).status).toBe(401)
  })

  it('defaults to beta (disabled for new clinics), enforces API guard, and supports per-clinic + global switches', async () => {
    const platformAgent = await createPlatformAgent()
    const { agent: clinicA, clinic: clinicADoc } = await registerClinicAgent(app, { clinicName: 'Alpha Clinic' })
    const { agent: clinicB, clinic: clinicBDoc } = await registerClinicAgent(app, { clinicName: 'Beta Clinic' })

    // Default global mode is 'beta'
    const initialFeatures = await platformAgent.get('/api/v1/platform/features')
    expect(initialFeatures.status).toBe(200)
    expect(initialFeatures.body.data.features).toEqual({ whatsappCrmMode: 'beta' })

    // Both clinics start with WhatsApp CRM disabled in settings and blocked on CRM routes
    const settingsA0 = await clinicA.get('/api/v1/clinics/settings')
    expect(settingsA0.body.data.clinic.features).toEqual({ whatsappCrm: false })

    const blockedA = await clinicA.get('/api/v1/whatsapp/crm/campaigns')
    expect(blockedA.status).toBe(403)
    expect(blockedA.body.code).toBe('FEATURE_DISABLED')

    // Platform admin enables WhatsApp CRM for Clinic A only
    const enableA = await platformAgent
      .patch(`/api/v1/platform/clinics/${clinicADoc._id}/features`)
      .send({ whatsappCrm: true })
    expect(enableA.status).toBe(200)
    expect(enableA.body.data.features).toEqual({
      whatsappCrm: true,
      whatsappCrmEffective: true,
      globalMode: 'beta',
    })

    // Clinic A can now access CRM; Clinic B remains disabled
    expect((await clinicA.get('/api/v1/clinics/settings')).body.data.clinic.features).toEqual({
      whatsappCrm: true,
    })
    expect((await clinicA.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(200)
    expect((await clinicB.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(403)

    // Platform admin activates hard kill switch ('off') -> blocks Clinic A despite override=true
    const killSwitch = await platformAgent
      .patch('/api/v1/platform/features')
      .send({ whatsappCrmMode: 'off' })
    expect(killSwitch.status).toBe(200)
    expect(killSwitch.body.data.features).toEqual({ whatsappCrmMode: 'off' })

    expect((await clinicA.get('/api/v1/clinics/settings')).body.data.clinic.features).toEqual({
      whatsappCrm: false,
    })
    expect((await clinicA.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(403)

    // Platform admin rolls out globally ('on') and explicitly disables Clinic B
    await platformAgent.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'on' })
    await platformAgent
      .patch(`/api/v1/platform/clinics/${clinicBDoc._id}/features`)
      .send({ whatsappCrm: false })

    expect((await clinicA.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(200)
    expect((await clinicB.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(403)

    // Clinic detail endpoint returns the features summary
    const detailB = await platformAgent.get(`/api/v1/platform/clinics/${clinicBDoc._id}`)
    expect(detailB.status).toBe(200)
    expect(detailB.body.data.features).toEqual({
      whatsappCrm: false,
      whatsappCrmEffective: false,
      globalMode: 'on',
    })

    // PlatformAuditLog recorded both global and per-clinic actions
    const actions = (await PlatformAuditLog.find().lean()).map((l) => l.action)
    expect(actions).toContain('PLATFORM_FEATURES_UPDATED')
    expect(actions).toContain('CLINIC_FEATURES_UPDATED')
  })

  it('skips disabled clinics and exits early when global mode is off during daily automation sweeps', async () => {
    const platformAgent = await createPlatformAgent()
    const { clinic: clinicA } = await registerClinicAgent(app, { clinicName: 'Alpha Clinic' })
    const { clinic: clinicB } = await registerClinicAgent(app, { clinicName: 'Beta Clinic' })

    await Clinic.updateMany({}, { $set: { whatsappEnabled: true } })

    // Default 'beta' with no overrides -> 0 eligible clinics
    expect((await runDailyAutomations()).clinics).toBe(0)

    // Opt-in Clinic A -> 1 eligible clinic
    await platformAgent
      .patch(`/api/v1/platform/clinics/${clinicA._id}/features`)
      .send({ whatsappCrm: true })
    expect((await runDailyAutomations()).clinics).toBe(1)

    // Global 'off' -> 0 eligible clinics
    await platformAgent.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'off' })
    expect((await runDailyAutomations()).clinics).toBe(0)

    // Global 'on' with Clinic B explicitly disabled -> still 1 eligible clinic
    await platformAgent.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'on' })
    await platformAgent
      .patch(`/api/v1/platform/clinics/${clinicB._id}/features`)
      .send({ whatsappCrm: false })
    expect((await runDailyAutomations()).clinics).toBe(1)
  })
})
