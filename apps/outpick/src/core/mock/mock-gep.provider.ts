import type { GameId, MatchOutcome } from '../../shared/schemas/common.schema';
import type { GepProviderListeners, IGepProvider } from '../adapters/game-adapter.interface';
import { MARVEL_RIVALS_GAME_ID } from '../adapters/marvel-rivals/marvel-rivals.constants';
import { OVERWATCH_GAME_ID } from '../adapters/overwatch/overwatch.constants';
import type { MetaLoader } from '../engine/meta-loader';
import { MOCK_SCENARIOS, type MockPlayerPreset } from './mock-scenarios';

interface SimulatedPlayerState {
  slotIndex: number;
  playerKey: string;
  displayName: string;
  heroId: string;
  teamSide: 'ally' | 'enemy';
  isLocal: boolean;
}

/**
 * Simulador completo de Overwolf GEP.
 * Emite exatamente os mesmos formatos de Info Updates e Game Events brutos do GEP real,
 * atravessando MarvelRivalsAdapter / OverwatchAdapter -> GameEventBus sem atalhos.
 */
export class MockGepProvider implements IGepProvider {
  readonly mode = 'mock' as const;

  private listeners: GepProviderListeners | null = null;
  private activeGame: GameId | null = null;
  private activeGepGameId: number | null = null;
  private readonly players = new Map<string, SimulatedPlayerState>();
  private kda = { kills: 0, deaths: 0, assists: 0 };

  constructor(private readonly metaLoader: MetaLoader) {}

  start(listeners: GepProviderListeners): void {
    this.listeners = listeners;
  }

  stop(): void {
    if (this.activeGepGameId !== null) {
      this.closeGame();
    }
    this.listeners = null;
  }

  launchGame(game: GameId): void {
    if (!this.listeners) return;
    if (this.activeGepGameId !== null) {
      this.closeGame();
    }

    const gepGameId = game === 'marvel-rivals' ? MARVEL_RIVALS_GAME_ID : OVERWATCH_GAME_ID;
    this.activeGame = game;
    this.activeGepGameId = gepGameId;
    this.players.clear();
    this.kda = { kills: 0, deaths: 0, assists: 0 };

    this.listeners.onGameLaunched(gepGameId, { isSimulated: true });
    this.listeners.onInfoUpdate({
      gameId: gepGameId,
      feature: 'game_info',
      category: 'game_info',
      key: game === 'marvel-rivals' ? 'player_name' : 'battle_tag',
      value: game === 'marvel-rivals' ? 'Voce' : 'Voce#1337',
    });
  }

  closeGame(): void {
    if (!this.listeners || this.activeGepGameId === null) return;
    const closingId = this.activeGepGameId;
    this.activeGame = null;
    this.activeGepGameId = null;
    this.players.clear();
    this.kda = { kills: 0, deaths: 0, assists: 0 };
    this.listeners.onGameClosed(closingId);
  }

  setMap(mapId: string, options?: { mode?: string; gameType?: string }): void {
    if (!this.listeners || !this.activeGame || this.activeGepGameId === null) return;

    const meta = this.metaLoader.loadGameMeta(this.activeGame);
    const map = meta.mapById.get(mapId);
    const rawMapValue =
      this.activeGame === 'overwatch'
        ? (map?.gepIds[0] ?? mapId)
        : (map?.name ?? mapId);

    this.listeners.onInfoUpdate({
      gameId: this.activeGepGameId,
      feature: 'match_info',
      category: 'match_info',
      key: 'match_id',
      value: `sim_${this.activeGame}_${Date.now()}`,
    });

    this.listeners.onInfoUpdate({
      gameId: this.activeGepGameId,
      feature: 'match_info',
      category: 'match_info',
      key: 'map',
      value: rawMapValue,
    });

    if (options?.mode || map?.mode) {
      this.listeners.onInfoUpdate({
        gameId: this.activeGepGameId,
        feature: this.activeGame === 'overwatch' ? 'game_info' : 'match_info',
        category: this.activeGame === 'overwatch' ? 'game_info' : 'match_info',
        key: 'game_mode',
        value: options?.mode ?? map?.mode ?? 'unknown',
      });
    }

    if (options?.gameType) {
      this.listeners.onInfoUpdate({
        gameId: this.activeGepGameId,
        feature: this.activeGame === 'overwatch' ? 'game_info' : 'match_info',
        category: 'match_info',
        key: 'game_type',
        value: options.gameType,
      });
    }
  }

  startMatch(): void {
    if (!this.listeners || this.activeGepGameId === null) return;
    this.kda = { kills: 0, deaths: 0, assists: 0 };
    this.listeners.onGameEvent({
      gameId: this.activeGepGameId,
      name: 'match_start',
      data: '',
    });
  }

  setRoster(allies: MockPlayerPreset[], enemies: MockPlayerPreset[]): void {
    if (!this.listeners || !this.activeGame || this.activeGepGameId === null) return;

    this.players.clear();
    let slotIndex = 0;

    for (const ally of allies) {
      const player: SimulatedPlayerState = {
        slotIndex,
        playerKey: ally.playerKey,
        displayName: ally.displayName,
        heroId: ally.heroId,
        teamSide: 'ally',
        isLocal: Boolean(ally.isLocal),
      };
      this.players.set(player.playerKey, player);
      this.emitRosterSlot(player);
      slotIndex += 1;
    }

    for (const enemy of enemies) {
      const player: SimulatedPlayerState = {
        slotIndex,
        playerKey: enemy.playerKey,
        displayName: enemy.displayName,
        heroId: enemy.heroId,
        teamSide: 'enemy',
        isLocal: false,
      };
      this.players.set(player.playerKey, player);
      this.emitRosterSlot(player);
      slotIndex += 1;
    }
  }

