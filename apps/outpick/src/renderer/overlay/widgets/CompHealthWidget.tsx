import { AlertTriangle, ShieldAlert, Sparkles } from 'lucide-react';
import { memo } from 'react';
import type { Archetype } from '../../../shared/schemas/common.schema';
import type { TacticalAlert } from '../../../shared/schemas/engine.schema';
import type { OverlayWidgetPosition } from '../../../shared/schemas/settings.schema';
import { ARCHETYPE_LABELS_PT } from '../../utils/formatters';
import { DraggableWidgetFrame } from './DraggableWidgetFrame';

interface CompHealthWidgetProps {
  alerts: TacticalAlert[];
  activeTeamUps: string[];
  allyArchetype: Archetype | null;
  enemyArchetype: Archetype | null;
  position: OverlayWidgetPosition;
  interactive: boolean;
  opacity: number;
  onChangePosition: (next: OverlayWidgetPosition) => void;
}

/**
 * Indicador compacto de Composição / Team-Ups e fraquezas críticas detectadas.
 */
export const CompHealthWidget = memo(function CompHealthWidget({
  alerts,
  activeTeamUps,
  allyArchetype,
  enemyArchetype,
  position,
  interactive,
  opacity,
  onChangePosition,
}: CompHealthWidgetProps) {
  const hasContent =
    alerts.length > 0 || activeTeamUps.length > 0 || Boolean(allyArchetype);

  if (!hasContent && !interactive) {
    return null;
  }

  return (
    <DraggableWidgetFrame
      title="Composição & Alertas"
      position={position}
      interactive={interactive}
      opacity={opacity}
      widthClass="w-76"
      onChangePosition={onChangePosition}
    >
      <div className="space-y-2">
        {allyArchetype && enemyArchetype && (
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
            <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-cyan-300">
              Time: {ARCHETYPE_LABELS_PT[allyArchetype]}
            </span>
            <span className="rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-rose-300">
              Inimigo: {ARCHETYPE_LABELS_PT[enemyArchetype]}
            </span>
          </div>
        )}

        {activeTeamUps.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {activeTeamUps.map((tu) => (
              <span
                key={tu}
                className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200"
              >
                <Sparkles className="h-2.5 w-2.5" />
                {tu}
              </span>
            ))}
          </div>
        )}

        {alerts.length === 0 ? (
          <div className="text-[11px] text-emerald-300/90">Composição equilibrada</div>
        ) : (
          <div className="space-y-1">
            {alerts.slice(0, 3).map((alert) => {
              const isCritical = alert.severity === 'critical';
              return (
                <div
                  key={alert.id}
                  className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-semibold ${
                    isCritical
                      ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-100'
                  }`}
                >
                  {isCritical ? (
                    <ShieldAlert className="h-3 w-3 shrink-0 text-rose-400" />
                  ) : (
                    <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
                  )}
                  <span className="truncate">{alert.badge}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DraggableWidgetFrame>
  );
});
