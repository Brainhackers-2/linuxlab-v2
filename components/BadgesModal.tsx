'use client';

import React, { useMemo, useState } from 'react';
import {
  X,
  Trophy,
  Terminal,
  FileText,
  ShieldAlert,
  ShieldCheck,
  Search,
  Layers,
  BookOpen,
  Crown,
  CheckCircle2,
  Lock,
  ArrowRight,
  Activity,
  Award,
  Printer,
  Radar as RadarIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { EvaluatedBadge, BadgeDefinition } from '@/lib/data/badges';
import {
  UserStats,
  DailyCommandPoint,
  getLast7DaysCommandSeries,
} from '@/lib/stats';
import { useAuth } from '@/components/AuthProvider';

interface BadgesModalProps {
  isOpen: boolean;
  onClose: () => void;
  evaluatedBadges: EvaluatedBadge[];
  solvedCount: number;
  totalSteps: number;
  exploredCount: number;
  totalModules: number;
  userStats: UserStats;
  onNavigateTab: (tab: 'exercices' | 'cours' | 'terminal') => void;
  solvedStepIds?: string[];
  completedModules?: string[];
}

type ModalTab = 'badges' | 'radar';

interface SkillRadarPoint {
  domain: string;
  score: number;
  solvedLabel: string;
}

const SKILL_DOMAINS: Array<{
  domain: string;
  moduleIds: string[];
  stepIds: string[];
  includeCmdBonus?: boolean;
}> = [
  {
    domain: 'Navigation & FHS',
    moduleIds: ['fondamentaux', 'fichiers-navigation'],
    stepIds: ['tp0-1', 'tp0-2', 'tp0-3', 'tp0-4', 'tp0-5', 'tp0-6', 'tpp-1', 'tpp-2', 's66-1', 's66-2', 's67-1', 's67-2'],
  },
  {
    domain: 'Permissions & Droits',
    moduleIds: ['permissions-droits', 'masterclass-expert'],
    stepIds: ['s66-3', 's66-4', 's67-5', 's67-6', 'tpp-4', 'tpp-5', 'exp-1'],
  },
  {
    domain: 'Utilisateurs & Groupes',
    moduleIds: ['utilisateurs-groupes'],
    stepIds: ['ex2-1', 'ex2-2', 'ex2-3', 'ex2-4', 'ex2-5', 'ex2-6', 'ex2-7', 'ex2-8', 'ex2-9', 'ex2-10', 'ex2-11', 'ex2-12', 's67-7'],
  },
  {
    domain: 'Recherche & Pipelines',
    moduleIds: ['recherche-regex-archivage', 'fichiers-navigation'],
    stepIds: ['ex1-1', 'ex1-2', 'ex1-3', 'ex1-4', 'ex1-5', 'ex1-6', 'ex1-7', 'ex1-8', 'rf-1', 'rf-2', 'rf-3', 'rf-4', 'rf-5', 's67-3', 's67-4', 'exp-3'],
  },
  {
    domain: 'Disques & Inodes',
    moduleIds: ['noyau-disques-inodes'],
    stepIds: ['exp-2', 'rf-4', 'tpp-3', 's67-4'],
  },
  {
    domain: 'Processus & Bash',
    moduleIds: ['processus-boot-memoire', 'masterclass-expert'],
    stepIds: ['exp-1', 'exp-3', 'tp0-5', 'tp0-6'],
    includeCmdBonus: true,
  },
];

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value?: number; payload?: DailyCommandPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  const count = payload[0]?.value ?? 0;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <p className="font-semibold capitalize text-slate-900 dark:text-slate-100">
        {item.fullDate}
      </p>
      <p className="mt-0.5 font-mono text-sky-700 tabular-nums dark:text-sky-400">
        {count} {count > 1 ? 'commandes réussies' : 'commande réussie'}
      </p>
    </div>
  );
}

function RadarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value?: number; payload?: SkillRadarPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <p className="font-semibold text-slate-900 dark:text-slate-100">{item.domain}</p>
      <p className="mt-0.5 font-mono font-bold text-sky-700 tabular-nums dark:text-sky-400">
        Maîtrise : {item.score}%
      </p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.solvedLabel}</p>
    </div>
  );
}

function BadgeIcon({
  name,
  className,
}: {
  name: BadgeDefinition['iconName'];
  className?: string;
}) {
  switch (name) {
    case 'terminal':
      return <Terminal className={className} />;
    case 'file-text':
      return <FileText className={className} />;
    case 'shield-alert':
      return <ShieldAlert className={className} />;
    case 'shield-check':
      return <ShieldCheck className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'crown':
      return <Crown className={className} />;
  }
}

