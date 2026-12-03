'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  Medal,
  RefreshCw,
  Download,
  Search,
  GitCompareArrows,
  UserCheck,
  Terminal,
  BookOpen,
  CheckSquare,
  Swords,
  Clock,
  AlertTriangle,
  MessageSquare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  buildWhatsAppWebUrl,
  fetchMemberRankings,
  isMissingSchemaError,
  type MemberRankingEntry,
} from '@/lib/supabase';
import { useAuth } from '@/components/AuthProvider';
import {
  formatDurationCompact,
  generateRankingPdf,
} from '@/lib/reports/pdfGenerator';

const COMPARE_COLORS = ['#0284c7', '#10b981', '#f59e0b'] as const;

export default function MemberLeaderboardView() {
  const { user, isApproved, schemaMissing } = useAuth();
  const [rankings, setRankings] = useState<MemberRankingEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [compareIds, setCompareIds] = useState<[string, string, string]>(['', '', '']);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const loadRankings = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rows = await fetchMemberRankings();
      setRankings(rows);

      if (rows.length >= 1) {
        setCompareIds((prev) => {
          if (prev[0] && rows.some((r) => r.user_id === prev[0])) return prev;
          const selfRow = rows.find((r) => r.user_id === user?.id);
          const first = selfRow?.user_id || rows[0]?.user_id || '';
          const second =
            rows.find((r) => r.user_id !== first)?.user_id || '';
          const third =
            rows.find((r) => r.user_id !== first && r.user_id !== second)?.user_id || '';
          return [first, second, third];
        });
      }
    } catch (err) {
      if (isMissingSchemaError(err)) {
        setErrorMsg(
          'Les tables Supabase ne sont pas encore créées. Exécutez supabase/schema.sql dans votre SQL Editor.'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Impossible de charger le classement des membres.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!isApproved || schemaMissing) {
      return;
    }
    const rafId = requestAnimationFrame(() => {
      void loadRankings();
    });
    return () => cancelAnimationFrame(rafId);
  }, [isApproved, schemaMissing, loadRankings]);

  const myEntry = useMemo(
    () => rankings.find((r) => r.user_id === user?.id) ?? null,
    [rankings, user?.id]
  );

  const leaderEntry = rankings[0] ?? null;

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rankings;
    return rankings.filter((r) => r.display_name.toLowerCase().includes(q));
  }, [rankings, searchQuery]);

  const comparedMembers = useMemo(() => {
    const uniqueIds: string[] = [];
    for (const id of compareIds) {
      if (id && !uniqueIds.includes(id)) {
        uniqueIds.push(id);
      }
    }
    return uniqueIds
      .map((id) => rankings.find((r) => r.user_id === id))
      .filter((r): r is MemberRankingEntry => Boolean(r));
  }, [compareIds, rankings]);

  const comparisonChartData = useMemo(() => {
    if (comparedMembers.length === 0) return [];
    const metrics: Array<{
      metric: string;
      extract: (m: MemberRankingEntry) => number;
    }> = [
      { metric: 'TP validés', extract: (m) => m.tp_count },
      { metric: 'Cours finis', extract: (m) => m.modules_count },
      { metric: 'Meilleur Duel', extract: (m) => m.duel_best_score },
      { metric: 'Cmd (/10)', extract: (m) => Math.round(m.commands_count / 10) },
      { metric: 'Score (/20)', extract: (m) => Math.round(m.score_total / 20) },
    ];

    return metrics.map((row) => {
      const point: Record<string, string | number> = { metric: row.metric };
      comparedMembers.forEach((member, idx) => {
        point[`m${idx}`] = row.extract(member);
      });
      return point;
    });
  }, [comparedMembers]);

  const whatsappShareText = useMemo(() => {
    if (rankings.length === 0) return '';
    const top10 = rankings
      .slice(0, 10)
      .map(
        (r) =>
          `#${r.rank} ${r.display_name} — ${r.score_total} pts (${r.tp_count} TP · ${r.modules_count} cours)`
      );
    const lines = ['Classement LinuxLab :', ...top10];
    if (myEntry && myEntry.rank > 10) {
      lines.push('', `Mon rang : #${myEntry.rank} (${myEntry.score_total} pts)`);
    }
    return lines.join('\n');
  }, [rankings, myEntry]);

  const handleExportPdf = () => {
    if (rankings.length === 0) return;
    const { exportedCount, filename } = generateRankingPdf(rankings, {
      title: 'LinuxLab — Classement Général des Membres',
    });
    setPdfNotice(`PDF généré (${exportedCount} membres · ${filename}).`);
    setTimeout(() => setPdfNotice(null), 4500);
  };

  if (!isApproved) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <Trophy className="mx-auto h-9 w-9 text-amber-500" />
        <h2 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Classement réservé aux membres validés
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Connectez-vous avec un compte approuvé pour consulter votre rang, le classement général et comparer vos résultats avec les autres membres.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Classement & Comparaison des Membres
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calcul automatique : TP (15 pts) + Cours (25 pts) + Commandes (max 500 pts) + Meilleur Duel (10 pts)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadRankings()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            {rankings.length > 0 && (
              <a
                href={buildWhatsAppWebUrl(undefined, whatsappShareText)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>WhatsApp Web (Contacts)</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={rankings.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Télécharger le classement PDF</span>
            </button>
          </div>
        </div>

        {pdfNotice && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
            {pdfNotice}
          </p>
        )}

        {errorMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Individual Ranking Summary */}
      {myEntry && (
        <section className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 sm:p-5 dark:border-sky-800/70 dark:bg-sky-950/20">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Votre classement individuel — {myEntry.display_name}
              </h3>
            </div>
            <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums dark:text-sky-300">
              {myEntry.rank === 1
                ? '1er du classement général'
                : leaderEntry
                  ? `Écart avec #1 : ${Math.max(0, leaderEntry.score_total - myEntry.score_total)} pts`
                  : ''}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Rang actuel</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-sky-700 tabular-nums dark:text-sky-400">
                #{myEntry.rank} / {rankings.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Score total</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {myEntry.score_total} pts
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <CheckSquare className="h-3 w-3 text-emerald-500" />
                <span>TP validés</span>
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                {myEntry.tp_count}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <BookOpen className="h-3 w-3 text-sky-500" />
                <span>Cours finis</span>
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                {myEntry.modules_count}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Terminal className="h-3 w-3 text-indigo-500" />
                <span>Commandes</span>
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                {myEntry.commands_count}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Clock className="h-3 w-3 text-amber-500" />
                <span>Temps actif</span>
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                {formatDurationCompact(myEntry.terminal_seconds)}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Member Comparison Panel */}
      {rankings.length >= 2 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Comparateur de résultats entre membres
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sélectionnez jusqu’à 3 membres pour comparer TP, cours, duels et activité terminal
                </p>
              </div>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[0, 1, 2].map((slot) => (
              <div key={slot}>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Membre {slot + 1} {slot === 2 ? '(optionnel)' : ''}
                </label>
                <select
                  value={compareIds[slot]}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCompareIds((prev) => {
                      const next: [string, string, string] = [...prev] as [string, string, string];
                      next[slot] = val;
                      return next;
                    });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {slot === 2 && <option value="">— Aucun —</option>}
                  {rankings.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      #{m.rank} · {m.display_name} ({m.score_total} pts)
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {comparedMembers.length >= 2 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="h-[250px] min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3 lg:col-span-6 dark:border-slate-800 dark:bg-slate-950/40">
                <ResponsiveContainer width="100%" height={224}>
                  <BarChart
                    data={comparisonChartData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} />
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {comparedMembers.map((member, idx) => (
                      <Bar
                        key={member.user_id}
                        dataKey={`m${idx}`}
                        name={member.display_name}
                        fill={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                        radius={[4, 4, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 lg:col-span-6 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                      <th className="px-3 py-2.5">Indicateur</th>
                      {comparedMembers.map((m, idx) => (
                        <th key={m.user_id} className="px-3 py-2.5 text-right">
                          <span
                            className="inline-block h-2 w-2 rounded-full mr-1.5"
                            style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                          />
                          {m.display_name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums dark:divide-slate-800">
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium text-slate-700 dark:text-slate-300">
                        Rang général
                      </td>
                      {comparedMembers.map((m) => (
                        <td key={m.user_id} className="px-3 py-2 text-right font-bold">
                          #{m.rank}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium text-slate-700 dark:text-slate-300">
                        Score total
                      </td>
                      {comparedMembers.map((m) => (
                        <td key={m.user_id} className="px-3 py-2 text-right font-bold text-sky-700 dark:text-sky-400">
                          {m.score_total} pts
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium text-slate-700 dark:text-slate-300">
                        TP validés
                      </td>
                      {comparedMembers.map((m) => (
                        <td key={m.user_id} className="px-3 py-2 text-right">
                          {m.tp_count}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium text-slate-700 dark:text-slate-300">
                        Cours complétés
                      </td>
                      {comparedMembers.map((m) => (
                        <td key={m.user_id} className="px-3 py-2 text-right">
                          {m.modules_count}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium text-slate-700 dark:text-slate-300">
                        Commandes réussies
                      </td>
                      {comparedMembers.map((m) => (
                        <td key={m.user_id} className="px-3 py-2 text-right">
                          {m.commands_count}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium text-slate-700 dark:text-slate-300">
                        Meilleur Duel
                      </td>
                      {comparedMembers.map((m) => (
                        <td key={m.user_id} className="px-3 py-2 text-right">
                          {m.duel_best_score}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans font-medium text-slate-700 dark:text-slate-300">
                        Temps Terminal
                      </td>
                      {comparedMembers.map((m) => (
                        <td key={m.user_id} className="px-3 py-2 text-right">
                          {formatDurationCompact(m.terminal_seconds)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* General Leaderboard Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Medal className="h-4 w-4 text-amber-500" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Classement général ({filteredRankings.length} membre{filteredRankings.length > 1 ? 's' : ''})
            </h3>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un membre..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Chargement du classement...
          </div>
        ) : filteredRankings.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucun membre classé pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-4 py-3">Rang</th>
                  <th className="px-4 py-3">Membre</th>
                  <th className="px-3 py-3 text-right">TP</th>
                  <th className="px-3 py-3 text-right">Cours</th>
                  <th className="px-3 py-3 text-right">Commandes</th>
                  <th className="px-3 py-3 text-right">Temps</th>
                  <th className="px-3 py-3 text-right">
                    <span className="inline-flex items-center gap-1">
                      <Swords className="h-3 w-3" />
                      Duel
                    </span>
                  </th>
                  <th className="px-4 py-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRankings.map((entry) => {
                  const isMe = entry.user_id === user?.id;
                  return (
                    <tr
                      key={entry.user_id}
                      className={
                        isMe
                          ? 'bg-sky-50/80 dark:bg-sky-950/30'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="px-4 py-3 font-mono font-bold tabular-nums">
                        <span
                          className={
                            entry.rank === 1
                              ? 'text-amber-600 dark:text-amber-400'
                              : entry.rank === 2
                                ? 'text-slate-500 dark:text-slate-300'
                                : entry.rank === 3
                                  ? 'text-orange-600 dark:text-orange-400'
                                  : 'text-slate-600 dark:text-slate-400'
                          }
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {entry.display_name}
                          </span>
                          {isMe && (
                            <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                              (Vous)
                            </span>
                          )}
                          {entry.role === 'admin' && (
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              · Admin
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {entry.tp_count}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {entry.modules_count}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {entry.commands_count}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums dark:text-slate-400">
                        {formatDurationCompact(entry.terminal_seconds)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {entry.duel_best_score}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-sky-700 tabular-nums dark:text-sky-400">
                        {entry.score_total} pts
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
