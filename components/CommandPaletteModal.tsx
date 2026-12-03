'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Terminal,
  BookOpen,
  CheckSquare,
  Sliders,
  Monitor,
  Trophy,
  GraduationCap,
  Swords,
  SunMoon,
  Sparkles,
  ArrowRight,
  X,
  Activity,
  FolderOpen,
  FileText,
  Calculator,
  Globe,
  Settings,
  Trash2,
  Lock,
  Medal,
  ShieldCheck,
} from 'lucide-react';
import { COMMANDS_ATLAS } from '@/lib/data/commands';
import { COURSE_MODULES } from '@/lib/data/courses';
import { EXERCISE_SERIES } from '@/lib/data/exercises';
import { AppTab } from '@/components/TopNav';
import { SimulatorLabTab } from '@/components/SimulatorsView';
import { UbuntuAppId } from '@/components/ubuntu/types';

export interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenSimulatorLab: (lab: SimulatorLabTab) => void;
  onOpenUbuntuApp: (app: UbuntuAppId) => void;
  onSelectCommand: (commandName: string) => void;
  onSelectCourse: (moduleId: string) => void;
  onSelectExercise: (seriesId: string) => void;
  onOpenExam: () => void;
  onOpenBadges: () => void;
  onOpenDuel: () => void;
  onToggleTheme: () => void;
  onAskLia: (question: string) => void;
  isCompetitionLocked?: boolean;
  isAdmin?: boolean;
  allowDesktop?: boolean;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords: string;
  badge?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

const SIMULATOR_ENTRIES: Array<{
  id: SimulatorLabTab;
  title: string;
  subtitle: string;
  keywords: string;
}> = [
  {
    id: 'permissions',
    title: 'Simulateur Permissions & Octal (chmod)',
    subtitle: 'Calculateur rwx / 755 / 4755, SUID, SGID et Sticky Bit en direct',
    keywords: 'chmod octal rwx suid sgid sticky bit droits permissions umask',
  },
  {
    id: 'inodes',
    title: 'Simulateur Inodes & Liens (ln)',
    subtitle: 'Visualiser liens physiques (ln) vs symboliques (ln -s) et blocs',
    keywords: 'inode lien physique symbolique ln -s df stat disque',
  },
  {
    id: 'passwd',
    title: 'Simulateur /etc/passwd & /etc/shadow',
    subtitle: 'Décoder les 7 champs POSIX, UID, GID, shell et hachage',
    keywords: 'passwd shadow group utilisateur uid gid root /etc/passwd',
  },
  {
    id: 'pipelines',
    title: 'Simulateur Pipelines & Redirections (| > >>)',
    subtitle: 'Tester grep, cut, sort, uniq -c, wc -l et redirections stderr 2>&1',
    keywords: 'pipe pipeline grep cut sort uniq wc redirection stdout stderr 2>&1',
  },
  {
    id: 'processes',
    title: 'Simulateur Processus, PPID & Signaux POSIX',
    subtitle: 'Envoyer SIGTERM, SIGKILL, SIGSTOP, SIGCONT et jobs en arrière-plan &',
    keywords: 'processus ps pid ppid kill sigkill sigterm sigstop pstree job &',
  },
];

