import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import {
  Pencil,
  Lock,
  Stethoscope,
  FileText,
  Receipt,
  Phone,
  Mail,
  MapPin,
  HeartPulse,
  Droplet,
  AlertTriangle,
  UserRound,
  ChevronRight,
  PhoneCall,
} from 'lucide-react'
import { getPatient, getPatientVisits, getPatientFollowUps } from '../api/patients.js'
import { listAppointments } from '../api/appointments.js'
import { listConsultations } from '../api/consultations.js'
import { listPrescriptions } from '../api/prescriptions.js'
import { listInvoices } from '../api/invoices.js'
import { listDocuments, uploadDocument, getDocumentUrl, deleteDocument } from '../api/documents.js'
import { useAuth } from '../context/AuthContext.jsx'
import PatientAvatar from '../components/PatientAvatar.jsx'
import Button from '../components/Button.jsx'
import BackButton from '../components/BackButton.jsx'
import StatusBadge, { WalkInTag } from '../components/StatusBadge.jsx'
import RestrictedTabList from '../components/RestrictedTabList.jsx'
import DocumentUploadForm from '../components/DocumentUploadForm.jsx'
import DocumentList from '../components/DocumentList.jsx'
import LoadingState from '../components/LoadingState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { formatDate, localDateStr } from '../utils/date.js'

const CAN_EDIT = ['owner', 'admin', 'receptionist', 'nurse']
// Gated to owner/admin/doctor - the spec's "don't expose medical notes to
// receptionists" rule, applied to prescriptions too (arguably even more
// sensitive: actual medications).
const CAN_VIEW_CLINICAL = ['owner', 'admin', 'doctor']
// Billing is front-desk/admin territory, not clinical data - the inverse
// gate from consultations/prescriptions.
const CAN_VIEW_BILLING = ['owner', 'admin', 'receptionist']
// Follow-up dates: clinical staff plus the front desk, who book them (the
// server leaves the doctor's instructions out for receptionists).
const CAN_VIEW_FOLLOW_UPS = ['owner', 'admin', 'doctor', 'receptionist']

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'visits', label: 'Visits' },
  { key: 'consultations', label: 'Consultations' },
  { key: 'prescriptions', label: 'Prescriptions' },
  { key: 'appointments', label: 'Appointments' },
  { key: 'billing', label: 'Billing' },
  { key: 'documents', label: 'Documents' },
  { key: 'followups', label: 'Follow-ups' },
]

function calculateAge(patient) {
  if (patient.age != null) return patient.age
  if (!patient.dob) return null
  const diff = Date.now() - new Date(patient.dob).getTime()
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000))
}

