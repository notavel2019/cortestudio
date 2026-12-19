import React, { useRef } from 'react';

export function TimelineDivider({ height, resize }: {height: number; resize: (height: number) => void}) {
  const drag = useRef({ y: 0, height });
  const change = (value: number) => resize(Math.max(208, Math.min(520, Math.floor(window.innerHeight * 0.48), value)));
  return <div role="separator" tabIndex={0} aria-label="Altura da linha do tempo"
    aria-orientation="horizontal" aria-valuenow={height} aria-valuemin={208} aria-valuemax={520}
    title="Arraste para redimensionar. Clique duas vezes para restaurar."
    className="hidden sm:flex h-2 shrink-0 cursor-row-resize touch-none items-center justify-center bg-slate-100 dark:bg-[#131723] hover:bg-violet-500/30 focus-visible:outline-violet-500"
    onPointerDown={e => {
      drag.current = {y: e.clientY, height};
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) change(drag.current.height + drag.current.y - e.clientY);
    }}
    onDoubleClick={() => change(248)}
    onKeyDown={e => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        change(height + (e.key === 'ArrowUp' ? 16 : -16));
      }
    }}>
    <span className="w-12 h-1 rounded-full bg-slate-400" />
  </div>;
}
