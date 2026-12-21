import { jest } from '@jest/globals'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { connectTestDB, clearTestDB, disconnectTestDB } from './testDb.js'
import { registerClinicAgent, createStaffAgent } from './helpers.js'
import { env } from '../src/config/env.js'
import { Clinic } from '../src/models/Clinic.js'
import { User } from '../src/models/User.js'
import { PasswordReset } from '../src/models/PasswordReset.js'
import { AuditLog } from '../src/models/AuditLog.js'
import { emailClient } from '../src/services/emailClient.js'
import { RESET_MAX_ATTEMPTS } from '../src/services/passwordReset.service.js'

const app = createApp()
const originalEmailEnv = { ...env.email }

function turnEmailOn() {
  Object.assign(env.email, {
    enabled: true,
    brevoApiKey: 'xkeysib-test',
    fromAddress: 'noreply@clinopd.test',
    fromName: 'clinOPD',
  })
}

function mockSendOk() {
  return jest.spyOn(emailClient, 'sendEmail').mockResolvedValue({ messageId: '<reset@brevo>' })
}

function codeFromLastEmail(spy) {
  return spy.mock.calls.at(-1)[0].text.match(/\b(\d{6})\b/)[1]
}

function wrongCode(code) {
  return code === '000000' ? '111111' : '000000'
}

async function backdateReset(email) {
  await PasswordReset.updateOne({ email }, { $set: { codeSentAt: new Date(Date.now() - 61 * 1000) } })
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

describe('POST /api/v1/auth/forgot-password', () => {
  it('returns 503 EMAIL_NOT_CONFIGURED when email is disabled', async () => {
    const spy = jest.spyOn(emailClient, 'sendEmail')
    const res = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'doc@clinic.test' })

    expect(res.status).toBe(503)
    expect(res.body.code).toBe('EMAIL_NOT_CONFIGURED')
    expect(spy).not.toHaveBeenCalled()
  })

  it('emails a 6-digit code and stores only its HMAC hash with a TTL index', async () => {
    const { email } = await registerClinicAgent(app)
    turnEmailOn()
    const spy = mockSendOk()

    const res = await request(app).post('/api/v1/auth/forgot-password').send({ email })

    expect(res.status).toBe(200)
    expect(res.body.data).toMatchObject({ email, codeExpiresInMinutes: 15, resendCooldownSeconds: 60 })
    expect(spy).toHaveBeenCalledTimes(1)
    const sent = spy.mock.calls[0][0]
    expect(sent.to.email).toBe(email)
    expect(sent.sender).toEqual({ name: 'clinOPD', email: 'noreply@clinopd.test' })
    expect(sent.subject).toMatch(/^\d{6} is your clinOPD password reset code$/)

    const row = await PasswordReset.findOne({ email }).select('+codeHash').lean()
    expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(row)).not.toContain(codeFromLastEmail(spy))
    await PasswordReset.syncIndexes()
    const ttl = (await PasswordReset.collection.indexes()).find((i) => i.key.deleteAt === 1)
    expect(ttl.expireAfterSeconds).toBe(0)
  })

  it('does not leak whether an email exists, is disabled, or belongs to a suspended clinic', async () => {
    const { agent: ownerAgent, clinic } = await registerClinicAgent(app)
    const { email: disabledEmail } = await createStaffAgent(app, ownerAgent, 'receptionist')
    await User.updateOne({ email: disabledEmail }, { $set: { active: false } })

    const { email: suspendedOwnerEmail, clinic: suspendedClinic } = await registerClinicAgent(app)
    await Clinic.updateOne({ _id: suspendedClinic._id }, { $set: { active: false } })

    turnEmailOn()
    const spy = mockSendOk()

    for (const addr of ['nobody@clinic.test', disabledEmail, suspendedOwnerEmail]) {
      const res = await request(app).post('/api/v1/auth/forgot-password').send({ email: addr })
      expect(res.status).toBe(200)
      expect(res.body.data.email).toBe(addr)
    }

    expect(spy).not.toHaveBeenCalled()
    expect(await PasswordReset.countDocuments()).toBe(0)
    expect(clinic._id).toBeDefined()
  })

  it('enforces the resend cooldown and replaces the old code once it expires', async () => {
    const { email } = await registerClinicAgent(app)
    turnEmailOn()
    const spy = mockSendOk()

    await request(app).post('/api/v1/auth/forgot-password').send({ email })
    const firstCode = codeFromLastEmail(spy)

    const tooSoon = await request(app).post('/api/v1/auth/forgot-password').send({ email })
    expect(tooSoon.status).toBe(429)
    expect(tooSoon.body.code).toBe('RESEND_TOO_SOON')
    expect(tooSoon.body.details.retryAfterSeconds).toBeGreaterThan(0)

    await backdateReset(email)
    const resent = await request(app).post('/api/v1/auth/forgot-password').send({ email })
    expect(resent.status).toBe(200)
    expect(spy).toHaveBeenCalledTimes(2)
    const secondCode = codeFromLastEmail(spy)

    if (secondCode !== firstCode) {
      const stale = await request(app)
        .post('/api/v1/auth/reset-password')
        .send({ email, code: firstCode, newPassword: 'brandnewpassword1' })
      expect(stale.status).toBe(400)
    }

    const ok = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ email, code: secondCode, newPassword: 'brandnewpassword1' })
    expect(ok.status).toBe(200)
  })

  it('removes the reset row if Brevo fails to send', async () => {
    const { email } = await registerClinicAgent(app)
    turnEmailOn()
    jest.spyOn(emailClient, 'sendEmail').mockRejectedValue(new Error('Brevo down'))

    const res = await request(app).post('/api/v1/auth/forgot-password').send({ email })
    expect(res.status).toBe(502)
    expect(res.body.code).toBe('EMAIL_SEND_FAILED')
    expect(await PasswordReset.countDocuments()).toBe(0)
  })
})