function SectionCard({ icon: Icon, title, children }) {
  return (
    <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm sm:p-5 dark:border-gray-800 dark:bg-gray-900/90">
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

function DetailRow({ icon: Icon, label, value, fallback = 'Not added', children }) {
  const hasContent = Boolean(children) || Boolean(value)
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      {Icon && (
        <Icon
          size={15}
          className="mt-0.5 shrink-0 text-gray-400 dark:text-gray-500"
          aria-hidden="true"
        />
      )}
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
          {label}
        </dt>
        <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">
          {children || (hasContent ? value : (
            <span className="text-gray-400 dark:text-gray-500">{fallback}</span>
          ))}
        </dd>
      </div>
    </div>
  )
}

function RecordLink({ to, title, meta }) {
  return (
    <li>
      <Link
        to={to}
        className="group flex items-center justify-between gap-3 rounded-2xl border border-gray-200/90 bg-white p-3.5 text-sm shadow-sm transition-colors hover:border-blue-300 hover:bg-gray-50/70 sm:p-4 dark:border-gray-800 dark:bg-gray-900/90 dark:hover:border-blue-700 dark:hover:bg-gray-800/40"
      >
        <div className="min-w-0 flex-1">
          <span className="block truncate font-medium text-gray-900 dark:text-gray-100">
            {title}
          </span>
          <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
            {meta}
          </span>
        </div>
        <ChevronRight
          size={16}
          className="shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-gray-500 dark:group-hover:text-blue-400"
          aria-hidden="true"
        />
      </Link>
    </li>
  )
}

const formatMediumDate = (value) => new Date(value).toLocaleDateString([], { dateStyle: 'medium' })
const chipClass =
  'inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 dark:border-gray-700 dark:bg-gray-800/70 dark:text-gray-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/50 dark:hover:text-blue-300'

// One visit: appointment (if any) + its consultation, prescriptions and
// bills. Which parts are present depends on the role - the server already
// left out what this user may not see.
function VisitItem({ visit }) {
  const heading = visit.billOnly ? 'Bill only' : visit.status ? null : 'Consultation'
  return (
    <li className="rounded-2xl border border-gray-200/90 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900/90">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 dark:text-gray-100">
            {new Date(visit.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
            {visit.isWalkIn && <WalkInTag />}
          </p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {[visit.doctor && `Dr. ${visit.doctor.name}`, visit.tokenNumber && `Token ${visit.tokenNumber}`]
              .filter(Boolean)
              .join(' · ') || '—'}
          </p>
        </div>
        {visit.status ? (
          <StatusBadge status={visit.status} />
        ) : (
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{heading}</span>
        )}
      </div>

      {(visit.consultation || visit.prescriptions.length > 0 || visit.invoices.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-100 pt-3 dark:border-gray-800/80">
          {visit.consultation?.id && (
            <Link to={`/consultations/${visit.consultation.id}`} className={chipClass}>
              <Stethoscope size={14} aria-hidden="true" />
              {visit.consultation.diagnosis || 'Consultation'}
            </Link>
          )}
          {visit.consultation?.recorded && (
            <span className="inline-flex items-center gap-1.5 px-1 py-1 text-xs text-gray-500 dark:text-gray-400">
              <Stethoscope size={14} aria-hidden="true" />
              Consultation recorded
            </span>
          )}
          {visit.prescriptions.map((p) => (
            <Link key={p.id} to={`/prescriptions/${p.id}`} className={chipClass}>
              <FileText size={14} aria-hidden="true" />
              Prescription · {p.medicineCount} {p.medicineCount === 1 ? 'medicine' : 'medicines'} ·{' '}
              {p.finalized ? 'Finalized' : 'Draft'}
            </Link>
          ))}
          {visit.invoices.map((inv) => (
            <Link key={inv.id} to={`/billing/${inv.id}`} className={chipClass}>
              <Receipt size={14} aria-hidden="true" />
              {inv.invoiceNumber} · {inv.total.toFixed(2)}
              <StatusBadge status={inv.paymentStatus} />
            </Link>
          ))}
        </div>
      )}
    </li>
  )
}

const FOLLOW_UP_STATUS = {
  due_today: { label: 'Due today', className: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  overdue: { label: 'Overdue', className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' },
  upcoming: { label: 'Upcoming', className: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' },
  done: { label: 'Done', className: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' },
}

function FollowUpItem({ followUp }) {
  const status = FOLLOW_UP_STATUS[followUp.status]
  const details = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 dark:text-gray-100">{formatMediumDate(followUp.followUpDate)}</p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Set by {followUp.doctor ? `Dr. ${followUp.doctor.name}` : 'the doctor'} on {formatMediumDate(followUp.setOn)}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}>{status.label}</span>
      </div>
      {followUp.instructions && (
        <p className="mt-2.5 border-t border-gray-100 pt-2.5 text-sm text-gray-700 dark:border-gray-800/80 dark:text-gray-300">
          {followUp.instructions}
        </p>
      )}
    </>
  )
  const boxClass = 'block rounded-2xl border border-gray-200/90 bg-white p-4 text-sm shadow-sm dark:border-gray-800 dark:bg-gray-900/90'
  return (
    <li>
      {followUp.consultationId ? (
        <Link
          to={`/consultations/${followUp.consultationId}`}
          className={`${boxClass} transition-colors hover:border-blue-300 hover:bg-gray-50/70 dark:hover:border-blue-700 dark:hover:bg-gray-800/40`}
        >
          {details}
        </Link>
      ) : (
        <div className={boxClass}>{details}</div>
      )}
    </li>
  )
}

function DocumentsTab({ patientId, canView }) {
  const queryClient = useQueryClient()
  const queryKey = ['documents', { patientId }]

  const { data: documents, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => listDocuments({ patientId }),
    enabled: canView,
  })

  const uploadMutation = useMutation({
    mutationFn: (values) => uploadDocument({ patientId, ...values }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteDocument,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })

  const handleView = async (id) => {
    const url = await getDocumentUrl(id)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (!canView) {
    return <EmptyState icon={Lock} title="Restricted" description="Not shown to your role." />
  }
  if (isLoading) return <LoadingState label="Loading documents…" />
  if (isError) return <ErrorState onRetry={refetch} />

  return (
    <div className="space-y-4">
      <DocumentUploadForm onUpload={(values) => uploadMutation.mutateAsync(values)} />
      {documents.length === 0 ? (
        <EmptyState title="No documents yet" description="Upload a report, scan, or previous prescription." />
      ) : (
        <DocumentList
          documents={documents}
          onView={handleView}
          onDelete={(id) => deleteMutation.mutateAsync(id)}
        />
      )}
    </div>
  )
}

export default function PatientProfile() {
  const { id } = useParams()
  const { user } = useAuth()
  const [tab, setTab] = useState('overview')
  const canViewClinical = CAN_VIEW_CLINICAL.includes(user?.role)

  const { data: patient, isLoading, isError, refetch } = useQuery({
    queryKey: ['patients', id],
    queryFn: () => getPatient(id),
  })

  if (isLoading) return <LoadingState label="Loading patient…" />
  if (isError) return <ErrorState onRetry={refetch} />

  const age = calculateAge(patient)
  const bloodGroup =
    patient.bloodGroup && patient.bloodGroup !== 'unknown'
      ? patient.bloodGroup
      : null
  const allergies = patient.allergies?.filter(Boolean) ?? []
  const conditions = patient.medicalConditions?.filter(Boolean) ?? []
  const emergencyName = patient.emergencyContact?.name?.trim()
  const emergencyPhone = patient.emergencyContact?.phone?.trim()

  return (
    <div>
      <BackButton />

      {/* Patient header card */}
      <section className="mb-5 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm sm:p-5 dark:border-gray-800 dark:bg-gray-900/90">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <PatientAvatar name={patient.fullName} size={52} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-100">
                  {patient.fullName}
                </h1>
                <span className="inline-flex rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/15 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-400/20">
                  {patient.patientId}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 sm:text-sm dark:text-gray-400">
                <span className="capitalize">
                  {age ?? '—'} yrs · {patient.gender}
                </span>
                {patient.phone && (
                  <a
                    href={`tel:${patient.phone}`}
                    className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-gray-700 hover:text-blue-600 dark:text-gray-300 dark:hover:text-blue-400"
                  >
                    <Phone size={13} className="shrink-0 text-gray-400 dark:text-gray-500" aria-hidden="true" />
                    {patient.phone}
                  </a>
                )}
                {bloodGroup && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-1.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/15 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-400/20">
                    <Droplet size={11} aria-hidden="true" />
                    {bloodGroup}
                  </span>
                )}
              </div>
            </div>
          </div>
          {CAN_EDIT.includes(user?.role) && (
            <Link to={`/patients/${id}/edit`} className="shrink-0">
              <Button variant="secondary" className="px-3 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm">
                <Pencil size={14} aria-hidden="true" />
                Edit
              </Button>
            </Link>
          )}
        </div>

        {allergies.length > 0 && (
          <div
            role="note"
            className="mt-3.5 flex items-start gap-2 rounded-xl border border-red-200/80 bg-red-50/80 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-semibold">Allergies:</span> {allergies.join(', ')}
            </span>
          </div>
        )}
      </section>

      {/* Single-row scrollable underlined tabs */}
      <div
        role="tablist"
        aria-label="Patient sections"
        className="flex gap-1 overflow-x-auto border-b border-gray-200 dark:border-gray-800"
      >
        {TABS.map((t) => {
          const active = tab === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={clsx(
                'shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500',
                active
                  ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700 dark:text-gray-400 dark:hover:border-gray-700 dark:hover:text-gray-200',
              )}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      <div className="pt-5">
        {tab === 'overview' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SectionCard icon={UserRound} title="Contact details">
              <dl className="divide-y divide-gray-100 dark:divide-gray-800/80">
                <DetailRow icon={Phone} label="Phone">
                  {patient.phone ? (
                    <a
                      href={`tel:${patient.phone}`}
                      className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {patient.phone}
                    </a>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">Not added</span>
                  )}
                </DetailRow>
                <DetailRow icon={Mail} label="Email">
                  {patient.email ? (
                    <a
                      href={`mailto:${patient.email}`}
                      className="break-all text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {patient.email}
                    </a>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">Not added</span>
                  )}
                </DetailRow>
                <DetailRow icon={MapPin} label="Address" value={patient.address} />
                <DetailRow icon={PhoneCall} label="Emergency contact">
                  {emergencyName || emergencyPhone ? (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {emergencyName && <span>{emergencyName}</span>}
                      {emergencyPhone && (
                        <a
                          href={`tel:${emergencyPhone}`}
                          className="text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {emergencyPhone}
                        </a>
                      )}
                    </span>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">Not added</span>
                  )}
                </DetailRow>
              </dl>
            </SectionCard>

            <SectionCard icon={HeartPulse} title="Medical summary">
              <dl className="divide-y divide-gray-100 dark:divide-gray-800/80">
                <DetailRow icon={Droplet} label="Blood group">
                  {bloodGroup ? (
                    <span className="inline-flex rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/15 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-400/20">
                      {bloodGroup}
                    </span>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">Not recorded</span>
                  )}
                </DetailRow>
                <DetailRow icon={AlertTriangle} label="Allergies">
                  {allergies.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {allergies.map((item) => (
                        <span
                          key={item}
                          className="inline-flex rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/15 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-400/20"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">None recorded</span>
                  )}
                </DetailRow>
                <DetailRow icon={HeartPulse} label="Medical conditions">
                  {conditions.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {conditions.map((item) => (
                        <span
                          key={item}
                          className="inline-flex rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/15 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-400/20"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">None recorded</span>
                  )}
                </DetailRow>
                <DetailRow
                  icon={FileText}
                  label="Medical history"
                  value={patient.medicalHistory}
                  fallback="None recorded"
                />
                <DetailRow icon={FileText} label="Notes">
                  {patient.notes ? (
                    <p className="mt-1 whitespace-pre-line rounded-xl bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-800/50 dark:text-gray-300">
                      {patient.notes}
                    </p>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">No notes yet</span>
                  )}
                </DetailRow>
              </dl>
            </SectionCard>
          </div>
        )}

        {tab === 'consultations' && (
          <RestrictedTabList
            active={tab === 'consultations'}
            canView={canViewClinical}
            queryKey={['consultations', { patientId: id }]}
            queryFn={async () => (await listConsultations({ patientId: id, limit: 20 })).consultations}
            emptyTitle="No consultations yet"
            emptyDescription="Past visits will appear here."
            renderItem={(c) => (
              <RecordLink
                key={c._id}
                to={`/consultations/${c._id}`}
                title={c.diagnosis || 'No diagnosis recorded'}
                meta={`${formatDate(c.createdAt)} · Dr. ${c.doctorId?.name}`}
              />
            )}
          />
        )}

        {tab === 'prescriptions' && (
          <RestrictedTabList
            active={tab === 'prescriptions'}
            canView={canViewClinical}
            queryKey={['prescriptions', { patientId: id }]}
            queryFn={async () => (await listPrescriptions({ patientId: id, limit: 20 })).prescriptions}
            emptyTitle="No prescriptions yet"
            emptyDescription="Prescriptions from consultations will appear here."
            renderItem={(p) => (
              <RecordLink
                key={p._id}
                to={`/prescriptions/${p._id}`}
                title={p.medicines.map((m) => m.name).join(', ')}
                meta={`${formatDate(p.createdAt)} · ${p.finalized ? 'Finalized' : 'Draft'}`}
              />
            )}
          />
        )}

        {tab === 'billing' && (
          <RestrictedTabList
            active={tab === 'billing'}
            canView={CAN_VIEW_BILLING.includes(user?.role)}
            queryKey={['invoices', { patientId: id }]}
            queryFn={async () => (await listInvoices({ patientId: id, limit: 20 })).invoices}
            emptyTitle="No invoices yet"
            emptyDescription="Bills for this patient will appear here."
            renderItem={(inv) => (
              <li key={inv._id}>
                <Link
                  to={`/billing/${inv._id}`}
                  className="group flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200/90 bg-white p-3.5 text-sm shadow-sm transition-colors hover:border-blue-300 hover:bg-gray-50/70 sm:p-4 dark:border-gray-800 dark:bg-gray-900/90 dark:hover:border-blue-700 dark:hover:bg-gray-800/40"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                      {inv.invoiceNumber}
                    </span>
                    <span className="ml-2 text-gray-600 dark:text-gray-300">
                      ₹{inv.total.toFixed(2)}
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                      {formatDate(inv.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={inv.paymentStatus} />
                    <ChevronRight
                      size={16}
                      className="shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-gray-500 dark:group-hover:text-blue-400"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </li>
            )}
          />
        )}

        {tab === 'documents' && <DocumentsTab patientId={id} canView={canViewClinical} />}

        {tab === 'visits' && (
          <RestrictedTabList
            active={tab === 'visits'}
            canView
            queryKey={['patients', id, 'visits']}
            queryFn={() => getPatientVisits(id)}
            emptyTitle="No visits yet"
            emptyDescription="Each time this patient is seen - with the consultation, prescription and bill - appears here."
            renderItem={(visit) => <VisitItem key={visit.key} visit={visit} />}
          />
        )}

        {tab === 'followups' && (
          <RestrictedTabList
            active={tab === 'followups'}
            canView={CAN_VIEW_FOLLOW_UPS.includes(user?.role)}
            queryKey={['patients', id, 'follow-ups']}
            queryFn={() => getPatientFollowUps(id)}
            emptyTitle="No follow-ups"
            emptyDescription="Follow-up dates a doctor sets during a consultation appear here."
            renderItem={(followUp) => <FollowUpItem key={followUp.key} followUp={followUp} />}
          />
        )}

        {tab === 'appointments' && (
          <RestrictedTabList
            active={tab === 'appointments'}
            canView
            queryKey={['appointments', { patientId: id, limit: 20 }]}
            queryFn={async () => (await listAppointments({ patientId: id, limit: 20 })).appointments}
            emptyTitle="No appointments yet"
            emptyDescription="Appointments for this patient will appear here."
            renderItem={(appointment) => (
              <RecordLink
                key={appointment._id}
                to={`/appointments?date=${localDateStr(appointment.scheduledAt)}`}
                title={new Date(appointment.scheduledAt).toLocaleString([], {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
                meta={`Dr. ${appointment.doctorId?.name} · ${appointment.status}`}
              />
            )}
          />
        )}
      </div>
    </div>
  )
}