const UBUNTU_APP_ENTRIES: Array<{
  id: UbuntuAppId;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'files',
    title: 'Ubuntu · Gestionnaire de fichiers',
    subtitle: 'Parcourir ~, Desktop, TP, glisser-déposer et corbeille',
    keywords: 'ubuntu fichiers dossier gnome nautilus bureau explorer',
    icon: <FolderOpen className="h-4 w-4 text-amber-500" />,
  },
  {
    id: 'terminal',
    title: 'Ubuntu · Terminal GNOME',
    subtitle: 'Terminal complet synchronisé avec le bureau virtuel',
    keywords: 'ubuntu terminal bash console shell',
    icon: <Terminal className="h-4 w-4 text-emerald-500" />,
  },
  {
    id: 'monitor',
    title: 'Ubuntu · Moniteur système',
    subtitle: 'Processus actifs du VFS, signaux POSIX et arborescence pstree',
    keywords: 'moniteur systeme processus top htop kill pstree ubuntu',
    icon: <Activity className="h-4 w-4 text-rose-500" />,
  },
  {
    id: 'editor',
    title: 'Ubuntu · Éditeur de texte',
    subtitle: 'Créer et éditer des scripts .sh et fichiers texte dans le VFS',
    keywords: 'editeur texte gedit nano vim script sh',
    icon: <FileText className="h-4 w-4 text-sky-500" />,
  },
  {
    id: 'calculator',
    title: 'Ubuntu · Calculatrice',
    subtitle: 'Calculatrice de bureau GNOME',
    keywords: 'calculatrice math octal binaire',
    icon: <Calculator className="h-4 w-4 text-indigo-500" />,
  },
  {
    id: 'browser',
    title: 'Ubuntu · Navigateur Web',
    subtitle: 'Documentation rapide manpages et aide Linux',
    keywords: 'navigateur firefox web documentation',
    icon: <Globe className="h-4 w-4 text-orange-500" />,
  },
  {
    id: 'settings',
    title: 'Ubuntu · Paramètres système',
    subtitle: 'Apparence du bureau, fonds d’écran et infos système',
    keywords: 'parametres reglages fond ecran theme ubuntu',
    icon: <Settings className="h-4 w-4 text-slate-500" />,
  },
  {
    id: 'trash',
    title: 'Ubuntu · Corbeille',
    subtitle: 'Restaurer ou vider les fichiers supprimés',
    keywords: 'corbeille trash supprimer restaurer',
    icon: <Trash2 className="h-4 w-4 text-slate-500" />,
  },
];

