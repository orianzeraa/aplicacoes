import type { GameId } from '../../shared/schemas/common.schema';
import type {
  NormalizedGameEvent,
  RawGepGameEvent,
  RawGepInfoUpdate,
} from '../../shared/schemas/gep.schema';

export interface GameAdapter {
  readonly game: GameId;
  readonly supportedGepGameIds: readonly number[];
  readonly requiredGepFeatures: readonly string[];
  readonly defaultTeamSize: 5 | 6;

  parseInfoUpdate(update: RawGepInfoUpdate): NormalizedGameEvent[];
  parseGameEvent(event: RawGepGameEvent): NormalizedGameEvent[];
  resetSession(): void;
}

export interface GepProviderListeners {
  onGameLaunched(gameId: number, meta: { isSimulated: boolean }): void;
  onGameClosed(gameId: number): void;
  onInfoUpdate(update: RawGepInfoUpdate): void;
  onGameEvent(event: RawGepGameEvent): void;
}

/**
 * Contrato comum entre o MockGepProvider (desenvolvimento) e o OverwolfGepProvider (produção).
 * Ambos injetam eventos no mesmo GameEventBus sem acoplar o motor nem a UI à origem dos dados.
 */
export interface IGepProvider {
  readonly mode: 'mock' | 'gep';
  start(listeners: GepProviderListeners): Promise<void> | void;
  stop(): Promise<void> | void;
}
