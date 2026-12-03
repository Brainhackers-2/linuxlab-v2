import {
  DrillCategory,
  DrillChallenge,
  generateDrillChallenge,
} from '@/lib/data/drillGenerator';

export type DailyDifficulty = 'Débutant' | 'Intermédiaire' | 'Avancé';

export const DAILY_DIFFICULTIES: readonly DailyDifficulty[] = [
  'Débutant',
  'Intermédiaire',
  'Avancé',
];

export interface DailyChallengeInfo {
  dateKey: string;
  formattedDate: string;
  challenge: DrillChallenge;
  requiresRoot: boolean;
}

const DAILY_CATEGORIES: Array<Exclude<DrillCategory, 'mix'>> = [
  'permissions',
  'texte_pipes',
  'arborescence',
  'recherche_archives',
  'utilisateurs',
  'tp0_base',
];

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMsUntilNextDay(date: Date = new Date()): number {
  const nextMidnight = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnight.getTime() - date.getTime());
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailyChallengeForDate(date: Date = new Date()): DailyChallengeInfo {
  const dateKey = getLocalDateKey(date);
  const hash = hashDateKey(dateKey);

  const category = DAILY_CATEGORIES[hash % DAILY_CATEGORIES.length];
  const roundNumber = 1 + ((hash >>> 4) % 24);
  const salt = (hash >>> 9) % 89;

  const challenge = generateDrillChallenge(category, roundNumber, salt);
  const formattedDate = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);

  return {
    dateKey,
    formattedDate,
    challenge: {
      ...challenge,
      id: `daily-${dateKey}-${challenge.id}`,
    },
    requiresRoot: category === 'utilisateurs',
  };
}
