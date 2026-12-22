import crypto from 'node:crypto'
import { env } from '../config/env.js'
import { CURRENT_TERMS_VERSION } from '../models/Clinic.js'
import { User } from '../models/User.js'
import { PendingSignup } from '../models/PendingSignup.js'
import { ApiError } from '../utils/ApiError.js'
import { emailClient } from './emailClient.js'
import { verificationCodeEmail } from './emailTemplates.js'
import { assertEmailAvailable, createClinicWithOwner } from './auth.service.js'

// Clinic signup with the owner's email proven real BEFORE anything is
// created (README "Signup email verification"):
//
//   1. startSignup: the form's details are held as a PendingSignup (password
//      already hashed) and a 6-digit code is emailed. No Clinic, no User.
//   2. completeSignup: the right code creates the clinic and owner and
//      deletes the pending row. A fake address never gets past step 1, and
//      its row expires on its own.
//
// The code is stored only as an HMAC keyed with the server secret and the
// email, so a database read alone can't reveal it. Guessing is capped per
// code (MAX_ATTEMPTS) on top of the routes' rate limit - six digits and
// five tries gives a guess a 1-in-200,000 chance.

export const CODE_TTL_MINUTES = 15
export const MAX_ATTEMPTS = 5
export const RESEND_COOLDOWN_SECONDS = 60
// How long an unfinished signup is kept, so "send a new code" still works
// after the first code expires. Then MongoDB deletes it (TTL index).
export const PENDING_SIGNUP_HOURS = 24

// Verification only happens when the code can actually be delivered. With
// email off (local dev, tests, or Brevo not configured) signup creates the
// clinic at once, exactly as before this feature.
export function verificationRequired() {
  return env.email.enabled && Boolean(env.email.brevoApiKey) && Boolean(env.email.fromAddress)
}

function hashCode(email, code) {
  return crypto.createHmac('sha256', env.jwt.secret).update(`signup-verify:${email}:${code}`).digest('hex')
}

function newCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
}

function codeFields(email, code, now = new Date()) {
  return {
    codeHash: hashCode(email, code),
    codeExpiresAt: new Date(now.getTime() + CODE_TTL_MINUTES * 60 * 1000),
    codeSentAt: now,
    attempts: 0,
    deleteAt: new Date(now.getTime() + PENDING_SIGNUP_HOURS * 60 * 60 * 1000),
  }
}

function secondsUntilResend(pending) {
  if (!pending?.codeSentAt) return 0
  return Math.max(0, Math.ceil(RESEND_COOLDOWN_SECONDS - (Date.now() - pending.codeSentAt.getTime()) / 1000))
}

function tooSoon(waitSeconds) {
  return new ApiError(429, `Please wait ${waitSeconds} seconds before asking for another code.`, 'RESEND_TOO_SOON', {
    retryAfterSeconds: waitSeconds,
  })
}

const SIGNUP_EXPIRED_MESSAGE = 'This signup has expired. Please fill in the form again.'

async function sendCode({ email, adminName }, code) {
  const { subject, html, text } = verificationCodeEmail({ name: adminName, code, minutes: CODE_TTL_MINUTES })
  try {
    await emailClient.sendEmail({
      to: { email, name: adminName },
      sender: { name: env.email.fromName, email: env.email.fromAddress },
      subject,
      html,
      text,
      tags: ['SIGNUP_VERIFICATION'],
    })
  } catch (err) {
    console.error(`[signup-verification] send failed: ${err.message}`, { status: err.status })
    throw new ApiError(
      502,
      "We couldn't send the verification email just now. Check the address and try again in a minute.",
      'EMAIL_SEND_FAILED',
    )
  }
}

/**
 * Step 1. Holds the signup and emails a code; creates nothing. Signing up
 * again with the same email replaces the details (and the code), at most
 * once per RESEND_COOLDOWN_SECONDS. Throws EMAIL_TAKEN for an existing
 * account and EMAIL_SEND_FAILED (with nothing kept) if Brevo refuses.
 */
