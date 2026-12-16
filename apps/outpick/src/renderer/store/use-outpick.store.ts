import { create } from 'zustand';
import type {
  AppStateSnapshot,
  MockAction,
  OverlayModeState,
} from '../../shared/ipc/contracts';
import type { GameId } from '../../shared/schemas/common.schema';
import type { EnemySwapEvent, EngineEvaluationResult, ManualEvaluationInput } from '../../shared/schemas/engine.schema';
import type { PlayerScoutingProfile } from '../../shared/schemas/external-api.schema';
import type { GameMetaBundle } from '../../shared/schemas/meta.schema';
import type {
  HeroPoolEntry,
  HeroPoolUpsert,
  MatchRecord,
  PersonalStatsSummary,
  UserSettings,
  UserSettingsUpdate,
} from '../../shared/schemas/settings.schema';
import { getOutpickClient } from '../services/outpick-client';

export type DashboardTab = 'live' | 'simulator' | 'meta' | 'pool' | 'settings';

interface OutpickStoreState {
  initialized: boolean;
  loading: boolean;
  error: string | null;
  activeTab: DashboardTab;
  selectedGame: GameId;
  snapshot: AppStateSnapshot | null;
  settings: UserSettings | null;
  metaByGame: Partial<Record<GameId, GameMetaBundle>>;
  heroPoolByGame: Partial<Record<GameId, HeroPoolEntry[]>>;
  matchesByGame: Partial<Record<GameId, MatchRecord[]>>;
  statsByGame: Partial<Record<GameId, PersonalStatsSummary>>;
  includeSimulatedInStats: boolean;
  scoutingProfiles: Record<string, PlayerScoutingProfile>;
  activeToastSwap: EnemySwapEvent | null;
  manualEvaluation: EngineEvaluationResult | null;

  // Actions
  bootstrap: () => Promise<() => void>;
  setActiveTab: (tab: DashboardTab) => void;
  setSelectedGame: (game: GameId) => Promise<void>;
  setIncludeSimulatedInStats: (include: boolean) => Promise<void>;
  refreshHistoryAndStats: (game?: GameId) => Promise<void>;
  refreshHeroPool: (game?: GameId) => Promise<void>;
  upsertHeroPool: (entry: HeroPoolUpsert) => Promise<void>;
  removeHeroPool: (game: GameId, heroId: string) => Promise<void>;
  deleteMatch: (matchId: number) => Promise<void>;
  updateSettings: (patch: UserSettingsUpdate) => Promise<void>;
  dispatchMock: (action: MockAction) => Promise<void>;
  evaluateManual: (input: ManualEvaluationInput) => Promise<EngineEvaluationResult>;
  fetchScoutingProfile: (game: GameId, playerKey: string, displayName: string) => Promise<void>;
  toggleOverlay: () => Promise<void>;
  setOverlayInteractive: (interactive: boolean) => Promise<void>;
  dismissSwapToast: () => void;
}

