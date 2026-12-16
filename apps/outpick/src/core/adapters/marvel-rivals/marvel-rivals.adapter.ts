import { z } from 'zod';
import {
  MarvelRivalsRawBanSchema,
  MarvelRivalsRawKillFeedSchema,
  MarvelRivalsRawRosterSlotSchema,
  type NormalizedGameEvent,
  type RawGepGameEvent,
  type RawGepInfoUpdate,
} from '../../../shared/schemas/gep.schema';
import { normalizeLookupKey, type IndexedGameMeta } from '../../engine/meta-loader';
import type { GameAdapter } from '../game-adapter.interface';
import {
  MARVEL_RIVALS_GAME_ID,
  MARVEL_RIVALS_GEP_FEATURES,
  normalizeMarvelRivalsMode,
  normalizeMarvelRivalsOutcome,
} from './marvel-rivals.constants';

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

export class MarvelRivalsAdapter implements GameAdapter {
  readonly game = 'marvel-rivals' as const;
  readonly supportedGepGameIds = [MARVEL_RIVALS_GAME_ID] as const;
  readonly requiredGepFeatures = MARVEL_RIVALS_GEP_FEATURES;
  readonly defaultTeamSize = 6 as const;

  private localPlayerId: string | null = null;
  private localPlayerName: string | null = null;

  constructor(private readonly meta: IndexedGameMeta) {}

  resetSession(): void {
    this.localPlayerId = null;
    this.localPlayerName = null;
  }

