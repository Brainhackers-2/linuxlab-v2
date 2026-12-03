'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { DuelFormat } from '@/app/api/duel/route';

const COMPETITION_HISTORY_KEY = 'linuxlab-competition-history';
const MAX_HISTORY_ENTRIES = 30;
const SERVER_EMPTY_HISTORY: CompetitionHistoryEntry[] = [];

export interface CompetitionParticipantRecord {
  name: string;
  rank: number;
  score: number;
  total: number;
  mistakes: number;
  elapsedMs: number | null;
  isWinner: boolean;
  isSelf?: boolean;
  cheated?: boolean;
  verified?: boolean;
}

export interface CompetitionHistoryEntry {
  id: string;
  finishedAt: number;
  mode: 'online' | 'ai' | 'local';
  format: DuelFormat;
  roomCode?: string;
  winnerName: string;
  questionCount: number;
  timeLimitSec: number;
  participants: CompetitionParticipantRecord[];
}

let cachedHistory: CompetitionHistoryEntry[] | null = null;
const historyListeners = new Set<() => void>();

function parseStoredHistory(raw: string | null): CompetitionHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CompetitionHistoryEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CompetitionHistoryEntry).id === 'string' &&
        typeof (item as CompetitionHistoryEntry).finishedAt === 'number' &&
        Array.isArray((item as CompetitionHistoryEntry).participants)
    );
  } catch {
    return [];
  }
}

function readHistory(): CompetitionHistoryEntry[] {
  if (typeof window === 'undefined') return SERVER_EMPTY_HISTORY;
  if (cachedHistory === null) {
    try {
      cachedHistory = parseStoredHistory(
        window.localStorage.getItem(COMPETITION_HISTORY_KEY)
      );
    } catch {
      cachedHistory = [];
    }
  }
  return cachedHistory;
}

function writeHistory(next: CompetitionHistoryEntry[]): void {
  cachedHistory = next.slice(0, MAX_HISTORY_ENTRIES);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        COMPETITION_HISTORY_KEY,
        JSON.stringify(cachedHistory)
      );
    } catch {
      // ignore storage errors
    }
  }
  historyListeners.forEach((cb) => cb());
}

export function subscribeCompetitionHistory(cb: () => void): () => void {
  historyListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === COMPETITION_HISTORY_KEY) {
      cachedHistory = null;
      cb();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    historyListeners.delete(cb);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function getCompetitionHistorySnapshot(): CompetitionHistoryEntry[] {
  return readHistory();
}

export function getServerCompetitionHistorySnapshot(): CompetitionHistoryEntry[] {
  return SERVER_EMPTY_HISTORY;
}

export function recordCompetitionHistory(entry: CompetitionHistoryEntry): void {
  const current = readHistory();
  if (current.some((item) => item.id === entry.id)) {
    return;
  }
  writeHistory([entry, ...current]);
}

export function clearCompetitionHistory(): void {
  writeHistory([]);
}

export function useCompetitionHistory() {
  const history = useSyncExternalStore(
    subscribeCompetitionHistory,
    getCompetitionHistorySnapshot,
    getServerCompetitionHistorySnapshot
  );

  const clearHistory = useCallback(() => {
    clearCompetitionHistory();
  }, []);

  return { history, clearHistory };
}