export async function startSignup({
  clinicName,
  adminName,
  email,
  password,
  isDoctor = false,
  termsVersion,
  termsAcceptedIp,
}) {
  await assertEmailAvailable(email)

  const existing = await PendingSignup.findOne({ email })
  const wait = secondsUntilResend(existing)
  if (wait > 0) throw tooSoon(wait)

  const code = newCode()
  const now = new Date()
  const passwordHash = await User.hashPassword(password)
  await PendingSignup.findOneAndUpdate(
    { email },
    {
      $set: {
        email,
        clinicName,
        adminName,
        passwordHash,
        isDoctor: Boolean(isDoctor),
        termsAcceptedAt: now,
        termsVersion: termsVersion || CURRENT_TERMS_VERSION,
        ...(termsAcceptedIp ? { termsAcceptedIp } : {}),
        ...codeFields(email, code, now),
      },
    },
    { upsert: true },
  )

  try {
    await sendCode({ email, adminName }, code)
  } catch (err) {
    // An address Brevo can't send to shouldn't linger as a signup.
    await PendingSignup.deleteOne({ email })
    throw err
  }
  return { email, codeExpiresInMinutes: CODE_TTL_MINUTES, resendCooldownSeconds: RESEND_COOLDOWN_SECONDS }
}

/** Emails a new code for a signup in progress (once a minute at most). */
export async function resendSignupCode(email) {
  const pending = await PendingSignup.findOne({ email })
  if (!pending || pending.deleteAt.getTime() <= Date.now()) {
    throw ApiError.badRequest(SIGNUP_EXPIRED_MESSAGE, 'SIGNUP_EXPIRED')
  }
  const wait = secondsUntilResend(pending)
  if (wait > 0) throw tooSoon(wait)

  const code = newCode()
  await PendingSignup.updateOne({ _id: pending._id }, { $set: codeFields(email, code) })
  await sendCode(pending, code)
  return { email, codeExpiresInMinutes: CODE_TTL_MINUTES, resendCooldownSeconds: RESEND_COOLDOWN_SECONDS }
}

/**
 * Step 2. Checks the code; on success creates the clinic and owner and
 * returns { clinic, user }. Every wrong guess counts against MAX_ATTEMPTS.
 */
export async function completeSignup({ email, code }) {
  const pending = await PendingSignup.findOne({ email }).select('+passwordHash +codeHash')
  if (!pending || pending.deleteAt.getTime() <= Date.now()) {
    throw ApiError.badRequest(SIGNUP_EXPIRED_MESSAGE, 'SIGNUP_EXPIRED')
  }
  if (pending.codeExpiresAt.getTime() <= Date.now()) {
    throw ApiError.badRequest('This code has expired. Ask for a new one.', 'CODE_EXPIRED')
  }
  if ((pending.attempts ?? 0) >= MAX_ATTEMPTS) {
    throw ApiError.badRequest('Too many wrong codes. Ask for a new one.', 'TOO_MANY_ATTEMPTS')
  }

  const expected = Buffer.from(pending.codeHash, 'hex')
  const given = Buffer.from(hashCode(email, code), 'hex')
  if (!crypto.timingSafeEqual(expected, given)) {
    // Atomic, so parallel guesses can't each see the same old count.
    const updated = await PendingSignup.findOneAndUpdate({ _id: pending._id }, { $inc: { attempts: 1 } }, { new: true })
    const left = Math.max(0, MAX_ATTEMPTS - (updated?.attempts ?? MAX_ATTEMPTS))
    throw ApiError.badRequest(
      left > 0
        ? `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.`
        : 'Too many wrong codes. Ask for a new one.',
      left > 0 ? 'INVALID_CODE' : 'TOO_MANY_ATTEMPTS',
    )
  }

  // Claim the row first: of two simultaneous correct submissions, only the
  // one that deletes it goes on to create the clinic.
  const claimed = await PendingSignup.findOneAndDelete({ _id: pending._id })
  if (!claimed) throw ApiError.badRequest(SIGNUP_EXPIRED_MESSAGE, 'SIGNUP_EXPIRED')

  // The address may have been taken while the code was in the inbox (a
  // staff account created with it, say).
  await assertEmailAvailable(email)
  return createClinicWithOwner({
    clinicName: pending.clinicName,
    adminName: pending.adminName,
    email,
    passwordHash: pending.passwordHash,
    isDoctor: Boolean(pending.isDoctor),
    termsAcceptedAt: pending.termsAcceptedAt,
    termsVersion: pending.termsVersion,
    termsAcceptedIp: pending.termsAcceptedIp,
  })
}
