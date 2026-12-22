import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import InvoiceForm from '../components/InvoiceForm.jsx'
import PatientPicker from '../components/PatientPicker.jsx'
import BackButton from '../components/BackButton.jsx'
import { listStaff } from '../api/staff.js'
import { getClinicSettings } from '../api/clinic.js'
import { createInvoice } from '../api/invoices.js'
import { prescriptionMedicinesToInvoiceItems, toInvoicePayload } from '../schemas/invoice.js'
import { consultationFeeFor } from '../schemas/staff.js'
import { isPracticingDoctor } from '../utils/roles.js'

const inputClass = 'form-input'

export default function InvoiceNew() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const billingHandoff = state?.billingHandoff
  const [serverError, setServerError] = useState(null)
  const [patient, setPatient] = useState(billingHandoff?.patient ?? null)
  const [doctorId, setDoctorId] = useState(billingHandoff?.doctorId ?? '')

  const { data: staff } = useQuery({
    queryKey: ['staff', { practicing: true }],
    queryFn: () => listStaff({ practicing: true }),
  })
  const doctors = useMemo(() => (staff ?? []).filter((u) => isPracticingDoctor(u)), [staff])

  const autoSelectedDoctor = useRef(false)
  useEffect(() => {
    if (!billingHandoff && doctors.length === 1 && !autoSelectedDoctor.current && !doctorId) {
      autoSelectedDoctor.current = true
      setDoctorId(doctors[0]._id)
    }
  }, [billingHandoff, doctors, doctorId])

  // The consultation fee prefills the bill's line item - the chosen
  // doctor's own fee, else Clinic Settings' default - so the receptionist
  // starts from a sensible amount instead of a blank price on every invoice.
  const { data: clinic } = useQuery({ queryKey: ['clinic', 'settings'], queryFn: getClinicSettings })
  const fee = clinic ? String(consultationFeeFor(doctors.find((d) => d._id === doctorId), clinic)) : undefined

  const onSubmit = async (values) => {
    setServerError(null)
    if (!patient) {
      setServerError('Select a patient first.')
      return
    }
    try {
      const invoice = await createInvoice({
        patientId: patient._id,
        ...(doctorId ? { doctorId } : {}),
        ...(billingHandoff?.appointmentId ? { appointmentId: billingHandoff.appointmentId } : {}),
        ...(billingHandoff?.consultationId ? { consultationId: billingHandoff.consultationId } : {}),
        ...toInvoicePayload(values),
      })
      navigate(`/billing/${invoice._id}`, { replace: true })
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Something went wrong. Please try again.')
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <BackButton />
      <h1 className="mb-6 text-xl font-semibold text-gray-900 dark:text-gray-100">Create Bill</h1>

      {billingHandoff && (
        <p
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:bg-blue-950 dark:text-blue-300"
        >
          Prescription details are included. Review the quantities and enter each medicine&apos;s price.
          {billingHandoff.prescriptionId && (
            <Link
              to={`/prescriptions/${billingHandoff.prescriptionId}`}
              className="font-medium underline hover:no-underline"
            >
              View / finalize prescription
            </Link>
          )}
        </p>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm shadow-gray-900/[0.03] dark:border-gray-800 dark:bg-gray-900 sm:grid-cols-2">
        <div>
          <label className="form-label">
            Patient
          </label>
          {billingHandoff ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-sm font-medium text-gray-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-gray-100">
              {patient?.fullName} ({patient?.patientId})
            </div>
          ) : (
            <PatientPicker
              value={patient?._id}
              selectedLabel={patient ? `${patient.fullName} (${patient.patientId})` : null}
              onChange={(_id, p) => setPatient(p)}
            />
          )}
        </div>
        <div>
          {billingHandoff ? (
            <>
              <span className="form-label">Doctor</span>
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-sm font-medium text-gray-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-gray-100">
                Dr. {billingHandoff.doctor?.name ?? doctors.find((d) => d._id === doctorId)?.name}
              </div>
            </>
          ) : (
            <>
              <label htmlFor="doctorId" className="form-label">
                Doctor (optional)
              </label>
              <select id="doctorId" className={inputClass} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="">None</option>
                {doctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    Dr. {d.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      <InvoiceForm
        defaultValues={{
          items: [
            {
              description: 'Consultation Fee',
              quantity: '1',
              unitPrice: fee ?? '',
            },
            ...prescriptionMedicinesToInvoiceItems(billingHandoff?.medicines),
          ],
          discount: '',
          tax: '',
          notes: '',
        }}
        consultationFee={fee}
        onSubmit={onSubmit}
        submitLabel="Create Invoice"
        serverError={serverError}
      />
    </div>
  )
}
