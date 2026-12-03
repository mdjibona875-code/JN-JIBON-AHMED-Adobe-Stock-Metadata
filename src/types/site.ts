import type { Timestamp } from 'firebase/firestore';
import type { AssetKind, StudioMode } from './studio';

export interface SubscriptionPlanConfig {
  id: string;
  show: boolean;
  name: string;
  badge: string;
  price: number;
  currency: string;
  credits: number;
  validityDays: number; // 0 = Unlimited
  validityLabel: string;
  subtitle: string;
  features: string[];
  buttonLabel: string;
  popular: boolean;
}

export const VALIDITY_PRESETS: Array<{ days: number; label: string }> = [
  { days: 5, label: '5 Days' },
  { days: 10, label: '10 Days' },
  { days: 15, label: '15 Days' },
  { days: 30, label: '1 Month (30 Days)' },
  { days: 60, label: '2 Months (60 Days)' },
  { days: 90, label: '3 Months (90 Days)' },
  { days: 180, label: '6 Months (180 Days)' },
  { days: 365, label: '1 Year (365 Days)' },
  { days: 0, label: 'Unlimited' },
];

export const DEFAULT_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'free',
    show: true,
    name: 'Free',
    badge: '',
    price: 0,
    currency: 'Tk',
    credits: 20,
    validityDays: 10,
    validityLabel: '10 Days',
    subtitle: '20 Credits for new verified users',
    features: [
      '20 Free Metadata Credits',
      'All 8 Stock Platforms Supported',
      'CSV Export (Original / EPS / AI)',
      'Image to Prompt Included',
    ],
    buttonLabel: 'Current Plan',
    popular: false,
  },
  {
    id: 'plus',
    show: true,
    name: 'Plus',
    badge: '',
    price: 250,
    currency: 'Tk',
    credits: 500,
    validityDays: 30,
    validityLabel: '1 Month (30 Days)',
    subtitle: 'Starter monthly package',
    features: [
      '500 Metadata & Prompt Credits',
      '30 Days Full Validity',
      'All 8 Microstock Platforms',
      'Priority Support',
    ],
    buttonLabel: 'Pay with bKash / Nagad',
    popular: false,
  },
  {
    id: 'popular',
    show: true,
    name: 'Most Popular',
    badge: 'MOST POPULAR',
    price: 400,
    currency: 'Tk',
    credits: 1000,
    validityDays: 30,
    validityLabel: '1 Month (30 Days)',
    subtitle: 'Best value monthly package',
    features: [
      '1,000 Metadata & Prompt Credits',
      '30 Days Full Validity',
      'Batch Processing & EPS/AI Format',
      'Fastest Priority Support',
    ],
    buttonLabel: 'Pay with bKash / Nagad',
    popular: true,
  },
  {
    id: 'pro',
    show: true,
    name: 'Pro',
    badge: 'PRO',
    price: 600,
    currency: 'Tk',
    credits: 2000,
    validityDays: 60,
    validityLabel: '2 Months (60 Days)',
    subtitle: 'Extended pro studio package',
    features: [
      '2,000 Metadata & Prompt Credits',
      '60 Days (2 Months) Validity',
      'Unlimited Batch Upload',
      '24/7 VIP WhatsApp Support',
    ],
    buttonLabel: 'Pay with bKash / Nagad',
    popular: false,
  },
];

