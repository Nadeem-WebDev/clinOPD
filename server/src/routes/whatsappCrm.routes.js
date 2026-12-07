import { Router } from 'express'
import { z } from 'zod'
import { authenticate } from '../middleware/authenticate.js'
import { authorize } from '../middleware/authorize.js'
import { validateBody, validateQuery } from '../middleware/validate.js'
import { createCampaignController, getCampaignController, listCampaignsController, updateCampaignController, deleteCampaignController, sendCampaignController, previewCampaignController, previewSegmentController } from '../controllers/whatsappCampaign.controller.js'
import { createCampaignSchema, updateCampaignSchema, sendCampaignSchema, previewSegmentSchema } from '../validators/whatsappCampaign.validators.js'
import { createAutomationRuleController, getAutomationRuleController, listAutomationRulesController, updateAutomationRuleController, deleteAutomationRuleController, runAutomationRuleController, runAllAutomationsController } from '../controllers/whatsappAutomation.controller.js'
import { createAutomationRuleSchema, updateAutomationRuleSchema, runAutomationRuleSchema } from '../validators/whatsappAutomation.validators.js'

const router = Router()

// All routes require authentication and clinic context
router.use(authenticate)

// WhatsApp Campaigns
router.post('/campaigns', authorize('owner', 'admin', 'doctor'), validateBody(createCampaignSchema), createCampaignController)
router.get('/campaigns', authorize('owner', 'admin', 'doctor', 'receptionist'), listCampaignsController)
router.post('/campaigns/preview-segment', authorize('owner', 'admin', 'doctor'), validateBody(previewSegmentSchema), previewSegmentController)
router.get('/campaigns/:id', authorize('owner', 'admin', 'doctor', 'receptionist'), getCampaignController)
router.get('/campaigns/:id/preview', authorize('owner', 'admin', 'doctor', 'receptionist'), validateQuery(z.object({ limit: z.coerce.number().int().min(1).max(100).optional() })), previewCampaignController)
router.patch('/campaigns/:id', authorize('owner', 'admin', 'doctor'), validateBody(updateCampaignSchema), updateCampaignController)
router.delete('/campaigns/:id', authorize('owner', 'admin'), deleteCampaignController)
router.post('/campaigns/send', authorize('owner', 'admin', 'doctor'), validateBody(sendCampaignSchema), sendCampaignController)

// WhatsApp Automation Rules
router.post('/automation-rules', authorize('owner', 'admin'), validateBody(createAutomationRuleSchema), createAutomationRuleController)
router.get('/automation-rules', authorize('owner', 'admin', 'doctor'), listAutomationRulesController)
router.get('/automation-rules/:id', authorize('owner', 'admin', 'doctor'), getAutomationRuleController)
router.patch('/automation-rules/:id', authorize('owner', 'admin'), validateBody(updateAutomationRuleSchema), updateAutomationRuleController)
router.delete('/automation-rules/:id', authorize('owner', 'admin'), deleteAutomationRuleController)
router.post('/automation-rules/run', authorize('owner', 'admin'), validateBody(runAutomationRuleSchema), runAutomationRuleController)
router.post('/automation-rules/run-all', authorize('owner', 'admin'), runAllAutomationsController)

export default router