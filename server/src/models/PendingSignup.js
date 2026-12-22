import mongoose from 'mongoose'

// A clinic signup waiting for its owner to prove the email address is real
// (services/signupVerification.service.js). Nothing else exists yet - no
// Clinic, no User, no trial - until the emailed code is entered; then the
// clinic and owner are created and this row is deleted.
//
// One row per email: signing up again with the same address replaces the
// details and sends a new code. Abandoned rows (a fake or mistyped address
// never verifies) are removed by MongoDB itself via the TTL index on
// deleteAt, so they never pile up.
const pendingSignupSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    clinicName: { type: String, required: true, trim: true },
    adminName: { type: String, required: true, trim: true },
    // Hashed at signup like any password (User.hashPassword) - the plain
    // password is never stored, even for the few minutes this row lives.
    passwordHash: { type: String, required: true, select: false },
    // Opt-in solo-doctor flag captured at step 1 and copied onto the owner User.
    isDoctor: { type: Boolean, default: false },
    // Legal consent captured at step 1 and copied onto Clinic on verification.
    termsAcceptedAt: { type: Date },
    termsVersion: { type: String, trim: true },
    termsAcceptedIp: { type: String, trim: true },
    // The current 6-digit code as an HMAC, never the code itself.
    codeHash: { type: String, required: true, select: false },
    codeExpiresAt: { type: Date, required: true },
    codeSentAt: { type: Date, required: true },
    // Wrong guesses against the current code; at the limit a new code is needed.
    attempts: { type: Number, default: 0 },
    deleteAt: { type: Date, required: true },
  },
  { timestamps: true },
)

// MongoDB's TTL monitor deletes each row once deleteAt has passed (it runs
// about once a minute, so code expiry is also checked in the service).
pendingSignupSchema.index({ deleteAt: 1 }, { expireAfterSeconds: 0 })

export const PendingSignup = mongoose.model('PendingSignup', pendingSignupSchema)
