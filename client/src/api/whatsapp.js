import apiClient from './client.js'

// Campaigns
export async function listCampaigns(params = {}) {
  const { data } = await apiClient.get('/whatsapp/crm/campaigns', { params })
  return data.data
}

export async function createCampaign(data) {
  const { data: res } = await apiClient.post('/whatsapp/crm/campaigns', data)
  return res.data
}

export async function updateCampaign(id, data) {
  const { data: res } = await apiClient.patch(`/whatsapp/crm/campaigns/${id}`, data)
  return res.data
}

export async function deleteCampaign(id) {
  await apiClient.delete(`/whatsapp/crm/campaigns/${id}`)
}

export async function sendCampaign(campaignId) {
  const { data } = await apiClient.post('/whatsapp/crm/campaigns/send', { campaignId })
  return data.data
}

export async function previewCampaign(campaignId) {
  const { data } = await apiClient.get(`/whatsapp/crm/campaigns/${campaignId}/preview`)
  return data.data
}

export async function previewSegment(segment, limit = 10) {
  const { data } = await apiClient.post('/whatsapp/crm/campaigns/preview-segment', { segment, limit })
  return data.data
}

// Automation Rules
export async function listAutomationRules(params = {}) {
  const { data } = await apiClient.get('/whatsapp/crm/automation-rules', { params })
  return data.data
}

export async function createAutomationRule(data) {
  const { data: res } = await apiClient.post('/whatsapp/crm/automation-rules', data)
  return res.data
}

export async function updateAutomationRule(id, data) {
  const { data: res } = await apiClient.patch(`/whatsapp/crm/automation-rules/${id}`, data)
  return res.data
}

export async function deleteAutomationRule(id) {
  await apiClient.delete(`/whatsapp/crm/automation-rules/${id}`)
}

export async function runAutomationRule(ruleId) {
  const { data } = await apiClient.post('/whatsapp/crm/automation-rules/run', { ruleId })
  return data.data
}

export async function runAllAutomationRules() {
  const { data } = await apiClient.post('/whatsapp/crm/automation-rules/run-all')
  return data.data
}

// Message Delivery Log
export async function listWhatsappMessages(params = {}) {
  const { data } = await apiClient.get('/whatsapp/crm/messages', { params })
  return data.data
}