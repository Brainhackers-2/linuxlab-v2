'use client';

import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import supabaseConfig from '../supabase-config.json';
import type { GlobalLeaderboardEntry, LeaderboardPeriod } from '@/app/api/duel/leaderboard/route';
import type { DuelFormat } from '@/app/api/duel/route';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || supabaseConfig.url;
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || supabaseConfig.publishableKey;

export const ADMIN_EMAIL = (
  process.env.NEXT_PUBLIC_ADMIN_EMAIL ||
  supabaseConfig.adminEmail ||
  'admin@linuxlab.sn'
).toLowerCase();

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!clientInstance) {
    clientInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return clientInstance;
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  const supabase = getSupabaseClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export type MembershipStatus = 'pending' | 'approved' | 'rejected';
export type UserRole = 'member' | 'admin';
export type ReportFrequency = 'every_two_days' | 'weekly' | 'manual';

export interface MemberProfile {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string;
  email: string | null;
  whatsapp_number: string;
  role: UserRole;
  membership_status: MembershipStatus;
  rejection_reason: string | null;
  approved_at: string | null;
  daily_usage_date?: string;
  daily_usage_seconds?: number;
  created_at: string;
  last_active_at: string;
}

export interface AppAccessSettings {
  id: string;
  visitor_discovery_seconds: number;
  daily_limit_enabled: boolean;
  daily_limit_seconds: number;
  schedule_enabled: boolean;
  allowed_start_time: string;
  allowed_end_time: string;
  admin_email?: string;
  updated_at?: string;
}

export const DEFAULT_APP_ACCESS_SETTINGS: AppAccessSettings = {
  id: 'default',
  visitor_discovery_seconds: 120,
  daily_limit_enabled: true,
  daily_limit_seconds: 18000, // 5 heures par défaut
  schedule_enabled: false,
  allowed_start_time: '08:00',
  allowed_end_time: '22:00',
};

export interface AppNotification {
  id: string;
  user_id: string;
  type:
    | 'membership_submitted'
    | 'membership_approved'
    | 'membership_rejected'
    | 'report_sent'
    | 'info';
  title: string;
  message: string;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface MemberRankingEntry {
  user_id: string;
  display_name: string;
  role: UserRole;
  tp_count: number;
  modules_count: number;
  commands_count: number;
  terminal_seconds: number;
  duel_best_score: number;
  score_total: number;
  rank: number;
}

export interface AdminMemberOverview {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string;
  email: string | null;
  whatsapp_number: string;
  role: UserRole;
  membership_status: MembershipStatus;
  rejection_reason: string | null;
  daily_usage_date?: string;
  daily_usage_seconds?: number;
  last_active_at: string;
  created_at: string;
  tp_count: number;
  modules_count: number;
  explored_count: number;
  commands_count: number;
  terminal_seconds: number;
  duel_best_score: number;
  score_total: number;
}

export interface ReportSettings {
  id: string;
  frequency: ReportFrequency;
  auto_whatsapp: boolean;
  include_top_n: number;
  last_sent_at: string | null;
  next_due_at: string | null;
  updated_at: string;
}

export interface ReportLogEntry {
  id: string;
  generated_by: string | null;
  frequency: ReportFrequency;
  channel: 'pdf' | 'whatsapp' | 'both';
  recipients_count: number;
  sent_count: number;
  failed_count: number;
  summary_text: string;
  details: Array<{
    memberName: string;
    whatsappNumber: string;
    status: 'sent' | 'manual_link' | 'failed';
    waLink?: string;
    webLink?: string;
    error?: string;
  }>;
  created_at: string;
}

export interface CloudProgressPayload {
  solvedStepIds: string[];
  exploredModuleIds: string[];
  completedModules: string[];
  hasUsedRoot: boolean;
  totalTerminalSeconds: number;
  successfulCommandsCount: number;
  dailyCommands: Record<string, number>;
  commandCounts: Record<string, number>;
}

export function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: string; message?: string };
  return (
    e.code === 'PGRST205' ||
    e.code === '42P01' ||
    e.code === 'PGRST202' ||
    Boolean(e.message && /schema cache|does not exist/i.test(e.message))
  );
}

