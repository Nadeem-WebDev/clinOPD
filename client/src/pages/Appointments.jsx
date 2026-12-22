import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Loader2, Pencil, Plus, UserCheck, UserPlus, UserX, X } from 'lucide-react'
import {
  listAppointments,
  markArrived,
  cancelAppointment,
  markNoShow,
  rescheduleAppointment,
} from '../api/appointments.js'
import { listStaff } from '../api/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import Button from '../components/Button.jsx'
import StatusBadge, { WalkInTag } from '../components/StatusBadge.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import Pagination from '../components/Pagination.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import WalkInModal from '../components/WalkInModal.jsx'
import { localDateStr, addLocalDays } from '../utils/date.js'
import { DAY_LABELS, formatSessions, sessionsOn, weekdayOf } from '../utils/doctorHours.js'
import { isPracticingDoctor } from '../utils/roles.js'

const CAN_MANAGE = ['owner', 'admin', 'receptionist']


const VIEWS = ['today', 'tomorrow', 'upcoming', 'custom']

const STATUS_OPTIONS = [
  { value: 'BOOKED', label: 'Booked' },
  { value: 'ARRIVED', label: 'Arrived' },
  { value: 'WAITING', label: 'Waiting' },
  { value: 'IN_CONSULTATION', label: 'In Consultation' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'NO_SHOW', label: 'No-show' },
]

