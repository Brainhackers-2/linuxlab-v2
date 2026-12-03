'use client';

import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  Circle,
  Lightbulb,
  Eye,
  EyeOff,
  Play,
  Copy,
  Check,
  Repeat,
  ArrowRight,
  Shuffle,
  Flame,
  BookMarked,
  Sparkles,
  ShieldAlert,
  LogOut,
  Target,
} from 'lucide-react';
import { EXERCISE_SERIES } from '@/lib/data/exercises';
import {
  DRILL_CATEGORY_OPTIONS,
  DrillCategory,
  generateDrillChallenge,
} from '@/lib/data/drillGenerator';
import { VfsState } from '@/lib/linux/vfs';
import LinuxTerminal, { TerminalEntry } from '@/components/LinuxTerminal';

interface ExercisesWorkbenchProps {
  vfs: VfsState;
  entries: TerminalEntry[];
  solvedStepIds: string[];
  onExecute: (cmd: string) => VfsState;
  onCancelAuth?: () => void;
  onClear: () => void;
  onReset: () => void;
  onCloseSession?: () => void;
  onToggleStepSolved: (stepId: string) => void;
  onDrillSolved?: (drillTitle: string, round: number) => void;
  onAskLia: (question: string, exerciseMeta?: { title: string; prompt: string }) => void;
  disableGlobalShortcuts?: boolean;
  trainingMode: boolean;
  onToggleTrainingMode?: () => void;
  initialSeriesId?: string;
}

type WorkbenchMode = 'series' | 'drill';
type RepetitionTarget = 10 | 25 | 50 | 'inf';

