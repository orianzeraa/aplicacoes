import type { GameEventBus } from '../../core/bus/game-event-bus';
import type { RecommendationEngine } from '../../core/engine/recommendation.engine';
import { SwapDetector } from '../../core/engine/swap-detector';
import type { MockGepProvider } from '../../core/mock/mock-gep.provider';
import type {
  AppStateSnapshot,
  MockAction,
  OverlayModeState,
} from '../../shared/ipc/contracts';
import type {
  EnemySwapEvent,
  EngineEvaluationResult,
} from '../../shared/schemas/engine.schema';
import type { LiveMatchState, NormalizedGameEvent } from '../../shared/schemas/gep.schema';
import type { MatchSnapshotRecord } from '../../shared/schemas/settings.schema';
import type { OutpickDatabase } from '../db/database';

export interface SessionBroadcaster {
  broadcastState(snapshot: AppStateSnapshot): void;
  broadcastSwapToast(swap: EnemySwapEvent): void;
}

export interface SessionManagerDeps {
  runtimeMode: 'electron' | 'ow-electron';
  gepMode: 'mock' | 'gep';
  bus: GameEventBus;
  db: OutpickDatabase;
  engine: RecommendationEngine;
  mockProvider: MockGepProvider | null;
  broadcaster?: SessionBroadcaster;
}

/**
 * Orquestra o ciclo de vida da partida no processo Main:
 * - Escuta eventos normalizados no GameEventBus
 * - Executa o RecommendationEngine (< 10ms) + SwapDetector a cada mudança de roster/mapa/ban/filtro
 * - Registra snapshots ('start', 'swap', 'round', 'end') para o histórico SQLite
 * - Faz throttling de 100ms antes de enviar atualizações IPC ao Renderer
 */
export class MatchSessionManager {
  private readonly heroesPlayedThisMatch = new Set<string>();
  private readonly snapshotsThisMatch: MatchSnapshotRecord[] = [];
  private readonly swapDetector = new SwapDetector();
  private latestEvaluation: EngineEvaluationResult | null = null;
  private latestSwap: EnemySwapEvent | null = null;
  private overlayMode: OverlayModeState;
  private throttleTimer: NodeJS.Timeout | null = null;
  private unsubscribeEvent: (() => void) | null = null;
  private unsubscribeState: (() => void) | null = null;

  constructor(private readonly deps: SessionManagerDeps) {
    const settings = deps.db.settings.get();
    this.overlayMode = {
      visible: settings.overlayEnabled,
      interactive: false,
      opacity: settings.overlayOpacity,
    };
  }

  start(): void {
    this.unsubscribeEvent = this.deps.bus.on('event', (event, state) => {
      this.handleNormalizedEvent(event, state);
    });
    this.unsubscribeState = this.deps.bus.on('stateChanged', (state, prevState) => {
      const roleOrTeamChanged =
        state.localRoleFilter !== prevState.localRoleFilter ||
        state.teamSize !== prevState.teamSize;
      if (roleOrTeamChanged) {
        this.recalculate(state);
      }
      this.scheduleBroadcast();
    });
  }

  stop(): void {
    if (this.throttleTimer) {
      clearTimeout(this.throttleTimer);
      this.throttleTimer = null;
    }
    this.unsubscribeEvent?.();
    this.unsubscribeState?.();
    this.unsubscribeEvent = null;
    this.unsubscribeState = null;
  }

  getSnapshot(): AppStateSnapshot {
    return {
      runtimeMode: this.deps.runtimeMode,
      gepMode: this.deps.gepMode,
      liveMatch: this.deps.bus.getState(),
      evaluation: this.latestEvaluation,
      overlayMode: this.overlayMode,
    };
  }

  recalculate(state: LiveMatchState = this.deps.bus.getState()): EngineEvaluationResult | null {
    if (!state.game) {
      this.latestEvaluation = null;
      return null;
    }

    const settings = this.deps.db.settings.get();
    const userPool = this.deps.db.heroPool.listByGame(state.game);

    const evaluation = this.deps.engine.evaluateLiveState(state, {
      weights: settings.scoringWeights,
      poolBoostMultiplier: settings.poolBoostMultiplier,
      userPool,
      latestSwap: this.latestSwap,
    });

    this.latestEvaluation = evaluation;
    this.scheduleBroadcast();
    return evaluation;
  }

  setOverlayMode(next: Partial<OverlayModeState>): OverlayModeState {
    this.overlayMode = {
      ...this.overlayMode,
      ...next,
    };
    this.scheduleBroadcast();
    return this.overlayMode;
  }

