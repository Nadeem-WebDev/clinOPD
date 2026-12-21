import crypto from 'node:crypto'
import { env } from '../config/env.js'
import { User } from '../models/User.js'
import { Clinic } from '../models/Clinic.js'
import { PasswordReset } from '../models/PasswordReset.js'
import { ApiError } from '../utils/ApiError.js'
import { emailClient } from './emailClient.js'
import { passwordResetCodeEmail } from './emailTemplates.js'

// Self-service password reset by 6-digit email code.
// Mirrors signupVerification.service.js: the code is stored only as an HMAC
// keyed with JWT_SECRET + email, expires in 15 minutes, allows at most 5 wrong
// tries, and enforces a 60-second resend cooldown.
//
// Anti-enumeration: when email is configured, requesting a reset for an unknown
// email, disabled user, or suspended clinic returns the exact same 200 payload
// without sending an email or writing a record.

export const RESET_CODE_TTL_MINUTES = 15
export const RESET_MAX_ATTEMPTS = 5
export const RESET_RESEND_COOLDOWN_SECONDS = 60
const RESET_RECORD_RETENTION_MINUTES = 60

export function passwordResetAvailable() {
  return env.email.enabled && Boolean(env.email.brevoApiKey) && Boolean(env.email.fromAddress)
}

function hashCode(email, code) {
  return crypto.createHmac('sha256', env.jwt.secret).update(`password-reset:${email}:${code}`).digest('hex')
}

function newCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
}

function secondsUntilResend(pending) {
  if (!pending?.codeSentAt) return 0
  return Math.max(
    0,
    Math.ceil(RESET_RESEND_COOLDOWN_SECONDS - (Date.now() - pending.codeSentAt.getTime()) / 1000),
  )
}

const INVALID_RESET_MESSAGE = 'This reset code is invalid or has expired. Request a new code to try again.'

async function sendResetCode({ email, name }, code) {
  const { subject, html, text } = passwordResetCodeEmail({
    name,
    code,
    minutes: RESET_CODE_TTL_MINUTES,
  })
  try {
    await emailClient.sendEmail({
      to: { email, name },
      sender: { name: env.email.fromName, email: env.email.fromAddress },
      subject,
      html,
      text,
      tags: ['PASSWORD_RESET'],
    })
  } catch (err) {
    console.error(`[password-reset] send failed: ${err.message}`, { status: err.status })
    throw new ApiError(
      502,
      "We couldn't send the reset email just now. Please try again in a minute.",
      'EMAIL_SEND_FAILED',
    )
  }
}

/**
 * Step 1. Emails a 6-digit password reset code if the address belongs to an
 * active user in an active clinic. Always returns the same shape so callers
 * cannot probe which email addresses exist.
 */
export async function requestPasswordReset(email) {
  if (!passwordResetAvailable()) {
    throw new ApiError(
      503,
      "Password reset by email isn't enabled on this server. Ask your clinic owner to contact clinOPD support.",
      'EMAIL_NOT_CONFIGURED',
    )
  }

  const responsePayload = {
    email,
    codeExpiresInMinutes: RESET_CODE_TTL_MINUTES,
    resendCooldownSeconds: RESET_RESEND_COOLDOWN_SECONDS,
  }

  const user = await User.findOne({ email, active: true }).select('_id clinicId name email')
  if (!user) return responsePayload

  const clinicActive = await Clinic.exists({ _id: user.clinicId, active: true })
  if (!clinicActive) return responsePayload

  const existing = await PasswordReset.findOne({ userId: user._id })
  const wait = secondsUntilResend(existing)
  if (wait > 0) {
    throw new ApiError(
      429,
      `Please wait ${wait} seconds before asking for another code.`,
      'RESEND_TOO_SOON',
      { retryAfterSeconds: wait },
    )
  }

  const code = newCode()
  const now = new Date()
  await PasswordReset.findOneAndUpdate(
    { userId: user._id },
    {
      $set: {
        userId: user._id,
        clinicId: user.clinicId,
        email: user.email,
        codeHash: hashCode(user.email, code),
        codeExpiresAt: new Date(now.getTime() + RESET_CODE_TTL_MINUTES * 60 * 1000),
        codeSentAt: now,
        attempts: 0,
        deleteAt: new Date(now.getTime() + RESET_RECORD_RETENTION_MINUTES * 60 * 1000),
      },
    },
    { upsert: true },
  )

  try {
    await sendResetCode({ email: user.email, name: user.name }, code)
  } catch (err) {
    await PasswordReset.deleteOne({ userId: user._id })
    throw err
  }

  return responsePayload
}

/**
 * Step 2. Verifies the 6-digit code, updates the user's password, bumps
 * sessionVersion to sign out all existing sessions, and deletes the reset row.
 */
export async function resetPassword({ email, code, newPassword }) {
  const pending = await PasswordReset.findOne({ email }).select('+codeHash')
  if (!pending) {
    throw ApiError.badRequest(INVALID_RESET_MESSAGE, 'INVALID_OR_EXPIRED_CODE')
  }
  if (pending.codeExpiresAt.getTime() <= Date.now()) {
    await PasswordReset.deleteOne({ _id: pending._id })
    throw ApiError.badRequest('This reset code has expired. Request a new one.', 'CODE_EXPIRED')
  }
  if ((pending.attempts ?? 0) >= RESET_MAX_ATTEMPTS) {
    throw ApiError.badRequest('Too many wrong codes. Request a new one.', 'TOO_MANY_ATTEMPTS')
  }

  const expected = Buffer.from(pending.codeHash, 'hex')
  const given = Buffer.from(hashCode(email, code), 'hex')
  if (!crypto.timingSafeEqual(expected, given)) {
    const updated = await PasswordReset.findOneAndUpdate(
      { _id: pending._id },
      { $inc: { attempts: 1 } },
      { new: true },
    )
    const left = Math.max(0, RESET_MAX_ATTEMPTS - (updated?.attempts ?? RESET_MAX_ATTEMPTS))
    throw ApiError.badRequest(
      left > 0
        ? `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.`
        : 'Too many wrong codes. Request a new one.',
      left > 0 ? 'INVALID_CODE' : 'TOO_MANY_ATTEMPTS',
    )
  }

  // Claim atomically so concurrent submissions with the same code only succeed once.
  const claimed = await PasswordReset.findOneAndDelete({ _id: pending._id })
  if (!claimed) {
    throw ApiError.badRequest(INVALID_RESET_MESSAGE, 'INVALID_OR_EXPIRED_CODE')
  }

  const user = await User.findById(claimed.userId).select('+passwordHash')
  if (!user || !user.active) {
    throw ApiError.badRequest(INVALID_RESET_MESSAGE, 'INVALID_OR_EXPIRED_CODE')
  }
  if (!(await Clinic.exists({ _id: user.clinicId, active: true }))) {
    throw ApiError.badRequest(INVALID_RESET_MESSAGE, 'INVALID_OR_EXPIRED_CODE')
  }

  user.passwordHash = await User.hashPassword(newPassword)
  user.sessionVersion = (user.sessionVersion ?? 0) + 1
  await user.save()
  return user
}
