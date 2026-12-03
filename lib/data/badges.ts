export interface ProgressSnapshot {
  solvedStepIds: string[];
  exploredModuleIds: string[];
  completedModuleIds: string[];
  hasUsedRoot: boolean;
  totalSteps: number;
  totalModules: number;
}

export interface BadgeDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: 'tp' | 'cours' | 'maitrise';
  iconName:
    | 'terminal'
    | 'file-text'
    | 'shield-alert'
    | 'shield-check'
    | 'search'
    | 'layers'
    | 'book-open'
    | 'crown';
  targetTab: 'exercices' | 'cours' | 'terminal';
  getProgress: (
    snapshot: ProgressSnapshot,
    seriesStepsMap: Record<string, string[]>
  ) => { current: number; target: number };
}

function countSolvedInSeries(
  solvedSet: Set<string>,
  seriesStepsMap: Record<string, string[]>,
  seriesIds: string[]
): { current: number; target: number } {
  let current = 0;
  let target = 0;
  for (const sid of seriesIds) {
    const stepIds = seriesStepsMap[sid] || [];
    target += stepIds.length;
    for (const id of stepIds) {
      if (solvedSet.has(id)) current += 1;
    }
  }
  return { current, target: Math.max(1, target) };
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'initie-bash',
    title: 'Initié du Shell',
    subtitle: 'TP0 Prise en main',
    description:
      'Terminer entièrement la série TP0 (navigation, date, cal/ncal, who, history et !!).',
    category: 'tp',
    iconName: 'terminal',
    targetTab: 'exercices',
    getProgress: (snap, map) =>
      countSolvedInSeries(new Set(snap.solvedStepIds), map, ['tp0-ziguinchor']),
  },
  {
    id: 'sculpteur-texte',
    title: 'Sculpteur de Texte',
    subtitle: 'Exercice 1 (Slide 34)',
    description:
      'Valider toutes les manipulations de fichiers, filtres head/tail, grep, wc et mv/cp de l’Exercice 1.',
    category: 'tp',
    iconName: 'file-text',
    targetTab: 'exercices',
    getProgress: (snap, map) =>
      countSolvedInSeries(new Set(snap.solvedStepIds), map, ['ex1-slide34']),
  },
  {
    id: 'admin-root',
    title: 'Administrateur Root',
    subtitle: 'Exercice 2 (Slide 65)',
    description:
      'Maîtriser la gestion des comptes/groupes en super-utilisateur (useradd, usermod, groupadd) et les arborescences.',
    category: 'tp',
    iconName: 'shield-alert',
    targetTab: 'exercices',
    getProgress: (snap, map) =>
      countSolvedInSeries(new Set(snap.solvedStepIds), map, ['ex2-slide65']),
  },
  {
    id: 'expert-permissions',
    title: 'Expert Permissions',
    subtitle: 'Droits, Globbing & Bits Spéciaux',
    description:
      'Terminer les séries « Slide 66 — Globbing & Droits » et « Défis Experts (SUID, Sticky Bit, Inodes) ».',
    category: 'tp',
    iconName: 'shield-check',
    targetTab: 'exercices',
    getProgress: (snap, map) =>
      countSolvedInSeries(new Set(snap.solvedStepIds), map, [
        'slide66-globbing',
        'defis-experts',
      ]),
  },
  {
    id: 'limier-fichiers',
    title: 'Limier find & grep',
    subtitle: 'Recherche Avancée',
    description:
      'Compléter la série Recherche Avancée (find -type, -size, -exec, which, whereis et grep).',
    category: 'tp',
    iconName: 'search',
    targetTab: 'exercices',
    getProgress: (snap, map) =>
      countSolvedInSeries(new Set(snap.solvedStepIds), map, ['recherche-fichiers']),
  },
  {
    id: 'architecte-projet',
    title: 'Architecte PROJET',
    subtitle: 'TP PROJET & Synthèse',
    description:
      'Réussir le TP Complet PROJET et le Contrôle de Synthèse Slide 67 (wildcards, archives, processus et comptes).',
    category: 'tp',
    iconName: 'layers',
    targetTab: 'exercices',
    getProgress: (snap, map) =>
      countSolvedInSeries(new Set(snap.solvedStepIds), map, [
        'tp-projet',
        'slide67-synthese',
      ]),
  },
  {
    id: 'erudit-linux',
    title: 'Érudit GNU/Linux',
    subtitle: 'Explorateur du Programme',
    description:
      'Explorer l’intégralité des 8 modules de cours (des origines UNIX jusqu’à la masterclass awk/sed).',
    category: 'cours',
    iconName: 'book-open',
    targetTab: 'cours',
    getProgress: (snap) => ({
      current: Math.min(snap.exploredModuleIds.length, snap.totalModules),
      target: Math.max(1, snap.totalModules),
    }),
  },
  {
    id: 'maitre-bash',
    title: 'Maître Bash',
    subtitle: 'Maîtrise Totale',
    description:
      'Terminer toutes les séries de TP du programme et explorer tous les modules de cours.',
    category: 'maitrise',
    iconName: 'crown',
    targetTab: 'exercices',
    getProgress: (snap) => ({
      current: snap.solvedStepIds.length + snap.exploredModuleIds.length,
      target: Math.max(1, snap.totalSteps + snap.totalModules),
    }),
  },
];

export interface EvaluatedBadge {
  badge: BadgeDefinition;
  unlocked: boolean;
  current: number;
  target: number;
  percent: number;
}

export function evaluateBadges(
  snapshot: ProgressSnapshot,
  seriesStepsMap: Record<string, string[]>
): EvaluatedBadge[] {
  return BADGE_DEFINITIONS.map((badge) => {
    const { current, target } = badge.getProgress(snapshot, seriesStepsMap);
    const unlocked = current >= target;
    const percent = Math.min(100, Math.round((current / target) * 100));
    return { badge, unlocked, current, target, percent };
  });
}