export default function Appointments() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const initialDateParam = searchParams.get('date') || ''
  const [view, setView] = useState(initialDateParam ? 'custom' : 'today')
  const [customFrom, setCustomFrom] = useState(() => initialDateParam || localDateStr())
  const [customTo, setCustomTo] = useState(() => initialDateParam || localDateStr())
  const [doctorId, setDoctorId] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [confirmAction, setConfirmAction] = useState(null) // { type, appointment }
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleError, setRescheduleError] = useState(null)
  // A move the server refused as outside the doctor's hours, waiting for
  // "Move anyway": { id, payload, message }.
  const [rescheduleOutside, setRescheduleOutside] = useState(null)

  const dateParams = useMemo(() => {
    const today = new Date()
    if (view === 'today') return { date: localDateStr(today) }
    if (view === 'tomorrow') return { date: localDateStr(addLocalDays(today, 1)) }
    if (view === 'custom') {
      if (customFrom && customTo && customFrom === customTo) return { date: customFrom }
      return { from: customFrom || undefined, to: customTo || undefined }
    }
    return { from: localDateStr(today) } // upcoming
  }, [view, customFrom, customTo])

  const queryParams = { ...dateParams, doctorId: doctorId || undefined, status: status || undefined, page, limit: 20 }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['appointments', queryParams],
    queryFn: () => listAppointments(queryParams),
    placeholderData: (prev) => prev,
  })

  const { data: staff } = useQuery({
    queryKey: ['staff', { practicing: true }],
    queryFn: () => listStaff({ practicing: true }),
  })
  const doctors = (staff ?? []).filter((u) => isPracticingDoctor(u))

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['appointments'] })

  const arriveMutation = useMutation({ mutationFn: markArrived, onSuccess: invalidate })
  const cancelMutation = useMutation({
    mutationFn: cancelAppointment,
    onSuccess: () => {
      invalidate()
      setConfirmAction(null)
    },
  })
  const noShowMutation = useMutation({
    mutationFn: markNoShow,
    onSuccess: () => {
      invalidate()
      setConfirmAction(null)
    },
  })
  const rescheduleMutation = useMutation({
    mutationFn: ({ id, payload }) => rescheduleAppointment(id, payload),
    onMutate: () => setRescheduleError(null),
    onSuccess: () => {
      invalidate()
      setRescheduleTarget(null)
      setRescheduleOutside(null)
    },
    onError: (err, { id, payload }) => {
      const body = err.response?.data
      setRescheduleOutside(null)
      if (body?.code === 'OUTSIDE_WORKING_HOURS' && !payload.allowOutsideHours) {
        setRescheduleOutside({ id, payload, message: body.message })
        return
      }
      setRescheduleError(body?.message ?? 'Something went wrong. Please try again.')
    },
  })
  const closeReschedule = () => {
    setRescheduleTarget(null)
    setRescheduleError(null)
  }

  const canManage = CAN_MANAGE.includes(user?.role)
  const [walkInOpen, setWalkInOpen] = useState(false)

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Appointments</h1>
        {canManage && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Button
              variant="secondary"
              onClick={() => setWalkInOpen(true)}
              className="w-full whitespace-nowrap px-3 text-xs sm:w-auto sm:px-4 sm:text-sm"
            >
              <UserPlus size={15} aria-hidden="true" />
              Walk-in
            </Button>
            <Link to="/appointments/new" className="block w-full sm:w-auto">
              <Button className="w-full whitespace-nowrap px-3 text-xs sm:w-auto sm:px-4 sm:text-sm">
                <Plus size={15} aria-hidden="true" />
                Book Appointment
              </Button>
            </Link>
          </div>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <div className="grid w-full grid-cols-4 gap-1 rounded-xl border border-gray-200/90 bg-gray-100/70 p-1 sm:flex sm:w-auto dark:border-gray-800 dark:bg-gray-900/90">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setView(v)
                setPage(1)
              }}
              className={`rounded-lg px-2 py-2 text-xs font-medium capitalize transition-colors sm:px-3.5 sm:py-1.5 sm:text-sm ${
                view === v
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-white/70 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800/80 dark:hover:text-gray-200'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        {view === 'custom' && (
          <div className="grid w-full grid-cols-2 gap-2 text-sm sm:flex sm:w-auto sm:items-center">
            <div className="min-w-0">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-gray-500 sm:hidden dark:text-gray-400">
                From
              </span>
              <input
                type="date"
                aria-label="From date"
                value={customFrom}
                onChange={(e) => {
                  const next = e.target.value
                  setCustomFrom(next)
                  if (next && (customTo === customFrom || customTo < next)) {
                    setCustomTo(next)
                  }
                  setPage(1)
                }}
                className="form-input form-input-sm h-9 w-full min-w-0 rounded-xl sm:h-auto sm:w-auto sm:rounded-lg"
              />
            </div>
            <span className="hidden text-gray-400 sm:inline">to</span>
            <div className="min-w-0">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-gray-500 sm:hidden dark:text-gray-400">
                To
              </span>
              <input
                type="date"
                aria-label="To date"
                min={customFrom || undefined}
                value={customTo}
                onChange={(e) => {
                  const next = e.target.value
                  setCustomTo(next)
                  if (next && customFrom && next < customFrom) {
                    setCustomFrom(next)
                  }
                  setPage(1)
                }}
                className="form-input form-input-sm h-9 w-full min-w-0 rounded-xl sm:h-auto sm:w-auto sm:rounded-lg"
              />
            </div>
          </div>
        )}

        <div className="grid w-full grid-cols-2 gap-2 sm:contents">
          <select
            value={doctorId}
            onChange={(e) => {
              setDoctorId(e.target.value)
              setPage(1)
            }}
            className="form-input form-input-sm h-9 w-full min-w-0 rounded-xl text-xs sm:h-auto sm:w-auto sm:rounded-lg sm:text-sm"
          >
            <option value="">All doctors</option>
            {doctors.map((d) => (
              <option key={d._id} value={d._id}>
                Dr. {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
            className="form-input form-input-sm h-9 w-full min-w-0 rounded-xl text-xs sm:h-auto sm:w-auto sm:rounded-lg sm:text-sm"
          >
            <option value="">Any status</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading && <LoadingState label="Loading appointments…" />}
      {isError && <ErrorState onRetry={refetch} />}

      {!isLoading && !isError && data.appointments.length === 0 && (
        <EmptyState
          title="No appointments"
          description="Nothing scheduled for this view."
          action={
            canManage && (
              <Link to="/appointments/new">
                <Button variant="secondary">
                  <Plus size={16} aria-hidden="true" />
                  Book Appointment
                </Button>
              </Link>
            )
          }
        />
      )}

      {!isLoading && !isError && data.appointments.length > 0 && (
        <>
          {/* Modern card stack on mobile */}
          <div className="space-y-3 md:hidden">
            {data.appointments.map((appt) => {
              const isCancelable = ['BOOKED', 'ARRIVED', 'WAITING'].includes(appt.status)
              const formattedTime = new Date(appt.scheduledAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })
              return (
                <article
                  key={appt._id}
                  className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900/90"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PatientAvatar name={appt.patientId?.fullName} size={40} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/patients/${appt.patientId?._id}`}
                            className="truncate text-[0.9375rem] font-semibold text-gray-900 hover:underline dark:text-gray-100"
                          >
                            {appt.patientId?.fullName}
                          </Link>
                          <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                            #{appt.tokenNumber}
                          </span>
                          {appt.isWalkIn && <WalkInTag />}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                          Dr. {appt.doctorId?.name}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge status={appt.status} />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-700 dark:bg-gray-800/60 dark:text-gray-300">
                    <Clock size={14} className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <span className="font-medium">{formattedTime}</span>
                  </div>

                  {canManage && isCancelable && (
                    <div className="mt-3 border-t border-gray-100 pt-3 dark:border-gray-800/80">
                      <AppointmentActions
                        appt={appt}
                        variant="mobile"
                        arriveMutation={arriveMutation}
                        onReschedule={setRescheduleTarget}
                        onConfirm={setConfirmAction}
                      />
                    </div>
                  )}
                </article>
              )
            })}
            <Pagination
              page={data.pagination.page}
              pages={data.pagination.pages}
              total={data.pagination.total}
              onPageChange={setPage}
              className="rounded-2xl border border-t border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900/90"
            />
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block dark:border-gray-800 dark:bg-gray-900/70">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Time</th>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Doctor</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    {canManage && <th className="px-4 py-3 font-medium">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.appointments.map((appt) => (
                    <tr key={appt._id} className="hover:bg-gray-50/80 dark:hover:bg-gray-800/40">
                      <td className="px-4 py-3 text-gray-900 dark:text-gray-100">
                        {new Date(appt.scheduledAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        <Link to={`/patients/${appt.patientId?._id}`} className="text-gray-900 hover:underline dark:text-gray-100">
                          {appt.patientId?.fullName}
                        </Link>
                        <span className="ml-1 text-xs text-gray-400">#{appt.tokenNumber}</span>
                        {appt.isWalkIn && <WalkInTag />}
                      </td>
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        Dr. {appt.doctorId?.name}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={appt.status} />
                      </td>
                      {canManage && (
                        <td className="px-4 py-3">
                          <AppointmentActions
                            appt={appt}
                            variant="desktop"
                            arriveMutation={arriveMutation}
                            onReschedule={setRescheduleTarget}
                            onConfirm={setConfirmAction}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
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

      <WalkInModal open={walkInOpen} onClose={() => setWalkInOpen(false)} />

      <ConfirmDialog
        open={confirmAction?.type === 'cancel'}
        title="Cancel appointment?"
        description={`This will cancel ${confirmAction?.appointment?.patientId?.fullName}'s appointment. This cannot be undone.`}
        confirmLabel="Cancel appointment"
        loading={cancelMutation.isPending}
        onConfirm={() => cancelMutation.mutate(confirmAction.appointment._id)}
        onCancel={() => setConfirmAction(null)}
      />
      <ConfirmDialog
        open={confirmAction?.type === 'no-show'}
        title="Mark as no-show?"
        description={`Mark ${confirmAction?.appointment?.patientId?.fullName} as a no-show for this appointment.`}
        confirmLabel="Mark no-show"
        loading={noShowMutation.isPending}
        onConfirm={() => noShowMutation.mutate(confirmAction.appointment._id)}
        onCancel={() => setConfirmAction(null)}
      />

      <RescheduleModal
        appointment={rescheduleTarget}
        doctor={doctors.find((d) => d._id === rescheduleTarget?.doctorId?._id)}
        error={rescheduleError}
        onClose={closeReschedule}
        onSubmit={(payload) => rescheduleMutation.mutate({ id: rescheduleTarget._id, payload })}
        loading={rescheduleMutation.isPending && !rescheduleOutside}
      />

      <ConfirmDialog
        open={Boolean(rescheduleOutside)}
        title="Move outside working hours?"
        description={`${rescheduleOutside?.message ?? ''} Move this appointment anyway?`}
        confirmLabel="Move anyway"
        variant="primary"
        loading={rescheduleMutation.isPending}
        onConfirm={() =>
          rescheduleMutation.mutate({
            id: rescheduleOutside.id,
            payload: { ...rescheduleOutside.payload, allowOutsideHours: true },
          })
        }
        onCancel={() => setRescheduleOutside(null)}
      />
    </div>
  )
}

function AppointmentActions({ appt, variant, arriveMutation, onReschedule, onConfirm }) {
  const isBooked = appt.status === 'BOOKED'
  const isCancelable = ['BOOKED', 'ARRIVED', 'WAITING'].includes(appt.status)
  if (!isCancelable) return null

  const isMobile = variant === 'mobile'
  const arriving = arriveMutation.isPending && arriveMutation.variables === appt._id
  const iconSize = isMobile ? 14 : 13
  const baseBtn = `inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
    isMobile ? 'h-9 w-full px-3' : 'h-8 whitespace-nowrap px-2.5'
  }`

  return (
    <div className={isMobile ? 'grid grid-cols-2 gap-2' : 'flex items-center gap-1.5'}>
      {isBooked && (
        <>
          <button
            type="button"
            disabled={arriving}
            onClick={() => arriveMutation.mutate(appt._id)}
            className={`${baseBtn} border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25`}
          >
            {arriving ? (
              <Loader2 size={iconSize} className="animate-spin" aria-hidden="true" />
            ) : (
              <UserCheck size={iconSize} aria-hidden="true" />
            )}
            Mark Arrived
          </button>
          <button
            type="button"
            onClick={() => onReschedule(appt)}
            aria-label="Reschedule"
            className={`${baseBtn} border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700/80 dark:bg-gray-800/70 dark:text-gray-200 dark:hover:bg-gray-800`}
          >
            <Pencil size={iconSize} aria-hidden="true" />
            Reschedule
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => onConfirm({ type: 'no-show', appointment: appt })}
        className={`${baseBtn} border-gray-200 bg-white text-gray-700 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700 dark:border-gray-700/80 dark:bg-gray-800/70 dark:text-gray-200 dark:hover:border-amber-500/30 dark:hover:bg-amber-500/15 dark:hover:text-amber-300`}
      >
        <UserX size={iconSize} aria-hidden="true" />
        No-show
      </button>
      <button
        type="button"
        onClick={() => onConfirm({ type: 'cancel', appointment: appt })}
        className={`${baseBtn} border-red-200/80 bg-red-50/70 text-red-600 hover:bg-red-100/80 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20`}
      >
        <X size={iconSize} aria-hidden="true" />
        Cancel
      </button>
    </div>
  )
}

function RescheduleModal({ appointment, doctor, error, onClose, onSubmit, loading }) {
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')

  useEffect(() => {
    if (appointment) {
      const d = new Date(appointment.scheduledAt)
      setDate(localDateStr(d))
      setTime(d.toTimeString().slice(0, 5))
    }
  }, [appointment])

  return (
    <Modal open={Boolean(appointment)} onClose={onClose} title="Reschedule Appointment">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rescheduleDate" className="form-label">Date</label>
            <input
              id="rescheduleDate"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="form-input"
            />
          </div>
          <div>
            <label htmlFor="rescheduleTime" className="form-label">Time</label>
            <input
              id="rescheduleTime"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="form-input"
            />
          </div>
        </div>
        <RescheduleHoursHint doctor={doctor} date={date} />
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={loading}
            onClick={() => onSubmit({ scheduledAt: new Date(`${date}T${time}:00`).toISOString() })}
          >
            Save
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function RescheduleHoursHint({ doctor, date }) {
  const sessions = sessionsOn(doctor, date)
  if (!sessions) return null
  const day = DAY_LABELS[weekdayOf(date)]
  return (
    <p className="text-xs text-gray-500 dark:text-gray-400">
      {sessions.length
        ? `Dr. ${doctor.name} sees patients ${formatSessions(sessions)} on ${day}s.`
        : `Dr. ${doctor.name} doesn't see patients on ${day}s.`}
    </p>
  )
}
