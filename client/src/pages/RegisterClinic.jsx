import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  Mail,
  Stethoscope,
  UserCog,
  UserRound,
} from 'lucide-react'
import AuthLayout, {
  AuthAlert,
  AuthHeading,
  IconInput,
} from '../components/AuthLayout.jsx'
import Button from '../components/Button.jsx'
import FormField from '../components/FormField.jsx'
import PasswordInput from '../components/PasswordInput.jsx'
import SignupCodeStep from '../components/SignupCodeStep.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { registerClinicSchema } from '../schemas/auth.js'
import apiClient from '../api/client.js'

const FIELDS = [
  {
    name: 'clinicName',
    label: 'Clinic name',
    icon: Building2,
    autoComplete: 'organization',
    placeholder: 'Sunrise Family Clinic',
  },
  {
    name: 'adminName',
    label: 'Your name',
    icon: UserRound,
    autoComplete: 'name',
    placeholder: 'Asha Mehta',
  },
  {
    name: 'email',
    label: 'Email',
    icon: Mail,
    type: 'email',
    autoComplete: 'email',
    placeholder: 'you@clinic.com',
  },
]

const STRENGTH = [
  {
    label: 'Too short',
    bar: 'bg-red-500',
    text: 'text-red-600 dark:text-red-400',
  },
  {
    label: 'Weak',
    bar: 'bg-orange-500',
    text: 'text-orange-600 dark:text-orange-400',
  },
  {
    label: 'Fair',
    bar: 'bg-amber-500',
    text: 'text-amber-600 dark:text-amber-400',
  },
  {
    label: 'Good',
    bar: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    label: 'Strong',
    bar: 'bg-emerald-600',
    text: 'text-emerald-700 dark:text-emerald-400',
  },
]

// A rough guide for the owner, not a rule: the only rule is the schema's
// 8-character minimum. 0 = under 8 characters, then one point each for
// 12+ characters, mixed case, a digit and a symbol (capped at 4).
function passwordScore(password) {
  if (password.length < 8) return 0
  let score = 1
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1
  return Math.min(score, 4)
}

function PasswordStrength({ password }) {
  if (!password) {
    return <p className="form-hint">At least 8 characters.</p>
  }
  const score = passwordScore(password)
  const { label, bar, text } = STRENGTH[score]
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={clsx(
              'h-1.5 flex-1 rounded-full transition-colors',
              step <= Math.max(score, 1) ? bar : 'bg-gray-200 dark:bg-gray-700',
            )}
          />
        ))}
      </div>
      <p className={clsx('mt-1.5 text-xs font-medium', text)}>
        Password strength: {label}
      </p>
    </div>
  )
}

