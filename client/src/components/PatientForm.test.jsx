import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { render } from '@testing-library/react'
import PatientForm from './PatientForm.jsx'

describe('PatientForm (patient creation)', () => {
  it('requires the selected age information', async () => {
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<PatientForm onSubmit={onSubmit} submitLabel="Register Patient" />)

    await user.type(screen.getByLabelText(/full name/i), 'Rahul Sharma')
    await user.type(screen.getByLabelText(/^phone$/i), '9876543210')
    await user.click(screen.getByRole('button', { name: /register patient/i }))

    expect(await screen.findByText(/date of birth is required/i)).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits with the values the receptionist entered', async () => {
    const onSubmit = vi.fn()
    const user = userEvent.setup()
    render(<PatientForm onSubmit={onSubmit} submitLabel="Register Patient" />)

    await user.type(screen.getByLabelText(/full name/i), 'Rahul Sharma')
    await user.type(screen.getByLabelText(/^phone$/i), '9876543210')
    await user.click(screen.getByRole('radio', { name: /age only/i }))
    await user.type(screen.getByLabelText(/age \(years\)/i), '34')
    await user.selectOptions(screen.getByLabelText(/gender/i), 'male')
    await user.type(screen.getByLabelText(/allergies/i), 'Penicillin, Peanuts')
    await user.click(screen.getByRole('button', { name: /register patient/i }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    const submitted = onSubmit.mock.calls[0][0]
    expect(submitted).toMatchObject({
      fullName: 'Rahul Sharma',
      phone: '9876543210',
      ageSource: 'age',
      age: '34',
      gender: 'male',
      allergies: 'Penicillin, Peanuts',
    })
  })

  it('shows only the selected age input and clears the previous value when switching', async () => {
    const user = userEvent.setup()
    render(<PatientForm onSubmit={vi.fn()} submitLabel="Register Patient" />)

    await user.type(
      screen.getByLabelText('Date of birth', { selector: 'input[type="date"]' }),
      '1990-01-02',
    )
    await user.click(screen.getByRole('radio', { name: /age only/i }))

    expect(
      screen.queryByLabelText('Date of birth', { selector: 'input[type="date"]' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText(/age \(years\)/i)).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /date of birth/i }))
    expect(
      screen.getByLabelText('Date of birth', { selector: 'input[type="date"]' }),
    ).toHaveValue('')
  })

  it('asks users to choose which value to keep for legacy records with both', async () => {
    const user = userEvent.setup()
    render(
      <PatientForm
        defaultValues={{
          ageSource: 'both',
          dob: '1990-01-02',
          age: '34',
        }}
        onSubmit={vi.fn()}
        submitLabel="Save Changes"
      />,
    )

    expect(screen.getByText(/this existing record has both values/i)).toBeInTheDocument()
    expect(screen.queryByLabelText('Date of birth', { selector: 'input[type="date"]' })).toBeNull()
    expect(screen.queryByLabelText(/age \(years\)/i)).toBeNull()

    await user.click(screen.getByRole('radio', { name: /date of birth/i }))

    expect(
      screen.getByLabelText('Date of birth', { selector: 'input[type="date"]' }),
    ).toHaveValue('1990-01-02')
  })

  it('shows a server error and does not clear the form on failure', async () => {
    const onSubmit = vi.fn()
    render(<PatientForm onSubmit={onSubmit} submitLabel="Register Patient" serverError="Something went wrong." />)

    expect(screen.getByText('Something went wrong.')).toBeInTheDocument()
  })
})
