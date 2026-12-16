import request from 'supertest'
import { createApp } from '../src/app.js'
import { Clinic } from '../src/models/Clinic.js'
import { Prescription } from '../src/models/Prescription.js'
import { createShareToken } from '../src/services/pdfShare.service.js'
import { connectTestDB, clearTestDB, disconnectTestDB } from './testDb.js'
import { registerClinicAgent, createStaffAgent } from './helpers.js'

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

async function setupRecords({ phone = '9876543210' } = {}) {
  const { agent: adminAgent, clinic } = await registerClinicAgent(app)
  const { agent: doctorAgent, email: doctorEmail } = await createStaffAgent(app, adminAgent, 'doctor')
  const { agent: receptionistAgent } = await createStaffAgent(app, adminAgent, 'receptionist')

  const doctor = (await adminAgent.get('/api/v1/users')).body.data.staff.find((u) => u.email === doctorEmail)
  const patientRes = await adminAgent.post('/api/v1/patients').send({
    fullName: 'Meera Joshi',
    age: 29,
    gender: 'female',
    phone,
  })
  const patient = patientRes.body.data.patient

  const consultRes = await doctorAgent.post('/api/v1/consultations').send({
    doctorId: doctor._id,
    patientId: patient._id,
    chiefComplaint: 'Seasonal allergy',
    diagnosis: 'Allergic rhinitis',
    treatmentPlan: 'Steam inhalation',
  })
  const consultation = consultRes.body.data.consultation

  const rxRes = await doctorAgent.post('/api/v1/prescriptions').send({
    doctorId: doctor._id,
    patientId: patient._id,
    consultationId: consultation._id,
    medicines: [{ name: 'Cetirizine 10mg', dosage: '1 tab', frequency: 'OD', duration: '5 days', quantity: '5' }],
  })
  const prescription = rxRes.body.data.prescription

  const invRes = await receptionistAgent.post('/api/v1/invoices').send({
    patientId: patient._id,
    doctorId: doctor._id,
    consultationId: consultation._id,
    items: [{ description: 'Consultation Fee', quantity: 1, unitPrice: 500 }],
  })
  const invoice = invRes.body.data.invoice

  return { clinic, adminAgent, doctorAgent, receptionistAgent, consultation, prescription, invoice }
}