export function normalizeWhatsAppNumber(raw: string): string | null {
  let cleaned = raw.trim().replace(/[\s().-]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }
  if (!cleaned.startsWith('+')) {
    if (/^\d{8,15}$/.test(cleaned)) {
      cleaned = `+${cleaned}`;
    } else {
      return null;
    }
  }
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function buildWhatsAppDirectUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppWebUrl(phone?: string, text?: string): string {
  const digits = phone ? phone.replace(/[^\d]/g, '') : '';
  const trimmedText = text ? text.trim() : '';

  if (digits && trimmedText) {
    return `https://web.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(trimmedText)}`;
  }
  if (digits) {
    return `https://web.whatsapp.com/send?phone=${digits}`;
  }
  if (trimmedText) {
    return `https://web.whatsapp.com/send?text=${encodeURIComponent(trimmedText)}`;
  }
  return 'https://web.whatsapp.com/';
}

export function computeNextDueAt(frequency: ReportFrequency, from = new Date()): string | null {
  if (frequency === 'manual') return null;
  const days = frequency === 'every_two_days' ? 2 : 7;
  const next = new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
  return next.toISOString();
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDurationCompactHms(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  if (m > 0) {
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
  return `${s}s`;
}

export function formatDiscoveryDurationLabel(totalSec: number): string {
  const safe = Math.max(10, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const remM = mins % 60;
    return remM > 0 ? `${h}h ${remM} min` : `${h}h`;
  }
  if (mins > 0 && secs > 0) return `${mins} min ${secs}s`;
  if (mins > 0) return `${mins} min`;
  return `${secs}s`;
}

function parseMinutesOfDay(hhmm: string, fallbackMinutes: number): number {
  const match = /^(\d{2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return fallbackMinutes;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallbackMinutes;
  return hh * 60 + mm;
}

export function isWithinDailySchedule(
  settings: AppAccessSettings,
  now = new Date(),
  overrideHhmm?: string
): { allowed: boolean; reason: 'ok' | 'before_start' | 'after_end' } {
  if (!settings.schedule_enabled) {
    return { allowed: true, reason: 'ok' };
  }
  const nowMin = overrideHhmm
    ? parseMinutesOfDay(overrideHhmm, now.getHours() * 60 + now.getMinutes())
    : now.getHours() * 60 + now.getMinutes();
  const startMin = parseMinutesOfDay(settings.allowed_start_time, 8 * 60);
  const endMin = parseMinutesOfDay(settings.allowed_end_time, 22 * 60);

  if (startMin === endMin) {
    return { allowed: true, reason: 'ok' };
  }
  if (startMin < endMin) {
    if (nowMin < startMin) return { allowed: false, reason: 'before_start' };
    if (nowMin >= endMin) return { allowed: false, reason: 'after_end' };
    return { allowed: true, reason: 'ok' };
  }
  // Overnight window (e.g., 18:00 -> 06:00)
  if (nowMin >= startMin || nowMin < endMin) {
    return { allowed: true, reason: 'ok' };
  }
  return { allowed: false, reason: 'after_end' };
}

export function getSecondsUntilMidnight(now = new Date()): number {
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  return Math.max(0, Math.floor((tomorrow.getTime() - now.getTime()) / 1000));
}

const APP_SETTINGS_CACHE_KEY = 'linuxlab-app-access-settings';

function sanitizeAppSettings(raw: Partial<AppAccessSettings> | null | undefined): AppAccessSettings {
  if (!raw) return DEFAULT_APP_ACCESS_SETTINGS;
  const discoverySec =
    typeof raw.visitor_discovery_seconds === 'number' && Number.isFinite(raw.visitor_discovery_seconds)
      ? Math.min(14400, Math.max(10, Math.floor(raw.visitor_discovery_seconds)))
      : DEFAULT_APP_ACCESS_SETTINGS.visitor_discovery_seconds;
  const dailyLimitSec =
    typeof raw.daily_limit_seconds === 'number' && Number.isFinite(raw.daily_limit_seconds)
      ? Math.min(86400, Math.max(60, Math.floor(raw.daily_limit_seconds)))
      : DEFAULT_APP_ACCESS_SETTINGS.daily_limit_seconds;
  const start =
    typeof raw.allowed_start_time === 'string' && /^\d{2}:\d{2}$/.test(raw.allowed_start_time)
      ? raw.allowed_start_time
      : DEFAULT_APP_ACCESS_SETTINGS.allowed_start_time;
  const end =
    typeof raw.allowed_end_time === 'string' && /^\d{2}:\d{2}$/.test(raw.allowed_end_time)
      ? raw.allowed_end_time
      : DEFAULT_APP_ACCESS_SETTINGS.allowed_end_time;

  return {
    id: 'default',
    visitor_discovery_seconds: discoverySec,
    daily_limit_enabled:
      typeof raw.daily_limit_enabled === 'boolean'
        ? raw.daily_limit_enabled
        : DEFAULT_APP_ACCESS_SETTINGS.daily_limit_enabled,
    daily_limit_seconds: dailyLimitSec,
    schedule_enabled:
      typeof raw.schedule_enabled === 'boolean'
        ? raw.schedule_enabled
        : DEFAULT_APP_ACCESS_SETTINGS.schedule_enabled,
    allowed_start_time: start,
    allowed_end_time: end,
    admin_email: typeof raw.admin_email === 'string' ? raw.admin_email.trim().toLowerCase() : undefined,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
  };
}

export function readCachedAppAccessSettings(): AppAccessSettings {
  if (typeof window === 'undefined') return DEFAULT_APP_ACCESS_SETTINGS;
  try {
    const raw = window.localStorage.getItem(APP_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_APP_ACCESS_SETTINGS;
    return sanitizeAppSettings(JSON.parse(raw) as Partial<AppAccessSettings>);
  } catch {
    return DEFAULT_APP_ACCESS_SETTINGS;
  }
}

function writeCachedAppAccessSettings(settings: AppAccessSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

function sanitizeIdList(arr: unknown, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    if (typeof item === 'string') {
      const trimmed = item.trim().slice(0, 128);
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
        if (out.length >= maxLen) break;
      }
    }
  }
  return out;
}

function sanitizeDailyMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(
      ([k, v]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(k) &&
        typeof v === 'number' &&
        Number.isFinite(v) &&
        v >= 0
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-31);
  const out: Record<string, number> = {};
  for (const [k, v] of entries) {
    out[k] = Math.min(1000000, Math.floor(v as number));
  }
  return out;
}

function sanitizeCommandCountMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(
      ([k, v]) =>
        /^[a-z0-9._+-]{1,24}$/i.test(k) &&
        typeof v === 'number' &&
        Number.isFinite(v) &&
        v > 0
    )
    .sort(([, a], [, b]) => (b as number) - (a as number))
    .slice(0, 200);
  const out: Record<string, number> = {};
  for (const [k, v] of entries) {
    out[k.toLowerCase()] = Math.min(1000000, Math.floor(v as number));
  }
  return out;
}

export async function signInWithEmailPassword(email: string, password: string) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function signUpMembershipRequest(params: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  whatsappNumber: string;
}): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
  const supabase = getSupabaseClient();
  const firstName = params.firstName.trim().slice(0, 60);
  const lastName = params.lastName.trim().slice(0, 60);
  const email = params.email.trim().toLowerCase();
  const normalizedWa = normalizeWhatsAppNumber(params.whatsappNumber);
  if (!normalizedWa) {
    throw new Error('Numéro WhatsApp invalide (utilisez le format international, ex: +221771234567).');
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password: params.password,
    options: {
      data: {
        first_name: firstName,
        last_name: lastName,
        full_name: `${firstName} ${lastName}`.trim(),
        whatsapp_number: normalizedWa,
      },
    },
  });

  if (error) throw error;
  const needsEmailConfirmation = Boolean(data.user && !data.session);
  return { user: data.user, needsEmailConfirmation };
}

export async function signOutSupabase(): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function fetchMyProfile(user: User): Promise<{
  profile: MemberProfile | null;
  schemaMissing: boolean;
}> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return { profile: null, schemaMissing: true };
    }
    throw error;
  }

  if (data) {
    return { profile: data as MemberProfile, schemaMissing: false };
  }

  // Fallback self-heal if trigger didn't run before user existed
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const firstName =
    typeof meta.first_name === 'string' && meta.first_name.trim()
      ? meta.first_name.trim().slice(0, 60)
      : (user.email?.split('@')[0] || 'Etudiant').slice(0, 60);
  const lastName =
    typeof meta.last_name === 'string' && meta.last_name.trim()
      ? meta.last_name.trim().slice(0, 60)
      : '';
  const displayName = `${firstName} ${lastName}`.trim() || 'Etudiant';
  const whatsappNumber =
    typeof meta.whatsapp_number === 'string' ? meta.whatsapp_number.trim().slice(0, 24) : '';

  const { data: inserted, error: insertErr } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        first_name: firstName,
        last_name: lastName,
        display_name: displayName,
        email: user.email || null,
        whatsapp_number: whatsappNumber,
        role: 'member',
        membership_status: 'pending',
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (insertErr) {
    if (isMissingSchemaError(insertErr)) {
      return { profile: null, schemaMissing: true };
    }
    throw insertErr;
  }

  return { profile: inserted as MemberProfile, schemaMissing: false };
}

