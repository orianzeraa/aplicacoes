import { EventEmitter } from 'node:events';
import type { GameId, HeroRole } from '../../shared/schemas/common.schema';
import {
  LiveMatchStateSchema,
  NormalizedGameEventSchema,
  RawGepGameEventSchema,
  RawGepInfoUpdateSchema,
  type LiveMatchState,
  type NormalizedGameEvent,
  type NormalizedPlayer,
  type RawGepGameEvent,
  type RawGepInfoUpdate,
} from '../../shared/schemas/gep.schema';
import type { GameAdapter, IGepProvider } from '../adapters/game-adapter.interface';

export function createInitialLiveMatchState(): LiveMatchState {
  return LiveMatchStateSchema.parse({
    game: null,
    isGameRunning: false,
    isSimulated: false,
    scene: 'offline',
    matchId: null,
    gameType: null,
    queueType: 'unknown',
    teamSize: 6,
    mapId: null,
    mode: null,
    allies: [],
    enemies: [],
    bannedHeroIds: [],
    localPlayerName: null,
    localHeroId: null,
    localRoleFilter: null,
    localKda: { kills: 0, deaths: 0, assists: 0 },
    outcome: 'unknown',
    startedAt: null,
    updatedAt: Date.now(),
  });
}

export interface GameEventBusListeners {
  event: (event: NormalizedGameEvent, state: LiveMatchState) => void;
  stateChanged: (state: LiveMatchState, prevState: LiveMatchState) => void;
}

/**
 * Barramento unificado de eventos de partida.
 * Consome dados brutos de qualquer IGepProvider (MockGepProvider ou OverwolfGepProvider),
 * delega o parsing ao GameAdapter do jogo ativo e mantém o LiveMatchState validado por Zod.
 */
export class GameEventBus {
  private readonly emitter = new EventEmitter();
  private readonly adapterByGepId = new Map<number, GameAdapter>();
  private readonly adapterByGame = new Map<GameId, GameAdapter>();
  private readonly rosterByKey = new Map<string, NormalizedPlayer>();
  private state: LiveMatchState = createInitialLiveMatchState();

  constructor(adapters: GameAdapter[]) {
    for (const adapter of adapters) {
      this.adapterByGame.set(adapter.game, adapter);
      for (const gepId of adapter.supportedGepGameIds) {
        this.adapterByGepId.set(gepId, adapter);
      }
    }
  }

  getState(): LiveMatchState {
    return this.state;
  }

  getAdapterForGame(game: GameId): GameAdapter | undefined {
    return this.adapterByGame.get(game);
  }

  on<K extends keyof GameEventBusListeners>(event: K, listener: GameEventBusListeners[K]): () => void {
    this.emitter.on(event, listener);
    return () => {
      this.emitter.off(event, listener);
    };
  }

  attachProvider(provider: IGepProvider): Promise<void> | void {
    return provider.start({
      onGameLaunched: (gameId, meta) => this.handleGameLaunched(gameId, meta.isSimulated),
      onGameClosed: (gameId) => this.handleGameClosed(gameId),
      onInfoUpdate: (update) => this.ingestInfoUpdate(update),
      onGameEvent: (event) => this.ingestGameEvent(event),
    });
  }

  setLocalRoleFilter(role: HeroRole | null): void {
    const prev = this.state;
    this.state = {
      ...this.state,
      localRoleFilter: role,
      updatedAt: Date.now(),
    };
    this.emitter.emit('stateChanged', this.state, prev);
  }

  setTeamSize(teamSize: 5 | 6): void {
    const prev = this.state;
    this.state = {
      ...this.state,
      teamSize,
      updatedAt: Date.now(),
    };
    this.emitter.emit('stateChanged', this.state, prev);
  }

  handleGameLaunched(gepGameId: number, isSimulated = false): void {
    const adapter = this.adapterByGepId.get(gepGameId);
    if (!adapter) return;

    adapter.resetSession();
    this.rosterByKey.clear();

    this.applyEvents([
      {
        type: 'GAME_LAUNCHED',
        game: adapter.game,
        isSimulated,
        timestamp: Date.now(),
      },
    ]);
  }

  handleGameClosed(gepGameId: number): void {
    const adapter = this.adapterByGepId.get(gepGameId);
    if (!adapter) return;

    adapter.resetSession();
    this.rosterByKey.clear();

    this.applyEvents([
      {
        type: 'GAME_CLOSED',
        game: adapter.game,
        timestamp: Date.now(),
      },
    ]);
  }

  ingestInfoUpdate(rawUpdate: RawGepInfoUpdate): void {
    const parsed = RawGepInfoUpdateSchema.safeParse(rawUpdate);
    if (!parsed.success) return;

    const adapter = this.adapterByGepId.get(parsed.data.gameId);
    if (!adapter) return;

    const events = adapter.parseInfoUpdate(parsed.data);
    if (events.length > 0) {
      this.applyEvents(events);
    }
  }

  ingestGameEvent(rawEvent: RawGepGameEvent): void {
    const parsed = RawGepGameEventSchema.safeParse(rawEvent);
    if (!parsed.success) return;

    const adapter = this.adapterByGepId.get(parsed.data.gameId);
    if (!adapter) return;

    const events = adapter.parseGameEvent(parsed.data);
    if (events.length > 0) {
      this.applyEvents(events);
    }
  }

