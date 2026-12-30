import request from 'supertest'
import { createApp } from '../src/app.js'
import { connectTestDB, clearTestDB, disconnectTestDB } from './testDb.js'
import { registerClinicAgent } from './helpers.js'
import { Clinic } from '../src/models/Clinic.js'
import { PlatformAdmin } from '../src/models/PlatformAdmin.js'
import { PlatformAuditLog } from '../src/models/PlatformAuditLog.js'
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

const ADMIN = { email: 'ops@clinopd.test', password: 'platform-pass-1' }

async function platformAgent() {
  await PlatformAdmin.create({
    name: 'Ops',
    email: ADMIN.email,
    passwordHash: await PlatformAdmin.hashPassword(ADMIN.password),
  })
  const agent = request.agent(app)
  const res = await agent.post('/api/v1/platform/auth/login').send(ADMIN)
  expect(res.status).toBe(200)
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
  ])('global=%s override=%s -> %s', (globalMode, override, expected) => {
    expect(resolveWhatsappCrmEnabled(globalMode, override)).toBe(expected)
  })
})

describe('WhatsApp CRM platform feature flags', () => {
  it('defaults to beta mode (disabled for new clinics) and blocks CRM routes with 403 FEATURE_DISABLED', async () => {
    const { agent: ownerAgent } = await registerClinicAgent(app, { clinicName: 'Default Clinic' })

    const settings = await ownerAgent.get('/api/v1/clinics/settings')
    expect(settings.status).toBe(200)
    expect(settings.body.data.clinic.features).toEqual({ whatsappCrm: false })

    const crmRes = await ownerAgent.get('/api/v1/whatsapp/crm/campaigns')
    expect(crmRes.status).toBe(403)
    expect(crmRes.body.code).toBe('FEATURE_DISABLED')
  })

  it('allows platform admins to opt a single clinic into beta, toggle global modes, and logs platform actions', async () => {
    const { agent: ownerA, clinic: clinicA } = await registerClinicAgent(app, { clinicName: 'Clinic Alpha' })
    const { agent: ownerB, clinic: clinicB } = await registerClinicAgent(app, { clinicName: 'Clinic Beta' })
    const admin = await platformAgent()

    // Initial platform features view
    const initial = await admin.get('/api/v1/platform/features')
    expect(initial.status).toBe(200)
    expect(initial.body.data.features).toEqual({
      whatsappCrmMode: 'beta',
      betaEnabledCount: 0,
      disabledOverrideCount: 0,
    })

    // Opt Clinic A into beta
    const optInA = await admin
      .patch(`/api/v1/platform/clinics/${clinicA._id}/features`)
      .send({ whatsappCrm: true })
    expect(optInA.status).toBe(200)
    expect(optInA.body.data.features).toEqual({
      whatsappCrm: true,
      whatsappCrmEnabled: true,
      globalWhatsappCrmMode: 'beta',
    })

    // Clinic A has CRM access; Clinic B stays blocked
    expect((await ownerA.get('/api/v1/clinics/settings')).body.data.clinic.features.whatsappCrm).toBe(true)
    expect((await ownerA.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(200)
    expect((await ownerB.get('/api/v1/clinics/settings')).body.data.clinic.features.whatsappCrm).toBe(false)
    expect((await ownerB.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(403)

    // Global 'off' kill switch overrides Clinic A's opt-in
    const killRes = await admin
      .patch('/api/v1/platform/features')
      .send({ whatsappCrmMode: 'off' })
    expect(killRes.status).toBe(200)
    expect(killRes.body.data.features.whatsappCrmMode).toBe('off')
    expect(killRes.body.data.features.betaEnabledCount).toBe(1)

    expect((await ownerA.get('/api/v1/clinics/settings')).body.data.clinic.features.whatsappCrm).toBe(false)
    expect((await ownerA.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(403)

    // Global 'on' enables every clinic except explicit false overrides
    await admin.patch(`/api/v1/platform/clinics/${clinicB._id}/features`).send({ whatsappCrm: false })
    const onRes = await admin.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'on' })
    expect(onRes.status).toBe(200)
    expect(onRes.body.data.features).toEqual({
      whatsappCrmMode: 'on',
      betaEnabledCount: 1,
      disabledOverrideCount: 1,
    })

    expect((await ownerA.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(200)
    expect((await ownerB.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(403)

    // Resetting Clinic B override back to null inherits global 'on'
    await admin.patch(`/api/v1/platform/clinics/${clinicB._id}/features`).send({ whatsappCrm: null })
    expect((await ownerB.get('/api/v1/whatsapp/crm/campaigns')).status).toBe(200)

    // Platform clinic detail includes features summary and audit trail
    const detail = await admin.get(`/api/v1/platform/clinics/${clinicA._id}`)
    expect(detail.status).toBe(200)
    expect(detail.body.data.features).toEqual({
      whatsappCrm: true,
      whatsappCrmEnabled: true,
      globalWhatsappCrmMode: 'on',
    })
    expect(await PlatformAuditLog.countDocuments({ action: 'PLATFORM_FEATURE_UPDATED' })).toBe(2)
    expect(await PlatformAuditLog.countDocuments({ action: 'CLINIC_FEATURE_UPDATED' })).toBe(3)
  })

  it('requires a platform admin session and rejects invalid payloads', async () => {
    const { agent: ownerAgent, clinic } = await registerClinicAgent(app)
    expect((await ownerAgent.get('/api/v1/platform/features')).status).toBe(401)
    expect((await ownerAgent.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'on' })).status).toBe(401)
    expect((await ownerAgent.patch(`/api/v1/platform/clinics/${clinic._id}/features`).send({ whatsappCrm: true })).status).toBe(401)

    const admin = await platformAgent()
    expect((await admin.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'invalid' })).status).toBe(400)
    expect((await admin.patch(`/api/v1/platform/clinics/${clinic._id}/features`).send({ whatsappCrm: 'yes' })).status).toBe(400)
  })

  it('skips disabled clinics in runDailyAutomations and exits early when global mode is off', async () => {
    const { clinic: clinicA } = await registerClinicAgent(app, { clinicName: 'Auto A' })
    const { clinic: clinicB } = await registerClinicAgent(app, { clinicName: 'Auto B' })
    await Clinic.updateMany(
      { _id: { $in: [clinicA._id, clinicB._id] } },
      { $set: { whatsappEnabled: true } },
    )
    const admin = await platformAgent()

    // In default beta mode, neither clinic runs
    expect((await runDailyAutomations()).clinics).toBe(0)

    // Enable only clinicA -> only 1 clinic runs
    await admin.patch(`/api/v1/platform/clinics/${clinicA._id}/features`).send({ whatsappCrm: true })
    expect((await runDailyAutomations()).clinics).toBe(1)

    // Global 'off' kill switch -> 0 clinics run even with clinicA override
    await admin.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'off' })
    expect((await runDailyAutomations()).clinics).toBe(0)

    // Global 'on' -> both clinics run
    await admin.patch('/api/v1/platform/features').send({ whatsappCrmMode: 'on' })
    expect((await runDailyAutomations()).clinics).toBe(2)
  })
})
