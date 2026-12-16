import {
  OverwatchRawKillFeedSchema,
  OverwatchRawRosterSlotSchema,
  type NormalizedGameEvent,
  type RawGepGameEvent,
  type RawGepInfoUpdate,
} from '../../../shared/schemas/gep.schema';
import { normalizeLookupKey, type IndexedGameMeta } from '../../engine/meta-loader';
import type { GameAdapter } from '../game-adapter.interface';
import {
  OVERWATCH_DEPLOYABLE_HERO_ID_THRESHOLD,
  OVERWATCH_GAME_ID,
  OVERWATCH_GEP_FEATURES,
  OVERWATCH_KR_GAME_ID,
  normalizeOverwatchGameState,
  normalizeOverwatchMode,
  normalizeOverwatchOutcome,
  normalizeOverwatchQueueType,
  normalizeOverwatchRole,
} from './overwatch.constants';

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}

export class OverwatchAdapter implements GameAdapter {
  readonly game = 'overwatch' as const;
  readonly supportedGepGameIds = [OVERWATCH_GAME_ID, OVERWATCH_KR_GAME_ID] as const;
  readonly requiredGepFeatures = OVERWATCH_GEP_FEATURES;
  readonly defaultTeamSize = 5 as const;

  private readonly knownPlayersByName = new Map<string, string>();

  constructor(private readonly meta: IndexedGameMeta) {}

  resetSession(): void {
    this.knownPlayersByName.clear();
  }

