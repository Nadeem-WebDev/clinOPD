import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ForgotPassword from './ForgotPassword.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import * as authApi from '../api/auth.js'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))
vi.mock('../api/auth.js')

const REQUEST_RESULT = {
  email: 'doc@clinic.test',
  codeExpiresInMinutes: 15,
  resendCooldownSeconds: 60,
}

describe('ForgotPassword page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ isAuthenticated: false })
  })

  it('completes the two-step password reset flow and links back to sign in', async () => {
    authApi.requestPasswordReset.mockResolvedValue(REQUEST_RESULT)
    authApi.resetPassword.mockResolvedValue({ success: true })
    const user = userEvent.setup()
    renderWithProviders(<ForgotPassword />, { route: '/forgot-password' })

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'doc@clinic.test' },
    })
    await user.click(screen.getByRole('button', { name: /send reset code/i }))

    await waitFor(() =>
      expect(authApi.requestPasswordReset).toHaveBeenCalledWith('doc@clinic.test'),
    )
    expect(
      await screen.findByRole('heading', { name: 'Enter reset code' }),
    ).toBeInTheDocument()

    await user.type(screen.getByLabelText('Reset code'), '123 456')
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'brandnewpass1' },
    })
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'brandnewpass1' },
    })
    await user.click(screen.getByRole('button', { name: /reset password/i }))

    await waitFor(() =>
      expect(authApi.resetPassword).toHaveBeenCalledWith({
        email: 'doc@clinic.test',
        code: '123456',
        newPassword: 'brandnewpass1',
      }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Password updated' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /sign in with new password/i }),
    ).toHaveAttribute('href', '/login')
  }, 15000)

  it('validates mismatched password confirmation before calling the server', async () => {
    authApi.requestPasswordReset.mockResolvedValue(REQUEST_RESULT)
    const user = userEvent.setup()
    renderWithProviders(<ForgotPassword />, { route: '/forgot-password' })

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'doc@clinic.test' },
    })
    await user.click(screen.getByRole('button', { name: /send reset code/i }))
    await screen.findByRole('heading', { name: 'Enter reset code' })

    fireEvent.change(screen.getByLabelText('Reset code'), {
      target: { value: '123456' },
    })
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'brandnewpass1' },
    })
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'differentpass1' },
    })
    await user.click(screen.getByRole('button', { name: /reset password/i }))

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expect(authApi.resetPassword).not.toHaveBeenCalled()
  }, 15000)

  it('allows resending a reset code after cooldown and switching email', async () => {
    authApi.requestPasswordReset.mockResolvedValue({
      ...REQUEST_RESULT,
      resendCooldownSeconds: 0,
    })
    const user = userEvent.setup()
    renderWithProviders(<ForgotPassword />, { route: '/forgot-password' })

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'doc@clinic.test' },
    })
    await user.click(screen.getByRole('button', { name: /send reset code/i }))
    await screen.findByRole('heading', { name: 'Enter reset code' })

    await user.click(screen.getByRole('button', { name: /^send a new code$/i }))
    expect(authApi.requestPasswordReset).toHaveBeenCalledTimes(2)

    await user.click(screen.getByRole('button', { name: /use a different email/i }))
    expect(
      await screen.findByRole('heading', { name: 'Reset your password' }),
    ).toBeInTheDocument()
  })

  it('shows the server error when email reset is unavailable', async () => {
    authApi.requestPasswordReset.mockRejectedValue({
      response: {
        data: {
          code: 'EMAIL_NOT_CONFIGURED',
          message: "Password reset by email isn't enabled on this server.",
        },
      },
    })
    const user = userEvent.setup()
    renderWithProviders(<ForgotPassword />, { route: '/forgot-password' })

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'doc@clinic.test' },
    })
    await user.click(screen.getByRole('button', { name: /send reset code/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "isn't enabled on this server",
    )
  })
})
