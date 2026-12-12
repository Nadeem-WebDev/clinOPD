import { AutomationRule } from '../models/AutomationRule.js'
import { Patient } from '../models/Patient.js'
import { Consultation } from '../models/Consultation.js'
import { Appointment } from '../models/Appointment.js'
import { Clinic } from '../models/Clinic.js'
import { WhatsappMessage } from '../models/WhatsappMessage.js'
import { sendTemplateMessage, flushWhatsappSends, formatMessageDate, formatMessageTime, clinicContact } from './whatsapp.service.js'
import { buildWaMeUrl } from './waMeLink.service.js'
import { env } from '../config/env.js'
import { startOfDayInTz, endOfDayInTz, addDays } from '../utils/dateRange.js'
import { ApiError } from '../utils/ApiError.js'
import * as billing from './billing.service.js'

// Resolve template variables for automation context.
// Supports: {{patientName}}, {{clinicName}}, {{doctorName}}, {{date}}, {{time}}, {{reviewLink}}
function resolveAutomationVariables(templateVariables, context) {
  const { patient, clinic, doctorName, date, time, reviewLink } = context
  const results = []
  const entries = templateVariables instanceof Map
    ? Array.from(templateVariables.entries())
    : Object.entries(templateVariables ?? {})

  entries.sort(([a], [b]) => parseInt(a, 10) - parseInt(b, 10))

  for (const [, rawValue] of entries) {
    let value = String(rawValue ?? '')

    value = value
      .replace(/\{\{patientName\}\}/g, patient?.fullName ?? '')
      .replace(/\{\{clinicName\}\}/g, clinic?.name ?? '')
      .replace(/\{\{doctorName\}\}/g, doctorName ?? '')
      .replace(/\{\{date\}\}/g, date ?? '')
      .replace(/\{\{time\}\}/g, time ?? '')
      .replace(/\{\{reviewLink\}\}/g, reviewLink ?? '')
      .replace(/\{\{clinicContact\}\}/g, clinicContact(clinic))

    results.push(value)
  }

  return results
}