  dispatchMockAction(action: MockAction): AppStateSnapshot {
    if (action.action === 'set_role_filter') {
      this.deps.bus.setLocalRoleFilter(action.role);
      return this.getSnapshot();
    }

    const mock = this.deps.mockProvider;
    if (!mock) {
      throw new Error('MockGepProvider não está ativo no modo atual.');
    }

    switch (action.action) {
      case 'launch_game':
        mock.launchGame(action.game);
        if (action.teamSize) {
          this.deps.bus.setTeamSize(action.teamSize);
        }
        mock.startMatch();
        break;
      case 'close_game':
        mock.closeGame();
        break;
      case 'set_map':
        mock.setMap(action.mapId, { mode: action.mode, gameType: action.gameType });
        break;
      case 'set_roster':
        mock.setRoster(action.allies, action.enemies);
        break;
      case 'swap_hero':
        mock.swapHero(action.teamSide, action.playerKey, action.toHeroId);
        break;
      case 'set_bans':
        mock.setBans(action.bannedHeroIds);
        break;
      case 'record_kda':
        mock.recordKda({
          killsDelta: action.killsDelta,
          deathsDelta: action.deathsDelta,
          assistsDelta: action.assistsDelta,
        });
        break;
      case 'end_match':
        mock.endMatch(action.outcome);
        break;
      case 'load_scenario':
        mock.loadScenario(action.scenarioId);
        break;
    }

    return this.getSnapshot();
  }

  private handleNormalizedEvent(event: NormalizedGameEvent, state: LiveMatchState): void {
    switch (event.type) {
      case 'GAME_LAUNCHED':
      case 'MATCH_STARTED':
        this.heroesPlayedThisMatch.clear();
        this.snapshotsThisMatch.length = 0;
        this.swapDetector.reset();
        this.latestSwap = null;
        this.recalculate(state);
        break;

      case 'GAME_CLOSED':
        this.swapDetector.reset();
        this.latestSwap = null;
        this.latestEvaluation = null;
        break;

      case 'MAP_UPDATED':
      case 'BANS_UPDATED':
      case 'LOCAL_HERO_FOCUS_UPDATED':
        this.recalculate(state);
        break;

      case 'ROSTER_SLOT_UPDATED': {
        if (event.player.isLocal && event.player.heroId) {
          this.heroesPlayedThisMatch.add(event.player.heroId);
        }

        const evalResult = this.recalculate(state);
        const newTopHeroId = evalResult?.topRecommendations[0]?.heroId ?? null;

        const swaps = this.swapDetector.detect({
          enemies: state.enemies,
          newTopHeroId,
          timestamp: event.timestamp,
        });

        if (swaps.length > 0) {
          const latest = swaps[swaps.length - 1]!;
          this.latestSwap = latest;
          if (this.latestEvaluation) {
            this.latestEvaluation = {
              ...this.latestEvaluation,
              latestSwap: latest,
            };
          }
          this.captureSnapshot('swap', state, latest);
          this.deps.broadcaster?.broadcastSwapToast(latest);
        } else if (
          this.snapshotsThisMatch.length === 0 &&
          state.allies.length > 0 &&
          state.enemies.length > 0
        ) {
          this.captureSnapshot('start', state);
        }
        break;
      }

      case 'ROUND_CHANGED':
        if (event.phase === 'end' && (state.allies.length > 0 || state.enemies.length > 0)) {
          this.captureSnapshot('round', state);
        }
        break;

      case 'MATCH_ENDED':
        this.persistCompletedMatch(state);
        break;
    }
  }

  private captureSnapshot(
    snapshotType: MatchSnapshotRecord['snapshotType'],
    state: LiveMatchState,
    swapEvent: EnemySwapEvent | null = null,
  ): void {
    const alliesHeroes = state.allies
      .map((p) => p.heroId)
      .filter((id): id is string => Boolean(id));
    const enemiesHeroes = state.enemies
      .map((p) => p.heroId)
      .filter((id): id is string => Boolean(id));

    this.snapshotsThisMatch.push({
      snapshotType,
      alliesHeroes,
      enemiesHeroes,
      localHeroId: state.localHeroId,
      swapEvent,
      capturedAt: Date.now(),
    });
  }

  private persistCompletedMatch(state: LiveMatchState): void {
    if (!state.game) return;

    this.captureSnapshot('end', state);
    if (state.localHeroId) {
      this.heroesPlayedThisMatch.add(state.localHeroId);
    }

    const endedAt = Date.now();
    const startedAt = state.startedAt ?? endedAt;
    const durationSeconds = Math.max(0, Math.round((endedAt - startedAt) / 1000));
    const heroesPlayed = Array.from(this.heroesPlayedThisMatch);

    this.deps.db.matches.saveMatchWithSnapshots({
      externalMatchId: state.matchId,
      game: state.game,
      mapId: state.mapId ?? 'unknown',
      mode: state.mode ?? 'unknown',
      gameType: state.gameType ?? (state.isSimulated ? 'Simulated' : 'unknown'),
      isSimulated: state.isSimulated,
      heroesPlayed,
      primaryHeroId: state.localHeroId ?? heroesPlayed[0] ?? null,
      outcome: state.outcome,
      kills: state.localKda.kills,
      deaths: state.localKda.deaths,
      assists: state.localKda.assists,
      durationSeconds,
      startedAt,
      endedAt,
      snapshots: [...this.snapshotsThisMatch],
    });
  }

  private scheduleBroadcast(): void {
    if (!this.deps.broadcaster || this.throttleTimer) return;
    this.throttleTimer = setTimeout(() => {
      this.throttleTimer = null;
      this.deps.broadcaster?.broadcastState(this.getSnapshot());
    }, 100);
  }
}
