import PolicyPage from '../components/PolicyPage.jsx'

const HIGHLIGHTS = [
  'clinOPD is clinic management and record-keeping software — it does not give medical advice or verify diagnoses or dosages.',
  'Your clinic owns all patient, consultation, prescription, and billing records entered into your workspace.',
  'New clinics start with a 14-day free trial (no card required); paid plans bill monthly and can be cancelled anytime before renewal.',
  'Patient WhatsApp and email updates automatically respect STOP and one-click unsubscribe opt-outs.',
]

const SECTIONS = [
  {
    id: 'acceptance',
    heading: 'Scope & Acceptance of Terms',
    paragraphs: [
      'These Terms & Conditions govern your use of clinOPD, an outpatient clinic management web application covering patient records, appointments, OPD queue tokens, consultations, prescriptions, billing, reports, and optional WhatsApp and email notifications.',
      'By registering a clinic account, verifying your owner email, or signing in as an invited clinic staff member (Owner, Admin, Doctor, Receptionist, or Nurse), you agree to follow these Terms and the Privacy Policy.',
    ],
  },
  {
    id: 'accounts',
    heading: 'Clinic Accounts, Staff Roles & Security',
    paragraphs: [
      'Each clinic account is managed by its Owner and any Admins designated by the Owner. The clinic Owner is responsible for verifying their email during signup, setting up staff roles accurately, and promptly deactivating accounts for staff who leave.',
    ],
    bullets: [
      'Do not share login credentials across multiple individuals; every staff member should have their own account so the clinic audit log reflects who performed each action.',
      'Access inside a clinic depends on role: front-desk staff (Receptionist and Nurse) manage registrations, appointments, tokens, and billing without seeing clinical consultation notes or prescriptions.',
      'Notify your clinic Owner/Admin or clinOPD support immediately if you suspect unauthorized account access.',
    ],
  },
  {
    id: 'clinical-disclaimer',
    heading: 'Medical Documentation Tool (Not Clinical Advice)',
    paragraphs: [
      'clinOPD is strictly an administrative and clinical documentation workflow tool. It does not provide medical advice, clinical decision support, drug-interaction checks, allergy alerts, or diagnostic validation.',
      'Registered medical practitioners and authorized clinic personnel remain solely responsible for every diagnosis, vitals entry, prescribed medicine, dose, frequency, and clinical decision recorded or printed through clinOPD.',
    ],
  },
  {
    id: 'patient-messaging',
    heading: 'Patient Communications & Acceptable Use',
    paragraphs: [
      'Where WhatsApp and email notifications or WhatsApp CRM follow-up rules and campaigns are enabled for your clinic, you agree to use them solely for legitimate care coordination, appointment/queue reminders, and clinic follow-ups with your patients.',
    ],
    bullets: [
      'Every notification email includes a one-click unsubscribe link, and patients who reply STOP on WhatsApp are opted out automatically. Clinics must not bypass patient opt-outs.',
      'clinOPD uses centrally approved Meta WhatsApp templates and configured email delivery; message delivery depends on patient reachability, valid contact details, and upstream provider rules.',
      'You may not use clinOPD to send spam, store unlawful material, probe or bypass tenant boundaries, or overload the service.',
    ],
  },
  {
    id: 'billing',
    heading: 'Free Trial, Subscriptions, Cancellation & Refunds',
    paragraphs: [
      'New clinics receive a 14-day free trial with multi-doctor limits (up to 5 active doctors and unlimited staff) and no payment card required upfront.',
    ],
    bullets: [
      'Paid plans (Starter at ₹699/month for 1 doctor and 2 staff; Clinic at ₹1,499/month for up to 3 doctors and unlimited staff with messaging; Multi-doctor at ₹1,999/month for up to 5 doctors and unlimited staff with messaging) are billed monthly through Razorpay when billing is enabled.',
      'If a trial ends or a renewal fails, a 7-day grace period applies. After the grace period expires without an active plan, the clinic moves into read-only mode — existing records remain viewable and exportable, while creating or editing records is paused until a plan is activated.',
      'Clinic Owners can cancel their subscription anytime from Settings -> Billing. Cancellation stops future recurring charges while keeping access active through the current paid period.',
      'Billing errors or verified duplicate charges are eligible for review and refund when reported to clinOPD support within 7 days of the charge.',
    ],
  },
  {
    id: 'ownership',
    heading: 'Data Ownership, Availability & Changes',
    paragraphs: [
      'Your clinic retains ownership of all patient profiles, clinical notes, prescriptions, uploaded documents, invoices, and reports stored in your workspace. clinOPD processes this data solely to operate the application for your clinic.',
      'The service is provided on a best-effort basis without guarantees of uninterrupted uptime. We may update features or these Terms from time to time and will post the updated effective date on this page.',
    ],
  },
]

export default function Terms() {
  return (
    <PolicyPage
      activeDoc="terms"
      title="Terms & Conditions"
      subtitle="Clear terms covering clinic accounts, clinical responsibility, patient messaging, subscriptions, and data ownership before you sign up or sign in."
      effectiveDate="December 15, 2026"
      highlights={HIGHLIGHTS}
      sections={SECTIONS}
    />
  )
}
