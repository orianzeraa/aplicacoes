import { ArrowRight, RefreshCw } from 'lucide-react';
import { memo } from 'react';
import type { EnemySwapEvent } from '../../../shared/schemas/engine.schema';
import type { HeroMeta } from '../../../shared/schemas/meta.schema';

interface SwapBannerProps {
  swap: EnemySwapEvent | null;
  heroById: Map<string, HeroMeta>;
}

export const SwapBanner = memo(function SwapBanner({ swap, heroById }: SwapBannerProps) {
  if (!swap) return null;

  const fromName = heroById.get(swap.fromHeroId)?.name ?? swap.fromHeroId;
  const toName = heroById.get(swap.toHeroId)?.name ?? swap.toHeroId;
  const newTopName = swap.newTopHeroId
    ? (heroById.get(swap.newTopHeroId)?.name ?? swap.newTopHeroId)
    : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-sm">
      <div className="flex items-center gap-2.5 text-amber-100">
        <RefreshCw className="h-4 w-4 shrink-0 text-amber-300" />
        <span className="font-semibold text-amber-300">Troca inimiga detectada:</span>
        <span className="text-slate-200">{swap.playerName}</span>
        <span className="rounded bg-slate-900/80 px-2 py-0.5 text-xs font-medium text-slate-300">
          {fromName}
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-amber-400" />
        <span className="rounded bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-200">
          {toName}
        </span>
      </div>

      {swap.topRecommendationChanged && newTopName ? (
        <span className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-200">
          Top #1 atualizado → {newTopName}
        </span>
      ) : (
        <span className="text-xs text-slate-400">Recomendação principal mantida</span>
      )}
    </div>
  );
});
