import mongoose from 'mongoose'

export const FEATURE_MODES = ['off', 'beta', 'on']

// Singleton platform-wide configuration document (key: 'global').
// Controls staged rollouts and emergency kill switches across all clinics.
const platformSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
      immutable: true,
    },
    features: {
      // 'off'  = hard kill switch (disabled for every clinic, ignores overrides)
      // 'beta' = opt-in per clinic (default while WhatsApp CRM is in rollout)
      // 'on'   = enabled for all clinics unless explicitly disabled per clinic
      whatsappCrmMode: {
        type: String,
        enum: FEATURE_MODES,
        default: 'beta',
      },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PlatformAdmin',
      default: null,
    },
  },
  { timestamps: true },
)

export const PlatformSettings = mongoose.model('PlatformSettings', platformSettingsSchema)
