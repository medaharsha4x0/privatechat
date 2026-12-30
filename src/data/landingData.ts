import type {
  ConversationPreview,
  FaqItem,
  FeatureItem,
  HowItWorksStep,
  NavLinkItem,
  SecurityHighlight,
} from '../types';
import { BRAND_ASSETS } from '../styles/theme';

export const NAV_LINKS: NavLinkItem[] = [
  { label: 'Security', href: '#security' },
  { label: 'Features', href: '#features' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'FAQ', href: '#faq' },
];

export const CONVERSATION_PREVIEWS: ConversationPreview[] = [
  {
    id: 'elena',
    name: 'Elena Morales',
    handle: '@elena.m',
    avatar: BRAND_ASSETS.avatarElena,
    role: 'Direct encrypted thread',
    safetyNumber: '8429 · 1904 · 5531 · 7720',
    retentionLabel: 'Auto-expire 24h',
    messages: [
      {
        id: 'm1',
        sender: 'peer',
        author: 'Elena',
        content: 'Uploaded the signed architectural brief to the private thread. Confirming the checksum matches your local copy.',
        timestamp: '09:41',
        status: 'verified',
      },
      {
        id: 'm2',
        sender: 'self',
        author: 'You',
        content: 'Confirmed. Only our two verified devices hold the session key. I will archive the notes after Friday’s review.',
        timestamp: '09:42',
        status: 'verified',
      },
      {
        id: 'm3',
        sender: 'peer',
        author: 'Elena',
        content: 'Perfect. Keep the retention timer set to 24 hours so nothing lingers once we sign off.',
        timestamp: '09:44',
        ttl: '23h 58m left',
      },
    ],
  },
  {
    id: 'david',
    name: 'David Halvorsen',
    handle: '@david.h',
    avatar: BRAND_ASSETS.avatarDavid,
    role: 'Key rotation review',
    safetyNumber: '3102 · 6648 · 9012 · 4487',
    retentionLabel: 'Auto-expire 7d',
    messages: [
      {
        id: 'd1',
        sender: 'peer',
        author: 'David',
        content: 'Safety number rotated after I linked my new laptop. Ready to compare fingerprints whenever you have a moment.',
        timestamp: '14:12',
        status: 'verified',
      },
      {
        id: 'd2',
        sender: 'self',
        author: 'You',
        content: 'Verified on my end — 3102 matches the last hardware prompt. Your backup device is now trusted.',
        timestamp: '14:15',
        status: 'verified',
      },
      {
        id: 'd3',
        sender: 'peer',
        author: 'David',
        content: 'Appreciate it. Moving our release checklist into this room before we close the week.',
        timestamp: '14:16',
        ttl: '6d 23h left',
      },
    ],
  },
];

export const SECURITY_HIGHLIGHTS: SecurityHighlight[] = [
  {
    id: 'e2e',
    index: '01',
    title: 'Keys remain on your devices',
    description:
      'Messages are encrypted before they leave your browser. Servers relay sealed payloads without holding decryption keys or reading thread contents.',
    detail: 'Zero-knowledge relay architecture',
  },
  {
    id: 'metadata',
    index: '02',
    title: 'Minimal operational footprint',
    description:
      'No contact-graph scraping, advertising identifiers, or behavioral analytics profiles. We store only what is strictly required to route encrypted messages.',
    detail: 'No third-party ad trackers',
  },
  {
    id: 'identity',
    index: '03',
    title: 'Identity on your own terms',
    description:
      'Communicate using a private handle rather than broadcasting your personal phone number. Rotate safety numbers and revoke linked devices at any time.',
    detail: 'Handle-first identity controls',
  },
  {
    id: 'retention',
    index: '04',
    title: 'Intentional message lifespans',
    description:
      'Configure disappearing windows per conversation or wipe local history immediately. Privacy includes deciding how long a conversation exists.',
    detail: 'Per-thread expiration policies',
  },
];

