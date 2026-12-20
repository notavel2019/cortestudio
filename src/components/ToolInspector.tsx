import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  ImagePlus,
  Layers,
  ListChecks,
  Music,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Snowflake,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  BULLET_STYLES,
  BUILTIN_SFX,
  BUILTIN_SYNTH_TRACKS,
  DEFAULT_FILTERS,
  DEMO_MEDIA,
  FILTER_PRESETS,
  STICKER_CATALOG,
  TEXT_ANIMATIONS,
  TRANSITION_OPTIONS,
  VIDEO_EFFECTS,
} from '../editor/presets';
import { generateUid } from '../editor/storage';
import {
  computeClipSpans,
  getProjectDuration,
  interpolateKeyframes,
  removeKeyframeAtTime,
  removeKeyframeById,
  trimClipBounds,
  upsertKeyframe,
} from '../editor/timelineEngine';
import { DEFAULT_AUDIO_MIX, TimeRange } from '../editor/speechCutEngine';
import {
  AspectRatio,
  AudioClip,
  AudioMixSettings,
  BulletListStyle,
  ColorAdjustments,
  EditorTool,
  KeyframeEasing,
  KeyframeValues,
  OverlayLayer,
  SelectionTarget,
  StickerKind,
  StickerOverlay,
  SubtitleCue,
  SubtitleStyle,
  SynthTrackId,
  TextOverlay,
  TransitionType,
  VideoClip,
  VideoEffectId,
  VideoProject,
} from '../editor/types';
import { KeyframePanel } from './KeyframePanel';
import { SilenceRemoverPanel } from './SilenceRemoverPanel';
import { TranscriptCaptionsPanel } from './TranscriptCaptionsPanel';

interface ToolInspectorProps {
  activeTool: EditorTool;
  project: VideoProject;
  currentTime: number;
  selection: SelectionTarget;
  onSeek: (time: number) => void;
  onSelect: (target: SelectionTarget) => void;
  onSplitAtPlayhead: () => void;
  onFreezeFrame: () => void;
  onUpdateClip: (clipId: string, updater: (clip: VideoClip) => VideoClip) => void;
  onApplyFiltersToAll: (filters: ColorAdjustments) => void;
  onApplyEffectToAll: (effect: VideoEffectId, intensity: number) => void;
  onApplyTransitionToAll: (transition: TransitionType, duration: number) => void;
  onReorderClip: (clipId: string, direction: -1 | 1) => void;
  onDuplicateClip: (clipId: string) => void;
  onDeleteClip: (clipId: string) => void;
  // Custom Layers
  onCreateLayerTrack: () => string;
  onDeleteLayerTrack: (trackId: string) => void;
  onToggleLayerTrackVisibility: (trackId: string) => void;
  onMoveLayerTrack: (trackId: string, direction: -1 | 1) => void;
  onAddOverlayLayer: (
    trackId: string | undefined,
    payload: { kind: 'image' | 'video' | 'color-card'; name: string; src?: string; color?: string },
  ) => void;
  onImportLayerMediaFile: (file: File, trackId?: string) => void;
  onUpdateOverlayLayer: (layerId: string, updater: (layer: OverlayLayer) => OverlayLayer) => void;
  onDeleteOverlayLayer: (layerId: string) => void;
  // Texts, Stickers, Audio, Ratio, Media
  onAddText: (
    content: string,
    options?: { listStyle?: BulletListStyle; bulletColor?: string; bulletStagger?: boolean },
  ) => void;
  onUpdateText: (textId: string, patch: Partial<TextOverlay>) => void;
  onDeleteText: (textId: string) => void;
  onAddSticker: (kind: StickerKind, label: string, color: string) => void;
  onUpdateSticker: (stickerId: string, patch: Partial<StickerOverlay>) => void;
  onDeleteSticker: (stickerId: string) => void;
  onAddSynthAudio: (
    trackId: SynthTrackId,
    name: string,
    duration: number,
    atPlayhead?: boolean,
  ) => void;
  onImportAudioFile: (file: File) => void;
  onUpdateAudio: (audioId: string, patch: Partial<AudioClip>) => void;
  onDeleteAudio: (audioId: string) => void;
  onUpdateRatio: (ratio: AspectRatio) => void;
  onUpdateBackground: (color: string) => void;
  onImportMediaFiles: (files: FileList) => void;
  onAddDemoClip: (name: string, src: string) => void;
  // Silence Remover, Transcript / Captions, and Audio Cleanup
  onPreviewFrom: (time: number) => void;
  onApplySilenceCuts: (ranges: TimeRange[]) => void;
  onSetSubtitles: (subtitles: SubtitleCue[]) => void;
  onUpdateSubtitleTextOnly: (cueId: string, newText: string) => void;
  onSplitSubtitle: (cueId: string) => void;
  onCutVideoRange: (range: TimeRange, label?: string) => void;
  onUpdateSubtitleStyle: (patch: Partial<SubtitleStyle>) => void;
  onUpdateAudioMix: (patch: Partial<AudioMixSettings>) => void;
}

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const TEXT_COLORS = ['#FFFFFF', '#FEF08A', '#FF4F38', '#38BDF8', '#4ADE80', '#111827'];
const BULLET_COLORS = ['#FF4F38', '#10B981', '#0EA5E9', '#F59E0B', '#FFFFFF'];
const LAYER_CARD_COLORS = [
  { label: 'Coral', color: '#FF4F38' },
  { label: 'Violeta', color: '#7C3AED' },
  { label: 'Azul', color: '#0EA5E9' },
  { label: 'Esmeralda', color: '#10B981' },
  { label: 'Escuro', color: '#141925' },
];
const BG_SWATCHES = [
  { label: 'Sem fundo', value: 'transparent' },
  { label: 'Escuro', value: 'rgba(11, 12, 14, 0.78)' },
  { label: 'Destaque', value: '#F05232' },
  { label: 'Claro', value: 'rgba(244, 245, 247, 0.92)' },
];
const CANVAS_BG_SWATCHES = ['#0B0C0E', '#181B22', '#1E1B2E', '#0F1F1C', '#F4F5F7'];

const SURFACE_BTN =
  'border-slate-200 dark:border-[#262E42] bg-slate-50 dark:bg-[#10141F] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B2133]';
const ACTIVE_BTN =
  'border-[#FF4F38] bg-[#FFF2EF] dark:bg-[#FF4F38]/18 text-[#C8321F] dark:text-white font-semibold';
const DIVIDER = 'border-t border-slate-200/80 dark:border-[#22283B] pt-4';

