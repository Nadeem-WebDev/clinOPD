import { useCallback, useEffect, useRef, useState } from 'react'
import apiClient, { API_BASE_URL } from '../api/client.js'

function toApiRequestUrl(pdfUrl) {
  // *PdfUrl helpers prepend API_BASE_URL so <a href> works directly; in prod
  // API_BASE_URL is '/api/v1', which apiClient.defaults.baseURL would duplicate.
  if (pdfUrl.startsWith('/')) {
    const base = API_BASE_URL.replace(/\/+$/, '')
    if (base.startsWith('/') && pdfUrl.startsWith(`${base}/`)) {
      return pdfUrl.slice(base.length)
    }
    if (pdfUrl.startsWith('/api/v1/')) {
      return pdfUrl.slice('/api/v1'.length)
    }
  }
  return pdfUrl
}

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

async function extractErrorMessage(err) {
  const data = err?.response?.data
  if (data instanceof Blob) {
    try {
      const text = await data.text()
      const parsed = JSON.parse(text)
      if (parsed?.message) return parsed.message
    } catch {
      // Ignore non-JSON error payloads
    }
  }
  return data?.message || null
}

async function fetchPdfAsFile(pdfUrl, fileName) {
  const response = await apiClient.get(toApiRequestUrl(pdfUrl), { responseType: 'blob' })
  const raw = response.data
  if (raw instanceof Blob && raw.type && raw.type.includes('application/json')) {
    const parsed = JSON.parse(await raw.text())
    throw new Error(parsed?.message || 'Could not load PDF file.')
  }
  const blob =
    raw instanceof Blob
      ? raw.type === 'application/pdf'
        ? raw
        : new Blob([raw], { type: 'application/pdf' })
      : new Blob([raw], { type: 'application/pdf' })
  return new File([blob], fileName, { type: 'application/pdf' })
}

export function usePdfShare({
  onCreateShareLink,
  pdfUrl,
  fileName,
  shareTitle,
}) {
  const [creatingLink, setCreatingLink] = useState(false)
  const [sharingFile, setSharingFile] = useState(false)
  const [fileReadyToTap, setFileReadyToTap] = useState(false)
  const [shareResult, setShareResult] = useState(null)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)

  const supportsFileShare = canSharePdfFiles()
  // Holds a freshly fetched File only when user activation expired mid-fetch
  // (NotAllowedError) so the follow-up tap can call navigator.share() synchronously.
  const pendingShareFileRef = useRef(null)
  // Holds a fetched File when native share fails so "Download PDF" works
  // immediately without a duplicate request; cleared on download or dismiss.
  const downloadFallbackFileRef = useRef(null)
  const inflightFetchRef = useRef(null)

  const loadPdfFile = useCallback(() => {
    if (inflightFetchRef.current) return inflightFetchRef.current

    const promise = fetchPdfAsFile(pdfUrl, fileName).finally(() => {
      if (inflightFetchRef.current === promise) {
        inflightFetchRef.current = null
      }
    })

    inflightFetchRef.current = promise
    return promise
  }, [pdfUrl, fileName])

  useEffect(() => {
    pendingShareFileRef.current = null
    downloadFallbackFileRef.current = null
    inflightFetchRef.current = null
    setFileReadyToTap(false)
  }, [pdfUrl, fileName])

  const invokeShareSheet = async (file) => {
    if (
      typeof navigator.canShare === 'function' &&
      !navigator.canShare({ files: [file] })
    ) {
      throw new Error('This device does not allow sharing PDF files.')
    }
    try {
      await navigator.share({
        title: shareTitle,
        files: [file],
      })
    } catch (err) {
      // Some browsers fail when `title` is paired with `files`; retry files-only
      // only for TypeError, preserving user-cancellation (AbortError).
      if (err?.name === 'TypeError') {
        await navigator.share({ files: [file] })
        return
      }
      throw err
    }
  }

  const handleWhatsAppShare = async () => {
    setError(null)
    setFileReadyToTap(false)
    pendingShareFileRef.current = null
    downloadFallbackFileRef.current = null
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
    const pendingFile = pendingShareFileRef.current

    if (pendingFile) {
      // Important: NO await before calling navigator.share() so the mobile
      // browser preserves user activation for attaching the File.
      pendingShareFileRef.current = null
      setFileReadyToTap(false)
      setSharingFile(true)
      try {
        await invokeShareSheet(pendingFile)
      } catch (err) {
        if (err?.name !== 'AbortError') {
          downloadFallbackFileRef.current = pendingFile
          setError(
            'Your browser could not attach the PDF via Share Sheet. Use Download PDF below or Share on WhatsApp link.',
          )
        }
      } finally {
        setSharingFile(false)
      }
      return
    }

    downloadFallbackFileRef.current = null
    setSharingFile(true)
    let file
    try {
      file = await loadPdfFile()
    } catch (err) {
      const apiMessage = await extractErrorMessage(err)
      setError(
        apiMessage ||
          (err?.message && err.message !== 'Network Error'
            ? err.message
            : null) ||
          'Could not load PDF file. Please try again.',
      )
      setSharingFile(false)
      return
    }

    try {
      await invokeShareSheet(file)
      setFileReadyToTap(false)
    } catch (err) {
      if (err?.name === 'AbortError') return
      if (err?.name === 'NotAllowedError') {
        // User activation expired while the PDF was downloading — keep the file
        // ready so the next tap calls navigator.share() synchronously.
        pendingShareFileRef.current = file
        setFileReadyToTap(true)
        return
      }
      downloadFallbackFileRef.current = file
      setError(
        'Your browser could not attach the PDF via Share Sheet. Use Download PDF below or Share on WhatsApp link.',
      )
    } finally {
      setSharingFile(false)
    }
  }

  const handleDownloadPdf = async () => {
    setError(null)
    try {
      const file = downloadFallbackFileRef.current ?? (await loadPdfFile())
      downloadFallbackFileRef.current = null
      const objectUrl = URL.createObjectURL(file)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (err) {
      const apiMessage = await extractErrorMessage(err)
      setError(apiMessage || 'Could not download PDF file.')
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
    fileReadyToTap,
    shareResult,
    error,
    copied,
    supportsFileShare,
    handleWhatsAppShare,
    handleNativeFileShare,
    handleDownloadPdf,
    handleCopy,
    dismiss: () => {
      pendingShareFileRef.current = null
      downloadFallbackFileRef.current = null
      setShareResult(null)
      setFileReadyToTap(false)
      setError(null)
      setCopied(false)
    },
  }
}
