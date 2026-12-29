import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import {
  History,
  LogIn,
  LogOut,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Building2,
  UserCog,
  UserPlus,
  UserMinus,
  Stethoscope,
  Users,
  CalendarDays,
  FileText,
  Pill,
  Receipt,
  FolderOpen,
} from 'lucide-react'
import { listAuditLogs } from '../api/auditLogs.js'
import DateRangeFilter from '../components/DateRangeFilter.jsx'
import Pagination from '../components/Pagination.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import Button from '../components/Button.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import { localDateStr, localDaysAgo } from '../utils/date.js'

// Grouped action options matching every action string the app writes to the
// audit log. Add to the right group whenever a new action is introduced.
const ACTION_GROUPS = [
  {
    label: 'Account & access',
    actions: [
      'LOGIN',
      'LOGOUT',
      'PASSWORD_CHANGED',
      'PASSWORD_RESET',
      'PASSWORD_RESET_BY_SUPPORT',
      'CLINIC_SUSPENDED',
      'CLINIC_UNSUSPENDED',
    ],
  },
  {
    label: 'Clinic & staff',
    actions: [
      'CLINIC_REGISTERED',
      'CLINIC_SETTINGS_UPDATED',
      'CLINIC_LOGO_UPDATED',
      'CLINIC_LOGO_REMOVED',
      'USER_CREATED',
      'USER_ENABLED',
      'USER_DISABLED',
      'OWNER_DOCTOR_MODE_UPDATED',
      'DOCTOR_PROFILE_UPDATED',
      'DOCTOR_SIGNATURE_UPDATED',
      'DOCTOR_SIGNATURE_REMOVED',
    ],
  },
  {
    label: 'Patients & appointments',
    actions: [
      'PATIENT_CREATED',
      'PATIENT_UPDATED',
      'APPOINTMENT_CREATED',
      'APPOINTMENT_WALK_IN',
      'APPOINTMENT_RESCHEDULED',
      'APPOINTMENT_ARRIVED',
      'APPOINTMENT_CANCELLED',
      'APPOINTMENT_NO_SHOW',
      'APPOINTMENT_CALLED',
      'APPOINTMENT_COMPLETED',
      'APPOINTMENT_SKIPPED',
    ],
  },
  {
    label: 'Clinical records',
    actions: [
      'CONSULTATION_CREATED',
      'CONSULTATION_UPDATED',
      'CONSULTATION_PDF_VIEWED',
      'CONSULTATION_SHARE_LINK_CREATED',
      'PRESCRIPTION_CREATED',
      'PRESCRIPTION_UPDATED',
      'PRESCRIPTION_FINALIZED',
      'PRESCRIPTION_PDF_VIEWED',
      'PRESCRIPTION_SHARE_LINK_CREATED',
    ],
  },
  {
    label: 'Billing & documents',
    actions: [
      'INVOICE_CREATED',
      'INVOICE_UPDATED',
      'PAYMENT_RECORDED',
      'INVOICE_REFUNDED',
      'RECEIPT_PDF_VIEWED',
      'RECEIPT_SHARE_LINK_CREATED',
      'DOCUMENT_UPLOADED',
      'DOCUMENT_VIEWED',
      'DOCUMENT_DELETED',
    ],
  },
]

const ACTION_LABELS = {
  LOGIN: 'Signed in',
  LOGOUT: 'Signed out',
  PASSWORD_CHANGED: 'Password changed',
  PASSWORD_RESET: 'Password reset',
  PASSWORD_RESET_BY_SUPPORT: 'Password reset by support',
  CLINIC_REGISTERED: 'Clinic registered',
  CLINIC_SETTINGS_UPDATED: 'Clinic settings updated',
  CLINIC_LOGO_UPDATED: 'Clinic logo updated',
  CLINIC_LOGO_REMOVED: 'Clinic logo removed',
  CLINIC_SUSPENDED: 'Clinic suspended',
  CLINIC_UNSUSPENDED: 'Clinic unsuspended',
  USER_CREATED: 'Staff member created',
  USER_ENABLED: 'Staff member enabled',
  USER_DISABLED: 'Staff member disabled',
  OWNER_DOCTOR_MODE_UPDATED: 'Practicing mode updated',
  DOCTOR_PROFILE_UPDATED: 'Doctor profile updated',
  DOCTOR_SIGNATURE_UPDATED: 'Doctor signature updated',
  DOCTOR_SIGNATURE_REMOVED: 'Doctor signature removed',
  APPOINTMENT_WALK_IN: 'Walk-in added',
  APPOINTMENT_NO_SHOW: 'Appointment marked no-show',
  CONSULTATION_PDF_VIEWED: 'Consultation PDF viewed',
  CONSULTATION_SHARE_LINK_CREATED: 'Consultation share link created',
  PRESCRIPTION_PDF_VIEWED: 'Prescription PDF viewed',
  PRESCRIPTION_SHARE_LINK_CREATED: 'Prescription share link created',
  RECEIPT_PDF_VIEWED: 'Receipt PDF viewed',
  RECEIPT_SHARE_LINK_CREATED: 'Receipt share link created',
}

