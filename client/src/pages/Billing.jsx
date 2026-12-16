import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Plus, Receipt } from 'lucide-react'
import clsx from 'clsx'
import { listInvoices } from '../api/invoices.js'
import Button from '../components/Button.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import Pagination from '../components/Pagination.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import ReadyToBill from '../components/ReadyToBill.jsx'
import MobileRecordCard from '../components/MobileRecordCard.jsx'

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'PARTIAL', label: 'Partially Paid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'REFUNDED', label: 'Refunded' },
]

const ICON_TONE = {
  PAID: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  PENDING: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  PARTIAL: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
  REFUNDED: 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
}

function money(n) {
  return (Number(n) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export default function Billing() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['invoices', { status, page }],
    queryFn: () => listInvoices({ status: status || undefined, page, limit: 20 }),
    placeholderData: (prev) => prev,
  })

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Billing</h1>
        <Link to="/billing/new">
          <Button>
            <Plus size={16} aria-hidden="true" />
            Create Bill
          </Button>
        </Link>
      </div>

      <ReadyToBill />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Filter by invoice status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
          className="form-input form-input-sm w-auto"
        >
          <option value="">Any status</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        {!isLoading && !isError && data?.pagination?.total > 0 && (
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {data.pagination.total} {data.pagination.total === 1 ? 'invoice' : 'invoices'}
          </span>
        )}
      </div>

      {isLoading && <LoadingState label="Loading invoices…" />}
      {isError && <ErrorState onRetry={refetch} />}

      {!isLoading && !isError && data.invoices.length === 0 && (
        <EmptyState
          title="No invoices yet"
          description="Create a bill to get started."
          action={
            <Link to="/billing/new">
              <Button variant="secondary">
                <Plus size={16} aria-hidden="true" />
                Create Bill
              </Button>
            </Link>
          }
        />
      )}

      {!isLoading && !isError && data.invoices.length > 0 && (
        <>
          {/* Modern card stack on mobile */}
          <div className="space-y-3 lg:hidden">
            {data.invoices.map((inv) => {
              const formattedDate = new Date(inv.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
              return (
                <MobileRecordCard
                  key={inv._id}
                  to={`/billing/${inv._id}`}
                  leading={
                    <span
                      className={clsx(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                        ICON_TONE[inv.paymentStatus] ?? ICON_TONE.PENDING,
                      )}
                      aria-hidden="true"
                    >
                      <Receipt size={18} />
                    </span>
                  }
                  title={inv.invoiceNumber}
                  subtitle={inv.patientId?.fullName || '—'}
                  trailing={
                    <div>
                      <p className="text-base font-bold tabular-nums text-gray-900 dark:text-white">
                        ₹{money(inv.total)}
                      </p>
                      <div className="mt-1">
                        <StatusBadge status={inv.paymentStatus} />
                      </div>
                    </div>
                  }
                  footerLeft={formattedDate}
                  footerRight="View receipt"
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
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:block dark:border-gray-800 dark:bg-gray-900/70">
            <div className="overflow-x-auto">
              <table className="row-link-table w-full text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Invoice</th>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="w-8 px-3 py-3" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {data.invoices.map((inv) => (
                    <tr key={inv._id} className="relative cursor-pointer [transform:translate(0)] hover:bg-gray-50/80 dark:hover:bg-gray-800/40">
                      <td className="px-4 py-3 font-medium">
                        <Link
                          to={`/billing/${inv._id}`}
                          className="text-gray-900 after:absolute after:inset-0 focus-visible:underline dark:text-gray-100"
                        >
                          {inv.invoiceNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                        {inv.patientId?.fullName || '—'}
                      </td>
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {new Date(inv.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                        ₹{money(inv.total)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={inv.paymentStatus} />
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
