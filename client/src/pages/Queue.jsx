import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import {
  ArrowRightCircle,
  CheckCircle2,
  Loader2,
  SkipForward,
  Stethoscope,
  UserPlus,
} from 'lucide-react'
import { getQueue, callNext, completeAppointment, skipAppointment } from '../api/appointments.js'
import { listStaff } from '../api/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import { isPracticingDoctor } from '../utils/roles.js'
import Button from '../components/Button.jsx'
import StatusBadge, { WalkInTag } from '../components/StatusBadge.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import WalkInModal from '../components/WalkInModal.jsx'

const CAN_DRIVE_QUEUE = ['owner', 'admin', 'doctor']
// Same roles the server allows on POST /appointments/walk-in.
const CAN_ADD_WALK_IN = ['owner', 'admin', 'receptionist']

export default function Queue() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [doctorId, setDoctorId] = useState(user?.role === 'doctor' ? user._id : '')
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [addedMessage, setAddedMessage] = useState(null)

  const { data: staff } = useQuery({
    queryKey: ['staff', { practicing: true }],
    queryFn: () => listStaff({ practicing: true }),
  })
  const doctors = useMemo(() => (staff ?? []).filter((u) => isPracticingDoctor(u)), [staff])

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['queue', doctorId],
    queryFn: () => getQueue({ doctorId: doctorId || undefined }),
    refetchInterval: 15000, // queues change fast at the front desk - keep it fresh
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['queue'] })
  const callMutation = useMutation({ mutationFn: callNext, onSuccess: invalidate })
  const completeMutation = useMutation({ mutationFn: completeAppointment, onSuccess: invalidate })
  const skipMutation = useMutation({ mutationFn: skipAppointment, onSuccess: invalidate })

  const canDrive = CAN_DRIVE_QUEUE.includes(user?.role)
  const canAddWalkIn = CAN_ADD_WALK_IN.includes(user?.role)
  const appointments = data?.appointments ?? []
  const nextWaiting = appointments.find((a) => a.status === 'WAITING')
  const showNextPatient = canDrive && Boolean(nextWaiting)

  const inConsultationCount = appointments.filter((a) => a.status === 'IN_CONSULTATION').length
  const waitingCount = appointments.filter((a) => a.status === 'WAITING').length
  const summaryParts = [
    data?.date ? `For ${data.date}` : 'Today',
    inConsultationCount > 0 ? `${inConsultationCount} in consultation` : null,
    waitingCount > 0 ? `${waitingCount} waiting` : null,
  ].filter(Boolean)

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">OPD Queue</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {summaryParts.join(' · ')}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {user?.role !== 'doctor' && (
            <select
              aria-label="Filter by doctor"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="form-input form-input-sm h-9 w-full rounded-xl text-xs sm:h-auto sm:w-auto sm:rounded-lg sm:text-sm"
            >
              <option value="">All doctors</option>
              {doctors.map((d) => (
                <option key={d._id} value={d._id}>
                  Dr. {d.name}
                </option>
              ))}
            </select>
          )}
          {(canAddWalkIn || showNextPatient) && (
            <div
              className={clsx(
                'grid w-full gap-2 sm:flex sm:w-auto',
                canAddWalkIn && showNextPatient ? 'grid-cols-2' : 'grid-cols-1',
              )}
            >
              {canAddWalkIn && (
                <Button
                  variant="secondary"
                  className="w-full whitespace-nowrap px-3 text-xs sm:w-auto sm:px-4 sm:text-sm"
                  onClick={() => setWalkInOpen(true)}
                >
                  <UserPlus size={15} aria-hidden="true" />
                  Add walk-in
                </Button>
              )}
              {showNextPatient && (
                <Button
                  className="w-full whitespace-nowrap px-3 text-xs sm:w-auto sm:px-4 sm:text-sm"
                  onClick={() => callMutation.mutate(nextWaiting._id)}
                  loading={callMutation.isPending}
                >
                  <ArrowRightCircle size={15} aria-hidden="true" />
                  Next Patient
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {addedMessage && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
          {addedMessage}
        </p>
      )}

      <WalkInModal
        open={walkInOpen}
        onClose={() => setWalkInOpen(false)}
        defaultDoctorId={doctorId}
        onAdded={(appt) => setAddedMessage(`Token ${appt.tokenNumber} – ${appt.patientId?.fullName} added to the queue.`)}
      />

      {isLoading && <LoadingState label="Loading queue…" />}
      {isError && <ErrorState onRetry={refetch} />}

      {!isLoading && !isError && appointments.length === 0 && (
        <EmptyState title="Queue is empty" description="No patients waiting or in consultation." />
      )}

      {!isLoading && !isError && appointments.length > 0 && (
        <ul className="space-y-3 md:space-y-0 md:divide-y md:divide-gray-100 md:overflow-hidden md:rounded-xl md:border md:border-gray-200 md:bg-white md:shadow-sm dark:md:divide-gray-800 dark:md:border-gray-800 dark:md:bg-gray-900/70">
          {appointments.map((appt) => {
            const isInConsultation = appt.status === 'IN_CONSULTATION'
            const hasActions = canDrive && (appt.status === 'WAITING' || isInConsultation)
            return (
              <li
                key={appt._id}
                className={clsx(
                  'rounded-2xl border bg-white p-4 shadow-sm transition-colors md:flex md:items-center md:justify-between md:gap-4 md:rounded-none md:border-0 md:bg-transparent md:px-4 md:py-3.5 md:shadow-none dark:bg-gray-900/90 dark:md:bg-transparent',
                  isInConsultation
                    ? 'border-blue-300/90 ring-1 ring-blue-500/15 md:bg-blue-50/40 md:ring-0 dark:border-blue-500/40 dark:ring-blue-400/15 dark:md:bg-blue-950/20'
                    : 'border-gray-200/90 dark:border-gray-800 md:hover:bg-gray-50/80 dark:md:hover:bg-gray-800/40',
                )}
              >
                <div className="flex items-start justify-between gap-3 md:min-w-0 md:flex-1 md:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-label={`Token ${appt.tokenNumber}`}
                      className={clsx(
                        'hidden h-8 min-w-[2.5rem] shrink-0 items-center justify-center rounded-lg px-2 font-mono text-xs font-semibold md:inline-flex',
                        isInConsultation
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300'
                          : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200',
                      )}
                    >
                      #{appt.tokenNumber}
                    </span>
                    <PatientAvatar name={appt.patientId?.fullName} size={40} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {appt.patientId?._id ? (
                          <Link
                            to={`/patients/${appt.patientId._id}`}
                            className="truncate text-[0.9375rem] font-semibold text-gray-900 hover:underline md:text-sm dark:text-gray-100"
                          >
                            {appt.patientId?.fullName}
                          </Link>
                        ) : (
                          <span className="truncate text-[0.9375rem] font-semibold text-gray-900 md:text-sm dark:text-gray-100">
                            {appt.patientId?.fullName}
                          </span>
                        )}
                        <span className="inline-flex rounded-md bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-700 md:hidden dark:bg-blue-950/60 dark:text-blue-300">
                          #{appt.tokenNumber}
                        </span>
                        {appt.isWalkIn && <WalkInTag />}
                        {appt.skipped && (
                          <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                            Skipped
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                        Dr. {appt.doctorId?.name ?? '—'}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={appt.status} />
                  </div>
                </div>

                {hasActions && (
                  <div className="mt-3 border-t border-gray-100 pt-3 md:mt-0 md:shrink-0 md:border-t-0 md:pt-0 dark:border-gray-800/80">
                    <QueueItemActions
                      appt={appt}
                      callMutation={callMutation}
                      skipMutation={skipMutation}
                      completeMutation={completeMutation}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function QueueItemActions({ appt, callMutation, skipMutation, completeMutation }) {
  const calling = callMutation.isPending && callMutation.variables === appt._id
  const skipping = skipMutation.isPending && skipMutation.variables === appt._id
  const completing = completeMutation.isPending && completeMutation.variables === appt._id

  const baseBtn =
    'inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 md:h-8 md:w-auto md:whitespace-nowrap md:px-2.5'

  return (
    <div className="grid grid-cols-2 gap-2 md:flex md:items-center md:gap-1.5">
      {appt.status === 'WAITING' && (
        <>
          <button
            type="button"
            disabled={calling || skipping}
            onClick={() => callMutation.mutate(appt._id)}
            className={`${baseBtn} border-blue-200 bg-blue-50 font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25`}
          >
            {calling ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRightCircle size={14} aria-hidden="true" />
            )}
            Call
          </button>
          <button
            type="button"
            disabled={calling || skipping}
            onClick={() => skipMutation.mutate(appt._id)}
            className={`${baseBtn} border-gray-200 bg-white text-gray-700 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700 dark:border-gray-700/80 dark:bg-gray-800/70 dark:text-gray-200 dark:hover:border-amber-500/30 dark:hover:bg-amber-500/15 dark:hover:text-amber-300`}
          >
            {skipping ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <SkipForward size={14} aria-hidden="true" />
            )}
            Skip
          </button>
        </>
      )}

      {appt.status === 'IN_CONSULTATION' && (
        <>
          <Link to={`/consultations/new?appointmentId=${appt._id}`} className="block w-full md:w-auto">
            <button
              type="button"
              className={`${baseBtn} border-blue-200 bg-blue-50 font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25`}
            >
              <Stethoscope size={14} aria-hidden="true" />
              Consult
            </button>
          </Link>
          <button
            type="button"
            disabled={completing}
            onClick={() => completeMutation.mutate(appt._id)}
            className={`${baseBtn} border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25`}
          >
            {completing ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={14} aria-hidden="true" />
            )}
            Complete
          </button>
        </>
      )}
    </div>
  )
}
