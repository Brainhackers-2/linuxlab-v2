export interface UserStats {
  totalTerminalSeconds: number;
  successfulCommandsCount: number;
  dailyCommands: Record<string, number>;
  commandCounts: Record<string, number>;
}

export interface DailyCommandPoint {
  dateKey: string;
  label: string;
  fullDate: string;
  commands: number;
}

export interface CommandFrequencyPoint {
  command: string;
  count: number;
  sharePercent: number;
  category: 'Navigation' | 'Fichiers' | 'Recherche' | 'Droits & Comptes' | 'Système' | 'Autre';
}

const STORAGE_KEY = 'linuxlab-user-stats-v1';
const SERVER_SNAPSHOT: UserStats = {
  totalTerminalSeconds: 0,
  successfulCommandsCount: 0,
  dailyCommands: {},
  commandCounts: {},
};

let cachedStats: UserStats | null = null;
const listeners = new Set<() => void>();

export function toLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeDailyCommands(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      result[k] = Math.floor(v);
    }
  }
  return result;
}

function sanitizeCommandCounts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^[a-z0-9._+-]{1,24}$/i.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
      result[k.toLowerCase()] = Math.floor(v);
    }
  }
  return result;
}

function pruneDailyCommands(map: Record<string, number>, keepDays = 14): Record<string, number> {
  const keys = Object.keys(map).sort();
  if (keys.length <= keepDays) return map;
  const trimmed: Record<string, number> = {};
  for (const k of keys.slice(-keepDays)) {
    trimmed[k] = map[k];
  }
  return trimmed;
}

export function extractCommandNames(rawInput: string): string[] {
  if (!rawInput || !rawInput.trim()) return [];
  const segments = rawInput
    .split(/(?:&&|\|\||;|\|)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const names: string[] = [];
  for (const seg of segments) {
    const tokens = seg.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;

    let idx = 0;
    // Skip inline env assignments like LANG=C cmd
    while (idx < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[idx])) {
      idx++;
    }
    if (idx >= tokens.length) continue;

    const first = tokens[idx].split('/').pop()?.toLowerCase() || '';
    if (!first) continue;

    if (first === 'sudo' && tokens[idx + 1] && !tokens[idx + 1].startsWith('-')) {
      const target = tokens[idx + 1].split('/').pop()?.toLowerCase() || '';
      if (/^[a-z0-9._+-]{1,24}$/.test(target)) {
        names.push(target);
        continue;
      }
    }

    if (/^[a-z0-9._+-]{1,24}$/.test(first)) {
      names.push(first);
    }
  }
  return names;
}

function categorizeCommand(cmd: string): CommandFrequencyPoint['category'] {
  if (['ls', 'cd', 'pwd', 'tree', 'll'].includes(cmd)) return 'Navigation';
  if (['cat', 'head', 'tail', 'touch', 'mkdir', 'rmdir', 'cp', 'mv', 'rm', 'ln', 'echo', 'tar', 'gzip', 'gunzip', 'wc', 'sort', 'uniq', 'cut', 'stat'].includes(cmd)) {
    return 'Fichiers';
  }
  if (['grep', 'find', 'locate', 'which', 'whereis', 'man', 'whatis', 'apropos'].includes(cmd)) {
    return 'Recherche';
  }
  if (['chmod', 'chown', 'chgrp', 'umask', 'id', 'groups', 'whoami', 'who', 'useradd', 'adduser', 'usermod', 'userdel', 'deluser', 'groupadd', 'addgroup', 'groupdel', 'passwd', 'su', 'sudo'].includes(cmd)) {
    return 'Droits & Comptes';
  }
  if (['ps', 'kill', 'uname', 'lscpu', 'lsmem', 'lsblk', 'df', 'mount', 'umount', 'systemctl', 'service', 'date', 'cal', 'history', 'clear'].includes(cmd)) {
    return 'Système';
  }
  return 'Autre';
}

function readStatsFromStorage(): UserStats {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        totalTerminalSeconds: 0,
        successfulCommandsCount: 0,
        dailyCommands: {},
        commandCounts: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserStats>;
    return {
      totalTerminalSeconds:
        typeof parsed.totalTerminalSeconds === 'number' && parsed.totalTerminalSeconds >= 0
          ? Math.floor(parsed.totalTerminalSeconds)
          : 0,
      successfulCommandsCount:
        typeof parsed.successfulCommandsCount === 'number' && parsed.successfulCommandsCount >= 0
          ? Math.floor(parsed.successfulCommandsCount)
          : 0,
      dailyCommands: sanitizeDailyCommands(parsed.dailyCommands),
      commandCounts: sanitizeCommandCounts(parsed.commandCounts),
    };
  } catch {
    return {
      totalTerminalSeconds: 0,
      successfulCommandsCount: 0,
      dailyCommands: {},
      commandCounts: {},
    };
  }
}

function persistStats(stats: UserStats) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

function notify() {
  listeners.forEach((cb) => cb());
}

