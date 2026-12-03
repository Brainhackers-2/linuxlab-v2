'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  Pause,
  Play,
  Plus,
  Search,
  Skull,
  Terminal as TerminalIcon,
} from 'lucide-react';
import type { VfsState } from '@/lib/linux/vfs';

interface UbuntuSystemMonitorProps {
  vfs: VfsState;
  onExecute: (cmd: string) => void;
  gnomeDark: boolean;
}

export default function UbuntuSystemMonitor({
  vfs,
  onExecute,
  gnomeDark,
}: UbuntuSystemMonitorProps) {
  const [filter, setFilter] = useState('');

  const filteredProcesses = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return vfs.processes;
    return vfs.processes.filter(
      (p) =>
        p.command.toLowerCase().includes(q) ||
        p.user.toLowerCase().includes(q) ||
        String(p.pid).includes(q)
    );
  }, [vfs.processes, filter]);

  const totalCpu = useMemo(
    () =>
      vfs.processes
        .reduce((sum, p) => sum + (parseFloat(p.cpu) || 0), 0)
        .toFixed(1),
    [vfs.processes]
  );

  const totalMemPercent = useMemo(
    () =>
      vfs.processes
        .reduce((sum, p) => sum + (parseFloat(p.mem) || 0), 0)
        .toFixed(1),
    [vfs.processes]
  );

  const stoppedCount = useMemo(
    () => vfs.processes.filter((p) => p.stat.startsWith('T')).length,
    [vfs.processes]
  );

  const rootCls = gnomeDark
    ? 'bg-[#1e1e1e] text-slate-100'
    : 'bg-slate-50 text-slate-900';
  const cardCls = gnomeDark
    ? 'border-[#3a3a3a] bg-[#262626]'
    : 'border-slate-200 bg-white';

  return (
    <div className={`flex h-full flex-col overflow-hidden text-xs ${rootCls}`}>
      {/* Header Metrics */}
      <div className={`grid grid-cols-3 gap-2 border-b p-3 ${gnomeDark ? 'border-[#333] bg-[#242424]' : 'border-slate-200 bg-white'}`}>
        <div className={`rounded-lg border p-2.5 ${cardCls}`}>
          <div className="flex items-center gap-1.5 text-[11px] opacity-70">
            <Cpu className="h-3.5 w-3.5 text-[#E95420]" />
            <span>Charge CPU</span>
          </div>
          <p className="mt-1 font-mono text-base font-bold tabular-nums">{totalCpu}%</p>
        </div>
        <div className={`rounded-lg border p-2.5 ${cardCls}`}>
          <div className="flex items-center gap-1.5 text-[11px] opacity-70">
            <HardDrive className="h-3.5 w-3.5 text-sky-400" />
            <span>Mémoire RAM</span>
          </div>
          <p className="mt-1 font-mono text-base font-bold tabular-nums">{totalMemPercent}%</p>
        </div>
        <div className={`rounded-lg border p-2.5 ${cardCls}`}>
          <div className="flex items-center gap-1.5 text-[11px] opacity-70">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span>Processus actifs</span>
          </div>
          <p className="mt-1 font-mono text-base font-bold tabular-nums">
            {vfs.processes.length}{' '}
            <span className="text-[11px] font-normal opacity-65">
              ({stoppedCount} stoppé{stoppedCount > 1 ? 's' : ''})
            </span>
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${gnomeDark ? 'border-[#333] bg-[#222]' : 'border-slate-200 bg-slate-100'}`}>
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrer par PID, utilisateur ou commande..."
            className={`w-full rounded-md border py-1 pl-8 pr-2.5 text-xs focus:border-[#E95420] focus:outline-none ${
              gnomeDark
                ? 'border-[#444] bg-[#171717] text-slate-100'
                : 'border-slate-300 bg-white text-slate-900'
            }`}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onExecute('sleep 600 &')}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3 w-3" />
            <span>Lancer sleep 600 &amp;</span>
          </button>
          <button
            type="button"
            onClick={() => onExecute('pstree -p')}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
              gnomeDark
                ? 'border-[#444] bg-[#2d2d2d] text-slate-200 hover:bg-[#383838]'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <TerminalIcon className="h-3 w-3" />
            <span>pstree -p</span>
          </button>
        </div>
      </div>

      {/* Live Process Table synced with VFS */}
      <div className="terminal-scroll min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-[11px]">
          <thead
            className={`sticky top-0 z-10 border-b font-semibold ${
              gnomeDark
                ? 'border-[#383838] bg-[#252525] text-slate-300'
                : 'border-slate-200 bg-slate-100 text-slate-600'
            }`}
          >
            <tr>
              <th className="px-3 py-2">PID</th>
              <th className="px-3 py-2">PPID</th>
              <th className="px-3 py-2">Utilisateur</th>
              <th className="px-3 py-2">État</th>
              <th className="px-3 py-2">CPU</th>
              <th className="px-3 py-2">Commande</th>
              <th className="px-3 py-2 text-right">Signaux POSIX</th>
            </tr>
          </thead>
          <tbody className={`divide-y font-mono ${gnomeDark ? 'divide-[#2f2f2f]' : 'divide-slate-200'}`}>
            {filteredProcesses.map((proc) => {
              const isStopped = proc.stat.startsWith('T');
              const isProtected = proc.pid === 1;
              return (
                <tr
                  key={proc.pid}
                  className={gnomeDark ? 'hover:bg-white/5' : 'hover:bg-slate-100/80'}
                >
                  <td className="px-3 py-2 font-bold text-[#ff865c]">{proc.pid}</td>
                  <td className="px-3 py-2 opacity-65">{proc.ppid}</td>
                  <td className="px-3 py-2">{proc.user}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        isStopped
                          ? 'bg-amber-500/20 text-amber-300'
                          : proc.stat.startsWith('R')
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {proc.stat}
                    </span>
                  </td>
                  <td className="px-3 py-2 tabular-nums">{proc.cpu}%</td>
                  <td className="max-w-[180px] truncate px-3 py-2 font-medium" title={proc.command}>
                    {proc.command}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1 font-sans">
                      {isStopped ? (
                        <button
                          type="button"
                          onClick={() => onExecute(`kill -18 ${proc.pid}`)}
                          title={`Envoyer SIGCONT (kill -18 ${proc.pid})`}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <Play className="h-2.5 w-2.5" />
                          CONT
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isProtected}
                          onClick={() => onExecute(`kill -19 ${proc.pid}`)}
                          title={`Suspendre SIGSTOP (kill -19 ${proc.pid})`}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-35"
                        >
                          <Pause className="h-2.5 w-2.5" />
                          STOP
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isProtected}
                        onClick={() => onExecute(`kill -15 ${proc.pid}`)}
                        title={`Terminer proprement SIGTERM (kill -15 ${proc.pid})`}
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold disabled:opacity-35 ${
                          gnomeDark
                            ? 'border-[#444] bg-[#2e2e2e] text-slate-200 hover:bg-[#3b3b3b]'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        TERM
                      </button>
                      <button
                        type="button"
                        disabled={isProtected}
                        onClick={() => onExecute(`kill -9 ${proc.pid}`)}
                        title={`Tuer immédiatement SIGKILL (kill -9 ${proc.pid})`}
                        className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-700 disabled:opacity-35"
                      >
                        <Skull className="h-2.5 w-2.5" />
                        -9
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
