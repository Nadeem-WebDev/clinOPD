import { Router } from 'express'
import {
  loginHandler,
  logoutHandler,
  meHandler,
  overviewHandler,
  getFeaturesHandler,
  updateFeaturesHandler,
  listClinicsHandler,
  getClinicHandler,
  suspendClinicHandler,
  unsuspendClinicHandler,
  resetStaffPasswordHandler,
  setClinicBillingHandler,
  setClinicFeaturesHandler,
} from '../controllers/platform.controller.js'
import { authenticatePlatform } from '../middleware/authenticatePlatform.js'
import { authRateLimiter } from '../middleware/rateLimiter.js'
import { validateBody } from '../middleware/validate.js'
import {
  platformLoginSchema,
  suspendClinicSchema,
  billingOverrideSchema,
  updatePlatformFeaturesSchema,
  updateClinicFeaturesSchema,
} from '../validators/platform.validators.js'

// clinOPD's own admin panel (/platform in the app). Its session is separate
// from every clinic's - see authenticatePlatform and utils/jwt.js.
const router = Router()

router.post('/auth/login', authRateLimiter, validateBody(platformLoginSchema), loginHandler)
router.post('/auth/logout', logoutHandler)

router.use(authenticatePlatform)

router.get('/auth/me', meHandler)
router.get('/overview', overviewHandler)
router.get('/features', getFeaturesHandler)
router.patch('/features', validateBody(updatePlatformFeaturesSchema), updateFeaturesHandler)
router.get('/clinics', listClinicsHandler)
router.get('/clinics/:id', getClinicHandler)
router.post('/clinics/:id/suspend', validateBody(suspendClinicSchema), suspendClinicHandler)
router.post('/clinics/:id/unsuspend', unsuspendClinicHandler)
router.post('/clinics/:id/staff/:userId/reset-password', resetStaffPasswordHandler)
router.patch('/clinics/:id/billing', validateBody(billingOverrideSchema), setClinicBillingHandler)
router.patch('/clinics/:id/features', validateBody(updateClinicFeaturesSchema), setClinicFeaturesHandler)

export default router
