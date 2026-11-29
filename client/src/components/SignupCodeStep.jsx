import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  MailCheck,
  RotateCw,
  ShieldCheck,
  PencilLine,
} from 'lucide-react'
import Button from './Button.jsx'
import { AuthAlert, AuthHeading } from './AuthLayout.jsx'
import * as authApi from '../api/auth.js'

// Step 2 of clinic signup (README "Signup email verification"): the server
// emailed a 6-digit code and is holding the signup - nothing is created
// until the code is entered here. On success the clinic exists and the
// owner is signed in; onVerified receives the new user.
export default function SignupCodeStep({
  email,
  resendCooldownSeconds = 60,
  codeExpiresInMinutes = 15,
  onVerified,
  onChangeDetails,
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  // The code was sent a moment ago, so a new one isn't offered at once.
  const [cooldown, setCooldown] = useState(resendCooldownSeconds)
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const onSubmit = async (event) => {
    event.preventDefault()
    const digits = code.replace(/\s+/g, '')
    if (!/^\d{6}$/.test(digits)) {
      setError('Enter the 6-digit code from the email.')
      return
    }
    setVerifying(true)
    setError(null)
    setNotice(null)
    try {
      const user = await authApi.completeSignup({ email, code: digits })
      onVerified(user)
    } catch (err) {
      setError(
        err.response?.data?.message ??
          'Something went wrong. Please try again.',
      )
      setVerifying(false)
    }
  }

  const onResend = async () => {
    setResending(true)
    setError(null)
    setNotice(null)
    try {
      const result = await authApi.resendSignupCode(email)
      setCode('')
      setNotice(`A new code is on its way to ${email}.`)
      setCooldown(result.resendCooldownSeconds ?? resendCooldownSeconds)
    } catch (err) {
      const body = err.response?.data
      if (body?.details?.retryAfterSeconds) {
        setCooldown(body.details.retryAfterSeconds)
      }
      setError(body?.message ?? 'Something went wrong. Please try again.')
    } finally {
      setResending(false)
    }
  }

  return (
    <div>
      <AuthHeading
        icon={MailCheck}
        title="Check your email"
        subtitle={
          <>
            We sent a 6-digit code to{' '}
            <span className="break-all font-semibold text-gray-900 dark:text-gray-100">
              {email}
            </span>
            . Enter it to create your clinic. The code expires after{' '}
            {codeExpiresInMinutes} minutes.
          </>
        }
      />

      {error && <AuthAlert icon={AlertTriangle}>{error}</AuthAlert>}
      {notice && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <MailCheck size={18} className="mt-px shrink-0" aria-hidden="true" />
          {notice}
        </div>
      )}

      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="code" className="form-label">
            Verification code
          </label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ''))}
            aria-invalid={Boolean(error)}
            className="form-input py-3.5 text-center font-mono text-2xl font-semibold tracking-[0.5em] placeholder:text-gray-300 dark:placeholder:text-gray-600"
          />
        </div>
        <Button type="submit" className="w-full py-2.5" loading={verifying}>
          {!verifying && <ShieldCheck size={16} aria-hidden="true" />}
          Verify and create clinic
        </Button>
      </form>

      <div className="mt-6 space-y-3 border-t border-gray-100 pt-5 text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400">
        <p className="flex flex-wrap items-center gap-x-1">
          Didn&apos;t get it? Check your spam folder, or
          <button
            type="button"
            onClick={onResend}
            disabled={resending || cooldown > 0}
            className="inline-flex min-h-6 items-center gap-1 font-semibold text-blue-600 hover:underline disabled:cursor-not-allowed disabled:text-gray-400 disabled:no-underline dark:text-blue-400 dark:disabled:text-gray-500"
          >
            <RotateCw
              size={14}
              className={resending ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
            {cooldown > 0
              ? `send a new code in ${cooldown}s`
              : 'send a new code'}
          </button>
        </p>
        <p className="flex flex-wrap items-center gap-x-1">
          Wrong email address?
          <button
            type="button"
            onClick={onChangeDetails}
            className="inline-flex min-h-6 items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <PencilLine size={14} aria-hidden="true" />
            Change your details
          </button>
        </p>
      </div>
    </div>
  )
}
