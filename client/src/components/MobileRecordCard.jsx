import { Link } from 'react-router-dom'
import { Calendar, ChevronRight } from 'lucide-react'

/**
 * Modern touch-friendly card for mobile record lists (< lg), keeping
 * desktop table layouts unchanged above the lg breakpoint.
 */
export default function MobileRecordCard({
  to,
  leading,
  title,
  subtitle,
  trailing,
  footerIcon: FooterIcon = Calendar,
  footerLeft,
  footerRight = 'Open',
  children,
}) {
  return (
    <Link
      to={to}
      className="group block rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm transition duration-150 hover:border-blue-300 hover:shadow-md active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-800 dark:bg-gray-900/90 dark:hover:border-blue-700"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <div className="min-w-0">
            <p className="truncate text-[0.9375rem] font-semibold text-gray-900 dark:text-gray-100">
              {title}
            </p>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {trailing && <div className="shrink-0 text-right">{trailing}</div>}
      </div>

      {children && <div className="mt-3">{children}</div>}

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 text-xs text-gray-500 dark:border-gray-800/80 dark:text-gray-400">
        <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
          <FooterIcon
            size={13}
            className="shrink-0 text-gray-400 dark:text-gray-500"
            aria-hidden="true"
          />
          <span className="truncate">{footerLeft}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-blue-600 transition-transform group-hover:translate-x-0.5 dark:text-blue-400">
          {footerRight}
          <ChevronRight size={14} aria-hidden="true" />
        </span>
      </div>
    </Link>
  )
}
