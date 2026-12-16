import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/ipc/channels';
import type {
  AppStateSnapshot,
  MockAction,
  OutpickBridgeApi,
  OverlayModeState,
} from '../shared/ipc/contracts';
import type { GameId } from '../shared/schemas/common.schema';
import type { EnemySwapEvent, ManualEvaluationInput } from '../shared/schemas/engine.schema';
import type {
  HeroPoolUpsert,
  OverlayWidgetsConfig,
  UserSettingsUpdate,
} from '../shared/schemas/settings.schema';

const outpickApi: OutpickBridgeApi = {
  getStateSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.STATE_GET_SNAPSHOT),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
  updateSettings: (patch: UserSettingsUpdate) =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
  listHeroPool: (game: GameId) => ipcRenderer.invoke(IPC_CHANNELS.POOL_LIST, game),
  upsertHeroPool: (entry: HeroPoolUpsert) => ipcRenderer.invoke(IPC_CHANNELS.POOL_UPSERT, entry),
  removeHeroPool: (game: GameId, heroId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.POOL_REMOVE, { game, heroId }),
  listMatches: (params) => ipcRenderer.invoke(IPC_CHANNELS.MATCHES_LIST, params),
  getPersonalStats: (params) => ipcRenderer.invoke(IPC_CHANNELS.MATCHES_GET_STATS, params),
  deleteMatch: (matchId: number) => ipcRenderer.invoke(IPC_CHANNELS.MATCHES_DELETE, matchId),
  getGameMeta: (game: GameId) => ipcRenderer.invoke(IPC_CHANNELS.META_GET_GAME_DATA, game),
  evaluateManual: (input: ManualEvaluationInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.ENGINE_EVALUATE_MANUAL, input),
  getPlayerProfile: (params) => ipcRenderer.invoke(IPC_CHANNELS.SCOUTING_GET_PROFILE, params),
  toggleOverlay: () => ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_TOGGLE),
  setOverlayInteractive: (interactive: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_SET_INTERACTIVE, interactive),
  saveOverlayLayout: (widgets: OverlayWidgetsConfig) =>
    ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_SAVE_LAYOUT, widgets),
  dispatchMockAction: (action: MockAction) =>
    ipcRenderer.invoke(IPC_CHANNELS.MOCK_DISPATCH, action),

  onStateUpdated: (listener: (snapshot: AppStateSnapshot) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, snapshot: AppStateSnapshot) => {
      listener(snapshot);
    };
    ipcRenderer.on(IPC_CHANNELS.PUSH_STATE_UPDATED, wrapped);
    return () => {
      ipcRenderer.off(IPC_CHANNELS.PUSH_STATE_UPDATED, wrapped);
    };
  },

  onOverlayModeChanged: (listener: (mode: OverlayModeState) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, mode: OverlayModeState) => {
      listener(mode);
    };
    ipcRenderer.on(IPC_CHANNELS.PUSH_OVERLAY_MODE_CHANGED, wrapped);
    return () => {
      ipcRenderer.off(IPC_CHANNELS.PUSH_OVERLAY_MODE_CHANGED, wrapped);
    };
  },

  onEnemySwapToast: (listener: (swap: EnemySwapEvent) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, swap: EnemySwapEvent) => {
      listener(swap);
    };
    ipcRenderer.on(IPC_CHANNELS.PUSH_ENEMY_SWAP_TOAST, wrapped);
    return () => {
      ipcRenderer.off(IPC_CHANNELS.PUSH_ENEMY_SWAP_TOAST, wrapped);
    };
  },
};

contextBridge.exposeInMainWorld('outpick', outpickApi);
