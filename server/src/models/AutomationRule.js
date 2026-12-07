import mongoose from 'mongoose'

// Automation rule types - each maps to a specific trigger + query in automation.service.js
export const AUTOMATION_RULE_TYPES = [
  'INACTIVE_WINBACK_30',
  'INACTIVE_WINBACK_60',
  'INACTIVE_WINBACK_90',
  'INACTIVE_WINBACK_180',
  'FOLLOWUP_REMINDER',
  'POST_VISIT_REVIEW',
  'REFILL_REMINDER',
  'BIRTHDAY_WISH',
]

export const AUTOMATION_RULE_STATUSES = ['ACTIVE', 'PAUSED', 'DRAFT']

const automationRuleSchema = new mongoose.Schema(
  {
    clinicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Clinic',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: AUTOMATION_RULE_TYPES, required: true, index: true },
    status: { type: String, enum: AUTOMATION_RULE_STATUSES, default: 'DRAFT', index: true },

    // Template configuration
    templateName: { type: String, required: true },
    languageCode: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
    templateVariables: { type: Map, of: String, default: {} },
    fallbackMessage: { type: String, trim: true },

    // Type-specific configuration (flexible JSON)
    // INACTIVE_WINBACK_*: { inactiveDays: 30|60|90|180, minVisits: 1 }
    // FOLLOWUP_REMINDER: { daysBefore: 2, includeOverdue: true }
    // POST_VISIT_REVIEW: { daysAfter: 1, reviewLink: 'https://...' }
    // REFILL_REMINDER: { daysSinceLastVisit: 30, conditions: ['hypertension', 'diabetes'] }
    // BIRTHDAY_WISH: { sendOnBirthday: true, offerDiscountPercent: 10 }
    config: { type: mongoose.Schema.Types.Mixed, default: {} },

    // Execution tracking
    lastRunAt: { type: Date },
    lastRunCount: { type: Number, default: 0 },
    totalSent: { type: Number, default: 0 },
    totalFailed: { type: Number, default: 0 },

    // Prevent re-sending to same patient within a window (e.g. don't send
    // birthday wish twice in same year, don't win-back same patient repeatedly).
    // Keyed by patientId, value is the last sent date.
    patientCooldown: { type: Map, of: Date, default: {} },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
)

automationRuleSchema.index({ clinicId: 1, type: 1, status: 1 })
automationRuleSchema.index({ clinicId: 1, createdAt: -1 })

export const AutomationRule = mongoose.model('AutomationRule', automationRuleSchema)