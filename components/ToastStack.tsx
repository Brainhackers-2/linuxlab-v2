'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Trophy,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Flame,
  X,
} from 'lucide-react';

export type AppToastKind = 'badge' | 'module' | 'tp_step' | 'tp_series' | 'daily';

export interface AppToastItem {
  id: string;
  kind: AppToastKind;
  kicker: string;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastStackProps {
  toasts: AppToastItem[];
  onDismiss: (id: string) => void;
}

function getToastStyles(kind: AppToastKind) {
  switch (kind) {
    case 'module':
      return {
        border: 'border-sky-300 dark:border-sky-700/80',
        iconWrap: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
        kicker: 'text-sky-700 dark:text-sky-400',
        actionBtn: 'bg-sky-600 hover:bg-sky-700 text-white',
        Icon: BookOpen,
      };
    case 'tp_step':
      return {
        border: 'border-emerald-300 dark:border-emerald-700/80',
        iconWrap: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
        kicker: 'text-emerald-700 dark:text-emerald-400',
        actionBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
        Icon: CheckCircle2,
      };
    case 'tp_series':
      return {
        border: 'border-emerald-400 dark:border-emerald-600',
        iconWrap: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
        kicker: 'text-emerald-700 dark:text-emerald-400',
        actionBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
        Icon: GraduationCap,
      };
    case 'daily':
      return {
        border: 'border-orange-300 dark:border-orange-700/80',
        iconWrap: 'bg-orange-100 text-orange-600 dark:bg-orange-950/70 dark:text-orange-300',
        kicker: 'text-orange-700 dark:text-orange-400',
        actionBtn: 'bg-orange-600 hover:bg-orange-700 text-white',
        Icon: Flame,
      };
    case 'badge':
    default:
      return {
        border: 'border-amber-300 dark:border-amber-700/80',
        iconWrap: 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
        kicker: 'text-amber-700 dark:text-amber-400',
        actionBtn: 'bg-amber-600 hover:bg-amber-700 text-white',
        Icon: Trophy,
      };
  }
}

export default function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications de progression"
      className="pointer-events-none fixed bottom-24 left-3 right-3 z-[80] flex flex-col gap-2 sm:bottom-5 sm:left-5 sm:right-auto sm:w-[370px]"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = getToastStyles(toast.kind);
          const Icon = style.Icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              role="status"
              className={`pointer-events-auto flex items-center gap-3 rounded-xl border bg-white/95 p-3 shadow-2xl backdrop-blur-md sm:p-3.5 dark:bg-slate-900/95 ${style.border}`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.iconWrap}`}
              >
                <Icon className="h-5 w-5" />
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-[11px] font-semibold uppercase tracking-wide ${style.kicker}`}
                >
                  {toast.kicker}
                </p>
                <p className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {toast.title}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {toast.subtitle}
                </p>
              </div>

              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    onDismiss(toast.id);
                  }}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${style.actionBtn}`}
                >
                  {toast.actionLabel}
                </button>
              )}

              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Fermer la notification"
                className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
