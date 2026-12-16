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

const SEVERITY_BAR_COLOR: Record<TacticalAlert['severity'], string> = {
  critical: 'var(--hud-severity-critical)',
  warning: 'var(--hud-severity-warning)',
  info: 'var(--hud-severity-info)',
};

const SEVERITY_TEXT_COLOR: Record<TacticalAlert['severity'], string> = {
  critical: 'text-slate-100',
  warning: 'text-slate-200',
  info: 'text-slate-400',
};

/**
 * Telemetria minimalista de Composição, Team-Ups e Alertas Críticos.
 * Sem caixas coloridas aninhadas — utiliza barras verticais de 2px e tipografia limpa.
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
  const hasContent = alerts.length > 0 || activeTeamUps.length > 0 || Boolean(allyArchetype);

  if (!hasContent && !interactive) {
    return null;
  }

  return (
    <DraggableWidgetFrame
      title="TELEMETRIA"
      subtitle={alerts.length > 0 ? `${alerts.length} ALERTA${alerts.length > 1 ? 'S' : ''}` : 'OK'}
      position={position}
      interactive={interactive}
      opacity={opacity}
      widthClass="w-[276px]"
      onChangePosition={onChangePosition}
    >
      {/* Linha de duelo de arquétipos */}
      {allyArchetype && enemyArchetype && (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-white/[0.06] px-3 py-2">
          <div className="min-w-0">
            <div className="hud-mono text-[9px] uppercase tracking-widest text-slate-500">
              Seu Time
            </div>
            <div className="hud-display truncate text-[14px] font-bold uppercase text-slate-100">
              {ARCHETYPE_LABELS_PT[allyArchetype]}
            </div>
          </div>

          <span className="hud-mono text-[10px] font-semibold text-slate-600">VS</span>

          <div className="min-w-0 text-right">
            <div className="hud-mono text-[9px] uppercase tracking-widest text-slate-500">
              Inimigo
            </div>
            <div className="hud-display truncate text-[14px] font-bold uppercase text-slate-300">
              {ARCHETYPE_LABELS_PT[enemyArchetype]}
            </div>
          </div>
        </div>
      )}

      {/* Team-Ups ativos em estilo minimalista metálico */}
      {activeTeamUps.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] px-3 py-2">
          <span className="hud-mono text-[9px] font-semibold uppercase tracking-widest text-slate-500">
            Team-Up
          </span>
          {activeTeamUps.map((tu) => (
            <span
              key={tu}
              className="hud-mono bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-slate-100"
            >
              {tu}
            </span>
          ))}
        </div>
      )}

      {/* Lista limpa de alertas com barra lateral fina */}
      {alerts.length === 0 ? (
        <div className="flex items-center gap-2 px-3 py-2.5 text-[11px] text-slate-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Composição equilibrada
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.05]">
          {alerts.slice(0, 3).map((alert) => (
            <li
              key={alert.id}
              className="relative flex items-center justify-between gap-2 px-3 py-2"
            >
              <span
                aria-hidden="true"
                style={{ backgroundColor: SEVERITY_BAR_COLOR[alert.severity] }}
                className="absolute bottom-1.5 left-0 top-1.5 w-[2.5px]"
              />
              <span className={`truncate text-[11.5px] font-medium ${SEVERITY_TEXT_COLOR[alert.severity]}`}>
                {alert.badge}
              </span>
              <span className="hud-mono shrink-0 text-[9px] uppercase tracking-wider text-slate-500">
                {alert.severity === 'critical'
                  ? 'CRÍT'
                  : alert.severity === 'warning'
                    ? 'AVISO'
                    : 'MAPA'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DraggableWidgetFrame>
  );
});
