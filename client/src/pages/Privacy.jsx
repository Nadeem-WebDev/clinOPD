import PolicyPage from '../components/PolicyPage.jsx'

const HIGHLIGHTS = [
  'Each clinic workspace is strictly isolated — another clinic can never view your patients, appointments, bills, or staff.',
  'Under India’s DPDP Act (2023), your clinic is the Data Fiduciary for patient records and clinOPD acts strictly as a Data Processor.',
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
      'Clinic & staff accounts: clinic name, address, phone, logo, public queue slug, notification preferences, staff names, emails, roles, optional doctor registration number/specialization/signature, hashed passwords, and signup policy consent records (timestamp, policy version, and IP address).',
      'Patient & visit records entered by clinic staff: patient name, phone number, optional email, age/sex, blood group, allergies, medical history, appointments, queue tokens, consultation notes, prescriptions, bills/payments, and uploaded clinical documents.',
      'Communication preferences & message logs: patient WhatsApp/email opt-out flags and delivery status/audit history for automated notifications and CRM follow-ups.',
    ],
  },
  {
    id: 'data-roles',
    heading: 'Data Fiduciary & Data Processor Roles (DPDP Act, 2023)',
    paragraphs: [
      'Under India’s Digital Personal Data Protection Act, 2023 (DPDP Act), each clinic using clinOPD acts as the Data Fiduciary for its patients’ personal and health information. The clinic is responsible for obtaining patient consent, ensuring record accuracy, and handling patient access or erasure requests.',
      'clinOPD acts strictly as a Data Processor that stores and processes clinic records solely to deliver the software on the clinic’s instructions. clinOPD never sells patient data and never uses clinical records for advertising or third-party profiling.',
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
    heading: 'Data Export, Retention, Deletion & Breach Notification',
    paragraphs: [
      'Clinics can export revenue/activity reports to Excel and download consultation summaries, prescriptions, and invoices as PDFs directly inside the app while active or in read-only mode.',
    ],
    bullets: [
      'Post-closure export window: upon verified clinic account closure, clinOPD provides a 30-day window for the clinic Owner to export records before permanent deletion from active systems, except where longer retention is required by applicable law.',
      'Security breach notification: if clinOPD confirms a personal-data security breach affecting a clinic’s workspace, we will notify the clinic Owner promptly with known details and remediation steps.',
    ],
  },
  {
    id: 'grievance',
    heading: 'Grievance Officer & Data Inquiries',
    paragraphs: [
      'In accordance with Indian IT Rules and the DPDP Act (2023), clinic Owners, staff, or patients with privacy concerns, data-deletion requests, or grievances may contact clinOPD’s Grievance Officer:',
    ],
    bullets: [
      'Grievance Officer: Nadeem Shaikh (Founder, clinOPD), Mumbai, Maharashtra, India.',
      'How to reach us: use the support email or WhatsApp contact options listed below, or ask your clinic administrator to forward your request.',
      'Response timeline: grievances are acknowledged within 48 hours and resolved within 15 business days.',
    ],
  },
]

export default function Privacy() {
  return (
    <PolicyPage
      activeDoc="privacy"
      title="Privacy & Data Policy"
      subtitle="How clinOPD separates clinic workspaces, defines Data Fiduciary/Processor roles, handles WhatsApp/email opt-outs, and secures your account."
      effectiveDate="December 18, 2026"
      highlights={HIGHLIGHTS}
      sections={SECTIONS}
    />
  )
}
