import { app } from 'electron';
import type {
  GameAdapter,
  GepProviderListeners,
  IGepProvider,
} from '../../core/adapters/game-adapter.interface';
import {
  getOverwolfPackages,
  type OwGepGameLaunchEvent,
  type OwGepPackageLike,
  type OwGepRawGameEvent,
  type OwGepRawInfoUpdate,
  type OwPackagesManagerLike,
} from './overwolf-runtime.types';

export interface OverwolfGepProviderOptions {
  adapters: GameAdapter[];
  packagesManager?: OwPackagesManagerLike | null;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
}

/**
 * Integração oficial com o Overwolf Game Events Provider (GEP) via `ow-electron`.
 * Alternável via OUTPICK_GEP_MODE=gep sem qualquer alteração no motor ou na UI.
 *
 * Conformidade Anti-Cheat / ToS:
 * - Usa exclusivamente os eventos autorizados pelo GEP para Marvel Rivals (24890) e Overwatch (10844).
 * - Nunca lê memória RAM, nunca injeta DLLs próprias e nunca estima ultimates inimigas.
 */
export class OverwolfGepProvider implements IGepProvider {
  readonly mode = 'gep' as const;

  private readonly adapterByGameId = new Map<number, GameAdapter>();
  private readonly logger: Pick<Console, 'info' | 'warn' | 'error'>;
  private readonly injectedPackagesManager?: OwPackagesManagerLike | null;

  private listeners: GepProviderListeners | null = null;
  private packages: OwPackagesManagerLike | null = null;
  private gep: OwGepPackageLike | null = null;
  private activeGameId: number | null = null;
  private boundGepHandlers = false;

  constructor(options: OverwolfGepProviderOptions) {
    this.logger = options.logger ?? console;
    this.injectedPackagesManager = options.packagesManager;

    for (const adapter of options.adapters) {
      for (const gameId of adapter.supportedGepGameIds) {
        this.adapterByGameId.set(gameId, adapter);
      }
    }
  }

  start(listeners: GepProviderListeners): void {
    this.listeners = listeners;
    this.packages =
      this.injectedPackagesManager !== undefined
        ? this.injectedPackagesManager
        : getOverwolfPackages(app);

    if (!this.packages) {
      this.logger.warn(
        '[Outpick GEP] Runtime ow-electron não detectado (app.overwolf.packages ausente). Use OUTPICK_GEP_MODE=mock no Electron padrão ou inicie via ow-electron no Windows.',
      );
      return;
    }

    if (this.packages.gep) {
      this.bindGep(this.packages.gep);
    }

    this.packages.on('ready', this.handlePackageReady);
  }

  stop(): void {
    if (this.packages) {
      this.packages.off('ready', this.handlePackageReady);
    }
    if (this.gep && this.boundGepHandlers) {
      this.gep.off('game-detected', this.handleGameDetected);
      this.gep.off('game-exit', this.handleGameExit);
      this.gep.off('new-info-update', this.handleInfoUpdate);
      this.gep.off('new-game-event', this.handleGameEvent);
      this.gep.off('elevated-privileges-required', this.handleElevatedPrivileges);
      this.gep.off('error', this.handleGepError);
      this.boundGepHandlers = false;
    }

    if (this.activeGameId !== null) {
      this.listeners?.onGameClosed(this.activeGameId);
      this.activeGameId = null;
    }

    this.gep = null;
    this.packages = null;
    this.listeners = null;
  }

  private readonly handlePackageReady = (_event: unknown, packageName: string): void => {
    if (packageName !== 'gep' || !this.packages?.gep) return;
    this.bindGep(this.packages.gep);
  };

  private bindGep(gep: OwGepPackageLike): void {
    if (this.boundGepHandlers) return;
    this.gep = gep;
    this.boundGepHandlers = true;

    gep.on('game-detected', this.handleGameDetected);
    gep.on('game-exit', this.handleGameExit);
    gep.on('new-info-update', this.handleInfoUpdate);
    gep.on('new-game-event', this.handleGameEvent);
    gep.on('elevated-privileges-required', this.handleElevatedPrivileges);
    gep.on('error', this.handleGepError);

    this.logger.info('[Outpick GEP] Pacote Overwolf GEP conectado e pronto.');
  }

  private readonly handleGameDetected = (
    event: OwGepGameLaunchEvent,
    gameId: number,
    name: string,
  ): void => {
    const adapter = this.adapterByGameId.get(gameId);
    if (!adapter) {
      return;
    }

    this.logger.info(`[Outpick GEP] Jogo suportado detectado: ${name} (ID ${gameId}).`);
    event.enable();
    this.activeGameId = gameId;
    this.listeners?.onGameLaunched(gameId, { isSimulated: false });

    const requiredFeatures = [...adapter.requiredGepFeatures];
    void this.registerFeaturesWithRetry(gameId, requiredFeatures);
  };

  private async registerFeaturesWithRetry(gameId: number, features: string[]): Promise<void> {
    if (!this.gep) return;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        await this.gep.setRequiredFeatures(gameId, features);
        this.logger.info(
          `[Outpick GEP] Features registradas para jogo ${gameId}: ${features.join(', ')}`,
        );
        return;
      } catch (err) {
        this.logger.warn(
          `[Outpick GEP] Tentativa ${attempt}/3 falhou ao registrar features para ${gameId}:`,
          err,
        );
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
    }
  }

  private readonly handleGameExit = (_event: unknown, gameId: number): void => {
    if (!this.adapterByGameId.has(gameId)) return;
    if (this.activeGameId === gameId) {
      this.activeGameId = null;
    }
    this.listeners?.onGameClosed(gameId);
  };

  private readonly handleInfoUpdate = (
    _event: unknown,
    gameId: number,
    data: OwGepRawInfoUpdate,
  ): void => {
    if (!this.adapterByGameId.has(gameId) || !data) return;
    this.listeners?.onInfoUpdate({
      gameId,
      feature: data.feature,
      category: data.category,
      key: data.key,
      value: data.value,
      timestamp: Date.now(),
    });
  };

  private readonly handleGameEvent = (
    _event: unknown,
    gameId: number,
    data: OwGepRawGameEvent,
  ): void => {
    if (!this.adapterByGameId.has(gameId) || !data) return;
    // Em ow-electron, gep.GameEvent usa `key` como nome do evento e `value` como payload
    this.listeners?.onGameEvent({
      gameId,
      name: data.key,
      data: data.value,
      timestamp: Date.now(),
    });
  };

  private readonly handleElevatedPrivileges = (
    _event: unknown,
    gameId: number,
    name: string,
  ): void => {
    if (!this.adapterByGameId.has(gameId)) return;
    this.logger.warn(
      `[Outpick GEP] ${name} (${gameId}) está rodando como Administrador. Execute o Outpick como Administrador para receber eventos do GEP.`,
    );
  };

  private readonly handleGepError = (_event: unknown, gameId: number, error: string): void => {
    this.logger.error(`[Outpick GEP] Erro no jogo ${gameId}: ${error}`);
  };
}
