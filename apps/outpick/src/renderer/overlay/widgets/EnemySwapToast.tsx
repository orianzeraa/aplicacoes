import { ArrowRight } from 'lucide-react';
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
 * Toast estilo kill-feed broadcast exibido por 5 segundos quando um inimigo troca de herói,
 * com barra hairline de contagem regressiva no rodapé.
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
      title="SWAP INIMIGO"
      subtitle={swap ? swap.playerName : 'PRÉVIA 5S'}
      position={position}
      interactive={interactive}
      opacity={opacity}
      widthClass="w-[292px]"
      onChangePosition={onChangePosition}
    >
      <div className="relative px-3 py-2.5">
        <span
          aria-hidden="true"
          style={{ backgroundColor: 'var(--hud-severity-warning)' }}
          className="absolute bottom-2 left-0 top-2 w-[2.5px]"
        />

        <div className="flex items-center gap-2">
          <span className="hud-display text-[15px] font-semibold uppercase text-slate-400 line-through decoration-slate-600">
            {fromName}
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="hud-display text-[17px] font-bold uppercase text-white">
            {toName}
          </span>
        </div>

        {swap?.topRecommendationChanged && newTopName && (
          <div className="mt-1.5 flex items-center justify-between border-t border-white/[0.06] pt-1.5">
            <span className="hud-mono text-[9px] uppercase tracking-widest text-slate-400">
              Novo Top #1
            </span>
            <span className="hud-display text-[14px] font-bold uppercase text-slate-100">
              {newTopName}
            </span>
          </div>
        )}

        {/* Barra de contagem regressiva de 5s */}
        {swap && (
          <div className="mt-2 h-[2px] w-full overflow-hidden bg-white/10">
            <div key={swap.id} className="hud-toast-timer h-full w-full bg-amber-400" />
          </div>
        )}
      </div>
    </DraggableWidgetFrame>
  );
});
