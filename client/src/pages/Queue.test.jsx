import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Queue from './Queue.jsx'
import * as appointmentsApi from '../api/appointments.js'
import * as staffApi from '../api/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../api/appointments.js')
vi.mock('../api/staff.js')
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))
vi.mock('../components/WalkInModal.jsx', () => ({ default: () => null }))

const QUEUE_DATA = {
  date: '2026-12-16',
  appointments: [
    {
      _id: 'a1',
      tokenNumber: 1,
      status: 'IN_CONSULTATION',
      isWalkIn: false,
      skipped: false,
      patientId: { _id: 'p1', fullName: 'Wanda Maximoff' },
      doctorId: { _id: 'd1', name: 'Stephen Strange' },
    },
    {
      _id: 'a2',
      tokenNumber: 2,
      status: 'WAITING',
      isWalkIn: true,
      skipped: true,
      patientId: { _id: 'p2', fullName: 'Thanos' },
      doctorId: { _id: 'd1', name: 'Stephen Strange' },
    },
  ],
}

describe('OPD Queue page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ user: { _id: 'u1', role: 'owner' } })
    staffApi.listStaff.mockResolvedValue([
      { _id: 'd1', name: 'Stephen Strange', role: 'doctor', active: true },
    ])
    appointmentsApi.getQueue.mockResolvedValue(QUEUE_DATA)
    appointmentsApi.callNext.mockResolvedValue({})
    appointmentsApi.skipAppointment.mockResolvedValue({})
    appointmentsApi.completeAppointment.mockResolvedValue({})
  })

  it('renders queue cards with token badges, patient links, tags, and action buttons', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Queue />, { route: '/queue' })

    expect(await screen.findByRole('link', { name: 'Thanos' })).toHaveAttribute('href', '/patients/p2')
    expect(screen.getByRole('link', { name: 'Wanda Maximoff' })).toHaveAttribute('href', '/patients/p1')
    expect(screen.getByText('Walk-in')).toBeInTheDocument()
    expect(screen.getByText('Skipped')).toBeInTheDocument()
    expect(screen.getByText(/For 2026-12-16 · 1 in consultation · 1 waiting/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Call$/i }))
    await waitFor(() => expect(appointmentsApi.callNext).toHaveBeenCalledWith('a2', expect.anything()))

    await user.click(screen.getByRole('button', { name: /^Skip$/i }))
    await waitFor(() => expect(appointmentsApi.skipAppointment).toHaveBeenCalledWith('a2', expect.anything()))

    await user.click(screen.getByRole('button', { name: /^Complete$/i }))
    await waitFor(() => expect(appointmentsApi.completeAppointment).toHaveBeenCalledWith('a1', expect.anything()))

    expect(screen.getByRole('link', { name: /consult/i })).toHaveAttribute(
      'href',
      '/consultations/new?appointmentId=a1',
    )
  })

  it('shows Add walk-in for receptionists and hides doctor queue-driving actions', async () => {
    useAuth.mockReturnValue({ user: { _id: 'u2', role: 'receptionist' } })
    renderWithProviders(<Queue />, { route: '/queue' })

    expect(await screen.findByRole('link', { name: 'Thanos' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add walk-in/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /next patient/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Call$/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Skip$/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Complete$/i })).not.toBeInTheDocument()
  })
})
