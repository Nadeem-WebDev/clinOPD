import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import Terms from './Terms.jsx'
import Privacy from './Privacy.jsx'
import { renderWithProviders } from '../test/test-utils.jsx'

function renderLegal(route = '/terms') {
  return renderWithProviders(
    <Routes>
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
    </Routes>,
    { route },
  )
}

describe('Legal policy pages (/terms and /privacy)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('renders the Terms & Conditions with a plain-language summary and core clauses', () => {
    renderLegal('/terms')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Terms & Conditions' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/at a glance — what you are opting into/i),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /medical documentation tool/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {
        name: /free trial, subscriptions, cancellation & refunds/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /limitation of liability/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /governing law & jurisdiction/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/mumbai, maharashtra, india/i)).toBeInTheDocument()

    const docNav = screen.getByRole('navigation', { name: 'Policy documents' })
    expect(
      within(docNav).getByRole('link', { name: /terms & conditions/i }),
    ).toHaveAttribute('aria-current', 'page')
    expect(
      within(docNav).getByRole('link', { name: /privacy policy/i }),
    ).toHaveAttribute('href', '/privacy')

    const header = screen.getByRole('banner')
    expect(
      within(header).getByRole('link', { name: 'clinOPD home' }),
    ).toHaveAttribute('href', '/')
    expect(within(header).getByText('clinOPD')).toBeInTheDocument()
    expect(
      within(header).getByRole('link', { name: 'Features' }),
    ).toHaveAttribute('href', '/#features')
    expect(
      within(header).getByRole('link', { name: 'How it works' }),
    ).toHaveAttribute('href', '/#how-it-works')
    expect(
      within(header).getByRole('link', { name: 'Pricing' }),
    ).toHaveAttribute('href', '/#pricing')
    expect(
      within(header).getByRole('link', { name: 'Sign in' }),
    ).toHaveAttribute('href', '/login')
    expect(
      within(header).getByRole('link', { name: 'Get started' }),
    ).toHaveAttribute('href', '/register-clinic')
    expect(
      within(header).queryByRole('link', { name: /^home$/i }),
    ).not.toBeInTheDocument()
  })

  it('renders the Privacy & Data Policy with DPDP roles, isolation, opt-out, and grievance details', () => {
    renderLegal('/privacy')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Privacy & Data Policy' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {
        name: /data fiduciary & data processor roles/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {
        name: /clinic isolation & role-based visibility/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /patient opt-out rights/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /grievance officer/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/\/email\/unsubscribe/i)).toBeInTheDocument()
    expect(
      screen.getByText(/acknowledged within 48 hours/i),
    ).toBeInTheDocument()
  })

  it('shows configured support email and WhatsApp contact buttons when present', () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'support@clinopd.test')
    vi.stubEnv('VITE_CONTACT_WHATSAPP', '+91 98220 12345')
    renderLegal('/terms')

    expect(
      within(screen.getByRole('banner')).getByRole('link', { name: 'Contact' }),
    ).toHaveAttribute('href', '/#contact')
    expect(
      screen
        .getByRole('link', { name: /chat on whatsapp/i })
        .getAttribute('href'),
    ).toMatch(/^https:\/\/wa\.me\/919822012345\?text=/)
    expect(
      screen
        .getByRole('link', { name: /support@clinopd\.test/i })
        .getAttribute('href'),
    ).toMatch(/^mailto:support@clinopd\.test\?subject=/)
  })
})
