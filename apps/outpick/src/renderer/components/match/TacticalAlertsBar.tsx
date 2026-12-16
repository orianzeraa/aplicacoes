import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { memo } from 'react';
import type { TacticalAlert } from '../../../shared/schemas/engine.schema';
import type { HeroMeta } from '../../../shared/schemas/meta.schema';

interface TacticalAlertsBarProps {
  alerts: TacticalAlert[];
  heroById: Map<string, HeroMeta>;
}

const SEVERITY_STYLE = {
  critical: {
    container: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
    icon: ShieldAlert,
    badge: 'bg-rose-500/20 text-rose-300',
  },
  warning: {
    container: 'border-amber-500/40 bg-amber-500/10 text-amber-100',
    icon: AlertTriangle,
    badge: 'bg-amber-500/20 text-amber-300',
  },
  info: {
    container: 'border-sky-500/35 bg-sky-500/10 text-sky-100',
    icon: Info,
    badge: 'bg-sky-500/20 text-sky-300',
  },
} as const;

export const TacticalAlertsBar = memo(function TacticalAlertsBar({
  alerts,
  heroById,
}: TacticalAlertsBarProps) {
  if (alerts.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 text-xs text-emerald-300">
        Nenhuma lacuna crítica detectada na composição atual.
      </div>
    );
  }

  return (
    <div className="grid gap-2.5 md:grid-cols-2">
      {alerts.map((alert) => {
        const style = SEVERITY_STYLE[alert.severity];
        const Icon = style.icon;
        return (
          <div
            key={alert.id}
            className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 ${style.container}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wide">{alert.badge}</span>
              </div>
              <p className="mt-0.5 text-xs opacity-90">{alert.detail}</p>
              {alert.suggestedHeroIds.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase tracking-wider opacity-70">Respostas:</span>
                  {alert.suggestedHeroIds.map((id) => (
                    <span
                      key={id}
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${style.badge}`}
                    >
                      {heroById.get(id)?.name ?? id}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
