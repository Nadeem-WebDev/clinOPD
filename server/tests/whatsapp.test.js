import crypto from 'node:crypto'
import { jest } from '@jest/globals'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { connectTestDB, clearTestDB, disconnectTestDB } from './testDb.js'
import { registerClinicAgent, createStaffAgent } from './helpers.js'
import { env } from '../src/config/env.js'
import { Clinic } from '../src/models/Clinic.js'
import { Patient } from '../src/models/Patient.js'
import { WhatsappMessage } from '../src/models/WhatsappMessage.js'
import { WhatsappCampaign } from '../src/models/WhatsappCampaign.js'
import { User } from '../src/models/User.js'
import { whatsappClient } from '../src/services/whatsappClient.js'
import {
  sendTemplateMessage,
  flushWhatsappSends,
  buildPublicQueueUrl,
  clinicContact,
} from '../src/services/whatsapp.service.js'
import { isStopKeyword } from '../src/services/whatsappWebhook.service.js'
import { getSegmentPatients } from '../src/services/whatsappSegment.service.js'
import {
  sendCampaign,
  updateCampaign,
  deleteCampaign,
  previewCampaign,
} from '../src/services/whatsappCampaign.service.js'

const app = createApp()

// env is a plain exported object and ES modules are singletons, so tests
// flip these the same way documents.test.js stubs cloudinaryClient - there
// is no other way to exercise the enabled path without real credentials.
const originalWhatsappEnv = { ...env.whatsapp }

beforeAll(async () => {
  await connectTestDB()
})

beforeEach(() => {
  Object.assign(env.whatsapp, originalWhatsappEnv)
})

afterEach(async () => {
  await clearTestDB()
  jest.restoreAllMocks()
  Object.assign(env.whatsapp, originalWhatsappEnv)
})

afterAll(async () => {
  await disconnectTestDB()
})

function mockSendOk(messageId = 'wamid.TEST123') {
  return jest
    .spyOn(whatsappClient, 'sendTemplate')
    .mockResolvedValue({ messages: [{ id: messageId }] })
}

function mockSendFailure(message = 'socket hang up') {
  return jest.spyOn(whatsappClient, 'sendTemplate').mockRejectedValue(new Error(message))
}

// Silences the service's intentional console output so a passing run isn't
// buried in expected warnings.
function muteLogs() {
  jest.spyOn(console, 'info').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
}

async function setupClinic({ whatsappEnabled = true, whatsappCrm = true } = {}) {
  const { agent: adminAgent, clinic } = await registerClinicAgent(app, {
    clinicName: 'Sharma Clinic',
  })
  const { agent: doctorAgent, email: doctorEmail } = await createStaffAgent(
    app,
    adminAgent,
    'doctor',
    { name: 'Anita Rao' },
  )
  const staffRes = await adminAgent.get('/api/v1/users')
  const doctor = staffRes.body.data.staff.find((u) => u.email === doctorEmail)

  await Clinic.updateOne(
    { _id: clinic._id },
    { $set: { whatsappEnabled, 'features.whatsappCrm': whatsappCrm } },
  )

  const patientRes = await adminAgent.post('/api/v1/patients').send({
    fullName: 'Priya Sharma',
    age: 31,
    gender: 'female',
    phone: '9876543210',
  })

  return { adminAgent, doctorAgent, clinic, doctor, patient: patientRes.body.data.patient }
}

function bookingPayload(doctor, patient) {
  const scheduledAt = new Date()
  scheduledAt.setUTCHours(10, 0, 0, 0)
  return { doctorId: doctor._id, patientId: patient._id, scheduledAt: scheduledAt.toISOString() }
}

