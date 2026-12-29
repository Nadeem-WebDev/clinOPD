import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import {
  Plus,
  Search,
  Send,
  Zap,
  Clock,
  MessageSquare,
  RefreshCw,
  Eye,
  Edit,
  Trash2,
  Play,
  Pause,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Gift,
  ExternalLink,
  Info,
  History,
  Settings as SettingsIcon,
  ChevronDown,
  Sparkles,
  Users,
} from 'lucide-react'
import Button from '../components/Button.jsx'
import Modal from '../components/Modal.jsx'
import Tabs from '../components/Tabs.jsx'
import Pagination from '../components/Pagination.jsx'
import LoadingState from '../components/LoadingState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useDebouncedValue } from '../hooks/useDebouncedValue.js'
import { formatRelativeTime } from '../utils/date.js'
import { getClinicSettings } from '../api/clinic.js'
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
  listWhatsappMessages,
} from '../api/whatsapp.js'

const SEGMENT_LABELS = {
  ALL_ACTIVE: 'All active patients',
  INACTIVE_30: 'Inactive 30+ days',
  INACTIVE_60: 'Inactive 60+ days',
  INACTIVE_90: 'Inactive 90+ days',
  INACTIVE_180: 'Inactive 180+ days',
  FOLLOWUP_DUE: 'Follow-up due',
  REFILL_DUE: 'Refill due',
  RECENT_VISIT: 'Recent visit',
}

const RULE_TYPE_LABELS = {
  INACTIVE_WINBACK_30: 'Inactive 30 days',
  INACTIVE_WINBACK_60: 'Inactive 60 days',
  INACTIVE_WINBACK_90: 'Inactive 90 days',
  INACTIVE_WINBACK_180: 'Inactive 180 days',
  FOLLOWUP_REMINDER: 'Follow-up reminder',
  POST_VISIT_REVIEW: 'Post-visit review',
  REFILL_REMINDER: 'Refill reminder',
  BIRTHDAY_WISH: 'Birthday wish',
}

const RULE_TYPE_ICONS = {
  INACTIVE_WINBACK_30: Clock,
  INACTIVE_WINBACK_60: Clock,
  INACTIVE_WINBACK_90: Clock,
  INACTIVE_WINBACK_180: Clock,
  FOLLOWUP_REMINDER: MessageSquare,
  POST_VISIT_REVIEW: ExternalLink,
  REFILL_REMINDER: RefreshCw,
  BIRTHDAY_WISH: Gift,
}

const STATUS_BADGE_CLASSES = {
  DRAFT: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  SENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  SENT: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  DELIVERED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  READ: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  PARTIAL: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
  QUEUED: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  FAILED: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  ACTIVE: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  PAUSED: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
}

const STATUS_LABELS = {
  DRAFT: 'Draft',
  SENDING: 'Sending',
  SENT: 'Sent',
  DELIVERED: 'Delivered',
  READ: 'Read',
  PARTIAL: 'Partial',
  QUEUED: 'Queued',
  FAILED: 'Failed',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
}

const RESOURCE_TYPE_LABELS = {
  WhatsappCampaign: 'Campaign',
  AutomationRule: 'Automation',
  Appointment: 'Appointment',
  Prescription: 'Prescription',
  Invoice: 'Receipt',
}

const RULE_DEFAULT_CONFIGS = {
  INACTIVE_WINBACK_30: { cooldownDays: 30 },
  INACTIVE_WINBACK_60: { cooldownDays: 30 },
  INACTIVE_WINBACK_90: { cooldownDays: 30 },
  INACTIVE_WINBACK_180: { cooldownDays: 30 },
  FOLLOWUP_REMINDER: { daysBefore: 2, includeOverdue: true },
  POST_VISIT_REVIEW: { daysAfter: 1 },
  REFILL_REMINDER: { daysSinceLastVisit: 30, conditions: [] },
  BIRTHDAY_WISH: {},
}

function StatusPill({ status }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        STATUS_BADGE_CLASSES[status] ?? STATUS_BADGE_CLASSES.DRAFT,
      )}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  )
}

