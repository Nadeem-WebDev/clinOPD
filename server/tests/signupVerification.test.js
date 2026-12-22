import { jest } from '@jest/globals'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { connectTestDB, clearTestDB, disconnectTestDB } from './testDb.js'
import { registerClinicAgent } from './helpers.js'
import { env } from '../src/config/env.js'
import { User } from '../src/models/User.js'
import { Clinic, CURRENT_TERMS_VERSION } from '../src/models/Clinic.js'
import { PendingSignup } from '../src/models/PendingSignup.js'
import { AuditLog } from '../src/models/AuditLog.js'
import { emailClient } from '../src/services/emailClient.js'
import { MAX_ATTEMPTS } from '../src/services/signupVerification.service.js'

const app = createApp()

// env is a plain exported object, so tests turn email on directly - as
// email.test.js does - with Brevo's client mocked out.
const originalEmailEnv = { ...env.email }

function turnEmailOn() {
  Object.assign(env.email, { enabled: true, brevoApiKey: 'xkeysib-test', fromAddress: 'noreply@clinopd.test', fromName: 'clinOPD' })
}

function mockSendOk() {
  return jest.spyOn(emailClient, 'sendEmail').mockResolvedValue({ messageId: '<test@brevo>' })
}

// The code exists only in the email (the database keeps a hash), so read
// it back out of the mocked send, the way the owner would.
function codeFromLastEmail(spy) {
  return spy.mock.calls.at(-1)[0].text.match(/\b(\d{6})\b/)[1]
}

function wrongCode(code) {
  return code === '000000' ? '111111' : '000000'
}

let counter = 0
function signupForm(overrides = {}) {
  counter += 1
  return {
    clinicName: 'Sunrise Clinic',
    adminName: 'Asha Owner',
    email: `owner${counter}@test.local`,
    password: 'supersecret123',
    acceptedTerms: true,
    ...overrides,
  }
}

async function backdateCode(email) {
  await PendingSignup.updateOne({ email }, { $set: { codeSentAt: new Date(Date.now() - 61 * 1000) } })
}

beforeAll(async () => {
  await connectTestDB()
})

beforeEach(() => {
  Object.assign(env.email, originalEmailEnv)
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(async () => {
  await clearTestDB()
  jest.restoreAllMocks()
  Object.assign(env.email, originalEmailEnv)
})

afterAll(async () => {
  await disconnectTestDB()
})

describe('step 1: submitting the signup form', () => {
  it('creates nothing yet - it holds the signup and emails a 6-digit code', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()

    const res = await request(app).post('/api/v1/auth/register-clinic').send(form)

    expect(res.status).toBe(202)
    expect(res.body.data).toMatchObject({ verificationRequired: true, email: form.email })
    expect(res.headers['set-cookie']).toBeUndefined() // nobody is signed in
    expect(await Clinic.countDocuments()).toBe(0)
    expect(await User.countDocuments()).toBe(0)

    expect(spy).toHaveBeenCalledTimes(1)
    const sent = spy.mock.calls[0][0]
    expect(sent.to.email).toBe(form.email)
    expect(sent.sender).toEqual({ name: 'clinOPD', email: 'noreply@clinopd.test' })
    expect(sent.subject).toMatch(/^\d{6} is your clinOPD verification code$/)

    // Neither the password nor the code is stored in the clear.
    const pending = await PendingSignup.findOne({ email: form.email }).select('+passwordHash +codeHash').lean()
    expect(pending.passwordHash).toMatch(/^\$2[aby]\$12\$/)
    expect(pending.codeHash).toMatch(/^[0-9a-f]{64}$/)
    expect(pending.termsAcceptedAt).toBeInstanceOf(Date)
    expect(pending.termsVersion).toBe(CURRENT_TERMS_VERSION)
    expect(pending.termsAcceptedIp).toBeTruthy()
    expect(JSON.stringify(pending)).not.toContain(form.password)
    expect(JSON.stringify(pending)).not.toContain(codeFromLastEmail(spy))
    // Abandoned signups are cleaned up by MongoDB itself within a day.
    expect(pending.deleteAt.getTime() - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000)
    await PendingSignup.syncIndexes()
    const ttl = (await PendingSignup.collection.indexes()).find((i) => i.key.deleteAt === 1)
    expect(ttl.expireAfterSeconds).toBe(0)
  })

  it('rejects clinic registration when acceptedTerms is explicitly false', async () => {
    const res = await request(app).post('/api/v1/auth/register-clinic').send(signupForm({ acceptedTerms: false }))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_ERROR')
    expect(await Clinic.countDocuments()).toBe(0)
  })

  it('refuses an email that already has an account, without sending anything', async () => {
    const { email } = await registerClinicAgent(app)
    turnEmailOn()
    const spy = mockSendOk()

    const res = await request(app).post('/api/v1/auth/register-clinic').send(signupForm({ email }))
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('EMAIL_TAKEN')
    expect(spy).not.toHaveBeenCalled()
  })

  it("keeps nothing when Brevo can't send to the address", async () => {
    turnEmailOn()
    jest.spyOn(emailClient, 'sendEmail').mockRejectedValue(new Error('Email send failed: invalid email'))
    const form = signupForm()

    const res = await request(app).post('/api/v1/auth/register-clinic').send(form)
    expect(res.status).toBe(502)
    expect(res.body.code).toBe('EMAIL_SEND_FAILED')
    expect(await PendingSignup.countDocuments()).toBe(0)
  })

  it('submitting again replaces the details and the code - after a minute', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)

    const tooSoon = await request(app).post('/api/v1/auth/register-clinic').send({ ...form, clinicName: 'Renamed Clinic' })
    expect(tooSoon.status).toBe(429)
    expect(tooSoon.body.code).toBe('RESEND_TOO_SOON')
    expect(tooSoon.body.details.retryAfterSeconds).toBeGreaterThan(0)

    await backdateCode(form.email)
    const again = await request(app).post('/api/v1/auth/register-clinic').send({ ...form, clinicName: 'Renamed Clinic' })
    expect(again.status).toBe(202)
    expect(await PendingSignup.countDocuments()).toBe(1)

    const done = await request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: codeFromLastEmail(spy) })
    expect(done.status).toBe(201)
    expect(done.body.data.clinic.name).toBe('Renamed Clinic')
  })
})

