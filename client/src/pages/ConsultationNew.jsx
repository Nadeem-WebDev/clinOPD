import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import ConsultationForm from '../components/ConsultationForm.jsx'
import PatientContextPanel from '../components/PatientContextPanel.jsx'
import PatientPicker from '../components/PatientPicker.jsx'
import BackButton from '../components/BackButton.jsx'
import { createConsultation } from '../api/consultations.js'
import { getAppointment } from '../api/appointments.js'
import { listStaff } from '../api/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import { toConsultationPayload } from '../schemas/consultation.js'
import { isPracticingDoctor } from '../utils/roles.js'

const inputClass = 'form-input'

export default function ConsultationNew() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const appointmentId = searchParams.get('appointmentId')
  const [serverError, setServerError] = useState(null)

  // Manual mode (no appointmentId): doctor/admin picks patient + doctor directly.
  const [manualPatient, setManualPatient] = useState(null)
  const [manualDoctorId, setManualDoctorId] = useState(isPracticingDoctor(user) ? user._id : '')

  const { data: appointment, isLoading: loadingAppointment } = useQuery({
    queryKey: ['appointments', appointmentId],
    queryFn: () => getAppointment(appointmentId),
    enabled: Boolean(appointmentId),
  })
  const { data: staff } = useQuery({
    queryKey: ['staff', { practicing: true }],
    queryFn: () => listStaff({ practicing: true }),
    enabled: !appointmentId,
  })
  const doctors = useMemo(() => (staff ?? []).filter((u) => isPracticingDoctor(u)), [staff])

  const autoSelectedDoctor = useRef(false)
  useEffect(() => {
    if (!appointmentId && doctors.length === 1 && !autoSelectedDoctor.current && !manualDoctorId) {
      autoSelectedDoctor.current = true
      setManualDoctorId(doctors[0]._id)
    }
  }, [appointmentId, doctors, manualDoctorId])

  const patientId = appointmentId ? appointment?.patientId?._id : manualPatient?._id
  const doctorId = appointmentId ? appointment?.doctorId?._id : manualDoctorId

  const onSubmit = async (values) => {
    setServerError(null)
    if (!patientId || !doctorId) {
      setServerError('Select a patient and doctor first.')
      return
    }
    try {
      const consultation = await createConsultation({
        patientId,
        doctorId,
        ...(appointmentId ? { appointmentId } : {}),
        ...toConsultationPayload(values),
      })
      // Straight on to the prescription - the next step of the visit. The
      // prescription page offers a "Skip" back to the patient for visits
      // that don't need one.
      navigate(`/prescriptions/new?consultationId=${consultation._id}&afterConsultation=1`, { replace: true })
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Something went wrong. Please try again.')
    }
  }

  if (appointmentId && loadingAppointment) return null

  return (
    <div className="mx-auto">
      <BackButton />
      <h1 className="mb-6 text-xl font-semibold text-gray-900 dark:text-gray-100">New Consultation</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {!appointmentId && (
            <div className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm shadow-gray-900/[0.03] dark:border-gray-800 dark:bg-gray-900 sm:grid-cols-2">
              <div>
                <label className="form-label">
                  Patient
                </label>
                <PatientPicker
                  value={manualPatient?._id}
                  selectedLabel={manualPatient ? `${manualPatient.fullName} (${manualPatient.patientId})` : null}
                  onChange={(_id, patient) => setManualPatient(patient)}
                />
              </div>
              <div>
                <label htmlFor="doctorId" className="form-label">
                  Doctor
                </label>
                <select
                  id="doctorId"
                  className={inputClass}
                  value={manualDoctorId}
                  onChange={(e) => setManualDoctorId(e.target.value)}
                >
                  <option value="">Select a doctor…</option>
                  {doctors.map((d) => (
                    <option key={d._id} value={d._id}>
                      Dr. {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <ConsultationForm
            key={patientId ?? 'empty'}
            defaultValues={{}}
            onSubmit={onSubmit}
            submitLabel="Save Consultation"
            serverError={serverError}
          />
        </div>
        <aside className="min-w-0 lg:col-span-1">
          {patientId && <PatientContextPanel patientId={patientId} />}
        </aside>
      </div>
    </div>
  )
}
