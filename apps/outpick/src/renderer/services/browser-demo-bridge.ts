import mrCountersJson from '../../../data/meta/marvel-rivals/counters.json';
import mrHeroesJson from '../../../data/meta/marvel-rivals/heroes.json';
import mrMapsJson from '../../../data/meta/marvel-rivals/maps.json';
import mrTeamUpsJson from '../../../data/meta/marvel-rivals/team-ups.json';
import owCountersJson from '../../../data/meta/overwatch/counters.json';
import owHeroesJson from '../../../data/meta/overwatch/heroes.json';
import owMapsJson from '../../../data/meta/overwatch/maps.json';
import { buildIndexedGameMeta, type IndexedGameMeta } from '../../core/engine/meta-index';
import { RecommendationEngine } from '../../core/engine/recommendation.engine';
import { SwapDetector } from '../../core/engine/swap-detector';
import { MOCK_SCENARIOS } from '../../core/mock/mock-scenarios';
import type {
  AppStateSnapshot,
  MockAction,
  OutpickBridgeApi,
  OverlayModeState,
} from '../../shared/ipc/contracts';
import type { GameId } from '../../shared/schemas/common.schema';
import type { EnemySwapEvent } from '../../shared/schemas/engine.schema';
import type { PlayerScoutingProfile } from '../../shared/schemas/external-api.schema';
import type { LiveMatchState } from '../../shared/schemas/gep.schema';
import {
  CountersDatasetSchema,
  HeroesDatasetSchema,
  MapsDatasetSchema,
  TeamUpsDatasetSchema,
  type GameMetaBundle,
} from '../../shared/schemas/meta.schema';
import {
  DEFAULT_OVERLAY_WIDGETS,
  UserSettingsSchema,
  type HeroPoolEntry,
  type MatchRecord,
  type PersonalStatsSummary,
  type UserSettings,
} from '../../shared/schemas/settings.schema';

function buildStaticIndexedMeta(game: GameId): IndexedGameMeta {
  if (game === 'marvel-rivals') {
    const heroes = HeroesDatasetSchema.parse(mrHeroesJson);
    const maps = MapsDatasetSchema.parse(mrMapsJson);
    const counters = CountersDatasetSchema.parse(mrCountersJson);
    const teamUps = TeamUpsDatasetSchema.parse(mrTeamUpsJson);
    const bundle: GameMetaBundle = {
      game,
      patch: heroes.patch,
      updatedAt: heroes.updatedAt,
      heroes: heroes.heroes,
      maps: maps.maps,
      counters: counters.matchups,
      teamUps: teamUps.teamUps,
    };
    return buildIndexedGameMeta(bundle);
  }

  const heroes = HeroesDatasetSchema.parse(owHeroesJson);
  const maps = MapsDatasetSchema.parse(owMapsJson);
  const counters = CountersDatasetSchema.parse(owCountersJson);
  const bundle: GameMetaBundle = {
    game,
    patch: heroes.patch,
    updatedAt: heroes.updatedAt,
    heroes: heroes.heroes,
    maps: maps.maps,
    counters: counters.matchups,
    teamUps: [],
  };
  return buildIndexedGameMeta(bundle);
}

/**
 * Bridge interativa em memória para prévia no navegador (`npm run dev:renderer`)
 * usando o mesmo RecommendationEngine, SwapDetector e datasets reais de `data/meta/`.
 * No Electron / ow-electron, `window.outpick` (preload IPC) tem prioridade total.
 */
