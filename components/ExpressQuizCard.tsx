'use client';

import React, { useState } from 'react';
import {
  Zap,
  CheckCircle2,
  XCircle,
  Shuffle,
  BookOpen,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  EXPRESS_QUIZ_FILTERS,
  ExpressQuizQuestion,
  getInitialExpressQuizQuestion,
  pickRandomExpressQuizQuestion,
} from '@/lib/data/quickQuiz';
import { playCommandSuccessSound } from '@/lib/sound';

interface ExpressQuizCardProps {
  onGoToCourse?: () => void;
  onAskLia?: (question: string, meta?: { title: string; prompt: string }) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function ExpressQuizCard({
  onGoToCourse,
  onAskLia,
}: ExpressQuizCardProps) {
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [question, setQuestion] = useState<ExpressQuizQuestion>(() =>
    getInitialExpressQuizQuestion()
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>(() => [
    getInitialExpressQuizQuestion().id,
  ]);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const hasAnswered = selectedIndex !== null;
  const isCorrect = hasAnswered && selectedIndex === question.correctIndex;

  const handleSelectOption = (idx: number) => {
    if (hasAnswered) return;
    setSelectedIndex(idx);
    const right = idx === question.correctIndex;
    if (right) {
      playCommandSuccessSound();
    }
    setScore((prev) => ({
      correct: prev.correct + (right ? 1 : 0),
      total: prev.total + 1,
    }));
  };

  const handleNextQuestion = (nextFilter = moduleFilter) => {
    const nextQ = pickRandomExpressQuizQuestion(nextFilter, recentIds);
    setQuestion(nextQ);
    setSelectedIndex(null);
    setRecentIds((prev) => [...prev.slice(-11), nextQ.id]);
  };

  const handleFilterChange = (nextFilter: string) => {
    setModuleFilter(nextFilter);
    handleNextQuestion(nextFilter);
  };

  const handleResetScore = () => {
    setScore({ correct: 0, total: 0 });
    handleNextQuestion(moduleFilter);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 transition-colors sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
            <Zap className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">
                Quiz express
              </h2>
              <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300">
                Module {question.moduleNumber}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Testez votre rétention théorique à partir des modules du cours
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <span>
              Score : {score.correct}/{score.total}
            </span>
            {score.total > 0 && (
              <button
                type="button"
                onClick={handleResetScore}
                title="Réinitialiser le score"
                aria-label="Réinitialiser le score du quiz express"
                className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
          </div>

          <select
            value={moduleFilter}
            onChange={(e) => handleFilterChange(e.target.value)}
            aria-label="Filtrer les questions par module de cours"
            className="min-h-[34px] max-w-[210px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {EXPRESS_QUIZ_FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Question Prompt & Options */}
      <div className="mt-4 space-y-3.5">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            {question.moduleTitle}
          </p>
          <p className="text-sm font-semibold leading-snug text-slate-900 sm:text-[15px] dark:text-slate-100">
            {question.question}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {question.options.map((opt, idx) => {
            const isSelected = selectedIndex === idx;
            const isRightOption = idx === question.correctIndex;

            let optionClasses =
              'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-sky-300 hover:bg-sky-50/50 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/30';

            if (hasAnswered) {
              if (isRightOption) {
                optionClasses =
                  'border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-100';
              } else if (isSelected) {
                optionClasses =
                  'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/45 dark:text-rose-100';
              } else {
                optionClasses =
                  'border-slate-200 bg-slate-50/40 text-slate-400 opacity-75 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500';
              }
            }

            return (
              <button
                key={`${question.id}-opt-${idx}`}
                type="button"
                disabled={hasAnswered}
                onClick={() => handleSelectOption(idx)}
                className={`flex min-h-[44px] items-start gap-2.5 rounded-xl border p-3 text-left text-xs leading-relaxed transition-colors sm:text-[13px] ${optionClasses}`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono text-[11px] font-bold ${
                    hasAnswered && isRightOption
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : hasAnswered && isSelected
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {OPTION_LETTERS[idx]}
                </span>
                <span className="min-w-0 flex-1">{opt}</span>
                {hasAnswered && isRightOption && (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
                {hasAnswered && isSelected && !isRightOption && (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Immediate Feedback & Explanation */}
        {hasAnswered && (
          <div
            className={`rounded-xl border p-3 text-xs leading-relaxed ${
              isCorrect
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-100'
                : 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100'
            }`}
          >
            <p className="font-semibold">
              {isCorrect ? 'Bonne réponse !' : 'À retenir pour le cours :'}
            </p>
            <p className="mt-1">{question.explanation}</p>
            <p className="mt-1 text-[11px] opacity-75">Source : {question.sourceRef}</p>
          </div>
        )}

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {onGoToCourse && (
              <button
                type="button"
                onClick={onGoToCourse}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <BookOpen className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>Revoir le cours</span>
              </button>
            )}
            {onAskLia && (
              <button
                type="button"
                onClick={() =>
                  onAskLia(
                    `Explique-moi cette notion du module "${question.moduleTitle}" : "${question.question}" (Réponse attendue : "${question.options[question.correctIndex]}").`,
                    { title: question.moduleTitle, prompt: question.question }
                  )
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>Approfondir avec Lia</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleNextQuestion()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Question suivante</span>
          </button>
        </div>
      </div>
    </section>
  );
}
