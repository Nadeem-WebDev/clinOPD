import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import PrescriptionNew from './PrescriptionNew.jsx'
import * as consultationsApi from '../api/consultations.js'
import * as prescriptionsApi from '../api/prescriptions.js'
import { useAuth } from '../context/AuthContext.jsx'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../api/consultations.js')
vi.mock('../api/prescriptions.js')
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))

function NavigationResult() {
  const location = useLocation()
  return <pre data-testid="navigation-result">{JSON.stringify({ pathname: location.pathname, state: location.state })}</pre>
}

function renderAt(route) {
  renderWithProviders(
    <Routes>
      <Route path="/prescriptions/new" element={<PrescriptionNew />} />
      <Route path="/prescriptions/:id" element={<NavigationResult />} />
      <Route path="/billing/new" element={<NavigationResult />} />
    </Routes>,
    { route },
  )
}

describe('New prescription', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ user: { role: 'doctor' } })
    consultationsApi.getConsultation.mockResolvedValue({
      _id: 'c1',
      patientId: { _id: 'p1', fullName: 'Nisha Patel' },
      doctorId: { _id: 'd1', name: 'Kavita Nair' },
      appointmentId: 'a1',
      diagnosis: 'Viral fever',
    })
  })

  it('right after a consultation is saved, says so and offers to skip to the patient', async () => {
    renderAt('/prescriptions/new?consultationId=c1&afterConsultation=1')
    expect(await screen.findByText('Consultation saved. Add the prescription next.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Skip, no prescription' })).toHaveAttribute('href', '/patients/p1')
  })

  it('opened from a consultation page, shows no skip banner', async () => {
    renderAt('/prescriptions/new?consultationId=c1')
    expect(await screen.findByRole('heading', { name: 'New Prescription' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Skip, no prescription' })).not.toBeInTheDocument()
  })

  it('takes an owner to a prefilled bill after saving', async () => {
    const user = userEvent.setup()
    useAuth.mockReturnValue({ user: { role: 'owner' } })
    prescriptionsApi.createPrescription.mockResolvedValue({
      _id: 'rx1',
      medicines: [{ name: 'Paracetamol', dosage: '500mg', quantity: '10' }],
    })
    renderAt('/prescriptions/new?consultationId=c1')

    await user.type(await screen.findByLabelText('Medicine'), 'Paracetamol')
    await user.type(screen.getByLabelText('Qty'), '10')
    await user.click(screen.getByRole('button', { name: 'Save Prescription' }))

    const navigation = JSON.parse((await screen.findByTestId('navigation-result')).textContent)
    expect(navigation.pathname).toBe('/billing/new')
    expect(navigation.state.billingHandoff).toMatchObject({
      patient: { _id: 'p1', fullName: 'Nisha Patel' },
      doctor: { _id: 'd1', name: 'Kavita Nair' },
      doctorId: 'd1',
      appointmentId: 'a1',
      consultationId: 'c1',
      prescriptionId: 'rx1',
      medicines: [{ name: 'Paracetamol', dosage: '500mg', quantity: '10' }],
    })
  })

  it('keeps doctors in the prescription flow and shows a billing handoff', async () => {
    const user = userEvent.setup()
    prescriptionsApi.createPrescription.mockResolvedValue({ _id: 'rx1', medicines: [] })
    renderAt('/prescriptions/new?consultationId=c1')

    await user.type(await screen.findByLabelText('Medicine'), 'Paracetamol')
    await user.click(screen.getByRole('button', { name: 'Save Prescription' }))

    const navigation = JSON.parse((await screen.findByTestId('navigation-result')).textContent)
    expect(navigation.pathname).toBe('/prescriptions/rx1')
    expect(navigation.state).toEqual({ billingHandoffPending: true })
  })
})
