import { forwardRef, useState } from 'react'
import clsx from 'clsx'
import { Eye, EyeOff, Lock } from 'lucide-react'

// A password field with a show/hide button. Works with react-hook-form's
// register() (the ref is forwarded to the <input>) and inside FormField
// (id and aria-* props land on the <input>). The button's name is visually
// hidden text, not aria-label, so getByLabelText(/password/i) still finds
// only the field. withIcon adds the lock icon used on the sign-in pages.
const PasswordInput = forwardRef(function PasswordInput(
  { className, withIcon = false, ...props },
  ref,
) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <div className="relative">
      {withIcon && (
        <Lock
          size={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500"
          aria-hidden="true"
        />
      )}
      <input
        ref={ref}
        type={visible ? 'text' : 'password'}
        className={clsx('form-input pr-11', withIcon && 'pl-11', className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-gray-500 dark:hover:bg-gray-800 dark:hover:text-gray-300"
      >
        <Icon size={18} aria-hidden="true" />
        <span className="sr-only">
          {visible ? 'Hide password' : 'Show password'}
        </span>
      </button>
    </div>
  )
})

export default PasswordInput
