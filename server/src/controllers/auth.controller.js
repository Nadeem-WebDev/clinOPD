import * as authService from '../services/auth.service.js'
import * as signupVerification from '../services/signupVerification.service.js'
import * as passwordReset from '../services/passwordReset.service.js'
import { sendSuccess } from '../utils/ApiResponse.js'
import {
  signAuthToken,
  authCookieOptions,
  clearAuthCookieOptions,
  AUTH_COOKIE_NAME,
} from '../utils/jwt.js'
import { writeAuditLog } from '../utils/audit.js'

// A new clinic and owner exist: sign the owner in and record it.
async function finishRegistration(req, res, { clinic, user }, { emailVerified }) {
  const token = signAuthToken({
    userId: user._id,
    clinicId: clinic._id,
    role: user.role,
    sessionVersion: user.sessionVersion,
  })
  res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions())

  await writeAuditLog({
    clinicId: clinic._id,
    userId: user._id,
    action: 'CLINIC_REGISTERED',
    resourceType: 'Clinic',
    resourceId: clinic._id,
    metadata: {
      emailVerified,
      ...(clinic.legal?.termsVersion ? { termsVersion: clinic.legal.termsVersion } : {}),
    },
    ipAddress: req.ip,
  })

  return sendSuccess(res, {
    status: 201,
    message: 'Clinic and admin account created',
    data: { clinic, user },
  })
}

// When this server can send email, nothing is created yet: the details are
// held and a code is emailed (202). The clinic is created by
// completeSignupHandler once the code comes back. Otherwise the clinic is
// created straight away (201), as before email verification existed.
export async function registerClinicHandler(req, res, next) {
  try {
    const payload = { ...req.body, termsAcceptedIp: req.ip }
    if (signupVerification.verificationRequired()) {
      const pending = await signupVerification.startSignup(payload)
      return sendSuccess(res, {
        status: 202,
        message: 'Check your email for a verification code',
        data: { verificationRequired: true, ...pending },
      })
    }
    const created = await authService.registerClinic(payload)
    return finishRegistration(req, res, created, { emailVerified: false })
  } catch (err) {
    return next(err)
  }
}

export async function completeSignupHandler(req, res, next) {
  try {
    const created = await signupVerification.completeSignup(req.body)
    return finishRegistration(req, res, created, { emailVerified: true })
  } catch (err) {
    return next(err)
  }
}

export async function resendSignupCodeHandler(req, res, next) {
  try {
    const result = await signupVerification.resendSignupCode(req.body.email)
    return sendSuccess(res, { message: 'A new code is on its way', data: result })
  } catch (err) {
    return next(err)
  }
}

export async function forgotPasswordHandler(req, res, next) {
  try {
    const result = await passwordReset.requestPasswordReset(req.body.email)
    return sendSuccess(res, {
      message: "If an account exists for that email, we've sent a 6-digit reset code.",
      data: result,
    })
  } catch (err) {
    return next(err)
  }
}

export async function resetPasswordHandler(req, res, next) {
  try {
    const user = await passwordReset.resetPassword(req.body)

    await writeAuditLog({
      clinicId: user.clinicId,
      userId: user._id,
      action: 'PASSWORD_RESET',
      resourceType: 'User',
      resourceId: user._id,
      ipAddress: req.ip,
    })

    // Clear any stale cookie on this browser too; all other devices are already
    // invalidated via the sessionVersion increment.
    res.clearCookie(AUTH_COOKIE_NAME, clearAuthCookieOptions())
    return sendSuccess(res, {
      message: 'Your password has been reset. You can sign in now.',
    })
  } catch (err) {
    return next(err)
  }
}

export async function loginHandler(req, res, next) {
  try {
    const user = await authService.login(req.body)

    const token = signAuthToken({
      userId: user._id,
      clinicId: user.clinicId,
      role: user.role,
      sessionVersion: user.sessionVersion,
    })
    res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions())

    await writeAuditLog({
      clinicId: user.clinicId,
      userId: user._id,
      action: 'LOGIN',
      resourceType: 'User',
      resourceId: user._id,
      ipAddress: req.ip,
    })

    return sendSuccess(res, { message: 'Logged in', data: { user } })
  } catch (err) {
    return next(err)
  }
}

export async function logoutHandler(req, res, next) {
  try {
    if (req.user) {
      await writeAuditLog({
        clinicId: req.user.clinicId,
        userId: req.user._id,
        action: 'LOGOUT',
        resourceType: 'User',
        resourceId: req.user._id,
        ipAddress: req.ip,
      })
    }
    res.clearCookie(AUTH_COOKIE_NAME, clearAuthCookieOptions())
    return sendSuccess(res, { message: 'Logged out' })
  } catch (err) {
    return next(err)
  }
}

// Old sessions stop working once the password changes (see
// authenticate), so this one gets a fresh token and stays signed in.
export async function changePasswordHandler(req, res, next) {
  try {
    const user = await authService.changePassword(req.user._id, req.body)

    const token = signAuthToken({
      userId: user._id,
      clinicId: user.clinicId,
      role: user.role,
      sessionVersion: user.sessionVersion,
    })
    res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions())

    await writeAuditLog({
      clinicId: user.clinicId,
      userId: user._id,
      action: 'PASSWORD_CHANGED',
      resourceType: 'User',
      resourceId: user._id,
      ipAddress: req.ip,
    })

    return sendSuccess(res, { message: 'Password changed' })
  } catch (err) {
    return next(err)
  }
}

export async function meHandler(req, res, next) {
  try {
    return sendSuccess(res, { data: { user: req.user } })
  } catch (err) {
    return next(err)
  }
}
