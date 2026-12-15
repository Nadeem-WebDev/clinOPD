import { useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileDown, CheckCircle2 } from 'lucide-react'
import PrescriptionForm from '../components/PrescriptionForm.jsx'
import Button from '../components/Button.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import {
  getPrescription,
  updatePrescription,
  finalizePrescription,
  prescriptionPdfUrl,
  createPrescriptionShareLink,
} from '../api/prescriptions.js'
import { SharePdfButtons, SharePdfStatus } from '../components/SharePdfActions.jsx'
import { usePdfShare } from '../utils/pdfShare.js'
import LoadingState from '../components/LoadingState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import BackButton from '../components/BackButton.jsx'
import { formatDateTime } from '../utils/date.js'

export default function PrescriptionDetail() {
  const { id } = useParams()
  const { state } = useLocation()
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState(null)
  const [confirmFinalize, setConfirmFinalize] = useState(false)
  const [finalizing, setFinalizing] = useState(false)

  const { data: prescription, isLoading, isError, refetch } = useQuery({
    queryKey: ['prescriptions', id],
    queryFn: () => getPrescription(id),
  })
  const share = usePdfShare({
    onCreateShareLink: () => createPrescriptionShareLink(id),
    pdfUrl: prescriptionPdfUrl(id),
    fileName: `prescription-${id}.pdf`,
    shareTitle: 'Prescription',
  })

  if (isLoading) return <LoadingState label="Loading prescription…" />
  if (isError) return <ErrorState onRetry={refetch} />

  const onSubmit = async (values) => {
    setServerError(null)
    try {
      const updated = await updatePrescription(id, values)
      queryClient.setQueryData(['prescriptions', id], updated)
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Something went wrong. Please try again.')
    }
  }

  const handleFinalize = async () => {
    setFinalizing(true)
    try {
      const updated = await finalizePrescription(id)
      queryClient.setQueryData(['prescriptions', id], updated)
      setConfirmFinalize(false)
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Could not finalize.')
      setConfirmFinalize(false)
    } finally {
      setFinalizing(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <BackButton />
      <div className="mb-6 flex flex-col gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            Prescription — {prescription.patientId?.fullName}
          </h1>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            Dr. {prescription.doctorId?.name} · {formatDateTime(prescription.createdAt)}
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <a
              href={prescriptionPdfUrl(id)}
              target="_blank"
              rel="noreferrer"
              className="block w-full min-[360px]:col-span-2 sm:w-auto"
            >
              <Button variant="secondary" className="w-full whitespace-nowrap sm:w-auto">
                <FileDown size={16} aria-hidden="true" />
                View / Print PDF
              </Button>
            </a>
            <SharePdfButtons share={share} />
          </div>
          {!prescription.finalized && (
            <Button
              onClick={() => setConfirmFinalize(true)}
              className="w-full whitespace-nowrap min-[360px]:col-span-2 sm:w-auto"
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              Finalize
            </Button>
          )}
        </div>
      </div>

      <SharePdfStatus share={share} />

      {state?.billingHandoffPending && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:bg-blue-950 dark:text-blue-300"
        >
          Prescription saved. The front desk can generate the bill from Billing → Ready to bill; medicine names, strengths and quantities will be prefilled.
        </p>
      )}

      <PrescriptionForm
        defaultValues={{ medicines: prescription.medicines, notes: prescription.notes ?? '' }}
        onSubmit={onSubmit}
        submitLabel="Save Changes"
        serverError={serverError}
        readOnly={prescription.finalized}
      />

      <ConfirmDialog
        open={confirmFinalize}
        title="Finalize prescription?"
        description="Once finalized, this prescription can no longer be edited. This preserves it as the official historical record."
        confirmLabel="Finalize"
        variant="primary"
        loading={finalizing}
        onConfirm={handleFinalize}
        onCancel={() => setConfirmFinalize(false)}
      />
    </div>
  )
}
