'use client';

import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

export function formatDuelTimerMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(safe / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

interface DuelTimerProps {
  isRunning: boolean;
  startAtMs: number;
  clockOffsetMs?: number;
  fixedElapsedMs?: number | null;
  label?: string;
  waitingText?: string;
  showIcon?: boolean;
  className?: string;
}

export function DuelTimer({
  isRunning,
  startAtMs,
  clockOffsetMs = 0,
  fixedElapsedMs = null,
  label,
  waitingText = '00:00.000',
  showIcon = false,
  className = '',
}: DuelTimerProps) {
  const [liveMs, setLiveMs] = useState<number>(0);

  useEffect(() => {
    if (!isRunning || fixedElapsedMs !== null || startAtMs <= 0) {
      return;
    }

    let rafId = 0;
    const tick = () => {
      const elapsed = Math.max(0, Date.now() + clockOffsetMs - startAtMs);
      setLiveMs(elapsed);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isRunning, fixedElapsedMs, startAtMs, clockOffsetMs]);

  const displayText =
    fixedElapsedMs !== null
      ? formatDuelTimerMs(fixedElapsedMs)
      : isRunning && startAtMs > 0
        ? formatDuelTimerMs(liveMs)
        : waitingText;

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono tabular-nums ${className}`.trim()}
      aria-label={label ? `${label} : ${displayText}` : displayText}
    >
      {showIcon && <Timer className="h-3.5 w-3.5 shrink-0" />}
      {label && <span className="font-sans text-[11px] opacity-80">{label}</span>}
      <span>{displayText}</span>
    </span>
  );
}
