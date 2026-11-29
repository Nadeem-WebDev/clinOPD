import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SignupCodeStep from './SignupCodeStep.jsx'
import * as authApi from '../api/auth.js'

vi.mock('../api/auth.js')

const EMAIL = 'asha@clinic.test'

function renderStep(props = {}) {
  const onVerified = vi.fn()
  const onChangeDetails = vi.fn()
  render(
    <SignupCodeStep
      email={EMAIL}
      onVerified={onVerified}
      onChangeDetails={onChangeDetails}
      {...props}
    />,
  )
  return { onVerified, onChangeDetails }
}

describe('Signup code step', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends the code (spaces removed) and hands back the new user', async () => {
    const owner = { _id: 'u1', role: 'owner' }
    authApi.completeSignup.mockResolvedValue(owner)
    const user = userEvent.setup()
    const { onVerified } = renderStep()

    await user.type(screen.getByLabelText(/verification code/i), '123 456')
    await user.click(
      screen.getByRole('button', { name: /verify and create clinic/i }),
    )

    await waitFor(() => expect(onVerified).toHaveBeenCalledWith(owner))
    expect(authApi.completeSignup).toHaveBeenCalledWith({
      email: EMAIL,
      code: '123456',
    })
  })

  it('checks the code is six digits before asking the server', async () => {
    const user = userEvent.setup()
    renderStep()

    await user.type(screen.getByLabelText(/verification code/i), '123')
    await user.click(
      screen.getByRole('button', { name: /verify and create clinic/i }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(/6-digit code/i)
    expect(authApi.completeSignup).not.toHaveBeenCalled()
  })

  it("shows the server's message for a wrong code", async () => {
    authApi.completeSignup.mockRejectedValue({
      response: { data: { message: "That code isn't right. 4 tries left." } },
    })
    const user = userEvent.setup()
    const { onVerified } = renderStep()

    await user.type(screen.getByLabelText(/verification code/i), '000000')
    await user.click(
      screen.getByRole('button', { name: /verify and create clinic/i }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('4 tries left')
    expect(onVerified).not.toHaveBeenCalled()
  })

  it('holds the resend link for the cooldown, then sends a new code', async () => {
    authApi.resendSignupCode.mockResolvedValue({ resendCooldownSeconds: 60 })
    const user = userEvent.setup()
    renderStep({ resendCooldownSeconds: 0 })

    await user.click(screen.getByRole('button', { name: /^send a new code$/i }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      `A new code is on its way to ${EMAIL}`,
    )
    expect(authApi.resendSignupCode).toHaveBeenCalledWith(EMAIL)
    expect(
      screen.getByRole('button', { name: /send a new code in \d+s/i }),
    ).toBeDisabled()
  })

  it('starts with the resend link held, since a code was just sent', () => {
    renderStep()
    expect(
      screen.getByRole('button', { name: /send a new code in 60s/i }),
    ).toBeDisabled()
  })

  it('lets the owner go back and change their details', async () => {
    const user = userEvent.setup()
    const { onChangeDetails } = renderStep()
    await user.click(
      screen.getByRole('button', { name: /change your details/i }),
    )
    expect(onChangeDetails).toHaveBeenCalled()
  })
})
