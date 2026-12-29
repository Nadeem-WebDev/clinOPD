import { forwardRef, useEffect, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import clsx from 'clsx'
import {
  Building2,
  Clock,
  Globe,
  MapPin,
  Phone,
  Save,
  AlertTriangle,
  CheckCircle2,
  Check,
  MessageCircle,
  Mail,
  Copy,
  ExternalLink,
  ImageUp,
  Trash2,
  CreditCard,
  ChevronRight,
  Star,
  Link2,
  Bell,
  RotateCcw,
  Stethoscope,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from '../components/Button.jsx'
import FormField from '../components/FormField.jsx'
import DoctorProfileModal from '../components/DoctorProfileModal.jsx'
import LoadingState from '../components/LoadingState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import { getClinicSettings, updateClinicSettings, uploadClinicLogo, removeClinicLogo } from '../api/clinic.js'
import { getBilling } from '../api/billing.js'
import { setOwnerPracticingMode } from '../api/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import { billingSummaryLine } from '../utils/billing.js'
import { clinicSettingsFormSchema, fromClinic, toClinicPayload, DAYS_OF_WEEK, timeZoneOptions } from '../schemas/clinic.js'

const inputClass = 'form-input'

const FieldIconControl = forwardRef(function FieldIconControl(
  { icon: Icon, prefix, as: Tag = 'input', className, children, ...props },
  ref,
) {
  return (
    <div className="relative">
      {Icon && (
        <Icon
          size={16}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500"
          aria-hidden="true"
        />
      )}
      {prefix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-400 dark:text-gray-500"
        >
          {prefix}
        </span>
      )}
      <Tag
        ref={ref}
        className={clsx(
          inputClass,
          Icon && 'pl-10',
          prefix && 'pl-8',
          className,
        )}
        {...props}
      >
        {children}
      </Tag>
    </div>
  )
})

// Time inputs: two share a row on phones, fixed width from sm up.
const timeInputClass = 'form-input form-input-sm min-w-0 flex-1 sm:w-32 sm:flex-none'

// Visual track + knob for an sr-only checkbox before it (peer). Keeping the
// native checkbox lets react-hook-form's register() work unchanged.
const switchTrackClass =
  "relative h-5 w-9 shrink-0 rounded-full bg-gray-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:content-[''] peer-checked:bg-blue-600 peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 dark:bg-gray-600 dark:peer-checked:bg-blue-500 dark:peer-focus-visible:ring-offset-gray-900"

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const LOGO_MAX_BYTES = 2 * 1024 * 1024

const DAY_LABELS = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
}

const SECTIONS = [
  { id: 'details', label: 'Clinic details' },
  { id: 'branding', label: 'Branding & queue' },
  { id: 'hours', label: 'Working hours' },
  { id: 'notifications', label: 'Notifications & reviews' },
]

