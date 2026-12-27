import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, GripHorizontal, Minimize2, RotateCcw, X } from 'lucide-react';

interface FloatingPanelState {
  x: number;
  y: number;
  opacity: number; // 0.0 - 1.0 (fully transparent to solid)
}

interface FloatingPanelProps {
  storageKey: string;
  title: string;
  subtitle?: string;
  ariaLabel: string;
  defaultSide: 'left' | 'right';
  width?: number;
  onClose: () => void;
  children: React.ReactNode;
}

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

function getDocPip(): DocumentPictureInPictureApi | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi })
    .documentPictureInPicture;
  return candidate && typeof candidate.requestWindow === 'function' ? candidate : null;
}

function getDefaultCoords(side: 'left' | 'right', width: number): { x: number; y: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  return {
    x: side === 'left' ? 16 : Math.max(16, vw - width - 16),
    y: 64,
  };
}

function loadState(storageKey: string, side: 'left' | 'right', width: number): FloatingPanelState {
  const def = getDefaultCoords(side, width);
  if (typeof window === 'undefined') {
    return { ...def, opacity: 0.9 };
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { ...def, opacity: 0.9 };
    const parsed = JSON.parse(raw) as Partial<FloatingPanelState>;
    return {
      x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : def.x,
      y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : def.y,
      opacity:
        typeof parsed.opacity === 'number' && Number.isFinite(parsed.opacity)
          ? Math.max(0, Math.min(1, parsed.opacity))
          : 0.9,
    };
  } catch {
    return { ...def, opacity: 0.9 };
  }
}

function copyStylesToPopout(targetDoc: Document) {
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    try {
      targetDoc.head.appendChild(node.cloneNode(true));
    } catch {
      // ignore cross-origin stylesheet clone errors
    }
  });
  targetDoc.body.style.margin = '0';
  targetDoc.body.style.padding = '0';
  targetDoc.body.style.overflow = 'hidden';
  targetDoc.body.style.background = '#0d111a';
  targetDoc.body.style.color = '#eef1f6';
  targetDoc.body.style.height = '100vh';
  targetDoc.body.style.width = '100vw';
}