export async function touchLastActive(uid: string): Promise<void> {
  const supabase = getSupabaseClient();
  await supabase
    .from('profiles')
    .update({ last_active_at: new Date().toISOString() })
    .eq('id', uid);
}

export async function loadCloudProgress(uid: string): Promise<CloudProgressPayload | null> {
  const supabase = getSupabaseClient();
  const [{ data: prog, error: progErr }, { data: stats, error: statsErr }] = await Promise.all([
    supabase.from('user_progress').select('*').eq('user_id', uid).maybeSingle(),
    supabase.from('user_stats').select('*').eq('user_id', uid).maybeSingle(),
  ]);

  if (progErr && !isMissingSchemaError(progErr)) throw progErr;
  if (statsErr && !isMissingSchemaError(statsErr)) throw statsErr;
  if (!prog && !stats) return null;

  return {
    solvedStepIds: sanitizeIdList(prog?.solved_step_ids, 500),
    exploredModuleIds: sanitizeIdList(prog?.explored_module_ids, 100),
    completedModules: sanitizeIdList(prog?.completed_modules, 100),
    hasUsedRoot: Boolean(prog?.has_used_root),
    totalTerminalSeconds:
      typeof stats?.total_terminal_seconds === 'number' && stats.total_terminal_seconds >= 0
        ? Math.floor(stats.total_terminal_seconds)
        : 0,
    successfulCommandsCount:
      typeof stats?.successful_commands_count === 'number' && stats.successful_commands_count >= 0
        ? Math.floor(stats.successful_commands_count)
        : 0,
    dailyCommands: sanitizeDailyMap(stats?.daily_commands),
    commandCounts: sanitizeCommandCountMap(stats?.command_counts),
  };
}

