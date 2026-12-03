'use client';

import { useSyncExternalStore } from 'react';
import {
  createInitialVfs,
  ensureUbuntuUserFolders,
  VfsState,
} from '@/lib/linux/vfs';
import type { TerminalEntry } from '@/components/LinuxTerminal';

const SESSION_STORAGE_KEY = 'linuxlab-vfs-session-v1';
const MAX_STORED_ENTRIES = 200;
const MAX_STORED_HISTORY = 200;

export interface PersistedTerminalSession {
  vfs: VfsState;
  entries: TerminalEntry[];
  solvedStepIds: string[];
  exploredModuleIds: string[];
  completedModules: string[];
  hasUsedRoot: boolean;
}

const DEFAULT_WELCOME_ENTRY: TerminalEntry = {
  id: 'welcome',
  prompt: '[etudiant@linuxlab ~]$',
  command: 'uname -s && ls',
  output:
    'Linux\nBureau/  Desktop/  Documents/  Dossier1/  Dossier2/  Dossier3/  Images/  Musique/  Téléchargements/  Vidéos/  app.php  carnet-adresse  globbing/  notes.php  test.txt',
};

function createDefaultSession(): PersistedTerminalSession {
  return {
    vfs: {
      ...createInitialVfs(),
      history: ['uname -s && ls'],
    },
    entries: [DEFAULT_WELCOME_ENTRY],
    solvedStepIds: [],
    exploredModuleIds: [],
    completedModules: [],
    hasUsedRoot: false,
  };
}

const SERVER_SNAPSHOT: PersistedTerminalSession = createDefaultSession();
let cachedSession: PersistedTerminalSession | null = null;
const sessionListeners = new Set<() => void>();

function isValidVfs(candidate: unknown): candidate is VfsState {
  if (!candidate || typeof candidate !== 'object') return false;
  const v = candidate as Partial<VfsState>;
  return Boolean(
    v.root &&
      typeof v.root === 'object' &&
      v.root.type === 'dir' &&
      typeof v.cwd === 'string' &&
      typeof v.currentUser === 'string' &&
      Array.isArray(v.users) &&
      Array.isArray(v.groups) &&
      Array.isArray(v.history) &&
      v.env &&
      typeof v.env === 'object'
  );
}

function sanitizeLoadedSession(raw: unknown): PersistedTerminalSession {
  const fallback = createDefaultSession();
  if (!raw || typeof raw !== 'object') return fallback;
  const parsed = raw as Partial<PersistedTerminalSession>;

  if (!isValidVfs(parsed.vfs)) return fallback;

  const baseInitial = createInitialVfs();
  const restoredVfs: VfsState = ensureUbuntuUserFolders({
    ...baseInitial,
    ...parsed.vfs,
    // Never resume inside an interrupted interactive password prompt after reload
    pendingAuth: null,
    history: Array.isArray(parsed.vfs.history)
      ? parsed.vfs.history.filter((x): x is string => typeof x === 'string').slice(-MAX_STORED_HISTORY)
      : [],
    sessionStack: Array.isArray(parsed.vfs.sessionStack) ? parsed.vfs.sessionStack : [],
    aliases:
      parsed.vfs.aliases && typeof parsed.vfs.aliases === 'object'
        ? parsed.vfs.aliases
        : baseInitial.aliases,
    userPasswords:
      parsed.vfs.userPasswords && typeof parsed.vfs.userPasswords === 'object'
        ? parsed.vfs.userPasswords
        : baseInitial.userPasswords,
    processes: Array.isArray(parsed.vfs.processes) ? parsed.vfs.processes : baseInitial.processes,
    recentModifiedFiles: Array.isArray(parsed.vfs.recentModifiedFiles)
      ? parsed.vfs.recentModifiedFiles
          .filter(
            (f): f is VfsState['recentModifiedFiles'][number] =>
              Boolean(f) &&
              typeof f === 'object' &&
              typeof f.path === 'string' &&
              (f.action === 'créé' ||
                f.action === 'modifié' ||
                f.action === 'droits' ||
                f.action === 'supprimé') &&
              typeof f.at === 'string'
          )
          .slice(0, 15)
      : [],
  });

  const restoredEntries: TerminalEntry[] = Array.isArray(parsed.entries)
    ? parsed.entries
        .filter(
          (e): e is TerminalEntry =>
            Boolean(e) &&
            typeof e === 'object' &&
            typeof e.id === 'string' &&
            typeof e.prompt === 'string' &&
            typeof e.command === 'string' &&
            typeof e.output === 'string'
        )
        .slice(-MAX_STORED_ENTRIES)
    : fallback.entries;

  return {
    vfs: restoredVfs,
    entries: restoredEntries,
    solvedStepIds: Array.isArray(parsed.solvedStepIds)
      ? parsed.solvedStepIds.filter((s): s is string => typeof s === 'string')
      : [],
    exploredModuleIds: Array.isArray(parsed.exploredModuleIds)
      ? parsed.exploredModuleIds.filter((s): s is string => typeof s === 'string')
      : [],
    completedModules: Array.isArray(parsed.completedModules)
      ? parsed.completedModules.filter((s): s is string => typeof s === 'string')
      : [],
    hasUsedRoot: Boolean(parsed.hasUsedRoot || restoredVfs.currentUser === 'root'),
  };
}

function loadSessionFromStorage(): PersistedTerminalSession {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  if (cachedSession !== null) return cachedSession;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      cachedSession = createDefaultSession();
    } else {
      cachedSession = sanitizeLoadedSession(JSON.parse(raw));
    }
  } catch {
    cachedSession = createDefaultSession();
  }
  return cachedSession;
}

function writeSessionToStorage(session: PersistedTerminalSession): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedTerminalSession = {
      ...session,
      vfs: {
        ...session.vfs,
        pendingAuth: null,
        history: session.vfs.history.slice(-MAX_STORED_HISTORY),
      },
      entries: session.entries.slice(-MAX_STORED_ENTRIES),
    };
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function subscribeTerminalSession(callback: () => void): () => void {
  sessionListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_STORAGE_KEY) {
      cachedSession = null;
      loadSessionFromStorage();
      callback();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    sessionListeners.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function getTerminalSessionSnapshot(): PersistedTerminalSession {
  return loadSessionFromStorage();
}

export function getServerTerminalSessionSnapshot(): PersistedTerminalSession {
  return SERVER_SNAPSHOT;
}

export function updateTerminalSession(
  updater: (prev: PersistedTerminalSession) => PersistedTerminalSession
): PersistedTerminalSession {
  const prev = loadSessionFromStorage();
  const next = updater(prev);
  cachedSession = next;
  writeSessionToStorage(next);
  sessionListeners.forEach((cb) => cb());
  return next;
}

export function usePersistedTerminalSession(): PersistedTerminalSession {
  return useSyncExternalStore(
    subscribeTerminalSession,
    getTerminalSessionSnapshot,
    getServerTerminalSessionSnapshot
  );
}
