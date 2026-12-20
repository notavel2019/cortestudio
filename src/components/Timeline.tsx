import { Filmstrip } from './Filmstrip';
import AudioWaveform from './AudioWaveform';
import { zoomScroll, snapDelta } from '../editor/timelineView';
import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Film,
  Layers,
  MessageSquareText,
  Music,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeClipSpans,
  formatTimecode,
  getProjectDuration,
  KEYFRAME_TIME_TOLERANCE,
  MIN_CLIP_DURATION,
  moveOverlayLayerTime,
  moveTimedRange,
  resizeClipEdge,
  resizeOverlayLayerEdge,
  resizeTimedRangeEdge,
} from '../editor/timelineEngine';
import {
  Keyframe,
  OverlayLayer,
  SelectionTarget,
  TransitionType,
  VideoClip,
  VideoProject,
} from '../editor/types';

interface TimelineProps {
  project: VideoProject;
  currentTime: number;
  magnet: boolean;
  zoomPxPerSec: number;
  selection: SelectionTarget;
  onSeek: (time: number) => void;
  onSelect: (target: SelectionTarget) => void;
  onSelectTransition: (clipId: string) => void;
  onCreateLayerTrack: () => void;
  onDeleteLayerTrack: (trackId: string) => void;
  onToggleLayerTrackVisibility: (trackId: string) => void;
  onTransferLayer: (id:string,track:string)=>void;
  onBeginDragHistory: () => void;
  onUpdateOverlayLayerTimingLive: (
    id: string,
    startTime: number,
    endTime: number,
    trimStart?: number,
  ) => void;
  onUpdateClipTimingLive: (
    clipId: string,
    trimStart: number,
    trimEnd: number,
    sourceDuration?: number,
  ) => void;
  onUpdateTextTimingLive: (id: string, startTime: number, endTime: number) => void;
  onUpdateStickerTimingLive: (id: string, startTime: number, endTime: number) => void;
  onUpdateAudioTimingLive: (
    id: string,
    startTime: number,
    duration: number,
    trimStart: number,
  ) => void;
}

const TRANSITION_SHORT: Record<TransitionType, string> = {
  none: '+',
  fade: 'D',
  'slide-left': 'S',
  zoom: 'Z',
  flash: 'F',
};

type TimelineDragState =
  | {
      kind: 'layer';
      mode: 'move' | 'trim-left' | 'trim-right';
      id: string;
      startClientX: number;
      originLayer: OverlayLayer;
      historyCommitted: boolean;
      moved: boolean;
    }
  | {
      kind: 'clip';
      mode: 'trim-left' | 'trim-right';
      id: string;
      startClientX: number;
      originClip: VideoClip;
      historyCommitted: boolean;
      moved: boolean;
    }
  | {
      kind: 'text' | 'sticker';
      mode: 'move' | 'trim-left' | 'trim-right';
      id: string;
      startClientX: number;
      originStart: number;
      originEnd: number;
      historyCommitted: boolean;
      moved: boolean;
    }
  | {
      kind: 'audio';
      mode: 'move' | 'trim-left' | 'trim-right';
      id: string;
      startClientX: number;
      originStart: number;
      originDuration: number;
      originTrimStart: number;
      originSourceDuration: number;
      isLoopable: boolean;
      historyCommitted: boolean;
      moved: boolean;
    };

