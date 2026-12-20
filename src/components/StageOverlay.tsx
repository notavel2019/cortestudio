import { dragCoordinate, visiblePips, pipPose, pipGeometry } from '../editor/pip';
import React, { useRef } from 'react';
import { Copy, Move, Trash2 } from 'lucide-react';
import { computeScaleFromCornerDrag, interpolateKeyframes } from '../editor/timelineEngine';
import {
  LayerTrack,
  OverlayLayer,
  SelectionTarget,
  StickerOverlay,
  TextOverlay,
} from '../editor/types';

interface StageOverlayProps {
  canvasWidth: number;
  canvasHeight: number;
  layerAspectRatios?: Record<string, number>;
  texts: TextOverlay[];
  stickers: StickerOverlay[];
  overlayLayers: OverlayLayer[];
  layerTracks: LayerTrack[];
  currentTime: number;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onBeginInteraction?: () => void;
  onMoveText: (id: string, x: number, y: number) => void;
  onMoveSticker: (id: string, x: number, y: number) => void;
  onMoveLayer: (id: string, x: number, y: number) => void;
  onResizeLayer: (id: string, scale: number) => void;
  onDeleteText: (id: string) => void;
  onDeleteSticker: (id: string) => void;
  onDuplicateText: (id: string) => void;
  onDuplicateSticker: (id: string) => void;
}

type StageDragState =
  | {
      mode: 'move';
      origin?: { x:number; y:number; clientX:number; clientY:number };
      type: 'text' | 'sticker' | 'layer';
      id: string;
      historyCommitted: boolean;
    }
  | {
      mode: 'resize-layer';
      id: string;
      centerX: number;
      centerY: number;
      startClientX: number;
      startClientY: number;
      startScale: number;
      historyCommitted: boolean;
    };

