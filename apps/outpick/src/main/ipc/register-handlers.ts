import { ipcMain } from 'electron';
import { z } from 'zod';
import type { MetaLoader } from '../../core/engine/meta-loader';
import type { RecommendationEngine } from '../../core/engine/recommendation.engine';
import { IPC_CHANNELS } from '../../shared/ipc/channels';
import { MockActionSchema } from '../../shared/ipc/contracts';
import { GameIdSchema } from '../../shared/schemas/common.schema';
import { ManualEvaluationInputSchema } from '../../shared/schemas/engine.schema';
import { PlayerScoutingProfileSchema } from '../../shared/schemas/external-api.schema';
import {
  HeroPoolUpsertSchema,
  OverlayWidgetsConfigSchema,
  UserSettingsUpdateSchema,
} from '../../shared/schemas/settings.schema';
import type { OutpickDatabase } from '../db/database';
import type { MatchSessionManager } from '../gep/session-manager';
import type { ScoutingService } from '../services/scouting.service';
import type { OverlayController } from '../windows/overlay-controller';

export interface IpcHandlerDeps {
  db: OutpickDatabase;
  metaLoader: MetaLoader;
  engine: RecommendationEngine;
  sessionManager: MatchSessionManager;
  scoutingService?: ScoutingService;
  overlayController?: OverlayController;
  onHotkeysChanged?: (bindings: { toggleOverlay: string; toggleInteractive: string }) => void;
}

export function registerIpcHandlers(deps: IpcHandlerDeps): void {
  ipcMain.handle(IPC_CHANNELS.STATE_GET_SNAPSHOT, () => deps.sessionManager.getSnapshot());

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => deps.db.settings.get());

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_event, rawPatch: unknown) => {
    const patch = UserSettingsUpdateSchema.parse(rawPatch);
    const updated = deps.db.settings.update(patch);

    if (deps.overlayController) {
      deps.overlayController.setVisibility(updated.overlayEnabled);
      deps.overlayController.setOpacity(updated.overlayOpacity);
    } else {
      deps.sessionManager.setOverlayMode({
        visible: updated.overlayEnabled,
        opacity: updated.overlayOpacity,
      });
    }

    if (patch.hotkeyToggleOverlay || patch.hotkeyToggleInteractive) {
      deps.onHotkeysChanged?.({
        toggleOverlay: updated.hotkeyToggleOverlay,
        toggleInteractive: updated.hotkeyToggleInteractive,
      });
    }

    deps.sessionManager.recalculate();
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.POOL_LIST, (_event, rawGame: unknown) => {
    const game = GameIdSchema.parse(rawGame);
    return deps.db.heroPool.listByGame(game);
  });

  ipcMain.handle(IPC_CHANNELS.POOL_UPSERT, (_event, rawEntry: unknown) => {
    const entry = HeroPoolUpsertSchema.parse(rawEntry);
    const saved = deps.db.heroPool.upsert(entry);
    deps.sessionManager.recalculate();
    return saved;
  });

  ipcMain.handle(IPC_CHANNELS.POOL_REMOVE, (_event, rawParams: unknown) => {
    const params = z
      .object({ game: GameIdSchema, heroId: z.string().min(1) })
      .parse(rawParams);
    deps.db.heroPool.remove(params.game, params.heroId);
    deps.sessionManager.recalculate();
  });

  ipcMain.handle(IPC_CHANNELS.MATCHES_LIST, (_event, rawParams: unknown) => {
    const params = z
      .object({
        game: GameIdSchema,
        includeSimulated: z.boolean().optional(),
        limit: z.number().int().positive().max(200).optional(),
      })
      .parse(rawParams);
    return deps.db.matches.list(params);
  });

  ipcMain.handle(IPC_CHANNELS.MATCHES_GET_STATS, (_event, rawParams: unknown) => {
    const params = z
      .object({
        game: GameIdSchema,
        includeSimulated: z.boolean().optional(),
      })
      .parse(rawParams);
    return deps.db.matches.getPersonalStats(params);
  });

  ipcMain.handle(IPC_CHANNELS.MATCHES_DELETE, (_event, rawMatchId: unknown) => {
    const matchId = z.number().int().positive().parse(rawMatchId);
    deps.db.matches.delete(matchId);
  });

  ipcMain.handle(IPC_CHANNELS.META_GET_GAME_DATA, (_event, rawGame: unknown) => {
    const game = GameIdSchema.parse(rawGame);
    return deps.metaLoader.loadGameMeta(game).bundle;
  });

  ipcMain.handle(IPC_CHANNELS.ENGINE_EVALUATE_MANUAL, (_event, rawInput: unknown) => {
    const input = ManualEvaluationInputSchema.parse(rawInput);
    const settings = deps.db.settings.get();
    const userPool = deps.db.heroPool.listByGame(input.game);
    return deps.engine.evaluateManual(input, {
      weights: settings.scoringWeights,
      poolBoostMultiplier: settings.poolBoostMultiplier,
      userPool,
    });
  });

  ipcMain.handle(IPC_CHANNELS.SCOUTING_GET_PROFILE, async (_event, rawParams: unknown) => {
    const params = z
      .object({
        game: GameIdSchema,
        playerKey: z.string().min(1),
        displayName: z.string().min(1),
      })
      .parse(rawParams);

    if (deps.scoutingService) {
      return deps.scoutingService.getPlayerProfile(params);
    }

    return PlayerScoutingProfileSchema.parse({
      game: params.game,
      playerKey: params.playerKey,
      displayName: params.displayName,
      visibility: 'unavailable',
      fromCache: false,
      fetchedAt: Date.now(),
      note: 'Serviço de scouting indisponível.',
    });
  });

  ipcMain.handle(IPC_CHANNELS.OVERLAY_TOGGLE, () => {
    if (deps.overlayController) {
      return deps.overlayController.toggleVisibility();
    }
    const current = deps.sessionManager.getSnapshot().overlayMode;
    return deps.sessionManager.setOverlayMode({ visible: !current.visible });
  });

  ipcMain.handle(IPC_CHANNELS.OVERLAY_SET_INTERACTIVE, (_event, rawInteractive: unknown) => {
    const interactive = z.boolean().parse(rawInteractive);
    if (deps.overlayController) {
      return deps.overlayController.setInteractive(interactive);
    }
    return deps.sessionManager.setOverlayMode({ interactive });
  });

  ipcMain.handle(IPC_CHANNELS.OVERLAY_SAVE_LAYOUT, (_event, rawWidgets: unknown) => {
    const overlayWidgets = OverlayWidgetsConfigSchema.parse(rawWidgets);
    return deps.db.settings.update({ overlayWidgets });
  });

  ipcMain.handle(IPC_CHANNELS.MOCK_DISPATCH, (_event, rawAction: unknown) => {
    const action = MockActionSchema.parse(rawAction);
    return deps.sessionManager.dispatchMockAction(action);
  });
}
