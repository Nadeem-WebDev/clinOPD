import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import WhatsAppCrmPage from './WhatsAppCrm.jsx'
import * as whatsappApi from '../api/whatsapp.js'
import * as clinicApi from '../api/clinic.js'
import { useAuth } from '../context/AuthContext.jsx'
import { renderWithProviders } from '../test/test-utils.jsx'

vi.mock('../api/whatsapp.js')
vi.mock('../api/clinic.js')
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))

function campaignFixture(overrides = {}) {
  return {
    _id: 'camp1',
    name: 'Health Checkup',
    segment: { type: 'ALL_ACTIVE' },
    templateName: 'checkup_promo',
    languageCode: 'en',
    templateVariables: { 1: '{{patientName}}' },
    fallbackMessage: 'Hi {{patientName}}',
    status: 'DRAFT',
    totalRecipients: 4,
    sentCount: 0,
    failedCount: 0,
    queuedCount: 0,
    ...overrides,
  }
}

function ruleFixture(overrides = {}) {
  return {
    _id: 'rule1',
    name: '30-Day Winback',
    type: 'INACTIVE_WINBACK_30',
    status: 'DRAFT',
    templateName: 'winback_30',
    languageCode: 'en',
    templateVariables: {},
    config: { cooldownDays: 30 },
    totalSent: 0,
    totalFailed: 0,
    ...overrides,
  }
}

