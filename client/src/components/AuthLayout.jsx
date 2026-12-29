import { forwardRef } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  LayoutDashboard,
  ShieldCheck,
  Users,
} from 'lucide-react'
import ClinOPDLogo from './ClinOPDLogo.jsx'
import ThemeToggle from './ThemeToggle.jsx'

const PANELS = {
  clinic: {
    eyebrow: 'Clinic & OPD management',
    title: 'Your whole clinic, calm and in one place.',
    points: [
      {
        icon: Users,
        title: 'Patient records',
        text: 'History, allergies and documents a tap away.',
      },
      {
        icon: CalendarClock,
        title: 'Appointments & live queue',
        text: 'Book, check in and call the next patient.',
      },
      {
        icon: FileText,
        title: 'Prescriptions & bills',
        text: 'Ready to print or share in seconds.',
      },
    ],
    note: '14-day free trial of everything. No card needed.',
  },
  platform: {
    eyebrow: 'clinOPD team',
    title: 'Look after every clinic on clinOPD.',
    points: [
      {
        icon: LayoutDashboard,
        title: 'All clinics at a glance',
        text: 'Sign-ups, activity and plans in one list.',
      },
      {
        icon: ShieldCheck,
        title: 'Support tools',
        text: 'Suspend, reactivate and reset owner passwords.',
      },
    ],
    note: 'For the clinOPD team only. Clinic staff use the clinic sign-in.',
  },
}

// Shared frame for the sign-in and sign-up pages: a brand panel on the
// left from lg up, and the form card centred on the right (the only
// column on phones). The top bar holds the one link back to the landing
// page and the theme switch.
export default function AuthLayout({
  children,
  footer,
  panel = 'clinic',
  maxWidth = 'max-w-[26rem]',
}) {
  const { eyebrow, title, points, note } = PANELS[panel]
  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-950">
      <aside className="relative hidden w-[44%] max-w-2xl flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-900 p-10 text-white lg:flex xl:p-14">
        {/* Decoration only: soft light blobs and a faint dot grid. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky-400/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-indigo-400/30 blur-3xl"
        />

        <p className="relative inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium tracking-wide text-blue-50 ring-1 ring-white/20 backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
          {eyebrow}
        </p>

        <div className="relative">
          <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight xl:text-[2.75rem]">
            {title}
          </h2>
          <ul className="mt-10 space-y-5">
            {points.map(({ icon: Icon, title: pointTitle, text }) => (
              <li key={pointTitle} className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-semibold">{pointTitle}</span>
                  <span className="block text-sm text-blue-100">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-sm text-blue-100">
          <CheckCircle2
            size={16}
            className="shrink-0 text-emerald-300"
            aria-hidden="true"
          />
          {note}
        </p>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* A soft brand glow behind the card. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-72 w-[40rem] max-w-full -translate-x-1/2 rounded-full bg-blue-400/20 blur-3xl dark:bg-blue-600/15"
        />

        <header className="relative px-4 pb-2 pt-4 sm:px-6 sm:pt-6">
          <div
            className={clsx(
              'mx-auto flex w-full items-center justify-between gap-3',
              maxWidth,
            )}
          >
            <Link
              to="/"
              aria-label="clinOPD home"
              className="flex items-center gap-2 rounded-xl text-lg font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:text-gray-100 dark:focus-visible:ring-offset-gray-950"
            >
              <ClinOPDLogo size={32} />
              clinOPD
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <div className="relative flex flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-6">
          <div className={clsx('w-full motion-safe:animate-pop-in', maxWidth)}>
            <div className="rounded-3xl border border-gray-200/80 bg-white/90 p-6 shadow-xl shadow-gray-900/5 backdrop-blur-xl dark:border-gray-800 dark:bg-gray-900/80 dark:shadow-black/40 sm:p-8">
              {children}
            </div>
            {footer && (
              <div className="mt-6 text-center text-sm text-gray-500 dark:text-gray-400">
                {footer}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

// The title block at the top of an auth card.
export function AuthHeading({ icon: Icon, title, subtitle }) {
  return (
    <div className="mb-7">
      {Icon && (
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-600/30">
          <Icon size={22} aria-hidden="true" />
        </span>
      )}
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
          {subtitle}
        </p>
      )}
    </div>
  )
}

// A form-input with an icon on the left; register() refs pass through.
export const IconInput = forwardRef(function IconInput(
  { icon: Icon, className, ...props },
  ref,
) {
  return (
    <div className="relative">
      <Icon
        size={18}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500"
        aria-hidden="true"
      />
      <input
        ref={ref}
        className={clsx('form-input pl-11', className)}
        {...props}
      />
    </div>
  )
})

// The red message box above an auth form.
export function AuthAlert({ children, icon: Icon }) {
  return (
    <div
      role="alert"
      className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
    >
      {Icon && <Icon size={18} className="mt-px shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </div>
  )
}
