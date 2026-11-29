import clsx from 'clsx'

// One titled card of related fields in a long form ("Personal details",
// "Vitals"), so the form reads as a few short steps instead of one long
// list. FormActions is the row of buttons that ends a form.
export default function FormSection({
  title,
  description,
  icon: Icon,
  children,
  className,
}) {
  return (
    <section className={clsx('form-card', className)}>
      {title && (
        <div className="mb-5 flex items-start gap-3">
          {Icon && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 dark:bg-blue-950/60 dark:text-blue-400 dark:ring-blue-900/60">
              <Icon size={18} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                {description}
              </p>
            )}
          </div>
        </div>
      )}
      {children}
    </section>
  )
}

// Buttons at the end of a form: full-width and stacked (main action on top)
// on phones, right-aligned in a row from sm up.
export function FormActions({ children, className }) {
  return (
    <div
      className={clsx(
        'flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end [&>*]:w-full sm:[&>*]:w-auto',
        className,
      )}
    >
      {children}
    </div>
  )
}
