'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import {
  Clock,
  CheckCircle2,
  Swords,
  ArrowRight,
  BarChart3,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  UserStats,
  CommandFrequencyPoint,
  formatDurationFr,
  getTopCommandFrequencies,
  getCommandHabitInsight,
} from '@/lib/stats';

interface UserStatsBarProps {
  stats: UserStats;
  onOpenDuel: () => void;
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function getCategoryBarColor(category: CommandFrequencyPoint['category']): string {
  switch (category) {
    case 'Navigation':
      return '#0ea5e9'; // sky-500
    case 'Fichiers':
      return '#10b981'; // emerald-500
    case 'Recherche':
      return '#f59e0b'; // amber-500
    case 'Droits & Comptes':
      return '#8b5cf6'; // violet-500
    case 'Système':
      return '#06b6d4'; // cyan-500
    default:
      return '#64748b'; // slate-500
  }
}

function CommandFrequencyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value?: number; payload?: CommandFrequencyPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2">
        <code className="font-mono font-bold text-slate-900 dark:text-slate-100">
          {item.command}
        </code>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {item.category}
        </span>
      </div>
      <p className="mt-1 font-mono text-sky-700 tabular-nums dark:text-sky-400">
        {item.count} {item.count > 1 ? 'utilisations' : 'utilisation'} ({item.sharePercent}%)
      </p>
    </div>
  );
}

export default function UserStatsBar({ stats, onOpenDuel }: UserStatsBarProps) {
  const isClient = useIsClient();
  const formattedTime = formatDurationFr(stats.totalTerminalSeconds);

  const topCommands = useMemo(() => getTopCommandFrequencies(stats, 7), [stats]);
  const insight = useMemo(() => getCommandHabitInsight(stats), [stats]);

  return (
    <section aria-label="Statistiques utilisateur" className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {/* Stat 1: Total Time in Terminal */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-3 transition-colors sm:gap-3.5 sm:px-4 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 sm:h-10 sm:w-10 dark:bg-sky-950/60 dark:text-sky-400">
            <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs dark:text-slate-400">
              Temps terminal
            </p>
            <p className="font-mono text-base font-bold text-slate-900 tabular-nums sm:text-lg dark:text-slate-100">
              {formattedTime}
            </p>
          </div>
        </div>

        {/* Stat 2: Successful Commands Count */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-3 transition-colors sm:gap-3.5 sm:px-4 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 sm:h-10 sm:w-10 dark:bg-emerald-950/60 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs dark:text-slate-400">
              Commandes OK
            </p>
            <p className="font-mono text-base font-bold text-slate-900 tabular-nums sm:text-lg dark:text-slate-100">
              {stats.successfulCommandsCount.toLocaleString('fr-FR')}
            </p>
          </div>
        </div>

        {/* Action 3: Duel Mode Launcher */}
        <button
          type="button"
          onClick={onOpenDuel}
          className="group col-span-2 flex min-h-[54px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left transition-colors hover:border-sky-300 hover:bg-sky-50/40 focus:outline-none focus:ring-2 focus:ring-sky-500 sm:col-span-1 sm:px-4 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700 dark:hover:bg-sky-950/30"
        >
          <div className="flex items-center gap-3 min-w-0 sm:gap-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 sm:h-10 sm:w-10 dark:bg-amber-950/60 dark:text-amber-400">
              <Swords className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Compétitions entre amis
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Questions, minuteur & duel en direct
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600 dark:group-hover:text-sky-400" />
        </button>
      </div>

      {/* Command Frequency & Habits Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 transition-colors sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Fréquence des commandes les plus utilisées
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Identifiez vos réflexes Linux et vos prochains axes d’entraînement
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {insight.topHabit && (
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono font-semibold text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300">
                Favorite : {insight.topHabit}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
              <TrendingUp className="h-3 w-3 shrink-0" />
              <span>{insight.progressionTip}</span>
            </span>
          </div>
        </div>

        {topCommands.length === 0 ? (
          <div className="flex min-h-[120px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-4 text-center dark:border-slate-800 dark:bg-slate-800/30">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Exécutez quelques commandes dans le terminal (<code className="font-mono font-semibold text-sky-600 dark:text-sky-400">ls</code>,{' '}
              <code className="font-mono font-semibold text-sky-600 dark:text-sky-400">cd</code>,{' '}
              <code className="font-mono font-semibold text-sky-600 dark:text-sky-400">grep</code>,{' '}
              <code className="font-mono font-semibold text-sky-600 dark:text-sky-400">find</code>,{' '}
              <code className="font-mono font-semibold text-sky-600 dark:text-sky-400">chmod</code>) pour afficher votre profil d’utilisation.
            </p>
          </div>
        ) : !isClient ? (
          <div className="h-[168px] w-full rounded-lg bg-slate-100/70 dark:bg-slate-800/40" />
        ) : (
          <div className="h-[168px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={168}>
              <BarChart
                data={topCommands}
                margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#94a3b8"
                  strokeOpacity={0.2}
                />
                <XAxis
                  dataKey="command"
                  tick={{ fontSize: 11, fill: '#94a3b8', fontFamily: 'var(--font-mono)' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  tickLine={false}
                  axisLine={false}
                  width={38}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                  content={<CommandFrequencyTooltip />}
                />
                <Bar
                  dataKey="count"
                  name="Utilisations"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={42}
                >
                  {topCommands.map((entry) => (
                    <Cell
                      key={entry.command}
                      fill={getCategoryBarColor(entry.category)}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
