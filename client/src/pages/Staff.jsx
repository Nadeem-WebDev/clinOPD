import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import clsx from 'clsx'
import {
  UserCog,
  Plus,
  ShieldCheck,
  ShieldOff,
  AlertTriangle,
  Stethoscope,
  Mail,
  X,
} from 'lucide-react'
import { listStaff, createStaff, setStaffActive } from '../api/staff.js'
import {
  staffFormSchema,
  STAFF_ROLES,
  OWNER_STAFF_ROLES,
  doctorCredentials,
} from '../schemas/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import { isPracticingDoctor } from '../utils/roles.js'
import DoctorProfileModal from '../components/DoctorProfileModal.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import SearchInput from '../components/SearchInput.jsx'
import Button from '../components/Button.jsx'
import FormField from '../components/FormField.jsx'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import LoadingState from '../components/LoadingState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import EmptyState from '../components/EmptyState.jsx'

const inputClass = 'form-input'

const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Admin',
  doctor: 'Doctor',
  receptionist: 'Receptionist',
  nurse: 'Nurse',
}

const ROLE_PLURALS = {
  owner: 'Owners',
  admin: 'Admins',
  doctor: 'Doctors',
  receptionist: 'Receptionists',
  nurse: 'Nurses',
}

const ROLE_STYLES = {
  owner:
    'bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-600/20 dark:bg-purple-950/50 dark:text-purple-300 dark:ring-purple-400/20',
  admin:
    'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-400/20',
  doctor:
    'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-400/20',
  receptionist:
    'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20 dark:bg-teal-950/50 dark:text-teal-300 dark:ring-teal-400/20',
  nurse:
    'bg-pink-50 text-pink-700 ring-1 ring-inset ring-pink-600/20 dark:bg-pink-950/50 dark:text-pink-300 dark:ring-pink-400/20',
}

const ROLE_ORDER = {
  owner: 0,
  admin: 1,
  doctor: 2,
  receptionist: 3,
  nurse: 4,
}

const BILLABLE_STAFF_ROLES = ['admin', 'receptionist', 'nurse']

// Owner accounts can never be disabled here (the API rejects it). Admins
// can only be toggled by the clinic owner so a clinic can always free a
// staff slot to fit a smaller plan without letting admins disable peers.
const CAN_TOGGLE_ACTIVE = ['doctor', 'receptionist', 'nurse']

function RoleBadges({ member }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={clsx(
          'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
          ROLE_STYLES[member.role] ??
            'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
        )}
      >
        {ROLE_LABELS[member.role] ?? member.role}
      </span>
      {member.role === 'owner' && member.isDoctor && (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-400/20">
          <Stethoscope size={11} aria-hidden="true" />
          Doctor
        </span>
      )}
    </span>
  )
}

function MemberActions({
  member,
  canToggle,
  onOpenProfile,
  onToggleActive,
  mobile = false,
}) {
  const showProfile = isPracticingDoctor(member)
  if (!showProfile && !canToggle) return null

  const sizeClass = mobile
    ? 'flex-1 justify-center rounded-xl px-3 py-2 text-xs font-semibold'
    : 'rounded-lg px-2.5 py-1.5 text-xs font-medium'

  return (
    <div
      className={clsx(
        'flex items-center gap-2',
        !mobile && 'justify-end',
      )}
    >
      {showProfile && (
        <button
          type="button"
          onClick={() => onOpenProfile(member._id)}
          aria-label={`Doctor profile for ${member.name}`}
          className={clsx(
            'inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 transition-colors hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60',
            sizeClass,
          )}
        >
          <Stethoscope size={14} aria-hidden="true" />
          Profile
        </button>
      )}
      {canToggle && (
        <button
          type="button"
          onClick={() => onToggleActive(member)}
          className={clsx(
            'inline-flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2',
            member.active
              ? 'bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-red-500 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-900/50'
              : 'bg-green-50 text-green-700 hover:bg-green-100 focus-visible:ring-green-500 dark:bg-green-950/50 dark:text-green-300 dark:hover:bg-green-900/50',
            sizeClass,
          )}
        >
          {member.active ? (
            <>
              <ShieldOff size={14} aria-hidden="true" />
              Disable
            </>
          ) : (
            <>
              <ShieldCheck size={14} aria-hidden="true" />
              Enable
            </>
          )}
        </button>
      )}
    </div>
  )
}

