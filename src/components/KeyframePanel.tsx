import React from 'react';
import { ChevronLeft, ChevronRight, Diamond, Plus, Trash2 } from 'lucide-react';
import {
  findKeyframeAtTime,
  formatTimecode,
  KEYFRAME_TIME_TOLERANCE,
} from '../editor/timelineEngine';
import { Keyframe, KeyframeEasing } from '../editor/types';

interface KeyframePanelProps {
  title?: string;
  keyframes: Keyframe[] | undefined;
  localTime: number;
  duration: number;
  itemStartTime: number;
  onAddOrUpdateKeyframe: (easing?: KeyframeEasing) => void;
  onRemoveKeyframeAtCurrent: () => void;
  onRemoveKeyframeById: (id: string) => void;
  onChangeEasing: (id: string, easing: KeyframeEasing) => void;
  onSeekToGlobalTime: (globalTime: number) => void;
}

export const KeyframePanel: React.FC<KeyframePanelProps> = ({
  title = 'Pontos de quadro-chave',
  keyframes,
  localTime,
  duration,
  itemStartTime,
  onAddOrUpdateKeyframe,
  onRemoveKeyframeAtCurrent,
  onRemoveKeyframeById,
  onChangeEasing,
  onSeekToGlobalTime,
}) => {
  const list = [...(keyframes ?? [])].sort((a, b) => a.time - b.time);
  const clampedLocal = Math.max(0, Math.min(duration, localTime));
  const activeKf = findKeyframeAtTime(list, clampedLocal, KEYFRAME_TIME_TOLERANCE);

  const prevKf = [...list]
    .reverse()
    .find((kf) => kf.time < clampedLocal - KEYFRAME_TIME_TOLERANCE);
  const nextKf = list.find((kf) => kf.time > clampedLocal + KEYFRAME_TIME_TOLERANCE);

  return (
    <div
      data-testid="keyframe-panel"
      className="space-y-3 rounded-2xl border border-amber-200/90 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Diamond
            className={`h-3.5 w-3.5 shrink-0 ${
              activeKf ? 'fill-amber-500 text-amber-500' : 'text-amber-600 dark:text-amber-400'
            }`}
            aria-hidden="true"
          />
          <span className="truncate font-display text-xs font-bold text-slate-900 dark:text-white">
            {title}
          </span>
        </div>
        <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
          {list.length} {list.length === 1 ? 'ponto' : 'pontos'}
        </span>
      </div>

      {/* Primary Add / Remove + Prev / Next Row */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={!prevKf}
          onClick={() => prevKf && onSeekToGlobalTime(itemStartTime + prevKf.time)}
          aria-label="Ir para o quadro-chave anterior"
          title="Quadro-chave anterior"
          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 dark:border-[#2A3248] bg-white dark:bg-[#141925] text-slate-700 dark:text-slate-200 hover:border-amber-500 disabled:opacity-35 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {activeKf ? (
          <button
            type="button"
            data-testid="keyframe-toggle-btn"
            onClick={onRemoveKeyframeAtCurrent}
            className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-950/50 px-2.5 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Remover ponto</span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="keyframe-toggle-btn"
            onClick={() => onAddOrUpdateKeyframe('ease-in-out')}
            className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500 bg-amber-500 px-2.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-600 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Marcar em {formatTimecode(clampedLocal)}</span>
          </button>
        )}

        <button
          type="button"
          disabled={!nextKf}
          onClick={() => nextKf && onSeekToGlobalTime(itemStartTime + nextKf.time)}
          aria-label="Ir para o próximo quadro-chave"
          title="Próximo quadro-chave"
          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 dark:border-[#2A3248] bg-white dark:bg-[#141925] text-slate-700 dark:text-slate-200 hover:border-amber-500 disabled:opacity-35 cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Easing selector when standing on an active keyframe */}
      {activeKf && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Curva de movimento
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-white dark:bg-[#141925] p-0.5 border border-slate-200 dark:border-[#262E42]">
            {(
              [
                { id: 'ease-in-out', label: 'Suave' },
                { id: 'linear', label: 'Linear' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeEasing(activeKf.id, opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  activeKf.easing === opt.id
                    ? 'bg-amber-500 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* List of existing keyframes for 1-click jump or deletion */}
      {list.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {list.map((kf) => {
            const isCurrent = activeKf?.id === kf.id;
            return (
              <div
                key={kf.id}
                className={`inline-flex items-center overflow-hidden rounded-lg border text-[11px] font-mono tabular-nums ${
                  isCurrent
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : 'border-slate-200 dark:border-[#2A3248] bg-white dark:bg-[#141925] text-slate-700 dark:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSeekToGlobalTime(itemStartTime + kf.time)}
                  className="inline-flex items-center gap-1 px-2 py-1 font-semibold cursor-pointer"
                  title={`Ir para quadro-chave em ${kf.time.toFixed(1)}s`}
                >
                  <Diamond className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  <span>{kf.time.toFixed(1)}s</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveKeyframeById(kf.id)}
                  aria-label={`Excluir quadro-chave em ${kf.time.toFixed(1)}s`}
                  className={`flex items-center justify-center px-1.5 py-1 cursor-pointer ${
                    isCurrent
                      ? 'hover:bg-amber-600 text-white/90'
                      : 'hover:bg-red-50 dark:hover:bg-red-950/60 text-slate-400 hover:text-red-500'
                  }`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          Marque um ponto, avance a agulha na linha do tempo e ajuste zoom, posição, rotação ou efeito para animar suavemente.
        </p>
      )}
    </div>
  );
};
