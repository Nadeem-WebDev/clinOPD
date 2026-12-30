import cron from 'node-cron'
import { env } from '../config/env.js'
import { Clinic } from '../models/Clinic.js'
import {
  getPlatformFeatures,
  resolveWhatsappCrmEnabled,
} from '../services/featureFlags.service.js'
import { runClinicAutomations } from '../services/whatsappAutomation.service.js'
import { localHourOf, DEFAULT_TIMEZONE } from '../utils/dateRange.js'

// WhatsApp CRM Automation Runner
//
// Runs once a day at a configurable local hour (default 10:00) for each clinic.
// Executes all ACTIVE automation rules for clinics with WhatsApp enabled and
// WhatsApp CRM enabled by the platform feature flag.
//
// Deliberately NOT a job queue - at small-clinic volume a daily in-process
// sweep is the right size of machinery. If this grows past a few thousand
// messages a day, it wants to become a real worker (BullMQ/Redis).
const AUTOMATION_LOCAL_HOUR = Number(process.env.WHATSAPP_AUTOMATION_HOUR ?? 10)
const AUTOMATION_CRON = '0 * * * *' // Runs hourly, filters by clinic local time

let task = null

/**
 * Executes all active automations for all eligible clinics.
 * Called by the cron schedule at the configured local hour.
 */
export async function runDailyAutomations({ atLocalHour } = {}) {
  const summary = { clinics: 0, rulesRun: 0, totalSent: 0, totalFailed: 0, errors: [] }
  const { whatsappCrmMode } = await getPlatformFeatures()
  if (whatsappCrmMode === 'off') return summary

  const now = new Date()

  // Only active clinics with WhatsApp enabled
  const clinics = await Clinic.find({ active: true, whatsappEnabled: true }).select(
    '_id name timezone features',
  )

  const filteredClinics = clinics.filter((clinic) => {
    if (!resolveWhatsappCrmEnabled(whatsappCrmMode, clinic.features?.whatsappCrm ?? null)) {
      return false
    }
    return (
      atLocalHour === undefined ||
      localHourOf(now, clinic.timezone || DEFAULT_TIMEZONE) === atLocalHour
    )
  })

  summary.clinics = filteredClinics.length
  if (filteredClinics.length === 0) return summary

  for (const clinic of filteredClinics) {
    try {
      const results = await runClinicAutomations(clinic._id)
      for (const result of results) {
        summary.rulesRun++
        summary.totalSent += result.sent ?? 0
        summary.totalFailed += result.failed ?? 0
        if (result.error) {
          summary.errors.push({ clinic: clinic.name, rule: result.ruleName, error: result.error })
        }
      }
    } catch (err) {
      summary.errors.push({ clinic: clinic.name, error: err.message })
    }
  }

  return summary
}

/**
 * Starts the daily automation schedule.
 * No-ops unless WhatsApp is enabled globally, and never runs under NODE_ENV=test.
 */
export function startWhatsAppAutomationJob() {
  if (env.nodeEnv === 'test') return null
  if (!env.whatsapp.enabled) return null
  if (task) return task

  task = cron.schedule(AUTOMATION_CRON, async () => {
    try {
      const summary = await runDailyAutomations({ atLocalHour: AUTOMATION_LOCAL_HOUR })
      if (summary.clinics === 0) return
      // eslint-disable-next-line no-console -- scheduled job needs an operational trail
      console.log(
        `[whatsapp-automation] daily sweep: ${summary.rulesRun} rule(s) across ${summary.clinics} clinic(s) at local ${AUTOMATION_LOCAL_HOUR}:00, sent: ${summary.totalSent}, failed: ${summary.totalFailed}`,
      )
      if (summary.errors.length > 0) {
        console.warn('[whatsapp-automation] errors:', summary.errors)
      }
    } catch (err) {
      console.error('[whatsapp-automation] daily sweep failed:', err.message)
    }
  })

  // eslint-disable-next-line no-console -- confirms at boot that automations are live
  console.log(`[whatsapp-automation] job scheduled: hourly, running at ${AUTOMATION_LOCAL_HOUR}:00 clinic time`)
  return task
}

export function stopWhatsAppAutomationJob() {
  if (task) {
    task.stop()
    task = null
  }
}
