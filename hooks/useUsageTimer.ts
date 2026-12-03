'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  type AppAccessSettings,
  DEFAULT_APP_ACCESS_SETTINGS,
  fetchAppAccessSettings,
  fetchServerTimeInfo,
  formatDurationCompactHms,
  getLocalDateKey,
  getSupabaseClient,
  isMissingSchemaError,
  isWithinDailySchedule,
  type MemberProfile,
  readCachedAppAccessSettings,
  syncMyDailyUsage,
} from '@/lib/supabase';

export const VISITOR_LIMIT_SECONDS = 120;
const VISITOR_ELAPSED_STORAGE_KEY = 'linuxlab-visitor-elapsed-s';
const DAILY_USAGE_STORAGE_PREFIX = 'linuxlab-daily-usage:';

export type DailyLockoutReason =
  | {
      kind: 'quota_exhausted';
      limitSeconds: number;
      usedSeconds: number;
    }
  | {
      kind: 'schedule_closed';
      reason: 'before_start' | 'after_end';
      startTime: string;
      endTime: string;
    };

export function readStoredVisitorElapsed(maxSeconds: number): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(VISITOR_ELAPSED_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(maxSeconds, Math.floor(parsed));
  } catch {
    return 0;
  }
}

export function writeStoredVisitorElapsed(sec: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      VISITOR_ELAPSED_STORAGE_KEY,
      String(Math.max(0, Math.floor(sec)))
    );
  } catch {
    // ignore storage errors
  }
}

export function readLocalDailyUsage(uid: string, dateKey: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`${DAILY_USAGE_STORAGE_PREFIX}${uid}`);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; seconds?: number };
    if (parsed.date !== dateKey) return 0;
    if (typeof parsed.seconds !== 'number' || !Number.isFinite(parsed.seconds)) return 0;
    return Math.max(0, Math.floor(parsed.seconds));
  } catch {
    return 0;
  }
}

export function writeLocalDailyUsage(uid: string, dateKey: string, seconds: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${DAILY_USAGE_STORAGE_PREFIX}${uid}`,
      JSON.stringify({
        date: dateKey,
        seconds: Math.max(0, Math.floor(seconds)),
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function buildLockoutMessage(lockout: DailyLockoutReason): string {
  if (lockout.kind === 'quota_exhausted') {
    const h = Math.floor(lockout.limitSeconds / 3600);
    const m = Math.floor((lockout.limitSeconds % 3600) / 60);
    const label = h > 0 ? `${h}h${m > 0 ? ` ${String(m).padStart(2, '0')}min` : ''}` : `${m} min`;
    return `Session terminée : votre temps d'utilisation quotidien (${label}) est dépassé pour aujourd'hui. Veuillez attendre jusqu'à demain.`;
  }
  if (lockout.reason === 'before_start') {
    return `Session terminée : l'application n'est pas encore ouverte (horaire autorisé : ${lockout.startTime} – ${lockout.endTime}). Veuillez revenir à ${lockout.startTime}.`;
  }
  return `Session terminée : l'application est fermée pour aujourd'hui (horaire autorisé : ${lockout.startTime} – ${lockout.endTime}). Veuillez attendre jusqu'à demain.`;
}

export interface UseUsageTimerOptions {
  user?: User | null;
  profile?: MemberProfile | null;
  authReady?: boolean;
  isApproved?: boolean;
  isAdmin?: boolean;
  schemaMissing?: boolean;
  onThresholdExceeded?: (reason: DailyLockoutReason) => void | Promise<void>;
}

export interface UseUsageTimerResult {
  appSettings: AppAccessSettings;
  checkingUsage: boolean;
  visitorElapsedSec: number;
  visitorLimitSeconds: number;
  visitorRemainingSec: number;
  visitorExpired: boolean;
  dailyUsedSeconds: number;
  dailyRemainingSeconds: number | null;
  dailyLockout: DailyLockoutReason | null;
  isBlocked: boolean;
  isSessionEnded: boolean;
  sessionEndedMessage: string | null;
  refreshAppSettings: () => Promise<void>;
  verifyUsageFromSupabase: (
    targetUser: User,
    targetProfile: MemberProfile | null,
    overrideSettings?: AppAccessSettings
  ) => Promise<{ lockout: DailyLockoutReason | null; usedToday: number; settings: AppAccessSettings }>;
  setLockoutState: (reason: DailyLockoutReason) => void;
  clearDailyLockout: () => void;
  flushDailyUsage: () => Promise<void>;
}

