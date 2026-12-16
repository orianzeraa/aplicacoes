import type { MatchOutcome } from '../../../shared/schemas/common.schema';

/** Game ID oficial do Marvel Rivals no Overwolf GEP */
export const MARVEL_RIVALS_GAME_ID = 24890;

export const MARVEL_RIVALS_GEP_FEATURES = [
  'gep_internal',
  'game_info',
  'match_info',
] as const;

export function normalizeMarvelRivalsMode(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (key.includes('convoy')) return 'convoy';
  if (key.includes('convergence')) return 'convergence';
  if (key.includes('domination')) return 'domination';
  return key || 'unknown';
}

export function normalizeMarvelRivalsOutcome(raw: string): MatchOutcome {
  const key = raw.trim().toLowerCase();
  if (key === 'victory' || key === 'win') return 'victory';
  if (key === 'defeat' || key === 'loss' || key === 'lose') return 'defeat';
  if (key === 'draw' || key === 'tie') return 'draw';
  return 'unknown';
}
