import { Clinic } from '../models/Clinic.js'
import { ApiError } from '../utils/ApiError.js'
import { isWhatsappCrmEnabledForClinic } from '../services/featureFlags.service.js'

// Gates all /api/v1/whatsapp/crm/* endpoints behind the platform feature flag
// (global 3-state mode + per-clinic override). Kept independent from
// Clinic.whatsappEnabled so transactional notifications and wa.me PDF sharing
// continue working when WhatsApp CRM is turned off.
export async function requireWhatsappCrm(req, res, next) {
  try {
    const clinic = await Clinic.findById(req.clinicId).select('features').lean()
    const enabled = await isWhatsappCrmEnabledForClinic(clinic)
    if (!enabled) {
      return next(
        ApiError.forbidden(
          'WhatsApp CRM is not enabled for this clinic',
          'FEATURE_DISABLED',
        ),
      )
    }
    return next()
  } catch (err) {
    return next(err)
  }
}
