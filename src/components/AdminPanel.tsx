import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Activity,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  KeyRound,
  Loader2,
  Lock,
  Palette,
  Pin,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  DEFAULT_PLANS,
  DEFAULT_SITE_SETTINGS,
  VALIDITY_PRESETS,
  type ActivityLogRecord,
  type PaymentRequestRecord,
  type SiteSettings,
  type SubscriptionPlanConfig,
  type UserProfileRecord,
} from '../types/site';
import {
  adminApplyUserCreditsAndValidity,
  adminApprovePaymentRequest,
  adminClearAllActivityLogs,
  adminDeleteActivityLog,
  adminDeleteUserRecord,
  adminLockAllNonAdminUsersPending,
  adminRejectPaymentRequest,
  adminSetUserApproved,
  adminSetUserRole,
  adminToggleBlockUser,
  adminTogglePinUser,
  formatValidityStatus,
  isSuperAdminEmail,
  saveSiteSettings,
  subscribeAllActivityLogs,
  subscribeAllPaymentRequests,
  subscribeAllUsers,
} from '../utils/firebaseService';
import { BkashIcon, NagadIcon } from './PaymentIcons';

interface AdminPanelProps {
  currentAdminEmail: string;
  siteSettings: SiteSettings;
  onClose: () => void;
}

type AdminTab = 'users' | 'payments' | 'logs' | 'settings';
type UserFilter = 'all' | 'pinned' | 'pending' | 'online';

function isOnlineRecently(u: UserProfileRecord): boolean {
  const ts = u.lastActiveAt?.toMillis?.();
  if (!ts) return false;
  return Date.now() - ts < 3 * 60 * 1000;
}

