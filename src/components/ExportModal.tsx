import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, Film, Sparkles, X } from 'lucide-react';
import { StudioAudioController } from '../editor/audioEngine';
import { LoadedMediaMap, renderProjectFrame, VideoFrameCache } from '../editor/canvasRenderer';
import { DEFAULT_AUDIO_MIX } from '../editor/speechCutEngine';
import {
  formatTimecode,
  getCanvasDimensions,
  getProjectDuration,
} from '../editor/timelineEngine';
import { pauseAllVideos, syncProjectVideos } from '../editor/videoSync';
import { AspectRatio, VideoProject } from '../editor/types';

interface ExportModalProps {
  project: VideoProject;
  mediaMap: LoadedMediaMap;
  onClose: () => void;
}

interface ExportPreset {
  id: string;
  label: string;
  sublabel: string;
  aspectRatio: AspectRatio;
  resolution: '720p' | '1080p';
  fps: 24 | 30 | 60;
  featured?: boolean;
}

const EXPORT_PRESETS: ExportPreset[] = [
  {
    id: 'reels-1080-30',
    label: 'Reels 1080 × 1920',
    sublabel: '9:16 · 30 fps · 1 clique',
    aspectRatio: '9:16',
    resolution: '1080p',
    fps: 30,
    featured: true,
  },
  {
    id: 'reels-1080-60',
    label: 'Reels Fluido 60 fps',
    sublabel: '9:16 · 1080×1920',
    aspectRatio: '9:16',
    resolution: '1080p',
    fps: 60,
  },
  {
    id: 'youtube-1080',
    label: 'YouTube 1920 × 1080',
    sublabel: '16:9 · 30 fps',
    aspectRatio: '16:9',
    resolution: '1080p',
    fps: 30,
  },
  {
    id: 'insta-4-5',
    label: 'Instagram 1080 × 1350',
    sublabel: '4:5 · 30 fps',
    aspectRatio: '4:5',
    resolution: '1080p',
    fps: 30,
  },
  {
    id: 'feed-1-1',
    label: 'Feed 1080 × 1080',
    sublabel: '1:1 · 30 fps',
    aspectRatio: '1:1',
    resolution: '1080p',
    fps: 30,
  },
];

function detectBestRecorderFormat(): { mimeType: string; ext: 'mp4' | 'webm'; label: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'mp4', label: 'MP4' };
  }
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
    'video/mp4',
  ];
  for (const mime of mp4Candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, ext: 'mp4', label: 'MP4 (H.264)' };
    }
  }
  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of webmCandidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, ext: 'webm', label: 'WebM (compatível)' };
    }
  }
  return { mimeType: '', ext: 'webm', label: 'WebM' };
}

