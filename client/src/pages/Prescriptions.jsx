import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Pill } from 'lucide-react'
import { listPrescriptions } from '../api/prescriptions.js'
import { listStaff } from '../api/staff.js'
import { isPracticingDoctor } from '../utils/roles.js'
import Pagination from '../components/Pagination.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import MobileRecordCard from '../components/MobileRecordCard.jsx'

export default function Prescriptions() {
  const [doctorId, setDoctorId] = useState('')
  const [page, setPage] = useState(1)

  const { data: staff } = useQuery({
    queryKey: ['staff', { practicing: true }],
    queryFn: () => listStaff({ practicing: true }),
  })
  const doctors = (staff ?? []).filter((u) => isPracticingDoctor(u))

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['prescriptions', { doctorId, page }],
    queryFn: () => listPrescriptions({ doctorId: doctorId || undefined, page, limit: 20 }),
    placeholderData: (prev) => prev,
  })

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Prescriptions</h1>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Filter by doctor"
          value={doctorId}
          onChange={(e) => {
            setDoctorId(e.target.value)
            setPage(1)
          }}
          className="form-input form-input-sm w-auto"
        >
          <option value="">All doctors</option>
          {doctors.map((d) => (
            <option key={d._id} value={d._id}>
              Dr. {d.name}
            </option>
          ))}
        </select>
        {!isLoading && !isError && data?.pagination?.total > 0 && (
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {data.pagination.total} {data.pagination.total === 1 ? 'prescription' : 'prescriptions'}
          </span>
        )}
      </div>

      {isLoading && <LoadingState label="Loading prescriptions…" />}
      {isError && <ErrorState onRetry={refetch} />}

      {!isLoading && !isError && data.prescriptions.length === 0 && (
        <EmptyState
          title="No prescriptions yet"
          description="Prescriptions are created from a consultation."
        />
      )}

      {!isLoading && !isError && data.prescriptions.length > 0 && (
        <>
          {/* Modern card stack on mobile */}
          <div className="space-y-3 lg:hidden">
            {data.prescriptions.map((p) => {
              const formattedDate = new Date(p.createdAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })
              const meds = p.medicines ?? []
              return (
                <MobileRecordCard
                  key={p._id}
                  to={`/prescriptions/${p._id}`}
                  leading={<PatientAvatar name={p.patientId?.fullName} size={40} />}
                  title={p.patientId?.fullName || 'Patient'}
                  subtitle={`Dr. ${p.doctorId?.name ?? '—'}`}
                  trailing={
                    <span
                      className={
                        p.finalized
                          ? 'inline-flex rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300'
                          : 'inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                      }
                    >
                      {p.finalized ? 'Finalized' : 'Draft'}
                    </span>
                  }
                  footerLeft={formattedDate}
                  footerRight="View Rx"
                >
                  {meds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {meds.slice(0, 3).map((m, idx) => (
                        <span
                          key={`${m.name}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                        >
                          <Pill size={11} className="shrink-0 text-blue-500 dark:text-blue-400" aria-hidden="true" />
                          {m.name}
                        </span>
                      ))}
                      {meds.length > 3 && (
                        <span className="inline-flex items-center rounded-lg bg-gray-100 px-2 py-1 text-xs font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                          +{meds.length - 3} more
                        </span>
                      )}
                    </div>
                  )}
                </MobileRecordCard>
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
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:block dark:border-gray-800 dark:bg-gray-900/70">
            <div className="overflow-x-auto">
              <table className="row-link-table w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Doctor</th>
                    <th className="px-4 py-3 font-medium">Medicines</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="w-8 px-3 py-3" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.prescriptions.map((p) => (
                    <tr key={p._id} className="relative cursor-pointer [transform:translate(0)] hover:bg-gray-50/80 dark:hover:bg-gray-800/40">
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {new Date(p.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        <Link
                          to={`/prescriptions/${p._id}`}
                          className="text-gray-900 after:absolute after:inset-0 focus-visible:underline dark:text-gray-100"
                        >
                          {p.patientId?.fullName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                        Dr. {p.doctorId?.name}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {p.medicines.map((m) => m.name).join(', ') || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            p.finalized
                              ? 'inline-flex rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300'
                              : 'inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }
                        >
                          {p.finalized ? 'Finalized' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-gray-400" aria-hidden="true">
                        <ChevronRight size={16} className="inline-block" />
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
