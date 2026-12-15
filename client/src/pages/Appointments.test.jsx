import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Appointments from './Appointments.jsx'
import * as appointmentsApi from '../api/appointments.js'
import * as staffApi from '../api/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../api/appointments.js')
vi.mock('../api/staff.js')
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))

describe('Appointments custom date filter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ user: { role: 'owner' } })
    staffApi.listStaff.mockResolvedValue([])
    appointmentsApi.listAppointments.mockResolvedValue({
      appointments: [],
      pagination: { page: 1, pages: 1, total: 0 },
    })
  })

  it('supports single custom date and custom date range filtering', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Appointments />, { route: '/appointments' })

    expect(screen.queryByLabelText('From date')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'custom' }))

    const fromInput = screen.getByLabelText('From date')
    const toInput = screen.getByLabelText('To date')
    expect(fromInput).toBeInTheDocument()
    expect(toInput).toBeInTheDocument()

    // Changing From while single-day synced updates To to match and queries ?date=
    fireEvent.change(fromInput, { target: { value: '2026-12-20' } })
    await waitFor(() =>
      expect(appointmentsApi.listAppointments).toHaveBeenLastCalledWith(
        expect.objectContaining({ date: '2026-12-20', page: 1 }),
      ),
    )
    expect(toInput.value).toBe('2026-12-20')

    // Stretching To turns it into a { from, to } range query
    fireEvent.change(toInput, { target: { value: '2026-12-24' } })
    await waitFor(() =>
      expect(appointmentsApi.listAppointments).toHaveBeenLastCalledWith(
        expect.objectContaining({ from: '2026-12-20', to: '2026-12-24', page: 1 }),
      ),
    )
  })

  it('initializes custom view when ?date= is present in the URL', async () => {
    renderWithProviders(<Appointments />, { route: '/appointments?date=2026-12-25' })

    expect(screen.getByLabelText('From date')).toHaveValue('2026-12-25')
    expect(screen.getByLabelText('To date')).toHaveValue('2026-12-25')
    await waitFor(() =>
      expect(appointmentsApi.listAppointments).toHaveBeenCalledWith(
        expect.objectContaining({ date: '2026-12-25' }),
      ),
    )
  })
})