export const StageOverlay: React.FC<StageOverlayProps> = ({
  canvasWidth,
  canvasHeight,
  layerAspectRatios,
  texts,
  stickers,
  overlayLayers,
  layerTracks,
  currentTime,
  selection,
  onSelect,
  onBeginInteraction,
  onMoveText,
  onMoveSticker,
  onMoveLayer,
  onResizeLayer,
  onDeleteText,
  onDeleteSticker,
  onDuplicateText,
  onDuplicateSticker,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<StageDragState | null>(null);
  const justDraggedRef = useRef(false);

  const visibleLayers = visiblePips(overlayLayers, layerTracks, currentTime);
  const visibleTexts = texts.filter((t) => currentTime >= t.startTime && currentTime <= t.endTime);
  const visibleStickers = stickers.filter(
    (s) => currentTime >= s.startTime && currentTime <= s.endTime,
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;

    if (drag.mode === 'move' && drag.origin && !drag.historyCommitted &&
      Math.hypot(e.clientX-drag.origin.clientX, e.clientY-drag.origin.clientY) < 3) return;
    if (!drag.historyCommitted) {
      onBeginInteraction?.();
      drag.historyCommitted = true;
    }

    if (drag.mode === 'resize-layer') {
      const nextScale = computeScaleFromCornerDrag(
        drag.centerX,
        drag.centerY,
        drag.startClientX,
        drag.startClientY,
        e.clientX,
        e.clientY,
        drag.startScale,
        0.2,
        2.5,
      );
      onResizeLayer(drag.id, nextScale);
      return;
    }

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Number(Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width)).toFixed(2));
    const ny = Number(Math.max(0.06, Math.min(0.94, (e.clientY - rect.top) / rect.height)).toFixed(2));

    if (drag.type === 'text') {
      onMoveText(drag.id, nx, ny);
    } else if (drag.type === 'sticker') {
      onMoveSticker(drag.id, nx, ny);
    } else {
      const origin = drag.origin;
      if (origin) onMoveLayer(drag.id,
        dragCoordinate(origin.x, e.clientX-origin.clientX, rect.width, !e.altKey),
        dragCoordinate(origin.y, e.clientY-origin.clientY, rect.height, !e.altKey));

    }
  };

  const handlePointerUp = () => {
    if (draggingRef.current) {
      justDraggedRef.current = true;
      window.setTimeout(() => {
        justDraggedRef.current = false;
      }, 120);
    }
    draggingRef.current = null;
  };

  const startLayerCornerResize = (
    e: React.PointerEvent<HTMLButtonElement>,
    layerId: string,
    centerNormX: number,
    centerNormY: number,
    currentScale: number,
  ) => {
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    onSelect({ type: 'layer', id: layerId });
    draggingRef.current = {
      mode: 'resize-layer',
      id: layerId,
      centerX: rect.left + centerNormX * rect.width,
      centerY: rect.top + centerNormY * rect.height,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startScale: currentScale,
      historyCommitted: false,
    };
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
  };

  return (
    <div
      ref={stageRef}
      data-testid="stage-overlay"
      onClick={(e) => {
        if (justDraggedRef.current) {
          e.stopPropagation();
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
    >
      {/* Interactive Custom Overlay Layers (PiP Photos/Videos/Cards with Direct Corner Resize) */}
      {visibleLayers.map((layer) => {
        const isSelected = selection?.type === 'layer' && selection.id === layer.id;
        const kf = pipPose(layer,currentTime);
        const box = pipGeometry(layer,currentTime,canvasWidth,canvasHeight,layerAspectRatios?.[layer.id] ?? 16/9);
        return (
          <div
            key={layer.id}
            data-testid={`stage-pip-${layer.id}`}
            data-scale={kf.scale.toFixed(2)}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.w*100}%`,
              height: `${box.h*100}%`,
              transform: `translate(-50%, -50%) rotate(${box.rotation}rad)`,
            }}
            className="pointer-events-auto absolute flex flex-col touch-none"
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelect({ type: 'layer', id: layer.id });
                draggingRef.current = {
                  mode: 'move',
                  type: 'layer',
                  origin: {x:kf.x, y:kf.y, clientX:e.clientX, clientY:e.clientY},
                  id: layer.id,
                  historyCommitted: false,
                };
                try {
                  stageRef.current?.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic events
                }
              }}
              aria-label={`Mover ou selecionar camada ${layer.name} na tela`}
              className={`flex-1 w-full rounded-xl border-2 transition-colors cursor-grab active:cursor-grabbing ${
                isSelected
                  ? 'border-[#4ce6da] ring-1 ring-black/20'
                  : 'border-transparent hover:border-white/45 hover:bg-white/5'
              }`}
            />

            {/* 4 Corner Drag Resize Handles on Selected PiP Layer */}
            {isSelected && (
              <>
                <button
                  type="button"
                  data-testid="pip-resize-handle-nw"
                  onPointerDown={(e) => startLayerCornerResize(e, layer.id, box.x, box.y, kf.scale)}
                  aria-label={`Redimensionar camada ${layer.name} pelo canto superior esquerdo`}
                  title="Arraste para aumentar ou diminuir tamanho"
                  className="absolute -top-2 -left-2 z-30 h-4.5 w-4.5 rounded-full border-2 border-[#18b7ab] bg-white shadow-md after:absolute after:-inset-1.5 hover:scale-125 transition-transform cursor-nwse-resize touch-none"
                />
                <button
                  type="button"
                  data-testid="pip-resize-handle-ne"
                  onPointerDown={(e) => startLayerCornerResize(e, layer.id, box.x, box.y, kf.scale)}
                  aria-label={`Redimensionar camada ${layer.name} pelo canto superior direito`}
                  title="Arraste para aumentar ou diminuir tamanho"
                  className="absolute -top-2 -right-2 z-30 h-4.5 w-4.5 rounded-full border-2 border-[#18b7ab] bg-white shadow-md after:absolute after:-inset-1.5 hover:scale-125 transition-transform cursor-nesw-resize touch-none"
                />
                <button
                  type="button"
                  data-testid="pip-resize-handle-sw"
                  onPointerDown={(e) => startLayerCornerResize(e, layer.id, box.x, box.y, kf.scale)}
                  aria-label={`Redimensionar camada ${layer.name} pelo canto inferior esquerdo`}
                  title="Arraste para aumentar ou diminuir tamanho"
                  className="absolute -bottom-2 -left-2 z-30 h-4.5 w-4.5 rounded-full border-2 border-[#18b7ab] bg-white shadow-md after:absolute after:-inset-1.5 hover:scale-125 transition-transform cursor-nesw-resize touch-none"
                />
                <button
                  type="button"
                  data-testid="pip-resize-handle-se"
                  onPointerDown={(e) => startLayerCornerResize(e, layer.id, box.x, box.y, kf.scale)}
                  aria-label={`Redimensionar camada ${layer.name} pelo canto inferior direito`}
                  title="Arraste para aumentar ou diminuir tamanho"
                  className="absolute -bottom-2 -right-2 z-30 h-4.5 w-4.5 rounded-full border-2 border-[#18b7ab] bg-white shadow-md after:absolute after:-inset-1.5 hover:scale-125 transition-transform cursor-nwse-resize touch-none"
                />
              </>
            )}

          </div>
        );
      })}

      {/* Interactive Stickers on Screen */}
      {visibleStickers.map((stk) => {
        const isSelected = selection?.type === 'sticker' && selection.id === stk.id;
        const localT = Math.max(0, currentTime - stk.startTime);
        const kf = interpolateKeyframes(stk.keyframes, localT, {
          x: stk.x,
          y: stk.y,
          scale: stk.scale,
          rotation: stk.rotation,
          opacity: stk.opacity,
          effectIntensity: 0,
        });
        const isFrame = stk.kind === 'rec-frame';

        if (isFrame) {
          return (
            <div
              key={stk.id}
              style={{
                left: `${kf.x * 100}%`,
                top: `${kf.y * 100}%`,
                width: `${Math.min(92, 88 * kf.scale)}%`,
                height: `${Math.min(88, 84 * kf.scale)}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className="pointer-events-none absolute"
            >
              <div className="pointer-events-auto absolute top-1.5 left-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect({ type: 'sticker', id: stk.id });
                  }}
                  aria-label={`Selecionar objeto ${stk.label} na tela`}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#F05232] bg-[#14161A]/95 text-white shadow-lg'
                      : 'border-white/20 bg-black/45 text-white/80 hover:border-[#F05232] hover:bg-black/75 hover:text-white'
                  }`}
                >
                  <span>{stk.label}</span>
                </button>

                {isSelected && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSticker(stk.id);
                    }}
                    aria-label={`Excluir objeto ${stk.label} da tela`}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#DC2626] text-white shadow-lg hover:bg-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        }

        return (
          <div
            key={stk.id}
            style={{
              left: `${kf.x * 100}%`,
              top: `${kf.y * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-auto absolute touch-none"
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelect({ type: 'sticker', id: stk.id });
                draggingRef.current = {
                  mode: 'move',
                  type: 'sticker',
                  id: stk.id,
                  historyCommitted: false,
                };
                try {
                  stageRef.current?.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic events
                }
              }}
              aria-label={`Mover ou selecionar adesivo ${stk.label} na tela`}
              style={{
                width: `${Math.max(48, Math.round(64 * kf.scale))}px`,
                height: `${Math.max(48, Math.round(64 * kf.scale))}px`,
              }}
              className={`rounded-xl border transition-colors cursor-grab active:cursor-grabbing ${
                isSelected
                  ? 'border-dashed border-[#F05232] bg-[#F05232]/10'
                  : 'border-transparent hover:border-white/40 hover:bg-white/5'
              }`}
            />

            {isSelected && (
              <div className="absolute -top-9 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-[#2F3542] bg-[#12151B]/95 p-1 shadow-xl">
                <span className="flex items-center px-1 text-[10px] text-[#9CA3AF]" aria-hidden="true">
                  <Move className="h-3 w-3" />
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicateSticker(stk.id);
                  }}
                  aria-label={`Duplicar adesivo ${stk.label}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#D1D5DB] hover:bg-[#232833] hover:text-white cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSticker(stk.id);
                  }}
                  aria-label={`Excluir objeto ${stk.label} da tela`}
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Interactive Texts & Bullet Points on Screen */}
      {visibleTexts.map((txt) => {
        const isSelected = selection?.type === 'text' && selection.id === txt.id;
        const localT = Math.max(0, currentTime - txt.startTime);
        const kf = interpolateKeyframes(txt.keyframes, localT, {
          x: txt.x,
          y: txt.y,
          scale: 1,
          rotation: 0,
          opacity: 1,
          effectIntensity: 0,
        });
        const lines = txt.content.split('\n').filter((l) => l.trim().length > 0);
        const lineCount = Math.max(1, lines.length);
        const longest = lines.reduce((m, l) => Math.max(m, l.length), 8);
        const isBullet = Boolean(txt.listStyle && txt.listStyle !== 'none');
        const estWidthPct = Math.min(
          88,
          Math.max(24, (longest + (isBullet ? 4 : 0)) * (txt.fontSize / 40) * 2.05 * kf.scale + 10),
        );
        const estHeightPct = Math.min(
          76,
          Math.max(11, (lineCount * 1.45 + 0.9) * (txt.fontSize / 720) * 100 * kf.scale),
        );
        const shortLabel = txt.content.split('\n')[0]?.slice(0, 26) || 'Texto';
        const toolbarPosClass = kf.y < 0.18 ? '-bottom-9' : '-top-9';

        return (
          <div
            key={txt.id}
            style={{
              left: `${kf.x * 100}%`,
              top: `${kf.y * 100}%`,
              width: `${estWidthPct}%`,
              height: `${estHeightPct}%`,
              minHeight: '36px',
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-auto absolute flex flex-col touch-none"
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelect({ type: 'text', id: txt.id });
                draggingRef.current = {
                  mode: 'move',
                  type: 'text',
                  id: txt.id,
                  historyCommitted: false,
                };
                try {
                  stageRef.current?.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic events
                }
              }}
              aria-label={`Mover ou selecionar texto ${shortLabel} na tela`}
              className={`flex-1 w-full rounded-xl border transition-colors cursor-grab active:cursor-grabbing ${
                isSelected
                  ? 'border-dashed border-[#F05232] bg-[#F05232]/10'
                  : 'border-transparent hover:border-white/40 hover:bg-white/5'
              }`}
            />

            {isSelected && (
              <div
                className={`absolute ${toolbarPosClass} left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-[#2F3542] bg-[#12151B]/95 p-1 shadow-xl whitespace-nowrap`}
              >
                <span className="flex items-center gap-1 px-1.5 text-[10px] font-medium text-[#D1D5DB]">
                  <Move className="h-3 w-3 text-[#9CA3AF]" aria-hidden="true" />
                  <span>Arraste</span>
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicateText(txt.id);
                  }}
                  aria-label={`Duplicar texto ${shortLabel}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#D1D5DB] hover:bg-[#232833] hover:text-white cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteText(txt.id);
                  }}
                  aria-label={`Excluir objeto ${shortLabel} da tela`}
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
