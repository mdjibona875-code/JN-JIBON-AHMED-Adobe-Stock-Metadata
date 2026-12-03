import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  Download,
  FileCode2,
  Loader2,
  LogOut,
  MessageCircle,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from './firebase';
import { AdminPanel } from './components/AdminPanel';
import { AmbientSphereBackground } from './components/AmbientSphereBackground';
import { Dropzone } from './components/Dropzone';
import { LoginScreen } from './components/LoginScreen';
import {
  MetadataResultCard,
  QueuedAssetCard,
} from './components/MetadataResultCard';
import { Modals } from './components/Modals';
import { Navbar } from './components/Navbar';
import { PlatformsBar } from './components/PlatformsBar';
import { PromptResultCard } from './components/PromptResultCard';
import { Sidebar } from './components/Sidebar';
import {
  buildWhatsAppSupportLink,
  DEFAULT_SITE_SETTINGS,
  type SiteSettings,
  type StudioToast,
  type UserProfileRecord,
} from './types/site';
import type {
  ExportFormat,
  MetadataGenerationResult,
  MetadataSettings,
  PlatformId,
  PromptGenerationResult,
  PromptSettings,
  StudioMode,
  UploadedAsset,
} from './types/studio';
import { downloadPlatformCsv } from './utils/csvExporter';
import {
  checkIsPromotedAdmin,
  createTinyThumbnailDataUrl,
  deductUserCreditAndIncrementUsage,
  formatValidityStatus,
  isSuperAdminEmail,
  logAuthLoginActivity,
  logGenerationActivity,
  subscribeOwnUserProfile,
  subscribeSiteSettings,
  syncUserProfileOnLogin,
  touchUserHeartbeat,
} from './utils/firebaseService';
import { prepareUploadedAsset } from './utils/mediaProcessor';

function padCount(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
}

const DEFAULT_METADATA_SETTINGS: MetadataSettings = {
  minTitleWords: 8,
  maxTitleWords: 22,
  minKeywords: 25,
  maxKeywords: 35,
  minDescWords: 18,
  maxDescWords: 32,
  singleWordKeywords: false,
  silhouette: false,
  customPromptEnabled: false,
  customPrompt: '',
  transparentBackground: false,
  prohibitedWordsEnabled: true,
  customProhibitedWords: '',
};

const DEFAULT_PROMPT_SETTINGS: PromptSettings = {
  similarityPercent: 80,
  engine: 'General Stock AI',
  aspectRatio: 'Auto',
  customDirection: '',
};

function getDownloadAllCsvLabel(exportFormat: ExportFormat): string {
  if (exportFormat === 'EPS') return 'Download All CSV (.eps)';
  if (exportFormat === 'AI') return 'Download All CSV (.ai)';
  return 'Download All CSV';
}

