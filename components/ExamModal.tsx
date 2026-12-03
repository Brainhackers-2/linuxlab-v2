'use client';

import React, { useState } from 'react';
import { X, CheckCircle2, XCircle, RotateCcw, Award, ArrowRight, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { EXAM_QUESTIONS } from '@/lib/data/exam';

interface ExamModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoToCourses: () => void;
  onAskLia: (question: string, meta?: { title: string; prompt: string }) => void;
}

export default function ExamModal({
  isOpen,
  onClose,
  onGoToCourses,
  onAskLia,
}: ExamModalProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);

  const currentQ = EXAM_QUESTIONS[currentIdx];
  const selectedOption = answers[currentQ.id];
  const hasAnswered = selectedOption !== undefined;

  const score = EXAM_QUESTIONS.reduce(
    (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
    0
  );

  const handleSelect = (optIdx: number) => {
    if (hasAnswered) return;
    setAnswers((prev) => ({ ...prev, [currentQ.id]: optIdx }));
  };

  const handleNext = () => {
    if (currentIdx < EXAM_QUESTIONS.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      setFinished(true);
    }
  };

  const handleRestart = () => {
    setAnswers({});
    setCurrentIdx(0);
    setFinished(false);
  };

  const topics = Array.from(new Set(EXAM_QUESTIONS.map((q) => q.topic)));

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:p-4 dark:bg-black/70">
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-slate-200 dark:bg-slate-900 sm:dark:border-slate-800"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <Award className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
                <h2 className="truncate font-display text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
                  Examen Blanc GNU/Linux
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="terminal-scroll flex-1 overflow-y-auto p-4 sm:p-6">
              {!finished ? (
                <div className="space-y-6">
                  {/* Progress */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>
                        Question {currentIdx + 1} sur {EXAM_QUESTIONS.length} ·{' '}
                        <span className="font-semibold text-sky-700 dark:text-sky-400">{currentQ.topic}</span>
                      </span>
                      <span className="font-mono tabular-nums">
                        Score actuel : {score}/{Object.keys(answers).length}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full bg-sky-600 transition-all duration-300"
                        style={{
                          width: `${((currentIdx + 1) / EXAM_QUESTIONS.length) * 100}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Question */}
                  <h3 className="font-display text-lg font-semibold leading-snug text-slate-900 dark:text-slate-100">
                    {currentQ.question}
                  </h3>

                  {/* Options */}
                  <div className="space-y-2.5">
                    {currentQ.options.map((opt, idx) => {
                      const isSelected = selectedOption === idx;
                      const isCorrect = idx === currentQ.correctIndex;
                      let btnStyle =
                        'border-slate-200 bg-white text-slate-800 hover:border-sky-300 hover:bg-sky-50/40 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:border-sky-500 dark:hover:bg-sky-950/40';
                      if (hasAnswered) {
                        if (isCorrect) {
                          btnStyle =
                            'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-200';
                        } else if (isSelected) {
                          btnStyle =
                            'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-600 dark:bg-rose-950/50 dark:text-rose-200';
                        } else {
                          btnStyle =
                            'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500';
                        }
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={hasAnswered}
                          onClick={() => handleSelect(idx)}
                          className={`flex w-full items-start justify-between gap-3 rounded-xl border p-4 text-left text-sm transition-colors ${btnStyle}`}
                        >
                          <span className="leading-relaxed">{opt}</span>
                          {hasAnswered && isCorrect && (
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          )}
                          {hasAnswered && isSelected && !isCorrect && (
                            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Explanation */}
                  {hasAnswered && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">Explication : </span>
                        {currentQ.explanation}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            onAskLia(
                              `Explique-moi en détail cette question d'examen (${currentQ.topic}) : "${currentQ.question}". La bonne réponse est "${currentQ.options[currentQ.correctIndex]}". Donne-moi un exemple concret.`,
                              { title: `Examen Blanc · ${currentQ.topic}`, prompt: currentQ.question }
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                          <span>Approfondir avec Lia</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Résultat final
                    </div>
                    <div className="mt-2 font-mono text-4xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {score} / {EXAM_QUESTIONS.length}
                    </div>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                      {score >= 17
                        ? 'Niveau Expert : vous êtes prêt pour impressionner le professeur sur n’importe quel sujet.'
                        : score >= 12
                          ? 'Bon niveau : revoyez les quelques pièges ci-dessous pour viser 20/20.'
                          : 'À consolider : reprenez les modules ciblés puis refaites les TP guidés.'}
                    </p>
                  </div>

                  {/* Topic Breakdown */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Bilan par thème du programme
                    </h4>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {topics.map((topic) => {
                        const qs = EXAM_QUESTIONS.filter((q) => q.topic === topic);
                        const ok = qs.filter(
                          (q) => answers[q.id] === q.correctIndex
                        ).length;
                        return (
                          <div
                            key={topic}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                          >
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{topic}</span>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                ok === qs.length
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-sky-700 dark:text-sky-400'
                              }`}
                            >
                              {ok}/{qs.length}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-safe sm:px-6 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900">
              {!finished ? (
                <>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Recommencer</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasAnswered}
                    onClick={handleNext}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                  >
                    <span>
                      {currentIdx < EXAM_QUESTIONS.length - 1
                        ? 'Question suivante'
                        : 'Voir mon bilan'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToCourses();
                    }}
                    className="text-xs font-semibold text-sky-700 hover:text-sky-800 dark:text-sky-400 dark:hover:text-sky-300"
                  >
                    Revoir les fiches de cours
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Refaire l’examen</span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
