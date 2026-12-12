import { z } from 'zod'
import { SEGMENT_TYPES } from '../models/WhatsappCampaign.js'

export const segmentSchema = z.object({
  type: z.enum(SEGMENT_TYPES),
  days: z.number().int().min(1).max(365).optional(),
  followUpDaysAhead: z.number().int().min(1).max(90).optional(),
  conditions: z.array(z.string().trim().min(1)).max(20).optional(),
})

export const createCampaignSchema = z
  .object({
    name: z.string().trim().min(1, 'Campaign name is required').max(100),
    segment: segmentSchema,
    templateName: z.string().trim().optional().default(''),
    languageCode: z.enum(['en', 'hi', 'mr']).default('en'),
    templateVariables: z.record(z.string()).optional(),
    fallbackMessage: z.string().trim().optional(),
  })
  .refine((data) => Boolean(data.templateName?.trim() || data.fallbackMessage?.trim()), {
    message: 'Provide a message or a Meta template name',
    path: ['fallbackMessage'],
  })

export const updateCampaignSchema = z
  .object({
    name: z.string().trim().min(1, 'Campaign name is required').max(100),
    segment: segmentSchema,
    templateName: z.string().trim(),
    languageCode: z.enum(['en', 'hi', 'mr']),
    templateVariables: z.record(z.string()),
    fallbackMessage: z.string().trim(),
  })
  .partial()

export const sendCampaignSchema = z.object({
  campaignId: z.string().min(1),
})

export const previewSegmentSchema = z.object({
  segment: segmentSchema,
  limit: z.number().int().min(1).max(100).optional(),
})