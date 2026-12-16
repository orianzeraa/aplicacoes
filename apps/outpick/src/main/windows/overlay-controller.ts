import { resolve } from 'node:path';
import { app, BrowserWindow, screen } from 'electron';
import { MARVEL_RIVALS_GAME_ID } from '../../core/adapters/marvel-rivals/marvel-rivals.constants';
import {
  OVERWATCH_GAME_ID,
  OVERWATCH_KR_GAME_ID,
} from '../../core/adapters/overwatch/overwatch.constants';
import { IPC_CHANNELS } from '../../shared/ipc/channels';
import type { OverlayModeState } from '../../shared/ipc/contracts';
import type { AppEnvConfig } from '../config/env';
import {
  getOverwolfPackages,
  type OwOverlayPackageLike,
} from '../gep/overwolf-runtime.types';

/** Valores oficiais de PassthroughType do pacote overlay do ow-electron */
const OW_PASSTHROUGH_NO = 1;
const OW_PASSTHROUGH_YES = 2;

export class OverlayController {
  private window: BrowserWindow | null = null;
  private owOverlay: OwOverlayPackageLike | null = null;
  private state: OverlayModeState;
  private readonly onModeChanged?: (mode: OverlayModeState) => void;

  constructor(
    private readonly env: AppEnvConfig,
    initialState: OverlayModeState,
    onModeChanged?: (mode: OverlayModeState) => void,
  ) {
    this.state = { ...initialState };
    this.onModeChanged = onModeChanged;
  }

  getMode(): OverlayModeState {
    return { ...this.state };
  }

  getWindow(): BrowserWindow | null {
    return this.window;
  }

  /**
   * Inicializa a janela de overlay:
   * - Em `ow-electron` (Windows): registra jogos suportados no pacote oficial `overlay`
   *   e injeta uma `OverlayBrowserWindow` nativa quando o jogo inicia.
   * - Em `electron` padrão (desenvolvimento/segundo monitor): cria uma `BrowserWindow`
   *   transparente, Always-on-Top e Click-Through por padrão.
   */
  async initialize(): Promise<void> {
    if (this.env.OUTPICK_RUNTIME === 'ow-electron') {
      const packages = getOverwolfPackages(app);
      if (packages) {
        const bindOwOverlay = (overlay: OwOverlayPackageLike) => {
          this.owOverlay = overlay;
          overlay.registerGames({
            gamesIds: [MARVEL_RIVALS_GAME_ID, OVERWATCH_GAME_ID, OVERWATCH_KR_GAME_ID],
          });

          overlay.on('game-launched', (event: { inject: () => void }) => {
            event.inject();
          });

          overlay.on('game-injected', () => {
            void this.createOwOverlayWindow();
          });
        };

        if (packages.overlay) {
          bindOwOverlay(packages.overlay);
          return;
        }

        packages.on('ready', (_event: unknown, pkgName: string) => {
          if (pkgName === 'overlay' && packages.overlay) {
            bindOwOverlay(packages.overlay);
          }
        });
        return;
      }
    }

    this.createStandardOverlayWindow();
  }

  toggleVisibility(): OverlayModeState {
    return this.setVisibility(!this.state.visible);
  }

  setVisibility(visible: boolean): OverlayModeState {
    this.state = { ...this.state, visible };

    if (this.window && !this.window.isDestroyed()) {
      if (visible) {
        // showInactive garante que nunca roube o foco do jogo
        this.window.showInactive();
      } else {
        this.window.hide();
      }
    }

    this.notifyModeChanged();
    return this.getMode();
  }

  toggleInteractive(): OverlayModeState {
    return this.setInteractive(!this.state.interactive);
  }

  setInteractive(interactive: boolean): OverlayModeState {
    this.state = { ...this.state, interactive };

    if (this.window && !this.window.isDestroyed()) {
      if (interactive) {
        this.window.setIgnoreMouseEvents(false);
        this.window.setFocusable(true);
        if (this.state.visible) {
          this.window.show();
          this.window.focus();
        }
        this.owOverlay?.enterExclusiveMode?.();
      } else {
        this.window.setIgnoreMouseEvents(true, { forward: true });
        this.window.setFocusable(false);
        this.owOverlay?.exitExclusiveMode?.();
      }
    }

    this.notifyModeChanged();
    return this.getMode();
  }

  setOpacity(opacity: number): OverlayModeState {
    const clamped = Math.max(0.3, Math.min(1, opacity));
    this.state = { ...this.state, opacity: clamped };
    this.notifyModeChanged();
    return this.getMode();
  }

  close(): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.close();
      this.window = null;
    }
  }

  private async createOwOverlayWindow(): Promise<void> {
    if (!this.owOverlay || (this.window && !this.window.isDestroyed())) return;

    const preloadPath = resolve(__dirname, '../../preload/index.js');
    const display = screen.getPrimaryDisplay();

    const owWindow = await this.owOverlay.createWindow({
      name: 'outpick-in-game-overlay',
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
      transparent: true,
      frame: false,
      resizable: false,
      skipTaskbar: true,
      passthrough: this.state.interactive ? OW_PASSTHROUGH_NO : OW_PASSTHROUGH_YES,
      // HUD leve com atualizações discretas: software output evita disputa com GPU do jogo
      disableHardwareAcceleration: true,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.window = owWindow.window;
    this.attachOverlayContent(this.window);
  }

  private createStandardOverlayWindow(): void {
    if (this.window && !this.window.isDestroyed()) return;

    const preloadPath = resolve(__dirname, '../../preload/index.js');
    const display = screen.getPrimaryDisplay();

    const win = new BrowserWindow({
      x: display.workArea.x,
      y: display.workArea.y,
      width: display.workArea.width,
      height: display.workArea.height,
      transparent: true,
      frame: false,
      resizable: false,
      movable: false,
      hasShadow: false,
      skipTaskbar: true,
      focusable: false,
      alwaysOnTop: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setIgnoreMouseEvents(true, { forward: true });

    this.window = win;
    this.attachOverlayContent(win);

    win.once('ready-to-show', () => {
      if (this.state.visible && !win.isDestroyed()) {
        win.showInactive();
      }
    });
  }

  private attachOverlayContent(win: BrowserWindow): void {
    if (this.env.OUTPICK_RENDERER_URL) {
      void win.loadURL(`${this.env.OUTPICK_RENDERER_URL}/overlay.html`);
    } else {
      const htmlPath = resolve(__dirname, '../../../dist-renderer/overlay.html');
      void win.loadFile(htmlPath);
    }

    win.on('closed', () => {
      this.window = null;
    });
  }

  private notifyModeChanged(): void {
    const mode = this.getMode();
    if (this.window && !this.window.isDestroyed()) {
      this.window.webContents.send(IPC_CHANNELS.PUSH_OVERLAY_MODE_CHANGED, mode);
    }
    this.onModeChanged?.(mode);
  }
}
