import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Phone, Plus } from 'lucide-react'
import { listPatients } from '../api/patients.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useDebouncedValue } from '../hooks/useDebouncedValue.js'
import SearchInput from '../components/SearchInput.jsx'
import Pagination from '../components/Pagination.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import MobileRecordCard from '../components/MobileRecordCard.jsx'
import Button from '../components/Button.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'

const CAN_REGISTER = ['owner', 'admin', 'receptionist']

function calculateAge(patient) {
  if (patient.age != null) return patient.age
  if (!patient.dob) return null
  const diff = Date.now() - new Date(patient.dob).getTime()
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000))
}

export default function Patients() {
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['patients', { search: debouncedSearch, page }],
    queryFn: () => listPatients({ search: debouncedSearch, page }),
    placeholderData: (prev) => prev,
  })

  return (
    <div>
      <div className="mb-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            Patients
          </h1>
          {CAN_REGISTER.includes(user?.role) && (
            <Link to="/patients/new" className="shrink-0">
              <Button
                aria-label="Register Patient"
                className="whitespace-nowrap px-3 py-2 sm:px-4"
              >
                <Plus size={16} aria-hidden="true" />
                <span>
                  Register<span className="hidden sm:inline"> Patient</span>
                </span>
              </Button>
            </Link>
          )}
        </div>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Search by patient ID, name, or phone.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="w-full sm:max-w-sm">
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search patients…"
          />
        </div>
        {!isLoading && !isError && data?.pagination?.total > 0 && (
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {data.pagination.total} {data.pagination.total === 1 ? 'patient' : 'patients'}
          </span>
        )}
      </div>

      {isLoading && <LoadingState label="Loading patients…" />}

      {isError && <ErrorState onRetry={refetch} />}

      {!isLoading && !isError && data.patients.length === 0 && (
        <EmptyState
          title={search ? 'No patients match your search' : 'No patients yet'}
          description={
            search
              ? 'Try a different name, phone number, or patient ID.'
              : 'Register your first patient to get started.'
          }
          action={
            !search &&
            CAN_REGISTER.includes(user?.role) && (
              <Link to="/patients/new">
                <Button variant="secondary">
                  <Plus size={16} aria-hidden="true" />
                  Register Patient
                </Button>
              </Link>
            )
          }
        />
      )}

      {!isLoading && !isError && data.patients.length > 0 && (
        <>
          {/* Modern card stack on mobile */}
          <div className="space-y-3 md:hidden">
            {data.patients.map((patient) => {
              const age = calculateAge(patient)
              const meta = [age != null ? `${age} yrs` : null, patient.gender].filter(Boolean).join(' · ')
              return (
                <MobileRecordCard
                  key={patient._id}
                  to={`/patients/${patient._id}`}
                  leading={<PatientAvatar name={patient.fullName} size={42} />}
                  title={patient.fullName}
                  subtitle={<span className="capitalize">{meta || '—'}</span>}
                  trailing={
                    <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      {patient.patientId}
                    </span>
                  }
                  footerIcon={Phone}
                  footerLeft={patient.phone || 'No phone'}
                  footerRight="View profile"
                />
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
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Age / Gender</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="w-8 px-3 py-3" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.patients.map((patient) => (
                    <tr
                      key={patient._id}
                      className="relative cursor-pointer [transform:translate(0)] hover:bg-gray-50/80 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-4 py-3">
                        <Link
                          to={`/patients/${patient._id}`}
                          className="flex items-center gap-3 text-gray-900 after:absolute after:inset-0 dark:text-gray-100"
                        >
                          <PatientAvatar name={patient.fullName} size={28} />
                          <span className="font-medium">{patient.fullName}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {patient.patientId}
                      </td>
                      <td className="px-4 py-3 capitalize text-gray-500 dark:text-gray-400">
                        {calculateAge(patient) ?? '—'} · {patient.gender}
                      </td>
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {patient.phone}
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
