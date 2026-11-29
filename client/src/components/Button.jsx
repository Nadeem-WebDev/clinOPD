import { Loader2 } from 'lucide-react'
import clsx from 'clsx'

// Every variant has a 1px border (transparent where it isn't drawn) so all
// buttons are the same height as a form-input beside them.
const VARIANTS = {
  primary:
    'border-transparent bg-blue-600 text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700 hover:shadow-md hover:shadow-blue-600/25 focus-visible:ring-blue-500/30 disabled:bg-blue-400 disabled:shadow-none dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-blue-900 dark:disabled:text-blue-300',
  secondary:
    'border-gray-200 bg-white text-gray-800 shadow-sm shadow-gray-900/[0.03] hover:border-gray-300 hover:bg-gray-50 focus-visible:ring-gray-400/25 disabled:text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:border-gray-600 dark:hover:bg-gray-700 dark:disabled:text-gray-500',
  danger:
    'border-transparent bg-red-600 text-white shadow-sm shadow-red-600/25 hover:bg-red-700 focus-visible:ring-red-500/30 disabled:bg-red-400 disabled:shadow-none dark:disabled:bg-red-900',
  ghost:
    'border-transparent bg-transparent text-gray-700 hover:bg-gray-100 focus-visible:ring-gray-400/25 dark:text-gray-300 dark:hover:bg-gray-800',
}

export default function Button({
  children,
  variant = 'primary',
  loading = false,
  disabled = false,
  className,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition duration-150 focus:outline-none focus-visible:ring-4 enabled:active:scale-[0.98] disabled:cursor-not-allowed',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}