export async function saveCloudProgress(
  uid: string,
  payload: CloudProgressPayload
): Promise<void> {
  const supabase = getSupabaseClient();
  const [{ error: progErr }, { error: statsErr }] = await Promise.all([
    supabase.from('user_progress').upsert(
      {
        user_id: uid,
        solved_step_ids: sanitizeIdList(payload.solvedStepIds, 500),
        explored_module_ids: sanitizeIdList(payload.exploredModuleIds, 100),
        completed_modules: sanitizeIdList(payload.completedModules, 100),
        has_used_root: Boolean(payload.hasUsedRoot),
      },
      { onConflict: 'user_id' }
    ),
    supabase.from('user_stats').upsert(
      {
        user_id: uid,
        total_terminal_seconds: Math.min(
          10000000,
          Math.max(0, Math.floor(payload.totalTerminalSeconds))
        ),
        successful_commands_count: Math.min(
          10000000,
          Math.max(0, Math.floor(payload.successfulCommandsCount))
        ),
        daily_commands: sanitizeDailyMap(payload.dailyCommands),
        command_counts: sanitizeCommandCountMap(payload.commandCounts),
      },
      { onConflict: 'user_id' }
    ),
  ]);

  if (progErr && !isMissingSchemaError(progErr)) throw progErr;
  if (statsErr && !isMissingSchemaError(statsErr)) throw statsErr;
}

