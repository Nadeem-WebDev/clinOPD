import { Router } from 'express'
import {
  createStaffHandler,
  listStaffHandler,
  setStaffActiveHandler,
  setPracticingModeHandler,
  getMyDoctorProfileHandler,
  updateDoctorProfileHandler,
  uploadDoctorSignatureHandler,
  removeDoctorSignatureHandler,
  getDoctorSignatureHandler,
} from '../controllers/user.controller.js'
import { authenticate } from '../middleware/authenticate.js'
import { authorize } from '../middleware/authorize.js'
import { validateBody, validateQuery } from '../middleware/validate.js'
import {
  createStaffSchema,
  doctorProfileSchema,
  listStaffQuerySchema,
  practicingModeSchema,
} from '../validators/user.validators.js'
import { uploadSignatureImage } from '../middleware/upload.js'

const router = Router()

router.use(authenticate)

// Listing staff (e.g. to populate a "doctor" picker when booking an
// appointment) is available to any authenticated clinic member - a
// same-clinic staff directory isn't sensitive. Creating/disabling staff
// stays admin-only. Tenant scoping happens inside the controllers via
// req.clinicId either way.
router.get('/', validateQuery(listStaffQuerySchema), listStaffHandler)
router.post('/', authorize('owner', 'admin'), validateBody(createStaffSchema), createStaffHandler)

// Owner-only opt-in practicing mode + self-service doctor profile/signature routes
// (defined before /:id/* so "me" is never treated as a staff id).
router.patch('/me/practicing-mode', authorize('owner'), validateBody(practicingModeSchema), setPracticingModeHandler)
router.get('/me/doctor-profile', getMyDoctorProfileHandler)
router.patch('/me/doctor-profile', validateBody(doctorProfileSchema), updateDoctorProfileHandler)
router.get('/me/signature', getDoctorSignatureHandler)
router.put('/me/signature', uploadSignatureImage('signature'), uploadDoctorSignatureHandler)
router.delete('/me/signature', removeDoctorSignatureHandler)

router.patch('/:id/active', authorize('owner', 'admin'), setStaffActiveHandler)

// Doctor profile: the doctor themselves or an owner/admin (checked in
// user.service.js, since "self" depends on the id in the URL).
router.patch('/:id/doctor-profile', validateBody(doctorProfileSchema), updateDoctorProfileHandler)
router.get('/:id/signature', getDoctorSignatureHandler)
router.put('/:id/signature', uploadSignatureImage('signature'), uploadDoctorSignatureHandler)
router.delete('/:id/signature', removeDoctorSignatureHandler)

export default router
