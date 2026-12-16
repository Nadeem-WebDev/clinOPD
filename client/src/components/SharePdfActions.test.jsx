import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SharePdfButtons, SharePdfStatus } from './SharePdfActions.jsx'
import { usePdfShare } from '../utils/pdfShare.js'
import apiClient from '../api/client.js'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../api/client.js', () => ({
  default: { get: vi.fn() },
  API_BASE_URL: 'http://localhost:5000/api/v1',
}))

function Harness({ onCreateShareLink }) {
  const share = usePdfShare({
    onCreateShareLink,
    pdfUrl: 'http://localhost:5000/api/v1/prescriptions/rx1/pdf',
    fileName: 'prescription-rx1.pdf',
    shareTitle: 'Prescription',
  })
  return (
    <div>
      <SharePdfButtons share={share} />
      <SharePdfStatus share={share} />
    </div>
  )
}

describe('SharePdfActions', () => {
  const originalOpen = window.open
  const originalShare = navigator.share
  const originalCanShare = navigator.canShare
  const originalClipboard = navigator.clipboard

  beforeEach(() => {
    vi.clearAllMocks()
    window.open = vi.fn()
  })

  afterEach(() => {
    window.open = originalOpen
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
    })
    Object.defineProperty(navigator, 'canShare', {
      value: originalCanShare,
      configurable: true,
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
    })
  })

  it('creates a share link, opens wa.me, and supports copying the link', async () => {
    const onCreateShareLink = vi.fn().mockResolvedValue({
      url: 'http://localhost:5000/api/v1/public/share/pdf?t=signed-token',
      waMeUrl: 'https://wa.me/919876543210?text=Hello',
      hasValidPhone: true,
    })

    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    renderWithProviders(<Harness onCreateShareLink={onCreateShareLink} />)

    expect(
      screen.queryByRole('button', { name: /share pdf file/i }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /share on whatsapp/i }))

    await waitFor(() =>
      expect(window.open).toHaveBeenCalledWith(
        'https://wa.me/919876543210?text=Hello',
        '_blank',
        'noopener,noreferrer',
      ),
    )

    expect(
      screen.getByRole('link', { name: /open whatsapp/i }),
    ).toHaveAttribute('href', 'https://wa.me/919876543210?text=Hello')
    await user.click(screen.getByRole('button', { name: /copy link/i }))
    expect(writeText).toHaveBeenCalledWith(
      'http://localhost:5000/api/v1/public/share/pdf?t=signed-token',
    )
    expect(screen.getByText('Copied')).toBeInTheDocument()
  })

  it('shows a copy-only link notice when the patient phone is missing or invalid', async () => {
    const onCreateShareLink = vi.fn().mockResolvedValue({
      url: 'http://localhost:5000/api/v1/public/share/pdf?t=signed-token',
      waMeUrl: null,
      hasValidPhone: false,
    })

    const user = userEvent.setup()
    renderWithProviders(<Harness onCreateShareLink={onCreateShareLink} />)

    await user.click(screen.getByRole('button', { name: /share on whatsapp/i }))

    expect(
      await screen.findByText(/patient phone number is missing or invalid/i),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /open whatsapp/i }),
    ).not.toBeInTheDocument()
    expect(window.open).not.toHaveBeenCalled()
  })

  it('offers "Share PDF file" on mobile browsers supporting Web Share files and shares the PDF blob', async () => {
    const shareMock = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
    })
    Object.defineProperty(navigator, 'canShare', {
      value: () => true,
      configurable: true,
    })
    apiClient.get.mockResolvedValue({
      data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    })

    const user = userEvent.setup()
    renderWithProviders(<Harness onCreateShareLink={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /share pdf file/i }))

    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith(
        'http://localhost:5000/api/v1/prescriptions/rx1/pdf',
        {
          responseType: 'blob',
        },
      ),
    )
    expect(shareMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Prescription',
        files: [
          expect.objectContaining({
            name: 'prescription-rx1.pdf',
            type: 'application/pdf',
          }),
        ],
      }),
    )
  })

  it('prompts a tap-to-send retry when user activation expires during fetch (NotAllowedError)', async () => {
    const shareMock = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('User gesture required'), { name: 'NotAllowedError' }))
      .mockResolvedValueOnce()
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })

    // Delay the fetch slightly so first click hits the inflight async path
    let resolvePdf
    apiClient.get.mockImplementation(
      () =>
        new Promise((res) => {
          resolvePdf = res
        }),
    )

    const user = userEvent.setup()
    renderWithProviders(<Harness onCreateShareLink={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /share pdf file/i }))
    resolvePdf({ data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }) })

    expect(await screen.findByText(/PDF downloaded and ready to share/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Send PDF$/i }))

    await waitFor(() => expect(shareMock).toHaveBeenCalledTimes(2))
    expect(apiClient.get).toHaveBeenCalledTimes(1)
  })

  it('offers a Download PDF fallback when the browser cannot complete native file sharing', async () => {
    const shareMock = vi.fn().mockRejectedValue(new Error('Share target failed'))
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    apiClient.get.mockResolvedValue({
      data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    })

    const user = userEvent.setup()
    renderWithProviders(<Harness onCreateShareLink={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: /share pdf file/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Use Download PDF below/i)
    expect(screen.getByRole('button', { name: /download pdf/i })).toBeInTheDocument()
  })

  it('strips /api/v1 when pdfUrl is a production relative path so apiClient baseURL is not duplicated', async () => {
    const shareMock = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    apiClient.get.mockResolvedValue({
      data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    })

    function ProdPathHarness() {
      const share = usePdfShare({
        onCreateShareLink: vi.fn(),
        pdfUrl: '/api/v1/consultations/c1/pdf',
        fileName: 'consultation-c1.pdf',
        shareTitle: 'Consultation Summary',
      })
      return <SharePdfButtons share={share} />
    }

    const user = userEvent.setup()
    renderWithProviders(<ProdPathHarness />)

    await user.click(screen.getByRole('button', { name: /share pdf file/i }))

    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith('/consultations/c1/pdf', {
        responseType: 'blob',
      }),
    )
    expect(shareMock).toHaveBeenCalled()
  })

  it('does not pre-fetch the PDF on mount and fetches a fresh PDF on subsequent shares', async () => {
    const shareMock = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    apiClient.get.mockResolvedValue({
      data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    })

    const user = userEvent.setup()
    renderWithProviders(<Harness onCreateShareLink={vi.fn()} />)

    expect(apiClient.get).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /share pdf file/i }))
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(1))

    await user.click(screen.getByRole('button', { name: /share pdf file/i }))
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(2))
    expect(shareMock).toHaveBeenCalledTimes(2)
  })
})
