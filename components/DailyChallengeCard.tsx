'use client';

import React, { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Lightbulb,
  Eye,
  EyeOff,
  Play,
  Sparkles,
  Copy,
  Check,
  Terminal as TerminalIcon,
  ShieldAlert,
  Gauge,
} from 'lucide-react';
import {
  DailyChallengeInfo,
  DailyDifficulty,
  DAILY_DIFFICULTIES,
} from '@/lib/data/dailyChallenge';

interface DailyChallengeCardProps {
  daily: DailyChallengeInfo | null;
  countdown: string;
  isSolved: boolean;
  currentUser: string;
  isAuthPending: boolean;
  selectedDifficulty: DailyDifficulty;
  onSelectDifficulty: (difficulty: DailyDifficulty) => void;
  onExecuteQuick: (command: string) => void;
  onFocusTerminal: () => void;
  onPassRoot: () => void;
  onAskLia: (
    question: string,
    meta?: { title: string; prompt: string; dailyDifficulty?: DailyDifficulty }
  ) => void;
}

const DIFFICULTY_STYLES: Record<DailyDifficulty, string> = {
  Débutant:
    'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/80 dark:bg-emerald-950/60 dark:text-emerald-200',
  Intermédiaire:
    'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700/80 dark:bg-sky-950/60 dark:text-sky-200',
  Avancé:
    'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/80 dark:bg-amber-950/60 dark:text-amber-200',
};

export default function DailyChallengeCard({
  daily,
  countdown,
  isSolved,
  currentUser,
  isAuthPending,
  selectedDifficulty,
  onSelectDifficulty,
  onExecuteQuick,
  onFocusTerminal,
  onPassRoot,
  onAskLia,
}: DailyChallengeCardProps) {
  const [hintOpen, setHintOpen] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!daily) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5 transition-colors dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Défi du jour
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chargement de l’exercice quotidien...
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const { challenge, requiresRoot, formattedDate } = daily;

  const handleCopy = () => {
    navigator.clipboard?.writeText(challenge.solution);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section
      className={`rounded-xl border p-4 transition-colors sm:p-5 ${
        isSolved
          ? 'border-emerald-300 bg-emerald-50/35 dark:border-emerald-800/70 dark:bg-emerald-950/20'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          {/* Header Row */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  isSolved
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300'
                    : 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-400'
                }`}
              >
                {isSolved ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <CalendarClock className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Défi du jour
                  </h2>
                  <span className="hidden text-xs text-slate-400 sm:inline dark:text-slate-500">·</span>
                  <span className="text-xs font-medium capitalize text-slate-600 dark:text-slate-300">
                    {formattedDate}
                  </span>
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-sky-700 dark:text-sky-400">
                    {challenge.categoryLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="hidden sm:inline">{challenge.sourceMirror}</span>
                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Renouvellement : {countdown}
                  </span>
                </p>
              </div>
            </div>

            {isSolved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>Défi du jour réussi</span>
              </span>
            )}
          </div>

          {/* Difficulty Selector -> triggers tailored Lia challenge via assistantContext */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Gauge className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>Défi personnalisé par Lia :</span>
            </div>
            <div
              role="group"
              aria-label="Choisir la difficulté du défi généré par Lia"
              className="flex flex-wrap items-center gap-1.5"
            >
              {DAILY_DIFFICULTIES.map((level) => {
                const isSelected = selectedDifficulty === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onSelectDifficulty(level);
                      onAskLia(
                        `Génère-moi un Défi du jour GNU/Linux de niveau **${level}** adapté à mon environnement LinuxLab (thème suggéré : ${challenge.categoryLabel}), avec objectifs précis, indice discret et commande d'amorce exécutable.`,
                        {
                          title: `Défi du jour · ${level}`,
                          prompt: `Niveau ${level} — Thème : ${challenge.categoryLabel} (${challenge.prompt})`,
                          dailyDifficulty: level,
                        }
                      );
                    }}
                    className={`inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      isSelected
                        ? DIFFICULTY_STYLES[level]
                        : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-600 dark:hover:text-white'
                    }`}
                  >
                    <Sparkles className="h-3 w-3 shrink-0 opacity-80" />
                    <span>{level}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt */}
          <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
            {challenge.prompt}
          </p>

          {/* Root Warning if Challenge requires Admin Privileges */}
          {requiresRoot && currentUser !== 'root' && !isSolved && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Droits administrateur requis : tapez{' '}
                  <code className="font-mono font-semibold">su -</code> (mdp :{' '}
                  <code className="font-mono font-semibold">root</code>) dans le terminal avant de créer des comptes/groupes.
                </span>
              </div>
              <button
                type="button"
                disabled={isAuthPending}
                onClick={onPassRoot}
                className="min-h-[36px] shrink-0 rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Passer root
              </button>
            </div>
          )}

          {/* Action Controls */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onFocusTerminal}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:min-h-0 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <TerminalIcon className="h-3.5 w-3.5" />
              <span>Saisir dans le terminal</span>
            </button>

            <button
              type="button"
              onClick={() => setHintOpen((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
              <span>{hintOpen ? 'Masquer indice' : 'Indice'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSolutionOpen((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {solutionOpen ? (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Masquer corrigé</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Corrigé</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isAuthPending}
              onClick={() => onExecuteQuick(challenge.quickCommand)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 sm:min-h-0 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Exécuter la solution</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onAskLia(
                  `Aide-moi à comprendre et résoudre le défi du jour (niveau ${selectedDifficulty}) : "${challenge.prompt}"`,
                  {
                    title: `Défi du jour · ${selectedDifficulty}`,
                    prompt: challenge.prompt,
                    dailyDifficulty: selectedDifficulty,
                  }
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Aide Lia</span>
            </button>
          </div>

          {/* Expandable Hint */}
          {hintOpen && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
              <span className="font-semibold">Indice :</span> {challenge.hint}
            </div>
          )}

          {/* Expandable Solution */}
          {solutionOpen && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <code className="min-w-0 font-mono text-xs font-semibold text-sky-700 break-all dark:text-sky-400">
                  $ {challenge.solution}
                </code>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onAskLia(
                        `Explique-moi en détail comment fonctionne cette commande du défi du jour : \`${challenge.solution}\`.`,
                        {
                          title: `Défi du jour · ${selectedDifficulty}`,
                          prompt: challenge.solution,
                          dailyDifficulty: selectedDifficulty,
                        }
                      )
                    }
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/50"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Expliquer</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                    title="Copier la commande"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {challenge.explanation}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