export default function Staff() {
  const { user } = useAuth()
  const isOwner = user?.role === 'owner'
  const assignableRoles = isOwner ? OWNER_STAFF_ROLES : STAFF_ROLES
  const canToggleMember = (member) =>
    CAN_TOGGLE_ACTIVE.includes(member.role) ||
    (isOwner && member.role === 'admin')

  const queryClient = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [serverError, setServerError] = useState(null)
  const [toggleTarget, setToggleTarget] = useState(null) // { _id, name, active }
  const [toggleError, setToggleError] = useState(null)
  const [profileDoctorId, setProfileDoctorId] = useState(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')

  const {
    data: staff,
    isLoading,
    isError,
    refetch,
  } = useQuery({ queryKey: ['staff'], queryFn: listStaff })

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(staffFormSchema),
    defaultValues: { name: '', email: '', password: '', role: 'receptionist' },
  })
  const selectedRole = watch('role')

  const createMutation = useMutation({
    mutationFn: createStaff,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      queryClient.invalidateQueries({ queryKey: ['billing'] })
      setModalOpen(false)
      reset()
    },
  })

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }) => setStaffActive(id, active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      queryClient.invalidateQueries({ queryKey: ['billing'] })
      setToggleError(null)
      setToggleTarget(null)
    },
  })

  const { sortedStaff, roleCounts, activeDoctorCount, activeOtherStaffCount } =
    useMemo(() => {
      const list = staff ?? []
      const counts = {}
      let doctors = 0
      let otherStaff = 0
      for (const member of list) {
        counts[member.role] = (counts[member.role] ?? 0) + 1
        if (member.role === 'owner' && member.isDoctor) {
          counts.doctor = (counts.doctor ?? 0) + 1
        }
        if (member.active) {
          if (isPracticingDoctor(member)) doctors += 1
          if (BILLABLE_STAFF_ROLES.includes(member.role)) otherStaff += 1
        }
      }
      const sorted = [...list].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1
        const roleDiff =
          (ROLE_ORDER[a.role] ?? 99) - (ROLE_ORDER[b.role] ?? 99)
        if (roleDiff !== 0) return roleDiff
        return (a.name ?? '').localeCompare(b.name ?? '')
      })
      return {
        sortedStaff: sorted,
        roleCounts: counts,
        activeDoctorCount: doctors,
        activeOtherStaffCount: otherStaff,
      }
    }, [staff])

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sortedStaff.filter((member) => {
      if (roleFilter === 'doctor') {
        if (!isPracticingDoctor(member)) return false
      } else if (roleFilter !== 'all' && member.role !== roleFilter) {
        return false
      }
      if (!q) return true
      const roleLabel = (ROLE_LABELS[member.role] ?? member.role).toLowerCase()
      const searchableRoles =
        member.role === 'owner' && member.isDoctor
          ? `${roleLabel} doctor`
          : roleLabel
      return (
        member.name?.toLowerCase().includes(q) ||
        member.email?.toLowerCase().includes(q) ||
        searchableRoles.includes(q)
      )
    })
  }, [sortedStaff, search, roleFilter])

  const filterRoles = useMemo(
    () =>
      Object.keys(ROLE_ORDER).filter((role) => (roleCounts[role] ?? 0) > 0),
    [roleCounts],
  )

  const openNewStaff = () => {
    setServerError(null)
    reset({ name: '', email: '', password: '', role: 'receptionist' })
    setModalOpen(true)
  }

  const onCreate = async (values) => {
    setServerError(null)
    try {
      await createMutation.mutateAsync(values)
    } catch (err) {
      setServerError(
        err.response?.data?.message ??
          'Something went wrong. Please try again.',
      )
    }
  }

  const requestToggle = (member) => {
    setToggleError(null)
    setToggleTarget(member)
  }

  const onConfirmToggle = async () => {
    setToggleError(null)
    try {
      await toggleMutation.mutateAsync({
        id: toggleTarget._id,
        active: !toggleTarget.active,
      })
    } catch (err) {
      setToggleTarget(null)
      setToggleError(
        err.response?.data?.message ??
          'Could not update staff status. Please try again.',
      )
    }
  }

  if (isLoading) return <LoadingState label="Loading staff…" />
  if (isError) return <ErrorState onRetry={refetch} />

  const isFiltered = Boolean(search.trim()) || roleFilter !== 'all'

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-gray-100">
            <UserCog size={22} className="shrink-0" aria-hidden="true" />
            Staff
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {staff.length === 0
              ? 'Manage your doctors, clinic managers, and front-desk team.'
              : `${activeDoctorCount} active ${activeDoctorCount === 1 ? 'doctor' : 'doctors'} · ${activeOtherStaffCount} active staff`}
          </p>
        </div>
        <Button onClick={openNewStaff} className="shrink-0">
          <Plus size={16} aria-hidden="true" />
          New Staff
        </Button>
      </div>

      {toggleError && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle
              size={16}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <span>{toggleError}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setToggleError(null)}
            className="shrink-0 rounded p-0.5 text-red-600 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/40"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {staff.length > 0 && (
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="w-full sm:max-w-xs">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search name or email…"
              />
            </div>
            {filterRoles.length > 1 && (
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="form-input w-full sm:w-48"
              >
                <option value="all">All roles ({staff.length})</option>
                {filterRoles.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_PLURALS[role] ?? ROLE_LABELS[role] ?? role} (
                    {roleCounts[role]})
                  </option>
                ))}
              </select>
            )}
          </div>
          {isFiltered && (
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Showing {filteredStaff.length} of {staff.length}
            </span>
          )}
        </div>
      )}

      {staff.length === 0 ? (
        <EmptyState
          title="No staff yet"
          description="Add your first doctor, receptionist, or nurse to get started."
          action={
            <Button variant="secondary" onClick={openNewStaff}>
              <Plus size={16} aria-hidden="true" />
              New Staff
            </Button>
          }
        />
      ) : filteredStaff.length === 0 ? (
        <EmptyState
          title="No matching staff"
          description="Try a different search term or clear your role filter."
          action={
            isFiltered && (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('')
                  setRoleFilter('all')
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Modern card stack on mobile */}
          <div className="space-y-3 md:hidden">
            {filteredStaff.map((member) => {
              const isSelf = String(member._id) === String(user?._id)
              const credentials = isPracticingDoctor(member)
                ? doctorCredentials(member.doctorProfile)
                : ''
              const canToggle = canToggleMember(member)
              const hasActions = isPracticingDoctor(member) || canToggle
              return (
                <article
                  key={member._id}
                  className={clsx(
                    'rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900/90',
                    !member.active && 'opacity-75',
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PatientAvatar name={member.name} size={42} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="truncate text-[0.9375rem] font-semibold text-gray-900 dark:text-gray-100">
                            {member.name}
                          </h2>
                          {isSelf && (
                            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                              You
                            </span>
                          )}
                        </div>
                        <div className="mt-1">
                          <RoleBadges member={member} />
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge status={member.active ? 'ACTIVE' : 'INACTIVE'} />
                    </div>
                  </div>

                  {credentials && (
                    <p className="mt-2.5 text-xs text-gray-500 dark:text-gray-400">
                      {credentials}
                    </p>
                  )}

                  <div className="mt-3 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                    <Mail
                      size={13}
                      className="shrink-0 text-gray-400 dark:text-gray-500"
                      aria-hidden="true"
                    />
                    <span className="truncate">{member.email}</span>
                  </div>

                  {hasActions && (
                    <div className="mt-3.5 border-t border-gray-100 pt-3 dark:border-gray-800/80">
                      <MemberActions
                        member={member}
                        canToggle={canToggle}
                        onOpenProfile={setProfileDoctorId}
                        onToggleActive={requestToggle}
                        mobile
                      />
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {/* Clean table on desktop */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block dark:border-gray-800 dark:bg-gray-900/70">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredStaff.map((member) => {
                    const isSelf = String(member._id) === String(user?._id)
                    const credentials = isPracticingDoctor(member)
                      ? doctorCredentials(member.doctorProfile)
                      : ''
                    const canToggle = canToggleMember(member)
                    return (
                      <tr
                        key={member._id}
                        className={clsx(
                          'transition-colors hover:bg-gray-50/80 dark:hover:bg-gray-800/40',
                          !member.active && 'opacity-70',
                        )}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <PatientAvatar name={member.name} size={34} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-medium text-gray-900 dark:text-gray-100">
                                  {member.name}
                                </span>
                                {isSelf && (
                                  <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                                    You
                                  </span>
                                )}
                              </div>
                              {credentials && (
                                <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                                  {credentials}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                          <span className="block max-w-[260px] truncate">
                            {member.email}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <RoleBadges member={member} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={member.active ? 'ACTIVE' : 'INACTIVE'}
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <MemberActions
                            member={member}
                            canToggle={canToggle}
                            onOpenProfile={setProfileDoctorId}
                            onToggleActive={requestToggle}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Staff Member"
      >
        <form
          onSubmit={handleSubmit(onCreate)}
          noValidate
          className="space-y-4"
        >
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertTriangle
                size={16}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {serverError}
            </div>
          )}

          <FormField
            name="name"
            label="Full name"
            hint={'For a doctor, leave out "Dr." - it\'s added automatically.'}
            error={errors.name}
          >
            <input className={inputClass} {...register('name')} />
          </FormField>
          <FormField name="email" label="Email" error={errors.email}>
            <input type="email" className={inputClass} {...register('email')} />
          </FormField>
          <FormField
            name="password"
            label="Temporary password"
            error={errors.password}
          >
            <input
              type="password"
              className={inputClass}
              {...register('password')}
            />
          </FormField>
          <FormField
            name="role"
            label="Role"
            hint={
              selectedRole === 'admin'
                ? 'Manages staff, schedules, billing records, and reports. Cannot change Settings or Subscription.'
                : undefined
            }
            error={errors.role}
          >
            <select className={inputClass} {...register('role')}>
              {assignableRoles.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </FormField>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Create Account
            </Button>
          </div>
        </form>
      </Modal>

      <DoctorProfileModal
        open={Boolean(profileDoctorId)}
        doctorId={profileDoctorId}
        onClose={() => setProfileDoctorId(null)}
      />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.active ? 'Disable staff member?' : 'Enable staff member?'
        }
        description={
          toggleTarget?.active
            ? `${toggleTarget?.name} will no longer be able to log in.`
            : `${toggleTarget?.name} will be able to log in again.`
        }
        confirmLabel={toggleTarget?.active ? 'Disable' : 'Enable'}
        variant={toggleTarget?.active ? 'danger' : 'primary'}
        loading={toggleMutation.isPending}
        onConfirm={onConfirmToggle}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  )
}
