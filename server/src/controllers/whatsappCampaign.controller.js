import { asyncHandler } from '../utils/asyncHandler.js'
import { sendSuccess } from '../utils/ApiResponse.js'
import { createCampaign, getCampaign, listCampaigns, updateCampaign, deleteCampaign, sendCampaign, previewCampaign } from '../services/whatsappCampaign.service.js'
import { getSegmentPatients, countSegmentPatients } from '../services/whatsappSegment.service.js'

export const createCampaignController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const userId = req.user._id
    const campaign = await createCampaign(clinicId, userId, req.body)
    return sendSuccess(res, { status: 201, data: { campaign } })
  } catch (err) {
    return next(err)
  }
})

export const getCampaignController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const campaign = await getCampaign(clinicId, req.params.id)
    if (!campaign) return res.status(404).json({ message: 'Campaign not found' })
    return sendSuccess(res, { data: { campaign } })
  } catch (err) {
    return next(err)
  }
})

export const listCampaignsController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const { status, search, page = 1, limit = 50 } = req.query
    const result = await listCampaigns(clinicId, { status, search, page: Number(page), limit: Number(limit) })
    return sendSuccess(res, { data: result })
  } catch (err) {
    return next(err)
  }
})

export const updateCampaignController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const campaign = await updateCampaign(clinicId, req.params.id, req.body)
    if (!campaign) return res.status(404).json({ message: 'Campaign not found or not editable' })
    return sendSuccess(res, { data: { campaign } })
  } catch (err) {
    return next(err)
  }
})

export const deleteCampaignController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const deleted = await deleteCampaign(clinicId, req.params.id)
    if (!deleted) return res.status(404).json({ message: 'Campaign not found or not deletable' })
    return sendSuccess(res, { message: 'Campaign deleted' })
  } catch (err) {
    return next(err)
  }
})

export const sendCampaignController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const campaign = await sendCampaign(clinicId, req.body.campaignId)
    return sendSuccess(res, { data: { campaign } })
  } catch (err) {
    return next(err)
  }
})

export const previewCampaignController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const { limit = 10 } = req.query
    const preview = await previewCampaign(clinicId, req.params.id, Number(limit))
    return sendSuccess(res, { data: preview })
  } catch (err) {
    return next(err)
  }
})

export const previewSegmentController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const { segment, limit = 10 } = req.body
    if (!segment) return res.status(400).json({ message: 'Segment is required' })

    const count = await countSegmentPatients(clinicId, segment)
    const patients = await getSegmentPatients(clinicId, segment, { limit: Number(limit) })

    return sendSuccess(res, {
      data: {
        segment,
        estimatedCount: count,
        samplePatients: patients.map(p => ({
          patientId: p._id,
          fullName: p.fullName,
          phone: p.phone,
          whatsappOptIn: p.whatsappOptIn,
          preferredLanguage: p.preferredLanguage,
        })),
      }
    })
  } catch (err) {
    return next(err)
  }
})