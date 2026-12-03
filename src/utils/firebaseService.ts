import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  SUPER_ADMIN_EMAIL,
} from '../firebase';
import {
  DEFAULT_PLANS,
  DEFAULT_SITE_SETTINGS,
  type ActivityLogRecord,
  type PaymentMethod,
  type PaymentRequestRecord,
  type SiteSettings,
  type SubscriptionPlanConfig,
  type UserProfileRecord,
} from '../types/site';
import type { AssetKind, StudioMode } from '../types/studio';

function truncate(val: string | null | undefined, max: number): string {
  const s = (val ?? '').trim();
  return s.length > max ? s.slice(0, max) : s;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

function computeValidityExpiry(days: number): Timestamp | null {
  if (!days || days <= 0) return null; // Unlimited
  return Timestamp.fromMillis(Date.now() + days * 24 * 60 * 60 * 1000);
}

export function formatValidityStatus(profile: UserProfileRecord | null): {
  expired: boolean;
  label: string;
  expiryText: string;
} {
  if (!profile) {
    return { expired: false, label: 'Free', expiryText: '' };
  }
  const days = profile.validityDays ?? 0;
  const label = profile.validityLabel || (days === 0 ? 'Unlimited' : `${days} Days`);
  if (days === 0 || !profile.validityExpiresAt) {
    return {
      expired: false,
      label: label || 'Unlimited',
      expiryText: 'Lifetime (Unlimited)',
    };
  }
  const expMs = profile.validityExpiresAt.toMillis();
  const remainingMs = expMs - Date.now();
  const daysLeft = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  const dateStr = profile.validityExpiresAt.toDate().toLocaleDateString();
  if (remainingMs <= 0) {
    return {
      expired: true,
      label,
      expiryText: `Expired on ${dateStr}`,
    };
  }
  return {
    expired: false,
    label,
    expiryText: `Exp: ${dateStr} (${daysLeft}d left)`,
  };
}

/**
 * Creates or refreshes the authenticated user's profile in /users/{uid}.
 * Enforces approvalRequired setting for new non-admin users.
 */
export async function syncUserProfileOnLogin(
  user: User,
  settings: SiteSettings
): Promise<{ profile: UserProfileRecord; isNewLoginLog: boolean }> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const email = truncate(user.email, 254);
  const displayName = truncate(
    user.displayName || email.split('@')[0] || 'User',
    120
  );
  const photoURL = truncate(user.photoURL || '', 1000);
  const isSuper = isSuperAdminEmail(email);
  const hasGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  const authProvider = hasGoogle ? 'Google' : 'Gmail & Password';

  try {
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const initialCredits = isSuper
        ? 999999
        : Math.max(0, Math.min(100000, Math.floor(settings.defaultFreeCredits ?? 20)));
      const initialDays = isSuper ? 0 : settings.defaultValidityDays ?? 10;
      const initialLabel = isSuper
        ? 'Unlimited'
        : initialDays > 0
          ? `${initialDays} Days`
          : 'Unlimited';

      const newDoc = {
        uid: user.uid,
        email,
        displayName,
        photoURL,
        role: isSuper ? ('admin' as const) : ('user' as const),
        approved: isSuper ? true : !settings.approvalRequired,
        blocked: false,
        pinned: isSuper,
        credits: initialCredits,
        totalGenerated: 0,
        planName: isSuper ? 'Owner Admin' : 'Free',
        validityDays: initialDays,
        validityLabel: initialLabel,
        validityExpiresAt: computeValidityExpiry(initialDays),
        authProvider,
        lastQuerySummary: 'Account Created',
        lastLoginAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newDoc);
      const createdSnap = await getDoc(userRef);
      return {
        profile: createdSnap.data() as UserProfileRecord,
        isNewLoginLog: true,
      };
    }

    const existing = snap.data() as UserProfileRecord;

    if (!existing.blocked || isSuper) {
      const updates: Record<string, unknown> = {
        displayName: existing.displayName || displayName,
        photoURL: photoURL || existing.photoURL || '',
        authProvider,
        lastLoginAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (isSuper) {
        updates.role = 'admin';
        updates.blocked = false;
        updates.approved = true;
      }
      await updateDoc(userRef, updates);
    }

    const freshSnap = await getDoc(userRef);
    return {
      profile: (freshSnap.data() as UserProfileRecord) || existing,
      isNewLoginLog: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function logAuthLoginActivity(user: User): Promise<void> {
  const hasGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  const logId = makeDocId('auth');
  const path = `activity_logs/${logId}`;
  try {
    await setDoc(doc(db, 'activity_logs', logId), {
      userId: user.uid,
      userEmail: truncate(user.email, 254),
      action: hasGoogle ? 'Google Login' : 'Gmail Login',
      mode: 'auth',
      platform: hasGoogle ? 'Google Auth' : 'Verified Gmail',
      filename: 'Signed In (Verified)',
      assetKind: 'image',
      thumbnailDataUrl: '',
      title: 'Signed In (Verified)',
      keywordsPreview: hasGoogle
        ? 'Authenticated via Google'
        : 'Authenticated via Verified Gmail & Password',
      keywordsCount: 0,
      category: 'Auth',
      creditsUsed: 0,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Login activity log skipped:', path, error);
  }
}

export function subscribeOwnUserProfile(
  uid: string,
  onData: (profile: UserProfileRecord | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfileRecord) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function checkIsPromotedAdmin(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function touchUserHeartbeat(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Heartbeat skipped:', error);
  }
}

export async function deductUserCreditAndIncrementUsage(
  uid: string,
  currentCredits: number,
  _currentTotalGenerated: number,
  isAdminUser: boolean,
  lastQuerySummary: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...(isAdminUser || currentCredits <= 0 ? {} : { credits: increment(-1) }),
      totalGenerated: increment(1),
      lastQuerySummary: truncate(lastQuerySummary, 240),
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTinyThumbnailDataUrl(
  sourceUrl: string | null
): Promise<string> {
  if (!sourceUrl) return '';
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxDim = 160;
        const scale = Math.min(
          1,
          maxDim / Math.max(img.width || 1, img.height || 1)
        );
        const w = Math.max(1, Math.round((img.width || maxDim) * scale));
        const h = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        resolve(dataUrl.length <= 75000 ? dataUrl : '');
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = sourceUrl;
  });
}

export async function logGenerationActivity(
  user: User,
  payload: {
    mode: StudioMode;
    platform: string;
    filename: string;
    assetKind: AssetKind;
    thumbnailDataUrl: string;
    title: string;
    keywordsPreview: string;
    keywordsCount: number;
    category: string;
    creditsUsed: number;
  }
): Promise<void> {
  const logId = makeDocId('log');
  const path = `activity_logs/${logId}`;
  try {
    await setDoc(doc(db, 'activity_logs', logId), {
      userId: user.uid,
      userEmail: truncate(user.email, 254),
      action: payload.mode === 'metadata' ? 'Metadata Scan' : 'Image to Prompt',
      mode: payload.mode,
      platform: truncate(payload.platform, 40) || 'General',
      filename: truncate(payload.filename, 260) || 'untitled',
      assetKind: payload.assetKind,
      thumbnailDataUrl: truncate(payload.thumbnailDataUrl, 79000),
      title: truncate(payload.title, 400),
      keywordsPreview: truncate(payload.keywordsPreview, 1500),
      keywordsCount: Math.max(0, Math.min(100, Math.floor(payload.keywordsCount))),
      category: truncate(payload.category, 120),
      creditsUsed: Math.max(0, Math.min(100, Math.floor(payload.creditsUsed))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Payment Requests (bKash & Nagad) ---
export async function submitPaymentRequest(
  user: User,
  userName: string,
  plan: SubscriptionPlanConfig,
  method: PaymentMethod,
  senderPhone: string,
  trxId: string
): Promise<void> {
  const reqId = makeDocId('pay');
  const path = `payment_requests/${reqId}`;
  try {
    await setDoc(doc(db, 'payment_requests', reqId), {
      userId: user.uid,
      userEmail: truncate(user.email, 254),
      userName: truncate(userName || user.email?.split('@')[0] || 'User', 120),
      method,
      planId: truncate(plan.id, 40),
      planName: truncate(plan.name, 80),
      amount: Math.max(0, Math.min(1000000, Number(plan.price) || 0)),
      currency: truncate(plan.currency || 'Tk', 12),
      credits: Math.max(0, Math.min(10000000, Math.floor(Number(plan.credits) || 0))),
      validityDays: Math.max(0, Math.min(36500, Math.floor(Number(plan.validityDays) || 0))),
      validityLabel: truncate(plan.validityLabel || '30 Days', 60),
      senderPhone: truncate(senderPhone, 30),
      trxId: truncate(trxId, 80),
      status: 'pending',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeOwnPaymentRequests(
  uid: string,
  onData: (items: PaymentRequestRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'payment_requests'),
    where('userId', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentRequestRecord, 'id'>),
        }))
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
        );
      onData(list);
    },
    (err) => {
      console.warn('Own payment history read skipped:', err);
    }
  );
}

export function subscribeAllPaymentRequests(
  onData: (items: PaymentRequestRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'payment_requests';
  const q = query(
    collection(db, 'payment_requests'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PaymentRequestRecord, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function adminApprovePaymentRequest(
  req: PaymentRequestRecord,
  adminEmail: string
): Promise<void> {
  const payPath = `payment_requests/${req.id}`;
  try {
    const userRef = doc(db, 'users', req.userId);
    const userSnap = await getDoc(userRef);

    const batch = writeBatch(db);
    batch.update(doc(db, 'payment_requests', req.id), {
      status: 'approved',
      reviewedBy: truncate(adminEmail, 254),
      updatedAt: serverTimestamp(),
    });

    if (userSnap.exists()) {
      const u = userSnap.data() as UserProfileRecord;
      const nextCredits = Math.min(
        10000000,
        (Number(u.credits) || 0) + (Number(req.credits) || 0)
      );
      batch.update(userRef, {
        credits: nextCredits,
        approved: true,
        blocked: false,
        planName: truncate(req.planName, 60),
        validityDays: req.validityDays,
        validityLabel: truncate(req.validityLabel, 60),
        validityExpiresAt: computeValidityExpiry(req.validityDays),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, payPath);
  }
}

export async function adminRejectPaymentRequest(
  req: PaymentRequestRecord,
  adminEmail: string
): Promise<void> {
  const payPath = `payment_requests/${req.id}`;
  try {
    await updateDoc(doc(db, 'payment_requests', req.id), {
      status: 'rejected',
      reviewedBy: truncate(adminEmail, 254),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, payPath);
  }
}

// --- Site Settings ---
export function subscribeSiteSettings(
  onData: (settings: SiteSettings) => void
): Unsubscribe {
  const path = 'site_settings/global';
  return onSnapshot(
    doc(db, 'site_settings', 'global'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<SiteSettings>;
        const mergedPlans =
          Array.isArray(data.plans) && data.plans.length > 0
            ? data.plans
            : DEFAULT_PLANS;
        onData({
          ...DEFAULT_SITE_SETTINGS,
          ...data,
          plans: mergedPlans,
        });
      } else {
        onData(DEFAULT_SITE_SETTINGS);
      }
    },
    (error) => {
      console.warn('Site settings read fallback:', path, error);
      onData(DEFAULT_SITE_SETTINGS);
    }
  );
}

export async function saveSiteSettings(
  settings: SiteSettings,
  adminEmail: string
): Promise<void> {
  const path = 'site_settings/global';
  const combinedBrand =
    `${settings.brandPart1 || ''} ${settings.brandPart2 || ''}`.trim() ||
    settings.brandName ||
    'JN JIBON AHMED';

  const sanitizedPlans = (settings.plans || DEFAULT_PLANS)
    .slice(0, 6)
    .map((p, idx) => ({
      id: truncate(p.id || `plan_${idx + 1}`, 30),
      show: Boolean(p.show),
      name: truncate(p.name || `Plan ${idx + 1}`, 40),
      badge: truncate(p.badge || '', 30),
      price: Math.max(0, Math.min(1000000, Number(p.price) || 0)),
      currency: truncate(p.currency || 'Tk', 10),
      credits: Math.max(0, Math.min(10000000, Math.floor(Number(p.credits) || 0))),
      validityDays: Math.max(0, Math.min(36500, Math.floor(Number(p.validityDays) || 0))),
      validityLabel: truncate(p.validityLabel || '30 Days', 50),
      subtitle: truncate(p.subtitle || '', 120),
      features: (Array.isArray(p.features) ? p.features : [])
        .map((f) => truncate(String(f), 90))
        .filter(Boolean)
        .slice(0, 8),
      buttonLabel: truncate(p.buttonLabel || 'Pay with bKash / Nagad', 40),
      popular: Boolean(p.popular),
    }));

  try {
    await setDoc(doc(db, 'site_settings', 'global'), {
      brandName: truncate(combinedBrand, 80),
      brandPart1: truncate(settings.brandPart1 || 'JN JIBON', 40),
      brandPart2: truncate(settings.brandPart2 || 'AHMED', 40),
      browserTabTitle: truncate(
        settings.browserTabTitle || `${combinedBrand} — Metadata Studio`,
        120
      ),
      headerBadgeText: truncate(settings.headerBadgeText || '', 40),
      siteIconUrl: truncate(settings.siteIconUrl || '', 99000),
      loginHeading: truncate(settings.loginHeading || 'Sign In', 120),
      loginSubtitle: truncate(settings.loginSubtitle || '', 220),
      welcomeBonusText: truncate(settings.welcomeBonusText || '', 200),
      defaultFreeCredits: Math.max(
        0,
        Math.min(100000, Math.floor(Number(settings.defaultFreeCredits) || 0))
      ),
      defaultValidityDays: Math.max(
        0,
        Math.min(36500, Math.floor(Number(settings.defaultValidityDays) || 0))
      ),
      approvalRequired: Boolean(settings.approvalRequired),
      subscriptionsEnabled: Boolean(settings.subscriptionsEnabled),
      dropzoneTitle: truncate(settings.dropzoneTitle || 'Choose Files', 80),
      dropzonePrivacyText: truncate(settings.dropzonePrivacyText || '', 300),
      dropzoneFooterText: truncate(settings.dropzoneFooterText || '', 160),
      whatsappNumber: truncate(settings.whatsappNumber || '', 40),
      whatsappLabel: truncate(settings.whatsappLabel || 'WhatsApp Support', 60),
      whatsappUrl: truncate(settings.whatsappUrl || '', 300),
      whatsappCustomMessage: truncate(settings.whatsappCustomMessage || '', 600),
      facebookLabel: truncate(settings.facebookLabel || 'Facebook', 60),
      facebookUrl: truncate(settings.facebookUrl || '', 300),
      plansButtonName: truncate(settings.plansButtonName || 'Pricing', 40),
      bkashNumber: truncate(settings.bkashNumber || '01887717674', 40),
      nagadNumber: truncate(settings.nagadNumber || '01401686658', 40),
      paymentInstructionNote: truncate(settings.paymentInstructionNote || '', 240),
      plansModalHeading: truncate(
        settings.plansModalHeading || 'Choose Your Plan',
        100
      ),
      plansModalSubtitle: truncate(settings.plansModalSubtitle || '', 220),
      plans: sanitizedPlans,
      announcementText: truncate(settings.announcementText || '', 300),
      updatedBy: truncate(adminEmail, 254),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Admin Queries & User Mutations ---
export function subscribeAllUsers(
  onData: (users: UserProfileRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'users';
  const q = query(
    collection(db, 'users'),
    orderBy('lastActiveAt', 'desc'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as UserProfileRecord);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeAllActivityLogs(
  onData: (logs: ActivityLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'activity_logs';
  const q = query(
    collection(db, 'activity_logs'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityLogRecord, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function adminToggleBlockUser(
  target: UserProfileRecord,
  blocked: boolean
): Promise<void> {
  if (isSuperAdminEmail(target.email)) return;
  const path = `users/${target.uid}`;
  try {
    await updateDoc(doc(db, 'users', target.uid), {
      blocked,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetUserApproved(
  target: UserProfileRecord,
  approved: boolean
): Promise<void> {
  if (isSuperAdminEmail(target.email)) return;
  const path = `users/${target.uid}`;
  try {
    await updateDoc(doc(db, 'users', target.uid), {
      approved,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminTogglePinUser(
  target: UserProfileRecord,
  pinned: boolean
): Promise<void> {
  const path = `users/${target.uid}`;
  try {
    await updateDoc(doc(db, 'users', target.uid), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminApplyUserCreditsAndValidity(
  target: UserProfileRecord,
  nextCredits: number,
  validityDays: number,
  validityLabel: string
): Promise<void> {
  const path = `users/${target.uid}`;
  const clamped = Math.max(0, Math.min(10000000, Math.floor(nextCredits)));
  try {
    await updateDoc(doc(db, 'users', target.uid), {
      credits: clamped,
      validityDays,
      validityLabel: truncate(validityLabel, 60),
      validityExpiresAt: computeValidityExpiry(validityDays),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminLockAllNonAdminUsersPending(
  allUsers: UserProfileRecord[]
): Promise<number> {
  const targets = allUsers.filter(
    (u) => !isSuperAdminEmail(u.email) && u.role !== 'admin' && u.approved !== false
  );
  if (targets.length === 0) return 0;
  try {
    const batch = writeBatch(db);
    for (const u of targets) {
      batch.update(doc(db, 'users', u.uid), {
        approved: false,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'users');
  }
}

export async function adminSetUserRole(
  target: UserProfileRecord,
  makeAdmin: boolean,
  grantedByEmail: string
): Promise<void> {
  if (isSuperAdminEmail(target.email)) return;
  const userPath = `users/${target.uid}`;
  const adminPath = `admins/${target.uid}`;
  try {
    if (makeAdmin) {
      await setDoc(doc(db, 'admins', target.uid), {
        uid: target.uid,
        email: truncate(target.email, 254),
        grantedBy: truncate(grantedByEmail, 254),
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', target.uid));
    }
    await updateDoc(doc(db, 'users', target.uid), {
      role: makeAdmin ? 'admin' : 'user',
      approved: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      makeAdmin ? adminPath : userPath
    );
  }
}

export async function adminDeleteUserRecord(
  target: UserProfileRecord
): Promise<void> {
  if (isSuperAdminEmail(target.email)) return;
  const userPath = `users/${target.uid}`;
  try {
    try {
      await deleteDoc(doc(db, 'admins', target.uid));
    } catch {
      // ignore if user was not an admin
    }
    await deleteDoc(doc(db, 'users', target.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

export async function adminDeleteActivityLog(logId: string): Promise<void> {
  const path = `activity_logs/${logId}`;
  try {
    await deleteDoc(doc(db, 'activity_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminClearAllActivityLogs(): Promise<number> {
  const path = 'activity_logs';
  try {
    const snap = await getDocs(query(collection(db, 'activity_logs'), limit(200)));
    if (snap.empty) return 0;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