export default function ExercisesWorkbench({
  vfs,
  entries,
  solvedStepIds,
  onExecute,
  onCancelAuth,
  onClear,
  onReset,
  onCloseSession,
  onToggleStepSolved,
  onDrillSolved,
  onAskLia,
  disableGlobalShortcuts = false,
  trainingMode,
  onToggleTrainingMode,
  initialSeriesId,
}: ExercisesWorkbenchProps) {
  const [mode, setMode] = useState<WorkbenchMode>('series');

  // Series mode state
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(
    initialSeriesId || EXERCISE_SERIES[0].id
  );
  const [focusedStepId, setFocusedStepId] = useState<string | null>(null);
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({});
  const [seriesFailedAttempts, setSeriesFailedAttempts] = useState<Record<string, number>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Drill mode state (high-repetition / endless)
  const [drillCategory, setDrillCategory] = useState<DrillCategory>('mix');
  const [targetReps, setTargetReps] = useState<RepetitionTarget>('inf');
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [salt, setSalt] = useState<number>(0);
  const [drillSolvedIds, setDrillSolvedIds] = useState<Record<string, boolean>>({});
  const [drillFailedAttempts, setDrillFailedAttempts] = useState<Record<string, number>>({});
  const [totalDrillCompleted, setTotalDrillCompleted] = useState<number>(0);
  const [drillHintOpen, setDrillHintOpen] = useState<boolean>(false);
  const [drillSolOpen, setDrillSolOpen] = useState<boolean>(false);

  const activeSeries =
    EXERCISE_SERIES.find((s) => s.id === selectedSeriesId) || EXERCISE_SERIES[0];

  const solvedInSeries = activeSeries.steps.filter((st) =>
    solvedStepIds.includes(st.id)
  ).length;

  const activeTargetStep =
    activeSeries.steps.find(
      (st) => st.id === focusedStepId && !solvedStepIds.includes(st.id)
    ) ??
    activeSeries.steps.find((st) => !solvedStepIds.includes(st.id)) ??
    null;

  const activeDrill = useMemo(
    () => generateDrillChallenge(drillCategory, roundNumber, salt),
    [drillCategory, roundNumber, salt]
  );

  const isDrillSolved = Boolean(drillSolvedIds[activeDrill.id]);

  const handleTerminalExecute = (cmd: string) => {
    const wasAuthPending = Boolean(vfs.pendingAuth);
    const pendingCmd = vfs.pendingAuth?.pendingCommand;
    const nextState = onExecute(cmd);
    const cmdForValidation = pendingCmd || cmd;
    const trimmedCmd = cmdForValidation.trim();

    // Do not count intermediate auth prompts or passive navigation/shell controls as failed attempts
    if (wasAuthPending && !pendingCmd) return;
    if (wasAuthPending && pendingCmd && !nextState.sudoAuthenticated) return;
    const isPassiveCommand =
      !trimmedCmd || /^(clear|help|history|su(\s+-.*)?|exit)(\s|$)/i.test(trimmedCmd);

    if (mode === 'drill' && !drillSolvedIds[activeDrill.id]) {
      if (activeDrill.validate(nextState, cmdForValidation)) {
        setDrillSolvedIds((prev) => ({ ...prev, [activeDrill.id]: true }));
        setTotalDrillCompleted((c) => c + 1);
        onDrillSolved?.(activeDrill.prompt, roundNumber);
      } else if (!isPassiveCommand) {
        setDrillFailedAttempts((prev) => ({
          ...prev,
          [activeDrill.id]: (prev[activeDrill.id] ?? 0) + 1,
        }));
      }
      return;
    }

    if (mode === 'series' && activeTargetStep && !isPassiveCommand) {
      const anySeriesStepSolved = activeSeries.steps.some(
        (st) =>
          !solvedStepIds.includes(st.id) &&
          Boolean(st.validate?.(nextState, cmdForValidation))
      );
      if (!anySeriesStepSolved) {
        setSeriesFailedAttempts((prev) => ({
          ...prev,
          [activeTargetStep.id]: (prev[activeTargetStep.id] ?? 0) + 1,
        }));
      }
    }
  };

  const needsAdminContext =
    (mode === 'series' &&
      (activeSeries.id === 'ex2-slide65' || activeSeries.id === 'slide67-synthese')) ||
    (mode === 'drill' && activeDrill.category === 'utilisateurs');

  const handleNextRound = () => {
    setRoundNumber((r) => r + 1);
    setDrillHintOpen(false);
    setDrillSolOpen(false);
  };

  const handleNewVariant = () => {
    setSalt((s) => s + 1);
    setDrillHintOpen(false);
    setDrillSolOpen(false);
  };

  const handleSelectDrillCategory = (cat: DrillCategory) => {
    setDrillCategory(cat);
    setRoundNumber(1);
    setSalt(0);
    setDrillHintOpen(false);
    setDrillSolOpen(false);
  };

  const handleRestartDrillSession = () => {
    setRoundNumber(1);
    setSalt((s) => s + 1);
    setDrillSolvedIds({});
    setTotalDrillCompleted(0);
    setDrillHintOpen(false);
    setDrillSolOpen(false);
    onReset();
  };

  const toggleHint = (id: string) =>
    setOpenHints((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleSolution = (id: string) =>
    setOpenSolutions((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const isTargetReached =
    targetReps !== 'inf' && roundNumber > targetReps;

  return (
    <div className="space-y-5">
      {/* Top Mode & Selector Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 transition-colors dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Ateliers Pratiques & Répétitions Intensives
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Suivez les TP exacts du cours ou enchaînez des répétitions générées à l’infini jusqu’à maîtrise totale.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {onToggleTrainingMode && (
              <button
                type="button"
                onClick={onToggleTrainingMode}
                aria-pressed={trainingMode}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors sm:min-h-0 ${
                  trainingMode
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-500/80 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Affiche automatiquement la solution attendue après 3 tentatives infructueuses"
              >
                <Target
                  className={`h-3.5 w-3.5 ${
                    trainingMode
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span>
                  Mode Entraînement {trainingMode ? 'actif (3 essais)' : '(off)'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('series')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors sm:min-h-0 ${
                mode === 'series'
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <BookMarked className="h-3.5 w-3.5" />
              <span>TP & Exercices du Prof</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('drill')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors sm:min-h-0 ${
                mode === 'drill'
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              <span>Mode Répétition Intensive (∞)</span>
            </button>
          </div>
        </div>

        {mode === 'series' ? (
          <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Sélectionnez une série du programme :
              </span>
              <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                Série active : {solvedInSeries}/{activeSeries.steps.length} validées
              </span>
            </div>
            <div className="terminal-scroll flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
              {EXERCISE_SERIES.map((series) => {
                const active = series.id === activeSeries.id;
                const doneCount = series.steps.filter((st) =>
                  solvedStepIds.includes(st.id)
                ).length;
                return (
                  <button
                    key={series.id}
                    type="button"
                    onClick={() => setSelectedSeriesId(series.id)}
                    className={`shrink-0 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="font-semibold">{series.title.split('—')[0].trim()}</span>
                    <span
                      className={`ml-2 font-mono tabular-nums ${
                        active ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {doneCount}/{series.steps.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Objectif de répétitions :
                </span>
                {([10, 25, 50, 'inf'] as RepetitionTarget[]).map((rep) => (
                  <button
                    key={String(rep)}
                    type="button"
                    onClick={() => setTargetReps(rep)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                      targetReps === rep
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {rep === 'inf' ? '∞ Sans fin' : `${rep} répétitions`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5 text-amber-600 tabular-nums dark:text-amber-400">
                  <Flame className="h-4 w-4" />
                  <span>{totalDrillCompleted} réussies</span>
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="font-mono text-sky-700 tabular-nums dark:text-sky-400">
                  Répétition #{roundNumber}
                  {targetReps !== 'inf' ? ` / ${targetReps}` : ''}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DRILL_CATEGORY_OPTIONS.map((opt) => {
                const active = drillCategory === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectDrillCategory(opt.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-500 dark:bg-sky-500/20 dark:text-sky-300'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Two-Zone Interactive Sandbox */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6 items-start">
        {/* Left Pane */}
        <div className="lg:col-span-5 min-w-0 rounded-xl border border-slate-200 bg-white transition-colors dark:border-slate-800 dark:bg-slate-900">
          {mode === 'series' ? (
            <>
              <div className="border-b border-slate-100 p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sky-700 dark:text-sky-400">{activeSeries.difficulty}</span>
                    <span>·</span>
                    <span>{activeSeries.source}</span>
                  </div>
                  <a
                    href="#workbench-terminal"
                    className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 lg:hidden dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                  >
                    <span>Terminal ↓</span>
                  </a>
                </div>
                <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {activeSeries.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeSeries.description}
                </p>
              </div>

              <div className="terminal-scroll max-h-[380px] divide-y divide-slate-100 overflow-y-auto sm:max-h-[560px] dark:divide-slate-800">
                {activeSeries.steps.map((step) => {
                  const isSolved = solvedStepIds.includes(step.id);
                  const isTargetStep = activeTargetStep?.id === step.id;
                  const stepAttempts = seriesFailedAttempts[step.id] ?? 0;
                  const autoRevealedByTraining =
                    trainingMode && !isSolved && stepAttempts >= 3;
                  const showHint = !!openHints[step.id];
                  const showSol = !!openSolutions[step.id] || autoRevealedByTraining;

                  return (
                    <div
                      key={step.id}
                      onClick={() => {
                        if (!isSolved) setFocusedStepId(step.id);
                      }}
                      className={`p-4 transition-colors ${
                        isSolved
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                          : isTargetStep && trainingMode
                            ? 'bg-sky-50/35 dark:bg-sky-950/20'
                            : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStepSolved(step.id);
                          }}
                          className="mt-0.5 shrink-0 focus:outline-none"
                          title={
                            isSolved
                              ? 'Marquer non validé'
                              : 'Marquer validé manuellement'
                          }
                        >
                          {isSolved ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="h-5 w-5 text-slate-300 hover:text-slate-400 dark:text-slate-600 dark:hover:text-slate-500" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="text-sm font-medium leading-snug text-slate-900 dark:text-slate-100">
                              {step.prompt}
                            </p>
                            {trainingMode && !isSolved && (isTargetStep || stepAttempts > 0) && (
                              <span
                                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                                  autoRevealedByTraining
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {isTargetStep ? 'Cible · ' : ''}
                                {Math.min(stepAttempts, 3)}/3 essais
                              </span>
                            )}
                          </div>

                          {isSolved && (
                            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              Validé dans le simulateur
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleHint(step.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                              <Lightbulb className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                              <span>{showHint ? 'Masquer indice' : 'Indice'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleSolution(step.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                              {showSol ? (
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

                            {step.quickCommand && (
                              <button
                                type="button"
                                onClick={() => handleTerminalExecute(step.quickCommand!)}
                                className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
                              >
                                <Play className="h-3 w-3" />
                                <span>Exécuter</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                onAskLia(
                                  `Peux-tu m'aider à comprendre et résoudre cet exercice : "${step.prompt}" ? Explique la logique de la commande.`,
                                  { title: activeSeries.title, prompt: step.prompt }
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                            >
                              <Sparkles className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                              <span>Aide Lia</span>
                            </button>
                          </div>

                          {showHint && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
                              <span className="font-semibold">Indice :</span> {step.hint}
                            </div>
                          )}

                          {showSol && (
                            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                              {autoRevealedByTraining && (
                                <p className="inline-flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  <Target className="h-3 w-3" />
                                  <span>Mode Entraînement : solution affichée après 3 tentatives infructueuses</span>
                                </p>
                              )}
                              <div className="flex items-center justify-between gap-2">
                                <code className="font-mono text-xs font-semibold text-sky-700 break-all dark:text-sky-400">
                                  $ {step.solution}
                                </code>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAskLia(
                                        `Explique-moi exactement comment fonctionne cette commande solution : \`${step.solution}\` (dans l'exercice "${step.prompt}").`,
                                        { title: activeSeries.title, prompt: step.solution }
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/50"
                                    title="Expliquer cette commande avec Lia"
                                  >
                                    <Sparkles className="h-3 w-3" />
                                    <span>Expliquer</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(step.id, step.solution)}
                                    className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                                    title="Copier la commande"
                                  >
                                    {copiedId === step.id ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                {step.explanation}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : isTargetReached ? (
            <div className="p-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Série de {targetReps} répétitions terminée !
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Vous avez validé {totalDrillCompleted} défis pratiques sur cette session.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTargetReps('inf')}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Repeat className="h-3.5 w-3.5" />
                  <span>Continuer en Mode ∞ Sans fin</span>
                </button>
                <button
                  type="button"
                  onClick={handleRestartDrillSession}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <span>Nouvelle session</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-5 space-y-5">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>
                    <strong className="text-sky-700 dark:text-sky-400">{activeDrill.categoryLabel}</strong> ·{' '}
                    {activeDrill.sourceMirror}
                  </span>
                  <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                    #{roundNumber}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold leading-snug text-slate-900 dark:text-slate-100">
                  {activeDrill.prompt}
                </h3>
              </div>

              {isDrillSolved ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800/70 dark:bg-emerald-950/40">
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Répétition #{roundNumber} validée !</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextRound}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <span>Suivante</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Exécutez votre réponse dans le terminal à droite pour valider automatiquement cette répétition.
                  </p>
                  {trainingMode && (
                    <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {Math.min(drillFailedAttempts[activeDrill.id] ?? 0, 3)}/3 essais
                    </span>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrillHintOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                  <span>{drillHintOpen ? 'Masquer indice' : 'Indice'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDrillSolOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {drillSolOpen ||
                  (trainingMode &&
                    !isDrillSolved &&
                    (drillFailedAttempts[activeDrill.id] ?? 0) >= 3) ? (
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
                  onClick={() => handleTerminalExecute(activeDrill.quickCommand)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Exécuter</span>
                </button>

                <button
                  type="button"
                  onClick={handleNewVariant}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  title="Générer une autre variante de ce type"
                >
                  <Shuffle className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Autre variante</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onAskLia(
                      `Peux-tu m'expliquer comment résoudre cette répétition (#${roundNumber}) : "${activeDrill.prompt}" ?`,
                      { title: activeDrill.categoryLabel, prompt: activeDrill.prompt }
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Demander à Lia</span>
                </button>
              </div>

              {drillHintOpen && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
                  <span className="font-semibold">Indice :</span> {activeDrill.hint}
                </div>
              )}

              {(drillSolOpen ||
                (trainingMode &&
                  !isDrillSolved &&
                  (drillFailedAttempts[activeDrill.id] ?? 0) >= 3)) && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                  {trainingMode &&
                    !isDrillSolved &&
                    (drillFailedAttempts[activeDrill.id] ?? 0) >= 3 && (
                      <p className="inline-flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <Target className="h-3 w-3" />
                        <span>
                          Mode Entraînement : solution affichée après 3 tentatives infructueuses
                        </span>
                      </p>
                    )}
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-xs font-semibold text-sky-700 break-all dark:text-sky-400">
                      $ {activeDrill.solution}
                    </code>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onAskLia(
                            `Explique-moi en détail la commande solution \`${activeDrill.solution}\` pour la répétition "${activeDrill.prompt}".`,
                            { title: activeDrill.categoryLabel, prompt: activeDrill.solution }
                          )
                        }
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/50"
                        title="Expliquer cette commande avec Lia"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Expliquer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeDrill.id, activeDrill.solution)}
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                      >
                        {copiedId === activeDrill.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {activeDrill.explanation}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleRestartDrillSession}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  Réinitialiser session & VFS
                </button>
                <button
                  type="button"
                  onClick={handleNextRound}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                >
                  <span>Répétition suivante</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Pane: Embedded Live Terminal */}
        <div id="workbench-terminal" className="lg:col-span-7 min-w-0 lg:sticky lg:top-20 space-y-3">
          {needsAdminContext && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                vfs.currentUser === 'root'
                  ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                  : 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-100'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <ShieldAlert
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    vfs.currentUser === 'root'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
                {vfs.currentUser === 'root' ? (
                  <span>
                    <strong>Session root (#) active</strong> : vous avez tous les droits système. Pensez à taper <code className="font-mono font-semibold">exit</code> pour revenir à <code className="font-mono font-semibold">etudiant</code> avant d’utiliser <code className="font-mono">~</code>.
                  </span>
                ) : (
                  <span>
                    <strong>Droits super-utilisateur requis</strong> pour gérer comptes/groupes ou <code className="font-mono">/dev</code> : tapez <code className="font-mono font-semibold">su -</code> (mdp : <code className="font-mono font-semibold">root</code>) ou utilisez <code className="font-mono font-semibold">sudo</code> (mdp : <code className="font-mono font-semibold">etudiant</code>).
                  </span>
                )}
              </div>
              {vfs.currentUser !== 'root' ? (
                <button
                  type="button"
                  disabled={Boolean(vfs.pendingAuth)}
                  onClick={() => handleTerminalExecute('su -')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Passer root (su -)</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(vfs.pendingAuth)}
                  onClick={() => handleTerminalExecute('exit')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/60"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Revenir à etudiant</span>
                </button>
              )}
            </div>
          )}

          <LinuxTerminal
            vfs={vfs}
            entries={entries}
            onExecute={handleTerminalExecute}
            onCancelAuth={onCancelAuth}
            onClear={onClear}
            onReset={onReset}
            onCloseSession={onCloseSession}
            onAskLia={onAskLia}
            compact
            disableGlobalShortcuts={disableGlobalShortcuts}
            activePromptBanner={
              mode === 'drill'
                ? `Répétition #${roundNumber} — ${activeDrill.prompt}`
                : `${activeSeries.title} (${solvedInSeries}/${activeSeries.steps.length} validées)`
            }
          />
        </div>
      </div>
    </div>
  );
}
