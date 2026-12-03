'use client';

import { useSyncExternalStore } from 'react';

const SOUND_STORAGE_KEY = 'linuxlab-sound-enabled';

let audioCtx: AudioContext | null = null;
let cachedEnabled: boolean | null = null;
const soundListeners = new Set<() => void>();

function getSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  if (cachedEnabled === null) {
    try {
      const stored = window.localStorage.getItem(SOUND_STORAGE_KEY);
      cachedEnabled = stored === null ? true : stored === 'true';
    } catch {
      cachedEnabled = true;
    }
  }
  return cachedEnabled;
}

export function subscribeSoundEnabled(callback: () => void): () => void {
  soundListeners.add(callback);
  return () => {
    soundListeners.delete(callback);
  };
}

export function getSoundEnabledSnapshot(): boolean {
  return getSoundEnabled();
}

export function getServerSoundEnabledSnapshot(): boolean {
  return true;
}

export function toggleSoundEnabled(): void {
  const next = !getSoundEnabled();
  cachedEnabled = next;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
  } catch {
    // ignore storage errors
  }
  soundListeners.forEach((cb) => cb());
}

export function useSoundEnabled(): [boolean, () => void] {
  const enabled = useSyncExternalStore(
    subscribeSoundEnabled,
    getSoundEnabledSnapshot,
    getServerSoundEnabledSnapshot
  );
  return [enabled, toggleSoundEnabled];
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine'
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Lightweight, subtle acoustic tick/chime for a valid terminal command.
 */
export function playCommandSuccessSound(): void {
  if (!getSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 620, 880, 0, 0.075, 0.038, 'sine');
    playTone(ctx, 930, 1040, 0.025, 0.06, 0.02, 'triangle');
  } catch {
    // ignore Web Audio restrictions
  }
}

/**
 * Pleasant ascending triad chime when unlocking a progression badge.
 */
export function playBadgeUnlockSound(): void {
  if (!getSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      playTone(ctx, freq, freq, idx * 0.07, 0.24, 0.045, idx === 3 ? 'triangle' : 'sine');
    });
  } catch {
    // ignore Web Audio restrictions
  }
}
