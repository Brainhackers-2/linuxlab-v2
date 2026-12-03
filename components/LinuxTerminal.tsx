'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Terminal as TerminalIcon,
  RotateCcw,
  Trash2,
  FolderTree,
  ChevronRight,
  Folder,
  FileText,
  Link2,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  LogOut,
  ArrowUp,
  ArrowDown,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Power,
  Clock,
  Download,
  Check,
} from 'lucide-react';
import {
  VfsState,
  VfsNode,
  formatMode,
  getNodeAtPath,
  getAutocompleteSuggestions,
} from '@/lib/linux/vfs';
import { useSoundEnabled } from '@/lib/sound';
import { useVimMode } from '@/lib/settings';

export interface TerminalEntry {
  id: string;
  prompt: string;
  command: string;
  output: string;
  error?: string;
}

interface LinuxTerminalProps {
  vfs: VfsState;
  entries: TerminalEntry[];
  onExecute: (cmd: string) => void;
  onCancelAuth?: () => void;
  onClear: () => void;
  onReset: () => void;
  onCloseSession?: () => void;
  prefillCommand?: string | null;
  onConsumePrefill?: () => void;
  onAskLia?: (question: string, meta?: { title: string; prompt: string }) => void;
  compact?: boolean;
  disableGlobalShortcuts?: boolean;
  focusSignal?: number;
  activePromptBanner?: string;
}

const QUICK_CHIPS = [
  'ls -la',
  'pwd',
  'tree ~',
  'cat /etc/passwd',
  'ps aux',
  'find /dev -type c | wc -l',
  'help',
];

function getPromptLabel(vfs: VfsState): string {
  const home = vfs.env.HOME || `/home/${vfs.currentUser}`;
  const shortDir =
    vfs.cwd === home
      ? '~'
      : vfs.cwd === '/'
        ? '/'
        : vfs.cwd.split('/').filter(Boolean).pop() || vfs.cwd;
  const symbol = vfs.currentUser === 'root' ? '#' : '$';
  return `[${vfs.currentUser}@linuxlab ${shortDir}]${symbol}`;
}

function formatSessionDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export default function LinuxTerminal({
  vfs,
  entries,
  onExecute,
  onCancelAuth,
  onClear,
  onReset,
  onCloseSession,
  prefillCommand,
  onConsumePrefill,
  onAskLia,
  compact = false,
  disableGlobalShortcuts = false,
  focusSignal = 0,
  activePromptBanner,
}: LinuxTerminalProps) {
  const [input, setInput] = useState('');
  const [historyCursor, setHistoryCursor] = useState<{
    index: number;
    expectedLength: number;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showInspector, setShowInspector] = useState(!compact);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, toggleSound] = useSoundEnabled();
  const [vimMode] = useVimMode();
  const [vimSubmode, setVimSubmode] = useState<'insert' | 'normal'>('insert');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [historyExported, setHistoryExported] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const draftInputRef = useRef<string>('');
  const vimPendingOpRef = useRef<'d' | 'c' | null>(null);
  const exportResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isAuthPending = Boolean(vfs.pendingAuth);
  const effectiveVimSubmode: 'insert' | 'normal' =
    vimMode && !isAuthPending ? vimSubmode : 'insert';

  const effectiveHistoryIndex =
    historyCursor &&
    historyCursor.expectedLength === vfs.history.length &&
    historyCursor.index >= 0 &&
    historyCursor.index < vfs.history.length
      ? historyCursor.index
      : -1;

  useEffect(() => {
    if (prefillCommand) {
      inputRef.current?.focus();
      onConsumePrefill?.();
    }
  }, [prefillCommand, onConsumePrefill]);

  useEffect(() => {
    if (isAuthPending) {
      inputRef.current?.focus();
    }
  }, [isAuthPending]);

  useEffect(() => {
    if (focusSignal > 0) {
      inputRef.current?.focus();
    }
  }, [focusSignal]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries, vfs.pendingAuth]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => {
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (exportResetTimerRef.current) {
        clearTimeout(exportResetTimerRef.current);
      }
    };
  }, []);

  const handleExportHistory = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
    const readableDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const lines: string[] = [
      '# LinuxLab — Historique complet de la session courante',
      `# Utilisateur : ${vfs.currentUser}`,
      `# Répertoire courant : ${vfs.cwd}`,
      `# Durée de la session : ${formatSessionDuration(elapsedSeconds)}`,
      `# Date d'export : ${readableDate}`,
      `# Commandes enregistrées : ${vfs.history.length}`,
      '',
      '=== COMMANDES EXÉCUTÉES ===',
    ];

    if (vfs.history.length > 0) {
      vfs.history.forEach((cmd, idx) => {
        lines.push(`${idx + 1}. ${cmd}`);
      });
    } else {
      lines.push('(Aucune commande exécutée pour le moment)');
    }

    const transcriptEntries = entries.filter(
      (entry) => entry.command !== '••••••••' && !entry.prompt.includes('Mot de passe')
    );

    if (transcriptEntries.length > 0) {
      lines.push('', '=== TRANSCRIPTION DE LA SESSION ===');
      transcriptEntries.forEach((entry) => {
        lines.push(`${entry.prompt} ${entry.command}`);
        if (entry.output) {
          lines.push(entry.output);
        }
        if (entry.error) {
          lines.push(`[ERREUR] ${entry.error}`);
        }
        lines.push('');
      });
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `linuxlab-historique-${dateStamp}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    setHistoryExported(true);
    if (exportResetTimerRef.current) {
      clearTimeout(exportResetTimerRef.current);
    }
    exportResetTimerRef.current = setTimeout(() => {
      setHistoryExported(false);
      exportResetTimerRef.current = null;
    }, 2200);
    inputRef.current?.focus();
  };

  const placeCaretAtEnd = (value: string) => {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        const len = value.length;
        el.setSelectionRange(len, len);
      }
    });
  };

  const setCaretPosition = (pos: number) => {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        const clamped = Math.max(0, Math.min(pos, el.value.length));
        el.setSelectionRange(clamped, clamped);
      }
    });
  };

  const findNextWordStart = (text: string, from: number): number => {
    let i = from;
    while (i < text.length && !/\s/.test(text[i])) i++;
    while (i < text.length && /\s/.test(text[i])) i++;
    return Math.min(i, text.length);
  };

  const findPrevWordStart = (text: string, from: number): number => {
    let i = Math.max(0, from - 1);
    while (i > 0 && /\s/.test(text[i])) i--;
    while (i > 0 && !/\s/.test(text[i - 1])) i--;
    return Math.max(0, i);
  };

  const navigateHistory = (direction: 'up' | 'down') => {
    if (isAuthPending || vfs.history.length === 0) return;

    if (direction === 'up') {
      if (effectiveHistoryIndex === -1) {
        draftInputRef.current = input;
      }
      const nextIdx =
        effectiveHistoryIndex === -1
          ? vfs.history.length - 1
          : Math.max(0, effectiveHistoryIndex - 1);
      const nextVal = vfs.history[nextIdx] || '';
      setHistoryCursor({ index: nextIdx, expectedLength: vfs.history.length });
      setInput(nextVal);
      setSuggestions([]);
      placeCaretAtEnd(nextVal);
      return;
    }

    if (effectiveHistoryIndex === -1) return;
    if (effectiveHistoryIndex >= vfs.history.length - 1) {
      const draft = draftInputRef.current;
      setHistoryCursor(null);
      setInput(draft);
      setSuggestions([]);
      placeCaretAtEnd(draft);
    } else {
      const nextIdx = effectiveHistoryIndex + 1;
      const nextVal = vfs.history[nextIdx] || '';
      setHistoryCursor({ index: nextIdx, expectedLength: vfs.history.length });
      setInput(nextVal);
      setSuggestions([]);
      placeCaretAtEnd(nextVal);
    }
  };

  const submitCurrentInput = () => {
    vimPendingOpRef.current = null;
    if (vfs.pendingAuth) {
      onExecute(input);
      setInput('');
      setHistoryCursor(null);
      draftInputRef.current = '';
      setSuggestions([]);
      return;
    }
    const cmd = input.trim();
    if (!cmd) {
      inputRef.current?.focus();
      return;
    }
    onExecute(cmd);
    setInput('');
    setHistoryCursor(null);
    draftInputRef.current = '';
    setSuggestions([]);
    if (vimMode) {
      setVimSubmode('insert');
    }
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (disableGlobalShortcuts) return;
      if (e.key === 'Escape' && isFullscreen && !vfs.pendingAuth) {
        e.preventDefault();
        setIsFullscreen(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        const activeEl = document.activeElement as HTMLElement | null;
        const isOtherInput =
          activeEl &&
          activeEl !== inputRef.current &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.isContentEditable);
        if (isOtherInput) return;

        e.preventDefault();
        if (vfs.pendingAuth) {
          onExecute(input);
          setInput('');
          setHistoryCursor(null);
          draftInputRef.current = '';
          setSuggestions([]);
          return;
        }
        const cmd = input.trim();
        if (cmd) {
          onExecute(cmd);
          setInput('');
          setHistoryCursor(null);
          draftInputRef.current = '';
          setSuggestions([]);
        }
        inputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [disableGlobalShortcuts, input, isFullscreen, onExecute, vfs.pendingAuth]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCurrentInput();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (vfs.pendingAuth) {
      if (e.key === 'Escape' || (e.ctrlKey && e.key.toLowerCase() === 'c')) {
        e.preventDefault();
        setInput('');
        setSuggestions([]);
        onCancelAuth?.();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitCurrentInput();
      } else if (e.key === 'Tab' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
      }
      return;
    }

    if (vimMode && (e.key === 'Escape' || (e.ctrlKey && e.key === '['))) {
      e.preventDefault();
      e.stopPropagation();
      vimPendingOpRef.current = null;
      if (effectiveVimSubmode === 'insert') {
        const pos = inputRef.current?.selectionStart ?? input.length;
        setVimSubmode('normal');
        setCaretPosition(Math.max(0, pos - 1));
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submitCurrentInput();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      onClear();
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
      e.preventDefault();
      navigateHistory('up');
    } else if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
      e.preventDefault();
      navigateHistory('down');
    } else if (e.ctrlKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      vimPendingOpRef.current = null;
      setInput('');
      setHistoryCursor(null);
      draftInputRef.current = '';
      setSuggestions([]);
    } else if (effectiveVimSubmode === 'normal' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const key = e.key;
      const pos = inputRef.current?.selectionStart ?? input.length;

      if (key === 'Tab') {
        e.preventDefault();
        return;
      }

      if (vimPendingOpRef.current === 'd') {
        vimPendingOpRef.current = null;
        e.preventDefault();
        if (key === 'd') {
          setInput('');
          setHistoryCursor(null);
          draftInputRef.current = '';
          setSuggestions([]);
        } else if (key === 'w') {
          const end = findNextWordStart(input, pos);
          const nextVal = input.slice(0, pos) + input.slice(end);
          setInput(nextVal);
          draftInputRef.current = nextVal;
          setCaretPosition(Math.min(pos, nextVal.length));
        } else if (key === '$') {
          const nextVal = input.slice(0, pos);
          setInput(nextVal);
          draftInputRef.current = nextVal;
          setCaretPosition(Math.max(0, nextVal.length - 1));
        }
        return;
      }

      if (vimPendingOpRef.current === 'c') {
        vimPendingOpRef.current = null;
        e.preventDefault();
        if (key === 'c') {
          setInput('');
          setHistoryCursor(null);
          draftInputRef.current = '';
          setVimSubmode('insert');
          setCaretPosition(0);
        } else if (key === 'w') {
          const end = findNextWordStart(input, pos);
          const nextVal = input.slice(0, pos) + input.slice(end);
          setInput(nextVal);
          draftInputRef.current = nextVal;
          setVimSubmode('insert');
          setCaretPosition(pos);
        }
        return;
      }

      if (key === 'k') {
        e.preventDefault();
        navigateHistory('up');
        return;
      }
      if (key === 'j') {
        e.preventDefault();
        navigateHistory('down');
        return;
      }
      if (key === 'h') {
        e.preventDefault();
        setCaretPosition(Math.max(0, pos - 1));
        return;
      }
      if (key === 'l') {
        e.preventDefault();
        setCaretPosition(Math.min(input.length, pos + 1));
        return;
      }
      if (key === '0') {
        e.preventDefault();
        setCaretPosition(0);
        return;
      }
      if (key === '^') {
        e.preventDefault();
        const firstNonSpace = input.search(/\S|$/);
        setCaretPosition(firstNonSpace >= 0 ? firstNonSpace : 0);
        return;
      }
      if (key === '$') {
        e.preventDefault();
        setCaretPosition(input.length);
        return;
      }
      if (key === 'w') {
        e.preventDefault();
        setCaretPosition(findNextWordStart(input, pos));
        return;
      }
      if (key === 'b') {
        e.preventDefault();
        setCaretPosition(findPrevWordStart(input, pos));
        return;
      }
      if (key === 'i') {
        e.preventDefault();
        setVimSubmode('insert');
        setCaretPosition(pos);
        return;
      }
      if (key === 'a') {
        e.preventDefault();
        setVimSubmode('insert');
        setCaretPosition(Math.min(input.length, pos + 1));
        return;
      }
      if (key === 'I') {
        e.preventDefault();
        setVimSubmode('insert');
        setCaretPosition(0);
        return;
      }
      if (key === 'A') {
        e.preventDefault();
        setVimSubmode('insert');
        setCaretPosition(input.length);
        return;
      }
      if (key === 'x') {
        e.preventDefault();
        if (pos < input.length) {
          const nextVal = input.slice(0, pos) + input.slice(pos + 1);
          setInput(nextVal);
          draftInputRef.current = nextVal;
          setCaretPosition(Math.min(pos, nextVal.length));
        }
        return;
      }
      if (key === 'X') {
        e.preventDefault();
        if (pos > 0) {
          const nextVal = input.slice(0, pos - 1) + input.slice(pos);
          setInput(nextVal);
          draftInputRef.current = nextVal;
          setCaretPosition(pos - 1);
        }
        return;
      }
      if (key === 'd') {
        e.preventDefault();
        vimPendingOpRef.current = 'd';
        return;
      }
      if (key === 'D') {
        e.preventDefault();
        const nextVal = input.slice(0, pos);
        setInput(nextVal);
        draftInputRef.current = nextVal;
        setCaretPosition(Math.max(0, nextVal.length - 1));
        return;
      }
      if (key === 'c') {
        e.preventDefault();
        vimPendingOpRef.current = 'c';
        return;
      }
      if (key === 'C') {
        e.preventDefault();
        const nextVal = input.slice(0, pos);
        setInput(nextVal);
        draftInputRef.current = nextVal;
        setVimSubmode('insert');
        setCaretPosition(nextVal.length);
        return;
      }
      if (key === 'Enter') {
        e.preventDefault();
        submitCurrentInput();
        return;
      }
      if (key.length === 1 || key === 'Backspace' || key === 'Delete') {
        e.preventDefault();
        return;
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const matches = getAutocompleteSuggestions(input, vfs);
      if (matches.length === 1) {
        const parts = input.split(/\s+/);
        parts[parts.length - 1] = matches[0];
        setInput(parts.join(' ') + ' ');
        setSuggestions([]);
      } else if (matches.length > 1) {
        setSuggestions(matches.slice(0, 10));
      }
    } else {
      if (suggestions.length > 0) setSuggestions([]);
    }
  };

  const currentDirNode = getNodeAtPath(vfs, vfs.cwd);
  const dirChildren: VfsNode[] =
    currentDirNode?.type === 'dir' && currentDirNode.children
      ? Object.values(currentDirNode.children).sort((a, b) => {
          if (a.type === 'dir' && b.type !== 'dir') return -1;
          if (a.type !== 'dir' && b.type === 'dir') return 1;
          return a.name.localeCompare(b.name);
        })
      : [];

  const promptLabel = getPromptLabel(vfs);

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-white dark:bg-slate-900'
          : 'flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors dark:border-slate-800 dark:bg-slate-900'
      }
    >
      {/* Terminal Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:px-4 sm:py-2.5 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <TerminalIcon className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
              vfs.currentUser === 'root'
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
            }`}
          >
            {vfs.currentUser === 'root' ? (
              <>
                <ShieldAlert className="h-3 w-3" />
                <span># root</span>
                <span className="hidden sm:inline">(UID 0)</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3 w-3" />
                <span>$ {vfs.currentUser}</span>
              </>
            )}
          </span>
          <span className="text-xs text-slate-400 dark:text-slate-600">·</span>
          <span className="font-mono text-xs text-slate-600 truncate max-w-[120px] sm:max-w-xs dark:text-slate-300">
            {vfs.cwd}
          </span>
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title="Durée écoulée depuis l'ouverture du terminal"
            aria-label={`Temps de session : ${formatSessionDuration(elapsedSeconds)}`}
          >
            <Clock className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>{formatSessionDuration(elapsedSeconds)}</span>
          </span>
          {vimMode && (
            <button
              type="button"
              onClick={() => {
                setVimSubmode((m) => (m === 'insert' ? 'normal' : 'insert'));
                inputRef.current?.focus();
              }}
              title="Basculer entre le mode VIM NORMAL et INSERT (raccourci clavier : Échap / i)"
              className={`hidden sm:inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                effectiveVimSubmode === 'normal'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
              }`}
            >
              <span>VIM:{effectiveVimSubmode === 'normal' ? 'NORMAL' : 'INSERT'}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {vfs.currentUser !== 'root' ? (
            <button
              type="button"
              disabled={isAuthPending}
              onClick={() => {
                onExecute('su -');
                inputRef.current?.focus();
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 sm:min-h-0 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
              title="Lancer su - pour devenir super-utilisateur (mot de passe : root)"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Root</span>
              <span className="hidden sm:inline">Passer root (su -)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isAuthPending}
              onClick={() => {
                onExecute('exit');
                inputRef.current?.focus();
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50 sm:min-h-0 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-900/50"
              title="Quitter la session super-utilisateur (exit)"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Quitter root</span>
              <span className="hidden sm:inline">Quitter root (exit)</span>
            </button>
          )}
          {onAskLia && (
            <button
              type="button"
              onClick={() => {
                const last = entries[entries.length - 1];
                if (last?.error) {
                  onAskLia(
                    `Ma commande "${last.command}" a renvoyé l'erreur : "${last.error}". Explique-moi pourquoi et comment la corriger.`,
                    { title: 'Terminal LinuxLab', prompt: last.command }
                  );
                } else if (last?.command && last.command !== '••••••••' && last.command !== '^C') {
                  onAskLia(
                    `Explique-moi en détail ce que fait la commande "${last.command}", ses options et son résultat dans le terminal.`,
                    { title: 'Terminal LinuxLab', prompt: last.command }
                  );
                } else {
                  onAskLia(
                    'Explique-moi comment utiliser su -, sudo et les privilèges super-utilisateur root sous GNU/Linux.',
                    { title: 'Terminal LinuxLab', prompt: 'Super-utilisateur root (su / sudo)' }
                  );
                }
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 sm:min-h-0 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
              title="Demander à Lia d'expliquer la dernière commande"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Expliquer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowInspector((prev) => !prev)}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-0 ${
              showInspector
                ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
            title="Afficher / masquer l'arborescence"
          >
            <FolderTree className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Arborescence</span>
          </button>
          <button
            type="button"
            onClick={handleExportHistory}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-0 ${
              historyExported
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
            title="Télécharger l'historique complet de la session courante (.txt)"
            aria-label="Exporter mon historique"
          >
            {historyExported ? (
              <Check className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Download className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="whitespace-nowrap">
              {historyExported ? 'Exporté (.txt)' : 'Exporter mon historique'}
            </span>
          </button>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            title="Effacer l'écran (clear)"
            aria-label="Effacer le terminal"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Effacer</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:min-h-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            title="Réinitialiser le système de fichiers"
            aria-label="Réinitialiser le système de fichiers"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Réinitialiser</span>
          </button>
          <button
            type="button"
            onClick={() => {
              toggleSound();
              inputRef.current?.focus();
            }}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors sm:min-h-0 ${
              soundEnabled
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                : 'border-slate-200 bg-slate-100 text-slate-400 hover:bg-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500 dark:hover:bg-slate-800'
            }`}
            title={soundEnabled ? 'Couper les effets sonores' : 'Activer les effets sonores'}
            aria-label={soundEnabled ? 'Couper les effets sonores' : 'Activer les effets sonores'}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsFullscreen((prev) => !prev);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-0 ${
              isFullscreen
                ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
            title={isFullscreen ? 'Quitter le plein écran (Échap)' : 'Passer le terminal en plein écran'}
            aria-label={isFullscreen ? 'Quitter le plein écran' : 'Passer le terminal en plein écran'}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
          </button>
          {onCloseSession && (
            <button
              type="button"
              onClick={() => {
                if (isFullscreen) setIsFullscreen(false);
                onCloseSession();
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 sm:min-h-0 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/60"
              title="Fermer le terminal et afficher le récapitulatif de session"
              aria-label="Fermer le terminal"
            >
              <Power className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Fermer</span>
            </button>
          )}
        </div>
      </div>

      {isFullscreen && activePromptBanner && (
        <div className="border-b border-slate-200 bg-sky-50/70 px-3 py-2 text-xs text-slate-800 sm:px-4 dark:border-slate-800 dark:bg-sky-950/35 dark:text-sky-100">
          <span className="font-semibold text-sky-700 dark:text-sky-400">Consigne active : </span>
          <span>{activePromptBanner}</span>
        </div>
      )}

      {/* Main Split: Terminal Viewport + Optional Live Inspector */}
      <div
        className={`grid grid-cols-1 ${showInspector ? 'lg:grid-cols-12' : ''} ${
          isFullscreen ? 'flex-1 min-h-0' : ''
        }`}
      >
        {/* Dark Terminal Viewport */}
        <div
          tabIndex={-1}
          className={`${showInspector ? 'lg:col-span-8' : ''} flex min-w-0 flex-col bg-slate-900 text-slate-100 focus:outline-none dark:bg-slate-950 ${
            isFullscreen ? 'min-h-0 flex-1' : ''
          }`}
          onClick={() => inputRef.current?.focus()}
          onKeyDown={(e) => {
            if (e.target === inputRef.current) return;
            if (e.key === 'ArrowUp' || (vimMode && effectiveVimSubmode === 'normal' && e.key === 'k')) {
              e.preventDefault();
              navigateHistory('up');
            } else if (e.key === 'ArrowDown' || (vimMode && effectiveVimSubmode === 'normal' && e.key === 'j')) {
              e.preventDefault();
              navigateHistory('down');
            }
          }}
        >
          <div
            ref={scrollRef}
            className={`terminal-scroll overflow-y-auto p-3 font-mono text-xs leading-relaxed sm:p-4 sm:text-[13px] ${
              isFullscreen ? 'flex-1 min-h-0' : compact ? 'h-[330px] sm:h-[400px]' : 'h-[360px] sm:h-[460px]'
            }`}
          >
            <div className="mb-4 border-b border-slate-800 pb-3 text-xs text-slate-400 space-y-1">
              <p>
                Simulateur GNU/Linux LinuxLab — Tapez <span className="text-sky-400">help</span> pour la liste des commandes, <span className="text-sky-400">Tab</span> pour l’autocomplétion, <span className="text-sky-400">↑/↓</span> pour l’historique et <span className="text-sky-400">Ctrl+Entrée</span> pour exécuter.
              </p>
              <p className="text-[11px] text-slate-400">
                Super-utilisateur : tapez <span className="text-rose-400 font-semibold">su -</span> (mot de passe : <span className="text-amber-300 font-semibold">root</span>) ou <span className="text-amber-300 font-semibold">sudo &lt;commande&gt;</span> (mot de passe : <span className="text-amber-300 font-semibold">etudiant</span>), puis <span className="text-sky-400">exit</span> pour quitter.
              </p>
            </div>

            {entries.map((entry) => {
              const isAuthLine =
                entry.command === '••••••••' ||
                entry.command === '^C' ||
                entry.prompt.includes('Mot de passe');
              return (
                <div key={entry.id} className="group mb-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-2 min-w-0 flex-1">
                      <span
                        className={`font-semibold ${
                          isAuthLine
                            ? 'text-amber-300'
                            : entry.prompt.endsWith('#')
                              ? 'text-rose-400'
                              : 'text-emerald-400'
                        }`}
                      >
                        {entry.prompt}
                      </span>
                      <span className="text-slate-100 break-all">{entry.command}</span>
                    </div>
                    {onAskLia && !isAuthLine && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const promptQuestion = entry.error
                            ? `J'ai tapé "${entry.command}" dans le terminal et j'ai obtenu l'erreur : "${entry.error}". Explique-moi pourquoi et comment corriger.`
                            : `Explique-moi ce que fait la commande "${entry.command}"${entry.output ? ` (qui a affiché : ${entry.output.slice(0, 180)})` : ''} avec des exemples concrets.`;
                          onAskLia(promptQuestion, {
                            title: 'Commande Terminal',
                            prompt: entry.command,
                          });
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-800/90 px-2 py-0.5 font-sans text-[11px] font-medium text-sky-300 opacity-85 transition-opacity hover:border-sky-500 hover:text-white group-hover:opacity-100"
                        title="Demander à Lia d'expliquer cette commande"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Expliquer</span>
                      </button>
                    )}
                  </div>
                  {entry.output && (
                    <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[12.5px] text-slate-200">
                      {entry.output}
                    </pre>
                  )}
                  {entry.error && (
                    <div className="mt-1 space-y-1.5">
                      <pre className="whitespace-pre-wrap break-words font-mono text-[12.5px] text-rose-400">
                        {entry.error}
                      </pre>
                      {onAskLia && !isAuthLine && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAskLia(
                              `J'ai tapé "${entry.command}" et j'ai eu l'erreur : "${entry.error}". Explique-moi pourquoi, donne la commande corrigée et un exercice corrigé similaire.`,
                              {
                                title: 'Correction erreur Terminal',
                                prompt: entry.command,
                              }
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-950/50 px-2.5 py-1 font-sans text-[11px] font-medium text-rose-200 transition-colors hover:border-sky-400/60 hover:bg-sky-950/60 hover:text-sky-200"
                        >
                          <Sparkles className="h-3 w-3 text-sky-400" />
                          <span>Corriger avec Lia</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Autocomplete suggestions */}
            {suggestions.length > 0 && !isAuthPending && (
              <div className="mb-2 flex flex-wrap gap-3 rounded bg-slate-800/80 px-3 py-1.5 text-xs text-sky-300">
                {suggestions.map((s) => (
                  <span key={s}>{s}</span>
                ))}
              </div>
            )}

            {/* Active Prompt Input or Password Challenge */}
            <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
              {vfs.pendingAuth ? (
                <>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="font-semibold text-amber-300">
                      {vfs.pendingAuth.prompt}
                    </span>
                  </div>
                  <input
                    ref={inputRef}
                    type="password"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Mot de passe puis Entrée..."
                    spellCheck={false}
                    autoComplete="off"
                    autoCapitalize="off"
                    className="min-w-[160px] flex-1 bg-transparent font-mono text-base text-amber-100 placeholder:text-slate-500 focus:outline-none sm:text-[13px]"
                  />
                  {onCancelAuth && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInput('');
                        onCancelAuth();
                      }}
                      className="shrink-0 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 font-sans text-[11px] font-medium text-slate-300 hover:border-rose-500 hover:text-rose-300"
                    >
                      Annuler
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span
                    className={`shrink-0 font-semibold ${
                      vfs.currentUser === 'root' ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {promptLabel}
                  </span>
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => {
                      if (effectiveVimSubmode === 'normal') return;
                      setInput(e.target.value);
                      if (effectiveHistoryIndex !== -1) {
                        setHistoryCursor(null);
                      }
                      draftInputRef.current = e.target.value;
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      effectiveVimSubmode === 'normal'
                        ? 'VIM NORMAL — h/l curseur · k/j hist · i insérer · dd effacer'
                        : 'Saisissez une commande...'
                    }
                    spellCheck={false}
                    autoComplete="off"
                    autoCapitalize="off"
                    className={`min-w-[170px] flex-1 bg-transparent font-mono text-base placeholder:text-slate-500 focus:outline-none sm:text-[13px] ${
                      effectiveVimSubmode === 'normal'
                        ? 'text-emerald-200 caret-emerald-400'
                        : 'text-slate-100'
                    }`}
                  />
                </>
              )}
            </form>
          </div>

          {/* Quick Command Chips & History Navigation */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/60 px-3 py-2">
            <div className="terminal-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {vimMode && !isAuthPending && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setVimSubmode((m) => (m === 'insert' ? 'normal' : 'insert'));
                    inputRef.current?.focus();
                  }}
                  title="Cliquer pour basculer entre VIM NORMAL (h/j/k/l) et INSERT"
                  className={`shrink-0 rounded border px-2 py-1 font-mono text-[10px] font-bold transition-colors sm:py-0.5 ${
                    effectiveVimSubmode === 'normal'
                      ? 'border-emerald-500/70 bg-emerald-950/80 text-emerald-300'
                      : 'border-sky-500/60 bg-sky-950/70 text-sky-300'
                  }`}
                >
                  {effectiveVimSubmode === 'normal' ? '-- NORMAL --' : '-- INSERT --'}
                </button>
              )}
              <span className="hidden shrink-0 mr-1 text-[11px] font-medium text-slate-400 sm:inline">
                Raccourcis :
              </span>
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isAuthPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    onExecute(chip);
                    inputRef.current?.focus();
                  }}
                  className="shrink-0 rounded border border-slate-700 bg-slate-800/80 px-2.5 py-1 font-mono text-[11px] text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300 disabled:opacity-40 sm:px-2 sm:py-0.5"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <span
                className={`mr-1 font-mono text-[11px] tabular-nums ${
                  effectiveHistoryIndex !== -1
                    ? 'text-sky-300 font-semibold'
                    : 'hidden text-slate-400 sm:inline'
                }`}
              >
                {effectiveHistoryIndex !== -1
                  ? `Hist. ${effectiveHistoryIndex + 1}/${vfs.history.length}`
                  : `Hist. (${vfs.history.length})`}
              </span>
              <button
                type="button"
                disabled={isAuthPending || vfs.history.length === 0 || effectiveHistoryIndex === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  navigateHistory('up');
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-700 bg-slate-800/90 text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300 disabled:opacity-35 sm:h-6 sm:w-6"
                title="Commande précédente (Flèche haut ↑)"
                aria-label="Commande précédente dans l'historique"
              >
                <ArrowUp className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              </button>
              <button
                type="button"
                disabled={isAuthPending || effectiveHistoryIndex === -1}
                onClick={(e) => {
                  e.stopPropagation();
                  navigateHistory('down');
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-700 bg-slate-800/90 text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300 disabled:opacity-35 sm:h-6 sm:w-6"
                title="Commande suivante (Flèche bas ↓)"
                aria-label="Commande suivante dans l'historique"
              >
                <ArrowDown className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Live Directory Inspector Sidebar */}
        {showInspector && (
          <aside
            className={`lg:col-span-4 flex min-w-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 ${
              isFullscreen ? 'max-h-[32dvh] lg:max-h-none min-h-0 overflow-hidden' : ''
            }`}
          >
            <div className="border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Répertoire courant
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {dirChildren.length} éléments
                </span>
              </div>
              <p className="mt-0.5 font-mono text-xs font-medium text-slate-800 truncate dark:text-slate-200">
                {vfs.cwd}
              </p>
            </div>

            <div
              className={`terminal-scroll flex-1 overflow-y-auto p-2.5 ${
                isFullscreen ? 'min-h-0 max-h-none' : 'max-h-[240px] lg:max-h-[420px]'
              }`}
            >
              {vfs.cwd !== '/' && (
                <button
                  type="button"
                  disabled={isAuthPending}
                  onClick={() => onExecute('cd ..')}
                  className="mb-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left font-mono text-xs text-slate-600 hover:bg-slate-200/60 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-3.5 w-3.5 rotate-180 text-slate-400 dark:text-slate-500" />
                  <span>.. (dossier parent)</span>
                </button>
              )}

              {dirChildren.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                  Répertoire vide
                </p>
              ) : (
                <ul className="space-y-1">
                  {dirChildren.map((node) => (
                    <li
                      key={node.name}
                      className="group flex items-center justify-between gap-2 rounded-md border border-transparent px-2 py-1.5 hover:border-slate-200 hover:bg-white dark:hover:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <button
                        type="button"
                        disabled={isAuthPending}
                        onClick={() => {
                          if (node.type === 'dir') {
                            onExecute(`cd ${node.name}`);
                          } else {
                            onExecute(`cat ${node.name}`);
                          }
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-40"
                      >
                        {node.type === 'dir' ? (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                        ) : node.type === 'symlink' ? (
                          <Link2 className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                        )}
                        <span className="truncate font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
                          {node.name}
                        </span>
                      </button>

                      <div className="shrink-0 text-right font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                        <div>{formatMode(node)}</div>
                        <div className="text-slate-400 dark:text-slate-500">
                          {node.owner} · #{node.inode}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Live Users Summary Footer */}
            <div className="border-t border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <div className="flex items-center justify-between">
                <span>Comptes actifs : {vfs.users.length}</span>
                <span>Groupes : {vfs.groups.length}</span>
                <span>Processus : {vfs.processes.length}</span>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
