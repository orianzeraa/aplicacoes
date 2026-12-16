import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';
import type { IGepProvider } from '../core/adapters/game-adapter.interface';
import { MarvelRivalsAdapter } from '../core/adapters/marvel-rivals/marvel-rivals.adapter';
import { OverwatchAdapter } from '../core/adapters/overwatch/overwatch.adapter';
import { GameEventBus } from '../core/bus/game-event-bus';
import { MetaLoader } from '../core/engine/meta-loader';
import { RecommendationEngine } from '../core/engine/recommendation.engine';
import { MockGepProvider } from '../core/mock/mock-gep.provider';
import { loadEnvConfig } from './config/env';
import { initializeDatabase } from './db/database';
import { OverwolfGepProvider } from './gep/overwolf-gep.provider';
import { MatchSessionManager } from './gep/session-manager';
import { registerIpcHandlers } from './ipc/register-handlers';
import { HttpCacheClient } from './services/http-cache.client';
import { MarvelRivalsApiService } from './services/marvel-rivals-api.service';
import { OverFastService } from './services/overfast.service';
import { ScoutingService } from './services/scouting.service';
import { HotkeyManager } from './windows/hotkey-manager';
import { WindowManager } from './windows/window-manager';

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
}

async function bootstrap(): Promise<void> {
  const env = loadEnvConfig();
  const dbPath = join(app.getPath('userData'), 'outpick.db');
  const db = initializeDatabase(dbPath);
  const metaLoader = new MetaLoader();
  const engine = new RecommendationEngine(metaLoader);

  const httpCache = new HttpCacheClient(db.apiCache);
  const overfastService = new OverFastService(httpCache);
  const marvelRivalsApiService = new MarvelRivalsApiService(
    httpCache,
    () => db.settings.get().marvelRivalsApiKey ?? env.MARVEL_RIVALS_API_KEY ?? null,
  );
  const scoutingService = new ScoutingService(overfastService, marvelRivalsApiService);

  const mrAdapter = new MarvelRivalsAdapter(metaLoader.loadGameMeta('marvel-rivals'));
  const owAdapter = new OverwatchAdapter(metaLoader.loadGameMeta('overwatch'));
  const adapters = [mrAdapter, owAdapter];

  const bus = new GameEventBus(adapters);

  // Alterna entre Mock GEP (dev) e Overwolf GEP real via OUTPICK_GEP_MODE
  const mockProvider = env.OUTPICK_GEP_MODE === 'mock' ? new MockGepProvider(metaLoader) : null;
  const activeProvider: IGepProvider =
    mockProvider ?? new OverwolfGepProvider({ adapters });

  await bus.attachProvider(activeProvider);

  const initialSettings = db.settings.get();
  let sessionManager: MatchSessionManager | null = null;

  const windowManager = new WindowManager(
    env,
    {
      visible: initialSettings.overlayEnabled,
      interactive: false,
      opacity: initialSettings.overlayOpacity,
    },
    (mode) => {
      sessionManager?.setOverlayMode(mode);
    },
  );

  sessionManager = new MatchSessionManager({
    runtimeMode: env.OUTPICK_RUNTIME,
    gepMode: env.OUTPICK_GEP_MODE,
    bus,
    db,
    engine,
    mockProvider,
    broadcaster: windowManager,
  });

  const hotkeyManager = new HotkeyManager();
  const bindHotkeys = (bindings: { toggleOverlay: string; toggleInteractive: string }) => {
    hotkeyManager.applyBindings(bindings, {
      onToggleOverlay: () => {
        windowManager.overlay.toggleVisibility();
      },
      onToggleInteractive: () => {
        windowManager.overlay.toggleInteractive();
      },
    });
  };

  sessionManager.start();
  registerIpcHandlers({
    db,
    metaLoader,
    engine,
    sessionManager,
    scoutingService,
    overlayController: windowManager.overlay,
    onHotkeysChanged: bindHotkeys,
  });

  windowManager.createMainWindow();
  await windowManager.initializeOverlay();
  bindHotkeys({
    toggleOverlay: initialSettings.hotkeyToggleOverlay,
    toggleInteractive: initialSettings.hotkeyToggleInteractive,
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      windowManager.createMainWindow();
    }
  });

  app.on('will-quit', () => {
    hotkeyManager.dispose();
  });

  app.on('before-quit', () => {
    sessionManager?.stop();
    void activeProvider.stop();
    windowManager.closeAll();
    db.close();
  });
}

void app.whenReady().then(bootstrap);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
