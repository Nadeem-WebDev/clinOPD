import { Clinic } from '../models/Clinic.js'
import { ApiError } from '../utils/ApiError.js'
import { isWhatsappCrmEnabledForClinic } from '../services/featureFlags.service.js'

// Guards all /api/v1/whatsapp/crm/* routes behind the platform-managed
// WhatsApp CRM feature flag (global 3-state mode + per-clinic override).
// Independent from transactional WhatsApp notifications (Clinic.whatsappEnabled)
// and 1-click PDF wa.me sharing.
export async function requireWhatsappCrm(req, res, next) {
  try {
    const clinic = await Clinic.findById(req.clinicId).select('features').lean()
    const enabled = await isWhatsappCrmEnabledForClinic(clinic)
    if (!enabled) {
      return next(
        ApiError.forbidden(
          'WhatsApp CRM is not enabled for this clinic.',
          'FEATURE_DISABLED',
        ),
      )
    }
    return next()
  } catch (err) {
    return next(err)
  }
}
