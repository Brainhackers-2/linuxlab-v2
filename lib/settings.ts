'use client';

import { useSyncExternalStore } from 'react';

const VIM_MODE_STORAGE_KEY = 'linuxlab-vim-mode';

let cachedVimMode: boolean | null = null;
const vimListeners = new Set<() => void>();

function getVimModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (cachedVimMode === null) {
    try {
      const stored = window.localStorage.getItem(VIM_MODE_STORAGE_KEY);
      cachedVimMode = stored === 'true';
    } catch {
      cachedVimMode = false;
    }
  }
  return cachedVimMode;
}

export function subscribeVimMode(callback: () => void): () => void {
  vimListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === VIM_MODE_STORAGE_KEY) {
      cachedVimMode = null;
      callback();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    vimListeners.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function getVimModeSnapshot(): boolean {
  return getVimModeEnabled();
}

export function getServerVimModeSnapshot(): boolean {
  return false;
}

export function setVimModeEnabled(enabled: boolean): void {
  cachedVimMode = enabled;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VIM_MODE_STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
  }
  vimListeners.forEach((cb) => cb());
}

export function toggleVimMode(): void {
  setVimModeEnabled(!getVimModeEnabled());
}

export function useVimMode(): [boolean, () => void] {
  const enabled = useSyncExternalStore(
    subscribeVimMode,
    getVimModeSnapshot,
    getServerVimModeSnapshot
  );
  return [enabled, toggleVimMode];
}
