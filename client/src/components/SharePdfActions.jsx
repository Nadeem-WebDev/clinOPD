import clsx from 'clsx'
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react'
import Button from './Button.jsx'

export function SharePdfButtons({ share }) {
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        loading={share.creatingLink}
        onClick={share.handleWhatsAppShare}
        className={clsx(
          'w-full whitespace-nowrap px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm',
          !share.supportsFileShare && 'min-[360px]:col-span-2',
        )}
      >
        <MessageCircle size={16} className="shrink-0" aria-hidden="true" />
        Share on WhatsApp
      </Button>
      {share.supportsFileShare && (
        <Button
          type="button"
          variant="secondary"
          loading={share.sharingFile}
          onClick={share.handleNativeFileShare}
          className="w-full whitespace-nowrap px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
        >
          <Share2 size={16} className="shrink-0" aria-hidden="true" />
          Share PDF file
        </Button>
      )}
    </>
  )
}

export function SharePdfStatus({ share }) {
  if (!share.error && !share.shareResult) return null

  if (share.error) {
    return (
      <div
        role="alert"
        className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
      >
        <span>{share.error}</span>
        <button
          type="button"
          aria-label="Dismiss share error"
          onClick={share.dismiss}
          className="rounded p-0.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/50"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    )
  }

  const { url, waMeUrl, hasValidPhone } = share.shareResult
  return (
    <div
      role="status"
      className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">
            {hasValidPhone
              ? 'WhatsApp share link ready (valid for 72 hours)'
              : 'PDF link ready (valid for 72 hours)'}
          </p>
          <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
            {hasValidPhone
              ? "Opens the patient's WhatsApp chat with a secure time-limited PDF link."
              : 'Patient phone number is missing or invalid for WhatsApp click-to-chat — copy the link below to share.'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close share link"
          onClick={share.dismiss}
          className="shrink-0 rounded p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {waMeUrl && (
          <a
            href={waMeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600"
          >
            <MessageCircle size={14} aria-hidden="true" />
            Open WhatsApp
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        )}
        <button
          type="button"
          onClick={share.handleCopy}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-gray-900 dark:text-emerald-200 dark:hover:bg-gray-800"
        >
          {share.copied ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {share.copied ? 'Copied' : 'Copy link'}
        </button>
        <input
          type="text"
          readOnly
          aria-label="Shareable PDF link"
          value={url}
          onFocus={(e) => e.target.select()}
          className="w-full min-w-0 basis-full rounded-lg border border-emerald-200 bg-white/90 px-2.5 py-1.5 text-xs text-gray-700 sm:w-auto sm:basis-auto sm:flex-1 dark:border-emerald-900 dark:bg-gray-950 dark:text-gray-300"
        />
      </div>
    </div>
  )
}
