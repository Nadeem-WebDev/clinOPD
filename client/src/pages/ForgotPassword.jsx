import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import clsx from 'clsx'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  KeyRound,
  Mail,
  MailCheck,
  PencilLine,
  RotateCw,
  ShieldCheck,
} from 'lucide-react'
import AuthLayout, {
  AuthAlert,
  AuthHeading,
  IconInput,
} from '../components/AuthLayout.jsx'
import Button from '../components/Button.jsx'
import FormField from '../components/FormField.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import * as authApi from '../api/auth.js'
import { forgotPasswordSchema, resetPasswordSchema } from '../schemas/auth.js'

function Steps({ current }) {
  const steps = ['Your email', 'Reset password']
  return (
    <ol className="mb-6 flex items-center gap-2 text-xs font-medium sm:gap-3">
      {steps.map((label, index) => {
        const done = index < current
        const active = index === current
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
            <span
              className={clsx(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold',
                done && 'bg-emerald-500 text-white',
                active && 'bg-blue-600 text-white ring-4 ring-blue-500/15',
                !done &&
                  !active &&
                  'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
              )}
            >
              {done ? <Check size={14} aria-hidden="true" /> : index + 1}
            </span>
            <span
              className={clsx(
                'truncate',
                active
                  ? 'text-gray-900 dark:text-gray-100'
                  : 'text-gray-500 dark:text-gray-400',
              )}
              aria-current={active ? 'step' : undefined}
            >
              {label}
            </span>
            {index < steps.length - 1 && (
              <span
                aria-hidden="true"
                className="h-px flex-1 bg-gray-200 dark:bg-gray-700"
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}

function ResetStep({
  email,
  resendCooldownSeconds = 60,
  codeExpiresInMinutes = 15,
  onDone,
  onChangeEmail,
}) {
  const [notice, setNotice] = useState(
    `If an account exists for ${email}, we sent a 6-digit reset code. It expires in ${codeExpiresInMinutes} minutes.`,
  )
  const [cooldown, setCooldown] = useState(resendCooldownSeconds)
  const [resending, setResending] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { code: '', newPassword: '', confirmPassword: '' },
  })

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const onSubmit = async ({ code, newPassword }) => {
    clearErrors('root')
    try {
      await authApi.resetPassword({ email, code, newPassword })
      onDone()
    } catch (err) {
      setError('root', {
        message:
          err.response?.data?.message ??
          'Something went wrong. Please try again.',
      })
    }
  }

  const onResend = async () => {
    setResending(true)
    clearErrors('root')
    setNotice(null)
    try {
      const result = await authApi.requestPasswordReset(email)
      setValue('code', '')
      setNotice(`If an account exists for ${email}, a new code is on its way.`)
      setCooldown(result?.resendCooldownSeconds ?? resendCooldownSeconds)
    } catch (err) {
      const body = err.response?.data
      if (body?.details?.retryAfterSeconds) {
        setCooldown(body.details.retryAfterSeconds)
      }
      setError('root', {
        message: body?.message ?? 'Something went wrong. Please try again.',
      })
    } finally {
      setResending(false)
    }
  }

  return (
    <div>
      <AuthHeading
        icon={MailCheck}
        title="Enter reset code"
        subtitle={
          <>
            Check{' '}
            <span className="break-all font-semibold text-gray-900 dark:text-gray-100">
              {email}
            </span>{' '}
            for your 6-digit code and choose a new password.
          </>
        }
      />

      {errors.root && (
        <AuthAlert icon={AlertTriangle}>{errors.root.message}</AuthAlert>
      )}
      {notice && !errors.root && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <MailCheck
            size={18}
            className="mt-px shrink-0"
            aria-hidden="true"
          />
          <span>{notice}</span>
        </div>
      )}

      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField name="code" label="Reset code" error={errors.code}>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="000000"
            className="form-input py-3 text-center font-mono text-xl font-semibold tracking-[0.35em] placeholder:text-gray-300 sm:text-2xl sm:tracking-[0.5em] dark:placeholder:text-gray-600"
            {...register('code', {
              onChange: (e) => {
                e.target.value = e.target.value.replace(/[^\d\s]/g, '')
              },
            })}
          />
        </FormField>

        <FormField
          name="newPassword"
          label="New password"
          hint="At least 8 characters."
          error={errors.newPassword}
        >
          <PasswordInput
            withIcon
            autoComplete="new-password"
            placeholder="Choose a new password"
            {...register('newPassword')}
          />
        </FormField>

        <FormField
          name="confirmPassword"
          label="Confirm new password"
          error={errors.confirmPassword}
        >
          <PasswordInput
            withIcon
            autoComplete="new-password"
            placeholder="Type the new password again"
            {...register('confirmPassword')}
          />
        </FormField>

        <Button
          type="submit"
          className="w-full py-2.5"
          loading={isSubmitting}
        >
          {!isSubmitting && <ShieldCheck size={16} aria-hidden="true" />}
          Reset password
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
            onClick={onChangeEmail}
            className="inline-flex min-h-6 items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <PencilLine size={14} aria-hidden="true" />
            Use a different email
          </button>
        </p>
      </div>
    </div>
  )
}

export default function ForgotPassword() {
  const { isAuthenticated } = useAuth()
  const [requested, setRequested] = useState(null)
  const [done, setDone] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm({ resolver: zodResolver(forgotPasswordSchema) })

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  const onRequestSubmit = async ({ email }) => {
    try {
      const result = await authApi.requestPasswordReset(email)
      setRequested(
        result ?? {
          email,
          codeExpiresInMinutes: 15,
          resendCooldownSeconds: 60,
        },
      )
    } catch (err) {
      setError('root', {
        message:
          err.response?.data?.message ??
          'Something went wrong. Please try again.',
      })
    }
  }

  return (
    <AuthLayout
      footer={
        done ? null : (
          <>
            Remembered your password?{' '}
            <Link
              to="/login"
              className="font-semibold text-blue-600 hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
            >
              Sign in
            </Link>
          </>
        )
      }
    >
      {done ? (
        <div className="text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
            <CheckCircle2 size={24} aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            Password updated
          </h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            Your password has been reset and any other signed-in devices have
            been signed out.
          </p>
          <Link
            to="/login"
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:bg-blue-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30"
          >
            Sign in with new password
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <Steps current={requested ? 1 : 0} />

          {requested ? (
            <ResetStep
              email={requested.email}
              resendCooldownSeconds={requested.resendCooldownSeconds}
              codeExpiresInMinutes={requested.codeExpiresInMinutes}
              onDone={() => setDone(true)}
              onChangeEmail={() => setRequested(null)}
            />
          ) : (
            <>
              <AuthHeading
                icon={KeyRound}
                title="Reset your password"
                subtitle="Enter the email address for your clinic account and we'll send you a 6-digit reset code."
              />

              {errors.root && (
                <AuthAlert icon={AlertTriangle}>
                  {errors.root.message}
                </AuthAlert>
              )}

              <form
                className="space-y-5"
                onSubmit={handleSubmit(onRequestSubmit)}
                noValidate
              >
                <FormField name="email" label="Email" error={errors.email}>
                  <IconInput
                    icon={Mail}
                    type="email"
                    autoComplete="email"
                    placeholder="you@clinic.com"
                    {...register('email')}
                  />
                </FormField>

                <Button
                  type="submit"
                  className="w-full py-2.5"
                  loading={isSubmitting}
                >
                  Send reset code
                  {!isSubmitting && (
                    <ArrowRight size={16} aria-hidden="true" />
                  )}
                </Button>
              </form>
            </>
          )}
        </>
      )}
    </AuthLayout>
  )
}
