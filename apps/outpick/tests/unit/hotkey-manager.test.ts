import { describe, expect, it, vi } from 'vitest';
import {
  HotkeyManager,
  type GlobalShortcutApi,
} from '../../src/main/windows/hotkey-manager';

vi.mock('electron', () => ({
  globalShortcut: {
    register: vi.fn(() => true),
    unregister: vi.fn(),
    unregisterAll: vi.fn(),
  },
}));

describe('HotkeyManager (Atalhos Globais do Overlay)', () => {
  it('registra Alt+X e Alt+I, dispara callbacks e refaz o binding ao alterar configurações', () => {
    const callbacksByKey = new Map<string, () => void>();
    const fakeShortcut: GlobalShortcutApi = {
      register: vi.fn((acc, cb) => {
        callbacksByKey.set(acc, cb);
        return true;
      }),
      unregister: vi.fn((acc) => {
        callbacksByKey.delete(acc);
      }),
      unregisterAll: vi.fn(() => {
        callbacksByKey.clear();
      }),
    };

    const manager = new HotkeyManager(fakeShortcut);
    const onToggleOverlay = vi.fn();
    const onToggleInteractive = vi.fn();

    const first = manager.applyBindings(
      { toggleOverlay: 'Alt+X', toggleInteractive: 'Alt+I' },
      { onToggleOverlay, onToggleInteractive },
    );

    expect(first.toggleOverlayRegistered).toBe(true);
    expect(first.toggleInteractiveRegistered).toBe(true);

    callbacksByKey.get('Alt+X')?.();
    callbacksByKey.get('Alt+I')?.();
    expect(onToggleOverlay).toHaveBeenCalledTimes(1);
    expect(onToggleInteractive).toHaveBeenCalledTimes(1);

    // Atualiza atalhos e verifica remoção dos antigos
    manager.applyBindings(
      { toggleOverlay: 'Alt+O', toggleInteractive: 'Alt+P' },
      { onToggleOverlay, onToggleInteractive },
    );

    expect(fakeShortcut.unregister).toHaveBeenCalledWith('Alt+X');
    expect(fakeShortcut.unregister).toHaveBeenCalledWith('Alt+I');
    expect(callbacksByKey.has('Alt+O')).toBe(true);
    expect(callbacksByKey.has('Alt+P')).toBe(true);

    manager.dispose();
    expect(callbacksByKey.size).toBe(0);
  });

  it('evita conflito quando os dois atalhos são iguais', () => {
    const fakeShortcut: GlobalShortcutApi = {
      register: vi.fn(() => true),
      unregister: vi.fn(),
      unregisterAll: vi.fn(),
    };

    const manager = new HotkeyManager(fakeShortcut);
    const result = manager.applyBindings(
      { toggleOverlay: 'Alt+X', toggleInteractive: 'alt+x' },
      { onToggleOverlay: () => {}, onToggleInteractive: () => {} },
    );

    expect(result.toggleOverlayRegistered).toBe(true);
    expect(result.toggleInteractiveRegistered).toBe(false);
    expect(fakeShortcut.register).toHaveBeenCalledTimes(1);
  });
});
