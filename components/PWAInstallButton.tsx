'use client';

import React, { useEffect, useState } from 'react';
import { Download, Monitor, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

const BANNER_DISMISSED_KEY = 'linuxlab-pwa-banner-dismissed';

export default function PWAInstallButton() {
  const { canInstallNative, showIOSGuide, isInstalled, triggerInstall } = usePWAInstall();
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = () => {
    if (canInstallNative) {
      void triggerInstall();
    } else {
      setGuideModalOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Télécharger / Installer LinuxLab sur votre appareil"
        aria-label="Installer l'application LinuxLab"
        className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2 text-xs font-semibold text-sky-700 whitespace-nowrap transition-colors hover:bg-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-500 sm:h-9 sm:px-3 dark:border-sky-700/80 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/60"
      >
        <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
        <span className="hidden sm:inline">Installer l&apos;app</span>
      </button>

      {guideModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setGuideModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div>
                  <h2
                    id="pwa-install-title"
                    className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    {showIOSGuide
                      ? 'Installer LinuxLab sur iPhone / iPad'
                      : 'Installer l’application LinuxLab'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mode application plein écran (PWA)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                aria-label="Fermer les instructions d'installation"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {showIOSGuide ? (
              <ol className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    1
                  </span>
                  <span className="leading-snug">
                    Appuyez sur l&apos;icône <Share className="mx-0.5 inline h-4 w-4 text-sky-600 dark:text-sky-400" />{' '}
                    <strong>Partager</strong> dans la barre Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    2
                  </span>
                  <span className="leading-snug">
                    Faites défiler et choisissez{' '}
                    <PlusSquare className="mx-0.5 inline h-4 w-4 text-sky-600 dark:text-sky-400" />{' '}
                    <strong>Sur l&apos;écran d&apos;accueil</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    3
                  </span>
                  <span className="leading-snug">
                    Touchez <strong>Ajouter</strong> en haut à droite pour lancer LinuxLab en application autonome.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    1
                  </span>
                  <span className="leading-snug">
                    <strong>Sur PC (Chrome / Edge)</strong> : cliquez sur l’icône{' '}
                    <Download className="mx-0.5 inline h-4 w-4 text-sky-600 dark:text-sky-400" />{' '}
                    dans la barre d’adresse en haut à droite, puis sur <strong>Installer</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    2
                  </span>
                  <span className="leading-snug">
                    <strong>Sur Android (Chrome)</strong> : ouvrez le menu <strong>⋮</strong> en haut à droite et touchez{' '}
                    <strong>Ajouter à l’écran d’accueil</strong> / <strong>Installer l’application</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideModalOpen(false)}
              className="mt-5 w-full rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function PWAInstallBanner() {
  const { canInstallNative, showIOSGuide, isInstalled, triggerInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    try {
      const hidden = window.localStorage.getItem(BANNER_DISMISSED_KEY) === '1';
      setDismissed(hidden);
    } catch {
      setDismissed(false);
    }
  }, []);

  if (isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleInstall = () => {
    if (canInstallNative) {
      void triggerInstall();
    } else {
      setGuideOpen(true);
    }
  };

  return (
    <>
      <div className="fixed bottom-20 left-3 z-40 max-w-[calc(100vw-8.5rem)] md:bottom-5 md:left-5 md:max-w-sm">
        <div className="flex items-center gap-2.5 rounded-2xl border border-sky-200 bg-white/95 p-2.5 pl-3 shadow-xl backdrop-blur dark:border-sky-800/80 dark:bg-slate-900/95">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white">
            <Download className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xs font-bold text-slate-900 dark:text-slate-100">
              Télécharger LinuxLab
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {canInstallNative
                ? 'Installation directe (PC & Mobile)'
                : showIOSGuide
                  ? 'Ajouter sur iPhone / iPad'
                  : 'App bureau & mobile'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleInstall}
            className="shrink-0 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
          >
            Installer
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Masquer"
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                  {showIOSGuide ? <Smartphone className="h-5 w-5" /> : <Monitor className="h-5 w-5" />}
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Installer LinuxLab
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Application autonome sur Mobile & PC
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {showIOSGuide ? (
              <ol className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold dark:bg-slate-800">
                    1
                  </span>
                  <span>
                    Touchez <Share className="mx-0.5 inline h-4 w-4 text-sky-600" /> <strong>Partager</strong> dans Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold dark:bg-slate-800">
                    2
                  </span>
                  <span>
                    Choisissez <PlusSquare className="mx-0.5 inline h-4 w-4 text-sky-600" />{' '}
                    <strong>Sur l&apos;écran d&apos;accueil</strong> puis <strong>Ajouter</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold dark:bg-slate-800">
                    PC
                  </span>
                  <span>
                    Dans <strong>Chrome / Edge</strong> : cliquez sur l’icône{' '}
                    <Download className="mx-0.5 inline h-4 w-4 text-sky-600" /> à droite de la barre d’adresse, puis <strong>Installer</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-bold dark:bg-slate-800">
                    Tel
                  </span>
                  <span>
                    Sur <strong>Android (Chrome)</strong> : menu <strong>⋮</strong> →{' '}
                    <strong>Installer l’application</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-5 w-full rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
