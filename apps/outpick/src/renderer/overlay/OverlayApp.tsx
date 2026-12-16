import { Lock, Move } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HeroRole } from '../../shared/schemas/common.schema';
import {
  DEFAULT_OVERLAY_WIDGETS,
  type OverlayWidgetPosition,
  type OverlayWidgetsConfig,
} from '../../shared/schemas/settings.schema';
import { getOutpickClient } from '../services/outpick-client';
import { useOutpickStore } from '../store/use-outpick.store';
import { CompHealthWidget } from './widgets/CompHealthWidget';
import { EnemySwapToast } from './widgets/EnemySwapToast';
import { QuickCounterWidget } from './widgets/QuickCounterWidget';

export function OverlayApp() {
  const bootstrap = useOutpickStore((s) => s.bootstrap);
  const snapshot = useOutpickStore((s) => s.snapshot);
  const settings = useOutpickStore((s) => s.settings);
  const metaByGame = useOutpickStore((s) => s.metaByGame);
  const activeToastSwap = useOutpickStore((s) => s.activeToastSwap);
  const dismissSwapToast = useOutpickStore((s) => s.dismissSwapToast);
  const setOverlayInteractive = useOutpickStore((s) => s.setOverlayInteractive);
  const dispatchMock = useOutpickStore((s) => s.dispatchMock);

  const [widgets, setWidgets] = useState<OverlayWidgetsConfig>(DEFAULT_OVERLAY_WIDGETS);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void bootstrap().then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [bootstrap]);

  useEffect(() => {
    if (settings?.overlayWidgets) {
      setWidgets(settings.overlayWidgets);
    }
  }, [settings?.overlayWidgets]);

  const updateWidgetPosition = useCallback(
    (key: keyof OverlayWidgetsConfig, nextPos: OverlayWidgetPosition) => {
      setWidgets((prev) => {
        const updated: OverlayWidgetsConfig = {
          ...prev,
          [key]: nextPos,
        };
        void getOutpickClient().saveOverlayLayout(updated);
        return updated;
      });
    },
    [],
  );

  const handleSelectRole = useCallback(
    (role: HeroRole | null) => {
      void dispatchMock({ action: 'set_role_filter', role });
    },
    [dispatchMock],
  );

  const overlayMode = snapshot?.overlayMode ?? {
    visible: true,
    interactive: false,
    opacity: 0.9,
  };

  const activeGame = snapshot?.liveMatch.game ?? null;
  const activeMeta = activeGame ? metaByGame[activeGame] : undefined;
  const heroById = useMemo(
    () => new Map((activeMeta?.heroes ?? []).map((h) => [h.id, h])),
    [activeMeta?.heroes],
  );

  const top3 = useMemo(
    () => snapshot?.evaluation?.topRecommendations.slice(0, 3) ?? [],
    [snapshot?.evaluation?.topRecommendations],
  );

  const alerts = useMemo(
    () => snapshot?.evaluation?.alerts ?? [],
    [snapshot?.evaluation?.alerts],
  );

  const activeTeamUps = useMemo(
    () => snapshot?.evaluation?.activeTeamUps ?? [],
    [snapshot?.evaluation?.activeTeamUps],
  );

  if (!overlayMode.visible) {
    return null;
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-transparent">
      {/* Barra superior visível SOMENTE no Modo Interativo (Alt+I) */}
      {overlayMode.interactive && (
        <div className="pointer-events-auto fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-cyan-400/60 bg-[#0B0E14]/95 px-4 py-1.5 text-xs shadow-2xl">
          <Move className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-semibold text-cyan-100">
            Modo Interativo — Arraste ou recolha os widgets
          </span>
          <button
            type="button"
            onClick={() => void setOverlayInteractive(false)}
            className="inline-flex items-center gap-1 rounded-full bg-cyan-500 px-2.5 py-0.5 text-[11px] font-bold text-[#0B0E14] hover:bg-cyan-400"
          >
            <Lock className="h-3 w-3" />
            Voltar ao Jogo ({settings?.hotkeyToggleInteractive ?? 'Alt+I'})
          </button>
        </div>
      )}

      <QuickCounterWidget
        game={activeGame}
        top3={top3}
        roleFilter={snapshot?.liveMatch.localRoleFilter ?? null}
        position={widgets.quickCounter}
        interactive={overlayMode.interactive}
        opacity={overlayMode.opacity}
        onSelectRole={handleSelectRole}
        onChangePosition={(next) => updateWidgetPosition('quickCounter', next)}
      />

      <CompHealthWidget
        alerts={alerts}
        activeTeamUps={activeTeamUps}
        allyArchetype={snapshot?.evaluation?.allyArchetype ?? null}
        enemyArchetype={snapshot?.evaluation?.enemyArchetype ?? null}
        position={widgets.compHealth}
        interactive={overlayMode.interactive}
        opacity={overlayMode.opacity}
        onChangePosition={(next) => updateWidgetPosition('compHealth', next)}
      />

      <EnemySwapToast
        swap={activeToastSwap}
        heroById={heroById}
        position={widgets.enemySwapToast}
        interactive={overlayMode.interactive}
        opacity={overlayMode.opacity}
        onDismiss={dismissSwapToast}
        onChangePosition={(next) => updateWidgetPosition('enemySwapToast', next)}
      />
    </div>
  );
}
