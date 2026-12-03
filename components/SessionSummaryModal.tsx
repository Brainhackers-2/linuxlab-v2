'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Terminal,
  History,
  FileEdit,
  FilePlus2,
  Trash2,
  Shield,
  RotateCcw,
  Power,
  CheckCircle2,
  Download,
  Check,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ModifiedFileRecord } from '@/lib/linux/vfs';

export interface SessionSummaryData {
  reason: 'reset' | 'close';
  commands: string[];
  allCommands?: string[];
  modifiedFiles: ModifiedFileRecord[];
  user: string;
  cwd: string;
}

interface SessionSummaryModalProps {
  summary: SessionSummaryData | null;
  onClose: () => void;
}

function actionBadgeStyles(action: ModifiedFileRecord['action']): string {
  switch (action) {
    case 'créé':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'modifié':
      return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300';
    case 'droits':
      return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300';
    case 'supprimé':
      return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300';
  }
}

function ActionIcon({ action }: { action: ModifiedFileRecord['action'] }) {
  switch (action) {
    case 'créé':
      return <FilePlus2 className="h-3.5 w-3.5 shrink-0" />;
    case 'modifié':
      return <FileEdit className="h-3.5 w-3.5 shrink-0" />;
    case 'droits':
      return <Shield className="h-3.5 w-3.5 shrink-0" />;
    case 'supprimé':
      return <Trash2 className="h-3.5 w-3.5 shrink-0" />;
  }
}

export default function SessionSummaryModal({
  summary,
  onClose,
}: SessionSummaryModalProps) {
  const [exported, setExported] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isReset = summary?.reason === 'reset';

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const exportableCommands =
    summary?.allCommands && summary.allCommands.length > 0
      ? summary.allCommands
      : summary?.commands ?? [];

  const handleExportHistory = () => {
    if (!summary || exportableCommands.length === 0) return;

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
    const readableDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const lines = [
      '# LinuxLab — Historique des commandes',
      `# Événement : ${isReset ? 'Réinitialisation du terminal' : 'Fermeture du terminal'}`,
      `# Utilisateur : ${summary.user}`,
      `# Répertoire : ${summary.cwd}`,
      `# Date : ${readableDate}`,
      `# Commandes enregistrées : ${exportableCommands.length}`,
      '',
      ...exportableCommands,
      '',
    ];

    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `linuxlab-historique-${dateStamp}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    setExported(true);
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => {
      setExported(false);
      resetTimerRef.current = null;
    }, 2200);
  };

  const handleClose = () => {
    setExported(false);
    onClose();
  };

  return (
    <AnimatePresence>
      {summary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:p-4 dark:bg-black/75">
          <div className="fixed inset-0" onClick={handleClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-summary-title"
            className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:h-auto sm:max-h-[85vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-slate-200 dark:bg-slate-900 sm:dark:border-slate-800"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    isReset
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                      : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400'
                  }`}
                >
                  {isReset ? <RotateCcw className="h-5 w-5" /> : <Power className="h-5 w-5" />}
                </div>
                <div className="min-w-0">
                  <h2
                    id="session-summary-title"
                    className="truncate font-display text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100"
                  >
                    Récapitulatif de session
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isReset
                      ? 'Système de fichiers réinitialisé — bilan de votre session précédente'
                      : 'Fermeture du terminal — bilan des commandes et fichiers touchés'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Fermer le récapitulatif"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="terminal-scroll flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {/* Session Context Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Terminal className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>
                    Utilisateur :{' '}
                    <code className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {summary.user}
                    </code>
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span>Répertoire :</span>
                  <code className="truncate max-w-[200px] font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {summary.cwd}
                  </code>
                </div>
              </div>

              {/* 5 Last Commands */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    <History className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    <span>5 dernières commandes saisies</span>
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {summary.commands.length}/5
                  </span>
                </div>

                {summary.commands.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Aucune commande enregistrée au cours de cette session.
                  </p>
                ) : (
                  <ol className="space-y-1.5">
                    {summary.commands.map((cmd, idx) => (
                      <li
                        key={`${idx}-${cmd}`}
                        className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 dark:border-slate-800"
                      >
                        <span className="shrink-0 text-[11px] font-semibold text-emerald-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        <span className="shrink-0 text-slate-500">$</span>
                        <span className="min-w-0 flex-1 break-all">{cmd}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              {/* Recently Modified Files */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    <FileEdit className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Fichiers récemment modifiés</span>
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {summary.modifiedFiles.length} élément(s)
                  </span>
                </div>

                {summary.modifiedFiles.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Aucun fichier créé, modifié ou supprimé avant cette action.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {summary.modifiedFiles.map((file) => (
                      <li
                        key={`${file.path}-${file.action}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${actionBadgeStyles(
                              file.action
                            )}`}
                          >
                            <ActionIcon action={file.action} />
                            <span>{file.action}</span>
                          </span>
                          <code className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                            {file.path}
                          </code>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                          {file.at}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-safe text-xs sm:px-6 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {isReset
                    ? 'Un nouvel espace VFS propre est prêt.'
                    : 'Vos TP et votre historique restent disponibles.'}
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportHistory}
                  disabled={exportableCommands.length === 0}
                  title={
                    exportableCommands.length === 0
                      ? 'Aucune commande à exporter'
                      : `Télécharger l'historique (${exportableCommands.length} commande${exportableCommands.length > 1 ? 's' : ''}) en .txt`
                  }
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    exportableCommands.length === 0
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-600'
                      : exported
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-600 dark:hover:bg-sky-950/50 dark:hover:text-sky-300'
                  }`}
                >
                  {exported ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Exporté (.txt)</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        Exporter l’historique ({exportableCommands.length})
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                >
                  Fermer
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
