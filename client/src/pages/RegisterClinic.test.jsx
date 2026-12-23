import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RegisterClinic from './RegisterClinic.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import apiClient from '../api/client.js'
import * as authApi from '../api/auth.js'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))
vi.mock('../api/client.js', () => ({ default: { post: vi.fn() } }))
vi.mock('../api/auth.js')

const navigateMock = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, useNavigate: () => navigateMock }
})

const PENDING = {
  data: {
    data: {
      verificationRequired: true,
      email: 'asha@clinic.test',
      resendCooldownSeconds: 60,
      codeExpiresInMinutes: 15,
    },
  },
}

async function fillAndSubmit(user, { soloDoctor = false } = {}) {
  fireEvent.change(screen.getByLabelText('Clinic name'), {
    target: { value: 'Sunrise Clinic' },
  })
  fireEvent.change(screen.getByLabelText('Your name'), {
    target: { value: 'Asha Owner' },
  })
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'asha@clinic.test' },
  })
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'supersecret123' },
  })
  if (soloDoctor) {
    await user.click(
      screen.getByRole('checkbox', { name: /practicing doctor/i }),
    )
  }
  await user.click(
    screen.getByRole('checkbox', { name: /terms & conditions/i }),
  )
  await user.click(screen.getByRole('button', { name: /create clinic/i }))
}

describe('Register clinic page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ isAuthenticated: false })
  })

  it('links the logo back to the landing page', () => {
    renderWithProviders(<RegisterClinic />, { route: '/register-clinic' })

    expect(screen.getByRole('link', { name: /clinopd home/i })).toHaveAttribute(
      'href',
      '/',
    )
  })

  it('asks for the emailed code before the clinic is created', async () => {
    apiClient.post.mockResolvedValue(PENDING)
    authApi.completeSignup.mockResolvedValue({ _id: 'u1', role: 'owner' })
    const user = userEvent.setup()
    renderWithProviders(<RegisterClinic />, { route: '/register-clinic' })

    await fillAndSubmit(user)

    expect(apiClient.post).toHaveBeenCalledWith(
      '/auth/register-clinic',
      expect.objectContaining({
        clinicName: 'Sunrise Clinic',
        adminName: 'Asha Owner',
        email: 'asha@clinic.test',
        acceptedTerms: true,
      }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Check your email' }),
    ).toBeInTheDocument()
    expect(screen.getByText('asha@clinic.test')).toBeInTheDocument()
    expect(navigateMock).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText(/verification code/i), '123456')
    await user.click(
      screen.getByRole('button', { name: /verify and create clinic/i }),
    )

    await waitFor(() =>
      expect(authApi.completeSignup).toHaveBeenCalledWith({
        email: 'asha@clinic.test',
        code: '123456',
      }),
    )
    await waitFor(() =>
      expect(navigateMock).toHaveBeenCalledWith('/dashboard', {
        replace: true,
      }),
    )
  })

  it('goes back to the filled-in form to fix a mistyped address', async () => {
    apiClient.post.mockResolvedValue(PENDING)
    const user = userEvent.setup()
    renderWithProviders(<RegisterClinic />, { route: '/register-clinic' })

    await fillAndSubmit(user)
    await user.click(
      await screen.findByRole('button', { name: /change your details/i }),
    )

    expect(screen.getByLabelText('Email')).toHaveValue('asha@clinic.test')
    expect(screen.getByLabelText('Clinic name')).toHaveValue('Sunrise Clinic')
  })

  it('goes straight to the dashboard when the server needs no code', async () => {
    apiClient.post.mockResolvedValue({
      data: {
        data: { user: { _id: 'u1', role: 'owner' }, clinic: { _id: 'c1' } },
      },
    })
    const user = userEvent.setup()
    renderWithProviders(<RegisterClinic />, { route: '/register-clinic' })

    await fillAndSubmit(user)

    await waitFor(() =>
      expect(navigateMock).toHaveBeenCalledWith('/dashboard', {
        replace: true,
      }),
    )
  })

  it("shows the server's message when the email can't be sent", async () => {
    apiClient.post.mockRejectedValue({
      response: {
        data: {
          message: "We couldn't send the verification email just now.",
          code: 'EMAIL_SEND_FAILED',
        },
      },
    })
    const user = userEvent.setup()
    renderWithProviders(<RegisterClinic />, { route: '/register-clinic' })

    await fillAndSubmit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "couldn't send the verification email",
    )
  })

  it('requires accepting the Terms & Conditions and Privacy Policy before registering', async () => {
    const user = userEvent.setup()
    renderWithProviders(<RegisterClinic />, { route: '/register-clinic' })

    expect(
      screen.getByRole('link', { name: /terms & conditions/i }),
    ).toHaveAttribute('href', '/terms')
    expect(
      screen.getByRole('link', { name: /privacy policy/i }),
    ).toHaveAttribute('href', '/privacy')

    await user.type(screen.getByLabelText('Clinic name'), 'Sunrise Clinic')
    await user.type(screen.getByLabelText('Your name'), 'Asha Owner')
    await user.type(screen.getByLabelText('Email'), 'asha@clinic.test')
    await user.type(screen.getByLabelText('Password'), 'supersecret123')
    await user.click(screen.getByRole('button', { name: /create clinic/i }))

    expect(
      await screen.findByText(/please accept the terms/i),
    ).toBeInTheDocument()
    expect(apiClient.post).not.toHaveBeenCalled()
  })

  it('submits isDoctor: true and shows the no-"Dr." hint when the solo doctor checkbox is checked', async () => {
    apiClient.post.mockResolvedValue({
      data: {
        data: {
          user: { _id: 'u1', role: 'owner', isDoctor: true },
          clinic: { _id: 'c1' },
        },
      },
    })
    const user = userEvent.setup()
    renderWithProviders(<RegisterClinic />, { route: '/register-clinic' })

    expect(screen.getByLabelText('Your name')).toHaveAttribute(
      'placeholder',
      'Asha Mehta',
    )
    expect(screen.queryByText(/leave out "dr\."/i)).not.toBeInTheDocument()

    await user.click(
      screen.getByRole('checkbox', { name: /practicing doctor/i }),
    )
    expect(screen.getByText(/leave out "dr\."/i)).toBeInTheDocument()

    await fillAndSubmit(user, { soloDoctor: false })

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith(
        '/auth/register-clinic',
        expect.objectContaining({
          clinicName: 'Sunrise Clinic',
          isDoctor: true,
          acceptedTerms: true,
        }),
      ),
    )
  })
})
