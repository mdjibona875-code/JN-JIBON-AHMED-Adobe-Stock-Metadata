import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, CheckCircle2, Copy, Loader2, X } from 'lucide-react';
import {
  buildWhatsAppSupportLink,
  type PaymentMethod,
  type PaymentRequestRecord,
  type SiteSettings,
  type SubscriptionPlanConfig,
  type UserProfileRecord,
} from '../types/site';
import {
  submitPaymentRequest,
  subscribeOwnPaymentRequests,
} from '../utils/firebaseService';
import { BkashIcon, NagadIcon } from './PaymentIcons';

interface ModalsProps {
  activeModal: 'tutorial' | 'contact' | 'pricing' | null;
  firebaseUser: User;
  userProfile: UserProfileRecord | null;
  siteSettings: SiteSettings;
  onClose: () => void;
}

function WhatsAppLogoSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="currentColor" aria-hidden="true">
      <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16.004c0 2.353.614 4.649 1.78 6.671L2.56 29.44l6.938-1.82a13.28 13.28 0 0 0 6.506 1.716h.005c7.363 0 13.337-5.974 13.337-13.332 0-3.562-1.387-6.912-3.905-9.43a13.255 13.255 0 0 0-9.437-3.907zm7.835 18.885c-.333.937-1.944 1.792-2.694 1.906-.693.104-1.568.146-2.531-.161-.584-.188-1.334-.438-2.297-.854-4.042-1.745-6.682-5.823-6.885-6.094-.203-.271-1.646-2.188-1.646-4.172 0-1.984 1.042-2.964 1.411-3.365.37-.401.807-.5 1.078-.5.271 0 .542.005.776.016.25.01.584-.094.912.698.333.807 1.14 2.786 1.24 2.989.099.203.167.443.031.714-.135.271-.203.443-.406.677-.203.234-.427.526-.609.708-.203.203-.417.422-.177.828.24.406 1.068 1.76 2.292 2.854 1.573 1.401 2.901 1.839 3.307 2.042.406.203.641.172.88-.104.24-.276 1.026-1.198 1.297-1.609.271-.411.542-.344.912-.208.375.135 2.365 1.115 2.771 1.318.406.203.677.302.776.474.104.172.104.99-.229 1.927z" />
    </svg>
  );
}

function FacebookLogoSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="currentColor" aria-hidden="true">
      <path d="M16 2.667C8.636 2.667 2.667 8.636 2.667 16c0 6.655 4.876 12.171 11.25 13.172v-9.317h-3.385V16h3.385v-2.936c0-3.341 1.99-5.188 5.035-5.188 1.458 0 2.984.26 2.984.26v3.282h-1.681c-1.656 0-2.172 1.028-2.172 2.083V16h3.697l-.591 3.855h-3.106v9.317C24.457 28.171 29.333 22.655 29.333 16c0-7.364-5.969-13.333-13.333-13.333z" />
    </svg>
  );
}

