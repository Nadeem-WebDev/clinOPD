import { useEffect, useRef } from 'react'
import { useForm, useFieldArray, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, Plus, ReceiptText, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import Button from './Button.jsx'
import FormField from './FormField.jsx'
import FormSection, { FormActions } from './FormSection.jsx'
import { invoiceFormSchema, emptyInvoiceItem } from '../schemas/invoice.js'

const inputClass = 'form-input form-input-sm'

function money(n) {
  return (Number.isFinite(n) ? n : 0).toFixed(2)
}

export default function InvoiceForm({ defaultValues, onSubmit, submitLabel, serverError, readOnly, consultationFee }) {
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: defaultValues ?? { items: [{ ...emptyInvoiceItem }], discount: '', tax: '', notes: '' },
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'items' })

  // When the fee changes after mount (a different doctor picked), move the
  // "Consultation Fee" price with it - unless someone has typed their own.
  const lastFee = useRef(consultationFee)
  useEffect(() => {
    if (consultationFee === undefined || consultationFee === lastFee.current) return
    const first = getValues('items.0')
    if (first?.description === 'Consultation Fee' && String(first.unitPrice) === String(lastFee.current ?? '')) {
      setValue('items.0.unitPrice', consultationFee, { shouldDirty: true })
    }
    lastFee.current = consultationFee
  }, [consultationFee, getValues, setValue])

  // Client-side estimate only, for immediate feedback while typing - the
  // real total is always recomputed server-side and is the only one that
  // ever gets persisted (never trust a client-sent total).
  const watchedItems = useWatch({ control, name: 'items' })
  const watchedDiscount = useWatch({ control, name: 'discount' })
  const watchedTax = useWatch({ control, name: 'tax' })
  const subtotal = (watchedItems ?? []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0,
  )
  const total = Math.max(0, subtotal - (Number(watchedDiscount) || 0) + (Number(watchedTax) || 0))

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {serverError}
        </div>
      )}

      {readOnly && (
        <div className="rounded-xl border border-gray-200 bg-gray-100 p-3 text-sm text-gray-600 dark:border-gray-800 dark:bg-gray-800 dark:text-gray-400">
          This invoice has payments recorded and can no longer be edited.
        </div>
      )}

      {errors.items?.root && (
        <p className="text-sm text-red-600 dark:text-red-400">{errors.items.root.message}</p>
      )}

      <fieldset disabled={readOnly} className="min-w-0 space-y-6">
        <FormSection icon={ReceiptText} title="Bill items">
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
              <table className="stack-table w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Description</th>
                    <th className="w-20 px-3 py-2 font-medium">Qty</th>
                    <th className="w-28 px-3 py-2 font-medium">Unit Price</th>
                    <th className="w-28 px-3 py-2 font-medium">Amount</th>
                    {!readOnly && <th className="w-10 px-3 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {fields.map((field, index) => {
                    const qty = Number(watchedItems?.[index]?.quantity) || 0
                    const price = Number(watchedItems?.[index]?.unitPrice) || 0
                    return (
                      <tr key={field.id}>
                        <td data-label="Description" data-cell="wide" className="px-3 py-2">
                          <input
                            aria-label={`Description (item ${index + 1})`}
                            className={clsx(inputClass, 'min-w-[10rem]')}
                            {...register(`items.${index}.description`)}
                          />
                          {errors.items?.[index]?.description && (
                            <p className="mt-0.5 text-xs text-red-600 dark:text-red-400">
                              {errors.items[index].description.message}
                            </p>
                          )}
                        </td>
                        <td data-label="Qty" className="px-3 py-2">
                          <input
                            type="number"
                            min="1"
                            aria-label={`Quantity (item ${index + 1})`}
                            className={clsx(inputClass, 'min-w-[4rem]')}
                            {...register(`items.${index}.quantity`)}
                          />
                        </td>
                        <td data-label="Unit price" className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Unit price (item ${index + 1})`}
                            className={clsx(inputClass, 'min-w-[6rem]')}
                            {...register(`items.${index}.unitPrice`)}
                          />
                        </td>
                        <td data-label="Amount" className="px-3 py-2 text-gray-500 dark:text-gray-400">{money(qty * price)}</td>
                        {!readOnly && (
                          <td data-cell="end" className="px-3 py-2">
                            {fields.length > 1 && (
                              <button
                                type="button"
                                onClick={() => remove(index)}
                                aria-label={`Remove item ${index + 1}`}
                                className="-m-2 rounded-md p-2 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40"
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {!readOnly && (
              <Button variant="secondary" type="button" onClick={() => append({ ...emptyInvoiceItem })}>
                <Plus size={14} aria-hidden="true" />
                Add Item
              </Button>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField name="discount" label="Discount">
                <input type="number" min="0" step="0.01" className={inputClass} {...register('discount')} />
              </FormField>
              <FormField name="tax" label="Tax">
                <input type="number" min="0" step="0.01" className={inputClass} {...register('tax')} />
              </FormField>
            </div>

            <FormField name="notes" label="Notes">
              <textarea rows={2} className={inputClass} {...register('notes')} />
            </FormField>

            <div className="flex flex-wrap items-baseline justify-end gap-x-8 gap-y-1 rounded-xl bg-gray-50 px-4 py-3 text-sm dark:bg-gray-950/60">
              <div className="text-gray-500 dark:text-gray-400">Subtotal: {money(subtotal)}</div>
              <div className="text-base font-semibold text-gray-900 dark:text-gray-100">Total: {money(total)}</div>
            </div>
          </div>
        </FormSection>

        {!readOnly && (
          <FormActions>
            <Button type="submit" loading={isSubmitting}>
              {submitLabel}
            </Button>
          </FormActions>
        )}
      </fieldset>
    </form>
  )
}
