import { ArrowRight, RefreshCw } from 'lucide-react';
import { memo, useEffect } from 'react';
import type { EnemySwapEvent } from '../../../shared/schemas/engine.schema';
import type { HeroMeta } from '../../../shared/schemas/meta.schema';
import type { OverlayWidgetPosition } from '../../../shared/schemas/settings.schema';
import { DraggableWidgetFrame } from './DraggableWidgetFrame';

interface EnemySwapToastProps {
  swap: EnemySwapEvent | null;
  heroById: Map<string, HeroMeta>;
  position: OverlayWidgetPosition;
  interactive: boolean;
  opacity: number;
  onDismiss: () => void;
  onChangePosition: (next: OverlayWidgetPosition) => void;
}

/**
 * Toast discreto de 5 segundos exibido no Overlay quando um inimigo troca de herói.
 * No modo interativo (Alt+I), mostra prévia para permitir posicionamento.
 */
export const EnemySwapToast = memo(function EnemySwapToast({
  swap,
  heroById,
  position,
  interactive,
  opacity,
  onDismiss,
  onChangePosition,
}: EnemySwapToastProps) {
  useEffect(() => {
    if (!swap) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, 5000);
    return () => clearTimeout(timer);
  }, [swap, onDismiss]);

  if (!swap && !interactive) {
    return null;
  }

  const fromName = swap ? (heroById.get(swap.fromHeroId)?.name ?? swap.fromHeroId) : 'Iron Man';
  const toName = swap ? (heroById.get(swap.toHeroId)?.name ?? swap.toHeroId) : 'Spider-Man';
  const newTopName = swap?.newTopHeroId
    ? (heroById.get(swap.newTopHeroId)?.name ?? swap.newTopHeroId)
    : null;

  return (
    <DraggableWidgetFrame
      title="Troca Inimiga"
      position={position}
      interactive={interactive}
      opacity={opacity}
      widthClass="w-72"
      onChangePosition={onChangePosition}
    >
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs">
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate font-semibold text-amber-200">
            {swap ? swap.playerName : 'Prévia do Toast (5s)'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">{fromName}</span>
          <ArrowRight className="h-3 w-3 text-amber-400 shrink-0" />
          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-200">
            {toName}
          </span>
        </div>

        {swap?.topRecommendationChanged && newTopName && (
          <div className="rounded border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
            Novo Top #1 → {newTopName}
          </div>
        )}
      </div>
    </DraggableWidgetFrame>
  );
});
