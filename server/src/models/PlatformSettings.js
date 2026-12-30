import mongoose from 'mongoose'

export const FEATURE_MODES = ['off', 'beta', 'on']

// Singleton platform-wide configuration document (key === 'global').
// Controls staged rollouts and emergency kill switches from /platform
// without needing a redeploy.
const platformSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true, immutable: true },
    features: {
      // 'off'  = hard kill switch (disabled for every clinic, ignores overrides)
      // 'beta' = opt-in per clinic (default while feature is in development)
      // 'on'   = enabled for all clinics unless disabled per clinic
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
