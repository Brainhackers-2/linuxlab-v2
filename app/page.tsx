'use client';

import React, {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, BookOpen, Terminal as TerminalIcon, CheckSquare, Sparkles, GraduationCap, Lock, Monitor } from 'lucide-react';
import TopNav, { AppTab } from '@/components/TopNav';
import LinuxTerminal, { TerminalEntry } from '@/components/LinuxTerminal';
import DailyChallengeCard from '@/components/DailyChallengeCard';
import UserStatsBar from '@/components/UserStatsBar';
import CourseReader from '@/components/CourseReader';
import ExercisesWorkbench from '@/components/ExercisesWorkbench';
import CommandAtlas from '@/components/CommandAtlas';
import type { SimulatorLabTab } from '@/components/SimulatorsView';
import type { UbuntuAppId } from '@/components/ubuntu/types';
import CommandPaletteModal from '@/components/CommandPaletteModal';
import ToastStack, { AppToastItem } from '@/components/ToastStack';
import BadgesModal from '@/components/BadgesModal';
import SessionSummaryModal, { SessionSummaryData } from '@/components/SessionSummaryModal';
import SettingsModal from '@/components/SettingsModal';
import ExpressQuizCard from '@/components/ExpressQuizCard';
import OfflineIndicator from '@/components/OfflineIndicator';
import { PWAInstallBanner } from '@/components/PWAInstallButton';
import LearningSpotlight from '@/components/LearningSpotlight';
import MembershipGateModal from '@/components/MembershipGateModal';
import { useAuth } from '@/components/AuthProvider';

const SimulatorsView = dynamic(() => import('@/components/SimulatorsView'), { ssr: false });
const UbuntuDesktop = dynamic(() => import('@/components/ubuntu/UbuntuDesktop'), { ssr: false });
const ExamModal = dynamic(() => import('@/components/ExamModal'), { ssr: false });
const DuelModal = dynamic(() => import('@/components/DuelModal'), { ssr: false });
const MemberLeaderboardView = dynamic(() => import('@/components/MemberLeaderboardView'), { ssr: false });
const AdminDashboardView = dynamic(() => import('@/components/AdminDashboardView'), { ssr: false });
import AssistantPanel, {
  AssistantContext,
  AssistantMessage,
} from '@/components/AssistantPanel';
import {
  createInitialVfs,
  executeCommandLine,
  cancelPendingAuth,
  VfsState,
} from '@/lib/linux/vfs';
import { useThemeMode, applyThemeToDom } from '@/lib/theme';
import { EXERCISE_SERIES } from '@/lib/data/exercises';
import { COURSE_MODULES } from '@/lib/data/courses';
import {
  BADGE_DEFINITIONS,
  evaluateBadges,
} from '@/lib/data/badges';
import {
  DailyDifficulty,
  getDailyChallengeForDate,
  getMsUntilNextDay,
  formatCountdown,
} from '@/lib/data/dailyChallenge';
import {
  subscribeUserStats,
  getUserStatsSnapshot,
  getServerUserStatsSnapshot,
  recordSuccessfulCommand,
  addTerminalSeconds,
  flushUserStats,
} from '@/lib/stats';
import {
  playCommandSuccessSound,
  playBadgeUnlockSound,
} from '@/lib/sound';
import {
  usePersistedTerminalSession,
  updateTerminalSession,
  getTerminalSessionSnapshot,
} from '@/lib/linux/persistence';

function subscribeClock(callback: () => void) {
  const id = setInterval(callback, 1000);
  return () => clearInterval(id);
}

function getClientSecondSnapshot(): number {
  return Math.floor(Date.now() / 1000) * 1000;
}

function getServerSecondSnapshot(): number {
  return 0;
}

let solvedDailyCache: string | null = null;
const solvedDailyListeners = new Set<() => void>();

function subscribeDailySolved(cb: () => void) {
  solvedDailyListeners.add(cb);
  return () => {
    solvedDailyListeners.delete(cb);
  };
}

function getDailySolvedSnapshot(): string | null {
  if (typeof window === 'undefined') return null;
  if (solvedDailyCache === null) {
    try {
      solvedDailyCache = window.localStorage.getItem('linuxlab-daily-solved-date') || '';
    } catch {
      solvedDailyCache = '';
    }
  }
  return solvedDailyCache || null;
}

function getServerDailySolvedSnapshot(): string | null {
  return null;
}

function markDailySolvedInStore(dateKey: string) {
  solvedDailyCache = dateKey;
  try {
    window.localStorage.setItem('linuxlab-daily-solved-date', dateKey);
  } catch {
    // ignore storage errors
  }
  solvedDailyListeners.forEach((cb) => cb());
}

const INITIAL_LIA_WELCOME: AssistantMessage = {
  id: 'lia-welcome',
  role: 'assistant',
  content:
    "Bonjour ! Je suis **Lia**, votre expert GNU/Linux.\n\nJe connais tout votre programme (cours de M. Sow, système/inodes/processus, TP0, TP PROJET, recherche `find`/`grep`, permissions & comptes) et je vois votre terminal en direct.\n\nPosez-moi une question sur une notion, demandez-moi de débloquer un exercice ou de vous générer un nouveau défi sur mesure !",
};

function getPromptForHistory(state: VfsState): string {
  const home = state.env.HOME || `/home/${state.currentUser}`;
  const shortDir =
    state.cwd === home
      ? '~'
      : state.cwd === '/'
        ? '/'
        : state.cwd.split('/').filter(Boolean).pop() || state.cwd;
  const symbol = state.currentUser === 'root' ? '#' : '$';
  return `[${state.currentUser}@linuxlab ${shortDir}]${symbol}`;
}

