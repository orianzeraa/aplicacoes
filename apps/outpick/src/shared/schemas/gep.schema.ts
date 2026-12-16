import { z } from 'zod';
import {
  GameIdSchema,
  HeroRoleSchema,
  MatchOutcomeSchema,
  QueueTypeSchema,
} from './common.schema';

/**
 * Payload bruto de roster_xx no Marvel Rivals (Game ID 24890).
 * CONFORMIDADE ToS: `ult_charge` é omitido intencionalmente (strip padrão do Zod)
 * para garantir que nunca seja processado, armazenado ou exibido.
 */
export const MarvelRivalsRawRosterSlotSchema = z.object({
  uid: z.coerce.string().min(1),
  name: z.string().default('*****'),
  character_id: z.coerce.string().default(''),
  character_name: z.string().default(''),
  team: z.coerce.number().int(),
  is_teammate: z.boolean(),
  is_local: z.boolean().default(false),
  kills: z.coerce.number().int().nonnegative().default(0),
  deaths: z.coerce.number().int().nonnegative().default(0),
  assists: z.coerce.number().int().nonnegative().default(0),
  is_alive: z.boolean().default(true),
  is_disconnected: z.boolean().default(false),
  elo_score: z.coerce.number().optional(),
});
export type MarvelRivalsRawRosterSlot = z.infer<typeof MarvelRivalsRawRosterSlotSchema>;

export const MarvelRivalsRawBanSchema = z.object({
  character_id: z.coerce.string().default(''),
  character_name: z.string().default(''),
  is_teammate: z.boolean().default(false),
});

export const MarvelRivalsRawKillFeedSchema = z.object({
  attacker: z.string().default(''),
  attacker_character_id: z.coerce.string().default(''),
  attacker_character_name: z.string().default(''),
  attacker_is_teammate: z.boolean().default(false),
  victim: z.string().default(''),
  victim_character_id: z.coerce.string().default(''),
  victim_character_name: z.string().default(''),
  victim_is_teammate: z.boolean().default(false),
});

export const MarvelRivalsRawPlayerStatsSchema = z.object({
  damage_dealt: z.coerce.number().nonnegative().default(0),
  damage_block: z.coerce.number().nonnegative().default(0),
  accuracy: z.coerce.number().nonnegative().default(0),
  total_heal: z.coerce.number().nonnegative().default(0),
});

/** Payload bruto de roster_XX no Overwatch (Game ID 10844) */
export const OverwatchRawRosterSlotSchema = z.object({
  player_name: z.string().default(''),
  battlenet_tag: z.string().default(''),
  is_local: z.boolean().default(false),
  is_teammate: z.boolean(),
  hero_name: z.string().default(''),
  hero_role: z.string().default(''),
  hero_id: z.coerce.number().int().nonnegative().default(0),
  team: z.coerce.number().int().default(0),
  kills: z.coerce.number().int().nonnegative().default(0),
  deaths: z.coerce.number().int().nonnegative().default(0),
  assists: z.coerce.number().int().nonnegative().default(0),
});
export type OverwatchRawRosterSlot = z.infer<typeof OverwatchRawRosterSlotSchema>;

export const OverwatchRawKillFeedSchema = z.object({
  attacker: z.string().default(''),
  victim: z.string().default(''),
  is_attacker_teammate: z.boolean().default(false),
  is_victim_teammate: z.boolean().default(false),
  attacker_hero_id: z.coerce.number().int().nullable().optional(),
  victim_hero_id: z.coerce.number().int().nullable().optional(),
  attacker_hero_name: z.string().nullable().optional(),
  victim_hero_name: z.string().nullable().optional(),
});

/** Pacote bruto genérico vindo do Overwolf GEP ou MockGepProvider */
export const RawGepInfoUpdateSchema = z.object({
  gameId: z.number().int().positive(),
  feature: z.string(),
  category: z.string(),
  key: z.string(),
  value: z.unknown(),
  timestamp: z.number().int().optional(),
});
export type RawGepInfoUpdate = z.infer<typeof RawGepInfoUpdateSchema>;

export const RawGepGameEventSchema = z.object({
  gameId: z.number().int().positive(),
  name: z.string(),
  data: z.unknown().optional(),
  timestamp: z.number().int().optional(),
});
export type RawGepGameEvent = z.infer<typeof RawGepGameEventSchema>;

