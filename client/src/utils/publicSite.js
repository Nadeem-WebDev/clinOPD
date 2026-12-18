import { useEffect, useState } from 'react'

// Contact details come from the build environment (VITE_CONTACT_EMAIL,
// VITE_CONTACT_WHATSAPP - see .env.example), so they can change without a
// code change. Read on render, not at import, so tests can set them.
export function contactDetails(
  whatsappMessage = "Hi, I'd like to know more about clinOPD for my clinic.",
) {
  const email = import.meta.env.VITE_CONTACT_EMAIL?.trim() || null
  const whatsappDigits =
    (import.meta.env.VITE_CONTACT_WHATSAPP ?? '').replace(/\D/g, '') || null
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(whatsappMessage)}`
    : null
  return { email, whatsappUrl }
}

export function useScrolledPast(px) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > px)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [px])
  return past
}
