import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Plus, Search, Send, Zap, Clock, MessageSquare, RefreshCw, Eye, Edit, Trash2, Play, Pause, Loader2, AlertTriangle, CheckCircle, XCircle, HelpCircle } from 'lucide-react'
import Button from '../components/Button.jsx'
import Modal from '../components/Modal.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { formatRelativeTime } from '../utils/date.js'
import {
  listCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  sendCampaign,
  previewCampaign,
  previewSegment,
  listAutomationRules,
  createAutomationRule,
  updateAutomationRule,
  deleteAutomationRule,
  runAutomationRule,
  runAllAutomationRules,
} from '../api/whatsapp.js'

const WHATSAPP_CRM_ROUTE = '/whatsapp'

// ============================================================
// Campaigns Tab
// ============================================================

function CampaignsTab() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const canManageCampaign = ['owner', 'admin', 'doctor'].includes(user?.role)
  const canDeleteCampaign = ['owner', 'admin'].includes(user?.role)
  const [filters, setFilters] = useState({ status: '', search: '' })
  const [showCreate, setShowCreate] = useState(false)
  const [editingCampaign, setEditingCampaign] = useState(null)
  const [previewData, setPreviewData] = useState(null)
  const [sendError, setSendError] = useState(null)
  const [deleteError, setDeleteError] = useState(null)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [campaignToDelete, setCampaignToDelete] = useState(null)
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false)
  const [campaignToSend, setCampaignToSend] = useState(null)

  const { data: campaignsData, isLoading, isError } = useQuery({
    queryKey: ['whatsapp-campaigns', filters],
    queryFn: async () => {
      const params = new URLSearchParams()
      if (filters.status) params.set('status', filters.status)
      if (filters.search) params.set('search', filters.search)
      const res = await listCampaigns(Object.fromEntries(params))
      return res
    },
  })

  const createMutation = useMutation({
    mutationFn: (data) => createCampaign(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      setShowCreate(false)
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => updateCampaign(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      setEditingCampaign(null)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteCampaign(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] }),
    onError: (error) => {
      setDeleteError(error)
    },
  })

  const sendMutation = useMutation({
    mutationFn: (campaignId) => sendCampaign(campaignId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] }),
    onError: (error) => {
      setSendError(error)
    },
  })

  const previewMutation = useMutation({
    mutationFn: (id) => previewCampaign(id),
    onSuccess: (data) => {
      setPreviewData(data)
    },
  })

  const previewSegmentMutation = useMutation({
    mutationFn: (segment) => previewSegment(segment, 10),
    onSuccess: (data) => {
      setPreviewData(data)
    },
  })

  const statusColors = {
      DRAFT: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
      SENDING: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300',
      SENT: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
      FAILED: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
      PARTIAL: 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300',
    }

  const segmentTypeLabels = {
    ALL_ACTIVE: 'All Active Patients',
    INACTIVE_30: 'Inactive 30+ days',
    INACTIVE_60: 'Inactive 60+ days',
    INACTIVE_90: 'Inactive 90+ days',
    INACTIVE_180: 'Inactive 180+ days',
    FOLLOWUP_DUE: 'Follow-up Due',
    REFILL_DUE: 'Refill Due',
    RECENT_VISIT: 'Recent Visit',
  }

  const handlePreviewSegment = (segment) => {
    previewSegmentMutation.mutate(segment)
  }

  return (
    <div className="space-y-6">
      {/* Error display for send operations */}
            {sendError && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 dark:bg-red-900/20 dark:border-red-800">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-red-800 dark:text-red-200">Failed to send campaign</p>
                    <p className="text-sm text-red-700 dark:text-red-300">
                      {(() => {
                        const status = sendError.response?.status
                        const serverMsg = sendError.response?.data?.message
                        if (status === 403) return 'WhatsApp is not enabled for this clinic. Please contact the clinic administrator to enable WhatsApp messaging.'
                        if (status === 500) return 'An internal error occurred. Please check server logs or try again later.'
                        return serverMsg || sendError.message || 'Please check server logs and try again'
                      })()}
                    </p>
                  </div>
                  <button
                    onClick={() => setSendError(null)}
                    className="ml-auto text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Error display for delete operations */}
            {deleteError && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 dark:bg-red-900/20 dark:border-red-800">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-red-800 dark:text-red-200">Failed to delete campaign</p>
                    <p className="text-sm text-red-700 dark:text-red-300">
                      {deleteError.response?.data?.message || deleteError.message || 'Please try again'}
                    </p>
                  </div>
                  <button
                    onClick={() => setDeleteError(null)}
                    className="ml-auto text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {isError && (
              <div className="rounded-md bg-yellow-50 border border-yellow-200 p-3 dark:bg-yellow-900/20 dark:border-yellow-800">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">Failed to load campaigns</p>
                    <p className="text-sm text-yellow-700 dark:text-yellow-300">Please try refreshing the page.</p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">Campaigns</h2>
                <p className="text-sm text-muted-foreground">Create and manage bulk WhatsApp campaigns</p>
              </div>
              {canManageCampaign && <Button onClick={() => setShowCreate(true)} className="whitespace-nowrap">
                <Plus className="mr-2 h-4 w-4" />
                New Campaign
              </Button>}
            </div>

            <div className="rounded-xl border bg-white p-4 dark:bg-gray-900 dark:border-gray-700">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="search"
                    placeholder="Search campaigns..."
                    value={filters.search}
                    onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                    className="form-input pl-10"
                  />
                </div>
                <select
                  className="form-input w-full sm:w-48"
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                >
                  <option value="">All Statuses</option>
                  <option value="DRAFT">Draft</option>
                  <option value="SENDING">Sending</option>
                  <option value="SENT">Sent</option>
                  <option value="FAILED">Failed</option>
                  <option value="PARTIAL">Partial</option>
                </select>
              </div>
            </div>

      <div className="rounded-xl border bg-white dark:bg-gray-900 dark:border-gray-700">
        {isLoading ? (
          <div className="p-8 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
              <table className="stack-table crm-data-table w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-2 font-medium">Name</th>
                    <th className="px-4 py-2 font-medium">Segment</th>
                    <th className="px-4 py-2 font-medium">Template</th>
                    <th className="px-4 py-2 font-medium">Language</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Sent / Total</th>
                    <th className="px-4 py-2 font-medium">Last Run</th>
                    <th className="px-4 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {campaignsData?.items?.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-muted-foreground">
                        No campaigns found. Create your first campaign to get started.
                      </td>
                    </tr>
                  ) : (
                    campaignsData?.items?.map((campaign) => (
                      <tr key={campaign._id}>
                        <td className="font-medium">{campaign.name}</td>
                        <td>
                          <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800">
                            {segmentTypeLabels[campaign.segment?.type] ?? campaign.segment?.type}
                          </span>
                        </td>
                        <td className="font-mono text-sm">{campaign.templateName}</td>
                        <td className="uppercase">{campaign.languageCode}</td>
                        <td>
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[campaign.status] ?? 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'}`}>
                            {campaign.status}
                          </span>
                        </td>
                        <td>{campaign.sentCount ?? 0} / {campaign.totalRecipients ?? 0}</td>
                        <td className="text-sm text-muted-foreground">
                          {campaign.sentAt ? formatRelativeTime(campaign.sentAt) : 'Never'}
                        </td>
                        <td className="text-right">
                                                  <div className="flex items-center justify-end gap-2">
                                                    <Button variant="ghost" size="icon" onClick={() => previewMutation.mutate(campaign._id)} title="Preview Messages" className="text-blue-600 hover:text-blue-700">
                                                      <Eye className="h-4 w-4" />
                                                    </Button>
                                                    {campaign.status !== 'SENDING' && (
                                                      <>
                                                        {canManageCampaign && <Button variant="ghost" size="icon" onClick={() => setEditingCampaign(campaign)} title="Edit Campaign">
                                                          <Edit className="h-4 w-4" />
                                                        </Button>}
                                                        {canDeleteCampaign && <Button
                                                          variant="ghost"
                                                          size="icon"
                                                          onClick={() => { setCampaignToDelete(campaign); setDeleteConfirmOpen(true); }}
                                                          className="text-red-600 hover:text-red-700"
                                                          title="Delete Campaign"
                                                        >
                                                          <Trash2 className="h-4 w-4" />
                                                        </Button>}
                                                      </>
                                                    )}
                                                    {campaign.status === 'FAILED' && canManageCampaign && (
                                                                                                          <Button
                                                                                                            variant="ghost"
                                                                                                            size="icon"
                                                                                                            onClick={() => { setCampaignToSend(campaign); setSendConfirmOpen(true); }}
                                                                                                            disabled={sendMutation.isPending}
                                                                                                            title="Re-send Campaign"
                                                                                                          >
                                                                                                            <Send className="h-4 w-4" />
                                                                                                          </Button>
                                                                                                        )}
                                                  </div>
                                                </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {campaignsData && campaignsData.totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t">
                <p className="text-sm text-muted-foreground">
                  Page {campaignsData.page} of {campaignsData.totalPages} ({campaignsData.total} total)
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={campaignsData.page === 1} onClick={() => setFilters({ ...filters, page: campaignsData.page - 1 })}>
                    Previous
                  </Button>
                  <Button variant="outline" size="sm" disabled={campaignsData.page === campaignsData.totalPages} onClick={() => setFilters({ ...filters, page: campaignsData.page + 1 })}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create/Edit Campaign Modal */}
      <CampaignFormModal
        isOpen={showCreate || !!editingCampaign}
        onClose={() => { setShowCreate(false); setEditingCampaign(null); }}
        initialData={editingCampaign}
        onSubmit={editingCampaign ? (data) => updateMutation.mutate({ id: editingCampaign._id, data }) : (data) => createMutation.mutate(data)}
        isLoading={createMutation.isPending || updateMutation.isPending}
        onPreviewSegment={handlePreviewSegment}
      />

      {/* Preview Modal */}
      {previewData && (
        <PreviewModal
          data={previewData}
          onClose={() => setPreviewData(null)}
        />
      )}

      {/* Delete Confirm Modal */}
      <Modal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Delete Campaign"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete campaign <strong>&ldquo;{campaignToDelete?.name}&rdquo;</strong>?
            This action cannot be undone.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={() => {
                deleteMutation.mutate(campaignToDelete._id)
                setDeleteConfirmOpen(false)
                setCampaignToDelete(null)
              }}
            >
              Delete Campaign
            </Button>
          </div>
        </div>
      </Modal>

      {/* Send Confirm Modal */}
      <Modal
        open={sendConfirmOpen}
        onClose={() => setSendConfirmOpen(false)}
        title="Send Campaign"
      >
        <div className="space-y-4">
          <p className="text-sm">
            <strong>{campaignToSend?.name}</strong>
          </p>
          <p className="text-sm text-muted-foreground">
            This will send WhatsApp messages to {campaignToSend?.totalRecipients ?? 0} patients.
            {campaignToSend?.totalRecipients > 0 ? (
              <span className="text-green-600"> You have {campaignToSend.totalRecipients} recipients available.</span>
            ) : (
              <span className="text-yellow-600"> No recipients match the campaign segment.</span>
            )}
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setSendConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                sendMutation.mutate(campaignToSend._id)
                setSendConfirmOpen(false)
                setCampaignToSend(null)
              }}
              disabled={sendMutation.isPending || !campaignToSend?.totalRecipients}
            >
              Send Now
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

// ============================================================
// Automation Rules Tab - Updated with delete confirmation
// ============================================================

function AutomationRulesTab() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const canManageAutomation = ['owner', 'admin'].includes(user?.role)
  const [filters, setFilters] = useState({ status: '' })
  const [showCreate, setShowCreate] = useState(false)
  const [editingRule, setEditingRule] = useState(null)
  const [runError, setRunError] = useState(null)
  const [deleteError, setDeleteError] = useState(null)
  const [ruleToDelete, setRuleToDelete] = useState(null)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [runConfirmOpen, setRunConfirmOpen] = useState(false)
  const [runAllConfirmOpen, setRunAllConfirmOpen] = useState(false)
  const [ruleToRun, setRuleToRun] = useState(null)

  const { data: rulesData, isLoading, isError } = useQuery({
    queryKey: ['whatsapp-automation-rules', filters],
    queryFn: async () => {
      const params = new URLSearchParams()
      if (filters.status) params.set('status', filters.status)
      const res = await listAutomationRules(Object.fromEntries(params))
      return res
    },
  })

  const createMutation = useMutation({
    mutationFn: (data) => createAutomationRule(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] })
      setShowCreate(false)
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => updateAutomationRule(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] })
      setEditingRule(null)
    },
  })

  const runMutation = useMutation({
    mutationFn: (ruleId) => runAutomationRule(ruleId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] }),
    onError: (error) => {
      setRunError(error)
    },
  })

  const runAllMutation = useMutation({
    mutationFn: () => runAllAutomationRules(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] }),
    onError: (error) => {
      setRunError(error)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteAutomationRule(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] }),
    onError: (error) => {
      setDeleteError(error)
    },
  })

  const statusColors = {
    DRAFT: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
    ACTIVE: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
    PAUSED: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300',
  }

  const ruleTypeLabels = {
    INACTIVE_WINBACK_30: 'Inactive 30 days',
    INACTIVE_WINBACK_60: 'Inactive 60 days',
    INACTIVE_WINBACK_90: 'Inactive 90 days',
    INACTIVE_WINBACK_180: 'Inactive 180 days',
    FOLLOWUP_REMINDER: 'Follow-up Reminder',
    POST_VISIT_REVIEW: 'Post-Visit Review Request',
    REFILL_REMINDER: 'Refill Reminder',
    BIRTHDAY_WISH: 'Birthday Wish',
  }

  const ruleTypeIcons = {
    INACTIVE_WINBACK_30: Clock,
    INACTIVE_WINBACK_60: Clock,
    INACTIVE_WINBACK_90: Clock,
    INACTIVE_WINBACK_180: Clock,
    FOLLOWUP_REMINDER: MessageSquare,
    POST_VISIT_REVIEW: MessageSquare,
    REFILL_REMINDER: AlertTriangle,
    BIRTHDAY_WISH: HelpCircle,
  }

  return (
    <div className="space-y-6">
      {/* Error display for operations */}
      {runError && (
        <div className="rounded-md bg-red-50 border border-red-200 p-3 dark:bg-red-900/20 dark:border-red-800">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-red-800 dark:text-red-200">Failed to run automation rule</p>
              <p className="text-sm text-red-700 dark:text-red-300">
                {(() => {
                  const status = runError.response?.status
                  const serverMsg = runError.response?.data?.message
                  if (status === 403) return 'WhatsApp is not enabled for this clinic. Please contact the clinic administrator to enable WhatsApp messaging.'
                  if (status === 500) return 'An internal error occurred. Please check server logs or try again later.'
                  return serverMsg || runError.message || 'Please check server logs and try again'
                })()}
              </p>
            </div>
            <button
              onClick={() => setRunError(null)}
              className="ml-auto text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {deleteError && (
        <div className="rounded-md bg-red-50 border border-red-200 p-3 dark:bg-red-900/20 dark:border-red-800">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-red-800 dark:text-red-200">Failed to delete rule</p>
              <p className="text-sm text-red-700 dark:text-red-300">
                {deleteError.response?.data?.message || deleteError.message || 'Please check server logs and try again'}
              </p>
            </div>
            <button
              onClick={() => setDeleteError(null)}
              className="ml-auto text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {isError && (
        <div className="rounded-md bg-yellow-50 border border-yellow-200 p-3 dark:bg-yellow-900/20 dark:border-yellow-800">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">Failed to load automation rules</p>
              <p className="text-sm text-yellow-700 dark:text-yellow-300">Please try refreshing the page.</p>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">Automation Rules</h2>
                <p className="text-sm text-muted-foreground">Set up automated WhatsApp messages triggered by patient events</p>
              </div>
              <div className="flex gap-2">
                {canManageAutomation && <>
                <Button
                  variant="outline"
                  onClick={() => setRunAllConfirmOpen(true)}
                  disabled={runAllMutation.isPending}
                >
                  <Play className="mr-2 h-4 w-4" />
                  Run All Now
                </Button>
                <Button onClick={() => setShowCreate(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  New Rule
                </Button>
                </>}
              </div>
      </div>

      <div className="rounded-xl border bg-white p-4 dark:bg-gray-900 dark:border-gray-700">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <select
                  className="form-input w-full sm:w-48"
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                >
                  <option value="">All Statuses</option>
                  <option value="DRAFT">Draft</option>
                  <option value="ACTIVE">Active</option>
                  <option value="PAUSED">Paused</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border bg-white dark:bg-gray-900 dark:border-gray-700">
              {isLoading ? (
                <div className="p-8 text-center">
                  <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                  <table className="stack-table crm-data-table w-full text-left text-sm">
                    <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900 dark:text-gray-400">
                      <tr>
                        <th className="px-4 py-2 font-medium">Rule</th>
                        <th className="px-4 py-2 font-medium">Type</th>
                        <th className="px-4 py-2 font-medium">Template</th>
                        <th className="px-4 py-2 font-medium">Language</th>
                        <th className="px-4 py-2 font-medium">Status</th>
                        <th className="px-4 py-2 font-medium">Last Run</th>
                        <th className="px-4 py-2 font-medium">Recipients</th>
                        <th className="px-4 py-2 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {rulesData?.items?.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-8 text-muted-foreground">
                            No automation rules found. Create a rule to automate patient communication.
                          </td>
                        </tr>
                      ) : (
                        rulesData?.items?.map((rule) => (
                          <tr key={rule._id}>
                            <td className="font-medium">{rule.name}</td>
                            <td>
                              <div className="flex items-center gap-2">
                                {(ruleTypeIcons[rule.type] && React.createElement(ruleTypeIcons[rule.type], { className: "h-4 w-4 text-muted-foreground" })) || null}
                                <span>{ruleTypeLabels[rule.type] ?? rule.type}</span>
                              </div>
                            </td>
                            <td className="font-mono text-sm">{rule.templateName}</td>
                            <td className="uppercase">{rule.languageCode}</td>
                            <td>
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[rule.status] ?? 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'}`}>
                                {rule.status}
                              </span>
                            </td>
                            <td className="text-sm text-muted-foreground">
                              {rule.lastRunAt ? formatRelativeTime(rule.lastRunAt) : 'Never'}
                            </td>
                            <td className="text-sm">
                              <span className="font-medium text-green-600">{rule.totalSent ?? 0}</span> sent
                            </td>
                            <td className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                {canManageAutomation && (
                                  <>
                                    <Button variant="ghost" size="icon" onClick={() => setEditingRule(rule)} title="Edit Rule">
                                      <Edit className="h-4 w-4" />
                                    </Button>
                                    <Button variant="ghost" size="icon" onClick={() => { setRuleToDelete(rule); setDeleteConfirmOpen(true); }} className="text-red-600 hover:text-red-700" title="Delete Rule">
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </>
                                )}
                                {rule.status === 'ACTIVE' && canManageAutomation && (
                                  <div className="flex items-center gap-1">
                                    <Button variant="ghost" size="icon" onClick={() => updateMutation.mutate({ id: rule._id, data: { status: 'PAUSED' } })} title="Pause Rule">
                                      <Pause className="h-4 w-4" />
                                    </Button>
                                    <Button variant="ghost" size="icon" onClick={() => { setRuleToRun(rule); setRunConfirmOpen(true); }} disabled={runMutation.isPending} title="Run Rule">
                                      <RefreshCw className="h-4 w-4" />
                                    </Button>
                                  </div>
                                )}
                                {rule.status === 'PAUSED' && canManageAutomation && (
                                  <div className="flex items-center gap-1">
                                    <Button variant="ghost" size="icon" onClick={() => updateMutation.mutate({ id: rule._id, data: { status: 'ACTIVE' } })} title="Activate Rule">
                                      <Play className="h-4 w-4" />
                                    </Button>
                                    <Button variant="ghost" size="icon" onClick={() => { setRuleToRun(rule); setRunConfirmOpen(true); }} disabled={runMutation.isPending} title="Run Rule">
                                      <RefreshCw className="h-4 w-4" />
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Run All Confirmation Modal */}
            <Modal
              open={runAllConfirmOpen}
              onClose={() => setRunAllConfirmOpen(false)}
              title="Run All Automation Rules"
            >
              <div className="space-y-4">
                <p className="text-sm">
                  This will manually trigger all active automation rules to run immediately.
                </p>
                <p className="text-sm text-muted-foreground">
                  Are you sure you want to run all automation rules? This may send WhatsApp messages to patients.
                </p>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setRunAllConfirmOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      runAllMutation.mutate()
                      setRunAllConfirmOpen(false)
                    }}
                    disabled={runAllMutation.isPending}
                  >
                    Run All Rules
                  </Button>
                </div>
              </div>
            </Modal>

            {/* Run Rule Confirmation Modal */}
            <Modal
              open={runConfirmOpen}
              onClose={() => setRunConfirmOpen(false)}
              title="Run Automation Rule"
            >
              <div className="space-y-4">
                <p className="text-sm">
                  <strong>{ruleToRun?.name}</strong>
                </p>
                <p className="text-sm text-muted-foreground">
                  This will manually trigger this rule to run immediately and send WhatsApp messages to patients.
                </p>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setRunConfirmOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      runMutation.mutate(ruleToRun._id)
                      setRunConfirmOpen(false)
                      setRuleToRun(null)
                    }}
                    disabled={runMutation.isPending}
                  >
                    Run Rule
                  </Button>
                </div>
              </div>
            </Modal>

            {/* Delete Confirm Modal */}
            <Modal
              open={deleteConfirmOpen}
              onClose={() => setDeleteConfirmOpen(false)}
              title="Delete Automation Rule"
            >
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Are you sure you want to delete rule <strong>&ldquo;{ruleToDelete?.name}&rdquo;</strong>?
                  This action cannot be undone.
                </p>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    loading={deleteMutation.isPending}
                    onClick={() => {
                      deleteMutation.mutate(ruleToDelete._id)
                      setDeleteConfirmOpen(false)
                      setRuleToDelete(null)
                    }}
                  >
                    Delete Rule
                  </Button>
                </div>
              </div>
            </Modal>

            {/* Create/Edit Automation Rule Modal */}
            <AutomationRuleFormModal
              isOpen={showCreate || !!editingRule}
              onClose={() => { setShowCreate(false); setEditingRule(null); }}
              initialData={editingRule}
              onSubmit={editingRule ? (data) => updateMutation.mutate({ id: editingRule._id, data }) : (data) => createMutation.mutate(data)}
              isLoading={createMutation.isPending || updateMutation.isPending}
            />
    </div>
  )
}
// ============================================================
// Campaign Form Modal
// ============================================================

function CampaignFormModal({ isOpen, onClose, initialData, onSubmit, isLoading, onPreviewSegment }) {
  const [formData, setFormData] = useState({
    name: '',
    segment: { type: 'ALL_ACTIVE' },
    templateName: '',
    languageCode: 'en',
    templateVariables: {},
    fallbackMessage: '',
  })
  const [previewData, setPreviewData] = useState(null)
  const [activeTab, setActiveTab] = useState('details')

  // Reset form when opening/closing
  const prevIsOpen = React.useRef(isOpen)
  if (isOpen && !prevIsOpen.current) {
    if (initialData) {
      setFormData({
        name: initialData.name,
        segment: initialData.segment,
        templateName: initialData.templateName,
        languageCode: initialData.languageCode,
        templateVariables: initialData.templateVariables || {},
        fallbackMessage: initialData.fallbackMessage || '',
      })
    } else {
      setFormData({
        name: '',
        segment: { type: 'ALL_ACTIVE' },
        templateName: '',
        languageCode: 'en',
        templateVariables: {},
        fallbackMessage: '',
      })
    }
    setPreviewData(null)
    setActiveTab('details')
  }
  prevIsOpen.current = isOpen

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit(formData)
  }

  const handlePreviewSegment = () => {
    onPreviewSegment(formData.segment)
  }

  if (!isOpen) return null

  return (
    <Modal open={isOpen} onClose={onClose} title={initialData ? 'Edit Campaign' : 'New Campaign'}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex border-b mb-4">
          <button type="button" className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'details' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => setActiveTab('details')}>
            Details
          </button>
          <button type="button" className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'preview' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => setActiveTab('preview')}>
            Preview Recipients
          </button>
        </div>

        {activeTab === 'details' && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Campaign Name *</label>
              <input
                className="form-input"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g., Diwali Offer Campaign"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Segment *</label>
              <select
                className="form-input"
                value={formData.segment.type}
                onChange={(e) => setFormData({ ...formData, segment: { ...formData.segment, type: e.target.value } })}
              >
                <option value="ALL_ACTIVE">All Active Patients</option>
                <option value="INACTIVE_30">Inactive 30+ days</option>
                <option value="INACTIVE_60">Inactive 60+ days</option>
                <option value="INACTIVE_90">Inactive 90+ days</option>
                <option value="INACTIVE_180">Inactive 180+ days</option>
                <option value="FOLLOWUP_DUE">Follow-up Due</option>
                <option value="REFILL_DUE">Refill Due</option>
                <option value="RECENT_VISIT">Recent Visit</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Template Name *</label>
                <input
                  className="form-input"
                  value={formData.templateName}
                  onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                  placeholder="e.g., promotional_offer"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Language *</label>
                <select
                  className="form-input"
                  value={formData.languageCode}
                  onChange={(e) => setFormData({ ...formData, languageCode: e.target.value })}
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="mr">Marathi</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Fallback Message (for wa.me links)</label>
              <input
                className="form-input font-mono text-sm"
                value={formData.fallbackMessage}
                onChange={(e) => setFormData({ ...formData, fallbackMessage: e.target.value })}
                placeholder="Message to use when Meta Cloud API is not configured"
              />
              <p className="text-xs text-muted-foreground mt-1">Used when Meta Cloud API is not configured. Supports variables: {'{{patientName}}'}, {'{{clinicName}}'}</p>
            </div>

            <div className="pt-4 border-t">
              <h4 className="font-medium mb-2">Template Variables</h4>
              <p className="text-sm text-muted-foreground mb-2">Define variables for the WhatsApp template (header, body, button). Keys must match template parameter order (1, 2, 3...).</p>
              <TemplateVariablesEditor variables={formData.templateVariables} onChange={(vars) => setFormData({ ...formData, templateVariables: vars })} />
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="space-y-4">
            <Button variant="outline" onClick={handlePreviewSegment} disabled={isLoading} className="w-full sm:w-auto">
              Preview Segment Recipients
            </Button>
            {previewData && (
              <div>
                <p className="text-sm text-muted-foreground mb-2">Estimated recipients: <span className="font-medium">{previewData.estimatedCount}</span></p>
                {previewData.samplePatients?.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                    <table className="stack-table w-full text-left text-sm">
                      <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900 dark:text-gray-400">
                        <tr>
                          <th className="px-4 py-2 font-medium">Name</th>
                          <th className="px-4 py-2 font-medium">Phone</th>
                          <th className="px-4 py-2 font-medium">WhatsApp Opt-in</th>
                          <th className="px-4 py-2 font-medium">Language</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {previewData.samplePatients.map((p) => (
                          <tr key={p.patientId}>
                            <td className="px-4 py-2">{p.fullName}</td>
                            <td className="px-4 py-2">{p.phone}</td>
                            <td className="px-4 py-2">{p.whatsappOptIn ? 'Yes' : 'No'}</td>
                            <td className="px-4 py-2">{p.preferredLanguage}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4 border-t">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button type="submit" disabled={isLoading || !formData.name || !formData.templateName}>
            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {initialData ? 'Update Campaign' : 'Create Campaign'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ============================================================
// Automation Rule Form Modal
// ============================================================

function AutomationRuleFormModal({ isOpen, onClose, initialData, onSubmit, isLoading }) {
  const [formData, setFormData] = useState({
    name: '',
    type: 'INACTIVE_WINBACK_30',
    status: 'DRAFT',
    templateName: '',
    languageCode: 'en',
    templateVariables: {},
    fallbackMessage: '',
    config: {},
  })
  const [activeTab, setActiveTab] = useState('details')

  const ruleTypeConfigs = {
    INACTIVE_WINBACK_30: { cooldownDays: 30 },
    INACTIVE_WINBACK_60: { cooldownDays: 30 },
    INACTIVE_WINBACK_90: { cooldownDays: 30 },
    INACTIVE_WINBACK_180: { cooldownDays: 30 },
    FOLLOWUP_REMINDER: { daysBefore: 2, includeOverdue: true },
    POST_VISIT_REVIEW: { daysAfter: 1 },
    REFILL_REMINDER: { daysSinceLastVisit: 30, conditions: [] },
    BIRTHDAY_WISH: {},
  }

  // Reset form when opening/closing
  const prevIsOpen = React.useRef(isOpen)
  if (isOpen && !prevIsOpen.current) {
    if (initialData) {
      setFormData({
        name: initialData.name,
        type: initialData.type,
        status: initialData.status,
        templateName: initialData.templateName,
        languageCode: initialData.languageCode,
        templateVariables: initialData.templateVariables || {},
        fallbackMessage: initialData.fallbackMessage || '',
        config: initialData.config || ruleTypeConfigs[initialData.type] || {},
      })
    } else {
      setFormData({
        name: '',
        type: 'INACTIVE_WINBACK_30',
        status: 'DRAFT',
        templateName: '',
        languageCode: 'en',
        templateVariables: {},
        fallbackMessage: '',
        config: ruleTypeConfigs.INACTIVE_WINBACK_30,
      })
    }
    setActiveTab('details')
  }
  prevIsOpen.current = isOpen

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit(formData)
  }

  const handleTypeChange = (newType) => {
    setFormData({
      ...formData,
      type: newType,
      config: ruleTypeConfigs[newType] || {},
    })
  }

  const renderConfigFields = () => {
    switch (formData.type) {
      case 'FOLLOWUP_REMINDER':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Days Before Follow-up</label>
              <input
                type="number"
                min="1"
                max="90"
                className="form-input"
                value={formData.config.daysBefore ?? 2}
                onChange={(e) => setFormData({ ...formData, config: { ...formData.config, daysBefore: parseInt(e.target.value) || 2 } })}
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={formData.config.includeOverdue ?? true} onChange={(e) => setFormData({ ...formData, config: { ...formData.config, includeOverdue: e.target.checked } })} className="h-4 w-4" />
                <span className="text-sm">Include overdue follow-ups</span>
              </label>
            </div>
          </div>
        )
      case 'POST_VISIT_REVIEW':
        return (
          <div>
            <label className="block text-sm font-medium mb-1">Days After Visit</label>
            <input
              type="number"
              min="0"
              max="30"
              className="form-input"
              value={formData.config.daysAfter ?? 1}
              onChange={(e) => setFormData({ ...formData, config: { ...formData.config, daysAfter: parseInt(e.target.value) || 1 } })}
            />
            <p className="text-xs text-muted-foreground mt-1">0 = same day, 1 = next day, etc.</p>
          </div>
        )
      case 'REFILL_REMINDER':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Days Since Last Visit</label>
              <input
                type="number"
                min="1"
                max="180"
                className="form-input"
                value={formData.config.daysSinceLastVisit ?? 30}
                onChange={(e) => setFormData({ ...formData, config: { ...formData.config, daysSinceLastVisit: parseInt(e.target.value) || 30 } })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Medical Conditions (optional, comma-separated)</label>
              <input
                className="form-input"
                value={(formData.config.conditions || []).join(', ')}
                onChange={(e) => setFormData({ ...formData, config: { ...formData.config, conditions: e.target.value.split(',').map(s => s.trim()).filter(Boolean) } })}
                placeholder="diabetes, hypertension"
              />
            </div>
          </div>
        )
      case 'INACTIVE_WINBACK_30':
      case 'INACTIVE_WINBACK_60':
      case 'INACTIVE_WINBACK_90':
      case 'INACTIVE_WINBACK_180':
        return (
          <div>
            <label className="block text-sm font-medium mb-1">Cooldown Days</label>
            <input
              type="number"
              min="1"
              max="180"
              className="form-input"
              value={formData.config.cooldownDays ?? 30}
              onChange={(e) => setFormData({ ...formData, config: { ...formData.config, cooldownDays: parseInt(e.target.value) || 30 } })}
            />
            <p className="text-xs text-muted-foreground mt-1">Don&apos;t re-message the same patient within this many days</p>
          </div>
        )
      default:
        return <p className="text-sm text-muted-foreground">No additional configuration needed for this rule type.</p>
    }
  }

  if (!isOpen) return null

  return (
    <Modal open={isOpen} onClose={onClose} title={initialData ? 'Edit Automation Rule' : 'New Automation Rule'}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex border-b mb-4">
          <button type="button" className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'details' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => setActiveTab('details')}>
            Details
          </button>
          <button type="button" className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'config' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => setActiveTab('config')}>
            Configuration
          </button>
        </div>

        {activeTab === 'details' && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Rule Name *</label>
              <input
                className="form-input"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g., Win Back 30 Days Inactive"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Rule Type *</label>
              <select
                className="form-input"
                value={formData.type}
                onChange={(e) => handleTypeChange(e.target.value)}
              >
                <option value="INACTIVE_WINBACK_30">Inactive 30 days - Win back patients who haven&apos;t visited in 30 days</option>
                <option value="INACTIVE_WINBACK_60">Inactive 60 days - Win back patients who haven&apos;t visited in 60 days</option>
                <option value="INACTIVE_WINBACK_90">Inactive 90 days - Win back patients who haven&apos;t visited in 90 days</option>
                <option value="INACTIVE_WINBACK_180">Inactive 180 days - Win back patients who haven&apos;t visited in 180 days</option>
                <option value="FOLLOWUP_REMINDER">Follow-up Reminder - Remind patients of upcoming follow-up appointments</option>
                <option value="POST_VISIT_REVIEW">Post-Visit Review - Ask for Google review after visit</option>
                <option value="REFILL_REMINDER">Refill Reminder - Remind chronic patients to refill medications</option>
                <option value="BIRTHDAY_WISH">Birthday Wish - Send birthday greetings</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Template Name *</label>
                <input
                  className="form-input"
                  value={formData.templateName}
                  onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                  placeholder="e.g., winback_30_days"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Language *</label>
                <select
                  className="form-input"
                  value={formData.languageCode}
                  onChange={(e) => setFormData({ ...formData, languageCode: e.target.value })}
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="mr">Marathi</option>
                </select>
              </div>
            </div>

            {initialData && (
              <div>
                <label className="block text-sm font-medium mb-1">Status</label>
                <select
                  className="form-input"
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                >
                  <option value="DRAFT">Draft</option>
                  <option value="ACTIVE">Active</option>
                  <option value="PAUSED">Paused</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium mb-1">Fallback Message (for wa.me links)</label>
              <input
                className="form-input font-mono text-sm"
                value={formData.fallbackMessage}
                onChange={(e) => setFormData({ ...formData, fallbackMessage: e.target.value })}
                placeholder="Message to use when Meta Cloud API is not configured"
              />
              <p className="text-xs text-muted-foreground mt-1">Used when Meta Cloud API is not configured. Supports variables: {'{{patientName}}'}, {'{{clinicName}}'}, {'{{reviewLink}}'}, {'{{date}}'}, {'{{time}}'}, {'{{doctorName}}'}</p>
            </div>

            <div className="pt-4 border-t">
              <h4 className="font-medium mb-2">Template Variables</h4>
              <p className="text-sm text-muted-foreground mb-2">Define variables for the WhatsApp template (header, body, button). Keys must match template parameter order (1, 2, 3...).</p>
              <TemplateVariablesEditor variables={formData.templateVariables} onChange={(vars) => setFormData({ ...formData, templateVariables: vars })} />
            </div>
          </div>
        )}

        {activeTab === 'config' && (
          <div className="space-y-4 p-4 bg-muted/50 rounded-lg">
            <h4 className="font-medium mb-3">Rule Configuration</h4>
            {renderConfigFields()}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4 border-t">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button type="submit" disabled={isLoading || !formData.name || !formData.templateName}>
            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {initialData ? 'Update Rule' : 'Create Rule'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ============================================================
// Template Variables Editor Component
// ============================================================

function TemplateVariablesEditor({ variables, onChange }) {
  const [rows, setRows] = useState(() => {
    const entries = Object.entries(variables)
    return entries.length > 0 ? entries.map(([k, v]) => ({ key: k, value: v })) : [{ key: '1', value: '' }]
  })

  const handleRowChange = (index, field, value) => {
    const newRows = [...rows]
    newRows[index] = { ...newRows[index], [field]: value }
    setRows(newRows)
    const newVars = {}
    newRows.forEach((r) => {
      if (r.key) newVars[r.key] = r.value
    })
    onChange(newVars)
  }

  const addRow = () => {
    const nextKey = String(Math.max(...rows.map(r => parseInt(r.key) || 0)) + 1)
    setRows([...rows, { key: nextKey, value: '' }])
  }

  const removeRow = (index) => {
    if (rows.length <= 1) return
    const newRows = rows.filter((_, i) => i !== index)
    setRows(newRows)
    const newVars = {}
    newRows.forEach((r) => {
      if (r.key) newVars[r.key] = r.value
    })
    onChange(newVars)
  }

  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={index} className="flex gap-2">
          <input
            className="form-input w-20 font-mono text-sm"
            value={row.key}
            onChange={(e) => handleRowChange(index, 'key', e.target.value)}
            placeholder="Key (1, 2, 3...)"
          />
          <input
            className="form-input flex-1 font-mono text-sm"
            value={row.value}
            onChange={(e) => handleRowChange(index, 'value', e.target.value)}
            placeholder="Variable value (supports {{patientName}}, {{clinicName}}, etc.)"
          />
          <Button type="button" variant="ghost" size="icon" onClick={() => removeRow(index)} className="text-red-600 hover:text-red-700">
            <XCircle className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={addRow} className="w-full sm:w-auto">
        <Plus className="mr-2 h-4 w-4" />
        Add Variable
      </Button>
      <p className="text-xs text-muted-foreground">
        Available variables: {'{{patientName}}'}, {'{{clinicName}}'}, {'{{doctorName}}'}, {'{{date}}'}, {'{{time}}'}, {'{{reviewLink}}'}, {'{{clinicContact}}'}
      </p>
    </div>
  )
}

// ============================================================
// Preview Modal
// ============================================================

function PreviewModal({ data, onClose }) {
  return (
    <Modal open={true} onClose={onClose} title="Segment Preview">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-medium">Estimated Recipients: {data.estimatedCount}</h3>
        </div>
        {data.samplePatients?.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
            <table className="stack-table w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Phone</th>
                  <th className="px-4 py-2 font-medium">WhatsApp Opt-in</th>
                  <th className="px-4 py-2 font-medium">Language</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.samplePatients.map((p) => (
                  <tr key={p.patientId}>
                    <td className="px-4 py-2">{p.fullName}</td>
                    <td className="px-4 py-2">{p.phone}</td>
                    <td className="px-4 py-2">{p.whatsappOptIn ? <CheckCircle className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-red-600" />}</td>
                    <td className="px-4 py-2">{p.preferredLanguage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data.samplePatients?.length === 0 && data.estimatedCount > 0 && (
          <p className="text-sm text-muted-foreground">No sample patients to display (all patients in segment may not have phone/WhatsApp opt-in).</p>
        )}
        {data.estimatedCount === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">No patients match this segment.</p>
        )}
      </div>
    </Modal>
  )
}

// ============================================================
// Main WhatsApp CRM Page
// ============================================================

export default function WhatsAppCrmPage() {
  const [activeTab, setActiveTab] = useState('campaigns')
  const { user } = useAuth()
  const canViewAutomation = ['owner', 'admin', 'doctor'].includes(user?.role)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">WhatsApp CRM</h1>
        <p className="text-muted-foreground">Manage campaigns and automation rules for patient communication</p>
      </div>

      <div className="flex border-b">
        <button
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'campaigns' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
          onClick={() => setActiveTab('campaigns')}
        >
          <MessageSquare className="mr-2 h-4 w-4 inline" />
          Campaigns
        </button>
        {canViewAutomation && <button
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === 'automation' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
          onClick={() => setActiveTab('automation')}
        >
          <Zap className="mr-2 h-4 w-4 inline" />
          Automation Rules
        </button>}
      </div>

      {activeTab === 'campaigns' && <CampaignsTab />}
      {activeTab === 'automation' && canViewAutomation && <AutomationRulesTab />}
    </div>
  )
}

// ============================================================
// Route Configuration
// ============================================================

export function WhatsAppCrmRoutes() {
  return (
    <Routes>
      <Route path={WHATSAPP_CRM_ROUTE} element={<WhatsAppCrmPage />} />
      <Route path={`${WHATSAPP_CRM_ROUTE}/*`} element={<Navigate to={WHATSAPP_CRM_ROUTE} replace />} />
    </Routes>
  )
}