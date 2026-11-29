import { cloneElement } from 'react'
import { AlertCircle } from 'lucide-react'

// A <label> with no `htmlFor` and a sibling (not nested) input has zero
// programmatic association with its control - invisible to screen readers
// and to any accessibility-based test query (getByLabelText). This wraps
// a single form control and wires that association via id/htmlFor, using
// cloneElement so every call site only has to name the field once. It also
// marks the control aria-invalid while there is an error, which turns a
// form-input red (index.css) and tells screen readers.
export default function FormField({ name, label, error, hint, children, className }) {
  const describedBy = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(' ')
  return (
    <div className={className}>
      <label htmlFor={name} className="form-label">
        {label}
      </label>
      {cloneElement(children, {
        id: name,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(error ? { 'aria-invalid': true } : {}),
      })}
      {hint && (
        <p id={`${name}-hint`} className="form-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className="form-error">
          <AlertCircle size={14} className="mt-px shrink-0" aria-hidden="true" />
          {error.message}
        </p>
      )}
    </div>
  )
}
