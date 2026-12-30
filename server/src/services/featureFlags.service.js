import { PlatformSettings } from '../models/PlatformSettings.js'

export const DEFAULT_WHATSAPP_CRM_MODE = 'beta'

/**
 * Resolves whether WhatsApp CRM is enabled for a clinic given the global
 * platform mode ('off' | 'beta' | 'on') and the clinic's optional override
 * (null | true | false).
 */
export function resolveWhatsappCrmEnabled(globalMode, clinicOverride) {
  if (globalMode === 'off') return false
  if (globalMode === 'on') return clinicOverride !== false
  // 'beta' (default): opt-in per clinic
  return clinicOverride === true
}

export async function getPlatformFeatures() {
  const doc = await PlatformSettings.findOne({ key: 'global' }).lean()
  return {
    whatsappCrmMode: doc?.features?.whatsappCrmMode ?? DEFAULT_WHATSAPP_CRM_MODE,
  }
}

export async function setPlatformFeatures({ whatsappCrmMode }, adminId = null) {
  const doc = await PlatformSettings.findOneAndUpdate(
    { key: 'global' },
    {
      $set: {
        'features.whatsappCrmMode': whatsappCrmMode,
        updatedBy: adminId,
      },
      $setOnInsert: { key: 'global' },
    },
    { new: true, upsert: true, runValidators: true },
  ).lean()

  return {
    whatsappCrmMode: doc?.features?.whatsappCrmMode ?? DEFAULT_WHATSAPP_CRM_MODE,
  }
}

export async function isWhatsappCrmEnabledForClinic(clinic) {
  const { whatsappCrmMode } = await getPlatformFeatures()
  return resolveWhatsappCrmEnabled(
    whatsappCrmMode,
    clinic?.features?.whatsappCrm ?? null,
  )
}