export interface SiteSettings {
  brandName: string;
  brandPart1: string;
  brandPart2: string;
  browserTabTitle: string;
  headerBadgeText: string;
  siteIconUrl: string;
  loginHeading: string;
  loginSubtitle: string;
  welcomeBonusText: string;
  defaultFreeCredits: number;
  defaultValidityDays: number;
  approvalRequired: boolean;
  subscriptionsEnabled: boolean;
  dropzoneTitle: string;
  dropzonePrivacyText: string;
  dropzoneFooterText: string;
  whatsappNumber: string;
  whatsappLabel: string;
  whatsappUrl: string;
  whatsappCustomMessage: string;
  facebookLabel: string;
  facebookUrl: string;
  plansButtonName: string;
  bkashNumber: string;
  nagadNumber: string;
  paymentInstructionNote: string;
  plansModalHeading: string;
  plansModalSubtitle: string;
  plans: SubscriptionPlanConfig[];
  announcementText: string;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'JN JIBON AHMED',
  brandPart1: 'JN JIBON',
  brandPart2: 'AHMED',
  browserTabTitle: 'JN JIBON AHMED — Metadata Studio',
  headerBadgeText: 'STUDIO',
  siteIconUrl: '/src/assets/images/creator_avatar_1795957395485.jpg',
  loginHeading: 'Sign In to JN JIBON AHMED',
  loginSubtitle: 'Sign in and verify using the Gmail address you want to access with',
  welcomeBonusText: 'New here? Continue with Google and get 20 free credits.',
  defaultFreeCredits: 20,
  defaultValidityDays: 10,
  approvalRequired: true,
  subscriptionsEnabled: true,
  dropzoneTitle: 'Choose Files',
  dropzonePrivacyText:
    'We process your files directly on your device. All data is automatically removed after metadata extraction.',
  dropzoneFooterText: 'Process Unlimited images in a Single Action',
  whatsappNumber: '01401686658',
  whatsappLabel: 'WhatsApp Support',
  whatsappUrl: 'https://wa.me/8801401686658',
  whatsappCustomMessage:
    'Hello JN JIBON AHMED Admin Sir, My name is {name} and my Gmail is {email}. I need account approval / more credits for my account (Current credits: {credits}, Plan: {plan}, Status: {status}). Please help me.',
  facebookLabel: 'Facebook',
  facebookUrl: 'https://www.facebook.com/',
  plansButtonName: 'Pricing',
  bkashNumber: '01887717674',
  nagadNumber: '01401686658',
  paymentInstructionNote:
    'Send Money via bKash (Personal) or Nagad (Personal), then submit your Sender Phone & TrxID below for admin verification.',
  plansModalHeading: 'Choose Your Plan',
  plansModalSubtitle: 'Select a credit package & pay via bKash or Nagad (Personal)',
  plans: DEFAULT_PLANS,
  announcementText: '',
};

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: 'user' | 'admin';
  approved?: boolean;
  blocked: boolean;
  pinned?: boolean;
  credits: number;
  totalGenerated: number;
  planName?: string;
  validityDays?: number;
  validityLabel?: string;
  validityExpiresAt?: Timestamp | null;
  authProvider?: string;
  lastQuerySummary?: string;
  lastLoginAt: Timestamp | null;
  lastActiveAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type PaymentMethod = 'bKash' | 'Nagad';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  method: PaymentMethod;
  planId: string;
  planName: string;
  amount: number;
  currency: string;
  credits: number;
  validityDays: number;
  validityLabel: string;
  senderPhone: string;
  trxId: string;
  status: PaymentStatus;
  reviewedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ActivityLogRecord {
  id: string;
  userId: string;
  userEmail: string;
  action?: string;
  mode: StudioMode | 'auth';
  platform: string;
  filename: string;
  assetKind: AssetKind;
  thumbnailDataUrl: string;
  title: string;
  keywordsPreview: string;
  keywordsCount: number;
  category: string;
  creditsUsed?: number;
  createdAt: Timestamp | null;
}

export interface StudioToast {
  id: string;
  variant: 'info' | 'success';
  message: string;
}

export function buildWhatsAppSupportLink(
  settings: SiteSettings,
  context?: {
    name?: string;
    email?: string;
    credits?: number;
    plan?: string;
    status?: string;
  }
): string {
  const base =
    settings.whatsappUrl?.trim() ||
    (() => {
      const digits = (settings.whatsappNumber || '01401686658').replace(/\D/g, '');
      if (digits.startsWith('88')) return `https://wa.me/${digits}`;
      if (digits.startsWith('0')) return `https://wa.me/88${digits}`;
      return `https://wa.me/${digits || '8801401686658'}`;
    })();

  const template = settings.whatsappCustomMessage?.trim();
  if (!template) return base;

  const filled = template
    .replace(/\{name\}/gi, context?.name || 'Member')
    .replace(/\{email\}/gi, context?.email || 'N/A')
    .replace(/\{credits\}/gi, String(context?.credits ?? 0))
    .replace(/\{plan\}/gi, context?.plan || 'Free')
    .replace(/\{status\}/gi, context?.status || 'Active');

  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}text=${encodeURIComponent(filled)}`;
}
