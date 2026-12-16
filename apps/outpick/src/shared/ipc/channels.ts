export const IPC_CHANNELS = {
  STATE_GET_SNAPSHOT: 'outpick:state:get-snapshot',
  SETTINGS_GET: 'outpick:settings:get',
  SETTINGS_UPDATE: 'outpick:settings:update',
  POOL_LIST: 'outpick:pool:list',
  POOL_UPSERT: 'outpick:pool:upsert',
  POOL_REMOVE: 'outpick:pool:remove',
  MATCHES_LIST: 'outpick:matches:list',
  MATCHES_GET_STATS: 'outpick:matches:get-stats',
  MATCHES_DELETE: 'outpick:matches:delete',
  META_GET_GAME_DATA: 'outpick:meta:get-game-data',
  ENGINE_EVALUATE_MANUAL: 'outpick:engine:evaluate-manual',
  SCOUTING_GET_PROFILE: 'outpick:scouting:get-player-profile',
  OVERLAY_TOGGLE: 'outpick:overlay:toggle',
  OVERLAY_SET_INTERACTIVE: 'outpick:overlay:set-interactive',
  OVERLAY_SAVE_LAYOUT: 'outpick:overlay:save-layout',
  MOCK_DISPATCH: 'outpick:mock:dispatch',

  // Server Push (Main -> Renderers)
  PUSH_STATE_UPDATED: 'outpick:push:state-updated',
  PUSH_OVERLAY_MODE_CHANGED: 'outpick:push:overlay-mode-changed',
  PUSH_ENEMY_SWAP_TOAST: 'outpick:push:enemy-swap-toast',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
