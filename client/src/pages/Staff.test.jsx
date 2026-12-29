import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Staff from './Staff.jsx'
import * as staffApi from '../api/staff.js'
import { useAuth } from '../context/AuthContext.jsx'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../api/staff.js')
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))

const STAFF = [
  { _id: 'o1', name: 'Nick Fury', email: 'owner@clinic.test', role: 'owner', active: true },
  { _id: 'a1', name: 'Maria Hill', email: 'admin@clinic.test', role: 'admin', active: true },
  { _id: 'd1', name: 'Stephen Strange', email: 'doc@clinic.test', role: 'doctor', active: true },
]

describe('Staff page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    staffApi.listStaff.mockResolvedValue(STAFF)
    staffApi.createStaff.mockResolvedValue({
      _id: 'a2',
      name: 'Phil Coulson',
      email: 'coulson@clinic.test',
      role: 'admin',
      active: true,
    })
    staffApi.setStaffActive.mockResolvedValue({ ...STAFF[1], active: false })
  })

  it('lets an owner create an Admin account and toggle Admin active status', async () => {
    useAuth.mockReturnValue({
      user: { _id: 'o1', name: 'Nick Fury', role: 'owner' },
    })

    const user = userEvent.setup()
    renderWithProviders(<Staff />, { route: '/staff' })

    const table = await screen.findByRole('table')
    const adminRow = within(table).getByText('Maria Hill').closest('tr')
    const ownerRow = within(table).getByText('Nick Fury').closest('tr')

    expect(within(ownerRow).getByText('You')).toBeInTheDocument()
    expect(within(adminRow).getByRole('button', { name: /disable/i })).toBeInTheDocument()
    expect(within(ownerRow).queryByRole('button', { name: /disable/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /new staff/i }))
    const roleSelect = screen.getByLabelText('Role')
    expect(within(roleSelect).getByRole('option', { name: 'Admin' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Full name'), 'Phil Coulson')
    await user.type(screen.getByLabelText('Email'), 'coulson@clinic.test')
    await user.type(screen.getByLabelText('Temporary password'), 'supersecret123')
    await user.selectOptions(roleSelect, 'admin')

    expect(screen.getByText(/cannot change settings or subscription/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => expect(staffApi.createStaff).toHaveBeenCalledTimes(1))
    expect(staffApi.createStaff.mock.calls[0][0]).toEqual({
      name: 'Phil Coulson',
      email: 'coulson@clinic.test',
      password: 'supersecret123',
      role: 'admin',
    })

    await user.click(within(adminRow).getByRole('button', { name: /disable/i }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /^disable$/i,
      }),
    )
    await waitFor(() =>
      expect(staffApi.setStaffActive).toHaveBeenCalledWith('a1', false),
    )
  })

  it('hides Admin creation and Admin disable actions from non-owner Admins', async () => {
    useAuth.mockReturnValue({
      user: { _id: 'a1', name: 'Maria Hill', role: 'admin' },
    })

    const user = userEvent.setup()
    renderWithProviders(<Staff />, { route: '/staff' })

    const table = await screen.findByRole('table')
    const adminRow = within(table).getByText('Maria Hill').closest('tr')
    const ownerRow = within(table).getByText('Nick Fury').closest('tr')
    const doctorRow = within(table).getByText('Stephen Strange').closest('tr')

    expect(within(ownerRow).queryByRole('button', { name: /disable/i })).not.toBeInTheDocument()
    expect(within(adminRow).queryByRole('button', { name: /disable/i })).not.toBeInTheDocument()
    expect(within(doctorRow).getByRole('button', { name: /disable/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /new staff/i }))
    const roleSelect = screen.getByLabelText('Role')
    expect(within(roleSelect).queryByRole('option', { name: 'Admin' })).not.toBeInTheDocument()
    expect(within(roleSelect).getByRole('option', { name: 'Doctor' })).toBeInTheDocument()
    expect(within(roleSelect).getByRole('option', { name: 'Receptionist' })).toBeInTheDocument()
    expect(within(roleSelect).getByRole('option', { name: 'Nurse' })).toBeInTheDocument()
  })

  it('filters staff by role and search query, with summary counts', async () => {
    useAuth.mockReturnValue({
      user: { _id: 'o1', name: 'Nick Fury', role: 'owner' },
    })

    const user = userEvent.setup()
    renderWithProviders(<Staff />, { route: '/staff' })

    expect(await screen.findByText(/1 active doctor · 1 active staff/i)).toBeInTheDocument()

    const roleFilter = screen.getByLabelText(/filter by role/i)
    await user.selectOptions(roleFilter, 'doctor')

    let table = screen.getByRole('table')
    expect(within(table).getByText('Stephen Strange')).toBeInTheDocument()
    expect(within(table).queryByText('Maria Hill')).not.toBeInTheDocument()
    expect(screen.getByText(/showing 1 of 3/i)).toBeInTheDocument()

    await user.selectOptions(roleFilter, 'all')
    await user.type(screen.getByPlaceholderText(/search name or email/i), 'admin@')

    table = screen.getByRole('table')
    expect(within(table).getByText('Maria Hill')).toBeInTheDocument()
    expect(within(table).queryByText('Stephen Strange')).not.toBeInTheDocument()

    await user.type(screen.getByPlaceholderText(/search name or email/i), 'zzz')
    expect(screen.getByText(/no matching staff/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /clear filters/i }))
    expect(within(screen.getByRole('table')).getByText('Nick Fury')).toBeInTheDocument()
  })

  it('includes a practicing owner when filtering by Doctors and displays errors when toggling fails', async () => {
    staffApi.listStaff.mockResolvedValue([
      { _id: 'o1', name: 'Nick Fury', email: 'owner@clinic.test', role: 'owner', isDoctor: true, active: true },
      { _id: 'd1', name: 'Stephen Strange', email: 'doc@clinic.test', role: 'doctor', active: false },
    ])
    staffApi.setStaffActive.mockRejectedValue({
      response: {
        data: { message: 'Your upcoming Starter plan includes 1 doctor.' },
      },
    })
    useAuth.mockReturnValue({
      user: { _id: 'o1', name: 'Nick Fury', role: 'owner', isDoctor: true },
    })

    const user = userEvent.setup()
    renderWithProviders(<Staff />, { route: '/staff' })

    const roleFilter = await screen.findByLabelText(/filter by role/i)
    expect(within(roleFilter).getByRole('option', { name: 'Doctors (2)' })).toBeInTheDocument()
    await user.selectOptions(roleFilter, 'doctor')

    const table = screen.getByRole('table')
    expect(within(table).getByText('Nick Fury')).toBeInTheDocument()
    const inactiveDocRow = within(table).getByText('Stephen Strange').closest('tr')

    await user.click(within(inactiveDocRow).getByRole('button', { name: /enable/i }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /^enable$/i }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Your upcoming Starter plan includes 1 doctor\./i,
    )
  })
})