describe('step 2: entering the code', () => {
  it('creates the clinic and owner, signs them in, and clears the pending signup', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)

    const agent = request.agent(app)
    const res = await agent.post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: codeFromLastEmail(spy) })

    expect(res.status).toBe(201)
    expect(res.body.data.user).toMatchObject({ email: form.email, name: form.adminName, role: 'owner' })
    expect(res.body.data.clinic.name).toBe(form.clinicName)
    expect(res.body.data.clinic.billing.trialEndsAt).toBeDefined() // trial starts now, not at step 1
    expect(res.body.data.clinic.legal.termsAcceptedAt).toBeDefined()
    expect(res.body.data.clinic.legal.termsVersion).toBe(CURRENT_TERMS_VERSION)
    expect(res.body.data.clinic.legal.termsAcceptedIp).toBeTruthy()
    expect(await PendingSignup.countDocuments()).toBe(0)

    // Signed in and fully usable.
    expect((await agent.get('/api/v1/patients')).status).toBe(200)
    const audit = await AuditLog.findOne({ action: 'CLINIC_REGISTERED' }).lean()
    expect(audit.metadata).toEqual({ emailVerified: true, termsVersion: CURRENT_TERMS_VERSION })

    // The password from the form works.
    const login = await request(app).post('/api/v1/auth/login').send({ email: form.email, password: form.password })
    expect(login.status).toBe(200)
  })

  it('accepts the code with spaces, as people paste it', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    const code = codeFromLastEmail(spy)

    const res = await request(app)
      .post('/api/v1/auth/register-clinic/verify')
      .send({ email: form.email.toUpperCase(), code: ` ${code.slice(0, 3)} ${code.slice(3)} ` })
    expect(res.status).toBe(201)
  })

  it('rejects anything that is not six digits without counting it as a guess', async () => {
    turnEmailOn()
    mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)

    const res = await request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: '12ab56' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_ERROR')
    expect((await PendingSignup.findOne({ email: form.email })).attempts).toBe(0)
  })

  it(`counts wrong codes and stops accepting any after ${MAX_ATTEMPTS}`, async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    const code = codeFromLastEmail(spy)
    const verify = (c) => request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: c })

    const first = await verify(wrongCode(code))
    expect(first.status).toBe(400)
    expect(first.body.code).toBe('INVALID_CODE')
    expect(first.body.message).toMatch(`${MAX_ATTEMPTS - 1} tries left`)
    for (let i = 1; i < MAX_ATTEMPTS; i += 1) await verify(wrongCode(code))

    // Even the right code is refused now - a new one is needed.
    const locked = await verify(code)
    expect(locked.status).toBe(400)
    expect(locked.body.code).toBe('TOO_MANY_ATTEMPTS')
    expect(await Clinic.countDocuments()).toBe(0)
  })

  it('refuses an expired code', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    await PendingSignup.updateOne({ email: form.email }, { $set: { codeExpiresAt: new Date(Date.now() - 1000) } })

    const res = await request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: codeFromLastEmail(spy) })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('CODE_EXPIRED')
  })

  it('says to start again when there is no signup in progress', async () => {
    const res = await request(app).post('/api/v1/auth/register-clinic/verify').send({ email: 'nobody@test.local', code: '123456' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('SIGNUP_EXPIRED')
  })

  it("is per email: one signup's code doesn't complete another", async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const first = signupForm()
    const second = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(first)
    const firstCode = codeFromLastEmail(spy)
    await request(app).post('/api/v1/auth/register-clinic').send(second)
    if (firstCode === codeFromLastEmail(spy)) return // 1-in-a-million collision: nothing to test

    const res = await request(app).post('/api/v1/auth/register-clinic/verify').send({ email: second.email, code: firstCode })
    expect(res.status).toBe(400)
    expect(await Clinic.countDocuments()).toBe(0)
  })

  it('refuses to create a second account if the email was taken meanwhile', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    const code = codeFromLastEmail(spy)
    await registerClinicAgent(app, { email: form.email }) // email off: created at once

    const res = await request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code })
    expect(res.status).toBe(409)
    expect(await User.countDocuments({ email: form.email })).toBe(1)
  })
})

