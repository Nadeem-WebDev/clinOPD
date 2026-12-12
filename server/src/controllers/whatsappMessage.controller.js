import { asyncHandler } from '../utils/asyncHandler.js'
import { sendSuccess } from '../utils/ApiResponse.js'
import { listWhatsappMessages } from '../services/whatsappMessage.service.js'

export const listWhatsappMessagesController = asyncHandler(
  async (req, res, next) => {
    try {
      const clinicId = req.clinicId
      const {
        status,
        relatedResourceType,
        relatedResourceId,
        search,
        page = 1,
        limit = 25,
      } = req.query
      const result = await listWhatsappMessages(clinicId, {
        status,
        relatedResourceType,
        relatedResourceId,
        search,
        page: Number(page),
        limit: Number(limit),
      })
      return sendSuccess(res, { data: result })
    } catch (err) {
      return next(err)
    }
  },
)