export default function BadgesModal({
  isOpen,
  onClose,
  evaluatedBadges,
  solvedCount,
  totalSteps,
  exploredCount,
  totalModules,
  userStats,
  onNavigateTab,
  solvedStepIds = [],
  completedModules = [],
}: BadgesModalProps) {
  const { user, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<ModalTab>('badges');
  const [issueDateLabel] = useState(() =>
    new Date().toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  );

  const unlockedCount = evaluatedBadges.filter((b) => b.unlocked).length;

  const chartData = useMemo(
    () => (isOpen ? getLast7DaysCommandSeries(userStats) : []),
    [isOpen, userStats]
  );

  const weeklyCommandsTotal = useMemo(
    () => chartData.reduce((sum, pt) => sum + pt.commands, 0),
    [chartData]
  );

  const skillRadarData = useMemo<SkillRadarPoint[]>(() => {
    const solvedSet = new Set(solvedStepIds);
    const completedSet = new Set(completedModules);
    const cmdBonus = Math.min(20, Math.round(userStats.successfulCommandsCount / 5));

    return SKILL_DOMAINS.map((axis) => {
      const doneSteps = axis.stepIds.filter((id) => solvedSet.has(id)).length;
      const doneMods = axis.moduleIds.filter((id) => completedSet.has(id)).length;
      const stepRatio = axis.stepIds.length > 0 ? doneSteps / axis.stepIds.length : 0;
      const modRatio = axis.moduleIds.length > 0 ? doneMods / axis.moduleIds.length : 0;
      const baseScore = Math.round((stepRatio * 0.65 + modRatio * 0.35) * 100);
      const score = Math.min(100, baseScore + (axis.includeCmdBonus ? cmdBonus : 0));

      return {
        domain: axis.domain,
        score,
        solvedLabel: `${doneSteps}/${axis.stepIds.length} TP · ${doneMods}/${axis.moduleIds.length} cours`,
      };
    });
  }, [completedModules, solvedStepIds, userStats.successfulCommandsCount]);

  const averageMastery = useMemo(() => {
    if (skillRadarData.length === 0) return 0;
    const sum = skillRadarData.reduce((acc, item) => acc + item.score, 0);
    return Math.round(sum / skillRadarData.length);
  }, [skillRadarData]);

  const studentName =
    profile?.display_name?.trim() ||
    user?.email?.split('@')[0] ||
    'Étudiant(e) LinuxLab';

  const masteryLevel =
    averageMastery >= 85
      ? 'Expert GNU/Linux'
      : averageMastery >= 60
        ? 'Administrateur Confirmé'
        : averageMastery >= 30
          ? 'Praticien Intermédiaire'
          : 'Apprenti Shell POSIX';

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:p-4 dark:bg-black/70">
          <div className="fixed inset-0" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-slate-200 dark:bg-slate-900 sm:dark:border-slate-800"
          >
            {/* Header */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                  <Trophy className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
                    Progression, Compétences & Attestation
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {unlockedCount}/{evaluatedBadges.length} badges · TP : {solvedCount}/{totalSteps} · Cours : {exploredCount}/{totalModules}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveTab('badges')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      activeTab === 'badges'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    <span>Badges</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('radar')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      activeTab === 'radar'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <RadarIcon className="h-3.5 w-3.5" />
                    <span>Radar & Attestation PDF</span>
                  </button>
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
            </div>

            {/* Scrollable Body */}
            <div className="terminal-scroll flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {activeTab === 'badges' ? (
                <>
                  {/* 7-Day Successful Commands Area Chart */}
                  <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-400">
                          <Activity className="h-4 w-4" />
                        </span>
                        <div>
                          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                            Progression journalière (7 derniers jours)
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Commandes valides exécutées dans le terminal et en duel
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                        <span className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300">
                          {weeklyCommandsTotal} sur 7j
                        </span>
                        <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                          Total : {userStats.successfulCommandsCount}
                        </span>
                      </div>
                    </div>

                    <div className="h-[180px] w-full min-w-0">
                      <ResponsiveContainer width="100%" height={180}>
                        <AreaChart
                          data={chartData}
                          margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="linuxlabCmdArea" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.38} />
                              <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: '#94a3b8' }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#94a3b8' }}
                            tickLine={false}
                            axisLine={false}
                            width={36}
                          />
                          <Tooltip content={<ChartTooltip />} />
                          <Area
                            type="monotone"
                            dataKey="commands"
                            name="Commandes réussies"
                            stroke="#0284c7"
                            strokeWidth={2.25}
                            fillOpacity={1}
                            fill="url(#linuxlabCmdArea)"
                            activeDot={{ r: 5, strokeWidth: 0, fill: '#0ea5e9' }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {evaluatedBadges.map(({ badge, unlocked, current, target, percent }) => (
                      <div
                        key={badge.id}
                        className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                          unlocked
                            ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800/70 dark:bg-emerald-950/25'
                            : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                                  unlocked
                                    ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                                    : 'border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
                                }`}
                              >
                                <BadgeIcon name={badge.iconName} className="h-5 w-5" />
                              </div>
                              <div>
                                <h3
                                  className={`font-display text-sm font-bold ${
                                    unlocked
                                      ? 'text-slate-900 dark:text-slate-100'
                                      : 'text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {badge.title}
                                </h3>
                                <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
                                  {badge.subtitle}
                                </p>
                              </div>
                            </div>

                            {unlocked ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Débloqué</span>
                              </span>
                            ) : (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                                <Lock className="h-3 w-3" />
                                <span>Verrouillé</span>
                              </span>
                            )}
                          </div>

                          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {badge.description}
                          </p>
                        </div>

                        <div className="mt-4 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-medium">
                            <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                              Progression : {current}/{target}
                            </span>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                unlocked
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {percent}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className={`h-full transition-all duration-300 ${
                                unlocked ? 'bg-emerald-500' : 'bg-sky-500'
                              }`}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                          {!unlocked && (
                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onNavigateTab(badge.targetTab);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-800 dark:text-sky-400 dark:hover:text-sky-300"
                              >
                                <span>
                                  {badge.targetTab === 'cours'
                                    ? 'Aller aux cours'
                                    : 'Aller aux exercices'}
                                </span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-5">
                  {/* Skill Radar Chart */}
                  <section className="no-print rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          Radar de compétences GNU/Linux (6 domaines)
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Calculé en direct selon vos TP validés et modules de cours complétés
                        </p>
                      </div>
                      <span className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 font-mono text-xs font-bold text-sky-700 tabular-nums dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300">
                        Moyenne : {averageMastery}%
                      </span>
                    </div>

                    <div className="h-[260px] w-full min-w-0">
                      <ResponsiveContainer width="100%" height={260}>
                        <RadarChart cx="50%" cy="50%" outerRadius="72%" data={skillRadarData}>
                          <PolarGrid stroke="#94a3b8" strokeOpacity={0.3} />
                          <PolarAngleAxis
                            dataKey="domain"
                            tick={{ fontSize: 11, fill: '#64748b' }}
                          />
                          <PolarRadiusAxis
                            angle={30}
                            domain={[0, 100]}
                            tick={{ fontSize: 10, fill: '#94a3b8' }}
                          />
                          <Tooltip content={<RadarTooltip />} />
                          <Radar
                            name="Maîtrise (%)"
                            dataKey="score"
                            stroke="#0284c7"
                            fill="#0ea5e9"
                            fillOpacity={0.34}
                            strokeWidth={2}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  {/* Printable PDF Certificate */}
                  <section className="printable-certificate relative overflow-hidden rounded-2xl border-2 border-slate-300 bg-white p-6 text-slate-900 shadow-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-600 text-white">
                          <Award className="h-6 w-6" />
                        </div>
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-widest text-sky-700 dark:text-sky-400">
                            LinuxLab · Attestation de Compétences
                          </p>
                          <h3 className="font-display text-lg font-bold sm:text-xl">
                            Certificat de Pratique GNU/Linux & Bash
                          </h3>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="no-print inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Imprimer / Exporter en PDF</span>
                      </button>
                    </div>

                    <div className="mt-5 space-y-4">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Décernée à :
                        </p>
                        <p className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                          {studentName}
                        </p>
                        <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Niveau atteint : {masteryLevel} ({averageMastery}% de maîtrise globale)
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Étapes TP validées
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                            {solvedCount} / {totalSteps}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Modules complétés
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                            {completedModules.length} / {totalModules}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Badges obtenus
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                            {unlockedCount} / {evaluatedBadges.length}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Commandes valides
                          </div>
                          <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                            {userStats.successfulCommandsCount}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                        {skillRadarData.map((axis) => (
                          <div
                            key={axis.domain}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800"
                          >
                            <span className="truncate font-medium">{axis.domain}</span>
                            <span className="ml-2 font-mono font-bold text-sky-700 tabular-nums dark:text-sky-400">
                              {axis.score}%
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <span>Délivré le {issueDateLabel}</span>
                        <span className="font-mono">Environnement POSIX · LinuxLab</span>
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-safe text-xs text-slate-600 sm:px-6 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <span className="min-w-0 flex-1">
                Astuce : validez les TP dans le terminal ou complétez chaque module pour enrichir votre attestation PDF.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