  swapHero(teamSide: 'ally' | 'enemy', playerKey: string, toHeroId: string): void {
    if (!this.listeners || !this.activeGame || this.activeGepGameId === null) return;

    const existing = this.players.get(playerKey);
    if (!existing || existing.teamSide !== teamSide) return;

    existing.heroId = toHeroId;
    this.emitRosterSlot(existing);
  }

  setBans(bannedHeroIds: string[]): void {
    if (!this.listeners || this.activeGame !== 'marvel-rivals' || this.activeGepGameId === null) {
      return;
    }

    const meta = this.metaLoader.loadGameMeta('marvel-rivals');
    const payload = bannedHeroIds.map((heroId, idx) => {
      const hero = meta.heroById.get(heroId);
      return {
        character_id: hero?.gepIds[0] ?? heroId,
        character_name: hero?.gepNames[0] ?? hero?.name.toUpperCase() ?? heroId.toUpperCase(),
        is_teammate: idx % 2 === 0,
      };
    });

    this.listeners.onInfoUpdate({
      gameId: this.activeGepGameId,
      feature: 'match_info',
      category: 'match_info',
      key: 'banned_characters',
      value: JSON.stringify(payload),
    });
  }

  recordKda(deltas: { killsDelta?: number; deathsDelta?: number; assistsDelta?: number }): void {
    if (!this.listeners || !this.activeGame || this.activeGepGameId === null) return;

    if (deltas.killsDelta && deltas.killsDelta > 0) {
      this.kda.kills += deltas.killsDelta;
      this.listeners.onGameEvent({
        gameId: this.activeGepGameId,
        name: this.activeGame === 'overwatch' ? 'elimination' : 'kill',
        data: this.kda.kills,
      });
    }
    if (deltas.deathsDelta && deltas.deathsDelta > 0) {
      this.kda.deaths += deltas.deathsDelta;
      this.listeners.onGameEvent({
        gameId: this.activeGepGameId,
        name: 'death',
        data: this.kda.deaths,
      });
    }
    if (deltas.assistsDelta && deltas.assistsDelta > 0) {
      this.kda.assists += deltas.assistsDelta;
      this.listeners.onGameEvent({
        gameId: this.activeGepGameId,
        name: 'assist',
        data: this.kda.assists,
      });
    }
  }

  endMatch(outcome: MatchOutcome): void {
    if (!this.listeners || !this.activeGame || this.activeGepGameId === null) return;

    this.listeners.onInfoUpdate({
      gameId: this.activeGepGameId,
      feature: 'match_info',
      category: 'match_info',
      key: 'match_outcome',
      value: outcome,
    });
    this.listeners.onGameEvent({
      gameId: this.activeGepGameId,
      name: 'match_end',
      data: '',
    });
  }

  loadScenario(scenarioId: string): boolean {
    const scenario = MOCK_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) return false;

    this.launchGame(scenario.game);
    this.startMatch();
    this.setMap(scenario.mapId, { mode: scenario.mode, gameType: scenario.gameType });
    if (scenario.bannedHeroIds.length > 0) {
      this.setBans(scenario.bannedHeroIds);
    }
    this.setRoster(scenario.allies, scenario.enemies);
    return true;
  }

  private emitRosterSlot(player: SimulatedPlayerState): void {
    if (!this.listeners || !this.activeGame || this.activeGepGameId === null) return;

    const meta = this.metaLoader.loadGameMeta(this.activeGame);
    const hero = meta.heroById.get(player.heroId);

    if (this.activeGame === 'marvel-rivals') {
      const rawPayload = {
        uid: player.playerKey,
        name: player.displayName,
        character_id: hero?.gepIds[0] ?? player.heroId,
        character_name: hero?.gepNames[0] ?? hero?.name.toUpperCase() ?? player.heroId.toUpperCase(),
        team: player.teamSide === 'ally' ? 0 : 1,
        is_teammate: player.teamSide === 'ally',
        is_local: player.isLocal,
        kills: player.isLocal ? this.kda.kills : 0,
        deaths: player.isLocal ? this.kda.deaths : 0,
        assists: player.isLocal ? this.kda.assists : 0,
        is_alive: true,
        is_disconnected: false,
      };

      this.listeners.onInfoUpdate({
        gameId: this.activeGepGameId,
        feature: 'match_info',
        category: 'match_info',
        key: `roster_${player.slotIndex}`,
        value: JSON.stringify(rawPayload),
      });
    } else {
      const rawPayload = {
        player_name: player.displayName,
        battlenet_tag: player.playerKey,
        is_local: player.isLocal,
        is_teammate: player.teamSide === 'ally',
        hero_name: hero?.gepNames[0] ?? hero?.name.toUpperCase() ?? player.heroId.toUpperCase(),
        hero_role: (hero?.role ?? 'damage').toUpperCase(),
        hero_id: Number(hero?.gepIds[0] ?? 0),
        team: player.teamSide === 'ally' ? 0 : 1,
        kills: player.isLocal ? this.kda.kills : 0,
        deaths: player.isLocal ? this.kda.deaths : 0,
        assists: player.isLocal ? this.kda.assists : 0,
      };

      this.listeners.onInfoUpdate({
        gameId: this.activeGepGameId,
        feature: 'roster',
        category: 'roster',
        key: `roster_${player.slotIndex}`,
        value: JSON.stringify(rawPayload),
      });
    }
  }
}