export default function App() {
  // Global Site Settings (live from Firestore)
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(
    DEFAULT_SITE_SETTINGS
  );

  // Firebase Auth & RBAC state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [pendingUnverifiedUser, setPendingUnverifiedUser] =
    useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(
    null
  );
  const [isPromotedAdmin, setIsPromotedAdmin] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);

  // Workspace UI state
  const [mode, setMode] = useState<StudioMode>('metadata');
  const [activePlatform, setActivePlatform] =
    useState<PlatformId>('AdobeStock');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('None');
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<
    'tutorial' | 'contact' | 'pricing' | null
  >(null);

  const [metadataSettings, setMetadataSettings] = useState<MetadataSettings>(
    DEFAULT_METADATA_SETTINGS
  );

  const [assets, setAssets] = useState<UploadedAsset[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [justAddedNotice, setJustAddedNotice] = useState(false);
  const [creditWarning, setCreditWarning] = useState<string | null>(null);

  // Stacked dark popups matching Images 2 & 7 (ONLY for sign-in & metadata batch processing/success)
  const [toasts, setToasts] = useState<StudioToast[]>([]);

  const assetsRef = useRef<UploadedAsset[]>(assets);
  const formatMenuRef = useRef<HTMLDivElement>(null);
  const prevVerifiedUidRef = useRef<string | null>(null);
  const siteSettingsRef = useRef<SiteSettings>(siteSettings);
  const userProfileRef = useRef<UserProfileRecord | null>(userProfile);

  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  useEffect(() => {
    siteSettingsRef.current = siteSettings;
  }, [siteSettings]);

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  const pushPopup = useCallback(
    (
      message: string,
      variant: 'info' | 'success' = 'success',
      durationMs = 4500
    ) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, variant, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    []
  );

  // Subscribe to live site settings
  useEffect(() => {
    const unsub = subscribeSiteSettings((settings) => {
      setSiteSettings(settings);
    });
    return () => unsub();
  }, []);

  // Dynamically sync browser tab title & favicon with Site Settings
  useEffect(() => {
    const tabTitle =
      siteSettings.browserTabTitle?.trim() ||
      (siteSettings.brandName
        ? `${siteSettings.brandName} — Metadata Studio`
        : 'JN JIBON AHMED — Metadata Studio');
    document.title = tabTitle;

    if (siteSettings.siteIconUrl) {
      let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = siteSettings.siteIconUrl;
    }
  }, [
    siteSettings.browserTabTitle,
    siteSettings.brandName,
    siteSettings.siteIconUrl,
  ]);

  // Close format dropdown on outside click
  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        formatMenuRef.current &&
        !formatMenuRef.current.contains(e.target as Node)
      ) {
        setFormatMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, []);

  // Firebase Auth listener + Strict Email Verification + Profile Sync + Approval Gate
  useEffect(() => {
    let profileUnsub: (() => void) | null = null;
    let heartbeatId: number | null = null;

    const cleanupSessionListeners = () => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
      if (heartbeatId !== null) {
        window.clearInterval(heartbeatId);
        heartbeatId = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      cleanupSessionListeners();

      if (!user) {
        setFirebaseUser(null);
        setPendingUnverifiedUser(null);
        setUserProfile(null);
        setIsPromotedAdmin(false);
        setAdminPanelOpen(false);
        prevVerifiedUidRef.current = null;
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setFirebaseUser(null);
        setPendingUnverifiedUser(user);
        setUserProfile(null);
        setIsPromotedAdmin(false);
        setAdminPanelOpen(false);
        setAuthReady(true);
        return;
      }

      setPendingUnverifiedUser(null);
      setBlockedNotice(null);

      // Render studio immediately once Firebase confirms verified user (no blocking wait on Firestore roundtrips)
      const superAdmin = isSuperAdminEmail(user.email);
      setFirebaseUser(user);
      setAuthReady(true);

      // Subscribe to real-time profile updates right away
      profileUnsub = subscribeOwnUserProfile(user.uid, (liveProfile) => {
        if (!liveProfile) return;
        setUserProfile(liveProfile);
        if (liveProfile.blocked && !isSuperAdminEmail(user.email)) {
          setBlockedNotice(
            'Your account has been blocked by the administrator. Contact WhatsApp Support for assistance.'
          );
          void signOut(auth);
        }
      });

      // Run profile sync, admin check, and login log concurrently in background
      void Promise.all([
        syncUserProfileOnLogin(user, siteSettingsRef.current),
        superAdmin ? Promise.resolve(false) : checkIsPromotedAdmin(user.uid).catch(() => false),
      ])
        .then(async ([{ profile: synced }, promoted]) => {
          if (synced.blocked && !superAdmin) {
            setBlockedNotice(
              'Your account has been blocked by the administrator. Contact WhatsApp Support for assistance.'
            );
            await signOut(auth);
            return;
          }
          setIsPromotedAdmin(promoted);
          setUserProfile((prev) => prev || synced);

          if (prevVerifiedUidRef.current !== user.uid) {
            prevVerifiedUidRef.current = user.uid;
            void logAuthLoginActivity(user);
            if (synced.approved !== false || superAdmin || promoted) {
              pushPopup('Successfully signed in!', 'success', 4000);
            }
          }
        })
        .catch((err) => {
          console.error('Failed to sync authenticated profile:', err);
        });

      // Heartbeat every 60s so Admin Panel tracks Online Now accurately
      heartbeatId = window.setInterval(() => {
        void touchUserHeartbeat(user.uid);
      }, 60000);
    });

    return () => {
      unsubAuth();
      cleanupSessionListeners();
    };
  }, [pushPopup]);

  const handleVerificationConfirmed = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    if (refreshed.emailVerified) {
      await refreshed.getIdToken(true);
      const { profile: synced } = await syncUserProfileOnLogin(
        refreshed,
        siteSettingsRef.current
      );
      const superAdmin = isSuperAdminEmail(refreshed.email);
      if (synced.blocked && !superAdmin) {
        setBlockedNotice(
          'Your account has been blocked by the administrator. Contact WhatsApp Support for assistance.'
        );
        await signOut(auth);
        return;
      }
      setPendingUnverifiedUser(null);
      setFirebaseUser(refreshed);
      setUserProfile(synced);
      if (prevVerifiedUidRef.current !== refreshed.uid) {
        prevVerifiedUidRef.current = refreshed.uid;
        void logAuthLoginActivity(refreshed);
        if (synced.approved !== false || superAdmin) {
          pushPopup('Successfully signed in!', 'success', 4000);
        }
      }
    }
  }, [pushPopup]);

  const isSuperAdmin = isSuperAdminEmail(firebaseUser?.email);
  const isAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    (isSuperAdmin || isPromotedAdmin || userProfile?.role === 'admin');

  const creditsRemaining =
    userProfile?.credits ?? siteSettings.defaultFreeCredits ?? 20;
  const validityStatus = formatValidityStatus(userProfile);

  const analyzeSingleAsset = useCallback(
    async (asset: UploadedAsset, runMode: StudioMode): Promise<boolean> => {
      setAssets((prev) =>
        prev.map((a) =>
          a.id === asset.id
            ? { ...a, status: 'analyzing', errorMessage: undefined }
            : a
        )
      );

      try {
        if (runMode === 'metadata') {
          const response = await fetch('/api/metadata/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: asset.filename,
              kind: asset.kind,
              exportFormat,
              activePlatform,
              imageBase64: asset.normalizedBase64,
              mimeType: asset.normalizedMimeType,
              extractedTextHint: asset.extractedTextHint,
              settings: metadataSettings,
            }),
          });

          const rawText = await response.text();
          let data: Record<string, unknown> = {};
          try {
            data = JSON.parse(rawText);
          } catch {
            throw new Error(
              `Server returned invalid response (${response.status}).`
            );
          }
          if (!response.ok) {
            throw new Error(
              typeof data?.error === 'string'
                ? data.error
                : `Metadata generation failed (${response.status}).`
            );
          }

          const result = data as unknown as MetadataGenerationResult;
          setAssets((prev) =>
            prev.map((a) =>
              a.id === asset.id
                ? {
                    ...a,
                    status: 'done',
                    metadataResult: result,
                    errorMessage: undefined,
                  }
                : a
            )
          );

          if (firebaseUser && userProfileRef.current) {
            const activeEntry =
              result.platforms?.[activePlatform] || result.platforms?.General;
            const snapshotCredits = userProfileRef.current.credits;
            const snapshotGenerated = userProfileRef.current.totalGenerated;
            void createTinyThumbnailDataUrl(asset.previewUrl).then((thumb) => {
              void Promise.allSettled([
                deductUserCreditAndIncrementUsage(
                  firebaseUser.uid,
                  snapshotCredits,
                  snapshotGenerated,
                  isAdmin,
                  `${activePlatform}: ${asset.filename}`
                ),
                logGenerationActivity(firebaseUser, {
                  mode: 'metadata',
                  platform: activePlatform,
                  filename: asset.filename,
                  assetKind: asset.kind,
                  thumbnailDataUrl: thumb,
                  title: activeEntry?.title || '',
                  keywordsPreview: (activeEntry?.keywords || []).join(', '),
                  keywordsCount: activeEntry?.keywords?.length || 0,
                  category: activeEntry?.category || '',
                  creditsUsed: isAdmin ? 0 : 1,
                }),
              ]);
            });
          }
          return true;
        } else {
          if (!asset.normalizedBase64) {
            throw new Error(
              'Image to Prompt requires a visual image/SVG/video thumbnail.'
            );
          }
          const promptPayload: PromptSettings = {
            ...DEFAULT_PROMPT_SETTINGS,
            customDirection: metadataSettings.customPromptEnabled
              ? metadataSettings.customPrompt
              : '',
          };

          const response = await fetch('/api/prompt/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: asset.filename,
              imageBase64: asset.normalizedBase64,
              mimeType: asset.normalizedMimeType,
              extractedTextHint: asset.extractedTextHint,
              promptSettings: promptPayload,
              variationCount: 0,
            }),
          });

          const rawText = await response.text();
          let data: Record<string, unknown> = {};
          try {
            data = JSON.parse(rawText);
          } catch {
            throw new Error(
              `Server returned invalid response (${response.status}).`
            );
          }
          if (!response.ok) {
            throw new Error(
              typeof data?.error === 'string'
                ? data.error
                : `Prompt generation failed (${response.status}).`
            );
          }

          const result = data as unknown as PromptGenerationResult;
          setAssets((prev) =>
            prev.map((a) =>
              a.id === asset.id
                ? {
                    ...a,
                    status: 'done',
                    promptResult: result,
                    errorMessage: undefined,
                  }
                : a
            )
          );

          if (firebaseUser && userProfileRef.current) {
            const snapshotCredits = userProfileRef.current.credits;
            const snapshotGenerated = userProfileRef.current.totalGenerated;
            void createTinyThumbnailDataUrl(asset.previewUrl).then((thumb) => {
              void Promise.allSettled([
                deductUserCreditAndIncrementUsage(
                  firebaseUser.uid,
                  snapshotCredits,
                  snapshotGenerated,
                  isAdmin,
                  `Prompt: ${asset.filename}`
                ),
                logGenerationActivity(firebaseUser, {
                  mode: 'prompt',
                  platform: activePlatform,
                  filename: asset.filename,
                  assetKind: asset.kind,
                  thumbnailDataUrl: thumb,
                  title: result.prompt?.slice(0, 380) || '',
                  keywordsPreview: (result.creativeShift20 || []).join(', '),
                  keywordsCount: result.creativeShift20?.length || 0,
                  category: 'Image to Prompt',
                  creditsUsed: isAdmin ? 0 : 1,
                }),
              ]);
            });
          }
          return true;
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unexpected analysis error.';
        setAssets((prev) =>
          prev.map((a) =>
            a.id === asset.id
              ? { ...a, status: 'error', errorMessage: message }
              : a
          )
        );
        return false;
      }
    },
    [activePlatform, exportFormat, firebaseUser, isAdmin, metadataSettings]
  );

  // Add files to queue in parallel WITHOUT triggering any toast popup
  const handleFilesSelected = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setCreditWarning(null);
    setUploadProgress(25);
    let doneCount = 0;

    const results = await Promise.all(
      files.map(async (f) => {
        try {
          return await prepareUploadedAsset(f);
        } catch (err) {
          console.error('Failed to prepare file:', f.name, err);
          return null;
        } finally {
          doneCount += 1;
          setUploadProgress(
            Math.min(98, Math.round((doneCount / files.length) * 100))
          );
        }
      })
    );

    const prepared = results.filter((x): x is UploadedAsset => x !== null);
    if (prepared.length === 0) {
      setUploadProgress(null);
      return;
    }

    setAssets((prev) => [...prev, ...prepared]);
    setUploadProgress(null);
    setJustAddedNotice(true);
    window.setTimeout(() => setJustAddedNotice(false), 900);
  }, []);

  const checkAccessBeforeProcess = (): boolean => {
    if (isAdmin) return true;
    if (validityStatus.expired) {
      setCreditWarning(
        `Your plan validity (${validityStatus.expiryText}) has expired. Renew via bKash / Nagad to continue.`
      );
      return false;
    }
    if (creditsRemaining <= 0) {
      setCreditWarning(
        'You have 0 credits remaining. Upgrade via bKash / Nagad or contact WhatsApp Support.'
      );
      return false;
    }
    return true;
  };

  // Process All with concurrent batch execution + Image 2 popup notifications ONLY for metadata processing/success
  const handleProcessAll = async () => {
    const pending = assetsRef.current.filter(
      (a) =>
        a.status === 'queued' ||
        a.status === 'error' ||
        (mode === 'metadata' ? !a.metadataResult : !a.promptResult)
    );
    if (pending.length === 0 || isBatchRunning) return;
    if (!checkAccessBeforeProcess()) return;

    setCreditWarning(null);

    const runList = isAdmin ? pending : pending.slice(0, creditsRemaining);
    if (!isAdmin && runList.length < pending.length) {
      setCreditWarning(
        `Processing ${runList.length} of ${pending.length} files based on your remaining ${creditsRemaining} credits.`
      );
    }

    setIsBatchRunning(true);

    const BATCH_SIZE = 4;
    const totalBatches = Math.max(1, Math.ceil(runList.length / BATCH_SIZE));
    let anySucceeded = false;

    try {
      for (let b = 0; b < totalBatches; b++) {
        const slice = runList.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
        const batchNum = b + 1;

        if (mode === 'metadata') {
          pushPopup(
            `Processing batch ${batchNum} of ${totalBatches} (${slice.length} images)...`,
            'info',
            5000
          );
        }

        const outcomes = await Promise.all(
          slice.map((asset) => analyzeSingleAsset(asset, mode))
        );
        const batchOk = outcomes.filter(Boolean).length;
        if (batchOk > 0) {
          anySucceeded = true;
        }

        if (mode === 'metadata' && batchOk > 0) {
          pushPopup(
            `Batch ${batchNum} of ${totalBatches} completed!`,
            'success',
            5000
          );
        }
      }

      if (mode === 'metadata' && anySucceeded) {
        pushPopup('All batches processed successfully!', 'success', 5500);
      }
    } finally {
      setIsBatchRunning(false);
    }
  };

  const handleRetryAsset = async (assetId: string) => {
    if (!checkAccessBeforeProcess()) return;
    const target = assetsRef.current.find((a) => a.id === assetId);
    if (!target) return;
    setIsBatchRunning(true);
    try {
      if (mode === 'metadata') {
        pushPopup('Processing batch 1 of 1 (1 images)...', 'info', 4500);
      }
      const ok = await analyzeSingleAsset(target, mode);
      if (mode === 'metadata' && ok) {
        pushPopup('Batch 1 of 1 completed!', 'success', 4500);
        pushPopup('All batches processed successfully!', 'success', 5000);
      }
    } finally {
      setIsBatchRunning(false);
    }
  };

  const handleRemoveAsset = (assetId: string) => {
    setAssets((prev) => {
      const target = prev.find((a) => a.id === assetId);
      if (target?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((a) => a.id !== assetId);
    });
  };

  // Clear All — NO popup toast!
  const handleClearAll = () => {
    assetsRef.current.forEach((a) => {
      if (a.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(a.previewUrl);
      }
    });
    setAssets([]);
    setCreditWarning(null);
  };

  const handleLogout = async () => {
    handleClearAll();
    setAdminPanelOpen(false);
    await signOut(auth);
  };

  // Initial Firebase Auth loading screen
  if (!authReady) {
    return (
      <div className="relative flex min-h-screen items-center justify-center">
        <AmbientSphereBackground />
        <div className="relative z-10 flex items-center gap-2.5 rounded-2xl border border-white/12 bg-[#11192e]/80 px-6 py-4 text-sm font-bold text-[#e2e8f0] backdrop-blur-xl">
          <Loader2 className="h-5 w-5 animate-spin text-[#22d3ee]" />
          <span>Loading Studio...</span>
        </div>
      </div>
    );
  }

  // Strictly block unauthenticated or unverified Gmail users
  if (!firebaseUser || pendingUnverifiedUser) {
    return (
      <LoginScreen
        siteSettings={siteSettings}
        pendingUnverifiedUser={pendingUnverifiedUser}
        blockedNotice={blockedNotice}
        onVerificationConfirmed={handleVerificationConfirmed}
      />
    );
  }

  // Strictly gate verified non-admin users who are awaiting Admin Approval
  if (userProfile && userProfile.approved === false && !isAdmin) {
    const waSupportUrl = buildWhatsAppSupportLink(siteSettings, {
      name: userProfile.displayName || firebaseUser.displayName || 'Member',
      email: firebaseUser.email || '',
      credits: userProfile.credits ?? 0,
      plan: userProfile.planName || 'Free',
      status: 'Pending Admin Approval',
    });

    return (
      <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4 py-8">
        <AmbientSphereBackground />
        <div className="relative z-10 w-full max-w-[460px] rounded-[24px] border border-white/12 bg-[#121b30]/75 px-7 py-8 text-center shadow-[0_32px_90px_rgba(3,6,18,0.75)] backdrop-blur-2xl sm:px-9">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-amber-400/50 bg-amber-950/60 text-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.28)]">
            <Clock className="h-7 w-7" />
          </div>

          <h1 className="text-xl font-extrabold text-white">
            Waiting for Admin Approval
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#cbd5e1]">
            Your Gmail{' '}
            <strong className="text-[#4ade80]">{firebaseUser.email}</strong> is
            verified, but your account requires approval from the Super Admin
            before you can access{' '}
            <strong className="text-white">{siteSettings.brandName}</strong>.
          </p>

          <div className="mt-4 rounded-xl border border-[#22d3ee]/25 bg-[#0a1222]/80 px-4 py-3 text-[11.5px] text-[#94a3b8]">
            This screen unlocks automatically the moment the Admin approves your
            account. You can message Admin on WhatsApp for fast approval.
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <a
              href={waSupportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] text-xs font-extrabold text-[#04131a] shadow-[0_10px_25px_rgba(37,211,102,0.3)] transition hover:brightness-110"
            >
              <MessageCircle className="h-4 w-4 fill-current" />
              <span>Request Approval on WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#19243d]/80 text-xs font-bold text-[#cbd5e1] transition hover:border-rose-400/50 hover:text-rose-200"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out / Switch Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const successCount = assets.filter(
    (a) =>
      a.status === 'done' &&
      (mode === 'metadata'
        ? Boolean(a.metadataResult)
        : Boolean(a.promptResult))
  ).length;
  const processingCount = assets.filter((a) => a.status === 'analyzing').length;
  const failedCount = assets.filter((a) => a.status === 'error').length;
  const pendingCount = assets.filter(
    (a) =>
      a.status === 'queued' ||
      a.status === 'error' ||
      (mode === 'metadata' ? !a.metadataResult : !a.promptResult)
  ).length;

  const queuedOrActiveAssets = assets.filter(
    (a) =>
      a.status !== 'done' ||
      (mode === 'metadata' ? !a.metadataResult : !a.promptResult)
  );
  const completedMetadataAssets = assets.filter(
    (a) => a.status === 'done' && Boolean(a.metadataResult)
  );
  const completedPromptAssets = assets.filter(
    (a) => a.status === 'done' && Boolean(a.promptResult)
  );

  const userDisplayName =
    userProfile?.displayName ||
    firebaseUser.displayName ||
    firebaseUser.email?.split('@')[0] ||
    'Member';

  return (
    <div className="relative flex min-h-screen flex-col text-[#e2e8f0]">
      {/* Exact Image 6 Floating 3D Sphere Ambient Background inside main workspace */}
      <AmbientSphereBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar
          siteSettings={siteSettings}
          userProfile={userProfile}
          userDisplayName={userDisplayName}
          userEmail={firebaseUser.email || ''}
          userPhotoUrl={userProfile?.photoURL || firebaseUser.photoURL || ''}
          creditsRemaining={creditsRemaining}
          isAdmin={isAdmin}
          isSuperAdmin={isSuperAdmin}
          adminPanelOpen={adminPanelOpen}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => {
            if (window.innerWidth < 1024) {
              setMobileDrawerOpen((v) => !v);
            } else {
              setSidebarOpen((v) => !v);
            }
          }}
          onToggleAdminPanel={() => {
            if (isAdmin) setAdminPanelOpen((v) => !v);
          }}
          onResetWorkspace={handleClearAll}
          onOpenModal={(m) => setActiveModal(m)}
          onLogout={() => void handleLogout()}
        />

        {/* Optional Admin Announcement Banner */}
        {siteSettings.announcementText?.trim() && !adminPanelOpen && (
          <div className="border-b border-[#22d3ee]/25 bg-[#0b172a]/85 px-4 py-2 text-center text-xs font-semibold text-[#67e8f9] backdrop-blur-md">
            {siteSettings.announcementText}
          </div>
        )}

        {/* Admin Panel View (strictly gated by isAdmin) */}
        {adminPanelOpen && isAdmin ? (
          <AdminPanel
            currentAdminEmail={firebaseUser.email || ''}
            siteSettings={siteSettings}
            onClose={() => setAdminPanelOpen(false)}
          />
        ) : (
          <div className="flex flex-1">
            {/* Desktop Sidebar — 120% Zoomed Width */}
            {sidebarOpen && (
              <div className="hidden w-[345px] shrink-0 lg:block xl:w-[370px]">
                <div className="sticky top-[68px] h-[calc(100vh-68px)]">
                  <Sidebar
                    mode={mode}
                    onModeChange={setMode}
                    metadataSettings={metadataSettings}
                    onMetadataSettingsChange={setMetadataSettings}
                  />
                </div>
              </div>
            )}

            {/* Mobile Sidebar Drawer */}
            {mobileDrawerOpen && (
              <div
                className="fixed inset-0 z-40 flex bg-black/70 backdrop-blur-sm lg:hidden"
                onClick={() => setMobileDrawerOpen(false)}
              >
                <div
                  className="relative h-full w-[355px] max-w-[90vw]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close settings sidebar"
                    className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg border border-[#4ade80]/30 bg-[#0b111e] text-[#4ade80]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <Sidebar
                    mode={mode}
                    onModeChange={(nextMode) => {
                      setMode(nextMode);
                      setMobileDrawerOpen(false);
                    }}
                    metadataSettings={metadataSettings}
                    onMetadataSettingsChange={setMetadataSettings}
                  />
                </div>
              </div>
            )}

            {/* Main Workspace Canvas — PlatformsBar stays consistent in BOTH modes (Exact Image 1) */}
            <main className="flex min-w-0 flex-1 flex-col items-center px-4 py-6 sm:px-7">
              <PlatformsBar
                activePlatform={activePlatform}
                onSelectPlatform={(p) => {
                  setActivePlatform(p);
                }}
              />

              {/* Dropzone */}
              <div className="mt-6 flex w-full flex-col items-center">
                <Dropzone
                  mode={mode}
                  siteSettings={siteSettings}
                  hasAssets={assets.length > 0}
                  uploadProgress={uploadProgress}
                  justAddedNotice={justAddedNotice}
                  onFilesSelected={handleFilesSelected}
                />

                {/* Inline credit or validity warning */}
                {creditWarning && (
                  <div className="mt-4 flex max-w-[700px] flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-950/60 px-4 py-2.5 text-xs font-medium text-amber-200">
                    <span className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                      <span>{creditWarning}</span>
                    </span>
                    {siteSettings.subscriptionsEnabled !== false && (
                      <button
                        type="button"
                        onClick={() => setActiveModal('pricing')}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-[#22c8e5] px-3 text-[11px] font-extrabold text-[#04131a]"
                      >
                        <CreditCard className="h-3 w-3" />
                        <span>Upgrade Now</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Centered "Process All" CTA (Exact Image 1 in both modes) */}
                {assets.length > 0 && (
                  <div className="mt-5 flex w-full max-w-[1060px] flex-col items-center">
                    <button
                      type="button"
                      disabled={isBatchRunning || pendingCount === 0}
                      onClick={handleProcessAll}
                      className="inline-flex h-11 min-w-[180px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#4ade80]/55 bg-gradient-to-r from-[#0ea5e9] to-[#10b981] px-7 text-sm font-extrabold whitespace-nowrap text-[#04131a] shadow-[0_10px_26px_rgba(16,185,129,0.3)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBatchRunning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4 fill-current" />
                      )}
                      <span>
                        {isBatchRunning ? 'Processing...' : 'Process All'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Generated Data Status Header & Format/Export Toolbar */}
                {assets.length > 0 && (
                  <section className="mt-6 w-full max-w-[1060px] pb-8">
                    {/* Row 1: Rounded Status Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0b101b]/90 px-5 py-3 shadow-[0_10px_28px_rgba(0,0,0,0.4)] backdrop-blur-xl">
                      <div className="flex items-center gap-5">
                        <h2 className="border-r border-white/12 pr-5 text-sm font-semibold text-[#f8fafc]">
                          Generated Data
                        </h2>
                        <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-wide text-[#f1f5f9] tabular-nums">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full bg-[#10b981]"
                          />
                          SUCCESS: {padCount(successCount)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-8 font-mono text-xs font-semibold tracking-wide text-[#f1f5f9] tabular-nums sm:gap-14">
                        <span className="inline-flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full bg-[#06b6d4]"
                          />
                          PROCESSING: {padCount(processingCount)}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full bg-[#ef4444]"
                          />
                          FAILED: {padCount(failedCount)}
                        </span>
                      </div>
                    </div>

                    {/* Row 2: Right-Aligned Controls (Format + Download All CSV in metadata; Format + Clear All in prompt matching Image 2) */}
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                      {/* Format Selector Dropdown (None / EPS / AI) */}
                      <div className="relative" ref={formatMenuRef}>
                        <button
                          type="button"
                          onClick={() => setFormatMenuOpen((v) => !v)}
                          className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap transition ${
                            exportFormat !== 'None'
                              ? 'border-[#22d3ee] bg-[#0e2030] text-[#22d3ee]'
                              : 'border-white/15 bg-[#0c121e]/90 text-[#f8fafc] hover:border-white/30'
                          }`}
                        >
                          <FileCode2 className="h-3.5 w-3.5" />
                          <span>
                            {exportFormat === 'None' ? 'Format' : exportFormat}
                          </span>
                          <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                        </button>

                        {formatMenuOpen && (
                          <div className="absolute right-0 z-30 mt-1.5 w-40 overflow-hidden rounded-xl border border-white/15 bg-[#0b111e] p-1 shadow-[0_18px_40px_rgba(0,0,0,0.75)]">
                            {(['None', 'EPS', 'AI'] as ExportFormat[]).map(
                              (fmt) => {
                                const active = exportFormat === fmt;
                                return (
                                  <button
                                    key={fmt}
                                    type="button"
                                    onClick={() => {
                                      setExportFormat(fmt);
                                      setFormatMenuOpen(false);
                                    }}
                                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                                      active
                                        ? 'bg-[#22c8e5]/20 text-[#22d3ee]'
                                        : 'text-[#cbd5e1] hover:bg-white/8 hover:text-white'
                                    }`}
                                  >
                                    <span>
                                      {fmt === 'None'
                                        ? 'Format (Original)'
                                        : fmt}
                                    </span>
                                    {active && (
                                      <Check className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                  </button>
                                );
                              }
                            )}
                          </div>
                        )}
                      </div>

                      {mode === 'metadata' && (
                        <button
                          type="button"
                          disabled={completedMetadataAssets.length === 0}
                          onClick={() =>
                            downloadPlatformCsv(
                              completedMetadataAssets,
                              activePlatform,
                              exportFormat
                            )
                          }
                          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#22c8e5] px-4 text-xs font-bold whitespace-nowrap text-white shadow-[0_6px_18px_rgba(34,200,229,0.28)] transition hover:bg-[#38d4f0] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{getDownloadAllCsvLabel(exportFormat)}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#0c121e]/90 px-3.5 text-xs font-semibold whitespace-nowrap text-[#f1f5f9] transition hover:border-rose-400/50 hover:text-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Clear All</span>
                      </button>
                    </div>

                    {/* 3-Column Grid for Queued / Analyzing / Error cards */}
                    {queuedOrActiveAssets.length > 0 && (
                      <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                        {queuedOrActiveAssets.map((asset) => (
                          <QueuedAssetCard
                            key={asset.id}
                            asset={asset}
                            exportFormat={exportFormat}
                            onRetry={handleRetryAsset}
                            onRemove={handleRemoveAsset}
                          />
                        ))}
                      </div>
                    )}

                    {/* Completed Metadata Cards */}
                    {mode === 'metadata' &&
                      completedMetadataAssets.length > 0 && (
                        <div className="mt-5 space-y-5">
                          {completedMetadataAssets.map((asset) => (
                            <MetadataResultCard
                              key={asset.id}
                              asset={asset}
                              activePlatform={activePlatform}
                              exportFormat={exportFormat}
                            />
                          ))}
                        </div>
                      )}

                    {/* Completed Prompt Cards (Exact Image 2 clean 2-column layout) */}
                    {mode === 'prompt' && completedPromptAssets.length > 0 && (
                      <div className="mt-5 space-y-5">
                        {completedPromptAssets.map((asset) => (
                          <PromptResultCard key={asset.id} asset={asset} />
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            </main>
          </div>
        )}
      </div>

      {/* Tutorial / Contact / Pricing Modals */}
      <Modals
        activeModal={activeModal}
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        siteSettings={siteSettings}
        onClose={() => setActiveModal(null)}
      />

      {/* Stacked Dark Popups (Exact Images 2 & 7 style — ONLY Sign-In & Metadata Batch Events) */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-5 bottom-5 z-50 flex w-[340px] max-w-[calc(100vw-2.5rem)] flex-col gap-2.5"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#04070f]/95 px-4 py-3.5 text-xs font-bold text-white shadow-[0_14px_36px_rgba(0,0,0,0.85)] backdrop-blur-xl"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[#04070f]">
                {toast.variant === 'info' ? (
                  <span className="text-[11px] font-black">i</span>
                ) : (
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                )}
              </span>
              <span className="leading-snug">{toast.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
