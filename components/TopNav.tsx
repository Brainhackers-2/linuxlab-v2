'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Terminal,
  BookOpen,
  CheckSquare,
  Compass,
  Sliders,
  Award,
  Sun,
  Moon,
  Trophy,
  GraduationCap,
  Target,
  Settings,
  Menu,
  X,
  Monitor,
  Search,
  LogIn,
  LogOut,
  User,
  Medal,
  ShieldCheck,
  Bell,
  Clock,
  MessageSquare,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import PWAInstallButton from '@/components/PWAInstallButton';
import LearningSpotlight from '@/components/LearningSpotlight';
import { useAuth } from '@/components/AuthProvider';
import {
  buildWhatsAppWebUrl,
  formatDiscoveryDurationLabel,
  formatDurationCompactHms,
} from '@/lib/supabase';
import type { ThemeMode } from '@/lib/theme';

export type AppTab =
  | 'terminal'
  | 'cours'
  | 'exercices'
  | 'commandes'
  | 'simulateurs'
  | 'desktop'
  | 'classement'
  | 'admin';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenExam: () => void;
  onOpenBadges: () => void;
  onOpenCommandPalette?: () => void;
  solvedCount: number;
  totalSteps: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  learningMode: boolean;
  onToggleLearningMode: () => void;
  trainingMode: boolean;
  onToggleTrainingMode: () => void;
  onOpenSettings: () => void;
  onOpenAuthModal: () => void;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  mobileLabel: string;
  primaryMobile?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'terminal', label: 'Terminal', mobileLabel: 'Terminal', primaryMobile: true, icon: Terminal },
  { id: 'cours', label: 'Cours', mobileLabel: 'Cours', icon: BookOpen },
  { id: 'exercices', label: 'Exercices', mobileLabel: 'Exercices', primaryMobile: true, icon: CheckSquare },
  { id: 'commandes', label: 'Commandes', mobileLabel: 'Atlas', icon: Compass },
  { id: 'simulateurs', label: 'Simulateurs', mobileLabel: 'Simus', icon: Sliders },
  { id: 'desktop', label: 'Bureau Ubuntu', mobileLabel: 'Ubuntu', icon: Monitor },
];

const PRIMARY_MOBILE_ITEMS = NAV_ITEMS.filter(
  (item) => item.primaryMobile && item.id !== 'desktop'
);
const SECONDARY_MOBILE_ITEMS = NAV_ITEMS.filter(
  (item) => !item.primaryMobile && item.id !== 'desktop'
);
const MOBILE_BOTTOM_NAV_ITEMS = NAV_ITEMS.filter((item) => item.id !== 'desktop');