export const useOutpickStore = create<OutpickStoreState>((set, get) => ({
  initialized: false,
  loading: false,
  error: null,
  activeTab: 'live',
  selectedGame: 'marvel-rivals',
  snapshot: null,
  settings: null,
  metaByGame: {},
  heroPoolByGame: {},
  matchesByGame: {},
  statsByGame: {},
  includeSimulatedInStats: true,
  scoutingProfiles: {},
  activeToastSwap: null,
  manualEvaluation: null,

  bootstrap: async () => {
    const client = getOutpickClient();
    set({ loading: true, error: null });

    try {
      const [snapshot, settings, mrMeta, owMeta] = await Promise.all([
        client.getStateSnapshot(),
        client.getSettings(),
        client.getGameMeta('marvel-rivals'),
        client.getGameMeta('overwatch'),
      ]);

      const selectedGame: GameId = snapshot.liveMatch.game ?? settings.defaultGame;

      const [mrPool, owPool, matches, stats] = await Promise.all([
        client.listHeroPool('marvel-rivals'),
        client.listHeroPool('overwatch'),
        client.listMatches({ game: selectedGame, includeSimulated: get().includeSimulatedInStats }),
        client.getPersonalStats({
          game: selectedGame,
          includeSimulated: get().includeSimulatedInStats,
        }),
      ]);

      set({
        initialized: true,
        loading: false,
        selectedGame,
        snapshot,
        settings,
        metaByGame: {
          'marvel-rivals': mrMeta,
          overwatch: owMeta,
        },
        heroPoolByGame: {
          'marvel-rivals': mrPool,
          overwatch: owPool,
        },
        matchesByGame: {
          [selectedGame]: matches,
        },
        statsByGame: {
          [selectedGame]: stats,
        },
        activeToastSwap: snapshot.evaluation?.latestSwap ?? null,
      });
    } catch (err) {
      set({
        initialized: true,
        loading: false,
        error: err instanceof Error ? err.message : 'Falha ao inicializar estado do Outpick.',
      });
    }

    const unsubState = client.onStateUpdated((nextSnapshot) => {
      const prevScene = get().snapshot?.liveMatch.scene;
      set((state) => ({
        snapshot: nextSnapshot,
        selectedGame: nextSnapshot.liveMatch.game ?? state.selectedGame,
      }));
      if (nextSnapshot.liveMatch.scene === 'post_match' && prevScene !== 'post_match') {
        void get().refreshHistoryAndStats(nextSnapshot.liveMatch.game ?? get().selectedGame);
      }
    });

    const unsubOverlay = client.onOverlayModeChanged((mode: OverlayModeState) => {
      set((state) =>
        state.snapshot
          ? { snapshot: { ...state.snapshot, overlayMode: mode } }
          : state,
      );
    });

    const unsubSwap = client.onEnemySwapToast((swap) => {
      set({ activeToastSwap: swap });
    });

    return () => {
      unsubState();
      unsubOverlay();
      unsubSwap();
    };
  },

  setActiveTab: (tab) => set({ activeTab: tab }),

  setSelectedGame: async (game) => {
    set({ selectedGame: game });
    await Promise.all([get().refreshHeroPool(game), get().refreshHistoryAndStats(game)]);
  },

  setIncludeSimulatedInStats: async (include) => {
    set({ includeSimulatedInStats: include });
    await get().refreshHistoryAndStats(get().selectedGame);
  },

  refreshHeroPool: async (gameArg) => {
    const game = gameArg ?? get().selectedGame;
    const pool = await getOutpickClient().listHeroPool(game);
    set((state) => ({
      heroPoolByGame: { ...state.heroPoolByGame, [game]: pool },
    }));
  },

  refreshHistoryAndStats: async (gameArg) => {
    const game = gameArg ?? get().selectedGame;
    const includeSimulated = get().includeSimulatedInStats;
    const client = getOutpickClient();
    const [matches, stats] = await Promise.all([
      client.listMatches({ game, includeSimulated, limit: 50 }),
      client.getPersonalStats({ game, includeSimulated }),
    ]);
    set((state) => ({
      matchesByGame: { ...state.matchesByGame, [game]: matches },
      statsByGame: { ...state.statsByGame, [game]: stats },
    }));
  },

  upsertHeroPool: async (entry) => {
    await getOutpickClient().upsertHeroPool(entry);
    await get().refreshHeroPool(entry.game);
    const snapshot = await getOutpickClient().getStateSnapshot();
    set({ snapshot });
  },

  removeHeroPool: async (game, heroId) => {
    await getOutpickClient().removeHeroPool(game, heroId);
    await get().refreshHeroPool(game);
    const snapshot = await getOutpickClient().getStateSnapshot();
    set({ snapshot });
  },

  deleteMatch: async (matchId) => {
    await getOutpickClient().deleteMatch(matchId);
    await get().refreshHistoryAndStats(get().selectedGame);
  },

  updateSettings: async (patch) => {
    const updated = await getOutpickClient().updateSettings(patch);
    const snapshot = await getOutpickClient().getStateSnapshot();
    set({ settings: updated, snapshot });
  },

  dispatchMock: async (action) => {
    const nextSnapshot = await getOutpickClient().dispatchMockAction(action);
    set((state) => ({
      snapshot: nextSnapshot,
      selectedGame: nextSnapshot.liveMatch.game ?? state.selectedGame,
      activeToastSwap: nextSnapshot.evaluation?.latestSwap ?? state.activeToastSwap,
    }));
    if (action.action === 'end_match') {
      await get().refreshHistoryAndStats(nextSnapshot.liveMatch.game ?? get().selectedGame);
    }
  },

  evaluateManual: async (input) => {
    const result = await getOutpickClient().evaluateManual(input);
    set({ manualEvaluation: result });
    return result;
  },

  fetchScoutingProfile: async (game, playerKey, displayName) => {
    const profile = await getOutpickClient().getPlayerProfile({ game, playerKey, displayName });
    set((state) => ({
      scoutingProfiles: {
        ...state.scoutingProfiles,
        [`${game}:${playerKey}`]: profile,
      },
    }));
  },

  toggleOverlay: async () => {
    const mode = await getOutpickClient().toggleOverlay();
    set((state) =>
      state.snapshot ? { snapshot: { ...state.snapshot, overlayMode: mode } } : state,
    );
  },

  setOverlayInteractive: async (interactive) => {
    const mode = await getOutpickClient().setOverlayInteractive(interactive);
    set((state) =>
      state.snapshot ? { snapshot: { ...state.snapshot, overlayMode: mode } } : state,
    );
  },

  dismissSwapToast: () => set({ activeToastSwap: null }),
}));
