import { Star } from 'lucide-react';
import { memo } from 'react';
import type { GameId, HeroRole } from '../../../shared/schemas/common.schema';
import type { HeroRecommendation } from '../../../shared/schemas/engine.schema';
import type { OverlayWidgetPosition } from '../../../shared/schemas/settings.schema';
import { HeroAvatar } from '../../components/ui/RoleBadge';
import { ROLE_LABELS_PT } from '../../utils/formatters';
import { DraggableWidgetFrame } from './DraggableWidgetFrame';

interface QuickCounterWidgetProps {
  game: GameId | null;
  top3: HeroRecommendation[];
  roleFilter: HeroRole | null;
  position: OverlayWidgetPosition;
  interactive: boolean;
  opacity: number;
  onSelectRole: (role: HeroRole | null) => void;
  onChangePosition: (next: OverlayWidgetPosition) => void;
}

const ROLES_BY_GAME: Record<GameId, HeroRole[]> = {
  'marvel-rivals': ['vanguard', 'duelist', 'strategist'],
  overwatch: ['tank', 'damage', 'support'],
};

/**
 * Widget de Counter Rápido (Overlay):
 * Mostra apenas o Top 3 recomendados + 1 tag curta de justificativa por herói.
 */
export const QuickCounterWidget = memo(function QuickCounterWidget({
  game,
  top3,
  roleFilter,
  position,
  interactive,
  opacity,
  onSelectRole,
  onChangePosition,
}: QuickCounterWidgetProps) {
  return (
    <DraggableWidgetFrame
      title="Outpick · Top 3 Counters"
      position={position}
      interactive={interactive}
      opacity={opacity}
      widthClass="w-76"
      onChangePosition={onChangePosition}
    >
      {interactive && game && (
        <div className="mb-2 flex flex-wrap gap-1 border-b border-slate-800/80 pb-2">
          <button
            type="button"
            onClick={() => onSelectRole(null)}
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
              roleFilter === null
                ? 'bg-cyan-500 text-[#0B0E14]'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Todas
          </button>
          {ROLES_BY_GAME[game].map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => onSelectRole(role)}
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                roleFilter === role
                  ? 'bg-cyan-500 text-[#0B0E14]'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {ROLE_LABELS_PT[role]}
            </button>
          ))}
        </div>
      )}

      {top3.length === 0 ? (
        <div className="py-2 text-center text-[11px] text-slate-400">
          Aguardando partida ativa...
        </div>
      ) : (
        <ul className="space-y-1.5">
          {top3.map((rec, idx) => {
            const topReason = rec.reasons[0]?.label ?? 'Pick sólido no patch';
            return (
              <li
                key={rec.heroId}
                className={`flex items-center gap-2.5 rounded-lg border px-2 py-1.5 ${
                  idx === 0
                    ? 'border-cyan-400/45 bg-cyan-500/12'
                    : 'border-slate-800/90 bg-[#131823]/80'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-extrabold ${
                    idx === 0 ? 'bg-cyan-400 text-[#0B0E14]' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {idx + 1}
                </span>

                <HeroAvatar name={rec.heroName} role={rec.role} size="sm" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-xs font-bold text-slate-50">
                      {rec.heroName}
                    </span>
                    {rec.inUserPool && (
                      <Star className="h-2.5 w-2.5 shrink-0 fill-amber-300 text-amber-300" />
                    )}
                  </div>
                  <div className="truncate text-[10px] font-medium text-cyan-200/90">
                    {topReason}
                  </div>
                </div>

                <span className="font-mono text-sm font-extrabold text-cyan-300 shrink-0">
                  {Math.round(rec.finalScore)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </DraggableWidgetFrame>
  );
});
