import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { MarvelRivalsAdapter } from '../../src/core/adapters/marvel-rivals/marvel-rivals.adapter';
import { MARVEL_RIVALS_GAME_ID } from '../../src/core/adapters/marvel-rivals/marvel-rivals.constants';
import { OverwatchAdapter } from '../../src/core/adapters/overwatch/overwatch.adapter';
import { OVERWATCH_GAME_ID } from '../../src/core/adapters/overwatch/overwatch.constants';
import { GameEventBus } from '../../src/core/bus/game-event-bus';
import { MetaLoader } from '../../src/core/engine/meta-loader';
import { RecommendationEngine } from '../../src/core/engine/recommendation.engine';
import type {
  OwGepPackageLike,
  OwPackagesManagerLike,
} from '../../src/main/gep/overwolf-runtime.types';
import { OverwolfGepProvider } from '../../src/main/gep/overwolf-gep.provider';

vi.mock('electron', () => ({
  app: {},
}));

class FakeGepPackage extends EventEmitter implements OwGepPackageLike {
  readonly setRequiredFeatures = vi.fn(async () => {});
}

class FakePackagesManager extends EventEmitter implements OwPackagesManagerLike {
  gep?: OwGepPackageLike;
}

describe('OverwolfGepProvider (Integração real ow-electron GEP)', () => {
  const metaLoader = new MetaLoader();
  const engine = new RecommendationEngine(metaLoader);

  it('ativa GEP apenas para jogos suportados, registra features e alimenta GameEventBus + Engine', async () => {
    const fakePackages = new FakePackagesManager();
    const fakeGep = new FakeGepPackage();

    const adapters = [
      new MarvelRivalsAdapter(metaLoader.loadGameMeta('marvel-rivals')),
      new OverwatchAdapter(metaLoader.loadGameMeta('overwatch')),
    ];
    const bus = new GameEventBus(adapters);
    const provider = new OverwolfGepProvider({
      adapters,
      packagesManager: fakePackages,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });

    bus.attachProvider(provider);

    // Simula pacote GEP ficando pronto após boot
    fakePackages.gep = fakeGep;
    fakePackages.emit('ready', {}, 'gep', '1.0.0');

    // Jogo não suportado (ex: 99999) deve ser ignorado
    const unsupportedEnable = vi.fn();
    fakeGep.emit('game-detected', { enable: unsupportedEnable }, 99999, 'Unknown Game');
    expect(unsupportedEnable).not.toHaveBeenCalled();

    // Marvel Rivals (24890) detectado
    const mrEnable = vi.fn();
    fakeGep.emit('game-detected', { enable: mrEnable }, MARVEL_RIVALS_GAME_ID, 'Marvel Rivals');
    expect(mrEnable).toHaveBeenCalledTimes(1);
    expect(fakeGep.setRequiredFeatures).toHaveBeenCalledWith(MARVEL_RIVALS_GAME_ID, [
      'gep_internal',
      'game_info',
      'match_info',
    ]);

    // Envia eventos reais no formato ow-electron (new-game-event usa key/value)
    fakeGep.emit('new-game-event', {}, MARVEL_RIVALS_GAME_ID, {
      gameId: MARVEL_RIVALS_GAME_ID,
      feature: 'match_info',
      key: 'match_start',
      value: '',
    });

    fakeGep.emit('new-info-update', {}, MARVEL_RIVALS_GAME_ID, {
      gameId: MARVEL_RIVALS_GAME_ID,
      feature: 'match_info',
      category: 'match_info',
      key: 'map',
      value: 'Spider-Islands',
    });

    fakeGep.emit('new-info-update', {}, MARVEL_RIVALS_GAME_ID, {
      gameId: MARVEL_RIVALS_GAME_ID,
      feature: 'match_info',
      category: 'match_info',
      key: 'roster_0',
      value: JSON.stringify({
        uid: 'e-1',
        name: 'SkyMain',
        character_id: '1034',
        character_name: 'IRON MAN',
        team: 1,
        is_teammate: false,
        is_local: false,
      }),
    });

    const state = bus.getState();
    expect(state.game).toBe('marvel-rivals');
    expect(state.isSimulated).toBe(false);
    expect(state.mapId).toBe('spider-islands');
    expect(state.enemies[0]?.heroId).toBe('iron-man');

    const evalRes = engine.evaluateLiveState(state);
    expect(evalRes?.topRecommendations[0]?.heroId).toBe('hela');

    // Encerramento do jogo limpa o estado
    fakeGep.emit('game-exit', {}, MARVEL_RIVALS_GAME_ID);
    expect(bus.getState().isGameRunning).toBe(false);

    provider.stop();
  });

  it('suporta Overwatch (10844) com features oficiais completas', () => {
    const fakePackages = new FakePackagesManager();
    const fakeGep = new FakeGepPackage();
    fakePackages.gep = fakeGep;

    const adapters = [
      new MarvelRivalsAdapter(metaLoader.loadGameMeta('marvel-rivals')),
      new OverwatchAdapter(metaLoader.loadGameMeta('overwatch')),
    ];
    const bus = new GameEventBus(adapters);
    const provider = new OverwolfGepProvider({
      adapters,
      packagesManager: fakePackages,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });

    bus.attachProvider(provider);

    const owEnable = vi.fn();
    fakeGep.emit('game-detected', { enable: owEnable }, OVERWATCH_GAME_ID, 'Overwatch');
    expect(owEnable).toHaveBeenCalledTimes(1);
    expect(fakeGep.setRequiredFeatures).toHaveBeenCalledWith(OVERWATCH_GAME_ID, [
      'gep_internal',
      'game_info',
      'match_info',
      'roster',
      'kill',
      'death',
      'assist',
    ]);

    provider.stop();
  });
});
