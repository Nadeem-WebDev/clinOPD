import { PAGE, COLORS, ensureSpace, sectionLabel } from './pdfLayout.js'

export const VITALS = [
  ['temperature', 'Temp'],
  ['bloodPressure', 'BP'],
  ['pulse', 'Pulse'],
  ['respiratoryRate', 'Resp. rate'],
  ['spo2', 'SpO2'],
  ['weight', 'Weight'],
  ['height', 'Height'],
]

export function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

export function calculateAge(patient) {
  if (patient?.age != null) return patient.age
  if (!patient?.dob) return null
  const diff = Date.now() - new Date(patient.dob).getTime()
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000))
}

export function formatVitalsLine(vitals) {
  return VITALS.filter(([key]) => vitals?.[key])
    .map(([key, label]) => `${label} ${vitals[key]}`)
    .join('   |   ')
}

export function registrationLine(profile) {
  if (!profile?.registrationNumber) return null
  return `Reg. No. ${profile.registrationNumber}${profile.registrationCouncil ? ` (${profile.registrationCouncil})` : ''}`
}

// Doctor info block on the top-right of clinical PDFs (prescriptions & consultations).
export function drawDoctorAside(doc, doctor, { x, y, width, title = null }) {
  if (title) {
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.accent)
    doc.text(title, x, y - 1, { width, align: 'right', characterSpacing: 0.8 })
  }
  const profile = doctor?.doctorProfile
  const startY = title ? doc.y + 4 : y
  doc.font('Helvetica-Bold').fontSize(12.5).fillColor(COLORS.accentDark)
  doc.text(`Dr. ${doctor?.name ?? ''}`, x, startY, { width, align: 'right' })
  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text)
  for (const line of [profile?.qualifications, profile?.specialization]) {
    if (line) doc.text(line, x, doc.y + 1.5, { width, align: 'right' })
  }
  const registration = registrationLine(profile)
  if (registration) {
    doc.fontSize(8).fillColor(COLORS.muted).text(registration, x, doc.y + 1.5, { width, align: 'right' })
  }
  return doc.y
}

// Tinted accent callout box for advice, treatment plans, or follow-up instructions.
export function drawNote(doc, label, text) {
  doc.font('Helvetica').fontSize(9.5)
  const height = doc.heightOfString(text, { width: PAGE.width - 28 }) + 32
  ensureSpace(doc, height)
  const top = doc.y
  doc.roundedRect(PAGE.left, top, PAGE.width, height, 6).fill(COLORS.accentFill)
  doc.rect(PAGE.left, top, 3, height).fill(COLORS.accent)
  sectionLabel(doc, label, PAGE.left + 14, top + 10, PAGE.width - 28)
  doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.ink)
  doc.text(text, PAGE.left + 14, top + 22, { width: PAGE.width - 28 })
  doc.x = PAGE.left
  doc.y = top + height + 10
}
