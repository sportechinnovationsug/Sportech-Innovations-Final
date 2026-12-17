import React, { useRef, useState } from 'react';
import { Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  LOGO_SCALE_MAX,
  LOGO_SCALE_MIN,
  clampLogoOffset,
  clampLogoScale,
} from '../utils/branding';

export interface LogoFrameTransform {
  logoScale: number;
  offsetX: number;
  offsetY: number;
}

interface DraggableZoomableLogoFrameProps {
  shape?: 'circle' | 'rect';
  logoScale: number;
  offsetX: number;
  offsetY: number;
  onChange: (next: LogoFrameTransform) => void;
  outerFrameClassName: string;
  innerStageClassName: string;
  disabled?: boolean;
  showControls?: boolean;
  controlsCompact?: boolean;
  children: React.ReactNode;
}

export const DraggableZoomableLogoFrame: React.FC<DraggableZoomableLogoFrameProps> = ({
  shape = 'rect',
  logoScale,
  offsetX,
  offsetY,
  onChange,
  outerFrameClassName,
  innerStageClassName,
  disabled = false,
  showControls = true,
  controlsCompact = false,
  children,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
    stageWidth: number;
    stageHeight: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const safeScale = clampLogoScale(logoScale, 1);
  const safeOffsetX = clampLogoOffset(offsetX, 0);
  const safeOffsetY = clampLogoOffset(offsetY, 0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }

    dragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: safeOffsetX,
      origOffsetY: safeOffsetY,
      stageWidth: rect.width,
      stageHeight: rect.height,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const deltaX = e.clientX - session.startX;
    const deltaY = e.clientY - session.startY;
    const nextX = clampLogoOffset(
      session.origOffsetX + (deltaX / session.stageWidth) * 100,
      0
    );
    const nextY = clampLogoOffset(
      session.origOffsetY + (deltaY / session.stageHeight) * 100,
      0
    );

    onChange({
      logoScale: safeScale,
      offsetX: nextX,
      offsetY: nextY,
    });
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    dragSessionRef.current = null;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failures
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled) return;
    // Allow pinch-to-zoom / Ctrl+wheel or explicit zoom when holding Alt/Shift inside the frame
    if (!e.ctrlKey && !e.metaKey && !e.altKey) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.08 : -0.08;
    const nextScale = clampLogoScale(safeScale + step, 1);
    onChange({
      logoScale: nextScale,
      offsetX: safeOffsetX,
      offsetY: safeOffsetY,
    });
  };

  const handleStepZoom = (delta: number) => {
    if (disabled) return;
    onChange({
      logoScale: clampLogoScale(safeScale + delta, 1),
      offsetX: safeOffsetX,
      offsetY: safeOffsetY,
    });
  };

  const handleCenterReset = () => {
    onChange({
      logoScale: safeScale,
      offsetX: 0,
      offsetY: 0,
    });
  };

  const handleFullReset = () => {
    onChange({
      logoScale: 1,
      offsetX: 0,
      offsetY: 0,
    });
  };

  const isOffCenter = Math.abs(safeOffsetX) >= 0.25 || Math.abs(safeOffsetY) >= 0.25;
  const isModified = isOffCenter || Math.abs(safeScale - 1) >= 0.02;

  return (
    <div className="inline-flex flex-col items-center gap-2.5 max-w-full">
      <div
        className={`relative group/drag-border select-none touch-none ${
          disabled ? 'cursor-default' : dragging ? 'cursor-grabbing ring-2 ring-blue-500/70' : 'cursor-grab hover:ring-2 hover:ring-blue-400/50'
        } ${outerFrameClassName}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onWheel={handleWheel}
        onDoubleClick={() => {
          if (!disabled) handleCenterReset();
        }}
        title={
          disabled
            ? undefined
            : 'Drag logo inside border to position it · Double-click to re-center'
        }
      >
        <div
          ref={stageRef}
          className={`relative ${innerStageClassName}`}
        >
          {children}

          {/* Subtle center alignment guides visible on hover/drag in editor only */}
          {!disabled && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
                dragging ? 'opacity-100' : 'opacity-0 group-hover/drag-border:opacity-75'
              }`}
            >
              <div
                className={`absolute inset-y-0 left-1/2 -translate-x-px w-px border-l border-dashed ${
                  shape === 'circle' ? 'border-blue-500/45' : 'border-blue-600/40'
                }`}
              />
              <div
                className={`absolute inset-x-0 top-1/2 -translate-y-px h-px border-t border-dashed ${
                  shape === 'circle' ? 'border-blue-500/45' : 'border-blue-600/40'
                }`}
              />
            </div>
          )}
        </div>
      </div>

      {showControls && (
        <div
          className={`flex flex-wrap items-center justify-center gap-1.5 ${
            controlsCompact ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold tabular-nums ${
              dragging
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <Move className="w-3 h-3 shrink-0" />
            <span>
              {disabled
                ? 'Add logo to position'
                : dragging
                ? `${safeOffsetX >= 0 ? '+' : ''}${Math.round(safeOffsetX)}%, ${
                    safeOffsetY >= 0 ? '+' : ''
                  }${Math.round(safeOffsetY)}%`
                : isOffCenter
                ? `Drag (${safeOffsetX >= 0 ? '+' : ''}${Math.round(safeOffsetX)}%, ${
                    safeOffsetY >= 0 ? '+' : ''
                  }${Math.round(safeOffsetY)}%)`
                : 'Drag inside border'}
            </span>
          </span>

          <div className="inline-flex items-center rounded-md border border-slate-200 bg-white overflow-hidden">
            <button
              type="button"
              disabled={disabled || safeScale <= LOGO_SCALE_MIN}
              onClick={() => handleStepZoom(-0.1)}
              title="Zoom out inside border"
              className="px-1.5 py-0.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="px-1.5 py-0.5 font-mono font-bold text-blue-700 border-x border-slate-200 tabular-nums">
              {Math.round(safeScale * 100)}%
            </span>
            <button
              type="button"
              disabled={disabled || safeScale >= LOGO_SCALE_MAX}
              onClick={() => handleStepZoom(0.1)}
              title="Zoom in inside border"
              className="px-1.5 py-0.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>

          {isOffCenter && !disabled && (
            <button
              type="button"
              onClick={handleCenterReset}
              title="Snap logo back to dead center (0%, 0%)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Center</span>
            </button>
          )}

          {isModified && !disabled && (
            <button
              type="button"
              onClick={handleFullReset}
              title="Reset zoom to 100% and center (0%, 0%)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer transition-colors"
            >
              <span>Reset</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
