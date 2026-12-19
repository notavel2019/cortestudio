import { recordFrames, recordingName } from '../editor/recording';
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
      return { mimeType: mime, ext: 'mp4', label: mime.includes('avc1') ? 'MP4 (H.264)' : 'MP4' };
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

  const session = useRef<AbortController | null>(null);
  const [output, setOutput] = useState<{ type: string; size: number; slow: boolean } | null>(null);

  const preferred = useMemo(() => detectBestRecorderFormat(), []);
  const [realTime, setRealTime] = useState(false);
  const [useWebm, setUseWebm] = useState(false);
  const webm = { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8)' };
  const canChoose = preferred.ext === 'mp4' && typeof MediaRecorder !== 'undefined' &&
    MediaRecorder.isTypeSupported(webm.mimeType);
  const formatInfo = useWebm ? webm : preferred;
  const totalDuration = Math.max(0.5, getProjectDuration(project));
  const available = typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined' &&
    typeof OfflineAudioContext !== 'undefined' && totalDuration <= 120;
  const precise = available && !realTime;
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
      session.current?.abort();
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

    if (!precise && typeof MediaRecorder === 'undefined') {
      setErrorMsg('Seu navegador não suporta gravação direta de vídeo.');
      setStatus('error');
      return;
    }

    if (session.current) return;
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    const tracks: MediaStreamTrack[] = [];
    const audioCtrl = new StudioAudioController();
    setOutput(null);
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

      const exportFrameCache: VideoFrameCache = new Map();
      const renderProject: VideoProject = { ...project, aspectRatio: exportRatio };

      const hidden = new Set((project.layerTracks ?? []).filter(t => !t.visible).map(t => t.id));
      const required = new Set(project.clips.map(c => c.src));
      for (const layer of project.overlayLayers ?? []) {
        if (!hidden.has(layer.trackId) && layer.src && (layer.kind === 'video' || layer.kind === 'image')) {
          required.add(layer.kind === 'video' ? 'layer:' + layer.id : layer.src);
        }
      }
      const deadline = performance.now() + 10000;
      for (const key of required) {
        const media = mediaMap.get(key);
        if (!media) throw new Error('Uma mídia está ausente. Reimporte o arquivo antes de exportar.');
        while (media instanceof HTMLVideoElement ? media.readyState < 2 : !media.complete || !media.naturalWidth) {
          signal.throwIfAborted();
          if (performance.now() > deadline || (media instanceof HTMLVideoElement ? media.error : media.complete)) {
            throw new Error('Não foi possível carregar uma mídia. Confira os arquivos do projeto.');
          }
          await new Promise(resolve => setTimeout(resolve, 40));
        }
      }
      let blob: Blob;
      let draws = 0;
      if (precise) {
        const { exportFrames } = await import('../editor/frameExport');
        blob = await exportFrames(renderProject, mediaMap, exportCanvas, fps, totalDuration,
          formatInfo.ext === 'webm', hasAnyAudio, signal, setProgress);
      } else {
        const canvasStream = exportCanvas.captureStream(fps);
        tracks.push(...canvasStream.getVideoTracks());

        const audioCtx = hasAnyAudio ? audioCtrl.ensureContext(false) : null;
        if (hasAnyAudio && !audioCtx) throw new Error('Áudio indisponível neste navegador.');
        if (audioCtx) {
          // Keep the audio clock at zero while decoding files and seeking the first frame.
          await audioCtx.suspend();
          signal.throwIfAborted();
          const dest = audioCtx.createMediaStreamDestination();
          await audioCtrl.playFrom(project.audios, 0, dest, {
            audioMix: project.audioMix ?? DEFAULT_AUDIO_MIX,
            subtitles: project.subtitles,
            videoClips: project.clips,
            overlayLayers: project.overlayLayers,
            layerTracks: project.layerTracks,
            includeVideoVoice: true,
            prepareSuspended: true,
          });
          tracks.push(...dest.stream.getAudioTracks());
        }

        signal.throwIfAborted();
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
        syncProjectVideos(renderProject, mediaMap, 0, false, { forceMuted: true });
        while ([...required].some(key => {
          const media = mediaMap.get(key);
          return media instanceof HTMLVideoElement && media.seeking;
        })) {
          signal.throwIfAborted();
          if (performance.now() > deadline) throw new Error('Demora ao preparar o primeiro quadro. Tente novamente.');
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        signal.throwIfAborted();

        const draw = (time: number) => {
          draws++;
          syncProjectVideos(renderProject, mediaMap, time, true, { forceMuted: true });
          renderProjectFrame(ctx, renderProject, mediaMap, time, dims.width, dims.height, exportFrameCache);
          setProgress(Math.min(99, Math.round((time / totalDuration) * 100)));
        };
        draw(0);
        blob = await recordFrames(recorder, totalDuration, fps, signal, draw,
          () => audioCtx?.resume() ?? Promise.resolve());
      }
      if (signal.aborted) return;
      setOutput({ type: blob.type, size: blob.size, slow: !precise && draws < totalDuration * fps * 0.85 });
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      setProgress(100);
      setStatus('done');
    } catch (err) {
      if (signal.aborted) return;
      if (precise) setRealTime(true);
      const message = err instanceof Error ? err.message : 'Não foi possível exportar o vídeo.';
      setErrorMsg(precise ? message + ' Selecionamos o modo em tempo real para tentar novamente.' : message);
      setStatus('error');
    } finally {
      session.current = null;
      if (!signal.aborted) pauseAllVideos(mediaMap);
      tracks.forEach(track => track.stop());
      audioCtrl.dispose();
    }
  };

  const handleCancel = () => {
    session.current?.abort();
    pauseAllVideos(mediaMap);
    onClose();
  };

  const safeFilename = recordingName(project.name, dims.width, dims.height, output?.type ?? formatInfo.mimeType);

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
              Exportar vídeo
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {exportRatio} · {dims.width}×{dims.height} · {fps} fps · {precise ? formatInfo.ext.toUpperCase() : formatInfo.label} ·{' '}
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
                  Quadros por segundo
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

            {available && (
              <label className="flex items-center justify-between text-sm font-medium gap-2 dark:text-white">
                Renderização
                <select aria-label="Renderização" className="rounded-lg border border-slate-300 p-2 dark:bg-slate-900"
                  value={realTime ? 'live' : 'frames'} onChange={e=>setRealTime(e.target.value==='live')}>
                  <option value="frames">Quadro a quadro</option>
                  <option value="live">Tempo real</option>
                </select>
              </label>
            )}
            {canChoose && (
              <label className="flex items-center justify-between gap-2 text-sm font-medium dark:text-white">
                Formato
                <select aria-label="Formato de saída" value={useWebm ? 'webm' : 'mp4'}
                  onChange={e => setUseWebm(e.target.value === 'webm')}
                  className="rounded-lg border border-slate-300 p-2 dark:bg-slate-900">
                  <option value="mp4">{preferred.label}</option>
                  <option value="webm">{webm.label}</option>
                </select>
              </label>
            )}
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {precise ? 'Cada quadro é processado individualmente. A exportação pode demorar mais que o vídeo.' :
                'Gravação em tempo real. A taxa de quadros depende do dispositivo.'}
            </p>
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
                {progress === 0 ? 'Preparando mídias…' : 'Gravando vídeo…'}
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
              {precise ? 'Processando quadro a quadro. Deixe esta tela aberta até concluir.' : 'Mantenha esta aba visível. Trocar de aba interrompe a gravação.'}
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
                  {safeFilename} · {((output?.size ?? 0) / 1048576).toFixed(2)} MiB
                </p>
              </div>
            </div>

            {output?.slow && (
              <p role="status" className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">
                O navegador desenhou menos quadros que o solicitado. Confira a prévia e, se necessário, tente 720p a 24 fps.
              </p>
            )}
            {output && <p className="text-xs text-slate-600 dark:text-slate-300">
              {output.type.replace('video/', '').replace(';codecs=', ' · ').replace(',', ' + ').toUpperCase()}
            </p>}
            {downloadUrl && (
              <video aria-label="Prévia do arquivo exportado" controls playsInline preload="metadata"
                src={downloadUrl} className="w-full max-h-[36vh] rounded-xl bg-black" />
            )}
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
