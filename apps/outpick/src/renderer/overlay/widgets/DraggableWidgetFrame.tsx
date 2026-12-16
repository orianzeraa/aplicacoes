import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import {
  memo,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useRef,
  useState,
} from 'react';
import type { OverlayWidgetPosition } from '../../../shared/schemas/settings.schema';

interface DraggableWidgetFrameProps {
  title: string;
  subtitle?: string;
  position: OverlayWidgetPosition;
  interactive: boolean;
  opacity: number;
  widthClass?: string;
  onChangePosition: (next: OverlayWidgetPosition) => void;
  children: ReactNode;
}

/**
 * Container tático de HUD para widgets do Overlay.
 * Estética broadcast minimalista (vidro fumê chanfrado, divisórias hairline, sem bordas neon).
 */
export const DraggableWidgetFrame = memo(function DraggableWidgetFrame({
  title,
  subtitle,
  position,
  interactive,
  opacity,
  widthClass = 'w-[272px]',
  onChangePosition,
  children,
}: DraggableWidgetFrameProps) {
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const startRef = useRef<{
    pointerX: number;
    pointerY: number;
    origX: number;
    origY: number;
  } | null>(null);

  if (!position.visible) return null;

  const currentX = dragOffset ? dragOffset.x : position.x;
  const currentY = dragOffset ? dragOffset.y : position.y;

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      origX: position.x,
      origY: position.y,
    };
    setDragOffset({ x: position.x, y: position.y });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!startRef.current) return;
    const dx = e.clientX - startRef.current.pointerX;
    const dy = e.clientY - startRef.current.pointerY;
    setDragOffset({
      x: Math.max(0, Math.round(startRef.current.origX + dx)),
      y: Math.max(0, Math.round(startRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    if (!startRef.current) return;
    const finalPos = dragOffset ?? { x: position.x, y: position.y };
    startRef.current = null;
    setDragOffset(null);
    onChangePosition({
      ...position,
      x: finalPos.x,
      y: finalPos.y,
    });
  };

  return (
    <section
      style={{
        transform: `translate3d(${currentX}px, ${currentY}px, 0)`,
        opacity,
      }}
      className={`fixed left-0 top-0 ${widthClass} hud-surface ${
        interactive
          ? 'pointer-events-auto hud-surface-interactive'
          : 'pointer-events-none'
      }`}
    >
      {/* Micro-header tático */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`flex items-center justify-between gap-2 border-b border-white/[0.07] px-3 py-1.5 ${
          interactive ? 'cursor-grab active:cursor-grabbing bg-white/[0.05]' : 'bg-white/[0.02]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {interactive ? (
            <GripVertical className="h-3 w-3 shrink-0 text-slate-300" />
          ) : (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-200/80" />
          )}
          <span className="hud-mono truncate text-[10px] font-bold uppercase tracking-[0.16em] text-slate-300">
            {title}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {subtitle && (
            <span className="hud-mono text-[10px] font-medium uppercase tracking-wider text-slate-500">
              {subtitle}
            </span>
          )}
          {interactive && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onChangePosition({ ...position, collapsed: !position.collapsed })}
              className="rounded-sm p-0.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              title={position.collapsed ? 'Expandir widget' : 'Recolher widget'}
            >
              {position.collapsed ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronUp className="h-3 w-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {!position.collapsed && children}
    </section>
  );
});
