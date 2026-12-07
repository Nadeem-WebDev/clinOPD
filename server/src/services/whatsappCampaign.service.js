import { WhatsappCampaign } from '../models/WhatsappCampaign.js'
import { WhatsappMessage } from '../models/WhatsappMessage.js'
import { Clinic } from '../models/Clinic.js'
import { getSegmentPatients, countSegmentPatients } from './whatsappSegment.service.js'
import { sendTemplateMessage } from './whatsapp.service.js'
import { buildWaMeUrl } from './waMeLink.service.js'
import { env } from '../config/env.js'
import { formatMessageDate, formatMessageTime, clinicContact } from './whatsapp.service.js'
import { ApiError } from '../utils/ApiError.js'

// Resolve template variables for a specific patient/clinic context.
// Returns an array of strings matching the template's {{1}}, {{2}}, ... order.
function resolveVariables(templateVariables, context) {
  const { patient, clinic, appointment, consultation, date, time, token } = context
  const results = []

  // templateVariables is a Map with keys '1', '2', '3' etc.
  const sortedKeys = Array.from(templateVariables.keys()).sort((a, b) => parseInt(a, 10) - parseInt(b, 10))

  for (const key of sortedKeys) {
    let value = templateVariables.get(key) ?? ''

    // Replace tokens
    value = value
      .replace(/\{\{patientName\}\}/g, patient?.fullName ?? '')
      .replace(/\{\{clinicName\}\}/g, clinic?.name ?? '')
      .replace(/\{\{doctorName\}\}/g, appointment?.doctorName ?? consultation?.doctorName ?? '')
      .replace(/\{\{date\}\}/g, date ?? '')
      .replace(/\{\{time\}\}/g, time ?? '')
      .replace(/\{\{token\}\}/g, token ?? '')
      .replace(/\{\{clinicContact\}\}/g, clinicContact(clinic))

    results.push(value)
  }

  return results
}

// Create a new draft campaign
export async function createCampaign(clinicId, userId, data) {
  const { name, segment, templateName, languageCode, templateVariables, fallbackMessage } = data

  // Validate segment type exists
  const validSegments = [
    'INACTIVE_30', 'INACTIVE_60', 'INACTIVE_90', 'INACTIVE_180',
    'FOLLOWUP_DUE', 'REFILL_DUE', 'RECENT_VISIT', 'ALL_ACTIVE'
  ]
  if (!validSegments.includes(segment.type)) {
    throw ApiError.badRequest(`Invalid segment type: ${segment.type}`)
  }

  // Count audience for preview
  const estimatedCount = await countSegmentPatients(clinicId, segment)

  const campaign = await WhatsappCampaign.create({
    clinicId,
    name,
    segment,
    templateName,
    languageCode: languageCode ?? 'en',
    templateVariables: templateVariables ?? {},
    fallbackMessage: fallbackMessage ?? '',
    status: 'DRAFT',
    totalRecipients: estimatedCount,
    createdBy: userId,
  })

  return campaign
}

// Get campaign with patient count preview
export async function getCampaign(clinicId, campaignId) {
  return WhatsappCampaign.findOne({ _id: campaignId, clinicId }).lean()
}

export async function listCampaigns(clinicId, options = {}) {
  const { status, search, limit = 50, page = 1 } = options
  const filter = { clinicId }
  if (status) filter.status = status
  if (search?.trim()) {
    filter.name = { $regex: search.trim(), $options: 'i' }
  }

  const [items, total] = await Promise.all([
    WhatsappCampaign.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    WhatsappCampaign.countDocuments(filter),
  ])

  return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
}

// Campaigns cannot be changed while a send is in progress.
export async function updateCampaign(clinicId, campaignId, data) {
  const campaign = await WhatsappCampaign.findOne({ _id: campaignId, clinicId })
  if (!campaign) throw ApiError.notFound('Campaign not found')
  if (campaign.status === 'SENDING') {
    throw ApiError.badRequest('A campaign cannot be edited while it is sending')
  }

  const updates = { ...data }
  // Keep the original audience total as historical send data after the
  // campaign has run; only drafts show a live estimate.
  if (data.segment && campaign.status === 'DRAFT') {
    updates.totalRecipients = await countSegmentPatients(clinicId, data.segment)
  }

  const updated = await WhatsappCampaign.findOneAndUpdate(
    { _id: campaignId, clinicId, status: { $ne: 'SENDING' } },
    { $set: updates },
    { new: true, runValidators: true },
  )
  if (!updated) throw ApiError.badRequest('A campaign cannot be edited while it is sending')
  return updated
}

// Keep delivery logs intact; deleting a campaign only removes its settings/history row.
export async function deleteCampaign(clinicId, campaignId) {
  const campaign = await WhatsappCampaign.findOneAndDelete({
    _id: campaignId,
    clinicId,
    status: { $ne: 'SENDING' },
  })
  return !!campaign
}