describe('POST /api/v1/auth/reset-password', () => {
  it('resets the password, signs out existing sessions via sessionVersion, writes an audit log, and cannot reuse the code', async () => {
    const { agent: ownerAgent, email } = await registerClinicAgent(app)
    // Confirm existing session works before reset
    expect((await ownerAgent.get('/api/v1/auth/me')).status).toBe(200)

    turnEmailOn()
    const spy = mockSendOk()
    await request(app).post('/api/v1/auth/forgot-password').send({ email })
    const code = codeFromLastEmail(spy)

    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({
        email: email.toUpperCase(),
        code: ` ${code.slice(0, 3)} ${code.slice(3)} `,
        newPassword: 'resetpassword123',
      })

    expect(res.status).toBe(200)
    expect(await PasswordReset.countDocuments()).toBe(0)

    // Existing session on another device is immediately invalidated
    const oldSession = await ownerAgent.get('/api/v1/auth/me')
    expect(oldSession.status).toBe(401)
    expect(oldSession.body.code).toBe('PASSWORD_CHANGED')

    // Old password fails; new password works
    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'supersecret123' })
    expect(oldLogin.status).toBe(401)

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'resetpassword123' })
    expect(newLogin.status).toBe(200)

    // Code cannot be replayed
    const replay = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ email, code, newPassword: 'anotherpassword1' })
    expect(replay.status).toBe(400)
    expect(replay.body.code).toBe('INVALID_OR_EXPIRED_CODE')

    // Audit log written
    const audit = await AuditLog.findOne({ action: 'PASSWORD_RESET' }).lean()
    expect(audit).not.toBeNull()
    expect(audit.resourceType).toBe('User')
  })

  it('rejects bad code format without counting an attempt and locks after max wrong tries', async () => {
    const { email } = await registerClinicAgent(app)
    turnEmailOn()
    const spy = mockSendOk()
    await request(app).post('/api/v1/auth/forgot-password').send({ email })
    const code = codeFromLastEmail(spy)

    const malformed = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ email, code: '12ab56', newPassword: 'resetpassword123' })
    expect(malformed.status).toBe(400)
    expect(malformed.body.code).toBe('VALIDATION_ERROR')
    expect((await PasswordReset.findOne({ email })).attempts).toBe(0)

    const tryCode = (c) =>
      request(app)
        .post('/api/v1/auth/reset-password')
        .send({ email, code: c, newPassword: 'resetpassword123' })

    const first = await tryCode(wrongCode(code))
    expect(first.status).toBe(400)
    expect(first.body.code).toBe('INVALID_CODE')
    expect(first.body.message).toMatch(`${RESET_MAX_ATTEMPTS - 1} tries left`)

    for (let i = 1; i < RESET_MAX_ATTEMPTS; i += 1) {
      await tryCode(wrongCode(code))
    }

    const locked = await tryCode(code)
    expect(locked.status).toBe(400)
    expect(locked.body.code).toBe('TOO_MANY_ATTEMPTS')
  })

  it('rejects an expired code', async () => {
    const { email } = await registerClinicAgent(app)
    turnEmailOn()
    const spy = mockSendOk()
    await request(app).post('/api/v1/auth/forgot-password').send({ email })
    await PasswordReset.updateOne({ email }, { $set: { codeExpiresAt: new Date(Date.now() - 1000) } })

    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ email, code: codeFromLastEmail(spy), newPassword: 'resetpassword123' })

    expect(res.status).toBe(400)
    expect(res.body.code).toBe('CODE_EXPIRED')
  })
})
