import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AuditLogs from './AuditLogs.jsx'
import * as auditLogsApi from '../api/auditLogs.js'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../api/auditLogs.js')

const LOGS = [
  {
    _id: 'l1',
    createdAt: new Date().toISOString(),
    action: 'LOGIN',
    resourceType: 'User',
    resourceId: '507f1f77bcf86cd799439011',
    ipAddress: '10.24.196.205',
    userId: { name: 'Nick Fury', role: 'owner' },
  },
  {
    _id: 'l2',
    createdAt: '2026-12-18T12:43:14.000Z',
    action: 'USER_DISABLED',
    resourceType: 'User',
    resourceId: '507f1f77bcf86cd799439022',
    ipAddress: '::1',
    userId: { name: 'Nick Fury', role: 'owner' },
  },
]

describe('AuditLogs page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auditLogsApi.listAuditLogs.mockResolvedValue({
      logs: LOGS,
      pagination: { page: 1, pages: 1, total: 2 },
    })
  })

  it('renders readable action labels, event counts, and desktop table details', async () => {
    renderWithProviders(<AuditLogs />, { route: '/audit-logs' })

    expect(await screen.findByText('2 events')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Signed in')).toBeInTheDocument()
    expect(within(table).getByText('Staff member disabled')).toBeInTheDocument()
    expect(within(table).getByText('#439011')).toBeInTheDocument()
    expect(within(table).getByText('10.24.196.205')).toBeInTheDocument()
  })

  it('filters by action (including self-service password reset) and allows clearing when empty', async () => {
    auditLogsApi.listAuditLogs.mockImplementation(({ action }) =>
      Promise.resolve({
        logs: action === 'LOGOUT' ? [] : LOGS,
        pagination: { page: 1, pages: 1, total: action === 'LOGOUT' ? 0 : 2 },
      }),
    )

    const user = userEvent.setup()
    renderWithProviders(<AuditLogs />, { route: '/audit-logs' })

    const select = await screen.findByLabelText(/filter by action/i)
    expect(
      within(select).getByRole('option', { name: 'Password reset' }),
    ).toHaveValue('PASSWORD_RESET')

    await user.selectOptions(select, 'LOGOUT')

    expect(await screen.findByText(/no matching activity/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /clear filter/i }))

    await waitFor(() =>
      expect(within(screen.getByRole('table')).getByText('Signed in')).toBeInTheDocument(),
    )
  })
})
