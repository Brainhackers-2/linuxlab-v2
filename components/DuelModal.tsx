'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Swords,
  Bot,
  Users,
  Monitor,
  Play,
  RotateCcw,
  Copy,
  Check,
  Trophy,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Loader2,
  Timer,
  Crown,
  Link2,
  HelpCircle,
  Terminal as TerminalIcon,
  History,
  Trash2,
  Medal,
  Send,
  Award,
  Lightbulb,
  ShieldAlert,
  Lock,
  Plus,
  Calendar,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  DuelCommandItem,
  CompetitionQuestion,
  CompetitionTheme,
  TerminalCompetitionTask,
  TerminalCompetitionCheckType,
  pickDuelCommands,
  pickCompetitionQuestions,
  pickTerminalChallenges,
  validateTerminalTask,
  isExactTerminalSolution,
  getTerminalStrictValidationState,
  buildCustomTerminalTask,
  normalizeDuelInput,
} from '@/lib/data/duelChallenges';
import { DuelTimer, formatDuelTimerMs } from '@/components/DuelTimer';
import {
  createInitialVfs,
  executeCommandLine,
  type VfsState,
} from '@/lib/linux/vfs';
import type { DuelRoom, DuelFormat } from '@/app/api/duel/route';
import type {
  GlobalLeaderboardEntry,
  LeaderboardPeriod,
} from '@/app/api/duel/leaderboard/route';
import {
  getSupabaseAccessToken,
  getSupabaseClient,
  submitSupabaseLeaderboardScore,
  fetchSupabaseLeaderboard,
} from '@/lib/supabase';

async function duelFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await getSupabaseAccessToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(url, { ...init, headers });
}
import { useAuth } from '@/components/AuthProvider';
import {
  useCompetitionHistory,
  recordCompetitionHistory,
  type CompetitionHistoryEntry,
  type CompetitionParticipantRecord,
} from '@/lib/competitionHistory';

interface DuelModalProps {
  isOpen: boolean;
  initialRoomCode?: string | null;
  onClose: () => void;
  onCommandSuccess: () => void;
  onAskLia: (question: string, meta?: { title: string; prompt: string }) => void;
  onCompetitionActiveChange?: (active: boolean) => void;
  cheatSignal?: number;
}

type DuelMode = 'online' | 'ai' | 'local' | 'leaderboard' | 'history';
type AiDifficulty = 'apprenti' | 'confirme' | 'sysadmin';

interface DuelTerminalLogItem {
  id: string;
  kind: 'cmd' | 'hint' | 'ok' | 'err';
  prompt?: string;
  command?: string;
  output?: string;
  error?: string;
}

interface TerminalVerificationSummary {
  lsOutput: string;
  lsCommand: string;
  rows: Array<{
    task: TerminalCompetitionTask;
    passed: boolean;
  }>;
  allPassed: boolean;
}

const AI_SPEED_CONFIG: Record<
  AiDifficulty,
  {
    label: string;
    desc: string;
    msPerChar: number;
    pauseMs: number;
    quizMsPerQuestion: number;
  }
> = {
  apprenti: {
    label: 'Bot Apprenti',
    desc: '~6s par question/cmd',
    msPerChar: 195,
    pauseMs: 900,
    quizMsPerQuestion: 6500,
  },
  confirme: {
    label: 'Bot Confirmé',
    desc: '~4s par question/cmd',
    msPerChar: 110,
    pauseMs: 550,
    quizMsPerQuestion: 4200,
  },
  sysadmin: {
    label: 'Bot SysAdmin',
    desc: '~2,5s par question/cmd',
    msPerChar: 62,
    pauseMs: 320,
    quizMsPerQuestion: 2500,
  },
};

const THEME_OPTIONS: Array<{ id: CompetitionTheme; label: string; desc: string }> = [
  {
    id: 'toutes',
    label: 'Mix complet',
    desc: 'Rôle des commandes + création fichiers/dossiers',
  },
  {
    id: 'roles_commandes',
    label: 'Rôle des commandes',
    desc: '« Ces commandes permettent de faire quoi ? »',
  },
  {
    id: 'fichiers_dossiers',
    label: 'Fichiers & Dossiers',
    desc: '« Comment créer un fichier ou un dossier ? »',
  },
];

const TIMER_OPTIONS: Array<{ sec: number; label: string }> = [
  { sec: 60, label: '60s' },
  { sec: 90, label: '90s' },
  { sec: 120, label: '2 min' },
  { sec: 0, label: 'Illimité' },
];

const QUESTION_COUNT_OPTIONS = [5, 6, 8, 10] as const;

function formatRaceTime(ms: number): string {
  const safe = Math.max(0, ms);
  return `${(safe / 1000).toFixed(2)}s`;
}

function formatCountdownMMSS(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function computeAiTypingState(
  commands: DuelCommandItem[],
  elapsedMs: number,
  difficulty: AiDifficulty
) {
  const cfg = AI_SPEED_CONFIG[difficulty];
  let cursor = 0;
  let completedCount = 0;
  let currentTyped = '';

  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i].command;
    const jitter = ((cmd.length * 19 + i * 47) % 180) - 90;
    const typingDuration = cmd.length * cfg.msPerChar + jitter;
    const cmdStart = cursor;
    const cmdFinish = cmdStart + typingDuration + cfg.pauseMs;

    if (elapsedMs >= cmdFinish) {
      completedCount += 1;
      cursor = cmdFinish;
    } else {
      if (elapsedMs >= cmdStart) {
        const ratio = Math.min(1, Math.max(0, (elapsedMs - cmdStart) / typingDuration));
        currentTyped = cmd.slice(0, Math.floor(ratio * cmd.length));
      }
      return {
        completedCount,
        currentTyped,
        finished: false,
        totalMs: null as number | null,
      };
    }
  }

  return {
    completedCount: commands.length,
    currentTyped: '',
    finished: true,
    totalMs: cursor,
  };
}

function computeAiQuizState(
  questions: CompetitionQuestion[],
  elapsedMs: number,
  difficulty: AiDifficulty
) {
  const cfg = AI_SPEED_CONFIG[difficulty];
  let cursor = 0;
  let completedCount = 0;

  for (let i = 0; i < questions.length; i++) {
    const jitter = ((questions[i].id.length * 131 + i * 277) % 900) - 400;
    const stepDuration = Math.max(1400, cfg.quizMsPerQuestion + jitter);
    cursor += stepDuration;
    if (elapsedMs >= cursor) {
      completedCount += 1;
    } else {
      return {
        completedCount,
        currentTyped: '',
        finished: false,
        totalMs: null as number | null,
      };
    }
  }

  return {
    completedCount: questions.length,
    currentTyped: '',
    finished: true,
    totalMs: cursor,
  };
}

function computeAiTerminalState(
  tasks: TerminalCompetitionTask[],
  elapsedMs: number,
  difficulty: AiDifficulty
) {
  const cfg = AI_SPEED_CONFIG[difficulty];
  const basePerTask =
    difficulty === 'apprenti' ? 12000 : difficulty === 'confirme' ? 8200 : 5200;
  let cursor = 0;
  let completedCount = 0;

  for (let i = 0; i < tasks.length; i++) {
    const jitter = ((tasks[i].id.length * 149 + i * 313) % 1200) - 500;
    const stepDuration = Math.max(2500, basePerTask + cfg.pauseMs + jitter);
    cursor += stepDuration;
    if (elapsedMs >= cursor) {
      completedCount += 1;
    } else {
      return {
        completedCount,
        currentTyped: '',
        finished: false,
        totalMs: null as number | null,
      };
    }
  }

  return {
    completedCount: tasks.length,
    currentTyped: '',
    finished: true,
    totalMs: cursor,
  };
}

function makeClientPlayerId(): string {
  return `p-${Math.random().toString(36).slice(2, 10)}`;
}

function buildDuelInviteUrl(code: string): string {
  if (typeof window === 'undefined') return `?duel=${code}`;
  const url = new URL(window.location.href);
  url.searchParams.set('duel', code);
  return url.toString();
}

function formatHistoryDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function sortOnlineRoomPlayers(room: DuelRoom) {
  return [...room.players].sort((a, b) => {
    if (a.finished && !b.finished) return -1;
    if (!a.finished && b.finished) return 1;
    if (a.finished && b.finished) {
      return (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity);
    }
    if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
    if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
    return a.updatedAt - b.updatedAt;
  });
}