  parseInfoUpdate(update: RawGepInfoUpdate): NormalizedGameEvent[] {
    const timestamp = update.timestamp ?? Date.now();
    const { key } = update;

    if (key === 'game_state' && typeof update.value === 'string') {
      return [
        {
          type: 'GAME_SCENE_CHANGED',
          game: this.game,
          scene: normalizeOverwatchGameState(update.value),
          timestamp,
        },
      ];
    }

    if (key === 'battle_tag' && typeof update.value === 'string' && update.value.trim()) {
      const battleTag = update.value.trim();
      return [
        {
          type: 'LOCAL_PLAYER_IDENTIFIED',
          game: this.game,
          playerKey: battleTag,
          displayName: battleTag,
          timestamp,
        },
      ];
    }

    if (key === 'game_mode' && update.value !== undefined && update.value !== null) {
      return [
        {
          type: 'MATCH_METADATA_UPDATED',
          game: this.game,
          mode: normalizeOverwatchMode(String(update.value)),
          timestamp,
        },
      ];
    }

    if (key === 'game_type' && typeof update.value === 'string') {
      return [
        {
          type: 'MATCH_METADATA_UPDATED',
          game: this.game,
          gameType: update.value.trim() || null,
          timestamp,
        },
      ];
    }

    if (key === 'game_queue_type' && typeof update.value === 'string') {
      return [
        {
          type: 'MATCH_METADATA_UPDATED',
          game: this.game,
          queueType: normalizeOverwatchQueueType(update.value),
          timestamp,
        },
      ];
    }

    if ((key === 'match_id' || key === 'pseudo_match_id') && typeof update.value === 'string') {
      return [
        {
          type: 'MATCH_METADATA_UPDATED',
          game: this.game,
          matchId: update.value.trim() || null,
          timestamp,
        },
      ];
    }

    if (key === 'map' && update.value !== undefined && update.value !== null) {
      const rawMap = String(update.value).trim();
      const mapMeta = this.resolveMap(rawMap);
      return [
        {
          type: 'MAP_UPDATED',
          game: this.game,
          mapId: mapMeta?.id ?? null,
          rawMapName: rawMap,
          timestamp,
        },
      ];
    }

    if (key === 'match_outcome' && typeof update.value === 'string') {
      return [
        {
          type: 'MATCH_OUTCOME_RECEIVED',
          game: this.game,
          outcome: normalizeOverwatchOutcome(update.value),
          timestamp,
        },
      ];
    }

    if (key === 'eliminations') {
      const kills = Number(update.value);
      return Number.isFinite(kills) && kills >= 0
        ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, kills: Math.trunc(kills), timestamp }]
        : [];
    }

    if (key === 'deaths') {
      const deaths = Number(update.value);
      return Number.isFinite(deaths) && deaths >= 0
        ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, deaths: Math.trunc(deaths), timestamp }]
        : [];
    }

    if (key === 'assists' || key === 'assist') {
      const assists = Number(update.value);
      return Number.isFinite(assists) && assists >= 0
        ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, assists: Math.trunc(assists), timestamp }]
        : [];
    }

    if (key.startsWith('roster_')) {
      const parsed = parseMaybeJson(update.value);
      const slotResult = OverwatchRawRosterSlotSchema.safeParse(parsed);
      if (!slotResult.success) return [];

      const slot = slotResult.data;
      const displayName = slot.player_name.trim() || slot.battlenet_tag.trim() || key;
      const playerKey = slot.battlenet_tag.trim() || displayName;
      this.knownPlayersByName.set(displayName.toLowerCase(), playerKey);

      const hero = this.resolveHero(slot.hero_id, slot.hero_name);
      const role = hero?.role ?? normalizeOverwatchRole(slot.hero_role);

      return [
        {
          type: 'ROSTER_SLOT_UPDATED',
          game: this.game,
          player: {
            playerKey,
            displayName,
            isNameHidden: false,
            teamSide: slot.is_teammate ? 'ally' : 'enemy',
            isLocal: slot.is_local,
            heroId: hero?.id ?? null,
            heroRole: role,
            kills: slot.kills,
            deaths: slot.deaths,
            assists: slot.assists,
            isDisconnected: false,
          },
          timestamp,
        },
      ];
    }

    return [];
  }

  parseGameEvent(event: RawGepGameEvent): NormalizedGameEvent[] {
    const timestamp = event.timestamp ?? Date.now();

    switch (event.name) {
      case 'match_start':
        return [{ type: 'MATCH_STARTED', game: this.game, timestamp }];
      case 'match_end':
        return [{ type: 'MATCH_ENDED', game: this.game, timestamp }];
      case 'round_start':
        return [{ type: 'ROUND_CHANGED', game: this.game, phase: 'start', timestamp }];
      case 'round_end':
        return [{ type: 'ROUND_CHANGED', game: this.game, phase: 'end', timestamp }];
      case 'elimination': {
        const kills = Number(event.data);
        return Number.isFinite(kills) && kills >= 0
          ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, kills: Math.trunc(kills), timestamp }]
          : [];
      }
      case 'death': {
        const deaths = Number(event.data);
        return Number.isFinite(deaths) && deaths >= 0
          ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, deaths: Math.trunc(deaths), timestamp }]
          : [];
      }
      case 'assist': {
        const assists = Number(event.data);
        return Number.isFinite(assists) && assists >= 0
          ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, assists: Math.trunc(assists), timestamp }]
          : [];
      }
      case 'game_exit':
        return [{ type: 'GAME_CLOSED', game: this.game, timestamp }];
      case 'kill_feed': {
        const parsed = parseMaybeJson(event.data);
        const kfResult = OverwatchRawKillFeedSchema.safeParse(parsed);
        if (!kfResult.success) return [];

        const kf = kfResult.data;
        const events: NormalizedGameEvent[] = [];

        // Enriquecimento seguro: usa somente abates já visíveis no kill feed oficial,
        // descartando construções/ultimates (hero_id >= 4000).
        const attackerHero = this.resolveHero(
          kf.attacker_hero_id ?? undefined,
          kf.attacker_hero_name ?? undefined,
        );
        if (kf.attacker && attackerHero) {
          const playerKey =
            this.knownPlayersByName.get(kf.attacker.toLowerCase()) ?? kf.attacker;
          events.push({
            type: 'ROSTER_SLOT_UPDATED',
            game: this.game,
            player: {
              playerKey,
              displayName: kf.attacker,
              isNameHidden: false,
              teamSide: kf.is_attacker_teammate ? 'ally' : 'enemy',
              isLocal: false,
              heroId: attackerHero.id,
              heroRole: attackerHero.role,
              kills: 0,
              deaths: 0,
              assists: 0,
              isDisconnected: false,
            },
            timestamp,
          });
        }

        const victimHero = this.resolveHero(
          kf.victim_hero_id ?? undefined,
          kf.victim_hero_name ?? undefined,
        );
        if (kf.victim && victimHero) {
          const playerKey = this.knownPlayersByName.get(kf.victim.toLowerCase()) ?? kf.victim;
          events.push({
            type: 'ROSTER_SLOT_UPDATED',
            game: this.game,
            player: {
              playerKey,
              displayName: kf.victim,
              isNameHidden: false,
              teamSide: kf.is_victim_teammate ? 'ally' : 'enemy',
              isLocal: false,
              heroId: victimHero.id,
              heroRole: victimHero.role,
              kills: 0,
              deaths: 0,
              assists: 0,
              isDisconnected: false,
            },
            timestamp,
          });
        }

        return events;
      }
      default:
        return [];
    }
  }

  private resolveHero(heroId?: number, heroName?: string) {
    if (typeof heroId === 'number' && heroId >= OVERWATCH_DEPLOYABLE_HERO_ID_THRESHOLD) {
      return null;
    }
    if (typeof heroId === 'number' && heroId > 0) {
      const byGepId = this.meta.heroByGepId.get(String(heroId));
      if (byGepId) return byGepId;
    }
    if (heroName) {
      return this.meta.heroByNormalizedName.get(normalizeLookupKey(heroName)) ?? null;
    }
    return null;
  }

  private resolveMap(rawMap: string) {
    const cleaned = rawMap.replace(/^0+/, '');
    return (
      this.meta.mapByGepId.get(cleaned) ??
      this.meta.mapById.get(rawMap) ??
      this.meta.mapByNormalizedName.get(normalizeLookupKey(rawMap)) ??
      null
    );
  }
}
