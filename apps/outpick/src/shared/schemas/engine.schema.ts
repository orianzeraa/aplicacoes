import { z } from 'zod';
import { ArchetypeSchema, GameIdSchema, HeroRoleSchema } from './common.schema';

export const ScoringWeightsSchema = z
  .object({
    counter: z.number().min(0).max(1).default(0.4),
    synergy: z.number().min(0).max(1).default(0.25),
    mapWinRate: z.number().min(0).max(1).default(0.15),
    metaTier: z.number().min(0).max(1).default(0.1),
    userPool: z.number().min(0).max(1).default(0.1),
  })
  .refine(
    (w) => Math.abs(w.counter + w.synergy + w.mapWinRate + w.metaTier + w.userPool - 1) < 0.001,
    { message: 'A soma dos pesos do Scoring Engine deve ser igual a 1.0 (100%).' },
  );
export type ScoringWeights = z.infer<typeof ScoringWeightsSchema>;

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  counter: 0.4,
  synergy: 0.25,
  mapWinRate: 0.15,
  metaTier: 0.1,
  userPool: 0.1,
};

export const RecommendationReasonTagSchema = z.object({
  category: z.enum(['counter', 'synergy', 'team-up', 'map', 'meta', 'pool', 'archetype']),
  label: z.string().min(2).max(56),
  impact: z.number(),
});
export type RecommendationReasonTag = z.infer<typeof RecommendationReasonTagSchema>;

export const HeroRecommendationSchema = z.object({
  heroId: z.string(),
  heroName: z.string(),
  role: HeroRoleSchema,
  finalScore: z.number().min(0).max(100),
  breakdown: z.object({
    counterScore: z.number().min(0).max(100),
    synergyScore: z.number().min(0).max(100),
    mapWinRateScore: z.number().min(0).max(100),
    metaTierScore: z.number().min(0).max(100),
    userPoolBonus: z.number().min(0).max(100),
  }),
  inUserPool: z.boolean(),
  reasons: z.array(RecommendationReasonTagSchema).min(1).max(3),
  activatesTeamUps: z.array(z.string()).default([]),
});
export type HeroRecommendation = z.infer<typeof HeroRecommendationSchema>;

export const TacticalAlertSchema = z.object({
  id: z.string(),
  code: z.enum([
    'UNCONTESTED_AIR_THREAT',
    'LOW_ANTI_DIVE',
    'LOW_SHIELD_TANK_PRESSURE',
    'LOW_BURST_HEAL_OR_CLEANSE',
    'ARCHETYPE_MISMATCH',
    'MISSING_CORE_ROLE',
  ]),
  severity: z.enum(['critical', 'warning', 'info']),
  badge: z.string().max(48),
  detail: z.string().max(180),
  suggestedHeroIds: z.array(z.string()).max(3),
});
export type TacticalAlert = z.infer<typeof TacticalAlertSchema>;

export const EnemySwapEventSchema = z.object({
  id: z.string(),
  playerKey: z.string(),
  playerName: z.string(),
  fromHeroId: z.string(),
  toHeroId: z.string(),
  detectedAt: z.number(),
  topRecommendationChanged: z.boolean(),
  newTopHeroId: z.string().nullable(),
});
export type EnemySwapEvent = z.infer<typeof EnemySwapEventSchema>;

export const BanSuggestionSchema = z.object({
  heroId: z.string(),
  heroName: z.string(),
  score: z.number().min(0).max(100),
  reason: z.string(),
});
export type BanSuggestion = z.infer<typeof BanSuggestionSchema>;

export const EngineEvaluationResultSchema = z.object({
  computedInMs: z.number().nonnegative(),
  allyArchetype: ArchetypeSchema,
  enemyArchetype: ArchetypeSchema,
  topRecommendations: z.array(HeroRecommendationSchema),
  alerts: z.array(TacticalAlertSchema),
  activeTeamUps: z.array(z.string()),
  banSuggestions: z.array(BanSuggestionSchema),
  latestSwap: EnemySwapEventSchema.nullable(),
});
export type EngineEvaluationResult = z.infer<typeof EngineEvaluationResultSchema>;

export const ManualEvaluationInputSchema = z.object({
  game: GameIdSchema,
  mapId: z.string().nullable().default(null),
  allyHeroIds: z.array(z.string()).default([]),
  enemyHeroIds: z.array(z.string()).default([]),
  bannedHeroIds: z.array(z.string()).default([]),
  roleFilter: HeroRoleSchema.nullable().default(null),
  teamSize: z.union([z.literal(5), z.literal(6)]).default(6),
});
export type ManualEvaluationInput = z.infer<typeof ManualEvaluationInputSchema>;
