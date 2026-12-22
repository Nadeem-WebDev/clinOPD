import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import InvoiceNew from './InvoiceNew.jsx'
import * as invoicesApi from '../api/invoices.js'
import * as staffApi from '../api/staff.js'
import * as clinicApi from '../api/clinic.js'
import { renderWithProviders } from '../test/test-utils.jsx'
import { prescriptionMedicinesToInvoiceItems } from '../schemas/invoice.js'

vi.mock('../api/staff.js')
vi.mock('../api/clinic.js')
vi.mock('../api/invoices.js')
// Search-as-you-type with its own API call - not what this tests.
vi.mock('../components/PatientPicker.jsx', () => ({ default: () => null }))

describe('Create Bill', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clinicApi.getClinicSettings.mockResolvedValue({
      defaultConsultationFee: 400,
    })
    staffApi.listStaff.mockResolvedValue([
      {
        _id: 'd1',
        name: 'Kavita Nair',
        role: 'doctor',
        active: true,
        doctorProfile: { consultationFee: 700 },
      },
      { _id: 'd2', name: 'Arjun Rao', role: 'doctor', active: true },
    ])
  })

  const price = () =>
    screen
      .getAllByRole('spinbutton')
      .find((el) => el.name === 'items.0.unitPrice')

  it('keeps a non-numeric prescribed quantity visible without using it as invoice quantity', () => {
    expect(prescriptionMedicinesToInvoiceItems([{ name: 'Cough syrup', quantity: '1 bottle' }])).toEqual([
      { description: 'Cough syrup (Rx quantity: 1 bottle)', quantity: '1', unitPrice: '' },
    ])
  })

  it("follows the chosen doctor's fee, falling back to the clinic's", async () => {
    const user = userEvent.setup()
    renderWithProviders(<InvoiceNew />)

    await screen.findByDisplayValue('400')
    await user.selectOptions(screen.getByLabelText('Doctor (optional)'), 'd1')
    expect(price()).toHaveValue(700)
    await user.selectOptions(screen.getByLabelText('Doctor (optional)'), 'd2')
    expect(price()).toHaveValue(400)
  })

  it('keeps a price someone typed when the doctor changes', async () => {
    const user = userEvent.setup()
    renderWithProviders(<InvoiceNew />)

    await screen.findByDisplayValue('400')
    await user.clear(price())
    await user.type(price(), '250')
    await user.selectOptions(screen.getByLabelText('Doctor (optional)'), 'd1')
    expect(price()).toHaveValue(250)
  })

  it('prefills a bill from a prescription handoff and keeps visit links', async () => {
    const user = userEvent.setup()
    invoicesApi.createInvoice.mockResolvedValue({ _id: 'inv1' })
    renderWithProviders(<InvoiceNew />, {
      initialEntries: [
        {
          pathname: '/billing/new',
          state: {
            billingHandoff: {
              patient: { _id: 'p1', fullName: 'Nisha Patel', patientId: 'P-10018' },
              doctorId: 'd1',
              appointmentId: 'a1',
              consultationId: 'c1',
              prescriptionId: 'rx1',
              medicines: [{ name: 'Paracetamol', dosage: '500mg', quantity: '10' }],
            },
          },
        },
      ],
    })

    await screen.findByDisplayValue('700')
    expect(screen.getByText(/prescription details are included/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View / finalize prescription' })).toHaveAttribute(
      'href',
      '/prescriptions/rx1',
    )
    expect(screen.getByDisplayValue('Paracetamol - 500mg')).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Quantity (item 2)' })).toHaveValue(10)
    await user.type(screen.getByRole('spinbutton', { name: 'Unit price (item 2)' }), '80')
    await user.click(screen.getByRole('button', { name: 'Create Invoice' }))

    await vi.waitFor(() => expect(invoicesApi.createInvoice).toHaveBeenCalled())
    expect(staffApi.listStaff).toHaveBeenCalledWith({ practicing: true })
    expect(invoicesApi.createInvoice.mock.calls[0][0]).toMatchObject({
      patientId: 'p1',
      doctorId: 'd1',
      appointmentId: 'a1',
      consultationId: 'c1',
      items: expect.arrayContaining([
        { description: 'Paracetamol - 500mg', quantity: 10, unitPrice: 80 },
      ]),
    })
  })

  it('auto-selects the only practicing doctor and prefills their fee when there is just one', async () => {
    staffApi.listStaff.mockResolvedValue([
      {
        _id: 'owner-1',
        name: 'Asha Solo',
        role: 'owner',
        isDoctor: true,
        active: true,
        doctorProfile: { consultationFee: 850 },
      },
    ])
    renderWithProviders(<InvoiceNew />)

    await screen.findByDisplayValue('850')
    expect(screen.getByLabelText('Doctor (optional)')).toHaveValue('owner-1')
  })
})
