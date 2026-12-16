import { z } from 'zod';
import { GameIdSchema, MatchOutcomeSchema, ProficiencySchema } from './common.schema';
import { DEFAULT_SCORING_WEIGHTS, EnemySwapEventSchema, ScoringWeightsSchema } from './engine.schema';

export const OverlayWidgetPositionSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  visible: z.boolean().default(true),
  collapsed: z.boolean().default(false),
});
export type OverlayWidgetPosition = z.infer<typeof OverlayWidgetPositionSchema>;

export const OverlayWidgetsConfigSchema = z.object({
  quickCounter: OverlayWidgetPositionSchema.default({ x: 24, y: 24, visible: true, collapsed: false }),
  compHealth: OverlayWidgetPositionSchema.default({ x: 24, y: 284, visible: true, collapsed: false }),
  enemySwapToast: OverlayWidgetPositionSchema.default({ x: 316, y: 24, visible: true, collapsed: false }),
});
export type OverlayWidgetsConfig = z.infer<typeof OverlayWidgetsConfigSchema>;

export const DEFAULT_OVERLAY_WIDGETS: OverlayWidgetsConfig = OverlayWidgetsConfigSchema.parse({});

export const UserSettingsSchema = z.object({
  defaultGame: GameIdSchema.default('marvel-rivals'),
  hotkeyToggleOverlay: z.string().min(2).default('Alt+X'),
  hotkeyToggleInteractive: z.string().min(2).default('Alt+I'),
  overlayEnabled: z.boolean().default(true),
  overlayOpacity: z.number().min(0.3).max(1).default(0.9),
  overlayWidgets: OverlayWidgetsConfigSchema.default(DEFAULT_OVERLAY_WIDGETS),
  scoringWeights: ScoringWeightsSchema.default(DEFAULT_SCORING_WEIGHTS),
  poolBoostMultiplier: z.number().min(0).max(2).default(1),
  marvelRivalsApiKey: z.string().nullable().default(null),
  updatedAt: z.number().int().default(0),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const UserSettingsUpdateSchema = z.object({
  defaultGame: GameIdSchema.optional(),
  hotkeyToggleOverlay: z.string().min(2).optional(),
  hotkeyToggleInteractive: z.string().min(2).optional(),
  overlayEnabled: z.boolean().optional(),
  overlayOpacity: z.number().min(0.3).max(1).optional(),
  overlayWidgets: OverlayWidgetsConfigSchema.optional(),
  scoringWeights: ScoringWeightsSchema.optional(),
  poolBoostMultiplier: z.number().min(0).max(2).optional(),
  marvelRivalsApiKey: z.string().nullable().optional(),
});
export type UserSettingsUpdate = z.infer<typeof UserSettingsUpdateSchema>;

export const HeroPoolEntrySchema = z.object({
  id: z.number().int().positive(),
  game: GameIdSchema,
  heroId: z.string().min(1),
  proficiency: ProficiencySchema,
  notes: z.string().default(''),
  updatedAt: z.number().int(),
});
export type HeroPoolEntry = z.infer<typeof HeroPoolEntrySchema>;

export const HeroPoolUpsertSchema = z.object({
  game: GameIdSchema,
  heroId: z.string().min(1),
  proficiency: ProficiencySchema,
  notes: z.string().max(240).default(''),
});
export type HeroPoolUpsert = z.infer<typeof HeroPoolUpsertSchema>;

export const MatchSnapshotRecordSchema = z.object({
  id: z.number().int().positive().optional(),
  matchId: z.number().int().positive().optional(),
  snapshotType: z.enum(['start', 'swap', 'round', 'end']),
  alliesHeroes: z.array(z.string()),
  enemiesHeroes: z.array(z.string()),
  localHeroId: z.string().nullable(),
  swapEvent: EnemySwapEventSchema.nullable().default(null),
  capturedAt: z.number().int(),
});
export type MatchSnapshotRecord = z.infer<typeof MatchSnapshotRecordSchema>;

export const MatchRecordSchema = z.object({
  id: z.number().int().positive(),
  externalMatchId: z.string().nullable(),
  game: GameIdSchema,
  mapId: z.string(),
  mode: z.string(),
  gameType: z.string(),
  isSimulated: z.boolean(),
  heroesPlayed: z.array(z.string()),
  primaryHeroId: z.string().nullable(),
  outcome: MatchOutcomeSchema,
  kills: z.number().int().nonnegative(),
  deaths: z.number().int().nonnegative(),
  assists: z.number().int().nonnegative(),
  durationSeconds: z.number().int().nonnegative(),
  startedAt: z.number().int(),
  endedAt: z.number().int(),
});
export type MatchRecord = z.infer<typeof MatchRecordSchema>;

export const PersonalStatRowSchema = z.object({
  key: z.string(),
  matches: z.number().int().nonnegative(),
  wins: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(100),
});
export type PersonalStatRow = z.infer<typeof PersonalStatRowSchema>;

export const PersonalStatsSummarySchema = z.object({
  game: GameIdSchema,
  totalMatches: z.number().int().nonnegative(),
  wins: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(100),
  byHero: z.array(PersonalStatRowSchema),
  byMap: z.array(PersonalStatRowSchema),
  worstEnemyMatchups: z.array(PersonalStatRowSchema),
});
export type PersonalStatsSummary = z.infer<typeof PersonalStatsSummarySchema>;