export async function fetchMyNotifications(uid: string): Promise<AppNotification[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
  return (data || []) as AppNotification[];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const supabase = getSupabaseClient();
  await supabase.from('notifications').update({ is_read: true }).eq('id', notificationId);
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  const supabase = getSupabaseClient();
  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', uid)
    .eq('is_read', false);
}

export async function fetchMemberRankings(): Promise<MemberRankingEntry[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_member_rankings');
  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
  return (data || []) as MemberRankingEntry[];
}

export async function adminFetchMembersOverview(): Promise<AdminMemberOverview[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('admin_get_members_overview');
  if (error) throw error;
  return (data || []) as AdminMemberOverview[];
}

export async function adminReviewMembership(
  targetUserId: string,
  decision: MembershipStatus,
  reason?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('admin_review_membership', {
    target_user_id: targetUserId,
    decision,
    reason: reason?.trim() || null,
  });
  if (error) throw error;
}

export async function adminSetUserRole(
  targetUserId: string,
  role: UserRole
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', targetUserId);
  if (error) throw error;
}

export async function adminDeleteMemberProfile(targetUserId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('profiles').delete().eq('id', targetUserId);
  if (error) throw error;
}

export async function fetchReportSettings(): Promise<ReportSettings | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('report_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();
  if (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }
  return (data as ReportSettings | null) ?? null;
}

export async function saveReportSettings(params: {
  frequency: ReportFrequency;
  auto_whatsapp: boolean;
  include_top_n: number;
  updated_by: string;
  markSentNow?: boolean;
}): Promise<ReportSettings> {
  const supabase = getSupabaseClient();
  const now = new Date();
  const payload: Record<string, unknown> = {
    id: 'default',
    frequency: params.frequency,
    auto_whatsapp: params.auto_whatsapp,
    include_top_n: Math.min(100, Math.max(3, params.include_top_n)),
    updated_by: params.updated_by,
    next_due_at: computeNextDueAt(params.frequency, now),
  };
  if (params.markSentNow) {
    payload.last_sent_at = now.toISOString();
  }
  const { data, error } = await supabase
    .from('report_settings')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();
  if (error) throw error;
  return data as ReportSettings;
}

export async function fetchReportLogs(): Promise<ReportLogEntry[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('report_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
  return (data || []) as ReportLogEntry[];
}

export async function insertReportLog(params: {
  generated_by: string;
  frequency: ReportFrequency;
  channel: 'pdf' | 'whatsapp' | 'both';
  recipients_count: number;
  sent_count: number;
  failed_count: number;
  summary_text: string;
  details: ReportLogEntry['details'];
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('report_logs').insert(params);
  if (error) throw error;
}

export async function fetchAppAccessSettings(): Promise<AppAccessSettings> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('app_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return readCachedAppAccessSettings();
    }
    throw error;
  }

  if (!data) {
    return readCachedAppAccessSettings();
  }

  const normalized = sanitizeAppSettings(data as Partial<AppAccessSettings>);
  writeCachedAppAccessSettings(normalized);
  return normalized;
}

