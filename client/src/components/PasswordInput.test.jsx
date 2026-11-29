import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FormField from './FormField.jsx'
import PasswordInput from './PasswordInput.jsx'

describe('PasswordInput', () => {
  it('shows and hides what was typed', async () => {
    const user = userEvent.setup()
    render(
      <FormField name="password" label="Password">
        <PasswordInput />
      </FormField>,
    )
    const field = screen.getByLabelText('Password')
    await user.type(field, 'supersecret123')
    expect(field).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(field).toHaveAttribute('type', 'text')
    expect(field).toHaveValue('supersecret123')

    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(field).toHaveAttribute('type', 'password')
  })

  it('keeps the label match to the field alone', () => {
    render(
      <FormField
        name="password"
        label="Password"
        error={{ message: 'Password must be at least 8 characters' }}
      >
        <PasswordInput />
      </FormField>,
    )
    // The toggle is named by hidden text, not aria-label, so a loose label
    // query still finds exactly one element - the input.
    expect(screen.getByLabelText(/password/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })
})
