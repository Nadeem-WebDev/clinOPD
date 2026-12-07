import mongoose from 'mongoose'

// Campaign status lifecycle: DRAFT -> SENDING -> SENT/FAILED
// A campaign in DRAFT can be edited; once SENDING it's immutable.
export const CAMPAIGN_STATUSES = ['DRAFT', 'SENDING', 'SENT', 'FAILED', 'PARTIAL']

// Segment types the UI presents; each maps to a query builder in whatsappSegment.service.js
export const SEGMENT_TYPES = [
  'INACTIVE_30',
  'INACTIVE_60',
  'INACTIVE_90',
  'INACTIVE_180',
  'FOLLOWUP_DUE',
  'REFILL_DUE',
  'RECENT_VISIT',
  'ALL_ACTIVE',
]

const whatsappCampaignSchema = new mongoose.Schema(
  {
    clinicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Clinic',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    // The segment definition that was used. Kept verbatim so the campaign
    // remains reproducible even if the segment builder logic changes later.
    segment: {
      type: { type: String, enum: SEGMENT_TYPES, required: true },
      // For time-window segments - the number of days (e.g. 30, 60, 90).
      days: { type: Number, min: 1, max: 365 },
      // For FOLLOWUP_DUE - days ahead to include.
      followUpDaysAhead: { type: Number, min: 1, max: 90 },
      // REFILL_DUE - optional patient medical-condition filter.
      conditions: { type: [String], default: undefined },
    },
    // WhatsApp template to send. Must be an approved template in Meta.
    templateName: { type: String, required: true },
    languageCode: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
    // Variable substitution map. Keys are template variable positions (1-based string).
    // Values can contain {{patientName}}, {{clinicName}}, {{doctorName}}, {{date}}, {{time}}, {{token}}.
    // The service resolves these per-patient at send time.
    templateVariables: { type: Map, of: String, default: {} },
    // Fallback text message for clinics without Meta API (wa.me link).
    // Supports same variable tokens.
    fallbackMessage: { type: String, trim: true },
    status: { type: String, enum: CAMPAIGN_STATUSES, default: 'DRAFT', index: true },
    // Audience size at the moment of send (not at draft time).
    totalRecipients: { type: Number, default: 0 },
    sentCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    queuedCount: { type: Number, default: 0 },
    // References to individual WhatsappMessage docs created for this campaign.
    messageIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'WhatsappMessage' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sentAt: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true }
)

whatsappCampaignSchema.index({ clinicId: 1, createdAt: -1 })
whatsappCampaignSchema.index({ clinicId: 1, status: 1 })

export const WhatsappCampaign = mongoose.model('WhatsappCampaign', whatsappCampaignSchema)