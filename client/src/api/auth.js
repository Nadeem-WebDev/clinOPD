import apiClient from './client.js'

export async function registerClinic(payload) {
  const { data } = await apiClient.post('/auth/register-clinic', payload)
  return data.data.user
}

export async function login(payload) {
  const { data } = await apiClient.post('/auth/login', payload)
  return data.data.user
}

export async function logout() {
  await apiClient.post('/auth/logout')
}

export async function changePassword({ currentPassword, newPassword }) {
  await apiClient.post('/auth/change-password', { currentPassword, newPassword })
}

// Signup step 2, when the server emailed a code: creates the clinic and
// signs the owner in. Resolves with the new user.
export async function completeSignup({ email, code }) {
  const { data } = await apiClient.post('/auth/register-clinic/verify', { email, code })
  return data.data.user
}

// Emails a new signup code. Rejects with 429 (RESEND_TOO_SOON,
// details.retryAfterSeconds) within a minute of the last one.
export async function resendSignupCode(email) {
  const { data } = await apiClient.post('/auth/register-clinic/resend', { email })
  return data.data
}

export async function requestPasswordReset(email) {
  const { data } = await apiClient.post('/auth/forgot-password', { email })
  return data.data
}

export async function resetPassword({ email, code, newPassword }) {
  const { data } = await apiClient.post('/auth/reset-password', { email, code, newPassword })
  return data
}

export async function getCurrentUser() {
  const { data } = await apiClient.get('/auth/me')
  return data.data.user
}