// Get patients for a specific automation rule type
async function getAutomationPatients(clinicId, rule) {
  const { type, config } = rule
  const now = new Date()
  const clinic = await Clinic.findById(clinicId).lean()
  const tz = clinic?.timezone ?? 'Asia/Kolkata'

  switch (type) {
    case 'INACTIVE_WINBACK_30':
    case 'INACTIVE_WINBACK_60':
    case 'INACTIVE_WINBACK_90':
    case 'INACTIVE_WINBACK_180': {
      const inactiveDays = parseInt(type.replace('INACTIVE_WINBACK_', ''), 10)
      const cutoff = new Date(now.getTime() - inactiveDays * 24 * 60 * 60 * 1000)

      // Patients with no visit since cutoff
      const recentConsultationPatientIds = await Consultation.distinct('patientId', {
        clinicId,
        createdAt: { $gte: cutoff },
      })

      const recentAppointmentPatientIds = await Appointment.distinct('patientId', {
        clinicId,
        scheduledAt: { $gte: cutoff },
        status: { $in: ['COMPLETED', 'IN_CONSULTATION'] },
      })

      const recentPatientIdSet = new Set([
        ...recentConsultationPatientIds.map(String),
        ...recentAppointmentPatientIds.map(String),
      ])

      // Also respect cooldown - don't message patients we've already messaged recently
      const cooldownCutoff = new Date(now.getTime() - (config.cooldownDays ?? 30) * 24 * 60 * 60 * 1000)

      return Patient.find({
        clinicId,
        _id: { $nin: Array.from(recentPatientIdSet) },
        whatsappOptIn: true,
        $or: [
          { 'automationCooldown.lastWinback': { $exists: false } },
          { 'automationCooldown.lastWinback': { $lt: cooldownCutoff } },
        ],
      }).lean()
    }

    case 'FOLLOWUP_REMINDER': {
      const daysBefore = config.daysBefore ?? 2
      const includeOverdue = config.includeOverdue ?? true
      const windowStart = includeOverdue ? startOfDayInTz(new Date(0), tz) : startOfDayInTz(now, tz)
      const windowEnd = endOfDayInTz(addDays(now, daysBefore), tz)

      const followUpPatientIds = await Consultation.distinct('patientId', {
        clinicId,
        followUpDate: { $gte: windowStart, $lte: windowEnd },
      })

      // Respect cooldown (don't remind same follow-up twice)
      const cooldownCutoff = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000) // 1 day cooldown

      return Patient.find({
        clinicId,
        _id: { $in: followUpPatientIds },
        whatsappOptIn: true,
        $or: [
          { 'automationCooldown.lastFollowupReminder': { $exists: false } },
          { 'automationCooldown.lastFollowupReminder': { $lt: cooldownCutoff } },
        ],
      }).lean()
    }

    case 'POST_VISIT_REVIEW': {
      const daysAfter = config.daysAfter ?? 1
      const targetDate = new Date(now.getTime() - daysAfter * 24 * 60 * 60 * 1000)
      const dayStart = startOfDayInTz(targetDate, tz)
      const dayEnd = endOfDayInTz(targetDate, tz)

      // Patients who had a completed consultation on targetDate
      const recentConsultationPatientIds = await Consultation.distinct('patientId', {
        clinicId,
        createdAt: { $gte: dayStart, $lte: dayEnd },
      })

      // Respect cooldown - don't ask for review more than once per visit
      // We track by patient + date combination
      const cooldownCutoff = dayStart

      return Patient.find({
        clinicId,
        _id: { $in: recentConsultationPatientIds },
        whatsappOptIn: true,
        $or: [
          { 'automationCooldown.lastReviewRequest': { $exists: false } },
          { 'automationCooldown.lastReviewRequest': { $lt: cooldownCutoff } },
        ],
      }).lean()
    }

    case 'REFILL_REMINDER': {
      const daysSinceLastVisit = config.daysSinceLastVisit ?? 30
      const windowStart = new Date(now.getTime() - (daysSinceLastVisit + 7) * 24 * 60 * 60 * 1000)
      const windowEnd = new Date(now.getTime() - daysSinceLastVisit * 24 * 60 * 60 * 1000)

      const refillPatientIds = await Consultation.distinct('patientId', {
        clinicId,
        createdAt: { $gte: windowStart, $lte: windowEnd },
      })

      // Optionally filter by medical conditions
      let filter = {
        clinicId,
        _id: { $in: refillPatientIds },
        whatsappOptIn: true,
      }

      if (config.conditions?.length) {
        filter.medicalConditions = { $in: config.conditions }
      }

      const cooldownCutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000) // 14 day cooldown

      return Patient.find({
        ...filter,
        $or: [
          { 'automationCooldown.lastRefillReminder': { $exists: false } },
          { 'automationCooldown.lastRefillReminder': { $lt: cooldownCutoff } },
        ],
      }).lean()
    }

    case 'BIRTHDAY_WISH': {
      // Match birthdays in the clinic's own calendar, not the server timezone.
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        month: 'numeric',
        day: 'numeric',
        year: 'numeric',
      }).formatToParts(now)
      const month = Number(parts.find((part) => part.type === 'month')?.value)
      const day = Number(parts.find((part) => part.type === 'day')?.value)
      const year = Number(parts.find((part) => part.type === 'year')?.value)

      // We can't easily query by month/day in MongoDB without aggregation
      // For simplicity, fetch all patients with dob and filter in memory
      // In production, use an aggregation pipeline
      const patientsWithDob = await Patient.find({
        clinicId,
        dob: { $exists: true, $ne: null },
        whatsappOptIn: true,
      }).lean()

      const birthdayPatients = patientsWithDob.filter(p => {
        if (!p.dob) return false
        const dob = new Date(p.dob)
        return dob.getUTCMonth() + 1 === month && dob.getUTCDate() === day
      })

      // Respect cooldown - don't send twice in same year
      const yearStart = startOfDayInTz(`${year}-01-01`, tz)
      return birthdayPatients.filter(p => {
        const lastSent = p.automationCooldown?.lastBirthdayWish
        return !lastSent || new Date(lastSent) < yearStart
      })
    }

    default:
      return []
  }
}

// Update patient cooldown after sending
async function updatePatientCooldown(clinicId, patientId, ruleType) {
  const fieldMap = {
    'INACTIVE_WINBACK_30': 'automationCooldown.lastWinback',
    'INACTIVE_WINBACK_60': 'automationCooldown.lastWinback',
    'INACTIVE_WINBACK_90': 'automationCooldown.lastWinback',
    'INACTIVE_WINBACK_180': 'automationCooldown.lastWinback',
    'FOLLOWUP_REMINDER': 'automationCooldown.lastFollowupReminder',
    'POST_VISIT_REVIEW': 'automationCooldown.lastReviewRequest',
    'REFILL_REMINDER': 'automationCooldown.lastRefillReminder',
    'BIRTHDAY_WISH': 'automationCooldown.lastBirthdayWish',
  }

  const field = fieldMap[ruleType]
  if (!field) return

  await Patient.updateOne(
    { _id: patientId, clinicId },
    { $set: { [field]: new Date() } }
  )
}

