import { z } from 'zod'

export const registerClinicSchema = z.object({
  clinicName: z.string().trim().min(2, 'Clinic name is required'),
  adminName: z.string().trim().min(2, 'Admin name is required'),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  acceptedTerms: z
    .boolean()
    .optional()
    .refine((val) => val !== false, {
      message: 'Please accept the Terms & Conditions and Privacy Policy to continue',
    }),
  termsVersion: z.string().trim().max(32).optional(),
})

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current one',
  })

const signupEmail = z.string().trim().toLowerCase().email('Invalid email address')

// Step 2 of signup. Spaces in the code are tolerated (people copy
// "123 456"), then exactly six digits.
export const completeSignupSchema = z.object({
  email: signupEmail,
  code: z
    .string()
    .transform((v) => v.replace(/\s+/g, ''))
    .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from the email')),
})

export const resendSignupCodeSchema = z.object({ email: signupEmail })

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})
