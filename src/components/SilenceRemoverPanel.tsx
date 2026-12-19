import React, { useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  BookmarkCheck,
  Loader2,
  Play,
  Scissors,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { extractProjectSpeechAudio } from '../editor/audioAnalysis';
import {
  detectSilenceIntervals,
  SilenceSegment,
  TimeRange,
} from '../editor/speechCutEngine';
import { generateUid } from '../editor/storage';
import { formatTimecode, getProjectDuration } from '../editor/timelineEngine';
import { VideoProject } from '../editor/types';

interface SilenceRemoverPanelProps {
  project: VideoProject;
  onSeek: (time: number) => void;
  onPreviewFrom: (time: number) => void;
  onApplySilenceCuts: (ranges: TimeRange[]) => void;
}

export const SilenceRemoverPanel: React.FC<SilenceRemoverPanelProps> = ({
  project,
  onSeek,
  onPreviewFrom,
  onApplySilenceCuts,
}) => {
  const [minDurationSec, setMinDurationSec] = useState(0.45);
  const [thresholdDb, setThresholdDb] = useState(-34);
  const [paddingSec, setPaddingSec] = useState(0.08);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisNote, setAnalysisNote] = useState<string | null>(null);
  const [rmsData, setRmsData] = useState<{
    samples: number[];
    windowSec: number;
    totalDuration: number;
    hasRealAudio: boolean;
  } | null>(null);
  const [preservedIds, setPreservedIds] = useState<Record<string, boolean>>({});

  // Reset cached envelope if clips length or total duration changed after a cut
  const clipsSignature = useMemo(
    () =>
      project.clips
        .map((c) => `${c.id}:${c.trimStart.toFixed(2)}-${c.trimEnd.toFixed(2)}:${c.speed}`)
        .join('|'),
    [project.clips],
  );

  useEffect(() => {
    setRmsData(null);
    setPreservedIds({});
    setAnalysisNote(null);
  }, [clipsSignature]);

  const detectedSegments = useMemo<SilenceSegment[]>(() => {
    if (!rmsData) return [];
    let idx = 0;
    return detectSilenceIntervals(
      rmsData.samples,
      rmsData.windowSec,
      {
        minDurationSec,
        thresholdDb,
        paddingSec,
        totalDuration: rmsData.totalDuration,
      },
      () => `pause-${++idx}`,
    ).map((seg) => ({
      ...seg,
      preserve: Boolean(preservedIds[`${seg.startTime}-${seg.endTime}`]),
    }));
  }, [rmsData, minDurationSec, thresholdDb, paddingSec, preservedIds]);

  const activeCuts = useMemo(
    () => detectedSegments.filter((s) => !s.preserve),
    [detectedSegments],
  );
  const totalSavedSec = useMemo(
    () => Number(activeCuts.reduce((acc, s) => acc + s.duration, 0).toFixed(2)),
    [activeCuts],
  );

  const handleAnalyze = async () => {
    if (project.clips.length === 0) {
      setAnalysisNote('Adicione ao menos um vídeo na linha do tempo para analisar silêncios.');
      return;
    }
    setAnalyzing(true);
    setAnalysisNote(null);
    try {
      const result = await extractProjectSpeechAudio(project, {
        includeWavBase64: false,
        windowSec: 0.05,
      });
      if (!result.hasRealAudio) {
        setRmsData(null);
        setAnalysisNote(
          'Os clipes atuais não têm faixa de voz audível (fotos ou vídeo mudo). Envie um vídeo gravado com fala ou clique em "Simular pausas no demo" para testar o fluxo.',
        );
      } else {
        setRmsData({
          samples: result.rmsSamples,
          windowSec: result.windowSec,
          totalDuration: result.totalDuration,
          hasRealAudio: true,
        });
        setPreservedIds({});
      }
    } catch {
      setAnalysisNote('Não foi possível ler o áudio do vídeo neste navegador.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSimulateDemo = () => {
    const dur = Math.max(4, getProjectDuration(project));
    const windowSec = 0.05;
    const count = Math.ceil(dur / windowSec);
    const synthetic = new Array<number>(count).fill(0.32);
    // Insert two realistic pauses around 22% and 62% of the timeline
    const pause1Start = Math.floor(count * 0.22);
    const pause1End = Math.min(count - 4, pause1Start + Math.floor(1.1 / windowSec));
    const pause2Start = Math.floor(count * 0.62);
    const pause2End = Math.min(count - 4, pause2Start + Math.floor(0.95 / windowSec));
    for (let i = pause1Start; i < pause1End; i++) synthetic[i] = 0.002;
    for (let i = pause2Start; i < pause2End; i++) synthetic[i] = 0.002;

    setRmsData({
      samples: synthetic,
      windowSec,
      totalDuration: dur,
      hasRealAudio: false,
    });
    setPreservedIds({});
    setAnalysisNote('Prévia de pausas carregada para demonstração.');
  };

  const togglePreserve = (seg: SilenceSegment) => {
    const key = `${seg.startTime}-${seg.endTime}`;
    setPreservedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApply = () => {
    if (activeCuts.length === 0) return;
    onApplySilenceCuts(
      activeCuts.map((s) => ({ startTime: s.startTime, endTime: s.endTime })),
    );
  };

  // Downsample RMS to 48 mini bars normalized to peak amplitude for crisp visual contrast
  const previewBars = useMemo(() => {
    if (!rmsData || rmsData.samples.length === 0) return [];
    const barCount = 48;
    const step = rmsData.samples.length / barCount;
    const thresholdLin = Math.pow(10, thresholdDb / 20);
    const peaks: number[] = [];
    let maxPeak = 0.05;
    for (let b = 0; b < barCount; b++) {
      const start = Math.floor(b * step);
      const end = Math.max(start + 1, Math.floor((b + 1) * step));
      let peak = 0;
      for (let i = start; i < end && i < rmsData.samples.length; i++) {
        if (rmsData.samples[i] > peak) peak = rmsData.samples[i];
      }
      if (peak > maxPeak) maxPeak = peak;
      peaks.push(peak);
    }
    return peaks.map((peak) => ({
      heightPct:
        peak <= thresholdLin
          ? 12
          : Math.max(26, Math.min(100, Math.round((peak / maxPeak) * 100))),
      silent: peak <= thresholdLin,
    }));
  }, [rmsData, thresholdDb]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#FF4F38]/25 bg-gradient-to-br from-[#FFF4F1] to-white dark:from-[#FF4F38]/12 dark:to-[#141925] p-3.5">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF4F38] text-white shadow-sm">
            <AudioLines className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Remover silêncios
            </h3>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              Detecta pausas automaticamente e corta imagem e áudio juntos, fechando os espaços.
              Você pode preservar pausas de efeito antes de aplicar.
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing}
            className="studio-cta flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <AudioLines className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{analyzing ? 'Analisando áudio...' : 'Analisar pausas do vídeo'}</span>
          </button>

          {!rmsData && (
            <button
              type="button"
              onClick={handleSimulateDemo}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2B3349] bg-white dark:bg-[#192030] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF4F38]/50 cursor-pointer"
              title="Testar detecção de pausas neste projeto"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#FF4F38]" aria-hidden="true" />
              <span>Demo</span>
            </button>
          )}
        </div>
      </div>

      {/* Adjustable detection controls */}
      <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-[#252D40] bg-slate-50/70 dark:bg-[#10141F] p-3.5">
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="silence-min-dur" className="font-semibold text-slate-700 dark:text-slate-200">
              Duração mínima da pausa
            </label>
            <span className="font-mono font-bold text-[#FF4F38] tabular-nums">
              {minDurationSec.toFixed(2)}s
            </span>
          </div>
          <input
            id="silence-min-dur"
            type="range"
            min={0.25}
            max={2}
            step={0.05}
            value={minDurationSec}
            onChange={(e) => setMinDurationSec(Number(e.target.value))}
            className="mt-1.5 w-full accent-[#FF4F38] cursor-pointer"
          />
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
            Valores menores deixam o ritmo mais ágil para Reels; maiores preservam respiros.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="silence-threshold" className="font-semibold text-slate-700 dark:text-slate-200">
              Sensibilidade (limite de volume)
            </label>
            <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {thresholdDb} dB
            </span>
          </div>
          <input
            id="silence-threshold"
            type="range"
            min={-48}
            max={-18}
            step={1}
            value={thresholdDb}
            onChange={(e) => setThresholdDb(Number(e.target.value))}
            className="mt-1.5 w-full accent-[#FF4F38] cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="silence-padding" className="font-semibold text-slate-700 dark:text-slate-200">
              Margem de respiro antes/depois da fala
            </label>
            <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {paddingSec.toFixed(2)}s
            </span>
          </div>
          <input
            id="silence-padding"
            type="range"
            min={0.04}
            max={0.2}
            step={0.02}
            value={paddingSec}
            onChange={(e) => setPaddingSec(Number(e.target.value))}
            className="mt-1.5 w-full accent-[#FF4F38] cursor-pointer"
          />
        </div>
      </div>

      {analysisNote && (
        <p className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
          {analysisNote}
        </p>
      )}

      {/* Waveform overview */}
      {previewBars.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-[#252D40] bg-white dark:bg-[#141925] p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Mapa de voz e pausas
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Vermelho = pausa detectada
            </span>
          </div>
          <div className="flex h-12 items-end gap-[2px] rounded-xl bg-slate-100 dark:bg-[#0D111A] p-1.5">
            {previewBars.map((bar, idx) => (
              <div
                key={`${generateUid('b')}-${idx}`}
                style={{ height: `${bar.heightPct}%` }}
                className={`flex-1 rounded-sm ${
                  bar.silent
                    ? 'bg-red-400/75 dark:bg-red-500/70'
                    : 'bg-emerald-500/80 dark:bg-emerald-400/80'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Detected pauses list */}
      {rmsData && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Pausas encontradas ({detectedSegments.length})
            </span>
            {activeCuts.length > 0 && (
              <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                -{totalSavedSec.toFixed(1)}s no vídeo
              </span>
            )}
          </div>

          {detectedSegments.length === 0 ? (
            <p className="rounded-xl border border-slate-200 dark:border-[#252D40] p-3 text-xs text-slate-500 dark:text-slate-400">
              Nenhuma pausa acima de {minDurationSec.toFixed(2)}s encontrada. Experimente diminuir
              a duração mínima ou subir a sensibilidade (dB).
            </p>
          ) : (
            <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
              {detectedSegments.map((seg, idx) => (
                <div
                  key={seg.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                    seg.preserve
                      ? 'border-sky-200 dark:border-sky-500/30 bg-sky-50/60 dark:bg-sky-500/10'
                      : 'border-slate-200 dark:border-[#252D40] bg-white dark:bg-[#141925]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSeek(seg.startTime)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <span>Pausa #{idx + 1}</span>
                      <span className="font-mono text-[11px] font-semibold text-[#FF4F38]">
                        {seg.duration.toFixed(2)}s
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatTimecode(seg.startTime)} → {formatTimecode(seg.endTime)}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreviewFrom(Math.max(0, seg.startTime - 0.5))}
                      aria-label={`Ouvir prévia da pausa ${idx + 1}`}
                      title="Ouvir 0,5s antes da pausa"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#1A2030] text-slate-700 dark:text-slate-200 hover:border-[#FF4F38] hover:text-[#FF4F38] cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePreserve(seg)}
                      className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                        seg.preserve
                          ? 'border-sky-400 bg-sky-500 text-white'
                          : 'border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#1A2030] text-slate-600 dark:text-slate-300 hover:border-sky-400'
                      }`}
                      title="Manter esta pausa como pausa de efeito"
                    >
                      {seg.preserve ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Preservada</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Preservar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeCuts.length > 0 && (
            <button
              type="button"
              data-testid="apply-silence-cuts-btn"
              onClick={handleApply}
              className="studio-cta flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white cursor-pointer"
            >
              <Scissors className="h-4 w-4" aria-hidden="true" />
              <span>
                Cortar {activeCuts.length} {activeCuts.length === 1 ? 'silêncio' : 'silêncios'} (-
                {totalSavedSec.toFixed(1)}s)
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
