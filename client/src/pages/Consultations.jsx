import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Plus, Stethoscope } from 'lucide-react'
import { listConsultations } from '../api/consultations.js'
import { listStaff } from '../api/staff.js'
import { isPracticingDoctor } from '../utils/roles.js'
import Button from '../components/Button.jsx'
import Pagination from '../components/Pagination.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import MobileRecordCard from '../components/MobileRecordCard.jsx'

export default function Consultations() {
  const [doctorId, setDoctorId] = useState('')
  const [page, setPage] = useState(1)

  const { data: staff } = useQuery({
    queryKey: ['staff', { practicing: true }],
    queryFn: () => listStaff({ practicing: true }),
  })
  const doctors = (staff ?? []).filter((u) => isPracticingDoctor(u))

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['consultations', { doctorId, page }],
    queryFn: () => listConsultations({ doctorId: doctorId || undefined, page, limit: 20 }),
    placeholderData: (prev) => prev,
  })

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Consultations</h1>
        <Link to="/consultations/new">
          <Button>
            <Plus size={16} aria-hidden="true" />
            New Consultation
          </Button>
        </Link>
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
            {data.pagination.total} {data.pagination.total === 1 ? 'consultation' : 'consultations'}
          </span>
        )}
      </div>

      {isLoading && <LoadingState label="Loading consultations…" />}
      {isError && <ErrorState onRetry={refetch} />}

      {!isLoading && !isError && data.consultations.length === 0 && (
        <EmptyState title="No consultations yet" description="Consultations you record will appear here." />
      )}

      {!isLoading && !isError && data.consultations.length > 0 && (
        <>
          {/* Modern card stack on mobile */}
          <div className="space-y-3 lg:hidden">
            {data.consultations.map((c) => {
              const formattedDate = new Date(c.createdAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })
              const summaryText = c.diagnosis || c.chiefComplaint
              const summaryLabel = c.diagnosis ? 'Diagnosis' : 'Complaint'
              return (
                <MobileRecordCard
                  key={c._id}
                  to={`/consultations/${c._id}`}
                  leading={<PatientAvatar name={c.patientId?.fullName} size={40} />}
                  title={c.patientId?.fullName || 'Patient'}
                  subtitle={`Dr. ${c.doctorId?.name ?? '—'}`}
                  footerLeft={formattedDate}
                  footerRight="Open summary"
                >
                  {summaryText && (
                    <div className="flex items-start gap-2 rounded-xl bg-gray-50 px-3 py-2 text-xs dark:bg-gray-800/60">
                      <Stethoscope
                        size={14}
                        className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 text-gray-700 dark:text-gray-300">
                        <span className="font-medium text-gray-500 dark:text-gray-400">{summaryLabel}: </span>
                        {summaryText}
                      </span>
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
                    <th className="px-4 py-3 font-medium">Diagnosis</th>
                    <th className="w-8 px-3 py-3" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.consultations.map((c) => (
                    <tr key={c._id} className="relative cursor-pointer [transform:translate(0)] hover:bg-gray-50/80 dark:hover:bg-gray-800/40">
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {new Date(c.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        <Link
                          to={`/consultations/${c._id}`}
                          className="text-gray-900 after:absolute after:inset-0 focus-visible:underline dark:text-gray-100"
                        >
                          {c.patientId?.fullName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                        Dr. {c.doctorId?.name}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {c.diagnosis || '—'}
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