export const FEATURES: FeatureItem[] = [
  {
    id: 'encryption',
    title: 'End-to-End Encrypted Threads',
    description:
      'Every direct message and attachment is sealed client-side with rotating session keys, protecting both current exchanges and past transcripts from compromise.',
    specLabel: 'Forward secrecy · Per-message keys',
    accent: 'violet',
    span: 'wide',
  },
  {
    id: 'disappearing',
    title: 'Disappearing Timers',
    description:
      'Set quiet expiration windows ranging from minutes to weeks so sensitive discussions leave no permanent archive behind.',
    specLabel: 'Per-thread retention',
    accent: 'emerald',
    span: 'normal',
  },
  {
    id: 'verification',
    title: 'Safety Number Verification',
    description:
      'Compare deterministic fingerprints with any contact to confirm your conversation reaches the exact person intended.',
    specLabel: 'Manual fingerprint audit',
    accent: 'gold',
    span: 'normal',
  },
  {
    id: 'handles',
    title: 'Private Handles Without Phone Numbers',
    description:
      'Create a distinct identity handle for personal, advisory, or studio conversations without exposing personal contact directories.',
    specLabel: 'No mandatory SIM binding',
    accent: 'violet',
    span: 'normal',
  },
  {
    id: 'devices',
    title: 'Controlled Multi-Device Access',
    description:
      'Approve new browsers explicitly from an existing trusted device, monitor active sessions, and revoke lost hardware in one action.',
    specLabel: 'Explicit device trust ledger',
    accent: 'emerald',
    span: 'wide',
  },
  {
    id: 'vault',
    title: 'Quiet Media & File Vault',
    description:
      'Exchange contracts, design proofs, and personal notes inside a calm, encrypted repository stripped of preview tracking.',
    specLabel: 'Client-side encrypted blobs',
    accent: 'gold',
    span: 'normal',
  },
];

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    number: '01.',
    title: 'Claim your private identity',
    description:
      'Choose a unique handle and register your account credentials. Your encryption keypair is prepared directly on your device.',
    outcome: 'Identity created without sharing a phone number',
  },
  {
    number: '02.',
    title: 'Verify the people you trust',
    description:
      'Invite colleagues, family, or partners via handle or one-time link. Compare safety numbers once to confirm an unbroken channel.',
    outcome: 'Direct trust established between endpoints',
  },
  {
    number: '03.',
    title: 'Converse with clear boundaries',
    description:
      'Send encrypted messages, share documents, and decide retention limits per thread with full visibility over your active devices.',
    outcome: 'Ongoing conversations under your direct control',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-read',
    question: 'Can PRIVATECHAT read my messages or attachments?',
    answer:
      'No. The architecture is designed around client-side encryption so message payloads are sealed before transmission. Relay infrastructure only handles encrypted envelopes needed to deliver messages between authorized devices.',
  },
  {
    id: 'faq-phone',
    question: 'Do I need to provide a phone number to create an account?',
    answer:
      'No. You register with an email address for account recovery and choose a private handle that others use to reach you. Your personal phone number is never required or published.',
  },
  {
    id: 'faq-phase',
    question: 'What is live in this release?',
    answer:
      'Supabase authentication is now wired up, including email/password registration with email verification, sign-in and logout, Google OAuth, password recovery, session persistence, and a protected app workspace. Realtime encrypted messaging connects next.',
  },
  {
    id: 'faq-themes',
    question: 'Does the theme preference stay saved between visits?',
    answer:
      'Yes. Switching between the default dark theme and the light theme persists automatically in your browser’s local storage and applies immediately before the page renders to avoid flicker.',
  },
  {
    id: 'faq-devices',
    question: 'What happens if I lose access to a device?',
    answer:
      'Once multi-device management is enabled in the upcoming messaging release, you will be able to inspect your trusted device list from any active session and revoke the lost device immediately, rotating keys for subsequent messages.',
  },
];
