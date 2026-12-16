import { resolve } from 'node:path';
import { BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc/channels';
import type { AppStateSnapshot, OverlayModeState } from '../../shared/ipc/contracts';
import type { EnemySwapEvent } from '../../shared/schemas/engine.schema';
import type { AppEnvConfig } from '../config/env';
import type { SessionBroadcaster } from '../gep/session-manager';
import { OverlayController } from './overlay-controller';

export class WindowManager implements SessionBroadcaster {
  private mainWindow: BrowserWindow | null = null;
  readonly overlay: OverlayController;

  constructor(
    private readonly env: AppEnvConfig,
    initialOverlayMode: OverlayModeState,
    onOverlayModeChanged?: (mode: OverlayModeState) => void,
  ) {
    this.overlay = new OverlayController(env, initialOverlayMode, (mode) => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send(IPC_CHANNELS.PUSH_OVERLAY_MODE_CHANGED, mode);
      }
      onOverlayModeChanged?.(mode);
    });
  }

  createMainWindow(): BrowserWindow {
    const preloadPath = resolve(__dirname, '../../preload/index.js');

    this.mainWindow = new BrowserWindow({
      width: 1320,
      height: 840,
      minWidth: 1024,
      minHeight: 680,
      backgroundColor: '#0B0E14',
      title: 'Outpick — Assistente Tático',
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    if (this.env.OUTPICK_RENDERER_URL) {
      void this.mainWindow.loadURL(`${this.env.OUTPICK_RENDERER_URL}/index.html`);
    } else {
      const htmlPath = resolve(__dirname, '../../../dist-renderer/index.html');
      void this.mainWindow.loadFile(htmlPath);
    }

    this.mainWindow.on('closed', () => {
      this.mainWindow = null;
    });

    return this.mainWindow;
  }

  async initializeOverlay(): Promise<void> {
    await this.overlay.initialize();
  }

  broadcastState(snapshot: AppStateSnapshot): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC_CHANNELS.PUSH_STATE_UPDATED, snapshot);
    }
    const overlayWin = this.overlay.getWindow();
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.webContents.send(IPC_CHANNELS.PUSH_STATE_UPDATED, snapshot);
    }
  }

  broadcastSwapToast(swap: EnemySwapEvent): void {
    const overlayWin = this.overlay.getWindow();
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.webContents.send(IPC_CHANNELS.PUSH_ENEMY_SWAP_TOAST, swap);
    }
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC_CHANNELS.PUSH_ENEMY_SWAP_TOAST, swap);
    }
  }

  closeAll(): void {
    this.overlay.close();
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.close();
    }
  }
}
