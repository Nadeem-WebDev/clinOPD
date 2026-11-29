import { Search } from 'lucide-react'

export default function SearchInput({ value, onChange, placeholder = 'Search…', ...props }) {
  return (
    <div className="relative">
      <Search
        size={16}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="form-input pl-10"
        {...props}
      />
    </div>
  )
}