// Two steps: details, then the emailed code (README "Signup email
// verification"). Nothing is created until step 2 succeeds.
function Steps({ current }) {
  const steps = ['Your details', 'Verify email']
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

export default function RegisterClinic() {
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
    setError,
  } = useForm({
    resolver: zodResolver(registerClinicSchema),
    defaultValues: { isDoctor: false, acceptedTerms: false },
  })

  // Set when the server emailed a code instead of creating the clinic
  // (202): { email, resendCooldownSeconds, codeExpiresInMinutes }.
  const [pending, setPending] = useState(null)

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  const isDoctorChecked = Boolean(watch('isDoctor'))

  const signedIn = (user) => {
    queryClient.setQueryData(['auth', 'me'], user)
    navigate('/dashboard', { replace: true })
  }

  const onSubmit = async ({
    clinicName,
    adminName,
    email,
    password,
    isDoctor,
    acceptedTerms,
  }) => {
    try {
      const { data } = await apiClient.post('/auth/register-clinic', {
        clinicName,
        adminName,
        email,
        password,
        isDoctor: Boolean(isDoctor),
        acceptedTerms,
      })
      if (data.data.verificationRequired) {
        setPending(data.data)
      } else {
        signedIn(data.data.user)
      }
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
      maxWidth={pending ? 'max-w-[26rem]' : 'max-w-2xl'}
      footer={
        pending ? null : (
          <>
            Already have an account?{' '}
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
      <Steps current={pending ? 1 : 0} />

      {/* Step 2: the form's values stay in react-hook-form while it's
          hidden, so "Change your details" brings them back. */}
      {pending ? (
        <SignupCodeStep
          email={pending.email}
          resendCooldownSeconds={pending.resendCooldownSeconds}
          codeExpiresInMinutes={pending.codeExpiresInMinutes}
          onVerified={signedIn}
          onChangeDetails={() => setPending(null)}
        />
      ) : (
        <>
          <AuthHeading
            title="Set up your clinic"
            subtitle="Creates your clinic and your owner account. 14-day free trial, no card needed."
          />

          {errors.root && (
            <AuthAlert icon={AlertTriangle}>{errors.root.message}</AuthAlert>
          )}

          <form
            className="space-y-5"
            onSubmit={handleSubmit(onSubmit)}
            noValidate
          >
            {FIELDS.slice(0, 1).map(
              ({
                name,
                label,
                icon,
                type = 'text',
                autoComplete,
                placeholder,
              }) => (
                <FormField
                  key={name}
                  name={name}
                  label={label}
                  error={errors[name]}
                >
                  <IconInput
                    icon={icon}
                    type={type}
                    autoComplete={autoComplete}
                    placeholder={placeholder}
                    {...register(name)}
                  />
                </FormField>
              ),
            )}

            <div role="radiogroup" aria-labelledby="owner-role-label">
              <span
                id="owner-role-label"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                How will you use clinOPD?
              </span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  {
                    value: false,
                    title: 'Owner / Manager',
                    desc: 'Staff, billing & doctors',
                    Icon: UserCog,
                  },
                  {
                    value: true,
                    title: 'Practicing doctor',
                    desc: 'See patients & write Rx',
                    Icon: Stethoscope,
                  },
                ].map(({ value, title, desc, Icon }) => {
                  const active = isDoctorChecked === value
                  return (
                    <label
                      key={title}
                      className="relative block cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="ownerRole"
                        value={value ? 'doctor' : 'owner'}
                        checked={active}
                        onChange={() =>
                          setValue('isDoctor', value, { shouldDirty: true })
                        }
                        className="peer sr-only"
                      />
                      <span
                        className={clsx(
                          'flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-gray-900',
                          active
                            ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/30 dark:border-blue-500 dark:bg-blue-950/40 dark:ring-blue-500/30'
                            : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900/50 dark:hover:border-gray-700 dark:hover:bg-gray-900',
                        )}
                      >
                        <span
                          className={clsx(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors',
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
                          )}
                        >
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={clsx(
                              'block text-sm font-semibold leading-tight',
                              active
                                ? 'text-blue-900 dark:text-blue-100'
                                : 'text-gray-900 dark:text-gray-100',
                            )}
                          >
                            {title}
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-gray-500 dark:text-gray-400">
                            {desc}
                          </span>
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
              {FIELDS.slice(1).map(
                ({
                  name,
                  label,
                  icon,
                  type = 'text',
                  autoComplete,
                  placeholder,
                }) => (
                  <FormField
                    key={name}
                    name={name}
                    label={label}
                    hint={
                      name === 'adminName' && isDoctorChecked
                        ? 'Leave out "Dr." — added automatically.'
                        : undefined
                    }
                    error={errors[name]}
                  >
                    <IconInput
                      icon={icon}
                      type={type}
                      autoComplete={autoComplete}
                      placeholder={placeholder}
                      {...register(name)}
                    />
                  </FormField>
                ),
              )}
            </div>
            <div>
              <FormField
                name="password"
                label="Password"
                error={errors.password}
              >
                <PasswordInput
                  withIcon
                  autoComplete="new-password"
                  placeholder="Choose a password"
                  {...register('password')}
                />
              </FormField>
              {!errors.password && (
                <PasswordStrength password={watch('password') ?? ''} />
              )}
            </div>
            <div>
              <label
                htmlFor="acceptedTerms"
                className={clsx(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs leading-relaxed transition-colors',
                  errors.acceptedTerms
                    ? 'border-red-300 bg-red-50/60 text-gray-700 dark:border-red-900/70 dark:bg-red-950/30 dark:text-gray-300'
                    : 'border-gray-200 bg-gray-50 text-gray-600 hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900/70 dark:text-gray-400 dark:hover:border-gray-700',
                )}
              >
                <input
                  id="acceptedTerms"
                  type="checkbox"
                  aria-describedby={
                    errors.acceptedTerms
                      ? 'acceptedTerms-error'
                      : 'acceptedTerms-hint'
                  }
                  aria-invalid={errors.acceptedTerms ? true : undefined}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-950"
                  {...register('acceptedTerms')}
                />
                <span>
                  <span className="font-medium text-gray-900 dark:text-gray-100">
                    I agree to the{' '}
                    <Link
                      to="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Terms &amp; Conditions
                    </Link>{' '}
                    and{' '}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Privacy Policy
                    </Link>
                    .
                  </span>
                  <span
                    id="acceptedTerms-hint"
                    className="mt-1 block text-gray-500 dark:text-gray-400"
                  >
                    14-day free trial, documentation tool only (not medical
                    advice), and clinic-isolated patient records.
                  </span>
                </span>
              </label>
              {errors.acceptedTerms && (
                <p
                  id="acceptedTerms-error"
                  className="form-error mt-1.5"
                  role="alert"
                >
                  <AlertCircle
                    size={14}
                    className="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {errors.acceptedTerms.message}
                </p>
              )}
            </div>
            <Button
              type="submit"
              className="w-full py-2.5"
              loading={isSubmitting}
            >
              Create clinic
              {!isSubmitting && <ArrowRight size={16} aria-hidden="true" />}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