describe('consultation PDF and WhatsApp share links', () => {
  it('streams a PDF for consultations and restricts receptionists', async () => {
    const { adminAgent, doctorAgent, receptionistAgent, consultation } = await setupRecords()

    const forbidden = await receptionistAgent.get(`/api/v1/consultations/${consultation._id}/pdf`)
    expect(forbidden.status).toBe(403)

    const res = await doctorAgent.get(`/api/v1/consultations/${consultation._id}/pdf`)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('application/pdf')
    expect(res.body.slice(0, 4).toString()).toBe('%PDF')

    const auditRes = await adminAgent.get('/api/v1/audit-logs')
    expect(auditRes.body.data.logs.map((l) => l.action)).toContain('CONSULTATION_PDF_VIEWED')
  })

  it('creates signed share links + wa.me URLs for consultation, prescription, and receipt, then serves PDFs without auth', async () => {
    const { adminAgent, doctorAgent, receptionistAgent, consultation, prescription, invoice } = await setupRecords()

    const consultShare = await doctorAgent.post(`/api/v1/consultations/${consultation._id}/share-link`)
    expect(consultShare.status).toBe(201)
    expect(consultShare.body.data.share.hasValidPhone).toBe(true)
    expect(consultShare.body.data.share.waMeUrl).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/)

    const rxShare = await doctorAgent.post(`/api/v1/prescriptions/${prescription._id}/share-link`)
    expect(rxShare.status).toBe(201)
    expect(rxShare.body.data.share.waMeUrl).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/)

    const invShare = await receptionistAgent.post(`/api/v1/invoices/${invoice._id}/share-link`)
    expect(invShare.status).toBe(201)
    expect(invShare.body.data.share.message).toContain(invoice.invoiceNumber)

    for (const share of [consultShare.body.data.share, rxShare.body.data.share, invShare.body.data.share]) {
      const token = new URL(share.url).searchParams.get('t')
      const pdfRes = await request(app).get('/api/v1/public/share/pdf').query({ t: token })
      expect(pdfRes.status).toBe(200)
      expect(pdfRes.headers['content-type']).toBe('application/pdf')
      expect(pdfRes.headers['cache-control']).toBe('private, no-store')
      expect(pdfRes.headers['x-robots-tag']).toBe('noindex, nofollow')
      expect(pdfRes.body.slice(0, 4).toString()).toBe('%PDF')
    }

    const auditRes = await adminAgent.get('/api/v1/audit-logs')
    const actions = auditRes.body.data.logs.map((l) => l.action)
    expect(actions).toEqual(
      expect.arrayContaining([
        'CONSULTATION_SHARE_LINK_CREATED',
        'PRESCRIPTION_SHARE_LINK_CREATED',
        'RECEIPT_SHARE_LINK_CREATED',
      ]),
    )
  })

  it('enforces RBAC and tenant boundaries on share-link creation', async () => {
    const { receptionistAgent, doctorAgent, consultation, prescription, invoice } = await setupRecords()
    const otherClinic = await registerClinicAgent(app)

    expect((await receptionistAgent.post(`/api/v1/consultations/${consultation._id}/share-link`)).status).toBe(403)
    expect((await receptionistAgent.post(`/api/v1/prescriptions/${prescription._id}/share-link`)).status).toBe(403)
    expect((await doctorAgent.post(`/api/v1/invoices/${invoice._id}/share-link`)).status).toBe(403)
    expect((await otherClinic.agent.post(`/api/v1/prescriptions/${prescription._id}/share-link`)).status).toBe(404)
  })

  it('rejects tampered, expired, or deactivated-clinic share tokens', async () => {
    const { clinic, doctorAgent, prescription } = await setupRecords()

    const shareRes = await doctorAgent.post(`/api/v1/prescriptions/${prescription._id}/share-link`)
    const validToken = new URL(shareRes.body.data.share.url).searchParams.get('t')
    const tamperedToken = `${validToken.slice(0, -1)}${validToken.endsWith('a') ? 'b' : 'a'}`

    expect((await request(app).get('/api/v1/public/share/pdf').query({ t: tamperedToken })).status).toBe(404)

    const expiredToken = createShareToken({
      kind: 'prescription',
      clinicId: clinic._id,
      id: prescription._id,
      ttlSeconds: -10,
    })
    expect((await request(app).get('/api/v1/public/share/pdf').query({ t: expiredToken })).status).toBe(404)

    await Clinic.updateOne({ _id: clinic._id }, { $set: { active: false } })
    expect((await request(app).get('/api/v1/public/share/pdf').query({ t: validToken })).status).toBe(404)
  })

  it('returns the generic invalid/expired 404 when the underlying document no longer exists', async () => {
    const { doctorAgent, prescription } = await setupRecords()

    const shareRes = await doctorAgent.post(`/api/v1/prescriptions/${prescription._id}/share-link`)
    const token = new URL(shareRes.body.data.share.url).searchParams.get('t')

    await Prescription.deleteOne({ _id: prescription._id })

    const res = await request(app).get('/api/v1/public/share/pdf').query({ t: token })
    expect(res.status).toBe(404)
    expect(res.body.message).toBe('This PDF link is invalid or has expired')
  })

  it('still produces a shareable PDF URL when the patient phone number is unusable for wa.me', async () => {
    const { doctorAgent, prescription } = await setupRecords({ phone: '1234567' })

    const res = await doctorAgent.post(`/api/v1/prescriptions/${prescription._id}/share-link`)
    expect(res.status).toBe(201)
    expect(res.body.data.share.hasValidPhone).toBe(false)
    expect(res.body.data.share.waMeUrl).toBeNull()
    expect(res.body.data.share.url).toContain('/api/v1/public/share/pdf?t=')
  })
})