  parseInfoUpdate(update: RawGepInfoUpdate): NormalizedGameEvent[] {
    const timestamp = update.timestamp ?? Date.now();
    const { key } = update;

    // 1. Cena do jogo (Lobby / Ingame)
    if (key === 'scene' && typeof update.value === 'string') {
      const normalized = update.value.trim().toLowerCase();
      return [
        {
          type: 'GAME_SCENE_CHANGED',
          game: this.game,
          scene: normalized === 'ingame' ? 'in_match' : 'lobby',
          timestamp,
        },
      ];
    }

    // 2. Identidade do jogador local
    if (key === 'player_id' && update.value !== undefined && update.value !== null) {
      this.localPlayerId = String(update.value);
      if (this.localPlayerName) {
        return [
          {
            type: 'LOCAL_PLAYER_IDENTIFIED',
            game: this.game,
            playerKey: this.localPlayerId,
            displayName: this.localPlayerName,
            timestamp,
          },
        ];
      }
      return [];
    }

    if (key === 'player_name' && typeof update.value === 'string' && update.value.trim()) {
      this.localPlayerName = update.value.trim();
      return [
        {
          type: 'LOCAL_PLAYER_IDENTIFIED',
          game: this.game,
          playerKey: this.localPlayerId ?? this.localPlayerName,
          displayName: this.localPlayerName,
          timestamp,
        },
      ];
    }

    // 3. Metadados da partida
    if (key === 'match_id' && typeof update.value === 'string') {
      return [
        {
          type: 'MATCH_METADATA_UPDATED',
          game: this.game,
          matchId: update.value.trim() || null,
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

    if (key === 'game_mode' && typeof update.value === 'string') {
      return [
        {
          type: 'MATCH_METADATA_UPDATED',
          game: this.game,
          mode: normalizeMarvelRivalsMode(update.value),
          timestamp,
        },
      ];
    }

    // 4. Mapa
    if (key === 'map' && typeof update.value === 'string') {
      const rawMap = update.value.trim();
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

    // 5. Tela de seleção de herói e foco local
    if (key === 'character_selection_screen') {
      const isOpen = String(update.value).toLowerCase() === 'true';
      return [
        {
          type: 'GAME_SCENE_CHANGED',
          game: this.game,
          scene: isOpen ? 'hero_select' : 'in_match',
          timestamp,
        },
      ];
    }

    if (key === 'hovered_character' || key === 'selected_character') {
      const parsed = parseMaybeJson(update.value);
      const item = Array.isArray(parsed) ? parsed[0] : parsed;
      const schema = z
        .object({
          character_id: z.coerce.string().optional(),
          character_name: z.string().optional(),
        })
        .safeParse(item);

      if (!schema.success) return [];
      const hero = this.resolveHero(schema.data.character_id, schema.data.character_name);
      return [
        {
          type: 'LOCAL_HERO_FOCUS_UPDATED',
          game: this.game,
          heroId: hero?.id ?? null,
          role: hero?.role ?? null,
          timestamp,
        },
      ];
    }

    // 6. Bans no Competitivo
    if (key === 'banned_characters') {
      const parsed = parseMaybeJson(update.value);
      const bansResult = z.array(MarvelRivalsRawBanSchema).safeParse(parsed);
      if (!bansResult.success) return [];

      const bannedHeroIds = bansResult.data
        .map((ban) => this.resolveHero(ban.character_id, ban.character_name)?.id ?? null)
        .filter((id): id is string => id !== null);

      return [
        {
          type: 'BANS_UPDATED',
          game: this.game,
          bannedHeroIds: Array.from(new Set(bannedHeroIds)),
          timestamp,
        },
      ];
    }

    // 7. Resultado da partida
    if (key === 'match_outcome' && typeof update.value === 'string') {
      return [
        {
          type: 'MATCH_OUTCOME_RECEIVED',
          game: this.game,
          outcome: normalizeMarvelRivalsOutcome(update.value),
          timestamp,
        },
      ];
    }

    // 8. Slots de roster_0 .. roster_11 (rastreamento por uid; ult_charge descartado pelo Zod)
    if (key.startsWith('roster_')) {
      const parsed = parseMaybeJson(update.value);
      const slotResult = MarvelRivalsRawRosterSlotSchema.safeParse(parsed);
      if (!slotResult.success) return [];

      const slot = slotResult.data;
      const hero = this.resolveHero(slot.character_id, slot.character_name);
      const trimmedName = slot.name.trim();
      const isNameHidden = trimmedName === '' || /^\*+$/.test(trimmedName);

      return [
        {
          type: 'ROSTER_SLOT_UPDATED',
          game: this.game,
          player: {
            playerKey: slot.uid,
            displayName: isNameHidden ? 'Jogador Oculto' : trimmedName,
            isNameHidden,
            teamSide: slot.is_teammate ? 'ally' : 'enemy',
            isLocal: slot.is_local,
            heroId: hero?.id ?? null,
            heroRole: hero?.role ?? null,
            kills: slot.kills,
            deaths: slot.deaths,
            assists: slot.assists,
            isDisconnected: slot.is_disconnected,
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
      case 'kill': {
        const count = Number(event.data);
        return Number.isFinite(count) && count >= 0
          ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, kills: Math.trunc(count), timestamp }]
          : [];
      }
      case 'death': {
        const count = Number(event.data);
        return Number.isFinite(count) && count >= 0
          ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, deaths: Math.trunc(count), timestamp }]
          : [];
      }
      case 'assist': {
        const count = Number(event.data);
        return Number.isFinite(count) && count >= 0
          ? [{ type: 'LOCAL_KDA_UPDATED', game: this.game, assists: Math.trunc(count), timestamp }]
          : [];
      }
      case 'kill_feed': {
        // Valida com Zod para garantir integridade; roster_xx continua sendo a fonte primária por uid.
        const parsed = parseMaybeJson(event.data);
        MarvelRivalsRawKillFeedSchema.safeParse(parsed);
        return [];
      }
      default:
        return [];
    }
  }

  private resolveHero(gepId?: string, gepName?: string) {
    if (gepId) {
      const byId = this.meta.heroByGepId.get(gepId.trim()) ?? this.meta.heroById.get(gepId.trim());
      if (byId) return byId;
    }
    if (gepName) {
      return this.meta.heroByNormalizedName.get(normalizeLookupKey(gepName)) ?? null;
    }
    return null;
  }

  private resolveMap(rawMap: string) {
    if (!rawMap || rawMap.toUpperCase() === 'UNKNOWN') return null;
    return (
      this.meta.mapById.get(rawMap) ??
      this.meta.mapByGepId.get(rawMap) ??
      this.meta.mapByNormalizedName.get(normalizeLookupKey(rawMap)) ??
      null
    );
  }
}
