'use client';

import React from 'react';
import {
  X,
  Settings,
  Keyboard,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Target,
  GraduationCap,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useVimMode } from '@/lib/settings';
import { useSoundEnabled } from '@/lib/sound';
import type { ThemeMode } from '@/lib/theme';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  learningMode: boolean;
  onToggleLearningMode: () => void;
  trainingMode: boolean;
  onToggleTrainingMode: () => void;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
  accent = 'sky',
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  accent?: 'sky' | 'emerald' | 'amber';
}) {
  const activeBg =
    accent === 'emerald'
      ? 'bg-emerald-600'
      : accent === 'amber'
        ? 'bg-amber-500'
        : 'bg-sky-600';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900 ${
        checked ? activeBg : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

const VIM_CHEATSHEET = [
  { keys: 'Échap / Ctrl+[', desc: 'Passer en mode Normal' },
  { keys: 'i / a / I / A', desc: 'Repasser en mode Insertion' },
  { keys: 'h / l', desc: 'Déplacer le curseur à gauche / droite' },
  { keys: 'k / j', desc: "Naviguer dans l'historique (haut / bas)" },
  { keys: 'w / b / 0 / $', desc: 'Mot suivant / précédent / début / fin' },
  { keys: 'x / dd / cc', desc: 'Supprimer caractère / effacer la ligne' },
];

export default function SettingsModal({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
  learningMode,
  onToggleLearningMode,
  trainingMode,
  onToggleTrainingMode,
}: SettingsModalProps) {
  const [vimMode, toggleVimMode] = useVimMode();
  const [soundEnabled, toggleSound] = useSoundEnabled();
  const isDark = theme === 'dark';

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:p-4 dark:bg-black/75">
          <div className="fixed inset-0" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modal-title"
            className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:h-auto sm:max-h-[88vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-slate-200 dark:bg-slate-900 sm:dark:border-slate-800"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Settings className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="settings-modal-title"
                    className="truncate font-display text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100"
                  >
                    Paramètres LinuxLab
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Personnalisez votre terminal, vos aides et votre confort visuel
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Fermer les paramètres"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="terminal-scroll flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {/* VIM Emulation Setting */}
              <div
                className={`rounded-xl border p-4 transition-colors ${
                  vimMode
                    ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800/70 dark:bg-emerald-950/25'
                    : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        vimMode
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      <Keyboard className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          Émulation VIM dans le terminal
                        </h3>
                        <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                          set -o vi
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        Active les raccourcis clavier type VIM (<code className="font-mono font-semibold">h</code>,{' '}
                        <code className="font-mono font-semibold">j</code>,{' '}
                        <code className="font-mono font-semibold">k</code>,{' '}
                        <code className="font-mono font-semibold">l</code>...) en mode Normal pour naviguer dans l’historique et déplacer le curseur.
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={vimMode}
                    onChange={toggleVimMode}
                    label="Activer l'émulation VIM dans le terminal"
                    accent="emerald"
                  />
                </div>

                {/* VIM Cheatsheet */}
                <div className="mt-3.5 grid grid-cols-1 gap-1.5 border-t border-slate-200/80 pt-3 sm:grid-cols-2 dark:border-slate-700/70">
                  {VIM_CHEATSHEET.map((item) => (
                    <div
                      key={item.keys}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] dark:bg-slate-900/70"
                    >
                      <code className="shrink-0 font-mono font-semibold text-sky-700 dark:text-sky-400">
                        {item.keys}
                      </code>
                      <span className="truncate text-right text-slate-600 dark:text-slate-300">
                        {item.desc}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Training Mode */}
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400">
                    <Target className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      Mode Entraînement
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Révèle automatiquement la solution d’un exercice après 3 tentatives infructueuses.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={trainingMode}
                  onChange={onToggleTrainingMode}
                  label="Activer le Mode Entraînement"
                  accent="emerald"
                />
              </div>

              {/* Learning Mode */}
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-amber-600 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-400">
                    <GraduationCap className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      Mode Apprentissage guidé
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Surligne les zones clés de l’interface avec des infobulles explicatives au survol.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={learningMode}
                  onChange={onToggleLearningMode}
                  label="Activer le Mode Apprentissage"
                  accent="amber"
                />
              </div>

              {/* Sound Effects */}
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400">
                    {soundEnabled ? (
                      <Volume2 className="h-4 w-4" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      Effets sonores du terminal
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Émet un léger signal acoustique lors des commandes réussies et du déblocage de badges.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={soundEnabled}
                  onChange={toggleSound}
                  label="Activer les effets sonores"
                  accent="sky"
                />
              </div>

              {/* Theme Appearance */}
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300">
                    {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      Mode sombre
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Interface sombre activée par défaut pour un confort optimal sur le terminal.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={isDark}
                  onChange={onToggleTheme}
                  label="Activer le mode sombre"
                  accent="sky"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-4 py-3 pb-safe sm:px-6 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                Terminé
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