export default function TopNav({
  activeTab,
  onSelectTab,
  onOpenExam,
  onOpenBadges,
  onOpenCommandPalette,
  solvedCount,
  totalSteps,
  unlockedBadgesCount,
  totalBadgesCount,
  theme,
  onToggleTheme,
  learningMode,
  onToggleLearningMode,
  trainingMode,
  onToggleTrainingMode,
  onOpenSettings,
  onOpenAuthModal,
}: TopNavProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const {
    user,
    profile,
    authReady,
    authBusy,
    isAdmin,
    isApproved,
    isTempAccess,
    tempSession,
    exitTempSession,
    visitorLimitSeconds,
    visitorRemainingSec,
    visitorExpired,
    dailyRemainingSeconds,
    notifications,
    unreadNotificationsCount,
    markRead,
    markAllRead,
    signOut,
  } = useAuth();
  const isDark = theme === 'dark';
  const discoveryLabel = formatDiscoveryDurationLabel(visitorLimitSeconds);

  const desktopNavItems = [
    ...NAV_ITEMS,
    { id: 'classement' as AppTab, label: 'Classement', mobileLabel: 'Rang', icon: Medal },
    ...(isAdmin
      ? [{ id: 'admin' as AppTab, label: 'Admin', mobileLabel: 'Admin', icon: ShieldCheck }]
      : []),
  ];

  const drawerSecondaryItems = [
    ...SECONDARY_MOBILE_ITEMS,
    { id: 'classement' as AppTab, label: 'Classement', mobileLabel: 'Rang', icon: Medal },
    ...(isAdmin
      ? [{ id: 'admin' as AppTab, label: 'Espace Admin', mobileLabel: 'Admin', icon: ShieldCheck }]
      : []),
  ];

  const handleSelectAndClose = (tab: AppTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full overflow-x-clip border-b border-slate-200/80 bg-white/85 pt-safe shadow-2xs backdrop-blur-md transition-colors dark:border-slate-800/80 dark:bg-slate-900/85">
        <div className="app-main-container flex flex-wrap items-center justify-between gap-2 py-2 sm:py-3 lg:flex-nowrap lg:gap-4">
          {/* Zone 1: Brand Logo + Mobile Primary Quick Tabs (Terminal & Exercices) */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => handleSelectAndClose('terminal')}
              aria-label="LinuxLab — Retour au terminal"
              className="flex h-8 shrink-0 items-center rounded-lg border border-slate-200/90 bg-white px-1.5 py-1 shadow-2xs transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-sky-500 sm:h-10 sm:px-2 dark:border-slate-700"
            >
              <Image
                src="/assets/aistudio/image_b62cf283.png"
                alt="LinuxLab"
                width={72}
                height={36}
                priority
                referrerPolicy="no-referrer"
                className="h-5 w-auto object-contain sm:h-7"
              />
            </button>

            {/* Primary Mobile Tabs always visible on < md */}
            <nav
              aria-label="Actions principales mobile"
              className="terminal-scroll flex min-w-0 flex-wrap items-center gap-1 overflow-x-auto md:hidden"
            >
              {PRIMARY_MOBILE_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectAndClose(item.id)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/80 dark:bg-sky-500/15 dark:text-sky-300'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span>{item.mobileLabel}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Zone 2: Tablet & Desktop Flex-Wrap / Scrollable Tabs */}
          <LearningSpotlight
            enabled={learningMode}
            title="Navigation principale"
            badgeLabel="Navigation"
            description="Basculez à tout moment entre le Terminal Bash interactif, les modules de cours, les séries de TP corrigés, l'Atlas des commandes et les simulateurs visuels."
            tip="Sur mobile, Terminal et Exercices restent visibles en haut et les autres onglets dans le menu."
            placement="bottom"
            align="center"
            className="hidden md:flex min-w-0 flex-1 items-center"
          >
            <nav
              className="terminal-scroll flex min-w-0 flex-wrap items-center gap-1 overflow-x-auto"
              aria-label="Navigation principale"
            >
              {desktopNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectAndClose(item.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all lg:gap-2 lg:px-3 lg:py-2 lg:text-sm ${
                      isActive
                        ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 shadow-2xs dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 lg:h-4 lg:w-4 ${
                        isActive ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </LearningSpotlight>

          {/* Zone 3: Primary CTA (Examen), Compact Desktop Controls & Mobile Hamburger */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Desktop/Tablet full utility controls (collapsed into hamburger on < md) */}
            <div className="hidden md:flex items-center gap-1.5 lg:gap-2">
              {onOpenCommandPalette && (
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  title="Palette de commandes rapide (Ctrl+K / Cmd+K)"
                  aria-label="Ouvrir la palette de commandes rapide"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:bg-sky-950/40 dark:hover:text-sky-300"
                >
                  <Search className="h-3.5 w-3.5 shrink-0" />
                  <kbd className="hidden xl:inline rounded border border-slate-300 bg-white px-1 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400">
                    Ctrl K
                  </kbd>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenBadges}
                title={`Voir vos badges de progression (${unlockedBadgesCount}/${totalBadgesCount}) et TP validés (${solvedCount}/${totalSteps})`}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap transition-colors hover:border-amber-300 hover:bg-amber-50/70 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-amber-700 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
              >
                <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
                <span>
                  {unlockedBadgesCount}/{totalBadgesCount}
                </span>
                <span className="hidden xl:inline text-slate-400 dark:text-slate-500">·</span>
                <span className="hidden xl:inline font-medium text-slate-500 dark:text-slate-400">
                  TP {solvedCount}/{totalSteps}
                </span>
              </button>
              <PWAInstallButton />
              <button
                type="button"
                onClick={onToggleLearningMode}
                aria-pressed={learningMode}
                aria-label={
                  learningMode
                    ? 'Désactiver le Mode Apprentissage'
                    : 'Activer le Mode Apprentissage'
                }
                title={
                  learningMode
                    ? 'Désactiver le Mode Apprentissage'
                    : 'Mode Apprentissage : surligne les zones clés et explique chaque composant au survol'
                }
                className={`hidden lg:inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                  learningMode
                    ? 'border-amber-400 bg-amber-50 text-amber-800 ring-2 ring-amber-400/30 dark:border-amber-500/80 dark:bg-amber-950/60 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                <GraduationCap
                  className={`h-4 w-4 shrink-0 ${
                    learningMode
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-sky-600 dark:text-sky-400'
                  }`}
                />
                <span className="hidden xl:inline">Mode Apprentissage</span>
              </button>
              <button
                type="button"
                onClick={onToggleTrainingMode}
                aria-pressed={trainingMode}
                aria-label={
                  trainingMode
                    ? 'Désactiver le Mode Entraînement'
                    : 'Activer le Mode Entraînement'
                }
                title={
                  trainingMode
                    ? 'Désactiver le Mode Entraînement (solution après 3 échecs)'
                    : 'Mode Entraînement : affiche automatiquement la solution attendue après 3 tentatives infructueuses'
                }
                className={`hidden lg:inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  trainingMode
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-400/30 dark:border-emerald-500/80 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                <Target
                  className={`h-4 w-4 shrink-0 ${
                    trainingMode
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="hidden xl:inline">Mode Entraînement</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Ouvrir les paramètres"
                title="Paramètres (émulation VIM, modes Apprentissage & Entraînement, sons)"
                className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <Settings className="h-4 w-4" />
                {(learningMode || trainingMode) && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-500 lg:hidden"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
                title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700 dark:hover:text-amber-200"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              {authReady && (
                user ? (
                  <div className="relative flex items-center gap-1.5">
                    {isApproved && (
                      <a
                        href={buildWhatsAppWebUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Ouvrir WhatsApp Web dans le navigateur"
                        title="Ouvrir WhatsApp Web (contacts & messages)"
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-300/80 bg-emerald-50/70 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                      >
                        <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                        <span className="hidden 2xl:inline">WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen((prev) => !prev)}
                      aria-label="Notifications"
                      title="Notifications"
                      className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Bell className="h-4 w-4" />
                      {unreadNotificationsCount > 0 && (
                        <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                          {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                        </span>
                      )}
                    </button>

                    {notifOpen && (
                      <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                        <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            Notifications ({notifications.length})
                          </span>
                          {unreadNotificationsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => void markAllRead()}
                              className="text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
                            >
                              Tout marquer lu
                            </button>
                          )}
                        </div>
                        <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                          {notifications.length === 0 ? (
                            <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                              Aucune notification pour le moment.
                            </p>
                          ) : (
                            notifications.slice(0, 10).map((n) => (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() => void markRead(n.id)}
                                className={`block w-full px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                                  !n.is_read ? 'bg-sky-50/60 dark:bg-sky-950/25' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {n.title}
                                  </span>
                                  {!n.is_read && (
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                                  {n.message}
                                </p>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {dailyRemainingSeconds !== null && (
                      <span
                        title={`Temps d'utilisation restant aujourd'hui : ${formatDurationCompactHms(dailyRemainingSeconds)}`}
                        className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border px-2 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                          dailyRemainingSeconds <= 300
                            ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                            : dailyRemainingSeconds <= 1800
                              ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatDurationCompactHms(dailyRemainingSeconds)}</span>
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signOut()}
                      title={`Connecté : ${profile?.display_name || user.email || 'Membre'} — Cliquer pour se déconnecter`}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300/80 bg-emerald-50/70 px-2.5 text-xs font-semibold text-emerald-800 whitespace-nowrap transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                    >
                      <User className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden xl:inline max-w-[96px] truncate">
                        {profile?.display_name?.split(' ')[0] || user.email?.split('@')[0] || 'Profil'}
                      </span>
                      <LogOut className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    </button>
                  </div>
                ) : isTempAccess && tempSession ? (
                  <div className="flex items-center gap-1.5">
                    <span
                      title={`Accès temporaire (${tempSession.label}) — Temps restant : ${formatDurationCompactHms(tempSession.remainingSeconds)}`}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                        tempSession.remainingSeconds <= 120
                          ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                          : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden xl:inline max-w-[90px] truncate font-sans">
                        {tempSession.label}
                      </span>
                      <span>{formatDurationCompactHms(tempSession.remainingSeconds)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={exitTempSession}
                      title="Quitter la session temporaire"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={onOpenAuthModal}
                    title={`Découverte gratuite ${discoveryLabel} — Connectez-vous ou demandez votre adhésion`}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${
                      visitorExpired
                        ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'border-sky-200 bg-sky-50/80 text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {visitorExpired ? 'Expiré' : formatDurationCompactHms(visitorRemainingSec)}
                    </span>
                    <span className="hidden xl:inline text-slate-400">·</span>
                    <LogIn className="hidden xl:inline h-3.5 w-3.5 shrink-0" />
                    <span className="hidden xl:inline">Connexion</span>
                  </button>
                )
              )}
            </div>

            {/* Always-Visible Primary CTA: Examen */}
            <LearningSpotlight
              enabled={learningMode}
              title="Examen Blanc chronométré"
              badgeLabel="Examen"
              description="Lancez un QCM complet chronométré pour tester vos acquis GNU/Linux sur l'ensemble du programme et obtenir une note détaillée."
              tip="Consultez aussi vos badges débloqués dans le menu ou avec l'icône trophée."
              placement="bottom"
              align="right"
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenExam();
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white whitespace-nowrap shadow-xs transition-colors hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 sm:h-9 sm:gap-2 sm:px-3.5 sm:text-sm dark:focus:ring-offset-slate-900"
              >
                <Award className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="lg:hidden">Examen</span>
                <span className="hidden lg:inline">Examen Blanc</span>
              </button>
            </LearningSpotlight>

            {/* Mobile Collapsible Hamburger Menu Trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500 md:hidden ${
                mobileMenuOpen
                  ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-600 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              {!mobileMenuOpen && (learningMode || trainingMode) && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-500"
                />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Collapsible Drawer for Secondary Tabs & Quick Preferences */}
        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.div
              id="mobile-nav-drawer"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden border-t border-slate-200 bg-slate-50/95 md:hidden dark:border-slate-800 dark:bg-slate-900/95"
            >
              <div className="app-main-container space-y-3 py-3">
                {/* Scrollable & flex-wrap secondary navigation tabs */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    Sections complémentaires
                  </p>
                  <nav
                    aria-label="Navigation secondaire mobile"
                    className="terminal-scroll flex flex-wrap items-center gap-1.5 overflow-x-auto pb-0.5"
                  >
                    {drawerSecondaryItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectAndClose(item.id)}
                          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                            isActive
                              ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 ${
                              isActive ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>
                </div>

                {/* Quick Actions & Preferences Grid */}
                <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenBadges();
                    }}
                    className="inline-flex min-h-[38px] items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                      <span>Badges</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {unlockedBadgesCount}/{totalBadgesCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    <span>Paramètres & VIM</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleTrainingMode}
                    aria-pressed={trainingMode}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      trainingMode
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Target
                      className={`h-3.5 w-3.5 shrink-0 ${
                        trainingMode ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">Mode Entraînement</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleLearningMode}
                    aria-pressed={learningMode}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      learningMode
                        ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <GraduationCap
                      className={`h-3.5 w-3.5 shrink-0 ${
                        learningMode ? 'text-amber-600 dark:text-amber-400' : 'text-sky-600 dark:text-sky-400'
                      }`}
                    />
                    <span className="truncate">Apprentissage</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {isDark ? (
                      <>
                        <Sun className="h-3.5 w-3.5 text-amber-300" />
                        <span>Mode clair</span>
                      </>
                    ) : (
                      <>
                        <Moon className="h-3.5 w-3.5 text-slate-600" />
                        <span>Mode sombre</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-end gap-1.5">
                    {onOpenCommandPalette && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenCommandPalette();
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>Chercher</span>
                      </button>
                    )}
                    <PWAInstallButton />
                  </div>
                </div>

                {authReady && isApproved && (
                  <a
                    href={buildWhatsAppWebUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border border-emerald-300/80 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Ouvrir WhatsApp Web (Contacts)</span>
                    </span>
                    <span className="text-[11px] opacity-80">Navigateur</span>
                  </a>
                )}

                {authReady && (
                  <div className="space-y-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                    {user ? (
                      <>
                        {dailyRemainingSeconds !== null && (
                          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                              <span>Temps restant aujourd’hui</span>
                            </span>
                            <span className="font-mono tabular-nums">
                              {formatDurationCompactHms(dailyRemainingSeconds)}
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => {
                            setMobileMenuOpen(false);
                            void signOut();
                          }}
                          className="inline-flex min-h-[38px] w-full items-center justify-between rounded-lg border border-emerald-300/80 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                        >
                          <span className="inline-flex items-center gap-2 truncate">
                            <User className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {profile?.display_name || user.email}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <LogOut className="h-3.5 w-3.5" />
                            <span>Déconnexion</span>
                          </span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenAuthModal();
                        }}
                        className="inline-flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <LogIn className="h-3.5 w-3.5" />
                          <span>Connexion / Demande d’adhésion</span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {visitorExpired ? 'Expiré' : formatDurationCompactHms(visitorRemainingSec)}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation (Bureau Ubuntu masqué sur mobile) */}
      <nav
        aria-label="Navigation mobile"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur pb-safe md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectAndClose(item.id)}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-lg transition-colors ${
                  isActive ? 'bg-sky-50 dark:bg-sky-500/15' : ''
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="truncate max-w-full leading-none">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
