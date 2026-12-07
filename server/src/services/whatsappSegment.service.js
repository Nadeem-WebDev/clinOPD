import { Patient } from '../models/Patient.js'
import { Consultation } from '../models/Consultation.js'
import { Appointment } from '../models/Appointment.js'
import { Clinic } from '../models/Clinic.js'
import { DEFAULT_TIMEZONE, startOfDayInTz, endOfDayInTz } from '../utils/dateRange.js'

// Returns a Mongoose query filter for patients matching the segment.
// The filter always includes clinicId scoping.
export async function buildSegmentFilter(clinicId, segment) {
  const { type, days, followUpDaysAhead, conditions } = segment

  const baseFilter = { clinicId }
  const now = new Date()

  switch (type) {
    case 'INACTIVE_30':
    case 'INACTIVE_60':
    case 'INACTIVE_90':
    case 'INACTIVE_180': {
      const inactiveDays = days ?? parseInt(type.replace('INACTIVE_', ''), 10)
      const cutoff = new Date(now.getTime() - inactiveDays * 24 * 60 * 60 * 1000)

      // Find patients with NO appointment/completed consultation since cutoff
      // Find patients whose last consultation or completed/in-progress appointment
      // was within the inactivity window.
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

      return {
        ...baseFilter,
        _id: { $nin: Array.from(recentPatientIdSet) },
      }
    }

    case 'FOLLOWUP_DUE': {
      const daysAhead = followUpDaysAhead ?? 7
      const clinic = await Clinic.findById(clinicId).select('timezone').lean()
      const timezone = clinic?.timezone || DEFAULT_TIMEZONE
      const windowEndDate = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000)

      // Patients with a consultation that has followUpDate in the next N days
      // OR overdue follow-up (followUpDate < now)
      const followUpPatientIds = await Consultation.distinct('patientId', {
        clinicId,
        followUpDate: {
          $gte: startOfDayInTz(new Date(0), timezone),
          $lte: endOfDayInTz(windowEndDate, timezone),
        },
      })

      return {
        ...baseFilter,
        _id: { $in: followUpPatientIds },
      }
    }

    case 'REFILL_DUE': {
      // Patients with a consultation 30-45 days ago (chronic meds typically 30 days)
      // and medicalConditions including hypertension, diabetes, etc.
      // Configurable via segment.days
      const refillDays = days ?? 30
      const windowStart = new Date(now.getTime() - (refillDays + 15) * 24 * 60 * 60 * 1000)
      const windowEnd = new Date(now.getTime() - refillDays * 24 * 60 * 60 * 1000)

      const refillPatientIds = await Consultation.distinct('patientId', {
        clinicId,
        createdAt: { $gte: windowStart, $lte: windowEnd },
      })

      const filter = {
        ...baseFilter,
        _id: { $in: refillPatientIds },
      }
      if (conditions?.length) {
        filter.medicalConditions = { $in: conditions }
      }
      return filter
    }

    case 'RECENT_VISIT': {
      const recentDays = days ?? 7
      const cutoff = new Date(now.getTime() - recentDays * 24 * 60 * 60 * 1000)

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

      return {
        ...baseFilter,
        _id: { $in: Array.from(recentPatientIdSet) },
      }
    }

    case 'ALL_ACTIVE': {
      return baseFilter
    }

    default:
      return baseFilter
  }
}

// Execute the segment query and return patient documents with minimal fields.
export async function getSegmentPatients(clinicId, segment, options = {}) {
  const { limit = 5000, projection = {} } = options
  const filter = await buildSegmentFilter(clinicId, segment)

  const defaultProjection = {
    fullName: 1,
    phone: 1,
    email: 1,
    preferredLanguage: 1,
    whatsappOptIn: 1,
    dob: 1,
    medicalConditions: 1,
    createdAt: 1,
  }

  return Patient.find(filter)
    .select({ ...defaultProjection, ...projection })
    .limit(limit)
    .lean()
}

// Count patients in a segment (for UI preview)
export async function countSegmentPatients(clinicId, segment) {
  const filter = await buildSegmentFilter(clinicId, segment)
  return Patient.countDocuments(filter)
}