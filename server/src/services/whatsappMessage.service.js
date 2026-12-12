import { WhatsappMessage } from '../models/WhatsappMessage.js'
import { Patient } from '../models/Patient.js'

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractWaMeUrl(errorMessage) {
  if (!errorMessage) return null
  const match = String(errorMessage).match(/https:\/\/wa\.me\/[^\s]+/)
  return match ? match[0] : null
}

/**
 * Lists clinic-scoped WhatsApp message delivery logs, newest first.
 * Enriches wa.me fallback entries with a parsed `waMeUrl` field for the UI.
 */
export async function listWhatsappMessages(
  clinicId,
  {
    status,
    relatedResourceType,
    relatedResourceId,
    search,
    page = 1,
    limit = 25,
  } = {},
) {
  const filter = { clinicId }
  if (status) filter.status = status
  if (relatedResourceType) filter.relatedResourceType = relatedResourceType
  if (relatedResourceId) filter.relatedResourceId = relatedResourceId

  if (search?.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), 'i')
    const matchingPatients = await Patient.find({
      clinicId,
      $or: [{ fullName: pattern }, { phone: pattern }, { patientId: pattern }],
    })
      .select('_id')
      .limit(200)
      .lean()

    const patientIds = matchingPatients.map((p) => p._id)
    filter.$or = [
      { toPhone: pattern },
      { templateName: pattern },
      ...(patientIds.length > 0 ? [{ patientId: { $in: patientIds } }] : []),
    ]
  }

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25))
  const safePage = Math.max(1, Number(page) || 1)

  const [rawItems, total] = await Promise.all([
    WhatsappMessage.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('patientId', 'fullName patientId phone whatsappOptIn')
      .lean(),
    WhatsappMessage.countDocuments(filter),
  ])

  const items = rawItems.map((msg) => ({
    ...msg,
    patient:
      msg.patientId && typeof msg.patientId === 'object' ? msg.patientId : null,
    patientId: msg.patientId?._id ?? msg.patientId,
    waMeUrl: extractWaMeUrl(msg.errorMessage),
  }))

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  }
}
