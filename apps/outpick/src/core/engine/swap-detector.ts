import type { EnemySwapEvent } from '../../shared/schemas/engine.schema';
import type { NormalizedPlayer } from '../../shared/schemas/gep.schema';

/**
 * Compara o snapshot anterior do roster inimigo com o atual.
 * Quando um inimigo troca de herói no meio da partida, emite EnemySwapEvent
 * destacando quem trocou, de qual para qual herói e se a recomendação #1 mudou.
 */
export class SwapDetector {
  private readonly lastEnemyHeroByKey = new Map<string, string>();
  private lastTopHeroId: string | null = null;
  private swapCounter = 0;

  reset(): void {
    this.lastEnemyHeroByKey.clear();
    this.lastTopHeroId = null;
    this.swapCounter = 0;
  }

  detect(params: {
    enemies: readonly NormalizedPlayer[];
    newTopHeroId: string | null;
    timestamp?: number;
  }): EnemySwapEvent[] {
    const now = params.timestamp ?? Date.now();
    const swaps: EnemySwapEvent[] = [];
    const topChanged =
      this.lastTopHeroId !== null &&
      params.newTopHeroId !== null &&
      this.lastTopHeroId !== params.newTopHeroId;

    for (const enemy of params.enemies) {
      if (!enemy.heroId) continue;
      const previousHeroId = this.lastEnemyHeroByKey.get(enemy.playerKey);

      if (previousHeroId && previousHeroId !== enemy.heroId) {
        this.swapCounter += 1;
        swaps.push({
          id: `swap-${now}-${this.swapCounter}`,
          playerKey: enemy.playerKey,
          playerName: enemy.displayName,
          fromHeroId: previousHeroId,
          toHeroId: enemy.heroId,
          detectedAt: now,
          topRecommendationChanged: topChanged,
          newTopHeroId: params.newTopHeroId,
        });
      }

      this.lastEnemyHeroByKey.set(enemy.playerKey, enemy.heroId);
    }

    if (params.newTopHeroId !== null) {
      this.lastTopHeroId = params.newTopHeroId;
    }

    return swaps;
  }
}