export function subscribeUserStats(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getUserStatsSnapshot(): UserStats {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  if (cachedStats === null) {
    cachedStats = readStatsFromStorage();
  }
  return cachedStats;
}

export function getServerUserStatsSnapshot(): UserStats {
  return SERVER_SNAPSHOT;
}

export function recordSuccessfulCommand(count = 1, rawCommand?: string): void {
  const current = getUserStatsSnapshot();
  const todayKey = toLocalDateKey(new Date());
  const nextDaily = pruneDailyCommands({
    ...current.dailyCommands,
    [todayKey]: (current.dailyCommands[todayKey] ?? 0) + count,
  });

  const nextCommandCounts = { ...current.commandCounts };
  if (rawCommand) {
    const extracted = extractCommandNames(rawCommand);
    for (const cmdName of extracted) {
      nextCommandCounts[cmdName] = (nextCommandCounts[cmdName] ?? 0) + 1;
    }
  }

  cachedStats = {
    ...current,
    successfulCommandsCount: current.successfulCommandsCount + count,
    dailyCommands: nextDaily,
    commandCounts: nextCommandCounts,
  };
  persistStats(cachedStats);
  notify();
}

export function mergeCloudStats(cloudStats: Partial<UserStats>): UserStats {
  const current = getUserStatsSnapshot();
  const cloudDaily = sanitizeDailyCommands(cloudStats.dailyCommands);
  const cloudCounts = sanitizeCommandCounts(cloudStats.commandCounts);

  const mergedDaily: Record<string, number> = { ...current.dailyCommands };
  for (const [k, v] of Object.entries(cloudDaily)) {
    mergedDaily[k] = Math.max(mergedDaily[k] ?? 0, v);
  }

  const mergedCounts: Record<string, number> = { ...current.commandCounts };
  for (const [k, v] of Object.entries(cloudCounts)) {
    mergedCounts[k] = Math.max(mergedCounts[k] ?? 0, v);
  }

  const merged: UserStats = {
    totalTerminalSeconds: Math.max(
      current.totalTerminalSeconds,
      typeof cloudStats.totalTerminalSeconds === 'number' && Number.isFinite(cloudStats.totalTerminalSeconds)
        ? Math.floor(cloudStats.totalTerminalSeconds)
        : 0
    ),
    successfulCommandsCount: Math.max(
      current.successfulCommandsCount,
      typeof cloudStats.successfulCommandsCount === 'number' && Number.isFinite(cloudStats.successfulCommandsCount)
        ? Math.floor(cloudStats.successfulCommandsCount)
        : 0
    ),
    dailyCommands: pruneDailyCommands(mergedDaily),
    commandCounts: mergedCounts,
  };

  cachedStats = merged;
  persistStats(merged);
  notify();
  return merged;
}

export function getTopCommandFrequencies(
  stats: UserStats,
  limit = 7
): CommandFrequencyPoint[] {
  const entries = Object.entries(stats.commandCounts || {}).filter(([, count]) => count > 0);
  if (entries.length === 0) return [];

  const totalInvocations = entries.reduce((sum, [, count]) => sum + count, 0);
  return entries
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([command, count]) => ({
      command,
      count,
      sharePercent: totalInvocations > 0 ? Math.round((count / totalInvocations) * 100) : 0,
      category: categorizeCommand(command),
    }));
}

export function getCommandHabitInsight(stats: UserStats): {
  topHabit: string | null;
  progressionTip: string;
} {
  const counts = stats.commandCounts || {};
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const topHabit = sorted.length > 0 ? `${sorted[0][0]} (${sorted[0][1]}×)` : null;

  const hasSearch = (counts.find ?? 0) + (counts.grep ?? 0) + (counts.locate ?? 0) >= 2;
  const hasPerms = (counts.chmod ?? 0) + (counts.chown ?? 0) + (counts.umask ?? 0) >= 2;
  const hasSystem = (counts.ps ?? 0) + (counts.df ?? 0) + (counts.id ?? 0) + (counts.stat ?? 0) >= 2;

  if (!hasSearch) {
    return {
      topHabit,
      progressionTip: 'Axe conseillé : explorez find, grep et locate pour maîtriser la recherche.',
    };
  }
  if (!hasPerms) {
    return {
      topHabit,
      progressionTip: 'Axe conseillé : exercez-vous sur chmod, chown et umask (droits Linux).',
    };
  }
  if (!hasSystem) {
    return {
      topHabit,
      progressionTip: 'Axe conseillé : inspectez le système avec ps aux, stat, df -h et id.',
    };
  }
  return {
    topHabit,
    progressionTip: 'Profil polyvalent : combinez vos commandes avec des pipes (|) et tar.',
  };
}

export function getLast7DaysCommandSeries(
  stats: UserStats,
  referenceDate = new Date()
): DailyCommandPoint[] {
  const shortDays = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  const points: DailyCommandPoint[] = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - offset
    );
    const dateKey = toLocalDateKey(d);
    const shortDay = shortDays[d.getDay()] ?? '';
    const dayNum = String(d.getDate()).padStart(2, '0');
    const label = offset === 0 ? "Auj." : `${shortDay} ${dayNum}`;
    const fullDate = d.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

    points.push({
      dateKey,
      label,
      fullDate,
      commands: stats.dailyCommands[dateKey] ?? 0,
    });
  }

  return points;
}

export function addTerminalSeconds(seconds = 1): void {
  const current = getUserStatsSnapshot();
  const nextSeconds = current.totalTerminalSeconds + seconds;
  cachedStats = {
    ...current,
    totalTerminalSeconds: nextSeconds,
  };
  // Persist every 5 seconds to reduce synchronous storage writes
  if (nextSeconds % 5 === 0) {
    persistStats(cachedStats);
  }
  notify();
}

export function flushUserStats(): void {
  if (cachedStats) {
    persistStats(cachedStats);
  }
}

export function formatDurationFr(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}
