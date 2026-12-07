import { asyncHandler } from '../utils/asyncHandler.js'
import { sendSuccess } from '../utils/ApiResponse.js'
import {
  createAutomationRule,
  getAutomationRule,
  listAutomationRules,
  updateAutomationRule,
  deleteAutomationRule,
  executeAutomationRule,
  runClinicAutomations,
} from '../services/whatsappAutomation.service.js'

export const createAutomationRuleController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const userId = req.user._id
    const rule = await createAutomationRule(clinicId, userId, req.body)
    return sendSuccess(res, { status: 201, data: { rule } })
  } catch (err) {
    return next(err)
  }
})

export const getAutomationRuleController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const rule = await getAutomationRule(clinicId, req.params.id)
    if (!rule) return res.status(404).json({ message: 'Automation rule not found' })
    return sendSuccess(res, { data: { rule } })
  } catch (err) {
    return next(err)
  }
})

export const listAutomationRulesController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const { status, page = 1, limit = 50 } = req.query
    const result = await listAutomationRules(clinicId, { status, page: Number(page), limit: Number(limit) })
    return sendSuccess(res, { data: result })
  } catch (err) {
    return next(err)
  }
})

export const updateAutomationRuleController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const rule = await updateAutomationRule(clinicId, req.params.id, req.body)
    if (!rule) return res.status(404).json({ message: 'Automation rule not found' })
    return sendSuccess(res, { data: { rule } })
  } catch (err) {
    return next(err)
  }
})

export const deleteAutomationRuleController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const deleted = await deleteAutomationRule(clinicId, req.params.id)
    if (!deleted) return res.status(404).json({ message: 'Automation rule not found' })
    return sendSuccess(res, { message: 'Automation rule deleted' })
  } catch (err) {
    return next(err)
  }
})

export const runAutomationRuleController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const rule = await getAutomationRule(clinicId, req.body.ruleId)
    if (!rule) return res.status(404).json({ message: 'Automation rule not found' })

    const result = await executeAutomationRule(rule._id)
    return sendSuccess(res, { data: { ruleId: rule._id, ruleName: rule.name, ...result } })
  } catch (err) {
    return next(err)
  }
})

export const runAllAutomationsController = asyncHandler(async (req, res, next) => {
  try {
    const clinicId = req.clinicId
    const results = await runClinicAutomations(clinicId)
    return sendSuccess(res, { data: { clinicId, results } })
  } catch (err) {
    return next(err)
  }
})