export function createBrowserDemoBridge(): OutpickBridgeApi {
  const indexedByGame: Record<GameId, IndexedGameMeta> = {
    'marvel-rivals': buildStaticIndexedMeta('marvel-rivals'),
    overwatch: buildStaticIndexedMeta('overwatch'),
  };

  const engine = new RecommendationEngine({
    loadGameMeta: (game) => indexedByGame[game],
  });
  const swapDetector = new SwapDetector();

  let settings: UserSettings = UserSettingsSchema.parse({
    overlayWidgets: DEFAULT_OVERLAY_WIDGETS,
    updatedAt: Date.now(),
  });

  let overlayMode: OverlayModeState = {
    visible: true,
    interactive: false,
    opacity: settings.overlayOpacity,
  };

  const heroPool: Record<GameId, HeroPoolEntry[]> = {
    'marvel-rivals': [
      { id: 1, game: 'marvel-rivals', heroId: 'hela', proficiency: 'main', notes: '', updatedAt: Date.now() },
      { id: 2, game: 'marvel-rivals', heroId: 'namor', proficiency: 'comfortable', notes: '', updatedAt: Date.now() },
      { id: 3, game: 'marvel-rivals', heroId: 'magneto', proficiency: 'comfortable', notes: '', updatedAt: Date.now() },
    ],
    overwatch: [
      { id: 4, game: 'overwatch', heroId: 'ashe', proficiency: 'main', notes: '', updatedAt: Date.now() },
      { id: 5, game: 'overwatch', heroId: 'kiriko', proficiency: 'main', notes: '', updatedAt: Date.now() },
    ],
  };

  const matches: MatchRecord[] = [];
  let nextMatchId = 1;

  let liveMatch: LiveMatchState = {
    game: null,
    isGameRunning: false,
    isSimulated: true,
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
    localPlayerName: 'Voce',
    localHeroId: null,
    localRoleFilter: null,
    localKda: { kills: 0, deaths: 0, assists: 0 },
    outcome: 'unknown',
    startedAt: null,
    updatedAt: Date.now(),
  };

  let latestSwap: EnemySwapEvent | null = null;
  let evaluation = engine.evaluateLiveState(liveMatch);

  const stateListeners = new Set<(snap: AppStateSnapshot) => void>();
  const overlayListeners = new Set<(mode: OverlayModeState) => void>();
  const swapListeners = new Set<(swap: EnemySwapEvent) => void>();

  const buildSnapshot = (): AppStateSnapshot => ({
    runtimeMode: 'electron',
    gepMode: 'mock',
    liveMatch,
    evaluation,
    overlayMode,
  });

  const recompute = () => {
    if (!liveMatch.game) {
      evaluation = null;
      return;
    }
    evaluation = engine.evaluateLiveState(liveMatch, {
      weights: settings.scoringWeights,
      poolBoostMultiplier: settings.poolBoostMultiplier,
      userPool: heroPool[liveMatch.game],
      latestSwap,
    });
  };

  const notifyAll = () => {
    const snap = buildSnapshot();
    for (const listener of stateListeners) listener(snap);
  };

  const applyMockAction = (action: MockAction): AppStateSnapshot => {
    const now = Date.now();
    switch (action.action) {
      case 'launch_game':
        swapDetector.reset();
        latestSwap = null;
        liveMatch = {
          ...liveMatch,
          game: action.game,
          isGameRunning: true,
          isSimulated: true,
          scene: 'in_match',
          teamSize: action.teamSize ?? (action.game === 'marvel-rivals' ? 6 : 5),
          allies: [],
          enemies: [],
          bannedHeroIds: [],
          localHeroId: null,
          localRoleFilter: null,
          localKda: { kills: 0, deaths: 0, assists: 0 },
          outcome: 'unknown',
          startedAt: now,
          updatedAt: now,
        };
        break;
      case 'close_game':
        swapDetector.reset();
        latestSwap = null;
        liveMatch = { ...liveMatch, game: null, isGameRunning: false, scene: 'offline', updatedAt: now };
        break;
      case 'set_map':
        liveMatch = {
          ...liveMatch,
          mapId: action.mapId,
          mode: action.mode ?? liveMatch.mode,
          gameType: action.gameType ?? liveMatch.gameType,
          updatedAt: now,
        };
        break;
      case 'set_roster': {
        if (!liveMatch.game) break;
        const meta = indexedByGame[liveMatch.game];
        liveMatch = {
          ...liveMatch,
          allies: action.allies.map((a) => ({
            playerKey: a.playerKey,
            displayName: a.displayName,
            isNameHidden: false,
            teamSide: 'ally',
            isLocal: a.isLocal,
            heroId: a.heroId,
            heroRole: meta.heroById.get(a.heroId)?.role ?? null,
            kills: a.isLocal ? liveMatch.localKda.kills : 0,
            deaths: a.isLocal ? liveMatch.localKda.deaths : 0,
            assists: a.isLocal ? liveMatch.localKda.assists : 0,
            isDisconnected: false,
          })),
          enemies: action.enemies.map((e) => ({
            playerKey: e.playerKey,
            displayName: e.displayName,
            isNameHidden: false,
            teamSide: 'enemy',
            isLocal: false,
            heroId: e.heroId,
            heroRole: meta.heroById.get(e.heroId)?.role ?? null,
            kills: 0,
            deaths: 0,
            assists: 0,
            isDisconnected: false,
          })),
          localHeroId: action.allies.find((a) => a.isLocal)?.heroId ?? liveMatch.localHeroId,
          updatedAt: now,
        };
        recompute();
        swapDetector.detect({
          enemies: liveMatch.enemies,
          newTopHeroId: evaluation?.topRecommendations[0]?.heroId ?? null,
          timestamp: now,
        });
        break;
      }
      case 'swap_hero': {
        if (!liveMatch.game) break;
        const meta = indexedByGame[liveMatch.game];
        const nextRole = meta.heroById.get(action.toHeroId)?.role ?? null;
        if (action.teamSide === 'ally') {
          liveMatch = {
            ...liveMatch,
            allies: liveMatch.allies.map((p) =>
              p.playerKey === action.playerKey
                ? { ...p, heroId: action.toHeroId, heroRole: nextRole }
                : p,
            ),
            updatedAt: now,
          };
        } else {
          liveMatch = {
            ...liveMatch,
            enemies: liveMatch.enemies.map((p) =>
              p.playerKey === action.playerKey
                ? { ...p, heroId: action.toHeroId, heroRole: nextRole }
                : p,
            ),
            updatedAt: now,
          };
        }
        recompute();
        const swaps = swapDetector.detect({
          enemies: liveMatch.enemies,
          newTopHeroId: evaluation?.topRecommendations[0]?.heroId ?? null,
          timestamp: now,
        });
        if (swaps.length > 0) {
          latestSwap = swaps[swaps.length - 1]!;
          if (evaluation) evaluation = { ...evaluation, latestSwap };
          for (const listener of swapListeners) listener(latestSwap);
        }
        break;
      }
      case 'set_bans':
        liveMatch = { ...liveMatch, bannedHeroIds: action.bannedHeroIds, updatedAt: now };
        break;
      case 'set_role_filter':
        liveMatch = { ...liveMatch, localRoleFilter: action.role, updatedAt: now };
        break;
      case 'record_kda':
        liveMatch = {
          ...liveMatch,
          localKda: {
            kills: liveMatch.localKda.kills + action.killsDelta,
            deaths: liveMatch.localKda.deaths + action.deathsDelta,
            assists: liveMatch.localKda.assists + action.assistsDelta,
          },
          updatedAt: now,
        };
        break;
      case 'end_match': {
        const activeGame = liveMatch.game;
        if (activeGame) {
          liveMatch = { ...liveMatch, scene: 'post_match', outcome: action.outcome, updatedAt: now };
          matches.unshift({
            id: nextMatchId++,
            externalMatchId: `preview-${now}`,
            game: activeGame,
            mapId: liveMatch.mapId ?? 'unknown',
            mode: liveMatch.mode ?? 'unknown',
            gameType: liveMatch.gameType ?? 'Simulated',
            isSimulated: true,
            heroesPlayed: liveMatch.localHeroId ? [liveMatch.localHeroId] : [],
            primaryHeroId: liveMatch.localHeroId,
            outcome: action.outcome,
            kills: liveMatch.localKda.kills,
            deaths: liveMatch.localKda.deaths,
            assists: liveMatch.localKda.assists,
            durationSeconds: 485,
            startedAt: liveMatch.startedAt ?? now - 485_000,
            endedAt: now,
          });
        }
        break;
      }
      case 'load_scenario': {
        const scenario = MOCK_SCENARIOS.find((s) => s.id === action.scenarioId);
        if (!scenario) break;
        applyMockAction({ action: 'launch_game', game: scenario.game, teamSize: scenario.teamSize });
        applyMockAction({
          action: 'set_map',
          mapId: scenario.mapId,
          mode: scenario.mode,
          gameType: scenario.gameType,
        });
        applyMockAction({ action: 'set_bans', bannedHeroIds: scenario.bannedHeroIds });
        applyMockAction({
          action: 'set_roster',
          allies: scenario.allies.map((a) => ({ ...a, isLocal: Boolean(a.isLocal) })),
          enemies: scenario.enemies,
        });
        break;
      }
    }

    recompute();
    notifyAll();
    return buildSnapshot();
  };

  // Se aberto em /overlay.html via prévia web, já carrega um cenário demonstrativo para visualização imediata
  if (typeof window !== 'undefined' && window.location.pathname.includes('overlay')) {
    applyMockAction({ action: 'load_scenario', scenarioId: 'mr-air-threat-gamma' });
    const params = new URLSearchParams(window.location.search);
    if (params.get('interactive') === '1') {
      overlayMode = { ...overlayMode, interactive: true };
    }
    if (params.get('demo') === 'swap') {
      applyMockAction({
        action: 'swap_hero',
        teamSide: 'enemy',
        playerKey: 'enemy-1',
        toHeroId: 'spider-man',
      });
    }
  }

  return {
    getStateSnapshot: async () => buildSnapshot(),
    getSettings: async () => settings,
    updateSettings: async (patch) => {
      settings = UserSettingsSchema.parse({ ...settings, ...patch, updatedAt: Date.now() });
      overlayMode = { ...overlayMode, visible: settings.overlayEnabled, opacity: settings.overlayOpacity };
      recompute();
      notifyAll();
      return settings;
    },
    listHeroPool: async (game) => [...heroPool[game]],
    upsertHeroPool: async (entry) => {
      const list = heroPool[entry.game];
      const existing = list.find((item) => item.heroId === entry.heroId);
      const saved: HeroPoolEntry = existing
        ? { ...existing, proficiency: entry.proficiency, notes: entry.notes, updatedAt: Date.now() }
        : {
            id: Date.now(),
            game: entry.game,
            heroId: entry.heroId,
            proficiency: entry.proficiency,
            notes: entry.notes,
            updatedAt: Date.now(),
          };
      heroPool[entry.game] = [
        ...list.filter((item) => item.heroId !== entry.heroId),
        saved,
      ];
      recompute();
      notifyAll();
      return saved;
    },
    removeHeroPool: async (game, heroId) => {
      heroPool[game] = heroPool[game].filter((item) => item.heroId !== heroId);
      recompute();
      notifyAll();
    },
    listMatches: async ({ game }) => matches.filter((m) => m.game === game),
    getPersonalStats: async ({ game }): Promise<PersonalStatsSummary> => {
      const list = matches.filter((m) => m.game === game && (m.outcome === 'victory' || m.outcome === 'defeat'));
      const wins = list.filter((m) => m.outcome === 'victory').length;
      const losses = list.length - wins;
      return {
        game,
        totalMatches: list.length,
        wins,
        losses,
        winRate: list.length ? Math.round((wins / list.length) * 1000) / 10 : 0,
        byHero: [],
        byMap: [],
        worstEnemyMatchups: [],
      };
    },
    deleteMatch: async (matchId) => {
      const idx = matches.findIndex((m) => m.id === matchId);
      if (idx >= 0) matches.splice(idx, 1);
    },
    getGameMeta: async (game) => indexedByGame[game].bundle,
    evaluateManual: async (input) =>
      engine.evaluateManual(input, {
        weights: settings.scoringWeights,
        poolBoostMultiplier: settings.poolBoostMultiplier,
        userPool: heroPool[input.game],
      }),
    getPlayerProfile: async ({ game, playerKey, displayName }): Promise<PlayerScoutingProfile> => ({
      game,
      playerKey,
      displayName,
      visibility: displayName.includes('Stark') || displayName.includes('Sky') ? 'public' : 'private',
      rankLabel: displayName.includes('Stark') ? 'Grandmaster II' : displayName.includes('Sky') ? 'Diamond 2' : null,
      winRate: displayName.includes('Stark') ? 57.4 : null,
      topHeroes: displayName.includes('Stark')
        ? [{ heroId: 'iron-man', heroName: 'Iron Man', winRate: 61.2, playTimeMinutes: 140 }]
        : [],
      fromCache: true,
      fetchedAt: Date.now(),
    }),
    toggleOverlay: async () => {
      overlayMode = { ...overlayMode, visible: !overlayMode.visible };
      for (const listener of overlayListeners) listener(overlayMode);
      return overlayMode;
    },
    setOverlayInteractive: async (interactive) => {
      overlayMode = { ...overlayMode, interactive };
      for (const listener of overlayListeners) listener(overlayMode);
      return overlayMode;
    },
    saveOverlayLayout: async (widgets) => {
      settings = { ...settings, overlayWidgets: widgets };
      return settings;
    },
    dispatchMockAction: async (action) => applyMockAction(action),
    onStateUpdated: (listener) => {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    onOverlayModeChanged: (listener) => {
      overlayListeners.add(listener);
      return () => overlayListeners.delete(listener);
    },
    onEnemySwapToast: (listener) => {
      swapListeners.add(listener);
      return () => swapListeners.delete(listener);
    },
  };
}
