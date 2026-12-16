import type { GameId, HeroRole, Proficiency } from '../../shared/schemas/common.schema';
import {
  DEFAULT_SCORING_WEIGHTS,
  EngineEvaluationResultSchema,
  type EnemySwapEvent,
  type EngineEvaluationResult,
  type HeroRecommendation,
  type ManualEvaluationInput,
  type RecommendationReasonTag,
  type ScoringWeights,
} from '../../shared/schemas/engine.schema';
import type { LiveMatchState } from '../../shared/schemas/gep.schema';
import type { HeroMeta, MapMeta } from '../../shared/schemas/meta.schema';
import type { HeroPoolEntry } from '../../shared/schemas/settings.schema';
import {
  evaluateCandidateTeamUps,
  getActiveTeamUps,
} from '../adapters/marvel-rivals/marvel-rivals.teamups';
import {
  detectTeamArchetype,
  evaluateArchetypeCoherence,
  evaluateMapGeometryAffinity,
} from '../adapters/overwatch/overwatch.archetypes';
import { recommendBans } from './ban-recommender';
import type { IndexedGameMeta } from './meta-index';
import { evaluateTacticalAlerts } from './tactical-alerts.engine';

export interface MetaProviderLike {
  loadGameMeta(game: GameId): IndexedGameMeta;
}

export interface EvaluationContext {
  game: GameId;
  mapId: string | null;
  allyHeroIds: readonly string[];
  enemyHeroIds: readonly string[];
  bannedHeroIds: readonly string[];
  localHeroId: string | null;
  roleFilter: HeroRole | null;
  weights?: ScoringWeights;
  poolBoostMultiplier?: number;
  userPool?: readonly HeroPoolEntry[];
  latestSwap?: EnemySwapEvent | null;
  limit?: number;
}

const POOL_BASE_SCORE: Record<Proficiency, number> = {
  main: 100,
  comfortable: 72,
  learning: 42,
};

