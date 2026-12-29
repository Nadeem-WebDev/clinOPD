// Stat tile: label (sentence case, no trailing colon) + value (semibold,
// auto-compact for big numbers) + an optional icon carrying no meaning
// beyond decoration - identity/severity, if any, comes from the icon's
// color, never from recoloring the value text itself.
function formatCompact(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return String(n)
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`
  if (Math.abs(num) >= 10_000) return `${(num / 1_000).toFixed(1)}K`
  return num.toLocaleString()
}

export default function StatCard({ label, value, icon: Icon, accent = 'text-blue-600 dark:text-blue-400' }) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-gray-200/90 bg-white px-3.5 py-2.5 shadow-sm sm:px-4 sm:py-3 dark:border-gray-800 dark:bg-gray-900/90">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium leading-snug text-gray-500 dark:text-gray-400">
          {label}
        </p>
        {Icon && (
          <Icon
            size={15}
            className={`mt-px shrink-0 opacity-85 ${accent}`}
            aria-hidden="true"
          />
        )}
      </div>
      <p className="mt-1.5 text-xl font-semibold leading-none tabular-nums tracking-tight text-gray-900 sm:text-2xl dark:text-gray-100">
        {typeof value === 'number' ? formatCompact(value) : value}
      </p>
    </div>
  )
}
