import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { env, publicAppUrl } from '../config/env.js'
import { Clinic } from '../models/Clinic.js'
import { Consultation } from '../models/Consultation.js'
import { Invoice } from '../models/Invoice.js'
import { Prescription } from '../models/Prescription.js'
import { User } from '../models/User.js'
import { ApiError } from '../utils/ApiError.js'
import { toE164 } from '../utils/phone.js'
import * as consultationService from './consultation.service.js'
import * as invoiceService from './invoice.service.js'
import * as prescriptionService from './prescription.service.js'
import { loadClinicLogoForPdf } from './pdf/clinicLogo.js'
import { streamConsultationPdf } from './pdf/consultationPdf.js'
import { streamPrescriptionPdf } from './pdf/prescriptionPdf.js'
import { streamReceiptPdf } from './pdf/receiptPdf.js'
import { buildWaMeUrl } from './waMeLink.service.js'

export const SHARE_KINDS = ['consultation', 'prescription', 'invoice']
export const SHARE_TTL_SECONDS = 72 * 60 * 60

function signEncoded(encoded) {
  return crypto.createHmac('sha256', env.jwt.secret).update(`pdf-share:${encoded}`).digest('base64url')
}

export function createShareToken({ kind, clinicId, id, ttlSeconds = SHARE_TTL_SECONDS, nowSeconds = Math.floor(Date.now() / 1000) }) {
  if (!SHARE_KINDS.includes(kind)) throw new Error(`Unsupported share kind: ${kind}`)
  const payload = {
    kind,
    clinicId: String(clinicId),
    id: String(id),
    exp: nowSeconds + ttlSeconds,
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${encoded}.${signEncoded(encoded)}`
}

export function verifyShareToken(token, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null

  const [encoded, signature] = parts
  const expected = Buffer.from(signEncoded(encoded))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null

  let payload
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  if (
    !payload ||
    !SHARE_KINDS.includes(payload.kind) ||
    !mongoose.Types.ObjectId.isValid(payload.clinicId) ||
    !mongoose.Types.ObjectId.isValid(payload.id) ||
    !Number.isFinite(payload.exp) ||
    payload.exp <= nowSeconds
  ) {
    return null
  }

  return {
    kind: payload.kind,
    clinicId: payload.clinicId,
    id: payload.id,
    exp: payload.exp,
  }
}

export function resolveApiBaseUrl(req) {
  const configured = process.env.PUBLIC_API_URL?.trim()
  if (configured) return `${configured.replace(/\/+$/, '')}/api/v1`
  const host = req?.get?.('host')
  if (host) return `${req.protocol}://${host}/api/v1`
  return `${publicAppUrl}/api/v1`
}

// Streams any supported clinic PDF (used by both authenticated staff PDF routes
// and the unauthenticated HMAC-signed public share route).
export async function streamPdfByKind(res, { kind, clinicId, id, onBeforeStream }) {
  const clinic = await Clinic.findById(clinicId)
  if (!clinic) throw ApiError.notFound('Clinic not found')

  if (kind === 'prescription') {
    const prescription = await prescriptionService.getPrescriptionById(clinicId, id)
    const [logo, doctor, consultation] = await Promise.all([
      loadClinicLogoForPdf(clinic),
      User.findOne({ _id: prescription.doctorId?._id, clinicId }).select('+doctorProfile.signature.data'),
      prescription.consultationId?._id
        ? Consultation.findOne({ _id: prescription.consultationId._id, clinicId }).select(
            'chiefComplaint vitals diagnosis followUpDate followUpInstructions',
          )
        : null,
    ])
    await onBeforeStream?.(prescription._id)
    streamPrescriptionPdf(res, {
      clinic,
      logo,
      doctor: doctor ?? prescription.doctorId,
      patient: prescription.patientId,
      consultation: consultation ?? prescription.consultationId,
      prescription,
    })
    return { resourceId: prescription._id }
  }

  if (kind === 'invoice') {
    const [invoice, payments, logo] = await Promise.all([
      invoiceService.getInvoiceById(clinicId, id),
      invoiceService.listPayments(clinicId, id),
      loadClinicLogoForPdf(clinic),
    ])
    await onBeforeStream?.(invoice._id)
    streamReceiptPdf(res, { clinic, logo, invoice, payments })
    return { resourceId: invoice._id }
  }

  if (kind === 'consultation') {
    const consultation = await consultationService.getConsultationById(clinicId, id)
    const [logo, doctor] = await Promise.all([
      loadClinicLogoForPdf(clinic),
      User.findOne({ _id: consultation.doctorId?._id, clinicId }).select(
        'name doctorProfile.qualifications doctorProfile.specialization doctorProfile.registrationNumber doctorProfile.registrationCouncil',
      ),
    ])
    await onBeforeStream?.(consultation._id)
    streamConsultationPdf(res, {
      clinic,
      logo,
      doctor: doctor ?? consultation.doctorId,
      patient: consultation.patientId,
      consultation,
    })
    return { resourceId: consultation._id }
  }

  throw ApiError.badRequest('Unsupported document type')
}

async function loadShareTarget(kind, clinicId, id) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw ApiError.notFound('Document not found')

  if (kind === 'prescription') {
    const doc = await Prescription.findOne({ _id: id, clinicId }).populate('patientId', 'fullName phone')
    if (!doc) throw ApiError.notFound('Prescription not found')
    return {
      doc,
      label: 'prescription',
      patient: doc.patientId,
    }
  }

  if (kind === 'invoice') {
    const doc = await Invoice.findOne({ _id: id, clinicId }).populate('patientId', 'fullName phone')
    if (!doc) throw ApiError.notFound('Invoice not found')
    const kindWord = doc.amountPaid > 0 ? 'payment receipt' : 'bill'
    return {
      doc,
      label: `${kindWord} (${doc.invoiceNumber})`,
      patient: doc.patientId,
    }
  }

  if (kind === 'consultation') {
    const doc = await Consultation.findOne({ _id: id, clinicId }).populate('patientId', 'fullName phone')
    if (!doc) throw ApiError.notFound('Consultation not found')
    return {
      doc,
      label: 'consultation summary',
      patient: doc.patientId,
    }
  }

  throw ApiError.badRequest('Unsupported document type')
}

