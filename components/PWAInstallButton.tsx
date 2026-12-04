'use client';

import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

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
        title="Installer LinuxLab sur votre appareil"
        aria-label="Installer l'application LinuxLab"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 text-xs font-semibold text-sky-700 whitespace-nowrap transition-colors hover:bg-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-500 sm:h-9 sm:w-auto sm:px-2.5 dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/60"
      >
        <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
        <span className="hidden lg:inline">Installer</span>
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
