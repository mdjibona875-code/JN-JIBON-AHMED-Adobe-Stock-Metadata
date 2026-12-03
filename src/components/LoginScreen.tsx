import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MailCheck,
  MessageCircle,
  RefreshCw,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { buildWhatsAppSupportLink, type SiteSettings } from '../types/site';
import { AmbientSphereBackground } from './AmbientSphereBackground';

interface LoginScreenProps {
  siteSettings: SiteSettings;
  pendingUnverifiedUser: User | null;
  blockedNotice: string | null;
  onVerificationConfirmed: () => Promise<void>;
  onGoogleSuccess?: () => void;
}

function isGmailAddress(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@gmail\.com$/.test(normalized);
}

export function LoginScreen({
  siteSettings,
  pendingUnverifiedUser,
  blockedNotice,
  onVerificationConfirmed,
}: LoginScreenProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Auto-check Gmail verification every 4 seconds while waiting
  useEffect(() => {
    if (!pendingUnverifiedUser) return;
    const id = window.setInterval(() => {
      void onVerificationConfirmed();
    }, 4000);
    return () => window.clearInterval(id);
  }, [pendingUnverifiedUser, onVerificationConfirmed]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified) {
        await sendEmailVerification(result.user, { url: window.location.origin });
        setInfoMsg(
          'A verification link was sent to your Gmail. Please check your Inbox or Spam folder and verify before entering.'
        );
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Google sign-in popup was closed. Please select your Gmail account to continue.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Popup was blocked by your browser. Please allow popups and try again.');
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Google sign-in failed. Please try again.'
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!isGmailAddress(trimmedEmail)) {
      setErrorMsg('Please enter a valid real @gmail.com email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (authMode === 'signup') {
        const cred = await createUserWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        await sendEmailVerification(cred.user, { url: window.location.origin });
        setInfoMsg(
          `Verification link sent to ${trimmedEmail}! Open your Gmail Inbox or Spam folder, click the link, then click "I've Verified My Gmail".`
        );
      } else {
        const cred = await signInWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        if (!cred.user.emailVerified) {
          try {
            await sendEmailVerification(cred.user, { url: window.location.origin });
          } catch {
            // Firebase throttles rapid verification emails; still show verify screen
          }
          setInfoMsg(
            `Your Gmail (${trimmedEmail}) is not verified yet. Check your Gmail Inbox or Spam folder for the verification link.`
          );
        }
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console. Please use "Continue with Google" above or enable Email/Password in Firebase Authentication.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('This Gmail is already registered. Switch to Sign in below.');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg('Invalid Gmail or password. If you signed up with Google, use "Continue with Google".');
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Too many attempts. Please wait a minute and try again.');
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Authentication failed. Please try again.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!isGmailAddress(trimmedEmail)) {
      setErrorMsg('Enter your @gmail.com address above first, then click Forgot password.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfoMsg(
        `Password reset email sent to ${trimmedEmail}. Check your Gmail Inbox or Spam folder.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not send password reset email.'
      );
    }
  };

  const handleResendVerification = async () => {
    if (!pendingUnverifiedUser) return;
    setResending(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendEmailVerification(pendingUnverifiedUser, {
        url: window.location.origin,
      });
      setInfoMsg(
        `Fresh verification link sent to ${pendingUnverifiedUser.email}. Check both Inbox and Spam folders.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Please wait a moment before requesting another verification link.'
      );
    } finally {
      setResending(false);
    }
  };

  const handleCheckVerification = async () => {
    setCheckingVerify(true);
    setErrorMsg(null);
    try {
      await onVerificationConfirmed();
      if (auth.currentUser && !auth.currentUser.emailVerified) {
        setErrorMsg(
          'Email is still not verified. Please click the verification link in your Gmail Inbox or Spam folder first.'
        );
      }
    } finally {
      setCheckingVerify(false);
    }
  };

  const brandInitials = (siteSettings.brandName || 'JN')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4 py-8">
      <AmbientSphereBackground />

      {/* Frosted Glassmorphism Login Card matching Image 6 */}
      <div className="relative z-10 w-full max-w-[436px] rounded-[24px] border border-white/12 bg-[#162038]/55 px-7 py-8 text-center shadow-[0_32px_90px_rgba(3,6,18,0.72)] backdrop-blur-2xl sm:px-9 sm:py-9">
        {/* Top Circular Avatar / Site Icon */}
        <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#4ade80] bg-[#131d33] shadow-[0_0_20px_rgba(74,222,128,0.3)]">
          {siteSettings.siteIconUrl && !avatarFailed ? (
            <img
              src={siteSettings.siteIconUrl}
              alt={siteSettings.brandName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-sm font-extrabold text-[#4ade80]">
              {brandInitials || 'JN'}
            </span>
          )}
        </div>

        {/* Heading & Subtitle */}
        <h1 className="text-[26px] font-extrabold tracking-tight text-white">
          {siteSettings.loginHeading}
        </h1>
        <p className="mt-1.5 text-[12.5px] font-medium text-[#4ade80]">
          {siteSettings.loginSubtitle}
        </p>

        {/* Blocked Notice */}
        {blockedNotice && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/55 px-3.5 py-3 text-left text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{blockedNotice}</span>
          </div>
        )}

        {/* Verification Pending Gate — strictly blocks unverified emails */}
        {pendingUnverifiedUser ? (
          <div className="mt-6 space-y-4 text-left">
            <div className="rounded-xl border border-[#4ade80]/30 bg-[#0d1629]/80 p-4 text-center">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/15 text-[#22d3ee]">
                <MailCheck className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-white">
                Verify Your Gmail to Continue
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#cbd5e1]">
                We sent a verification link to{' '}
                <strong className="text-[#4ade80]">
                  {pendingUnverifiedUser.email}
                </strong>
                . Check your Gmail <strong>Inbox</strong> and{' '}
                <strong>Spam</strong> folder, open the link to verify, then
                click below.
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="rounded-xl border border-[#4ade80]/35 bg-emerald-950/45 px-3.5 py-2.5 text-xs text-emerald-200">
                {infoMsg}
              </div>
            )}

            <button
              type="button"
              disabled={checkingVerify}
              onClick={handleCheckVerification}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#06b6d4] to-[#10b981] text-sm font-extrabold text-[#04131a] shadow-[0_10px_24px_rgba(16,185,129,0.28)] transition hover:brightness-110 disabled:opacity-60"
            >
              {checkingVerify ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>I&apos;ve Verified My Gmail</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={resending}
                onClick={handleResendVerification}
                className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#1b2744]/80 text-xs font-semibold text-[#e2e8f0] transition hover:border-[#22d3ee]/60 disabled:opacity-60"
              >
                {resending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Resend Link</span>
              </button>

              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="flex h-10 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-[#1b2744]/80 text-xs font-semibold text-[#cbd5e1] transition hover:border-rose-400/50 hover:text-rose-200"
              >
                Use Another Gmail
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Google Sign-In Box matching Image 6 (20 free credits) */}
            <div className="mt-5 rounded-xl border border-[#4ade80]/22 bg-[#0e1729]/65 p-4">
              <p className="mb-3.5 text-[13px] font-bold leading-snug text-white">
                {siteSettings.welcomeBonusText}
              </p>

              <button
                type="button"
                disabled={googleLoading}
                onClick={handleGoogleSignIn}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-white px-4 text-[13.5px] font-bold text-[#111827] shadow-[0_6px_18px_rgba(0,0,0,0.28)] transition hover:bg-slate-100 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-70"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#111827]" />
                ) : (
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>
            </div>

            {/* Divider matching Image 6 */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-medium text-[#94a3b8]">
                Or sign in with Gmail verification
              </span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            {/* Gmail + Password Form matching Image 6 */}
            <form onSubmit={handleEmailAuth} className="space-y-3 text-left">
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="yourname@gmail.com"
                autoComplete="email"
                required
                className="h-11 w-full rounded-xl border border-white/12 bg-[#233154]/65 px-4 text-[13px] font-medium text-[#ecfdf5] placeholder-[#6ee7b7]/80 outline-none transition focus:border-[#4ade80] focus:bg-[#2a3b63]/80"
              />

              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Password (min 6 chars)"
                autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                required
                className="h-11 w-full rounded-xl border border-white/12 bg-[#233154]/65 px-4 text-[13px] font-medium text-[#ecfdf5] placeholder-[#6ee7b7]/80 outline-none transition focus:border-[#4ade80] focus:bg-[#2a3b63]/80"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="cursor-pointer text-[11.5px] font-medium text-[#6ee7b7] transition hover:text-[#22d3ee]"
                >
                  Forgot password?
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/55 px-3.5 py-2.5 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="rounded-xl border border-[#4ade80]/35 bg-emerald-950/45 px-3.5 py-2.5 text-xs text-emerald-200">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-1 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#06b6d4] via-[#10b981] to-[#10b981] text-[13.5px] font-extrabold text-[#04131a] shadow-[0_10px_25px_rgba(16,185,129,0.28)] transition hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {authMode === 'signin'
                    ? 'Login with Verified Gmail'
                    : 'Sign Up & Send Verification Link'}
                </span>
              </button>
            </form>

            {/* Sign up / Sign in Toggle */}
            <p className="mt-5 text-xs text-[#cbd5e1]">
              {authMode === 'signin' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="cursor-pointer font-bold text-[#4ade80] underline decoration-[#4ade80]/60 underline-offset-2 hover:text-[#22d3ee]"
                  >
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="cursor-pointer font-bold text-[#4ade80] underline decoration-[#4ade80]/60 underline-offset-2 hover:text-[#22d3ee]"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </>
        )}

        {/* Bottom WhatsApp Support Pill matching Image 6 */}
        <div className="mt-4 flex justify-center">
          <a
            href={buildWhatsAppSupportLink(siteSettings, {
              email: pendingUnverifiedUser?.email || email || 'Guest',
              status: 'Login Help',
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#22c55e]/35 bg-[#102c28]/80 px-3.5 text-[11.5px] font-semibold text-[#4ade80] transition hover:border-[#4ade80] hover:bg-[#133b35]"
          >
            <MessageCircle className="h-3.5 w-3.5 fill-current" />
            <span>{siteSettings.whatsappLabel || 'WhatsApp Support'}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