describe('WhatsApp CRM page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({
      user: { _id: 'u1', role: 'owner', name: 'Owner' },
    })
    clinicApi.getClinicSettings.mockResolvedValue({
      _id: 'c1',
      name: 'Sunrise Clinic',
      whatsappEnabled: true,
    })
    whatsappApi.listCampaigns.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 1,
    })
    whatsappApi.listAutomationRules.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 1,
    })
    whatsappApi.listWhatsappMessages.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      totalPages: 1,
    })
  })

  it('shows a warning banner with Settings link when WhatsApp is off for the clinic', async () => {
    clinicApi.getClinicSettings.mockResolvedValue({
      _id: 'c1',
      name: 'Sunrise Clinic',
      whatsappEnabled: false,
    })
    renderWithProviders(<WhatsAppCrmPage />)

    expect(
      await screen.findByText('WhatsApp is turned off for your clinic'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /go to settings/i }),
    ).toHaveAttribute('href', '/settings#notifications')
  })

  it('allows sending a DRAFT campaign as well as retrying a FAILED campaign', async () => {
    whatsappApi.listCampaigns.mockResolvedValue({
      items: [
        campaignFixture({
          _id: 'c-draft',
          name: 'Draft Camp',
          status: 'DRAFT',
        }),
        campaignFixture({
          _id: 'c-failed',
          name: 'Failed Camp',
          status: 'FAILED',
        }),
      ],
      total: 2,
      page: 1,
      totalPages: 1,
    })
    whatsappApi.sendCampaign.mockResolvedValue({
      campaign: campaignFixture({
        _id: 'c-draft',
        name: 'Draft Camp',
        status: 'SENT',
        sentCount: 4,
        totalRecipients: 4,
      }),
    })

    const user = userEvent.setup()
    renderWithProviders(<WhatsAppCrmPage />)

    expect(await screen.findByText('Draft Camp')).toBeInTheDocument()
    const sendBtn = screen.getByRole('button', { name: /^send$/i })
    expect(screen.getByRole('button', { name: /^retry$/i })).toBeInTheDocument()

    await user.click(sendBtn)
    const dialog = await screen.findByRole('dialog', { name: /send campaign/i })
    await user.click(within(dialog).getByRole('button', { name: /send now/i }))

    await waitFor(() =>
      expect(whatsappApi.sendCampaign).toHaveBeenCalledWith('c-draft'),
    )
    expect(
      await screen.findByText(/Campaign "Draft Camp" finished \(Sent\)/i),
    ).toBeInTheDocument()
  })

  it('previews a campaign using previewCampaign response shape including wa.me test links', async () => {
    whatsappApi.listCampaigns.mockResolvedValue({
      items: [campaignFixture()],
      total: 1,
      page: 1,
      totalPages: 1,
    })
    whatsappApi.previewCampaign.mockResolvedValue({
      campaign: campaignFixture(),
      totalEstimated: 1,
      preview: [
        {
          patientId: 'p1',
          patientName: 'Priya Sharma',
          phone: '9876543210',
          whatsappOptIn: true,
          variables: ['Priya Sharma'],
          waMeUrl: 'https://wa.me/919876543210?text=Hi',
        },
      ],
    })

    const user = userEvent.setup()
    renderWithProviders(<WhatsAppCrmPage />)

    await user.click(
      await screen.findByRole('button', { name: /preview health checkup/i }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: /preview: health checkup/i,
    })
    expect(within(dialog).getByText('Priya Sharma')).toBeInTheDocument()
    expect(
      within(dialog).getByRole('link', { name: /test wa\.me link/i }),
    ).toHaveAttribute('href', 'https://wa.me/919876543210?text=Hi')
  })

  it('supports inline segment options, live audience preview, and token chips when creating a campaign', async () => {
    whatsappApi.previewSegment.mockResolvedValue({
      estimatedCount: 2,
      samplePatients: [
        {
          patientId: 'p1',
          fullName: 'Amit Rao',
          phone: '9988776655',
          whatsappOptIn: true,
        },
      ],
    })
    whatsappApi.createCampaign.mockResolvedValue({
      campaign: campaignFixture({ name: 'Followups' }),
    })

    const user = userEvent.setup()
    renderWithProviders(<WhatsAppCrmPage />)

    const newCampaignBtns = await screen.findAllByRole('button', {
      name: /new campaign/i,
    })
    await user.click(newCampaignBtns[0])
    const dialog = await screen.findByRole('dialog', { name: /new campaign/i })

    await user.type(
      within(dialog).getByLabelText(/campaign name/i),
      'Followups',
    )
    await user.selectOptions(
      within(dialog).getByLabelText(/who should receive this/i),
      'FOLLOWUP_DUE',
    )
    const daysInput = within(dialog).getByLabelText(
      /follow-ups due within next/i,
    )
    await user.clear(daysInput)
    await user.type(daysInput, '14')

    await waitFor(() =>
      expect(whatsappApi.previewSegment).toHaveBeenCalledWith(
        { type: 'FOLLOWUP_DUE', followUpDaysAhead: 14 },
        10,
      ),
    )
    expect(
      await within(dialog).findByText(/2 matching patients/i),
    ).toBeInTheDocument()
    await user.click(
      within(dialog).getByRole('button', { name: /view sample/i }),
    )
    expect(within(dialog).getByText('Amit Rao')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/^message/i), 'Hello')
    await user.click(
      within(dialog).getByRole('button', { name: /\+ patient name/i }),
    )
    expect(within(dialog).getByLabelText(/^message/i)).toHaveValue(
      'Hello {{patientName}}',
    )

    await user.click(
      within(dialog).getByRole('button', { name: /save draft/i }),
    )
    await waitFor(() =>
      expect(whatsappApi.createCampaign).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Followups',
          segment: { type: 'FOLLOWUP_DUE', followUpDaysAhead: 14 },
          fallbackMessage: 'Hello {{patientName}}',
        }),
      ),
    )
  })

  it('fills campaign fields from a quick-start preset and supports Create & Send', async () => {
    whatsappApi.previewSegment.mockResolvedValue({
      estimatedCount: 3,
      samplePatients: [],
    })
    whatsappApi.createCampaign.mockResolvedValue({
      campaign: campaignFixture({ _id: 'c-new', name: '30-Day Check-In' }),
    })
    whatsappApi.sendCampaign.mockResolvedValue({
      campaign: campaignFixture({
        _id: 'c-new',
        name: '30-Day Check-In',
        status: 'SENT',
        sentCount: 3,
        totalRecipients: 3,
      }),
    })

    const user = userEvent.setup()
    renderWithProviders(<WhatsAppCrmPage />)

    const newCampaignBtns = await screen.findAllByRole('button', {
      name: /new campaign/i,
    })
    await user.click(newCampaignBtns[0])
    const dialog = await screen.findByRole('dialog', { name: /new campaign/i })

    await user.click(
      within(dialog).getByRole('button', { name: '30-Day Check-In' }),
    )
    expect(within(dialog).getByLabelText(/campaign name/i)).toHaveValue(
      '30-Day Check-In',
    )

    await user.click(
      within(dialog).getByRole('button', { name: /create & send/i }),
    )
    await waitFor(() => expect(whatsappApi.createCampaign).toHaveBeenCalled())
    await waitFor(() =>
      expect(whatsappApi.sendCampaign).toHaveBeenCalledWith('c-new'),
    )
    expect(
      await screen.findByText(/Campaign "30-Day Check-In" finished/i),
    ).toBeInTheDocument()
  })

  it('shows inline configuration and quick-start presets when creating an automation rule', async () => {
    whatsappApi.createAutomationRule.mockResolvedValue({
      rule: ruleFixture({ name: 'Follow-up Reminder', status: 'ACTIVE' }),
    })

    const user = userEvent.setup()
    renderWithProviders(<WhatsAppCrmPage />)

    await user.click(
      await screen.findByRole('tab', { name: /automation rules/i }),
    )
    const newRuleBtns = await screen.findAllByRole('button', {
      name: /new rule/i,
    })
    await user.click(newRuleBtns[0])
    const dialog = await screen.findByRole('dialog', {
      name: /new automation rule/i,
    })

    await user.click(
      within(dialog).getByRole('button', { name: 'Follow-up Reminder' }),
    )
    expect(within(dialog).getByLabelText(/rule name/i)).toHaveValue(
      'Follow-up Reminder',
    )
    expect(
      within(dialog).getByLabelText(/remind how many days before follow-up/i),
    ).toHaveValue(2)

    await user.click(
      within(dialog).getByRole('button', {
        name: /advanced: meta cloud api template/i,
      }),
    )
    expect(within(dialog).getByLabelText(/meta template name/i)).toHaveValue(
      'followup_reminder',
    )

    await user.click(
      within(dialog).getByRole('button', { name: /create rule/i }),
    )
    await waitFor(() =>
      expect(whatsappApi.createAutomationRule).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Follow-up Reminder',
          type: 'FOLLOWUP_REMINDER',
          status: 'ACTIVE',
          templateName: 'followup_reminder',
          config: { daysBefore: 2, includeOverdue: true },
        }),
      ),
    )
  })

  it('activates and runs automation rules from the Automation Rules tab', async () => {
    whatsappApi.listAutomationRules.mockResolvedValue({
      items: [
        ruleFixture({ _id: 'r1', status: 'DRAFT' }),
        ruleFixture({ _id: 'r2', name: 'Active Rule', status: 'ACTIVE' }),
      ],
      total: 2,
      page: 1,
      totalPages: 1,
    })
    whatsappApi.updateAutomationRule.mockResolvedValue({
      rule: ruleFixture({ status: 'ACTIVE' }),
    })
    whatsappApi.runAutomationRule.mockResolvedValue({
      ruleId: 'r2',
      ruleName: 'Active Rule',
      sent: 3,
      failed: 0,
      total: 3,
    })

    const user = userEvent.setup()
    renderWithProviders(<WhatsAppCrmPage />)

    await user.click(
      await screen.findByRole('tab', { name: /automation rules/i }),
    )
    expect(await screen.findByText('30-Day Winback')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /activate/i }))
    await waitFor(() =>
      expect(whatsappApi.updateAutomationRule).toHaveBeenCalledWith('r1', {
        status: 'ACTIVE',
      }),
    )

    await user.click(screen.getByRole('button', { name: /^run$/i }))
    const dialog = await screen.findByRole('dialog', {
      name: /run automation rule/i,
    })
    await user.click(within(dialog).getByRole('button', { name: /run now/i }))
    await waitFor(() =>
      expect(whatsappApi.runAutomationRule).toHaveBeenCalledWith('r2'),
    )
    expect(
      await screen.findByText(/3 sent\/queued, 0 failed/i),
    ).toBeInTheDocument()
  })

  it('displays delivery logs and clickable wa.me links in Message Log tab', async () => {
    whatsappApi.listWhatsappMessages.mockResolvedValue({
      items: [
        {
          _id: 'm1',
          patient: { _id: 'p1', fullName: 'Neha Patel', patientId: 'P-10002' },
          toPhone: '919876500001',
          templateName: 'checkup_promo',
          relatedResourceType: 'WhatsappCampaign',
          status: 'QUEUED',
          waMeUrl: 'https://wa.me/919876500001?text=Hello',
          createdAt: new Date().toISOString(),
        },
      ],
      total: 1,
      page: 1,
      totalPages: 1,
    })

    const user = userEvent.setup()
    renderWithProviders(<WhatsAppCrmPage />)

    await user.click(await screen.findByRole('tab', { name: /message log/i }))
    expect(await screen.findByText('Neha Patel')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /open whatsapp/i }),
    ).toHaveAttribute('href', 'https://wa.me/919876500001?text=Hello')
  })

  it('hides Automation Rules tab and write buttons from receptionists', async () => {
    useAuth.mockReturnValue({
      user: { _id: 'u2', role: 'receptionist', name: 'Desk' },
    })
    renderWithProviders(<WhatsAppCrmPage />)

    await screen.findByRole('tab', { name: /campaigns/i })
    expect(
      screen.queryByRole('tab', { name: /automation rules/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /new campaign/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('tab', { name: /message log/i }),
    ).toBeInTheDocument()
  })
})
