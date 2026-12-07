import { z } from 'zod'
import { AUTOMATION_RULE_TYPES, AUTOMATION_RULE_STATUSES } from '../models/AutomationRule.js'

const configSchema = z.record(z.unknown()).optional()

export const createAutomationRuleSchema = z.object({
  name: z.string().trim().min(1, 'Rule name is required').max(100),
  type: z.enum(AUTOMATION_RULE_TYPES),
  status: z.enum(AUTOMATION_RULE_STATUSES).default('DRAFT'),
  templateName: z.string().trim().min(1, 'Template name is required'),
  languageCode: z.enum(['en', 'hi', 'mr']).default('en'),
  templateVariables: z.record(z.string()).optional(),
  fallbackMessage: z.string().trim().optional(),
  config: configSchema,
})

export const updateAutomationRuleSchema = createAutomationRuleSchema.partial()

export const runAutomationRuleSchema = z.object({
  ruleId: z.string().min(1),
})