describe('the WHATSAPP_ENABLED kill switch', () => {
  it('makes zero outbound network calls when off, and still logs the decision', async () => {
    muteLogs()
    env.whatsapp.enabled = false
    const { clinic, patient } = await setupClinic({ whatsappEnabled: true })

    // The strongest form of the assertion: nothing reaches fetch at all,
    // not merely nothing reaching our own client wrapper.
    const fetchSpy = jest.spyOn(globalThis, 'fetch')
    const clientSpy = jest.spyOn(whatsappClient, 'sendTemplate')

    await sendTemplateMessage({
      clinicId: clinic._id,
      patientId: patient._id,
      templateName: 'appointment_confirmation',
    })

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(clientSpy).not.toHaveBeenCalled()

    const rows = await WhatsappMessage.find({})
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('QUEUED')
    expect(rows[0].errorMessage).toMatch(/disabled platform-wide/)
  })

  it('is off by default, from the environment as shipped', () => {
    // .env.example ships WHATSAPP_ENABLED=false, and anything other than
    // the exact string 'true' must read as off.
    expect(originalWhatsappEnv.enabled).toBe(false)
  })
})

describe('sendTemplateMessage', () => {
  it('sends and records the provider message id on success', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { clinic, patient } = await setupClinic({ whatsappEnabled: true })
    const spy = mockSendOk('wamid.ABC')

    const row = await sendTemplateMessage({
      clinicId: clinic._id,
      patientId: patient._id,
      templateName: 'appointment_confirmation',
      relatedResourceType: 'Appointment',
    })

    expect(spy).toHaveBeenCalledTimes(1)
    // The stored national number is normalised to E.164 before it is sent.
    expect(spy.mock.calls[0][0].toPhone).toBe('919876543210')
    expect(row.status).toBe('SENT')
    expect(row.providerMessageId).toBe('wamid.ABC')
    expect(row.sentAt).toBeTruthy()
  })

  it('never throws when the Graph API fails, and records FAILED', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { clinic, patient } = await setupClinic({ whatsappEnabled: true })
    mockSendFailure('socket hang up')

    await expect(
      sendTemplateMessage({
        clinicId: clinic._id,
        patientId: patient._id,
        templateName: 'appointment_confirmation',
      }),
    ).resolves.toBeTruthy()

    const rows = await WhatsappMessage.find({})
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('FAILED')
    expect(rows[0].errorMessage).toContain('socket hang up')
  })

  it('skips, without sending, when the clinic has WhatsApp off', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { clinic, patient } = await setupClinic({ whatsappEnabled: false })
    const spy = jest.spyOn(whatsappClient, 'sendTemplate')

    await sendTemplateMessage({
      clinicId: clinic._id,
      patientId: patient._id,
      templateName: 'appointment_confirmation',
    })

    expect(spy).not.toHaveBeenCalled()
    const rows = await WhatsappMessage.find({})
    expect(rows[0].status).toBe('QUEUED')
    expect(rows[0].errorMessage).toMatch(/disabled for this clinic/)
  })

  it('skips, without sending, when the patient has opted out', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { clinic, patient } = await setupClinic({ whatsappEnabled: true })
    await Patient.updateOne({ _id: patient._id }, { $set: { whatsappOptIn: false } })
    const spy = jest.spyOn(whatsappClient, 'sendTemplate')

    await sendTemplateMessage({
      clinicId: clinic._id,
      patientId: patient._id,
      templateName: 'appointment_confirmation',
    })

    expect(spy).not.toHaveBeenCalled()
    const rows = await WhatsappMessage.find({})
    expect(rows[0].status).toBe('QUEUED')
    expect(rows[0].errorMessage).toMatch(/opted out/)
  })

  it('records a row in every branch, so a non-send is always explainable', async () => {
    muteLogs()
    const { clinic, patient } = await setupClinic({ whatsappEnabled: true })

    env.whatsapp.enabled = false
    await sendTemplateMessage({ clinicId: clinic._id, patientId: patient._id, templateName: 't' })

    env.whatsapp.enabled = true
    await Clinic.updateOne({ _id: clinic._id }, { $set: { whatsappEnabled: false } })
    await sendTemplateMessage({ clinicId: clinic._id, patientId: patient._id, templateName: 't' })

    await Clinic.updateOne({ _id: clinic._id }, { $set: { whatsappEnabled: true } })
    await Patient.updateOne({ _id: patient._id }, { $set: { whatsappOptIn: false } })
    await sendTemplateMessage({ clinicId: clinic._id, patientId: patient._id, templateName: 't' })

    await Patient.updateOne({ _id: patient._id }, { $set: { whatsappOptIn: true } })
    mockSendFailure()
    await sendTemplateMessage({ clinicId: clinic._id, patientId: patient._id, templateName: 't' })

    expect(await WhatsappMessage.countDocuments({})).toBe(4)
  })

  it('builds the public queue link from the clinic slug', async () => {
    const { clinic } = await setupClinic()
    expect(buildPublicQueueUrl(clinic.slug)).toMatch(/\/q\/sharma-clinic$/)
  })
})