/** Jogador normalizado agnóstico de jogo */
export const NormalizedPlayerSchema = z.object({
  playerKey: z.string().min(1),
  displayName: z.string(),
  isNameHidden: z.boolean().default(false),
  teamSide: z.enum(['ally', 'enemy']),
  isLocal: z.boolean(),
  heroId: z.string().nullable(),
  heroRole: HeroRoleSchema.nullable(),
  kills: z.number().int().nonnegative(),
  deaths: z.number().int().nonnegative(),
  assists: z.number().int().nonnegative(),
  isDisconnected: z.boolean().default(false),
});
export type NormalizedPlayer = z.infer<typeof NormalizedPlayerSchema>;

export const MatchSceneSchema = z.enum(['offline', 'lobby', 'hero_select', 'in_match', 'post_match']);
export type MatchScene = z.infer<typeof MatchSceneSchema>;

export const LiveMatchStateSchema = z.object({
  game: GameIdSchema.nullable(),
  isGameRunning: z.boolean(),
  isSimulated: z.boolean().default(false),
  scene: MatchSceneSchema,
  matchId: z.string().nullable(),
  gameType: z.string().nullable(),
  queueType: QueueTypeSchema.default('unknown'),
  teamSize: z.union([z.literal(5), z.literal(6)]).default(6),
  mapId: z.string().nullable(),
  mode: z.string().nullable(),
  allies: z.array(NormalizedPlayerSchema),
  enemies: z.array(NormalizedPlayerSchema),
  bannedHeroIds: z.array(z.string()),
  localPlayerName: z.string().nullable(),
  localHeroId: z.string().nullable(),
  localRoleFilter: HeroRoleSchema.nullable(),
  localKda: z.object({
    kills: z.number().int().nonnegative(),
    deaths: z.number().int().nonnegative(),
    assists: z.number().int().nonnegative(),
  }),
  outcome: MatchOutcomeSchema,
  startedAt: z.number().nullable(),
  updatedAt: z.number(),
});
export type LiveMatchState = z.infer<typeof LiveMatchStateSchema>;

/** Eventos normalizados publicados no GameEventBus */
export const NormalizedGameEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('GAME_LAUNCHED'),
    game: GameIdSchema,
    isSimulated: z.boolean().default(false),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('GAME_CLOSED'),
    game: GameIdSchema,
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('GAME_SCENE_CHANGED'),
    game: GameIdSchema,
    scene: MatchSceneSchema,
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('LOCAL_PLAYER_IDENTIFIED'),
    game: GameIdSchema,
    playerKey: z.string().min(1),
    displayName: z.string().min(1),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('MATCH_METADATA_UPDATED'),
    game: GameIdSchema,
    matchId: z.string().nullable().optional(),
    gameType: z.string().nullable().optional(),
    mode: z.string().nullable().optional(),
    queueType: QueueTypeSchema.optional(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('MAP_UPDATED'),
    game: GameIdSchema,
    mapId: z.string().nullable(),
    rawMapName: z.string(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('ROSTER_SLOT_UPDATED'),
    game: GameIdSchema,
    player: NormalizedPlayerSchema,
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('BANS_UPDATED'),
    game: GameIdSchema,
    bannedHeroIds: z.array(z.string()),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('LOCAL_HERO_FOCUS_UPDATED'),
    game: GameIdSchema,
    heroId: z.string().nullable(),
    role: HeroRoleSchema.nullable(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('LOCAL_KDA_UPDATED'),
    game: GameIdSchema,
    kills: z.number().int().nonnegative().optional(),
    deaths: z.number().int().nonnegative().optional(),
    assists: z.number().int().nonnegative().optional(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('MATCH_STARTED'),
    game: GameIdSchema,
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('ROUND_CHANGED'),
    game: GameIdSchema,
    phase: z.enum(['start', 'end']),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('MATCH_OUTCOME_RECEIVED'),
    game: GameIdSchema,
    outcome: MatchOutcomeSchema,
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal('MATCH_ENDED'),
    game: GameIdSchema,
    timestamp: z.number(),
  }),
]);
export type NormalizedGameEvent = z.infer<typeof NormalizedGameEventSchema>;
