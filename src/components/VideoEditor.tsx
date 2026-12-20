import { prepareVideoImport, UnsupportedVideo } from '../editor/videoDuration';
import { PipBar } from './PipBar';
import { TimelineDivider } from './TimelineDivider';
import { importMedia, prepareForEditing } from '../editor/mediaStore';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  Camera,
  Diamond,
  Download,
  ImagePlus,
  Maximize2,
  Minimize2,
  Keyboard,
  Layers,
  MessageSquareText,
  Moon,
  Music,
  Pause,
  Play,
  Ratio,
  Redo2,
  Scissors,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Undo2,
  User,
  Wand2,
  X,
  Zap,
  Magnet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { StudioAudioController } from '../editor/audioEngine';
import { LoadedMediaMap, renderProjectFrame, VideoFrameCache } from '../editor/canvasRenderer';
import { DEFAULT_FILTERS } from '../editor/presets';
import { generateUid } from '../editor/storage';
import {
  computeClipSpans,
  createFreezeFrameClip,
  createHistory,
  createLayerTrack,
  deleteLayerTrack,
  duplicateClip,
  findKeyframeAtTime,
  formatTimecode,
  getCanvasDimensions,
  getProjectDuration,
  interpolateKeyframes,
  moveLayerTrack,
  pushHistory,
  redoHistory,
  removeKeyframeAtTime,
  reorderClips,
  resolveFrameAtTime,
  splitClipAtTime,
  undoHistory,
  upsertKeyframe,
} from '../editor/timelineEngine';
import {
  cutTimelineRanges,
  DEFAULT_AUDIO_MIX,
  DEFAULT_SUBTITLE_STYLE,
  splitSubtitleCue,
  TimeRange,
  updateSubtitleTextOnly,
} from '../editor/speechCutEngine';
import { pauseAllVideos, prepareVideoElement, syncProjectVideos } from '../editor/videoSync';
import {
  AspectRatio,
  AudioClip,
  AudioMixSettings,
  BulletListStyle,
  ColorAdjustments,
  EditorTool,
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
import { StudioTheme } from '../hooks/useTheme';
import { BrandLogo } from './BrandLogo';
import { ExportModal } from './ExportModal';
import { StageOverlay } from './StageOverlay';
import { Timeline } from './Timeline';
import { ToolInspector } from './ToolInspector';

interface VideoEditorProps {
  initialProject: VideoProject;
  theme: StudioTheme;
  onToggleTheme: () => void;
  accountLabel?: string;
  onOpenAccount?: () => void;
  onSaveProject: (project: VideoProject) => void;
  onBackToProjects: () => void;
  onProbeMediaFiles: (files: FileList) => Promise<VideoClip[]>;
}

const TOOLBAR_ITEMS: {
  id: EditorTool;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  activeBg: string;
}[] = [
  {
    id: 'media',
    label: 'Mídia',
    icon: ImagePlus,
    iconColor: 'text-blue-500',
    activeBg: 'bg-blue-50 dark:bg-blue-500/18 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/30',
  },
  {
    id: 'edit',
    label: 'Editar',
    icon: Scissors,
    iconColor: 'text-[#FF4F38]',
    activeBg: 'bg-[#FFF1EE] dark:bg-[#FF4F38]/18 text-[#D93824] dark:text-[#FF7866] ring-1 ring-[#FF4F38]/30',
  },
  {
    id: 'silence',
    label: 'Silêncio',
    icon: AudioLines,
    iconColor: 'text-rose-500',
    activeBg: 'bg-rose-50 dark:bg-rose-500/18 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/30',
  },
  {
    id: 'captions',
    label: 'Legendas',
    icon: MessageSquareText,
    iconColor: 'text-indigo-500',
    activeBg: 'bg-indigo-50 dark:bg-indigo-500/18 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/30',
  },
  {
    id: 'layers',
    label: 'Camadas',
    icon: Layers,
    iconColor: 'text-violet-500',
    activeBg: 'bg-violet-50 dark:bg-violet-500/18 text-violet-700 dark:text-violet-300 ring-1 ring-violet-500/30',
  },
  {
    id: 'text',
    label: 'Texto',
    icon: Type,
    iconColor: 'text-sky-500',
    activeBg: 'bg-sky-50 dark:bg-sky-500/18 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/30',
  },
  {
    id: 'effects',
    label: 'Efeitos',
    icon: Zap,
    iconColor: 'text-indigo-500',
    activeBg: 'bg-indigo-50 dark:bg-indigo-500/18 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/30',
  },
  {
    id: 'filters',
    label: 'Filtros',
    icon: Sliders,
    iconColor: 'text-amber-500',
    activeBg: 'bg-amber-50 dark:bg-amber-500/18 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30',
  },
  {
    id: 'transitions',
    label: 'Transição',
    icon: Wand2,
    iconColor: 'text-pink-500',
    activeBg: 'bg-pink-50 dark:bg-pink-500/18 text-pink-700 dark:text-pink-300 ring-1 ring-pink-500/30',
  },
  {
    id: 'audio',
    label: 'Áudio',
    icon: Music,
    iconColor: 'text-emerald-500',
    activeBg: 'bg-emerald-50 dark:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30',
  },
  {
    id: 'stickers',
    label: 'Adesivos',
    icon: Sparkles,
    iconColor: 'text-teal-500',
    activeBg: 'bg-teal-50 dark:bg-teal-500/18 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/30',
  },
  {
    id: 'ratio',
    label: 'Formato',
    icon: Ratio,
    iconColor: 'text-orange-500',
    activeBg: 'bg-orange-50 dark:bg-orange-500/18 text-orange-700 dark:text-orange-300 ring-1 ring-orange-500/30',
  },
];

export const VideoEditor: React.FC<VideoEditorProps> = ({
  initialProject,
  theme,
  onToggleTheme,
  accountLabel,
  onOpenAccount,
  onSaveProject,
  onBackToProjects,
  onProbeMediaFiles,
}) => {
  const [history, setHistory] = useState(() => createHistory(initialProject));
  const project = history.present;

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTool, setActiveTool] = useState<EditorTool>('edit');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [selection, setSelection] = useState<SelectionTarget>(
    initialProject.clips[0] ? { type: 'clip', id: initialProject.clips[0].id } : null,
  );
  const [focusMode, setFocusMode] = useState(false);
  const [lightPreview, setLightPreview] = useState(false);
  const pipImport = useRef<HTMLInputElement>(null);
  const quickImport = useRef<HTMLInputElement>(null);
  const [magnet, setMagnet] = useState(true);
  const [timelineHeight, setTimelineHeight] = useState(248);
  const [zoomPxPerSec, setZoomPxPerSec] = useState(64);
  const [showExport, setShowExport] = useState(false);
  const exportOpen = useRef(false);
  useEffect(() => { exportOpen.current = showExport; }, [showExport]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [mediaRevision, setMediaRevision] = useState(0);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const mediaMapRef = useRef<LoadedMediaMap>(new Map());
  const frameCacheRef = useRef<VideoFrameCache>(new Map());
  const audioControllerRef = useRef<StudioAudioController | null>(null);
  const playStartWallRef = useRef(0);
  const playStartTimeRef = useRef(0);
  const currentTimeRef = useRef(0);
  const isPlayingRef = useRef(false);
  isPlayingRef.current = isPlaying;
  const projectRef = useRef(project);
  projectRef.current = project;

  const totalDuration = useMemo(() => Math.max(0.1, getProjectDuration(project)), [project]);
  const previewDims = useMemo(() => getCanvasDimensions(project.aspectRatio, '720p'), [project.aspectRatio]);

  const previewSize = useRef(previewDims);
  previewSize.current = previewDims;
  const ratio = previewDims.width / previewDims.height;
  const fittedFrameStyle: React.CSSProperties = {
    width: `min(100cqw, ${100 * ratio}cqh)`,
    height: `min(100cqh, ${100 / ratio}cqw)`,
    aspectRatio: String(ratio),
  };

  useEffect(() => {
    onSaveProject(project);
  }, [project, onSaveProject]);

  const notify = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const commitProject = useCallback((updater: (prev: VideoProject) => VideoProject) => {
    setHistory((h) => pushHistory(h, updater(h.present)));
  }, []);

  // Live non-history update while dragging smoothly on screen (so dragging doesn't flood Undo stack)
  const updateProjectLive = useCallback((updater: (prev: VideoProject) => VideoProject) => {
    setHistory((h) => ({ ...h, present: updater(h.present) }));
  }, []);

  const drawAtTime = useCallback((t: number, playing = isPlayingRef.current) => {
    if (exportOpen.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const proj = projectRef.current;
    syncProjectVideos(proj, mediaMapRef.current, t, playing);
    const previewDims = previewSize.current;
    ctx.save();
    ctx.scale(canvas.width / previewDims.width, canvas.height / previewDims.height);
    renderProjectFrame(
      ctx,
      proj,
      mediaMapRef.current,
      t,
      previewDims.width,
      previewDims.height,
      frameCacheRef.current,
    );
    ctx.restore();
  }, []);

  // Preload image & video media elements whenever clip or overlay layer sources change
  useEffect(() => {
    const map = mediaMapRef.current;
    const sources = new Map<string, 'image' | 'video'>();
    project.clips.forEach((c) => sources.set(c.src, c.kind));
    (project.overlayLayers ?? []).forEach((l) => {
      if (!l.src) return;
      if (l.kind === 'image') {
        sources.set(l.src, 'image');
      } else if (l.kind === 'video') {
        // Dedicated video element per PiP layer so audio & playback never clash with main clips
        const layerKey = `layer:${l.id}`;
        if (!map.has(layerKey)) {
          const video = prepareVideoElement(l.src, () => {
            if (!isPlayingRef.current) {
              drawAtTime(currentTimeRef.current, false);
            }
          });
          video.addEventListener(
            'loadedmetadata',
            () => {
              setMediaRevision((r) => r + 1);
            },
            { once: true },
          );
          map.set(layerKey, video);
        }
      }
    });

    sources.forEach((kind, src) => {
      if (map.has(src)) return;
      if (kind === 'image') {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setMediaRevision((r) => r + 1);
        img.src = src;
        map.set(src, img);
      } else {
        const video = prepareVideoElement(src, () => {
          // Redraw immediately when initial frame or scrubbed seek completes
          if (!isPlayingRef.current) {
            drawAtTime(currentTimeRef.current, false);
          }
        });
        map.set(src, video);
      }
    });
  }, [project.clips, project.overlayLayers, drawAtTime]);

  useEffect(() => {
    const mediaMap = mediaMapRef.current;
    return () => {
      pauseAllVideos(mediaMap);
      audioControllerRef.current?.dispose();
    };
  }, []);

  // Redraw when paused (edits, dimension changes, scrubbing, or initial media load).
  // During active playback, the rAF loop exclusively owns currentTimeRef & drawing so
  // React state syncs never rewind currentTimeRef or double-draw out of phase.
  useEffect(() => {
    if (showExport || isPlayingRef.current) return;
    currentTimeRef.current = currentTime;
    drawAtTime(currentTime, false);
  }, [project, currentTime, previewDims, mediaRevision, drawAtTime, showExport]);

  useEffect(() => {
    if (!isPlaying) {
      pauseAllVideos(mediaMapRef.current);
      audioControllerRef.current?.stopAll();
      drawAtTime(currentTimeRef.current, false);
      return;
    }

    if (!audioControllerRef.current) {
      audioControllerRef.current = new StudioAudioController();
    }

    const startFrom = currentTimeRef.current >= totalDuration - 0.05 ? 0 : currentTimeRef.current;
    playStartTimeRef.current = startFrom;
    playStartWallRef.current = performance.now();

    syncProjectVideos(projectRef.current, mediaMapRef.current, startFrom, true);
    audioControllerRef.current
      .playFrom(projectRef.current.audios, startFrom, undefined, {
        audioMix: projectRef.current.audioMix ?? DEFAULT_AUDIO_MIX,
        subtitles: projectRef.current.subtitles,
        videoClips: projectRef.current.clips,
      })
      .catch(() => {});

    let rafId = 0;
    let lastUiSync = 0;
    let waitingSince: number | null = null;
    const audio = audioControllerRef.current;
    const resumeMix = () => {
      if (waitingSince !== null) audio.setBuffering(false);
      waitingSince = null;
    };

    const loop = (now: number) => {
      // Hold the edit clock while Chrome seeks across a cut. Otherwise a
      // slow decoder can be sent to a newer timestamp before it shows a frame.
      const span = resolveFrameAtTime(projectRef.current.clips,currentTimeRef.current).currentSpan;
      const video = span?.clip.kind === 'video' ? mediaMapRef.current.get(span.clip.src) : null;
      if (video instanceof HTMLVideoElement && (video.seeking || video.readyState < 2)) {
        if (waitingSince === null) {
          waitingSince = now;
          audio.setBuffering(true);
        }
        if (video.error || now - waitingSince > 10000) {
          resumeMix();
          setIsPlaying(false);
          notify('O navegador não conseguiu ler este trecho. Tente reabrir o projeto.');
          return;
        }
        rafId = requestAnimationFrame(loop);
        return;
      }
      if (waitingSince !== null) {
        playStartWallRef.current += now - waitingSince;
        resumeMix();
      }
      const elapsed = Math.max(0, now - playStartWallRef.current) / 1000;
      const nextT = playStartTimeRef.current + elapsed;

      if (nextT >= totalDuration) {
        currentTimeRef.current = totalDuration;
        pauseAllVideos(mediaMapRef.current);
        drawAtTime(totalDuration, false);
        setCurrentTime(totalDuration);
        setIsPlaying(false);
        return;
      }

      currentTimeRef.current = nextT;
      drawAtTime(nextT, true);

      if (now - lastUiSync > 60) {
        lastUiSync = now;
        setCurrentTime(Number(nextT.toFixed(2)));
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resumeMix();
      pauseAllVideos(mediaMapRef.current);
      audioControllerRef.current?.stopAll();
    };
  }, [isPlaying, totalDuration, drawAtTime, notify]);

  const handleSeek = useCallback(
    (t: number) => {
      setIsPlaying(false);
      const clamped = Math.max(0, Math.min(totalDuration, t));
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
    },
    [totalDuration],
  );

  const handleTogglePlay = useCallback(() => {
    if (project.clips.length === 0) return;
    if (!isPlaying) {
      const nextStart = currentTimeRef.current >= totalDuration - 0.05 ? 0 : currentTimeRef.current;
      if (nextStart === 0) {
        currentTimeRef.current = 0;
        setCurrentTime(0);
      }
      // Trigger native video play inside user gesture so audio & smooth decode start immediately
      syncProjectVideos(projectRef.current, mediaMapRef.current, nextStart, true);
      setIsPlaying(true);
    } else {
      pauseAllVideos(mediaMapRef.current);
      setIsPlaying(false);
    }
  }, [isPlaying, totalDuration, project.clips.length]);

  const handleSplitAtPlayhead = useCallback(() => {
    const res = splitClipAtTime(project.clips, currentTime, () => generateUid('clip'));
    if (!res.splitClipId) {
      notify('Posicione a agulha no meio de um clipe para dividir');
      return;
    }
    commitProject((prev) => ({ ...prev, clips: res.clips }));
    setSelection({ type: 'clip', id: res.splitClipId });
    notify('Clipe dividido no ponto da agulha');
  }, [project.clips, currentTime, commitProject, notify]);

  const handleFreezeFrame = useCallback(() => {
    const res = createFreezeFrameClip(project.clips, currentTime, () => generateUid('clip'), 2.5);
    if (!res.freezeId) {
      notify('Selecione ou adicione um clipe para congelar o quadro');
      return;
    }
    commitProject((prev) => ({ ...prev, clips: res.clips }));
    setSelection({ type: 'clip', id: res.freezeId });
    notify('Quadro congelado inserido (2.5s)');
  }, [project.clips, currentTime, commitProject, notify]);

  const handleCaptureSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'frame'}-${formatTimecode(currentTime).replace(':', '-')}.png`;
      a.click();
      notify('Foto do quadro salva em PNG');
    } catch {
      notify('Não foi possível salvar a foto deste quadro');
    }
  }, [project.name, currentTime, notify]);

  const handleUndo = useCallback(() => {
    setIsPlaying(false);
    setHistory((h) => undoHistory(h));
  }, []);

  const handleRedo = useCallback(() => {
    setIsPlaying(false);
    setHistory((h) => redoHistory(h));
  }, []);

  // Clip / Layer Mutation Handlers
  const handleUpdateClip = useCallback(
    (clipId: string, updater: (clip: VideoClip) => VideoClip) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === clipId ? updater(c) : c)),
      }));
    },
    [commitProject],
  );

  const handleApplyFiltersToAll = useCallback(
    (filters: ColorAdjustments) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => ({ ...c, filters: { ...filters } })),
      }));
      notify('Cor aplicada em todos os clipes');
    },
    [commitProject, notify],
  );

  const handleApplyEffectToAll = useCallback(
    (effect: VideoEffectId, effectIntensity: number) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => ({ ...c, effect, effectIntensity })),
      }));
      notify('Efeito aplicado em todos os clipes');
    },
    [commitProject, notify],
  );

  const handleApplyTransitionToAll = useCallback(
    (transitionOut: TransitionType, transitionDuration: number) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c, idx) =>
          idx < prev.clips.length - 1 ? { ...c, transitionOut, transitionDuration } : c,
        ),
      }));
      notify('Transição aplicada entre todas as cenas');
    },
    [commitProject, notify],
  );

  const handleReorderClip = useCallback(
    (clipId: string, direction: -1 | 1) => {
      commitProject((prev) => {
        const idx = prev.clips.findIndex((c) => c.id === clipId);
        if (idx === -1) return prev;
        return { ...prev, clips: reorderClips(prev.clips, idx, idx + direction) };
      });
    },
    [commitProject],
  );

  const handleDuplicateClip = useCallback(
    (clipId: string) => {
      const res = duplicateClip(project.clips, clipId, () => generateUid('clip'));
      if (!res.newId) return;
      commitProject((prev) => ({ ...prev, clips: res.clips }));
      setSelection({ type: 'clip', id: res.newId });
    },
    [project.clips, commitProject],
  );

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.filter((c) => c.id !== clipId),
      }));
      setSelection(null);
      notify('Clipe removido');
    },
    [commitProject, notify],
  );

  const handleAddText = useCallback(
    (
      content: string,
      options?: { listStyle?: BulletListStyle; bulletColor?: string; bulletStagger?: boolean },
    ) => {
      const id = generateUid('txt');
      const start = Number(currentTime.toFixed(1));
      const isBullet = options?.listStyle && options.listStyle !== 'none';
      const defaultDur = isBullet ? 4.5 : 3.2;
      const nextText: TextOverlay = {
        id,
        content,
        startTime: start,
        endTime: Number(Math.max(start + 1.8, Math.min(Math.max(totalDuration, start + defaultDur), start + defaultDur)).toFixed(1)),
        x: 0.5,
        y: isBullet ? 0.5 : 0.8,
        fontSize: isBullet ? 34 : 40,
        fontWeight: '700',
        color: '#FFFFFF',
        backgroundColor: 'rgba(11, 12, 14, 0.78)',
        align: isBullet ? 'left' : 'center',
        animation: isBullet ? 'none' : 'slide-up',
        listStyle: options?.listStyle ?? 'none',
        bulletColor: options?.bulletColor ?? '#FF4F38',
        bulletStagger: options?.bulletStagger ?? false,
      };
      commitProject((prev) => ({ ...prev, texts: [...prev.texts, nextText] }));
      setSelection({ type: 'text', id });
      notify(isBullet ? 'Bullet points adicionados na tela' : 'Texto adicionado na tela');
    },
    [currentTime, totalDuration, commitProject, notify],
  );

  const handleUpdateText = useCallback(
    (textId: string, patch: Partial<TextOverlay>) => {
      commitProject((prev) => ({
        ...prev,
        texts: prev.texts.map((t) => (t.id === textId ? { ...t, ...patch } : t)),
      }));
    },
    [commitProject],
  );

  const handleMoveTextLive = useCallback(
    (textId: string, x: number, y: number) => {
      const nowT = currentTimeRef.current;
      updateProjectLive((prev) => ({
        ...prev,
        texts: prev.texts.map((t) => {
          if (t.id !== textId) return t;
          if (t.keyframes && t.keyframes.length > 0) {
            const localT = Math.max(0, Math.min(t.endTime - t.startTime, nowT - t.startTime));
            const cur = interpolateKeyframes(t.keyframes, localT, {
              x: t.x,
              y: t.y,
              scale: 1,
              rotation: 0,
              opacity: 1,
              effectIntensity: 0,
            });
            return {
              ...t,
              keyframes: upsertKeyframe(
                t.keyframes,
                localT,
                { ...cur, x, y },
                'ease-in-out',
                () => generateUid('kf'),
              ),
            };
          }
          return { ...t, x, y };
        }),
      }));
    },
    [updateProjectLive],
  );

  const handleDuplicateText = useCallback(
    (textId: string) => {
      const src = project.texts.find((t) => t.id === textId);
      if (!src) return;
      const id = generateUid('txt');
      const copy: TextOverlay = {
        ...src,
        id,
        y: Math.min(0.88, Number((src.y + 0.08).toFixed(2))),
        keyframes: src.keyframes?.map((k) => ({ ...k, id: generateUid('kf') })),
      };
      commitProject((prev) => ({ ...prev, texts: [...prev.texts, copy] }));
      setSelection({ type: 'text', id });
    },
    [project.texts, commitProject],
  );

  const handleDeleteText = useCallback(
    (textId: string) => {
      commitProject((prev) => ({
        ...prev,
        texts: prev.texts.filter((t) => t.id !== textId),
      }));
      setSelection(null);
      notify('Texto removido da tela');
    },
    [commitProject, notify],
  );

  const handleAddSticker = useCallback(
    (kind: StickerKind, label: string, color: string) => {
      const id = generateUid('stk');
      const start = Number(currentTime.toFixed(1));
      const nextStk: StickerOverlay = {
        id,
        kind,
        label,
        startTime: start,
        endTime: Number((start + 3.5).toFixed(1)),
        x: kind === 'rec-frame' ? 0.5 : 0.72,
        y: kind === 'rec-frame' ? 0.5 : 0.28,
        scale: 1,
        rotation: 0,
        color,
        opacity: 0.9,
      };
      commitProject((prev) => ({ ...prev, stickers: [...prev.stickers, nextStk] }));
      setSelection({ type: 'sticker', id });
      notify(`"${label}" adicionado na tela`);
    },
    [currentTime, commitProject, notify],
  );

  const handleUpdateSticker = useCallback(
    (stickerId: string, patch: Partial<StickerOverlay>) => {
      commitProject((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) => (s.id === stickerId ? { ...s, ...patch } : s)),
      }));
    },
    [commitProject],
  );

  const handleMoveStickerLive = useCallback(
    (stickerId: string, x: number, y: number) => {
      const nowT = currentTimeRef.current;
      updateProjectLive((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) => {
          if (s.id !== stickerId) return s;
          if (s.keyframes && s.keyframes.length > 0) {
            const localT = Math.max(0, Math.min(s.endTime - s.startTime, nowT - s.startTime));
            const cur = interpolateKeyframes(s.keyframes, localT, {
              x: s.x,
              y: s.y,
              scale: s.scale,
              rotation: s.rotation,
              opacity: s.opacity,
              effectIntensity: 0,
            });
            return {
              ...s,
              keyframes: upsertKeyframe(
                s.keyframes,
                localT,
                { ...cur, x, y },
                'ease-in-out',
                () => generateUid('kf'),
              ),
            };
          }
          return { ...s, x, y };
        }),
      }));
    },
    [updateProjectLive],
  );

  const handleDuplicateSticker = useCallback(
    (stickerId: string) => {
      const src = project.stickers.find((s) => s.id === stickerId);
      if (!src) return;
      const id = generateUid('stk');
      const copy: StickerOverlay = {
        ...src,
        id,
        x: src.x + (src.x > .5 ? -.06 : .06),
        y: src.y + (src.y > .5 ? -.06 : .06),
        keyframes: src.keyframes?.map((k) => ({ ...k, id: generateUid('kf') })),
      };
      commitProject((prev) => ({ ...prev, stickers: [...prev.stickers, copy] }));
      setSelection({ type: 'sticker', id });
    },
    [project.stickers, commitProject],
  );

  const handleDeleteSticker = useCallback(
    (stickerId: string) => {
      commitProject((prev) => ({
        ...prev,
        stickers: prev.stickers.filter((s) => s.id !== stickerId),
      }));
      setSelection(null);
      notify('Objeto removido da tela');
    },
    [commitProject, notify],
  );

  // Custom Layer Track & Overlay Layer Handlers
  const handleCreateLayerTrack = useCallback(() => {
    const newTrackId = generateUid('trk');
    commitProject((prev) => {
      const res = createLayerTrack(prev.layerTracks, () => newTrackId);
      return { ...prev, layerTracks: res.tracks };
    });
    setActiveTool('layers');
    notify('Nova camada criada na linha do tempo');
    return newTrackId;
  }, [commitProject, notify]);

  const handleDeleteLayerTrack = useCallback(
    (trackId: string) => {
      commitProject((prev) => {
        const res = deleteLayerTrack(prev.layerTracks, prev.overlayLayers, trackId);
        return { ...prev, layerTracks: res.tracks, overlayLayers: res.overlayLayers };
      });
      setSelection((sel) => {
        if (sel?.type === 'layer') {
          const item = (projectRef.current.overlayLayers ?? []).find((l) => l.id === sel.id);
          if (item?.trackId === trackId) return null;
        }
        return sel;
      });
      notify('Camada excluída');
    },
    [commitProject, notify],
  );

  const handleToggleLayerTrackVisibility = useCallback(
    (trackId: string) => {
      commitProject((prev) => ({
        ...prev,
        layerTracks: (prev.layerTracks ?? []).map((t) =>
          t.id === trackId ? { ...t, visible: !t.visible } : t,
        ),
      }));
    },
    [commitProject],
  );

  const handleMoveLayerTrack = useCallback(
    (trackId: string, direction: -1 | 1) => {
      commitProject((prev) => ({
        ...prev,
        layerTracks: moveLayerTrack(prev.layerTracks, trackId, direction),
      }));
    },
    [commitProject],
  );

  const handleAddOverlayLayer = useCallback(
    (
      requestedTrackId: string | undefined,
      payload: {
        kind: 'image' | 'video' | 'color-card';
        name: string;
        src?: string;
        color?: string;
        sourceDuration?: number;
      },
    ) => {
      const newLayerId = generateUid('lyr');
      const start = Math.floor(currentTimeRef.current*100)/100;
      setIsPlaying(false);
      setMobileSheetOpen(false);
      const defaultDur =
        payload.kind === 'video' && payload.sourceDuration && payload.sourceDuration > 0.3
          ? payload.sourceDuration
          : 4;
      const end = start + defaultDur;

      commitProject((prev) => {
        let tracks = prev.layerTracks ?? [];
        let trackId = requestedTrackId;
        const occupied = prev.overlayLayers?.some(l=>l.trackId===trackId && l.startTime<end && l.endTime>start);
        if (occupied || !trackId || !tracks.some(t=>t.id===trackId && t.visible)) {
          const created = createLayerTrack(tracks, () => generateUid('trk'));
          tracks = created.tracks;
          trackId = created.track.id;
        }

        const nextLayer: OverlayLayer = {
          id: newLayerId,
          trackId,
          name: payload.name,
          kind: payload.kind,
          src: payload.src,
          color: payload.color,
          sourceDuration: payload.sourceDuration,
          trimStart: 0,
          startTime: start,
          endTime: end,
          x: 0.72,
          y: 0.3,
          scale: 0.85,
          rotation: 0,
          opacity: 1,
          borderRadius: 18,
          volume: 100,
          muted: false,
          effect: 'none',
          effectIntensity: 65,
          filterPreset: 'original',
        };

        return {
          ...prev,
          layerTracks: tracks,
          overlayLayers: [...(prev.overlayLayers ?? []), nextLayer],
        };
      });

      setSelection({ type: 'layer', id: newLayerId });
      setActiveTool('layers');
      notify(`"${payload.name}" adicionado à camada`);
    },
    [currentTime, commitProject, notify],
  );

  const handleImportLayerMediaFile = useCallback(
    async (file: File, trackId?: string) => {
      const isVideo = file.type.startsWith('video/');
      let duration;
      try { if (isVideo) ({file,duration} = await prepareVideoImport(file)); }
      catch (error) {
        notify(error instanceof UnsupportedVideo ? error.message : 'Não foi possível abrir o vídeo.');
        return;
      }
      if (isVideo && (!duration || duration <= 0.3)) {
        notify('Vídeo indisponível ou curto demais. Tente outro arquivo.');
        return;
      }
      const url = await importMedia(file).catch(() => null);
      if (!url) {
        notify('Não foi possível salvar a mídia. Verifique o espaço disponível.');
        return;
      }
      handleAddOverlayLayer(trackId, {
        kind: isVideo ? 'video' : 'image',
        name: file.name.replace(/\.[^/.]+$/, '') || (isVideo ? 'Vídeo PiP' : 'Foto PiP'),
        src: isVideo ? await prepareForEditing(url) : url,
        sourceDuration: duration ?? undefined,
      });
    },
    [handleAddOverlayLayer, notify],
  );

  const handleUpdateOverlayLayer = useCallback(
    (layerId: string, updater: (layer: OverlayLayer) => OverlayLayer) => {
      commitProject((prev) => ({
        ...prev,
        overlayLayers: (prev.overlayLayers ?? []).map((l) => (l.id === layerId ? updater(l) : l)),
      }));
    },
    [commitProject],
  );

  const handleBeginDragHistory = useCallback(() => {
    setHistory((h) => pushHistory(h, h.present));
  }, []);

  const handleMoveLayerLive = useCallback(
    (layerId: string, x: number, y: number) => {
      const nowT = currentTimeRef.current;
      updateProjectLive((prev) => ({
        ...prev,
        overlayLayers: (prev.overlayLayers ?? []).map((l) => {
          if (l.id !== layerId) return l;
          if (l.keyframes && l.keyframes.length > 0) {
            const localT = Math.max(0, Math.min(l.endTime - l.startTime, nowT - l.startTime));
            const cur = interpolateKeyframes(l.keyframes, localT, {
              x: l.x,
              y: l.y,
              scale: l.scale,
              rotation: l.rotation,
              opacity: l.opacity,
              effectIntensity: l.effectIntensity ?? 65,
            });
            return {
              ...l,
              keyframes: upsertKeyframe(
                l.keyframes,
                localT,
                { ...cur, x, y },
                'ease-in-out',
                () => generateUid('kf'),
              ),
            };
          }
          return { ...l, x, y };
        }),
      }));
    },
    [updateProjectLive],
  );

  const handleResizeLayerLive = useCallback(
    (layerId: string, scale: number) => {
      const nowT = currentTimeRef.current;
      updateProjectLive((prev) => ({
        ...prev,
        overlayLayers: (prev.overlayLayers ?? []).map((l) => {
          if (l.id !== layerId) return l;
          if (l.keyframes && l.keyframes.length > 0) {
            const localT = Math.max(0, Math.min(l.endTime - l.startTime, nowT - l.startTime));
            const cur = interpolateKeyframes(l.keyframes, localT, {
              x: l.x,
              y: l.y,
              scale: l.scale,
              rotation: l.rotation,
              opacity: l.opacity,
              effectIntensity: l.effectIntensity ?? 65,
            });
            return {
              ...l,
              keyframes: upsertKeyframe(
                l.keyframes,
                localT,
                { ...cur, scale },
                'ease-in-out',
                () => generateUid('kf'),
              ),
            };
          }
          return { ...l, scale };
        }),
      }));
    },
    [updateProjectLive],
  );

  const handleUpdateOverlayLayerTimingLive = useCallback(
    (id: string, startTime: number, endTime: number, trimStart?: number) => {
      updateProjectLive((prev) => ({
        ...prev,
        overlayLayers: (prev.overlayLayers ?? []).map((l) =>
          l.id === id
            ? {
                ...l,
                startTime,
                endTime,
                ...(trimStart !== undefined ? { trimStart } : {}),
              }
            : l,
        ),
      }));
    },
    [updateProjectLive],
  );

  const handleUpdateClipTimingLive = useCallback(
    (clipId: string, trimStart: number, trimEnd: number, sourceDuration?: number) => {
      updateProjectLive((prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                trimStart,
                trimEnd,
                ...(sourceDuration !== undefined ? { sourceDuration } : {}),
              }
            : c,
        ),
      }));
    },
    [updateProjectLive],
  );

  const handleUpdateTextTimingLive = useCallback(
    (id: string, startTime: number, endTime: number) => {
      updateProjectLive((prev) => ({
        ...prev,
        texts: prev.texts.map((t) => (t.id === id ? { ...t, startTime, endTime } : t)),
      }));
    },
    [updateProjectLive],
  );

  const handleUpdateStickerTimingLive = useCallback(
    (id: string, startTime: number, endTime: number) => {
      updateProjectLive((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) => (s.id === id ? { ...s, startTime, endTime } : s)),
      }));
    },
    [updateProjectLive],
  );

  const handleUpdateAudioTimingLive = useCallback(
    (id: string, startTime: number, duration: number, trimStart: number) => {
      updateProjectLive((prev) => ({
        ...prev,
        audios: prev.audios.map((a) =>
          a.id === id ? { ...a, startTime, duration, trimStart } : a,
        ),
      }));
    },
    [updateProjectLive],
  );

  const handleDuplicateOverlayLayer = useCallback(
    (layerId: string) => {
      const src = (project.overlayLayers ?? []).find((l) => l.id === layerId);
      if (!src) return;
      const id = generateUid('lyr');
      const copyTrack = generateUid('trk');
      const copy: OverlayLayer = {
        ...src,
        id,
        trackId: copyTrack,
        name: `${src.name} cópia`,
        x: src.x + (src.x > .5 ? -.06 : .06),
        y: src.y + (src.y > .5 ? -.06 : .06),
        keyframes: src.keyframes?.map((k) => ({ ...k, id: generateUid('kf') })),
      };
      commitProject((prev) => ({
        ...prev,
        layerTracks: createLayerTrack(prev.layerTracks,()=>copyTrack).tracks,
        overlayLayers: [...(prev.overlayLayers ?? []), copy],
      }));
      setSelection({ type: 'layer', id });
    },
    [project.overlayLayers, commitProject],
  );

  const handleDeleteOverlayLayer = useCallback(
    (layerId: string) => {
      commitProject((prev) => ({
        ...prev,
        overlayLayers: (prev.overlayLayers ?? []).filter((l) => l.id !== layerId),
      }));
      setSelection(null);
      notify('Objeto removido da camada');
    },
    [commitProject, notify],
  );

  const handleAddSynthAudio = useCallback(
    (synthId: SynthTrackId, name: string, sourceDuration: number, atPlayhead = false) => {
      const id = generateUid('aud');
      const isSfx = synthId.startsWith('sfx-');
      const nextAud: AudioClip = {
        id,
        name,
        sourceType: 'synth',
        synthId,
        startTime: atPlayhead ? Number(currentTime.toFixed(1)) : 0,
        duration: isSfx ? sourceDuration : Math.max(4, Number(totalDuration.toFixed(1))),
        sourceDuration,
        trimStart: 0,
        volume: isSfx ? 95 : 80,
        muted: false,
        fadeIn: isSfx ? 0 : 0.6,
        fadeOut: isSfx ? 0.05 : 1.0,
      };
      commitProject((prev) => ({ ...prev, audios: [...prev.audios, nextAud] }));
      setSelection({ type: 'audio', id });
      notify(isSfx ? `Efeito sonoro "${name}" inserido` : `Trilha "${name}" adicionada`);
    },
    [currentTime, totalDuration, commitProject, notify],
  );

  const handleImportAudioFile = useCallback(
    async (file: File) => {
      const url = await importMedia(file).catch(() => null);
      if (!url) {
        notify('Não foi possível salvar a mídia. Verifique o espaço disponível.');
        return;
      }
      const audioEl = document.createElement('audio');
      audioEl.preload = 'metadata';
      audioEl.onloadedmetadata = () => {
        const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : 15;
        const id = generateUid('aud');
        const nextAud: AudioClip = {
          id,
          name: file.name.replace(/\.[^/.]+$/, ''),
          sourceType: 'file',
          src: url,
          startTime: Number(currentTime.toFixed(1)),
          duration: Number(Math.min(dur, Math.max(totalDuration, 6)).toFixed(1)),
          sourceDuration: dur,
          trimStart: 0,
          volume: 90,
          muted: false,
          fadeIn: 0.4,
          fadeOut: 0.8,
        };
        commitProject((prev) => ({ ...prev, audios: [...prev.audios, nextAud] }));
        setSelection({ type: 'audio', id });
        notify(`Áudio "${nextAud.name}" importado`);
      };
      audioEl.src = url;
    },
    [currentTime, totalDuration, commitProject, notify],
  );

  const handleUpdateAudio = useCallback(
    (audioId: string, patch: Partial<AudioClip>) => {
      commitProject((prev) => ({
        ...prev,
        audios: prev.audios.map((a) => (a.id === audioId ? { ...a, ...patch } : a)),
      }));
    },
    [commitProject],
  );

  const handleDeleteAudio = useCallback(
    (audioId: string) => {
      commitProject((prev) => ({
        ...prev,
        audios: prev.audios.filter((a) => a.id !== audioId),
      }));
      setSelection(null);
      notify('Áudio removido');
    },
    [commitProject, notify],
  );

  const handleDeleteSelected = useCallback(() => {
    if (!selection) return;
    if (selection.type === 'text') handleDeleteText(selection.id);
    else if (selection.type === 'layer') handleDeleteOverlayLayer(selection.id);
    else if (selection.type === 'sticker') handleDeleteSticker(selection.id);
    else if (selection.type === 'audio') handleDeleteAudio(selection.id);
    else if (selection.type === 'clip') handleDeleteClip(selection.id);
  }, [
    selection,
    handleDeleteText,
    handleDeleteOverlayLayer,
    handleDeleteSticker,
    handleDeleteAudio,
    handleDeleteClip,
  ]);

  // Quick Keyframe Toggle for currently selected Clip, Layer, Text, or Sticker
  const selectedKeyframeState = useMemo(() => {
    if (!selection || selection.type === 'audio') return { canKeyframe: false, hasAtPlayhead: false };

    if (selection.type === 'clip') {
      const span = computeClipSpans(project.clips).find((s) => s.clip.id === selection.id);
      if (!span) return { canKeyframe: false, hasAtPlayhead: false };
      const localT = Math.max(0, Math.min(span.effectiveDuration, currentTime - span.timelineStart));
      return {
        canKeyframe: true,
        hasAtPlayhead: Boolean(findKeyframeAtTime(span.clip.keyframes, localT)),
      };
    }

    if (selection.type === 'layer') {
      const layer = (project.overlayLayers ?? []).find((l) => l.id === selection.id);
      if (!layer) return { canKeyframe: false, hasAtPlayhead: false };
      const localT = Math.max(0, Math.min(layer.endTime - layer.startTime, currentTime - layer.startTime));
      return {
        canKeyframe: true,
        hasAtPlayhead: Boolean(findKeyframeAtTime(layer.keyframes, localT)),
      };
    }

    if (selection.type === 'text') {
      const txt = project.texts.find((t) => t.id === selection.id);
      if (!txt) return { canKeyframe: false, hasAtPlayhead: false };
      const localT = Math.max(0, Math.min(txt.endTime - txt.startTime, currentTime - txt.startTime));
      return {
        canKeyframe: true,
        hasAtPlayhead: Boolean(findKeyframeAtTime(txt.keyframes, localT)),
      };
    }

    if (selection.type === 'sticker') {
      const stk = project.stickers.find((s) => s.id === selection.id);
      if (!stk) return { canKeyframe: false, hasAtPlayhead: false };
      const localT = Math.max(0, Math.min(stk.endTime - stk.startTime, currentTime - stk.startTime));
      return {
        canKeyframe: true,
        hasAtPlayhead: Boolean(findKeyframeAtTime(stk.keyframes, localT)),
      };
    }

    return { canKeyframe: false, hasAtPlayhead: false };
  }, [selection, project, currentTime]);

  const handleToggleKeyframeForSelected = useCallback(() => {
    if (!selection || selection.type === 'audio') {
      notify('Selecione um clipe, camada, texto ou adesivo para marcar um quadro-chave');
      return;
    }
    const nowT = currentTimeRef.current;

    if (selection.type === 'clip') {
      const span = computeClipSpans(projectRef.current.clips).find((s) => s.clip.id === selection.id);
      if (!span) return;
      const localT = Math.max(0, Math.min(span.effectiveDuration, nowT - span.timelineStart));
      const existing = findKeyframeAtTime(span.clip.keyframes, localT);
      if (existing) {
        const nextKfs = removeKeyframeAtTime(span.clip.keyframes, localT);
        handleUpdateClip(span.clip.id, (c) => ({
          ...c,
          keyframes: nextKfs.length > 0 ? nextKfs : undefined,
        }));
        notify('Quadro-chave removido');
      } else {
        const vals = interpolateKeyframes(span.clip.keyframes, localT, {
          x: 0.5,
          y: 0.5,
          scale: span.clip.scale,
          rotation: 0,
          opacity: span.clip.opacity ?? 1,
          effectIntensity: span.clip.effectIntensity ?? 65,
        });
        const nextKfs = upsertKeyframe(span.clip.keyframes, localT, vals, 'ease-in-out', () =>
          generateUid('kf'),
        );
        handleUpdateClip(span.clip.id, (c) => ({ ...c, keyframes: nextKfs }));
        notify(`Quadro-chave marcado em ${formatTimecode(localT)}`);
      }
      return;
    }

    if (selection.type === 'layer') {
      const layer = (projectRef.current.overlayLayers ?? []).find((l) => l.id === selection.id);
      if (!layer) return;
      const localT = Math.max(0, Math.min(layer.endTime - layer.startTime, nowT - layer.startTime));
      const existing = findKeyframeAtTime(layer.keyframes, localT);
      if (existing) {
        const nextKfs = removeKeyframeAtTime(layer.keyframes, localT);
        handleUpdateOverlayLayer(layer.id, (l) => ({
          ...l,
          keyframes: nextKfs.length > 0 ? nextKfs : undefined,
        }));
        notify('Quadro-chave removido');
      } else {
        const vals = interpolateKeyframes(layer.keyframes, localT, {
          x: layer.x,
          y: layer.y,
          scale: layer.scale,
          rotation: layer.rotation,
          opacity: layer.opacity,
          effectIntensity: 0,
        });
        const nextKfs = upsertKeyframe(layer.keyframes, localT, vals, 'ease-in-out', () =>
          generateUid('kf'),
        );
        handleUpdateOverlayLayer(layer.id, (l) => ({ ...l, keyframes: nextKfs }));
        notify(`Quadro-chave marcado em ${formatTimecode(localT)}`);
      }
      return;
    }

    if (selection.type === 'text') {
      const txt = projectRef.current.texts.find((t) => t.id === selection.id);
      if (!txt) return;
      const localT = Math.max(0, Math.min(txt.endTime - txt.startTime, nowT - txt.startTime));
      const existing = findKeyframeAtTime(txt.keyframes, localT);
      if (existing) {
        const nextKfs = removeKeyframeAtTime(txt.keyframes, localT);
        handleUpdateText(txt.id, { keyframes: nextKfs.length > 0 ? nextKfs : undefined });
        notify('Quadro-chave removido');
      } else {
        const vals = interpolateKeyframes(txt.keyframes, localT, {
          x: txt.x,
          y: txt.y,
          scale: 1,
          rotation: 0,
          opacity: 1,
          effectIntensity: 0,
        });
        const nextKfs = upsertKeyframe(txt.keyframes, localT, vals, 'ease-in-out', () =>
          generateUid('kf'),
        );
        handleUpdateText(txt.id, { keyframes: nextKfs });
        notify(`Quadro-chave marcado em ${formatTimecode(localT)}`);
      }
      return;
    }

    if (selection.type === 'sticker') {
      const stk = projectRef.current.stickers.find((s) => s.id === selection.id);
      if (!stk) return;
      const localT = Math.max(0, Math.min(stk.endTime - stk.startTime, nowT - stk.startTime));
      const existing = findKeyframeAtTime(stk.keyframes, localT);
      if (existing) {
        const nextKfs = removeKeyframeAtTime(stk.keyframes, localT);
        handleUpdateSticker(stk.id, { keyframes: nextKfs.length > 0 ? nextKfs : undefined });
        notify('Quadro-chave removido');
      } else {
        const vals = interpolateKeyframes(stk.keyframes, localT, {
          x: stk.x,
          y: stk.y,
          scale: stk.scale,
          rotation: stk.rotation,
          opacity: stk.opacity,
          effectIntensity: 0,
        });
        const nextKfs = upsertKeyframe(stk.keyframes, localT, vals, 'ease-in-out', () =>
          generateUid('kf'),
        );
        handleUpdateSticker(stk.id, { keyframes: nextKfs });
        notify(`Quadro-chave marcado em ${formatTimecode(localT)}`);
      }
    }
  }, [
    selection,
    handleUpdateClip,
    handleUpdateOverlayLayer,
    handleUpdateText,
    handleUpdateSticker,
    notify,
  ]);

  const handleImportMediaFiles = useCallback(
    async (files: FileList) => {
      const audioFiles: File[] = [];
      const visualList = new DataTransfer();
      Array.from(files).forEach((f) => {
        if (f.type.startsWith('audio/')) audioFiles.push(f);
        else if (f.type.startsWith('video/') || f.type.startsWith('image/')) {
          visualList.items.add(f);
        }
      });

      audioFiles.forEach((af) => handleImportAudioFile(af));

      if (visualList.files.length > 0) {
        const newClips = await onProbeMediaFiles(visualList.files);
        if (newClips.length > 0) {
          commitProject((prev) => ({ ...prev, clips: [...prev.clips, ...newClips] }));
          setSelection({ type: 'clip', id: newClips[0].id });
          notify(`${newClips.length} ${newClips.length === 1 ? 'clipe adicionado' : 'clipes adicionados'}`);
        }
      }
    },
    [onProbeMediaFiles, handleImportAudioFile, commitProject, notify],
  );

  const handleAddDemoClip = useCallback(
    (name: string, src: string) => {
      const id = generateUid('clip');
      const newClip: VideoClip = {
        id,
        name,
        kind: 'image',
        src,
        sourceDuration: 10,
        trimStart: 0,
        trimEnd: 4,
        speed: 1,
        volume: 100,
        muted: false,
        rotation: 0,
        flipH: false,
        scale: 1,
        opacity: 1,
        fadeIn: 0,
        fadeOut: 0,
        fitMode: 'cover',
        kenBurns: 'zoom-in',
        filters: { ...DEFAULT_FILTERS },
        effect: 'none',
        effectIntensity: 65,
        transitionOut: 'fade',
        transitionDuration: 0.5,
      };
      commitProject((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
      setSelection({ type: 'clip', id });
    },
    [commitProject],
  );

  // Full Desktop keyboard shortcuts (Space, Delete/Backspace, Undo/Redo, Split, Duplicate, Arrows)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (exportOpen.current) return;
      if (e.key === 'Escape' && focusMode) { setFocusMode(false); return; }
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || target?.tagName === 'SELECT' || e.defaultPrevented) return;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space' && target?.closest('button')) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && ['+', '=', '-', '0'].includes(e.key)) {
        e.preventDefault();
        setZoomPxPerSec(z => e.key === '0' ? 64 : Math.max(32, Math.min(128, z + (e.key === '-' ? -16 : 16))));
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key.toLowerCase() === 'k' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleToggleKeyframeForSelected();
      } else if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey) {
        if (!selection) return;
        e.preventDefault();
        if (selection.type === 'clip') handleDuplicateClip(selection.id);
        else if (selection.type === 'layer') handleDuplicateOverlayLayer(selection.id);
        else if (selection.type === 'text') handleDuplicateText(selection.id);
        else if (selection.type === 'sticker') handleDuplicateSticker(selection.id);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!selection) return;
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTimeRef.current + 0.5);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTimeRef.current - 0.5);
      } else if (e.key === 'Escape' && showShortcuts) {
        setShowShortcuts(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTogglePlay,
    handleUndo,
    handleRedo,
    handleSplitAtPlayhead,
    handleToggleKeyframeForSelected,
    handleDuplicateClip,
    handleDuplicateOverlayLayer,
    handleDuplicateText,
    handleDuplicateSticker,
    handleDeleteSelected,
    handleSeek,
    selection,
    showShortcuts,
    focusMode,
  ]);

  const handleSelectTool = (tool: EditorTool) => {
    setActiveTool(tool);
    setMobileSheetOpen(true);
  };

  const handleSelectItem = useCallback(
    (target: SelectionTarget) => {
      setSelection(target);
      if (!target) return;
      if (target.type === 'layer') { setIsPlaying(false); setActiveTool('layers'); }
      else if (target.type === 'text') setActiveTool('text');
      else if (target.type === 'subtitle') setActiveTool('captions');
      else if (target.type === 'sticker') setActiveTool('stickers');
      else if (target.type === 'audio') setActiveTool('audio');
      else if (
        target.type === 'clip' &&
        activeTool !== 'filters' &&
        activeTool !== 'transitions' &&
        activeTool !== 'effects' &&
        activeTool !== 'silence' &&
        activeTool !== 'captions'
      ) {
        setActiveTool('edit');
      }
    },
    [activeTool],
  );

  const handlePreviewFrom = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(totalDuration - 0.05, t));
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      syncProjectVideos(projectRef.current, mediaMapRef.current, clamped, true);
      setIsPlaying(true);
    },
    [totalDuration],
  );

  const handleApplySilenceCuts = useCallback(
    (ranges: TimeRange[]) => {
      if (ranges.length === 0) return;
      setIsPlaying(false);
      commitProject((p) => cutTimelineRanges(p, ranges, () => generateUid('clip')));
      currentTimeRef.current = 0;
      setCurrentTime(0);
      notify(
        `${ranges.length} ${ranges.length === 1 ? 'silêncio removido' : 'silêncios removidos'} — espaços fechados`,
      );
    },
    [commitProject, notify],
  );

  const handleSetSubtitles = useCallback(
    (subtitles: SubtitleCue[]) => {
      commitProject((p) => ({
        ...p,
        subtitles,
        subtitleStyle: p.subtitleStyle ?? { ...DEFAULT_SUBTITLE_STYLE },
      }));
      notify(`${subtitles.length} legendas sincronizadas`);
    },
    [commitProject, notify],
  );

  const handleUpdateSubtitleTextOnly = useCallback(
    (cueId: string, newText: string) => {
      commitProject((p) => ({
        ...p,
        subtitles: updateSubtitleTextOnly(p.subtitles ?? [], cueId, newText),
      }));
      notify('Legenda corrigida (cena preservada)');
    },
    [commitProject, notify],
  );

  const handleSplitSubtitle = useCallback(
    (cueId: string) => {
      commitProject((p) => ({
        ...p,
        subtitles: splitSubtitleCue(p.subtitles ?? [], cueId, () => generateUid('sub')),
      }));
      notify('Frase dividida em duas legendas');
    },
    [commitProject, notify],
  );

  const handleCutVideoRange = useCallback(
    (range: TimeRange, label?: string) => {
      setIsPlaying(false);
      commitProject((p) => cutTimelineRanges(p, [range], () => generateUid('clip')));
      const safeT = Math.max(0, Number(range.startTime.toFixed(2)));
      currentTimeRef.current = safeT;
      setCurrentTime(safeT);
      notify(label || 'Trecho cortado do vídeo e áudio');
    },
    [commitProject, notify],
  );

  const handleUpdateSubtitleStyle = useCallback(
    (patch: Partial<SubtitleStyle>) => {
      commitProject((p) => ({
        ...p,
        subtitleStyle: { ...(p.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE), ...patch },
      }));
    },
    [commitProject],
  );

  const handleUpdateAudioMix = useCallback(
    (patch: Partial<AudioMixSettings>) => {
      commitProject((p) => ({
        ...p,
        audioMix: { ...(p.audioMix ?? DEFAULT_AUDIO_MIX), ...patch },
      }));
    },
    [commitProject],
  );

  const handleSelectTransition = (clipId: string) => {
    setSelection({ type: 'clip', id: clipId });
    setActiveTool('transitions');
    setMobileSheetOpen(true);
  };

  const handleEditorDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleImportMediaFiles(e.dataTransfer.files);
    }
  };

  const inspectorProps = {
    activeTool,
    project,
    currentTime,
    selection,
    onSeek: handleSeek,
    onSelect: handleSelectItem,
    onSplitAtPlayhead: handleSplitAtPlayhead,
    onFreezeFrame: handleFreezeFrame,
    onUpdateClip: handleUpdateClip,
    onApplyFiltersToAll: handleApplyFiltersToAll,
    onApplyEffectToAll: handleApplyEffectToAll,
    onApplyTransitionToAll: handleApplyTransitionToAll,
    onReorderClip: handleReorderClip,
    onDuplicateClip: handleDuplicateClip,
    onDeleteClip: handleDeleteClip,
    onCreateLayerTrack: handleCreateLayerTrack,
    onDeleteLayerTrack: handleDeleteLayerTrack,
    onToggleLayerTrackVisibility: handleToggleLayerTrackVisibility,
    onMoveLayerTrack: handleMoveLayerTrack,
    onAddOverlayLayer: handleAddOverlayLayer,
    onImportLayerMediaFile: handleImportLayerMediaFile,
    onUpdateOverlayLayer: handleUpdateOverlayLayer,
    onDeleteOverlayLayer: handleDeleteOverlayLayer,
    onAddText: handleAddText,
    onUpdateText: handleUpdateText,
    onDeleteText: handleDeleteText,
    onAddSticker: handleAddSticker,
    onUpdateSticker: handleUpdateSticker,
    onDeleteSticker: handleDeleteSticker,
    onAddSynthAudio: handleAddSynthAudio,
    onImportAudioFile: handleImportAudioFile,
    onUpdateAudio: handleUpdateAudio,
    onDeleteAudio: handleDeleteAudio,
    onUpdateRatio: (aspectRatio: AspectRatio) => commitProject((p) => ({ ...p, aspectRatio })),
    onUpdateBackground: (backgroundColor: string) =>
      commitProject((p) => ({ ...p, backgroundColor })),
    onImportMediaFiles: handleImportMediaFiles,
    onAddDemoClip: handleAddDemoClip,
    onPreviewFrom: handlePreviewFrom,
    onApplySilenceCuts: handleApplySilenceCuts,
    onSetSubtitles: handleSetSubtitles,
    onUpdateSubtitleTextOnly: handleUpdateSubtitleTextOnly,
    onSplitSubtitle: handleSplitSubtitle,
    onCutVideoRange: handleCutVideoRange,
    onUpdateSubtitleStyle: handleUpdateSubtitleStyle,
    onUpdateAudioMix: handleUpdateAudioMix,
  };

  const pip = selection?.type==='layer' ? project.overlayLayers?.find(l=>l.id===selection.id) : undefined;
  const pipMedia = pip && (mediaMapRef.current.get('layer:'+pip.id) ?? mediaMapRef.current.get(pip.src ?? ''));
  const pipAspect = pipMedia instanceof HTMLVideoElement ? pipMedia.videoWidth/pipMedia.videoHeight :
    pipMedia instanceof HTMLImageElement ? pipMedia.naturalWidth/pipMedia.naturalHeight : 16/9;
  const transferPip = (id:string, trackId:string, live=false) => {
    const newId = generateUid('trk');
    (live ? updateProjectLive : commitProject)(prev=>{
      const created = trackId==='new' ? createLayerTrack(prev.layerTracks,()=>newId) : null;
      return {...prev,layerTracks:created?.tracks ?? prev.layerTracks,
        overlayLayers:prev.overlayLayers?.map(l=>l.id===id?{...l,trackId:created?.track.id ?? trackId}:l)};
    });
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={handleEditorDrop}
      data-focus={focusMode}
      className="studio-workspace relative flex h-dvh flex-col overflow-hidden bg-[#F4F6FA] dark:bg-[#0D1018] text-slate-900 dark:text-[#F4F6FA] transition-colors duration-200"
    >
      {/* Desktop Drag-and-Drop Overlay */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs">
          <div className="rounded-3xl border-2 border-dashed border-[#FF4F38] bg-white dark:bg-[#141925] px-8 py-6 text-center shadow-2xl">
            <ImagePlus className="mx-auto h-8 w-8 text-[#FF4F38]" aria-hidden="true" />
            <p className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white">
              Solte aqui para adicionar ao projeto
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Vídeos, fotos ou músicas</p>
          </div>
        </div>
      )}

      {/* Studio Top Bar — 56px crisp height */}
      <header className="flex h-[56px] shrink-0 items-center justify-between gap-2 border-b border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#131723] px-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onBackToProjects();
            }}
            aria-label="Voltar para Meus Projetos"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <span className="hidden md:inline-flex shrink-0">
            <BrandLogo size="sm" />
          </span>

          <input
            type="text"
            aria-label="Nome do projeto"
            value={project.name}
            onChange={(e) => commitProject((p) => ({ ...p, name: e.target.value }))}
            className="min-w-0 max-w-[140px] sm:max-w-[240px] truncate rounded-xl bg-transparent px-2.5 py-1.5 font-display text-sm font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1C2233] focus:bg-slate-100 dark:focus:bg-[#1C2233]"
          />
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {onOpenAccount && accountLabel && (
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label="Gerenciar conta e plano"
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3248] px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF4F38]/50 whitespace-nowrap cursor-pointer"
            >
              <User className="h-3.5 w-3.5 text-[#FF4F38]" aria-hidden="true" />
              <span>{accountLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowShortcuts((s) => !s)}
            aria-label="Ver atalhos de teclado"
            className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <Keyboard className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Atalhos</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
            title={theme === 'light' ? 'Modo escuro' : 'Modo claro'}
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2436] cursor-pointer"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4 text-indigo-500" />
            ) : (
              <Sun className="h-4 w-4 text-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            aria-label="Desfazer última ação"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2436] disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            aria-label="Refazer ação"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2436] disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setShowExport(true);
            }}
            className="studio-cta ml-1 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exportar</span>
          </button>
        </div>
      </header>

      {/* Main Middle Area: Desktop Split (Sidebar Inspector + Center Preview) | Mobile Stacked */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Inspector Panel */}
        <aside className="hidden lg:flex w-[420px] shrink-0 border-r border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#131723]">
          <div className="studio-scroll flex w-20 shrink-0 flex-col gap-1 overflow-y-auto border-r border-slate-200/80 dark:border-[#22283B] p-1.5">
            {TOOLBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveTool(item.id)}
                  className={`flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10.5px] font-semibold transition-all duration-150 cursor-pointer ${
                    active
                      ? item.activeBg
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B2133] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${item.iconColor}`} />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
          <div className="studio-scroll min-w-0 flex-1 overflow-y-auto">
            <ToolInspector {...inspectorProps} />
          </div>
        </aside>

        {/* Center Preview + Transport + Timeline Column */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <input ref={pipImport} hidden type="file" accept="image/*,video/*"
            onChange={e=>{const file=e.target.files?.[0];if(file) void handleImportLayerMediaFile(file); e.target.value='';}} />
          {pip && !isPlaying && !focusMode ? <PipBar key={pip.id} layer={pip} time={currentTime} ratio={ratio} aspect={pipAspect}
            tracks={project.layerTracks??[]} close={()=>setSelection(null)}
            move={(x,y)=>{handleBeginDragHistory();handleMoveLayerLive(pip.id,x,y);}}
            resize={scale=>{handleBeginDragHistory();handleResizeLayerLive(pip.id,scale);}}
            reorder={dir=>handleMoveLayerTrack(pip.trackId,dir)}
            transfer={id=>transferPip(pip.id,id)} duplicate={()=>handleDuplicateOverlayLayer(pip.id)}
            remove={()=>handleDeleteOverlayLayer(pip.id)} /> :
          <div className="stage-actions flex h-10 shrink-0 items-center justify-between gap-1 border-b border-slate-200 bg-white px-2 dark:border-[#262a37] dark:bg-[#131723]">
            <input hidden ref={quickImport} type="file" accept="video/*,image/*,audio/*" multiple
              onChange={e => {
                if (e.target.files?.length) void handleImportMediaFiles(e.target.files);
                e.target.value = '';
              }} />
            <button type="button" onClick={() => quickImport.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[#c13821] dark:text-[#ff886c] hover:bg-orange-500/10">
              <ImagePlus size={16}/> Adicionar
            </button>
            <button type="button" className="inline-flex h-8 gap-1 items-center font-semibold text-sm px-2" onClick={()=>pipImport.current?.click()} aria-label="Adicionar PiP"><Layers size={16}/> PiP</button>
            <span className="hidden sm:block font-mono text-xs text-slate-500 dark:text-slate-300">{project.aspectRatio}</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-pressed={lightPreview} title="Reduz a resolução durante a reprodução sem alterar o arquivo exportado"
                onClick={()=>setLightPreview(v=>!v)}
                className="h-8 rounded-lg bg-slate-100 px-2 text-xs font-medium dark:bg-white/10">
                {lightPreview ? 'Prévia leve' : 'Prévia HD'}
              </button>
              <button type="button" onClick={()=>setFocusMode(v=>!v)} className="grid size-9 place-items-center rounded-lg hover:bg-slate-500/15"
                aria-label={focusMode?'Voltar à edição':'Ampliar prévia'} title={focusMode?'Voltar à edição':'Ampliar prévia'}>
                {focusMode?<Minimize2 size={17}/>:<Maximize2 size={17}/>}
              </button>
            </div>
          </div>}

          {/* Cinema Video Canvas Preview Stage + Direct Interactive Object Layer */}
          <div
            style={{ containerType: 'size' }}
            onClick={() => setSelection(null)}
            className="stage-surface relative flex min-h-0 flex-1 items-center justify-center bg-gradient-to-b from-[#1A2030] to-[#111520] dark:from-[#0C0F18] dark:to-[#080A10] p-3 sm:p-5"
          >
            <div
              style={fittedFrameStyle}
              className="relative flex max-h-full max-w-full items-center justify-center"
            >
              <canvas
                ref={canvasRef}
                data-testid="preview-canvas"
                data-ratio={project.aspectRatio}
                data-playing={isPlaying ? 'true' : 'false'}
                width={Math.round(previewDims.width * (lightPreview && isPlaying ? 0.5 : 1))}
                height={Math.round(previewDims.height * (lightPreview && isPlaying ? 0.5 : 1))}
                className="h-full w-full bg-black shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)]"
              />

              <StageOverlay
                canvasWidth={previewDims.width}
                canvasHeight={previewDims.height}
                layerAspectRatios={Object.fromEntries(
                  (project.overlayLayers ?? []).map((l) => {
                    const m =
                      mediaMapRef.current.get(`layer:${l.id}`) ??
                      (l.src ? mediaMapRef.current.get(l.src) : undefined);
                    if (m instanceof HTMLImageElement && m.naturalWidth > 0 && m.naturalHeight > 0) {
                      return [l.id, m.naturalWidth / m.naturalHeight];
                    }
                    if (m instanceof HTMLVideoElement && m.videoWidth > 0 && m.videoHeight > 0) {
                      return [l.id, m.videoWidth / m.videoHeight];
                    }
                    return [l.id, 16 / 9];
                  }),
                )}
                texts={project.texts}
                stickers={project.stickers}
                overlayLayers={project.overlayLayers ?? []}
                layerTracks={project.layerTracks ?? []}
                currentTime={currentTime}
                selection={selection}
                onSelect={handleSelectItem}
                onBeginInteraction={handleBeginDragHistory}
                onMoveText={handleMoveTextLive}
                onMoveSticker={handleMoveStickerLive}
                onMoveLayer={handleMoveLayerLive}
                onResizeLayer={handleResizeLayerLive}
                onDeleteText={handleDeleteText}
                onDeleteSticker={handleDeleteSticker}
                onDuplicateText={handleDuplicateText}
                onDuplicateSticker={handleDuplicateSticker}
              />
            </div>

            {feedbackMsg && (
              <div
                role="status"
                className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-xl border border-white/15 bg-slate-900/95 px-3.5 py-1.5 text-xs font-medium text-white shadow-xl whitespace-nowrap"
              >
                {feedbackMsg}
              </div>
            )}
          </div>

          {/* Playback Transport Controls Strip */}
          <div className="studio-controls flex h-[52px] shrink-0 items-center justify-between gap-2 overflow-x-auto studio-scroll border-t border-slate-200/85 dark:border-[#22283B] bg-white dark:bg-[#131723] px-2 xl:px-4">
            <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
              <span data-testid="current-time">{formatTimecode(currentTime)}</span>
              <span className="font-normal text-slate-400 dark:text-slate-500">
                {' '}
                / {formatTimecode(totalDuration)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSeek(Math.max(0, currentTime - 1))}
                aria-label="Voltar 1 segundo"
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <SkipBack className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pausar prévia' : 'Reproduzir prévia'}
                className="studio-cta flex h-10 w-10 items-center justify-center rounded-full text-white cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSeek(Math.min(totalDuration, currentTime + 1))}
                aria-label="Avançar 1 segundo"
                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {selectedKeyframeState.canKeyframe && (
                <button
                  type="button"
                  data-testid="transport-keyframe-btn"
                  onClick={handleToggleKeyframeForSelected}
                  aria-label={
                    selectedKeyframeState.hasAtPlayhead
                      ? 'Remover quadro-chave neste ponto'
                      : 'Adicionar quadro-chave neste ponto'
                  }
                  title="Quadro-chave (K)"
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedKeyframeState.hasAtPlayhead
                      ? 'border-amber-500 bg-amber-500 text-white shadow-xs'
                      : 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:border-amber-500'
                  }`}
                >
                  <Diamond
                    className={`h-3.5 w-3.5 ${selectedKeyframeState.hasAtPlayhead ? 'fill-white' : 'fill-amber-400'}`}
                    aria-hidden="true"
                  />
                  <span className="hidden xl:inline">
                    {selectedKeyframeState.hasAtPlayhead ? 'Remover ponto' : 'Quadro-chave'}
                  </span>
                </button>
              )}

              {selection && (
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  aria-label="Excluir item selecionado"
                  title="Excluir selecionado (Delete)"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-950/50 px-2.5 text-xs font-semibold text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">Excluir</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSplitAtPlayhead}
                aria-label="Dividir clipe na agulha" title="Dividir clipe (S)"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3248] bg-slate-50 dark:bg-[#1A2030] px-2.5 sm:px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-[#FF4F38] cursor-pointer whitespace-nowrap"
              >
                <Scissors className="h-3.5 w-3.5 text-[#FF4F38]" aria-hidden="true" />
                <span className="hidden xl:inline">Dividir</span>
              </button>

              <button
                type="button"
                onClick={handleCaptureSnapshot}
                aria-label="Salvar foto deste quadro em PNG"
                title="Salvar foto do quadro (PNG)"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Camera className="h-4 w-4" />
              </button>

              <button type="button" aria-label="Encaixe magnético" aria-pressed={magnet}
                title="Encaixe magnético nas faixas auxiliares (Alt para ignorar)"
                onClick={() => setMagnet(value => !value)}
                className={`flex min-h-9 min-w-9 items-center justify-center rounded-xl ${magnet ? 'bg-violet-500/15 text-violet-600 dark:text-violet-300' : 'text-slate-500'}`}>
                <Magnet className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomPxPerSec((z) => Math.max(32, z - 16))}
                aria-label="Diminuir zoom da linha do tempo"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Restaurar zoom da linha do tempo"
                aria-label="Restaurar zoom da linha do tempo para 100%"
                onClick={() => setZoomPxPerSec(64)}
                className="block min-w-12 rounded-lg py-2 text-xs font-semibold tabular-nums hover:bg-violet-500/10"
              >
                {Math.round(zoomPxPerSec / 64 * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoomPxPerSec((z) => Math.min(128, z + 16))}
                aria-label="Aumentar zoom da linha do tempo"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1E2436] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>
          </div>

        </main>
      </div>

      <section aria-label="Montagem" className="studio-montage shrink-0">
          {/* Multi-Track Timeline */}
          <TimelineDivider height={timelineHeight} resize={setTimelineHeight} />
          <div style={{ '--track-height': timelineHeight + 'px' } as React.CSSProperties}
            className="h-[clamp(140px,28dvh,224px)] sm:h-[var(--track-height)] sm:max-h-[max(208px,48dvh)] shrink-0">
            <Timeline
              onTransferLayer={(id,track)=>transferPip(id,track,true)}
              magnet={magnet}
              project={project}
              currentTime={currentTime}
              zoomPxPerSec={zoomPxPerSec}
              selection={selection}
              onSeek={handleSeek}
              onSelect={handleSelectItem}
              onSelectTransition={handleSelectTransition}
              onCreateLayerTrack={handleCreateLayerTrack}
              onDeleteLayerTrack={handleDeleteLayerTrack}
              onToggleLayerTrackVisibility={handleToggleLayerTrackVisibility}
              onBeginDragHistory={handleBeginDragHistory}
              onUpdateOverlayLayerTimingLive={handleUpdateOverlayLayerTimingLive}
              onUpdateClipTimingLive={handleUpdateClipTimingLive}
              onUpdateTextTimingLive={handleUpdateTextTimingLive}
              onUpdateStickerTimingLive={handleUpdateStickerTimingLive}
              onUpdateAudioTimingLive={handleUpdateAudioTimingLive}
            />
          </div>
      </section>

      {/* Mobile Bottom Ergonomic Thumb-Zone Toolbar */}
      <nav
        aria-label="Ferramentas de edição"
        className="lg:hidden flex shrink-0 items-center overflow-x-auto border-t border-slate-200 dark:border-[#22283B] bg-white/95 dark:bg-[#131723]/95 backdrop-blur-md px-1.5 pt-1 pb-safe studio-scroll"
      >
        {TOOLBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = mobileSheetOpen && activeTool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectTool(item.id)}
              className={`flex min-h-[52px] min-w-[64px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-[#FFF1EE] dark:bg-[#FF4F38]/15 text-[#FF4F38]'
                  : 'text-slate-600 dark:text-slate-300 active:bg-slate-100 dark:active:bg-[#1C2233]'
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? 'text-[#FF4F38]' : item.iconColor}`} />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Up Bottom Sheet Inspector */}
      {mobileSheetOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Painel da ferramenta selecionada"
          className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex max-h-[58dvh] flex-col rounded-t-3xl border-t border-slate-200 dark:border-[#2A3248] bg-white dark:bg-[#141925] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-[#22283B] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-8 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
              <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                {TOOLBAR_ITEMS.find((i) => i.id === activeTool)?.label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              aria-label="Fechar painel da ferramenta"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1F2638] hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="studio-scroll flex-1 overflow-y-auto pb-safe">
            <ToolInspector {...inspectorProps} />
          </div>
        </div>
      )}

      {/* Desktop Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-[#272F45] bg-white dark:bg-[#141925] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2
                id="shortcuts-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Atalhos de teclado (PC / Mac)
              </h2>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                aria-label="Fechar atalhos"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1F2638] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              {[
                ['Espaço', 'Reproduzir ou pausar'],
                ['K', 'Marcar ou remover quadro-chave'],
                ['S', 'Dividir clipe na agulha'],
                ['Delete / Backspace', 'Excluir objeto selecionado'],
                ['D', 'Duplicar item selecionado'],
                ['+ / − / 0', 'Ampliar, reduzir ou restaurar zoom'],
                ['Alt + arrastar', 'Ignorar encaixe magnético'],
                ['← / →', 'Voltar ou avançar 0.5s'],
                ['Ctrl / Cmd + Z', 'Desfazer'],
                ['Ctrl / Cmd + Shift + Z', 'Refazer'],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4 border-b border-slate-100 dark:border-[#22283B] pb-2 last:border-0"
                >
                  <dt className="font-mono font-semibold text-[#FF4F38]">{key}</dt>
                  <dd className="text-slate-700 dark:text-slate-300">{desc}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {showExport && (
        <ExportModal
          project={project}
          mediaMap={mediaMapRef.current}
          onClose={() => setShowExport(false)}
        />
      )}
    </div>
  );
};
