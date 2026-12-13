import PolicyPage from '../components/PolicyPage.jsx'

const HIGHLIGHTS = [
  'Each clinic workspace is strictly isolated — another clinic can never view your patients, appointments, bills, or staff.',
  'Receptionists and nurses see front-desk workflows only; doctor consultation notes, prescriptions, and clinical documents stay restricted.',
  'The waiting-room queue screen displays token numbers and abbreviated names only, never full names or phone numbers.',
  'Passwords are stored using one-way hashing, sessions use HTTP-only cookies, and clinic actions are tracked in the Audit Log.',
]

const SECTIONS = [
  {
    id: 'data-collected',
    heading: 'Information Collected & Stored',
    paragraphs: [
      'clinOPD stores only the operational, staff, and clinical records needed for your clinic to run outpatient visits:',
    ],
    bullets: [
      'Clinic & staff accounts: clinic name, address, phone, logo, public queue slug, notification preferences, staff names, emails, roles, optional doctor registration number/specialization/signature, and hashed passwords.',
      'Patient & visit records entered by clinic staff: patient name, phone number, optional email, age/sex, blood group, allergies, medical history, appointments, queue tokens, consultation notes, prescriptions, bills/payments, and uploaded clinical documents.',
      'Communication preferences & message logs: patient WhatsApp/email opt-out flags and delivery status/audit history for automated notifications and CRM follow-ups.',
    ],
  },
  {
    id: 'isolation',
    heading: 'Clinic Isolation & Role-Based Visibility',
    paragraphs: [
      'Every clinical and administrative record in clinOPD belongs to a single clinic identifier. API requests verify the signed-in user session and restrict reads and writes to that clinic alone.',
    ],
    bullets: [
      'Inside a clinic, role permissions separate administrative/front-desk tasks from clinical records: Receptionists and Nurses cannot open doctor consultations, prescriptions, or uploaded clinical documents.',
      'Public links such as the waiting-room display (/q/:slug) intentionally omit full patient names, contact information, and clinical details.',
    ],
  },
  {
    id: 'security',
    heading: 'Account Security, Cookies & Audit Logs',
    paragraphs: [
      'clinOPD protects clinic access using industry-standard session and credential controls:',
    ],
    bullets: [
      'User passwords are never stored in plain text and are hashed with bcrypt before persistence.',
      'Authentication relies on HTTP-only session cookies so browser scripts cannot read session tokens.',
      'Important operational events (clinic setup, logins, patient/visit updates, exports, and billing events) are written to your clinic Audit Log, viewable by clinic Owners and Admins.',
    ],
  },
  {
    id: 'processors',
    heading: 'Infrastructure & Messaging Providers',
    paragraphs: [
      'Depending on which optional modules are enabled in your clinOPD deployment, specific third-party services process data strictly to deliver those features:',
    ],
    bullets: [
      'Database hosting (MongoDB) stores encrypted-in-transit application and clinic records.',
      'Email delivery (Brevo) sends signup verification codes and, when enabled by the clinic, patient appointment/prescription/queue emails with an unsubscribe link.',
      'WhatsApp messaging (Meta WhatsApp Cloud API) delivers approved template updates and CRM reminders when enabled for eligible plans.',
      'Document & asset storage (Cloudinary) hosts clinic branding and private signed clinical uploads when configured.',
      'Payment processing (Razorpay) processes clinic subscription checkouts and renewals without clinOPD storing raw card numbers.',
    ],
  },
  {
    id: 'opt-out',
    heading: 'Patient Opt-Out Rights',
    paragraphs: [
      'Patients can opt out of automated clinic communications at any time without needing an account:',
    ],
    bullets: [
      'Email: clicking the Unsubscribe link in any clinic email opens /email/unsubscribe and stops further clinic emails to that patient.',
      'WhatsApp: replying STOP opts the patient out of automated appointment/visit updates and WhatsApp CRM campaigns.',
    ],
  },
  {
    id: 'retention',
    heading: 'Data Export, Retention & Requests',
    paragraphs: [
      'Clinics can export revenue/activity reports to Excel and download prescriptions and invoices as PDFs directly inside the app while active or in read-only mode.',
      'To request clinic account closure or assistance with data inquiries, contact clinOPD support or your clinic administrator using the contact details below.',
    ],
  },
]

export default function Privacy() {
  return (
    <PolicyPage
      activeDoc="privacy"
      title="Privacy & Data Policy"
      subtitle="How clinOPD separates clinic workspaces, protects patient and staff information, handles WhatsApp/email opt-outs, and secures your account."
      effectiveDate="December 13, 2026"
      highlights={HIGHLIGHTS}
      sections={SECTIONS}
    />
  )
}
