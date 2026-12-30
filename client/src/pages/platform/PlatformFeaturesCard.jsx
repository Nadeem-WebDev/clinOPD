import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { AlertTriangle, MessageSquare, SlidersHorizontal } from 'lucide-react'
import { updateClinicFeatures } from '../../api/platform.js'

const OVERRIDE_OPTIONS = [
  { key: 'default', value: null, label: 'Default' },
  { key: 'enabled', value: true, label: 'Enabled' },
  { key: 'disabled', value: false, label: 'Disabled' },
]

const GLOBAL_MODE_LABELS = {
  off: 'Off',
  beta: 'Beta',
  on: 'On',
}

function statusReason(globalMode, override) {
  if (globalMode === 'off') {
    return override === true
      ? 'Blocked by global Off kill switch (clinic override is saved as Enabled).'
      : 'Disabled globally via the platform Off kill switch.'
  }
  if (override === true) return 'Enabled via per-clinic override.'
  if (override === false) return 'Disabled via per-clinic override.'
  if (globalMode === 'on') return 'Inherited from global On mode.'
  return 'Inherited from global Beta mode (opt-in required).'
}

export default function PlatformFeaturesCard({ clinicId, features }) {
  const queryClient = useQueryClient()
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  const currentOverride = features?.whatsappCrm ?? null
  const globalMode = features?.globalMode ?? 'beta'
  const effective = Boolean(features?.whatsappCrmEffective)

  const mutation = useMutation({
    mutationFn: (whatsappCrm) => updateClinicFeatures(clinicId, { whatsappCrm }),
    onSuccess: () => {
      setError(null)
      setSaved(true)
      queryClient.invalidateQueries({ queryKey: ['platform'] })
    },
    onError: (err) => {
      setSaved(false)
      setError(
        err.response?.data?.message ?? 'Could not update clinic features. Please try again.',
      )
    },
  })

  const handleSelect = (nextValue) => {
    if (nextValue === currentOverride || mutation.isPending) return
    setSaved(false)
    setError(null)
    mutation.mutate(nextValue)
  }

  return (
    <section className="min-w-0 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm sm:p-5 dark:border-gray-800 dark:bg-gray-900/90">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-gray-100 pb-3 dark:border-gray-800/80">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <SlidersHorizontal size={15} aria-hidden="true" />
          </span>
          Features
        </h2>
        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          Global: {GLOBAL_MODE_LABELS[globalMode] ?? globalMode}
        </span>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <MessageSquare
              size={16}
              className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                WhatsApp CRM
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Campaigns, segments, and automated rules. Transactional alerts and PDF sharing stay unaffected.
              </p>
            </div>
          </div>
          <span
            className={
              effective
                ? 'inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-400/20'
                : 'inline-flex shrink-0 items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/15 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700'
            }
          >
            {effective ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        <div
          role="group"
          aria-label="WhatsApp CRM override"
          className="grid grid-cols-3 gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-800 dark:bg-gray-950/50"
        >
          {OVERRIDE_OPTIONS.map((opt) => {
            const active = currentOverride === opt.value
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                disabled={mutation.isPending}
                onClick={() => handleSelect(opt.value)}
                className={clsx(
                  'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60',
                  active
                    ? opt.value === true
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : opt.value === false
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-white hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100',
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        <p className="text-xs text-gray-500 dark:text-gray-400">
          {statusReason(globalMode, currentOverride)}
        </p>

        {globalMode === 'off' && currentOverride === true && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Global mode is Off — this clinic will remain disabled until global mode is set to Beta or On.
            </span>
          </div>
        )}

        {saved && !error && (
          <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Saved.
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