function formatDateTime(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

async function compressIconToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const url = canvas.toDataURL('image/png');
        resolve(url.length <= 95000 ? url : canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function AdminPanel({
  currentAdminEmail,
  siteSettings,
  onClose,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRequestRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Users tab state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [creditDrafts, setCreditDrafts] = useState<Record<string, string>>({});
  const [validityDrafts, setValidityDrafts] = useState<Record<string, number>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmLockAll, setConfirmLockAll] = useState(false);

  // Payments tab state
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);

  // Logs tab state
  const [logSearch, setLogSearch] = useState('');
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);

  // Settings tab draft state
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(siteSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [togglingGlobal, setTogglingGlobal] = useState(false);
  const iconInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftSettings(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    setLoading(true);
    let uDone = false;
    let pDone = false;
    let lDone = false;
    const checkDone = () => {
      if (uDone && pDone && lDone) setLoading(false);
    };

    const unsubUsers = subscribeAllUsers(
      (list) => {
        setUsers(list);
        uDone = true;
        checkDone();
      },
      (err) => {
        setErrorMsg(err.message);
        uDone = true;
        checkDone();
      }
    );

    const unsubPayments = subscribeAllPaymentRequests(
      (list) => {
        setPayments(list);
        pDone = true;
        checkDone();
      },
      (err) => {
        setErrorMsg(err.message);
        pDone = true;
        checkDone();
      }
    );

    const unsubLogs = subscribeAllActivityLogs(
      (list) => {
        setLogs(list);
        lDone = true;
        checkDone();
      },
      (err) => {
        setErrorMsg(err.message);
        lDone = true;
        checkDone();
      }
    );

    return () => {
      unsubUsers();
      unsubPayments();
      unsubLogs();
    };
  }, []);

  const flash = (msg: string) => {
    setFeedbackMsg(msg);
    setErrorMsg(null);
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  // KPIs
  const pendingApprovalCount = useMemo(
    () =>
      users.filter(
        (u) => !isSuperAdminEmail(u.email) && u.role !== 'admin' && u.approved === false
      ).length,
    [users]
  );
  const onlineNowCount = useMemo(
    () => users.filter((u) => isOnlineRecently(u)).length,
    [users]
  );
  const pinnedCount = useMemo(() => users.filter((u) => u.pinned).length, [users]);
  const pendingPaymentsCount = useMemo(
    () => payments.filter((p) => p.status === 'pending').length,
    [payments]
  );
  const adminCount = useMemo(
    () => users.filter((u) => isSuperAdminEmail(u.email) || u.role === 'admin').length,
    [users]
  );
  const totalScans = useMemo(
    () => users.reduce((sum, u) => sum + (Number(u.totalGenerated) || 0), 0),
    [users]
  );

  // Filtered & sorted users (Pinned first, then Super Admin, then active)
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (userFilter === 'pinned' && !u.pinned) return false;
        if (
          userFilter === 'pending' &&
          (isSuperAdminEmail(u.email) || u.role === 'admin' || u.approved !== false)
        ) {
          return false;
        }
        if (userFilter === 'online' && !isOnlineRecently(u)) return false;
        if (!q) return true;
        return (
          u.email.toLowerCase().includes(q) ||
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.lastQuerySummary || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aPin = a.pinned ? 1 : 0;
        const bPin = b.pinned ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        const aSuper = isSuperAdminEmail(a.email) ? 1 : 0;
        const bSuper = isSuperAdminEmail(b.email) ? 1 : 0;
        if (aSuper !== bSuper) return bSuper - aSuper;
        return (b.lastActiveAt?.toMillis?.() ?? 0) - (a.lastActiveAt?.toMillis?.() ?? 0);
      });
  }, [users, userSearch, userFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.userEmail.toLowerCase().includes(q) ||
        (l.action || '').toLowerCase().includes(q) ||
        (l.filename || '').toLowerCase().includes(q) ||
        (l.title || '').toLowerCase().includes(q) ||
        (l.platform || '').toLowerCase().includes(q)
    );
  }, [logs, logSearch]);

  // Quick live global toggles
  const handleQuickToggle = async (
    key: 'subscriptionsEnabled' | 'approvalRequired',
    nextVal: boolean
  ) => {
    setTogglingGlobal(true);
    try {
      const updated = { ...siteSettings, [key]: nextVal };
      await saveSiteSettings(updated, currentAdminEmail);
      flash(
        key === 'subscriptionsEnabled'
          ? `Subscriptions UI turned ${nextVal ? 'ON' : 'OFF'}.`
          : `New user approval set to ${nextVal ? 'Required' : 'Auto-Approve'}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update setting.');
    } finally {
      setTogglingGlobal(false);
    }
  };

  // User actions
  const runUserAction = async (uid: string, fn: () => Promise<void>, successText: string) => {
    setBusyUid(uid);
    setErrorMsg(null);
    try {
      await fn();
      flash(successText);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleApplyCreditsAndValidity = (u: UserProfileRecord) => {
    const rawCreds = creditDrafts[u.uid] ?? String(u.credits ?? 0);
    const nextCredits = Math.max(0, Math.floor(Number(rawCreds) || 0));
    const days = validityDrafts[u.uid] ?? u.validityDays ?? 0;
    const preset = VALIDITY_PRESETS.find((p) => p.days === days);
    const label = preset ? preset.label : days === 0 ? 'Unlimited' : `${days} Days`;
    void runUserAction(
      u.uid,
      () => adminApplyUserCreditsAndValidity(u, nextCredits, days, label),
      `Updated ${u.email}: ${nextCredits} credits · ${label}`
    );
  };

  const handlePlus100 = (u: UserProfileRecord) => {
    const base = Number(creditDrafts[u.uid] ?? u.credits ?? 0) || 0;
    const nextCredits = base + 100;
    const days = validityDrafts[u.uid] ?? u.validityDays ?? 0;
    const preset = VALIDITY_PRESETS.find((p) => p.days === days);
    const label = preset ? preset.label : days === 0 ? 'Unlimited' : `${days} Days`;
    setCreditDrafts((prev) => ({ ...prev, [u.uid]: String(nextCredits) }));
    void runUserAction(
      u.uid,
      () => adminApplyUserCreditsAndValidity(u, nextCredits, days, label),
      `Added +100 credits to ${u.email} (now ${nextCredits}).`
    );
  };

  const handleSendPasswordReset = (u: UserProfileRecord) => {
    void runUserAction(
      u.uid,
      async () => {
        await sendPasswordResetEmail(auth, u.email);
      },
      `Password reset email sent securely to ${u.email}.`
    );
  };

  const handleLockAllPending = async () => {
    if (!confirmLockAll) {
      setConfirmLockAll(true);
      window.setTimeout(() => setConfirmLockAll(false), 4500);
      return;
    }
    setConfirmLockAll(false);
    try {
      const count = await adminLockAllNonAdminUsersPending(users);
      flash(
        count > 0
          ? `Locked ${count} non-admin users to Pending Approval.`
          : 'All non-admin users are already pending.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to lock users.');
    }
  };

  // Payment actions
  const handlePaymentDecision = async (
    req: PaymentRequestRecord,
    approve: boolean
  ) => {
    setBusyPaymentId(req.id);
    setErrorMsg(null);
    try {
      if (approve) {
        await adminApprovePaymentRequest(req, currentAdminEmail);
        flash(
          `Approved ${req.method} TrxID ${req.trxId} — added +${req.credits} credits (${req.validityLabel}) to ${req.userEmail}.`
        );
      } else {
        await adminRejectPaymentRequest(req, currentAdminEmail);
        flash(`Rejected ${req.method} request from ${req.userEmail}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment update failed.');
    } finally {
      setBusyPaymentId(null);
    }
  };

  // Logs clear
  const handleClearAllLogs = async () => {
    if (!confirmClearLogs) {
      setConfirmClearLogs(true);
      window.setTimeout(() => setConfirmClearLogs(false), 4500);
      return;
    }
    setConfirmClearLogs(false);
    setClearingLogs(true);
    try {
      const deleted = await adminClearAllActivityLogs();
      flash(`Cleared ${deleted} activity logs.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to clear logs.');
    } finally {
      setClearingLogs(false);
    }
  };

  // Settings & Plans Editor helpers
  const updatePlan = (index: number, patch: Partial<SubscriptionPlanConfig>) => {
    setDraftSettings((prev) => {
      const nextPlans = [...(prev.plans || DEFAULT_PLANS)];
      nextPlans[index] = { ...nextPlans[index], ...patch };
      return { ...prev, plans: nextPlans };
    });
  };

  const handleUploadIcon = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressIconToDataUrl(file);
      setDraftSettings((prev) => ({ ...prev, siteIconUrl: dataUrl }));
      flash('Site icon ready! Click "Save & Publish Changes to Everyone" to apply.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process icon image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setErrorMsg(null);
    try {
      await saveSiteSettings(draftSettings, currentAdminEmail);
      flash('Site settings, WhatsApp message, bKash/Nagad numbers & plans published to everyone!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-5 sm:px-6">
      <div className="rounded-2xl border border-white/10 bg-[#080d1a]/95 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:p-6">
        {/* Top Title Header matching Images 6-9 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-[#22d3ee]" />
            <h1 className="text-base font-extrabold tracking-tight text-[#4ade80] sm:text-lg">
              Super Admin Control Center — ({currentAdminEmail})
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#10182b] px-3.5 text-xs font-bold text-[#4ade80] transition hover:border-[#4ade80]/60 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* 5 KPI Cards Row matching Images 6-9 */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-white/10 bg-[#0d1426] px-4 py-3.5">
            <div className="text-[11px] font-semibold text-[#4ade80]">Total Users</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#4ade80] tabular-nums">
              {users.length}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0d1426] px-4 py-3.5">
            <div className="text-[11px] font-semibold text-[#4ade80]">Pending Approval</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#4ade80] tabular-nums">
              {pendingApprovalCount}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0d1426] px-4 py-3.5">
            <div className="text-[11px] font-semibold text-[#4ade80]">Online Now</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#4ade80] tabular-nums">
              {onlineNowCount}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0d1426] px-4 py-3.5">
            <div className="text-[11px] font-semibold text-[#4ade80]">Pending bKash / Nagad</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#4ade80] tabular-nums">
              {pendingPaymentsCount}
            </div>
          </div>

          <div className="col-span-2 rounded-xl border border-white/10 bg-[#0d1426] px-4 py-3.5 sm:col-span-1">
            <div className="text-[11px] font-semibold text-[#4ade80]">
              Scans / Logs ({adminCount} Admins)
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#4ade80] tabular-nums">
              {totalScans} / {logs.length}
            </div>
          </div>
        </div>

        {/* 4 Navigation Tabs + 2 Live Right-Side Toggle Pills matching Images 6-9 */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-4 text-xs font-extrabold transition ${
                activeTab === 'users'
                  ? 'border-[#22d3ee] bg-gradient-to-r from-[#0e7490] to-[#0284c7] text-white shadow-[0_6px_20px_rgba(14,165,233,0.3)]'
                  : 'border-white/10 bg-[#0e1526] text-[#4ade80] hover:border-white/25'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Users &amp; Validity ({users.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-4 text-xs font-extrabold transition ${
                activeTab === 'payments'
                  ? 'border-[#22d3ee] bg-gradient-to-r from-[#0e7490] to-[#0284c7] text-white shadow-[0_6px_20px_rgba(14,165,233,0.3)]'
                  : 'border-white/10 bg-[#0e1526] text-[#4ade80] hover:border-white/25'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>bKash / Nagad Payments ({payments.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-4 text-xs font-extrabold transition ${
                activeTab === 'logs'
                  ? 'border-[#22d3ee] bg-gradient-to-r from-[#0e7490] to-[#0284c7] text-white shadow-[0_6px_20px_rgba(14,165,233,0.3)]'
                  : 'border-white/10 bg-[#0e1526] text-[#4ade80] hover:border-white/25'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Activity Logs ({logs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-4 text-xs font-extrabold transition ${
                activeTab === 'settings'
                  ? 'border-[#22d3ee] bg-gradient-to-r from-[#0e7490] to-[#0284c7] text-white shadow-[0_6px_20px_rgba(14,165,233,0.3)]'
                  : 'border-white/10 bg-[#0e1526] text-[#4ade80] hover:border-white/25'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Site, WhatsApp &amp; Plans</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={togglingGlobal}
              onClick={() =>
                void handleQuickToggle(
                  'subscriptionsEnabled',
                  !siteSettings.subscriptionsEnabled
                )
              }
              className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                siteSettings.subscriptionsEnabled !== false
                  ? 'border-emerald-500/45 bg-emerald-950/55 text-[#4ade80] hover:bg-emerald-900/50'
                  : 'border-white/15 bg-[#121a2d] text-[#94a3b8]'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>
                Subscriptions: {siteSettings.subscriptionsEnabled !== false ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              disabled={togglingGlobal}
              onClick={() =>
                void handleQuickToggle('approvalRequired', !siteSettings.approvalRequired)
              }
              className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                siteSettings.approvalRequired
                  ? 'border-amber-500/55 bg-amber-950/55 text-amber-300 hover:bg-amber-900/45'
                  : 'border-emerald-500/45 bg-emerald-950/55 text-[#4ade80]'
              }`}
            >
              {siteSettings.approvalRequired ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
              <span>
                Approval: {siteSettings.approvalRequired ? 'Required' : 'Auto'}
              </span>
            </button>
          </div>
        </div>

        {/* Inline Status Alerts */}
        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/55 px-4 py-2.5 text-xs font-medium text-rose-200">
            {errorMsg}
          </div>
        )}
        {feedbackMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#4ade80]/40 bg-emerald-950/55 px-4 py-2.5 text-xs font-semibold text-[#4ade80]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-[#94a3b8]">
            <Loader2 className="h-5 w-5 animate-spin text-[#22d3ee]" />
            <span>Loading live Firebase records...</span>
          </div>
        ) : (
          <div className="mt-5">
            {/* ==================== TAB 1: USERS & VALIDITY ==================== */}
            {activeTab === 'users' && (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search user email, name or last query..."
                        className="h-10 w-64 rounded-xl border border-white/12 bg-[#0d1426] pr-3 pl-9 text-xs text-[#e2e8f0] placeholder-[#64748b] outline-none focus:border-[#22d3ee]"
                      />
                    </div>

                    {(
                      [
                        ['all', `All (${users.length})`],
                        ['pinned', `Pinned (${pinnedCount})`],
                        ['pending', `Pending (${pendingApprovalCount})`],
                        ['online', `Online (${onlineNowCount})`],
                      ] as Array<[UserFilter, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setUserFilter(key)}
                        className={`h-9 cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                          userFilter === key
                            ? 'border-[#0ea5e9] bg-[#0ea5e9] text-white'
                            : 'border-white/12 bg-[#0d1426] text-[#4ade80] hover:border-white/25'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleLockAllPending()}
                    className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                      confirmLockAll
                        ? 'border-rose-400 bg-rose-600 text-white'
                        : 'border-amber-500/45 bg-amber-950/55 text-amber-300 hover:bg-amber-900/50'
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>
                      {confirmLockAll
                        ? 'Click Again to Lock All Non-Admins'
                        : 'Lock All Users (Pending)'}
                    </span>
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0b1121]">
                  <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#0d1529] text-[11px] font-extrabold tracking-wider text-[#4ade80] uppercase">
                        <th className="px-4 py-3">User &amp; Gmail</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3">Credits &amp; Validity</th>
                        <th className="px-3 py-3">Last Activity</th>
                        <th className="px-4 py-3">Actions (Credit / Validity / Access / Pin)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {filteredUsers.map((u) => {
                        const isSuper = isSuperAdminEmail(u.email);
                        const isRowAdmin = isSuper || u.role === 'admin';
                        const online = isOnlineRecently(u);
                        const validity = formatValidityStatus(u);
                        const isBusy = busyUid === u.uid;
                        const creditVal = creditDrafts[u.uid] ?? String(u.credits ?? 0);
                        const validDays = validityDrafts[u.uid] ?? u.validityDays ?? 0;

                        return (
                          <tr
                            key={u.uid}
                            className="align-top transition hover:bg-white/[0.02]"
                          >
                            {/* USER & GMAIL */}
                            <td className="px-4 py-3.5">
                              <div className="flex items-start gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#4ade80]/50 bg-[#131f38] text-xs font-extrabold text-[#4ade80]">
                                  {u.photoURL ? (
                                    <img
                                      src={u.photoURL}
                                      alt={u.displayName}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    (u.displayName || u.email || 'U').slice(0, 2).toUpperCase()
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-[#4ade80]">
                                      {u.displayName || 'Member'}
                                    </span>
                                    {u.pinned && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-[#22c55e]/40 bg-[#102c28] px-2 py-0.5 text-[10px] font-bold text-[#4ade80]">
                                        <Pin className="h-2.5 w-2.5" />
                                        Pinned
                                      </span>
                                    )}
                                    {isSuper ? (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-900/50 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                                        <Crown className="h-2.5 w-2.5" />
                                        Owner Admin
                                      </span>
                                    ) : isRowAdmin ? (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-900/50 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                                        <Crown className="h-2.5 w-2.5" />
                                        Admin
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="mt-0.5 text-[11.5px] text-[#86efac]/85">
                                    {u.email}
                                  </div>
                                  <div className="mt-1 text-[10px] text-[#64748b]">
                                    Auth: {u.authProvider || 'Google'}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* STATUS */}
                            <td className="px-3 py-3.5">
                              <div className="flex flex-col items-start gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                    online
                                      ? 'border-emerald-400/45 bg-emerald-950/60 text-[#4ade80]'
                                      : 'border-amber-400/35 bg-amber-950/40 text-amber-200'
                                  }`}
                                >
                                  <span
                                    className={`h-2 w-2 rounded-full ${
                                      online ? 'bg-[#4ade80]' : 'bg-amber-200'
                                    }`}
                                  />
                                  {online ? 'Using Now' : 'Offline'}
                                </span>

                                {u.blocked ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-950/60 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
                                    <Ban className="h-3 w-3" />
                                    Blocked
                                  </span>
                                ) : u.approved === false && !isRowAdmin ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/45 bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                                    <Clock className="h-3 w-3" />
                                    Pending
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-bold text-[#4ade80]">
                                    <Check className="h-3 w-3" />
                                    Approved
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* CREDITS & VALIDITY */}
                            <td className="px-3 py-3.5">
                              <div className="font-mono text-sm font-extrabold text-[#4ade80] tabular-nums">
                                {Number(u.credits ?? 0).toLocaleString()}{' '}
                                <span className="text-xs font-semibold">left</span>
                              </div>
                              <div
                                className={`mt-0.5 text-[11px] font-semibold ${
                                  validity.expired ? 'text-rose-400' : 'text-[#22d3ee]'
                                }`}
                              >
                                {validity.label} · {validity.expiryText}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#4ade80]/80">
                                Plan: {u.planName || 'Free'} · Scans: {u.totalGenerated ?? 0}
                              </div>
                            </td>

                            {/* LAST ACTIVITY */}
                            <td className="max-w-[190px] px-3 py-3.5">
                              <div className="text-[11px] text-[#86efac]/90">
                                {formatDateTime(u.lastActiveAt || u.lastLoginAt)}
                              </div>
                              <div className="mt-1 truncate text-[11px] font-medium text-[#22d3ee]">
                                Last: {u.lastQuerySummary || '—'}
                              </div>
                            </td>

                            {/* ACTIONS */}
                            <td className="px-4 py-3.5">
                              <div className="flex flex-col gap-2">
                                {/* Action Row 1: Pin / Admin / Approve / Block / Reset Pass */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void runUserAction(
                                        u.uid,
                                        () => adminTogglePinUser(u, !u.pinned),
                                        `${u.pinned ? 'Unpinned' : 'Pinned'} ${u.email}.`
                                      )
                                    }
                                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#0ea5e9] px-2.5 text-[11px] font-extrabold text-white transition hover:brightness-110 disabled:opacity-50"
                                  >
                                    <Pin className="h-3 w-3" />
                                    <span>{u.pinned ? 'Unpin' : 'Pin'}</span>
                                  </button>

                                  {!isSuper && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void runUserAction(
                                            u.uid,
                                            () =>
                                              adminSetUserRole(
                                                u,
                                                !isRowAdmin,
                                                currentAdminEmail
                                              ),
                                            isRowAdmin
                                              ? `Removed Admin from ${u.email}.`
                                              : `Promoted ${u.email} to Admin.`
                                          )
                                        }
                                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-purple-400/40 bg-purple-900/50 px-2.5 text-[11px] font-bold text-purple-200 transition hover:bg-purple-800/60 disabled:opacity-50"
                                      >
                                        <Crown className="h-3 w-3" />
                                        <span>{isRowAdmin ? 'Remove Admin' : 'Make Admin'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void runUserAction(
                                            u.uid,
                                            () =>
                                              adminSetUserApproved(
                                                u,
                                                u.approved === false
                                              ),
                                            u.approved === false
                                              ? `Approved ${u.email}.`
                                              : `Moved ${u.email} to Pending Approval.`
                                          )
                                        }
                                        className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition disabled:opacity-50 ${
                                          u.approved === false
                                            ? 'border-emerald-400/50 bg-emerald-600 text-white hover:brightness-110'
                                            : 'border-amber-500/45 bg-amber-950/60 text-amber-300 hover:bg-amber-900/50'
                                        }`}
                                      >
                                        {u.approved === false ? (
                                          <>
                                            <Check className="h-3 w-3" />
                                            <span>Approve</span>
                                          </>
                                        ) : (
                                          <>
                                            <Clock className="h-3 w-3" />
                                            <span>Pending</span>
                                          </>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void runUserAction(
                                            u.uid,
                                            () => adminToggleBlockUser(u, !u.blocked),
                                            u.blocked
                                              ? `Unblocked ${u.email}.`
                                              : `Blocked ${u.email}.`
                                          )
                                        }
                                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2.5 text-[11px] font-bold text-rose-300 transition hover:bg-rose-900/60 disabled:opacity-50"
                                      >
                                        <Ban className="h-3 w-3" />
                                        <span>{u.blocked ? 'Unblock' : 'Block'}</span>
                                      </button>
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleSendPasswordReset(u)}
                                    title="Send secure Firebase password reset link to user's Gmail"
                                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-[#141f35] px-2.5 text-[11px] font-bold text-[#cbd5e1] transition hover:border-[#22d3ee] hover:text-white disabled:opacity-50"
                                  >
                                    <KeyRound className="h-3 w-3" />
                                    <span>Reset Pass</span>
                                  </button>
                                </div>

                                {/* Action Row 2: Credits input + Validity dropdown + Set & Apply + +100 */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    value={creditVal}
                                    onChange={(e) =>
                                      setCreditDrafts((prev) => ({
                                        ...prev,
                                        [u.uid]: e.target.value,
                                      }))
                                    }
                                    className="h-8 w-24 rounded-lg border border-white/15 bg-[#0e1628] px-2.5 font-mono text-xs font-bold text-[#4ade80] outline-none focus:border-[#22d3ee]"
                                  />

                                  <select
                                    value={validDays}
                                    onChange={(e) =>
                                      setValidityDrafts((prev) => ({
                                        ...prev,
                                        [u.uid]: Number(e.target.value),
                                      }))
                                    }
                                    className="h-8 rounded-lg border border-white/15 bg-[#0e1628] px-2 text-xs font-semibold text-[#4ade80] outline-none focus:border-[#22d3ee]"
                                  >
                                    {VALIDITY_PRESETS.map((p) => (
                                      <option
                                        key={p.days}
                                        value={p.days}
                                        className="bg-[#0e1628] text-white"
                                      >
                                        {p.label}
                                      </option>
                                    ))}
                                  </select>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleApplyCreditsAndValidity(u)}
                                    className="h-8 cursor-pointer rounded-lg bg-[#0ea5e9] px-3 text-[11px] font-extrabold text-white transition hover:brightness-110 disabled:opacity-50"
                                  >
                                    Set &amp; Apply
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handlePlus100(u)}
                                    className="h-8 cursor-pointer rounded-lg border border-emerald-500/45 bg-emerald-950/60 px-2.5 font-mono text-[11px] font-extrabold text-[#4ade80] transition hover:bg-emerald-900/60 disabled:opacity-50"
                                  >
                                    +100
                                  </button>

                                  {!isSuper && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        if (confirmDeleteUid !== u.uid) {
                                          setConfirmDeleteUid(u.uid);
                                          window.setTimeout(
                                            () =>
                                              setConfirmDeleteUid((prev) =>
                                                prev === u.uid ? null : prev
                                              ),
                                            4000
                                          );
                                          return;
                                        }
                                        setConfirmDeleteUid(null);
                                        void runUserAction(
                                          u.uid,
                                          () => adminDeleteUserRecord(u),
                                          `Deleted user record for ${u.email}.`
                                        );
                                      }}
                                      className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition disabled:opacity-50 ${
                                        confirmDeleteUid === u.uid
                                          ? 'border-rose-400 bg-rose-600 text-white'
                                          : 'border-rose-500/35 bg-rose-950/50 text-rose-300 hover:bg-rose-900/60'
                                      }`}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      <span>
                                        {confirmDeleteUid === u.uid ? 'Confirm?' : 'Delete'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredUsers.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-[#64748b]">
                            No users match your current search/filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: BKASH / NAGAD PAYMENTS ==================== */}
            {activeTab === 'payments' && (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1426] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-2 text-[#4ade80]">
                      <BkashIcon className="h-6 w-6" />
                      <span>
                        bKash Personal:{' '}
                        <span className="font-mono text-[#f472b6]">
                          {siteSettings.bkashNumber || '01887717674'}
                        </span>
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-2 text-[#4ade80]">
                      <NagadIcon className="h-6 w-6" />
                      <span>
                        Nagad Personal:{' '}
                        <span className="font-mono text-[#fb923c]">
                          {siteSettings.nagadNumber || '01401686658'}
                        </span>
                      </span>
                    </span>
                  </div>

                  <span
                    className={`rounded-lg border px-3 py-1 text-xs font-bold ${
                      siteSettings.subscriptionsEnabled !== false
                        ? 'border-emerald-500/45 bg-emerald-950/60 text-[#4ade80]'
                        : 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                    }`}
                  >
                    {siteSettings.subscriptionsEnabled !== false
                      ? '✓ Subscription UI Enabled'
                      : '✕ Subscription UI Hidden'}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0b1121]">
                  <table className="w-full min-w-[860px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#0d1529] text-[11px] font-extrabold tracking-wider text-[#4ade80] uppercase">
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">User &amp; Gmail</th>
                        <th className="px-4 py-3">Plan &amp; Credits</th>
                        <th className="px-4 py-3">Method, Phone &amp; TrxID</th>
                        <th className="px-4 py-3">Status / Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {payments.map((p) => {
                        const busy = busyPaymentId === p.id;
                        return (
                          <tr key={p.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3.5 text-[#86efac]/85">
                              {formatDateTime(p.createdAt)}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="font-bold text-[#4ade80]">{p.userName}</div>
                              <div className="text-[11px] text-[#86efac]/80">{p.userEmail}</div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="font-bold text-[#4ade80]">
                                {p.planName} — {p.currency === 'Tk' ? '৳' : p.currency}
                                {p.amount}
                              </div>
                              <div className="text-[11px] font-semibold text-[#22d3ee]">
                                +{p.credits} Credits · Validity: {p.validityLabel}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                {p.method === 'Nagad' ? (
                                  <NagadIcon className="h-5 w-5" />
                                ) : (
                                  <BkashIcon className="h-5 w-5" />
                                )}
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                    p.method === 'Nagad'
                                      ? 'bg-[#f97316]/25 text-[#fb923c]'
                                      : 'bg-[#e2136e]/25 text-[#f472b6]'
                                  }`}
                                >
                                  {p.method}
                                </span>
                                <span className="font-mono font-extrabold text-[#f472b6]">
                                  {p.trxId}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#86efac]/85">
                                Phone: {p.senderPhone}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              {p.status === 'pending' ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handlePaymentDecision(p, true)}
                                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#10b981] px-3 text-[11px] font-extrabold text-[#04131a] transition hover:brightness-110 disabled:opacity-50"
                                  >
                                    {busy ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5" />
                                    )}
                                    <span>Approve &amp; Add</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handlePaymentDecision(p, false)}
                                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/60 px-3 text-[11px] font-bold text-rose-300 transition hover:bg-rose-900/60 disabled:opacity-50"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </div>
                              ) : p.status === 'approved' ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/45 bg-emerald-950/60 px-3 py-1 text-[11px] font-bold text-[#4ade80]">
                                  <Check className="h-3 w-3" />
                                  Approved &amp; Added
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-950/60 px-3 py-1 text-[11px] font-bold text-rose-300">
                                  <X className="h-3 w-3" />
                                  Rejected
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {payments.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-[#64748b]">
                            No bKash or Nagad payment submissions yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ==================== TAB 3: ACTIVITY LOGS ==================== */}
            {activeTab === 'logs' && (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter logs by Gmail, filename, or action..."
                      className="h-10 w-72 rounded-xl border border-white/12 bg-[#0d1426] pr-3 pl-9 text-xs text-[#e2e8f0] placeholder-[#64748b] outline-none focus:border-[#22d3ee]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={clearingLogs || logs.length === 0}
                    onClick={() => void handleClearAllLogs()}
                    className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition disabled:opacity-45 ${
                      confirmClearLogs
                        ? 'border-rose-400 bg-rose-600 text-white'
                        : 'border-rose-500/45 bg-rose-950/60 text-rose-300 hover:bg-rose-900/60'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {confirmClearLogs ? 'Click Again to Confirm Clear' : 'Clear All Logs'}
                    </span>
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0b1121]">
                  <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#0d1529] text-[11px] font-extrabold tracking-wider text-[#4ade80] uppercase">
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">User Gmail</th>
                        <th className="px-4 py-3">Action</th>
                        <th className="px-4 py-3">Filename / Query</th>
                        <th className="px-4 py-3">Asset Preview &amp; Metadata</th>
                        <th className="px-4 py-3 text-right">Credits</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {filteredLogs.map((log) => {
                        const isAuth = log.mode === 'auth';
                        const actionLabel =
                          log.action ||
                          (log.mode === 'metadata'
                            ? `Metadata (${log.platform})`
                            : log.mode === 'prompt'
                              ? 'Image to Prompt'
                              : 'Google Login');

                        return (
                          <tr key={log.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3 text-[#86efac]/85">
                              {formatDateTime(log.createdAt)}
                            </td>
                            <td className="px-4 py-3 font-semibold text-[#4ade80]">
                              {log.userEmail}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                  isAuth
                                    ? 'border-amber-500/45 bg-amber-950/55 text-amber-300'
                                    : log.mode === 'prompt'
                                      ? 'border-purple-400/45 bg-purple-950/55 text-purple-200'
                                      : 'border-cyan-400/45 bg-cyan-950/55 text-cyan-200'
                                }`}
                              >
                                {actionLabel}
                              </span>
                            </td>
                            <td className="max-w-[220px] truncate px-4 py-3 font-semibold text-[#22d3ee]">
                              {log.filename || '—'}
                            </td>
                            <td className="max-w-[320px] px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                {log.thumbnailDataUrl && (
                                  <img
                                    src={log.thumbnailDataUrl}
                                    alt={log.filename}
                                    className="h-9 w-9 shrink-0 rounded-md border border-white/15 object-cover"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="truncate text-[#4ade80]">
                                    {log.title || log.keywordsPreview || '—'}
                                  </div>
                                  {!isAuth && log.keywordsCount > 0 && (
                                    <div className="truncate text-[10.5px] text-[#64748b]">
                                      {log.keywordsCount} keywords · {log.category || log.platform}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <span className="font-mono font-bold text-[#4ade80]">
                                  {log.creditsUsed ?? (isAuth ? 0 : 1)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void adminDeleteActivityLog(log.id)}
                                  title="Delete log"
                                  className="cursor-pointer text-[#64748b] transition hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredLogs.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-[#64748b]">
                            No activity logs recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ==================== TAB 4: SITE, WHATSAPP & PLANS ==================== */}
            {activeTab === 'settings' && (
              <div className="space-y-5">
                {/* 3-Column Branding / Login / Dropzone & Social Cards (Exact Images 9-10) */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {/* Col 1: Site Icon & Brand Name */}
                  <div className="space-y-3.5 rounded-2xl border border-white/10 bg-[#0d1426] p-5">
                    <h3 className="text-sm font-extrabold text-[#4ade80]">
                      Site Icon &amp; Brand Name
                    </h3>

                    <div className="flex items-center gap-3">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-[#4ade80] bg-[#131d33]">
                        {draftSettings.siteIconUrl ? (
                          <img
                            src={draftSettings.siteIconUrl}
                            alt="Site Icon"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-sm font-extrabold text-[#4ade80]">
                            JN
                          </div>
                        )}
                      </div>
                      <input
                        ref={iconInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadIcon}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => iconInputRef.current?.click()}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0ea5e9] px-3.5 text-xs font-extrabold text-white transition hover:brightness-110"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Site Icon</span>
                      </button>
                    </div>

                    <Field label="Site Icon Image URL">
                      <input
                        type="text"
                        value={draftSettings.siteIconUrl}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, siteIconUrl: e.target.value })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Browser Tab Title (<title>)">
                      <input
                        type="text"
                        value={draftSettings.browserTabTitle}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            browserTabTitle: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Brand Part 1">
                        <input
                          type="text"
                          value={draftSettings.brandPart1}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              brandPart1: e.target.value,
                              brandName: `${e.target.value} ${draftSettings.brandPart2}`.trim(),
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="Brand Part 2">
                        <input
                          type="text"
                          value={draftSettings.brandPart2}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              brandPart2: e.target.value,
                              brandName: `${draftSettings.brandPart1} ${e.target.value}`.trim(),
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>

                    <Field label="Header Badge Text">
                      <input
                        type="text"
                        value={draftSettings.headerBadgeText}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            headerBadgeText: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>
                  </div>

                  {/* Col 2: Login & WhatsApp Message */}
                  <div className="space-y-3.5 rounded-2xl border border-white/10 bg-[#0d1426] p-5">
                    <h3 className="text-sm font-extrabold text-[#4ade80]">
                      Login &amp; WhatsApp Message
                    </h3>

                    <Field label="Login Card Heading">
                      <input
                        type="text"
                        value={draftSettings.loginHeading}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, loginHeading: e.target.value })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Login Card Subtitle">
                      <input
                        type="text"
                        value={draftSettings.loginSubtitle}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, loginSubtitle: e.target.value })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Google Promo Text">
                      <input
                        type="text"
                        value={draftSettings.welcomeBonusText}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            welcomeBonusText: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Default Free Credits">
                        <input
                          type="number"
                          min={0}
                          value={draftSettings.defaultFreeCredits}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              defaultFreeCredits: Number(e.target.value) || 0,
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="Default Validity (Days)">
                        <input
                          type="number"
                          min={0}
                          value={draftSettings.defaultValidityDays}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              defaultValidityDays: Number(e.target.value) || 0,
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>

                    <Field label="WhatsApp Custom Support Message">
                      <textarea
                        rows={4}
                        value={draftSettings.whatsappCustomMessage}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            whatsappCustomMessage: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-white/12 bg-[#0a1020] p-3 text-xs text-[#4ade80] outline-none focus:border-[#22d3ee]"
                      />
                      <div className="mt-1 text-[10.5px] text-[#4ade80]/70">
                        Placeholders: {'{name}'}, {'{email}'}, {'{credits}'}, {'{plan}'},{' '}
                        {'{status}'}
                      </div>
                    </Field>
                  </div>

                  {/* Col 3: Workspace Dropzone & Social Links */}
                  <div className="space-y-3.5 rounded-2xl border border-white/10 bg-[#0d1426] p-5">
                    <h3 className="text-sm font-extrabold text-[#4ade80]">
                      Workspace &amp; Social Links
                    </h3>

                    <Field label="Dropzone Title">
                      <input
                        type="text"
                        value={draftSettings.dropzoneTitle}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, dropzoneTitle: e.target.value })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Dropzone Privacy Text">
                      <input
                        type="text"
                        value={draftSettings.dropzonePrivacyText}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            dropzonePrivacyText: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Dropzone Footer Note">
                      <input
                        type="text"
                        value={draftSettings.dropzoneFooterText}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            dropzoneFooterText: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Top Announcement Banner (Optional)">
                      <input
                        type="text"
                        value={draftSettings.announcementText}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            announcementText: e.target.value,
                          })
                        }
                        placeholder="Leave empty to hide banner..."
                        className={INPUT_CLS}
                      />
                    </Field>

                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="WhatsApp Label">
                        <input
                          type="text"
                          value={draftSettings.whatsappLabel}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              whatsappLabel: e.target.value,
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="WhatsApp URL">
                        <input
                          type="text"
                          value={draftSettings.whatsappUrl}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              whatsappUrl: e.target.value,
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Facebook Label">
                        <input
                          type="text"
                          value={draftSettings.facebookLabel}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              facebookLabel: e.target.value,
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="Facebook URL">
                        <input
                          type="text"
                          value={draftSettings.facebookUrl}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              facebookUrl: e.target.value,
                            })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>
                  </div>
                </div>

                {/* Subscription & bKash / Nagad Plans Editor (Exact Images 10-11) */}
                <div className="rounded-2xl border border-white/10 bg-[#0d1426] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-extrabold text-[#4ade80]">
                      Subscription &amp; bKash / Nagad Plans Editor
                    </h3>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#4ade80]">
                        <input
                          type="checkbox"
                          checked={draftSettings.subscriptionsEnabled}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              subscriptionsEnabled: e.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-[#10b981]"
                        />
                        <span>Enabled</span>
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            plans: DEFAULT_PLANS,
                          }))
                        }
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a1020] px-3 text-xs font-bold text-[#4ade80] hover:border-[#4ade80]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset Plans Only</span>
                      </button>
                    </div>
                  </div>

                  {/* Top Payment Settings Grid */}
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Field label="Plans Button Name">
                      <input
                        type="text"
                        value={draftSettings.plansButtonName}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            plansButtonName: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="bKash Number (Personal)">
                      <input
                        type="text"
                        value={draftSettings.bkashNumber}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, bkashNumber: e.target.value })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Nagad Number (Personal)">
                      <input
                        type="text"
                        value={draftSettings.nagadNumber}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, nagadNumber: e.target.value })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Payment Instruction Note">
                      <input
                        type="text"
                        value={draftSettings.paymentInstructionNote}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            paymentInstructionNote: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Plans Modal Heading">
                      <input
                        type="text"
                        value={draftSettings.plansModalHeading}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            plansModalHeading: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>

                    <Field label="Plans Modal Subtitle">
                      <input
                        type="text"
                        value={draftSettings.plansModalSubtitle}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            plansModalSubtitle: e.target.value,
                          })
                        }
                        className={INPUT_CLS}
                      />
                    </Field>
                  </div>

                  {/* 4 Editable Plan Cards matching Image 11 */}
                  <div className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
                    {(draftSettings.plans || DEFAULT_PLANS).map((plan, idx) => (
                      <div
                        key={plan.id}
                        className={`space-y-2.5 rounded-2xl border p-4 ${
                          plan.popular
                            ? 'border-[#22d3ee] bg-[#0a172b]'
                            : 'border-white/10 bg-[#090f1e]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#22d3ee]">
                            Plan #{idx + 1}: {plan.name}
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[#4ade80]">
                            <input
                              type="checkbox"
                              checked={plan.show}
                              onChange={(e) => updatePlan(idx, { show: e.target.checked })}
                              className="h-3.5 w-3.5 accent-[#0ea5e9]"
                            />
                            <span>Show</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={plan.name}
                            onChange={(e) => updatePlan(idx, { name: e.target.value })}
                            placeholder="Plan Name"
                            className={SMALL_INPUT_CLS}
                          />
                          <input
                            type="text"
                            value={plan.badge}
                            onChange={(e) => updatePlan(idx, { badge: e.target.value })}
                            placeholder="Badge (e.g. PRO)"
                            className={SMALL_INPUT_CLS}
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="number"
                            min={0}
                            value={plan.price}
                            onChange={(e) =>
                              updatePlan(idx, { price: Number(e.target.value) || 0 })
                            }
                            placeholder="Price"
                            className={SMALL_INPUT_CLS}
                          />
                          <input
                            type="text"
                            value={plan.currency}
                            onChange={(e) => updatePlan(idx, { currency: e.target.value })}
                            placeholder="Tk"
                            className={SMALL_INPUT_CLS}
                          />
                          <input
                            type="number"
                            min={0}
                            value={plan.credits}
                            onChange={(e) =>
                              updatePlan(idx, { credits: Number(e.target.value) || 0 })
                            }
                            placeholder="Credits"
                            className={SMALL_INPUT_CLS}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={plan.validityDays}
                            onChange={(e) => {
                              const days = Number(e.target.value);
                              const match = VALIDITY_PRESETS.find((v) => v.days === days);
                              updatePlan(idx, {
                                validityDays: days,
                                validityLabel: match?.label || `${days} Days`,
                              });
                            }}
                            className={SMALL_INPUT_CLS}
                          >
                            {VALIDITY_PRESETS.map((v) => (
                              <option
                                key={v.days}
                                value={v.days}
                                className="bg-[#0a1020] text-white"
                              >
                                {v.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={plan.validityLabel}
                            onChange={(e) =>
                              updatePlan(idx, { validityLabel: e.target.value })
                            }
                            placeholder="Validity label"
                            className={SMALL_INPUT_CLS}
                          />
                        </div>

                        <input
                          type="text"
                          value={plan.subtitle}
                          onChange={(e) => updatePlan(idx, { subtitle: e.target.value })}
                          placeholder="Short subtitle"
                          className={SMALL_INPUT_CLS}
                        />

                        <textarea
                          rows={4}
                          value={(plan.features || []).join('\n')}
                          onChange={(e) =>
                            updatePlan(idx, {
                              features: e.target.value.split('\n'),
                            })
                          }
                          placeholder="One feature per line..."
                          className="w-full rounded-lg border border-white/12 bg-[#0d1527] p-2.5 text-[11.5px] leading-relaxed text-[#4ade80] outline-none focus:border-[#22d3ee]"
                        />

                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={plan.buttonLabel}
                            onChange={(e) =>
                              updatePlan(idx, { buttonLabel: e.target.value })
                            }
                            placeholder="Button Label"
                            className={`${SMALL_INPUT_CLS} flex-1`}
                          />
                          <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[#4ade80]">
                            <input
                              type="checkbox"
                              checked={plan.popular}
                              onChange={(e) => updatePlan(idx, { popular: e.target.checked })}
                              className="h-3.5 w-3.5 accent-[#22d3ee]"
                            />
                            <span>Popular</span>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bottom Reset & Save Buttons matching Image 11 */}
                <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setDraftSettings(DEFAULT_SITE_SETTINGS)}
                    className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/60 px-5 text-xs font-extrabold text-rose-200 transition hover:bg-rose-900/60"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Reset Defaults</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => void handleSaveSettings()}
                    className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/75 px-6 text-xs font-extrabold text-[#4ade80] shadow-[0_8px_24px_rgba(16,185,129,0.22)] transition hover:bg-emerald-900/75 disabled:opacity-55"
                  >
                    {savingSettings ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Save &amp; Publish Changes to Everyone</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const INPUT_CLS =
  'h-9 w-full rounded-xl border border-white/12 bg-[#0a1020] px-3 text-xs font-medium text-[#4ade80] outline-none transition focus:border-[#22d3ee]';

const SMALL_INPUT_CLS =
  'h-8 w-full rounded-lg border border-white/12 bg-[#0d1527] px-2.5 text-[11.5px] font-medium text-[#4ade80] outline-none transition focus:border-[#22d3ee]';

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-bold text-[#4ade80]">
        {label}
      </label>
      {children}
    </div>
  );
}
