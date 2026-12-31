import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Ban,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  History,
  KeyRound,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  SlidersHorizontal,
  AlertTriangle,
  Users,
} from 'lucide-react'
import PatientAvatar from '../../components/PatientAvatar.jsx'
import Button from '../../components/Button.jsx'
import Modal from '../../components/Modal.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import StatCard from '../../components/StatCard.jsx'
import StatusBadge from '../../components/StatusBadge.jsx'
import LoadingState from '../../components/LoadingState.jsx'
import ErrorState from '../../components/ErrorState.jsx'
import {
  getPlatformClinic,
  suspendClinic,
  unsuspendClinic,
  resetStaffPassword,
} from '../../api/platform.js'
import { formatDate, formatDateTime, timeAgo } from './format.js'
import PlatformBillingCard from './PlatformBillingCard.jsx'
import PlatformFeaturesCard from './PlatformFeaturesCard.jsx'

const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Admin',
  doctor: 'Doctor',
  receptionist: 'Receptionist',
  nurse: 'Nurse',
}

// "APPOINTMENT_NO_SHOW" -> "Appointment no show"
function humanize(action) {
  const words = action.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const errorMessage = (err) =>
  err.response?.data?.message ?? 'Something went wrong. Please try again.'

function Card({ icon: Icon, title, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm sm:p-5 dark:border-gray-800 dark:bg-gray-900/90">
      <h2 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-semibold text-gray-900 dark:border-gray-800/80 dark:text-gray-100">
        {Icon && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <Icon size={15} aria-hidden="true" />
          </span>
        )}
        {title}
      </h2>
      {children}
    </section>
  )
}

function InfoRow({ icon: Icon, label, children, fallback = 'Not added' }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className="flex shrink-0 items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
        {Icon && (
          <Icon
            size={14}
            className="shrink-0 text-gray-400 dark:text-gray-500"
            aria-hidden="true"
          />
        )}
        {label}
      </dt>
      <dd className="min-w-0 break-words text-right text-sm text-gray-900 dark:text-gray-100">
        {children || (
          <span className="text-xs text-gray-400 dark:text-gray-500">
            {fallback}
          </span>
        )}
      </dd>
    </div>
  )
}

function TogglePill({ enabled }) {
  return (
    <span
      className={
        enabled
          ? 'inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-400/20'
          : 'inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/15 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700'
      }
    >
      {enabled ? 'On' : 'Off'}
    </span>
  )
}

function supportActionMeta(action = '') {
  if (action.includes('SUSPEND') && !action.includes('UNSUSPEND')) {
    return {
      Icon: Ban,
      cls: 'bg-red-50 text-red-600 ring-1 ring-inset ring-red-600/15 dark:bg-red-950/50 dark:text-red-400 dark:ring-red-400/20',
    }
  }
  if (action.includes('UNSUSPEND')) {
    return {
      Icon: CheckCircle2,
      cls: 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/15 dark:bg-emerald-950/50 dark:text-emerald-400 dark:ring-emerald-400/20',
    }
  }
  if (action.includes('PASSWORD')) {
    return {
      Icon: KeyRound,
      cls: 'bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-600/15 dark:bg-amber-950/50 dark:text-amber-400 dark:ring-amber-400/20',
    }
  }
  if (action.includes('BILLING')) {
    return {
      Icon: CreditCard,
      cls: 'bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-600/15 dark:bg-blue-950/50 dark:text-blue-400 dark:ring-blue-400/20',
    }
  }
  if (action.includes('FEATURES')) {
    return {
      Icon: SlidersHorizontal,
      cls: 'bg-purple-50 text-purple-600 ring-1 ring-inset ring-purple-600/15 dark:bg-purple-950/50 dark:text-purple-400 dark:ring-purple-400/20',
    }
  }
  return {
    Icon: ShieldAlert,
    cls: 'bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-500/15 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700',
  }
}

function activityDotClass(action = '') {
  if (
    action === 'LOGIN' ||
    action === 'CLINIC_UNSUSPENDED' ||
    action.endsWith('_CREATED') ||
    action.endsWith('_ENABLED') ||
    action.endsWith('_COMPLETED')
  ) {
    return 'bg-emerald-500'
  }
  if (
    action.endsWith('_DISABLED') ||
    action.endsWith('_CANCELLED') ||
    action.endsWith('_DELETED') ||
    (action.includes('SUSPEND') && !action.includes('UNSUSPEND'))
  ) {
    return 'bg-red-500'
  }
  if (action === 'LOGOUT') return 'bg-gray-400 dark:bg-gray-500'
  return 'bg-blue-500'
}