// Send a campaign - the main execution function
export async function sendCampaign(clinicId, campaignId) {
  const campaign = await WhatsappCampaign.findOneAndUpdate(
    { _id: campaignId, clinicId, status: { $in: ['DRAFT', 'FAILED'] } },
    { $set: { status: 'SENDING', sentAt: new Date() } },
    { new: true },
  )
  if (!campaign) {
    const exists = await WhatsappCampaign.exists({ _id: campaignId, clinicId })
    if (!exists) throw ApiError.notFound('Campaign not found')
    throw ApiError.badRequest('Only draft or failed campaigns can be sent')
  }

  const clinic = await Clinic.findById(clinicId)
  if (!clinic) throw ApiError.notFound('Clinic not found')

  // Check platform + clinic WhatsApp enabled
  if (!env.whatsapp.enabled) {
    throw ApiError.forbidden('WhatsApp is disabled platform-wide')
  }
  if (!clinic.whatsappEnabled) {
    throw ApiError.forbidden('WhatsApp is disabled for this clinic')
  }

  // Get patients for this segment
  const patients = await getSegmentPatients(clinicId, campaign.segment, { limit: 10000 })
  if (patients.length === 0) {
    throw ApiError.badRequest('No patients match this segment')
  }

  // Update campaign status to SENDING
  campaign.status = 'SENDING'
  campaign.totalRecipients = patients.length
  await campaign.save()

  let sentCount = 0
  let failedCount = 0
  let queuedCount = 0
  const messageIds = []

  // Check if we have Meta API credentials
  const hasMetaApi = env.whatsapp.accessToken && env.whatsapp.phoneNumberId

  for (const patient of patients) {
    if (patient.whatsappOptIn === false) {
      failedCount++
      continue
    }
    if (!patient.phone) {
      failedCount++
      continue
    }

    // Build context for variable resolution
    const context = {
      patient,
      clinic,
      // We could fetch latest appointment/consultation here if needed
      date: formatMessageDate(new Date(), clinic.timezone),
      time: formatMessageTime(new Date(), clinic.timezone),
      token: '',
    }

    // Resolve template variables
    const components = resolveVariables(campaign.templateVariables, context)

    if (hasMetaApi) {
      const message = await sendTemplateMessage({
        clinicId,
        patientId: patient._id,
        toPhone: patient.phone,
        templateName: campaign.templateName,
        languageCode: campaign.languageCode,
        components: components.length > 0 ? [{ type: 'body', parameters: components.map(v => ({ type: 'text', text: v })) }] : [],
        relatedResourceType: 'WhatsappCampaign',
        relatedResourceId: campaign._id,
      })
      if (message?.status === 'SENT') {
        sentCount++
        messageIds.push(message._id)
      } else if (message?.status === 'QUEUED') {
        queuedCount++
        messageIds.push(message._id)
      } else {
        failedCount++
        if (message?._id) messageIds.push(message._id)
      }
    } else {
      // No Meta API - generate wa.me link for manual sending
      // We still log a WhatsappMessage with status QUEUED and the wa.me link in errorMessage
      const waMeUrl = buildWaMeUrl({
        phone: patient.phone,
        message: campaign.fallbackMessage ?? '',
        patientName: patient.fullName,
        clinicName: clinic.name,
      })

      try {
        const msg = await WhatsappMessage.create({
          clinicId,
          patientId: patient._id,
          toPhone: patient.phone,
          templateName: campaign.templateName,
          languageCode: campaign.languageCode,
          relatedResourceType: 'WhatsappCampaign',
          relatedResourceId: campaign._id,
          status: 'QUEUED',
          errorMessage: `wa.me link generated (Meta API not configured): ${waMeUrl}`,
        })
        queuedCount++
        messageIds.push(msg._id)
      } catch {
        failedCount++
      }
    }
  }

  campaign.status =
    failedCount > 0 && sentCount === 0 && queuedCount === 0
      ? 'FAILED'
      : failedCount > 0 || queuedCount > 0
        ? 'PARTIAL'
        : 'SENT'
  campaign.sentCount = sentCount
  campaign.failedCount = failedCount
  campaign.queuedCount = queuedCount
  campaign.messageIds = messageIds
  campaign.completedAt = new Date()
  await campaign.save()

  return campaign
}

// Preview campaign - get first N patients that would receive it
export async function previewCampaign(clinicId, campaignId, limit = 10) {
  const campaign = await WhatsappCampaign.findOne({ _id: campaignId, clinicId }).lean()
  if (!campaign) throw ApiError.notFound('Campaign not found')

  const patients = await getSegmentPatients(clinicId, campaign.segment, { limit })

  const clinic = await Clinic.findById(clinicId).lean()
  const hasMetaApi = env.whatsapp.accessToken && env.whatsapp.phoneNumberId

  const preview = patients.map(patient => {
    const context = {
      patient,
      clinic,
      date: formatMessageDate(new Date(), clinic?.timezone),
      time: formatMessageTime(new Date(), clinic?.timezone),
      token: '',
    }
    const variables = resolveVariables(campaign.templateVariables, context)

    let waMeUrl = null
    if (!hasMetaApi && campaign.fallbackMessage) {
      waMeUrl = buildWaMeUrl({
        phone: patient.phone,
        message: campaign.fallbackMessage,
        patientName: patient.fullName,
        clinicName: clinic?.name,
      })
    }

    return {
      patientId: patient._id,
      patientName: patient.fullName,
      phone: patient.phone,
      whatsappOptIn: patient.whatsappOptIn,
      variables,
      waMeUrl,
    }
  })

  return {
    campaign,
    preview,
    totalEstimated: campaign.totalRecipients,
  }
}