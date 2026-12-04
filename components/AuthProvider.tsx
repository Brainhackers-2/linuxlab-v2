'use client';

import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  type AppAccessSettings,
  type AppNotification,
  checkTempAccessCode,
  DEFAULT_APP_ACCESS_SETTINGS,
  fetchMyNotifications,
  fetchMyProfile,
  getLocalDateKey,
  getSupabaseClient,
  loadCloudProgress,
  markAllNotificationsRead,
  markNotificationRead,
  type MemberProfile,
  redeemTempAccessCode,
  saveCloudProgress,
  signInWithEmailPassword,
  signOutSupabase,
  signUpMembershipRequest,
  type TempAccessSession,
  touchLastActive,
} from '@/lib/supabase';
import {
  getTerminalSessionSnapshot,
  subscribeTerminalSession,
  updateTerminalSession,
} from '@/lib/linux/persistence';
import {
  getUserStatsSnapshot,
  mergeCloudStats,
  subscribeUserStats,
} from '@/lib/stats';
import {
  buildLockoutMessage,
  type DailyLockoutReason,
  useUsageTimer,
  VISITOR_LIMIT_SECONDS,
} from '@/hooks/useUsageTimer';

export { VISITOR_LIMIT_SECONDS, type DailyLockoutReason };

export interface AuthContextValue {
  user: User | null;
  profile: MemberProfile | null;
  authReady: boolean;
  authBusy: boolean;
  schemaMissing: boolean;
  isApproved: boolean;
  isAdmin: boolean;
  appSettings: AppAccessSettings;
  checkingUsage: boolean;
  visitorLimitSeconds: number;
  visitorRemainingSec: number;
  visitorExpired: boolean;
  dailyUsedSeconds: number;
  dailyRemainingSeconds: number | null;
  dailyLockout: DailyLockoutReason | null;
  tempSession: TempAccessSession | null;
  tempExpiredMessage: string | null;
  isTempAccess: boolean;
  isBlocked: boolean;
  isSessionEnded: boolean;
  sessionEndedMessage: string | null;
  redeemTempCode: (code: string) => Promise<void>;
  exitTempSession: () => void;
  clearDailyLockout: () => void;
  refreshAppSettings: () => Promise<void>;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  signIn: (email: string, password: string) => Promise<void>;
  requestMembership: (params: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    whatsappNumber: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  authReady: false,
  authBusy: false,
  schemaMissing: false,
  isApproved: false,
  isAdmin: false,
  appSettings: DEFAULT_APP_ACCESS_SETTINGS,
  checkingUsage: true,
  visitorLimitSeconds: VISITOR_LIMIT_SECONDS,
  visitorRemainingSec: VISITOR_LIMIT_SECONDS,
  visitorExpired: false,
  dailyUsedSeconds: 0,
  dailyRemainingSeconds: null,
  dailyLockout: null,
  tempSession: null,
  tempExpiredMessage: null,
  isTempAccess: false,
  isBlocked: false,
  isSessionEnded: false,
  sessionEndedMessage: null,
  redeemTempCode: async () => {},
  exitTempSession: () => {},
  clearDailyLockout: () => {},
  refreshAppSettings: async () => {},
  notifications: [],
  unreadNotificationsCount: 0,
  signIn: async () => {},
  requestMembership: async () => ({ needsEmailConfirmation: false }),
  signOut: async () => {},
  refreshProfile: async () => {},
  refreshNotifications: async () => {},
  markRead: async () => {},
  markAllRead: async () => {},
  syncNow: async () => {},
});

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-slate-900 p-6 text-center shadow-xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-white">Une erreur inattendue est survenue</h2>
            <p className="mt-2 text-sm text-slate-400">
              Vos données locales LinuxLab sont préservées. Rechargez la page pour reprendre votre session.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-700"
            >
              <RotateCcw className="h-4 w-4" />
              Recharger l&apos;application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [tempSession, setTempSession] = useState<TempAccessSession | null>(null);
  const [tempExpiredMessage, setTempExpiredMessage] = useState<string | null>(null);

  const TEMP_CODE_STORAGE_KEY = 'linuxlab-temp-access-code';

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSyncUidRef = useRef<string | null>(null);

  const isAdmin = useMemo(
    () => Boolean(profile?.role === 'admin' && profile?.membership_status !== 'rejected'),
    [profile]
  );

  const isApproved = useMemo(
    () =>
      Boolean(
        (profile && (profile.membership_status === 'approved' || profile.role === 'admin')) ||
          (tempSession && tempSession.remainingSeconds > 0)
      ),
    [profile, tempSession]
  );

  const isTempAccess = Boolean(!user && tempSession && tempSession.remainingSeconds > 0);

  const handleThresholdExceeded = useCallback(async () => {
    setProfile(null);
    setNotifications([]);
    await signOutSupabase().catch(() => {});
  }, []);

  const {
    appSettings,
    checkingUsage,
    visitorLimitSeconds,
    visitorRemainingSec,
    visitorExpired,
    dailyUsedSeconds,
    dailyRemainingSeconds,
    dailyLockout,
    isBlocked,
    isSessionEnded,
    sessionEndedMessage,
    refreshAppSettings,
    verifyUsageFromSupabase,
    clearDailyLockout,
    flushDailyUsage,
  } = useUsageTimer({
    user,
    profile,
    authReady,
    isApproved,
    isAdmin,
    schemaMissing,
    onThresholdExceeded: handleThresholdExceeded,
  });

  const pushSnapshotToCloud = useCallback(async (uid: string) => {
    const session = getTerminalSessionSnapshot();
    const stats = getUserStatsSnapshot();
    await saveCloudProgress(uid, {
      solvedStepIds: session.solvedStepIds,
      exploredModuleIds: session.exploredModuleIds,
      completedModules: session.completedModules,
      hasUsedRoot: session.hasUsedRoot,
      totalTerminalSeconds: stats.totalTerminalSeconds,
      successfulCommandsCount: stats.successfulCommandsCount,
      dailyCommands: stats.dailyCommands,
      commandCounts: stats.commandCounts,
    });
  }, []);

  const loadUserContext = useCallback(
    async (targetUser: User) => {
      try {
        const res = await fetchMyProfile(targetUser);
        setSchemaMissing(res.schemaMissing);

        const { lockout } = await verifyUsageFromSupabase(targetUser, res.profile);
        if (lockout) {
          setProfile(null);
          setNotifications([]);
          await signOutSupabase().catch(() => {});
          return;
        }

        setProfile(res.profile);

        if (!res.schemaMissing) {
          const notifs = await fetchMyNotifications(targetUser.id);
          setNotifications(notifs);
        }

        const approved = Boolean(
          res.profile && (res.profile.membership_status === 'approved' || res.profile.role === 'admin')
        );

        if (approved && activeSyncUidRef.current !== targetUser.id) {
          activeSyncUidRef.current = targetUser.id;
          void touchLastActive(targetUser.id).catch(() => {});
          const cloud = await loadCloudProgress(targetUser.id);
          if (cloud) {
            updateTerminalSession((prev) => ({
              ...prev,
              solvedStepIds: Array.from(
                new Set([...prev.solvedStepIds, ...cloud.solvedStepIds])
              ),
              exploredModuleIds: Array.from(
                new Set([...prev.exploredModuleIds, ...cloud.exploredModuleIds])
              ),
              completedModules: Array.from(
                new Set([...prev.completedModules, ...cloud.completedModules])
              ),
              hasUsedRoot: prev.hasUsedRoot || cloud.hasUsedRoot,
            }));
            mergeCloudStats({
              totalTerminalSeconds: cloud.totalTerminalSeconds,
              successfulCommandsCount: cloud.successfulCommandsCount,
              dailyCommands: cloud.dailyCommands,
              commandCounts: cloud.commandCounts,
            });
          }
          await pushSnapshotToCloud(targetUser.id);
        }
      } catch (err) {
        console.error('Supabase profile bootstrap failed:', err);
      }
    },
    [verifyUsageFromSupabase, pushSnapshotToCloud]
  );

  // Auth listener
  useEffect(() => {
    const supabase = getSupabaseClient();
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const nextUser = data.session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadUserContext(nextUser);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        activeSyncUidRef.current = null;
        setProfile(null);
        setNotifications([]);
        setSchemaMissing(false);
        return;
      }
      void loadUserContext(nextUser);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  // Debounced cloud sync for approved members
  useEffect(() => {
    if (!user || !isApproved || schemaMissing) return;
    const uid = user.id;

    const scheduleSync = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void pushSnapshotToCloud(uid).catch((err) => {
          console.error('Background Supabase sync error:', err);
        });
      }, 2000);
    };

    const unsubSession = subscribeTerminalSession(scheduleSync);
    const unsubStats = subscribeUserStats(scheduleSync);

    return () => {
      unsubSession();
      unsubStats();
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [user, isApproved, schemaMissing, pushSnapshotToCloud]);

  // Periodic notification & status refresh
  useEffect(() => {
    if (!user || schemaMissing) return;
    const uid = user.id;
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void fetchMyProfile(user)
        .then((res) => {
          if (res.profile) {
            setProfile(res.profile);
            const todayKey = getLocalDateKey();
            if (
              (res.profile.daily_usage_date === '' && (res.profile.daily_usage_seconds ?? 0) === 0) ||
              (res.profile.daily_usage_date === todayKey && (res.profile.daily_usage_seconds ?? 0) > 0)
            ) {
              void verifyUsageFromSupabase(user, res.profile);
            }
          }
        })
        .catch(() => {});
      void fetchMyNotifications(uid)
        .then((rows) => setNotifications(rows))
        .catch(() => {});
    }, 15000);

    return () => clearInterval(interval);
  }, [user, schemaMissing, verifyUsageFromSupabase]);

  // Supabase Realtime: instant profile status & notifications updates
  useEffect(() => {
    if (!user || schemaMissing) return;
    const supabase = getSupabaseClient();
    const uid = user.id;

    const channel = supabase
      .channel(`linuxlab-user-${uid}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${uid}`,
        },
        () => {
          void fetchMyNotifications(uid)
            .then((rows) => setNotifications(rows))
            .catch(() => {});
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${uid}`,
        },
        () => {
          void loadUserContext(user);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, schemaMissing, loadUserContext]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setAuthBusy(true);
      try {
        const data = await signInWithEmailPassword(email, password);
        if (data.user) {
          const profRes = await fetchMyProfile(data.user);
          const { lockout } = await verifyUsageFromSupabase(data.user, profRes.profile);
          if (lockout) {
            setProfile(null);
            setNotifications([]);
            await signOutSupabase().catch(() => {});
            throw new Error(buildLockoutMessage(lockout));
          }
        }
      } finally {
        setAuthBusy(false);
      }
    },
    [verifyUsageFromSupabase]
  );

  const requestMembership = useCallback(
    async (params: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      whatsappNumber: string;
    }) => {
      setAuthBusy(true);
      try {
        return await signUpMembershipRequest(params);
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await flushDailyUsage();
      await signOutSupabase();
      setProfile(null);
      setNotifications([]);
    } finally {
      setAuthBusy(false);
    }
  }, [flushDailyUsage]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await loadUserContext(user);
  }, [user, loadUserContext]);

  const refreshNotifications = useCallback(async () => {
    if (!user || schemaMissing) return;
    const rows = await fetchMyNotifications(user.id);
    setNotifications(rows);
  }, [user, schemaMissing]);

  const markRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    await markNotificationRead(id);
  }, []);

  const markAllRead = useCallback(async () => {
    if (!user) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await markAllNotificationsRead(user.id);
  }, [user]);

  const syncNow = useCallback(async () => {
    if (!user || !isApproved || schemaMissing) return;
    await pushSnapshotToCloud(user.id);
  }, [user, isApproved, schemaMissing, pushSnapshotToCloud]);

  // Restore temporary access code on mount
  useEffect(() => {
    if (!authReady || user || schemaMissing) return;
    let stored = '';
    try {
      stored = window.localStorage.getItem(TEMP_CODE_STORAGE_KEY) || '';
    } catch {
      return;
    }
    if (!stored) return;
    void checkTempAccessCode(stored).then((res) => {
      if (res.ok) {
        setTempSession(res.session);
        setTempExpiredMessage(null);
      } else {
        try {
          window.localStorage.removeItem(TEMP_CODE_STORAGE_KEY);
        } catch {
          // ignore
        }
        setTempSession(null);
        setTempExpiredMessage(res.error);
      }
    });
  }, [authReady, user, schemaMissing]);

  // Countdown & periodic server check for active temporary access code
  useEffect(() => {
    if (!tempSession || user) return;
    const activeCode = tempSession.code;

    const tick = setInterval(() => {
      setTempSession((prev) => {
        if (!prev) return null;
        const next = prev.remainingSeconds - 1;
        if (next <= 0) {
          try {
            window.localStorage.removeItem(TEMP_CODE_STORAGE_KEY);
          } catch {
            // ignore
          }
          setTempExpiredMessage(
            'Session temporaire terminée : le temps accordé par l’administrateur est écoulé.'
          );
          return null;
        }
        return { ...prev, remainingSeconds: next };
      });
    }, 1000);

    const serverCheck = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void checkTempAccessCode(activeCode).then((res) => {
        if (!res.ok) {
          try {
            window.localStorage.removeItem(TEMP_CODE_STORAGE_KEY);
          } catch {
            // ignore
          }
          setTempSession(null);
          setTempExpiredMessage(res.error);
        } else {
          setTempSession(res.session);
        }
      });
    }, 15000);

    return () => {
      clearInterval(tick);
      clearInterval(serverCheck);
    };
  }, [tempSession?.code, user]);

  const redeemTempCode = useCallback(async (code: string) => {
    setAuthBusy(true);
    try {
      const res = await redeemTempAccessCode(code);
      if (!res.ok) {
        throw new Error(res.error);
      }
      try {
        window.localStorage.setItem(TEMP_CODE_STORAGE_KEY, res.session.code);
      } catch {
        // ignore
      }
      setTempExpiredMessage(null);
      setTempSession(res.session);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const exitTempSession = useCallback(() => {
    try {
      window.localStorage.removeItem(TEMP_CODE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setTempSession(null);
    setTempExpiredMessage(null);
  }, []);

  const effectiveIsBlocked = isAdmin
    ? false
    : isTempAccess
      ? false
      : isBlocked || Boolean(tempExpiredMessage);
  const effectiveIsSessionEnded = isAdmin
    ? false
    : isTempAccess
      ? false
      : isSessionEnded || Boolean(tempExpiredMessage);
  const effectiveSessionEndedMessage = tempExpiredMessage || sessionEndedMessage;

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  return (
    <AppErrorBoundary>
      <AuthContext.Provider
        value={{
          user,
          profile,
          authReady,
          authBusy,
          schemaMissing,
          isApproved,
          isAdmin,
          appSettings,
          checkingUsage,
          visitorLimitSeconds,
          visitorRemainingSec,
          visitorExpired: isTempAccess ? false : visitorExpired,
          dailyUsedSeconds,
          dailyRemainingSeconds,
          dailyLockout,
          tempSession,
          tempExpiredMessage,
          isTempAccess,
          isBlocked: effectiveIsBlocked,
          isSessionEnded: effectiveIsSessionEnded,
          sessionEndedMessage: effectiveSessionEndedMessage,
          redeemTempCode,
          exitTempSession,
          clearDailyLockout,
          refreshAppSettings,
          notifications,
          unreadNotificationsCount,
          signIn,
          requestMembership,
          signOut,
          refreshProfile,
          refreshNotifications,
          markRead,
          markAllRead,
          syncNow,
        }}
      >
        {children}
      </AuthContext.Provider>
    </AppErrorBoundary>
  );
}