function SuspendDialog({
  open,
  clinicName,
  onCancel,
  onConfirm,
  loading,
  error,
}) {
  const [reason, setReason] = useState('')
  const tooShort = reason.trim().length < 3
  return (
    <Modal open={open} onClose={onCancel} title="Suspend clinic?">
      <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">
        Everyone at <strong>{clinicName}</strong> is signed out and can&apos;t
        log in, and its patient queue page goes offline. Nothing is deleted -
        you can reactivate it at any time.
      </p>
      <label
        htmlFor="suspend-reason"
        className="form-label"
      >
        Reason (only clinOPD staff see this)
      </label>
      <textarea
        id="suspend-reason"
        rows={3}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="form-input"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="danger"
          disabled={tooShort}
          loading={loading}
          onClick={() => onConfirm(reason.trim())}
        >
          Suspend clinic
        </Button>
      </div>
    </Modal>
  )
}

// Shown once, right after a reset: the server never returns it again.
function TempPasswordDialog({ result, onClose }) {
  const [copied, setCopied] = useState(false)
  if (!result) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.temporaryPassword)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <Modal open onClose={onClose} title="Temporary password">
      <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">
        Give this to <strong>{result.user.name}</strong> ({result.user.email}).
        They have been signed out everywhere and should change it after logging
        in (account menu → Change password).
      </p>
      <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
        <code className="min-w-0 flex-1 break-all font-mono text-base text-gray-900 dark:text-gray-100">
          {result.temporaryPassword}
        </code>
        <Button variant="secondary" onClick={copy} aria-label="Copy password">
          <Copy size={16} aria-hidden="true" />
        </Button>
      </div>
      <p
        role="status"
        className="mt-2 text-xs text-gray-500 dark:text-gray-400"
      >
        {copied ? 'Copied.' : 'This is shown only once.'}
      </p>
      <div className="mt-4 flex justify-end">
        <Button onClick={onClose}>Done</Button>
      </div>
    </Modal>
  )
}