describe('trigger points never fail the primary action', () => {
  it('books the appointment even when the WhatsApp send blows up', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { adminAgent, doctor, patient } = await setupClinic({ whatsappEnabled: true })
    mockSendFailure('Meta is on fire')

    const res = await adminAgent.post('/api/v1/appointments').send(bookingPayload(doctor, patient))

    expect(res.status).toBe(201)
    expect(res.body.data.appointment.tokenNumber).toBe(1)

    await flushWhatsappSends()
    const rows = await WhatsappMessage.find({ relatedResourceType: 'Appointment' })
    expect(rows[0].status).toBe('FAILED')
  })

  it('finalizes the prescription even when the WhatsApp send blows up', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { doctorAgent, doctor, patient } = await setupClinic({ whatsappEnabled: true })
    mockSendFailure()

    const consultationRes = await doctorAgent.post('/api/v1/consultations').send({
      patientId: patient._id,
      doctorId: doctor._id,
      diagnosis: 'Common cold',
    })
    const prescriptionRes = await doctorAgent.post('/api/v1/prescriptions').send({
      doctorId: doctor._id,
      patientId: patient._id,
      consultationId: consultationRes.body.data.consultation._id,
      medicines: [{ name: 'Amoxicillin', dosage: '500mg', frequency: '1-0-1', duration: '5 days' }],
    })

    const res = await doctorAgent.post(
      `/api/v1/prescriptions/${prescriptionRes.body.data.prescription._id}/finalize`,
    )

    expect(res.status).toBe(200)
    expect(res.body.data.prescription.finalized).toBe(true)

    await flushWhatsappSends()
    const rows = await WhatsappMessage.find({ relatedResourceType: 'Prescription' })
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('FAILED')
  })

  it('records the payment even when the WhatsApp send blows up', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { adminAgent, patient } = await setupClinic({ whatsappEnabled: true })
    mockSendFailure()

    const invoiceRes = await adminAgent.post('/api/v1/invoices').send({
      patientId: patient._id,
      items: [{ description: 'Consultation', quantity: 1, unitPrice: 500 }],
    })
    const invoiceId = invoiceRes.body.data.invoice._id

    const res = await adminAgent
      .post(`/api/v1/invoices/${invoiceId}/payments`)
      .send({ amount: 500, method: 'CASH' })

    expect(res.status).toBe(201)
    expect(res.body.data.invoice.paymentStatus).toBe('PAID')

    await flushWhatsappSends()
    const rows = await WhatsappMessage.find({ relatedResourceType: 'Invoice' })
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('FAILED')
  })

  it('messages the patient on arrival and on being called, but not on skip', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { adminAgent, doctorAgent, doctor, patient } = await setupClinic({ whatsappEnabled: true })
    mockSendOk()

    const apptRes = await adminAgent.post('/api/v1/appointments').send(bookingPayload(doctor, patient))
    const apptId = apptRes.body.data.appointment._id
    await flushWhatsappSends()

    await adminAgent.post(`/api/v1/appointments/${apptId}/arrive`)
    await flushWhatsappSends()
    await doctorAgent.post(`/api/v1/appointments/${apptId}/skip`)
    await flushWhatsappSends()

    // One confirmation + one arrival update. The skip adds nothing: the
    // rest of the waiting room is not messaged when the queue shuffles.
    expect(await WhatsappMessage.countDocuments({})).toBe(2)

    await doctorAgent.post(`/api/v1/appointments/${apptId}/call`)
    await flushWhatsappSends()
    expect(await WhatsappMessage.countDocuments({})).toBe(3)
  })

  it('names the clinic and gives its own phone in every message', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { adminAgent, clinic, doctor, patient } = await setupClinic({ whatsappEnabled: true })
    await Clinic.updateOne({ _id: clinic._id }, { $set: { phone: '+91 98220 12345' } })
    const spy = mockSendOk()
    const sentVariables = (call) => call[0].components[0].parameters.map((p) => p.text)

    const apptRes = await adminAgent.post('/api/v1/appointments').send(bookingPayload(doctor, patient))
    await flushWhatsappSends()
    await adminAgent.post(`/api/v1/appointments/${apptRes.body.data.appointment._id}/arrive`)
    await flushWhatsappSends()

    const [booked, queued] = spy.mock.calls.map(sentVariables)
    // {{1}} patient, {{2}} clinic, {{3}} date, {{4}} time, {{5}} token, {{6}} contact
    expect(booked).toHaveLength(6)
    expect(booked[0]).toBe('Priya Sharma')
    expect(booked[1]).toBe('Sharma Clinic')
    expect(booked[5]).toBe('+91 98220 12345')
    // {{1}} patient, {{2}} clinic, {{3}} token, {{4}} queue link, {{5}} contact
    expect(queued).toHaveLength(5)
    expect(queued[1]).toBe('Sharma Clinic')
    expect(queued[3]).toMatch(/\/q\//)
    expect(queued[4]).toBe('+91 98220 12345')
  })

  it('never sends a blank contact: falls back to the clinic email, then the front desk', () => {
    expect(clinicContact({ phone: '+91 98220 12345', email: 'a@b.in' })).toBe('+91 98220 12345')
    expect(clinicContact({ phone: '', email: 'care@clinic.in' })).toBe('care@clinic.in')
    expect(clinicContact({})).toBe("the clinic's front desk")
  })

  it('sends nothing at all on the same flows when the kill switch is off', async () => {
    muteLogs()
    env.whatsapp.enabled = false
    const { adminAgent, doctor, patient } = await setupClinic({ whatsappEnabled: true })
    const fetchSpy = jest.spyOn(globalThis, 'fetch')

    await adminAgent.post('/api/v1/appointments').send(bookingPayload(doctor, patient))
    await flushWhatsappSends()

    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('WhatsApp CRM campaign safety', () => {
  it('keeps segment results scoped to the authenticated clinic', async () => {
    const first = await setupClinic({ whatsappEnabled: true })
    const second = await registerClinicAgent(app, { clinicName: 'Second Clinic' })
    await second.agent.post('/api/v1/patients').send({
      fullName: 'Other Clinic Patient',
      age: 40,
      gender: 'male',
      phone: '9123456780',
    })

    const patients = await getSegmentPatients(first.clinic._id, { type: 'ALL_ACTIVE' })

    expect(patients.map((patient) => patient.fullName)).toEqual(['Priya Sharma'])
  })

  it('rejects unsupported custom segments', async () => {
    const { clinic } = await setupClinic({ whatsappEnabled: true })
    const owner = await User.findOne({ clinicId: clinic._id, role: 'owner' })

    await expect(
      WhatsappCampaign.create({
        clinicId: clinic._id,
        name: 'Custom',
        segment: { type: 'CUSTOM' },
        templateName: 'test_template',
        createdBy: owner._id,
      }),
    ).rejects.toBeTruthy()
  })

  it('allows a campaign to be sent only once and records final Meta outcomes', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    env.whatsapp.accessToken = 'test-token'
    env.whatsapp.phoneNumberId = 'test-phone-id'
    const { clinic } = await setupClinic({ whatsappEnabled: true })
    mockSendOk('wamid.CAMPAIGN')

    const owner = await User.findOne({ clinicId: clinic._id, role: 'owner' })
    const campaign = await WhatsappCampaign.create({
      clinicId: clinic._id,
      name: 'One-time campaign',
      segment: { type: 'ALL_ACTIVE' },
      templateName: 'campaign_template',
      languageCode: 'en',
      createdBy: owner._id,
    })

    const sent = await sendCampaign(clinic._id, campaign._id)
    await expect(sendCampaign(clinic._id, campaign._id)).rejects.toMatchObject({
      statusCode: 400,
    })

    expect(sent.status).toBe('SENT')
    expect(sent.sentCount).toBe(1)
    expect(sent.failedCount).toBe(0)
    expect(await WhatsappMessage.countDocuments({ relatedResourceId: campaign._id })).toBe(1)
  })

  it('allows editing and deleting completed campaigns but protects campaigns that are sending', async () => {
    const { clinic } = await setupClinic({ whatsappEnabled: true })
    const owner = await User.findOne({ clinicId: clinic._id, role: 'owner' })
    const completed = await WhatsappCampaign.create({
      clinicId: clinic._id,
      name: 'Completed campaign',
      segment: { type: 'ALL_ACTIVE' },
      templateName: 'campaign_template',
      status: 'SENT',
      sentCount: 2,
      totalRecipients: 3,
      createdBy: owner._id,
    })

    const updated = await updateCampaign(clinic._id, completed._id, { name: 'Renamed campaign' })
    expect(updated.name).toBe('Renamed campaign')
    expect(updated.sentCount).toBe(2)
    expect(updated.totalRecipients).toBe(3)
    expect(await deleteCampaign(clinic._id, completed._id)).toBe(true)

    const sending = await WhatsappCampaign.create({
      clinicId: clinic._id,
      name: 'Sending campaign',
      segment: { type: 'ALL_ACTIVE' },
      templateName: 'campaign_template',
      status: 'SENDING',
      createdBy: owner._id,
    })

    await expect(updateCampaign(clinic._id, sending._id, { name: 'Changed' })).rejects.toMatchObject({
      statusCode: 400,
    })
    expect(await deleteCampaign(clinic._id, sending._id)).toBe(false)
  })

  it('allows retrying a failed campaign', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    env.whatsapp.accessToken = 'test-token'
    env.whatsapp.phoneNumberId = 'test-phone-id'
    const { clinic } = await setupClinic({ whatsappEnabled: true })
    const owner = await User.findOne({ clinicId: clinic._id, role: 'owner' })
    const campaign = await WhatsappCampaign.create({
      clinicId: clinic._id,
      name: 'Retry campaign',
      segment: { type: 'ALL_ACTIVE' },
      templateName: 'campaign_template',
      createdBy: owner._id,
    })
    jest.spyOn(whatsappClient, 'sendTemplate')
      .mockRejectedValueOnce(new Error('temporary provider failure'))
      .mockResolvedValueOnce({ messages: [{ id: 'wamid.RETRY' }] })

    const firstAttempt = await sendCampaign(clinic._id, campaign._id)
    const retry = await sendCampaign(clinic._id, campaign._id)

    expect(firstAttempt.status).toBe('FAILED')
    expect(retry.status).toBe('SENT')
    expect(retry.sentCount).toBe(1)
  })

  it('reverts status back to DRAFT if preflight fails instead of getting stuck in SENDING', async () => {
    env.whatsapp.enabled = false
    const { clinic } = await setupClinic({ whatsappEnabled: true })
    const owner = await User.findOne({ clinicId: clinic._id, role: 'owner' })
    const campaign = await WhatsappCampaign.create({
      clinicId: clinic._id,
      name: 'Preflight revert',
      segment: { type: 'ALL_ACTIVE' },
      templateName: 'campaign_template',
      createdBy: owner._id,
    })

    await expect(sendCampaign(clinic._id, campaign._id)).rejects.toMatchObject({ statusCode: 403 })
    const reloaded = await WhatsappCampaign.findById(campaign._id)
    expect(reloaded.status).toBe('DRAFT')
    expect(reloaded.sentAt).toBeUndefined()
  })

  it('returns preview items with wa.me link when Meta credentials are unset', async () => {
    env.whatsapp.accessToken = ''
    env.whatsapp.phoneNumberId = ''
    const { clinic } = await setupClinic({ whatsappEnabled: true })
    const owner = await User.findOne({ clinicId: clinic._id, role: 'owner' })
    const campaign = await WhatsappCampaign.create({
      clinicId: clinic._id,
      name: 'Fallback preview',
      segment: { type: 'ALL_ACTIVE' },
      templateName: 'campaign_template',
      fallbackMessage: 'Hello {{patientName}} from {{clinicName}}',
      createdBy: owner._id,
    })

    const res = await previewCampaign(clinic._id, campaign._id, 10)
    expect(res.totalEstimated).toBe(1)
    expect(res.preview).toHaveLength(1)
    expect(res.preview[0].waMeUrl).toContain('https://wa.me/9876543210?text=')
  })
})

