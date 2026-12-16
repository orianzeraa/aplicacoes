import type { HeroRole, MatchOutcome, QueueType } from '../../../shared/schemas/common.schema';
import type { MatchScene } from '../../../shared/schemas/gep.schema';

/** Game IDs oficiais de Overwatch no Overwolf GEP */
export const OVERWATCH_GAME_ID = 10844;
export const OVERWATCH_KR_GAME_ID = 28188;

export const OVERWATCH_GEP_FEATURES = [
  'gep_internal',
  'game_info',
  'match_info',
  'roster',
  'kill',
  'death',
  'assist',
] as const;

/**
 * IDs >= 4000 no Overwatch GEP representam habilidades/construções
 * (ex.: 284666 Torbjörn Turret, 284671 D.Va Mech) e não devem gerar swaps de herói.
 */
export const OVERWATCH_DEPLOYABLE_HERO_ID_THRESHOLD = 4000;

export const OVERWATCH_MODE_BY_ID: Record<string, string> = {
  '20': 'assault',
  '21': 'escort',
  '22': 'hybrid',
  '23': 'control',
  '109': 'flashpoint',
  '224': 'clash',
  '236': 'escort',
  '237': 'hybrid',
  '238': 'control',
  '253': 'escort',
  '254': 'control',
  '255': 'push',
  '256': 'hybrid',
  '257': 'flashpoint',
  '258': 'clash',
};

export function normalizeOverwatchMode(raw: string): string {
  const cleaned = raw.trim().replace(/^0+/, '');
  const mapped = OVERWATCH_MODE_BY_ID[cleaned];
  if (mapped) return mapped;
  const lower = raw.trim().toLowerCase();
  if (['escort', 'hybrid', 'control', 'push', 'flashpoint', 'clash'].includes(lower)) {
    return lower;
  }
  return lower || 'unknown';
}

export function normalizeOverwatchGameState(raw: string): MatchScene {
  switch (raw.trim().toLowerCase()) {
    case 'role_select_screen_start':
      return 'hero_select';
    case 'match_in_progress':
    case 'role_select_screen_end':
      return 'in_match';
    case 'match_ended':
      return 'post_match';
    case 'loading_screen_start':
    case 'game_loaded':
    default:
      return 'lobby';
  }
}

export function normalizeOverwatchQueueType(raw: string): QueueType {
  const upper = raw.trim().toUpperCase();
  if (upper === 'ROLE_QUEUE') return 'role_queue';
  if (upper === 'OPEN_QUEUE') return 'open_queue';
  return 'unknown';
}

export function normalizeOverwatchRole(raw: string): HeroRole | null {
  const lower = raw.trim().toLowerCase();
  if (lower === 'tank') return 'tank';
  if (lower === 'damage' || lower === 'dps' || lower === 'offense' || lower === 'defense') {
    return 'damage';
  }
  if (lower === 'support' || lower === 'healer') return 'support';
  return null;
}

export function normalizeOverwatchOutcome(raw: string): MatchOutcome {
  const lower = raw.trim().toLowerCase();
  if (lower === 'victory') return 'victory';
  if (lower === 'defeat') return 'defeat';
  if (lower === 'draw') return 'draw';
  return 'unknown';
}
