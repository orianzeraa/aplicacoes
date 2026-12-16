import { globalShortcut } from 'electron';

export interface GlobalShortcutApi {
  register(accelerator: string, callback: () => void): boolean;
  unregister(accelerator: string): void;
  unregisterAll(): void;
}

export interface HotkeyBindings {
  toggleOverlay: string;
  toggleInteractive: string;
}

export interface HotkeyCallbacks {
  onToggleOverlay: () => void;
  onToggleInteractive: () => void;
}

export interface HotkeyRegistrationResult {
  toggleOverlayRegistered: boolean;
  toggleInteractiveRegistered: boolean;
}

/**
 * Gerencia atalhos globais configuráveis do Outpick:
 * - Padrão `Alt+X`: Mostrar / Ocultar overlay inteiro
 * - Padrão `Alt+I`: Alternar Click-Through (jogando) ↔ Interativo (editar layout)
 */
export class HotkeyManager {
  private readonly shortcutApi: GlobalShortcutApi;
  private registeredAccelerators: string[] = [];

  constructor(shortcutApi: GlobalShortcutApi = globalShortcut) {
    this.shortcutApi = shortcutApi;
  }

  applyBindings(bindings: HotkeyBindings, callbacks: HotkeyCallbacks): HotkeyRegistrationResult {
    this.unregisterCurrent();

    const toggleOverlay = bindings.toggleOverlay.trim();
    const toggleInteractive = bindings.toggleInteractive.trim();

    let toggleOverlayRegistered = false;
    let toggleInteractiveRegistered = false;

    if (toggleOverlay) {
      try {
        toggleOverlayRegistered = this.shortcutApi.register(toggleOverlay, () => {
          callbacks.onToggleOverlay();
        });
        if (toggleOverlayRegistered) {
          this.registeredAccelerators.push(toggleOverlay);
        }
      } catch {
        toggleOverlayRegistered = false;
      }
    }

    if (toggleInteractive && toggleInteractive.toLowerCase() !== toggleOverlay.toLowerCase()) {
      try {
        toggleInteractiveRegistered = this.shortcutApi.register(toggleInteractive, () => {
          callbacks.onToggleInteractive();
        });
        if (toggleInteractiveRegistered) {
          this.registeredAccelerators.push(toggleInteractive);
        }
      } catch {
        toggleInteractiveRegistered = false;
      }
    }

    return {
      toggleOverlayRegistered,
      toggleInteractiveRegistered,
    };
  }

  unregisterCurrent(): void {
    for (const acc of this.registeredAccelerators) {
      try {
        this.shortcutApi.unregister(acc);
      } catch {
        // Ignora caso o acelerador já não esteja registrado
      }
    }
    this.registeredAccelerators = [];
  }

  dispose(): void {
    this.unregisterCurrent();
  }
}