describe('GET /api/v1/whatsapp/crm/messages', () => {
  it('lists clinic-scoped message logs and extracts wa.me URLs', async () => {
    const { adminAgent, clinic, patient } = await setupClinic({ whatsappEnabled: true })
    await WhatsappMessage.create({
      clinicId: clinic._id,
      patientId: patient._id,
      toPhone: '9876543210',
      templateName: 'promo_msg',
      relatedResourceType: 'WhatsappCampaign',
      status: 'QUEUED',
      errorMessage: 'wa.me link generated (Meta API not configured): https://wa.me/919876543210?text=Hi',
    })

    const res = await adminAgent.get('/api/v1/whatsapp/crm/messages')
    expect(res.status).toBe(200)
    expect(res.body.data.items).toHaveLength(1)
    expect(res.body.data.items[0].patient.fullName).toBe('Priya Sharma')
    expect(res.body.data.items[0].waMeUrl).toBe('https://wa.me/919876543210?text=Hi')
  })
})

describe('Simplified CRM campaign & rule creation', () => {
  it('allows creating a campaign or rule with only a wa.me message (defaulting templateName)', async () => {
    const { adminAgent } = await setupClinic({ whatsappEnabled: true })

    const campRes = await adminAgent.post('/api/v1/whatsapp/crm/campaigns').send({
      name: 'Simple Check-in',
      segment: { type: 'ALL_ACTIVE' },
      fallbackMessage: 'Hi {{patientName}}, visit {{clinicName}}.',
    })
    expect(campRes.status).toBe(201)
    expect(campRes.body.data.campaign.templateName).toBe('custom_message')

    const ruleRes = await adminAgent.post('/api/v1/whatsapp/crm/automation-rules').send({
      name: 'Simple Birthday',
      type: 'BIRTHDAY_WISH',
      status: 'ACTIVE',
      fallbackMessage: 'Happy birthday {{patientName}}!',
    })
    expect(ruleRes.status).toBe(201)
    expect(ruleRes.body.data.rule.templateName).toBe('custom_message')
  })

  it('rejects a campaign or rule that has neither a message nor a templateName', async () => {
    const { adminAgent } = await setupClinic({ whatsappEnabled: true })

    const campRes = await adminAgent.post('/api/v1/whatsapp/crm/campaigns').send({
      name: 'Empty',
      segment: { type: 'ALL_ACTIVE' },
    })
    expect(campRes.status).toBe(400)

    const ruleRes = await adminAgent.post('/api/v1/whatsapp/crm/automation-rules').send({
      name: 'Empty Rule',
      type: 'BIRTHDAY_WISH',
    })
    expect(ruleRes.status).toBe(400)
  })
})

