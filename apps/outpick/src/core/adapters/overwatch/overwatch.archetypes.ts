import type { Archetype } from '../../../shared/schemas/common.schema';
import type { HeroMeta, MapMeta } from '../../../shared/schemas/meta.schema';
import type { IndexedGameMeta } from '../../engine/meta-index';

const CORE_ARCHETYPES: ReadonlyArray<Exclude<Archetype, 'hybrid'>> = ['dive', 'brawl', 'poke'];

/**
 * Classifica uma composição (5v5 ou 6v6) no arquétipo dominante: Dive, Brawl, Poke ou Hybrid.
 */
export function detectTeamArchetype(heroIds: readonly string[], meta: IndexedGameMeta): Archetype {
  if (heroIds.length === 0) return 'hybrid';

  const scores: Record<Exclude<Archetype, 'hybrid'>, number> = {
    dive: 0,
    brawl: 0,
    poke: 0,
  };

  for (const heroId of heroIds) {
    const hero = meta.heroById.get(heroId);
    if (!hero) continue;

    // Tank / Vanguard define mais fortemente o ritmo do time
    const roleWeight = hero.role === 'tank' || hero.role === 'vanguard' ? 1.6 : 1.0;

    hero.archetypes.forEach((arch, idx) => {
      if (arch === 'hybrid') return;
      const primaryFactor = idx === 0 ? 1.0 : 0.45;
      scores[arch] += roleWeight * primaryFactor;
    });
  }

  const ranked = CORE_ARCHETYPES.map((arch) => ({ arch, score: scores[arch] })).sort(
    (a, b) => b.score - a.score,
  );

  const top = ranked[0]!;
  const second = ranked[1]!;

  if (top.score < 1.2) return 'hybrid';
  if (top.score - second.score < 0.55) return 'hybrid';
  return top.arch;
}

/**
 * Calcula bônus/ajuste de coerência entre um herói candidato e o plano de jogo (arquétipo) do time.
 */
export function evaluateArchetypeCoherence(
  candidate: HeroMeta,
  allyArchetype: Archetype,
): { bonus: number; reason: string | null } {
  if (allyArchetype === 'hybrid') {
    return { bonus: 0, reason: null };
  }

  const labelByArch: Record<Exclude<Archetype, 'hybrid'>, string> = {
    dive: 'Dive',
    brawl: 'Brawl/Rush',
    poke: 'Poke',
  };

  if (candidate.archetypes[0] === allyArchetype) {
    return {
      bonus: 16,
      reason: `+Encaixa na comp ${labelByArch[allyArchetype]}`,
    };
  }

  if (candidate.archetypes.includes(allyArchetype)) {
    return {
      bonus: 9,
      reason: `+Apoia plano ${labelByArch[allyArchetype]}`,
    };
  }

  if (candidate.archetypes.includes('hybrid')) {
    return { bonus: 3, reason: null };
  }

  return { bonus: -8, reason: null };
}

/**
 * Calcula afinidade geométrica do herói com o mapa (high ground, linhas de visão longas,
 * corredores fechados, céu aberto, perigos ambientais) para ajustar o MapWinRateScore.
 */
export function evaluateMapGeometryAffinity(
  hero: HeroMeta,
  map: MapMeta | null,
): { adjustment: number; traitReason: string | null } {
  if (!map) return { adjustment: 0, traitReason: null };

  let adjustment = 0;
  let traitReason: string | null = null;
  const tags = new Set(hero.tags);

  if (map.favoredArchetypes.includes(hero.archetypes[0] ?? 'hybrid')) {
    adjustment += 8;
  }

  if (map.traits.includes('high-ground-dominant')) {
    if (tags.has('high-ground-control') || tags.has('dive') || tags.has('flier')) {
      adjustment += 7;
      traitReason = traitReason ?? '+Domina high ground do mapa';
    } else if (tags.has('immobile-support') && !tags.has('sniper')) {
      adjustment -= 3;
    }
  }

  if (map.traits.includes('long-sightlines')) {
    if (tags.has('sniper') || tags.has('hitscan') || hero.archetypes.includes('poke')) {
      adjustment += 7;
      traitReason = traitReason ?? '+Forte em linhas de visao longas';
    } else if (hero.archetypes[0] === 'brawl' && !tags.has('shield-tank')) {
      adjustment -= 5;
    }
  }

  if (map.traits.includes('tight-chokes')) {
    if (hero.archetypes.includes('brawl') || tags.has('shield-tank') || tags.has('cc-heavy')) {
      adjustment += 6;
      traitReason = traitReason ?? '+Forte em corredores fechados';
    }
  }

  if (map.traits.includes('open-skybox')) {
    if (tags.has('flier') || tags.has('hitscan')) {
      adjustment += 5;
    }
  }

  if (map.traits.includes('flank-heavy')) {
    if (tags.has('dive') || tags.has('anti-dive')) {
      adjustment += 4;
    }
  }

  return {
    adjustment: Math.max(-15, Math.min(20, adjustment)),
    traitReason,
  };
}