export async function saveAppAccessSettings(params: {
  visitor_discovery_seconds: number;
  daily_limit_enabled: boolean;
  daily_limit_seconds: number;
  schedule_enabled: boolean;
  allowed_start_time: string;
  allowed_end_time: string;
  admin_email?: string;
  updated_by: string;
}): Promise<{ settings: AppAccessSettings; savedToDb: boolean }> {
  const normalized = sanitizeAppSettings(params);
  writeCachedAppAccessSettings(normalized);

  const supabase = getSupabaseClient();
  const payload: Record<string, unknown> = {
    id: 'default',
    visitor_discovery_seconds: normalized.visitor_discovery_seconds,
    daily_limit_enabled: normalized.daily_limit_enabled,
    daily_limit_seconds: normalized.daily_limit_seconds,
    schedule_enabled: normalized.schedule_enabled,
    allowed_start_time: normalized.allowed_start_time,
    allowed_end_time: normalized.allowed_end_time,
    updated_by: params.updated_by,
  };
  if (params.admin_email && params.admin_email.includes('@')) {
    payload.admin_email = params.admin_email.trim().toLowerCase();
  }

  const { data, error } = await supabase
    .from('app_settings')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaError(error)) {
      return { settings: normalized, savedToDb: false };
    }
    throw error;
  }

  const saved = sanitizeAppSettings(data as Partial<AppAccessSettings>);
  writeCachedAppAccessSettings(saved);
  return { settings: saved, savedToDb: true };
}

export async function fetchServerTimeInfo(): Promise<{
  serverDate: string;
  serverHhmm: string;
} | null> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_server_time_info');
    if (error || !data) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (
      row &&
      typeof row.server_date === 'string' &&
      typeof row.server_hhmm === 'string'
    ) {
      return {
        serverDate: row.server_date,
        serverHhmm: row.server_hhmm,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function syncMyDailyUsage(
  uid: string,
  dateKey: string,
  seconds: number
): Promise<void> {
  const supabase = getSupabaseClient();
  const safeSeconds = Math.min(86400, Math.max(0, Math.floor(seconds)));
  const { error } = await supabase.rpc('increment_my_daily_usage', {
    p_date: dateKey,
    p_seconds: safeSeconds,
  });

  if (error && !isMissingSchemaError(error)) {
    // Fallback direct update if RPC isn't deployed yet
    await supabase
      .from('profiles')
      .update({
        daily_usage_date: dateKey,
        daily_usage_seconds: safeSeconds,
        last_active_at: new Date().toISOString(),
      })
      .eq('id', uid);
  }
}

export async function adminResetMemberDailyUsage(targetUserId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('admin_reset_member_daily_usage', {
    target_user_id: targetUserId,
  });
  if (error) throw error;
}

export async function sendMemberNotification(params: {
  userId: string;
  type: AppNotification['type'];
  title: string;
  message: string;
}): Promise<void> {
  const supabase = getSupabaseClient();
  await supabase.from('notifications').insert({
    user_id: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
  });
}

export async function submitSupabaseLeaderboardScore(params: {
  matchId: string;
  playerName: string;
  score: number;
  total: number;
  elapsedMs: number;
  mistakes: number;
  format: DuelFormat;
  mode: 'online' | 'ai' | 'local';
  verified: boolean;
}): Promise<void> {
  if (!params.verified || params.score <= 0) return;
  const supabase = getSupabaseClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return;

  const total = Math.min(50, Math.max(1, Math.floor(params.total)));
  const score = Math.min(total, Math.max(1, Math.floor(params.score)));
  const elapsedMs = Math.min(3600000, Math.max(100, Math.round(params.elapsedMs)));
  const mistakes = Math.min(500, Math.max(0, Math.floor(params.mistakes)));
  const playerName = (params.playerName || 'Etudiant').trim().slice(0, 60) || 'Etudiant';
  const rawId = `${params.matchId}_${user.id}`.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);

  const { error } = await supabase.from('duel_leaderboard').upsert(
    {
      id: rawId || `lb_${Date.now()}_${user.id.slice(0, 12)}`,
      user_id: user.id,
      player_name: playerName,
      score,
      total,
      elapsed_ms: elapsedMs,
      mistakes,
      format: params.format,
      mode: params.mode,
      verified: true,
    },
    { onConflict: 'id' }
  );

  if (error && !isMissingSchemaError(error)) {
    throw error;
  }
}

export interface TempAccessCode {
  id: string;
  code: string;
  label: string;
  duration_minutes: number;
  first_used_at: string | null;
  expires_at: string | null;
  is_revoked: boolean;
  created_by: string | null;
  created_at: string;
}

export interface TempAccessSession {
  code: string;
  label: string;
  durationMinutes: number;
  remainingSeconds: number;
  expiresAt?: string;
}

export function generateRandomTempCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `LNX-${suffix}`;
}