export function useUsageTimer(options: UseUsageTimerOptions = {}): UseUsageTimerResult {
  const {
    user = null,
    profile = null,
    authReady = true,
    isApproved = false,
    isAdmin = false,
    schemaMissing = false,
    onThresholdExceeded,
  } = options;

  const [appSettings, setAppSettings] = useState<AppAccessSettings>(() =>
    readCachedAppAccessSettings()
  );
  const [checkingUsage, setCheckingUsage] = useState<boolean>(true);
  const [visitorElapsedSec, setVisitorElapsedSec] = useState<number>(() =>
    readStoredVisitorElapsed(readCachedAppAccessSettings().visitor_discovery_seconds)
  );
  const [dailyUsage, setDailyUsage] = useState<{
    uid: string | null;
    date: string;
    seconds: number;
  }>(() => ({
    uid: null,
    date: getLocalDateKey(),
    seconds: 0,
  }));
  const [dailyLockout, setDailyLockout] = useState<DailyLockoutReason | null>(null);

  const dailyUsageRef = useRef(dailyUsage);
  const lockoutTriggeredRef = useRef(false);
  const onThresholdExceededRef = useRef(onThresholdExceeded);

  useEffect(() => {
    dailyUsageRef.current = dailyUsage;
  }, [dailyUsage]);

  useEffect(() => {
    onThresholdExceededRef.current = onThresholdExceeded;
  }, [onThresholdExceeded]);

  const refreshAppSettings = useCallback(async () => {
    try {
      const fresh = await fetchAppAccessSettings();
      setAppSettings(fresh);
    } catch {
      // keep cached settings
    }
  }, []);

  const evaluateAccessFromValues = useCallback(
    (
      uid: string,
      userEmail: string | null | undefined,
      role: string | undefined,
      membershipStatus: string | undefined,
      dbUsageDate: string | undefined,
      dbUsageSeconds: number | undefined,
      settings: AppAccessSettings,
      serverTime?: { serverDate: string; serverHhmm: string } | null
    ): { lockout: DailyLockoutReason | null; usedToday: number } => {
      const userIsAdmin = role === 'admin';
      const userIsApproved = membershipStatus === 'approved' || role === 'admin';

      if (userIsAdmin || !userIsApproved) {
        return { lockout: null, usedToday: 0 };
      }

      const todayKey = serverTime?.serverDate || getLocalDateKey();
      const dbReset = dbUsageDate === '' && (dbUsageSeconds ?? 0) === 0;
      if (dbReset) {
        writeLocalDailyUsage(uid, todayKey, 0);
      }
      const dbUsed =
        dbUsageDate === todayKey ? Math.max(0, dbUsageSeconds ?? 0) : 0;
      const localUsed = dbReset ? 0 : readLocalDailyUsage(uid, todayKey);
      const usedToday = Math.max(dbUsed, localUsed);
      writeLocalDailyUsage(uid, todayKey, usedToday);

      const sched = isWithinDailySchedule(settings, new Date(), serverTime?.serverHhmm);
      if (!sched.allowed) {
        return {
          lockout: {
            kind: 'schedule_closed',
            reason: sched.reason === 'before_start' ? 'before_start' : 'after_end',
            startTime: settings.allowed_start_time,
            endTime: settings.allowed_end_time,
          },
          usedToday,
        };
      }

      if (settings.daily_limit_enabled && usedToday >= settings.daily_limit_seconds) {
        return {
          lockout: {
            kind: 'quota_exhausted',
            limitSeconds: settings.daily_limit_seconds,
            usedSeconds: usedToday,
          },
          usedToday,
        };
      }

      return { lockout: null, usedToday };
    },
    []
  );

  // Interroge directement Supabase (app_settings + profiles) pour vérifier le temps écoulé
  const verifyUsageFromSupabase = useCallback(
    async (
      targetUser: User,
      targetProfile: MemberProfile | null,
      overrideSettings?: AppAccessSettings
    ) => {
      const [settings, serverTime] = await Promise.all([
        overrideSettings
          ? Promise.resolve(overrideSettings)
          : fetchAppAccessSettings().catch(() => readCachedAppAccessSettings()),
        fetchServerTimeInfo().catch(() => null),
      ]);
      setAppSettings(settings);

      let dbDate = targetProfile?.daily_usage_date;
      let dbSeconds = targetProfile?.daily_usage_seconds;
      let role = targetProfile?.role;
      let status = targetProfile?.membership_status;

      // Interrogation directe de la table profiles dans Supabase pour obtenir le temps écoulé à jour
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase
          .from('profiles')
          .select('role, membership_status, daily_usage_date, daily_usage_seconds')
          .eq('id', targetUser.id)
          .maybeSingle();

        if (!error && data) {
          role = typeof data.role === 'string' ? (data.role as MemberProfile['role']) : role;
          status =
            typeof data.membership_status === 'string'
              ? (data.membership_status as MemberProfile['membership_status'])
              : status;
          dbDate = typeof data.daily_usage_date === 'string' ? data.daily_usage_date : dbDate;
          dbSeconds =
            typeof data.daily_usage_seconds === 'number' ? data.daily_usage_seconds : dbSeconds;
        } else if (error && !isMissingSchemaError(error)) {
          // conserve les valeurs du profil fourni
        }
      } catch {
        // fallback sur targetProfile + localStorage
      }

      const { lockout, usedToday } = evaluateAccessFromValues(
        targetUser.id,
        targetUser.email,
        role,
        status,
        dbDate,
        dbSeconds,
        settings,
        serverTime
      );

      const todayKey = serverTime?.serverDate || getLocalDateKey();
      if (lockout) {
        lockoutTriggeredRef.current = true;
        setDailyLockout(lockout);
      } else {
        lockoutTriggeredRef.current = false;
        setDailyLockout(null);
        setDailyUsage({
          uid: targetUser.id,
          date: todayKey,
          seconds: usedToday,
        });
      }

      return { lockout, usedToday, settings };
    },
    [evaluateAccessFromValues]
  );

  // Vérification initiale au chargement de l'application sur Supabase
  useEffect(() => {
    let active = true;
    const rafId = requestAnimationFrame(() => {
      void (async () => {
        try {
          const freshSettings = await fetchAppAccessSettings().catch(() =>
            readCachedAppAccessSettings()
          );
          if (!active) return;
          setAppSettings(freshSettings);

          if (!authReady) return;

          if (user) {
            const { lockout } = await verifyUsageFromSupabase(user, profile, freshSettings);
            if (active && lockout && onThresholdExceededRef.current) {
              await onThresholdExceededRef.current(lockout);
            }
          }
        } finally {
          if (active && authReady) {
            setCheckingUsage(false);
          }
        }
      })();
    });

    const refreshInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshAppSettings();
      }
    }, 20000);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      clearInterval(refreshInterval);
    };
  }, [authReady, user, profile, refreshAppSettings, verifyUsageFromSupabase]);

  // Décompte du temps de découverte pour les visiteurs non connectés
  const visitorLimitSeconds =
    appSettings.visitor_discovery_seconds || DEFAULT_APP_ACCESS_SETTINGS.visitor_discovery_seconds;

  useEffect(() => {
    if (!authReady || user) return;

    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setVisitorElapsedSec((prev) => {
        if (prev >= visitorLimitSeconds) return prev;
        const next = prev + 1;
        writeStoredVisitorElapsed(next);
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [authReady, user, visitorLimitSeconds]);

  // Décompte en temps réel et fermeture si le seuil défini par l'admin est dépassé
  useEffect(() => {
    if (!authReady || !user || !isApproved || isAdmin) return;
    const uid = user.id;

    const triggerThresholdExceeded = (
      reason: DailyLockoutReason,
      usedSec: number,
      dateKey: string
    ) => {
      if (lockoutTriggeredRef.current) return;
      lockoutTriggeredRef.current = true;
      writeLocalDailyUsage(uid, dateKey, usedSec);
      if (!schemaMissing) {
        void syncMyDailyUsage(uid, dateKey, usedSec).catch(() => {});
      }
      setDailyLockout(reason);
      if (onThresholdExceededRef.current) {
        void onThresholdExceededRef.current(reason);
      }
    };

    const tickTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const todayKey = getLocalDateKey();

      const sched = isWithinDailySchedule(appSettings);
      if (!sched.allowed) {
        triggerThresholdExceeded(
          {
            kind: 'schedule_closed',
            reason: sched.reason === 'before_start' ? 'before_start' : 'after_end',
            startTime: appSettings.allowed_start_time,
            endTime: appSettings.allowed_end_time,
          },
          dailyUsageRef.current.seconds,
          todayKey
        );
        return;
      }

      setDailyUsage((prev) => {
        const base = prev.uid === uid && prev.date === todayKey ? prev.seconds : 0;
        const next = base + 1;
        writeLocalDailyUsage(uid, todayKey, next);

        if (appSettings.daily_limit_enabled && next >= appSettings.daily_limit_seconds) {
          queueMicrotask(() => {
            triggerThresholdExceeded(
              {
                kind: 'quota_exhausted',
                limitSeconds: appSettings.daily_limit_seconds,
                usedSeconds: next,
              },
              next,
              todayKey
            );
          });
        }

        return { uid, date: todayKey, seconds: next };
      });
    }, 1000);

    const syncTimer = setInterval(() => {
      if (schemaMissing) return;
      const current = dailyUsageRef.current;
      if (current.uid === uid) {
        void syncMyDailyUsage(uid, current.date, current.seconds).catch(() => {});
      }
    }, 15000);

    const handleFlush = () => {
      if (schemaMissing) return;
      const current = dailyUsageRef.current;
      if (current.uid === uid) {
        void syncMyDailyUsage(uid, current.date, current.seconds).catch(() => {});
      }
    };

    window.addEventListener('pagehide', handleFlush);
    document.addEventListener('visibilitychange', handleFlush);

    return () => {
      clearInterval(tickTimer);
      clearInterval(syncTimer);
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', handleFlush);
      handleFlush();
    };
  }, [authReady, user, isApproved, isAdmin, appSettings, schemaMissing]);

  const flushDailyUsage = useCallback(async () => {
    if (!user || !isApproved || isAdmin || schemaMissing) return;
    const current = dailyUsageRef.current;
    if (current.uid === user.id) {
      await syncMyDailyUsage(user.id, current.date, current.seconds).catch(() => {});
    }
  }, [user, isApproved, isAdmin, schemaMissing]);

  const setLockoutState = useCallback((reason: DailyLockoutReason) => {
    lockoutTriggeredRef.current = true;
    setDailyLockout(reason);
  }, []);

  const clearDailyLockout = useCallback(() => {
    lockoutTriggeredRef.current = false;
    setDailyLockout(null);
  }, []);

  const visitorRemainingSec = Math.max(0, visitorLimitSeconds - visitorElapsedSec);
  const visitorExpired = authReady && !user && visitorRemainingSec <= 0;

  const dailyUsedSeconds =
    user && dailyUsage.uid === user.id && dailyUsage.date === getLocalDateKey()
      ? dailyUsage.seconds
      : 0;

  const dailyRemainingSeconds = useMemo(() => {
    if (!user || !isApproved || isAdmin || !appSettings.daily_limit_enabled) {
      return null;
    }
    return Math.max(0, appSettings.daily_limit_seconds - dailyUsedSeconds);
  }, [
    user,
    isApproved,
    isAdmin,
    appSettings.daily_limit_enabled,
    appSettings.daily_limit_seconds,
    dailyUsedSeconds,
  ]);

  const isSessionEnded = Boolean(dailyLockout) || visitorExpired;
  const isBlocked = isSessionEnded;

  const sessionEndedMessage = useMemo(() => {
    if (dailyLockout) {
      return buildLockoutMessage(dailyLockout);
    }
    if (visitorExpired) {
      return `Session terminée : votre temps de découverte (${formatDurationCompactHms(visitorLimitSeconds)}) est dépassé. Connectez-vous pour continuer.`;
    }
    return null;
  }, [dailyLockout, visitorExpired, visitorLimitSeconds]);

  return {
    appSettings,
    checkingUsage,
    visitorElapsedSec,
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
    setLockoutState,
    clearDailyLockout,
    flushDailyUsage,
  };
}
