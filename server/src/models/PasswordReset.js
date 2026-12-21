import mongoose from 'mongoose'

// An in-progress self-service password reset (services/passwordReset.service.js).
// One row per user: requesting a new code replaces the existing hash and resets
// the attempt counter. MongoDB's TTL monitor removes expired rows on its own.
const passwordResetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    clinicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Clinic',
      required: true,
    },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    // The current 6-digit code as an HMAC, never the code itself.
    codeHash: { type: String, required: true, select: false },
    codeExpiresAt: { type: Date, required: true },
    codeSentAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    deleteAt: { type: Date, required: true },
  },
  { timestamps: true },
)

passwordResetSchema.index({ deleteAt: 1 }, { expireAfterSeconds: 0 })

export const PasswordReset = mongoose.model('PasswordReset', passwordResetSchema)