function SettingsCard({ id, icon: Icon, title, description, badge, className, children }) {
  return (
    <section id={id} className={clsx('form-card flex flex-col scroll-mt-4', className)}>
      <div className="mb-5 flex items-start gap-3 border-b border-gray-100 pb-4 dark:border-gray-800/80">
        {Icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:ring-blue-900/60">
            <Icon size={18} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
            {badge && <div className="shrink-0">{badge}</div>}
          </div>
          {description && (
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>
          )}
        </div>
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

function ClinicLogoSection({ clinic }) {
  const queryClient = useQueryClient()
  const fileInputRef = useRef(null)
  const [error, setError] = useState(null)

  const onSuccess = (updated) => {
    setError(null)
    queryClient.setQueryData(['clinic', 'settings'], updated)
  }
  const onError = (err) => setError(err.response?.data?.message ?? 'Something went wrong. Please try again.')

  const uploadMutation = useMutation({ mutationFn: uploadClinicLogo, onSuccess, onError })
  const removeMutation = useMutation({ mutationFn: removeClinicLogo, onSuccess, onError })
  const busy = uploadMutation.isPending || removeMutation.isPending

  const onFileChosen = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!LOGO_TYPES.includes(file.type)) {
      setError('Only PNG, JPG, and WebP images are allowed.')
      return
    }
    if (file.size > LOGO_MAX_BYTES) {
      setError('That image is over 2MB. Please choose a smaller one.')
      return
    }
    uploadMutation.mutate(file)
  }

  return (
    <SettingsCard
      id="branding"
      icon={ImageUp}
      title="Clinic logo"
      description="Shown in the app, waiting-room screen, and PDFs."
      badge={
        <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          Saves instantly
        </span>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3.5 rounded-xl border border-gray-200/80 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-gray-950/40">
          <div
            className={clsx(
              'flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm sm:h-20 sm:w-20',
              clinic?.logoUrl
                ? 'border border-gray-200 dark:border-gray-700'
                : 'border border-dashed border-gray-300 dark:border-gray-700',
            )}
          >
            {clinic?.logoUrl ? (
              <img src={clinic.logoUrl} alt={`${clinic.name} logo`} className="h-full w-full object-contain p-1.5" />
            ) : (
              <span aria-hidden="true" className="text-2xl font-semibold text-gray-300 dark:text-gray-500">
                {(clinic?.name ?? '?').trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
              {clinic?.logoUrl ? 'Current logo' : 'No logo uploaded'}
            </p>
            <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              PNG, JPG, or WebP up to 2MB. Square logo on a transparent or white background works best.
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={LOGO_TYPES.join(',')}
          aria-label="Clinic logo file"
          className="sr-only"
          onChange={onFileChosen}
        />

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            loading={uploadMutation.isPending}
            disabled={busy}
            className="flex-1 whitespace-nowrap px-3"
          >
            <ImageUp size={16} aria-hidden="true" />
            {clinic?.logoUrl ? 'Change logo' : 'Upload logo'}
          </Button>
          {clinic?.logoUrl && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => removeMutation.mutate()}
              loading={removeMutation.isPending}
              disabled={busy}
              className="flex-1 whitespace-nowrap px-3 text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-300"
            >
              <Trash2 size={16} aria-hidden="true" />
              Remove
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </SettingsCard>
  )
}

function SubscriptionLink() {
  const { data: billing } = useQuery({ queryKey: ['billing'], queryFn: getBilling, staleTime: 5 * 60 * 1000 })
  const needsAttention = billing?.status === 'past_due' || billing?.status === 'expired'

  return (
    <Link
      to="/settings/subscription"
      className={clsx(
        'group flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 shadow-sm transition duration-150',
        needsAttention
          ? 'border-amber-300 bg-amber-50/70 hover:border-amber-400 dark:border-amber-800/80 dark:bg-amber-950/30 dark:hover:border-amber-700'
          : 'border-gray-200/80 bg-white hover:border-blue-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-blue-800',
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={clsx(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
            needsAttention
              ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300'
              : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
          )}
        >
          <CreditCard size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">Subscription</span>
          <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
            {billing ? billingSummaryLine(billing) : 'Loading…'}
          </span>
        </span>
      </span>
      <ChevronRight
        size={16}
        className="shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400"
        aria-hidden="true"
      />
    </Link>
  )
}

function NotificationChannelCard({
  id,
  headingId,
  name,
  title,
  icon: Icon,
  accent,
  enabled,
  toggleLabel,
  description,
  footnote,
  register,
}) {
  const isEmerald = accent === 'emerald'
  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className={clsx(
        'flex flex-col justify-between rounded-xl border p-4 transition-colors',
        enabled
          ? isEmerald
            ? 'border-emerald-200 bg-emerald-50/30 dark:border-emerald-900/60 dark:bg-emerald-950/20'
            : 'border-blue-200 bg-blue-50/30 dark:border-blue-900/60 dark:bg-blue-950/20'
          : 'border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900/60',
      )}
    >
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={clsx(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                isEmerald
                  ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900/60'
                  : 'bg-blue-50 text-blue-600 ring-1 ring-blue-200/70 dark:bg-blue-950/60 dark:text-blue-400 dark:ring-blue-900/60',
              )}
            >
              <Icon size={15} aria-hidden="true" />
            </span>
            <h3 id={headingId} className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {title}
            </h3>
          </div>
          <span
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
              enabled
                ? isEmerald
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
            )}
          >
            <span
              aria-hidden="true"
              className={clsx(
                'h-1.5 w-1.5 rounded-full',
                enabled ? (isEmerald ? 'bg-emerald-500' : 'bg-blue-500') : 'bg-gray-400 dark:bg-gray-500',
              )}
            />
            {enabled ? 'Active' : 'Off'}
          </span>
        </div>

        <label
          htmlFor={id}
          className="flex cursor-pointer items-start justify-between gap-3 text-sm font-medium text-gray-800 dark:text-gray-200"
        >
          <span className="min-w-0">
            {toggleLabel}
            <span className="mt-1 block text-xs font-normal leading-relaxed text-gray-500 dark:text-gray-400">
              {description}
            </span>
          </span>
          <input id={id} type="checkbox" className="peer sr-only" {...register(name)} />
          <span aria-hidden="true" className={clsx(switchTrackClass, 'mt-0.5')} />
        </label>
      </div>

      <p className="mt-3.5 rounded-lg bg-gray-50/90 px-3 py-2 text-xs leading-relaxed text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
        {footnote}
      </p>
    </div>
  )
}

function PracticingDoctorCard() {
  const queryClient = useQueryClient()
  const { user, updateUser } = useAuth()
  const [error, setError] = useState(null)
  const [errorCode, setErrorCode] = useState(null)
  const [profileOpen, setProfileOpen] = useState(false)

  const isDoctor = Boolean(user?.isDoctor)

  const mutation = useMutation({
    mutationFn: setOwnerPracticingMode,
    onSuccess: (updatedUser) => {
      updateUser?.(updatedUser)
      queryClient.setQueryData(['auth', 'me'], updatedUser)
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      queryClient.invalidateQueries({ queryKey: ['billing'] })
      setError(null)
      setErrorCode(null)
    },
    onError: (err) => {
      const body = err?.response?.data
      setError(body?.message ?? 'Could not update practicing mode. Please try again.')
      setErrorCode(body?.code ?? null)
    },
  })

  if (user?.role !== 'owner') return null

  return (
    <section
      aria-labelledby="practicing-doctor-heading"
      className="form-card scroll-mt-4"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:ring-blue-900/60">
            <Stethoscope size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="practicing-doctor-heading"
              className="text-base font-semibold text-gray-900 dark:text-gray-100"
            >
              Practicing mode
            </h2>
            <label
              htmlFor="owner-is-doctor"
              className="mt-1.5 flex cursor-pointer items-center gap-3 text-sm font-medium text-gray-900 dark:text-gray-100"
            >
              <input
                id="owner-is-doctor"
                type="checkbox"
                role="switch"
                checked={isDoctor}
                disabled={mutation.isPending}
                onChange={(e) => {
                  setError(null)
                  setErrorCode(null)
                  mutation.mutate(e.target.checked)
                }}
                className="peer sr-only"
              />
              <span aria-hidden="true" className={switchTrackClass} />
              <span>I also practice as a doctor</span>
            </label>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              Adds your name to appointment, queue, and prescription doctor pickers, unlocks your doctor profile &amp; Rx signature, and counts as 1 doctor toward your plan limit.
            </p>
          </div>
        </div>

        {isDoctor && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setProfileOpen(true)}
            className="w-full shrink-0 sm:w-auto"
          >
            <Stethoscope size={15} aria-hidden="true" />
            My doctor profile
          </Button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {errorCode === 'PLAN_LIMIT' && (
            <Link
              to="/settings/subscription"
              className="shrink-0 font-semibold text-red-800 underline hover:no-underline dark:text-red-200"
            >
              View plans
            </Link>
          )}
        </div>
      )}

      {isDoctor && user?._id && (
        <DoctorProfileModal
          open={profileOpen}
          doctorId={user._id}
          onClose={() => setProfileOpen(false)}
        />
      )}
    </section>
  )
}

export default function Settings() {
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState(null)
  const [saved, setSaved] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [activeSection, setActiveSection] = useState('details')

  const {
    data: clinic,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['clinic', 'settings'],
    queryFn: getClinicSettings,
  })

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(clinicSettingsFormSchema) })

  const selectedTimezone = watch('timezone')
  const watchedHours = watch('workingHours')
  const whatsappEnabled = Boolean(watch('whatsappEnabled'))
  const emailEnabled = Boolean(watch('emailEnabled'))
  const reviewLinkValue = watch('googleReviewLink') ?? ''

  const openDaysCount = Array.isArray(watchedHours) ? watchedHours.filter((wh) => wh?.isOpen).length : 0
  const activeChannelsCount = Number(whatsappEnabled) + Number(emailEnabled)
  const hasValidReviewUrl = /^https?:\/\/.+/i.test(reviewLinkValue.trim())

  // Show local time in the chosen zone so a wrong selection stands out immediately.
  let localTimeNow = null
  const timezoneHint =
    'Decides which day counts as "today" for the queue, token numbers, dashboard and reports.'
  if (selectedTimezone) {
    try {
      localTimeNow = new Intl.DateTimeFormat(undefined, {
        timeZone: selectedTimezone,
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date())
    } catch {
      // Unknown to this browser - the server still validates it on save.
    }
  }

  // keepDirtyValues: uploading/removing the logo updates the cached clinic
  // query and must not wipe unsaved edits in the form.
  useEffect(() => {
    if (clinic) reset(fromClinic(clinic), { keepDirtyValues: true })
  }, [clinic, reset])

  const mutation = useMutation({
    mutationFn: updateClinicSettings,
    onSuccess: (updated) => {
      queryClient.setQueryData(['clinic', 'settings'], updated)
      reset(fromClinic(updated))
      setSaved(true)
    },
  })

  const onSubmit = async (values) => {
    setServerError(null)
    setSaved(false)
    try {
      await mutation.mutateAsync(toClinicPayload(values))
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Something went wrong. Please try again.')
    }
  }

  const publicQueueUrl = clinic?.slug ? `${window.location.origin}/q/${clinic.slug}` : ''

  const copyPublicQueueUrl = async () => {
    if (!publicQueueUrl) return
    try {
      await navigator.clipboard.writeText(publicQueueUrl)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 3000)
    } catch {
      setLinkCopied(false)
    }
  }

  const jumpToSection = (id) => {
    setActiveSection(id)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (isLoading) return <LoadingState label="Loading clinic settings…" />
  if (isError) return <ErrorState onRetry={refetch} />

  return (
    <div className="w-full space-y-6">
      {/* Full-width page header matching Reports / Dashboard */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-gray-100">
            <Building2 size={22} className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            Clinic Settings
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage your clinic profile, operating hours, patient notifications, and public links.
          </p>
        </div>
        <div className="w-full shrink-0 sm:w-72">
          <SubscriptionLink />
        </div>
      </div>

      {/* Horizontal jump bar styled like Reports' Tabs strip (tablet/desktop only) */}
      <nav
        aria-label="Settings sections"
        className="hidden border-b border-gray-200 md:flex dark:border-gray-800"
      >
        {SECTIONS.map(({ id, label }) => {
          const active = activeSection === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => jumpToSection(id)}
              className={clsx(
                'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200',
              )}
            >
              {label}
            </button>
          )
        })}
      </nav>

      <PracticingDoctorCard />

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        {saved && !isDirty && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>Clinic settings saved.</span>
          </div>
        )}

        {/* Row 1: Clinic details (8 cols) + Logo & Patient queue link (4 cols) */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <SettingsCard
            id="details"
            icon={Building2}
            title="Clinic details"
            description="Used on prescriptions, bills, notification messages, and daily scheduling."
            className="xl:col-span-8"
          >
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4">
                <FormField name="name" label="Clinic name" error={errors.name}>
                  <FieldIconControl
                    icon={Building2}
                    placeholder="Sunrise Family Clinic"
                    {...register('name')}
                  />
                </FormField>

                <FormField name="address" label="Address" error={errors.address}>
                  <FieldIconControl
                    icon={MapPin}
                    placeholder="Street, area, city, PIN code"
                    {...register('address')}
                  />
                </FormField>
              </div>

              <div className="border-t border-gray-100 pt-5 dark:border-gray-800/80">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Contact
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    name="phone"
                    label="Contact phone"
                    error={errors.phone}
                  >
                    <FieldIconControl
                      icon={Phone}
                      type="tel"
                      placeholder="+91 98765 43210"
                      {...register('phone')}
                    />
                  </FormField>

                  <FormField
                    name="email"
                    label="Contact email"
                    hint="Printed on prescriptions and bills. Patients’ replies to notification emails come here."
                    error={errors.email}
                  >
                    <FieldIconControl
                      icon={Mail}
                      type="email"
                      placeholder="clinic@example.com"
                      {...register('email')}
                    />
                  </FormField>
                </div>
              </div>

              <div className="border-t border-gray-100 pt-5 dark:border-gray-800/80">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Billing &amp; scheduling
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    name="defaultConsultationFee"
                    label="Default consultation fee (₹)"
                    hint="Pre-filled when creating an invoice for a visit."
                    error={errors.defaultConsultationFee}
                  >
                    <FieldIconControl
                      prefix="₹"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="500"
                      {...register('defaultConsultationFee')}
                    />
                  </FormField>

                  <div className="space-y-2">
                    <FormField
                      name="timezone"
                      label="Time zone"
                      error={errors.timezone}
                      hint={timezoneHint}
                    >
                      <FieldIconControl
                        as="select"
                        icon={Globe}
                        {...register('timezone')}
                      >
                        {timeZoneOptions(clinic?.timezone).map((tz) => (
                          <option key={tz} value={tz}>
                            {tz.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </FieldIconControl>
                    </FormField>
                    {localTimeNow && (
                      <p className="inline-flex items-center gap-1.5 rounded-lg bg-gray-50 px-2.5 py-1 text-xs text-gray-600 ring-1 ring-inset ring-gray-200/80 dark:bg-gray-800/60 dark:text-gray-300 dark:ring-gray-700/60">
                        <Clock
                          size={12}
                          className="shrink-0 text-blue-600 dark:text-blue-400"
                          aria-hidden="true"
                        />
                        <span>Current local time: {localTimeNow}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </SettingsCard>

          <div className="flex flex-col gap-6 xl:col-span-4">
            <ClinicLogoSection clinic={clinic} />

            <SettingsCard
              icon={Link2}
              title="Patient queue link"
              description="Open on your waiting-room TV or share with patients to follow the live queue without signing in."
              className="flex-1"
            >
              <div className="space-y-3">
                <input
                  aria-label="Patient queue link"
                  readOnly
                  value={publicQueueUrl}
                  className="form-input w-full bg-gray-50 font-mono text-xs text-gray-700 dark:bg-gray-950/60 dark:text-gray-300"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={copyPublicQueueUrl}
                    disabled={!publicQueueUrl}
                    className="flex-1"
                  >
                    {linkCopied ? (
                      <Check size={16} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy size={16} aria-hidden="true" />
                    )}
                    {linkCopied ? 'Copied' : 'Copy link'}
                  </Button>
                  <a
                    href={publicQueueUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Open patient queue link"
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-800 shadow-sm shadow-gray-900/[0.03] transition duration-150 hover:border-gray-300 hover:bg-gray-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-gray-400/25 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:border-gray-600 dark:hover:bg-gray-700"
                  >
                    <ExternalLink size={16} aria-hidden="true" />
                    Open
                  </a>
                </div>
                {linkCopied && (
                  <p role="status" className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    Link copied.
                  </p>
                )}
              </div>
            </SettingsCard>
          </div>
        </div>

        {/* Row 2: Working hours (6 cols) + Notifications & Google Review link (6 cols) */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <SettingsCard
            id="hours"
            icon={Clock}
            title="Working hours"
            description="Set your weekly OPD schedule. Switching a day off keeps its previous times saved."
            badge={
              <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                {openDaysCount} of 7 days open
              </span>
            }
            className="xl:col-span-6"
          >
            <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200/80 dark:divide-gray-800/80 dark:border-gray-800">
              {DAYS_OF_WEEK.map((day, index) => {
                const isOpen = watch(`workingHours.${index}.isOpen`)
                const closeTimeError = errors.workingHours?.[index]?.closeTime
                return (
                  <div
                    key={day}
                    className={clsx(
                      'flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-3.5 py-3 transition-colors sm:px-4',
                      isOpen
                        ? 'bg-white dark:bg-gray-900'
                        : 'bg-gray-50/70 dark:bg-gray-950/40',
                    )}
                  >
                    <label className="flex flex-1 cursor-pointer items-center gap-3 py-1 text-sm font-medium text-gray-800 dark:text-gray-200 sm:w-40 sm:flex-none">
                      <input
                        type="checkbox"
                        role="switch"
                        className="peer sr-only"
                        {...register(`workingHours.${index}.isOpen`)}
                      />
                      <span aria-hidden="true" className={switchTrackClass} />
                      <span className={clsx(!isOpen && 'text-gray-500 dark:text-gray-400')}>
                        {DAY_LABELS[day]}
                      </span>
                    </label>

                    {/* Closed days unmount their time inputs; react-hook-form retains the stored times. */}
                    {isOpen ? (
                      <div className="flex w-full items-center gap-2 sm:w-auto">
                        <input
                          type="time"
                          aria-label={`${DAY_LABELS[day]} opening time`}
                          className={timeInputClass}
                          {...register(`workingHours.${index}.openTime`)}
                        />
                        <span className="text-sm text-gray-400 dark:text-gray-500" aria-hidden="true">
                          &ndash;
                        </span>
                        <input
                          type="time"
                          aria-label={`${DAY_LABELS[day]} closing time`}
                          className={timeInputClass}
                          {...register(`workingHours.${index}.closeTime`)}
                        />
                      </div>
                    ) : (
                      <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                        Closed
                      </span>
                    )}

                    {closeTimeError && (
                      <p className="form-error w-full">{closeTimeError.message}</p>
                    )}
                  </div>
                )
              })}
            </div>
          </SettingsCard>

          <div id="notifications" className="flex scroll-mt-4 flex-col gap-6 xl:col-span-6">
            <SettingsCard
              icon={Bell}
              title="Patient notifications"
              description="Automated booking, day-before reminder, queue, and prescription/receipt updates."
              badge={
                <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                  {activeChannelsCount} of 2 active
                </span>
              }
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                <NotificationChannelCard
                  id="whatsappEnabled"
                  headingId="whatsapp-channel-heading"
                  name="whatsappEnabled"
                  title="WhatsApp"
                  icon={MessageCircle}
                  accent="emerald"
                  enabled={whatsappEnabled}
                  toggleLabel="Send updates to patients on WhatsApp"
                  description="Patients who reply STOP are opted out automatically."
                  footnote="Number and Meta templates are managed centrally. Contact support if messages don’t arrive."
                  register={register}
                />

                <NotificationChannelCard
                  id="emailEnabled"
                  headingId="email-channel-heading"
                  name="emailEnabled"
                  title="Email"
                  icon={Mail}
                  accent="blue"
                  enabled={emailEnabled}
                  toggleLabel="Send updates to patients by email"
                  description="Sent to patients with an email on file; includes an unsubscribe link."
                  footnote="Sent in your clinic’s name; replies go to your Contact email. Contact support if messages don’t arrive."
                  register={register}
                />
              </div>
            </SettingsCard>

            <SettingsCard
              icon={Star}
              title="Google Review link"
              description="Included in automated post-visit WhatsApp messages asking patients to share their experience."
              className="flex-1"
            >
              <FormField
                name="googleReviewLink"
                label="Google Review URL"
                hint="Find it in Google Maps → Share → “Get more reviews” (e.g. https://g.page/your-clinic/review)."
                error={errors.googleReviewLink}
              >
                <input
                  type="url"
                  className={inputClass}
                  placeholder="https://g.page/your-clinic/review"
                  {...register('googleReviewLink')}
                />
              </FormField>

              {hasValidReviewUrl && (
                <div className="mt-3 flex justify-end">
                  <a
                    href={reviewLinkValue.trim()}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Test review link
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                </div>
              )}
            </SettingsCard>
          </div>
        </div>

        {/* Full-width sticky action bar */}
        <div className="sticky bottom-0 z-10 pt-1">
          <div
            className={clsx(
              'flex flex-col gap-3 rounded-2xl border px-4 py-3 shadow-lg backdrop-blur-md transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5',
              isDirty
                ? 'border-blue-200 bg-white/95 shadow-blue-950/10 dark:border-blue-900/70 dark:bg-gray-900/95 dark:shadow-black/40'
                : 'border-gray-200/80 bg-white/95 shadow-gray-900/5 dark:border-gray-800 dark:bg-gray-900/95 dark:shadow-black/30',
            )}
          >
            <div className="flex items-center gap-2 text-sm">
              <span
                aria-hidden="true"
                className={clsx(
                  'h-2 w-2 shrink-0 rounded-full',
                  isDirty ? 'bg-amber-500' : 'bg-emerald-500',
                )}
              />
              <span className="text-gray-600 dark:text-gray-300">
                {isDirty ? 'You have unsaved changes' : 'All settings are up to date'}
              </span>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              {isDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (clinic) reset(fromClinic(clinic))
                    setServerError(null)
                    setSaved(false)
                  }}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Discard
                </Button>
              )}
              <Button type="submit" loading={isSubmitting} className="w-full sm:w-auto">
                <Save size={16} aria-hidden="true" />
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
