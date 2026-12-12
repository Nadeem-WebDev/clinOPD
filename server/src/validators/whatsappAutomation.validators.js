import { z } from 'zod'
import { AUTOMATION_RULE_TYPES, AUTOMATION_RULE_STATUSES } from '../models/AutomationRule.js'

const configSchema = z.record(z.unknown()).optional()

export const createAutomationRuleSchema = z
  .object({
    name: z.string().trim().min(1, 'Rule name is required').max(100),
    type: z.enum(AUTOMATION_RULE_TYPES),
    status: z.enum(AUTOMATION_RULE_STATUSES).default('DRAFT'),
    templateName: z.string().trim().optional().default(''),
    languageCode: z.enum(['en', 'hi', 'mr']).default('en'),
    templateVariables: z.record(z.string()).optional(),
    fallbackMessage: z.string().trim().optional(),
    config: configSchema,
  })
  .refine((data) => Boolean(data.templateName?.trim() || data.fallbackMessage?.trim()), {
    message: 'Provide a message or a Meta template name',
    path: ['fallbackMessage'],
  })

export const updateAutomationRuleSchema = z
  .object({
    name: z.string().trim().min(1, 'Rule name is required').max(100),
    type: z.enum(AUTOMATION_RULE_TYPES),
    status: z.enum(AUTOMATION_RULE_STATUSES),
    templateName: z.string().trim(),
    languageCode: z.enum(['en', 'hi', 'mr']),
    templateVariables: z.record(z.string()),
    fallbackMessage: z.string().trim(),
    config: configSchema,
  })
  .partial()

export const runAutomationRuleSchema = z.object({
  ruleId: z.string().min(1),
})