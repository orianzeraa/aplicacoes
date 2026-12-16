import type { EventEmitter } from 'node:events';
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron';

/**
 * Contratos estruturais espelhados diretamente de
 * `node_modules/@overwolf/ow-electron-packages-types/types.d.ts`
 * para permitir compilação limpa tanto em Electron padrão quanto em `@overwolf/ow-electron`.
 */

export interface OwGepGameLaunchEvent {
  enable: () => void;
}

export interface OwGepRawGameEvent {
  gameId: number;
  feature: string;
  key: string;
  value: unknown;
}

export interface OwGepRawInfoUpdate extends OwGepRawGameEvent {
  category: string;
}

export interface OwGepPackageLike extends EventEmitter {
  setRequiredFeatures(gameId: number, features: string[] | undefined): Promise<void>;
  getFeatures?(gameId: number): Promise<string[]>;
  getInfo?(gameId: number): Promise<unknown>;
}

export interface OwOverlayWindowLike {
  window: BrowserWindow;
  overlayOptions?: {
    passthrough?: number;
  };
}

export interface OwOverlayPackageLike extends EventEmitter {
  registerGames(filter: { gamesIds: number[]; includeUnsupported?: boolean }): void;
  createWindow(
    options: BrowserWindowConstructorOptions & {
      name: string;
      passthrough?: number;
      zOrder?: number;
      disableHardwareAcceleration?: boolean;
    },
  ): Promise<OwOverlayWindowLike>;
  enterExclusiveMode?(options?: { backgroundColor?: string; opacity?: number }): void;
  exitExclusiveMode?(): void;
}

export interface OwPackagesManagerLike extends EventEmitter {
  gep?: OwGepPackageLike;
  overlay?: OwOverlayPackageLike;
}

export interface OverwolfAppExtension {
  overwolf?: {
    packages?: OwPackagesManagerLike;
    disableAnonymousAnalytics?: () => void;
  };
}

export function getOverwolfPackages(electronApp: unknown): OwPackagesManagerLike | null {
  const maybe = electronApp as OverwolfAppExtension | undefined;
  return maybe?.overwolf?.packages ?? null;
}
