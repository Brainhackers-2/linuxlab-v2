'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Sparkles,
  Play,
  Copy,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  ShieldAlert,
  Lock,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { DailyDifficulty } from '@/lib/data/dailyChallenge';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantContext {
  activeTab: string;
  currentCwd: string;
  currentUser: string;
  activeExerciseTitle?: string;
  activeExercisePrompt?: string;
  lastCommand?: string;
  lastError?: string;
  dailyDifficulty?: DailyDifficulty;
}

interface AssistantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  context: AssistantContext;
  messages: AssistantMessage[];
  loading: boolean;
  errorMsg: string | null;
  competitionLocked?: boolean;
  onSendMessage: (text: string) => void;
  onResetChat: () => void;
  onRunInTerminal: (command: string) => void;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-sky-800 dark:bg-slate-800 dark:text-sky-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function SafeMessageRenderer({
  content,
  onRunInTerminal,
}: {
  content: string;
  onRunInTerminal: (cmd: string) => void;
}) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const segments = content.split(/(```[a-zA-Z0-9_-]*\n[\s\S]*?```)/g);

  const handleCopy = (idx: number, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const lang = firstNewline >= 0 ? inner.slice(0, firstNewline).trim().toLowerCase() : '';
          const code = (firstNewline >= 0 ? inner.slice(firstNewline + 1) : inner).trim();
          const runnable =
            code.length > 0 &&
            (lang === '' || lang === 'bash' || lang === 'sh' || lang === 'shell' || lang === 'zsh');

          const cleanCmd = code
            .split('\n')
            .map((l) => l.replace(/^\$\s+/, ''))
            .filter((l) => l && !l.startsWith('#'))
            .join(' && ');

          return (
            <div
              key={idx}
              className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900 text-slate-100"
            >
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3 py-1.5 text-[11px] text-slate-400">
                <span className="font-mono uppercase">{lang || 'shell'}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(idx, code)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                  {runnable && cleanCmd && (
                    <button
                      type="button"
                      onClick={() => onRunInTerminal(cleanCmd)}
                      className="inline-flex items-center gap-1 rounded bg-sky-600 px-2 py-0.5 font-semibold text-white hover:bg-sky-500"
                    >
                      <Play className="h-3 w-3" />
                      <span>Tester</span>
                    </button>
                  )}
                </div>
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-sky-200">
                {code}
              </pre>
            </div>
          );
        }

        const lines = seg.split('\n');
        return (
          <div key={idx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;
              if (/^#{1,3}\s+/.test(trimmed)) {
                return (
                  <h4 key={lIdx} className="pt-1 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {renderInlineFormatting(trimmed.replace(/^#{1,3}\s+/, ''))}
                  </h4>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
                    <span className="flex-1">
                      {renderInlineFormatting(trimmed.replace(/^[-*]\s+/, ''))}
                    </span>
                  </div>
                );
              }
              const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
              if (numMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="shrink-0 font-mono text-xs font-bold text-sky-700 dark:text-sky-400">
                      {numMatch[1]}
                    </span>
                    <span className="flex-1">{renderInlineFormatting(numMatch[2])}</span>
                  </div>
                );
              }
              if (/^---+$/.test(trimmed)) {
                return <hr key={lIdx} className="my-2 border-slate-200 dark:border-slate-700" />;
              }
              return <p key={lIdx}>{renderInlineFormatting(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g, (_m, code: string) => {
      const trimmed = code.trim();
      if (trimmed.length <= 90 && !trimmed.includes('\n')) {
        return `. Commande : ${trimmed}. `;
      }
      return '. Voici un exemple de commande affiché dans le terminal. ';
    })
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .trim();
}

export default function AssistantPanel({
  isOpen,
  onClose,
  context,
  messages,
  loading,
  errorMsg,
  competitionLocked = false,
  onSendMessage,
  onResetChat,
  onRunInTerminal,
}: AssistantPanelProps) {
  const [input, setInput] = useState('');
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const prevLoadingRef = useRef<boolean>(false);

  const speakText = React.useCallback((rawText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = stripMarkdownForSpeech(rawText);
    if (!clean) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'fr-FR';
    utterance.rate = 1.03;
    const voices = window.speechSynthesis.getVoices();
    const frVoice = voices.find((v) => v.lang.toLowerCase().startsWith('fr'));
    if (frVoice) utterance.voice = frVoice;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const stopSpeaking = React.useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const stopListening = React.useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  }, []);

  const toggleListening = () => {
    if (loading || competitionLocked) return;
    setVoiceNotice(null);

    if (isListening) {
      stopListening();
      return;
    }

    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice(
        'La reconnaissance vocale n’est pas supportée par ce navigateur (utilisez Chrome, Edge ou Safari).'
      );
      return;
    }

    stopSpeaking();
    const rec = new SpeechRec();
    rec.lang = 'fr-FR';
    rec.continuous = false;
    rec.interimResults = true;

    let finalTranscript = '';

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const text = res[0]?.transcript || '';
        if (res.isFinal) {
          finalTranscript += (finalTranscript ? ' ' : '') + text.trim();
        } else {
          interim += text;
        }
      }
      const combined = (finalTranscript + (interim ? ' ' + interim : '')).trim();
      setInput(combined);
    };

    rec.onerror = (ev) => {
      setIsListening(false);
      if (ev.error === 'not-allowed') {
        setVoiceNotice('Accès au microphone refusé. Autorisez le micro dans votre navigateur.');
      } else if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setVoiceNotice('Erreur micro : réessayez de parler clairement.');
      }
    };

    rec.onend = () => {
      setIsListening(false);
      const toSend = finalTranscript.trim();
      if (toSend && !competitionLocked) {
        setInput('');
        setVoiceOutputEnabled(true);
        onSendMessage(toSend);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceNotice('Impossible de démarrer le microphone.');
    }
  };

  // Auto-speak new Lia reply when voiceOutputEnabled is active
  useEffect(() => {
    const justFinishedLoading = prevLoadingRef.current && !loading;
    prevLoadingRef.current = loading;
    if (!isOpen || !voiceOutputEnabled || !justFinishedLoading) return;
    const last = messages[messages.length - 1];
    if (last && last.role === 'assistant' && last.id !== 'lia-welcome') {
      if (lastSpokenMsgIdRef.current !== last.id) {
        lastSpokenMsgIdRef.current = last.id;
        speakText(last.content);
      }
    }
  }, [loading, isOpen, voiceOutputEnabled, messages, speakText]);

  // Cleanup voice when panel closes
  useEffect(() => {
    if (!isOpen) {
      stopListening();
      stopSpeaking();
    }
  }, [isOpen, stopListening, stopSpeaking]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, loading, isOpen, errorMsg]);

  useEffect(() => {
    if (isOpen) {
      const id = requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || loading || competitionLocked) return;
    setInput('');
    onSendMessage(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (!e.shiftKey || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const clean = input.trim();
      if (!clean || loading || competitionLocked) return;
      setInput('');
      onSendMessage(clean);
    }
  };

  const quickPrompts = [
    ...(context.lastError
      ? [
          `Pourquoi ma commande "${context.lastCommand}" a renvoyé l'erreur "${context.lastError}" ? Corrige-la et donne-moi un exercice corrigé similaire.`,
        ]
      : []),
    ...(context.dailyDifficulty
      ? [
          `Génère un autre défi GNU/Linux du jour de niveau ${context.dailyDifficulty} exécutable dans LinuxLab`,
        ]
      : []),
    ...(context.activeExercisePrompt
      ? [`Aide-moi pas à pas sur cet exercice : ${context.activeExercisePrompt}`]
      : []),
    'Explique-moi simplement la commande grep avec des exemples courts et un exercice corrigé',
    'Explique-moi chmod et les permissions avec un exemple d’exercice corrigé',
    'Propose-moi un exercice corrigé type examen sur find ou les utilisateurs',
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
          <div className="flex-1" onClick={onClose} />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="flex h-[100dvh] w-full sm:max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-sky-400 dark:bg-sky-500/15">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">
                    Lia — Expert GNU/Linux
                  </h2>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {competitionLocked
                      ? 'Verrouillée pendant la compétition en cours'
                      : `Contexte : ${context.currentUser}@linuxlab · ${context.currentCwd}${
                          context.dailyDifficulty ? ` · Défi ${context.dailyDifficulty}` : ''
                        }`}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeaking) {
                      stopSpeaking();
                    } else {
                      setVoiceOutputEnabled((v) => !v);
                    }
                  }}
                  className={`inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
                    voiceOutputEnabled
                      ? 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300'
                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                  }`}
                  title={
                    isSpeaking
                      ? 'Arrêter la lecture vocale'
                      : voiceOutputEnabled
                        ? 'Réponse vocale activée (cliquer pour couper)'
                        : 'Activer la réponse vocale de Lia'
                  }
                >
                  {voiceOutputEnabled ? (
                    <Volume2 className={`h-4 w-4 ${isSpeaking ? 'animate-pulse text-sky-500' : ''}`} />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">{isSpeaking ? 'Stop' : 'Voix'}</span>
                </button>
                <kbd className="hidden sm:inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  Ctrl+K
                </kbd>
                <button
                  type="button"
                  onClick={onResetChat}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  title="Nouvelle discussion"
                  aria-label="Nouvelle discussion"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="Fermer Lia"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div
              ref={listRef}
              className="terminal-scroll flex-1 space-y-3.5 overflow-y-auto bg-slate-50/70 p-3.5 sm:space-y-4 sm:p-5 dark:bg-slate-950/70"
            >
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`min-w-0 max-w-[92%] rounded-xl px-3.5 py-2.5 sm:max-w-[90%] sm:px-4 sm:py-3 ${
                      m.role === 'user'
                        ? 'bg-sky-600 text-sm text-white'
                        : 'border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {m.role === 'user' ? (
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                    ) : (
                      <SafeMessageRenderer
                        content={m.content}
                        onRunInTerminal={onRunInTerminal}
                      />
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-600 dark:text-sky-400" />
                    <span>Lia analyse votre question...</span>
                  </div>
                </div>
              )}

              {voiceNotice && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  <span>{voiceNotice}</span>
                  <button
                    type="button"
                    onClick={() => setVoiceNotice(null)}
                    className="text-amber-700 hover:underline dark:text-amber-300"
                  >
                    OK
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span className="min-w-0 break-words">{errorMsg}</span>
                </div>
              )}
            </div>

            {competitionLocked && (
              <div className="flex items-start gap-2.5 border-t border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>
                  <strong>Anti-triche Compétition :</strong> l’assistant IA Lia est bloqué pendant les compétitions. Toute tentative d’utilisation pendant une manche est signalée comme triche.
                </span>
              </div>
            )}

            {/* Quick Prompts */}
            <div className="border-t border-slate-100 bg-white px-3.5 py-2 sm:px-4 sm:py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="terminal-scroll flex gap-1.5 overflow-x-auto pb-1">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    disabled={loading || competitionLocked}
                    onClick={() => onSendMessage(qp)}
                    className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 disabled:cursor-not-allowed disabled:opacity-50 sm:py-1 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                  >
                    {qp.length > 44 ? qp.slice(0, 44) + '…' : qp}
                  </button>
                ))}
              </div>
            </div>

            {/* Input Form */}
            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 pb-safe sm:p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                disabled={competitionLocked}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  competitionLocked
                    ? 'IA Lia bloquée pendant la compétition...'
                    : "Posez une question sur n'importe quelle commande Linux..."
                }
                className="min-w-0 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:px-3.5 sm:py-2.5 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
              <button
                type="button"
                disabled={loading || competitionLocked}
                onClick={toggleListening}
                title={isListening ? 'Arrêter la dictée vocale' : 'Parler à Lia au micro'}
                aria-label={isListening ? 'Arrêter la dictée vocale' : 'Parler à Lia au micro'}
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:w-10 ${
                  isListening
                    ? 'animate-pulse border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                type="submit"
                disabled={loading || competitionLocked || !input.trim()}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:h-10 sm:w-10 dark:disabled:bg-slate-700"
                aria-label="Envoyer"
              >
                {competitionLocked ? <Lock className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              </button>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
