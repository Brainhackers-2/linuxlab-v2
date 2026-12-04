'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
  Phone,
  FileText,
  Send,
  RefreshCw,
  Search,
  Download,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  CalendarClock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Shield,
  MessageSquare,
  Sliders,
  RotateCcw,
  KeyRound,
  Eye,
  Plus,
  X,
} from 'lucide-react';
import {
  adminCreateTempAccessCode,
  adminDeleteMemberProfile,
  adminDeleteTempAccessCode,
  adminExtendTempAccessCode,
  adminFetchAuditLogs,
  adminFetchMemberDetails,
  adminFetchMembersOverview,
  adminFetchTempAccessCodes,
  adminResetMemberDailyUsage,
  adminReviewMembership,
  adminRevokeTempAccessCode,
  adminSetUserRole,
  buildWhatsAppWebUrl,
  fetchAppAccessSettings,
  fetchMemberRankings,
  fetchReportLogs,
  fetchReportSettings,
  formatDiscoveryDurationLabel,
  formatDurationCompactHms,
  generateRandomTempCode,
  getLocalDateKey,
  getSupabaseClient,
  insertAdminAuditLog,
  insertReportLog,
  isMissingSchemaError,
  normalizeWhatsAppNumber,
  saveAppAccessSettings,
  saveReportSettings,
  sendMemberNotification,
  type AdminAuditLog,
  type AdminMemberDetail,
  type AdminMemberOverview,
  type MemberRankingEntry,
  type ReportFrequency,
  type ReportLogEntry,
  type ReportSettings,
  type TempAccessCode,
} from '@/lib/supabase';
import { useAuth } from '@/components/AuthProvider';
import {
  formatDurationCompact,
  generateRankingPdf,
  getFrequencyLabelFr,
} from '@/lib/reports/pdfGenerator';

type AdminSubTab = 'requests' | 'members' | 'whatsapp' | 'reports' | 'access' | 'temp';

interface WhatsAppApiResultItem {
  userId: string;
  memberName: string;
  whatsappNumber: string;
  status: 'sent' | 'manual_link' | 'failed';
  waLink?: string;
  webLink?: string;
  error?: string;
}

