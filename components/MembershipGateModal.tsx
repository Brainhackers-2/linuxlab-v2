'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Lock,
  LogIn,
  UserPlus,
  Mail,
  KeyRound,
  User,
  Phone,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  LogOut,
  Eye,
  EyeOff,
  X,
  Bell,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import {
  formatDiscoveryDurationLabel,
  formatDurationCompactHms,
  getSecondsUntilMidnight,
  normalizeWhatsAppNumber,
} from '@/lib/supabase';

interface MembershipGateModalProps {
  manualOpen: boolean;
  onCloseManual: () => void;
}

type AuthTab = 'login' | 'signup' | 'temp';

export default function MembershipGateModal({
  manualOpen,
  onCloseManual,
}: MembershipGateModalProps) {
  const {
    user,
    profile,
    authReady,
    authBusy,
    schemaMissing,
    isApproved,
    checkingUsage,
    visitorLimitSeconds,
    visitorRemainingSec,
    visitorExpired,
    dailyLockout,
    isBlocked,
    isSessionEnded,
    sessionEndedMessage,
    notifications,
    signIn,
    requestMembership,
    redeemTempCode,
    signOut,
    refreshProfile,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>('login');
  const [tempCodeInput, setTempCodeInput] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [secondsToTomorrow, setSecondsToTomorrow] = useState<number>(() =>
    getSecondsUntilMidnight()
  );

  useEffect(() => {
    if (!dailyLockout) return;
    const timer = setInterval(() => {
      setSecondsToTomorrow(getSecondsUntilMidnight());
    }, 1000);
    return () => clearInterval(timer);
  }, [dailyLockout]);

  if (!authReady) return null;

  // Determine whether modal should be open and whether it is strictly locked
  const isLoggedUnapproved = Boolean(user && !isApproved);
  const mustShowGate =
    Boolean(dailyLockout) ||
    visitorExpired ||
    isBlocked ||
    isLoggedUnapproved ||
    (manualOpen && !user);

  if (!mustShowGate) return null;

  const canDismiss = !dailyLockout && !visitorExpired && !isBlocked && !isLoggedUnapproved;
  const discoveryLabel = formatDiscoveryDurationLabel(visitorLimitSeconds);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg('Veuillez renseigner votre e-mail et votre mot de passe.');
      return;
    }
    try {
      await signIn(loginEmail, loginPassword);
      onCloseManual();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur de connexion.';
      if (/invalid login credentials/i.test(msg)) {
        setErrorMsg('E-mail ou mot de passe incorrect.');
      } else if (/email not confirmed/i.test(msg)) {
        setErrorMsg('Confirmez d’abord votre adresse e-mail via le lien reçu.');
      } else {
        setErrorMsg(msg);
      }
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!firstName.trim() || !lastName.trim()) {
      setErrorMsg('Veuillez saisir votre prénom et votre nom.');
      return;
    }
    if (!signupEmail.trim() || !signupEmail.includes('@')) {
      setErrorMsg('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (signupPassword.length < 6) {
      setErrorMsg('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    const normalizedWa = normalizeWhatsAppNumber(whatsappNumber);
    if (!normalizedWa) {
      setErrorMsg('Numéro WhatsApp invalide (exemple : +221771234567).');
      return;
    }

    try {
      const res = await requestMembership({
        firstName,
        lastName,
        email: signupEmail,
        password: signupPassword,
        whatsappNumber: normalizedWa,
      });
      if (res.needsEmailConfirmation) {
        setSuccessMsg(
          "Demande envoyée ! Confirmez votre adresse e-mail via le lien reçu, puis attendez la validation de l'administrateur."
        );
      } else {
        setSuccessMsg(
          "Demande d'adhésion envoyée à l'administrateur. Vous recevrez une notification dès qu'elle sera validée."
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la demande.';
      if (/already registered|already exists/i.test(msg)) {
        setErrorMsg('Un compte existe déjà avec cet e-mail. Connectez-vous pour suivre votre demande.');
      } else {
        setErrorMsg(msg);
      }
    }
  };

  // While initial Supabase usage verification runs for an authenticated user without cached profile
  if (user && !profile && checkingUsage) {
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
        <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-800 dark:bg-slate-900">
          <RefreshCw className="h-7 w-7 animate-spin text-sky-600 dark:text-sky-400" />
          <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Vérification de votre session...
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Contrôle du temps d’utilisation sur Supabase en cours.
          </p>
        </div>
      </div>
    );
  }

  // Logged-in but pending or rejected OR schema not initialized yet
  if (user && !isApproved) {
    const isRejected = profile?.membership_status === 'rejected';
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="border-b border-slate-200 px-6 py-5 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    schemaMissing
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : isRejected
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                  }`}
                >
                  {schemaMissing ? (
                    <AlertTriangle className="h-5 w-5" />
                  ) : isRejected ? (
                    <XCircle className="h-5 w-5" />
                  ) : (
                    <Clock className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {schemaMissing
                      ? 'Base de données Supabase à initialiser'
                      : isRejected
                        ? 'Demande d’adhésion refusée'
                        : 'Demande en attente de validation'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Connecté en tant que {user.email}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 p-6 text-sm text-slate-700 dark:text-slate-300">
            {schemaMissing ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                Les tables Supabase n’ont pas encore été créées sur votre projet. Exécutez le fichier SQL fourni dans le SQL Editor de Supabase, puis cliquez sur « Vérifier mon statut ».
              </div>
            ) : isRejected ? (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs leading-relaxed text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200">
                <p className="font-semibold">
                  Votre accès aux fonctionnalités LinuxLab n’a pas été approuvé par l’administrateur.
                </p>
                {profile?.rejection_reason && (
                  <p className="mt-1.5">Motif : {profile.rejection_reason}</p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs leading-relaxed text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/30 dark:text-sky-200">
                Seuls les membres acceptés par l’administrateur peuvent utiliser le terminal, les cours, les TP et le bureau Ubuntu. Dès que votre demande est traitée, vous recevez une notification ici.
              </div>
            )}

            {profile && (
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/50">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Identité :</span>{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {profile.display_name}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">WhatsApp :</span>{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {profile.whatsapp_number || 'Non renseigné'}
                  </span>
                </div>
              </div>
            )}

            {notifications.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Bell className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Notifications récentes</span>
                </p>
                <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                  {notifications.slice(0, 5).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</p>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{n.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Se déconnecter</span>
            </button>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void refreshProfile()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${authBusy ? 'animate-spin' : ''}`} />
              <span>Vérifier mon statut</span>
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4">
        {canDismiss && <div className="fixed inset-0" onClick={onCloseManual} />}
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          transition={{ duration: 0.16 }}
          className="relative z-10 flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
                    {dailyLockout
                      ? 'Session terminée'
                      : visitorExpired
                        ? `Session terminée · Temps écoulé (${discoveryLabel})`
                        : 'Accès Membre LinuxLab'}
                  </h2>
                  {isSessionEnded && (
                    <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                      Accès bloqué
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {dailyLockout
                    ? dailyLockout.kind === 'quota_exhausted'
                      ? 'Seuil quotidien dépassé · Accès verrouillé jusqu’à demain (sauf Administrateur).'
                      : 'Plage horaire terminée · Accès verrouillé jusqu’à demain (sauf Administrateur).'
                    : visitorExpired
                      ? 'Votre période de découverte est terminée. Connectez-vous ou demandez une adhésion pour continuer.'
                      : `Découverte restante : ${formatDurationCompactHms(visitorRemainingSec)} · Connectez-vous pour débloquer l’accès complet.`}
                </p>
              </div>
            </div>

            {canDismiss && (
              <button
                type="button"
                onClick={onCloseManual}
                aria-label="Fermer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Tabs */}
          <div className="px-5 pt-4">
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  tab === 'login'
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                <span>Connexion</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('temp');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  tab === 'temp'
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                <span>Code invité</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('signup');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-semibold transition-colors sm:text-xs ${
                  tab === 'signup'
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5 shrink-0" />
                <span>Adhésion</span>
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="terminal-scroll flex-1 overflow-y-auto p-5">
            {dailyLockout && (
              <div className="mb-4 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="flex items-start gap-2 font-semibold">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    {sessionEndedMessage ||
                      (dailyLockout.kind === 'quota_exhausted'
                        ? `Session terminée : votre quota quotidien (${formatDurationCompactHms(dailyLockout.limitSeconds)}) est dépassé pour aujourd’hui. Veuillez attendre jusqu’à demain.`
                        : dailyLockout.reason === 'before_start'
                          ? `Session terminée : l'application ouvre à ${dailyLockout.startTime} (plage autorisée : ${dailyLockout.startTime} – ${dailyLockout.endTime}).`
                          : `Session terminée : l'application est fermée pour aujourd'hui (plage autorisée : ${dailyLockout.startTime} – ${dailyLockout.endTime}). Veuillez attendre jusqu'à demain.`)}
                  </span>
                </div>
                <div className="font-mono text-[11px] font-semibold text-amber-800 tabular-nums dark:text-amber-300">
                  Réouverture demain dans : {formatDurationCompactHms(secondsToTomorrow)}
                </div>
              </div>
            )}

            {!dailyLockout && visitorExpired && sessionEndedMessage && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-semibold text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{sessionEndedMessage}</span>
              </div>
            )}

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}

            {tab === 'temp' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  if (!tempCodeInput.trim()) {
                    setErrorMsg('Saisissez le code temporaire fourni par l’administrateur.');
                    return;
                  }
                  try {
                    await redeemTempCode(tempCodeInput);
                    onCloseManual();
                  } catch (err) {
                    setErrorMsg(
                      err instanceof Error ? err.message : 'Code temporaire invalide ou expiré.'
                    );
                  }
                }}
                className="space-y-4"
              >
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs leading-relaxed text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/30 dark:text-sky-200">
                  Vous avez reçu un <strong>code d’accès temporaire</strong> de l’administrateur ? Saisissez-le ci-dessous pour débloquer l’application pendant la durée autorisée.
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Code d’accès temporaire
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={tempCodeInput}
                      onChange={(e) => setTempCodeInput(e.target.value.toUpperCase())}
                      placeholder="Ex: LNX-A8K2P9"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 font-mono text-sm font-semibold uppercase tracking-wider text-slate-900 placeholder:font-normal placeholder:tracking-normal focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{authBusy ? 'Vérification...' : 'Activer l’accès temporaire'}</span>
                </button>
              </form>
            ) : tab === 'login' ? (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Adresse e-mail
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="nom@exemple.com"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Mot de passe
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Votre mot de passe"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label="Afficher ou masquer le mot de passe"
                    >
                      {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{authBusy ? 'Connexion...' : 'Se connecter'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleSignupSubmit(e)} className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Prénom
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Amina"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nom
                    </label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Diallo"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Adresse e-mail
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="amina.diallo@exemple.com"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Numéro WhatsApp (avec indicatif pays)
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="+221 77 123 45 67"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 font-mono text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Utilisé par l’administrateur pour la validation et l’envoi des classements PDF.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Mot de passe (min. 6 caractères)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-10 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label="Afficher ou masquer le mot de passe"
                    >
                      {showSignupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{authBusy ? 'Envoi en cours...' : 'Envoyer ma demande d’adhésion'}</span>
                </button>
              </form>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
