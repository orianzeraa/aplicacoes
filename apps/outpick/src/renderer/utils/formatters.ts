import type { HeroRole } from '../../shared/schemas/common.schema';
import type { HeroMeta } from '../../shared/schemas/meta.schema';

export function normalizeSearch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Busca herói por nome competitivo em inglês OU apelidos PT/EN (ex: "Homem de Ferro", "Winton").
 */
export function matchesHeroQuery(hero: HeroMeta, rawQuery: string): boolean {
  const query = normalizeSearch(rawQuery);
  if (!query) return true;
  if (normalizeSearch(hero.name).includes(query)) return true;
  if (normalizeSearch(hero.id).includes(query)) return true;
  return hero.aliases.some((alias) => normalizeSearch(alias).includes(query));
}

export const ROLE_LABELS_PT: Record<HeroRole, string> = {
  vanguard: 'Vanguard',
  duelist: 'Duelist',
  strategist: 'Strategist',
  tank: 'Tank',
  damage: 'Damage',
  support: 'Support',
};

export const ROLE_COLORS: Record<HeroRole, { badge: string; dot: string; border: string }> = {
  vanguard: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    dot: 'bg-sky-400',
    border: 'border-sky-500/40',
  },
  tank: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    dot: 'bg-sky-400',
    border: 'border-sky-500/40',
  },
  duelist: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dot: 'bg-rose-400',
    border: 'border-rose-500/40',
  },
  damage: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dot: 'bg-rose-400',
    border: 'border-rose-500/40',
  },
  strategist: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
    border: 'border-emerald-500/40',
  },
  support: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
    border: 'border-emerald-500/40',
  },
};

export const TIER_COLORS: Record<string, string> = {
  S: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
  A: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  B: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  C: 'bg-slate-600/25 text-slate-300 border-slate-500/35',
  D: 'bg-slate-800 text-slate-400 border-slate-700',
};

export const MODE_LABELS_PT: Record<string, string> = {
  convoy: 'Convoy',
  convergence: 'Convergence',
  domination: 'Domination',
  escort: 'Escort',
  hybrid: 'Hybrid',
  control: 'Control',
  push: 'Push',
  flashpoint: 'Flashpoint',
  clash: 'Clash',
  unknown: 'Desconhecido',
};

export const ARCHETYPE_LABELS_PT: Record<string, string> = {
  dive: 'Dive',
  brawl: 'Brawl / Rush',
  poke: 'Poke',
  hybrid: 'Híbrida',
};

export const GAME_LABELS: Record<'marvel-rivals' | 'overwatch', string> = {
  'marvel-rivals': 'Marvel Rivals',
  overwatch: 'Overwatch',
};

export function getHeroInitials(name: string): string {
  const parts = name.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}