// Execute a single automation rule
export async function executeAutomationRule(ruleId) {
  const rule = await AutomationRule.findById(ruleId).populate('clinicId')
  if (!rule) throw ApiError.notFound('Automation rule not found')
  if (rule.status !== 'ACTIVE') throw ApiError.badRequest('Rule is not active')

  const clinic = rule.clinicId
  if (!clinic?.whatsappEnabled) {
    throw ApiError.forbidden('WhatsApp is disabled for this clinic')
  }
  if (!env.whatsapp.enabled) {
    throw ApiError.forbidden('WhatsApp is disabled platform-wide')
  }
  if (!(await billing.messagingAllowed(clinic._id))) {
    throw ApiError.forbidden("WhatsApp isn't included in the clinic's plan, or the subscription has lapsed")
  }

  const patients = await getAutomationPatients(clinic._id, rule)
  if (patients.length === 0) {
    rule.lastRunAt = new Date()
    rule.lastRunCount = 0
    await rule.save()
    return { sent: 0, failed: 0, skipped: 0 }
  }

  let sent = 0
  let failed = 0

  const hasMetaApi = env.whatsapp.accessToken && env.whatsapp.phoneNumberId
  const reviewLink = clinic.googleReviewLink

  for (const patient of patients) {
    // Resolve doctor name from latest consultation
    const latestConsultation = await Consultation.findOne({ patientId: patient._id, clinicId: clinic._id })
      .sort({ createdAt: -1 })
      .populate('doctorId', 'name')
      .lean()

    const doctorName = latestConsultation?.doctorId?.name ?? 'your doctor'

    const context = {
      patient,
      clinic,
      doctorName,
      date: formatMessageDate(new Date(), clinic.timezone),
      time: formatMessageTime(new Date(), clinic.timezone),
      reviewLink,
    }

    const variables = resolveAutomationVariables(rule.templateVariables, context)

    if (hasMetaApi) {
      try {
        const message = await sendTemplateMessage({
          clinicId: clinic._id,
          patientId: patient._id,
          toPhone: patient.phone,
          templateName: rule.templateName,
          languageCode: rule.languageCode,
          components: variables.length > 0 ? [{ type: 'body', parameters: variables.map(v => ({ type: 'text', text: v })) }] : [],
          relatedResourceType: 'AutomationRule',
          relatedResourceId: rule._id,
        })
        if (message?.status === 'SENT') {
          sent++
          await updatePatientCooldown(clinic._id, patient._id, rule.type)
        } else {
          failed++
        }
      } catch {
        failed++
      }
    } else {
      // Generate wa.me link and log as QUEUED
      const fallbackMsg = rule.fallbackMessage ?? ''
      const waMeUrl = buildWaMeUrl({
        phone: patient.phone,
        message: fallbackMsg,
        patientName: patient.fullName,
        clinicName: clinic.name,
        variables: {
          doctorName,
          date: context.date,
          time: context.time,
          reviewLink: reviewLink ?? '',
          clinicContact: clinicContact(clinic),
        },
      })

      try {
        await WhatsappMessage.create({
          clinicId: clinic._id,
          patientId: patient._id,
          toPhone: patient.phone,
          templateName: rule.templateName,
          languageCode: rule.languageCode,
          relatedResourceType: 'AutomationRule',
          relatedResourceId: rule._id,
          status: 'QUEUED',
          errorMessage: `wa.me link generated: ${waMeUrl}`,
        })
        sent++
        await updatePatientCooldown(clinic._id, patient._id, rule.type)
      } catch {
        failed++
      }
    }
  }

  await flushWhatsappSends()

  rule.lastRunAt = new Date()
  rule.lastRunCount = patients.length
  rule.totalSent += sent
  rule.totalFailed += failed
  await rule.save()

  return { sent, failed, total: patients.length }
}

// Run all active automation rules for a clinic
export async function runClinicAutomations(clinicId) {
  const rules = await AutomationRule.find({ clinicId, status: 'ACTIVE' })
  const results = []

  for (const rule of rules) {
    try {
      const result = await executeAutomationRule(rule._id)
      results.push({ ruleId: rule._id, ruleName: rule.name, type: rule.type, ...result })
    } catch (err) {
      results.push({ ruleId: rule._id, ruleName: rule.name, type: rule.type, error: err.message })
    }
  }

  return results
}

// Run all active automations across all clinics (for cron job)
export async function runAllAutomations() {
  const clinics = await Clinic.find({ active: true, whatsappEnabled: true }).lean()
  const allResults = []

  for (const clinic of clinics) {
    const results = await runClinicAutomations(clinic._id)
    allResults.push({ clinicId: clinic._id, clinicName: clinic.name, results })
  }

  return allResults
}

// CRUD for automation rules
export async function createAutomationRule(clinicId, userId, data) {
  const rule = await AutomationRule.create({
    clinicId,
    ...data,
    templateName: data.templateName?.trim() || 'custom_message',
    createdBy: userId,
  })
  return rule
}

export async function getAutomationRule(clinicId, ruleId) {
  return AutomationRule.findOne({ _id: ruleId, clinicId }).lean()
}

export async function listAutomationRules(clinicId, options = {}) {
  const { status, limit = 50, page = 1 } = options
  const filter = { clinicId }
  if (status) filter.status = status

  const [items, total] = await Promise.all([
    AutomationRule.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AutomationRule.countDocuments(filter),
  ])

  return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
}

export async function updateAutomationRule(clinicId, ruleId, data) {
  const updates = { ...data }
  if ('templateName' in updates && !updates.templateName?.trim()) {
    updates.templateName = 'custom_message'
  }
  const rule = await AutomationRule.findOneAndUpdate(
    { _id: ruleId, clinicId },
    { $set: updates },
    { new: true }
  )
  return rule
}

export async function deleteAutomationRule(clinicId, ruleId) {
  const result = await AutomationRule.findOneAndDelete({ _id: ruleId, clinicId })
  return !!result
}