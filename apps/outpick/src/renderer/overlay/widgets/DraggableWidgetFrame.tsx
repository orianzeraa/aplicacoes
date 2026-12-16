import { ChevronDown, ChevronUp, GripHorizontal } from 'lucide-react';
import { memo, type PointerEvent as ReactPointerEvent, type ReactNode, useRef, useState } from 'react';
import type { OverlayWidgetPosition } from '../../../shared/schemas/settings.schema';

interface DraggableWidgetFrameProps {
  title: string;
  position: OverlayWidgetPosition;
  interactive: boolean;
  opacity: number;
  widthClass?: string;
  onChangePosition: (next: OverlayWidgetPosition) => void;
  children: ReactNode;
}

export const DraggableWidgetFrame = memo(function DraggableWidgetFrame({
  title,
  position,
  interactive,
  opacity,
  widthClass = 'w-72',
  onChangePosition,
  children,
}: DraggableWidgetFrameProps) {
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const startRef = useRef<{ pointerX: number; pointerY: number; origX: number; origY: number } | null>(
    null,
  );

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
      className={`fixed left-0 top-0 ${widthClass} rounded-xl border bg-[#0B0E14]/92 shadow-2xl ${
        interactive
          ? 'pointer-events-auto border-cyan-400/60 ring-1 ring-cyan-400/25'
          : 'pointer-events-none border-slate-700/70'
      }`}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`flex items-center justify-between gap-2 border-b border-slate-800/80 px-3 py-1.5 ${
          interactive ? 'cursor-grab active:cursor-grabbing bg-cyan-500/10' : 'bg-[#131823]/70'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {interactive && <GripHorizontal className="h-3.5 w-3.5 text-cyan-400 shrink-0" />}
          <span className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-300">
            {title}
          </span>
        </div>

        {interactive && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onChangePosition({ ...position, collapsed: !position.collapsed })}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            title={position.collapsed ? 'Expandir widget' : 'Recolher widget'}
          >
            {position.collapsed ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {!position.collapsed && <div className="p-2.5">{children}</div>}
    </section>
  );
});