function formatAction(action = '') {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action]
  const words = action.toLowerCase().replace(/_/g, ' ')
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Unknown action'
}

const TONES = {
  danger: 'bg-red-50 text-red-600 ring-1 ring-inset ring-red-600/15 dark:bg-red-950/50 dark:text-red-400 dark:ring-red-400/20',
  warning: 'bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-600/15 dark:bg-amber-950/50 dark:text-amber-400 dark:ring-amber-400/20',
  success: 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/15 dark:bg-emerald-950/50 dark:text-emerald-400 dark:ring-emerald-400/20',
  blue: 'bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-600/15 dark:bg-blue-950/50 dark:text-blue-400 dark:ring-blue-400/20',
  purple: 'bg-purple-50 text-purple-600 ring-1 ring-inset ring-purple-600/15 dark:bg-purple-950/50 dark:text-purple-400 dark:ring-purple-400/20',
  neutral: 'bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-500/15 dark:bg-gray-800 dark:text-gray-300 dark:ring-gray-700',
}

function getActionMeta(action = '') {
  if (action === 'LOGIN') return { Icon: LogIn, tone: TONES.success }
  if (action === 'LOGOUT') return { Icon: LogOut, tone: TONES.neutral }
  if (action.startsWith('PASSWORD_')) return { Icon: KeyRound, tone: TONES.warning }
  if (action === 'CLINIC_SUSPENDED') return { Icon: ShieldAlert, tone: TONES.danger }
  if (action === 'CLINIC_UNSUSPENDED') return { Icon: ShieldCheck, tone: TONES.success }
  if (action === 'USER_CREATED') return { Icon: UserPlus, tone: TONES.purple }
  if (action === 'USER_DISABLED') return { Icon: UserMinus, tone: TONES.danger }
  if (action === 'USER_ENABLED') return { Icon: UserCog, tone: TONES.success }
  if (action.startsWith('DOCTOR_') || action === 'OWNER_DOCTOR_MODE_UPDATED') {
    return { Icon: Stethoscope, tone: TONES.purple }
  }
  if (action.startsWith('CLINIC_')) return { Icon: Building2, tone: TONES.purple }
  if (action.startsWith('PATIENT_')) return { Icon: Users, tone: TONES.blue }
  if (action.startsWith('APPOINTMENT_')) {
    const isWarn =
      action.endsWith('_CANCELLED') ||
      action.endsWith('_NO_SHOW') ||
      action.endsWith('_SKIPPED')
    const isDone = action.endsWith('_COMPLETED') || action.endsWith('_ARRIVED')
    return { Icon: CalendarDays, tone: isWarn ? TONES.warning : isDone ? TONES.success : TONES.blue }
  }
  if (action.startsWith('CONSULTATION_')) return { Icon: FileText, tone: TONES.blue }
  if (action.startsWith('PRESCRIPTION_')) return { Icon: Pill, tone: TONES.success }
  if (action.startsWith('INVOICE_') || action.startsWith('PAYMENT_') || action.startsWith('RECEIPT_')) {
    return { Icon: Receipt, tone: action.endsWith('_REFUNDED') ? TONES.warning : TONES.success }
  }
  if (action.startsWith('DOCUMENT_')) {
    return { Icon: FolderOpen, tone: action.endsWith('_DELETED') ? TONES.danger : TONES.blue }
  }
  return { Icon: History, tone: TONES.neutral }
}

const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Admin',
  doctor: 'Doctor',
  receptionist: 'Receptionist',
  nurse: 'Nurse',
}

