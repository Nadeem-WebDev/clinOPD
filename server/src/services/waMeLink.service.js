// Builds a wa.me (WhatsApp Click-to-Chat) URL with pre-filled message.
// This is used when Meta Cloud API is not configured - the clinic can
// click the link to open WhatsApp Web/App with the message ready to send.

export function buildWaMeUrl({ phone, message, patientName, clinicName, variables = {} }) {
  // Clean phone to E.164 without + for wa.me
  const cleanPhone = String(phone ?? '').replace(/[^\d]/g, '')
  if (!cleanPhone) return null

  // Resolve variables in the message template
  let resolvedMessage = String(message ?? '')
  const replacements = {
    patientName: patientName ?? '',
    clinicName: clinicName ?? '',
    ...variables,
  }
  for (const [key, val] of Object.entries(replacements)) {
    resolvedMessage = resolvedMessage.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(val ?? ''))
  }

  // URL encode the message
  const encodedMessage = encodeURIComponent(resolvedMessage.trim())

  // wa.me format: https://wa.me/<E.164>?text=<encoded_message>
  return `https://wa.me/${cleanPhone}?text=${encodedMessage}`
}

// Build multiple wa.me URLs for a batch of patients
export function buildBatchWaMeUrls(patients, messageTemplate, clinicName) {
  return patients.map(patient => ({
    patientId: patient._id,
    patientName: patient.fullName,
    phone: patient.phone,
    url: buildWaMeUrl({
      phone: patient.phone,
      message: messageTemplate,
      patientName: patient.fullName,
      clinicName,
    }),
  })).filter(p => p.url) // Filter out patients without valid phone
}