export default function HomePage() {
  const [theme, toggleTheme] = useThemeMode();
  const [activeTab, setActiveTab] = useState<AppTab>('terminal');
  const [lastMainTab, setLastMainTab] = useState<AppTab>('terminal');
  const session = usePersistedTerminalSession();
  const {
    vfs,
    entries,
    solvedStepIds,
    exploredModuleIds,
    completedModules,
    hasUsedRoot,
  } = session;
  const [prefillCommand, setPrefillCommand] = useState<string | null>(null);
  const [examOpen, setExamOpen] = useState(false);
  const [badgesOpen, setBadgesOpen] = useState(false);
  const [duelOpen, setDuelOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [simulatorInitialLab, setSimulatorInitialLab] = useState<SimulatorLabTab>('permissions');
  const [simulatorKey, setSimulatorKey] = useState(0);
  const [ubuntuInitialApp, setUbuntuInitialApp] = useState<UbuntuAppId | undefined>(undefined);
  const [desktopKey, setDesktopKey] = useState(0);
  const [courseInitialModuleId, setCourseInitialModuleId] = useState<string | undefined>(undefined);
  const [courseKey, setCourseKey] = useState(0);
  const [exerciseInitialSeriesId, setExerciseInitialSeriesId] = useState<string | undefined>(undefined);
  const [exerciseKey, setExerciseKey] = useState(0);
  const [atlasInitialQuery, setAtlasInitialQuery] = useState<string | undefined>(undefined);
  const [atlasKey, setAtlasKey] = useState(0);
  const [inviteRoomCode, setInviteRoomCode] = useState<string | null>(null);
  const [isCompetitionActive, setIsCompetitionActive] = useState(false);
  const [competitionCheatSignal, setCompetitionCheatSignal] = useState(0);
  const [toasts, setToasts] = useState<AppToastItem[]>([]);
  const [terminalFocusSignal, setTerminalFocusSignal] = useState(0);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [learningMode, setLearningMode] = useState(false);
  const [trainingMode, setTrainingMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sessionSummary, setSessionSummary] = useState<SessionSummaryData | null>(null);
  const [liaMessages, setLiaMessages] = useState<AssistantMessage[]>(() => {
    if (typeof window === 'undefined') return [INITIAL_LIA_WELCOME];
    try {
      const raw = window.localStorage.getItem('linuxlab-lia-history');
      if (!raw) return [INITIAL_LIA_WELCOME];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) return [INITIAL_LIA_WELCOME];
      const valid = parsed.filter(
        (m): m is AssistantMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof (m as AssistantMessage).id === 'string' &&
          ((m as AssistantMessage).role === 'user' || (m as AssistantMessage).role === 'assistant') &&
          typeof (m as AssistantMessage).content === 'string'
      );
      return valid.length > 0 ? valid.slice(-30) : [INITIAL_LIA_WELCOME];
    } catch {
      return [INITIAL_LIA_WELCOME];
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(
        'linuxlab-lia-history',
        JSON.stringify(liaMessages.slice(-30))
      );
    } catch {
      // ignore storage errors
    }
  }, [liaMessages]);
  const [liaLoading, setLiaLoading] = useState(false);
  const [liaError, setLiaError] = useState<string | null>(null);
  const [liaExerciseMeta, setLiaExerciseMeta] = useState<{ title?: string; prompt?: string }>({});
  const [dailyDifficulty, setDailyDifficulty] = useState<DailyDifficulty>('Intermédiaire');
  const [selectionAsk, setSelectionAsk] = useState<{
    text: string;
    top: number;
    left: number;
  } | null>(null);
  const selectionBtnRef = useRef<HTMLButtonElement>(null);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const toastSeqRef = useRef<number>(0);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  const {
    user,
    isApproved,
    isAdmin,
    visitorExpired,
    dailyLockout,
    isBlocked,
    isSessionEnded,
    notifications,
  } = useAuth();
  const gateLocked =
    isBlocked ||
    isSessionEnded ||
    Boolean(dailyLockout) ||
    visitorExpired ||
    Boolean(user && !isApproved) ||
    authModalOpen;

  const userStats = useSyncExternalStore(
    subscribeUserStats,
    getUserStatsSnapshot,
    getServerUserStatsSnapshot
  );

  const clockMs = useSyncExternalStore(
    subscribeClock,
    getClientSecondSnapshot,
    getServerSecondSnapshot
  );
  const solvedDailyKey = useSyncExternalStore(
    subscribeDailySolved,
    getDailySolvedSnapshot,
    getServerDailySolvedSnapshot
  );

  const dailyChallenge = useMemo(() => {
    if (clockMs === 0) return null;
    return getDailyChallengeForDate(new Date(clockMs));
  }, [clockMs]);

  const dailyCountdown = useMemo(() => {
    if (clockMs === 0) return '--h --m --s';
    return formatCountdown(getMsUntilNextDay(new Date(clockMs)));
  }, [clockMs]);

  const isDailySolved = Boolean(
    dailyChallenge && solvedDailyKey === dailyChallenge.dateKey
  );

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const syncViewport = () => {
      const mobile = mq.matches;
      setIsMobileViewport(mobile);
      if (mobile) {
        setActiveTab((prev) => (prev === 'desktop' ? 'terminal' : prev));
      }
    };
    const rafId = requestAnimationFrame(syncViewport);
    mq.addEventListener('change', syncViewport);
    return () => {
      cancelAnimationFrame(rafId);
      mq.removeEventListener('change', syncViewport);
    };
  }, []);

  useEffect(() => {
    const handleMouseUp = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          selectionBtnRef.current?.contains(target))
      ) {
        return;
      }

      if (isCompetitionActive) {
        setSelectionAsk(null);
        return;
      }

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelectionAsk(null);
        return;
      }

      const selectedText = sel.toString().replace(/\s+/g, ' ').trim();
      if (selectedText.length < 2 || selectedText.length > 140) {
        setSelectionAsk(null);
        return;
      }

      if (sel.rangeCount === 0) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setSelectionAsk(null);
        return;
      }

      const top = rect.top > 56 ? rect.top - 44 : rect.bottom + 8;
      const left = Math.min(
        window.innerWidth - 230,
        Math.max(8, rect.left + rect.width / 2 - 110)
      );

      setSelectionAsk({ text: selectedText, top, left });
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (selectionBtnRef.current && target && selectionBtnRef.current.contains(target)) {
        return;
      }
      setSelectionAsk(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (gateLocked) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSelectionAsk(null);
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setSelectionAsk(null);
        setCommandPaletteOpen(false);
        if (isCompetitionActive) {
          setCompetitionCheatSignal((n) => n + 1);
          setLiaError(
            "Triche détectée : l'assistant IA Lia est interdit pendant les compétitions."
          );
          return;
        }
        setAssistantOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        setSelectionAsk(null);
        setCommandPaletteOpen(false);
        setBadgesOpen(false);
        setExamOpen(false);
        setDuelOpen(false);
        setSettingsOpen(false);
        setSessionSummary(null);
        setAssistantOpen(false);
      }
    };

    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCompetitionActive, gateLocked]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const duelCode = params.get('duel')?.trim().toUpperCase();
    if (!duelCode) return;
    const id = requestAnimationFrame(() => {
      setInviteRoomCode(duelCode);
      setDuelOpen(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const isTerminalContext =
      activeTab === 'terminal' ||
      activeTab === 'exercices' ||
      activeTab === 'desktop' ||
      duelOpen;
    if (!isTerminalContext) return;

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        addTerminalSeconds(1);
      }
    }, 1000);

    const handleVisibilityOrUnload = () => {
      flushUserStats();
    };
    window.addEventListener('pagehide', handleVisibilityOrUnload);
    document.addEventListener('visibilitychange', handleVisibilityOrUnload);

    return () => {
      clearInterval(timer);
      flushUserStats();
      window.removeEventListener('pagehide', handleVisibilityOrUnload);
      document.removeEventListener('visibilitychange', handleVisibilityOrUnload);
    };
  }, [activeTab, duelOpen]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<AppToastItem, 'id'>, durationMs = 4800) => {
      toastSeqRef.current += 1;
      const id = `toast-${toastSeqRef.current}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  useEffect(() => {
    if (notifications.length === 0) return;
    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = new Set(notifications.map((n) => n.id));
      return;
    }
    const fresh = notifications.filter(
      (n) => !n.is_read && !seenNotifIdsRef.current!.has(n.id)
    );
    notifications.forEach((n) => seenNotifIdsRef.current!.add(n.id));
    if (fresh.length === 0) return;

    const rafId = requestAnimationFrame(() => {
      fresh.slice(0, 2).forEach((n) => {
        pushToast({
          kind:
            n.type === 'membership_approved'
              ? 'tp_step'
              : n.type === 'report_sent'
                ? 'module'
                : 'daily',
          kicker: n.type === 'membership_submitted' ? 'Administration' : 'Notification membre',
          title: n.title,
          subtitle: n.message,
          actionLabel: n.type === 'membership_submitted' && isAdmin ? 'Gérer' : undefined,
          onAction:
            n.type === 'membership_submitted' && isAdmin
              ? () => setActiveTab('admin')
              : undefined,
        });
      });
    });
    return () => cancelAnimationFrame(rafId);
  }, [notifications, pushToast, isAdmin]);

  const totalSteps = useMemo(
    () => EXERCISE_SERIES.reduce((acc, s) => acc + s.steps.length, 0),
    []
  );

  const seriesStepsMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const s of EXERCISE_SERIES) {
      map[s.id] = s.steps.map((st) => st.id);
    }
    return map;
  }, []);

  const evaluatedBadges = useMemo(
    () =>
      evaluateBadges(
        {
          solvedStepIds,
          exploredModuleIds,
          completedModuleIds: completedModules,
          hasUsedRoot,
          totalSteps,
          totalModules: COURSE_MODULES.length,
        },
        seriesStepsMap
      ),
    [solvedStepIds, exploredModuleIds, completedModules, hasUsedRoot, totalSteps, seriesStepsMap]
  );

  const unlockedBadgesCount = useMemo(
    () => evaluatedBadges.filter((b) => b.unlocked).length,
    [evaluatedBadges]
  );

  const triggerBadgeCheck = useCallback(
    (
      prevState: {
        solvedStepIds: string[];
        exploredModuleIds: string[];
        completedModuleIds: string[];
        hasUsedRoot: boolean;
      },
      nextState: {
        solvedStepIds: string[];
        exploredModuleIds: string[];
        completedModuleIds: string[];
        hasUsedRoot: boolean;
      }
    ): boolean => {
      const prevIds = new Set(
        evaluateBadges(
          { ...prevState, totalSteps, totalModules: COURSE_MODULES.length },
          seriesStepsMap
        )
          .filter((item) => item.unlocked)
          .map((item) => item.badge.id)
      );
      const nextEval = evaluateBadges(
        { ...nextState, totalSteps, totalModules: COURSE_MODULES.length },
        seriesStepsMap
      );
      const newlyUnlocked = nextEval.filter(
        (item) => item.unlocked && !prevIds.has(item.badge.id)
      );
      if (newlyUnlocked.length > 0) {
        playBadgeUnlockSound();
        newlyUnlocked.slice(0, 2).forEach((item) => {
          pushToast({
            kind: 'badge',
            kicker: 'Nouveau badge débloqué',
            title: item.badge.title,
            subtitle: item.badge.subtitle,
            actionLabel: 'Voir',
            onAction: () => setBadgesOpen(true),
          });
        });
        return true;
      }
      return false;
    },
    [seriesStepsMap, totalSteps, pushToast]
  );

  const handleSelectTab = useCallback(
    (tab: AppTab) => {
      if (tab === 'desktop' && typeof window !== 'undefined' && window.innerWidth < 768) {
        setLastMainTab('terminal');
        setActiveTab('terminal');
        return;
      }
      if (tab !== 'desktop') {
        setLastMainTab(tab);
      }
      setActiveTab(tab);
      if (tab === 'cours' && COURSE_MODULES.length > 0) {
        const current = getTerminalSessionSnapshot();
        const firstId = COURSE_MODULES[0].id;
        if (!current.exploredModuleIds.includes(firstId)) {
          const nextExplored = [...current.exploredModuleIds, firstId];
          updateTerminalSession((prev) => ({
            ...prev,
            exploredModuleIds: nextExplored,
          }));
          triggerBadgeCheck(
            {
              solvedStepIds: current.solvedStepIds,
              exploredModuleIds: current.exploredModuleIds,
              completedModuleIds: current.completedModules,
              hasUsedRoot: current.hasUsedRoot,
            },
            {
              solvedStepIds: current.solvedStepIds,
              exploredModuleIds: nextExplored,
              completedModuleIds: current.completedModules,
              hasUsedRoot: current.hasUsedRoot,
            }
          );
        }
      }
    },
    [triggerBadgeCheck]
  );

  const handleExploreModule = useCallback(
    (moduleId: string) => {
      const current = getTerminalSessionSnapshot();
      if (current.exploredModuleIds.includes(moduleId)) return;
      const nextExplored = [...current.exploredModuleIds, moduleId];
      updateTerminalSession((prev) => ({
        ...prev,
        exploredModuleIds: nextExplored,
      }));
      triggerBadgeCheck(
        {
          solvedStepIds: current.solvedStepIds,
          exploredModuleIds: current.exploredModuleIds,
          completedModuleIds: current.completedModules,
          hasUsedRoot: current.hasUsedRoot,
        },
        {
          solvedStepIds: current.solvedStepIds,
          exploredModuleIds: nextExplored,
          completedModuleIds: current.completedModules,
          hasUsedRoot: current.hasUsedRoot,
        }
      );
    },
    [triggerBadgeCheck]
  );

  const handleExecuteCommand = useCallback(
    (rawCommand: string) => {
      const current = getTerminalSessionSnapshot();
      const activeAuth = current.vfs.pendingAuth;
      const promptUsed = activeAuth ? activeAuth.prompt : getPromptForHistory(current.vfs);
      const res = executeCommandLine(rawCommand, current.vfs);

      const newEntry: TerminalEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt: promptUsed,
        command: activeAuth ? (rawCommand.length > 0 ? '••••••••' : '') : rawCommand,
        output: res.output,
        error: res.error,
      };

      const isValidCommand = !activeAuth && !res.error && rawCommand.trim().length > 0;
      if (isValidCommand) {
        recordSuccessfulCommand(1, rawCommand);
      }

      const nextRoot = current.hasUsedRoot || res.nextState.currentUser === 'root';

      // Evaluate live exercise validations
      const cmdForValidation = activeAuth ? activeAuth.pendingCommand || '' : rawCommand;
      const newlySolved: string[] = [];
      for (const series of EXERCISE_SERIES) {
        for (const step of series.steps) {
          if (step.validate && step.validate(res.nextState, cmdForValidation)) {
            newlySolved.push(step.id);
          }
        }
      }

      const trulyNewStepIds = newlySolved.filter(
        (id) => !current.solvedStepIds.includes(id)
      );

      const nextSolved =
        trulyNewStepIds.length > 0
          ? Array.from(new Set([...current.solvedStepIds, ...trulyNewStepIds]))
          : current.solvedStepIds;

      updateTerminalSession((prev) => ({
        ...prev,
        vfs: res.nextState,
        entries: res.clear ? [] : [...prev.entries, newEntry],
        solvedStepIds: nextSolved,
        hasUsedRoot: nextRoot,
      }));

      // Push TP step / series completion toast notifications
      if (trulyNewStepIds.length > 0) {
        const newSet = new Set(trulyNewStepIds);
        for (const series of EXERCISE_SERIES) {
          const matchedInSeries = series.steps.filter((st) => newSet.has(st.id));
          if (matchedInSeries.length === 0) continue;

          const wasSeriesComplete = series.steps.every((st) =>
            current.solvedStepIds.includes(st.id)
          );
          const isSeriesCompleteNow = series.steps.every((st) =>
            nextSolved.includes(st.id)
          );
          const solvedInSeriesCount = series.steps.filter((st) =>
            nextSolved.includes(st.id)
          ).length;

          if (!wasSeriesComplete && isSeriesCompleteNow) {
            pushToast({
              kind: 'tp_series',
              kicker: 'Série de TP terminée !',
              title: series.title,
              subtitle: `${series.steps.length}/${series.steps.length} étapes validées avec succès`,
              actionLabel: activeTab !== 'exercices' ? 'Voir TP' : undefined,
              onAction:
                activeTab !== 'exercices' ? () => setActiveTab('exercices') : undefined,
            });
          } else {
            const firstStep = matchedInSeries[0];
            pushToast({
              kind: 'tp_step',
              kicker:
                matchedInSeries.length > 1
                  ? `${matchedInSeries.length} étapes de TP réussies !`
                  : 'Travaux Pratiques · Étape réussie',
              title: firstStep.prompt,
              subtitle: `${series.title} (${solvedInSeriesCount}/${series.steps.length})`,
              actionLabel: activeTab !== 'exercices' ? 'Voir TP' : undefined,
              onAction:
                activeTab !== 'exercices' ? () => setActiveTab('exercices') : undefined,
            });
          }
        }
      }

      let badgeUnlocked = false;
      if (trulyNewStepIds.length > 0 || nextRoot !== current.hasUsedRoot) {
        badgeUnlocked = triggerBadgeCheck(
          {
            solvedStepIds: current.solvedStepIds,
            exploredModuleIds: current.exploredModuleIds,
            completedModuleIds: current.completedModules,
            hasUsedRoot: current.hasUsedRoot,
          },
          {
            solvedStepIds: nextSolved,
            exploredModuleIds: current.exploredModuleIds,
            completedModuleIds: current.completedModules,
            hasUsedRoot: nextRoot,
          }
        );
      }

      const authSucceeded = Boolean(activeAuth && !res.error && rawCommand.length > 0);
      if ((isValidCommand || authSucceeded) && !badgeUnlocked) {
        playCommandSuccessSound();
      }

      if (
        dailyChallenge &&
        solvedDailyKey !== dailyChallenge.dateKey &&
        dailyChallenge.challenge.validate(res.nextState, cmdForValidation)
      ) {
        markDailySolvedInStore(dailyChallenge.dateKey);
        pushToast({
          kind: 'daily',
          kicker: 'Défi du jour réussi !',
          title: dailyChallenge.challenge.categoryLabel,
          subtitle: dailyChallenge.challenge.prompt,
        });
      }

      if (res.exit) {
        setSessionSummary({
          reason: 'close',
          commands: res.nextState.history.slice(-5),
          allCommands: [...res.nextState.history],
          modifiedFiles: res.nextState.recentModifiedFiles || [],
          user: res.nextState.currentUser,
          cwd: res.nextState.cwd,
        });
      }

      return res.nextState;
    },
    [triggerBadgeCheck, dailyChallenge, solvedDailyKey, pushToast, activeTab]
  );

  const handleCancelAuth = useCallback(() => {
    const current = getTerminalSessionSnapshot();
    if (!current.vfs.pendingAuth) return;
    const promptUsed = current.vfs.pendingAuth.prompt;
    const res = cancelPendingAuth(current.vfs);
    const cancelEntry: TerminalEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      prompt: promptUsed,
      command: '^C',
      output: '',
    };
    updateTerminalSession((prev) => ({
      ...prev,
      vfs: res.nextState,
      entries: [...prev.entries, cancelEntry],
    }));
  }, []);

  const handleClearTerminal = useCallback(() => {
    updateTerminalSession((prev) => ({
      ...prev,
      entries: [],
    }));
  }, []);

  const handleResetVfs = useCallback(() => {
    const current = getTerminalSessionSnapshot();
    setSessionSummary({
      reason: 'reset',
      commands: current.vfs.history.slice(-5),
      allCommands: [...current.vfs.history],
      modifiedFiles: current.vfs.recentModifiedFiles || [],
      user: current.vfs.currentUser,
      cwd: current.vfs.cwd,
    });
    updateTerminalSession((prev) => ({
      ...prev,
      vfs: createInitialVfs(),
      entries: [
        {
          id: `reset-${Date.now()}`,
          prompt: '[etudiant@linuxlab ~]$',
          command: 'echo "Système de fichiers réinitialisé"',
          output: 'Système de fichiers réinitialisé',
        },
      ],
    }));
  }, []);

  const handleUpdateVfs = useCallback((nextVfs: VfsState) => {
    updateTerminalSession((prev) => ({
      ...prev,
      vfs: nextVfs,
    }));
  }, []);

  const handleCloseTerminal = useCallback(() => {
    const current = getTerminalSessionSnapshot();
    setSessionSummary({
      reason: 'close',
      commands: current.vfs.history.slice(-5),
      allCommands: [...current.vfs.history],
      modifiedFiles: current.vfs.recentModifiedFiles || [],
      user: current.vfs.currentUser,
      cwd: current.vfs.cwd,
    });
  }, []);

  const handleToggleStepSolved = useCallback(
    (stepId: string) => {
      const current = getTerminalSessionSnapshot();
      const wasSolved = current.solvedStepIds.includes(stepId);
      const nextSolved = wasSolved
        ? current.solvedStepIds.filter((id) => id !== stepId)
        : [...current.solvedStepIds, stepId];
      updateTerminalSession((prev) => ({
        ...prev,
        solvedStepIds: nextSolved,
      }));

      if (!wasSolved) {
        for (const series of EXERCISE_SERIES) {
          const step = series.steps.find((st) => st.id === stepId);
          if (!step) continue;
          const isSeriesCompleteNow = series.steps.every((st) =>
            nextSolved.includes(st.id)
          );
          const solvedInSeriesCount = series.steps.filter((st) =>
            nextSolved.includes(st.id)
          ).length;

          if (isSeriesCompleteNow) {
            pushToast({
              kind: 'tp_series',
              kicker: 'Série de TP terminée !',
              title: series.title,
              subtitle: `${series.steps.length}/${series.steps.length} étapes validées avec succès`,
            });
          } else {
            pushToast({
              kind: 'tp_step',
              kicker: 'Travaux Pratiques · Étape validée',
              title: step.prompt,
              subtitle: `${series.title} (${solvedInSeriesCount}/${series.steps.length})`,
            });
          }
          break;
        }
      }

      const unlocked = triggerBadgeCheck(
        {
          solvedStepIds: current.solvedStepIds,
          exploredModuleIds: current.exploredModuleIds,
          completedModuleIds: current.completedModules,
          hasUsedRoot: current.hasUsedRoot,
        },
        {
          solvedStepIds: nextSolved,
          exploredModuleIds: current.exploredModuleIds,
          completedModuleIds: current.completedModules,
          hasUsedRoot: current.hasUsedRoot,
        }
      );
      if (!wasSolved && !unlocked) {
        playCommandSuccessSound();
      }
    },
    [triggerBadgeCheck, pushToast]
  );

  const handleDrillSolved = useCallback(
    (drillTitle: string, round: number) => {
      playCommandSuccessSound();
      pushToast({
        kind: 'tp_step',
        kicker: `Répétition TP · Manche #${round}`,
        title: 'Défi pratique réussi !',
        subtitle: drillTitle,
      });
    },
    [pushToast]
  );

  const handleToggleModuleComplete = useCallback(
    (moduleId: string) => {
      const current = getTerminalSessionSnapshot();
      const wasCompleted = current.completedModules.includes(moduleId);
      const nextCompleted = wasCompleted
        ? current.completedModules.filter((id) => id !== moduleId)
        : [...current.completedModules, moduleId];
      const nextExplored = current.exploredModuleIds.includes(moduleId)
        ? current.exploredModuleIds
        : [...current.exploredModuleIds, moduleId];

      updateTerminalSession((prev) => ({
        ...prev,
        completedModules: nextCompleted,
        exploredModuleIds: nextExplored,
      }));

      if (!wasCompleted) {
        const mod = COURSE_MODULES.find((m) => m.id === moduleId);
        if (mod) {
          const allDone = nextCompleted.length >= COURSE_MODULES.length;
          pushToast({
            kind: 'module',
            kicker: allDone ? 'Programme complet terminé !' : 'Module de cours terminé !',
            title: `${mod.number} · ${mod.title}`,
            subtitle: `${nextCompleted.length}/${COURSE_MODULES.length} modules maîtrisés`,
            actionLabel: 'Faire les TP',
            onAction: () => setActiveTab('exercices'),
          });
        }
      }

      const unlocked = triggerBadgeCheck(
        {
          solvedStepIds: current.solvedStepIds,
          exploredModuleIds: current.exploredModuleIds,
          completedModuleIds: current.completedModules,
          hasUsedRoot: current.hasUsedRoot,
        },
        {
          solvedStepIds: current.solvedStepIds,
          exploredModuleIds: nextExplored,
          completedModuleIds: nextCompleted,
          hasUsedRoot: current.hasUsedRoot,
        }
      );
      if (!wasCompleted && !unlocked) {
        playCommandSuccessSound();
      }
    },
    [triggerBadgeCheck, pushToast]
  );

  const handleRunFromReference = useCallback(
    (command: string) => {
      handleSelectTab('terminal');
      setPrefillCommand(command);
      handleExecuteCommand(command);
      setPrefillCommand(null);
    },
    [handleSelectTab, handleExecuteCommand]
  );

  const handleConsumePrefill = useCallback(() => {
    setPrefillCommand(null);
  }, []);

  const lastEntry = entries[entries.length - 1];
  const assistantContext: AssistantContext = useMemo(
    () => ({
      activeTab,
      currentCwd: vfs.cwd,
      currentUser: vfs.currentUser,
      activeExerciseTitle: liaExerciseMeta.title,
      activeExercisePrompt: liaExerciseMeta.prompt,
      lastCommand: lastEntry?.command,
      lastError: lastEntry?.error,
      dailyDifficulty,
    }),
    [activeTab, vfs.cwd, vfs.currentUser, liaExerciseMeta, lastEntry, dailyDifficulty]
  );

  const sendLiaMessage = useCallback(
    async (
      text: string,
      overrideMeta?: { title?: string; prompt?: string; dailyDifficulty?: DailyDifficulty }
    ) => {
      const clean = text.trim();
      if (!clean || liaLoading) return;

      if (isCompetitionActive) {
        setCompetitionCheatSignal((n) => n + 1);
        setLiaError(
          "Triche détectée : l'assistant IA Lia est interdit pendant les compétitions."
        );
        return;
      }

      setLiaError(null);
      const userMsg: AssistantMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: clean,
      };
      const nextHistory = [...liaMessages, userMsg];
      setLiaMessages(nextHistory);
      setLiaLoading(true);

      const ctxToSend: AssistantContext = {
        ...assistantContext,
        activeExerciseTitle: overrideMeta?.title ?? assistantContext.activeExerciseTitle,
        activeExercisePrompt: overrideMeta?.prompt ?? assistantContext.activeExercisePrompt,
        dailyDifficulty: overrideMeta?.dailyDifficulty ?? assistantContext.dailyDifficulty,
      };

      try {
        const apiMessages = nextHistory
          .filter((m) => m.id !== 'lia-welcome')
          .map((m) => ({ role: m.role, content: m.content }));

        const { getSupabaseClient } = await import('@/lib/supabase');
        const { data: sessionData } = await getSupabaseClient().auth.getSession();
        const accessToken = sessionData.session?.access_token;
        let tempCode = '';
        try {
          tempCode = window.localStorage.getItem('linuxlab-temp-access-code') || '';
        } catch {
          // ignore
        }

        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            ...(!accessToken && tempCode ? { 'X-Temp-Code': tempCode } : {}),
          },
          body: JSON.stringify({
            messages: apiMessages,
            context: ctxToSend,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          error?: string;
        };

        if (!res.ok || !data.reply) {
          setLiaError(
            data.error || `Erreur serveur lors de la réponse de Lia (HTTP ${res.status}).`
          );
        } else {
          setLiaMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              content: data.reply!,
            },
          ]);
        }
      } catch {
        setLiaError('Impossible de contacter le serveur LinuxLab.');
      } finally {
        setLiaLoading(false);
      }
    },
    [assistantContext, isCompetitionActive, liaLoading, liaMessages]
  );

  const handleAskLia = useCallback(
    (
      question: string,
      meta?: { title: string; prompt: string; dailyDifficulty?: DailyDifficulty }
    ) => {
      if (isCompetitionActive) {
        setCompetitionCheatSignal((n) => n + 1);
        setLiaError(
          "Triche détectée : l'assistant IA Lia est interdit pendant les compétitions."
        );
        return;
      }
      setLiaExerciseMeta(meta ? { title: meta.title, prompt: meta.prompt } : {});
      setAssistantOpen(true);
      void sendLiaMessage(question, meta);
    },
    [isCompetitionActive, sendLiaMessage]
  );

  const handleCompetitionActiveChange = useCallback((active: boolean) => {
    setIsCompetitionActive(active);
    if (active) {
      setAssistantOpen(false);
      setSelectionAsk(null);
    }
  }, []);

  const handleRunFromLia = useCallback(
    (command: string) => {
      if (activeTab !== 'terminal' && activeTab !== 'exercices') {
        setActiveTab('terminal');
      }
      handleExecuteCommand(command);
      setAssistantOpen(false);
    },
    [activeTab, handleExecuteCommand]
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenExam={() => setExamOpen(true)}
        onOpenBadges={() => setBadgesOpen(true)}
        solvedCount={solvedStepIds.length}
        totalSteps={totalSteps}
        unlockedBadgesCount={unlockedBadgesCount}
        totalBadgesCount={BADGE_DEFINITIONS.length}
        theme={theme}
        onToggleTheme={toggleTheme}
        learningMode={learningMode}
        onToggleLearningMode={() => setLearningMode((prev) => !prev)}
        trainingMode={trainingMode}
        onToggleTrainingMode={() => setTrainingMode((prev) => !prev)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenAuthModal={() => setAuthModalOpen(true)}
      />

      <main
        aria-hidden={isBlocked || isSessionEnded}
        className={`app-main-container py-4 pb-24 sm:py-6 md:pb-8 space-y-4 sm:space-y-6 ${
          isBlocked || isSessionEnded ? 'pointer-events-none select-none' : ''
        }`}
      >
        {learningMode && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Mode Apprentissage actif :</strong> survolez une zone mise en surbrillance pour afficher son explication (ou touchez son étiquette info sur mobile).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLearningMode(false)}
              className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
            >
              Quitter
            </button>
          </div>
        )}

        {/* Compact Hero Header */}
        <LearningSpotlight
          enabled={learningMode}
          title="En-tête d'accueil & accès rapides"
          badgeLabel="Accueil"
          description="Présente la vue d'ensemble du programme GNU/Linux et vous permet d'accéder directement aux séries de Travaux Pratiques ou aux modules de cours."
          tip="Commencez par lire un module de cours puis validez vos acquis dans les TP."
          placement="bottom"
          align="left"
        >
          <section className="rounded-xl border border-slate-200 bg-white px-4 py-4 transition-colors sm:px-6 sm:py-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-3xl space-y-1.5">
                <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">
                  Maîtrisez GNU/Linux de la ligne de commande au noyau
                </h1>
                <p className="text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                  Tout votre programme réuni dans un environnement pratique : terminal Bash simulé, {COURSE_MODULES.length} modules de cours détaillés, {EXERCISE_SERIES.length} séries de TP auto-corrigés et simulateurs visuels.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectTab('exercices')}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 sm:min-h-0 sm:gap-2 sm:px-4"
                >
                  <CheckSquare className="h-4 w-4 shrink-0" />
                  <span>Faire les TP</span>
                  <ArrowRight className="hidden h-3.5 w-3.5 sm:inline" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('cours')}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-0 sm:gap-2 sm:px-4 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <span>Lire les cours</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('desktop')}
                  className="hidden md:inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#E95420]/30 bg-[#E95420]/10 px-3 py-2 text-xs font-semibold text-[#C74315] transition-colors hover:bg-[#E95420]/15 sm:min-h-0 sm:gap-2 sm:px-4 dark:border-[#E95420]/40 dark:bg-[#E95420]/15 dark:text-[#FF8C66] dark:hover:bg-[#E95420]/25"
                >
                  <Monitor className="h-4 w-4 shrink-0" />
                  <span>Bureau Ubuntu</span>
                </button>
              </div>
            </div>
          </section>
        </LearningSpotlight>

        {/* Active Workspace View */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            {activeTab === 'terminal' && (
              <div className="space-y-4">
                <LearningSpotlight
                  enabled={learningMode}
                  title="Statistiques & Défi en duel"
                  badgeLabel="Stats & Duel"
                  description="Suit votre temps actif dans le terminal et vos commandes réussies. Le bouton Duel lance une course chronométrée de 5 commandes face à Lia ou un ami."
                  tip="En mode Duel, la rapidité et la précision de la syntaxe font la différence."
                  placement="bottom"
                  align="left"
                >
                  <UserStatsBar
                    stats={userStats}
                    onOpenDuel={() => setDuelOpen(true)}
                  />
                </LearningSpotlight>

                <LearningSpotlight
                  enabled={learningMode}
                  title="Défi du jour (renouvelé / 24h)"
                  badgeLabel="Défi du jour"
                  description="Un exercice pratique aléatoire renouvelé chaque jour à minuit. Certains défis exigent les privilèges administrateur (root) via la commande su -."
                  tip="Cliquez sur « Passer root » ou tapez su - puis saisissez le mot de passe root dans le terminal."
                  placement="bottom"
                  align="left"
                >
                  <DailyChallengeCard
                    daily={dailyChallenge}
                    countdown={dailyCountdown}
                    isSolved={isDailySolved}
                    currentUser={vfs.currentUser}
                    isAuthPending={Boolean(vfs.pendingAuth)}
                    selectedDifficulty={dailyDifficulty}
                    onSelectDifficulty={setDailyDifficulty}
                    onExecuteQuick={(cmd) => {
                      handleExecuteCommand(cmd);
                      setTerminalFocusSignal((n) => n + 1);
                    }}
                    onFocusTerminal={() => setTerminalFocusSignal((n) => n + 1)}
                    onPassRoot={() => {
                      handleExecuteCommand('su -');
                      setTerminalFocusSignal((n) => n + 1);
                    }}
                    onAskLia={handleAskLia}
                  />
                </LearningSpotlight>

                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                    <TerminalIcon className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                    <span>Laboratoire Terminal Interactif</span>
                    <span className="hidden text-slate-400 sm:inline dark:text-slate-600">·</span>
                    <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
                      Pré-chargé avec ~/Desktop/tuto.txt, ~/carnet-adresse, ~/globbing/, /etc/passwd, /dev/*.C
                    </span>
                  </div>
                </div>
                <LearningSpotlight
                  enabled={learningMode}
                  title="Terminal Bash simulé"
                  badgeLabel="Terminal Bash"
                  description="Exécutez de vraies commandes GNU/Linux sur un système de fichiers virtuel (ls, cd, grep, find, chmod, pipes |, redirections). Gérez l'utilisateur root avec su - / sudo et passez en plein écran."
                  tip="Flèches ↑ / ↓ pour l'historique des commandes, Ctrl+Entrée pour exécuter."
                  placement="top"
                  align="left"
                >
                  <LinuxTerminal
                    vfs={vfs}
                    entries={entries}
                    onExecute={handleExecuteCommand}
                    onCancelAuth={handleCancelAuth}
                    onClear={handleClearTerminal}
                    onReset={handleResetVfs}
                    onCloseSession={handleCloseTerminal}
                    prefillCommand={prefillCommand}
                    onConsumePrefill={handleConsumePrefill}
                    onAskLia={handleAskLia}
                    disableGlobalShortcuts={
                      gateLocked ||
                      commandPaletteOpen ||
                      assistantOpen ||
                      examOpen ||
                      badgesOpen ||
                      duelOpen ||
                      settingsOpen ||
                      Boolean(sessionSummary)
                    }
                    focusSignal={terminalFocusSignal}
                    activePromptBanner={
                      dailyChallenge
                        ? `Défi du jour (${dailyChallenge.challenge.categoryLabel}) : ${dailyChallenge.challenge.prompt}`
                        : undefined
                    }
                  />
                </LearningSpotlight>

                <LearningSpotlight
                  enabled={learningMode}
                  title="Quiz express théorique"
                  badgeLabel="Quiz express"
                  description="Générez des QCM aléatoires directement basés sur les modules de cours pour tester et consolider votre rétention théorique."
                  tip="Filtrez par module (FHS, Permissions, Inodes, Processus...) pour cibler vos révisions."
                  placement="top"
                  align="left"
                >
                  <ExpressQuizCard
                    onGoToCourse={() => handleSelectTab('cours')}
                    onAskLia={handleAskLia}
                  />
                </LearningSpotlight>
              </div>
            )}

            {activeTab === 'cours' && (
              <LearningSpotlight
                enabled={learningMode}
                title="Lecteur de cours modulaires"
                badgeLabel="Cours"
                description="Parcourez les modules détaillés du programme (système de fichiers, permissions, processus, scripts shell). Marquez chaque chapitre comme terminé pour débloquer des badges."
                tip="Cliquez sur les commandes d'exemple pour les tester directement dans le terminal."
                placement="bottom"
                align="left"
              >
                <CourseReader
                  key={`course-${courseKey}`}
                  initialModuleId={courseInitialModuleId}
                  completedModules={completedModules}
                  exploredModuleIds={exploredModuleIds}
                  onExploreModule={handleExploreModule}
                  onToggleComplete={handleToggleModuleComplete}
                  onRunInTerminal={handleRunFromReference}
                  onAskLia={handleAskLia}
                />
              </LearningSpotlight>
            )}

            {activeTab === 'exercices' && (
              <LearningSpotlight
                enabled={learningMode}
                title="Atelier de travaux pratiques"
                badgeLabel="Atelier TP"
                description="Mettez en pratique chaque notion avec des séries guidées. Vos commandes tapées dans le terminal intégré sont vérifiées automatiquement étape par étape."
                tip="Bloqué sur une étape ? Demandez un indice ciblé à Lia depuis l'énoncé."
                placement="bottom"
                align="left"
              >
                <ExercisesWorkbench
                  key={`exercices-${exerciseKey}`}
                  initialSeriesId={exerciseInitialSeriesId}
                  vfs={vfs}
                  entries={entries}
                  solvedStepIds={solvedStepIds}
                  onExecute={handleExecuteCommand}
                  onCancelAuth={handleCancelAuth}
                  onClear={handleClearTerminal}
                  onReset={handleResetVfs}
                  onCloseSession={handleCloseTerminal}
                  onToggleStepSolved={handleToggleStepSolved}
                  onDrillSolved={handleDrillSolved}
                  onAskLia={handleAskLia}
                  disableGlobalShortcuts={
                    gateLocked ||
                    commandPaletteOpen ||
                    assistantOpen ||
                    examOpen ||
                    badgesOpen ||
                    duelOpen ||
                    settingsOpen ||
                    Boolean(sessionSummary)
                  }
                  trainingMode={trainingMode}
                  onToggleTrainingMode={() => setTrainingMode((prev) => !prev)}
                />
              </LearningSpotlight>
            )}

            {activeTab === 'commandes' && (
              <LearningSpotlight
                enabled={learningMode}
                title="Atlas des commandes GNU/Linux"
                badgeLabel="Atlas"
                description="Recherchez rapidement la syntaxe, les options clés et des exemples commentés pour chaque commande essentielle du système."
                tip="Utilisez la barre de recherche ou filtrez par thème (fichiers, texte, droits, réseau)."
                placement="bottom"
                align="left"
              >
                <CommandAtlas
                  key={`atlas-${atlasKey}`}
                  initialQuery={atlasInitialQuery}
                  onRunInTerminal={handleRunFromReference}
                  onAskLia={handleAskLia}
                />
              </LearningSpotlight>
            )}

            {activeTab === 'simulateurs' && (
              <LearningSpotlight
                enabled={learningMode}
                title="Simulateurs visuels Linux"
                badgeLabel="Simulateurs"
                description="Expérimentez visuellement le calcul des droits chmod (octal/symbolique), les flux stdin/stdout/stderr, les inodes et les processus en plein écran."
                tip="Idéal pour comprendre les masques rwx et les redirections avant l'examen."
                placement="bottom"
                align="left"
              >
                <SimulatorsView
                  key={`sim-${simulatorKey}`}
                  initialLab={simulatorInitialLab}
                  onRunInTerminal={handleRunFromReference}
                  onAskLia={handleAskLia}
                  disableGlobalShortcuts={
                    gateLocked ||
                    commandPaletteOpen ||
                    assistantOpen ||
                    examOpen ||
                    badgesOpen ||
                    duelOpen
                  }
                />
              </LearningSpotlight>
            )}

            {activeTab === 'desktop' && !isMobileViewport && (
              <div className="hidden md:block">
                <LearningSpotlight
                  enabled={learningMode}
                  title="Bureau virtuel Ubuntu GNOME"
                  badgeLabel="Ubuntu OS"
                  description="Explorez un environnement Ubuntu GNOME complet : Dock, Fichiers, Corbeille, Éditeur de texte, Calculatrice, Navigateur et Terminal Linux synchronisés en temps réel avec votre système de fichiers virtuel."
                  tip="Créez un dossier dans Fichiers puis vérifiez avec ls dans le Terminal Ubuntu (ou inversement) !"
                  placement="bottom"
                  align="left"
                >
                  <UbuntuDesktop
                    key={`desktop-${desktopKey}`}
                    initialApp={ubuntuInitialApp}
                    vfs={vfs}
                    entries={entries}
                    onExecute={handleExecuteCommand}
                    onUpdateVfs={handleUpdateVfs}
                    onCancelAuth={handleCancelAuth}
                    onClearTerminal={handleClearTerminal}
                    onResetVfs={handleResetVfs}
                    onCloseSession={handleCloseTerminal}
                    onAskLia={handleAskLia}
                    onNavigateTab={handleSelectTab}
                    onExitDesktop={() => handleSelectTab(lastMainTab)}
                  />
                </LearningSpotlight>
              </div>
            )}

            {activeTab === 'classement' && <MemberLeaderboardView />}

            {activeTab === 'admin' && <AdminDashboardView />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Progression & Badge Toast Notifications */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <OfflineIndicator />

      {activeTab !== 'desktop' && <PWAInstallBanner />}

      {/* Floating Lia Expert AI Launcher */}
      {activeTab !== 'desktop' && (
        <LearningSpotlight
          enabled={learningMode}
          title="Assistant IA Lia"
          badgeLabel="Lia IA"
          description="Posez n'importe quelle question sur Linux, faites expliquer une erreur du terminal ou sélectionnez du texte dans les cours pour obtenir une fiche rapide."
          tip="Raccourci clavier global : Ctrl+Shift+L (Ctrl+K pour la recherche rapide)."
          placement="top"
          align="right"
          className="fixed bottom-20 right-3 z-40 md:bottom-5 md:right-5"
        >
          <button
            type="button"
            onClick={() => {
              if (isCompetitionActive) {
                setCompetitionCheatSignal((n) => n + 1);
                return;
              }
              setAssistantOpen(true);
            }}
            title={
              isCompetitionActive
                ? 'Assistant IA bloqué pendant la compétition (Anti-triche)'
                : 'Demander à Lia (Ctrl+Shift+L)'
            }
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold text-white shadow-xl transition-all sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm ${
              isCompetitionActive
                ? 'cursor-not-allowed border-rose-700 bg-rose-900/95 opacity-90'
                : 'border-sky-500/40 bg-gradient-to-r from-slate-900 via-slate-900 to-sky-950 shadow-sky-950/25 hover:-translate-y-0.5 hover:border-sky-400/70 hover:shadow-sky-500/20 focus:outline-none focus:ring-2 focus:ring-sky-500 dark:from-slate-800 dark:to-sky-950'
            }`}
          >
            {isCompetitionActive ? (
              <>
                <Lock className="h-4 w-4 text-rose-300" />
                <span className="sm:hidden">IA bloquée</span>
                <span className="hidden sm:inline">IA bloquée (Compétition)</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-sky-400" />
                <span className="sm:hidden">Lia</span>
                <span className="hidden sm:inline">Demander à Lia</span>
                <kbd className="hidden md:inline-flex rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300 dark:border-slate-600 dark:bg-slate-900">
                  Ctrl+Shift+L
                </kbd>
              </>
            )}
          </button>
        </LearningSpotlight>
      )}

      <AssistantPanel
        isOpen={!isBlocked && !isSessionEnded && assistantOpen}
        onClose={() => setAssistantOpen(false)}
        context={assistantContext}
        messages={liaMessages}
        loading={liaLoading}
        errorMsg={liaError}
        competitionLocked={isCompetitionActive}
        onSendMessage={(txt) => void sendLiaMessage(txt)}
        onResetChat={() => {
          setLiaMessages([INITIAL_LIA_WELCOME]);
          setLiaError(null);
          try {
            window.localStorage.removeItem('linuxlab-lia-history');
          } catch {
            // ignore
          }
        }}
        onRunInTerminal={handleRunFromLia}
      />

      {/* Global Selection-to-Lia Floating Trigger */}
      {!isBlocked && !isSessionEnded && selectionAsk && (
        <button
          ref={selectionBtnRef}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const snippet = selectionAsk.text;
            setSelectionAsk(null);
            window.getSelection()?.removeAllRanges();
            handleAskLia(
              `Explique-moi clairement ce que fait ou signifie « ${snippet} » sous GNU/Linux : rôle, syntaxe, exemples concrets et piège d'examen éventuel.`,
              { title: 'Sélection directe', prompt: snippet }
            );
          }}
          style={{ top: selectionAsk.top, left: selectionAsk.left }}
          className="fixed z-[70] inline-flex max-w-[250px] items-center gap-1.5 rounded-lg border border-sky-500/40 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xl transition-transform hover:scale-[1.02] hover:bg-slate-800"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="truncate">Expliquer « {selectionAsk.text} »</span>
        </button>
      )}

      <ExamModal
        isOpen={!isBlocked && !isSessionEnded && examOpen}
        onClose={() => setExamOpen(false)}
        onGoToCourses={() => handleSelectTab('cours')}
        onAskLia={handleAskLia}
      />

      <BadgesModal
        isOpen={!isBlocked && !isSessionEnded && badgesOpen}
        onClose={() => setBadgesOpen(false)}
        evaluatedBadges={evaluatedBadges}
        solvedCount={solvedStepIds.length}
        totalSteps={totalSteps}
        exploredCount={exploredModuleIds.length}
        totalModules={COURSE_MODULES.length}
        userStats={userStats}
        onNavigateTab={(tab) => handleSelectTab(tab)}
        solvedStepIds={solvedStepIds}
        completedModules={completedModules}
      />

      <CommandPaletteModal
        isOpen={!isBlocked && !isSessionEnded && commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectTab={(tab) => handleSelectTab(tab)}
        onOpenSimulatorLab={(lab) => {
          setSimulatorInitialLab(lab);
          setSimulatorKey((n) => n + 1);
          handleSelectTab('simulateurs');
        }}
        onOpenUbuntuApp={(app) => {
          setUbuntuInitialApp(app);
          setDesktopKey((n) => n + 1);
          handleSelectTab('desktop');
        }}
        onSelectCommand={(commandName) => {
          setAtlasInitialQuery(commandName);
          setAtlasKey((n) => n + 1);
          handleSelectTab('commandes');
        }}
        onSelectCourse={(moduleId) => {
          setCourseInitialModuleId(moduleId);
          setCourseKey((n) => n + 1);
          handleExploreModule(moduleId);
          handleSelectTab('cours');
        }}
        onSelectExercise={(seriesId) => {
          setExerciseInitialSeriesId(seriesId);
          setExerciseKey((n) => n + 1);
          handleSelectTab('exercices');
        }}
        onOpenExam={() => setExamOpen(true)}
        onOpenBadges={() => setBadgesOpen(true)}
        onOpenDuel={() => setDuelOpen(true)}
        onToggleTheme={toggleTheme}
        onAskLia={(question) =>
          handleAskLia(question, { title: 'Recherche rapide', prompt: question })
        }
        isCompetitionLocked={isCompetitionActive}
        isAdmin={isAdmin}
        allowDesktop={!isMobileViewport}
      />

      <SessionSummaryModal
        summary={isBlocked || isSessionEnded ? null : sessionSummary}
        onClose={() => setSessionSummary(null)}
      />

      <SettingsModal
        isOpen={!isBlocked && !isSessionEnded && settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onToggleTheme={toggleTheme}
        learningMode={learningMode}
        onToggleLearningMode={() => setLearningMode((prev) => !prev)}
        trainingMode={trainingMode}
        onToggleTrainingMode={() => setTrainingMode((prev) => !prev)}
      />

      <DuelModal
        key={inviteRoomCode || 'duel-default'}
        isOpen={!isBlocked && !isSessionEnded && duelOpen}
        initialRoomCode={inviteRoomCode}
        onClose={() => setDuelOpen(false)}
        onCommandSuccess={() => {
          recordSuccessfulCommand(1);
          playCommandSuccessSound();
        }}
        onAskLia={handleAskLia}
        onCompetitionActiveChange={handleCompetitionActiveChange}
        cheatSignal={competitionCheatSignal}
      />

      <MembershipGateModal
        manualOpen={authModalOpen}
        onCloseManual={() => setAuthModalOpen(false)}
      />
    </div>
  );
}
