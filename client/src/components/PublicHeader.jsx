import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ClinOPDLogo from './ClinOPDLogo.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { useScrolledPast } from '../utils/publicSite.js'

const NAV_SECTIONS = [
  { id: 'features', label: 'Features' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'pricing', label: 'Pricing' },
]

// The section in the middle of the screen, for highlighting its header link.
function useActiveSection(enabled, ids) {
  const [active, setActive] = useState(null)
  const key = ids.join(',')
  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === 'undefined') {
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id)
        }
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    for (const id of key.split(',')) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [enabled, key])
  return enabled ? active : null
}

/**
 * Shared public top navbar for the landing page and public legal pages.
 */
export default function PublicHeader({
  showContact = false,
  isLanding = false,
}) {
  const scrolled = useScrolledPast(8)
  const sectionIds = showContact
    ? [...NAV_SECTIONS.map((s) => s.id), 'contact']
    : NAV_SECTIONS.map((s) => s.id)
  const active = useActiveSection(isLanding, sectionIds)

  const links = showContact
    ? [...NAV_SECTIONS, { id: 'contact', label: 'Contact' }]
    : NAV_SECTIONS

  return (
    <header
      className={`sticky top-0 z-30 border-b bg-white/90 backdrop-blur transition-shadow dark:bg-gray-950/90 ${
        scrolled
          ? 'border-gray-200 shadow-sm dark:border-gray-800'
          : isLanding
            ? 'border-transparent'
            : 'border-gray-200/80 dark:border-gray-800'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          to="/"
          aria-label="clinOPD home"
          className="flex items-center gap-2 font-bold text-gray-900 dark:text-white"
        >
          <ClinOPDLogo size={30} />
          <span className="text-lg">clinOPD</span>
        </Link>

        <nav
          aria-label="Main"
          className="hidden items-center gap-6 text-sm text-gray-600 md:flex dark:text-gray-400"
        >
          {links.map(({ id, label }) =>
            isLanding ? (
              <a
                key={id}
                href={`#${id}`}
                aria-current={active === id ? 'location' : undefined}
                className={`relative py-2 transition-colors hover:text-gray-900 dark:hover:text-white ${
                  active === id
                    ? 'font-medium text-blue-700 dark:text-blue-400'
                    : ''
                }`}
              >
                {label}
                {/* Underline that grows under the section you're reading. */}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-0.5 h-0.5 origin-left rounded-full bg-blue-600 transition-transform duration-300 motion-reduce:transition-none dark:bg-blue-400 ${
                    active === id ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </a>
            ) : (
              <Link
                key={id}
                to={`/#${id}`}
                className="relative py-2 transition-colors hover:text-gray-900 dark:hover:text-white"
              >
                {label}
              </Link>
            ),
          )}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <Link
            to="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Sign in
          </Link>
          <Link
            to="/register-clinic"
            className="hidden rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 hover:shadow-md min-[400px]:inline-flex"
          >
            Get started
          </Link>
        </div>
      </div>
    </header>
  )
}