function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminDashboardView() {
  const { user, isAdmin, schemaMissing, refreshNotifications, refreshAppSettings } = useAuth();
  const [subTab, setSubTab] = useState<AdminSubTab>('requests');

  const [members, setMembers] = useState<AdminMemberOverview[]>([]);
  const [rankings, setRankings] = useState<MemberRankingEntry[]>([]);
  const [reportSettings, setReportSettings] = useState<ReportSettings | null>(null);
  const [reportLogs, setReportLogs] = useState<ReportLogEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [memberFilter, setMemberFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Report settings form state
  const [freqDraft, setFreqDraft] = useState<ReportFrequency>('weekly');
  const [autoWaDraft, setAutoWaDraft] = useState<boolean>(true);
  const [topNDraft, setTopNDraft] = useState<number>(15);
  const [savingSettings, setSavingSettings] = useState(false);
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [clickedSendIds, setClickedSendIds] = useState<Record<string, boolean>>({});
  const [lastDispatchResults, setLastDispatchResults] = useState<{
    mode: 'cloud_api' | 'wa_me_fallback';
    results: WhatsAppApiResultItem[];
  } | null>(null);

  // Access settings (discovery time, daily hours quota & schedule window)
  const [discoveryMinutesDraft, setDiscoveryMinutesDraft] = useState<number>(2);
  const [dailyLimitEnabledDraft, setDailyLimitEnabledDraft] = useState<boolean>(true);
  const [dailyLimitHoursDraft, setDailyLimitHoursDraft] = useState<number>(5);
  const [dailyLimitMinutesDraft, setDailyLimitMinutesDraft] = useState<number>(0);
  const [scheduleEnabledDraft, setScheduleEnabledDraft] = useState<boolean>(false);
  const [allowedStartDraft, setAllowedStartDraft] = useState<string>('08:00');
  const [allowedEndDraft, setAllowedEndDraft] = useState<string>('22:00');
  const [adminEmailDraft, setAdminEmailDraft] = useState<string>('');
  const [savingAccessSettings, setSavingAccessSettings] = useState<boolean>(false);

  // Temporary access codes state
  const [tempCodes, setTempCodes] = useState<TempAccessCode[]>([]);
  const [tempLabelDraft, setTempLabelDraft] = useState('');
  const [tempDurationMinutesDraft, setTempDurationMinutesDraft] = useState<number>(60);
  const [tempCustomCodeDraft, setTempCustomCodeDraft] = useState('');
  const [creatingTempCode, setCreatingTempCode] = useState(false);

  // Bulk approval, Member inspection & Audit logs
  const [bulkApproving, setBulkApproving] = useState(false);
  const [inspectedMember, setInspectedMember] = useState<AdminMemberOverview | null>(null);
  const [inspectedDetail, setInspectedDetail] = useState<AdminMemberDetail | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const loadAllAdminData = useCallback(async () => {
    if (!isAdmin || schemaMissing) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [overviewRows, rankingRows, settingsRow, logRows, accessSettingsRow, tempCodeRows, auditRows] =
        await Promise.all([
          adminFetchMembersOverview(),
          fetchMemberRankings(),
          fetchReportSettings(),
          fetchReportLogs(),
          fetchAppAccessSettings(),
          adminFetchTempAccessCodes().catch(() => [] as TempAccessCode[]),
          adminFetchAuditLogs().catch(() => [] as AdminAuditLog[]),
        ]);
      setMembers(overviewRows);
      setRankings(rankingRows);
      setReportSettings(settingsRow);
      setReportLogs(logRows);
      setTempCodes(tempCodeRows);
      setAuditLogs(auditRows);
      setAdminEmailDraft(accessSettingsRow.admin_email || '');
      setNowTs(Date.now());
      if (settingsRow) {
        setFreqDraft(settingsRow.frequency);
        setAutoWaDraft(settingsRow.auto_whatsapp);
        setTopNDraft(settingsRow.include_top_n);
      }
      setDiscoveryMinutesDraft(
        Math.max(0.5, Math.round((accessSettingsRow.visitor_discovery_seconds / 60) * 10) / 10)
      );
      setDailyLimitEnabledDraft(accessSettingsRow.daily_limit_enabled);
      setDailyLimitHoursDraft(Math.floor(accessSettingsRow.daily_limit_seconds / 3600));
      setDailyLimitMinutesDraft(Math.floor((accessSettingsRow.daily_limit_seconds % 3600) / 60));
      setScheduleEnabledDraft(accessSettingsRow.schedule_enabled);
      setAllowedStartDraft(accessSettingsRow.allowed_start_time);
      setAllowedEndDraft(accessSettingsRow.allowed_end_time);
    } catch (err) {
      if (isMissingSchemaError(err)) {
        setStatusNotice({
          kind: 'err',
          text: 'Exécutez d’abord supabase/schema.sql dans Supabase SQL Editor.',
        });
      } else {
        setStatusNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Impossible de charger les données administrateur.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, schemaMissing]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      void loadAllAdminData();
    });
    return () => cancelAnimationFrame(rafId);
  }, [loadAllAdminData]);

  // Supabase Realtime: auto-refresh admin dashboard when requests, profiles, or temp codes change
  useEffect(() => {
    if (!isAdmin || schemaMissing) return;
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel('linuxlab-admin-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'membership_requests' }, () => {
        void loadAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void loadAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'temp_access_codes' }, () => {
        void adminFetchTempAccessCodes().then(setTempCodes).catch(() => {});
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAdmin, schemaMissing, loadAllAdminData]);

  const pendingMembers = useMemo(
    () => members.filter((m) => m.membership_status === 'pending'),
    [members]
  );
  const approvedMembers = useMemo(
    () => members.filter((m) => m.membership_status === 'approved' || m.role === 'admin'),
    [members]
  );
  const rejectedMembers = useMemo(
    () => members.filter((m) => m.membership_status === 'rejected'),
    [members]
  );

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (memberFilter !== 'all' && m.membership_status !== memberFilter) return false;
      if (!q) return true;
      return (
        m.display_name.toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.whatsapp_number || '').toLowerCase().includes(q)
      );
    });
  }, [members, memberFilter, searchQuery]);

  const isReportDue = useMemo(() => {
    if (!reportSettings || reportSettings.frequency === 'manual') return false;
    if (!reportSettings.next_due_at) return false;
    return new Date(reportSettings.next_due_at).getTime() <= nowTs;
  }, [reportSettings, nowTs]);

  const broadcastSummaryText = useMemo(() => {
    const topSlice = rankings.slice(0, Math.min(10, topNDraft));
    if (topSlice.length === 0) {
      return 'Classement LinuxLab — Consultez votre progression et vos TP sur LinuxLab.';
    }
    const lines = [
      `Classement LinuxLab (${getFrequencyLabelFr(freqDraft)}) :`,
      ...topSlice.map(
        (r) => `#${r.rank} ${r.display_name} — ${r.score_total} pts (${r.tp_count} TP · ${r.modules_count} cours)`
      ),
      '',
      'Bravo à tous les membres et bonne pratique sur LinuxLab !',
    ];
    return lines.join('\n');
  }, [rankings, topNDraft, freqDraft]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleReviewMember = async (
    target: AdminMemberOverview,
    decision: 'approved' | 'rejected'
  ) => {
    setActionBusyId(target.id);
    setStatusNotice(null);
    try {
      const reason = reasonDrafts[target.id] || '';
      await adminReviewMembership(target.id, decision, reason);
      setStatusNotice({
        kind: 'ok',
        text:
          decision === 'approved'
            ? `${target.display_name} a été accepté(e) et notifié(e).`
            : `La demande de ${target.display_name} a été refusée avec notification.`,
      });
      await Promise.all([loadAllAdminData(), refreshNotifications()]);
    } catch (err) {
      setStatusNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la validation.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleRole = async (target: AdminMemberOverview) => {
    if (target.id === user?.id) return;
    const nextRole = target.role === 'admin' ? 'member' : 'admin';
    setActionBusyId(target.id);
    setStatusNotice(null);
    try {
      await adminSetUserRole(target.id, nextRole);
      setStatusNotice({
        kind: 'ok',
        text: `${target.display_name} a maintenant le rôle ${nextRole === 'admin' ? 'Administrateur' : 'Membre'}.`,
      });
      await loadAllAdminData();
    } catch (err) {
      setStatusNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de modifier le rôle.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteMember = async (target: AdminMemberOverview) => {
    if (target.id === user?.id) return;
    setActionBusyId(target.id);
    setStatusNotice(null);
    try {
      await adminDeleteMemberProfile(target.id);
      setConfirmDeleteId(null);
      setStatusNotice({
        kind: 'ok',
        text: `Le profil de ${target.display_name} a été supprimé.`,
      });
      await loadAllAdminData();
    } catch (err) {
      setStatusNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Suppression impossible.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleResetMemberDailyQuota = async (target: AdminMemberOverview) => {
    setActionBusyId(target.id);
    setStatusNotice(null);
    try {
      await adminResetMemberDailyUsage(target.id);
      setStatusNotice({
        kind: 'ok',
        text: `Le temps d’utilisation d’aujourd’hui pour ${target.display_name} a été réinitialisé à 0.`,
      });
      await loadAllAdminData();
    } catch (err) {
      setStatusNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de réinitialiser le quota du jour.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSaveAccessSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingAccessSettings(true);
    setStatusNotice(null);
    try {
      const discoverySec = Math.min(
        14400,
        Math.max(10, Math.round((Number(discoveryMinutesDraft) || 2) * 60))
      );
      const safeHours = Math.min(24, Math.max(0, Math.floor(Number(dailyLimitHoursDraft) || 0)));
      const safeMins = Math.min(59, Math.max(0, Math.floor(Number(dailyLimitMinutesDraft) || 0)));
      const dailyLimitSec = Math.min(86400, Math.max(60, safeHours * 3600 + safeMins * 60));

      const { settings, savedToDb } = await saveAppAccessSettings({
        visitor_discovery_seconds: discoverySec,
        daily_limit_enabled: dailyLimitEnabledDraft,
        daily_limit_seconds: dailyLimitSec,
        schedule_enabled: scheduleEnabledDraft,
        allowed_start_time: allowedStartDraft || '08:00',
        allowed_end_time: allowedEndDraft || '22:00',
        admin_email: adminEmailDraft.trim() || undefined,
        updated_by: user.id,
      });

      await insertAdminAuditLog({
        adminId: user.id,
        action: 'update_access_settings',
        targetLabel: adminEmailDraft.trim() || 'Paramètres globaux',
        details: `Découverte ${discoverySec}s · Quota ${dailyLimitEnabledDraft ? dailyLimitSec + 's' : 'illimité'}`,
      });
      await refreshAppSettings();
      void adminFetchAuditLogs().then(setAuditLogs).catch(() => {});

      setStatusNotice({
        kind: 'ok',
        text: savedToDb
          ? `Paramètres d’accès enregistrés (Découverte : ${formatDiscoveryDurationLabel(settings.visitor_discovery_seconds)} · Quota : ${settings.daily_limit_enabled ? formatDurationCompactHms(settings.daily_limit_seconds) + '/jour' : 'Illimité'}).`
          : 'Paramètres enregistrés localement. Ré-exécutez supabase/schema.sql dans Supabase pour les synchroniser pour tous les membres.',
      });
    } catch (err) {
      setStatusNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible d’enregistrer les paramètres d’accès.',
      });
    } finally {
      setSavingAccessSettings(false);
    }
  };

  const handleExportWhatsAppCsv = () => {
    const header = ['Nom complet', 'Email', 'Numero WhatsApp', 'Statut', 'Score', 'TP', 'Cours'];
    const rows = members.map((m) => [
      `"${(m.display_name || '').replace(/"/g, '""')}"`,
      `"${(m.email || '').replace(/"/g, '""')}"`,
      `"${(m.whatsapp_number || '').replace(/"/g, '""')}"`,
      m.membership_status,
      String(m.score_total),
      String(m.tp_count),
      String(m.modules_count),
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `linuxlab-annuaire-whatsapp-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveReportSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingSettings(true);
    setStatusNotice(null);
    try {
      const saved = await saveReportSettings({
        frequency: freqDraft,
        auto_whatsapp: autoWaDraft,
        include_top_n: topNDraft,
        updated_by: user.id,
      });
      setReportSettings(saved);
      setStatusNotice({
        kind: 'ok',
        text: `Planification enregistrée (${getFrequencyLabelFr(saved.frequency)}).`,
      });
    } catch (err) {
      setStatusNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible d’enregistrer la configuration.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleGeneratePdfReport = async () => {
    if (!user || rankings.length === 0) return;
    setStatusNotice(null);
    const { exportedCount, filename } = generateRankingPdf(rankings, {
      frequency: freqDraft,
      topN: topNDraft,
    });
    const topSummary = rankings
      .slice(0, 5)
      .map((r) => `#${r.rank} ${r.display_name} (${r.score_total} pts)`)
      .join(' · ');
    try {
      await insertReportLog({
        generated_by: user.id,
        frequency: freqDraft,
        channel: 'pdf',
        recipients_count: exportedCount,
        sent_count: exportedCount,
        failed_count: 0,
        summary_text: `Export PDF (${filename}) : ${topSummary}`,
        details: [],
      });
      await loadAllAdminData();
      setStatusNotice({
        kind: 'ok',
        text: `Classement PDF généré (${exportedCount} membres · ${filename}).`,
      });
    } catch {
      setStatusNotice({
        kind: 'ok',
        text: `PDF téléchargé (${filename}).`,
      });
    }
  };

  const handleDispatchWhatsApp = async () => {
    if (!user || approvedMembers.length === 0) return;
    setDispatchBusy(true);
    setStatusNotice(null);
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        throw new Error('Session expirée. Reconnectez-vous.');
      }

      const rankById = new Map(rankings.map((r) => [r.user_id, r]));
      const sortedApproved = [...approvedMembers].sort((a, b) => {
        const ra = rankById.get(a.id)?.rank ?? 9999;
        const rb = rankById.get(b.id)?.rank ?? 9999;
        return ra - rb;
      });

      const topSummary = rankings
        .slice(0, Math.min(5, topNDraft))
        .map((r) => `#${r.rank} ${r.display_name} — ${r.score_total} pts`)
        .join('\n');

      const recipientsPayload = sortedApproved.map((m, idx) => {
        const ranked = rankById.get(m.id);
        return {
          userId: m.id,
          name: m.display_name,
          whatsappNumber: m.whatsapp_number,
          rank: ranked?.rank ?? idx + 1,
          score: ranked?.score_total ?? m.score_total,
          tpCount: ranked?.tp_count ?? m.tp_count,
          modulesCount: ranked?.modules_count ?? m.modules_count,
        };
      });

      const res = await fetch('/api/reports/whatsapp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipients: recipientsPayload,
          topSummary,
          frequency: freqDraft,
        }),
      });

      const payload = (await res.json()) as {
        mode?: 'cloud_api' | 'wa_me_fallback';
        sentCount?: number;
        failedCount?: number;
        results?: WhatsAppApiResultItem[];
        error?: string;
      };

      if (!res.ok || !payload.results) {
        throw new Error(payload.error || `Erreur serveur HTTP ${res.status}`);
      }

      setClickedSendIds({});
      setLastDispatchResults({
        mode: payload.mode || 'wa_me_fallback',
        results: payload.results,
      });

      // Notify members in-app & save report_logs + markSentNow
      await Promise.allSettled(
        recipientsPayload.map((r) =>
          sendMemberNotification({
            userId: r.userId,
            type: 'report_sent',
            title: 'Nouveau classement LinuxLab disponible',
            message: `Votre rang actuel : #${r.rank} avec ${r.score} pts (${r.tpCount} TP · ${r.modulesCount} cours).`,
          })
        )
      );

      await saveReportSettings({
        frequency: freqDraft,
        auto_whatsapp: autoWaDraft,
        include_top_n: topNDraft,
        updated_by: user.id,
        markSentNow: true,
      });

      await insertReportLog({
        generated_by: user.id,
        frequency: freqDraft,
        channel: 'whatsapp',
        recipients_count: recipientsPayload.length,
        sent_count: payload.sentCount ?? 0,
        failed_count: payload.failedCount ?? 0,
        summary_text: `Transmission WhatsApp (${getFrequencyLabelFr(freqDraft)}) — ${payload.sentCount ?? 0}/${recipientsPayload.length} prêt(s)/envoyé(s).`,
        details: payload.results.map((r) => ({
          memberName: r.memberName,
          whatsappNumber: r.whatsappNumber,
          status: r.status,
          waLink: r.waLink,
          webLink: r.webLink,
          error: r.error,
        })),
      });

      await loadAllAdminData();

      setStatusNotice({
        kind: 'ok',
        text:
          payload.mode === 'cloud_api'
            ? `Rapports WhatsApp envoyés via Cloud API : ${payload.sentCount} succès, ${payload.failedCount} échec(s).`
            : `Mode WhatsApp Web prêt pour ${payload.sentCount} membre(s) : cliquez pour ouvrir chaque conversation dans votre navigateur (sans Access Token).`,
      });
    } catch (err) {
      setStatusNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors de la transmission WhatsApp.',
      });
    } finally {
      setDispatchBusy(false);
    }
  };

  if (!isAdmin) {
    return (
      <section className="rounded-xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900/60 dark:bg-slate-900">
        <Shield className="mx-auto h-10 w-10 text-rose-500" />
        <h2 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Accès réservé à l’administrateur
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Cette section permet de valider les demandes d’adhésion, gérer les membres et transmettre les classements PDF/WhatsApp.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Espace Administrateur
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Validation des adhésions, annuaire WhatsApp, suivi des progressions et rapports PDF / WhatsApp
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildWhatsAppWebUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Ouvrir WhatsApp Web</span>
            </a>
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* KPI Row */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Demandes en attente</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
              {pendingMembers.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Membres acceptés</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {approvedMembers.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total inscrits</div>
            <div className="mt-0.5 font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {members.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Fréquence rapports</div>
            <div className="mt-0.5 font-display text-sm font-bold text-sky-700 dark:text-sky-400">
              {reportSettings ? getFrequencyLabelFr(reportSettings.frequency) : 'Hebdomadaire'}
            </div>
          </div>
        </div>

        {statusNotice && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              statusNotice.kind === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200'
            }`}
          >
            {statusNotice.kind === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusNotice.text}</span>
          </div>
        )}

        {isReportDue && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="flex items-center gap-2 font-medium">
              <CalendarClock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              Un rapport planifié ({getFrequencyLabelFr(reportSettings!.frequency)}) est arrivé à échéance.
            </span>
            <button
              type="button"
              onClick={() => {
                setSubTab('reports');
                void handleDispatchWhatsApp();
              }}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Envoyer maintenant
            </button>
          </div>
        )}

        {/* Sub-navigation */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
          {(
            [
              {
                id: 'requests',
                label: `Demandes (${pendingMembers.length})`,
                icon: Clock,
              },
              {
                id: 'members',
                label: `Membres & Activités (${members.length})`,
                icon: Users,
              },
              {
                id: 'whatsapp',
                label: 'Annuaire WhatsApp',
                icon: Phone,
              },
              {
                id: 'reports',
                label: 'Rapports PDF & WhatsApp',
                icon: FileText,
              },
              {
                id: 'access',
                label: 'Temps & Horaires',
                icon: Sliders,
              },
              {
                id: 'temp',
                label: 'Accès temporaires',
                icon: KeyRound,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* SUBTAB 1: Membership Requests */}
      {subTab === 'requests' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Demandes d’adhésion en attente ({pendingMembers.length})
            </h3>
            {pendingMembers.length > 1 && (
              <button
                type="button"
                disabled={bulkApproving}
                onClick={async () => {
                  if (!user) return;
                  setBulkApproving(true);
                  setStatusNotice(null);
                  try {
                    await Promise.all(
                      pendingMembers.map((m) => adminReviewMembership(m.id, 'approved'))
                    );
                    await insertAdminAuditLog({
                      adminId: user.id,
                      action: 'bulk_approve',
                      targetLabel: `${pendingMembers.length} membres`,
                      details: 'Validation groupée des demandes en attente',
                    });
                    setStatusNotice({
                      kind: 'ok',
                      text: `${pendingMembers.length} demandes d’adhésion approuvées en une fois.`,
                    });
                    await loadAllAdminData();
                    await refreshNotifications();
                  } catch (err) {
                    setStatusNotice({
                      kind: 'err',
                      text: err instanceof Error ? err.message : 'Erreur lors de la validation groupée.',
                    });
                  } finally {
                    setBulkApproving(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>{bulkApproving ? 'Validation...' : `Tout approuver (${pendingMembers.length})`}</span>
              </button>
            )}
          </div>

          {pendingMembers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Aucune demande d’adhésion en attente pour le moment.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingMembers.map((req) => {
                const waNorm = normalizeWhatsAppNumber(req.whatsapp_number);
                const busy = actionBusyId === req.id;
                return (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          {req.first_name} {req.last_name}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {req.email || 'Email non renseigné'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          {req.whatsapp_number || 'Non renseigné'}
                        </span>
                        {waNorm && (
                          <a
                            href={buildWhatsAppWebUrl(
                              waNorm,
                              `Bonjour ${req.display_name}, concernant votre demande d'adhésion LinuxLab...`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Contacter sur WhatsApp Web</span>
                          </a>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="text-[11px] text-slate-500">
                          Demandé le {formatDateFr(req.created_at)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={reasonDrafts[req.id] || ''}
                        onChange={(e) =>
                          setReasonDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Motif si refus (optionnel)"
                        className="w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReviewMember(req, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Accepter</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReviewMember(req, 'rejected')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        <span>Refuser</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {rejectedMembers.length > 0 && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Demandes refusées / suspendues ({rejectedMembers.length})
              </h4>
              <div className="space-y-2">
                {rejectedMembers.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {m.display_name}
                      </span>{' '}
                      <span className="text-slate-500">({m.email})</span>
                      {m.rejection_reason && (
                        <span className="ml-2 text-rose-600 dark:text-rose-400">
                          · {m.rejection_reason}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={actionBusyId === m.id}
                      onClick={() => void handleReviewMember(m, 'approved')}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <UserCheck className="h-3 w-3" />
                      <span>Réactiver</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SUBTAB 2: Full Users & Progress Management */}
      {subTab === 'members' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'approved', label: 'Acceptés' },
                  { id: 'pending', label: 'En attente' },
                  { id: 'rejected', label: 'Refusés' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMemberFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    memberFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-sky-600'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer nom, email, WhatsApp..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                onClick={handleExportWhatsAppCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exporter CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-4 py-3">Membre</th>
                  <th className="px-3 py-3">Statut & Rôle</th>
                  <th className="px-3 py-3 text-right">TP</th>
                  <th className="px-3 py-3 text-right">Cours</th>
                  <th className="px-3 py-3 text-right">Cmd</th>
                  <th className="px-3 py-3 text-right">Temps</th>
                  <th className="px-3 py-3 text-right">Aujourd’hui</th>
                  <th className="px-3 py-3 text-right">Score</th>
                  <th className="px-3 py-3">Dernière activité</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredMembers.map((m) => {
                  const isSelf = m.id === user?.id;
                  const busy = actionBusyId === m.id;
                  const todayKey = getLocalDateKey(new Date(nowTs));
                  const usedTodaySec =
                    m.daily_usage_date === todayKey ? Math.max(0, m.daily_usage_seconds ?? 0) : 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {m.display_name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {m.email || '—'} · <span className="font-mono">{m.whatsapp_number || 'Sans WhatsApp'}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-medium">
                          {m.membership_status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Accepté
                            </span>
                          ) : m.membership_status === 'pending' ? (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                              <Clock className="h-3.5 w-3.5" />
                              En attente
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                              <XCircle className="h-3.5 w-3.5" />
                              Refusé
                            </span>
                          )}
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {m.role === 'admin' ? 'Admin' : 'Membre'}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{m.tp_count}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{m.modules_count}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{m.commands_count}</td>
                      <td className="px-3 py-3 text-right font-mono text-slate-500 tabular-nums">
                        {formatDurationCompact(m.terminal_seconds)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums dark:text-slate-300">
                        {m.role === 'admin' ? 'Illimité' : formatDurationCompactHms(usedTodaySec)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-sky-700 tabular-nums dark:text-sky-400">
                        {m.score_total}
                      </td>
                      <td className="px-3 py-3 text-[11px] text-slate-500 whitespace-nowrap dark:text-slate-400">
                        {formatDateFr(m.last_active_at)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-[11px] font-medium text-slate-400">Compte actuel</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {usedTodaySec > 0 && m.role !== 'admin' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleResetMemberDailyQuota(m)}
                                title="Réinitialiser le quota d'heures d'aujourd'hui pour ce membre"
                                className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Réinit. jour</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleReviewMember(
                                  m,
                                  m.membership_status === 'approved' ? 'rejected' : 'approved'
                                )
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              {m.membership_status === 'approved' ? 'Suspendre' : 'Valider'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                setInspectedMember(m);
                                setInspectedDetail(null);
                                setInspectLoading(true);
                                try {
                                  const detail = await adminFetchMemberDetails(m.id);
                                  setInspectedDetail(detail);
                                } catch {
                                  // ignore
                                } finally {
                                  setInspectLoading(false);
                                }
                              }}
                              title="Inspecter la progression de l'élève"
                              className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Détails</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleRole(m)}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              {m.role === 'admin' ? 'Rétrograder' : 'Passer Admin'}
                            </button>
                            {confirmDeleteId === m.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteMember(m)}
                                  className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                                >
                                  Confirmer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-500"
                                >
                                  Annuler
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteId(m.id)}
                                title="Supprimer le profil"
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUBTAB 3: WhatsApp Directory */}
      {subTab === 'whatsapp' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 dark:border-slate-800">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Consultation des numéros WhatsApp
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ouvrez directement un membre dans WhatsApp Web sur votre navigateur, choisissez vos contacts ou exportez la liste CSV.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={buildWhatsAppWebUrl(undefined, broadcastSummaryText)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Ouvrir WhatsApp Web (Contacts)</span>
              </a>
              <button
                type="button"
                onClick={handleExportWhatsAppCsv}
                disabled={members.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exporter CSV</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {members.map((m) => {
              const waNorm = normalizeWhatsAppNumber(m.whatsapp_number);
              const isCopied = copiedKey === m.id;
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {m.display_name}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({m.membership_status === 'approved' ? 'Accepté' : m.membership_status === 'pending' ? 'En attente' : 'Refusé'})
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {m.email} · Score : <span className="font-mono font-semibold">{m.score_total} pts</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                      {m.whatsapp_number || 'Non renseigné'}
                    </span>
                    {m.whatsapp_number && (
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.whatsapp_number)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {isCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{isCopied ? 'Copié' : 'Copier'}</span>
                      </button>
                    )}
                    {waNorm && (
                      <a
                        href={buildWhatsAppWebUrl(
                          waNorm,
                          `Bonjour ${m.display_name}, voici votre suivi LinuxLab (${m.score_total} pts, ${m.tp_count} TP validés).`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Ouvrir WhatsApp Web</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SUBTAB 4: PDF & WhatsApp Scheduled Reports */}
      {subTab === 'reports' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Schedule Configuration */}
            <form
              onSubmit={(e) => void handleSaveReportSettings(e)}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Fréquence & Planification des rapports
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Choisissez la cadence de génération et de transmission des classements aux membres.
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Fréquence d’envoi
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      {
                        id: 'every_two_days',
                        title: 'Tous les deux jours',
                        desc: 'Rappel régulier tous les 48 heures',
                      },
                      {
                        id: 'weekly',
                        title: 'Chaque semaine',
                        desc: 'Bilan hebdomadaire tous les 7 jours',
                      },
                      {
                        id: 'manual',
                        title: 'Manuellement',
                        desc: 'Déclenchement libre à la demande',
                      },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                        freqDraft === opt.id
                          ? 'border-sky-500 bg-sky-50/70 dark:border-sky-600 dark:bg-sky-950/30'
                          : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40'
                      }`}
                    >
                      <input
                        type="radio"
                        name="report-frequency"
                        checked={freqDraft === opt.id}
                        onChange={() => setFreqDraft(opt.id)}
                        className="mt-0.5 accent-sky-600"
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {opt.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {opt.desc}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Top membres inclus
                  </label>
                  <select
                    value={topNDraft}
                    onChange={(e) => setTopNDraft(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value={5}>Top 5</option>
                    <option value={10}>Top 10</option>
                    <option value={15}>Top 15</option>
                    <option value={30}>Top 30</option>
                    <option value={100}>Tous (jusqu’à 100)</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoWaDraft}
                    onChange={(e) => setAutoWaDraft(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>Inclure WhatsApp</span>
                </label>
              </div>

              {reportSettings && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <div>Dernier envoi : {formatDateFr(reportSettings.last_sent_at)}</div>
                  <div>
                    Prochaine échéance :{' '}
                    {reportSettings.frequency === 'manual'
                      ? 'Déclenchement manuel'
                      : formatDateFr(reportSettings.next_due_at)}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-600 dark:hover:bg-sky-700"
              >
                <CalendarClock className="h-4 w-4" />
                <span>{savingSettings ? 'Enregistrement...' : 'Enregistrer la fréquence'}</span>
              </button>
            </form>

            {/* Generation & Dispatch Actions */}
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Génération PDF & Transmission WhatsApp
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Générez le classement officiel en PDF et ouvrez WhatsApp Web directement dans votre navigateur pour envoyer les messages à vos contacts ou aux {approvedMembers.length} membre(s) validé(s).
                </p>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200">
                Mode Navigateur (WhatsApp Web) actif sans Access Token : sélectionnez vos contacts dans WhatsApp Web ou envoyez chaque bilan personnalisé en 1 clic. L’envoi automatique serveur s’activera dès que vous ajouterez votre Access Token plus tard.
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={rankings.length === 0}
                  onClick={() => void handleGeneratePdfReport()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>Générer & Télécharger PDF</span>
                </button>

                <button
                  type="button"
                  disabled={dispatchBusy || approvedMembers.length === 0}
                  onClick={() => void handleDispatchWhatsApp()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {dispatchBusy
                      ? 'Préparation en cours...'
                      : 'Préparer envoi par membre'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={buildWhatsAppWebUrl(undefined, broadcastSummaryText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Ouvrir WhatsApp Web (Choisir mes contacts)</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy('broadcast-summary', broadcastSummaryText)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copiedKey === 'broadcast-summary' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedKey === 'broadcast-summary'
                      ? 'Message copié'
                      : 'Copier le message classement'}
                  </span>
                </button>
              </div>

              {lastDispatchResults && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Résultats de la transmission ({lastDispatchResults.results.length} membres)
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {lastDispatchResults.mode === 'cloud_api'
                        ? 'Envoi serveur WhatsApp Cloud API'
                        : 'Ouverture directe dans WhatsApp Web (navigateur)'}
                    </span>
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {lastDispatchResults.results.map((item) => {
                      const targetHref = item.webLink || item.waLink;
                      const alreadyOpened = Boolean(clickedSendIds[item.userId]);
                      return (
                        <div
                          key={item.userId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.memberName}
                            </span>{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              {item.whatsappNumber}
                            </span>
                            {item.error && (
                              <span className="ml-2 text-rose-600 dark:text-rose-400">
                                · {item.error}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {item.status === 'sent' ? (
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                Envoyé (API)
                              </span>
                            ) : targetHref ? (
                              <a
                                href={targetHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  setClickedSendIds((prev) => ({
                                    ...prev,
                                    [item.userId]: true,
                                  }))
                                }
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  alreadyOpened
                                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                }`}
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>
                                  {alreadyOpened ? 'WhatsApp Web ✓' : 'Envoyer sur WhatsApp Web'}
                                </span>
                              </a>
                            ) : (
                              <span className="font-semibold text-rose-600 dark:text-rose-400">
                                Échec
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* History */}
              <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Historique récent des rapports
                </h4>
                {reportLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Aucun rapport généré pour le moment.
                  </p>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {reportLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                          <span>
                            {log.channel.toUpperCase()} · {getFrequencyLabelFr(log.frequency)}
                          </span>
                          <span className="font-mono text-[11px] font-normal text-slate-500">
                            {formatDateFr(log.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {log.summary_text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 5: Access Time, Discovery Limit & Daily Quota */}
      {subTab === 'access' && (
        <form
          onSubmit={(e) => void handleSaveAccessSettings(e)}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Temps de découverte & Horaires d’utilisation
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Définissez librement la durée de découverte pour les visiteurs et le quota d’heures ou la plage horaire autorisée chaque jour pour les membres.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* 1. Visitor Discovery Time */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  1. Temps de découverte visiteur
                </h4>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Durée gratuite accordée avant d’afficher la fenêtre de connexion.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Durée en minutes (ex : 1, 2, 5, 10…)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0.5}
                    max={240}
                    step={0.5}
                    value={discoveryMinutesDraft}
                    onChange={(e) => setDiscoveryMinutesDraft(Number(e.target.value))}
                    className="w-28 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    minutes ({Math.round((Number(discoveryMinutesDraft) || 0) * 60)} s)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 5, 10, 15, 30].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDiscoveryMinutesDraft(m)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      discoveryMinutesDraft === m
                        ? 'bg-sky-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {m} min
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Daily Usage Duration Quota per Member (e.g. 5h/24h) */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    2. Temps d’utilisation par jour
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Décompte sur 24h par membre (ferme l’app à la fin jusqu’à demain).
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={dailyLimitEnabledDraft}
                    onChange={(e) => setDailyLimitEnabledDraft(e.target.checked)}
                    className="accent-sky-600"
                  />
                  <span>Actif</span>
                </label>
              </div>

              <div className={`grid grid-cols-2 gap-2.5 ${!dailyLimitEnabledDraft ? 'opacity-50 pointer-events-none' : ''}`}>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Heures / jour
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={dailyLimitHoursDraft}
                    onChange={(e) => setDailyLimitHoursDraft(Math.max(0, Math.min(24, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Minutes
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={dailyLimitMinutesDraft}
                    onChange={(e) => setDailyLimitMinutesDraft(Math.max(0, Math.min(59, Number(e.target.value))))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className={`flex flex-wrap gap-1.5 ${!dailyLimitEnabledDraft ? 'opacity-50 pointer-events-none' : ''}`}>
                {[
                  { label: '30m', h: 0, m: 30 },
                  { label: '1h', h: 1, m: 0 },
                  { label: '2h', h: 2, m: 0 },
                  { label: '5h', h: 5, m: 0 },
                  { label: '8h', h: 8, m: 0 },
                  { label: '12h', h: 12, m: 0 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDailyLimitHoursDraft(preset.h);
                      setDailyLimitMinutesDraft(preset.m);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      dailyLimitHoursDraft === preset.h && dailyLimitMinutesDraft === preset.m
                        ? 'bg-sky-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Allowed Daily Time Window */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    3. Plage horaire autorisée
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Heure d’ouverture et de fermeture quotidienne pour les membres.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={scheduleEnabledDraft}
                    onChange={(e) => setScheduleEnabledDraft(e.target.checked)}
                    className="accent-sky-600"
                  />
                  <span>Actif</span>
                </label>
              </div>

              <div className={`grid grid-cols-2 gap-2.5 ${!scheduleEnabledDraft ? 'opacity-50 pointer-events-none' : ''}`}>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ouverture
                  </label>
                  <input
                    type="time"
                    value={allowedStartDraft}
                    onChange={(e) => setAllowedStartDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Fermeture
                  </label>
                  <input
                    type="time"
                    value={allowedEndDraft}
                    onChange={(e) => setAllowedEndDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {scheduleEnabledDraft
                  ? `En dehors de ${allowedStartDraft} – ${allowedEndDraft}, les membres sont déconnectés et doivent attendre la réouverture.`
                  : 'Désactivé : les membres peuvent utiliser leur quota à toute heure de la journée.'}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Email Administrateur principal (promotion automatique à l’inscription)
            </label>
            <input
              type="email"
              value={adminEmailDraft}
              onChange={(e) => setAdminEmailDraft(e.target.value)}
              placeholder="admin@linuxlab.sn"
              className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Note : le compte Administrateur n’est jamais bloqué par ces limites et peut augmenter les heures à tout moment.
            </p>
            <button
              type="submit"
              disabled={savingAccessSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
            >
              <Clock className="h-4 w-4" />
              <span>
                {savingAccessSettings ? 'Enregistrement...' : 'Enregistrer les réglages d’accès'}
              </span>
            </button>
          </div>
        </form>
      )}

      {subTab === 'access' && auditLogs.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h4 className="mb-3 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Journal d’audit Admin récent
          </h4>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1 text-xs">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div>
                  <span className="font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300">
                    {log.action}
                  </span>
                  {log.target_label && (
                    <span className="ml-2 font-semibold text-slate-900 dark:text-slate-100">
                      {log.target_label}
                    </span>
                  )}
                  {log.details && (
                    <span className="ml-2 text-slate-500 dark:text-slate-400">· {log.details}</span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400">{formatDateFr(log.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {subTab === 'temp' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user) return;
              if (!tempLabelDraft.trim()) {
                setStatusNotice({ kind: 'err', text: 'Saisissez le nom de l’utilisateur temporaire.' });
                return;
              }
              setCreatingTempCode(true);
              setStatusNotice(null);
              try {
                const created = await adminCreateTempAccessCode({
                  label: tempLabelDraft,
                  durationMinutes: tempDurationMinutesDraft,
                  code: tempCustomCodeDraft || undefined,
                  createdBy: user.id,
                });
                setTempCodes((prev) => [created, ...prev]);
                setTempLabelDraft('');
                setTempCustomCodeDraft('');
                handleCopy(`temp-${created.id}`, created.code);
                setStatusNotice({
                  kind: 'ok',
                  text: `Code temporaire ${created.code} créé pour "${created.label}" (${created.duration_minutes} min) et copié dans le presse-papier.`,
                });
              } catch (err) {
                setStatusNotice({
                  kind: 'err',
                  text: err instanceof Error ? err.message : 'Erreur lors de la création du code.',
                });
              } finally {
                setCreatingTempCode(false);
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Créer un accès utilisateur temporaire par code
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Générez un code à remettre à un invité ou étudiant : le compte à rebours démarre dès sa première connexion et bloque l’application une fois le temps écoulé.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nom / Étiquette utilisateur
                </label>
                <input
                  type="text"
                  value={tempLabelDraft}
                  onChange={(e) => setTempLabelDraft(e.target.value)}
                  placeholder="Ex: Moussa Diop (Atelier)"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Durée autorisée (en minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={43200}
                  value={tempDurationMinutesDraft}
                  onChange={(e) =>
                    setTempDurationMinutesDraft(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {[
                    { label: '15m', min: 15 },
                    { label: '30m', min: 30 },
                    { label: '1h', min: 60 },
                    { label: '2h', min: 120 },
                    { label: '24h', min: 1440 },
                  ].map((preset) => (
                    <button
                      key={preset.min}
                      type="button"
                      onClick={() => setTempDurationMinutesDraft(preset.min)}
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        tempDurationMinutesDraft === preset.min
                          ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Code (optionnel)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tempCustomCodeDraft}
                    onChange={(e) => setTempCustomCodeDraft(e.target.value.toUpperCase())}
                    placeholder="Auto (LNX-...)"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-semibold uppercase text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setTempCustomCodeDraft(generateRandomTempCode())}
                    className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    title="Générer un code"
                  >
                    Aléa
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingTempCode}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                <span>{creatingTempCode ? 'Création...' : 'Créer et copier le code'}</span>
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h4 className="mb-3 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Codes d’accès temporaires ({tempCodes.length})
            </h4>
            {tempCodes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aucun code temporaire créé pour le moment.
              </p>
            ) : (
              <div className="space-y-2.5">
                {tempCodes.map((tc) => {
                  const expMs = tc.expires_at ? new Date(tc.expires_at).getTime() : null;
                  const remSec = expMs !== null ? Math.max(0, Math.floor((expMs - nowTs) / 1000)) : null;
                  const isExpired = expMs !== null && remSec === 0;
                  return (
                    <div
                      key={tc.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold tracking-wider text-sky-700 dark:text-sky-300">
                            {tc.code}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {tc.label}
                          </span>
                          {tc.is_revoked ? (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              Révoqué
                            </span>
                          ) : isExpired ? (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              Expiré
                            </span>
                          ) : tc.first_used_at ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Actif · {formatDurationCompactHms(remSec || 0)} restant
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              En attente ({tc.duration_minutes} min)
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Créé le {formatDateFr(tc.created_at)}
                          {tc.first_used_at ? ` · Activé le ${formatDateFr(tc.first_used_at)}` : ''}
                          {tc.expires_at ? ` · Expire le ${formatDateFr(tc.expires_at)}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={buildWhatsAppWebUrl(
                            undefined,
                            `Bonjour ${tc.label}, voici votre accès temporaire LinuxLab (${tc.duration_minutes} min) :\nLien : ${typeof window !== 'undefined' ? window.location.origin : ''}\nCode invité : ${tc.code}`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          title="Partager ce code sur WhatsApp"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await adminExtendTempAccessCode(tc, 15);
                            setTempCodes((prev) =>
                              prev.map((item) => (item.id === tc.id ? updated : item))
                            );
                            if (user) {
                              void insertAdminAuditLog({
                                adminId: user.id,
                                action: 'extend_temp_code',
                                targetLabel: tc.code,
                                details: '+15 min',
                              });
                            }
                          }}
                          className="inline-flex items-center gap-0.5 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                          title="Ajouter 15 minutes"
                        >
                          <Plus className="h-3 w-3" />
                          <span>15m</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await adminExtendTempAccessCode(tc, 60);
                            setTempCodes((prev) =>
                              prev.map((item) => (item.id === tc.id ? updated : item))
                            );
                            if (user) {
                              void insertAdminAuditLog({
                                adminId: user.id,
                                action: 'extend_temp_code',
                                targetLabel: tc.code,
                                details: '+1h',
                              });
                            }
                          }}
                          className="inline-flex items-center gap-0.5 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                          title="Ajouter 1 heure"
                        >
                          <Plus className="h-3 w-3" />
                          <span>1h</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(`temp-${tc.id}`, tc.code)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {copiedKey === `temp-${tc.id}` ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                              <span>Copié</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copier</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminRevokeTempAccessCode(tc.id, !tc.is_revoked);
                            setTempCodes((prev) =>
                              prev.map((item) =>
                                item.id === tc.id ? { ...item, is_revoked: !tc.is_revoked } : item
                              )
                            );
                          }}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          {tc.is_revoked ? 'Réactiver' : 'Révoquer'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteTempAccessCode(tc.id);
                            setTempCodes((prev) => prev.filter((item) => item.id !== tc.id));
                          }}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                          title="Supprimer ce code"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Member Detailed Inspection Modal */}
      {inspectedMember && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setInspectedMember(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Fiche élève — {inspectedMember.display_name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {inspectedMember.email || 'Sans email'} · WhatsApp : {inspectedMember.whatsapp_number || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMember(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5 text-xs">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Score</p>
                  <p className="font-display text-base font-bold text-sky-600 dark:text-sky-400">
                    {inspectedMember.score_total} pts
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">TP validés</p>
                  <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {inspectedMember.tp_count}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Cours finis</p>
                  <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {inspectedMember.modules_count}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] text-slate-500">Commandes</p>
                  <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {inspectedMember.commands_count}
                  </p>
                </div>
              </div>

              {inspectLoading ? (
                <p className="text-slate-500">Chargement des détails pédagogiques...</p>
              ) : inspectedDetail ? (
                <>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <p className="mb-2 font-semibold text-slate-800 dark:text-slate-200">
                      Top commandes exécutées dans le terminal
                    </p>
                    {Object.keys(inspectedDetail.commandCounts).length === 0 ? (
                      <p className="text-slate-500">Aucune commande enregistrée.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(inspectedDetail.commandCounts)
                          .sort(([, a], [, b]) => b - a)
                          .slice(0, 10)
                          .map(([cmd, count]) => (
                            <span
                              key={cmd}
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              {cmd} <strong className="text-sky-600 dark:text-sky-400">×{count}</strong>
                            </span>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      Passage root (`su`/`sudo`) :{' '}
                      <strong>{inspectedDetail.hasUsedRoot ? 'Oui' : 'Non'}</strong>
                    </span>
                    <span>
                      Dernière activité : <strong>{formatDateFr(inspectedMember.last_active_at)}</strong>
                    </span>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