function CommandPaletteInner({
  onClose,
  onSelectTab,
  onOpenSimulatorLab,
  onOpenUbuntuApp,
  onSelectCommand,
  onSelectCourse,
  onSelectExercise,
  onOpenExam,
  onOpenBadges,
  onOpenDuel,
  onToggleTheme,
  onAskLia,
  isCompetitionLocked = false,
  isAdmin = false,
  allowDesktop = true,
}: Omit<CommandPaletteModalProps, 'isOpen'>) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    // 1. Actions & Modals
    items.push(
      {
        id: 'act-terminal',
        group: 'Navigation & Actions',
        title: 'Ouvrir le Terminal Interactif',
        subtitle: 'Console Bash simulée, Défi du jour et Quiz express',
        keywords: 'terminal bash console accueil shell',
        badge: 'Onglet',
        icon: <Terminal className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
        onSelect: () => {
          onSelectTab('terminal');
          onClose();
        },
      },
      ...(allowDesktop
        ? [
            {
              id: 'act-desktop',
              group: 'Navigation & Actions',
              title: 'Ouvrir le Bureau Ubuntu GNOME',
              subtitle: 'Environnement de bureau complet avec Dock et fenêtres',
              keywords: 'bureau ubuntu gnome os desktop fenetres',
              badge: 'OS',
              icon: <Monitor className="h-4 w-4 text-[#E95420]" />,
              onSelect: () => {
                onSelectTab('desktop');
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'act-badges',
        group: 'Navigation & Actions',
        title: 'Badges, Radar de Compétences & Attestation PDF',
        subtitle: 'Progression 7 jours, radar 6 domaines et certificat imprimable',
        keywords: 'badges radar competences certificat attestation pdf progression',
        badge: 'Modal',
        icon: <Trophy className="h-4 w-4 text-amber-500" />,
        onSelect: () => {
          onClose();
          onOpenBadges();
        },
      },
      {
        id: 'act-exam',
        group: 'Navigation & Actions',
        title: 'Lancer un Examen Blanc GNU/Linux',
        subtitle: 'Mode entraînement ou examen chronométré corrigé',
        keywords: 'examen blanc qcm test evaluation note',
        badge: 'Modal',
        icon: <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
        onSelect: () => {
          onClose();
          onOpenExam();
        },
      },
      {
        id: 'act-duel',
        group: 'Navigation & Actions',
        title: 'Mode Duel & Classement Global',
        subtitle: 'Affrontez Lia ou un camarade en 5 défis chronométrés',
        keywords: 'duel competition classement leaderboard chrono',
        badge: 'Duel',
        icon: <Swords className="h-4 w-4 text-rose-500" />,
        onSelect: () => {
          onClose();
          onOpenDuel();
        },
      },
      {
        id: 'act-classement',
        group: 'Navigation & Actions',
        title: 'Classement des Membres & Comparateur',
        subtitle: 'Rang individuel, classement général, comparaison et export PDF',
        keywords: 'classement membres comparaison pdf score rang leaderboard',
        badge: 'Onglet',
        icon: <Medal className="h-4 w-4 text-amber-500" />,
        onSelect: () => {
          onSelectTab('classement');
          onClose();
        },
      },
      ...(isAdmin
        ? [
            {
              id: 'act-admin',
              group: 'Navigation & Actions',
              title: 'Espace Administrateur',
              subtitle: 'Validation adhésions, WhatsApp, activités et rapports PDF',
              keywords: 'admin administrateur validation membres whatsapp rapports pdf',
              badge: 'Admin',
              icon: <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
              onSelect: () => {
                onSelectTab('admin');
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'act-theme',
        group: 'Navigation & Actions',
        title: 'Basculer le thème (Clair / Sombre)',
        subtitle: 'Changer l’apparence de l’interface LinuxLab',
        keywords: 'theme dark light clair sombre apparence',
        badge: 'Thème',
        icon: <SunMoon className="h-4 w-4 text-indigo-500" />,
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      }
    );

    // 2. Simulateurs
    for (const sim of SIMULATOR_ENTRIES) {
      items.push({
        id: `sim-${sim.id}`,
        group: 'Simulateurs Visuels',
        title: sim.title,
        subtitle: sim.subtitle,
        keywords: sim.keywords,
        badge: 'Lab',
        icon: <Sliders className="h-4 w-4 text-violet-600 dark:text-violet-400" />,
        onSelect: () => {
          onOpenSimulatorLab(sim.id);
          onClose();
        },
      });
    }

    // 3. Ubuntu Apps (desktop/tablet uniquement)
    if (allowDesktop) {
      for (const app of UBUNTU_APP_ENTRIES) {
        items.push({
          id: `ubuntu-${app.id}`,
          group: 'Bureau Ubuntu GNOME',
          title: app.title,
          subtitle: app.subtitle,
          keywords: app.keywords,
          badge: 'App',
          icon: app.icon,
          onSelect: () => {
            onOpenUbuntuApp(app.id);
            onClose();
          },
        });
      }
    }

    // 4. Modules de cours
    for (const mod of COURSE_MODULES) {
      items.push({
        id: `course-${mod.id}`,
        group: 'Modules de Cours',
        title: `${mod.number} · ${mod.title}`,
        subtitle: mod.subtitle,
        keywords: `${mod.title} ${mod.subtitle} cours module ${mod.number}`,
        badge: 'Cours',
        icon: <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
        onSelect: () => {
          onSelectCourse(mod.id);
          onClose();
        },
      });
    }

    // 5. Séries de TP
    for (const series of EXERCISE_SERIES) {
      items.push({
        id: `tp-${series.id}`,
        group: 'Travaux Pratiques (TP)',
        title: series.title,
        subtitle: `${series.steps.length} étapes guidées auto-corrigées`,
        keywords: `${series.title} tp exercice pratique ${series.steps.map((s) => s.prompt).join(' ')}`,
        badge: `${series.steps.length} étapes`,
        icon: <CheckSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
        onSelect: () => {
          onSelectExercise(series.id);
          onClose();
        },
      });
    }

    // 6. Commandes Atlas
    for (const cmd of COMMANDS_ATLAS) {
      items.push({
        id: `cmd-${cmd.name}`,
        group: 'Atlas des Commandes',
        title: cmd.name,
        subtitle: `${cmd.syntax} — ${cmd.summary}`,
        keywords: `${cmd.name} ${cmd.category} ${cmd.summary} ${cmd.syntax} ${cmd.options
          .map((o) => `${o.flag} ${o.desc}`)
          .join(' ')}`,
        badge: cmd.category,
        icon: <Terminal className="h-4 w-4 text-slate-500 dark:text-slate-400" />,
        onSelect: () => {
          onSelectCommand(cmd.name);
          onClose();
        },
      });
    }

    return items;
  }, [
    onClose,
    onOpenBadges,
    onOpenDuel,
    onOpenExam,
    onOpenSimulatorLab,
    onOpenUbuntuApp,
    onSelectCommand,
    onSelectCourse,
    onSelectExercise,
    onSelectTab,
    onToggleTheme,
    isAdmin,
    allowDesktop,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    let matches: PaletteItem[];
    if (tokens.length === 0) {
      matches = allItems.slice(0, 14);
    } else {
      matches = allItems
        .map((item) => {
          const titleLower = item.title.toLowerCase();
          const haystack = `${titleLower} ${item.subtitle.toLowerCase()} ${item.keywords.toLowerCase()} ${item.group.toLowerCase()}`;
          if (!tokens.every((t) => haystack.includes(t))) return null;
          let score = 0;
          if (titleLower === q) score += 100;
          else if (titleLower.startsWith(q)) score += 60;
          else if (titleLower.includes(q)) score += 30;
          return { item, score };
        })
        .filter((entry): entry is { item: PaletteItem; score: number } => entry !== null)
        .sort((a, b) => b.score - a.score)
        .slice(0, 24)
        .map((entry) => entry.item);
    }

    if (q && !isCompetitionLocked) {
      matches.push({
        id: 'ask-lia-query',
        group: 'Assistant IA Lia',
        title: `Demander « ${query.trim()} » à Lia`,
        subtitle: 'Obtenir une explication complète et des exemples sur cette notion Linux',
        keywords: q,
        badge: 'IA',
        icon: <Sparkles className="h-4 w-4 text-sky-500" />,
        onSelect: () => {
          onClose();
          onAskLia(query.trim());
        },
      });
    }

    return matches;
  }, [allItems, isCompetitionLocked, onAskLia, onClose, query]);

  const safeIndex =
    filteredItems.length === 0 ? 0 : Math.min(selectedIndex, filteredItems.length - 1);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-palette-idx="${safeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [safeIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setSelectedIndex(
          (prev) => (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[safeIndex];
      if (target) target.onSelect();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-900/55 p-3 pt-[8vh] backdrop-blur-xs sm:p-6 sm:pt-[11vh] dark:bg-black/75">
      <div className="fixed inset-0" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: -8 }}
        transition={{ duration: 0.14 }}
        className="relative z-10 flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <Search className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Rechercher une commande (chmod, grep), un cours, un TP, un simulateur..."
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Effacer
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la palette"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          className="terminal-scroll max-h-[58vh] overflow-y-auto p-2 space-y-1"
        >
          {filteredItems.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Aucun résultat pour « {query} ».
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const active = idx === safeIndex;
              const prevGroup = idx > 0 ? filteredItems[idx - 1].group : null;
              const showGroup = item.group !== prevGroup;

              return (
                <React.Fragment key={item.id}>
                  {showGroup && (
                    <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    data-palette-idx={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={item.onSelect}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-sky-50 text-slate-900 ring-1 ring-sky-200 dark:bg-sky-950/60 dark:text-slate-100 dark:ring-sky-800/70'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                      {item.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">{item.title}</span>
                        {item.badge && (
                          <span className="shrink-0 rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                    </div>
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 transition-opacity ${
                        active ? 'opacity-100 text-sky-600 dark:text-sky-400' : 'opacity-0'
                      }`}
                    />
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900">
                ↑↓
              </kbd>
              <span>Naviguer</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900">
                Entrée
              </kbd>
              <span>Ouvrir</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900">
                Échap
              </kbd>
              <span>Fermer</span>
            </span>
          </div>

          {isCompetitionLocked ? (
            <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
              <Lock className="h-3 w-3" />
              <span>Lia désactivée en compétition</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900">
                Ctrl+Shift+L
              </kbd>
              <span>Lia IA</span>
            </span>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default function CommandPaletteModal({
  isOpen,
  ...props
}: CommandPaletteModalProps) {
  return (
    <AnimatePresence>
      {isOpen && <CommandPaletteInner {...props} />}
    </AnimatePresence>
  );
}