describe('asking for a new code', () => {
  it('waits a minute, then sends a code that replaces the old one', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    const oldCode = codeFromLastEmail(spy)
    const resend = () => request(app).post('/api/v1/auth/register-clinic/resend').send({ email: form.email })

    const tooSoon = await resend()
    expect(tooSoon.status).toBe(429)
    expect(spy).toHaveBeenCalledTimes(1)

    await backdateCode(form.email)
    const resent = await resend()
    expect(resent.status).toBe(200)
    expect(spy).toHaveBeenCalledTimes(2)
    const newCode = codeFromLastEmail(spy)

    const verify = (c) => request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: c })
    if (newCode !== oldCode) expect((await verify(oldCode)).status).toBe(400)
    expect((await verify(newCode)).status).toBe(201)
  })

  it('resets the wrong-guess count', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    const code = codeFromLastEmail(spy)
    const verify = (c) => request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: c })
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) await verify(wrongCode(code))

    await backdateCode(form.email)
    await request(app).post('/api/v1/auth/register-clinic/resend').send({ email: form.email })
    expect((await verify(codeFromLastEmail(spy))).status).toBe(201)
  })

  it('works after the first code expired, while the signup is still kept', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    await PendingSignup.updateOne(
      { email: form.email },
      { $set: { codeExpiresAt: new Date(Date.now() - 1000), codeSentAt: new Date(Date.now() - 20 * 60 * 1000) } },
    )

    expect((await request(app).post('/api/v1/auth/register-clinic/resend').send({ email: form.email })).status).toBe(200)
    const res = await request(app).post('/api/v1/auth/register-clinic/verify').send({ email: form.email, code: codeFromLastEmail(spy) })
    expect(res.status).toBe(201)
  })

  it('says to start again when there is no signup in progress', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const res = await request(app).post('/api/v1/auth/register-clinic/resend').send({ email: 'nobody@test.local' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('SIGNUP_EXPIRED')
    expect(spy).not.toHaveBeenCalled()
  })

  it("says so when Brevo fails, instead of pretending it sent", async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm()
    await request(app).post('/api/v1/auth/register-clinic').send(form)
    spy.mockRejectedValue(new Error('Email send failed: HTTP 500'))
    await backdateCode(form.email)

    const res = await request(app).post('/api/v1/auth/register-clinic/resend').send({ email: form.email })
    expect(res.status).toBe(502)
    expect(res.body.code).toBe('EMAIL_SEND_FAILED')
  })
})

describe('when the server cannot send email', () => {
  it('with email off (as shipped), the clinic is created at once and nothing is sent', async () => {
    const spy = jest.spyOn(emailClient, 'sendEmail')
    const agent = request.agent(app)
    const res = await agent.post('/api/v1/auth/register-clinic').send(signupForm())

    expect(res.status).toBe(201)
    expect(spy).not.toHaveBeenCalled()
    expect(await PendingSignup.countDocuments()).toBe(0)
    expect(res.body.data.clinic.legal.termsAcceptedAt).toBeDefined()
    expect(res.body.data.clinic.legal.termsVersion).toBe(CURRENT_TERMS_VERSION)
    expect(res.body.data.clinic.legal.termsAcceptedIp).toBeTruthy()
    expect((await agent.get('/api/v1/patients')).status).toBe(200)
    expect((await AuditLog.findOne({ action: 'CLINIC_REGISTERED' }).lean()).metadata).toEqual({
      emailVerified: false,
      termsVersion: CURRENT_TERMS_VERSION,
    })
  })

  it('with email on but Brevo not configured, the clinic is created at once', async () => {
    Object.assign(env.email, { enabled: true, brevoApiKey: '', fromAddress: '' })
    const spy = jest.spyOn(emailClient, 'sendEmail')
    const res = await request(app).post('/api/v1/auth/register-clinic').send(signupForm())

    expect(res.status).toBe(201)
    expect(spy).not.toHaveBeenCalled()
  })

  it('preserves isDoctor: true across the email-verified PendingSignup flow', async () => {
    turnEmailOn()
    const spy = mockSendOk()
    const form = signupForm({ isDoctor: true })

    const step1 = await request(app).post('/api/v1/auth/register-clinic').send(form)
    expect(step1.status).toBe(202)

    const pending = await PendingSignup.findOne({ email: form.email }).lean()
    expect(pending.isDoctor).toBe(true)

    const code = codeFromLastEmail(spy)
    const verifyAgent = request.agent(app)
    const step2 = await verifyAgent
      .post('/api/v1/auth/register-clinic/verify')
      .send({ email: form.email, code })

    expect(step2.status).toBe(201)
    expect(step2.body.data.user.role).toBe('owner')
    expect(step2.body.data.user.isDoctor).toBe(true)

    const practicing = await verifyAgent.get('/api/v1/users?practicing=true')
    expect(practicing.body.data.staff.map((u) => u._id)).toContain(step2.body.data.user._id)
  })
})
