import { Router } from 'express'
import {
  registerClinicHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  changePasswordHandler,
  completeSignupHandler,
  resendSignupCodeHandler,
} from '../controllers/auth.controller.js'
import { validateBody } from '../middleware/validate.js'
import {
  registerClinicSchema,
  loginSchema,
  changePasswordSchema,
  completeSignupSchema,
  resendSignupCodeSchema,
} from '../validators/auth.validators.js'
import { authenticate } from '../middleware/authenticate.js'
import { authRateLimiter } from '../middleware/rateLimiter.js'

const router = Router()

router.post('/register-clinic', authRateLimiter, validateBody(registerClinicSchema), registerClinicHandler)
// Signup email verification (only when the server can send email): the
// emailed code creates the clinic; resend emails a new one. Rate-limited
// like login - one takes a guessable code, the other sends email.
router.post('/register-clinic/verify', authRateLimiter, validateBody(completeSignupSchema), completeSignupHandler)
router.post('/register-clinic/resend', authRateLimiter, validateBody(resendSignupCodeSchema), resendSignupCodeHandler)
router.post('/login', authRateLimiter, validateBody(loginSchema), loginHandler)
router.post('/logout', authenticate, logoutHandler)
router.get('/me', authenticate, meHandler)
// Rate-limited like login: it is a password check an attacker with a
// stolen session could otherwise brute-force.
router.post(
  '/change-password',
  authenticate,
  authRateLimiter,
  validateBody(changePasswordSchema),
  changePasswordHandler,
)

export default router