function formatFullTime(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

function formatMobileTime(iso) {
  const date = new Date(iso)
  const now = new Date()
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (isToday) return time
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`
}

export default function AuditLogs() {
  const [range, setRange] = useState({ from: localDaysAgo(30), to: localDateStr() })
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['auditLogs', { ...range, action, page }],
    queryFn: () => listAuditLogs({ ...range, action: action || undefined, page, limit: 50 }),
    placeholderData: (prev) => prev,
  })

  const total = data?.pagination?.total ?? 0

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-gray-100">
            <History size={22} className="shrink-0" aria-hidden="true" />
            Audit Logs
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Track sign-ins, record updates, exports, and staff actions.
          </p>
        </div>
        {!isLoading && !isError && total > 0 && (
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {total} {total === 1 ? 'event' : 'events'}
          </span>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-gray-200/80 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-900/70 lg:flex-row lg:items-center lg:justify-between">
        <DateRangeFilter
          from={range.from}
          to={range.to}
          onChange={(r) => {
            setRange(r)
            setPage(1)
          }}
        />
        <select
          aria-label="Filter by action"
          value={action}
          onChange={(e) => {
            setAction(e.target.value)
            setPage(1)
          }}
          className="form-input form-input-sm w-full lg:w-64"
        >
          <option value="">All actions</option>
          {ACTION_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.actions.map((a) => (
                <option key={a} value={a}>
                  {formatAction(a)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {isLoading && <LoadingState label="Loading audit logs…" />}
      {isError && <ErrorState onRetry={refetch} />}

      {!isLoading && !isError && data.logs.length === 0 && (
        <EmptyState
          title={action ? 'No matching activity' : 'No activity in this range'}
          description={
            action
              ? 'Try another action or widen the date range.'
              : 'Events recorded during this period will appear here.'
          }
          action={
            action && (
              <Button
                variant="secondary"
                onClick={() => {
                  setAction('')
                  setPage(1)
                }}
              >
                Clear filter
              </Button>
            )
          }
        />
      )}

      {!isLoading && !isError && data.logs.length > 0 && (
        <>
          {/* Compact activity feed on mobile */}
          <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-sm md:hidden dark:border-gray-800 dark:bg-gray-900/90">
            <ul className="divide-y divide-gray-100 dark:divide-gray-800/80">
              {data.logs.map((log) => {
                const { Icon, tone } = getActionMeta(log.action)
                const actor = log.userId?.name ?? log.metadata?.by ?? 'System'
                const role = log.userId?.role
                  ? ROLE_LABELS[log.userId.role] ?? log.userId.role
                  : null
                const shortId = log.resourceId
                  ? `#${String(log.resourceId).slice(-6)}`
                  : null
                const fullTime = formatFullTime(log.createdAt)
                return (
                  <li key={log._id} className="flex items-start gap-3 p-3.5">
                    <span
                      className={clsx(
                        'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                        tone,
                      )}
                      aria-hidden="true"
                    >
                      <Icon size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          title={log.action}
                          className="text-sm font-semibold leading-snug text-gray-900 dark:text-gray-100"
                        >
                          {formatAction(log.action)}
                        </p>
                        <time
                          dateTime={log.createdAt}
                          title={fullTime}
                          className="shrink-0 whitespace-nowrap text-[11px] font-medium tabular-nums text-gray-400 dark:text-gray-500"
                        >
                          {formatMobileTime(log.createdAt)}
                        </time>
                      </div>
                      <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {actor}
                        </span>
                        {role && <span> · {role}</span>}
                      </p>
                      {(log.resourceType || log.ipAddress) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
                          {log.resourceType && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                              {log.resourceType}
                              {shortId && (
                                <span className="font-mono text-[10px] text-gray-500 dark:text-gray-400">
                                  {shortId}
                                </span>
                              )}
                            </span>
                          )}
                          {log.ipAddress && (
                            <span className="font-mono text-gray-400 [overflow-wrap:anywhere] dark:text-gray-500">
                              {log.resourceType ? `· ${log.ipAddress}` : log.ipAddress}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            <Pagination
              page={data.pagination.page}
              pages={data.pagination.pages}
              total={data.pagination.total}
              onPageChange={setPage}
            />
          </div>

          {/* Clean table on desktop */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block dark:border-gray-800 dark:bg-gray-900/70">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Resource</th>
                    <th className="px-4 py-3 font-medium">IP address</th>
                    <th className="px-4 py-3 text-right font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.logs.map((log) => {
                    const { Icon, tone } = getActionMeta(log.action)
                    const namedActor = log.userId?.name ?? log.metadata?.by
                    const actor = namedActor ?? 'System'
                    const role = log.userId?.role
                      ? ROLE_LABELS[log.userId.role] ?? log.userId.role
                      : null
                    return (
                      <tr
                        key={log._id}
                        className="transition-colors hover:bg-gray-50/80 dark:hover:bg-gray-800/40"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={clsx(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                                tone,
                              )}
                              aria-hidden="true"
                            >
                              <Icon size={15} />
                            </span>
                            <span
                              title={log.action}
                              className="font-medium text-gray-900 dark:text-gray-100"
                            >
                              {formatAction(log.action)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {namedActor && (
                              <PatientAvatar name={namedActor} size={26} />
                            )}
                            <div className="min-w-0">
                              <span className="block truncate text-gray-900 dark:text-gray-100">
                                {actor}
                              </span>
                              {role && (
                                <span className="block text-xs text-gray-500 dark:text-gray-400">
                                  {role}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                          {log.resourceType ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span>{log.resourceType}</span>
                              {log.resourceId && (
                                <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                                  #{String(log.resourceId).slice(-6)}
                                </span>
                              )}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-500 [overflow-wrap:anywhere] dark:text-gray-400">
                          {log.ipAddress ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
                          {new Date(log.createdAt).toLocaleString([], {
                            dateStyle: 'medium',
                            timeStyle: 'medium',
                          })}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.pagination.page}
              pages={data.pagination.pages}
              total={data.pagination.total}
              onPageChange={setPage}
            />
          </div>
        </>
      )}
    </div>
  )
}
