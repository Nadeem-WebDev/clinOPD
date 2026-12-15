import { useState } from 'react'
import apiClient from '../api/client.js'

/**
 * Returns true when the current browser supports sharing a real PDF File
 * through the OS native share sheet (common on Android Chrome & iOS Safari,
 * usually unavailable on desktop browsers).
 */
export function canSharePdfFiles() {
  if (typeof navigator === 'undefined') return false
  if (
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return false
  }
  try {
    const probe = new File(['%PDF'], 'document.pdf', {
      type: 'application/pdf',
    })
    return Boolean(navigator.canShare({ files: [probe] }))
  } catch {
    return false
  }
}

export function usePdfShare({
  onCreateShareLink,
  pdfUrl,
  fileName,
  shareTitle,
}) {
  const [creatingLink, setCreatingLink] = useState(false)
  const [sharingFile, setSharingFile] = useState(false)
  const [shareResult, setShareResult] = useState(null)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)

  const supportsFileShare = canSharePdfFiles()

  const handleWhatsAppShare = async () => {
    setError(null)
    setCopied(false)
    setCreatingLink(true)
    try {
      const share = await onCreateShareLink()
      setShareResult(share)
      if (share?.waMeUrl) {
        window.open(share.waMeUrl, '_blank', 'noopener,noreferrer')
      }
    } catch (err) {
      setError(
        err.response?.data?.message ??
          'Could not create share link. Please try again.',
      )
    } finally {
      setCreatingLink(false)
    }
  }

  const handleNativeFileShare = async () => {
    setError(null)
    setSharingFile(true)
    try {
      const response = await apiClient.get(pdfUrl, { responseType: 'blob' })
      const blob =
        response.data instanceof Blob
          ? response.data
          : new Blob([response.data], { type: 'application/pdf' })
      const file = new File([blob], fileName, { type: 'application/pdf' })
      await navigator.share({
        title: shareTitle,
        text: `${shareTitle} from clinic`,
        files: [file],
      })
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError(
          err.response?.data?.message ??
            'Could not share PDF file on this device.',
        )
      }
    } finally {
      setSharingFile(false)
    }
  }

  const handleCopy = async () => {
    if (!shareResult?.url) return
    try {
      await navigator.clipboard?.writeText(shareResult.url)
      setCopied(true)
    } catch {
      setError(
        'Could not copy the link automatically. You can copy it from the link field.',
      )
    }
  }

  return {
    creatingLink,
    sharingFile,
    shareResult,
    error,
    copied,
    supportsFileShare,
    handleWhatsAppShare,
    handleNativeFileShare,
    handleCopy,
    dismiss: () => {
      setShareResult(null)
      setError(null)
      setCopied(false)
    },
  }
}
