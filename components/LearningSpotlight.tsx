'use client';

import React, { useState } from 'react';
import { Info, Lightbulb, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface LearningSpotlightProps {
  enabled: boolean;
  title: string;
  description: string;
  tip?: string;
  placement?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  badgeLabel?: string;
  className?: string;
  children: React.ReactNode;
}

function ActiveLearningSpotlight({
  title,
  description,
  tip,
  placement = 'bottom',
  align = 'left',
  badgeLabel,
  className = '',
  children,
}: LearningSpotlightProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);

  const isOpen = hovered || pinned;
  const isFixed = /\bfixed\b/.test(className);

  const horizontalPosClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  const verticalPosClass =
    placement === 'top' ? 'bottom-full mb-2.5' : 'top-full mt-2.5';

  return (
    <div
      className={`${isFixed ? '' : 'relative'} rounded-xl transition-shadow duration-150 ${
        isOpen
          ? 'z-50 ring-2 ring-sky-500 shadow-[0_0_0_5px_rgba(14,165,233,0.16)] dark:ring-sky-400'
          : `${isFixed ? 'z-40' : 'z-10'} ring-2 ring-amber-400/85 shadow-[0_0_0_3px_rgba(245,158,11,0.12)] dark:ring-amber-400/75`
      } ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setHovered(false);
        }
      }}
    >
      {children}

      {/* Compact corner affordance for quick visual identification and mobile touch */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
        aria-label={`Explication : ${title}`}
        aria-expanded={isOpen}
        className={`absolute -top-2.5 right-2 z-20 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold shadow-sm transition-colors ${
          isOpen
            ? 'border-sky-500 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500'
            : 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/80 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-slate-800'
        }`}
      >
        <Info className="h-3 w-3 shrink-0" />
        <span className="max-w-[115px] truncate">{badgeLabel || title}</span>
      </button>

      {/* Explanatory Hover / Focus / Tap Tooltip */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: placement === 'top' ? 6 : -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: placement === 'top' ? 4 : -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            role="tooltip"
            className={`absolute ${verticalPosClass} ${horizontalPosClass} z-[60] w-[min(21rem,calc(100vw-2rem))] rounded-xl border border-slate-700/90 bg-slate-900 p-3.5 text-left text-slate-100 shadow-2xl dark:border-slate-600 dark:bg-slate-800 ${
              pinned ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-display text-sm font-semibold text-amber-300">
                {title}
              </p>
              {pinned && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinned(false);
                    setHovered(false);
                  }}
                  aria-label="Fermer l'infobulle"
                  className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              {description}
            </p>
            {tip && (
              <div className="mt-2 flex items-start gap-1.5 border-t border-slate-700/80 pt-2 text-[11px] leading-snug text-sky-300">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span>{tip}</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function LearningSpotlight(props: LearningSpotlightProps) {
  if (!props.enabled) {
    return props.className ? (
      <div className={props.className}>{props.children}</div>
    ) : (
      <>{props.children}</>
    );
  }
  return <ActiveLearningSpotlight {...props} />;
}