export function Modals({
  activeModal,
  firebaseUser,
  userProfile,
  siteSettings,
  onClose,
}: ModalsProps) {
  const [selectedPlan, setSelectedPlan] =
    useState<SubscriptionPlanConfig | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bKash');
  const [senderPhone, setSenderPhone] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<string | null>(null);
  const [copiedNum, setCopiedNum] = useState<PaymentMethod | null>(null);
  const [myPayments, setMyPayments] = useState<PaymentRequestRecord[]>([]);

  useEffect(() => {
    if (activeModal !== 'pricing' || !firebaseUser?.uid) return;
    const unsub = subscribeOwnPaymentRequests(firebaseUser.uid, (list) => {
      setMyPayments(list);
    });
    return () => unsub();
  }, [activeModal, firebaseUser?.uid]);

  if (!activeModal) return null;

  const whatsappHref = buildWhatsAppSupportLink(siteSettings, {
    name: userProfile?.displayName || firebaseUser.displayName || 'Member',
    email: firebaseUser.email || '',
    credits: userProfile?.credits ?? 0,
    plan: userProfile?.planName || 'Free',
    status: userProfile?.approved === false ? 'Pending Approval' : 'Active',
  });

  const facebookHref =
    siteSettings.facebookUrl?.trim() || 'https://www.facebook.com/';

  const copyPaymentNumber = async (method: PaymentMethod, num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedNum(method);
      window.setTimeout(() => setCopiedNum(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setPaymentError(null);
    setPaymentSuccess(null);

    if (senderPhone.trim().length < 8) {
      setPaymentError('Please enter a valid bKash/Nagad sender phone number.');
      return;
    }
    if (trxId.trim().length < 4) {
      setPaymentError('Please enter the exact Transaction ID (TrxID).');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentRequest(
        firebaseUser,
        userProfile?.displayName || firebaseUser.displayName || 'Member',
        selectedPlan,
        paymentMethod,
        senderPhone.trim(),
        trxId.trim()
      );
      setPaymentSuccess(
        `${paymentMethod} payment (${selectedPlan.name} — ${selectedPlan.price} ${selectedPlan.currency}) submitted! Admin will verify your TrxID and add +${selectedPlan.credits} credits shortly.`
      );
      setSenderPhone('');
      setTrxId('');
    } catch (err) {
      setPaymentError(
        err instanceof Error ? err.message : 'Failed to submit payment request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const visiblePlans = (siteSettings.plans || []).filter((p) => p.show);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="studio-scrollbar relative max-h-[90vh] w-full max-w-[940px] overflow-y-auto rounded-2xl border border-[#4ade80]/30 bg-[#0b111e]/98 p-6 text-[#e2e8f0] shadow-[0_30px_90px_rgba(0,0,0,0.85)] sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-[#cbd5e1] transition hover:border-[#4ade80] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* TUTORIAL MODAL */}
        {activeModal === 'tutorial' && (
          <div>
            <h2 className="text-xl font-extrabold text-[#4ade80]">
              Quick Studio Tutorial
            </h2>
            <p className="mt-1 text-xs text-[#94a3b8]">
              Complete workflow for generating high-converting microstock metadata &amp; prompts.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#0f172a]/90 p-4">
                <div className="text-xs font-extrabold text-[#22d3ee]">
                  1. Select Mode &amp; Platform
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#cbd5e1]">
                  Choose <strong>Metadata</strong> or <strong>Image to Prompt</strong> in the left sidebar. Pick your target microstock marketplace (AdobeStock, Shutterstock, Vecteezy, Magnific, Depositphotos, 123RF, Dreamstime, or General).
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0f172a]/90 p-4">
                <div className="text-xs font-extrabold text-[#22d3ee]">
                  2. Configure Sliders &amp; Settings
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#cbd5e1]">
                  Adjust Title Words, Keywords, and Description sliders independently, or enable Single Word Keywords, Silhouette, Transparent Background, Custom Prompt, and Prohibited Words.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0f172a]/90 p-4">
                <div className="text-xs font-extrabold text-[#22d3ee]">
                  3. Upload &amp; Process All
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#cbd5e1]">
                  Drag &amp; drop Images, Vectors, or Videos into the dropzone and click <strong>Process All</strong>. Use the <strong>Format</strong> selector to switch CSV filenames between Original, <code>.eps</code>, or <code>.ai</code>.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0f172a]/90 p-4">
                <div className="text-xs font-extrabold text-[#22d3ee]">
                  4. Upgrade Credits with bKash / Nagad
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#cbd5e1]">
                  Open <strong>{siteSettings.plansButtonName || 'Pricing'}</strong>, send money via bKash or Nagad (Personal), and submit your Sender Phone + TrxID. Admin verifies and credits your account automatically.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CONTACT MODAL — CRISP WHATSAPP & FACEBOOK LOGOS ONLY (NO RAW NUMBERS) */}
        {activeModal === 'contact' && (
          <div className="mx-auto max-w-[520px] py-3 text-center">
            <h2 className="text-2xl font-extrabold text-white">
              Contact Support
            </h2>
            <p className="mt-1.5 text-xs text-[#94a3b8]">
              Tap either icon below to reach us directly on WhatsApp or Facebook.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-4">
              {/* WhatsApp Logo Card */}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#25D366]/40 bg-[#0d2419]/80 p-7 shadow-[0_12px_32px_rgba(37,211,102,0.16)] transition duration-200 hover:-translate-y-1 hover:border-[#25D366] hover:bg-[#103222]"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#25D366] text-white shadow-[0_10px_28px_rgba(37,211,102,0.45)] transition duration-200 group-hover:scale-105">
                  <WhatsAppLogoSvg className="h-9 w-9" />
                </span>
                <span className="text-sm font-extrabold text-white">
                  {siteSettings.whatsappLabel || 'WhatsApp'}
                </span>
              </a>

              {/* Facebook Logo Card */}
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#1877F2]/40 bg-[#0d1a33]/80 p-7 shadow-[0_12px_32px_rgba(24,119,242,0.16)] transition duration-200 hover:-translate-y-1 hover:border-[#1877F2] hover:bg-[#112447]"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1877F2] text-white shadow-[0_10px_28px_rgba(24,119,242,0.45)] transition duration-200 group-hover:scale-105">
                  <FacebookLogoSvg className="h-9 w-9" />
                </span>
                <span className="text-sm font-extrabold text-white">
                  {siteSettings.facebookLabel || 'Facebook'}
                </span>
              </a>
            </div>
          </div>
        )}

        {/* PRICING MODAL WITH BKASH & NAGAD PAYMENT SUBMISSION */}
        {activeModal === 'pricing' && (
          <div>
            <div className="text-center">
              <h2 className="text-2xl font-extrabold text-white">
                {siteSettings.plansModalHeading || 'Choose Your Plan'}
              </h2>
              <p className="mt-1 text-xs text-[#94a3b8]">
                {siteSettings.plansModalSubtitle ||
                  'Select a credit package & pay via bKash or Nagad (Personal)'}
              </p>
            </div>

            {/* bKash & Nagad Numbers Strip with Brand Icons */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e2136e]/40 bg-[#2a0c1b]/80 px-4 py-3">
                <div className="flex items-center gap-3">
                  <BkashIcon className="h-10 w-10" />
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#f472b6]">
                      bKash Personal (Send Money)
                    </div>
                    <div className="mt-0.5 font-mono text-base font-extrabold text-white">
                      {siteSettings.bkashNumber || '01887717674'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyPaymentNumber(
                      'bKash',
                      siteSettings.bkashNumber || '01887717674'
                    )
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#f472b6]/40 bg-[#e2136e]/25 px-3 text-xs font-bold text-white hover:bg-[#e2136e]/45"
                >
                  {copiedNum === 'bKash' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#f97316]/40 bg-[#2b1507]/80 px-4 py-3">
                <div className="flex items-center gap-3">
                  <NagadIcon className="h-10 w-10" />
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#fb923c]">
                      Nagad Personal (Send Money)
                    </div>
                    <div className="mt-0.5 font-mono text-base font-extrabold text-white">
                      {siteSettings.nagadNumber || '01401686658'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyPaymentNumber(
                      'Nagad',
                      siteSettings.nagadNumber || '01401686658'
                    )
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#fb923c]/40 bg-[#f97316]/25 px-3 text-xs font-bold text-white hover:bg-[#f97316]/45"
                >
                  {copiedNum === 'Nagad' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Plans Grid */}
            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {visiblePlans.map((plan) => {
                const isSelected = selectedPlan?.id === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      plan.popular
                        ? 'border-[#22d3ee] bg-[#0e1e33]/90 shadow-[0_0_25px_rgba(34,211,238,0.18)]'
                        : 'border-white/10 bg-[#0d1425]/90'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-white">
                          {plan.name}
                        </h3>
                        {plan.badge && (
                          <span className="rounded-full bg-[#22d3ee]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#22d3ee]">
                            {plan.badge}
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 flex items-baseline gap-1">
                        <span className="font-mono text-2xl font-extrabold text-[#4ade80]">
                          {plan.price}
                        </span>
                        <span className="text-xs font-bold text-[#94a3b8]">
                          {plan.currency} / {plan.validityLabel}
                        </span>
                      </div>

                      <p className="mt-1 text-[11px] text-[#94a3b8]">
                        {plan.subtitle}
                      </p>

                      <ul className="mt-3.5 space-y-1.5 text-[11.5px] text-[#e2e8f0]">
                        {plan.features.map((feat, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4ade80]" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={plan.price <= 0}
                      onClick={() => {
                        setSelectedPlan(plan);
                        setPaymentError(null);
                        setPaymentSuccess(null);
                      }}
                      className={`mt-4 h-9 w-full cursor-pointer rounded-xl text-xs font-extrabold transition ${
                        plan.price <= 0
                          ? 'cursor-default border border-white/10 bg-white/5 text-[#94a3b8]'
                          : isSelected
                            ? 'bg-[#4ade80] text-[#04131a]'
                            : 'bg-gradient-to-r from-[#0ea5e9] to-[#10b981] text-[#04131a] hover:brightness-110'
                      }`}
                    >
                      {plan.price <= 0
                        ? plan.buttonLabel || 'Free Plan'
                        : isSelected
                          ? 'Selected — Fill Details Below'
                          : plan.buttonLabel || 'Pay with bKash / Nagad'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Payment Verification Submission Form */}
            {selectedPlan && (
              <form
                onSubmit={handleSubmitPayment}
                className="mt-5 rounded-2xl border border-[#22d3ee]/35 bg-[#0a1324]/95 p-5"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#22d3ee]">
                      Submit Payment Verification — {selectedPlan.name} (
                      {selectedPlan.price} {selectedPlan.currency} · +
                      {selectedPlan.credits} Credits)
                    </h3>
                    <p className="text-[11px] text-[#94a3b8]">
                      {siteSettings.paymentInstructionNote}
                    </p>
                  </div>
                </div>

                {/* Method Toggle: bKash vs Nagad with Brand Icons */}
                <div className="mb-3.5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bKash')}
                    className={`flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-extrabold transition ${
                      paymentMethod === 'bKash'
                        ? 'border-[#e2136e] bg-[#e2136e]/25 text-white'
                        : 'border-white/12 bg-[#131d33] text-[#94a3b8]'
                    }`}
                  >
                    <BkashIcon className="h-5 w-5" />
                    <span>bKash Personal ({siteSettings.bkashNumber || '01887717674'})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Nagad')}
                    className={`flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-extrabold transition ${
                      paymentMethod === 'Nagad'
                        ? 'border-[#f97316] bg-[#f97316]/25 text-white'
                        : 'border-white/12 bg-[#131d33] text-[#94a3b8]'
                    }`}
                  >
                    <NagadIcon className="h-5 w-5" />
                    <span>Nagad Personal ({siteSettings.nagadNumber || '01401686658'})</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder={`Your ${paymentMethod} Sender Phone (e.g. 017xxxxxxxx)`}
                    required
                    className="h-10 rounded-xl border border-white/15 bg-[#131d33] px-3.5 text-xs text-white placeholder-[#94a3b8] outline-none focus:border-[#22d3ee]"
                  />
                  <input
                    type="text"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder={`${paymentMethod} Transaction ID (TrxID)`}
                    required
                    className="h-10 rounded-xl border border-white/15 bg-[#131d33] px-3.5 font-mono text-xs text-white placeholder-[#94a3b8] outline-none focus:border-[#22d3ee]"
                  />
                </div>

                {paymentError && (
                  <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200">
                    {paymentError}
                  </div>
                )}
                {paymentSuccess && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#4ade80]/40 bg-emerald-950/50 px-3.5 py-2 text-xs text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ade80]" />
                    <span>{paymentSuccess}</span>
                  </div>
                )}

                <div className="mt-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#0ea5e9] to-[#10b981] px-5 text-xs font-extrabold text-[#04131a] transition hover:brightness-110 disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Submit {paymentMethod} Payment for Verification</span>
                  </button>
                </div>
              </form>
            )}

            {/* User's Own Recent Payment Submissions */}
            {myPayments.length > 0 && (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#0d1424]/90 p-4">
                <div className="mb-2 text-xs font-bold text-[#94a3b8]">
                  Your Recent Payment Submissions
                </div>
                <div className="space-y-2">
                  {myPayments.slice(0, 5).map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#090f1d] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        {p.method === 'Nagad' ? (
                          <NagadIcon className="h-5 w-5" />
                        ) : (
                          <BkashIcon className="h-5 w-5" />
                        )}
                        <div>
                          <span className="font-bold text-white">
                            {p.planName} ({p.amount} {p.currency})
                          </span>{' '}
                          <span className="text-[#94a3b8]">
                            · {p.method} · TrxID:{' '}
                            <span className="font-mono text-[#f472b6]">
                              {p.trxId}
                            </span>
                          </span>
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          p.status === 'approved'
                            ? 'bg-emerald-500/20 text-[#4ade80]'
                            : p.status === 'rejected'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {p.status === 'approved'
                          ? '✓ Approved & Added'
                          : p.status === 'rejected'
                            ? '✕ Rejected'
                            : '⏳ Pending Verification'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
