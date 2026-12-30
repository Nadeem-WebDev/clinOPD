import { PlatformSettings } from '../models/PlatformSettings.js'

export const DEFAULT_WHATSAPP_CRM_MODE = 'beta'

/**
 * Pure resolution rule shared by API guards, clinic settings, cron jobs,
 * and the platform admin panel:
 * - global 'off'  -> always disabled (hard kill switch)
 * - global 'on'   -> enabled unless clinic override is explicitly false
 * - global 'beta' -> disabled unless clinic override is explicitly true
 */
export function resolveWhatsappCrmEnabled(globalMode, clinicOverride) {
  if (globalMode === 'off') return false
  if (globalMode === 'on') return clinicOverride !== false
  return clinicOverride === true
}

export async function getPlatformFeatures() {
  const doc = await PlatformSettings.findOne({ key: 'global' }).lean()
  return {
    whatsappCrmMode: doc?.features?.whatsappCrmMode ?? DEFAULT_WHATSAPP_CRM_MODE,
  }
}

export async function setPlatformFeatures({ whatsappCrmMode }, adminId) {
  const current = await getPlatformFeatures()
  await PlatformSettings.findOneAndUpdate(
    { key: 'global' },
    {
      $set: {
        'features.whatsappCrmMode': whatsappCrmMode,
        updatedBy: adminId ?? null,
      },
      $setOnInsert: { key: 'global' },
    },
    { upsert: true, new: true, runValidators: true },
  )
  return {
    features: { whatsappCrmMode },
    previous: current,
  }
}

export async function isWhatsappCrmEnabledForClinic(clinic) {
  const { whatsappCrmMode } = await getPlatformFeatures()
  return resolveWhatsappCrmEnabled(
    whatsappCrmMode,
    clinic?.features?.whatsappCrm ?? null,
  )
}

export function resolveClinicFeaturesForPlatform(clinic, platformFeatures) {
  const whatsappCrm = clinic?.features?.whatsappCrm ?? null
  const globalWhatsappCrmMode =
    platformFeatures?.whatsappCrmMode ?? DEFAULT_WHATSAPP_CRM_MODE
  return {
    whatsappCrm,
    whatsappCrmEnabled: resolveWhatsappCrmEnabled(
      globalWhatsappCrmMode,
      whatsappCrm,
    ),
    globalWhatsappCrmMode,
  }
}

export async function attachResolvedFeatures(clinic) {
  const plain =
    typeof clinic?.toJSON === 'function'
      ? clinic.toJSON()
      : typeof clinic?.toObject === 'function'
        ? clinic.toObject()
        : { ...clinic }
  plain.features = {
    whatsappCrm: await isWhatsappCrmEnabledForClinic(clinic),
  }
  return plain
}
