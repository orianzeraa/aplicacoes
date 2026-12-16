import { z } from 'zod';
import { GameIdSchema, HeroRoleSchema, MatchOutcomeSchema } from '../schemas/common.schema';
import type {
  EnemySwapEvent,
  EngineEvaluationResult,
  ManualEvaluationInput,
} from '../schemas/engine.schema';
import type { PlayerScoutingProfile } from '../schemas/external-api.schema';
import type { LiveMatchState } from '../schemas/gep.schema';
import type { GameMetaBundle } from '../schemas/meta.schema';
import type {
  HeroPoolEntry,
  HeroPoolUpsert,
  MatchRecord,
  OverlayWidgetsConfig,
  PersonalStatsSummary,
  UserSettings,
  UserSettingsUpdate,
} from '../schemas/settings.schema';

export const OverlayModeStateSchema = z.object({
  visible: z.boolean(),
  interactive: z.boolean(),
  opacity: z.number().min(0.3).max(1),
});
export type OverlayModeState = z.infer<typeof OverlayModeStateSchema>;

export const MockActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('launch_game'),
    game: GameIdSchema,
    teamSize: z.union([z.literal(5), z.literal(6)]).optional(),
  }),
  z.object({
    action: z.literal('close_game'),
  }),
  z.object({
    action: z.literal('set_map'),
    mapId: z.string().min(1),
    mode: z.string().optional(),
    gameType: z.string().optional(),
  }),
  z.object({
    action: z.literal('set_roster'),
    allies: z.array(
      z.object({
        playerKey: z.string().min(1),
        displayName: z.string().min(1),
        heroId: z.string().min(1),
        isLocal: z.boolean().default(false),
      }),
    ),
    enemies: z.array(
      z.object({
        playerKey: z.string().min(1),
        displayName: z.string().min(1),
        heroId: z.string().min(1),
      }),
    ),
  }),
  z.object({
    action: z.literal('swap_hero'),
    teamSide: z.enum(['ally', 'enemy']),
    playerKey: z.string().min(1),
    toHeroId: z.string().min(1),
  }),
  z.object({
    action: z.literal('set_bans'),
    bannedHeroIds: z.array(z.string()),
  }),
  z.object({
    action: z.literal('set_role_filter'),
    role: HeroRoleSchema.nullable(),
  }),
  z.object({
    action: z.literal('record_kda'),
    killsDelta: z.number().int().nonnegative().default(0),
    deathsDelta: z.number().int().nonnegative().default(0),
    assistsDelta: z.number().int().nonnegative().default(0),
  }),
  z.object({
    action: z.literal('end_match'),
    outcome: MatchOutcomeSchema,
  }),
  z.object({
    action: z.literal('load_scenario'),
    scenarioId: z.string().min(1),
  }),
]);
export type MockAction = z.infer<typeof MockActionSchema>;

export interface AppStateSnapshot {
  runtimeMode: 'electron' | 'ow-electron';
  gepMode: 'mock' | 'gep';
  liveMatch: LiveMatchState;
  evaluation: EngineEvaluationResult | null;
  overlayMode: OverlayModeState;
}

export interface OutpickBridgeApi {
  getStateSnapshot(): Promise<AppStateSnapshot>;
  getSettings(): Promise<UserSettings>;
  updateSettings(patch: UserSettingsUpdate): Promise<UserSettings>;
  listHeroPool(game: z.infer<typeof GameIdSchema>): Promise<HeroPoolEntry[]>;
  upsertHeroPool(entry: HeroPoolUpsert): Promise<HeroPoolEntry>;
  removeHeroPool(game: z.infer<typeof GameIdSchema>, heroId: string): Promise<void>;
  listMatches(params: {
    game: z.infer<typeof GameIdSchema>;
    includeSimulated?: boolean;
    limit?: number;
  }): Promise<MatchRecord[]>;
  getPersonalStats(params: {
    game: z.infer<typeof GameIdSchema>;
    includeSimulated?: boolean;
  }): Promise<PersonalStatsSummary>;
  deleteMatch(matchId: number): Promise<void>;
  getGameMeta(game: z.infer<typeof GameIdSchema>): Promise<GameMetaBundle>;
  evaluateManual(input: ManualEvaluationInput): Promise<EngineEvaluationResult>;
  getPlayerProfile(params: {
    game: z.infer<typeof GameIdSchema>;
    playerKey: string;
    displayName: string;
  }): Promise<PlayerScoutingProfile>;
  toggleOverlay(): Promise<OverlayModeState>;
  setOverlayInteractive(interactive: boolean): Promise<OverlayModeState>;
  saveOverlayLayout(widgets: OverlayWidgetsConfig): Promise<UserSettings>;
  dispatchMockAction(action: MockAction): Promise<AppStateSnapshot>;
  onStateUpdated(listener: (snapshot: AppStateSnapshot) => void): () => void;
  onOverlayModeChanged(listener: (mode: OverlayModeState) => void): () => void;
  onEnemySwapToast(listener: (swap: EnemySwapEvent) => void): () => void;
}