export async function adminFetchTempAccessCodes(): Promise<TempAccessCode[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('temp_access_codes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
  return (data || []) as TempAccessCode[];
}

export async function adminCreateTempAccessCode(params: {
  label: string;
  durationMinutes: number;
  code?: string;
  createdBy: string;
}): Promise<TempAccessCode> {
  const supabase = getSupabaseClient();
  const cleanLabel = params.label.trim().slice(0, 80) || 'Utilisateur temporaire';
  const durationMinutes = Math.min(43200, Math.max(1, Math.floor(params.durationMinutes)));
  const cleanCode = (params.code?.trim() || generateRandomTempCode())
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);

  if (cleanCode.length < 4) {
    throw new Error('Le code doit contenir au moins 4 caractères (lettres/chiffres).');
  }

  const { data, error } = await supabase
    .from('temp_access_codes')
    .insert({
      code: cleanCode,
      label: cleanLabel,
      duration_minutes: durationMinutes,
      created_by: params.createdBy,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error(`Le code "${cleanCode}" existe déjà. Choisissez un autre code.`);
    }
    throw error;
  }
  return data as TempAccessCode;
}

export async function adminRevokeTempAccessCode(id: string, revoked: boolean): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('temp_access_codes')
    .update({ is_revoked: revoked })
    .eq('id', id);
  if (error) throw error;
}

export async function adminDeleteTempAccessCode(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('temp_access_codes').delete().eq('id', id);
  if (error) throw error;
}

export async function adminExtendTempAccessCode(
  tc: TempAccessCode,
  extraMinutes: number
): Promise<TempAccessCode> {
  const supabase = getSupabaseClient();
  const nextDuration = Math.min(43200, tc.duration_minutes + extraMinutes);
  let nextExpiresAt = tc.expires_at;
  if (tc.first_used_at) {
    const baseMs = tc.expires_at
      ? Math.max(Date.now(), new Date(tc.expires_at).getTime())
      : Date.now();
    nextExpiresAt = new Date(baseMs + extraMinutes * 60_000).toISOString();
  }
  const { data, error } = await supabase
    .from('temp_access_codes')
    .update({
      duration_minutes: nextDuration,
      expires_at: nextExpiresAt,
      is_revoked: false,
    })
    .eq('id', tc.id)
    .select('*')
    .single();
  if (error) throw error;
  return data as TempAccessCode;
}

export interface AdminMemberDetail {
  solvedStepIds: string[];
  completedModules: string[];
  exploredModuleIds: string[];
  hasUsedRoot: boolean;
  commandCounts: Record<string, number>;
  dailyCommands: Record<string, number>;
}

export async function adminFetchMemberDetails(userId: string): Promise<AdminMemberDetail> {
  const supabase = getSupabaseClient();
  const [{ data: prog }, { data: stats }] = await Promise.all([
    supabase.from('user_progress').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('user_stats').select('*').eq('user_id', userId).maybeSingle(),
  ]);
  return {
    solvedStepIds: sanitizeIdList(prog?.solved_step_ids, 500),
    completedModules: sanitizeIdList(prog?.completed_modules, 100),
    exploredModuleIds: sanitizeIdList(prog?.explored_module_ids, 100),
    hasUsedRoot: Boolean(prog?.has_used_root),
    commandCounts: sanitizeCommandCountMap(stats?.command_counts),
    dailyCommands: sanitizeDailyMap(stats?.daily_commands),
  };
}

export interface AdminAuditLog {
  id: string;
  admin_id: string | null;
  action: string;
  target_label: string;
  details: string;
  created_at: string;
}

export async function adminFetchAuditLogs(): Promise<AdminAuditLog[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }
  return (data || []) as AdminAuditLog[];
}