export function FloatingPanel({
  storageKey,
  title,
  subtitle,
  ariaLabel,
  defaultSide,
  width = 372,
  onClose,
  children,
}: FloatingPanelProps) {
  const [state, setState] = useState<FloatingPanelState>(() => loadState(storageKey, defaultSide, width));
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipNotice, setPipNotice] = useState<string | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [storageKey, state]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      // Allow sliding freely anywhere inside OR almost fully off any viewport edge
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nextX = Math.max(-width + 56, Math.min(vw - 56, d.origX + dx));
      const nextY = Math.max(-16, Math.min(vh - 38, d.origY + dy));
      setState((prev) => ({ ...prev, x: nextX, y: nextY }));
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [width]);

  // Close pop-out window cleanly when panel unmounts
  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.close();
      }
    };
  }, [pipWindow]);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pipWindow) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, textarea, label')) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: state.x,
      origY: state.y,
    };
  };

  const resetPosition = () => {
    const def = getDefaultCoords(defaultSide, width);
    setState((prev) => ({ ...prev, x: def.x, y: def.y }));
  };

  const handleTogglePopout = async () => {
    setPipNotice(null);
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }
    const pip = getDocPip();
    if (!pip) {
      setPipNotice(
        'Pop-out outside the screen requires Chrome/Edge opened directly (e.g. localhost:3000).'
      );
      window.setTimeout(() => setPipNotice(null), 5000);
      return;
    }
    try {
      const popWin = await pip.requestWindow({
        width: Math.max(360, width + 16),
        height: Math.min(820, Math.max(540, window.innerHeight - 60)),
      });
      copyStylesToPopout(popWin.document);
      popWin.document.title = `${title} — Kairo Stage`;
      popWin.addEventListener('pagehide', () => {
        setPipWindow(null);
      });
      setPipWindow(popWin);
    } catch {
      setPipNotice(
        'Browser blocked detached window here—open localhost:3000 directly in Chrome/Edge to drag onto another monitor.'
      );
      window.setTimeout(() => setPipNotice(null), 5000);
    }
  };

  const panelHeight = typeof window !== 'undefined' ? Math.max(360, window.innerHeight - 84) : 640;
  const isFullyTransparent = state.opacity <= 0.01;
  const useBlur = state.opacity > 0.01 && state.opacity < 0.94;

  const panelContent = (
    <aside
      aria-label={ariaLabel}
      style={
        pipWindow
          ? {
              width: '100vw',
              height: '100vh',
              backgroundColor: `rgba(16, 20, 30, ${state.opacity})`,
            }
          : {
              left: `${state.x}px`,
              top: `${state.y}px`,
              width: `min(${width}px, 94vw)`,
              maxHeight: `${panelHeight}px`,
              backgroundColor: `rgba(16, 20, 30, ${state.opacity})`,
              backdropFilter: useBlur ? 'blur(12px)' : undefined,
            }
      }
      className={
        pipWindow
          ? 'flex flex-col text-slate-100 overflow-hidden'
          : `fixed z-30 flex flex-col rounded-xl overflow-hidden text-slate-100 ${
              isFullyTransparent ? 'border border-white/25' : 'border border-white/15 shadow-2xl'
            }`
      }
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={startDrag}
        style={{
          backgroundColor: isFullyTransparent ? 'rgba(16, 20, 30, 0.35)' : undefined,
        }}
        className={`flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 select-none ${
          pipWindow ? '' : 'cursor-grab active:cursor-grabbing'
        }`}
        title={pipWindow ? 'Floating outside main window' : 'Drag anywhere (inside or off-edge)'}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!pipWindow && <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />}
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{title}</div>
            {subtitle && <div className="text-[10px] text-slate-300 truncate">{subtitle}</div>}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void handleTogglePopout()}
            className="p-1.5 rounded-md text-slate-300 hover:text-amber-300 hover:bg-white/10 cursor-pointer"
            title={
              pipWindow
                ? 'Dock panel back into main window'
                : 'Pop out floating window (move outside screen / 2nd monitor)'
            }
            aria-label={pipWindow ? `Dock ${title}` : `Pop out ${title} window`}
          >
            {pipWindow ? <Minimize2 className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
          </button>
          {!pipWindow && (
            <button
              type="button"
              onClick={resetPosition}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              title="Reset panel position"
              aria-label={`Reset ${title} position`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (pipWindow && !pipWindow.closed) pipWindow.close();
              setPipWindow(null);
              onClose();
            }}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label={`Close ${title}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Background Opacity Control (0% full transparent to 100% solid) */}
      <div
        style={{
          backgroundColor: isFullyTransparent ? 'rgba(0, 0, 0, 0.22)' : 'rgba(0, 0, 0, 0.2)',
        }}
        className="flex items-center gap-2 px-3 py-1.5 border-b border-white/10 text-[10px] text-slate-200"
      >
        <span className="whitespace-nowrap">Opacity</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={state.opacity}
          onChange={(e) => setState((prev) => ({ ...prev, opacity: Number(e.target.value) }))}
          className="studio-slider flex-1"
          aria-label={`${title} background opacity`}
        />
        <span className="font-mono tabular-nums text-amber-300 w-9 text-right">
          {Math.round(state.opacity * 100)}%
        </span>
      </div>

      {pipNotice && (
        <div className="px-3 py-1.5 bg-amber-500/20 border-b border-amber-400/30 text-[10px] text-amber-200 leading-snug">
          {pipNotice}
        </div>
      )}

      {children}
    </aside>
  );

  if (pipWindow && !pipWindow.closed) {
    return createPortal(panelContent, pipWindow.document.body);
  }

  return panelContent;
}
