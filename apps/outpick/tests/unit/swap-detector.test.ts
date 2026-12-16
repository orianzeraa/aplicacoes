import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MarvelRivalsAdapter } from '../../src/core/adapters/marvel-rivals/marvel-rivals.adapter';
import { OverwatchAdapter } from '../../src/core/adapters/overwatch/overwatch.adapter';
import { GameEventBus } from '../../src/core/bus/game-event-bus';
import { MetaLoader } from '../../src/core/engine/meta-loader';
import { RecommendationEngine } from '../../src/core/engine/recommendation.engine';
import { SwapDetector } from '../../src/core/engine/swap-detector';
import { MockGepProvider } from '../../src/core/mock/mock-gep.provider';
import { initializeDatabase, type OutpickDatabase } from '../../src/main/db/database';
import { MatchSessionManager } from '../../src/main/gep/session-manager';
import type { EnemySwapEvent } from '../../src/shared/schemas/engine.schema';

describe('SwapDetector e detecção de trocas em tempo real', () => {
  const metaLoader = new MetaLoader();
  const engine = new RecommendationEngine(metaLoader);

  let db: OutpickDatabase;
  let bus: GameEventBus;
  let mockProvider: MockGepProvider;
  let sessionManager: MatchSessionManager;
  let broadcastedSwaps: EnemySwapEvent[];

  beforeEach(() => {
    db = initializeDatabase(':memory:');
    broadcastedSwaps = [];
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
      broadcaster: {
        broadcastState: () => {},
        broadcastSwapToast: (swap) => {
          broadcastedSwaps.push(swap);
        },
      },
    });
    sessionManager.start();
  });

  afterEach(() => {
    sessionManager.stop();
    mockProvider.stop();
    db.close();
  });

  it('detecta mudança de herói inimigo e sinaliza quando o Top 1 recomendado muda', () => {
    const detector = new SwapDetector();

    const first = detector.detect({
      enemies: [
        {
          playerKey: 'e1',
          displayName: 'SkyEnemy',
          isNameHidden: false,
          teamSide: 'enemy',
          isLocal: false,
          heroId: 'iron-man',
          heroRole: 'duelist',
          kills: 0,
          deaths: 0,
          assists: 0,
          isDisconnected: false,
        },
      ],
      newTopHeroId: 'hela',
      timestamp: 1000,
    });
    expect(first).toHaveLength(0);

    const second = detector.detect({
      enemies: [
        {
          playerKey: 'e1',
          displayName: 'SkyEnemy',
          isNameHidden: false,
          teamSide: 'enemy',
          isLocal: false,
          heroId: 'spider-man',
          heroRole: 'duelist',
          kills: 1,
          deaths: 1,
          assists: 0,
          isDisconnected: false,
        },
      ],
      newTopHeroId: 'namor',
      timestamp: 2000,
    });

    expect(second).toHaveLength(1);
    expect(second[0]?.fromHeroId).toBe('iron-man');
    expect(second[0]?.toHeroId).toBe('spider-man');
    expect(second[0]?.topRecommendationChanged).toBe(true);
    expect(second[0]?.newTopHeroId).toBe('namor');
  });

  it('integração ao vivo: swap no MockGepProvider dispara toast, atualiza recomendação e salva snapshot no SQLite', () => {
    sessionManager.dispatchMockAction({
      action: 'load_scenario',
      scenarioId: 'mr-air-threat-gamma',
    });

    const beforeSwap = sessionManager.getSnapshot();
    expect(beforeSwap.evaluation).not.toBeNull();
    expect(beforeSwap.evaluation?.topRecommendations[0]?.heroId).toBe('hela');
    expect(beforeSwap.evaluation?.alerts.some((a) => a.code === 'UNCONTESTED_AIR_THREAT')).toBe(
      true,
    );

    // Inimigo troca Iron Man -> Spider-Man no meio da partida
    sessionManager.dispatchMockAction({
      action: 'swap_hero',
      teamSide: 'enemy',
      playerKey: 'enemy-1',
      toHeroId: 'spider-man',
    });

    expect(broadcastedSwaps).toHaveLength(1);
    expect(broadcastedSwaps[0]?.fromHeroId).toBe('iron-man');
    expect(broadcastedSwaps[0]?.toHeroId).toBe('spider-man');

    const afterSwap = sessionManager.getSnapshot();
    expect(afterSwap.evaluation?.latestSwap?.toHeroId).toBe('spider-man');

    // Encerra a partida e confirma que o snapshot de swap foi salvo no SQLite
    sessionManager.dispatchMockAction({
      action: 'end_match',
      outcome: 'victory',
    });

    const snapRows = db.db
      .prepare("SELECT snapshot_type FROM match_snapshots WHERE snapshot_type = 'swap'")
      .all() as Array<{ snapshot_type: string }>;
    expect(snapRows.length).toBeGreaterThanOrEqual(1);
  });
});