export async function insertAdminAuditLog(params: {
  adminId: string;
  action: string;
  targetLabel?: string;
  details?: string;
}): Promise<void> {
  try {
    const supabase = getSupabaseClient();
    await supabase.from('admin_audit_logs').insert({
      admin_id: params.adminId,
      action: params.action.slice(0, 80),
      target_label: (params.targetLabel || '').slice(0, 120),
      details: (params.details || '').slice(0, 300),
    });
  } catch {
    // ignore if audit table not yet created
  }
}

export async function redeemTempAccessCode(
  code: string
): Promise<{ ok: true; session: TempAccessSession } | { ok: false; error: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('redeem_temp_access_code', {
    p_code: code.trim().toUpperCase(),
  });
  if (error) {
    return {
      ok: false,
      error: isMissingSchemaError(error)
        ? 'Exécutez d’abord le SQL temp_access_codes dans Supabase.'
        : error.message || 'Impossible de vérifier le code.',
    };
  }
  const res = data as {
    ok?: boolean;
    error?: string;
    code?: string;
    label?: string;
    duration_minutes?: number;
    expires_at?: string;
    remaining_seconds?: number;
  } | null;

  if (!res || !res.ok || !res.code) {
    return { ok: false, error: res?.error || 'Code invalide ou expiré.' };
  }

  return {
    ok: true,
    session: {
      code: res.code,
      label: res.label || 'Invité',
      durationMinutes: Number(res.duration_minutes || 60),
      remainingSeconds: Math.max(0, Number(res.remaining_seconds || 0)),
      expiresAt: res.expires_at,
    },
  };
}

export async function checkTempAccessCode(
  code: string
): Promise<{ ok: true; session: TempAccessSession } | { ok: false; error: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('check_temp_access_code', {
    p_code: code.trim().toUpperCase(),
  });
  if (error) {
    return { ok: false, error: error.message || 'Erreur de vérification.' };
  }
  const res = data as {
    ok?: boolean;
    error?: string;
    code?: string;
    label?: string;
    duration_minutes?: number;
    expires_at?: string;
    remaining_seconds?: number;
  } | null;

  if (!res || !res.ok || !res.code) {
    return { ok: false, error: res?.error || 'Code expiré ou révoqué.' };
  }

  return {
    ok: true,
    session: {
      code: res.code,
      label: res.label || 'Invité',
      durationMinutes: Number(res.duration_minutes || 60),
      remainingSeconds: Math.max(0, Number(res.remaining_seconds || 0)),
      expiresAt: res.expires_at,
    },
  };
}

export async function fetchSupabaseLeaderboard(
  period: LeaderboardPeriod
): Promise<GlobalLeaderboardEntry[]> {
  const supabase = getSupabaseClient();
  const dayMs = 24 * 60 * 60 * 1000;
  const cutoffIso = new Date(Date.now() - (period === 'month' ? 30 : 7) * dayMs).toISOString();

  const { data, error } = await supabase
    .from('duel_leaderboard')
    .select('*')
    .eq('verified', true)
    .gte('score', 1)
    .gte('achieved_at', cutoffIso)
    .order('score', { ascending: false })
    .order('elapsed_ms', { ascending: true })
    .limit(60);

  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }

  return (data || []).map((row) => ({
    id: String(row.id),
    playerName: typeof row.player_name === 'string' ? row.player_name : 'Etudiant',
    score: typeof row.score === 'number' ? row.score : 0,
    total: typeof row.total === 'number' ? row.total : 1,
    elapsedMs: typeof row.elapsed_ms === 'number' ? row.elapsed_ms : 0,
    mistakes: typeof row.mistakes === 'number' ? row.mistakes : 0,
    format: row.format === 'typing' || row.format === 'terminal' ? row.format : 'quiz',
    mode: row.mode === 'ai' || row.mode === 'local' ? row.mode : 'online',
    achievedAt: row.achieved_at ? new Date(String(row.achieved_at)).getTime() : Date.now(),
  }));
}