const POOL_LABEL_PT: Record<Proficiency, string> = {
  main: 'Main',
  comfortable: 'Confortavel',
  learning: 'Aprendendo',
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

/**
 * Motor matemático determinístico e explicável do Outpick.
 * Fórmula ponderada configurável:
 * ScoreFinal = (CounterScore * 0.40) + (SynergyScore * 0.25) + (MapWinRateScore * 0.15)
 *            + (MetaTierScore * 0.10) + (UserPoolBonus * 0.10)
 *
 * Projetado para executar em < 10ms usando índices em memória pré-construídos pelo MetaLoader.
 */
export class RecommendationEngine {
  constructor(private readonly metaLoader: MetaProviderLike) {}

  evaluateLiveState(
    state: LiveMatchState,
    options?: {
      weights?: ScoringWeights;
      poolBoostMultiplier?: number;
      userPool?: readonly HeroPoolEntry[];
      latestSwap?: EnemySwapEvent | null;
      limit?: number;
    },
  ): EngineEvaluationResult | null {
    if (!state.game) return null;

    const allyHeroIds = state.allies
      .map((p) => p.heroId)
      .filter((id): id is string => Boolean(id));
    const enemyHeroIds = state.enemies
      .map((p) => p.heroId)
      .filter((id): id is string => Boolean(id));

    return this.evaluate({
      game: state.game,
      mapId: state.mapId,
      allyHeroIds,
      enemyHeroIds,
      bannedHeroIds: state.bannedHeroIds,
      localHeroId: state.localHeroId,
      roleFilter: state.localRoleFilter,
      weights: options?.weights,
      poolBoostMultiplier: options?.poolBoostMultiplier,
      userPool: options?.userPool,
      latestSwap: options?.latestSwap ?? null,
      limit: options?.limit,
    });
  }

  evaluateManual(
    input: ManualEvaluationInput,
    options?: {
      weights?: ScoringWeights;
      poolBoostMultiplier?: number;
      userPool?: readonly HeroPoolEntry[];
      limit?: number;
    },
  ): EngineEvaluationResult {
    return this.evaluate({
      game: input.game,
      mapId: input.mapId,
      allyHeroIds: input.allyHeroIds,
      enemyHeroIds: input.enemyHeroIds,
      bannedHeroIds: input.bannedHeroIds,
      localHeroId: null,
      roleFilter: input.roleFilter,
      weights: options?.weights,
      poolBoostMultiplier: options?.poolBoostMultiplier,
      userPool: options?.userPool,
      limit: options?.limit,
    });
  }

  evaluate(ctx: EvaluationContext): EngineEvaluationResult {
    const startMs = performance.now();

    const meta = this.metaLoader.loadGameMeta(ctx.game);
    const weights = ctx.weights ?? DEFAULT_SCORING_WEIGHTS;
    const poolBoostMultiplier = ctx.poolBoostMultiplier ?? 1.0;
    const userPool = ctx.userPool ?? [];
    const poolByHeroId = new Map<string, HeroPoolEntry>(
      userPool.map((entry) => [entry.heroId, entry]),
    );

    const map: MapMeta | null = ctx.mapId ? meta.mapById.get(ctx.mapId) ?? null : null;
    const bannedSet = new Set(ctx.bannedHeroIds);

    // Outros aliados (exclui o próprio herói atual do jogador local para não bloquear auto-avaliação)
    const otherAllyHeroIds: string[] = [];
    let skippedLocalOnce = false;
    for (const heroId of ctx.allyHeroIds) {
      if (ctx.localHeroId && heroId === ctx.localHeroId && !skippedLocalOnce) {
        skippedLocalOnce = true;
        continue;
      }
      otherAllyHeroIds.push(heroId);
    }
    const takenByTeammates = new Set(otherAllyHeroIds);

    const allyArchetype = detectTeamArchetype(otherAllyHeroIds, meta);
    const enemyArchetype = detectTeamArchetype(ctx.enemyHeroIds, meta);
    const activeTeamUps = getActiveTeamUps(ctx.allyHeroIds, meta).map((t) => t.name);

    const recommendations: HeroRecommendation[] = [];

    for (const candidate of meta.bundle.heroes) {
      if (bannedSet.has(candidate.id)) continue;
      if (takenByTeammates.has(candidate.id)) continue;
      if (ctx.roleFilter && candidate.role !== ctx.roleFilter) continue;

      const reasons: RecommendationReasonTag[] = [];

      // 1. CounterScore (0..100)
      const counterEval = this.computeCounterScore(candidate, ctx.enemyHeroIds, meta);
      if (counterEval.topReason) {
        reasons.push(counterEval.topReason);
      }

      // 2. SynergyScore (0..100) — inclui Team-Ups no Marvel Rivals e coerência de arquétipo
      const synergyEval = this.computeSynergyScore(
        candidate,
        otherAllyHeroIds,
        allyArchetype,
        meta,
      );
      if (synergyEval.teamUpReason) {
        reasons.push(synergyEval.teamUpReason);
      }
      if (synergyEval.synergyReason) {
        reasons.push(synergyEval.synergyReason);
      }

      // 3. MapWinRateScore (0..100) — inclui WR do mapa + afinidade geométrica
      const mapEval = this.computeMapWinRateScore(candidate, map);
      if (mapEval.reason) {
        reasons.push(mapEval.reason);
      }

      // 4. MetaTierScore (0..100)
      const metaTierScore = clampScore(candidate.metaScore);

      // 5. UserPoolBonus (0..100)
      const poolEntry = poolByHeroId.get(candidate.id);
      const userPoolBonus = poolEntry
        ? clampScore(POOL_BASE_SCORE[poolEntry.proficiency] * poolBoostMultiplier)
        : 0;

      if (poolEntry && userPoolBonus >= 30) {
        reasons.push({
          category: 'pool',
          label: `+Na sua Hero Pool (${POOL_LABEL_PT[poolEntry.proficiency]})`,
          impact: userPoolBonus * weights.userPool,
        });
      }

      // Fórmula Ponderada Configurável
      const finalScore = clampScore(
        counterEval.score * weights.counter +
          synergyEval.score * weights.synergy +
          mapEval.score * weights.mapWinRate +
          metaTierScore * weights.metaTier +
          userPoolBonus * weights.userPool,
      );

      // Garante ao menos 1 motivo explicativo claro
      if (reasons.length === 0) {
        reasons.push({
          category: 'meta',
          label: `+Tier ${candidate.tier} solido no patch (${candidate.stats.winRate.toFixed(1)}% WR)`,
          impact: metaTierScore * weights.metaTier,
        });
      }

      const sortedReasons = reasons
        .sort((a, b) => b.impact - a.impact)
        .slice(0, 3);

      recommendations.push({
        heroId: candidate.id,
        heroName: candidate.name,
        role: candidate.role,
        finalScore,
        breakdown: {
          counterScore: counterEval.score,
          synergyScore: synergyEval.score,
          mapWinRateScore: mapEval.score,
          metaTierScore,
          userPoolBonus,
        },
        inUserPool: Boolean(poolEntry),
        reasons: sortedReasons,
        activatesTeamUps: synergyEval.activatesTeamUps,
      });
    }

    recommendations.sort(
      (a, b) =>
        b.finalScore - a.finalScore ||
        b.breakdown.counterScore - a.breakdown.counterScore ||
        a.heroName.localeCompare(b.heroName),
    );

    const limit = ctx.limit ?? recommendations.length;
    const alerts = evaluateTacticalAlerts({
      meta,
      allyHeroIds: ctx.allyHeroIds,
      enemyHeroIds: ctx.enemyHeroIds,
      bannedHeroIds: ctx.bannedHeroIds,
      map,
      allyArchetype,
      roleFilter: ctx.roleFilter,
    });

    const banSuggestions = recommendBans({
      meta,
      mapId: ctx.mapId,
      userPool,
      alreadyBannedHeroIds: ctx.bannedHeroIds,
      limit: 3,
    });

    const computedInMs = Math.round((performance.now() - startMs) * 100) / 100;

    return EngineEvaluationResultSchema.parse({
      computedInMs,
      allyArchetype,
      enemyArchetype,
      topRecommendations: recommendations.slice(0, limit),
      alerts,
      activeTeamUps,
      banSuggestions,
      latestSwap: ctx.latestSwap ?? null,
    });
  }

  private computeCounterScore(
    candidate: HeroMeta,
    enemyHeroIds: readonly string[],
    meta: IndexedGameMeta,
  ): { score: number; topReason: RecommendationReasonTag | null } {
    if (enemyHeroIds.length === 0) {
      return { score: 50, topReason: null };
    }

    let sumAdvantage = 0;
    let bestAdvantage = -Infinity;
    let bestEnemyName: string | null = null;
    const candidateTags = new Set(candidate.tags);

    for (const enemyId of enemyHeroIds) {
      const enemy = meta.heroById.get(enemyId);
      const direct = meta.counterByPair.get(`${candidate.id}::${enemyId}`);
      const reverse = meta.counterByPair.get(`${enemyId}::${candidate.id}`);

      let advantage = 0;
      if (direct) {
        advantage = direct.advantage;
      } else if (reverse) {
        // Fallback simétrico atenuado quando apenas o lado oposto foi cadastrado
        advantage = Math.round(-reverse.advantage * 0.85);
      } else if (enemy) {
        // Heurística tática por tags quando não há entrada explícita na matriz
        if (candidateTags.has('hitscan') && enemy.tags.includes('flier')) advantage += 48;
        if (candidateTags.has('anti-dive') && enemy.tags.includes('dive')) advantage += 42;
        if (
          (candidateTags.has('shield-breaker') || candidateTags.has('tank-buster')) &&
          enemy.tags.includes('shield-tank')
        ) {
          advantage += 36;
        }
        if (candidateTags.has('dive') && enemy.tags.includes('immobile-support')) advantage += 30;
        if (candidateTags.has('flier') && enemy.tags.includes('hitscan')) advantage -= 40;
      }

      sumAdvantage += advantage;
      if (advantage > bestAdvantage) {
        bestAdvantage = advantage;
        bestEnemyName = enemy?.name ?? enemyId;
      }
    }

    const avgAdvantage = sumAdvantage / enemyHeroIds.length;
    // Escala: média +55 já representa counter excelente (~94), 0 = 50, -55 = ~6
    const score = clampScore(50 + avgAdvantage * 0.85);

    const topReason: RecommendationReasonTag | null =
      bestEnemyName && bestAdvantage >= 40
        ? {
            category: 'counter',
            label: `+Countera ${bestEnemyName}`,
            impact: bestAdvantage,
          }
        : null;

    return { score, topReason };
  }

  private computeSynergyScore(
    candidate: HeroMeta,
    otherAllyHeroIds: readonly string[],
    allyArchetype: ReturnType<typeof detectTeamArchetype>,
    meta: IndexedGameMeta,
  ): {
    score: number;
    activatesTeamUps: string[];
    teamUpReason: RecommendationReasonTag | null;
    synergyReason: RecommendationReasonTag | null;
  } {
    if (otherAllyHeroIds.length === 0) {
      return { score: 50, activatesTeamUps: [], teamUpReason: null, synergyReason: null };
    }

    const allySet = new Set(otherAllyHeroIds);
    let synergyPoints = 45;

    // A. Sinergias diretas cadastradas nos heróis
    let bestPairBonus = 0;
    let bestPairPartnerName: string | null = null;
    for (const link of candidate.synergiesWith) {
      if (allySet.has(link.heroId)) {
        synergyPoints += link.bonus;
        if (link.bonus > bestPairBonus) {
          bestPairBonus = link.bonus;
          bestPairPartnerName = meta.heroById.get(link.heroId)?.name ?? link.heroId;
        }
      }
    }

    // B. Mecânica exclusiva de Marvel Rivals: Team-Ups
    const teamUpEval = evaluateCandidateTeamUps(candidate.id, otherAllyHeroIds, meta);
    synergyPoints += teamUpEval.bonus;

    // C. Coerência de arquétipo (Dive / Brawl / Poke)
    const archEval = evaluateArchetypeCoherence(candidate, allyArchetype);
    synergyPoints += archEval.bonus;

    const teamUpReason: RecommendationReasonTag | null = teamUpEval.topReason
      ? {
          category: 'team-up',
          label: teamUpEval.topReason,
          impact: teamUpEval.bonus + 25,
        }
      : null;

    let synergyReason: RecommendationReasonTag | null = null;
    if (bestPairPartnerName && bestPairBonus >= 14) {
      synergyReason = {
        category: 'synergy',
        label: `+Forte sinergia com ${bestPairPartnerName}`,
        impact: bestPairBonus + 10,
      };
    } else if (archEval.reason && archEval.bonus > 0) {
      synergyReason = {
        category: 'archetype',
        label: archEval.reason,
        impact: archEval.bonus,
      };
    }

    return {
      score: clampScore(synergyPoints),
      activatesTeamUps: teamUpEval.teamUpNames,
      teamUpReason,
      synergyReason,
    };
  }

  private computeMapWinRateScore(
    candidate: HeroMeta,
    map: MapMeta | null,
  ): { score: number; reason: RecommendationReasonTag | null } {
    const mapWr = map?.heroWinRates[candidate.id];
    const effectiveWr = typeof mapWr === 'number' ? mapWr : candidate.stats.winRate;
    const baseScore = 50 + (effectiveWr - 50) * 6;
    const geometry = evaluateMapGeometryAffinity(candidate, map);
    const score = clampScore(baseScore + geometry.adjustment);

    let reason: RecommendationReasonTag | null = null;
    if (map && typeof mapWr === 'number' && mapWr >= 54.0) {
      reason = {
        category: 'map',
        label: `+${Math.round(mapWr)}% WR neste mapa`,
        impact: (mapWr - 48) * 5,
      };
    } else if (map && geometry.traitReason && geometry.adjustment >= 8) {
      reason = {
        category: 'map',
        label: geometry.traitReason,
        impact: geometry.adjustment * 2,
      };
    }

    return { score, reason };
  }
}
