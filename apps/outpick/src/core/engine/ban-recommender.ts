import type { BanSuggestion } from '../../shared/schemas/engine.schema';
import type { HeroPoolEntry } from '../../shared/schemas/settings.schema';
import type { IndexedGameMeta } from './meta-index';

export interface BanRecommendationInput {
  meta: IndexedGameMeta;
  mapId: string | null;
  userPool: readonly HeroPoolEntry[];
  alreadyBannedHeroIds: readonly string[];
  limit?: number;
}

const PROFICIENCY_THREAT_WEIGHT: Record<HeroPoolEntry['proficiency'], number> = {
  main: 1.0,
  comfortable: 0.65,
  learning: 0.35,
};

/**
 * Sugere os melhores alvos de banimento para Marvel Rivals (Competitivo),
 * combinando força do patch (metaScore + banRate), domínio no mapa e
 * ameaça direta contra os heróis da Hero Pool do usuário.
 */
export function recommendBans(input: BanRecommendationInput): BanSuggestion[] {
  if (input.meta.bundle.game !== 'marvel-rivals') {
    return [];
  }

  const limit = input.limit ?? 3;
  const alreadyBanned = new Set(input.alreadyBannedHeroIds);
  const map = input.mapId ? input.meta.mapById.get(input.mapId) ?? null : null;

  const candidates: BanSuggestion[] = [];

  for (const hero of input.meta.bundle.heroes) {
    if (alreadyBanned.has(hero.id)) continue;

    // 1. Pressão de patch (metaScore + banRate oficial do patch)
    const patchThreat = hero.metaScore * 0.6 + Math.min(100, hero.stats.banRate * 2.5) * 0.4;

    // 2. Força no mapa atual
    let mapThreat = 50;
    let mapWr: number | null = null;
    if (map) {
      const wr = map.heroWinRates[hero.id];
      if (typeof wr === 'number') {
        mapWr = wr;
        mapThreat = Math.max(0, Math.min(100, 50 + (wr - 50) * 6));
      }
    }

    // 3. Ameaça direta contra a Hero Pool do usuário
    let poolThreat = 40;
    let topThreatenedHeroName: string | null = null;
    let highestWeightedAdv = 0;

    if (input.userPool.length > 0) {
      let threatAccumulator = 0;
      let weightSum = 0;

      for (const entry of input.userPool) {
        if (entry.heroId === hero.id) {
          // Evita sugerir banir o próprio Main do usuário
          threatAccumulator -= 50 * PROFICIENCY_THREAT_WEIGHT[entry.proficiency];
          weightSum += PROFICIENCY_THREAT_WEIGHT[entry.proficiency];
          continue;
        }

        const weight = PROFICIENCY_THREAT_WEIGHT[entry.proficiency];
        const direct = input.meta.counterByPair.get(`${hero.id}::${entry.heroId}`);
        const reverse = input.meta.counterByPair.get(`${entry.heroId}::${hero.id}`);
        const advantage = direct ? direct.advantage : reverse ? -reverse.advantage : 0;

        if (advantage > 0) {
          const weighted = advantage * weight;
          threatAccumulator += weighted;
          weightSum += weight;
          if (weighted > highestWeightedAdv) {
            highestWeightedAdv = weighted;
            topThreatenedHeroName = input.meta.heroById.get(entry.heroId)?.name ?? entry.heroId;
          }
        }
      }

      if (weightSum > 0) {
        const avgThreat = threatAccumulator / weightSum;
        poolThreat = Math.max(0, Math.min(100, 45 + avgThreat * 0.65));
      }
    }

    // Evita sugerir banir um herói que seja Main do próprio jogador
    const isUserMain = input.userPool.some(
      (entry) => entry.heroId === hero.id && entry.proficiency === 'main',
    );
    const selfMainPenalty = isUserMain ? 28 : 0;

    const rawScore = patchThreat * 0.45 + mapThreat * 0.2 + poolThreat * 0.35 - selfMainPenalty;
    const score = Math.round(Math.max(0, Math.min(100, rawScore)));

    let reason: string;
    if (topThreatenedHeroName && highestWeightedAdv >= 35) {
      reason = `Countera ${topThreatenedHeroName} na sua Hero Pool`;
    } else if (mapWr !== null && mapWr >= 55) {
      reason = `${mapWr.toFixed(1)}% WR neste mapa (Tier ${hero.tier})`;
    } else {
      reason = `Tier ${hero.tier} no patch (${hero.stats.banRate.toFixed(1)}% Ban Rate)`;
    }

    candidates.push({
      heroId: hero.id,
      heroName: hero.name,
      score,
      reason,
    });
  }

  return candidates.sort((a, b) => b.score - a.score || a.heroName.localeCompare(b.heroName)).slice(0, limit);
}