export const ToolInspector: React.FC<ToolInspectorProps> = ({
  activeTool,
  project,
  currentTime,
  selection,
  onSeek,
  onSelect,
  onSplitAtPlayhead,
  onFreezeFrame,
  onUpdateClip,
  onApplyFiltersToAll,
  onApplyEffectToAll,
  onApplyTransitionToAll,
  onReorderClip,
  onDuplicateClip,
  onDeleteClip,
  onCreateLayerTrack,
  onDeleteLayerTrack,
  onToggleLayerTrackVisibility,
  onMoveLayerTrack,
  onAddOverlayLayer,
  onImportLayerMediaFile,
  onUpdateOverlayLayer,
  onDeleteOverlayLayer,
  onAddText,
  onUpdateText,
  onDeleteText,
  onAddSticker,
  onUpdateSticker,
  onDeleteSticker,
  onAddSynthAudio,
  onImportAudioFile,
  onUpdateAudio,
  onDeleteAudio,
  onUpdateRatio,
  onUpdateBackground,
  onImportMediaFiles,
  onAddDemoClip,
  onPreviewFrom,
  onApplySilenceCuts,
  onSetSubtitles,
  onUpdateSubtitleTextOnly,
  onSplitSubtitle,
  onCutVideoRange,
  onUpdateSubtitleStyle,
  onUpdateAudioMix,
}) => {
  const [textCreateTab, setTextCreateTab] = useState<'simple' | 'bullets'>('simple');
  const [newTextDraft, setNewTextDraft] = useState('');
  const [bulletDraft, setBulletDraft] = useState('Primeiro ponto\nSegundo ponto\nTerceiro ponto');
  const [bulletStyleDraft, setBulletStyleDraft] = useState<BulletListStyle>('check');
  const [bulletColorDraft, setBulletColorDraft] = useState('#FF4F38');
  const [bulletStaggerDraft, setBulletStaggerDraft] = useState(true);
  const [activeLayerTrackId, setActiveLayerTrackId] = useState<string | null>(null);

  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const layerMediaInputRef = useRef<HTMLInputElement | null>(null);

  const clipSpans = useMemo(() => computeClipSpans(project.clips), [project.clips]);
  const layerTracks = project.layerTracks ?? [];
  const overlayLayers = project.overlayLayers ?? [];

  const selectedClip =
    (selection?.type === 'clip'
      ? project.clips.find((c) => c.id === selection.id)
      : undefined) ?? project.clips[0];
  const selectedClipIdx = selectedClip
    ? project.clips.findIndex((c) => c.id === selectedClip.id)
    : -1;
  const selectedClipSpan = selectedClip
    ? clipSpans.find((s) => s.clip.id === selectedClip.id)
    : undefined;

  const selectedLayer =
    (selection?.type === 'layer'
      ? overlayLayers.find((l) => l.id === selection.id)
      : undefined) ?? overlayLayers[0];

  const selectedText =
    selection?.type === 'text'
      ? project.texts.find((t) => t.id === selection.id)
      : project.texts[0];

  const selectedSticker =
    selection?.type === 'sticker'
      ? project.stickers.find((s) => s.id === selection.id)
      : project.stickers[0];

  const selectedAudio =
    selection?.type === 'audio'
      ? project.audios.find((a) => a.id === selection.id)
      : project.audios[0];

  const totalDur = Math.max(4, getProjectDuration(project));

  // Helper: update a clip's animatable property (auto-keyframes if clip already has keyframes)
  const updateClipAnimatedProp = (
    clip: VideoClip,
    localTime: number,
    patch: Partial<KeyframeValues>,
    staticPatch?: Partial<VideoClip>,
  ) => {
    const defaults: Required<KeyframeValues> = {
      x: 0.5,
      y: 0.5,
      scale: clip.scale,
      rotation: 0,
      opacity: clip.opacity ?? 1,
      effectIntensity: clip.effectIntensity ?? 65,
    };
    if (clip.keyframes && clip.keyframes.length > 0) {
      const currentVals = interpolateKeyframes(clip.keyframes, localTime, defaults);
      const nextKfs = upsertKeyframe(
        clip.keyframes,
        localTime,
        { ...currentVals, ...patch },
        'ease-in-out',
        () => generateUid('kf'),
      );
      onUpdateClip(clip.id, (c) => ({ ...c, ...(staticPatch ?? {}), keyframes: nextKfs }));
    } else {
      onUpdateClip(clip.id, (c) => ({
        ...c,
        ...(staticPatch ?? {}),
        ...(patch.scale !== undefined ? { scale: patch.scale } : {}),
        ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
        ...(patch.effectIntensity !== undefined ? { effectIntensity: patch.effectIntensity } : {}),
      }));
    }
  };

  // TOOL: REMOVER SILÊNCIOS (Prioridade 1)
  if (activeTool === 'silence') {
    return (
      <div className="p-4">
        <SilenceRemoverPanel
          project={project}
          onSeek={onSeek}
          onPreviewFrom={onPreviewFrom}
          onApplySilenceCuts={onApplySilenceCuts}
        />
      </div>
    );
  }

  // TOOL: TRANSCRIÇÃO, LEGENDAS AUTOMÁTICAS E VÍCIOS (Prioridades 3, 4 e 5)
  if (activeTool === 'captions') {
    return (
      <div className="p-4">
        <TranscriptCaptionsPanel
          project={project}
          currentTime={currentTime}
          onSeek={onSeek}
          onPreviewFrom={onPreviewFrom}
          onSetSubtitles={onSetSubtitles}
          onUpdateSubtitleTextOnly={onUpdateSubtitleTextOnly}
          onSplitSubtitle={onSplitSubtitle}
          onCutVideoRange={onCutVideoRange}
          onUpdateSubtitleStyle={onUpdateSubtitleStyle}
        />
      </div>
    );
  }

  // TOOL 1: EDITAR CLIPE
  if (activeTool === 'edit') {
    if (!selectedClip || !selectedClipSpan) {
      return (
        <div className="p-4 text-sm text-slate-600 dark:text-slate-400">
          Arraste vídeos ou fotos para a tela, ou toque em <strong>Mídia</strong> para começar.
        </div>
      );
    }

    const clipLocalTime = Math.max(
      0,
      Math.min(selectedClipSpan.effectiveDuration, currentTime - selectedClipSpan.timelineStart),
    );
    const clipDefaults: Required<KeyframeValues> = {
      x: 0.5,
      y: 0.5,
      scale: selectedClip.scale,
      rotation: 0,
      opacity: selectedClip.opacity ?? 1,
      effectIntensity: selectedClip.effectIntensity ?? 65,
    };
    const clipKf = interpolateKeyframes(selectedClip.keyframes, clipLocalTime, clipDefaults);

    return (
      <div className="space-y-5 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
              {selectedClip.name}
            </h3>
            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedClip.kind === 'video' ? 'Vídeo' : 'Foto'} · Fonte{' '}
              {selectedClip.sourceDuration.toFixed(1)}s
            </p>
          </div>
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            className="studio-cta inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dividir</span>
          </button>
        </div>

        {/* Quick Clip Actions */}
        <div className="grid grid-cols-5 gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateClip(selectedClip.id, (c) => ({
                ...c,
                rotation: ((c.rotation + 90) % 360) as 0 | 90 | 180 | 270,
              }))
            }
            className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-[10px] font-medium cursor-pointer ${SURFACE_BTN}`}
          >
            <RotateCw className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span>Girar</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateClip(selectedClip.id, (c) => ({ ...c, flipH: !c.flipH }))}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-[10px] font-medium cursor-pointer ${
              selectedClip.flipH ? ACTIVE_BTN : SURFACE_BTN
            }`}
          >
            <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
            <span>Espelhar</span>
          </button>

          <button
            type="button"
            onClick={onFreezeFrame}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-[10px] font-medium cursor-pointer ${SURFACE_BTN}`}
          >
            <Snowflake className="h-4 w-4 text-sky-500" aria-hidden="true" />
            <span>Congelar</span>
          </button>

          <button
            type="button"
            onClick={() => onDuplicateClip(selectedClip.id)}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-[10px] font-medium cursor-pointer ${SURFACE_BTN}`}
          >
            <Copy className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span>Duplicar</span>
          </button>

          <button
            type="button"
            onClick={() => onDeleteClip(selectedClip.id)}
            aria-label={`Excluir clipe ${selectedClip.name}`}
            className="flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 px-1 py-1.5 text-[10px] font-semibold text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Excluir</span>
          </button>
        </div>

        {/* Keyframes Panel for Clip */}
        <KeyframePanel
          title="Quadros-chave da cena"
          keyframes={selectedClip.keyframes}
          localTime={clipLocalTime}
          duration={selectedClipSpan.effectiveDuration}
          itemStartTime={selectedClipSpan.timelineStart}
          onAddOrUpdateKeyframe={(easing = 'ease-in-out') => {
            const nextKfs = upsertKeyframe(
              selectedClip.keyframes,
              clipLocalTime,
              clipKf,
              easing,
              () => generateUid('kf'),
            );
            onUpdateClip(selectedClip.id, (c) => ({ ...c, keyframes: nextKfs }));
          }}
          onRemoveKeyframeAtCurrent={() => {
            const nextKfs = removeKeyframeAtTime(selectedClip.keyframes, clipLocalTime);
            onUpdateClip(selectedClip.id, (c) => ({
              ...c,
              keyframes: nextKfs.length > 0 ? nextKfs : undefined,
            }));
          }}
          onRemoveKeyframeById={(kfId) => {
            const nextKfs = removeKeyframeById(selectedClip.keyframes, kfId);
            onUpdateClip(selectedClip.id, (c) => ({
              ...c,
              keyframes: nextKfs.length > 0 ? nextKfs : undefined,
            }));
          }}
          onChangeEasing={(kfId, easing) => {
            onUpdateClip(selectedClip.id, (c) => ({
              ...c,
              keyframes: (c.keyframes ?? []).map((k) => (k.id === kfId ? { ...k, easing } : k)),
            }));
          }}
          onSeekToGlobalTime={onSeek}
        />

        {/* Transform & Opacity (live animated with keyframes) */}
        <div className={`space-y-3 ${DIVIDER}`}>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="clip-scale" className="font-semibold text-slate-700 dark:text-slate-200">
              Zoom da cena
            </label>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {Math.round(clipKf.scale * 100)}%
            </span>
          </div>
          <input
            id="clip-scale"
            type="range"
            min={0.5}
            max={2.4}
            step={0.05}
            value={clipKf.scale}
            onChange={(e) =>
              updateClipAnimatedProp(selectedClip, clipLocalTime, { scale: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="clip-pos-x" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Posição X ({Math.round((clipKf.x - 0.5) * 100)}%)
              </label>
              <input
                id="clip-pos-x"
                type="range"
                min={0.1}
                max={0.9}
                step={0.02}
                value={clipKf.x}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const nextKfs = upsertKeyframe(
                    selectedClip.keyframes,
                    clipLocalTime,
                    { ...clipKf, x: val },
                    'ease-in-out',
                    () => generateUid('kf'),
                  );
                  onUpdateClip(selectedClip.id, (c) => ({ ...c, keyframes: nextKfs }));
                }}
                className="studio-slider mt-1 w-full"
              />
            </div>
            <div>
              <label htmlFor="clip-pos-y" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Posição Y ({Math.round((clipKf.y - 0.5) * 100)}%)
              </label>
              <input
                id="clip-pos-y"
                type="range"
                min={0.1}
                max={0.9}
                step={0.02}
                value={clipKf.y}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const nextKfs = upsertKeyframe(
                    selectedClip.keyframes,
                    clipLocalTime,
                    { ...clipKf, y: val },
                    'ease-in-out',
                    () => generateUid('kf'),
                  );
                  onUpdateClip(selectedClip.id, (c) => ({ ...c, keyframes: nextKfs }));
                }}
                className="studio-slider mt-1 w-full"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label htmlFor="clip-kf-rot" className="font-semibold text-slate-700 dark:text-slate-200">
              Inclinação / rotação
            </label>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {Math.round(clipKf.rotation)}°
            </span>
          </div>
          <input
            id="clip-kf-rot"
            type="range"
            min={-45}
            max={45}
            step={1}
            value={clipKf.rotation}
            onChange={(e) => {
              const val = Number(e.target.value);
              const nextKfs = upsertKeyframe(
                selectedClip.keyframes,
                clipLocalTime,
                { ...clipKf, rotation: val },
                'ease-in-out',
                () => generateUid('kf'),
              );
              onUpdateClip(selectedClip.id, (c) => ({ ...c, keyframes: nextKfs }));
            }}
            className="studio-slider w-full"
          />

          <div className="flex items-center justify-between text-xs">
            <label htmlFor="clip-opacity" className="font-semibold text-slate-700 dark:text-slate-200">
              Opacidade
            </label>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {Math.round(clipKf.opacity * 100)}%
            </span>
          </div>
          <input
            id="clip-opacity"
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={clipKf.opacity}
            onChange={(e) =>
              updateClipAnimatedProp(selectedClip, clipLocalTime, { opacity: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>

        {/* Trim In / Out */}
        <div className={`space-y-3 ${DIVIDER}`}>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="trim-start" className="font-semibold text-slate-700 dark:text-slate-200">
              Aparar início
            </label>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedClip.trimStart.toFixed(1)}s
            </span>
          </div>
          <input
            id="trim-start"
            type="range"
            min={0}
            max={Math.max(0.5, selectedClip.sourceDuration - 0.4)}
            step={0.1}
            value={selectedClip.trimStart}
            onChange={(e) => {
              const val = Number(e.target.value);
              onUpdateClip(selectedClip.id, (c) => trimClipBounds(c, val, c.trimEnd));
            }}
            className="studio-slider w-full"
          />

          <div className="flex items-center justify-between text-xs">
            <label htmlFor="trim-end" className="font-semibold text-slate-700 dark:text-slate-200">
              Aparar fim
            </label>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedClip.trimEnd.toFixed(1)}s
            </span>
          </div>
          <input
            id="trim-end"
            type="range"
            min={0.4}
            max={selectedClip.sourceDuration}
            step={0.1}
            value={selectedClip.trimEnd}
            onChange={(e) => {
              const val = Number(e.target.value);
              onUpdateClip(selectedClip.id, (c) => trimClipBounds(c, c.trimStart, val));
            }}
            className="studio-slider w-full"
          />
        </div>

        {/* Speed */}
        <div className={`space-y-2 ${DIVIDER}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Velocidade</span>
            <span className="font-mono font-bold text-[#FF4F38] tabular-nums">
              {selectedClip.speed}x
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onUpdateClip(selectedClip.id, (c) => ({ ...c, speed: sp }))}
                className={`min-h-[36px] rounded-xl border font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                  selectedClip.speed === sp
                    ? 'border-[#FF4F38] bg-[#FF4F38] text-white font-bold shadow-xs'
                    : SURFACE_BTN
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        {/* Video Fades, Fit, Audio & Motion */}
        <div className={`space-y-3 ${DIVIDER}`}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="clip-fi" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Entrada suave ({(selectedClip.fadeIn ?? 0).toFixed(1)}s)
              </label>
              <input
                id="clip-fi"
                type="range"
                min={0}
                max={2}
                step={0.2}
                value={selectedClip.fadeIn ?? 0}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({ ...c, fadeIn: Number(e.target.value) }))
                }
                className="studio-slider mt-1 w-full"
              />
            </div>
            <div>
              <label htmlFor="clip-fo" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Saída suave ({(selectedClip.fadeOut ?? 0).toFixed(1)}s)
              </label>
              <input
                id="clip-fo"
                type="range"
                min={0}
                max={2}
                step={0.2}
                value={selectedClip.fadeOut ?? 0}
                onChange={(e) =>
                  onUpdateClip(selectedClip.id, (c) => ({ ...c, fadeOut: Number(e.target.value) }))
                }
                className="studio-slider mt-1 w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onUpdateClip(selectedClip.id, (c) => ({
                  ...c,
                  fitMode: c.fitMode === 'cover' ? 'contain' : 'cover',
                }))
              }
              className={`min-h-[40px] rounded-xl border px-2.5 text-xs font-semibold whitespace-nowrap truncate cursor-pointer ${SURFACE_BTN}`}
            >
              {selectedClip.fitMode === 'cover' ? 'Ajuste: Cheio' : 'Ajuste: Conter'}
            </button>

            <button
              type="button"
              onClick={() => onUpdateClip(selectedClip.id, (c) => ({ ...c, muted: !c.muted }))}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                selectedClip.muted ? ACTIVE_BTN : SURFACE_BTN
              }`}
            >
              {selectedClip.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{selectedClip.muted ? 'Sem som' : `Som ${selectedClip.volume}%`}</span>
            </button>
          </div>

          {selectedClip.kind === 'image' && (
            <div className="space-y-1.5 pt-1">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Movimento na foto
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Parada' },
                    { id: 'zoom-in', label: 'Aproximar' },
                    { id: 'zoom-out', label: 'Afastar' },
                    { id: 'pan-right', label: 'Panorâmica' },
                  ] as const
                ).map((kb) => (
                  <button
                    key={kb.id}
                    type="button"
                    onClick={() => onUpdateClip(selectedClip.id, (c) => ({ ...c, kenBurns: kb.id }))}
                    className={`min-h-[36px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      selectedClip.kenBurns === kb.id ? ACTIVE_BTN : SURFACE_BTN
                    }`}
                  >
                    {kb.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {project.clips.length > 1 && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={selectedClipIdx <= 0}
                onClick={() => onReorderClip(selectedClip.id, -1)}
                className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold disabled:opacity-40 cursor-pointer ${SURFACE_BTN}`}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mover antes</span>
              </button>
              <button
                type="button"
                disabled={selectedClipIdx >= project.clips.length - 1}
                onClick={() => onReorderClip(selectedClip.id, 1)}
                className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold disabled:opacity-40 cursor-pointer ${SURFACE_BTN}`}
              >
                <span>Mover depois</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // TOOL 2: CAMADAS (CRIAR / EXCLUIR CAMADAS + SOBREPOSIÇÃO PiP + KEYFRAMES)
  if (activeTool === 'layers') {
    const targetTrackId =
      (activeLayerTrackId && layerTracks.some((t) => t.id === activeLayerTrackId)
        ? activeLayerTrackId
        : selectedLayer?.trackId) ?? layerTracks[0]?.id;

    const updateLayerAnimatedProp = (
      layer: OverlayLayer,
      localTime: number,
      patch: Partial<KeyframeValues>,
    ) => {
      const defaults: Required<KeyframeValues> = {
        x: layer.x,
        y: layer.y,
        scale: layer.scale,
        rotation: layer.rotation,
        opacity: layer.opacity,
        effectIntensity: layer.effectIntensity ?? 65,
      };
      if (layer.keyframes && layer.keyframes.length > 0) {
        const cur = interpolateKeyframes(layer.keyframes, localTime, defaults);
        const nextKfs = upsertKeyframe(
          layer.keyframes,
          localTime,
          { ...cur, ...patch },
          'ease-in-out',
          () => generateUid('kf'),
        );
        onUpdateOverlayLayer(layer.id, (l) => ({ ...l, keyframes: nextKfs }));
      } else {
        onUpdateOverlayLayer(layer.id, (l) => ({
          ...l,
          ...(patch.x !== undefined ? { x: patch.x } : {}),
          ...(patch.y !== undefined ? { y: patch.y } : {}),
          ...(patch.scale !== undefined ? { scale: patch.scale } : {}),
          ...(patch.rotation !== undefined ? { rotation: patch.rotation } : {}),
          ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
          ...(patch.effectIntensity !== undefined ? { effectIntensity: patch.effectIntensity } : {}),
        }));
      }
    };

    const layerLocalTime = selectedLayer
      ? Math.max(
          0,
          Math.min(
            Math.max(0.1, selectedLayer.endTime - selectedLayer.startTime),
            currentTime - selectedLayer.startTime,
          ),
        )
      : 0;
    const layerKf = selectedLayer
      ? interpolateKeyframes(selectedLayer.keyframes, layerLocalTime, {
          x: selectedLayer.x,
          y: selectedLayer.y,
          scale: selectedLayer.scale,
          rotation: selectedLayer.rotation,
          opacity: selectedLayer.opacity,
          effectIntensity: selectedLayer.effectIntensity ?? 65,
        })
      : null;

    return (
      <div className="space-y-5 p-4">
        <input
          ref={layerMediaInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportLayerMediaFile(file, targetTrackId);
              e.target.value = '';
            }
          }}
        />

        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Camadas e sobreposições
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Crie novas camadas para fotos, vídeos PiP e cartões flutuantes.
            </p>
          </div>
          <button
            type="button"
            data-testid="inspector-add-layer-btn"
            onClick={() => {
              const newId = onCreateLayerTrack();
              setActiveLayerTrackId(newId);
            }}
            className="studio-cta inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nova camada</span>
          </button>
        </div>

        {/* Custom Layer Track List (Visibility, Reorder, Delete) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Suas camadas ({layerTracks.length})
            </span>
          </div>

          {layerTracks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#2B3349] bg-slate-50 dark:bg-[#0F131D] p-3.5 text-center">
              <Layers className="mx-auto h-5 w-5 text-violet-500" aria-hidden="true" />
              <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                Nenhuma camada extra criada ainda.
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Toque em <strong>Nova camada</strong> ou adicione uma foto/cartão abaixo.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {[...layerTracks].reverse().map((tr, position) => {
                const idx = layerTracks.length - position - 1;
                const count = overlayLayers.filter((l) => l.trackId === tr.id).length;
                const isTarget = tr.id === targetTrackId;
                return (
                  <div
                    key={tr.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                      isTarget
                        ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15'
                        : 'border-slate-200 dark:border-[#262E42] bg-slate-50 dark:bg-[#10141F]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLayerTrackId(tr.id);
                        const firstItem = overlayLayers.find((l) => l.trackId === tr.id);
                        if (firstItem) onSelect({ type: 'layer', id: firstItem.id });
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <Layers
                        className={`h-4 w-4 shrink-0 ${
                          tr.visible ? 'text-violet-500' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p
                          className={`truncate text-xs font-bold ${
                            tr.visible
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-400 line-through'
                          }`}
                        >
                          {tr.name}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {count === 0 ? 'Vazia' : `${count} ${count === 1 ? 'objeto' : 'objetos'}`}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveLayerTrack(tr.id, -1)}
                        aria-label={`Mover ${tr.name} para baixo`}
                        title="Mover para trás"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white dark:hover:bg-[#1B2133] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === layerTracks.length - 1}
                        onClick={() => onMoveLayerTrack(tr.id, 1)}
                        aria-label={`Mover ${tr.name} para cima`}
                        title="Mover para frente"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white dark:hover:bg-[#1B2133] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleLayerTrackVisibility(tr.id)}
                        aria-label={tr.visible ? `Ocultar ${tr.name}` : `Mostrar ${tr.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white dark:hover:bg-[#1B2133] cursor-pointer"
                      >
                        {tr.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLayerTrack(tr.id)}
                        aria-label={`Excluir camada ${tr.name}`}
                        title="Excluir camada"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Content Into Target Layer */}
        <div className={`space-y-3 ${DIVIDER}`}>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            Inserir conteúdo na camada (em {currentTime.toFixed(1)}s)
          </span>

          <button
            type="button"
            onClick={() => layerMediaInputRef.current?.click()}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold hover:border-violet-500 cursor-pointer ${SURFACE_BTN}`}
          >
            <Upload className="h-4 w-4 text-violet-500" aria-hidden="true" />
            <span>Importar foto ou vídeo (PiP)</span>
          </button>

          {/* Quick Demo PiP Photos */}
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { name: 'PiP Pôr do Sol', src: DEMO_MEDIA.sunset },
              { name: 'PiP Café', src: DEMO_MEDIA.coffee },
              { name: 'PiP Cidade', src: DEMO_MEDIA.city },
            ].map((demo) => (
              <button
                key={demo.name}
                type="button"
                onClick={() =>
                  onAddOverlayLayer(targetTrackId, {
                    kind: 'image',
                    name: demo.name,
                    src: demo.src,
                  })
                }
                className="group relative overflow-hidden rounded-xl border border-slate-200 dark:border-[#262E42] aspect-[4/3] cursor-pointer hover:border-violet-500"
              >
                <img
                  src={demo.src}
                  alt={demo.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 py-1 text-[10px] font-semibold text-white truncate">
                  + {demo.name.replace('PiP ', '')}
                </span>
              </button>
            ))}
          </div>

          {/* Quick Color Card / Shape Overlay */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ou adicionar cartão / forma flutuante:
            </span>
            <div className="flex flex-wrap gap-2">
              {LAYER_CARD_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() =>
                    onAddOverlayLayer(targetTrackId, {
                      kind: 'color-card',
                      name: `Cartão ${c.label}`,
                      color: c.color,
                    })
                  }
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold hover:border-violet-500 cursor-pointer ${SURFACE_BTN}`}
                >
                  <span
                    style={{ backgroundColor: c.color }}
                    className="h-3 w-3 rounded-full border border-white/40"
                    aria-hidden="true"
                  />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Overlay Layer Properties + Keyframes */}
        {selectedLayer && layerKf && (
          <div className={`space-y-4 ${DIVIDER}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-display text-xs font-bold text-slate-900 dark:text-white">
                Objeto: {selectedLayer.name}
              </span>
              <button
                type="button"
                onClick={() => onDeleteOverlayLayer(selectedLayer.id)}
                aria-label={`Excluir objeto ${selectedLayer.name}`}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remover</span>
              </button>
            </div>

            <KeyframePanel
              title="Quadros-chave da camada"
              keyframes={selectedLayer.keyframes}
              localTime={layerLocalTime}
              duration={Math.max(0.1, selectedLayer.endTime - selectedLayer.startTime)}
              itemStartTime={selectedLayer.startTime}
              onAddOrUpdateKeyframe={(easing = 'ease-in-out') => {
                const nextKfs = upsertKeyframe(
                  selectedLayer.keyframes,
                  layerLocalTime,
                  layerKf,
                  easing,
                  () => generateUid('kf'),
                );
                onUpdateOverlayLayer(selectedLayer.id, (l) => ({ ...l, keyframes: nextKfs }));
              }}
              onRemoveKeyframeAtCurrent={() => {
                const nextKfs = removeKeyframeAtTime(selectedLayer.keyframes, layerLocalTime);
                onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                  ...l,
                  keyframes: nextKfs.length > 0 ? nextKfs : undefined,
                }));
              }}
              onRemoveKeyframeById={(kfId) => {
                const nextKfs = removeKeyframeById(selectedLayer.keyframes, kfId);
                onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                  ...l,
                  keyframes: nextKfs.length > 0 ? nextKfs : undefined,
                }));
              }}
              onChangeEasing={(kfId, easing) => {
                onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                  ...l,
                  keyframes: (l.keyframes ?? []).map((k) => (k.id === kfId ? { ...k, easing } : k)),
                }));
              }}
              onSeekToGlobalTime={onSeek}
            />

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="layer-scale" className="font-semibold text-slate-700 dark:text-slate-200">
                    Tamanho (Escala)
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {Math.round(layerKf.scale * 100)}%
                  </span>
                </div>
                <input
                  id="layer-scale"
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  value={layerKf.scale}
                  onChange={(e) =>
                    updateLayerAnimatedProp(selectedLayer, layerLocalTime, {
                      scale: Number(e.target.value),
                    })
                  }
                  className="studio-slider mt-1 w-full"
                />
                <p className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                  Dica: arraste os cantos da camada na prévia para redimensionar livremente.
                </p>
              </div>

              {/* PiP Video Audio Control (Volume & Mute) */}
              {selectedLayer.kind === 'video' && (
                <div className="rounded-2xl border border-violet-200/80 dark:border-violet-500/25 bg-violet-50/60 dark:bg-violet-950/20 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {selectedLayer.muted || (selectedLayer.volume ?? 100) === 0 ? (
                        <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                      )}
                      <label
                        htmlFor="pip-volume"
                        className="text-xs font-semibold text-slate-800 dark:text-slate-100"
                      >
                        Áudio da camada PiP
                      </label>
                    </div>
                    <button
                      type="button"
                      data-testid="pip-mute-toggle"
                      onClick={() =>
                        onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                          ...l,
                          muted: !l.muted,
                        }))
                      }
                      aria-label={
                        selectedLayer.muted
                          ? `Ativar áudio da camada ${selectedLayer.name}`
                          : `Silenciar camada ${selectedLayer.name}`
                      }
                      className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold cursor-pointer transition-colors ${
                        selectedLayer.muted
                          ? 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300'
                          : 'border-violet-300 dark:border-violet-500/40 bg-white dark:bg-[#191F30] text-violet-700 dark:text-violet-200'
                      }`}
                    >
                      {selectedLayer.muted ? (
                        <>
                          <VolumeX className="h-3 w-3" aria-hidden="true" />
                          <span>Mudo</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3 w-3" aria-hidden="true" />
                          <span>{selectedLayer.volume ?? 100}%</span>
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    id="pip-volume"
                    data-testid="pip-volume-slider"
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={selectedLayer.muted ? 0 : selectedLayer.volume ?? 100}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                        ...l,
                        volume: vol,
                        muted: vol === 0,
                      }));
                    }}
                    className="studio-slider w-full"
                  />
                </div>
              )}

              {/* PiP Visual Effects */}
              <div className={`space-y-2.5 ${DIVIDER}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Efeitos na camada PiP
                  </span>
                  {(selectedLayer.effect ?? 'none') !== 'none' && (
                    <span className="font-mono text-[10.5px] font-semibold text-violet-600 dark:text-violet-300 tabular-nums">
                      {Math.round(layerKf.effectIntensity)}%
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {VIDEO_EFFECTS.map((fx) => {
                    const active = (selectedLayer.effect ?? 'none') === fx.id;
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        data-testid={`pip-effect-${fx.id}`}
                        onClick={() =>
                          onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                            ...l,
                            effect: fx.id,
                            effectIntensity: l.effectIntensity ?? 65,
                          }))
                        }
                        className={`min-h-[34px] rounded-xl border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                          active ? ACTIVE_BTN : SURFACE_BTN
                        }`}
                      >
                        {fx.label}
                      </button>
                    );
                  })}
                </div>
                {(selectedLayer.effect ?? 'none') !== 'none' && (
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <label
                        htmlFor="pip-effect-intensity"
                        className="font-medium text-slate-500 dark:text-slate-400"
                      >
                        Intensidade do efeito
                      </label>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {Math.round(layerKf.effectIntensity)}%
                      </span>
                    </div>
                    <input
                      id="pip-effect-intensity"
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={layerKf.effectIntensity}
                      onChange={(e) =>
                        updateLayerAnimatedProp(selectedLayer, layerLocalTime, {
                          effectIntensity: Number(e.target.value),
                        })
                      }
                      className="studio-slider mt-1 w-full"
                    />
                  </div>
                )}
              </div>

              {/* PiP Color Filter Presets */}
              {selectedLayer.kind !== 'color-card' && (
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Filtro de cor da camada
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {FILTER_PRESETS.map((fp) => {
                      const active = (selectedLayer.filterPreset ?? 'original') === fp.id;
                      return (
                        <button
                          key={fp.id}
                          type="button"
                          data-testid={`pip-filter-${fp.id}`}
                          onClick={() =>
                            onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                              ...l,
                              filterPreset: fp.id,
                            }))
                          }
                          className={`min-h-[32px] rounded-xl border px-1.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer truncate ${
                            active ? ACTIVE_BTN : SURFACE_BTN
                          }`}
                        >
                          {fp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="layer-x" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Posição X ({Math.round(layerKf.x * 100)}%)
                  </label>
                  <input
                    id="layer-x"
                    type="range"
                    min={0.08}
                    max={0.92}
                    step={0.02}
                    value={layerKf.x}
                    onChange={(e) =>
                      updateLayerAnimatedProp(selectedLayer, layerLocalTime, {
                        x: Number(e.target.value),
                      })
                    }
                    className="studio-slider mt-1 w-full"
                  />
                </div>
                <div>
                  <label htmlFor="layer-y" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Posição Y ({Math.round(layerKf.y * 100)}%)
                  </label>
                  <input
                    id="layer-y"
                    type="range"
                    min={0.08}
                    max={0.92}
                    step={0.02}
                    value={layerKf.y}
                    onChange={(e) =>
                      updateLayerAnimatedProp(selectedLayer, layerLocalTime, {
                        y: Number(e.target.value),
                      })
                    }
                    className="studio-slider mt-1 w-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="layer-rot" className="font-semibold text-slate-700 dark:text-slate-200">
                    Rotação
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {Math.round(layerKf.rotation)}°
                  </span>
                </div>
                <input
                  id="layer-rot"
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={layerKf.rotation}
                  onChange={(e) =>
                    updateLayerAnimatedProp(selectedLayer, layerLocalTime, {
                      rotation: Number(e.target.value),
                    })
                  }
                  className="studio-slider mt-1 w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="layer-op" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Opacidade ({Math.round(layerKf.opacity * 100)}%)
                  </label>
                  <input
                    id="layer-op"
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={layerKf.opacity}
                    onChange={(e) =>
                      updateLayerAnimatedProp(selectedLayer, layerLocalTime, {
                        opacity: Number(e.target.value),
                      })
                    }
                    className="studio-slider mt-1 w-full"
                  />
                </div>
                <div>
                  <label htmlFor="layer-rad" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Cantos ({selectedLayer.borderRadius ?? 16}px)
                  </label>
                  <input
                    id="layer-rad"
                    type="range"
                    min={0}
                    max={48}
                    step={2}
                    value={selectedLayer.borderRadius ?? 16}
                    onChange={(e) =>
                      onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                        ...l,
                        borderRadius: Number(e.target.value),
                      }))
                    }
                    className="studio-slider mt-1 w-full"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="layer-start" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Início ({selectedLayer.startTime.toFixed(1)}s)
                    </label>
                    <input
                      id="layer-start"
                      type="range"
                      min={0}
                      max={Math.max(0.5, selectedLayer.endTime - 0.3)}
                      step={0.1}
                      value={selectedLayer.startTime}
                      onChange={(e) =>
                        onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                          ...l,
                          startTime: Number(e.target.value),
                        }))
                      }
                      className="studio-slider mt-1 w-full"
                    />
                  </div>
                  <div>
                    <label htmlFor="layer-end" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Fim ({selectedLayer.endTime.toFixed(1)}s)
                    </label>
                    <input
                      id="layer-end"
                      type="range"
                      min={selectedLayer.startTime + 0.3}
                      max={
                        selectedLayer.kind === 'video' && selectedLayer.sourceDuration
                          ? Number(
                              (
                                selectedLayer.startTime +
                                Math.max(0.3, selectedLayer.sourceDuration - (selectedLayer.trimStart ?? 0))
                              ).toFixed(1),
                            )
                          : Math.max(totalDur + 10, selectedLayer.endTime + 5)
                      }
                      step={0.1}
                      value={selectedLayer.endTime}
                      onChange={(e) =>
                        onUpdateOverlayLayer(selectedLayer.id, (l) => ({
                          ...l,
                          endTime: Number(e.target.value),
                        }))
                      }
                      className="studio-slider mt-1 w-full"
                    />
                  </div>
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Na linha do tempo, arraste a barra para mover ou puxe as setas ◄ ► para mudar a duração.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // TOOL 3: TEXTO E BULLET POINTS
  if (activeTool === 'text') {
    const handleSubmitText = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = newTextDraft.trim();
      if (!trimmed) return;
      onAddText(trimmed, { listStyle: 'none' });
      setNewTextDraft('');
    };

    const handleSubmitBullets = (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = bulletDraft
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .join('\n');
      if (!cleaned) return;
      onAddText(cleaned, {
        listStyle: bulletStyleDraft === 'none' ? 'dot' : bulletStyleDraft,
        bulletColor: bulletColorDraft,
        bulletStagger: bulletStaggerDraft,
      });
    };

    const txtLocalTime = selectedText
      ? Math.max(
          0,
          Math.min(
            Math.max(0.1, selectedText.endTime - selectedText.startTime),
            currentTime - selectedText.startTime,
          ),
        )
      : 0;
    const txtKf = selectedText
      ? interpolateKeyframes(selectedText.keyframes, txtLocalTime, {
          x: selectedText.x,
          y: selectedText.y,
          scale: 1,
          rotation: 0,
          opacity: 1,
          effectIntensity: 0,
        })
      : null;

    const updateTextAnimatedProp = (
      txt: TextOverlay,
      patch: Partial<KeyframeValues>,
    ) => {
      if (!txtKf) return;
      if (txt.keyframes && txt.keyframes.length > 0) {
        const nextKfs = upsertKeyframe(
          txt.keyframes,
          txtLocalTime,
          { ...txtKf, ...patch },
          'ease-in-out',
          () => generateUid('kf'),
        );
        onUpdateText(txt.id, { keyframes: nextKfs });
      } else {
        onUpdateText(txt.id, {
          ...(patch.x !== undefined ? { x: patch.x } : {}),
          ...(patch.y !== undefined ? { y: patch.y } : {}),
        });
      }
    };

    return (
      <div className="space-y-5 p-4">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 dark:bg-[#0D1018] p-1 border border-slate-200/80 dark:border-[#22283B]">
          <button
            type="button"
            onClick={() => setTextCreateTab('simple')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              textCreateTab === 'simple'
                ? 'bg-white dark:bg-[#1E2538] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Type className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            <span>Texto simples</span>
          </button>
          <button
            type="button"
            onClick={() => setTextCreateTab('bullets')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              textCreateTab === 'bullets'
                ? 'bg-white dark:bg-[#1E2538] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5 text-[#FF4F38]" aria-hidden="true" />
            <span>Bullet Points</span>
          </button>
        </div>

        {textCreateTab === 'simple' ? (
          <form onSubmit={handleSubmitText} className="space-y-2.5">
            <label
              htmlFor="new-text-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              Novo texto ou legenda (em {currentTime.toFixed(1)}s)
            </label>
            <div className="flex gap-2">
              <input
                id="new-text-input"
                type="text"
                value={newTextDraft}
                onChange={(e) => setNewTextDraft(e.target.value)}
                placeholder="Digite sua legenda..."
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#0E121C] px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <button
                type="submit"
                className="studio-cta inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Adicionar</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitBullets} className="space-y-3">
            <div>
              <label
                htmlFor="new-bullets-input"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                Lista de tópicos (um item por linha)
              </label>
              <textarea
                id="new-bullets-input"
                rows={4}
                value={bulletDraft}
                onChange={(e) => setBulletDraft(e.target.value)}
                placeholder={'Item 1\nItem 2\nItem 3'}
                className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#0E121C] p-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {BULLET_STYLES.filter((b) => b.id !== 'none').map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBulletStyleDraft(b.id)}
                  className={`min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                    bulletStyleDraft === b.id ? ACTIVE_BTN : SURFACE_BTN
                  }`}
                >
                  {b.symbol} {b.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {BULLET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor do marcador ${hex}`}
                    onClick={() => setBulletColorDraft(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-full border-2 shadow-xs cursor-pointer ${
                      bulletColorDraft === hex
                        ? 'border-slate-900 dark:border-white scale-110'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  />
                ))}
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulletStaggerDraft}
                  onChange={(e) => setBulletStaggerDraft(e.target.checked)}
                  className="h-4 w-4 accent-[#FF4F38]"
                />
                <span>Um por um</span>
              </label>
            </div>

            <button
              type="submit"
              className="studio-cta flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
            >
              <ListChecks className="h-4 w-4" aria-hidden="true" />
              <span>Adicionar Bullet Points na tela</span>
            </button>
          </form>
        )}

        {selectedText && txtKf ? (
          <div className={`space-y-4 ${DIVIDER}`}>
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                {selectedText.listStyle && selectedText.listStyle !== 'none'
                  ? 'Lista selecionada'
                  : 'Texto selecionado'}
              </span>
              <button
                type="button"
                onClick={() => onDeleteText(selectedText.id)}
                aria-label={`Excluir texto ${selectedText.content}`}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remover</span>
              </button>
            </div>

            <textarea
              aria-label="Conteúdo do texto selecionado"
              rows={3}
              value={selectedText.content}
              onChange={(e) => onUpdateText(selectedText.id, { content: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#0E121C] p-2.5 text-sm text-slate-900 dark:text-white"
            />

            <KeyframePanel
              title="Quadros-chave do texto"
              keyframes={selectedText.keyframes}
              localTime={txtLocalTime}
              duration={Math.max(0.1, selectedText.endTime - selectedText.startTime)}
              itemStartTime={selectedText.startTime}
              onAddOrUpdateKeyframe={(easing = 'ease-in-out') => {
                const nextKfs = upsertKeyframe(
                  selectedText.keyframes,
                  txtLocalTime,
                  txtKf,
                  easing,
                  () => generateUid('kf'),
                );
                onUpdateText(selectedText.id, { keyframes: nextKfs });
              }}
              onRemoveKeyframeAtCurrent={() => {
                const nextKfs = removeKeyframeAtTime(selectedText.keyframes, txtLocalTime);
                onUpdateText(selectedText.id, {
                  keyframes: nextKfs.length > 0 ? nextKfs : undefined,
                });
              }}
              onRemoveKeyframeById={(kfId) => {
                const nextKfs = removeKeyframeById(selectedText.keyframes, kfId);
                onUpdateText(selectedText.id, {
                  keyframes: nextKfs.length > 0 ? nextKfs : undefined,
                });
              }}
              onChangeEasing={(kfId, easing) => {
                onUpdateText(selectedText.id, {
                  keyframes: (selectedText.keyframes ?? []).map((k) =>
                    k.id === kfId ? { ...k, easing } : k,
                  ),
                });
              }}
              onSeekToGlobalTime={onSeek}
            />

            {/* Bullet Style Converter on Selected Text */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Estilo de lista (Bullet Points)
              </span>
              <div className="grid grid-cols-5 gap-1">
                {BULLET_STYLES.map((b) => {
                  const active = (selectedText.listStyle ?? 'none') === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onUpdateText(selectedText.id, { listStyle: b.id })}
                      title={b.label}
                      className={`min-h-[36px] rounded-xl border text-xs font-semibold cursor-pointer ${
                        active ? ACTIVE_BTN : SURFACE_BTN
                      }`}
                    >
                      {b.symbol}
                    </button>
                  );
                })}
              </div>

              {selectedText.listStyle && selectedText.listStyle !== 'none' && (
                <div className="flex items-center justify-between pt-1.5">
                  <div className="flex items-center gap-1.5">
                    {BULLET_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Cor do ícone da lista ${hex}`}
                        onClick={() => onUpdateText(selectedText.id, { bulletColor: hex })}
                        style={{ backgroundColor: hex }}
                        className={`h-6 w-6 rounded-full border-2 shadow-xs cursor-pointer ${
                          (selectedText.bulletColor ?? '#FF4F38') === hex
                            ? 'border-slate-900 dark:border-white scale-110'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!selectedText.bulletStagger}
                      onChange={(e) =>
                        onUpdateText(selectedText.id, { bulletStagger: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#FF4F38]"
                    />
                    <span>Revelar um por um</span>
                  </label>
                </div>
              )}
            </div>

            {/* Size & Keyframed Opacity/Scale */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label htmlFor="text-size" className="font-semibold text-slate-700 dark:text-slate-200">
                  Tamanho
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedText.fontSize}px
                </span>
              </div>
              <input
                id="text-size"
                type="range"
                min={22}
                max={84}
                step={2}
                value={selectedText.fontSize}
                onChange={(e) =>
                  onUpdateText(selectedText.id, { fontSize: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </div>

            {/* Position presets */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Posição na tela (ou arraste)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Topo', y: 0.18 },
                  { label: 'Centro', y: 0.5 },
                  { label: 'Legenda', y: 0.82 },
                ].map((pos) => (
                  <button
                    key={pos.label}
                    type="button"
                    onClick={() => updateTextAnimatedProp(selectedText, { x: 0.5, y: pos.y })}
                    className={`min-h-[36px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      Math.abs(txtKf.y - pos.y) < 0.08 ? ACTIVE_BTN : SURFACE_BTN
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Text & Box Color */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Cor do texto
              </span>
              <div className="flex flex-wrap gap-2">
                {TEXT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor do texto ${hex}`}
                    onClick={() => onUpdateText(selectedText.id, { color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`h-8 w-8 rounded-full border-2 shadow-xs cursor-pointer ${
                      selectedText.color === hex
                        ? 'border-[#FF4F38] scale-110'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  />
                ))}
              </div>

              <span className="block pt-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Fundo da caixa
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {BG_SWATCHES.map((bg) => (
                  <button
                    key={bg.label}
                    type="button"
                    onClick={() => onUpdateText(selectedText.id, { backgroundColor: bg.value })}
                    className={`min-h-[36px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      selectedText.backgroundColor === bg.value ? ACTIVE_BTN : SURFACE_BTN
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Animation */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Animação de entrada
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {TEXT_ANIMATIONS.map((anim) => (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => onUpdateText(selectedText.id, { animation: anim.id })}
                    className={`min-h-[36px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      selectedText.animation === anim.id ? ACTIVE_BTN : SURFACE_BTN
                    }`}
                  >
                    {anim.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Timing */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="txt-start" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Início ({selectedText.startTime.toFixed(1)}s)
                </label>
                <input
                  id="txt-start"
                  type="range"
                  min={0}
                  max={Math.max(0.5, selectedText.endTime - 0.3)}
                  step={0.1}
                  value={selectedText.startTime}
                  onChange={(e) =>
                    onUpdateText(selectedText.id, { startTime: Number(e.target.value) })
                  }
                  className="studio-slider mt-1 w-full"
                />
              </div>
              <div>
                <label htmlFor="txt-end" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Fim ({selectedText.endTime.toFixed(1)}s)
                </label>
                <input
                  id="txt-end"
                  type="range"
                  min={selectedText.startTime + 0.3}
                  max={Math.max(totalDur, selectedText.endTime)}
                  step={0.1}
                  value={selectedText.endTime}
                  onChange={(e) =>
                    onUpdateText(selectedText.id, { endTime: Number(e.target.value) })
                  }
                  className="studio-slider mt-1 w-full"
                />
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adicione um texto ou lista acima, ou clique direto em um texto na tela para editar.
          </p>
        )}
      </div>
    );
  }

  // TOOL 4: EFEITOS DE VÍDEO (com quadros-chave para intensidade)
  if (activeTool === 'effects') {
    if (!selectedClip || !selectedClipSpan) {
      return (
        <div className="p-4 text-sm text-slate-600 dark:text-slate-400">
          Selecione um clipe para aplicar efeitos de vídeo.
        </div>
      );
    }

    const clipLocalTime = Math.max(
      0,
      Math.min(selectedClipSpan.effectiveDuration, currentTime - selectedClipSpan.timelineStart),
    );
    const clipKf = interpolateKeyframes(selectedClip.keyframes, clipLocalTime, {
      x: 0.5,
      y: 0.5,
      scale: selectedClip.scale,
      rotation: 0,
      opacity: selectedClip.opacity ?? 1,
      effectIntensity: selectedClip.effectIntensity ?? 65,
    });

    const activeEffect = selectedClip.effect ?? 'none';
    const intensity = Math.round(clipKf.effectIntensity);

    return (
      <div className="space-y-5 p-4">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Efeitos de vídeo
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Aplicado em "{selectedClip.name}". Use quadros-chave para variar a intensidade ao longo da cena.
          </p>
        </div>

        <KeyframePanel
          title="Animar intensidade do efeito"
          keyframes={selectedClip.keyframes}
          localTime={clipLocalTime}
          duration={selectedClipSpan.effectiveDuration}
          itemStartTime={selectedClipSpan.timelineStart}
          onAddOrUpdateKeyframe={(easing = 'ease-in-out') => {
            const nextKfs = upsertKeyframe(
              selectedClip.keyframes,
              clipLocalTime,
              clipKf,
              easing,
              () => generateUid('kf'),
            );
            onUpdateClip(selectedClip.id, (c) => ({ ...c, keyframes: nextKfs }));
          }}
          onRemoveKeyframeAtCurrent={() => {
            const nextKfs = removeKeyframeAtTime(selectedClip.keyframes, clipLocalTime);
            onUpdateClip(selectedClip.id, (c) => ({
              ...c,
              keyframes: nextKfs.length > 0 ? nextKfs : undefined,
            }));
          }}
          onRemoveKeyframeById={(kfId) => {
            const nextKfs = removeKeyframeById(selectedClip.keyframes, kfId);
            onUpdateClip(selectedClip.id, (c) => ({
              ...c,
              keyframes: nextKfs.length > 0 ? nextKfs : undefined,
            }));
          }}
          onChangeEasing={(kfId, easing) => {
            onUpdateClip(selectedClip.id, (c) => ({
              ...c,
              keyframes: (c.keyframes ?? []).map((k) => (k.id === kfId ? { ...k, easing } : k)),
            }));
          }}
          onSeekToGlobalTime={onSeek}
        />

        <div className="grid grid-cols-1 gap-2">
          {VIDEO_EFFECTS.map((fx) => {
            const active = activeEffect === fx.id;
            return (
              <button
                key={fx.id}
                type="button"
                onClick={() =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    effect: fx.id,
                    effectIntensity: c.effectIntensity ?? 65,
                  }))
                }
                className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3.5 py-2 text-left transition-colors cursor-pointer ${
                  active ? ACTIVE_BTN : SURFACE_BTN
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold">
                  <Zap
                    className={`h-3.5 w-3.5 ${active ? 'text-[#FF4F38]' : 'text-indigo-500'}`}
                    aria-hidden="true"
                  />
                  <span>{fx.label}</span>
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{fx.desc}</span>
              </button>
            );
          })}
        </div>

        <div className={`space-y-2 ${DIVIDER}`}>
          <div className="flex justify-between text-xs">
            <label htmlFor="fx-intensity" className="font-semibold text-slate-700 dark:text-slate-200">
              Intensidade do efeito
            </label>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {intensity}%
            </span>
          </div>
          <input
            id="fx-intensity"
            type="range"
            min={0}
            max={100}
            step={5}
            value={intensity}
            onChange={(e) =>
              updateClipAnimatedProp(selectedClip, clipLocalTime, {
                effectIntensity: Number(e.target.value),
              })
            }
            className="studio-slider w-full"
          />
        </div>

        <button
          type="button"
          onClick={() => onApplyEffectToAll(activeEffect, intensity)}
          className={`min-h-[44px] w-full rounded-xl border px-4 text-xs font-semibold cursor-pointer ${SURFACE_BTN}`}
        >
          Aplicar efeito em todos os clipes
        </button>
      </div>
    );
  }

  // TOOL 5: FILTROS E COR
  if (activeTool === 'filters') {
    if (!selectedClip) {
      return (
        <div className="p-4 text-sm text-slate-600 dark:text-slate-400">
          Selecione um clipe para aplicar filtros.
        </div>
      );
    }

    const f = selectedClip.filters;
    const setField = (key: keyof Omit<ColorAdjustments, 'preset'>, value: number) => {
      onUpdateClip(selectedClip.id, (c) => ({
        ...c,
        filters: { ...c.filters, [key]: value },
      }));
    };

    return (
      <div className="space-y-5 p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Filtros e cor
          </h3>
          <button
            type="button"
            onClick={() =>
              onUpdateClip(selectedClip.id, (c) => ({ ...c, filters: { ...DEFAULT_FILTERS } }))
            }
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Redefinir</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {FILTER_PRESETS.map((preset) => {
            const active = f.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateClip(selectedClip.id, (c) => ({
                    ...c,
                    filters: { preset: preset.id, ...preset.values },
                  }))
                }
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-1.5 transition-colors cursor-pointer ${
                  active ? ACTIVE_BTN : SURFACE_BTN
                }`}
              >
                <span
                  style={{ background: preset.swatch }}
                  className="h-8 w-full rounded-lg shadow-inner"
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold truncate w-full text-center">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className={`space-y-3 ${DIVIDER}`}>
          {(
            [
              { id: 'brightness', label: 'Brilho', min: -50, max: 50, val: f.brightness },
              { id: 'contrast', label: 'Contraste', min: -50, max: 50, val: f.contrast },
              { id: 'saturation', label: 'Saturação', min: -100, max: 100, val: f.saturation },
              { id: 'warmth', label: 'Temperatura', min: -50, max: 50, val: f.warmth },
              { id: 'vignette', label: 'Vinheta', min: 0, max: 100, val: f.vignette },
            ] as const
          ).map((slider) => (
            <div key={slider.id}>
              <div className="flex justify-between text-xs">
                <label
                  htmlFor={`filter-${slider.id}`}
                  className="font-semibold text-slate-700 dark:text-slate-200"
                >
                  {slider.label}
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {slider.val}
                </span>
              </div>
              <input
                id={`filter-${slider.id}`}
                type="range"
                min={slider.min}
                max={slider.max}
                step={1}
                value={slider.val}
                onChange={(e) => setField(slider.id, Number(e.target.value))}
                className="studio-slider mt-1 w-full"
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onApplyFiltersToAll(selectedClip.filters)}
          className={`min-h-[44px] w-full rounded-xl border px-4 text-xs font-semibold cursor-pointer ${SURFACE_BTN}`}
        >
          Aplicar cor a todos os clipes
        </button>
      </div>
    );
  }

  // TOOL 6: TRANSIÇÕES
  if (activeTool === 'transitions') {
    if (!selectedClip) {
      return (
        <div className="p-4 text-sm text-slate-600 dark:text-slate-400">
          Adicione ao menos 2 clipes para usar transições.
        </div>
      );
    }

    return (
      <div className="space-y-5 p-4">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Transição após "{selectedClip.name}"
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Define como este clipe passa para a próxima cena.
          </p>
        </div>

        <div className="space-y-2">
          {TRANSITION_OPTIONS.map((tr) => {
            const active = selectedClip.transitionOut === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() =>
                  onUpdateClip(selectedClip.id, (c) => ({ ...c, transitionOut: tr.id }))
                }
                className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-left transition-colors cursor-pointer ${
                  active ? ACTIVE_BTN : SURFACE_BTN
                }`}
              >
                <span className="text-sm font-semibold">{tr.label}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{tr.desc}</span>
              </button>
            );
          })}
        </div>

        <div className={`space-y-2 ${DIVIDER}`}>
          <div className="flex justify-between text-xs">
            <label htmlFor="trans-dur" className="font-semibold text-slate-700 dark:text-slate-200">
              Duração da transição
            </label>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedClip.transitionDuration.toFixed(1)}s
            </span>
          </div>
          <input
            id="trans-dur"
            type="range"
            min={0.2}
            max={1.2}
            step={0.1}
            value={selectedClip.transitionDuration}
            onChange={(e) =>
              onUpdateClip(selectedClip.id, (c) => ({
                ...c,
                transitionDuration: Number(e.target.value),
              }))
            }
            className="studio-slider w-full"
          />
        </div>

        <button
          type="button"
          onClick={() =>
            onApplyTransitionToAll(selectedClip.transitionOut, selectedClip.transitionDuration)
          }
          className={`min-h-[44px] w-full rounded-xl border px-4 text-xs font-semibold cursor-pointer ${SURFACE_BTN}`}
        >
          Aplicar transição entre todos os clipes
        </button>
      </div>
    );
  }

  // TOOL 7: ÁUDIO, LIMPEZA DE VOZ, DUCKING, TRILHAS E EFEITOS SONOROS (Prioridade 6)
  if (activeTool === 'audio') {
    const audioMix = project.audioMix ?? DEFAULT_AUDIO_MIX;
    return (
      <div className="space-y-5 p-4">
        {/* Audio Cleanup & Separate Voice/Music Mix (Priority 6) */}
        <div className="space-y-3 rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-gradient-to-br from-emerald-50/80 to-white dark:from-emerald-500/10 dark:to-[#141925] p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                Limpar e equilibrar áudio
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Reduza ruído de fundo e controle voz e música separados.
              </p>
            </div>
            <Volume2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="audio-noise-reduction" className="font-semibold text-slate-700 dark:text-slate-200">
                Redução de ruído de fundo
              </label>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {audioMix.noiseReduction}%
              </span>
            </div>
            <input
              id="audio-noise-reduction"
              type="range"
              min={0}
              max={100}
              value={audioMix.noiseReduction}
              onChange={(e) => onUpdateAudioMix({ noiseReduction: Number(e.target.value) })}
              className="mt-1 w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="audio-voice-vol" className="font-semibold text-slate-700 dark:text-slate-200">
                  Volume da voz
                </label>
                <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  {audioMix.voiceVolume}%
                </span>
              </div>
              <input
                id="audio-voice-vol"
                type="range"
                min={0}
                max={200}
                value={audioMix.voiceVolume}
                onChange={(e) => onUpdateAudioMix({ voiceVolume: Number(e.target.value) })}
                className="mt-1 w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="audio-music-vol" className="font-semibold text-slate-700 dark:text-slate-200">
                  Volume da música
                </label>
                <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  {audioMix.musicVolume}%
                </span>
              </div>
              <input
                id="audio-music-vol"
                type="range"
                min={0}
                max={150}
                value={audioMix.musicVolume}
                onChange={(e) => onUpdateAudioMix({ musicVolume: Number(e.target.value) })}
                className="mt-1 w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#262E42] bg-white dark:bg-[#10141F] px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <span>Abaixar música quando há fala (Auto-ducking)</span>
            <input
              type="checkbox"
              checked={audioMix.autoDucking}
              onChange={(e) => onUpdateAudioMix({ autoDucking: e.target.checked })}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          {audioMix.autoDucking && (
            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Intensidade da redução na trilha
                </span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  -{audioMix.duckingAmount}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={85}
                value={audioMix.duckingAmount}
                onChange={(e) => onUpdateAudioMix({ duckingAmount: Number(e.target.value) })}
                className="mt-1 w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          )}
        </div>

        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportAudioFile(file);
              e.target.value = '';
            }
          }}
        />

        <button
          type="button"
          onClick={() => audioInputRef.current?.click()}
          className="studio-cta flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white cursor-pointer"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>Importar música (MP3 / WAV)</span>
        </button>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            Efeitos sonoros (inserir em {currentTime.toFixed(1)}s)
          </span>
          <div className="grid grid-cols-2 gap-2">
            {BUILTIN_SFX.map((sfx) => (
              <button
                key={sfx.id}
                type="button"
                onClick={() => onAddSynthAudio(sfx.id, sfx.name, sfx.duration, true)}
                aria-label={`Adicionar efeito sonoro ${sfx.name}`}
                className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left hover:border-[#FF4F38] cursor-pointer ${SURFACE_BTN}`}
              >
                <span className="truncate w-full text-xs font-semibold text-slate-900 dark:text-white">
                  {sfx.name}
                </span>
                <span className="truncate w-full text-[10px] text-slate-500 dark:text-slate-400">
                  {sfx.desc}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className={`space-y-2 ${DIVIDER}`}>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            Trilhas musicais prontas
          </span>
          {BUILTIN_SYNTH_TRACKS.map((trk) => (
            <div
              key={trk.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#262E42] bg-slate-50 dark:bg-[#10141F] px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {trk.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {trk.mood} · {trk.bpm} BPM
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAddSynthAudio(trk.id, trk.name, trk.duration, false)}
                aria-label={`Adicionar trilha ${trk.name}`}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 dark:border-[#2F374E] bg-white dark:bg-[#1B2133] px-3 text-xs font-semibold text-slate-800 dark:text-white hover:border-emerald-500 cursor-pointer shrink-0"
              >
                <Music className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                <span>Usar</span>
              </button>
            </div>
          ))}
        </div>

        {selectedAudio && (
          <div className={`space-y-3 ${DIVIDER}`}>
            <div className="flex items-center justify-between">
              <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                Faixa: {selectedAudio.name}
              </span>
              <button
                type="button"
                onClick={() => onDeleteAudio(selectedAudio.id)}
                aria-label={`Excluir áudio ${selectedAudio.name}`}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remover</span>
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="aud-vol" className="font-semibold text-slate-700 dark:text-slate-200">
                  Volume
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedAudio.volume}%
                </span>
              </div>
              <input
                id="aud-vol"
                type="range"
                min={0}
                max={150}
                step={5}
                value={selectedAudio.volume}
                onChange={(e) =>
                  onUpdateAudio(selectedAudio.id, { volume: Number(e.target.value) })
                }
                className="studio-slider mt-1 w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="aud-fi" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Fade-in ({selectedAudio.fadeIn.toFixed(1)}s)
                </label>
                <input
                  id="aud-fi"
                  type="range"
                  min={0}
                  max={3}
                  step={0.2}
                  value={selectedAudio.fadeIn}
                  onChange={(e) =>
                    onUpdateAudio(selectedAudio.id, { fadeIn: Number(e.target.value) })
                  }
                  className="studio-slider mt-1 w-full"
                />
              </div>
              <div>
                <label htmlFor="aud-fo" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Fade-out ({selectedAudio.fadeOut.toFixed(1)}s)
                </label>
                <input
                  id="aud-fo"
                  type="range"
                  min={0}
                  max={3}
                  step={0.2}
                  value={selectedAudio.fadeOut}
                  onChange={(e) =>
                    onUpdateAudio(selectedAudio.id, { fadeOut: Number(e.target.value) })
                  }
                  className="studio-slider mt-1 w-full"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onUpdateAudio(selectedAudio.id, { muted: !selectedAudio.muted })}
              className={`min-h-[40px] w-full rounded-xl border text-xs font-semibold cursor-pointer ${SURFACE_BTN}`}
            >
              {selectedAudio.muted ? 'Ativar som da faixa' : 'Silenciar faixa'}
            </button>
          </div>
        )}
      </div>
    );
  }

  // TOOL 8: ADESIVOS (com quadros-chave)
  if (activeTool === 'stickers') {
    const stkLocalTime = selectedSticker
      ? Math.max(
          0,
          Math.min(
            Math.max(0.1, selectedSticker.endTime - selectedSticker.startTime),
            currentTime - selectedSticker.startTime,
          ),
        )
      : 0;
    const stkKf = selectedSticker
      ? interpolateKeyframes(selectedSticker.keyframes, stkLocalTime, {
          x: selectedSticker.x,
          y: selectedSticker.y,
          scale: selectedSticker.scale,
          rotation: selectedSticker.rotation,
          opacity: selectedSticker.opacity,
          effectIntensity: 0,
        })
      : null;

    const updateStickerAnimatedProp = (
      stk: StickerOverlay,
      patch: Partial<KeyframeValues>,
    ) => {
      if (!stkKf) return;
      if (stk.keyframes && stk.keyframes.length > 0) {
        const nextKfs = upsertKeyframe(
          stk.keyframes,
          stkLocalTime,
          { ...stkKf, ...patch },
          'ease-in-out',
          () => generateUid('kf'),
        );
        onUpdateSticker(stk.id, { keyframes: nextKfs });
      } else {
        onUpdateSticker(stk.id, {
          ...(patch.scale !== undefined ? { scale: patch.scale } : {}),
          ...(patch.rotation !== undefined ? { rotation: patch.rotation } : {}),
          ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
        });
      }
    };

    return (
      <div className="space-y-5 p-4">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Adicionar adesivo
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Arraste diretamente na tela ou anime com quadros-chave abaixo.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {STICKER_CATALOG.map((item) => (
            <button
              key={item.kind}
              type="button"
              onClick={() => onAddSticker(item.kind, item.label, item.defaultColor)}
              className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold hover:border-[#FF4F38] cursor-pointer ${SURFACE_BTN}`}
            >
              <span
                style={{ backgroundColor: item.defaultColor }}
                className="h-3 w-3 rounded-full shrink-0 shadow-xs"
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>

        {selectedSticker && stkKf && (
          <div className={`space-y-3 ${DIVIDER}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Adesivo: {selectedSticker.label}
              </span>
              <button
                type="button"
                onClick={() => onDeleteSticker(selectedSticker.id)}
                aria-label={`Excluir adesivo ${selectedSticker.label}`}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remover</span>
              </button>
            </div>

            <KeyframePanel
              title="Quadros-chave do adesivo"
              keyframes={selectedSticker.keyframes}
              localTime={stkLocalTime}
              duration={Math.max(0.1, selectedSticker.endTime - selectedSticker.startTime)}
              itemStartTime={selectedSticker.startTime}
              onAddOrUpdateKeyframe={(easing = 'ease-in-out') => {
                const nextKfs = upsertKeyframe(
                  selectedSticker.keyframes,
                  stkLocalTime,
                  stkKf,
                  easing,
                  () => generateUid('kf'),
                );
                onUpdateSticker(selectedSticker.id, { keyframes: nextKfs });
              }}
              onRemoveKeyframeAtCurrent={() => {
                const nextKfs = removeKeyframeAtTime(selectedSticker.keyframes, stkLocalTime);
                onUpdateSticker(selectedSticker.id, {
                  keyframes: nextKfs.length > 0 ? nextKfs : undefined,
                });
              }}
              onRemoveKeyframeById={(kfId) => {
                const nextKfs = removeKeyframeById(selectedSticker.keyframes, kfId);
                onUpdateSticker(selectedSticker.id, {
                  keyframes: nextKfs.length > 0 ? nextKfs : undefined,
                });
              }}
              onChangeEasing={(kfId, easing) => {
                onUpdateSticker(selectedSticker.id, {
                  keyframes: (selectedSticker.keyframes ?? []).map((k) =>
                    k.id === kfId ? { ...k, easing } : k,
                  ),
                });
              }}
              onSeekToGlobalTime={onSeek}
            />

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="stk-scale" className="font-semibold text-slate-700 dark:text-slate-200">
                  Escala
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {Math.round(stkKf.scale * 100)}%
                </span>
              </div>
              <input
                id="stk-scale"
                type="range"
                min={0.5}
                max={2.2}
                step={0.05}
                value={stkKf.scale}
                onChange={(e) =>
                  updateStickerAnimatedProp(selectedSticker, { scale: Number(e.target.value) })
                }
                className="studio-slider mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="stk-rot" className="font-semibold text-slate-700 dark:text-slate-200">
                  Rotação
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {Math.round(stkKf.rotation)}°
                </span>
              </div>
              <input
                id="stk-rot"
                type="range"
                min={-180}
                max={180}
                step={5}
                value={stkKf.rotation}
                onChange={(e) =>
                  updateStickerAnimatedProp(selectedSticker, { rotation: Number(e.target.value) })
                }
                className="studio-slider mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="stk-op" className="font-semibold text-slate-700 dark:text-slate-200">
                  Opacidade
                </label>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {Math.round(stkKf.opacity * 100)}%
                </span>
              </div>
              <input
                id="stk-op"
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={stkKf.opacity}
                onChange={(e) =>
                  updateStickerAnimatedProp(selectedSticker, { opacity: Number(e.target.value) })
                }
                className="studio-slider mt-1 w-full"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // TOOL 9: PROPORÇÃO E FUNDO
  if (activeTool === 'ratio') {
    return (
      <div className="space-y-5 p-4">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Proporção da tela
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Adapte o vídeo para Reels, Shorts, YouTube ou Feed.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {ASPECT_RATIOS.map((r) => {
            const active = project.aspectRatio === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onUpdateRatio(r.id)}
                className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors cursor-pointer ${
                  active ? ACTIVE_BTN : SURFACE_BTN
                }`}
              >
                <span className="font-mono text-sm font-bold tabular-nums">{r.label}</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{r.platform}</span>
              </button>
            );
          })}
        </div>

        <div className={`space-y-2 ${DIVIDER}`}>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            Cor de fundo da tela
          </span>
          <div className="flex gap-2.5">
            {CANVAS_BG_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Cor de fundo ${hex}`}
                onClick={() => onUpdateBackground(hex)}
                style={{ backgroundColor: hex }}
                className={`h-9 w-9 rounded-xl border-2 shadow-xs cursor-pointer ${
                  project.backgroundColor === hex
                    ? 'border-[#FF4F38] scale-110'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // TOOL 10: MÍDIA
  return (
    <div className="space-y-5 p-4">
      <input
        ref={mediaInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportMediaFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <button
        type="button"
        onClick={() => mediaInputRef.current?.click()}
        className="studio-cta flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white cursor-pointer"
      >
        <ImagePlus className="h-4 w-4" aria-hidden="true" />
        <span>Importar vídeos ou fotos</span>
      </button>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        No computador, você também pode arrastar arquivos de vídeo, foto ou áudio direto para a janela.
      </p>

      <div className={`space-y-2.5 ${DIVIDER}`}>
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
          Cenas rápidas de demonstração
        </span>
        {[
          { name: 'Mirante do Pôr do Sol', src: DEMO_MEDIA.sunset },
          { name: 'Pausa pro Café', src: DEMO_MEDIA.coffee },
          { name: 'Luzes da Cidade', src: DEMO_MEDIA.city },
        ].map((item) => (
          <button
            key={item.name}
            type="button"
            onClick={() => onAddDemoClip(item.name, item.src)}
            className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors hover:border-[#FF4F38] cursor-pointer ${SURFACE_BTN}`}
          >
            <img
              src={item.src}
              alt={item.name}
              referrerPolicy="no-referrer"
              className="h-11 w-16 rounded-lg object-cover shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {item.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Adicionar à linha do tempo
              </p>
            </div>
            <Plus className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
};
