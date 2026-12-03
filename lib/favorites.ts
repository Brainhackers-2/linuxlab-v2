'use client';

import { useCallback, useSyncExternalStore } from 'react';

const FAVORITES_STORAGE_KEY = 'linuxlab-atlas-favorites';
const SERVER_EMPTY_FAVORITES: string[] = [];

let cachedFavorites: string[] | null = null;
const favoriteListeners = new Set<() => void>();

function parseStoredFavorites(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
        seen.add(item);
        result.push(item);
      }
    }
    return result;
  } catch {
    return [];
  }
}

function readFavoritesFromStorage(): string[] {
  if (typeof window === 'undefined') return SERVER_EMPTY_FAVORITES;
  if (cachedFavorites === null) {
    try {
      cachedFavorites = parseStoredFavorites(
        window.localStorage.getItem(FAVORITES_STORAGE_KEY)
      );
    } catch {
      cachedFavorites = [];
    }
  }
  return cachedFavorites;
}

function writeFavoritesToStorage(next: string[]): void {
  cachedFavorites = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota/privacy errors
    }
  }
  favoriteListeners.forEach((cb) => cb());
}

export function subscribeFavoriteCommands(callback: () => void): () => void {
  favoriteListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAVORITES_STORAGE_KEY) {
      cachedFavorites = null;
      callback();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    favoriteListeners.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function getFavoriteCommandsSnapshot(): string[] {
  return readFavoritesFromStorage();
}

export function getServerFavoriteCommandsSnapshot(): string[] {
  return SERVER_EMPTY_FAVORITES;
}

export function toggleFavoriteCommand(commandName: string): void {
  const current = readFavoritesFromStorage();
  const exists = current.includes(commandName);
  const next = exists
    ? current.filter((name) => name !== commandName)
    : [commandName, ...current];
  writeFavoritesToStorage(next);
}

export function clearFavoriteCommands(): void {
  writeFavoritesToStorage([]);
}

export function useFavoriteCommands() {
  const favorites = useSyncExternalStore(
    subscribeFavoriteCommands,
    getFavoriteCommandsSnapshot,
    getServerFavoriteCommandsSnapshot
  );

  const toggleFavorite = useCallback((commandName: string) => {
    toggleFavoriteCommand(commandName);
  }, []);

  const clearFavorites = useCallback(() => {
    clearFavoriteCommands();
  }, []);

  return {
    favorites,
    toggleFavorite,
    clearFavorites,
  };
}
