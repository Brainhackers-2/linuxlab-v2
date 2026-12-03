'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Play,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Circle,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { COURSE_MODULES } from '@/lib/data/courses';

interface CourseReaderProps {
  completedModules: string[];
  exploredModuleIds: string[];
  onExploreModule: (moduleId: string) => void;
  onToggleComplete: (moduleId: string) => void;
  onRunInTerminal: (command: string) => void;
  onAskLia: (question: string, meta?: { title: string; prompt: string }) => void;
  initialModuleId?: string;
}

export default function CourseReader({
  completedModules,
  exploredModuleIds,
  onExploreModule,
  onToggleComplete,
  onRunInTerminal,
  onAskLia,
  initialModuleId,
}: CourseReaderProps) {
  const [selectedId, setSelectedId] = useState<string>(initialModuleId || COURSE_MODULES[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeModule =
    COURSE_MODULES.find((m) => m.id === selectedId) || COURSE_MODULES[0];
  const isCompleted = completedModules.includes(activeModule.id);

  const handleSelectModule = (moduleId: string) => {
    setSelectedId(moduleId);
    onExploreModule(moduleId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
      {/* Left Curriculum Sidebar (Collapsible Accordion on Mobile) */}
      <aside className="lg:col-span-4 space-y-4 min-w-0">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 transition-colors sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2 lg:border-b lg:border-slate-100 lg:pb-3 lg:dark:border-slate-800">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Programme complet
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Explorés : {exploredModuleIds.length}/{COURSE_MODULES.length} · Maîtrisés : {completedModules.length}/{COURSE_MODULES.length}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {completedModules.length}/{COURSE_MODULES.length}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 lg:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <span>Modules</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${mobileMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
          </div>

          <div className={`${mobileMenuOpen ? 'block' : 'hidden'} mt-3 space-y-1.5 border-t border-slate-100 pt-3 lg:block lg:border-t-0 lg:pt-0 dark:border-slate-800`}>
            {COURSE_MODULES.map((mod) => {
              const selected = mod.id === activeModule.id;
              const done = completedModules.includes(mod.id);
              const explored = exploredModuleIds.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => handleSelectModule(mod.id)}
                  className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                    selected
                      ? 'border-sky-200 bg-sky-50/70 dark:border-sky-800 dark:bg-sky-950/50'
                      : 'border-transparent hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="mt-0.5 font-mono text-xs font-semibold text-slate-400 tabular-nums dark:text-slate-500">
                    {mod.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold leading-snug ${
                          selected
                            ? 'text-sky-900 dark:text-sky-300'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {mod.title}
                      </span>
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : explored ? (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-sky-500"
                          title="Module exploré"
                        />
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {mod.level} · {mod.duration}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right Lesson Content */}
      <article className="lg:col-span-8 min-w-0 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 transition-colors sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 sm:pb-5 dark:border-slate-800">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="text-sky-700 font-semibold dark:text-sky-400">Module {activeModule.number}</span>
                <span>·</span>
                <span>{activeModule.level}</span>
                <span>·</span>
                <span>{activeModule.duration}</span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">{activeModule.sourceRef}</span>
              </div>
              <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
                {activeModule.title}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">{activeModule.subtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => onToggleComplete(activeModule.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors sm:min-h-0 ${
                isCompleted
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isCompleted ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Module maîtrisé</span>
                </>
              ) : (
                <>
                  <Circle className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                  <span>Marquer comme maîtrisé</span>
                </>
              )}
            </button>
          </div>

          {/* Sections */}
          <div className="mt-5 space-y-7 sm:mt-6 sm:space-y-8">
            {activeModule.sections.map((section) => (
              <section key={section.id} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100">
                      <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                      <span>{section.title}</span>
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {section.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onAskLia(
                        `Explique-moi en détail la notion "${section.title}" du module "${activeModule.title}" avec des exemples concrets et un petit exercice pratique.`,
                        { title: activeModule.title, prompt: section.title }
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Demander à Lia</span>
                  </button>
                </div>

                {section.keyPoints && section.keyPoints.length > 0 && (
                  <ul className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                    {section.keyPoints.map((pt, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                        <span className="leading-relaxed">{pt}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {section.table && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
                        <tr>
                          {section.table.headers.map((h) => (
                            <th key={h} className="border-b border-slate-200 px-4 py-2.5 dark:border-slate-700">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                        {section.table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="group hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`px-4 py-2.5 ${
                                  cIdx === 0
                                    ? 'font-mono text-xs font-semibold text-slate-900 dark:text-slate-100'
                                    : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {cIdx === 0 ? (
                                  <div className="flex items-center justify-between gap-2">
                                    <span>{cell}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onAskLia(
                                          `Explique-moi clairement "${cell}" dans le contexte du cours "${section.title}" (${row.slice(1).join(' — ')}) avec des exemples concrets.`,
                                          { title: activeModule.title, prompt: cell }
                                        )
                                      }
                                      className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-500 opacity-75 transition-opacity hover:border-sky-300 hover:text-sky-700 group-hover:opacity-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:text-sky-300"
                                      title={`Demander à Lia d'expliquer ${cell}`}
                                    >
                                      <Sparkles className="h-2.5 w-2.5 text-sky-600 dark:text-sky-400" />
                                      <span>Lia</span>
                                    </button>
                                  </div>
                                ) : (
                                  cell
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {section.examples && section.examples.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Exemples concrets à tester
                    </h3>
                    <div className="grid grid-cols-1 gap-2.5">
                      {section.examples.map((ex, eIdx) => (
                        <div
                          key={eIdx}
                          className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/50"
                        >
                          <div className="min-w-0 space-y-1">
                            <code className="block overflow-x-auto font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">
                              $ {ex.command}
                            </code>
                            <p className="text-xs text-slate-600 dark:text-slate-300">{ex.explanation}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onAskLia(
                                  `Explique-moi étape par étape cette commande du cours : \`${ex.command}\` (rôle de chaque option/argument et résultat attendu).`,
                                  { title: activeModule.title, prompt: ex.command }
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                              title="Demander à Lia d'expliquer cette commande"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                              <span>Expliquer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRunInTerminal(ex.command)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>Tester</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {section.examTrap && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Piège d’examen fréquent
                        </p>
                        <p className="mt-1 text-sm text-amber-950 dark:text-amber-100">{section.examTrap}</p>
                      </div>
                    </div>
                  </div>
                )}

                {section.expertTip && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-800/60 dark:bg-sky-950/30">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                          Pour épater le professeur
                        </p>
                        <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{section.expertTip}</p>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
}
