import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import {
  Building2,
  ChevronRight,
  Clock,
  UserRound,
} from 'lucide-react'
import StatCard from '../../components/StatCard.jsx'
import StatusBadge from '../../components/StatusBadge.jsx'
import PatientAvatar from '../../components/PatientAvatar.jsx'
import SearchInput from '../../components/SearchInput.jsx'
import Pagination from '../../components/Pagination.jsx'
import LoadingState from '../../components/LoadingState.jsx'
import ErrorState from '../../components/ErrorState.jsx'
import EmptyState from '../../components/EmptyState.jsx'
import { getPlatformOverview, listPlatformClinics } from '../../api/platform.js'
import { timeAgo, formatDate } from './format.js'

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'suspended', label: 'Suspended' },
]

function Overview() {
  const { data, isLoading } = useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: getPlatformOverview,
  })
  if (isLoading || !data) return null
  return (
    <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
      <StatCard label="Clinics" value={data.clinics} />
      <StatCard label="Active, last 7 days" value={data.activeClinics7d} />
      <StatCard label="New, last 30 days" value={data.newClinics30d} />
      <StatCard label="Suspended" value={data.suspended} />
      <StatCard label="Patients" value={data.patients} />
      <StatCard label="Appointments, 30 days" value={data.appointments30d} />
    </div>
  )
}

export default function PlatformClinics() {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [
      'platform',
      'clinics',
      { search: debouncedSearch, status, page },
    ],
    queryFn: () =>
      listPlatformClinics({
        search: debouncedSearch || undefined,
        status,
        page,
      }),
    placeholderData: keepPreviousData,
  })

  const total = data?.pagination?.total ?? 0

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-gray-100">
            <Building2 size={22} className="shrink-0" aria-hidden="true" />
            Clinics
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Monitor workspace activity, manage billing overrides, and support clinic teams.
          </p>
        </div>
        {!isLoading && !isError && total > 0 && (
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {total} {total === 1 ? 'clinic' : 'clinics'}
          </span>
        )}
      </div>

      <Overview />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:w-80">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search clinic, staff name or email"
          />
        </div>
        <div
          className="flex rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-800 dark:bg-gray-900"
          role="group"
          aria-label="Status"
        >
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={status === f.key}
              onClick={() => {
                setStatus(f.key)
                setPage(1)
              }}
              className={clsx(
                'flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors sm:flex-none',
                status === f.key
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <LoadingState label="Loading clinics…" />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : data.clinics.length === 0 ? (
        <EmptyState
          title={
            debouncedSearch ? 'No clinics match that search' : 'No clinics yet'
          }
        />
      ) : (
        <>
          {/* Modern cards on mobile */}
          <div className="space-y-3 md:hidden">
            {data.clinics.map((c) => (
              <Link
                key={c._id}
                to={`/platform/clinics/${c._id}`}
                className="group block rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm transition-colors hover:border-blue-300 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-800 dark:bg-gray-900/90 dark:hover:border-blue-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <PatientAvatar name={c.name} size={40} />
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-semibold text-gray-900 group-hover:text-blue-600 dark:text-gray-100 dark:group-hover:text-blue-400">
                        {c.name}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-xs text-gray-500 dark:text-gray-400">
                        /q/{c.slug}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={c.active ? 'ACTIVE' : 'SUSPENDED'} />
                  </div>
                </div>

                {c.owner && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                    <UserRound
                      size={13}
                      className="shrink-0 text-gray-400 dark:text-gray-500"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {c.owner.name}
                      </span>{' '}
                      · {c.owner.email}
                    </span>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-3 divide-x divide-gray-200/80 rounded-xl bg-gray-50 py-2.5 text-center dark:divide-gray-700/70 dark:bg-gray-800/60">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Staff
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                      {c.staffCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Patients
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                      {c.patientCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Appts 30d
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                      {c.appointments30d}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 text-xs text-gray-500 dark:border-gray-800/80 dark:text-gray-400">
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                    <Clock
                      size={12}
                      className="shrink-0 text-gray-400 dark:text-gray-500"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {c.lastActivityAt ? timeAgo(c.lastActivityAt) : 'Never'} · Joined{' '}
                      {formatDate(c.createdAt)}
                    </span>
                  </span>
                  <ChevronRight
                    size={15}
                    className="shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-gray-500 dark:group-hover:text-blue-400"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            ))}
            <Pagination
              page={data.pagination.page}
              pages={data.pagination.pages}
              total={data.pagination.total}
              onPageChange={setPage}
              className="rounded-2xl border border-t border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900/90"
            />
          </div>

          {/* Clean table on desktop */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block dark:border-gray-800 dark:bg-gray-900/70">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Clinic</th>
                    <th className="px-4 py-3 font-medium">Owner</th>
                    <th className="px-4 py-3 text-right font-medium">Staff</th>
                    <th className="px-4 py-3 text-right font-medium">Patients</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Appts (30d)
                    </th>
                    <th className="px-4 py-3 font-medium">Last active</th>
                    <th className="px-4 py-3 font-medium">Joined</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="w-8 px-3 py-3" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.clinics.map((c) => (
                    <tr
                      key={c._id}
                      className="relative cursor-pointer [transform:translate(0)] transition-colors hover:bg-gray-50/80 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-4 py-3">
                        <Link
                          to={`/platform/clinics/${c._id}`}
                          className="flex items-center gap-3 after:absolute after:inset-0"
                        >
                          <PatientAvatar name={c.name} size={32} />
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-blue-600 dark:text-blue-400">
                              {c.name}
                            </span>
                            <span className="block truncate font-mono text-xs text-gray-500 dark:text-gray-400">
                              /q/{c.slug}
                            </span>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                        {c.owner ? (
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-gray-900 dark:text-gray-100">
                              {c.owner.name}
                            </span>
                            <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                              {c.owner.email}
                            </span>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-gray-900 dark:text-gray-100">
                        {c.staffCount}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-gray-900 dark:text-gray-100">
                        {c.patientCount}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-gray-900 dark:text-gray-100">
                        {c.appointments30d}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                        {c.lastActivityAt ? timeAgo(c.lastActivityAt) : 'Never'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                        {formatDate(c.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.active ? 'ACTIVE' : 'SUSPENDED'} />
                      </td>
                      <td className="px-3 py-3 text-right text-gray-400 dark:text-gray-500">
                        <ChevronRight size={16} aria-hidden="true" />
                      </td>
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
    </div>
  )
}