export const ExportModal: React.FC<ExportModalProps> = ({ project, mediaMap, onClose }) => {
  const [exportRatio, setExportRatio] = useState<AspectRatio>(project.aspectRatio);
  const [resolution, setResolution] = useState<'720p' | '1080p'>('1080p');
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [activePresetId, setActivePresetId] = useState<string | null>(
    project.aspectRatio === '9:16' ? 'reels-1080-30' : null,
  );
  const [status, setStatus] = useState<'idle' | 'rendering' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cancelledRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtrlRef = useRef<StudioAudioController | null>(null);

  const formatInfo = useMemo(() => detectBestRecorderFormat(), []);
  const totalDuration = Math.max(0.5, getProjectDuration(project));
  const dims = getCanvasDimensions(exportRatio, resolution);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && status !== 'rendering') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, onClose]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      audioCtrlRef.current?.dispose();
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
      }
    };
  }, [downloadUrl]);

  const applyPreset = (preset: ExportPreset) => {
    setActivePresetId(preset.id);
    setExportRatio(preset.aspectRatio);
    setResolution(preset.resolution);
    setFps(preset.fps);
  };

  const startExport = async () => {
    if (project.clips.length === 0) {
      setErrorMsg('Adicione ao menos um vídeo ou foto antes de exportar.');
      setStatus('error');
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Seu navegador não suporta gravação direta de vídeo.');
      setStatus('error');
      return;
    }

    cancelledRef.current = false;
    setErrorMsg(null);
    setStatus('rendering');
    setProgress(0);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }

    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = dims.width;
      exportCanvas.height = dims.height;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Falha ao inicializar tela de exportação.');

      const canvasStream = exportCanvas.captureStream(fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      // Route cleaned video voice + ducked background music tracks into MediaRecorder
      const audioCtrl = new StudioAudioController();
      audioCtrlRef.current = audioCtrl;
      const audioCtx = audioCtrl.ensureContext();
      const hiddenTrackIds = new Set(
        (project.layerTracks ?? []).filter((t) => !t.visible).map((t) => t.id),
      );
      const hasAnyAudio =
        project.audios.some((a) => !a.muted && a.volume > 0) ||
        project.clips.some((c) => c.kind === 'video' && !c.muted && c.volume > 0) ||
        (project.overlayLayers ?? []).some(
          (l) =>
            l.kind === 'video' &&
            Boolean(l.src) &&
            !hiddenTrackIds.has(l.trackId) &&
            !l.muted &&
            (l.volume ?? 100) > 0,
        );

      if (audioCtx && hasAnyAudio) {
        const dest = audioCtx.createMediaStreamDestination();
        await audioCtrl.playFrom(project.audios, 0, dest, {
          audioMix: project.audioMix ?? DEFAULT_AUDIO_MIX,
          subtitles: project.subtitles,
          videoClips: project.clips,
          overlayLayers: project.overlayLayers,
          layerTracks: project.layerTracks,
          includeVideoVoice: true,
        });
        tracks.push(...dest.stream.getAudioTracks());
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = formatInfo.mimeType;
      const recorder = new MediaRecorder(
        combinedStream,
        mimeType
          ? {
              mimeType,
              videoBitsPerSecond: resolution === '1080p' ? 6_500_000 : 3_200_000,
            }
          : undefined,
      );
      recorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType || `video/${formatInfo.ext}` }));
        };
      });

      const exportFrameCache: VideoFrameCache = new Map();
      const renderProject: VideoProject = { ...project, aspectRatio: exportRatio };

      // Pre-seek first video clip to trimStart so frame 0 renders without flicker
      const firstClip = renderProject.clips[0];
      if (firstClip && firstClip.kind === 'video') {
        const firstVid = mediaMap.get(firstClip.src);
        if (firstVid instanceof HTMLVideoElement) {
          const initialT = firstClip.freezeFrameTime ?? firstClip.trimStart;
          if (Math.abs(firstVid.currentTime - initialT) > 0.04) {
            await new Promise<void>((resolve) => {
              const finish = () => {
                firstVid.removeEventListener('seeked', finish);
                resolve();
              };
              const timer = window.setTimeout(finish, 400);
              firstVid.addEventListener(
                'seeked',
                () => {
                  window.clearTimeout(timer);
                  finish();
                },
                { once: true },
              );
              try {
                firstVid.currentTime = initialT;
              } catch {
                window.clearTimeout(timer);
                finish();
              }
            });
          }
        }
      }

      syncProjectVideos(renderProject, mediaMap, 0, true, { forceMuted: true });
      renderProjectFrame(ctx, renderProject, mediaMap, 0, dims.width, dims.height, exportFrameCache);

      recorder.start(200);
      const startedAt = performance.now();

      await new Promise<void>((resolve) => {
        const tick = () => {
          if (cancelledRef.current) {
            resolve();
            return;
          }
          const elapsed = (performance.now() - startedAt) / 1000;
          const t = Math.min(totalDuration, elapsed);

          syncProjectVideos(renderProject, mediaMap, t, true, { forceMuted: true });
          renderProjectFrame(ctx, renderProject, mediaMap, t, dims.width, dims.height, exportFrameCache);
          setProgress(Math.min(99, Math.round((t / totalDuration) * 100)));

          if (elapsed >= totalDuration) {
            resolve();
          } else {
            requestAnimationFrame(tick);
          }
        };
        requestAnimationFrame(tick);
      });

      pauseAllVideos(mediaMap);
      audioCtrl.stopAll();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const blob = await donePromise;
      if (cancelledRef.current) return;

      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      setProgress(100);
      setStatus('done');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível exportar o vídeo.');
      setStatus('error');
    }
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    pauseAllVideos(mediaMap);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    audioCtrlRef.current?.stopAll();
    onClose();
  };

  const safeFilename = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'video'}-${dims.width}x${dims.height}-${fps}fps.${formatInfo.ext}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      onClick={status === 'rendering' ? undefined : onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-[#272F45] bg-white dark:bg-[#141925] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="export-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              Exportar vídeo com presets
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {exportRatio} · {dims.width}×{dims.height} · {fps} fps · {formatInfo.label} ·{' '}
              {formatTimecode(totalDuration)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Fechar janela de exportação"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1F2638] hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {status === 'idle' || status === 'error' ? (
          <div className="mt-5 space-y-5">
            {/* One-click Presets (Priority 11 — Reels 1080x1920 featured first!) */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Presets em 1 clique
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {EXPORT_PRESETS.map((preset) => {
                  const isActive = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        preset.featured ? 'sm:col-span-2' : ''
                      } ${
                        isActive
                          ? 'border-[#FF4F38] bg-[#FFF3F0] dark:bg-[#FF4F38]/15 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-[#262E42] bg-slate-50 dark:bg-[#0F131D] text-slate-700 dark:text-slate-200 hover:border-[#FF4F38]/50'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          {preset.featured && (
                            <Sparkles className="h-3.5 w-3.5 text-[#FF4F38]" aria-hidden="true" />
                          )}
                          <span>{preset.label}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {preset.sublabel}
                        </div>
                      </div>
                      {preset.featured && (
                        <span className="rounded-lg bg-[#FF4F38] px-2 py-0.5 text-[10px] font-bold text-white">
                          Recomendado
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Resolução
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['720p', '1080p'] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => {
                        setActivePresetId(null);
                        setResolution(res);
                      }}
                      className={`min-h-[40px] rounded-xl border font-mono text-xs font-bold transition-colors cursor-pointer ${
                        resolution === res
                          ? 'border-[#FF4F38] bg-[#FFF3F0] dark:bg-[#FF4F38]/15 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-[#262E42] bg-slate-50 dark:bg-[#0F131D] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Taxa de quadros
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([24, 30, 60] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => {
                        setActivePresetId(null);
                        setFps(rate);
                      }}
                      className={`min-h-[40px] rounded-xl border font-mono text-xs font-semibold transition-colors cursor-pointer ${
                        fps === rate
                          ? 'border-[#FF4F38] bg-[#FFF3F0] dark:bg-[#FF4F38]/15 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-[#262E42] bg-slate-50 dark:bg-[#0F131D] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {rate}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-200"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              onClick={startExport}
              className="studio-cta flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-white cursor-pointer"
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              <span>
                Exportar {dims.width}×{dims.height} ({formatInfo.ext.toUpperCase()})
              </span>
            </button>
          </div>
        ) : status === 'rendering' ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Renderizando {dims.width}×{dims.height} com áudio e legendas...
              </span>
              <span className="font-mono font-bold text-[#FF4F38] tabular-nums">{progress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#242B3D]">
              <div
                style={{ width: `${progress}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#FF5A36] to-[#FF3B5C] transition-[width] duration-150"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mantenha esta tela aberta até concluir. Inclui limpeza de voz, auto-ducking da trilha
              e legendas sincronizadas.
            </p>
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#1A2030] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232B40] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/10 p-4">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-emerald-950 dark:text-white">
                  Vídeo pronto para salvar
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-200/80">
                  Arquivo {safeFilename} gerado com sucesso.
                </p>
              </div>
            </div>

            {downloadUrl && (
              <a
                href={downloadUrl}
                download={safeFilename}
                className="studio-cta flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-white"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Baixar vídeo agora</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#1A2030] text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232B40] cursor-pointer"
            >
              Voltar ao editor
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
