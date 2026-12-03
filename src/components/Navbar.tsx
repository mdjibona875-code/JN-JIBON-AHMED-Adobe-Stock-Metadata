import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CreditCard,
  LogOut,
  MessageCircle,
  PanelLeft,
  RotateCcw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { SiteSettings, UserProfileRecord } from '../types/site';
import { formatValidityStatus } from '../utils/firebaseService';

interface NavbarProps {
  siteSettings: SiteSettings;
  userProfile: UserProfileRecord | null;
  userDisplayName: string;
  userEmail: string;
  userPhotoUrl: string;
  creditsRemaining: number;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  adminPanelOpen: boolean;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onToggleAdminPanel: () => void;
  onResetWorkspace: () => void;
  onOpenModal: (modal: 'tutorial' | 'contact' | 'pricing') => void;
  onLogout: () => void;
}

export function Navbar({
  siteSettings,
  userProfile,
  userDisplayName,
  userEmail,
  userPhotoUrl,
  creditsRemaining,
  isAdmin,
  isSuperAdmin,
  adminPanelOpen,
  sidebarOpen,
  onToggleSidebar,
  onToggleAdminPanel,
  onResetWorkspace,
  onOpenModal,
  onLogout,
}: NavbarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [userAvatarFailed, setUserAvatarFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIconFailed(false);
  }, [siteSettings.siteIconUrl]);

  useEffect(() => {
    setUserAvatarFailed(false);
  }, [userPhotoUrl]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const avatarSrc =
    (!userAvatarFailed && userPhotoUrl) ||
    (!iconFailed && siteSettings.siteIconUrl) ||
    '';

  const initials = (userDisplayName || userEmail || 'JN')
    .slice(0, 2)
    .toUpperCase();

  const validity = formatValidityStatus(userProfile);

  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-4 border-b border-[#4ade80]/25 bg-[#0b111e]/85 px-4 shadow-[0_8px_30px_rgba(0,0,0,0.4)] backdrop-blur-xl sm:px-6">
      {/* Left: Brand & Sidebar/Reset Controls */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (adminPanelOpen) onToggleAdminPanel();
            else onResetWorkspace();
          }}
          className="flex cursor-pointer items-center gap-2.5 text-left"
          title={siteSettings.brandName}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#4ade80]/50 bg-gradient-to-br from-[#0ea5e9] to-[#10b981] text-[#04131a] shadow-[0_0_16px_rgba(74,222,128,0.28)]">
            {siteSettings.siteIconUrl && !iconFailed ? (
              <img
                src={siteSettings.siteIconUrl}
                alt={siteSettings.brandName}
                referrerPolicy="no-referrer"
                onError={() => setIconFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Zap className="h-5 w-5 fill-current" />
            )}
          </span>
          <span className="flex items-center gap-2">
            <span className="bg-gradient-to-r from-[#4ade80] to-[#22d3ee] bg-clip-text text-lg font-extrabold tracking-wide whitespace-nowrap text-transparent sm:text-xl">
              {siteSettings.brandName}
            </span>
            {siteSettings.headerBadgeText?.trim() && (
              <span className="hidden rounded-md border border-[#22d3ee]/40 bg-[#22d3ee]/12 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-[#22d3ee] sm:inline">
                {siteSettings.headerBadgeText}
              </span>
            )}
          </span>
        </button>

        {!adminPanelOpen && (
          <>
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
              title={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
              className="ml-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#4ade80]/25 bg-[#141e30]/90 text-[#4ade80] transition duration-150 hover:border-[#4ade80] hover:text-[#22d3ee]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onResetWorkspace}
              aria-label="Reset Workspace"
              title="Clear queue and reset workspace"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#4ade80]/25 bg-[#141e30]/90 text-[#4ade80] transition duration-150 hover:border-[#4ade80] hover:text-[#22d3ee]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {/* Right: Admin Button (ONLY for authorized admin), Utility Modals & Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {isAdmin && (
          <button
            type="button"
            onClick={onToggleAdminPanel}
            className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold whitespace-nowrap transition duration-150 ${
              adminPanelOpen
                ? 'border-[#4ade80] bg-[#4ade80] text-[#04131a]'
                : 'border-[#c084fc]/60 bg-[#7e22ce]/35 text-[#f3e8ff] shadow-[0_6px_16px_rgba(168,85,247,0.28)] hover:border-[#c084fc] hover:bg-[#7e22ce]/55'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{adminPanelOpen ? 'Studio' : 'Admin Panel'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenModal('tutorial')}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#4ade80]/45 bg-gradient-to-r from-[#0d9488] to-[#0284c7] px-3.5 text-xs font-extrabold whitespace-nowrap text-[#ecfdf5] shadow-[0_6px_16px_rgba(14,165,233,0.25)] transition duration-150 hover:brightness-110"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Tutorial</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('contact')}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#f43f5e]/50 bg-[#f43f5e]/18 px-3.5 text-xs font-extrabold whitespace-nowrap text-[#fda4af] transition duration-150 hover:border-[#f43f5e] hover:bg-[#f43f5e]/28"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Contact</span>
        </button>

        {siteSettings.subscriptionsEnabled !== false && (
          <button
            type="button"
            onClick={() => onOpenModal('pricing')}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#4ade80]/45 bg-gradient-to-r from-[#0d9488] to-[#0284c7] px-3.5 text-xs font-extrabold whitespace-nowrap text-[#ecfdf5] shadow-[0_6px_16px_rgba(14,165,233,0.25)] transition duration-150 hover:brightness-110"
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {siteSettings.plansButtonName || 'Pricing'}
            </span>
          </button>
        )}

        {/* Profile Avatar & Dropdown matching Image 5 structure */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((v) => !v)}
            aria-label="Account menu"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-[#4ade80] bg-[#141e30] shadow-[0_0_14px_rgba(74,222,128,0.32)] transition duration-150 hover:scale-105"
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={userDisplayName}
                referrerPolicy="no-referrer"
                onError={() => setUserAvatarFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xs font-extrabold text-[#4ade80]">
                {initials}
              </span>
            )}
          </button>

          {dropdownOpen && (
            <div className="absolute top-13 right-0 z-50 w-[310px] overflow-hidden rounded-2xl border border-white/12 bg-[#131a27]/98 shadow-[0_24px_60px_rgba(0,0,0,0.82)] backdrop-blur-2xl">
              {/* Top User Info */}
              <div className="flex items-center gap-3 border-b border-white/8 p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#a855f7] bg-[#141e30]">
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={userDisplayName}
                      referrerPolicy="no-referrer"
                      onError={() => setUserAvatarFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-sm font-extrabold text-[#4ade80]">
                      {initials}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] font-bold text-white">
                    {userEmail}
                  </div>
                  <div className="truncate text-xs text-[#94a3b8]">
                    {isSuperAdmin
                      ? 'Owner Super Admin'
                      : isAdmin
                        ? 'Admin Access'
                        : userProfile?.planName || 'Free Plan'}
                  </div>
                </div>
              </div>

              {/* Credits Remaining Box (Exact Image 5 styling) */}
              <div className="border-b border-white/8 p-4">
                <div className="mb-2 text-xs font-bold text-[#cbd5e1]">
                  Credits Remaining
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/12 bg-[#1c2433] px-3.5 py-2.5">
                  <span className="font-mono text-xl font-extrabold text-[#22d3ee] tabular-nums">
                    {creditsRemaining.toLocaleString()}
                  </span>
                  <div className="text-right">
                    <div className="text-xs font-semibold text-[#cbd5e1]">
                      {userProfile?.planName || 'Free credits'}
                    </div>
                    <div
                      className={`text-[10.5px] ${
                        validity.expired ? 'text-rose-400' : 'text-[#94a3b8]'
                      }`}
                    >
                      {validity.expiryText}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Account Actions */}
              <div className="border-b border-white/8 p-4">
                {siteSettings.subscriptionsEnabled !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenModal('pricing');
                    }}
                    className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#22c8e5] text-xs font-extrabold text-[#04131a] transition hover:brightness-110"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>Upgrade / Buy Credits</span>
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onToggleAdminPanel();
                    }}
                    className="mt-2.5 flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#c084fc]/45 bg-[#7e22ce]/25 text-xs font-extrabold text-[#f3e8ff] transition hover:bg-[#7e22ce]/40"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {adminPanelOpen ? 'Return to Studio' : 'Super Admin Control Center'}
                    </span>
                  </button>
                )}
              </div>

              {/* Sign Out Footer (Exact Image 5 style) */}
              <button
                type="button"
                onClick={() => {
                  setDropdownOpen(false);
                  onLogout();
                }}
                className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 text-xs font-bold text-[#cbd5e1] transition hover:bg-white/5 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
