import { memo } from 'react';
import type { GameId, HeroRole } from '../../../shared/schemas/common.schema';
import type { HeroRecommendation } from '../../../shared/schemas/engine.schema';
import type { OverlayWidgetPosition } from '../../../shared/schemas/settings.schema';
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

function getRoleAccentColor(role: HeroRole): string {
  if (role === 'vanguard' || role === 'tank') return 'var(--hud-role-tank)';
  if (role === 'duelist' || role === 'damage') return 'var(--hud-role-dps)';
  return 'var(--hud-role-support)';
}

function formatCompactReason(label: string): string {
  return label.replace(/^\+/, '').trim();
}

/**
 * Widget de Counter Rápido (Overlay In-Game):
 * Linhas niveladas sem caixas aninhadas, alta legibilidade periférica em Barlow Condensed,
 * barra fina de função e medidor discreto de score.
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
  const roleSubtitle = roleFilter ? ROLE_LABELS_PT[roleFilter] : 'TOP 3';

  return (
    <DraggableWidgetFrame
      title="OUTPICK"
      subtitle={roleSubtitle}
      position={position}
      interactive={interactive}
      opacity={opacity}
      widthClass="w-[276px]"
      onChangePosition={onChangePosition}
    >
      {interactive && game && (
        <div className="flex items-center gap-1 border-b border-white/[0.07] bg-black/25 px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => onSelectRole(null)}
            className={`hud-mono px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition ${
              roleFilter === null
                ? 'bg-slate-100 text-[#0B0D12]'
                : 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
            }`}
          >
            All
          </button>
          {ROLES_BY_GAME[game].map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => onSelectRole(role)}
              className={`hud-mono px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition ${
                roleFilter === role
                  ? 'bg-slate-100 text-[#0B0D12]'
                  : 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
              }`}
            >
              {ROLE_LABELS_PT[role].slice(0, 3)}
            </button>
          ))}
        </div>
      )}

      {top3.length === 0 ? (
        <div className="px-3.5 py-4 text-center text-[11px] text-slate-500">
          Aguardando partida ativa
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {top3.map((rec, idx) => {
            const isTopPick = idx === 0;
            const roleColor = getRoleAccentColor(rec.role);
            const reason = formatCompactReason(rec.reasons[0]?.label ?? 'Pick sólido no patch');
            const roundedScore = Math.round(rec.finalScore);

            return (
              <li
                key={rec.heroId}
                className={`relative flex items-center gap-3 px-3 py-2.5 ${
                  isTopPick ? 'bg-white/[0.045]' : 'bg-transparent'
                }`}
              >
                {/* Barra lateral fina de função / prioridade */}
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: isTopPick ? '#F4F6F9' : roleColor }}
                  className="absolute bottom-1.5 left-0 top-1.5 w-[2.5px]"
                />

                {/* Posição tabular */}
                <span
                  className={`hud-mono w-4 shrink-0 text-[11px] font-bold ${
                    isTopPick ? 'text-white' : 'text-slate-500'
                  }`}
                >
                  0{idx + 1}
                </span>

                {/* Herói + justificativa limpa em 1 linha */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`hud-display truncate text-[18px] font-bold uppercase leading-none ${
                        isTopPick ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      {rec.heroName}
                    </span>
                    <span
                      style={{ color: roleColor }}
                      className="hud-mono text-[9px] font-semibold uppercase tracking-wider opacity-85"
                    >
                      {ROLE_LABELS_PT[rec.role].slice(0, 3)}
                    </span>
                    {rec.inUserPool && (
                      <span
                        title="Na sua Hero Pool"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300"
                      />
                    )}
                  </div>
                  <div className="mt-1 truncate text-[11px] font-medium leading-tight text-slate-400">
                    {reason}
                  </div>
                </div>

                {/* Score tabular + micro barra horizontal */}
                <div className="flex w-10 shrink-0 flex-col items-end">
                  <span
                    className={`hud-display text-[20px] font-bold leading-none ${
                      isTopPick ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    {roundedScore}
                  </span>
                  <div className="mt-1 h-[2px] w-full bg-white/10">
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(0, roundedScore))}%`,
                        backgroundColor: isTopPick ? '#F4F6F9' : roleColor,
                      }}
                      className="h-full"
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </DraggableWidgetFrame>
  );
});
