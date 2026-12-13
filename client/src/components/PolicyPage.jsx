import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Mail,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react'
import ClinOPDLogo from './ClinOPDLogo.jsx'
import ThemeToggle from './ThemeToggle.jsx'

// Read on render so build-time Vite env vars (and vi.stubEnv in tests) apply,
// matching Landing.jsx's contact card behavior.
function contactDetails() {
  const email = import.meta.env.VITE_CONTACT_EMAIL?.trim() || null
  const whatsappDigits =
    (import.meta.env.VITE_CONTACT_WHATSAPP ?? '').replace(/\D/g, '') || null
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent('Hi, I have a question about clinOPD Terms or Privacy Policy.')}`
    : null
  return { email, whatsappUrl }
}

const DOC_TABS = [
  { key: 'terms', label: 'Terms & Conditions', to: '/terms', Icon: FileText },
  {
    key: 'privacy',
    label: 'Privacy Policy',
    to: '/privacy',
    Icon: ShieldCheck,
  },
]

/**
 * Shared public layout for legal & policy pages (/terms, /privacy).
 * Accessible without signing in so clinic owners, doctors, and staff can
 * review what they are opting into before creating an account or logging in.
 */
export default function PolicyPage({
  activeDoc,
  title,
  subtitle,
  effectiveDate,
  highlights,
  sections,
}) {
  const { email, whatsappUrl } = contactDetails()

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <header className="sticky top-0 z-30 border-b border-gray-200/80 bg-white/90 backdrop-blur dark:border-gray-800 dark:bg-gray-950/90">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              aria-label="clinOPD home"
              className="inline-flex items-center"
            >
              <ClinOPDLogo size={28} />
            </Link>
            <Link
              to="/"
              className="hidden items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-900 sm:inline-flex dark:text-gray-400 dark:hover:text-gray-100"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              Home
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link
              to="/login"
              className="inline-flex min-h-[36px] items-center rounded-lg px-2 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 sm:px-2.5 sm:text-sm dark:text-gray-200 dark:hover:bg-gray-800"
            >
              Sign in
            </Link>
            <Link
              to="/register-clinic"
              className="inline-flex min-h-[36px] items-center rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 sm:px-3 sm:text-sm dark:bg-blue-500 dark:hover:bg-blue-600"
            >
              Create clinic
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Document switcher */}
        <nav
          aria-label="Policy documents"
          className="mb-6 flex flex-wrap gap-2"
        >
          {DOC_TABS.map(({ key, label, to, Icon }) => {
            const active = key === activeDoc
            return (
              <Link
                key={key}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={
                  active
                    ? 'inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:border-gray-700 dark:hover:text-gray-100'
                }
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </Link>
            )
          })}
        </nav>

        {/* Title & metadata */}
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-8 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-5 dark:border-gray-800">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl dark:text-white">
                {title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 sm:text-base dark:text-gray-400">
                {subtitle}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
              Last updated: {effectiveDate}
            </span>
          </div>

          {/* Plain-language opt-in summary */}
          <section
            aria-labelledby="summary-heading"
            className="mt-6 rounded-xl border border-blue-100 bg-blue-50/70 p-4 sm:p-5 dark:border-blue-900/60 dark:bg-blue-950/30"
          >
            <h2
              id="summary-heading"
              className="text-sm font-semibold text-blue-950 dark:text-blue-200"
            >
              At a glance — what you are opting into
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-blue-950/90 dark:text-blue-100/90">
              {highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2
                    size={16}
                    className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Jump links */}
          <nav
            aria-label="On this page"
            className="mt-6 border-b border-gray-100 pb-6 dark:border-gray-800"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Contents
            </p>
            <ol className="mt-2.5 grid gap-1.5 text-sm sm:grid-cols-2">
              {sections.map((section, idx) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="inline-flex py-1 text-gray-600 hover:text-blue-600 hover:underline dark:text-gray-400 dark:hover:text-blue-400"
                  >
                    {idx + 1}. {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {/* Policy clauses */}
          <div className="mt-6 space-y-8 break-words">
            {sections.map((section, idx) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-24"
              >
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {idx + 1}. {section.heading}
                </h2>
                <div className="mt-2.5 space-y-3 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                  {section.paragraphs?.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  {section.bullets && (
                    <ul className="list-disc space-y-1.5 pl-5">
                      {section.bullets.map((bullet) => (
                        <li key={bullet}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            ))}
          </div>

          {/* Support / Grievance contact */}
          <section
            aria-labelledby="contact-support-heading"
            className="mt-10 rounded-xl border border-gray-200 bg-gray-50 p-5 dark:border-gray-800 dark:bg-gray-950/60"
          >
            <h2
              id="contact-support-heading"
              className="text-sm font-semibold text-gray-900 dark:text-white"
            >
              Questions, billing requests, or data inquiries
            </h2>
            <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
              If you have questions about these terms, subscription billing, or
              how clinic data is handled, reach out to clinOPD support or your
              clinic&apos;s administrator.
            </p>
            {(email || whatsappUrl) && (
              <div className="mt-4 flex flex-wrap gap-3">
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                  >
                    <MessageCircle size={16} aria-hidden="true" />
                    Chat on WhatsApp
                  </a>
                )}
                {email && (
                  <a
                    href={`mailto:${email}?subject=${encodeURIComponent('clinOPD Terms & Policy Inquiry')}`}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    <Mail size={16} aria-hidden="true" />
                    {email}
                  </a>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="border-t border-gray-200 py-8 dark:border-gray-800">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 px-4 text-sm text-gray-500 sm:flex-row sm:px-6 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <ClinOPDLogo size={20} />
            <span>© {new Date().getFullYear()} clinOPD</span>
          </div>
          <nav
            aria-label="Footer"
            className="flex flex-wrap justify-center gap-x-5 gap-y-2"
          >
            <Link
              to="/"
              className="py-1 hover:text-gray-900 dark:hover:text-white"
            >
              Home
            </Link>
            <Link
              to="/terms"
              className="py-1 hover:text-gray-900 dark:hover:text-white"
            >
              Terms &amp; Conditions
            </Link>
            <Link
              to="/privacy"
              className="py-1 hover:text-gray-900 dark:hover:text-white"
            >
              Privacy Policy
            </Link>
            <Link
              to="/login"
              className="py-1 hover:text-gray-900 dark:hover:text-white"
            >
              Sign in
            </Link>
            <Link
              to="/register-clinic"
              className="py-1 hover:text-gray-900 dark:hover:text-white"
            >
              Create clinic
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
