import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MarvelRivalsAdapter } from '../../src/core/adapters/marvel-rivals/marvel-rivals.adapter';
import { MARVEL_RIVALS_GAME_ID } from '../../src/core/adapters/marvel-rivals/marvel-rivals.constants';
import { OverwatchAdapter } from '../../src/core/adapters/overwatch/overwatch.adapter';
import { OVERWATCH_GAME_ID } from '../../src/core/adapters/overwatch/overwatch.constants';
import { GameEventBus } from '../../src/core/bus/game-event-bus';
import { MetaLoader } from '../../src/core/engine/meta-loader';
import { RecommendationEngine } from '../../src/core/engine/recommendation.engine';
import { MockGepProvider } from '../../src/core/mock/mock-gep.provider';
import { initializeDatabase, type OutpickDatabase } from '../../src/main/db/database';
import { MatchSessionManager } from '../../src/main/gep/session-manager';

describe('Adaptadores GEP (Marvel Rivals + Overwatch) e MockGepProvider', () => {
  const metaLoader = new MetaLoader();
  const engine = new RecommendationEngine(metaLoader);
  let db: OutpickDatabase;
  let bus: GameEventBus;
  let mockProvider: MockGepProvider;
  let sessionManager: MatchSessionManager;

  beforeEach(() => {
    db = initializeDatabase(':memory:');
    bus = new GameEventBus([
      new MarvelRivalsAdapter(metaLoader.loadGameMeta('marvel-rivals')),
      new OverwatchAdapter(metaLoader.loadGameMeta('overwatch')),
    ]);
    mockProvider = new MockGepProvider(metaLoader);
    bus.attachProvider(mockProvider);
    sessionManager = new MatchSessionManager({
      runtimeMode: 'electron',
      gepMode: 'mock',
      bus,
      db,
      engine,
      mockProvider,
    });
    sessionManager.start();
  });

  afterEach(() => {
    sessionManager.stop();
    mockProvider.stop();
    db.close();
  });

  it('Marvel Rivals: descarta ult_charge (ToS), trata nomes ocultos ***** e rastreia por uid', () => {
    bus.handleGameLaunched(MARVEL_RIVALS_GAME_ID, false);
    bus.ingestInfoUpdate({
      gameId: MARVEL_RIVALS_GAME_ID,
      feature: 'match_info',
      category: 'match_info',
      key: 'roster_11',
      value: JSON.stringify({
        uid: '998877',
        name: '*****',
        character_id: '1034',
        character_name: 'IRON MAN',
        team: 1,
        is_teammate: false,
        is_local: false,
        kills: 4,
        deaths: 1,
        assists: 2,
        ult_charge: 95,
        is_alive: true,
        is_disconnected: false,
      }),
    });

    // Re-indexação dinâmica do mesmo uid em outro slot (roster_3) após swap para Hela
    bus.ingestInfoUpdate({
      gameId: MARVEL_RIVALS_GAME_ID,
      feature: 'match_info',
      category: 'match_info',
      key: 'roster_3',
      value: JSON.stringify({
        uid: '998877',
        name: '*****',
        character_id: '1024',
        character_name: 'HELA',
        team: 1,
        is_teammate: false,
        is_local: false,
        kills: 5,
        deaths: 1,
        assists: 2,
        ult_charge: 10,
      }),
    });

    const state = bus.getState();
    expect(state.enemies).toHaveLength(1);
    const enemy = state.enemies[0]!;
    expect(enemy.playerKey).toBe('998877');
    expect(enemy.isNameHidden).toBe(true);
    expect(enemy.heroId).toBe('hela');
    expect('ult_charge' in enemy).toBe(false);
  });

  it('Overwatch: traduz map/mode numéricos e ignora construções (hero_id >= 4000) no kill_feed', () => {
    bus.handleGameLaunched(OVERWATCH_GAME_ID, false);
    bus.ingestInfoUpdate({
      gameId: OVERWATCH_GAME_ID,
      feature: 'match_info',
      category: 'match_info',
      key: 'map',
      value: '212',
    });
    bus.ingestInfoUpdate({
      gameId: OVERWATCH_GAME_ID,
      feature: 'game_info',
      category: 'game_info',
      key: 'game_mode',
      value: '22',
    });

    // Kill feed com Torbjorn Turret (284666) não deve criar jogador/swap inválido
    bus.ingestGameEvent({
      gameId: OVERWATCH_GAME_ID,
      name: 'kill_feed',
      data: JSON.stringify({
        attacker: 'EnemyTorb',
        victim: 'AllyAna',
        is_attacker_teammate: false,
        is_victim_teammate: true,
        attacker_hero_id: 284666,
        attacker_hero_name: 'TORBJORN TURRET',
        victim_hero_id: 315,
        victim_hero_name: 'ANA',
      }),
    });

    const state = bus.getState();
    expect(state.mapId).toBe('kings-row');
    expect(state.mode).toBe('hybrid');
    expect(state.enemies).toHaveLength(0);
    expect(state.allies).toHaveLength(1);
    expect(state.allies[0]?.heroId).toBe('ana');
  });

  it('Fluxo integrado: MockGepProvider -> GameEventBus -> MatchSessionManager -> SQLite', () => {
    sessionManager.dispatchMockAction({
      action: 'load_scenario',
      scenarioId: 'mr-air-threat-gamma',
    });

    let snapshot = sessionManager.getSnapshot();
    expect(snapshot.liveMatch.game).toBe('marvel-rivals');
    expect(snapshot.liveMatch.mapId).toBe('spider-islands');
    expect(snapshot.liveMatch.allies).toHaveLength(6);
    expect(snapshot.liveMatch.enemies).toHaveLength(6);
    expect(snapshot.liveMatch.bannedHeroIds).toEqual(['wolverine']);

    // Troca de herói inimigo e KDA ao vivo
    sessionManager.dispatchMockAction({
      action: 'swap_hero',
      teamSide: 'enemy',
      playerKey: 'enemy-1',
      toHeroId: 'hela',
    });
    sessionManager.dispatchMockAction({
      action: 'record_kda',
      killsDelta: 12,
      deathsDelta: 3,
      assistsDelta: 5,
    });
    sessionManager.dispatchMockAction({
      action: 'end_match',
      outcome: 'victory',
    });

    snapshot = sessionManager.getSnapshot();
    expect(snapshot.liveMatch.scene).toBe('post_match');
    expect(snapshot.liveMatch.outcome).toBe('victory');
    expect(snapshot.liveMatch.enemies.find((e) => e.playerKey === 'enemy-1')?.heroId).toBe('hela');

    // Verifica persistência automática no SQLite
    const savedMatches = db.matches.list({ game: 'marvel-rivals', includeSimulated: true });
    expect(savedMatches).toHaveLength(1);
    expect(savedMatches[0]?.outcome).toBe('victory');
    expect(savedMatches[0]?.kills).toBe(12);
    expect(savedMatches[0]?.mapId).toBe('spider-islands');
  });
});