export async function createShareLinkData({ kind, clinicId, id, req }) {
  const [clinic, target] = await Promise.all([
    Clinic.findById(clinicId).select('name active'),
    loadShareTarget(kind, clinicId, id),
  ])
  if (!clinic || !clinic.active) throw ApiError.notFound('Clinic not found')

  const nowSeconds = Math.floor(Date.now() / 1000)
  const token = createShareToken({ kind, clinicId, id, nowSeconds })
  const expiresAt = new Date((nowSeconds + SHARE_TTL_SECONDS) * 1000).toISOString()
  const url = `${resolveApiBaseUrl(req)}/public/share/pdf?t=${encodeURIComponent(token)}`

  const patientName = target.patient?.fullName || 'Patient'
  const message = `Hello ${patientName}, here is your ${target.label} from ${clinic.name}: ${url} (valid for 72 hours).`
  const e164Phone = toE164(target.patient?.phone)
  const waMeUrl = e164Phone ? buildWaMeUrl({ phone: e164Phone, message }) : null

  return {
    url,
    waMeUrl,
    message,
    expiresAt,
    patientPhone: target.patient?.phone ?? null,
    hasValidPhone: Boolean(waMeUrl),
  }
}

export async function streamSharedPdfFromToken(res, token) {
  const verified = verifyShareToken(token)
  if (!verified) throw ApiError.notFound('This PDF link is invalid or has expired')

  const clinic = await Clinic.findOne({ _id: verified.clinicId, active: true }).select('_id')
  if (!clinic) throw ApiError.notFound('This PDF link is invalid or has expired')

  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')

  try {
    await streamPdfByKind(res, { kind: verified.kind, clinicId: verified.clinicId, id: verified.id })
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 404) {
      throw ApiError.notFound('This PDF link is invalid or has expired')
    }
    throw err
  }
}
