import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import clsx from 'clsx'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileDown, Undo2, Plus } from 'lucide-react'
import InvoiceForm from '../components/InvoiceForm.jsx'
import Button from '../components/Button.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import {
  getInvoice,
  updateInvoice,
  recordPayment,
  listPayments,
  refundInvoice,
  receiptPdfUrl,
  createInvoiceShareLink,
} from '../api/invoices.js'
import { SharePdfButtons, SharePdfStatus } from '../components/SharePdfActions.jsx'
import { usePdfShare } from '../utils/pdfShare.js'
import { fromInvoice, toInvoicePayload, paymentFormSchema, PAYMENT_METHODS } from '../schemas/invoice.js'
import LoadingState from '../components/LoadingState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import BackButton from '../components/BackButton.jsx'

function money(n) {
  return (Number(n) || 0).toFixed(2)
}

function PaymentModal({ open, onClose, onRecorded, invoiceId, balance }) {
  const [serverError, setServerError] = useState(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: { amount: String(balance), method: 'CASH', notes: '' },
  })

  // react-hook-form's defaultValues only apply on the hook's initial
  // mount - this component stays mounted across opens/closes (Modal just
  // hides its content), so without this the pre-filled amount would stay
  // frozen at whatever the balance was the very first time it opened,
  // silently going stale after any partial payment.
  useEffect(() => {
    if (open) reset({ amount: String(balance), method: 'CASH', notes: '' })
  }, [open, balance, reset])

  const onSubmit = async (values) => {
    setServerError(null)
    try {
      const result = await recordPayment(invoiceId, {
        amount: Number(values.amount),
        method: values.method,
        ...(values.notes ? { notes: values.notes } : {}),
      })
      reset()
      onRecorded(result)
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Could not record payment.')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Record Payment">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {serverError && (
          <p className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {serverError}
          </p>
        )}
        <div>
          <label htmlFor="amount" className="form-label">
            Amount (balance: {money(balance)})
          </label>
          <input
            id="amount"
            type="number"
            step="0.01"
            className="form-input"
            {...register('amount')}
          />
          {errors.amount && (
            <p className="form-error">{errors.amount.message}</p>
          )}
        </div>
        <div>
          <label htmlFor="method" className="form-label">
            Method
          </label>
          <select
            id="method"
            className="form-input"
            {...register('method')}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            Record Payment
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function InvoiceDetail() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState(null)
  const [paymentModalOpen, setPaymentModalOpen] = useState(false)
  const [confirmRefund, setConfirmRefund] = useState(false)
  const [refunding, setRefunding] = useState(false)

  const { data: invoice, isLoading, isError, refetch } = useQuery({
    queryKey: ['invoices', id],
    queryFn: () => getInvoice(id),
  })
  const { data: payments } = useQuery({
    queryKey: ['invoices', id, 'payments'],
    queryFn: () => listPayments(id),
    enabled: Boolean(invoice),
  })
  const share = usePdfShare({
    onCreateShareLink: () => createInvoiceShareLink(id),
    pdfUrl: receiptPdfUrl(id),
    fileName: `receipt-${id}.pdf`,
    shareTitle: 'Receipt / Bill',
  })

  if (isLoading) return <LoadingState label="Loading invoice…" />
  if (isError) return <ErrorState onRetry={refetch} />

  const balance = Math.max(0, invoice.total - invoice.amountPaid)
  const readOnly = invoice.amountPaid > 0

  const onSubmit = async (values) => {
    setServerError(null)
    try {
      const updated = await updateInvoice(id, toInvoicePayload(values))
      queryClient.setQueryData(['invoices', id], updated)
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Something went wrong. Please try again.')
    }
  }

  const handleRefund = async () => {
    setRefunding(true)
    try {
      const updated = await refundInvoice(id)
      queryClient.setQueryData(['invoices', id], updated)
      setConfirmRefund(false)
    } catch (err) {
      setServerError(err.response?.data?.message ?? 'Could not refund.')
      setConfirmRefund(false)
    } finally {
      setRefunding(false)
    }
  }

  const hasPay = invoice.paymentStatus !== 'REFUNDED' && balance > 0
  const hasRefund = invoice.paymentStatus !== 'REFUNDED' && invoice.amountPaid > 0

  return (
    <div className="mx-auto max-w-3xl">
      <BackButton />
      <div className="mb-6 flex flex-col gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
              {invoice.invoiceNumber}
            </h1>
            <StatusBadge status={invoice.paymentStatus} />
          </div>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            {invoice.patientId?.fullName}
            {invoice.doctorId?.name ? ` · Dr. ${invoice.doctorId.name}` : ''} ·{' '}
            {new Date(invoice.createdAt).toLocaleDateString()}
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <a
              href={receiptPdfUrl(id)}
              target="_blank"
              rel="noreferrer"
              className="block w-full min-[360px]:col-span-2 sm:w-auto"
            >
              <Button variant="secondary" className="w-full whitespace-nowrap sm:w-auto">
                <FileDown size={16} aria-hidden="true" />
                View / Print Receipt
              </Button>
            </a>
            <SharePdfButtons share={share} />
          </div>
          {(hasPay || hasRefund) && (
            <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
              {hasPay && (
                <Button
                  onClick={() => setPaymentModalOpen(true)}
                  className={clsx('w-full whitespace-nowrap sm:w-auto', !hasRefund && 'min-[360px]:col-span-2')}
                >
                  <Plus size={16} aria-hidden="true" />
                  Record Payment
                </Button>
              )}
              {hasRefund && (
                <Button
                  variant="danger"
                  onClick={() => setConfirmRefund(true)}
                  className={clsx('w-full whitespace-nowrap sm:w-auto', !hasPay && 'min-[360px]:col-span-2')}
                >
                  <Undo2 size={16} aria-hidden="true" />
                  Refund
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <SharePdfStatus share={share} />

      <InvoiceForm
        defaultValues={fromInvoice(invoice)}
        onSubmit={onSubmit}
        submitLabel="Save Changes"
        serverError={serverError}
        readOnly={readOnly}
      />

      {payments?.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">Payments</h2>
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
            {payments.map((p) => (
              <li key={p._id} className="flex justify-between px-3 py-2 text-sm">
                <span className="text-gray-700 dark:text-gray-300">
                  {new Date(p.paidAt).toLocaleDateString()} · {p.method}
                </span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{money(p.amount)}</span>
              </li>
            ))}
            {/* Invoices refunded before refunds were recorded have no date; they show the badge only. */}
            {invoice.paymentStatus === 'REFUNDED' && invoice.refundedAt && (
              <li className="flex justify-between gap-3 px-3 py-2 text-sm">
                <span className="text-red-700 dark:text-red-400">
                  {new Date(invoice.refundedAt).toLocaleDateString()} · Refunded
                </span>
                <span className="font-medium text-red-700 dark:text-red-400">
                  −{money(invoice.refundedAmount)}
                </span>
              </li>
            )}
          </ul>
        </div>
      )}

      <PaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        invoiceId={id}
        balance={balance}
        onRecorded={({ invoice: updatedInvoice }) => {
          queryClient.setQueryData(['invoices', id], updatedInvoice)
          queryClient.invalidateQueries({ queryKey: ['invoices', id, 'payments'] })
          setPaymentModalOpen(false)
        }}
      />

      <ConfirmDialog
        open={confirmRefund}
        title="Refund this invoice?"
        description={`This gives back the full ${money(invoice.amountPaid)} paid on this invoice, recorded as of today. Revenue in Reports and on the Dashboard drops by that amount today; the days it was paid keep their figures. It can't be undone.`}
        confirmLabel="Refund"
        loading={refunding}
        onConfirm={handleRefund}
        onCancel={() => setConfirmRefund(false)}
      />
    </div>
  )
}