export default function DuelModal({
  isOpen,
  initialRoomCode,
  onClose,
  onCommandSuccess,
  onAskLia,
  onCompetitionActiveChange,
  cheatSignal = 0,
}: DuelModalProps) {
  const [mode, setMode] = useState<DuelMode>('online');
  const [format, setFormat] = useState<DuelFormat>('quiz');
  const [theme, setTheme] = useState<CompetitionTheme>('toutes');
  const [questionCount, setQuestionCount] = useState<number>(6);
  const [terminalTaskCount, setTerminalTaskCount] = useState<number>(4);
  const [timeLimitSec, setTimeLimitSec] = useState<number>(90);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('confirme');

  // Shared race state
  const [seed, setSeed] = useState<number>(4219);
  const [phase, setPhase] = useState<
    'lobby' | 'countdown' | 'racing' | 'handoff' | 'finished'
  >('lobby');
  const [startAtMs, setStartAtMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(0);
  const [typed, setTyped] = useState<string>('');
  const [completedCount, setCompletedCount] = useState<number>(0);
  const [mistakes, setMistakes] = useState<number>(0);
  const [errorHint, setErrorHint] = useState<string | null>(null);
  const [playerFinishMs, setPlayerFinishMs] = useState<number | null>(null);
  const [penaltyLocked, setPenaltyLocked] = useState<boolean>(false);
  const [timedOutLocally, setTimedOutLocally] = useState<boolean>(false);
  const [cheated, setCheated] = useState<boolean>(false);

  // Terminal & Indices competition state
  const [customTasks, setCustomTasks] = useState<TerminalCompetitionTask[]>([]);
  const [showCustomBuilder, setShowCustomBuilder] = useState<boolean>(false);
  const [customQuestionInput, setCustomQuestionInput] = useState<string>('');
  const [customHintInput, setCustomHintInput] = useState<string>('');
  const [customExpectedCmdInput, setCustomExpectedCmdInput] = useState<string>('');
  const [customCheckType, setCustomCheckType] =
    useState<TerminalCompetitionCheckType>('dir_exists');
  const [customTargetInput, setCustomTargetInput] = useState<string>('');
  const [customTextInput, setCustomTextInput] = useState<string>('');

  const [duelVfs, setDuelVfs] = useState<VfsState>(() => createInitialVfs());
  const [terminalInput, setTerminalInput] = useState<string>('');
  const [terminalLog, setTerminalLog] = useState<DuelTerminalLogItem[]>([]);
  const [terminalCmdHistory, setTerminalCmdHistory] = useState<string[]>([]);
  const [cmdHistoryCursor, setCmdHistoryCursor] = useState<number>(-1);
  const [revealedHintIds, setRevealedHintIds] = useState<Record<string, boolean>>({});
  const [terminalVerification, setTerminalVerification] =
    useState<TerminalVerificationSummary | null>(null);

  // Local 2-player state
  const [p1Name, setP1Name] = useState<string>('Joueur 1');
  const [p2Name, setP2Name] = useState<string>('Joueur 2');
  const [localTurn, setLocalTurn] = useState<1 | 2>(1);
  const [p1Result, setP1Result] = useState<{
    completedCount: number;
    elapsedMs: number;
    mistakes: number;
    verified?: boolean;
    cheated?: boolean;
  } | null>(null);
  const [p2Result, setP2Result] = useState<{
    completedCount: number;
    elapsedMs: number;
    mistakes: number;
    verified?: boolean;
    cheated?: boolean;
  } | null>(null);

  // Online room state
  const [playerId] = useState<string>(makeClientPlayerId);
  const [onlineName, setOnlineName] = useState<string>('Etudiant');
  const [joinCodeInput, setJoinCodeInput] = useState<string>(
    () => initialRoomCode?.trim().toUpperCase() || ''
  );
  const [onlineRoom, setOnlineRoom] = useState<DuelRoom | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineBusy, setOnlineBusy] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [openRooms, setOpenRooms] = useState<DuelRoom[]>([]);
  const [openRoomsLoading, setOpenRoomsLoading] = useState<boolean>(false);

  // Global Meilleurs temps leaderboard state
  const { user: authUser } = useAuth();
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<LeaderboardPeriod>('week');
  const [leaderboardEntries, setLeaderboardEntries] = useState<GlobalLeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  const { history, clearHistory } = useCompetitionHistory();

  const inputRef = useRef<HTMLInputElement>(null);
  const terminalInputRef = useRef<HTMLInputElement>(null);
  const terminalOutputRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const timeoutSentRef = useRef<boolean>(false);
  const penaltyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordedMatchIdsRef = useRef<Set<string>>(new Set());
  const submittedLeaderboardIdsRef = useRef<Set<string>>(new Set());
  const prevCheatSignalRef = useRef<number>(cheatSignal);

  useEffect(() => {
    return () => {
      if (penaltyTimerRef.current) {
        clearTimeout(penaltyTimerRef.current);
      }
    };
  }, []);

  const isRaceActive = isOpen && (phase === 'countdown' || phase === 'racing');

  useEffect(() => {
    onCompetitionActiveChange?.(isRaceActive);
    return () => {
      onCompetitionActiveChange?.(false);
    };
  }, [isRaceActive, onCompetitionActiveChange]);

  const activeFormat = mode === 'online' && onlineRoom ? onlineRoom.format : format;
  const activeTheme = mode === 'online' && onlineRoom ? onlineRoom.theme : theme;
  const activeCustomTasks =
    mode === 'online' && onlineRoom ? onlineRoom.customTasks : customTasks;
  const activeCount =
    mode === 'online' && onlineRoom
      ? onlineRoom.questionCount
      : activeFormat === 'typing'
        ? 5
        : activeFormat === 'terminal'
          ? customTasks.length > 0
            ? customTasks.length
            : terminalTaskCount
          : questionCount;
  const activeTimeLimitSec =
    mode === 'online' && onlineRoom ? onlineRoom.timeLimitSec : timeLimitSec;

  const commands = useMemo(() => pickDuelCommands(seed, 5), [seed]);
  const questions = useMemo(
    () => pickCompetitionQuestions(seed, activeCount, activeTheme),
    [seed, activeCount, activeTheme]
  );
  const terminalTasks = useMemo(
    () => pickTerminalChallenges(seed, activeCount, activeCustomTasks),
    [seed, activeCount, activeCustomTasks]
  );

  const evaluateTerminalVerification = useCallback(
    (vfsState: VfsState, cmdHist: string[]): TerminalVerificationSummary => {
      const inspectCmd = terminalTasks[0]?.inspectCommand || 'ls -la ~';
      const lsRes = executeCommandLine(inspectCmd, vfsState);
      const rows = terminalTasks.map((task) => ({
        task,
        passed:
          validateTerminalTask(task, vfsState, cmdHist) &&
          cmdHist.some((cmd) => isExactTerminalSolution(cmd, task)),
      }));
      return {
        lsCommand: inspectCmd,
        lsOutput: lsRes.output || lsRes.error || '(répertoire vide)',
        rows,
        allPassed: rows.length > 0 && rows.every((r) => r.passed),
      };
    },
    [terminalTasks]
  );

  const submitToGlobalLeaderboard = useCallback(
    async (params: {
      matchId: string;
      playerName: string;
      score: number;
      total: number;
      elapsedMs: number;
      mistakes: number;
      format: DuelFormat;
      mode: 'online' | 'ai' | 'local';
      cheated: boolean;
      verified: boolean;
    }) => {
      if (params.cheated || !params.verified || params.score <= 0) return;
      if (submittedLeaderboardIdsRef.current.has(params.matchId)) return;
      submittedLeaderboardIdsRef.current.add(params.matchId);
      try {
        await submitSupabaseLeaderboardScore({
          matchId: params.matchId,
          playerName: params.playerName,
          score: params.score,
          total: params.total,
          elapsedMs: params.elapsedMs,
          mistakes: params.mistakes,
          format: params.format,
          mode: params.mode,
          verified: params.verified,
        });
      } catch {
        // ignore network errors
      }
    },
    []
  );

  useEffect(() => {
    if (!isOpen || mode !== 'leaderboard') return;
    let cancelled = false;
    const load = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLeaderboardLoading(true);
      setLeaderboardError(null);
      try {
        const [apiRes, cloudRows] = await Promise.all([
          fetch(`/api/duel/leaderboard?period=${leaderboardPeriod}`)
            .then(async (res) => {
              const data = (await res.json()) as {
                entries?: GlobalLeaderboardEntry[];
                error?: string;
              };
              return { ok: res.ok, data };
            })
            .catch(() => ({
              ok: false,
              data: {
                entries: [] as GlobalLeaderboardEntry[],
                error: undefined as string | undefined,
              },
            })),
          authUser
            ? fetchSupabaseLeaderboard(leaderboardPeriod).catch(() => [] as GlobalLeaderboardEntry[])
            : Promise.resolve([] as GlobalLeaderboardEntry[]),
        ]);
        if (cancelled) return;
        const apiEntries = apiRes.ok && apiRes.data.entries ? apiRes.data.entries : [];
        const mergedMap = new Map<string, GlobalLeaderboardEntry>();
        for (const item of [...cloudRows, ...apiEntries]) {
          if (!mergedMap.has(item.id)) {
            mergedMap.set(item.id, item);
          }
        }
        const mergedSorted = Array.from(mergedMap.values())
          .sort((a, b) => {
            const ratioA = a.total > 0 ? a.score / a.total : 0;
            const ratioB = b.total > 0 ? b.score / b.total : 0;
            if (ratioB !== ratioA) return ratioB - ratioA;
            if (b.score !== a.score) return b.score - a.score;
            if (a.elapsedMs !== b.elapsedMs) return a.elapsedMs - b.elapsedMs;
            if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
            return b.achievedAt - a.achievedAt;
          })
          .slice(0, 15);
        if (mergedSorted.length === 0 && !apiRes.ok) {
          setLeaderboardError(apiRes.data.error || 'Impossible de charger le classement.');
        } else {
          setLeaderboardEntries(mergedSorted);
        }
      } catch {
        if (!cancelled) {
          setLeaderboardError('Erreur réseau lors du chargement du classement.');
        }
      } finally {
        if (!cancelled) {
          setLeaderboardLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, leaderboardPeriod, authUser]);

  useEffect(() => {
    if (terminalOutputRef.current) {
      terminalOutputRef.current.scrollTop = terminalOutputRef.current.scrollHeight;
    }
  }, [terminalLog.length]);

  const persistFinishedMatch = useCallback((entry: CompetitionHistoryEntry) => {
    if (recordedMatchIdsRef.current.has(entry.id)) return;
    recordedMatchIdsRef.current.add(entry.id);
    recordCompetitionHistory(entry);
  }, []);

  const recordOnlineFinishedRoom = useCallback(
    (room: DuelRoom) => {
      if (room.status !== 'finished') return;
      const sorted = sortOnlineRoomPlayers(room);
      const participants: CompetitionParticipantRecord[] = sorted.map((p, idx) => {
        const isWinner = room.winnerPlayerId
          ? p.playerId === room.winnerPlayerId
          : idx === 0 && p.completedCount > 0 && !p.cheated;
        return {
          name: p.name,
          rank: idx + 1,
          score: p.completedCount,
          total: room.questionCount,
          mistakes: p.mistakes,
          elapsedMs: p.elapsedMs,
          isWinner,
          isSelf: p.playerId === playerId,
          cheated: p.cheated,
          verified: p.verified,
        };
      });
      const winner = participants.find((p) => p.isWinner);
      const matchId = `online-${room.code}-${room.seed}-${room.startAtMs ?? room.createdAt}`;
      persistFinishedMatch({
        id: matchId,
        finishedAt: Date.now(),
        mode: 'online',
        format: room.format,
        roomCode: room.code,
        winnerName: winner ? winner.name : 'Aucun vainqueur',
        questionCount: room.questionCount,
        timeLimitSec: room.timeLimitSec,
        participants,
      });

      const selfParticipant = participants.find((p) => p.isSelf);
      if (
        selfParticipant &&
        selfParticipant.elapsedMs !== null &&
        !selfParticipant.cheated &&
        selfParticipant.verified !== false
      ) {
        void submitToGlobalLeaderboard({
          matchId,
          playerName: selfParticipant.name,
          score: selfParticipant.score,
          total: selfParticipant.total,
          elapsedMs: selfParticipant.elapsedMs,
          mistakes: selfParticipant.mistakes,
          format: room.format,
          mode: 'online',
          cheated: false,
          verified: true,
        });
      }
    },
    [playerId, persistFinishedMatch, submitToGlobalLeaderboard]
  );

  const recordAiFinishedMatch = useCallback(
    (
      playerScore: number,
      playerElapsedMs: number,
      playerMistakes: number,
      timedOut: boolean,
      options?: { cheated?: boolean; verified?: boolean }
    ) => {
      const total =
        activeFormat === 'typing'
          ? 5
          : activeFormat === 'terminal'
            ? terminalTasks.length
            : questions.length;
      const aiProgress =
        activeFormat === 'quiz'
          ? computeAiQuizState(questions, playerElapsedMs, aiDifficulty)
          : activeFormat === 'terminal'
            ? computeAiTerminalState(terminalTasks, playerElapsedMs, aiDifficulty)
            : computeAiTypingState(commands, playerElapsedMs, aiDifficulty);

      const playerCheated = Boolean(options?.cheated);
      const playerVerified = options?.verified ?? true;
      const effectivePlayerScore = playerCheated ? 0 : playerScore;
      const playerFinishedAll = !playerCheated && playerVerified && effectivePlayerScore >= total;
      const aiFinishedAll = aiProgress.finished && aiProgress.totalMs !== null;

      const rawParticipants = [
        {
          name: onlineName.trim() || 'Vous',
          score: effectivePlayerScore,
          total,
          mistakes: playerMistakes,
          elapsedMs:
            playerCheated
              ? null
              : playerFinishedAll || timedOut
                ? playerElapsedMs
                : null,
          isSelf: true,
          cheated: playerCheated,
          verified: playerVerified,
        },
        {
          name: AI_SPEED_CONFIG[aiDifficulty].label,
          score: aiProgress.completedCount,
          total,
          mistakes: 0,
          elapsedMs: aiFinishedAll ? aiProgress.totalMs : timedOut ? playerElapsedMs : null,
          isSelf: false,
          verified: true,
        },
      ].sort((a, b) => {
        if (Boolean(a.cheated) !== Boolean(b.cheated)) return a.cheated ? 1 : -1;
        if (b.score !== a.score) return b.score - a.score;
        return (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity);
      });

      const participants: CompetitionParticipantRecord[] = rawParticipants.map((p, idx) => ({
        ...p,
        rank: idx + 1,
        isWinner: idx === 0 && !p.cheated && p.verified !== false && p.score > 0,
      }));
      const winner = participants.find((p) => p.isWinner);
      const matchId = `ai-${seed}-${startAtMs}`;

      persistFinishedMatch({
        id: matchId,
        finishedAt: Date.now(),
        mode: 'ai',
        format: activeFormat,
        winnerName: winner ? winner.name : 'Aucun vainqueur',
        questionCount: total,
        timeLimitSec: activeTimeLimitSec,
        participants,
      });

      if (!playerCheated && playerVerified && effectivePlayerScore > 0) {
        void submitToGlobalLeaderboard({
          matchId,
          playerName: onlineName.trim() || 'Etudiant',
          score: effectivePlayerScore,
          total,
          elapsedMs: playerElapsedMs,
          mistakes: playerMistakes,
          format: activeFormat,
          mode: 'ai',
          cheated: false,
          verified: true,
        });
      }
    },
    [
      activeFormat,
      questions,
      terminalTasks,
      commands,
      aiDifficulty,
      onlineName,
      seed,
      startAtMs,
      activeTimeLimitSec,
      persistFinishedMatch,
      submitToGlobalLeaderboard,
    ]
  );

  const recordLocalFinishedMatch = useCallback(
    (
      p1: {
        completedCount: number;
        elapsedMs: number;
        mistakes: number;
        verified?: boolean;
        cheated?: boolean;
      },
      p2: {
        completedCount: number;
        elapsedMs: number;
        mistakes: number;
        verified?: boolean;
        cheated?: boolean;
      }
    ) => {
      const total =
        activeFormat === 'typing'
          ? 5
          : activeFormat === 'terminal'
            ? terminalTasks.length
            : questions.length;
      const rawParticipants = [
        {
          name: p1Name.trim() || 'Joueur 1',
          score: p1.cheated ? 0 : p1.completedCount,
          total,
          mistakes: p1.mistakes,
          elapsedMs: p1.cheated ? null : p1.elapsedMs,
          isSelf: true,
          cheated: p1.cheated,
          verified: p1.verified,
        },
        {
          name: p2Name.trim() || 'Joueur 2',
          score: p2.cheated ? 0 : p2.completedCount,
          total,
          mistakes: p2.mistakes,
          elapsedMs: p2.cheated ? null : p2.elapsedMs,
          isSelf: false,
          cheated: p2.cheated,
          verified: p2.verified,
        },
      ].sort((a, b) => {
        if (Boolean(a.cheated) !== Boolean(b.cheated)) return a.cheated ? 1 : -1;
        if (b.score !== a.score) return b.score - a.score;
        if ((a.elapsedMs ?? Infinity) !== (b.elapsedMs ?? Infinity)) {
          return (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity);
        }
        return a.mistakes - b.mistakes;
      });

      const participants: CompetitionParticipantRecord[] = rawParticipants.map((p, idx) => ({
        ...p,
        rank: idx + 1,
        isWinner: idx === 0 && !p.cheated && p.verified !== false && p.score > 0,
      }));
      const winner = participants.find((p) => p.isWinner);
      const matchId = `local-${seed}-${startAtMs}`;

      persistFinishedMatch({
        id: matchId,
        finishedAt: Date.now(),
        mode: 'local',
        format: activeFormat,
        winnerName: winner ? winner.name : 'Aucun vainqueur',
        questionCount: total,
        timeLimitSec: activeTimeLimitSec,
        participants,
      });

      if (winner && winner.elapsedMs !== null && !winner.cheated && winner.verified !== false) {
        void submitToGlobalLeaderboard({
          matchId,
          playerName: winner.name,
          score: winner.score,
          total,
          elapsedMs: winner.elapsedMs,
          mistakes: winner.mistakes,
          format: activeFormat,
          mode: 'local',
          cheated: false,
          verified: true,
        });
      }
    },
    [
      activeFormat,
      questions.length,
      terminalTasks.length,
      p1Name,
      p2Name,
      seed,
      startAtMs,
      activeTimeLimitSec,
      persistFinishedMatch,
      submitToGlobalLeaderboard,
    ]
  );

  const applySyncedRoom = useCallback(
    (room: DuelRoom, serverNowMs?: number) => {
      setOnlineRoom(room);
      setSeed(room.seed);
      const offset =
        typeof serverNowMs === 'number' ? serverNowMs - Date.now() : clockOffsetMs;
      if (typeof serverNowMs === 'number') {
        setClockOffsetMs(offset);
      }
      const syncedNow = Date.now() + offset;

      if (room.status === 'waiting') {
        timeoutSentRef.current = false;
        setPhase('lobby');
      } else if (room.status === 'racing' && room.startAtMs) {
        setStartAtMs(room.startAtMs);
        setNowMs(syncedNow);
        setPhase((prev) => {
          if (prev === 'lobby' || prev === 'finished') {
            timeoutSentRef.current = false;
            setTyped('');
            setCompletedCount(0);
            setMistakes(0);
            setErrorHint(null);
            setPlayerFinishMs(null);
            setPenaltyLocked(false);
            setTimedOutLocally(false);
            setCheated(false);
            setDuelVfs(createInitialVfs());
            setTerminalInput('');
            setTerminalLog([]);
            setTerminalCmdHistory([]);
            setCmdHistoryCursor(-1);
            setRevealedHintIds({});
            setTerminalVerification(null);
            return syncedNow >= room.startAtMs! ? 'racing' : 'countdown';
          }
          return prev;
        });
      } else if (room.status === 'finished') {
        setPhase('finished');
        recordOnlineFinishedRoom(room);
      }
    },
    [clockOffsetMs, recordOnlineFinishedRoom]
  );

  // Live clock loop during countdown & active competition + timer expiry check
  useEffect(() => {
    if (!isOpen) return;
    if (phase !== 'countdown' && phase !== 'racing') return;

    const id = setInterval(() => {
      const current = Date.now() + (mode === 'online' ? clockOffsetMs : 0);
      setNowMs(current);

      if (phase === 'countdown' && current >= startAtMs) {
        setPhase('racing');
        if (activeFormat === 'typing') {
          requestAnimationFrame(() => inputRef.current?.focus());
        } else if (activeFormat === 'terminal') {
          requestAnimationFrame(() => terminalInputRef.current?.focus());
        }
        return;
      }

      if (
        phase === 'racing' &&
        activeTimeLimitSec > 0 &&
        startAtMs > 0 &&
        current >= startAtMs + activeTimeLimitSec * 1000
      ) {
        const totalLimitMs = activeTimeLimitSec * 1000;
        const termVerify =
          activeFormat === 'terminal'
            ? evaluateTerminalVerification(duelVfs, terminalCmdHistory)
            : null;
        if (termVerify) {
          setTerminalVerification(termVerify);
        }
        const verifiedFlag = termVerify ? termVerify.allPassed : true;

        if (mode === 'online' && onlineRoom?.code && !timeoutSentRef.current) {
          timeoutSentRef.current = true;
          void duelFetch('/api/duel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'timeout',
              code: onlineRoom.code,
            }),
          })
            .then((r) => r.json())
            .then((data: { room?: DuelRoom; serverNowMs?: number }) => {
              if (data.room) {
                applySyncedRoom(data.room, data.serverNowMs);
                channelRef.current?.postMessage({
                  room: data.room,
                  serverNowMs: data.serverNowMs,
                });
              }
            })
            .catch(() => undefined);
        } else if (mode === 'ai') {
          setTimedOutLocally(true);
          setPlayerFinishMs((prev) => prev ?? totalLimitMs);
          setPhase('finished');
          recordAiFinishedMatch(completedCount, totalLimitMs, mistakes, true, {
            cheated,
            verified: verifiedFlag,
          });
        } else if (mode === 'local') {
          setTimedOutLocally(true);
          setPlayerFinishMs((prev) => prev ?? totalLimitMs);
          if (localTurn === 1) {
            setP1Result({
              completedCount,
              elapsedMs: totalLimitMs,
              mistakes,
              verified: verifiedFlag,
              cheated,
            });
            setPhase('handoff');
          } else {
            const nextP2 = {
              completedCount,
              elapsedMs: totalLimitMs,
              mistakes,
              verified: verifiedFlag,
              cheated,
            };
            setP2Result(nextP2);
            setPhase('finished');
            if (p1Result) {
              recordLocalFinishedMatch(p1Result, nextP2);
            }
          }
        }
      }
    }, 60);

    return () => clearInterval(id);
  }, [
    isOpen,
    phase,
    startAtMs,
    mode,
    clockOffsetMs,
    activeFormat,
    activeTimeLimitSec,
    onlineRoom?.code,
    applySyncedRoom,
    localTurn,
    completedCount,
    mistakes,
    cheated,
    duelVfs,
    terminalCmdHistory,
    evaluateTerminalVerification,
    p1Result,
    recordAiFinishedMatch,
    recordLocalFinishedMatch,
  ]);

  // Poll /api/duel & subscribe to BroadcastChannel while in an online room
  useEffect(() => {
    if (!isOpen || mode !== 'online' || !onlineRoom?.code) return;
    const roomCode = onlineRoom.code;

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`linuxlab-duel-${roomCode}`);
      channelRef.current = bc;
      bc.onmessage = (ev) => {
        const payload = ev.data as { room?: DuelRoom; serverNowMs?: number } | null;
        if (payload?.room) {
          applySyncedRoom(payload.room, payload.serverNowMs);
        }
      };
    }

    const pollId = setInterval(async () => {
      try {
        const res = await duelFetch(`/api/duel?code=${encodeURIComponent(roomCode)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { room?: DuelRoom; serverNowMs?: number };
        if (data.room) {
          applySyncedRoom(data.room, data.serverNowMs);
        }
      } catch {
        // ignore transient errors
      }
    }, 5000);

    // Supabase Realtime subscription on duel_rooms for instant updates
    const supabase = getSupabaseClient();
    const rtChannel = supabase
      .channel(`duel-room-${roomCode}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'duel_rooms',
          filter: `code=eq.${roomCode}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row || typeof row.code !== 'string') return;
          const syncedRoom: DuelRoom = {
            code: String(row.code),
            seed: Number(row.seed || 1),
            format: (row.format as DuelFormat) || 'quiz',
            theme: (row.theme as DuelRoom['theme']) || 'toutes',
            questionCount: Number(row.question_count || 6),
            timeLimitSec: Number(row.time_limit_sec ?? 90),
            hostPlayerId: String(row.host_player_id || ''),
            maxPlayers: Number(row.max_players || 8),
            autoStartOnJoin: Boolean(row.auto_start_on_join),
            ...(Array.isArray(row.custom_tasks) && row.custom_tasks.length > 0
              ? { customTasks: row.custom_tasks as DuelRoom['customTasks'] }
              : {}),
            status: (row.status as DuelRoom['status']) || 'waiting',
            startAtMs:
              row.start_at_ms !== null && row.start_at_ms !== undefined
                ? Number(row.start_at_ms)
                : null,
            winnerPlayerId:
              typeof row.winner_player_id === 'string' ? row.winner_player_id : null,
            finishedOrder: Array.isArray(row.finished_order)
              ? (row.finished_order as string[])
              : [],
            createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
            players: Array.isArray(row.players)
              ? (row.players as DuelRoom['players'])
              : [],
          };
          applySyncedRoom(syncedRoom, Date.now());
        }
      )
      .subscribe();

    return () => {
      clearInterval(pollId);
      void supabase.removeChannel(rtChannel);
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [isOpen, mode, onlineRoom?.code, applySyncedRoom]);

  const resetRaceState = useCallback(() => {
    timeoutSentRef.current = false;
    setPhase('lobby');
    setTyped('');
    setCompletedCount(0);
    setMistakes(0);
    setErrorHint(null);
    setPlayerFinishMs(null);
    setPenaltyLocked(false);
    setTimedOutLocally(false);
    setCheated(false);
    setDuelVfs(createInitialVfs());
    setTerminalInput('');
    setTerminalLog([]);
    setTerminalCmdHistory([]);
    setCmdHistoryCursor(-1);
    setRevealedHintIds({});
    setTerminalVerification(null);
    setLocalTurn(1);
    setP1Result(null);
    setP2Result(null);
    setOnlineRoom(null);
    setOnlineError(null);
  }, []);

  const handleSelectMode = (nextMode: DuelMode) => {
    setMode(nextMode);
    resetRaceState();
  };

  const startCountdown = (newSeed?: number) => {
    if (typeof newSeed === 'number') {
      setSeed(newSeed);
    }
    timeoutSentRef.current = false;
    const targetStart = Date.now() + 3000;
    setStartAtMs(targetStart);
    setNowMs(Date.now());
    setTyped('');
    setCompletedCount(0);
    setMistakes(0);
    setErrorHint(null);
    setPlayerFinishMs(null);
    setPenaltyLocked(false);
    setTimedOutLocally(false);
    setCheated(false);
    setDuelVfs(createInitialVfs());
    setTerminalInput('');
    setTerminalLog([]);
    setTerminalCmdHistory([]);
    setCmdHistoryCursor(-1);
    setRevealedHintIds({});
    setTerminalVerification(null);
    setPhase('countdown');
  };

  const handleStartAiOrLocal = () => {
    const freshSeed = Math.floor(Math.random() * 900_000) + 1000;
    if (mode === 'local') {
      setLocalTurn(1);
      setP1Result(null);
      setP2Result(null);
    }
    startCountdown(freshSeed);
  };

  const handleCreateOnlineRoom = async (autoStartOnJoin = false) => {
    setMode('online');
    setOnlineBusy(true);
    setOnlineError(null);
    const resolvedCount =
      format === 'typing'
        ? 5
        : format === 'terminal'
          ? customTasks.length > 0
            ? customTasks.length
            : terminalTaskCount
          : questionCount;
    try {
      const res = await duelFetch('/api/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          playerId,
          playerName: onlineName,
          format,
          theme,
          questionCount: resolvedCount,
          timeLimitSec,
          autoStartOnJoin,
          ...(format === 'terminal' && customTasks.length > 0 ? { customTasks } : {}),
        }),
      });
      const data = (await res.json()) as {
        room?: DuelRoom;
        serverNowMs?: number;
        error?: string;
      };
      if (!res.ok || !data.room) {
        setOnlineError(data.error || 'Impossible de créer la salle.');
      } else {
        applySyncedRoom(data.room, data.serverNowMs);
        if (autoStartOnJoin) {
          const inviteUrl = buildDuelInviteUrl(data.room.code);
          navigator.clipboard?.writeText(inviteUrl);
          setCopiedLink(true);
          setTimeout(() => setCopiedLink(false), 2400);
        }
      }
    } catch {
      setOnlineError('Erreur réseau lors de la création de la salle.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleChallengeFriend = () => {
    resetRaceState();
    void handleCreateOnlineRoom(true);
  };

  const loadOpenRooms = useCallback(async () => {
    setOpenRoomsLoading(true);
    try {
      const res = await duelFetch('/api/duel?list=waiting');
      if (!res.ok) {
        setOpenRooms([]);
        return;
      }
      const data = (await res.json()) as { rooms?: DuelRoom[] };
      setOpenRooms(Array.isArray(data.rooms) ? data.rooms : []);
    } catch {
      setOpenRooms([]);
    } finally {
      setOpenRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || mode !== 'online' || onlineRoom) return;
    void loadOpenRooms();
  }, [isOpen, mode, onlineRoom, loadOpenRooms]);

  const handleJoinOnlineRoom = async (codeOverride?: string) => {
    const code = (codeOverride ?? joinCodeInput).trim().toUpperCase();
    if (!code) {
      setOnlineError('Entrez le code de la salle.');
      return;
    }
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const res = await duelFetch('/api/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'join',
          code,
          playerId,
          playerName: onlineName,
        }),
      });
      const data = (await res.json()) as {
        room?: DuelRoom;
        serverNowMs?: number;
        error?: string;
      };
      if (!res.ok || !data.room) {
        setOnlineError(data.error || 'Impossible de rejoindre cette salle.');
      } else {
        applySyncedRoom(data.room, data.serverNowMs);
        channelRef.current?.postMessage({ room: data.room, serverNowMs: data.serverNowMs });
      }
    } catch {
      setOnlineError('Erreur réseau lors de la connexion.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleForfeitOnlineRoom = async () => {
    if (!onlineRoom) return;
    setOnlineBusy(true);
    try {
      const res = await duelFetch('/api/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'forfeit',
          code: onlineRoom.code,
          playerId,
        }),
      });
      const data = (await res.json()) as { room?: DuelRoom; serverNowMs?: number };
      if (res.ok && data.room) {
        applySyncedRoom(data.room, data.serverNowMs);
        channelRef.current?.postMessage({ room: data.room, serverNowMs: data.serverNowMs });
      }
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleStartOnlineRoom = async () => {
    if (!onlineRoom) return;
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const res = await duelFetch('/api/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'start',
          code: onlineRoom.code,
          playerId,
        }),
      });
      const data = (await res.json()) as {
        room?: DuelRoom;
        serverNowMs?: number;
        error?: string;
      };
      if (!res.ok || !data.room) {
        setOnlineError(data.error || 'Impossible de démarrer la compétition.');
      } else {
        applySyncedRoom(data.room, data.serverNowMs);
        channelRef.current?.postMessage({ room: data.room, serverNowMs: data.serverNowMs });
      }
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleOnlineRematch = async () => {
    if (!onlineRoom) return;
    setOnlineBusy(true);
    try {
      const res = await duelFetch('/api/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'rematch',
          code: onlineRoom.code,
        }),
      });
      const data = (await res.json()) as { room?: DuelRoom; serverNowMs?: number };
      if (res.ok && data.room) {
        applySyncedRoom(data.room, data.serverNowMs);
        channelRef.current?.postMessage({ room: data.room, serverNowMs: data.serverNowMs });
      }
    } finally {
      setOnlineBusy(false);
    }
  };

  const pushOnlineProgress = async (
    nextCompleted: number,
    nextMistakes: number,
    finished: boolean,
    elapsedMs: number | null,
    verified = true,
    cheatedFlag = false
  ) => {
    if (!onlineRoom) return;
    try {
      const res = await duelFetch('/api/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'progress',
          code: onlineRoom.code,
          playerId,
          completedCount: nextCompleted,
          mistakes: nextMistakes,
          finished,
          elapsedMs,
          verified,
          cheated: cheatedFlag,
        }),
      });
      const data = (await res.json()) as { room?: DuelRoom; serverNowMs?: number };
      if (res.ok && data.room) {
        applySyncedRoom(data.room, data.serverNowMs);
        channelRef.current?.postMessage({ room: data.room, serverNowMs: data.serverNowMs });
      }
    } catch {
      // ignore transient errors
    }
  };

  // Detect AI cheat signal triggered while competition is active
  useEffect(() => {
    if (cheatSignal <= prevCheatSignalRef.current) return;
    prevCheatSignalRef.current = cheatSignal;
    if (!isRaceActive) return;

    const id = requestAnimationFrame(() => {
      const currentTime = Date.now() + (mode === 'online' ? clockOffsetMs : 0);
      const elapsed = Math.max(100, currentTime - startAtMs);
      setCheated(true);
      setPlayerFinishMs(elapsed);

      if (mode === 'online') {
        void pushOnlineProgress(0, mistakes, true, elapsed, false, true);
        setPhase('finished');
      } else if (mode === 'ai') {
        setPhase('finished');
        recordAiFinishedMatch(0, elapsed, mistakes, false, {
          cheated: true,
          verified: false,
        });
      } else if (mode === 'local') {
        if (localTurn === 1) {
          setP1Result({
            completedCount: 0,
            elapsedMs: elapsed,
            mistakes,
            verified: false,
            cheated: true,
          });
          setPhase('handoff');
        } else {
          const nextP2 = {
            completedCount: 0,
            elapsedMs: elapsed,
            mistakes,
            verified: false,
            cheated: true,
          };
          setP2Result(nextP2);
          setPhase('finished');
          if (p1Result) {
            recordLocalFinishedMatch(p1Result, nextP2);
          }
        }
      }
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cheatSignal, isRaceActive]);

  const advancePlayerProgress = useCallback(
    (
      nextCompleted: number,
      totalItems: number,
      currentMistakes: number,
      verified = true
    ) => {
      const currentTime = Date.now() + (mode === 'online' ? clockOffsetMs : 0);
      const elapsed = Math.max(100, currentTime - startAtMs);

      if (nextCompleted >= totalItems) {
        setPlayerFinishMs(elapsed);

        if (mode === 'ai') {
          setPhase('finished');
          recordAiFinishedMatch(nextCompleted, elapsed, currentMistakes, false, {
            cheated,
            verified,
          });
        } else if (mode === 'local') {
          if (localTurn === 1) {
            setP1Result({
              completedCount: nextCompleted,
              elapsedMs: elapsed,
              mistakes: currentMistakes,
              verified,
              cheated,
            });
            setPhase('handoff');
          } else {
            const nextP2 = {
              completedCount: nextCompleted,
              elapsedMs: elapsed,
              mistakes: currentMistakes,
              verified,
              cheated,
            };
            setP2Result(nextP2);
            setPhase('finished');
            if (p1Result) {
              recordLocalFinishedMatch(p1Result, nextP2);
            }
          }
        } else if (mode === 'online') {
          void pushOnlineProgress(
            nextCompleted,
            currentMistakes,
            true,
            elapsed,
            verified,
            cheated
          );
          setPhase('finished');
        }
      } else if (mode === 'online') {
        void pushOnlineProgress(nextCompleted, currentMistakes, false, null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      mode,
      clockOffsetMs,
      startAtMs,
      localTurn,
      onlineRoom,
      playerId,
      cheated,
      p1Result,
      recordAiFinishedMatch,
      recordLocalFinishedMatch,
    ]
  );

  const handleAnswerQuestion = useCallback(
    (choiceIndex: number) => {
      if (phase !== 'racing' || activeFormat !== 'quiz' || penaltyLocked) return;

      const currentQ = questions[completedCount];
      if (!currentQ) return;

      if (choiceIndex !== currentQ.correctIndex) {
        const nextMistakes = mistakes + 1;
        setMistakes(nextMistakes);
        setPenaltyLocked(true);
        if (penaltyTimerRef.current) {
          clearTimeout(penaltyTimerRef.current);
        }
        penaltyTimerRef.current = setTimeout(() => {
          setPenaltyLocked(false);
          penaltyTimerRef.current = null;
        }, 1400);
        setErrorHint('Mauvaise réponse — relisez l’énoncé (pénalité 1,4s).');
        if (mode === 'online') {
          void pushOnlineProgress(completedCount, nextMistakes, false, null);
        }
        return;
      }

      onCommandSuccess();
      setErrorHint(null);
      setPenaltyLocked(false);
      const nextCompleted = completedCount + 1;
      setCompletedCount(nextCompleted);
      advancePlayerProgress(nextCompleted, questions.length, mistakes);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      phase,
      activeFormat,
      penaltyLocked,
      questions,
      completedCount,
      mistakes,
      mode,
      onCommandSuccess,
      advancePlayerProgress,
    ]
  );

  // Number key shortcuts 1..4 for quick quiz answers
  useEffect(() => {
    if (!isOpen || phase !== 'racing' || activeFormat !== 'quiz') return;
    const onKey = (e: KeyboardEvent) => {
      if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleAnswerQuestion(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, phase, activeFormat, handleAnswerQuestion]);

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phase !== 'racing' || activeFormat !== 'typing') return;

    const currentCmd = commands[completedCount];
    if (!currentCmd) return;

    const normalizedTyped = normalizeDuelInput(typed);
    const normalizedTarget = normalizeDuelInput(currentCmd.command);

    if (normalizedTyped !== normalizedTarget) {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      setErrorHint(`Attendu : ${currentCmd.command}`);
      if (mode === 'online') {
        void pushOnlineProgress(completedCount, nextMistakes, false, null);
      }
      return;
    }

    onCommandSuccess();
    setErrorHint(null);
    setTyped('');
    const nextCompleted = completedCount + 1;
    setCompletedCount(nextCompleted);
    advancePlayerProgress(nextCompleted, commands.length, mistakes);
  };

  const activeTerminalTask = terminalTasks[completedCount];

  const strictMatchState = useMemo(() => {
    if (!activeTerminalTask || activeFormat !== 'terminal' || phase !== 'racing') {
      return null;
    }
    return getTerminalStrictValidationState(terminalInput, activeTerminalTask);
  }, [activeTerminalTask, activeFormat, phase, terminalInput]);

  const handleShowTerminalHint = () => {
    if (!activeTerminalTask || phase !== 'racing') return;
    setRevealedHintIds((prev) => ({ ...prev, [activeTerminalTask.id]: true }));
    setTerminalLog((prev) => [
      ...prev,
      {
        id: `hint-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'hint',
        output: `INDICE (Question ${completedCount + 1}) : ${activeTerminalTask.hint}`,
      },
    ]);
    requestAnimationFrame(() => terminalInputRef.current?.focus());
  };

  const handleTerminalMissionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phase !== 'racing' || activeFormat !== 'terminal' || cheated) return;
    const raw = terminalInput.trim();
    if (!raw) return;

    setTerminalInput('');
    setCmdHistoryCursor(-1);

    if (raw.toLowerCase() === 'indice' || raw.toLowerCase() === 'hint') {
      handleShowTerminalHint();
      return;
    }

    const home = duelVfs.env.HOME || `/home/${duelVfs.currentUser}`;
    const shortDir =
      duelVfs.cwd === home
        ? '~'
        : duelVfs.cwd === '/'
          ? '/'
          : duelVfs.cwd.split('/').filter(Boolean).pop() || duelVfs.cwd;
    const promptStr = `[${duelVfs.currentUser}@linuxlab ${shortDir}]${
      duelVfs.currentUser === 'root' ? '#' : '$'
    }`;

    const exactMatch = activeTerminalTask
      ? isExactTerminalSolution(raw, activeTerminalTask)
      : false;
    const baseCmd = raw.split(/\s+/)[0]?.toLowerCase() || '';
    const isInspectionCmd =
      !exactMatch &&
      ['ls', 'pwd', 'clear', 'help', 'cat', 'cd', 'whoami'].includes(baseCmd);

    if (!exactMatch && !isInspectionCmd) {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      setTerminalLog((prev) => [
        ...prev,
        {
          id: `strict-err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'err',
          prompt: promptStr,
          command: raw,
          error:
            '✗ Validation stricte : la commande tapée ne correspond pas exactement à la solution attendue pour cette étape.',
        },
      ]);
      if (mode === 'online') {
        void pushOnlineProgress(completedCount, nextMistakes, false, null);
      }
      return;
    }

    const res = executeCommandLine(raw, duelVfs);
    const nextVfs = res.nextState;
    const nextHistory = [...terminalCmdHistory, raw];

    setDuelVfs(nextVfs);
    setTerminalCmdHistory(nextHistory);

    const nextLogs: DuelTerminalLogItem[] = res.clear
      ? []
      : [
          ...terminalLog,
          {
            id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: res.error ? 'err' : 'cmd',
            prompt: promptStr,
            command: raw,
            output: res.output,
            error: res.error,
          },
        ];

    if (res.error) {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      setTerminalLog(nextLogs);
      if (mode === 'online') {
        void pushOnlineProgress(completedCount, nextMistakes, false, null);
      }
      return;
    }

    if (
      exactMatch &&
      activeTerminalTask &&
      validateTerminalTask(activeTerminalTask, nextVfs, nextHistory)
    ) {
      const nextCompleted = completedCount + 1;
      nextLogs.push({
        id: `ok-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'ok',
        output: `✓ Solution exacte validée ! Étape ${nextCompleted}/${terminalTasks.length} comptabilisée.`,
      });
      setTerminalLog(nextLogs);
      onCommandSuccess();
      setCompletedCount(nextCompleted);

      if (nextCompleted >= terminalTasks.length) {
        const finalSummary = evaluateTerminalVerification(nextVfs, nextHistory);
        setTerminalVerification(finalSummary);
        advancePlayerProgress(
          nextCompleted,
          terminalTasks.length,
          mistakes,
          finalSummary.allPassed
        );
      } else {
        advancePlayerProgress(nextCompleted, terminalTasks.length, mistakes, true);
      }
    } else {
      setTerminalLog(nextLogs);
    }
  };

  const handleTerminalInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (terminalCmdHistory.length === 0) return;
      const nextIdx =
        cmdHistoryCursor < 0
          ? terminalCmdHistory.length - 1
          : Math.max(0, cmdHistoryCursor - 1);
      setCmdHistoryCursor(nextIdx);
      setTerminalInput(terminalCmdHistory[nextIdx] || '');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cmdHistoryCursor < 0) return;
      const nextIdx = cmdHistoryCursor + 1;
      if (nextIdx >= terminalCmdHistory.length) {
        setCmdHistoryCursor(-1);
        setTerminalInput('');
      } else {
        setCmdHistoryCursor(nextIdx);
        setTerminalInput(terminalCmdHistory[nextIdx] || '');
      }
    }
  };

  const handleAddCustomTask = () => {
    if (!customQuestionInput.trim() || !customTargetInput.trim()) return;
    const task = buildCustomTerminalTask({
      question: customQuestionInput,
      hint: customHintInput,
      expectedCommand: customExpectedCmdInput,
      checkType: customCheckType,
      targetPath: customTargetInput,
      expectedText: customTextInput,
    });
    setCustomTasks((prev) => [...prev, task]);
    setCustomQuestionInput('');
    setCustomHintInput('');
    setCustomExpectedCmdInput('');
    setCustomTargetInput('');
    setCustomTextInput('');
  };

  const elapsedRaceMs =
    phase === 'racing' || phase === 'finished' || phase === 'handoff'
      ? Math.max(0, (playerFinishMs ?? nowMs) - startAtMs)
      : 0;

  const liveClockMs =
    phase === 'racing' ? Math.max(0, nowMs - startAtMs) : elapsedRaceMs;

  const remainingTimerMs =
    activeTimeLimitSec > 0
      ? Math.max(0, activeTimeLimitSec * 1000 - liveClockMs)
      : null;

  const aiState = useMemo(() => {
    if (mode !== 'ai' || (phase !== 'racing' && phase !== 'finished')) {
      return { completedCount: 0, currentTyped: '', finished: false, totalMs: null };
    }
    const elapsed = Math.max(0, nowMs - startAtMs);
    if (activeFormat === 'quiz') {
      return computeAiQuizState(questions, elapsed, aiDifficulty);
    }
    if (activeFormat === 'terminal') {
      return computeAiTerminalState(terminalTasks, elapsed, aiDifficulty);
    }
    return computeAiTypingState(commands, elapsed, aiDifficulty);
  }, [
    mode,
    phase,
    activeFormat,
    nowMs,
    startAtMs,
    questions,
    terminalTasks,
    commands,
    aiDifficulty,
  ]);

  const countdownSec =
    phase === 'countdown' ? Math.max(1, Math.ceil((startAtMs - nowMs) / 1000)) : 0;

  const activeTargetCmd = commands[completedCount];
  const activeQuestion = questions[completedCount];
  const isPenaltyActive = penaltyLocked;

  const sortedOnlinePlayers = useMemo(() => {
    if (!onlineRoom) return [];
    return sortOnlineRoomPlayers(onlineRoom);
  }, [onlineRoom]);

  const onlineWinner = useMemo(() => {
    if (!onlineRoom) return null;
    if (onlineRoom.winnerPlayerId) {
      return (
        onlineRoom.players.find((p) => p.playerId === onlineRoom.winnerPlayerId) ?? null
      );
    }
    return sortedOnlinePlayers[0] ?? null;
  }, [onlineRoom, sortedOnlinePlayers]);

  const finishedParticipants = useMemo<CompetitionParticipantRecord[]>(() => {
    if (phase !== 'finished') return [];
    const total = activeCount;
    if (mode === 'online' && onlineRoom) {
      return sortedOnlinePlayers.map((p, idx) => ({
        name: p.name,
        rank: idx + 1,
        score: p.completedCount,
        total,
        mistakes: p.mistakes,
        elapsedMs: p.elapsedMs,
        isWinner: onlineRoom.winnerPlayerId
          ? p.playerId === onlineRoom.winnerPlayerId
          : idx === 0 && p.completedCount > 0 && !p.cheated,
        isSelf: p.playerId === playerId,
        cheated: p.cheated,
        verified: p.verified,
      }));
    }
    if (mode === 'ai') {
      const playerElapsed = playerFinishMs ?? liveClockMs;
      const playerVerified =
        activeFormat === 'terminal' ? Boolean(terminalVerification?.allPassed) : true;
      const items = [
        {
          name: onlineName.trim() || 'Vous',
          score: cheated ? 0 : completedCount,
          total,
          mistakes,
          elapsedMs:
            cheated
              ? null
              : completedCount >= total || timedOutLocally
                ? playerElapsed
                : null,
          isSelf: true,
          cheated,
          verified: playerVerified,
        },
        {
          name: AI_SPEED_CONFIG[aiDifficulty].label,
          score: aiState.completedCount,
          total,
          mistakes: 0,
          elapsedMs:
            aiState.totalMs !== null ? aiState.totalMs : timedOutLocally ? playerElapsed : null,
          isSelf: false,
          verified: true,
        },
      ].sort((a, b) => {
        if (Boolean(a.cheated) !== Boolean(b.cheated)) return a.cheated ? 1 : -1;
        if (b.score !== a.score) return b.score - a.score;
        return (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity);
      });
      return items.map((p, idx) => ({
        ...p,
        rank: idx + 1,
        isWinner: idx === 0 && !p.cheated && p.verified !== false && p.score > 0,
      }));
    }
    if (mode === 'local' && p1Result && p2Result) {
      const items = [
        {
          name: p1Name.trim() || 'Joueur 1',
          score: p1Result.cheated ? 0 : p1Result.completedCount,
          total,
          mistakes: p1Result.mistakes,
          elapsedMs: p1Result.cheated ? null : p1Result.elapsedMs,
          isSelf: true,
          cheated: p1Result.cheated,
          verified: p1Result.verified,
        },
        {
          name: p2Name.trim() || 'Joueur 2',
          score: p2Result.cheated ? 0 : p2Result.completedCount,
          total,
          mistakes: p2Result.mistakes,
          elapsedMs: p2Result.cheated ? null : p2Result.elapsedMs,
          isSelf: false,
          cheated: p2Result.cheated,
          verified: p2Result.verified,
        },
      ].sort((a, b) => {
        if (Boolean(a.cheated) !== Boolean(b.cheated)) return a.cheated ? 1 : -1;
        if (b.score !== a.score) return b.score - a.score;
        if ((a.elapsedMs ?? Infinity) !== (b.elapsedMs ?? Infinity)) {
          return (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity);
        }
        return a.mistakes - b.mistakes;
      });
      return items.map((p, idx) => ({
        ...p,
        rank: idx + 1,
        isWinner: idx === 0 && !p.cheated && p.verified !== false && p.score > 0,
      }));
    }
    return [];
  }, [
    phase,
    activeCount,
    activeFormat,
    mode,
    onlineRoom,
    sortedOnlinePlayers,
    playerId,
    playerFinishMs,
    liveClockMs,
    onlineName,
    completedCount,
    mistakes,
    timedOutLocally,
    cheated,
    terminalVerification,
    aiDifficulty,
    aiState,
    p1Result,
    p2Result,
    p1Name,
    p2Name,
  ]);

  const historyStats = useMemo(() => {
    const wins = history.filter((entry) =>
      entry.participants.some((p) => p.isSelf && p.isWinner)
    ).length;
    const friendDuels = history.filter((entry) => entry.mode === 'online').length;
    let bestMs: number | null = null;
    for (const entry of history) {
      for (const p of entry.participants) {
        if (p.isSelf && p.score >= entry.questionCount && p.elapsedMs !== null) {
          if (bestMs === null || p.elapsedMs < bestMs) {
            bestMs = p.elapsedMs;
          }
        }
      }
    }
    return { wins, friendDuels, bestMs };
  }, [history]);

  const onlineInviteUrl = onlineRoom?.code ? buildDuelInviteUrl(onlineRoom.code) : '';

  const handleCopyCode = () => {
    if (!onlineRoom?.code) return;
    navigator.clipboard?.writeText(onlineRoom.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1500);
  };

  const handleCopyInviteLink = () => {
    if (!onlineRoom?.code) return;
    navigator.clipboard?.writeText(buildDuelInviteUrl(onlineRoom.code));
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:p-4 dark:bg-black/75">
          <div className="fixed inset-0" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-2xl sm:border sm:border-slate-200 dark:bg-slate-900 sm:dark:border-slate-800"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:items-center sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                  <Swords className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
                    Compétitions & Duels entre amis
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Minuteur en direct : répondez aux questions Linux, le premier à tout terminer gagne !
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Tabs + Live Timer Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-6 sm:py-3 dark:border-slate-800 dark:bg-slate-900/80">
              <div className="terminal-scroll flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible">
                <button
                  type="button"
                  onClick={() => handleSelectMode('online')}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                    mode === 'online'
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Entre amis (2 à 8)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode('ai')}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                    mode === 'ai'
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>Contre l’IA (Solo)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode('local')}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                    mode === 'local'
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Même écran (2J)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode('leaderboard')}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                    mode === 'leaderboard'
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>Meilleurs temps</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode('history')}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                    mode === 'history'
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Historique ({history.length})</span>
                </button>
              </div>

              {(phase === 'racing' || phase === 'finished') && (
                <div className="flex flex-wrap items-center gap-2">
                  {phase === 'racing' && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300">
                      <Lock className="h-3 w-3" />
                      <span>IA Lia verrouillée</span>
                    </span>
                  )}
                  {remainingTimerMs !== null && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                        remainingTimerMs <= 10_000
                          ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          : remainingTimerMs <= 25_000
                            ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                      }`}
                    >
                      <Timer className="h-3.5 w-3.5" />
                      <span>Minuteur : {formatCountdownMMSS(remainingTimerMs)}</span>
                    </span>
                  )}
                  <DuelTimer
                    isRunning={phase === 'racing' && playerFinishMs === null && !cheated}
                    startAtMs={startAtMs}
                    clockOffsetMs={mode === 'online' ? clockOffsetMs : 0}
                    fixedElapsedMs={
                      phase === 'finished' ? (playerFinishMs ?? elapsedRaceMs) : playerFinishMs
                    }
                    showIcon
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                </div>
              )}
            </div>

            {/* Body */}
            <div className="terminal-scroll flex-1 overflow-y-auto p-4 space-y-5 pb-safe sm:p-6">
              {/* LOBBY */}
              {phase === 'lobby' && (
                <div className="space-y-5">
                  {/* Shared Format / Theme / Timer Configuration (shown when creating or in AI/Local) */}
                  {!(mode === 'online' && onlineRoom) &&
                    mode !== 'history' &&
                    mode !== 'leaderboard' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* Format Picker */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Type de compétition
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setFormat('quiz')}
                              className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                                format === 'quiz'
                                  ? 'border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Quiz</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setFormat('terminal')}
                              className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                                format === 'terminal'
                                  ? 'border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              <TerminalIcon className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Terminal & Indices</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setFormat('typing')}
                              className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                                format === 'typing'
                                  ? 'border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              <Swords className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Frappe</span>
                            </button>
                          </div>
                        </div>

                        {/* Timer (Minuteur) Picker */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Minuteur de la manche
                          </label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {TIMER_OPTIONS.map((t) => (
                              <button
                                key={t.sec}
                                type="button"
                                onClick={() => setTimeLimitSec(t.sec)}
                                className={`rounded-lg border px-2 py-2 font-mono text-xs font-semibold transition-colors ${
                                  timeLimitSec === t.sec
                                    ? 'border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {format === 'quiz' && (
                        <div className="grid grid-cols-1 gap-4 border-t border-slate-200/80 pt-3 sm:grid-cols-3 dark:border-slate-700/70">
                          <div className="sm:col-span-2 space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Thème des questions
                            </label>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                              {THEME_OPTIONS.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setTheme(opt.id)}
                                  className={`rounded-lg border p-2 text-left transition-colors ${
                                    theme === opt.id
                                      ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-100'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                  }`}
                                >
                                  <div className="text-xs font-bold">{opt.label}</div>
                                  <div className="mt-0.5 text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                                    {opt.desc}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Nombre de questions
                            </label>
                            <div className="grid grid-cols-4 gap-1.5">
                              {QUESTION_COUNT_OPTIONS.map((cnt) => (
                                <button
                                  key={cnt}
                                  type="button"
                                  onClick={() => setQuestionCount(cnt)}
                                  className={`rounded-lg border py-2 font-mono text-xs font-semibold transition-colors ${
                                    questionCount === cnt
                                      ? 'border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                  }`}
                                >
                                  {cnt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {format === 'terminal' && (
                        <div className="space-y-3 border-t border-slate-200/80 pt-3 dark:border-slate-700/70">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                Défis pratiques sur terminal Linux + Indices + Contrôle <code className="font-mono">ls</code>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Tapez vos commandes pour résoudre chaque indice. À la fin, LinuxLab affiche <code className="font-mono">ls -la</code> et vérifie si les objectifs sont vrais.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {customTasks.length === 0 && (
                                <div className="flex items-center gap-1">
                                  {[3, 4, 5, 6].map((cnt) => (
                                    <button
                                      key={cnt}
                                      type="button"
                                      onClick={() => setTerminalTaskCount(cnt)}
                                      className={`rounded-md border px-2 py-1 font-mono text-xs font-semibold ${
                                        terminalTaskCount === cnt
                                          ? 'border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                      }`}
                                    >
                                      {cnt}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setShowCustomBuilder((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>
                                  {customTasks.length > 0
                                    ? `Questions perso (${customTasks.length})`
                                    : 'Ajouter des questions & indices'}
                                </span>
                              </button>
                            </div>
                          </div>

                          {showCustomBuilder && (
                            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3 dark:border-slate-700 dark:bg-slate-900">
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Question / Objectif
                                  </label>
                                  <input
                                    type="text"
                                    value={customQuestionInput}
                                    onChange={(e) => setCustomQuestionInput(e.target.value)}
                                    placeholder="Ex: Créez le dossier mon_projet dans ~"
                                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Indice à afficher sur le terminal
                                  </label>
                                  <input
                                    type="text"
                                    value={customHintInput}
                                    onChange={(e) => setCustomHintInput(e.target.value)}
                                    placeholder="Ex: Utilisez mkdir mon_projet"
                                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Vérification finale
                                  </label>
                                  <select
                                    value={customCheckType}
                                    onChange={(e) =>
                                      setCustomCheckType(
                                        e.target.value as TerminalCompetitionCheckType
                                      )
                                    }
                                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                  >
                                    <option value="dir_exists">Dossier créé (mkdir)</option>
                                    <option value="file_exists">Fichier créé (touch)</option>
                                    <option value="file_contains">Fichier avec texte</option>
                                    <option value="perm_mode">Droits 755 (chmod)</option>
                                    <option value="symlink_exists">Lien symbolique (ln -s)</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Nom / Chemin cible
                                  </label>
                                  <input
                                    type="text"
                                    value={customTargetInput}
                                    onChange={(e) => setCustomTargetInput(e.target.value)}
                                    placeholder="Ex: mon_projet ou notes.txt"
                                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                  />
                                </div>
                                <div className="flex items-end gap-2">
                                  {customCheckType === 'file_contains' && (
                                    <input
                                      type="text"
                                      value={customTextInput}
                                      onChange={(e) => setCustomTextInput(e.target.value)}
                                      placeholder="Mot attendu..."
                                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                    />
                                  )}
                                  <button
                                    type="button"
                                    disabled={!customQuestionInput.trim() || !customTargetInput.trim()}
                                    onClick={handleAddCustomTask}
                                    className="w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                                  >
                                    Ajouter
                                  </button>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                  Solution exacte attendue sur le terminal (optionnel, déduite auto sinon)
                                </label>
                                <input
                                  type="text"
                                  value={customExpectedCmdInput}
                                  onChange={(e) => setCustomExpectedCmdInput(e.target.value)}
                                  placeholder="Ex: mkdir mon_projet ou touch notes.txt"
                                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                />
                              </div>

                              {customTasks.length > 0 && (
                                <div className="space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                                  {customTasks.map((ct, idx) => (
                                    <div
                                      key={ct.id}
                                      className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                                          {idx + 1}. {ct.question}
                                        </span>
                                        <span className="ml-2 text-[11px] text-amber-700 dark:text-amber-300">
                                          Indice : {ct.hint}
                                        </span>
                                        <span className="ml-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                                          [{ct.expectedCommand}]
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCustomTasks((prev) =>
                                            prev.filter((item) => item.id !== ct.id)
                                          )
                                        }
                                        className="text-slate-400 hover:text-rose-600"
                                        aria-label="Supprimer cette question"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ONLINE MULTI-FRIEND MODE */}
                  {mode === 'online' && (
                    <div className="space-y-4">
                      {!onlineRoom ? (
                        <>
                          <div className="flex flex-wrap items-end justify-between gap-4">
                            <div className="min-w-[220px] flex-1">
                              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                                Votre pseudo
                              </label>
                              <input
                                type="text"
                                value={onlineName}
                                onChange={(e) => setOnlineName(e.target.value)}
                                maxLength={24}
                                placeholder="Ex: Amadou"
                                className="mt-1.5 w-full max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                              />
                            </div>

                            {initialRoomCode && (
                              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
                                Invitation détectée (<span className="font-mono font-bold">{initialRoomCode}</span>) : cliquez sur <strong>Rejoindre</strong> pour lancer le duel synchrone.
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            {/* Défier un ami (1v1 Synchrone avec lien unique ?duel=CODE) */}
                            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3 dark:border-amber-800/70 dark:bg-amber-950/25">
                              <div className="flex items-center gap-2">
                                <Send className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                                  Défier un ami (1v1 synchrone)
                                </h4>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300">
                                Génère un lien unique <span className="font-mono font-semibold">?duel=CODE</span>. Dès que votre ami ouvre le lien et rejoint, la course démarre pour vous deux : le premier à finir gagne !
                              </p>
                              <button
                                type="button"
                                disabled={onlineBusy}
                                onClick={handleChallengeFriend}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                              >
                                {onlineBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Link2 className="h-3.5 w-3.5" />
                                )}
                                <span>Défier un ami</span>
                              </button>
                            </div>

                            {/* Groupe 2 à 8 */}
                            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/50">
                              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                                Compétition de groupe (2 à 8)
                              </h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Créez une salle jusqu’à 8 amis et démarrez la manche quand tout le monde est prêt.
                              </p>
                              <button
                                type="button"
                                disabled={onlineBusy}
                                onClick={() => void handleCreateOnlineRoom(false)}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                              >
                                {onlineBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Play className="h-3.5 w-3.5" />
                                )}
                                <span>Créer la salle</span>
                              </button>
                            </div>

                            {/* Rejoindre */}
                            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/50">
                              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                                Rejoindre un défi
                              </h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Entrez le code reçu par un ami pour entrer dans la session synchrone.
                              </p>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={joinCodeInput}
                                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                                  placeholder="CODE (ex: LNX482)"
                                  maxLength={8}
                                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs uppercase text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  disabled={onlineBusy}
                                  onClick={() => void handleJoinOnlineRoom()}
                                  className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-600 dark:hover:bg-sky-500"
                                >
                                  Rejoindre
                                </button>
                              </div>
                            </div>
                          </div>

                          {onlineError && (
                            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                              <AlertCircle className="h-4 w-4 shrink-0" />
                              <span>{onlineError}</span>
                            </div>
                          )}

                          {/* Salles ouvertes / Matchmaking rapide */}
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                                  Salles ouvertes (Matchmaking rapide)
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  Rejoignez un duel en attente en 1 clic sans saisir de code.
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={openRoomsLoading}
                                onClick={() => void loadOpenRooms()}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <RotateCcw className={`h-3.5 w-3.5 ${openRoomsLoading ? 'animate-spin' : ''}`} />
                                <span>Actualiser</span>
                              </button>
                            </div>
                            {openRooms.length === 0 ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {openRoomsLoading
                                  ? 'Recherche de salles en attente...'
                                  : 'Aucune salle ouverte pour le moment. Créez une salle ci-dessus !'}
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {openRooms.map((r) => (
                                  <div
                                    key={r.code}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                        {r.players[0]?.name || 'Hôte'} ·{' '}
                                        <span className="font-mono text-sky-600 dark:text-sky-400">
                                          {r.code}
                                        </span>
                                      </p>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {r.format === 'quiz'
                                          ? 'QCM'
                                          : r.format === 'terminal'
                                            ? 'Terminal'
                                            : 'Frappe'}{' '}
                                        · {r.players.length}/{r.maxPlayers} joueurs
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={onlineBusy}
                                      onClick={() => void handleJoinOnlineRoom(r.code)}
                                      className="shrink-0 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                                    >
                                      Rejoindre
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4 dark:border-slate-800 dark:bg-slate-800/50">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                                {onlineRoom.autoStartOnJoin
                                  ? 'Défi synchrone 1v1'
                                  : 'Salle d’attente'}{' '}
                                ·{' '}
                                {onlineRoom.format === 'quiz'
                                  ? `${onlineRoom.questionCount} questions`
                                  : '5 commandes'}{' '}
                                ·{' '}
                                {onlineRoom.timeLimitSec > 0
                                  ? `Minuteur ${onlineRoom.timeLimitSec}s`
                                  : 'Sans limite'}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {onlineRoom.autoStartOnJoin
                                  ? 'Envoyez ce lien unique à votre ami : le duel démarre automatiquement dès qu’il rejoint (le premier à finir gagne).'
                                  : 'Partagez ce code ou le lien d’invitation avec vos amis :'}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-white px-3 py-1.5 dark:border-sky-800 dark:bg-slate-900">
                                <span className="font-mono text-lg font-bold tracking-widest text-sky-700 dark:text-sky-400">
                                  {onlineRoom.code}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleCopyCode}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  title="Copier le code"
                                >
                                  {copiedCode ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Dedicated shareable ?duel=CODE link bar */}
                          <div className="flex flex-col gap-2 rounded-lg border border-sky-200 bg-white p-3 sm:flex-row sm:items-center dark:border-sky-900/60 dark:bg-slate-900">
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Lien unique de défi synchrone
                              </div>
                              <div className="truncate font-mono text-xs text-sky-700 dark:text-sky-300">
                                {onlineInviteUrl}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleCopyInviteLink}
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                            >
                              {copiedLink ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Lien copié !</span>
                                </>
                              ) : (
                                <>
                                  <Link2 className="h-3.5 w-3.5" />
                                  <span>Copier le lien ?duel={onlineRoom.code}</span>
                                </>
                              )}
                            </button>
                          </div>

                          {/* Live Player Roster */}
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              Participants connectés ({onlineRoom.players.length}/{onlineRoom.maxPlayers})
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {onlineRoom.players.map((p) => {
                                const isHost = p.playerId === onlineRoom.hostPlayerId;
                                const isSelf = p.playerId === playerId;
                                return (
                                  <div
                                    key={p.playerId}
                                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                                  >
                                    <span className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                                      <span>{p.name}</span>
                                      {isSelf && (
                                        <span className="text-[10px] text-sky-600 dark:text-sky-400">
                                          (vous)
                                        </span>
                                      )}
                                    </span>
                                    {isHost && (
                                      <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                        <Crown className="h-3 w-3" />
                                        <span>Hôte</span>
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {onlineError && (
                            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                              <AlertCircle className="h-4 w-4 shrink-0" />
                              <span>{onlineError}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-700/70">
                            <button
                              type="button"
                              onClick={resetRaceState}
                              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                            >
                              Quitter la salle
                            </button>

                            {onlineRoom.autoStartOnJoin ? (
                              <span className="inline-flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>
                                  En attente de votre ami — la compétition démarre automatiquement à son arrivée...
                                </span>
                              </span>
                            ) : onlineRoom.hostPlayerId === playerId ? (
                              <button
                                type="button"
                                disabled={onlineBusy || onlineRoom.players.length < 2}
                                onClick={() => void handleStartOnlineRoom()}
                                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Play className="h-3.5 w-3.5" />
                                <span>
                                  {onlineRoom.players.length < 2
                                    ? 'En attente d’au moins 1 ami...'
                                    : `Lancer la compétition (${onlineRoom.players.length} joueurs)`}
                                </span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
                                <span>En attente du lancement par l’hôte...</span>
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* AI SOLO MODE */}
                  {mode === 'ai' && (
                    <div className="space-y-4">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          Choisissez le niveau de l’adversaire IA
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Affrontez l’IA avec le minuteur : le premier à terminer toutes les questions gagne !
                        </p>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {(Object.keys(AI_SPEED_CONFIG) as AiDifficulty[]).map((lvl) => {
                          const item = AI_SPEED_CONFIG[lvl];
                          const active = aiDifficulty === lvl;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setAiDifficulty(lvl)}
                              className={`rounded-xl border p-4 text-left transition-colors ${
                                active
                                  ? 'border-sky-600 bg-sky-50/70 dark:border-sky-500 dark:bg-sky-950/40'
                                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                              }`}
                            >
                              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                                {item.label}
                              </div>
                              <div className="mt-1 font-mono text-xs text-sky-700 dark:text-sky-400">
                                {item.desc}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleStartAiOrLocal}
                          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          <Play className="h-4 w-4" />
                          <span>Lancer la compétition</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* LOCAL 2P MODE */}
                  {mode === 'local' && (
                    <div className="space-y-4">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          Compétition sur le même écran (Tour par tour chronométré)
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Joueur 1 passe d’abord avec le minuteur, puis Joueur 2 tente de faire mieux sur la même série exacte.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                            Nom du Joueur 1
                          </label>
                          <input
                            type="text"
                            value={p1Name}
                            onChange={(e) => setP1Name(e.target.value)}
                            maxLength={24}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                            Nom du Joueur 2
                          </label>
                          <input
                            type="text"
                            value={p2Name}
                            onChange={(e) => setP2Name(e.target.value)}
                            maxLength={24}
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleStartAiOrLocal}
                          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          <Play className="h-4 w-4" />
                          <span>Démarrer pour {p1Name.trim() || 'Joueur 1'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {/* HISTORIQUE DES COMPÉTITIONS DASHBOARD */}
                  {mode === 'history' && (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                            Historique des compétitions
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Classement des duels terminés, temps mis par chaque participant et score final.
                          </p>
                        </div>
                        {history.length > 0 && (
                          <button
                            type="button"
                            onClick={clearHistory}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-800 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Effacer l’historique</span>
                          </button>
                        )}
                      </div>

                      {/* KPI Summary Strip */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Compétitions terminées
                          </div>
                          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {history.length}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Vos victoires
                          </div>
                          <div className="mt-1 font-mono text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
                            {historyStats.wins}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Meilleur chrono complet
                          </div>
                          <div className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums dark:text-sky-400">
                            {historyStats.bestMs !== null
                              ? formatRaceTime(historyStats.bestMs)
                              : '—'}
                          </div>
                        </div>
                      </div>

                      {history.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-8 text-center space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
                          <Trophy className="mx-auto h-9 w-9 text-amber-500" />
                          <div className="space-y-1">
                            <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                              Aucun duel enregistré pour le moment
                            </p>
                            <p className="mx-auto max-w-md text-xs text-slate-500 dark:text-slate-400">
                              Terminez une compétition contre un ami, contre l’IA ou sur le même écran pour voir apparaître ici les classements, les chronos et les scores finaux.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleChallengeFriend}
                            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            <span>Défier un ami maintenant</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {history.map((entry) => {
                            const modeLabel =
                              entry.mode === 'online'
                                ? 'Entre amis'
                                : entry.mode === 'ai'
                                  ? 'Contre l’IA'
                                  : 'Même écran (2J)';
                            const formatLabel =
                              entry.format === 'quiz'
                                ? 'Questions Quiz'
                                : entry.format === 'terminal'
                                  ? 'Terminal & Indices'
                                  : 'Frappe rapide';

                            return (
                              <div
                                key={entry.id}
                                className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                                      <Trophy className="h-3.5 w-3.5 text-amber-500" />
                                      <span>Vainqueur : {entry.winnerName}</span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                      <span>{modeLabel}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{formatLabel}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {entry.questionCount}{' '}
                                        {entry.format === 'quiz'
                                          ? 'questions'
                                          : entry.format === 'terminal'
                                            ? 'défis'
                                            : 'commandes'}
                                      </span>
                                      {entry.roomCode && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono">Salle {entry.roomCode}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                    {formatHistoryDate(entry.finishedAt)}
                                  </span>
                                </div>

                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs">
                                    <thead>
                                      <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                        <th className="px-4 py-2">Classement</th>
                                        <th className="px-4 py-2">Participant</th>
                                        <th className="px-4 py-2 text-right">Temps mis</th>
                                        <th className="px-4 py-2 text-right">Score final</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                      {entry.participants.map((p) => (
                                        <tr
                                          key={`${entry.id}-${p.rank}-${p.name}`}
                                          className={
                                            p.isWinner
                                              ? 'bg-amber-50/40 dark:bg-amber-950/15'
                                              : undefined
                                          }
                                        >
                                          <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200">
                                            <span className="inline-flex items-center gap-1.5">
                                              {p.rank === 1 ? (
                                                <Crown className="h-3.5 w-3.5 text-amber-500" />
                                              ) : p.rank <= 3 ? (
                                                <Medal className="h-3.5 w-3.5 text-slate-400" />
                                              ) : null}
                                              <span>#{p.rank}</span>
                                            </span>
                                          </td>
                                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                                            <span>{p.name}</span>
                                            {p.isSelf && (
                                              <span className="ml-1.5 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                                                (vous)
                                              </span>
                                            )}
                                            {p.cheated && (
                                              <span className="ml-1.5 inline-flex items-center rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                                                Triche IA · Disqualifié
                                              </span>
                                            )}
                                          </td>
                                          <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums dark:text-slate-300">
                                            {p.elapsedMs !== null
                                              ? formatRaceTime(p.elapsedMs)
                                              : 'Non terminé'}
                                          </td>
                                          <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                            <span>
                                              {p.score}/{p.total}
                                            </span>
                                            {p.mistakes > 0 && (
                                              <span className="ml-1.5 text-[11px] font-normal text-rose-600 dark:text-rose-400">
                                                · {p.mistakes} err.
                                              </span>
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* COUNTDOWN */}
              {phase === 'countdown' && (
                <div className="py-12 text-center space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {mode === 'local'
                      ? `Tour de ${localTurn === 1 ? p1Name || 'Joueur 1' : p2Name || 'Joueur 2'}`
                      : 'Préparez-vous — Le premier à terminer gagne !'}
                  </p>
                  <div className="font-mono text-6xl font-bold text-sky-600 tabular-nums dark:text-sky-400">
                    {countdownSec}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeFormat === 'quiz'
                      ? `${questions.length} questions Linux · ${
                          activeTimeLimitSec > 0 ? `Minuteur ${activeTimeLimitSec}s` : 'Sans limite'
                        }`
                      : activeFormat === 'terminal'
                        ? `${terminalTasks.length} défis terminal avec indices · ${
                            activeTimeLimitSec > 0 ? `Minuteur ${activeTimeLimitSec}s` : 'Sans limite'
                          }`
                        : '5 commandes Linux à taper sans erreur...'}
                  </p>
                </div>
              )}

              {/* ACTIVE RACE OR FINISHED PROGRESS TRACKS */}
              {(phase === 'racing' || phase === 'finished' || phase === 'handoff') && (
                <div className="space-y-5">
                  {/* Live Progress Tracks */}
                  {mode === 'online' && onlineRoom ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {sortedOnlinePlayers.map((p, idx) => {
                        const isSelf = p.playerId === playerId;
                        const isWinner = onlineRoom.winnerPlayerId === p.playerId;
                        return (
                          <div
                            key={p.playerId}
                            className={`rounded-xl border p-3 space-y-1.5 ${
                              isWinner
                                ? 'border-amber-300 bg-amber-50/60 dark:border-amber-700 dark:bg-amber-950/30'
                                : isSelf
                                  ? 'border-sky-300 bg-sky-50/40 dark:border-sky-800 dark:bg-sky-950/20'
                                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
                                <span className="font-mono text-[11px] text-slate-400">
                                  #{idx + 1}
                                </span>
                                {isWinner && <Crown className="h-3.5 w-3.5 text-amber-500" />}
                                <span>
                                  {p.name}
                                  {isSelf ? ' (vous)' : ''}
                                </span>
                              </span>
                              <span className="flex items-center gap-1.5 font-mono text-sky-700 tabular-nums dark:text-sky-400">
                                <span>
                                  {p.completedCount}/{activeCount}
                                </span>
                                <span aria-hidden="true">·</span>
                                <DuelTimer
                                  isRunning={
                                    phase === 'racing' &&
                                    !p.finished &&
                                    !p.cheated &&
                                    p.elapsedMs === null
                                  }
                                  startAtMs={startAtMs}
                                  clockOffsetMs={clockOffsetMs}
                                  fixedElapsedMs={p.cheated ? (p.elapsedMs ?? 0) : p.elapsedMs}
                                  className="text-[11px]"
                                />
                              </span>
                            </div>
                          ))}
                          {mode === 'online' && phase === 'racing' && (
                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                disabled={onlineBusy}
                                onClick={() => void handleForfeitOnlineRoom()}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                              >
                                Abandonner le duel
                              </button>
                            </div>
                          )}
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                              <div
                                className={`h-full transition-all duration-150 ${
                                  isWinner ? 'bg-amber-500' : isSelf ? 'bg-sky-600' : 'bg-emerald-500'
                                }`}
                                style={{
                                  width: `${(p.completedCount / Math.max(1, activeCount)) * 100}%`,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Player Track */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-900 dark:text-slate-100">
                            {mode === 'local'
                              ? localTurn === 1
                                ? p1Name || 'Joueur 1'
                                : p2Name || 'Joueur 2'
                              : 'Vous'}
                          </span>
                          <span className="flex items-center gap-1.5 font-mono text-sky-700 tabular-nums dark:text-sky-400">
                            <span>
                              {completedCount}/{activeCount}
                            </span>
                            <span aria-hidden="true">·</span>
                            <DuelTimer
                              isRunning={phase === 'racing' && playerFinishMs === null && !cheated}
                              startAtMs={startAtMs}
                              fixedElapsedMs={playerFinishMs}
                            />
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div
                            className="h-full bg-sky-600 transition-all duration-150"
                            style={{
                              width: `${(completedCount / Math.max(1, activeCount)) * 100}%`,
                            }}
                          />
                        </div>
                      </div>

                      {/* Opponent Track (AI or Local) */}
                      {mode === 'ai' && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-slate-900 dark:text-slate-100">
                              {AI_SPEED_CONFIG[aiDifficulty].label}
                            </span>
                            <span className="flex items-center gap-1.5 font-mono text-amber-700 tabular-nums dark:text-amber-400">
                              <span>
                                {aiState.completedCount}/{activeCount}
                              </span>
                              <span aria-hidden="true">·</span>
                              <DuelTimer
                                isRunning={
                                  phase === 'racing' && !aiState.finished && aiState.totalMs === null
                                }
                                startAtMs={startAtMs}
                                fixedElapsedMs={
                                  aiState.totalMs ??
                                  (timedOutLocally
                                    ? (playerFinishMs ?? activeTimeLimitSec * 1000)
                                    : null)
                                }
                              />
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className="h-full bg-amber-500 transition-all duration-100"
                              style={{
                                width: `${(aiState.completedCount / Math.max(1, activeCount)) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {mode === 'local' && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-slate-900 dark:text-slate-100">
                              {localTurn === 1
                                ? `${p2Name || 'Joueur 2'} (À suivre)`
                                : `${p1Name || 'Joueur 1'} (Score cible)`}
                            </span>
                            <span className="flex items-center gap-1.5 font-mono text-amber-700 tabular-nums dark:text-amber-400">
                              {p1Result ? (
                                <>
                                  <span>
                                    {p1Result.completedCount}/{activeCount}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <DuelTimer
                                    isRunning={false}
                                    startAtMs={0}
                                    fixedElapsedMs={p1Result.elapsedMs}
                                  />
                                </>
                              ) : (
                                'En attente'
                              )}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className="h-full bg-amber-500 transition-all duration-150"
                              style={{
                                width: p1Result
                                  ? `${(p1Result.completedCount / Math.max(1, activeCount)) * 100}%`
                                  : '0%',
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ACTIVE QUIZ QUESTION ARENA */}
                  {phase === 'racing' && activeFormat === 'quiz' && activeQuestion && (
                    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                            Question {completedCount + 1}/{questions.length}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {activeQuestion.category}
                          </span>
                        </div>
                        <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                          Erreurs : {mistakes}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-bold leading-snug text-slate-900 sm:text-lg dark:text-slate-100">
                        {activeQuestion.question}
                      </h3>

                      {activeQuestion.commandSnippet && (
                        <div className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 font-mono text-sm text-emerald-300 sm:text-base">
                          <span className="mr-2 text-slate-500">$</span>
                          {activeQuestion.commandSnippet}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {activeQuestion.choices.map((choice, idx) => (
                          <button
                            key={choice}
                            type="button"
                            disabled={isPenaltyActive}
                            onClick={() => handleAnswerQuestion(idx)}
                            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left text-xs font-medium transition-colors sm:text-sm ${
                              isPenaltyActive
                                ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600'
                                : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-sky-600 dark:hover:bg-sky-950/40'
                            }`}
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white font-mono text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {idx + 1}
                            </span>
                            <span className="min-w-0 flex-1 break-words font-mono sm:font-sans">
                              {choice}
                            </span>
                          </button>
                        ))}
                      </div>

                      {errorHint && (
                        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <span>{errorHint}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ACTIVE TYPING ARENA */}
                  {phase === 'racing' && activeFormat === 'typing' && activeTargetCmd && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-slate-900 p-4 text-white space-y-3 sm:p-5 dark:border dark:border-slate-800 dark:bg-slate-950">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                          <span>
                            Commande {completedCount + 1}/5 ·{' '}
                            <span className="text-sky-400 font-semibold">
                              {activeTargetCmd.category}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums">
                            Erreurs : {mistakes}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">
                          {activeTargetCmd.description}
                        </p>

                        <div className="break-all whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950/80 px-3.5 py-3 font-mono text-sm tracking-wide sm:px-4 sm:text-lg">
                          <span className="mr-2 text-emerald-400">$</span>
                          {activeTargetCmd.command.split('').map((ch, idx) => {
                            const typedCh = typed[idx];
                            let cls = 'text-slate-400';
                            if (typedCh !== undefined) {
                              cls =
                                typedCh === ch
                                  ? 'text-emerald-400 font-semibold'
                                  : 'bg-rose-500/30 text-rose-300 underline';
                            }
                            return (
                              <span key={idx} className={cls}>
                                {ch}
                              </span>
                            );
                          })}
                        </div>

                        <form onSubmit={handleCommandSubmit} className="flex items-center gap-2 pt-1">
                          <span className="shrink-0 font-mono text-sm font-semibold text-emerald-400">
                            &gt;
                          </span>
                          <input
                            ref={inputRef}
                            type="text"
                            value={typed}
                            onChange={(e) => {
                              setTyped(e.target.value);
                              if (errorHint) setErrorHint(null);
                            }}
                            placeholder="Tapez la commande ci-dessus..."
                            spellCheck={false}
                            autoComplete="off"
                            autoCapitalize="off"
                            autoFocus
                            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2.5 font-mono text-base text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none sm:px-3.5 sm:text-sm"
                          />
                          <button
                            type="submit"
                            className="min-h-[42px] shrink-0 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 sm:px-4"
                          >
                            Valider
                          </button>
                        </form>

                        {errorHint && (
                          <p className="text-xs font-medium text-rose-400">
                            Commande inexacte — {errorHint}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ACTIVE TERMINAL & INDICES ARENA */}
                  {phase === 'racing' && activeFormat === 'terminal' && activeTerminalTask && (
                    <div className="space-y-4">
                      {/* Anti-cheat lock banner */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                          <span>
                            Mode compétition sécurisé : l’assistant IA Lia est bloqué pendant toute la manche.
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          Validées : {completedCount}/{terminalTasks.length}
                        </span>
                      </div>

                      {/* Current Question + Hint Action */}
                      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                              Défi {completedCount + 1}/{terminalTasks.length}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {activeTerminalTask.category}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleShowTerminalHint}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                          >
                            <Lightbulb className="h-3.5 w-3.5" />
                            <span>
                              {revealedHintIds[activeTerminalTask.id]
                                ? 'Réafficher l’indice'
                                : 'Afficher l’indice sur le terminal'}
                            </span>
                          </button>
                        </div>

                        <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">
                          {activeTerminalTask.question}
                        </h3>

                        {/* Live step pills */}
                        <div className="flex flex-wrap gap-1.5">
                          {terminalTasks.map((t, idx) => {
                            const done = idx < completedCount;
                            const current = idx === completedCount;
                            return (
                              <span
                                key={t.id}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                  done
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : current
                                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200'
                                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                }`}
                              >
                                {done ? '✓' : `${idx + 1}.`} Étape {idx + 1}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* Embedded Competition Terminal */}
                      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-slate-100">
                        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-400">
                          <span className="font-mono">
                            Terminal Compétition ({duelVfs.currentUser}@linuxlab)
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Tapez <code className="text-amber-300">indice</code> pour un coup de pouce
                          </span>
                        </div>

                        <div
                          ref={terminalOutputRef}
                          onClick={() => terminalInputRef.current?.focus()}
                          className="terminal-scroll h-56 overflow-y-auto p-3.5 font-mono text-xs leading-relaxed space-y-2 cursor-text"
                        >
                          {terminalLog.length === 0 && (
                            <p className="text-slate-500">
                              Exécutez vos commandes Linux ici. Chaque étape réussie est comptabilisée automatiquement ; un contrôle <code className="text-sky-400">ls -la</code> vérifiera vos résultats à la fin.
                            </p>
                          )}
                          {terminalLog.map((item) => (
                            <div key={item.id} className="space-y-0.5">
                              {item.kind === 'hint' ? (
                                <div className="rounded border border-amber-700/60 bg-amber-950/50 px-2.5 py-1.5 text-amber-200">
                                  {item.output}
                                </div>
                              ) : item.kind === 'ok' ? (
                                <div className="font-semibold text-emerald-400">
                                  {item.output}
                                </div>
                              ) : (
                                <>
                                  <div className="break-all">
                                    <span className="mr-2 text-emerald-400">{item.prompt}</span>
                                    <span className="text-white">{item.command}</span>
                                  </div>
                                  {item.output && (
                                    <pre className="whitespace-pre-wrap text-slate-300">
                                      {item.output}
                                    </pre>
                                  )}
                                  {item.error && (
                                    <div className="text-rose-400">{item.error}</div>
                                  )}
                                </>
                              )}
                            </div>
                          ))}
                        </div>

                        {strictMatchState && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-900/60 px-3.5 py-2 text-[11px]">
                            <span
                              className={`font-medium ${
                                strictMatchState.status === 'exact'
                                  ? 'text-emerald-400'
                                  : strictMatchState.status === 'prefix'
                                    ? 'text-sky-300'
                                    : strictMatchState.status === 'mismatch'
                                      ? 'text-rose-400'
                                      : 'text-slate-400'
                              }`}
                            >
                              {strictMatchState.status === 'exact'
                                ? '✓ Validation stricte : solution exacte ! Appuyez sur Entrée pour valider.'
                                : strictMatchState.status === 'prefix'
                                  ? `Validation stricte en direct : saisie conforme (${strictMatchState.matchedPrefixLength}/${strictMatchState.expectedLength} car.)`
                                  : strictMatchState.status === 'mismatch'
                                    ? `✗ Validation stricte : écart détecté au caractère ${
                                        (strictMatchState.mismatchIndex ?? 0) + 1
                                      } (ou tapez ls / pwd / indice)`
                                    : `Validation stricte active : tapez exactement la solution attendue (${strictMatchState.expectedLength} car.)`}
                            </span>
                            <span className="font-mono text-slate-500 tabular-nums">
                              {strictMatchState.matchedPrefixLength}/{strictMatchState.expectedLength}
                            </span>
                          </div>
                        )}

                        <form
                          onSubmit={handleTerminalMissionSubmit}
                          className="flex items-center gap-2 border-t border-slate-800 bg-slate-900/90 px-3.5 py-2.5"
                        >
                          <span className="shrink-0 font-mono text-xs font-semibold text-emerald-400">
                            [{duelVfs.currentUser}@linuxlab]$
                          </span>
                          <input
                            ref={terminalInputRef}
                            type="text"
                            value={terminalInput}
                            onChange={(e) => setTerminalInput(e.target.value)}
                            onKeyDown={handleTerminalInputKeyDown}
                            placeholder="Tapez exactement la commande Linux attendue..."
                            spellCheck={false}
                            autoComplete="off"
                            autoCapitalize="off"
                            autoFocus
                            className="min-w-0 flex-1 bg-transparent font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none sm:text-sm"
                          />
                          <button
                            type="submit"
                            className="shrink-0 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                          >
                            Exécuter
                          </button>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* LOCAL HANDOFF BETWEEN J1 AND J2 */}
                  {phase === 'handoff' && mode === 'local' && p1Result && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-6 text-center space-y-4 dark:border-sky-800/70 dark:bg-sky-950/30">
                      <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
                      <div className="space-y-1">
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                          {p1Result.cheated
                            ? `${p1Name || 'Joueur 1'} — Triche détectée (IA utilisée)`
                            : `${p1Name || 'Joueur 1'} : ${p1Result.completedCount}/${activeCount} en ${formatRaceTime(p1Result.elapsedMs)} !`}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Erreurs : {p1Result.mistakes}. Passez l’écran à{' '}
                          <strong>{p2Name || 'Joueur 2'}</strong> pour la même série.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalTurn(2);
                          startCountdown();
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <Play className="h-4 w-4" />
                        <span>C’est parti pour {p2Name || 'Joueur 2'}</span>
                      </button>
                    </div>
                  )}

                  {/* FINISHED SCOREBOARD */}
                  {phase === 'finished' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-5 sm:p-6 dark:border-slate-800 dark:bg-slate-800/50">
                      {cheated && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                          <div>
                            <strong>Triche détectée :</strong> vous avez tenté d’utiliser l’assistant IA Lia pendant la compétition. Cette manche est invalidée et n’est pas comptabilisée comme victoire.
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                            <Trophy className="h-6 w-6" />
                          </div>
                          <div>
                            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                              {cheated
                                ? 'Manche invalidée — Vous n’avez pas gagné (triche IA)'
                                : activeFormat === 'terminal' &&
                                    terminalVerification &&
                                    !terminalVerification.allPassed
                                  ? 'Vérification échouée — Vous n’avez pas gagné'
                                  : mode === 'ai'
                                    ? timedOutLocally &&
                                      completedCount < activeCount &&
                                      aiState.completedCount > completedCount
                                      ? `${AI_SPEED_CONFIG[aiDifficulty].label} mène à la fin du minuteur !`
                                      : completedCount >= activeCount &&
                                          (aiState.totalMs === null ||
                                            (playerFinishMs ?? Infinity) <= aiState.totalMs)
                                        ? `Réussi ! Victoire avant ${AI_SPEED_CONFIG[aiDifficulty].label} !`
                                        : `${AI_SPEED_CONFIG[aiDifficulty].label} l’emporte cette fois !`
                                    : mode === 'local' && p1Result && p2Result
                                      ? p1Result.cheated && p2Result.cheated
                                        ? 'Aucun vainqueur — Triche détectée'
                                        : p1Result.completedCount !== p2Result.completedCount
                                          ? p1Result.completedCount > p2Result.completedCount
                                            ? `${p1Name || 'Joueur 1'} remporte la compétition !`
                                            : `${p2Name || 'Joueur 2'} remporte la compétition !`
                                          : p1Result.elapsedMs <= p2Result.elapsedMs
                                            ? `${p1Name || 'Joueur 1'} est le plus rapide !`
                                            : `${p2Name || 'Joueur 2'} est le plus rapide !`
                                      : onlineWinner
                                        ? onlineWinner.playerId === playerId
                                          ? `Réussi ! Vous êtes le premier à terminer !`
                                          : `${onlineWinner.name} remporte la compétition !`
                                        : 'Temps écoulé !'}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Votre score :{' '}
                              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {cheated ? 0 : completedCount}/{activeCount}
                              </span>{' '}
                              · Chrono :{' '}
                              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {formatDuelTimerMs(playerFinishMs ?? liveClockMs)}
                              </span>{' '}
                              · Erreurs : {mistakes}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectMode('leaderboard')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Award className="h-3.5 w-3.5 text-amber-500" />
                            <span>Meilleurs temps</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectMode('history')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <History className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                            <span>Historique</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleChallengeFriend}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            <span>Défier un ami</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const promptText =
                                activeFormat === 'quiz'
                                  ? `Explique-moi rapidement les notions clés de cette compétition Linux : ${questions
                                      .slice(0, 5)
                                      .map((q) => q.commandSnippet || q.choices[q.correctIndex])
                                      .join(', ')}.`
                                  : activeFormat === 'terminal'
                                    ? `Explique-moi les commandes utiles pour réussir ces défis Linux : ${terminalTasks
                                        .map((t) => t.question)
                                        .join(' | ')}.`
                                    : `Explique-moi rapidement le rôle de ces 5 commandes : ${commands
                                        .map((c) => `\`${c.command}\``)
                                        .join(', ')}.`;
                              onAskLia(promptText, {
                                title: 'Révision Compétition Linux',
                                prompt: 'Questions & commandes de la compétition',
                              });
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                            <span>Réviser avec Lia</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (mode === 'online') {
                                void handleOnlineRematch();
                              } else {
                                handleStartAiOrLocal();
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Nouvelle manche</span>
                          </button>
                        </div>
                      </div>

                      {/* Terminal Verification & LS Result Comparison */}
                      {activeFormat === 'terminal' && terminalVerification && (
                        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                              Contrôle final & exemple <code className="font-mono">ls</code>
                            </h4>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                                terminalVerification.allPassed && !cheated
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                              }`}
                            >
                              {terminalVerification.allPassed && !cheated
                                ? 'Vrai — Tous les critères sont respectés'
                                : 'Faux — Critères non respectés'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-200">
                              <div className="mb-1.5 text-[11px] font-semibold text-sky-400">
                                Votre sortie réelle : $ {terminalVerification.lsCommand}
                              </div>
                              <pre className="terminal-scroll max-h-44 overflow-auto whitespace-pre-wrap text-[11px] leading-relaxed text-emerald-300">
                                {terminalVerification.lsOutput}
                              </pre>
                            </div>

                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 dark:border-slate-800 dark:bg-slate-950/60">
                              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                Exemples attendus & vérification de chaque objectif :
                              </div>
                              <div className="space-y-1.5">
                                {terminalVerification.rows.map(({ task, passed }, idx) => (
                                  <div
                                    key={task.id}
                                    className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                                  >
                                    <div className="flex items-center justify-between gap-2 font-semibold">
                                      <span className="text-slate-900 dark:text-slate-100">
                                        {idx + 1}. {task.question}
                                      </span>
                                      <span
                                        className={
                                          passed
                                            ? 'shrink-0 text-emerald-600 dark:text-emerald-400'
                                            : 'shrink-0 text-rose-600 dark:text-rose-400'
                                        }
                                      >
                                        {passed ? 'Vrai ✓' : 'Faux ✗'}
                                      </span>
                                    </div>
                                    <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                      Exemple ls : {task.expectedLsExample}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Classement final de la manche */}
                      {finishedParticipants.length > 0 && (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                          <div className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-800 dark:text-slate-200">
                            Classement de la manche
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                  <th className="px-4 py-2">Rang</th>
                                  <th className="px-4 py-2">Participant</th>
                                  <th className="px-4 py-2 text-right">Temps mis</th>
                                  <th className="px-4 py-2 text-right">Score final</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                {finishedParticipants.map((p) => (
                                  <tr
                                    key={`final-${p.rank}-${p.name}`}
                                    className={
                                      p.isWinner
                                        ? 'bg-amber-50/50 dark:bg-amber-950/20'
                                        : undefined
                                    }
                                  >
                                    <td className="px-4 py-2.5 font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200">
                                      <span className="inline-flex items-center gap-1.5">
                                        {p.rank === 1 && p.isWinner && (
                                          <Crown className="h-3.5 w-3.5 text-amber-500" />
                                        )}
                                        <span>#{p.rank}</span>
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                                      {p.name}
                                      {p.isSelf && (
                                        <span className="ml-1.5 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                                          (vous)
                                        </span>
                                      )}
                                      {p.cheated && (
                                        <span className="ml-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                          · Triche IA
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums dark:text-slate-300">
                                      {p.cheated
                                        ? 'Disqualifié'
                                        : p.elapsedMs !== null
                                          ? formatRaceTime(p.elapsedMs)
                                          : 'Non terminé'}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                      {p.score}/{p.total}
                                      {p.mistakes > 0 && (
                                        <span className="ml-1.5 text-[11px] font-normal text-rose-600 dark:text-rose-400">
                                          · {p.mistakes} err.
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {activeFormat === 'quiz' && (
                        <div className="space-y-2 border-t border-slate-200/80 pt-4 dark:border-slate-700/70">
                          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Corrigé rapide des questions
                          </h4>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {questions.map((q, idx) => (
                              <div
                                key={q.id}
                                className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1 dark:border-slate-700 dark:bg-slate-900"
                              >
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {idx + 1}. {q.commandSnippet ? `$ ${q.commandSnippet}` : q.question}
                                </div>
                                <div className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  → {q.choices[q.correctIndex]}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {q.explanation}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