  private applyEvents(events: NormalizedGameEvent[]): void {
    for (const rawEvent of events) {
      const checked = NormalizedGameEventSchema.safeParse(rawEvent);
      if (!checked.success) continue;

      const event = checked.data;
      const prev = this.state;
      const next = this.reduce(prev, event);
      this.state = next;

      this.emitter.emit('event', event, next);
      this.emitter.emit('stateChanged', next, prev);
    }
  }

  private reduce(prev: LiveMatchState, event: NormalizedGameEvent): LiveMatchState {
    const adapter = this.adapterByGame.get(event.game);

    switch (event.type) {
      case 'GAME_LAUNCHED':
        return {
          ...createInitialLiveMatchState(),
          game: event.game,
          isGameRunning: true,
          isSimulated: event.isSimulated,
          scene: 'lobby',
          teamSize: adapter?.defaultTeamSize ?? 6,
          updatedAt: event.timestamp,
        };

      case 'GAME_CLOSED':
        return {
          ...createInitialLiveMatchState(),
          updatedAt: event.timestamp,
        };

      case 'GAME_SCENE_CHANGED':
        return {
          ...prev,
          game: event.game,
          isGameRunning: true,
          scene: event.scene,
          updatedAt: event.timestamp,
        };

      case 'LOCAL_PLAYER_IDENTIFIED':
        return {
          ...prev,
          localPlayerName: event.displayName,
          updatedAt: event.timestamp,
        };

      case 'MATCH_METADATA_UPDATED':
        return {
          ...prev,
          matchId: event.matchId !== undefined ? event.matchId : prev.matchId,
          gameType: event.gameType !== undefined ? event.gameType : prev.gameType,
          mode: event.mode !== undefined ? event.mode : prev.mode,
          queueType: event.queueType !== undefined ? event.queueType : prev.queueType,
          updatedAt: event.timestamp,
        };

      case 'MAP_UPDATED':
        return {
          ...prev,
          mapId: event.mapId,
          updatedAt: event.timestamp,
        };

      case 'BANS_UPDATED':
        return {
          ...prev,
          bannedHeroIds: event.bannedHeroIds,
          updatedAt: event.timestamp,
        };

      case 'LOCAL_HERO_FOCUS_UPDATED':
        return {
          ...prev,
          localHeroId: event.heroId ?? prev.localHeroId,
          localRoleFilter: event.role ?? prev.localRoleFilter,
          updatedAt: event.timestamp,
        };

      case 'LOCAL_KDA_UPDATED':
        return {
          ...prev,
          localKda: {
            kills: event.kills ?? prev.localKda.kills,
            deaths: event.deaths ?? prev.localKda.deaths,
            assists: event.assists ?? prev.localKda.assists,
          },
          updatedAt: event.timestamp,
        };

      case 'ROSTER_SLOT_UPDATED': {
        const existing = this.rosterByKey.get(event.player.playerKey);
        const merged: NormalizedPlayer = existing
          ? {
              ...existing,
              ...event.player,
              heroId: event.player.heroId ?? existing.heroId,
              heroRole: event.player.heroRole ?? existing.heroRole,
              kills: Math.max(existing.kills, event.player.kills),
              deaths: Math.max(existing.deaths, event.player.deaths),
              assists: Math.max(existing.assists, event.player.assists),
              isLocal: existing.isLocal || event.player.isLocal,
            }
          : event.player;

        this.rosterByKey.set(merged.playerKey, merged);

        const allPlayers = Array.from(this.rosterByKey.values());
        const allies = allPlayers.filter((p) => p.teamSide === 'ally');
        const enemies = allPlayers.filter((p) => p.teamSide === 'enemy');
        const localPlayer = allies.find((p) => p.isLocal);

        const inferredTeamSize: 5 | 6 =
          event.game === 'marvel-rivals'
            ? 6
            : allies.length > 5 || enemies.length > 5
              ? 6
              : prev.teamSize;

        return {
          ...prev,
          teamSize: inferredTeamSize,
          allies,
          enemies,
          localHeroId: localPlayer?.heroId ?? prev.localHeroId,
          localRoleFilter:
            prev.localRoleFilter ?? localPlayer?.heroRole ?? null,
          localKda: localPlayer
            ? {
                kills: Math.max(prev.localKda.kills, localPlayer.kills),
                deaths: Math.max(prev.localKda.deaths, localPlayer.deaths),
                assists: Math.max(prev.localKda.assists, localPlayer.assists),
              }
            : prev.localKda,
          updatedAt: event.timestamp,
        };
      }

      case 'MATCH_STARTED':
        this.rosterByKey.clear();
        return {
          ...prev,
          scene: 'in_match',
          allies: [],
          enemies: [],
          outcome: 'unknown',
          localKda: { kills: 0, deaths: 0, assists: 0 },
          startedAt: event.timestamp,
          updatedAt: event.timestamp,
        };

      case 'ROUND_CHANGED':
        return {
          ...prev,
          updatedAt: event.timestamp,
        };

      case 'MATCH_OUTCOME_RECEIVED':
        return {
          ...prev,
          outcome: event.outcome,
          updatedAt: event.timestamp,
        };

      case 'MATCH_ENDED':
        return {
          ...prev,
          scene: 'post_match',
          updatedAt: event.timestamp,
        };
    }
  }
}
