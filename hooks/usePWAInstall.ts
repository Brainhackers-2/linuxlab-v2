'use client';

import { useCallback, useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface PwaStoreState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  isIOS: boolean;
  isDismissed: boolean;
}

const SERVER_SNAPSHOT: PwaStoreState = {
  deferredPrompt: null,
  isStandalone: false,
  isIOS: false,
  isDismissed: false,
};

let clientState: PwaStoreState = SERVER_SNAPSHOT;
let listenersInitialized = false;
const listeners = new Set<() => void>();

function computeEnvironmentFlags(): { isStandalone: boolean; isIOS: boolean } {
  if (typeof window === 'undefined') {
    return { isStandalone: false, isIOS: false };
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  const ua = window.navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  return { isStandalone, isIOS };
}

function updateState(partial: Partial<PwaStoreState>) {
  clientState = { ...clientState, ...partial };
  listeners.forEach((cb) => cb());
}

function ensureListeners() {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  const win = window as unknown as {
    __linuxlabDeferredPrompt?: BeforeInstallPromptEvent | null;
  };
  const env = computeEnvironmentFlags();
  clientState = {
    ...clientState,
    ...env,
    deferredPrompt: win.__linuxlabDeferredPrompt ?? clientState.deferredPrompt,
  };

  window.addEventListener('linuxlab:pwa-ready', () => {
    updateState({
      deferredPrompt: win.__linuxlabDeferredPrompt ?? null,
    });
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    const promptEvent = event as BeforeInstallPromptEvent;
    win.__linuxlabDeferredPrompt = promptEvent;
    updateState({ deferredPrompt: promptEvent });
  });

  window.addEventListener('appinstalled', () => {
    win.__linuxlabDeferredPrompt = null;
    updateState({ deferredPrompt: null, isStandalone: true });
  });

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  const onDisplayChange = (event: MediaQueryListEvent) => {
    updateState({ isStandalone: event.matches });
  };
  mediaQuery.addEventListener('change', onDisplayChange);
}

function subscribe(callback: () => void) {
  ensureListeners();
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): PwaStoreState {
  ensureListeners();
  return clientState;
}

function getServerSnapshot(): PwaStoreState {
  return SERVER_SNAPSHOT;
}

export function usePWAInstall() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const triggerInstall = useCallback(async () => {
    if (!state.deferredPrompt) return false;
    await state.deferredPrompt.prompt();
    const { outcome } = await state.deferredPrompt.userChoice;
    updateState({ deferredPrompt: null });
    return outcome === 'accepted';
  }, [state.deferredPrompt]);

  const dismissPrompt = useCallback(() => {
    updateState({ isDismissed: true });
  }, []);

  return {
    canInstallNative: Boolean(state.deferredPrompt) && !state.isStandalone,
    showIOSGuide: state.isIOS && !state.isStandalone,
    isInstalled: state.isStandalone,
    isDismissed: state.isDismissed,
    triggerInstall,
    dismissPrompt,
  };
}