export default function PlatformClinicDetail() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [reactivateOpen, setReactivateOpen] = useState(false)
  const [resetTarget, setResetTarget] = useState(null)
  const [resetResult, setResetResult] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [showAllActivity, setShowAllActivity] = useState(false)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['platform', 'clinic', id],
    queryFn: () => getPlatformClinic(id),
  })

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['platform'] })
  const suspendMutation = useMutation({
    mutationFn: (reason) => suspendClinic(id, reason),
    onSuccess: () => {
      setSuspendOpen(false)
      refresh()
    },
    onError: (err) => setActionError(errorMessage(err)),
  })
  const reactivateMutation = useMutation({
    mutationFn: () => unsuspendClinic(id),
    onSuccess: () => {
      setReactivateOpen(false)
      refresh()
    },
    onError: (err) => setActionError(errorMessage(err)),
  })
  const resetMutation = useMutation({
    mutationFn: (userId) => resetStaffPassword(id, userId),
    onSuccess: (result) => {
      setResetTarget(null)
      setResetResult(result)
      refresh()
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  if (isLoading) return <LoadingState label="Loading clinic…" />
  if (isError) return <ErrorState onRetry={refetch} />

  const { clinic, staff, usage, activity, platformActions, billing, features } = data
  const ACTIVITY_PREVIEW = 6
  const hasMoreActivity = activity.length > ACTIVITY_PREVIEW
  const visibleActivity = showAllActivity
    ? activity
    : activity.slice(0, ACTIVITY_PREVIEW)

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/platform"
          className="mb-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          All clinics
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {clinic.logoUrl && (
              <img
                src={clinic.logoUrl}
                alt=""
                className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 bg-white object-contain p-1 dark:border-gray-700"
              />
            )}
            <div className="min-w-0">
              <h1 className="break-words text-xl font-semibold text-gray-900 dark:text-gray-100">
                {clinic.name}
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Joined {formatDate(clinic.createdAt)}
              </p>
            </div>
            <StatusBadge status={clinic.active ? 'ACTIVE' : 'SUSPENDED'} />
          </div>
          {clinic.active ? (
            <Button
              variant="danger"
              onClick={() => {
                setActionError(null)
                setSuspendOpen(true)
              }}
            >
              <Ban size={16} aria-hidden="true" />
              Suspend
            </Button>
          ) : (
            <Button
              onClick={() => {
                setActionError(null)
                setReactivateOpen(true)
              }}
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              Reactivate
            </Button>
          )}
        </div>
      </div>

      {!clinic.active && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertTriangle
            size={16}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            Suspended{' '}
            {clinic.suspendedAt ? formatDateTime(clinic.suspendedAt) : ''}
            {clinic.suspendedReason ? ` - ${clinic.suspendedReason}` : ''}.
            Staff can&apos;t log in and the queue page is offline.
          </span>
        </div>
      )}
      {actionError && !suspendOpen && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {actionError}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        <StatCard label="Patients" value={usage.patients} />
        <StatCard label="Appointments" value={usage.appointments} />
        <StatCard label="Appts, 30 days" value={usage.appointments30d} />
        <StatCard label="Consultations" value={usage.consultations} />
        <StatCard label="Prescriptions" value={usage.prescriptions} />
        <StatCard label="Invoices" value={usage.invoices} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card icon={Building2} title="Clinic details">
          <dl className="divide-y divide-gray-100 dark:divide-gray-800/80">
            <InfoRow icon={Link2} label="Queue page">
              <a
                href={`/q/${clinic.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-medium text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
              >
                /q/{clinic.slug}
                <ExternalLink size={11} aria-hidden="true" />
              </a>
            </InfoRow>
            <InfoRow icon={Phone} label="Phone">
              {clinic.phone && (
                <a
                  href={`tel:${clinic.phone}`}
                  className="text-blue-600 hover:underline dark:text-blue-400"
                >
                  {clinic.phone}
                </a>
              )}
            </InfoRow>
            <InfoRow icon={Mail} label="Email">
              {clinic.email && (
                <a
                  href={`mailto:${clinic.email}`}
                  className="break-all text-blue-600 hover:underline dark:text-blue-400"
                >
                  {clinic.email}
                </a>
              )}
            </InfoRow>
            <InfoRow icon={MapPin} label="Address">
              {clinic.address}
            </InfoRow>
            <InfoRow icon={Globe} label="Time zone">
              {clinic.timezone ? clinic.timezone.replace(/_/g, ' ') : null}
            </InfoRow>
            <InfoRow icon={MessageCircle} label="WhatsApp">
              <TogglePill enabled={Boolean(clinic.whatsappEnabled)} />
            </InfoRow>
            <InfoRow icon={Bell} label="Email notifications">
              <TogglePill enabled={Boolean(clinic.emailEnabled)} />
            </InfoRow>
          </dl>
        </Card>

        {/* Keyed so its fields reload after a save refreshes the data. */}
        {billing && <PlatformBillingCard key={JSON.stringify(billing)} clinicId={clinic._id} billing={billing} />}

        {features && <PlatformFeaturesCard clinicId={clinic._id} features={features} />}

        <Card icon={History} title="Recent activity">
          {activity.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Nothing yet.
            </p>
          ) : (
            <>
              <ul
                className={
                  showAllActivity
                    ? 'max-h-[26rem] divide-y divide-gray-100 overflow-y-auto pr-1 text-sm dark:divide-gray-800/80'
                    : 'divide-y divide-gray-100 text-sm dark:divide-gray-800/80'
                }
              >
                {visibleActivity.map((a) => (
                  <li
                    key={a._id}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${activityDotClass(a.action)}`}
                      />
                      <div className="min-w-0">
                        <p className="font-medium leading-snug text-gray-900 dark:text-gray-100">
                          {humanize(a.action)}
                        </p>
                        {a.userId?.name && (
                          <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                            {a.userId.name}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-gray-400 dark:text-gray-500">
                      {timeAgo(a.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
              {hasMoreActivity && (
                <button
                  type="button"
                  onClick={() => setShowAllActivity((open) => !open)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  {showAllActivity ? (
                    <>
                      <ChevronUp size={14} aria-hidden="true" />
                      Show less
                    </>
                  ) : (
                    <>
                      <ChevronDown size={14} aria-hidden="true" />
                      Show all {activity.length} events
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </Card>
      </div>

      <Card icon={Users} title={`Staff (${staff.length})`}>
        {/* Mobile staff cards */}
        <ul className="divide-y divide-gray-100 md:hidden dark:divide-gray-800/80">
          {staff.map((s) => (
            <li key={s._id} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <PatientAvatar name={s.name} size={36} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {s.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                      <span>{ROLE_LABELS[s.role] ?? s.role}</span>
                      {s.role === 'owner' && s.isDoctor && (
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                          Doctor
                        </span>
                      )}
                      <span>· Joined {formatDate(s.createdAt)}</span>
                    </p>
                  </div>
                </div>
                <div className="shrink-0">
                  <StatusBadge status={s.active ? 'ACTIVE' : 'INACTIVE'} />
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                <Mail size={13} className="shrink-0 text-gray-400 dark:text-gray-500" aria-hidden="true" />
                <span className="truncate">{s.email}</span>
              </div>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null)
                    setResetTarget(s)
                  }}
                  aria-label={`Reset password for ${s.name}`}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                >
                  <KeyRound size={14} aria-hidden="true" />
                  Reset password
                </button>
              </div>
            </li>
          ))}
        </ul>

        {/* Desktop staff table */}
        <div className="-mx-4 hidden overflow-x-auto sm:-mx-5 md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
              <tr>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">Role</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Joined</th>
                <th className="px-4 py-2 text-right font-medium">Support</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {staff.map((s) => (
                <tr key={s._id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/30">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <PatientAvatar name={s.name} size={28} />
                      <span className="font-medium text-gray-900 dark:text-gray-100">
                        {s.name}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-gray-500 dark:text-gray-400">
                    {s.email}
                  </td>
                  <td className="px-4 py-2.5 text-gray-500 dark:text-gray-400">
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span>{ROLE_LABELS[s.role] ?? s.role}</span>
                      {s.role === 'owner' && s.isDoctor && (
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                          Doctor
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={s.active ? 'ACTIVE' : 'INACTIVE'} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-gray-500 dark:text-gray-400">
                    {formatDate(s.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setActionError(null)
                        setResetTarget(s)
                      }}
                      aria-label={`Reset password for ${s.name}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                    >
                      <KeyRound size={13} aria-hidden="true" />
                      Reset password
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card icon={ShieldAlert} title="clinOPD support actions">
        {platformActions.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">None yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-800/80">
            {platformActions.map((a) => {
              const { Icon, cls } = supportActionMeta(a.action)
              return (
                <li
                  key={a._id}
                  className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${cls}`}
                  >
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 font-medium text-gray-900 dark:text-gray-100">
                        {humanize(a.action)}
                        {a.targetUserId?.name && (
                          <span className="font-normal text-gray-500 dark:text-gray-400">
                            {' '}
                            · {a.targetUserId.name}
                          </span>
                        )}
                      </p>
                      <span
                        title={formatDateTime(a.createdAt)}
                        className="shrink-0 whitespace-nowrap text-xs tabular-nums text-gray-400 dark:text-gray-500"
                      >
                        {timeAgo(a.createdAt)}
                      </span>
                    </div>
                    {(a.metadata?.reason || a.adminId?.name) && (
                      <p className="mt-0.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                        {a.metadata?.reason && (
                          <span className="text-gray-700 dark:text-gray-300">
                            {a.metadata.reason}
                          </span>
                        )}
                        {a.metadata?.reason && a.adminId?.name && ' · '}
                        {a.adminId?.name && `By ${a.adminId.name}`}
                        <span className="hidden sm:inline">
                          {' '}
                          · {formatDateTime(a.createdAt)}
                        </span>
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {suspendOpen && (
        <SuspendDialog
          open
          clinicName={clinic.name}
          loading={suspendMutation.isPending}
          error={actionError}
          onCancel={() => setSuspendOpen(false)}
          onConfirm={(reason) => suspendMutation.mutate(reason)}
        />
      )}
      <ConfirmDialog
        open={reactivateOpen}
        title="Reactivate clinic?"
        description={`Staff at ${clinic.name} can log in again and the queue page comes back online.`}
        confirmLabel="Reactivate"
        variant="primary"
        loading={reactivateMutation.isPending}
        onConfirm={() => reactivateMutation.mutate()}
        onCancel={() => setReactivateOpen(false)}
      />
      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Reset password?"
        description={`${resetTarget?.name} will be signed out everywhere and their current password stops working. You'll get a temporary password to give them.`}
        confirmLabel="Reset password"
        loading={resetMutation.isPending}
        onConfirm={() => resetMutation.mutate(resetTarget._id)}
        onCancel={() => setResetTarget(null)}
      />
      <TempPasswordDialog
        result={resetResult}
        onClose={() => setResetResult(null)}
      />
    </div>
  )
}