export const Timeline: React.FC<TimelineProps> = ({
  project,
  currentTime,
  magnet,
  zoomPxPerSec,
  selection,
  onSeek,
  onSelect,
  onSelectTransition,
  onCreateLayerTrack,
  onDeleteLayerTrack,
  onToggleLayerTrackVisibility,
  onTransferLayer,
  onBeginDragHistory,
  onUpdateOverlayLayerTimingLive,
  onUpdateClipTimingLive,
  onUpdateTextTimingLive,
  onUpdateStickerTimingLive,
  onUpdateAudioTimingLive,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const rulerTrackRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef(false);
  const [dropTrack,setDropTrack] = useState<string|null>(null);
  const targetTrack = useRef<string|null>(null);
  const initialY = useRef(0);
  const dragRef = useRef<TimelineDragState | null>(null);
  const suppressClickRef = useRef(false);
  const [dragBadge, setDragBadge] = useState<string | null>(null);

  const spans = useMemo(() => computeClipSpans(project.clips), [project.clips]);
  const layerTracks = project.layerTracks ?? [];
  const overlayLayers = project.overlayLayers ?? [];
  const totalDuration = useMemo(() => Math.max(4, getProjectDuration(project)), [project]);
  // Give generous right-hand breathing room so users can drag layers right or stretch duration freely
  const extraTailSeconds = 6;
  const contentWidth = Math.max(
    640,
    Math.ceil((totalDuration + extraTailSeconds) * zoomPxPerSec),
  );

  const ticks = useMemo(() => {
    const step = zoomPxPerSec >= 75 ? 1 : 2;
    const arr: number[] = [];
    for (let t = 0; t <= Math.ceil(totalDuration) + extraTailSeconds; t += step) {
      arr.push(t);
    }
    return arr;
  }, [totalDuration, zoomPxPerSec]);

  const seekFromClientX = (clientX: number) => {
    const area = rulerTrackRef.current;
    if (!area) return;
    const rect = area.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    const nextTime = Math.max(0, Math.min(totalDuration, x / zoomPxPerSec));
    onSeek(Number(nextTime.toFixed(2)));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isScrubbingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    seekFromClientX(e.clientX);
  };

  const handleRulerPointerUp = () => {
    isScrubbingRef.current = false;
  };

  const startItemDrag = (
    e: React.PointerEvent<HTMLElement>,
    state: TimelineDragState,
    selectTarget: SelectionTarget,
  ) => {
    e.stopPropagation();
    onSelect(selectTarget);
    initialY.current = e.clientY;
    dragRef.current = state;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointerId
    }
  };

  const handleItemPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const deltaPx = e.clientX - drag.startClientX;
    const movingPip = drag.kind==='layer' && drag.mode==='move';
    const vertical = movingPip && Math.abs(e.clientY-initialY.current)>6;
    if (!drag.moved && Math.abs(deltaPx)<3 && !vertical) return;
    if (movingPip) {
      const row = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-pip-track]');
      const id = row?.dataset.pipTrack;
      targetTrack.current = id && id!==drag.originLayer.trackId && layerTracks.some(t=>t.id===id && t.visible) ? id : null;
      setDropTrack(targetTrack.current);
    }

    if (!drag.historyCommitted) {
      onBeginDragHistory();
      drag.historyCommitted = true;
    }
    drag.moved = true;
    let deltaSec = deltaPx / zoomPxPerSec;
    if (magnet && !e.altKey && drag.kind !== 'clip') {
      const start = drag.kind === 'layer' ? drag.originLayer.startTime : drag.originStart;
      const end = drag.kind === 'layer' ? drag.originLayer.endTime :
        drag.kind === 'audio' ? start + drag.originDuration : drag.originEnd;
      const edges = drag.mode === 'move' ? [start, end] : [drag.mode === 'trim-left' ? start : end];
      const targets = [0, currentTime, ...spans.map(span => span.timelineEnd)];
      for (const item of [...overlayLayers, ...project.texts, ...project.stickers, ...(project.subtitles ?? [])]) {
        if (item.id !== drag.id) targets.push(item.startTime, item.endTime);
      }
      for (const audio of project.audios) {
        if (audio.id !== drag.id) targets.push(audio.startTime, audio.startTime + audio.duration);
      }
      deltaSec = snapDelta(deltaSec, edges, targets, zoomPxPerSec);
    }

    if (drag.kind === 'layer') {
      if (vertical && Math.abs(deltaPx)<10) deltaSec=0;
      const updated =
        drag.mode === 'move'
          ? moveOverlayLayerTime(drag.originLayer, deltaSec)
          : resizeOverlayLayerEdge(
              drag.originLayer,
              drag.mode === 'trim-left' ? 'left' : 'right',
              deltaSec,
            );
      onUpdateOverlayLayerTimingLive(
        drag.id,
        updated.startTime,
        updated.endTime,
        updated.trimStart,
      );
      const dur = Math.max(MIN_CLIP_DURATION, updated.endTime - updated.startTime);
      setDragBadge(
        `${drag.originLayer.name} · ${formatTimecode(updated.startTime)} → ${formatTimecode(updated.endTime)} (${dur.toFixed(1)}s)`,
      );
      return;
    }

    if (drag.kind === 'clip') {
      const updated = resizeClipEdge(
        drag.originClip,
        drag.mode === 'trim-left' ? 'left' : 'right',
        deltaSec,
      );
      onUpdateClipTimingLive(
        drag.id,
        updated.trimStart,
        updated.trimEnd,
        updated.sourceDuration,
      );
      const effDur = Math.max(
        MIN_CLIP_DURATION,
        (updated.trimEnd - updated.trimStart) / Math.max(0.25, updated.speed || 1),
      );
      setDragBadge(`${drag.originClip.name} · Duração: ${effDur.toFixed(1)}s`);
      return;
    }

    if (drag.kind === 'text' || drag.kind === 'sticker') {
      const nextRange =
        drag.mode === 'move'
          ? moveTimedRange(drag.originStart, drag.originEnd, deltaSec)
          : resizeTimedRangeEdge(
              drag.originStart,
              drag.originEnd,
              drag.mode === 'trim-left' ? 'left' : 'right',
              deltaSec,
            );
      if (drag.kind === 'text') {
        onUpdateTextTimingLive(drag.id, nextRange.startTime, nextRange.endTime);
      } else {
        onUpdateStickerTimingLive(drag.id, nextRange.startTime, nextRange.endTime);
      }
      const dur = Math.max(MIN_CLIP_DURATION, nextRange.endTime - nextRange.startTime);
      setDragBadge(
        `${formatTimecode(nextRange.startTime)} → ${formatTimecode(nextRange.endTime)} (${dur.toFixed(1)}s)`,
      );
      return;
    }

    if (drag.kind === 'audio') {
      if (drag.mode === 'move') {
        const nextStart = Math.max(0, Number((drag.originStart + deltaSec).toFixed(2)));
        onUpdateAudioTimingLive(drag.id, nextStart, drag.originDuration, drag.originTrimStart);
        setDragBadge(
          `Áudio · Início ${formatTimecode(nextStart)} (${drag.originDuration.toFixed(1)}s)`,
        );
      } else if (drag.mode === 'trim-right') {
        const maxDur = drag.isLoopable
          ? 120
          : Math.max(MIN_CLIP_DURATION, drag.originSourceDuration - drag.originTrimStart);
        const nextDur = Number(
          Math.max(MIN_CLIP_DURATION, Math.min(maxDur, drag.originDuration + deltaSec)).toFixed(2),
        );
        onUpdateAudioTimingLive(drag.id, drag.originStart, nextDur, drag.originTrimStart);
        setDragBadge(`Áudio · Duração ${nextDur.toFixed(1)}s`);
      } else {
        const maxLeft = -Math.min(drag.originStart, drag.isLoopable ? drag.originStart : drag.originTrimStart);
        const maxRight = Math.max(0, drag.originDuration - MIN_CLIP_DURATION);
        const applied = Number(Math.max(maxLeft, Math.min(maxRight, deltaSec)).toFixed(2));
        const nextStart = Number(Math.max(0, drag.originStart + applied).toFixed(2));
        const nextDur = Number(Math.max(MIN_CLIP_DURATION, drag.originDuration - applied).toFixed(2));
        const nextTrim = Number(Math.max(0, drag.originTrimStart + applied).toFixed(2));
        onUpdateAudioTimingLive(drag.id, nextStart, nextDur, nextTrim);
        setDragBadge(`Áudio · ${formatTimecode(nextStart)} (${nextDur.toFixed(1)}s)`);
      }
    }
  };

  const handleItemPointerUp = (e:React.PointerEvent<HTMLElement>) => {
    const drag=dragRef.current;
    if (e.type==='pointerup' && drag?.kind==='layer' && drag.mode==='move' && drag.moved && targetTrack.current) {
      onTransferLayer(drag.id,targetTrack.current);
    }
    targetTrack.current = null;
    setDropTrack(null);
    if (dragRef.current?.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
    dragRef.current = null;
    setDragBadge(null);
  };

  const renderKeyframeDiamonds = (
    keyframes: Keyframe[] | undefined,
    itemStartTime: number,
    target: SelectionTarget,
  ) => {
    if (!keyframes || keyframes.length === 0) return null;
    return keyframes.map((kf) => {
      const globalTime = itemStartTime + kf.time;
      const isAtPlayhead = Math.abs(currentTime - globalTime) <= KEYFRAME_TIME_TOLERANCE;
      return (
        <button
          key={kf.id}
          type="button"
          data-testid="timeline-keyframe-diamond"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(target);
            onSeek(Number(globalTime.toFixed(2)));
          }}
          style={{ left: `${Math.max(2, globalTime * zoomPxPerSec - 6)}px` }}
          aria-label={`Ir para quadro-chave em ${formatTimecode(globalTime)}`}
          title={`Quadro-chave (${formatTimecode(globalTime)})`}
          className={`absolute top-1/2 z-25 h-3 w-3 -translate-y-1/2 rotate-45 rounded-[2px] border transition-transform cursor-pointer ${
            isAtPlayhead
              ? 'scale-125 border-white bg-[#FF4F38] shadow-[0_0_0_2px_rgba(255,79,56,0.45)]'
              : 'border-white bg-amber-400 hover:scale-125 hover:bg-amber-300 shadow-xs'
          }`}
        />
      );
    });
  };

  const previousZoom = useRef(zoomPxPerSec);
  React.useLayoutEffect(() => {
    const viewport = scrollContainerRef.current;
    const ruler = rulerTrackRef.current;
    const before = previousZoom.current;
    previousZoom.current = zoomPxPerSec;
    if (!viewport || !ruler || before === zoomPxPerSec) return;
    const header = ruler.getBoundingClientRect().left - viewport.getBoundingClientRect().left + viewport.scrollLeft;
    viewport.scrollLeft = zoomScroll(viewport.scrollLeft, viewport.clientWidth - header, currentTime, before, zoomPxPerSec);
  }, [zoomPxPerSec, currentTime]);

  const playheadLeft = currentTime * zoomPxPerSec;

  return (
    <div className="relative flex h-full min-h-[208px] flex-col border-t border-slate-200/85 dark:border-[#22283B] bg-[#F8FAFC] dark:bg-[#0F131D] select-none">
      {/* Live CapCut-style floating timing badge during drag/trim */}
      {dragBadge && (
        <div
          role="status"
          data-testid="timeline-drag-badge"
          className="pointer-events-none absolute top-1.5 right-3 z-50 rounded-lg border border-violet-500/40 bg-[#12151B]/95 px-2.5 py-1 font-mono text-[11px] font-semibold text-white shadow-lg tabular-nums"
        >
          {dragBadge}
        </div>
      )}

      {/* Unified Bidirectional Scroll Container (Sticky top ruler + Sticky left track headers) */}
      <div
        ref={scrollContainerRef}
        className="studio-scroll relative flex-1 overflow-auto"
      >
        <div className="relative w-max min-w-full">
          {/* Row 0: Sticky Time Ruler */}
          <div className="sticky top-0 z-30 flex border-b border-slate-200/80 dark:border-[#22283B] bg-white dark:bg-[#161C2B]">
            <div className="sticky left-0 z-40 flex h-8 w-[108px] sm:w-[144px] shrink-0 items-center justify-between gap-1 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#141925] px-2">
              <span className="font-mono text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                CAMADAS
              </span>
              <button
                type="button"
                data-testid="timeline-add-layer-btn"
                onClick={onCreateLayerTrack}
                title="Criar nova camada"
                aria-label="Criar nova camada na linha do tempo"
                className="inline-flex h-6 items-center gap-0.5 rounded-lg bg-violet-50 dark:bg-violet-500/20 px-1.5 text-[10px] font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/30 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Nova</span>
              </button>
            </div>

            <div
              ref={rulerTrackRef}
              role="slider"
              tabIndex={0}
              aria-label="Agulha da linha do tempo"
              aria-valuemin={0}
              aria-valuemax={Number(totalDuration.toFixed(1))}
              aria-valuenow={Number(currentTime.toFixed(1))}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') onSeek(Math.min(totalDuration, currentTime + 0.5));
                if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 0.5));
              }}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              onPointerCancel={handleRulerPointerUp}
              style={{ width: `${contentWidth}px` }}
              className="relative h-8 shrink-0 cursor-ew-resize bg-white dark:bg-[#161C2B] touch-none"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * zoomPxPerSec}px` }}
                  className="pointer-events-none absolute top-0 flex h-full flex-col justify-end border-l border-slate-200 dark:border-[#2A3248] pl-1 pb-1"
                >
                  <span className="font-mono text-[10px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                    {formatTimecode(sec).slice(0, 5)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Dynamic User-Created Layer Tracks (PiP photos/videos/cards with drag-move & CapCut arrow handles) */}
          {[...layerTracks].reverse().map((track) => {
            const trackItems = overlayLayers.filter((l) => l.trackId === track.id);
            return (
              <div
                key={track.id}
                data-pip-track={track.id}
                data-drop={dropTrack===track.id}
                data-testid={`custom-layer-row-${track.id}`}
                className="flex border-b border-slate-200/70 dark:border-[#1E2436]"
              >
                <div className="sticky left-0 z-20 flex h-11 w-[108px] sm:w-[144px] shrink-0 items-center justify-between gap-1 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#141925] px-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Layers
                      className={`hidden sm:block h-3.5 w-3.5 shrink-0 ${
                        track.visible ? 'text-violet-500' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`truncate text-[11px] font-semibold ${
                        track.visible
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-400 line-through'
                      }`}
                    >
                      <span className="sm:hidden">{track.name.replace(/^Camada /,'C')}</span>
                      <span className="hidden sm:inline">{track.name}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLayerTrackVisibility(track.id)}
                      aria-label={
                        track.visible ? `Ocultar ${track.name}` : `Mostrar ${track.name}`
                      }
                      title={track.visible ? 'Ocultar camada' : 'Mostrar camada'}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      {track.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      data-testid={`delete-layer-track-${track.id}`}
                      onClick={() => onDeleteLayerTrack(track.id)}
                      aria-label={`Excluir ${track.name}`}
                      title="Excluir camada"
                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div
                  style={{ width: `${contentWidth}px` }}
                  className={`relative h-11 shrink-0 ${
                    track.visible
                      ? 'bg-violet-50/40 dark:bg-[#121121]'
                      : 'bg-slate-100/70 dark:bg-[#0B0D14] opacity-55'
                  }`}
                >
                  {trackItems.length === 0 ? (
                    <span className="pointer-events-none flex h-full items-center px-3 text-[11px] text-slate-400 dark:text-slate-500">
                      Camada vazia — abra "Camadas" para adicionar foto, vídeo ou cartão
                    </span>
                  ) : (
                    trackItems.map((layer) => {
                      const leftPx = layer.startTime * zoomPxPerSec;
                      const dur = Math.max(MIN_CLIP_DURATION, layer.endTime - layer.startTime);
                      const widthPx = Math.max(56, dur * zoomPxPerSec);
                      const isSelected = selection?.type === 'layer' && selection.id === layer.id;

                      return (
                        <React.Fragment key={layer.id}>
                          <div
                            data-testid={`layer-bar-${layer.id}`}
                            data-start-time={layer.startTime.toFixed(2)}
                            data-end-time={layer.endTime.toFixed(2)}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            className={`group absolute top-1 bottom-1 flex items-stretch overflow-hidden rounded-lg border transition-shadow touch-none ${
                              isSelected
                                ? 'z-20 border-white dark:border-violet-300 bg-violet-600 dark:bg-violet-700 text-white shadow-md ring-2 ring-violet-500/60'
                                : 'z-10 border-violet-300 dark:border-violet-500/45 bg-violet-100 dark:bg-[#231940] text-violet-950 dark:text-violet-100 hover:border-violet-400'
                            }`}
                          >
                            {layer.kind==='image' && layer.src && <img alt="" draggable={false} src={layer.src}
                              className="absolute inset-0 size-full object-cover pointer-events-none opacity-35" />}
                            {layer.kind==='video' && layer.src && <Filmstrip src={layer.src} start={layer.trimStart ?? 0}
                              end={(layer.trimStart ?? 0)+dur} width={widthPx} />}
                            {/* Left trim handle */}
                            <button
                              type="button"
                              data-testid={`layer-trim-left-${layer.id}`}
                              aria-label={`Puxar início de ${layer.name} para esquerda ou direita`}
                              title="Arraste para aumentar ou diminuir início"
                              onPointerDown={(e) =>
                                startItemDrag(
                                  e,
                                  {
                                    kind: 'layer',
                                    mode: 'trim-left',
                                    id: layer.id,
                                    startClientX: e.clientX,
                                    originLayer: { ...layer },
                                    historyCommitted: false,
                                    moved: false,
                                  },
                                  { type: 'layer', id: layer.id },
                                )
                              }
                              onPointerMove={handleItemPointerMove}
                              onPointerUp={handleItemPointerUp}
                              onPointerCancel={handleItemPointerUp}
                              className={`flex w-4 sm:w-4.5 shrink-0 items-center justify-center cursor-ew-resize touch-none transition-colors ${
                                isSelected
                                  ? 'bg-white text-violet-700 hover:bg-violet-50'
                                  : 'bg-violet-200/85 dark:bg-violet-500/30 text-violet-800 dark:text-violet-100 opacity-85 group-hover:opacity-100 hover:bg-violet-300 dark:hover:bg-violet-500/50'
                              }`}
                            >
                              <ChevronLeft className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                            </button>

                            {/* Draggable Body: move layer freely left or right */}
                            <button
                              type="button"
                              data-testid={`layer-move-${layer.id}`}
                              onPointerDown={(e) =>
                                startItemDrag(
                                  e,
                                  {
                                    kind: 'layer',
                                    mode: 'move',
                                    id: layer.id,
                                    startClientX: e.clientX,
                                    originLayer: { ...layer },
                                    historyCommitted: false,
                                    moved: false,
                                  },
                                  { type: 'layer', id: layer.id },
                                )
                              }
                              onPointerMove={handleItemPointerMove}
                              onPointerUp={handleItemPointerUp}
                              onPointerCancel={handleItemPointerUp}
                              onClick={() => {
                                if (suppressClickRef.current) return;
                                onSelect({ type: 'layer', id: layer.id });
                                onSeek(layer.startTime + 0.05);
                              }}
                              aria-label={`Arrastar ou selecionar camada ${layer.name}`}
                              title="Arraste para mover na linha do tempo"
                              className="relative flex min-w-0 flex-1 items-center justify-between gap-1.5 px-1.5 text-left text-[11px] font-semibold cursor-grab active:cursor-grabbing touch-none"
                            >
                              <span className="flex min-w-0 items-center gap-1">
                                {layer.kind === 'color-card' && (
                                  <span
                                    style={{ backgroundColor: layer.color || '#FF4F38' }}
                                    className="h-2.5 w-2.5 rounded-sm border border-white/40 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                {layer.kind === 'video' && (
                                  layer.muted || (layer.volume ?? 100) === 0 ? (
                                    <VolumeX className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                                  ) : (
                                    <Volume2 className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
                                  )
                                )}
                                <span className="truncate">{layer.name}</span>
                              </span>
                              {widthPx >= 95 && (
                                <span
                                  className={`shrink-0 font-mono text-[9.5px] tabular-nums ${
                                    isSelected ? 'text-white/85' : 'text-violet-700/80 dark:text-violet-300/85'
                                  }`}
                                >
                                  {dur.toFixed(1)}s
                                </span>
                              )}
                            </button>

                            {/* CapCut-style Right Arrow Trim Handle */}
                            <button
                              type="button"
                              data-testid={`layer-trim-right-${layer.id}`}
                              aria-label={`Puxar fim de ${layer.name} para aumentar ou diminuir tempo`}
                              title="Arraste para aumentar ou diminuir duração"
                              onPointerDown={(e) =>
                                startItemDrag(
                                  e,
                                  {
                                    kind: 'layer',
                                    mode: 'trim-right',
                                    id: layer.id,
                                    startClientX: e.clientX,
                                    originLayer: { ...layer },
                                    historyCommitted: false,
                                    moved: false,
                                  },
                                  { type: 'layer', id: layer.id },
                                )
                              }
                              onPointerMove={handleItemPointerMove}
                              onPointerUp={handleItemPointerUp}
                              onPointerCancel={handleItemPointerUp}
                              className={`flex w-4 sm:w-4.5 shrink-0 items-center justify-center cursor-ew-resize touch-none transition-colors ${
                                isSelected
                                  ? 'bg-white text-violet-700 hover:bg-violet-50'
                                  : 'bg-violet-200/85 dark:bg-violet-500/30 text-violet-800 dark:text-violet-100 opacity-85 group-hover:opacity-100 hover:bg-violet-300 dark:hover:bg-violet-500/50'
                              }`}
                            >
                              <ChevronRight className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                            </button>
                          </div>

                          {renderKeyframeDiamonds(layer.keyframes, layer.startTime, {
                            type: 'layer',
                            id: layer.id,
                          })}
                        </React.Fragment>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}

          {/* Track 1: Main Video/Photo Clips (with CapCut-style arrow duration handles) */}
          <div className="flex border-b border-slate-200/70 dark:border-[#1E2436]">
            <div className="sticky left-0 z-20 flex h-14 w-[108px] sm:w-[144px] shrink-0 items-center gap-1.5 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#141925] px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              <Film className="h-3.5 w-3.5 text-[#FF4F38] shrink-0" aria-hidden="true" />
              <span className="truncate">Vídeo</span>
            </div>

            <div
              data-testid="video-track"
              style={{ width: `${contentWidth}px` }}
              className="relative flex h-14 shrink-0 items-center bg-slate-100/75 dark:bg-[#0D1018]"
            >
              {spans.length === 0 ? (
                <span className="px-4 text-xs text-slate-500 dark:text-slate-400">
                  Nenhum clipe adicionado — toque em Mídia para importar
                </span>
              ) : (
                spans.map((span, idx) => {
                  const widthPx = Math.max(54, span.effectiveDuration * zoomPxPerSec);
                  const leftPx = span.timelineStart * zoomPxPerSec;
                  const isSelected =
                    selection?.type === 'clip' && selection.id === span.clip.id;
                  const hasNext = idx < spans.length - 1;

                  return (
                    <React.Fragment key={span.clip.id}>
                      <div
                        data-testid={`video-clip-${idx}`}
                        data-duration={span.effectiveDuration.toFixed(2)}
                        style={{
                          left: `${leftPx}px`,
                          width: `${widthPx - 2}px`,
                        }}
                        className={`group absolute top-1.5 bottom-1.5 flex items-stretch overflow-hidden rounded-xl border transition-all ${
                          isSelected
                            ? 'z-15 border-white bg-[#1E1A26] ring-2 ring-[#FF4F38] shadow-sm'
                            : 'z-10 border-slate-300 dark:border-[#2B344A] bg-slate-800 hover:border-slate-400 dark:hover:border-[#445170]'
                        }`}
                      >
                        {span.clip.kind === 'video' && (
                          <Filmstrip src={span.clip.src} start={span.clip.trimStart} end={span.clip.trimEnd} width={widthPx} />
                        )}
                        {span.clip.kind === 'image' && (
                          <img
                            src={span.clip.src}
                            alt=""
                            aria-hidden="true"
                            referrerPolicy="no-referrer"
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-50"
                          />
                        )}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/25" />

                        {/* CapCut Left Arrow Handle on Clip */}
                        <button
                          type="button"
                          data-testid={`clip-trim-left-${idx}`}
                          aria-label={`Puxar início do clipe ${span.clip.name}`}
                          title="Arraste para aumentar ou diminuir início"
                          onPointerDown={(e) =>
                            startItemDrag(
                              e,
                              {
                                kind: 'clip',
                                mode: 'trim-left',
                                id: span.clip.id,
                                startClientX: e.clientX,
                                originClip: { ...span.clip },
                                historyCommitted: false,
                                moved: false,
                              },
                              { type: 'clip', id: span.clip.id },
                            )
                          }
                          onPointerMove={handleItemPointerMove}
                          onPointerUp={handleItemPointerUp}
                          onPointerCancel={handleItemPointerUp}
                          className={`relative z-20 flex w-4 shrink-0 items-center justify-center cursor-ew-resize touch-none transition-opacity ${
                            isSelected
                              ? 'bg-white text-[#FF4F38] opacity-100'
                              : 'bg-black/45 text-white/90 opacity-0 group-hover:opacity-100 hover:bg-[#FF4F38]'
                          }`}
                        >
                          <ChevronLeft className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                        </button>

                        {/* Clickable Clip Body */}
                        <button
                          type="button"
                          onClick={() => {
                            if (suppressClickRef.current) return;
                            onSelect({ type: 'clip', id: span.clip.id });
                            onSeek(span.timelineStart + 0.05);
                          }}
                          aria-label={`Selecionar clipe ${span.clip.name}`}
                          className="relative z-10 flex min-w-0 flex-1 flex-col justify-between px-1.5 py-1 text-left cursor-pointer"
                        >
                          <span className="truncate text-[11px] font-semibold text-white drop-shadow">
                            {span.clip.name}
                          </span>
                          <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-200 tabular-nums drop-shadow">
                            <span>{span.effectiveDuration.toFixed(1)}s</span>
                            {span.clip.speed !== 1 && <span>· {span.clip.speed}x</span>}
                            {span.clip.muted && <span>· Mudo</span>}
                          </div>
                        </button>

                        {/* CapCut Right Arrow Handle on Clip */}
                        <button
                          type="button"
                          data-testid={`clip-trim-right-${idx}`}
                          aria-label={`Puxar fim do clipe ${span.clip.name} para aumentar ou diminuir duração`}
                          title="Arraste para aumentar ou diminuir tempo de tela"
                          onPointerDown={(e) =>
                            startItemDrag(
                              e,
                              {
                                kind: 'clip',
                                mode: 'trim-right',
                                id: span.clip.id,
                                startClientX: e.clientX,
                                originClip: { ...span.clip },
                                historyCommitted: false,
                                moved: false,
                              },
                              { type: 'clip', id: span.clip.id },
                            )
                          }
                          onPointerMove={handleItemPointerMove}
                          onPointerUp={handleItemPointerUp}
                          onPointerCancel={handleItemPointerUp}
                          className={`relative z-20 flex w-4 shrink-0 items-center justify-center cursor-ew-resize touch-none transition-opacity ${
                            isSelected
                              ? 'bg-white text-[#FF4F38] opacity-100'
                              : 'bg-black/45 text-white/90 opacity-0 group-hover:opacity-100 hover:bg-[#FF4F38]'
                          }`}
                        >
                          <ChevronRight className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                        </button>
                      </div>

                      {renderKeyframeDiamonds(span.clip.keyframes, span.timelineStart, {
                        type: 'clip',
                        id: span.clip.id,
                      })}

                      {/* Transition Junction Button (anchored top-seam so trim arrows stay unobstructed) */}
                      {hasNext && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTransition(span.clip.id);
                          }}
                          style={{ left: `${span.timelineEnd * zoomPxPerSec - 11}px` }}
                          aria-label={`Editar transição após ${span.clip.name}`}
                          title={`Transição: ${span.clip.transitionOut}`}
                          className={`absolute top-0.5 z-30 flex h-5 w-5 items-center justify-center rounded-md border font-mono text-[9.5px] font-bold shadow-xs transition-colors cursor-pointer ${
                            span.clip.transitionOut !== 'none'
                              ? 'border-[#FF4F38] bg-[#FF4F38] text-white'
                              : 'border-slate-300 dark:border-[#3B445E] bg-white dark:bg-[#192030] text-slate-700 dark:text-slate-200 hover:border-[#FF4F38]'
                          }`}
                        >
                          {TRANSITION_SHORT[span.clip.transitionOut]}
                        </button>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>

          {/* Track 2: Text & Bullet Overlays (draggable + arrow trim handles) */}
          <div className="flex border-b border-slate-200/70 dark:border-[#1E2436]">
            <div className="sticky left-0 z-20 flex h-9 w-[108px] sm:w-[144px] shrink-0 items-center gap-1.5 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#141925] px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <Type className="h-3.5 w-3.5 text-sky-500 shrink-0" aria-hidden="true" />
              <span className="truncate">Texto</span>
            </div>

            <div
              data-testid="text-track"
              style={{ width: `${contentWidth}px` }}
              className="relative h-9 shrink-0 bg-white/70 dark:bg-[#10141F]"
            >
              {project.texts.map((txt) => {
                const leftPx = txt.startTime * zoomPxPerSec;
                const widthPx = Math.max(48, (txt.endTime - txt.startTime) * zoomPxPerSec);
                const isSelected = selection?.type === 'text' && selection.id === txt.id;
                const firstLine = txt.content.split('\n')[0] || 'Texto';
                const isBullet = txt.listStyle && txt.listStyle !== 'none';
                return (
                  <React.Fragment key={txt.id}>
                    <div
                      style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                      className={`group absolute top-1 bottom-1 flex items-stretch overflow-hidden rounded-lg border transition-colors touch-none ${
                        isSelected
                          ? 'z-20 border-white dark:border-sky-300 bg-sky-600 dark:bg-[#0369A1] text-white shadow-sm ring-1 ring-sky-400'
                          : 'z-10 border-sky-300 dark:border-sky-500/45 bg-sky-100 dark:bg-[#112A40] text-sky-900 dark:text-sky-100 hover:bg-sky-200 dark:hover:bg-[#153552]'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={`Puxar início do texto ${firstLine}`}
                        onPointerDown={(e) =>
                          startItemDrag(
                            e,
                            {
                              kind: 'text',
                              mode: 'trim-left',
                              id: txt.id,
                              startClientX: e.clientX,
                              originStart: txt.startTime,
                              originEnd: txt.endTime,
                              historyCommitted: false,
                              moved: false,
                            },
                            { type: 'text', id: txt.id },
                          )
                        }
                        onPointerMove={handleItemPointerMove}
                        onPointerUp={handleItemPointerUp}
                        onPointerCancel={handleItemPointerUp}
                        className={`flex w-3.5 shrink-0 items-center justify-center cursor-ew-resize touch-none ${
                          isSelected
                            ? 'bg-white text-sky-700'
                            : 'bg-sky-200/80 dark:bg-sky-500/30 text-sky-800 dark:text-sky-100 opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <ChevronLeft className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onPointerDown={(e) =>
                          startItemDrag(
                            e,
                            {
                              kind: 'text',
                              mode: 'move',
                              id: txt.id,
                              startClientX: e.clientX,
                              originStart: txt.startTime,
                              originEnd: txt.endTime,
                              historyCommitted: false,
                              moved: false,
                            },
                            { type: 'text', id: txt.id },
                          )
                        }
                        onPointerMove={handleItemPointerMove}
                        onPointerUp={handleItemPointerUp}
                        onPointerCancel={handleItemPointerUp}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          onSelect({ type: 'text', id: txt.id });
                          onSeek(txt.startTime + 0.05);
                        }}
                        aria-label={`Editar ou arrastar texto ${firstLine}`}
                        className="flex min-w-0 flex-1 items-center px-1.5 text-left text-[11px] font-semibold cursor-grab active:cursor-grabbing touch-none"
                      >
                        <span className="truncate">
                          {isBullet ? `• ${firstLine}` : firstLine}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Puxar fim do texto ${firstLine}`}
                        onPointerDown={(e) =>
                          startItemDrag(
                            e,
                            {
                              kind: 'text',
                              mode: 'trim-right',
                              id: txt.id,
                              startClientX: e.clientX,
                              originStart: txt.startTime,
                              originEnd: txt.endTime,
                              historyCommitted: false,
                              moved: false,
                            },
                            { type: 'text', id: txt.id },
                          )
                        }
                        onPointerMove={handleItemPointerMove}
                        onPointerUp={handleItemPointerUp}
                        onPointerCancel={handleItemPointerUp}
                        className={`flex w-3.5 shrink-0 items-center justify-center cursor-ew-resize touch-none ${
                          isSelected
                            ? 'bg-white text-sky-700'
                            : 'bg-sky-200/80 dark:bg-sky-500/30 text-sky-800 dark:text-sky-100 opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <ChevronRight className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                      </button>
                    </div>

                    {renderKeyframeDiamonds(txt.keyframes, txt.startTime, {
                      type: 'text',
                      id: txt.id,
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Track 2.5: Synchronized Subtitles (when present) */}
          {(project.subtitles ?? []).length > 0 && (
            <div className="flex border-b border-slate-200/70 dark:border-[#1E2436]">
              <div className="sticky left-0 z-20 flex h-8 w-[108px] sm:w-[144px] shrink-0 items-center gap-1.5 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#141925] px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <MessageSquareText className="h-3.5 w-3.5 text-indigo-500 shrink-0" aria-hidden="true" />
                <span className="truncate">Legendas</span>
              </div>

              <div
                data-testid="subtitle-track"
                style={{ width: `${contentWidth}px` }}
                className="relative h-8 shrink-0 bg-indigo-50/40 dark:bg-[#0E1120]"
              >
                {(project.subtitles ?? []).map((cue) => {
                  const leftPx = cue.startTime * zoomPxPerSec;
                  const widthPx = Math.max(32, (cue.endTime - cue.startTime) * zoomPxPerSec);
                  const isSelected = selection?.type === 'subtitle' && selection.id === cue.id;
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => {
                        onSelect({ type: 'subtitle', id: cue.id });
                        onSeek(cue.startTime + 0.05);
                      }}
                      style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                      aria-label={`Legenda: ${cue.text}`}
                      className={`absolute top-1 bottom-1 flex items-center overflow-hidden rounded-lg border px-2 text-left text-[10.5px] font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? 'z-20 border-indigo-600 dark:border-indigo-400 bg-indigo-600 text-white shadow-sm'
                          : 'z-10 border-indigo-300 dark:border-indigo-500/45 bg-indigo-100 dark:bg-[#1A2040] text-indigo-950 dark:text-indigo-100 hover:bg-indigo-200 dark:hover:bg-[#232B54]'
                      }`}
                    >
                      <span className="truncate">{cue.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Track 3: Stickers (draggable + arrow trim handles) */}
          <div className="flex border-b border-slate-200/70 dark:border-[#1E2436]">
            <div className="sticky left-0 z-20 flex h-8 w-[108px] sm:w-[144px] shrink-0 items-center gap-1.5 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#141925] px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
              <span className="truncate">Adesivos</span>
            </div>

            <div
              data-testid="sticker-track"
              style={{ width: `${contentWidth}px` }}
              className="relative h-8 shrink-0 bg-slate-50/80 dark:bg-[#0D1018]"
            >
              {project.stickers.map((stk) => {
                const leftPx = stk.startTime * zoomPxPerSec;
                const widthPx = Math.max(46, (stk.endTime - stk.startTime) * zoomPxPerSec);
                const isSelected = selection?.type === 'sticker' && selection.id === stk.id;
                return (
                  <React.Fragment key={stk.id}>
                    <div
                      style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                      className={`group absolute top-1 bottom-1 flex items-stretch overflow-hidden rounded-lg border transition-colors touch-none ${
                        isSelected
                          ? 'z-20 border-white dark:border-amber-300 bg-amber-500 dark:bg-[#B45309] text-white shadow-sm'
                          : 'z-10 border-amber-300 dark:border-amber-500/45 bg-amber-100 dark:bg-[#33250F] text-amber-900 dark:text-amber-100 hover:bg-amber-200 dark:hover:bg-[#443114]'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={`Puxar início do adesivo ${stk.label}`}
                        onPointerDown={(e) =>
                          startItemDrag(
                            e,
                            {
                              kind: 'sticker',
                              mode: 'trim-left',
                              id: stk.id,
                              startClientX: e.clientX,
                              originStart: stk.startTime,
                              originEnd: stk.endTime,
                              historyCommitted: false,
                              moved: false,
                            },
                            { type: 'sticker', id: stk.id },
                          )
                        }
                        onPointerMove={handleItemPointerMove}
                        onPointerUp={handleItemPointerUp}
                        onPointerCancel={handleItemPointerUp}
                        className={`flex w-3.5 shrink-0 items-center justify-center cursor-ew-resize touch-none ${
                          isSelected
                            ? 'bg-white text-amber-700'
                            : 'bg-amber-200/80 dark:bg-amber-500/30 text-amber-800 dark:text-amber-100 opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <ChevronLeft className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onPointerDown={(e) =>
                          startItemDrag(
                            e,
                            {
                              kind: 'sticker',
                              mode: 'move',
                              id: stk.id,
                              startClientX: e.clientX,
                              originStart: stk.startTime,
                              originEnd: stk.endTime,
                              historyCommitted: false,
                              moved: false,
                            },
                            { type: 'sticker', id: stk.id },
                          )
                        }
                        onPointerMove={handleItemPointerMove}
                        onPointerUp={handleItemPointerUp}
                        onPointerCancel={handleItemPointerUp}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          onSelect({ type: 'sticker', id: stk.id });
                          onSeek(stk.startTime + 0.05);
                        }}
                        aria-label={`Editar ou arrastar adesivo ${stk.label}`}
                        className="flex min-w-0 flex-1 items-center px-1.5 text-left text-[11px] font-semibold cursor-grab active:cursor-grabbing touch-none"
                      >
                        <span className="truncate">{stk.label}</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Puxar fim do adesivo ${stk.label}`}
                        onPointerDown={(e) =>
                          startItemDrag(
                            e,
                            {
                              kind: 'sticker',
                              mode: 'trim-right',
                              id: stk.id,
                              startClientX: e.clientX,
                              originStart: stk.startTime,
                              originEnd: stk.endTime,
                              historyCommitted: false,
                              moved: false,
                            },
                            { type: 'sticker', id: stk.id },
                          )
                        }
                        onPointerMove={handleItemPointerMove}
                        onPointerUp={handleItemPointerUp}
                        onPointerCancel={handleItemPointerUp}
                        className={`flex w-3.5 shrink-0 items-center justify-center cursor-ew-resize touch-none ${
                          isSelected
                            ? 'bg-white text-amber-700'
                            : 'bg-amber-200/80 dark:bg-amber-500/30 text-amber-800 dark:text-amber-100 opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <ChevronRight className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                      </button>
                    </div>

                    {renderKeyframeDiamonds(stk.keyframes, stk.startTime, {
                      type: 'sticker',
                      id: stk.id,
                    })}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Track 4: Audio / Music & SFX (draggable + arrow trim handles) */}
          <div className="flex">
            <div className="sticky left-0 z-20 flex h-10 w-[108px] sm:w-[144px] shrink-0 items-center gap-1.5 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#141925] px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <Music className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
              <span className="truncate">Áudio</span>
            </div>

            <div
              data-testid="audio-track"
              style={{ width: `${contentWidth}px` }}
              className="relative h-10 shrink-0 bg-white/70 dark:bg-[#10141F]"
            >
              {project.audios.map((aud) => {
                const leftPx = aud.startTime * zoomPxPerSec;
                const widthPx = Math.max(52, aud.duration * zoomPxPerSec);
                const isSelected = selection?.type === 'audio' && selection.id === aud.id;
                const isLoopable = aud.sourceType === 'synth' && !aud.synthId?.startsWith('sfx-');
                return (
                  <div
                    key={aud.id}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={`group absolute top-1 bottom-1 flex items-stretch overflow-hidden rounded-lg border transition-colors touch-none ${
                      isSelected
                        ? 'z-20 border-white dark:border-emerald-300 bg-emerald-600 dark:bg-[#047857] text-white shadow-sm'
                        : 'z-10 border-emerald-300 dark:border-emerald-500/45 bg-emerald-100 dark:bg-[#0D2E23] text-emerald-950 dark:text-emerald-100 hover:bg-emerald-200 dark:hover:bg-[#113C2E]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={`Puxar início do áudio ${aud.name}`}
                      onPointerDown={(e) =>
                        startItemDrag(
                          e,
                          {
                            kind: 'audio',
                            mode: 'trim-left',
                            id: aud.id,
                            startClientX: e.clientX,
                            originStart: aud.startTime,
                            originDuration: aud.duration,
                            originTrimStart: aud.trimStart,
                            originSourceDuration: aud.sourceDuration,
                            isLoopable,
                            historyCommitted: false,
                            moved: false,
                          },
                          { type: 'audio', id: aud.id },
                        )
                      }
                      onPointerMove={handleItemPointerMove}
                      onPointerUp={handleItemPointerUp}
                      onPointerCancel={handleItemPointerUp}
                      className={`relative z-20 flex w-3.5 shrink-0 items-center justify-center cursor-ew-resize touch-none ${
                        isSelected
                          ? 'bg-white text-emerald-700'
                          : 'bg-emerald-200/80 dark:bg-emerald-500/30 text-emerald-800 dark:text-emerald-100 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <ChevronLeft className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onPointerDown={(e) =>
                        startItemDrag(
                          e,
                          {
                            kind: 'audio',
                            mode: 'move',
                            id: aud.id,
                            startClientX: e.clientX,
                            originStart: aud.startTime,
                            originDuration: aud.duration,
                            originTrimStart: aud.trimStart,
                            originSourceDuration: aud.sourceDuration,
                            isLoopable,
                            historyCommitted: false,
                            moved: false,
                          },
                          { type: 'audio', id: aud.id },
                        )
                      }
                      onPointerMove={handleItemPointerMove}
                      onPointerUp={handleItemPointerUp}
                      onPointerCancel={handleItemPointerUp}
                      onClick={() => {
                        if (suppressClickRef.current) return;
                        onSelect({ type: 'audio', id: aud.id });
                        onSeek(aud.startTime + 0.05);
                      }}
                      aria-label={`Editar ou arrastar áudio ${aud.name}`}
                      className="relative flex min-w-0 flex-1 items-center justify-between gap-2 px-1.5 text-left cursor-grab active:cursor-grabbing touch-none"
                    >
                      <span className="relative z-10 truncate text-[11px] font-semibold">
                        {aud.name} {aud.muted ? '(Mudo)' : ''}
                      </span>
                      {aud.sourceType === 'file' && aud.src && (
                        <AudioWaveform src={aud.src} start={aud.trimStart} duration={aud.duration} width={widthPx} />
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label={`Puxar fim do áudio ${aud.name}`}
                      onPointerDown={(e) =>
                        startItemDrag(
                          e,
                          {
                            kind: 'audio',
                            mode: 'trim-right',
                            id: aud.id,
                            startClientX: e.clientX,
                            originStart: aud.startTime,
                            originDuration: aud.duration,
                            originTrimStart: aud.trimStart,
                            originSourceDuration: aud.sourceDuration,
                            isLoopable,
                            historyCommitted: false,
                            moved: false,
                          },
                          { type: 'audio', id: aud.id },
                        )
                      }
                      onPointerMove={handleItemPointerMove}
                      onPointerUp={handleItemPointerUp}
                      onPointerCancel={handleItemPointerUp}
                      className={`relative z-20 flex w-3.5 shrink-0 items-center justify-center cursor-ew-resize touch-none ${
                        isSelected
                          ? 'bg-white text-emerald-700'
                          : 'bg-emerald-200/80 dark:bg-emerald-500/30 text-emerald-800 dark:text-emerald-100 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <ChevronRight className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Vertical Playhead Needle spanning all rows */}
          <div className="pointer-events-none absolute top-0 bottom-0 left-[108px] sm:left-[144px] right-0 z-35 overflow-hidden">
            <div
              style={{ transform: `translateX(${playheadLeft}px)` }}
              className="absolute top-0 bottom-0 left-0 w-[2px] bg-[#FF4F38]"
            >
              <div className="absolute -left-[6px] top-0 h-3 w-3.5 rounded-b-md bg-[#FF4F38] shadow-xs" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