describe('stop keywords', () => {
  it.each(['STOP', 'stop', ' Stop ', 'unsubscribe', 'BAND', 'बंद', 'थांबा'])(
    'treats %p as an opt-out',
    (text) => {
      expect(isStopKeyword(text)).toBe(true)
    },
  )

  it.each(['please stop the reminders', 'stopwatch', 'hello', ''])(
    'does not treat %p as an opt-out',
    (text) => {
      expect(isStopKeyword(text)).toBe(false)
    },
  )
})

describe('GET /api/v1/whatsapp/webhook (Meta handshake)', () => {
  it('echoes the challenge when the verify token matches', async () => {
    env.whatsapp.webhookVerifyToken = 'correct-horse'

    const res = await request(app).get('/api/v1/whatsapp/webhook').query({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'correct-horse',
      'hub.challenge': '1234567890',
    })

    expect(res.status).toBe(200)
    expect(res.text).toBe('1234567890')
  })

  it('refuses a wrong token without explaining why', async () => {
    env.whatsapp.webhookVerifyToken = 'correct-horse'

    const res = await request(app).get('/api/v1/whatsapp/webhook').query({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'wrong',
      'hub.challenge': '1234567890',
    })

    expect(res.status).toBe(403)
    expect(res.text).not.toContain('correct-horse')
  })
})

