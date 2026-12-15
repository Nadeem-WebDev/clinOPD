import { drawClinicHeader } from './clinicHeader.js'
import { PAGE, COLORS, newDocument, formatDate, formatTime, ensureSpace, sectionLabel, drawInfoPanel, drawPageChrome } from './pdfLayout.js'
import { calculateAge, capitalize, drawDoctorAside, drawNote, formatVitalsLine } from './clinicalPdfHelpers.js'

function drawFieldBlock(doc, label, text, { bold = false } = {}) {
  if (!text) return
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10)
  const height = doc.heightOfString(text, { width: PAGE.width }) + 22
  ensureSpace(doc, height)
  sectionLabel(doc, label, PAGE.left, doc.y)
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(COLORS.ink)
  doc.text(text, PAGE.left, doc.y + 4, { width: PAGE.width })
  doc.y += 12
}

/**
 * Renders an outpatient consultation summary PDF and streams it to the HTTP response.
 */
export function streamConsultationPdf(res, { clinic, logo, doctor, patient, consultation }) {
  const tz = clinic.timezone
  const doc = newDocument()
  const safeId = patient?.patientId || String(consultation._id)
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `inline; filename="consultation-${safeId}.pdf"`)
  doc.pipe(res)

  drawClinicHeader(doc, clinic, logo, {
    aside: (d, box) => drawDoctorAside(d, doctor, { ...box, title: 'CONSULTATION SUMMARY' }),
    asideWidth: 230,
  })

  const age = calculateAge(patient)
  drawInfoPanel(doc, [
    { label: 'Patient', value: patient?.fullName ?? '-' },
    { label: 'Patient ID', value: patient?.patientId ?? '-' },
    { label: 'Age / Sex', value: [age != null && `${age} yrs`, capitalize(patient?.gender)].filter(Boolean).join(' / ') || '-' },
    { label: 'Visit date', value: `${formatDate(consultation.createdAt, tz)}, ${formatTime(consultation.createdAt, tz)}` },
  ])

  const vitalsLine = formatVitalsLine(consultation.vitals)
  drawFieldBlock(doc, 'Chief complaint', consultation.chiefComplaint)
  drawFieldBlock(doc, 'Vitals', vitalsLine)
  drawFieldBlock(doc, 'Symptoms', consultation.symptoms)
  drawFieldBlock(doc, 'Examination notes', consultation.examinationNotes)
  drawFieldBlock(doc, 'Diagnosis', consultation.diagnosis, { bold: true })
  drawFieldBlock(doc, 'Treatment plan', consultation.treatmentPlan)
  if (consultation.doctorNotes) drawNote(doc, 'Doctor notes', consultation.doctorNotes)

  if (consultation.followUpDate) {
    const when = `Review on ${formatDate(consultation.followUpDate, 'UTC')}`
    drawNote(doc, 'Follow-up', consultation.followUpInstructions ? `${when}. ${consultation.followUpInstructions}` : when)
  } else if (consultation.followUpInstructions) {
    drawNote(doc, 'Follow-up', consultation.followUpInstructions)
  }

  drawPageChrome(doc, {
    note: 'This is a computer-generated consultation summary and is intended as administrative documentation, not a substitute for professional medical judgment.',
  })
  doc.end()
}