function AlertBanner({ variant = 'error', title, message, onDismiss, action }) {
  const styles =
    variant === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
      : variant === 'warning'
        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
        : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'

  const Icon = variant === 'success' ? CheckCircle2 : AlertTriangle

  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={clsx('flex items-start gap-2.5 rounded-xl border p-3.5 text-sm', styles)}>
      <Icon size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {message && <p className={clsx(title && 'mt-0.5 text-xs opacity-90')}>{message}</p>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="rounded-lg p-1 opacity-70 transition hover:opacity-100"
        >
          <XCircle size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function formatApiError(err, fallback = 'Something went wrong. Please try again.') {
  const status = err?.response?.status
  const serverMsg = err?.response?.data?.message
  if (serverMsg) return serverMsg
  if (status === 403) return 'WhatsApp is disabled for this clinic or not included in the current plan.'
  if (status === 500) return 'An internal error occurred. Please check server logs and try again.'
  return err?.message || fallback
}

function formatSegmentDetail(segment) {
  if (!segment) return ''
  const parts = []
  if (segment.type === 'FOLLOWUP_DUE') {
    parts.push(`next ${segment.followUpDaysAhead ?? 7}d`)
  } else if (segment.type === 'REFILL_DUE') {
    parts.push(`${segment.days ?? 30}d+ ago`)
    if (segment.conditions?.length) parts.push(segment.conditions.join(', '))
  } else if (segment.type === 'RECENT_VISIT' && segment.days) {
    parts.push(`last ${segment.days}d`)
  }
  return parts.join(' · ')
}

function buildInitialVariables(vars) {
  const entries = Object.entries(vars || {})
  return entries.length > 0 ? entries.map(([k, v]) => ({ key: k, value: String(v ?? '') })) : [{ key: '1', value: '' }]
}

// ============================================================
// Template Variables Editor
// ============================================================

function TemplateVariablesEditor({ variables, onChange, availableTokens }) {
  const [rows, setRows] = useState(() => buildInitialVariables(variables))

  useEffect(() => {
    setRows(buildInitialVariables(variables))
  }, [variables])

  const commit = (nextRows) => {
    setRows(nextRows)
    const nextVars = {}
    for (const row of nextRows) {
      const k = row.key.trim()
      if (k) nextVars[k] = row.value
    }
    onChange(nextVars)
  }

  const handleRowChange = (index, field, value) => {
    const nextRows = rows.map((r, i) => (i === index ? { ...r, [field]: value } : r))
    commit(nextRows)
  }

  const addRow = () => {
    const maxKey = rows.reduce((max, r) => Math.max(max, parseInt(r.key, 10) || 0), 0)
    commit([...rows, { key: String(maxKey + 1), value: '' }])
  }

  const removeRow = (index) => {
    if (rows.length <= 1) {
      commit([{ key: '1', value: '' }])
      return
    }
    commit(rows.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-2.5">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            aria-label={`Variable position ${index + 1}`}
            className="form-input form-input-sm w-16 shrink-0 font-mono text-xs"
            value={row.key}
            onChange={(e) => handleRowChange(index, 'key', e.target.value)}
            placeholder="1"
          />
          <input
            aria-label={`Variable value ${index + 1}`}
            className="form-input form-input-sm min-w-0 flex-1 font-mono text-xs"
            value={row.value}
            onChange={(e) => handleRowChange(index, 'value', e.target.value)}
            placeholder="{{patientName}}"
          />
          <button
            type="button"
            onClick={() => removeRow(index)}
            aria-label={`Remove variable ${index + 1}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          >
            <XCircle size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="secondary" onClick={addRow} className="px-3 py-1.5 text-xs">
          <Plus size={14} aria-hidden="true" />
          Add variable
        </Button>
      </div>
      <p className="form-hint">Available tokens: {availableTokens}</p>
    </div>
  )
}

// ============================================================
// Campaigns Tab
// ============================================================

function CampaignsTab({ clinic, onViewLogs }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const canManageCampaign = ['owner', 'admin', 'doctor'].includes(user?.role)
  const canDeleteCampaign = ['owner', 'admin'].includes(user?.role)

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const [showCreate, setShowCreate] = useState(false)
  const [editingCampaign, setEditingCampaign] = useState(null)
  const [previewData, setPreviewData] = useState(null)
  const [campaignToDelete, setCampaignToDelete] = useState(null)
  const [campaignToSend, setCampaignToSend] = useState(null)
  const [banner, setBanner] = useState(null)

  const { data: campaignsData, isLoading, isError, refetch } = useQuery({
    queryKey: ['whatsapp-campaigns', { search: debouncedSearch, status: statusFilter, page }],
    queryFn: () =>
      listCampaigns({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        page,
        limit: 20,
      }),
    placeholderData: (prev) => prev,
  })

  const createMutation = useMutation({
    mutationFn: (data) => createCampaign(data),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      setShowCreate(false)
      setBanner({
        variant: 'success',
        title: `Campaign "${res?.campaign?.name ?? 'Draft'}" created`,
        message: 'You can preview recipients or click Send when ready.',
      })
    },
    onError: (err) => setBanner({ variant: 'error', title: 'Could not create campaign', message: formatApiError(err) }),
  })

  const createAndSendMutation = useMutation({
    mutationFn: async (data) => {
      const created = await createCampaign(data)
      const id = created?.campaign?._id
      if (!id) throw new Error('Campaign was created but could not be sent')
      return sendCampaign(id)
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] })
      setShowCreate(false)
      const c = res?.campaign
      setBanner({
        variant: c?.status === 'FAILED' ? 'error' : 'success',
        title: `Campaign "${c?.name ?? ''}" finished (${STATUS_LABELS[c?.status] ?? c?.status})`,
        message: `${c?.sentCount ?? 0} sent, ${c?.queuedCount ?? 0} queued/wa.me, ${c?.failedCount ?? 0} failed out of ${c?.totalRecipients ?? 0} recipients.`,
        showLogsAction: true,
      })
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      setShowCreate(false)
      setBanner({ variant: 'error', title: 'Campaign saved, but failed to send', message: formatApiError(err) })
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => updateCampaign(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      setEditingCampaign(null)
      setBanner({ variant: 'success', title: 'Campaign updated' })
    },
    onError: (err) => setBanner({ variant: 'error', title: 'Could not update campaign', message: formatApiError(err) }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteCampaign(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      setCampaignToDelete(null)
      setBanner({ variant: 'success', title: 'Campaign deleted' })
    },
    onError: (err) => {
      setCampaignToDelete(null)
      setBanner({ variant: 'error', title: 'Failed to delete campaign', message: formatApiError(err) })
    },
  })

  const sendMutation = useMutation({
    mutationFn: (campaignId) => sendCampaign(campaignId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] })
      setCampaignToSend(null)
      const c = res?.campaign
      setBanner({
        variant: c?.status === 'FAILED' ? 'error' : 'success',
        title: `Campaign "${c?.name ?? ''}" finished (${STATUS_LABELS[c?.status] ?? c?.status})`,
        message: `${c?.sentCount ?? 0} sent, ${c?.queuedCount ?? 0} queued/wa.me, ${c?.failedCount ?? 0} failed out of ${c?.totalRecipients ?? 0} recipients.`,
        showLogsAction: true,
      })
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-campaigns'] })
      setCampaignToSend(null)
      setBanner({ variant: 'error', title: 'Failed to send campaign', message: formatApiError(err) })
    },
  })

  const previewMutation = useMutation({
    mutationFn: (id) => previewCampaign(id),
    onSuccess: (data) => setPreviewData(data),
    onError: (err) => setBanner({ variant: 'error', title: 'Could not load preview', message: formatApiError(err) }),
  })

  const campaigns = campaignsData?.items ?? []

  return (
    <div className="space-y-4">
      {banner && (
        <AlertBanner
          variant={banner.variant}
          title={banner.title}
          message={banner.message}
          onDismiss={() => setBanner(null)}
          action={
            banner.showLogsAction && (
              <Button variant="secondary" onClick={onViewLogs} className="px-3 py-1.5 text-xs">
                <History size={14} aria-hidden="true" />
                Open Message Log
              </Button>
            )
          }
        />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Campaigns</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Send targeted WhatsApp template broadcasts or generate click-to-chat links.
          </p>
        </div>
        {canManageCampaign && (
          <Button onClick={() => setShowCreate(true)} className="w-full shrink-0 sm:w-auto">
            <Plus size={16} aria-hidden="true" />
            New Campaign
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search campaigns"
            placeholder="Search campaigns…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="form-input form-input-sm pl-9"
          />
        </div>
        <select
          aria-label="Filter campaigns by status"
          className="form-input form-input-sm w-full sm:w-44"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SENDING">Sending</option>
          <option value="SENT">Sent</option>
          <option value="PARTIAL">Partial</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>

      {isLoading && <LoadingState label="Loading campaigns…" />}
      {isError && <ErrorState onRetry={refetch} />}
      {!isLoading && !isError && campaigns.length === 0 && (
        <EmptyState
          title="No campaigns yet"
          description={
            canManageCampaign
              ? 'Create a campaign to message a patient segment using an approved template or wa.me links.'
              : 'No WhatsApp campaigns have been created for this clinic yet.'
          }
          action={
            canManageCampaign && (
              <Button onClick={() => setShowCreate(true)}>
                <Plus size={16} aria-hidden="true" />
                New Campaign
              </Button>
            )
          }
        />
      )}

      {!isLoading && !isError && campaigns.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <table className="stack-table crm-data-table w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-950/60 dark:text-gray-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Campaign</th>
                <th className="px-4 py-2.5 font-medium">Segment</th>
                <th className="px-4 py-2.5 font-medium">Template</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Results</th>
                <th className="px-4 py-2.5 font-medium">Last Run</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {campaigns.map((campaign) => {
                const detail = formatSegmentDetail(campaign.segment)
                const canSend = canManageCampaign && (campaign.status === 'DRAFT' || campaign.status === 'FAILED')
                return (
                  <tr key={campaign._id} className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30">
                    <td data-cell="title" className="font-medium text-gray-900 dark:text-gray-100">
                      {campaign.name}
                    </td>
                    <td data-label="Segment">
                      <span className="inline-flex items-center whitespace-nowrap rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
                        {SEGMENT_LABELS[campaign.segment?.type] ?? campaign.segment?.type}
                      </span>
                      {detail && <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">{detail}</span>}
                    </td>
                    <td data-label="Template">
                      <span className="font-mono text-xs text-gray-800 dark:text-gray-200">{campaign.templateName}</span>
                      <span className="ml-1.5 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium uppercase text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                        {campaign.languageCode}
                      </span>
                    </td>
                    <td data-cell="badge">
                      <StatusPill status={campaign.status} />
                    </td>
                    <td data-label="Results" className="text-xs text-gray-600 dark:text-gray-300">
                      {campaign.status === 'DRAFT' ? (
                        <span>~{campaign.totalRecipients ?? 0} recipients</span>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="font-medium text-gray-900 dark:text-gray-100">
                            {campaign.sentCount ?? 0} sent
                          </span>{' '}
                          / {campaign.totalRecipients ?? 0}
                          {(campaign.queuedCount > 0 || campaign.failedCount > 0) && (
                            <span className="block text-[11px] text-gray-500 dark:text-gray-400">
                              {campaign.queuedCount > 0 ? `${campaign.queuedCount} queued` : ''}
                              {campaign.queuedCount > 0 && campaign.failedCount > 0 ? ' · ' : ''}
                              {campaign.failedCount > 0 ? `${campaign.failedCount} failed` : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td data-label="Last run" className="text-xs text-gray-500 dark:text-gray-400">
                      {campaign.sentAt ? formatRelativeTime(campaign.sentAt) : 'Not sent'}
                    </td>
                    <td data-cell="actions" className="text-right">
                      <div className="flex flex-wrap items-center gap-1.5 lg:flex-nowrap lg:justify-end">
                        <Button
                          variant="secondary"
                          onClick={() => previewMutation.mutate(campaign._id)}
                          disabled={previewMutation.isPending}
                          className="px-2.5 py-1.5 text-xs"
                          aria-label={`Preview ${campaign.name}`}
                        >
                          <Eye size={14} aria-hidden="true" />
                          Preview
                        </Button>
                        {canSend && (
                          <Button
                            variant="primary"
                            onClick={() => setCampaignToSend(campaign)}
                            disabled={sendMutation.isPending}
                            className="px-2.5 py-1.5 text-xs"
                          >
                            <Send size={14} aria-hidden="true" />
                            {campaign.status === 'FAILED' ? 'Retry' : 'Send'}
                          </Button>
                        )}
                        {campaign.status !== 'SENDING' && canManageCampaign && (
                          <Button
                            variant="ghost"
                            onClick={() => setEditingCampaign(campaign)}
                            aria-label={`Edit ${campaign.name}`}
                            className="px-2.5 py-1.5 text-xs"
                          >
                            <Edit size={14} aria-hidden="true" />
                            <span className="lg:sr-only">Edit</span>
                          </Button>
                        )}
                        {campaign.status !== 'SENDING' && canDeleteCampaign && (
                          <Button
                            variant="ghost"
                            onClick={() => setCampaignToDelete(campaign)}
                            aria-label={`Delete ${campaign.name}`}
                            className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span className="lg:sr-only">Delete</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="px-4">
            <Pagination
              page={campaignsData.page}
              pages={campaignsData.totalPages}
              total={campaignsData.total}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      <CampaignFormModal
        isOpen={showCreate || !!editingCampaign}
        onClose={() => {
          setShowCreate(false)
          setEditingCampaign(null)
        }}
        initialData={editingCampaign}
        clinic={clinic}
        onSubmit={(data, { sendNow = false } = {}) => {
          if (editingCampaign) {
            updateMutation.mutate({ id: editingCampaign._id, data })
          } else if (sendNow) {
            createAndSendMutation.mutate(data)
          } else {
            createMutation.mutate(data)
          }
        }}
        isLoading={createMutation.isPending || createAndSendMutation.isPending || updateMutation.isPending}
      />

      {previewData && <PreviewModal data={previewData} onClose={() => setPreviewData(null)} />}

      <Modal open={!!campaignToDelete} onClose={() => setCampaignToDelete(null)} title="Delete campaign">
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Delete campaign <strong className="text-gray-900 dark:text-gray-100">&ldquo;{campaignToDelete?.name}&rdquo;</strong>? Historical delivery logs are kept, but this campaign entry cannot be recovered.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCampaignToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(campaignToDelete._id)}
            >
              Delete campaign
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!campaignToSend} onClose={() => setCampaignToSend(null)} title={campaignToSend?.status === 'FAILED' ? 'Retry campaign' : 'Send campaign'}>
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-sm dark:border-gray-800 dark:bg-gray-950/50">
            <p className="font-semibold text-gray-900 dark:text-gray-100">{campaignToSend?.name}</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Segment: {SEGMENT_LABELS[campaignToSend?.segment?.type] ?? campaignToSend?.segment?.type} · Template:{' '}
              <span className="font-mono">{campaignToSend?.templateName}</span>
            </p>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            This will message matching opt-in patients (estimated <strong>{campaignToSend?.totalRecipients ?? 0}</strong> at draft time; live segment is evaluated on send).
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCampaignToSend(null)}>
              Cancel
            </Button>
            <Button
              loading={sendMutation.isPending}
              onClick={() => sendMutation.mutate(campaignToSend._id)}
            >
              <Send size={15} aria-hidden="true" />
              {campaignToSend?.status === 'FAILED' ? 'Retry now' : 'Send now'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

// ============================================================
// Automation Rules Tab
// ============================================================

function AutomationRulesTab({ clinic, onViewLogs }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const canManageAutomation = ['owner', 'admin'].includes(user?.role)

  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [showCreate, setShowCreate] = useState(false)
  const [editingRule, setEditingRule] = useState(null)
  const [ruleToDelete, setRuleToDelete] = useState(null)
  const [ruleToRun, setRuleToRun] = useState(null)
  const [runAllConfirmOpen, setRunAllConfirmOpen] = useState(false)
  const [banner, setBanner] = useState(null)

  const { data: rulesData, isLoading, isError, refetch } = useQuery({
    queryKey: ['whatsapp-automation-rules', { status: statusFilter, page }],
    queryFn: () =>
      listAutomationRules({
        status: statusFilter || undefined,
        page,
        limit: 20,
      }),
    placeholderData: (prev) => prev,
  })

  const createMutation = useMutation({
    mutationFn: (data) => createAutomationRule(data),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] })
      setShowCreate(false)
      setBanner({
        variant: 'success',
        title: `Rule "${res?.rule?.name ?? ''}" created`,
        message: 'Activate the rule so it runs daily or trigger it manually.',
      })
    },
    onError: (err) => setBanner({ variant: 'error', title: 'Could not create rule', message: formatApiError(err) }),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => updateAutomationRule(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] })
      setEditingRule(null)
      setBanner({ variant: 'success', title: 'Automation rule updated' })
    },
    onError: (err) => setBanner({ variant: 'error', title: 'Could not update rule', message: formatApiError(err) }),
  })

  const runMutation = useMutation({
    mutationFn: (ruleId) => runAutomationRule(ruleId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] })
      queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] })
      setRuleToRun(null)
      setBanner({
        variant: 'success',
        title: `Rule "${res?.ruleName ?? ''}" ran`,
        message: `${res?.sent ?? 0} sent/queued, ${res?.failed ?? 0} failed (${res?.total ?? 0} eligible).`,
        showLogsAction: true,
      })
    },
    onError: (err) => {
      setRuleToRun(null)
      setBanner({ variant: 'error', title: 'Failed to run rule', message: formatApiError(err) })
    },
  })

  const runAllMutation = useMutation({
    mutationFn: () => runAllAutomationRules(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] })
      queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] })
      setRunAllConfirmOpen(false)
      const results = res?.results ?? []
      const sent = results.reduce((sum, r) => sum + (r.sent ?? 0), 0)
      const failed = results.reduce((sum, r) => sum + (r.failed ?? 0), 0)
      setBanner({
        variant: 'success',
        title: `Ran ${results.length} active rule${results.length === 1 ? '' : 's'}`,
        message: `${sent} sent/queued, ${failed} failed.`,
        showLogsAction: true,
      })
    },
    onError: (err) => {
      setRunAllConfirmOpen(false)
      setBanner({ variant: 'error', title: 'Failed to run automation rules', message: formatApiError(err) })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteAutomationRule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-automation-rules'] })
      setRuleToDelete(null)
      setBanner({ variant: 'success', title: 'Automation rule deleted' })
    },
    onError: (err) => {
      setRuleToDelete(null)
      setBanner({ variant: 'error', title: 'Failed to delete rule', message: formatApiError(err) })
    },
  })

  const rules = rulesData?.items ?? []

  return (
    <div className="space-y-4">
      {banner && (
        <AlertBanner
          variant={banner.variant}
          title={banner.title}
          message={banner.message}
          onDismiss={() => setBanner(null)}
          action={
            banner.showLogsAction && (
              <Button variant="secondary" onClick={onViewLogs} className="px-3 py-1.5 text-xs">
                <History size={14} aria-hidden="true" />
                Open Message Log
              </Button>
            )
          }
        />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Automation Rules</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Active rules run daily at 10:00 AM in your clinic&apos;s time zone, with per-patient cooldowns.
          </p>
        </div>
        {canManageAutomation && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => setRunAllConfirmOpen(true)}
              disabled={runAllMutation.isPending}
              className="flex-1 sm:flex-none"
            >
              <Play size={16} aria-hidden="true" />
              Run All Active
            </Button>
            <Button onClick={() => setShowCreate(true)} className="flex-1 sm:flex-none">
              <Plus size={16} aria-hidden="true" />
              New Rule
            </Button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <select
          aria-label="Filter rules by status"
          className="form-input form-input-sm w-full sm:w-44"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PAUSED">Paused</option>
          <option value="DRAFT">Draft</option>
        </select>
      </div>

      {isLoading && <LoadingState label="Loading automation rules…" />}
      {isError && <ErrorState onRetry={refetch} />}
      {!isLoading && !isError && rules.length === 0 && (
        <EmptyState
          title="No automation rules yet"
          description={
            canManageAutomation
              ? 'Set up rules for win-back messages, follow-up reminders, Google review requests, refills, or birthdays.'
              : 'No automation rules have been configured yet.'
          }
          action={
            canManageAutomation && (
              <Button onClick={() => setShowCreate(true)}>
                <Plus size={16} aria-hidden="true" />
                New Rule
              </Button>
            )
          }
        />
      )}

      {!isLoading && !isError && rules.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <table className="stack-table crm-data-table w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-950/60 dark:text-gray-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Rule</th>
                <th className="px-4 py-2.5 font-medium">Trigger</th>
                <th className="px-4 py-2.5 font-medium">Template</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Last Run</th>
                <th className="px-4 py-2.5 font-medium">Totals</th>
                {canManageAutomation && <th className="px-4 py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rules.map((rule) => {
                const Icon = RULE_TYPE_ICONS[rule.type] ?? Zap
                return (
                  <tr key={rule._id} className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30">
                    <td data-cell="title" className="font-medium text-gray-900 dark:text-gray-100">
                      {rule.name}
                    </td>
                    <td data-label="Trigger">
                      <span className="inline-flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                        <Icon size={14} className="shrink-0 text-gray-400" aria-hidden="true" />
                        {RULE_TYPE_LABELS[rule.type] ?? rule.type}
                      </span>
                    </td>
                    <td data-label="Template">
                      <span className="font-mono text-xs text-gray-800 dark:text-gray-200">{rule.templateName}</span>
                      <span className="ml-1.5 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium uppercase text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                        {rule.languageCode}
                      </span>
                    </td>
                    <td data-cell="badge">
                      <StatusPill status={rule.status} />
                    </td>
                    <td data-label="Last run" className="text-xs text-gray-500 dark:text-gray-400">
                      {rule.lastRunAt ? formatRelativeTime(rule.lastRunAt) : 'Never'}
                    </td>
                    <td data-label="Totals" className="text-xs text-gray-600 dark:text-gray-300">
                      <span className="font-medium text-green-700 dark:text-green-400">{rule.totalSent ?? 0} sent</span>
                      {rule.totalFailed > 0 && (
                        <span className="ml-1.5 text-red-600 dark:text-red-400">· {rule.totalFailed} failed</span>
                      )}
                    </td>
                    {canManageAutomation && (
                      <td data-cell="actions" className="text-right">
                        <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                          {rule.status === 'ACTIVE' ? (
                            <>
                              <Button
                                variant="secondary"
                                onClick={() => setRuleToRun(rule)}
                                disabled={runMutation.isPending}
                                className="px-2.5 py-1.5 text-xs"
                              >
                                <Play size={13} aria-hidden="true" />
                                Run
                              </Button>
                              <Button
                                variant="ghost"
                                onClick={() => updateMutation.mutate({ id: rule._id, data: { status: 'PAUSED' } })}
                                aria-label={`Pause ${rule.name}`}
                                className="px-2.5 py-1.5 text-xs"
                              >
                                <Pause size={14} aria-hidden="true" />
                                <span className="lg:sr-only">Pause</span>
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="secondary"
                              onClick={() => updateMutation.mutate({ id: rule._id, data: { status: 'ACTIVE' } })}
                              className="px-2.5 py-1.5 text-xs text-emerald-700 dark:text-emerald-400"
                            >
                              <Play size={13} aria-hidden="true" />
                              Activate
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            onClick={() => setEditingRule(rule)}
                            aria-label={`Edit ${rule.name}`}
                            className="px-2.5 py-1.5 text-xs"
                          >
                            <Edit size={14} aria-hidden="true" />
                            <span className="lg:sr-only">Edit</span>
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => setRuleToDelete(rule)}
                            aria-label={`Delete ${rule.name}`}
                            className="px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span className="lg:sr-only">Delete</span>
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="px-4">
            <Pagination page={rulesData.page} pages={rulesData.totalPages} total={rulesData.total} onPageChange={setPage} />
          </div>
        </div>
      )}

      <Modal open={runAllConfirmOpen} onClose={() => setRunAllConfirmOpen(false)} title="Run all active rules">
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Manually run every <strong>Active</strong> automation rule right now. Patient cooldowns still apply so nobody is messaged twice within a rule&apos;s window.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setRunAllConfirmOpen(false)}>
              Cancel
            </Button>
            <Button loading={runAllMutation.isPending} onClick={() => runAllMutation.mutate()}>
              <Play size={15} aria-hidden="true" />
              Run all active
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!ruleToRun} onClose={() => setRuleToRun(null)} title="Run automation rule">
        <div className="space-y-4">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{ruleToRun?.name}</p>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Evaluate eligible patients and send WhatsApp messages (or generate wa.me links if Meta credentials aren&apos;t set) immediately.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setRuleToRun(null)}>
              Cancel
            </Button>
            <Button loading={runMutation.isPending} onClick={() => runMutation.mutate(ruleToRun._id)}>
              <Play size={15} aria-hidden="true" />
              Run now
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!ruleToDelete} onClose={() => setRuleToDelete(null)} title="Delete automation rule">
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Delete rule <strong className="text-gray-900 dark:text-gray-100">&ldquo;{ruleToDelete?.name}&rdquo;</strong>? This cannot be undone.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setRuleToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleteMutation.isPending} onClick={() => deleteMutation.mutate(ruleToDelete._id)}>
              Delete rule
            </Button>
          </div>
        </div>
      </Modal>

      <AutomationRuleFormModal
        isOpen={showCreate || !!editingRule}
        onClose={() => {
          setShowCreate(false)
          setEditingRule(null)
        }}
        initialData={editingRule}
        clinic={clinic}
        onSubmit={(data) =>
          editingRule ? updateMutation.mutate({ id: editingRule._id, data }) : createMutation.mutate(data)
        }
        isLoading={createMutation.isPending || updateMutation.isPending}
      />
    </div>
  )
}

// ============================================================
// Message Log Tab
// ============================================================

function MessageLogTab() {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [status, setStatus] = useState('')
  const [resourceType, setResourceType] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['whatsapp-messages', { search: debouncedSearch, status, resourceType, page }],
    queryFn: () =>
      listWhatsappMessages({
        search: debouncedSearch.trim() || undefined,
        status: status || undefined,
        relatedResourceType: resourceType || undefined,
        page,
        limit: 25,
      }),
    placeholderData: (prev) => prev,
  })

  const messages = data?.items ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Message Log</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Delivery statuses from Meta and click-to-chat wa.me links generated when Cloud API credentials aren&apos;t set.
          </p>
        </div>
        <Button variant="secondary" onClick={() => refetch()} disabled={isFetching} className="w-full shrink-0 sm:w-auto">
          <RefreshCw size={15} className={clsx(isFetching && 'animate-spin')} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search message log"
            placeholder="Patient, phone, or template…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="form-input form-input-sm pl-9"
          />
        </div>
        <select
          aria-label="Filter messages by status"
          className="form-input form-input-sm w-full sm:w-40"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All statuses</option>
          <option value="QUEUED">Queued</option>
          <option value="SENT">Sent</option>
          <option value="DELIVERED">Delivered</option>
          <option value="READ">Read</option>
          <option value="FAILED">Failed</option>
        </select>
        <select
          aria-label="Filter messages by source"
          className="form-input form-input-sm w-full sm:w-44"
          value={resourceType}
          onChange={(e) => {
            setResourceType(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All sources</option>
          <option value="WhatsappCampaign">Campaign</option>
          <option value="AutomationRule">Automation rule</option>
          <option value="Appointment">Appointment</option>
          <option value="Prescription">Prescription</option>
          <option value="Invoice">Receipt</option>
        </select>
      </div>

      {isLoading && <LoadingState label="Loading WhatsApp messages…" />}
      {isError && <ErrorState onRetry={refetch} />}
      {!isLoading && !isError && messages.length === 0 && (
        <EmptyState
          title="No WhatsApp messages recorded"
          description="Send a campaign, run an automation rule, or trigger an appointment/prescription update to see logs here."
        />
      )}

      {!isLoading && !isError && messages.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <table className="stack-table crm-data-table w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-950/60 dark:text-gray-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Patient</th>
                <th className="px-4 py-2.5 font-medium">Phone</th>
                <th className="px-4 py-2.5 font-medium">Source & Template</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">When</th>
                <th className="px-4 py-2.5 font-medium">Details / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {messages.map((msg) => (
                <tr key={msg._id} className="hover:bg-gray-50/60 dark:hover:bg-gray-800/30">
                  <td data-cell="title" className="font-medium text-gray-900 dark:text-gray-100">
                    {msg.patient?.fullName ?? 'Patient'}
                    {msg.patient?.patientId && (
                      <span className="ml-1.5 text-xs font-normal text-gray-500 dark:text-gray-400">
                        {msg.patient.patientId}
                      </span>
                    )}
                  </td>
                  <td data-label="Phone" className="font-mono text-xs text-gray-700 dark:text-gray-300">
                    {msg.toPhone}
                  </td>
                  <td data-label="Source & template">
                    <span className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                      {RESOURCE_TYPE_LABELS[msg.relatedResourceType] ?? msg.relatedResourceType ?? 'Notification'}
                    </span>
                    <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{msg.templateName}</span>
                  </td>
                  <td data-cell="badge">
                    <StatusPill status={msg.status} />
                  </td>
                  <td data-label="When" className="text-xs text-gray-500 dark:text-gray-400">
                    {formatRelativeTime(msg.sentAt || msg.createdAt)}
                  </td>
                  <td data-cell="wide" className="text-xs">
                    {msg.waMeUrl ? (
                      <a
                        href={msg.waMeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                      >
                        <ExternalLink size={13} aria-hidden="true" />
                        Open WhatsApp
                      </a>
                    ) : msg.errorMessage ? (
                      <span className="text-gray-600 dark:text-gray-300">{msg.errorMessage}</span>
                    ) : msg.providerMessageId ? (
                      <span className="font-mono text-[11px] text-gray-500 dark:text-gray-400">
                        {msg.providerMessageId}
                      </span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4">
            <Pagination page={data.page} pages={data.totalPages} total={data.total} onPageChange={setPage} />
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
// Presets & Simple Editor Helpers
// ============================================================

const CAMPAIGN_PRESETS = [
  {
    id: 'winback_30',
    label: '30-Day Check-In',
    name: '30-Day Check-In',
    segment: { type: 'INACTIVE_30' },
    templateName: 'winback_30',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Hi {{patientName}}, it has been a while since your last visit to {{clinicName}}. Book a check-in anytime!',
  },
  {
    id: 'followup',
    label: 'Follow-up Reminder',
    name: 'Follow-up Reminder',
    segment: { type: 'FOLLOWUP_DUE', followUpDaysAhead: 7 },
    templateName: 'followup_reminder',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Hi {{patientName}}, your follow-up visit at {{clinicName}} is due soon. Call us to schedule your slot.',
  },
  {
    id: 'refill',
    label: 'Refill Reminder',
    name: 'Medicine Refill Reminder',
    segment: { type: 'REFILL_DUE', days: 30, conditions: [] },
    templateName: 'refill_reminder',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Hi {{patientName}}, your medicines from {{clinicName}} may be due for a refill. Reach out if you need a review.',
  },
  {
    id: 'announcement',
    label: 'Clinic Update',
    name: 'Clinic Update',
    segment: { type: 'ALL_ACTIVE' },
    templateName: 'clinic_announcement',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Hello {{patientName}}, an update from {{clinicName}}: we are open for appointments this week.',
  },
]

const RULE_PRESETS = [
  {
    id: 'winback',
    label: '30-Day Win-back',
    name: '30-Day Inactive Win-back',
    type: 'INACTIVE_WINBACK_30',
    status: 'ACTIVE',
    templateName: 'winback_30',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Hi {{patientName}}, we hope you are doing well! Visit {{clinicName}} for a check-in anytime.',
    config: { cooldownDays: 30 },
  },
  {
    id: 'followup',
    label: 'Follow-up Reminder',
    name: 'Follow-up Reminder',
    type: 'FOLLOWUP_REMINDER',
    status: 'ACTIVE',
    templateName: 'followup_reminder',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Hi {{patientName}}, gentle reminder that your follow-up at {{clinicName}} is coming up.',
    config: { daysBefore: 2, includeOverdue: true },
  },
  {
    id: 'review',
    label: 'Google Review',
    name: 'Post-Visit Google Review',
    type: 'POST_VISIT_REVIEW',
    status: 'ACTIVE',
    templateName: 'post_visit_review',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}', 3: '{{reviewLink}}' },
    fallbackMessage: 'Thank you for visiting {{clinicName}}, {{patientName}}! Share your feedback here: {{reviewLink}}',
    config: { daysAfter: 1 },
  },
  {
    id: 'refill',
    label: 'Refill Reminder',
    name: 'Monthly Refill Reminder',
    type: 'REFILL_REMINDER',
    status: 'ACTIVE',
    templateName: 'refill_reminder',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Hi {{patientName}}, it may be time to refill your prescription from {{clinicName}}.',
    config: { daysSinceLastVisit: 30, conditions: [] },
  },
  {
    id: 'birthday',
    label: 'Birthday Wish',
    name: 'Patient Birthday Wish',
    type: 'BIRTHDAY_WISH',
    status: 'ACTIVE',
    templateName: 'birthday_wish',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
    fallbackMessage: 'Happy Birthday, {{patientName}}! Wishing you good health from everyone at {{clinicName}}.',
    config: {},
  },
]

const CAMPAIGN_TOKENS = [
  { label: 'Patient name', token: '{{patientName}}' },
  { label: 'Clinic name', token: '{{clinicName}}' },
]

const RULE_TOKENS = [
  { label: 'Patient name', token: '{{patientName}}' },
  { label: 'Clinic name', token: '{{clinicName}}' },
  { label: 'Doctor', token: '{{doctorName}}' },
  { label: 'Review link', token: '{{reviewLink}}' },
]

function TokenChips({ tokens, onInsert }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Insert:</span>
      {tokens.map(({ label, token }) => (
        <button
          key={token}
          type="button"
          onClick={() => onInsert(token)}
          className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-blue-800 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
        >
          + {label}
        </button>
      ))}
    </div>
  )
}

function appendToken(currentText, token) {
  const base = String(currentText ?? '')
  if (!base.trim()) return token
  const needsSpace = !/\s$/.test(base)
  return `${base}${needsSpace ? ' ' : ''}${token}`
}

function renderMessagePreview(text, clinic) {
  return String(text ?? '')
    .replace(/\{\{patientName\}\}/g, 'Priya Sharma')
    .replace(/\{\{clinicName\}\}/g, clinic?.name || 'Your Clinic')
    .replace(/\{\{doctorName\}\}/g, 'Dr. Mehta')
    .replace(/\{\{reviewLink\}\}/g, clinic?.googleReviewLink || 'https://g.page/your-clinic/review')
    .replace(/\{\{clinicContact\}\}/g, clinic?.phone || clinic?.email || "the clinic's front desk")
    .replace(/\{\{date\}\}/g, 'Mon, 14 Dec')
    .replace(/\{\{time\}\}/g, '10:30 AM')
}

// ============================================================
// Campaign Form Modal
// ============================================================

const EMPTY_CAMPAIGN = {
  name: '',
  segment: { type: 'ALL_ACTIVE' },
  templateName: 'campaign_general',
  languageCode: 'en',
  templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
  fallbackMessage: '',
}

function CampaignFormModal({ isOpen, onClose, initialData, clinic, onSubmit, isLoading }) {
  const [formData, setFormData] = useState(EMPTY_CAMPAIGN)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showSample, setShowSample] = useState(false)
  const [activePreset, setActivePreset] = useState(null)

  const segmentPreviewMutation = useMutation({
    mutationFn: (segment) => previewSegment(segment, 10),
  })

  const normalizedSegment = (seg) => {
    const cleanSegment = { type: seg.type }
    if (seg.type === 'FOLLOWUP_DUE') {
      cleanSegment.followUpDaysAhead = Math.max(1, Math.min(90, parseInt(seg.followUpDaysAhead, 10) || 7))
    }
    if (seg.type === 'REFILL_DUE') {
      cleanSegment.days = Math.max(1, Math.min(365, parseInt(seg.days, 10) || 30))
      if (seg.conditions?.length) cleanSegment.conditions = seg.conditions
    }
    if (seg.type === 'RECENT_VISIT') {
      cleanSegment.days = Math.max(1, Math.min(365, parseInt(seg.days, 10) || 7))
    }
    return cleanSegment
  }

  useEffect(() => {
    if (!isOpen) return
    if (initialData) {
      const hasCustomTemplate =
        Boolean(initialData.templateName && initialData.templateName !== 'custom_message') && !initialData.fallbackMessage
      setFormData({
        name: initialData.name ?? '',
        segment: initialData.segment ? { ...initialData.segment } : { type: 'ALL_ACTIVE' },
        templateName: initialData.templateName ?? '',
        languageCode: initialData.languageCode ?? 'en',
        templateVariables: initialData.templateVariables ? { ...initialData.templateVariables } : {},
        fallbackMessage: initialData.fallbackMessage ?? '',
      })
      setShowAdvanced(hasCustomTemplate)
    } else {
      setFormData({
        ...EMPTY_CAMPAIGN,
        segment: { type: 'ALL_ACTIVE' },
        templateVariables: { ...EMPTY_CAMPAIGN.templateVariables },
      })
      setShowAdvanced(false)
    }
    setShowSample(false)
    setActivePreset(null)
  }, [isOpen, initialData])

  const debouncedSegment = useDebouncedValue(formData.segment, 250)

  useEffect(() => {
    if (!isOpen) return
    segmentPreviewMutation.mutate(normalizedSegment(debouncedSegment))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, debouncedSegment])

  const applyPreset = (preset) => {
    setActivePreset(preset.id)
    setFormData({
      name: preset.name,
      segment: { ...preset.segment },
      templateName: preset.templateName,
      languageCode: preset.languageCode,
      templateVariables: { ...preset.templateVariables },
      fallbackMessage: preset.fallbackMessage,
    })
  }

  const handleSegmentTypeChange = (type) => {
    const nextSegment = { type }
    if (type === 'FOLLOWUP_DUE') nextSegment.followUpDaysAhead = 7
    if (type === 'REFILL_DUE') {
      nextSegment.days = 30
      nextSegment.conditions = []
    }
    if (type === 'RECENT_VISIT') nextSegment.days = 7
    setFormData((prev) => ({ ...prev, segment: nextSegment }))
  }

  const buildPayload = () => ({
    ...formData,
    segment: normalizedSegment(formData.segment),
  })

  const canSave = Boolean(formData.name.trim() && (formData.fallbackMessage.trim() || formData.templateName.trim()))
  const estimatedCount = segmentPreviewMutation.data?.estimatedCount
  const samplePatients = segmentPreviewMutation.data?.samplePatients ?? []

  if (!isOpen) return null

  return (
    <Modal open={isOpen} onClose={onClose} title={initialData ? 'Edit Campaign' : 'New Campaign'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit(buildPayload(), { sendNow: false })
        }}
        className="space-y-4"
      >
        {!initialData && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <Sparkles size={13} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
              Quick-start presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CAMPAIGN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={clsx(
                    'rounded-full border px-3 py-1 text-xs font-medium transition',
                    activePreset === preset.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600',
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="camp-name" className="form-label">
            Campaign name *
          </label>
          <input
            id="camp-name"
            className="form-input"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g. Health Checkup Reminder"
            required
          />
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="camp-segment" className="form-label">
              Who should receive this? *
            </label>
            <select
              id="camp-segment"
              className="form-input"
              value={formData.segment.type}
              onChange={(e) => handleSegmentTypeChange(e.target.value)}
            >
              {Object.entries(SEGMENT_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {formData.segment.type === 'FOLLOWUP_DUE' && (
            <div>
              <label htmlFor="camp-followup-days" className="form-label">
                Follow-ups due within next (days)
              </label>
              <input
                id="camp-followup-days"
                type="number"
                min="1"
                max="90"
                className="form-input"
                value={formData.segment.followUpDaysAhead ?? 7}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    segment: {
                      ...formData.segment,
                      followUpDaysAhead: e.target.value === '' ? '' : parseInt(e.target.value, 10),
                    },
                  })
                }
              />
              <p className="form-hint">Includes overdue follow-ups as well as upcoming ones in this window.</p>
            </div>
          )}

          {formData.segment.type === 'REFILL_DUE' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="camp-refill-days" className="form-label">
                  Days since consultation
                </label>
                <input
                  id="camp-refill-days"
                  type="number"
                  min="1"
                  max="365"
                  className="form-input"
                  value={formData.segment.days ?? 30}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      segment: { ...formData.segment, days: e.target.value === '' ? '' : parseInt(e.target.value, 10) },
                    })
                  }
                />
              </div>
              <div>
                <label htmlFor="camp-refill-cond" className="form-label">
                  Conditions (optional)
                </label>
                <input
                  id="camp-refill-cond"
                  className="form-input"
                  value={(formData.segment.conditions || []).join(', ')}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      segment: {
                        ...formData.segment,
                        conditions: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  placeholder="diabetes, hypertension"
                />
              </div>
            </div>
          )}

          {formData.segment.type === 'RECENT_VISIT' && (
            <div>
              <label htmlFor="camp-recent-days" className="form-label">
                Visited within last (days)
              </label>
              <input
                id="camp-recent-days"
                type="number"
                min="1"
                max="365"
                className="form-input"
                value={formData.segment.days ?? 7}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    segment: { ...formData.segment, days: e.target.value === '' ? '' : parseInt(e.target.value, 10) },
                  })
                }
              />
            </div>
          )}

          <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 px-3 py-2 text-xs dark:border-gray-800 dark:bg-gray-950/40">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                <Users size={14} className="text-gray-400" aria-hidden="true" />
                {segmentPreviewMutation.isPending ? (
                  'Counting matching patients…'
                ) : typeof estimatedCount === 'number' ? (
                  <>
                    <strong className="text-gray-900 dark:text-gray-100">
                      {estimatedCount} matching {estimatedCount === 1 ? 'patient' : 'patients'}
                    </strong>
                  </>
                ) : (
                  'Audience count unavailable'
                )}
              </span>
              {samplePatients.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSample((v) => !v)}
                  className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  {showSample ? 'Hide sample' : 'View sample'}
                </button>
              )}
            </div>

            {showSample && samplePatients.length > 0 && (
              <ul className="mt-2 divide-y divide-gray-200/70 border-t border-gray-200/70 pt-1.5 dark:divide-gray-800 dark:border-gray-800">
                {samplePatients.map((p) => (
                  <li key={p.patientId} className="flex items-center justify-between gap-2 py-1">
                    <span className="truncate font-medium text-gray-800 dark:text-gray-200">{p.fullName}</span>
                    <span className="shrink-0 font-mono text-[11px] text-gray-500 dark:text-gray-400">{p.phone}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="camp-fallback" className="form-label">
            Message *
          </label>
          <textarea
            id="camp-fallback"
            rows={3}
            className="form-input text-sm"
            value={formData.fallbackMessage}
            onChange={(e) => setFormData({ ...formData, fallbackMessage: e.target.value })}
            placeholder="Hi {{patientName}}, it's time for your checkup at {{clinicName}}."
          />
          <TokenChips
            tokens={CAMPAIGN_TOKENS}
            onInsert={(token) =>
              setFormData((prev) => ({ ...prev, fallbackMessage: appendToken(prev.fallbackMessage, token) }))
            }
          />
          {formData.fallbackMessage.trim() && (
            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 text-xs text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Preview
              </span>
              {renderMessagePreview(formData.fallbackMessage, clinic)}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-gray-200/80 dark:border-gray-800">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800/50"
          >
            <span>
              Advanced: Meta Cloud API template{' '}
              {!showAdvanced && formData.templateName && (
                <span className="ml-1 whitespace-nowrap font-mono text-[11px] text-gray-500 dark:text-gray-400">
                  ({formData.templateName} · {formData.languageCode.toUpperCase()})
                </span>
              )}
            </span>
            <ChevronDown
              size={15}
              className={clsx('shrink-0 transition-transform', showAdvanced && 'rotate-180')}
              aria-hidden="true"
            />
          </button>

          {showAdvanced && (
            <div className="space-y-4 border-t border-gray-200/80 p-3.5 dark:border-gray-800">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="camp-template" className="form-label">
                    Meta template name
                  </label>
                  <input
                    id="camp-template"
                    className="form-input font-mono text-xs"
                    value={formData.templateName}
                    onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                    placeholder="e.g. seasonal_checkup"
                  />
                </div>
                <div>
                  <label htmlFor="camp-lang" className="form-label">
                    Language
                  </label>
                  <select
                    id="camp-lang"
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
                <h3 className="mb-1 text-xs font-semibold text-gray-900 dark:text-gray-100">
                  Template parameters (for Meta Cloud API)
                </h3>
                <TemplateVariablesEditor
                  variables={formData.templateVariables}
                  onChange={(vars) => setFormData({ ...formData, templateVariables: vars })}
                  availableTokens="{{patientName}}, {{clinicName}}, {{date}}, {{time}}, {{clinicContact}}"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          {initialData ? (
            <Button type="submit" loading={isLoading} disabled={!canSave}>
              Save changes
            </Button>
          ) : (
            <>
              <Button type="submit" variant="secondary" loading={isLoading} disabled={!canSave}>
                Save draft
              </Button>
              {clinic?.whatsappEnabled !== false && (
                <Button
                  type="button"
                  loading={isLoading}
                  disabled={!canSave || estimatedCount === 0}
                  onClick={() => onSubmit(buildPayload(), { sendNow: true })}
                >
                  <Send size={15} aria-hidden="true" />
                  Create &amp; Send
                </Button>
              )}
            </>
          )}
        </div>
      </form>
    </Modal>
  )
}

// ============================================================
// Automation Rule Form Modal
// ============================================================

const EMPTY_RULE = {
  name: '',
  type: 'INACTIVE_WINBACK_30',
  status: 'ACTIVE',
  templateName: 'winback_30',
  languageCode: 'en',
  templateVariables: { 1: '{{patientName}}', 2: '{{clinicName}}' },
  fallbackMessage: '',
  config: RULE_DEFAULT_CONFIGS.INACTIVE_WINBACK_30,
}

function AutomationRuleFormModal({ isOpen, onClose, initialData, clinic, onSubmit, isLoading }) {
  const [formData, setFormData] = useState(EMPTY_RULE)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [activePreset, setActivePreset] = useState(null)

  useEffect(() => {
    if (!isOpen) return
    if (initialData) {
      const hasCustomTemplate =
        Boolean(initialData.templateName && initialData.templateName !== 'custom_message') && !initialData.fallbackMessage
      setFormData({
        name: initialData.name ?? '',
        type: initialData.type ?? 'INACTIVE_WINBACK_30',
        status: initialData.status ?? 'DRAFT',
        templateName: initialData.templateName ?? '',
        languageCode: initialData.languageCode ?? 'en',
        templateVariables: initialData.templateVariables ? { ...initialData.templateVariables } : {},
        fallbackMessage: initialData.fallbackMessage ?? '',
        config: initialData.config ? { ...initialData.config } : { ...(RULE_DEFAULT_CONFIGS[initialData.type] || {}) },
      })
      setShowAdvanced(hasCustomTemplate)
    } else {
      setFormData({
        ...EMPTY_RULE,
        config: { ...RULE_DEFAULT_CONFIGS.INACTIVE_WINBACK_30 },
        templateVariables: { ...EMPTY_RULE.templateVariables },
      })
      setShowAdvanced(false)
    }
    setActivePreset(null)
  }, [isOpen, initialData])

  const applyPreset = (preset) => {
    setActivePreset(preset.id)
    setFormData({
      name: preset.name,
      type: preset.type,
      status: preset.status,
      templateName: preset.templateName,
      languageCode: preset.languageCode,
      templateVariables: { ...preset.templateVariables },
      fallbackMessage: preset.fallbackMessage,
      config: { ...preset.config },
    })
  }

  const handleTypeChange = (newType) => {
    setFormData((prev) => ({
      ...prev,
      type: newType,
      config: { ...(RULE_DEFAULT_CONFIGS[newType] || {}) },
    }))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const cleanConfig = { ...formData.config }
    if (formData.type === 'FOLLOWUP_REMINDER') {
      cleanConfig.daysBefore = Math.max(1, Math.min(90, parseInt(cleanConfig.daysBefore, 10) || 2))
    } else if (formData.type === 'POST_VISIT_REVIEW') {
      const parsed = parseInt(cleanConfig.daysAfter, 10)
      cleanConfig.daysAfter = Number.isNaN(parsed) ? 1 : Math.max(0, Math.min(30, parsed))
    } else if (formData.type === 'REFILL_REMINDER') {
      cleanConfig.daysSinceLastVisit = Math.max(1, Math.min(180, parseInt(cleanConfig.daysSinceLastVisit, 10) || 30))
    } else if (formData.type.startsWith('INACTIVE_WINBACK_')) {
      cleanConfig.cooldownDays = Math.max(1, Math.min(180, parseInt(cleanConfig.cooldownDays, 10) || 30))
    }
    onSubmit({ ...formData, config: cleanConfig })
  }

  const canSave = Boolean(formData.name.trim() && (formData.fallbackMessage.trim() || formData.templateName.trim()))

  if (!isOpen) return null

  return (
    <Modal open={isOpen} onClose={onClose} title={initialData ? 'Edit Automation Rule' : 'New Automation Rule'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {!initialData && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
              <Sparkles size={13} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
              Quick-start presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {RULE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={clsx(
                    'rounded-full border px-3 py-1 text-xs font-medium transition',
                    activePreset === preset.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600',
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="rule-name" className="form-label">
            Rule name *
          </label>
          <input
            id="rule-name"
            className="form-input"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g. 30-Day Win-Back"
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rule-type" className="form-label">
              When should this run? *
            </label>
            <select
              id="rule-type"
              className="form-input"
              value={formData.type}
              onChange={(e) => handleTypeChange(e.target.value)}
            >
              <option value="INACTIVE_WINBACK_30">Inactive 30 days</option>
              <option value="INACTIVE_WINBACK_60">Inactive 60 days</option>
              <option value="INACTIVE_WINBACK_90">Inactive 90 days</option>
              <option value="INACTIVE_WINBACK_180">Inactive 180 days</option>
              <option value="FOLLOWUP_REMINDER">Follow-up reminder</option>
              <option value="POST_VISIT_REVIEW">Post-visit Google review</option>
              <option value="REFILL_REMINDER">Medicine refill reminder</option>
              <option value="BIRTHDAY_WISH">Patient birthday</option>
            </select>
          </div>
          <div>
            <label htmlFor="rule-status" className="form-label">
              Status
            </label>
            <select
              id="rule-status"
              className="form-input"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            >
              <option value="ACTIVE">Active (daily 10 AM)</option>
              <option value="DRAFT">Draft (manual only)</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        </div>

        {/* Inline trigger timing / cooldown settings */}
        <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-gray-950/40">
          {formData.type === 'FOLLOWUP_REMINDER' && (
            <div className="space-y-2.5">
              <div>
                <label htmlFor="cfg-days-before" className="form-label">
                  Remind how many days before follow-up?
                </label>
                <input
                  id="cfg-days-before"
                  type="number"
                  min="1"
                  max="90"
                  className="form-input form-input-sm w-32"
                  value={formData.config.daysBefore ?? 2}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      config: {
                        ...formData.config,
                        daysBefore: e.target.value === '' ? '' : parseInt(e.target.value, 10),
                      },
                    })
                  }
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={formData.config.includeOverdue ?? true}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      config: { ...formData.config, includeOverdue: e.target.checked },
                    })
                  }
                  className="h-4 w-4 rounded"
                />
                Also include overdue follow-ups
              </label>
            </div>
          )}

          {formData.type === 'POST_VISIT_REVIEW' && (
            <div className="space-y-2.5">
              <div>
                <label htmlFor="cfg-days-after" className="form-label">
                  Send how many days after visit?
                </label>
                <input
                  id="cfg-days-after"
                  type="number"
                  min="0"
                  max="30"
                  className="form-input form-input-sm w-32"
                  value={formData.config.daysAfter ?? 1}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      config: {
                        ...formData.config,
                        daysAfter: e.target.value === '' ? '' : parseInt(e.target.value, 10),
                      },
                    })
                  }
                />
                <p className="form-hint">0 = same day, 1 = next day.</p>
              </div>
              {!clinic?.googleReviewLink && (
                <AlertBanner
                  variant="warning"
                  title="Google Review link is not set"
                  message="Add your Google Review URL in Clinic Settings so {{reviewLink}} fills in automatically."
                />
              )}
            </div>
          )}

          {formData.type === 'REFILL_REMINDER' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cfg-refill-days" className="form-label">
                  Days since consultation
                </label>
                <input
                  id="cfg-refill-days"
                  type="number"
                  min="1"
                  max="180"
                  className="form-input form-input-sm"
                  value={formData.config.daysSinceLastVisit ?? 30}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      config: {
                        ...formData.config,
                        daysSinceLastVisit: e.target.value === '' ? '' : parseInt(e.target.value, 10),
                      },
                    })
                  }
                />
              </div>
              <div>
                <label htmlFor="cfg-refill-cond" className="form-label">
                  Conditions (optional)
                </label>
                <input
                  id="cfg-refill-cond"
                  className="form-input form-input-sm"
                  value={(formData.config.conditions || []).join(', ')}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      config: {
                        ...formData.config,
                        conditions: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  placeholder="diabetes, hypertension"
                />
              </div>
            </div>
          )}

          {formData.type.startsWith('INACTIVE_WINBACK_') && (
            <div>
              <label htmlFor="cfg-cooldown" className="form-label">
                Wait at least (days) before messaging the same patient again
              </label>
              <input
                id="cfg-cooldown"
                type="number"
                min="1"
                max="180"
                className="form-input form-input-sm w-32"
                value={formData.config.cooldownDays ?? 30}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    config: {
                      ...formData.config,
                      cooldownDays: e.target.value === '' ? '' : parseInt(e.target.value, 10),
                    },
                  })
                }
              />
            </div>
          )}

          {formData.type === 'BIRTHDAY_WISH' && (
            <p className="text-xs text-gray-600 dark:text-gray-300">
              Sends once per year on the patient&apos;s birthday in your clinic&apos;s time zone.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="rule-fallback" className="form-label">
            Message *
          </label>
          <textarea
            id="rule-fallback"
            rows={3}
            className="form-input text-sm"
            value={formData.fallbackMessage}
            onChange={(e) => setFormData({ ...formData, fallbackMessage: e.target.value })}
            placeholder="Hi {{patientName}}, we hope you're doing well — {{clinicName}}"
          />
          <TokenChips
            tokens={RULE_TOKENS}
            onInsert={(token) =>
              setFormData((prev) => ({ ...prev, fallbackMessage: appendToken(prev.fallbackMessage, token) }))
            }
          />
          {formData.fallbackMessage.trim() && (
            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 text-xs text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Preview
              </span>
              {renderMessagePreview(formData.fallbackMessage, clinic)}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-gray-200/80 dark:border-gray-800">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800/50"
          >
            <span>
              Advanced: Meta Cloud API template{' '}
              {!showAdvanced && formData.templateName && (
                <span className="ml-1 whitespace-nowrap font-mono text-[11px] text-gray-500 dark:text-gray-400">
                  ({formData.templateName} · {formData.languageCode.toUpperCase()})
                </span>
              )}
            </span>
            <ChevronDown
              size={15}
              className={clsx('shrink-0 transition-transform', showAdvanced && 'rotate-180')}
              aria-hidden="true"
            />
          </button>

          {showAdvanced && (
            <div className="space-y-4 border-t border-gray-200/80 p-3.5 dark:border-gray-800">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="rule-template" className="form-label">
                    Meta template name
                  </label>
                  <input
                    id="rule-template"
                    className="form-input font-mono text-xs"
                    value={formData.templateName}
                    onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                    placeholder="e.g. winback_30"
                  />
                </div>
                <div>
                  <label htmlFor="rule-lang" className="form-label">
                    Language
                  </label>
                  <select
                    id="rule-lang"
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
                <h3 className="mb-1 text-xs font-semibold text-gray-900 dark:text-gray-100">
                  Template parameters (for Meta Cloud API)
                </h3>
                <TemplateVariablesEditor
                  variables={formData.templateVariables}
                  onChange={(vars) => setFormData({ ...formData, templateVariables: vars })}
                  availableTokens="{{patientName}}, {{clinicName}}, {{doctorName}}, {{date}}, {{time}}, {{reviewLink}}, {{clinicContact}}"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading} disabled={!canSave}>
            {initialData ? 'Save rule' : 'Create rule'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// ============================================================
// Campaign Preview Modal (supports both previewCampaign & previewSegment shapes)
// ============================================================

function PreviewModal({ data, onClose }) {
  const rows = data.preview ?? data.samplePatients ?? []
  const estimated = data.totalEstimated ?? data.estimatedCount ?? 0

  return (
    <Modal open onClose={onClose} title={data.campaign ? `Preview: ${data.campaign.name}` : 'Segment Preview'}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm dark:border-gray-800 dark:bg-gray-950/50">
          <span className="text-gray-600 dark:text-gray-300">Estimated recipients</span>
          <strong className="text-gray-900 dark:text-gray-100">{estimated}</strong>
        </div>

        {rows.length > 0 ? (
          <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
            {rows.map((p) => (
              <li key={p.patientId} className="space-y-1.5 px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                      {p.patientName ?? p.fullName}
                    </p>
                    <p className="font-mono text-gray-500 dark:text-gray-400">{p.phone}</p>
                  </div>
                  <span
                    className={clsx(
                      'shrink-0 rounded-full px-2 py-0.5 font-medium',
                      p.whatsappOptIn
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
                    )}
                  >
                    {p.whatsappOptIn ? 'Opted in' : 'Opted out'}
                  </span>
                </div>
                {p.variables?.length > 0 && (
                  <p className="rounded bg-gray-50 px-2 py-1 font-mono text-[11px] text-gray-600 dark:bg-gray-800/70 dark:text-gray-300">
                    Vars: {p.variables.join(' | ')}
                  </p>
                )}
                {p.waMeUrl && (
                  <div>
                    <a
                      href={p.waMeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      <ExternalLink size={12} aria-hidden="true" />
                      Test wa.me link
                    </a>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-center text-sm text-gray-500 dark:text-gray-400">
            {estimated === 0 ? 'No patients match this segment.' : 'No sample patients available to preview.'}
          </p>
        )}

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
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

  const { data: clinic } = useQuery({
    queryKey: ['clinic', 'settings'],
    queryFn: getClinicSettings,
    staleTime: 60 * 1000,
  })

  const tabs = [
    { key: 'campaigns', label: 'Campaigns' },
    ...(canViewAutomation ? [{ key: 'automation', label: 'Automation Rules' }] : []),
    { key: 'messages', label: 'Message Log' },
  ]

  return (
    <div className="w-full space-y-6">
      <div className="flex items-start justify-between gap-3 sm:items-center">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-gray-100">
            <MessageSquare size={22} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            WhatsApp CRM
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Targeted patient campaigns, automated retention rules, and delivery logs.
          </p>
        </div>
        {user?.role === 'owner' && (
          <Link
            to="/settings#notifications"
            aria-label="Notification settings"
            title="Notification settings"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:h-auto sm:w-auto sm:gap-2 sm:whitespace-nowrap sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-sm sm:font-medium dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-700 dark:hover:bg-gray-800 dark:hover:text-white"
          >
            <SettingsIcon size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Notification settings</span>
          </Link>
        )}
      </div>

      {clinic && !clinic.whatsappEnabled && (
        <AlertBanner
          variant="warning"
          title="WhatsApp is turned off for your clinic"
          message={
            user?.role === 'owner'
              ? 'You can draft campaigns and rules now, and enable WhatsApp in Settings before sending.'
              : 'Ask the clinic owner to enable WhatsApp in Settings before sending campaigns or running rules.'
          }
          action={
            user?.role === 'owner' && (
              <Link
                to="/settings#notifications"
                className="inline-flex items-center gap-1.5 text-xs font-semibold underline"
              >
                Go to Settings
                <ExternalLink size={12} aria-hidden="true" />
              </Link>
            )
          }
        />
      )}

      {clinic && clinic.whatsappEnabled && (
        <div className="flex items-start gap-2.5 rounded-xl border border-gray-200/80 bg-white px-3.5 py-2.5 text-xs text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
          <Info size={15} className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>
            Sends respect patient opt-out (<code>STOP</code> replies) and your clinic&apos;s plan. If Meta Cloud API credentials aren&apos;t set on the server, click-to-chat <code>wa.me</code> links appear in <strong>Message Log</strong>.
          </span>
        </div>
      )}

      <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} />

      {activeTab === 'campaigns' && <CampaignsTab clinic={clinic} onViewLogs={() => setActiveTab('messages')} />}
      {activeTab === 'automation' && canViewAutomation && (
        <AutomationRulesTab clinic={clinic} onViewLogs={() => setActiveTab('messages')} />
      )}
      {activeTab === 'messages' && <MessageLogTab />}
    </div>
  )
}