describe('POST /api/v1/whatsapp/webhook', () => {
  function statusPayload(providerMessageId, status) {
    return {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '123',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                statuses: [
                  { id: providerMessageId, status, timestamp: '1700000000', recipient_id: '919876543210' },
                ],
              },
            },
          ],
        },
      ],
    }
  }

  function inboundPayload(from, body) {
    return {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '123',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                messages: [
                  { from, id: 'wamid.IN1', timestamp: '1700000000', type: 'text', text: { body } },
                ],
              },
            },
          ],
        },
      ],
    }
  }

  it('advances a message to DELIVERED on a delivery receipt', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { clinic, patient } = await setupClinic({ whatsappEnabled: true })
    mockSendOk('wamid.DELIVER_ME')
    await sendTemplateMessage({
      clinicId: clinic._id,
      patientId: patient._id,
      templateName: 'appointment_confirmation',
    })

    const res = await request(app)
      .post('/api/v1/whatsapp/webhook')
      .send(statusPayload('wamid.DELIVER_ME', 'delivered'))

    expect(res.status).toBe(200)
    const row = await WhatsappMessage.findOne({ providerMessageId: 'wamid.DELIVER_ME' })
    expect(row.status).toBe('DELIVERED')
  })

  it('opts the patient out when they reply STOP', async () => {
    muteLogs()
    const { patient } = await setupClinic({ whatsappEnabled: true })

    // Meta reports the sender in E.164; the patient is stored with a bare
    // 10-digit national number.
    const res = await request(app)
      .post('/api/v1/whatsapp/webhook')
      .send(inboundPayload('919876543210', 'STOP'))

    expect(res.status).toBe(200)
    const updated = await Patient.findById(patient._id)
    expect(updated.whatsappOptIn).toBe(false)
    expect(updated.whatsappOptOutAt).toBeTruthy()
  })

  it('leaves an ordinary reply alone', async () => {
    muteLogs()
    const { patient } = await setupClinic({ whatsappEnabled: true })

    await request(app)
      .post('/api/v1/whatsapp/webhook')
      .send(inboundPayload('919876543210', 'thanks doctor'))

    const updated = await Patient.findById(patient._id)
    expect(updated.whatsappOptIn).toBe(true)
  })

  it('stops messaging a patient once they have opted out', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    const { adminAgent, doctor, patient } = await setupClinic({ whatsappEnabled: true })
    const spy = mockSendOk()

    await request(app).post('/api/v1/whatsapp/webhook').send(inboundPayload('919876543210', 'STOP'))
    await adminAgent.post('/api/v1/appointments').send(bookingPayload(doctor, patient))
    await flushWhatsappSends()

    expect(spy).not.toHaveBeenCalled()
    const rows = await WhatsappMessage.find({})
    expect(rows[0].errorMessage).toMatch(/opted out/)
  })

  it('rejects a payload whose signature does not match', async () => {
    muteLogs()
    env.whatsapp.appSecret = 'super-secret'

    const res = await request(app)
      .post('/api/v1/whatsapp/webhook')
      .set('X-Hub-Signature-256', 'sha256=deadbeef')
      .send(statusPayload('wamid.X', 'delivered'))

    expect(res.status).toBe(403)
  })

  it('accepts a payload signed with the app secret', async () => {
    muteLogs()
    env.whatsapp.enabled = true
    env.whatsapp.appSecret = 'super-secret'
    const { clinic, patient } = await setupClinic({ whatsappEnabled: true })
    mockSendOk('wamid.SIGNED')
    await sendTemplateMessage({
      clinicId: clinic._id,
      patientId: patient._id,
      templateName: 'appointment_confirmation',
    })

    const payload = statusPayload('wamid.SIGNED', 'read')
    const raw = JSON.stringify(payload)
    const signature = `sha256=${crypto.createHmac('sha256', 'super-secret').update(raw).digest('hex')}`

    const res = await request(app)
      .post('/api/v1/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', signature)
      .send(raw)

    expect(res.status).toBe(200)
    const row = await WhatsappMessage.findOne({ providerMessageId: 'wamid.SIGNED' })
    expect(row.status).toBe('READ')
  })
})
