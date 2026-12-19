import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  MessageSquareText,
  Play,
  Plus,
  Scissors,
  Sparkles,
  SplitSquareHorizontal,
  Wand2,
} from 'lucide-react';
import { extractProjectSpeechAudio } from '../editor/audioAnalysis';
import {
  DEFAULT_SUBTITLE_STYLE,
  detectFillerWordCandidates,
  FillerCandidate,
  removeFillerFromSubtitleText,
  SUBTITLE_PRESETS,
  TimeRange,
} from '../editor/speechCutEngine';
import { generateUid } from '../editor/storage';
import { formatTimecode, getProjectDuration } from '../editor/timelineEngine';
import { SubtitleCue, SubtitlePresetId, SubtitleStyle, VideoProject } from '../editor/types';

interface TranscriptCaptionsPanelProps {
  project: VideoProject;
  currentTime: number;
  onSeek: (time: number) => void;
  onPreviewFrom: (time: number) => void;
  onSetSubtitles: (subtitles: SubtitleCue[]) => void;
  onUpdateSubtitleTextOnly: (cueId: string, newText: string) => void;
  onSplitSubtitle: (cueId: string) => void;
  onCutVideoRange: (range: TimeRange, label?: string) => void;
  onUpdateSubtitleStyle: (patch: Partial<SubtitleStyle>) => void;
}

const STYLE_COLORS = ['#FFFFFF', '#FEF08A', '#FF4F38', '#38BDF8', '#4ADE80', '#0F172A'];
const ACCENT_COLORS = ['#FF4F38', '#F59E0B', '#38BDF8', '#10B981', '#EC4899'];

export const TranscriptCaptionsPanel: React.FC<TranscriptCaptionsPanelProps> = ({
  project,
  currentTime,
  onSeek,
  onPreviewFrom,
  onSetSubtitles,
  onUpdateSubtitleTextOnly,
  onSplitSubtitle,
  onCutVideoRange,
  onUpdateSubtitleStyle,
}) => {
  const [activeTab, setActiveTab] = useState<'transcript' | 'fillers' | 'style'>('transcript');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingCueId, setEditingCueId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');

  const subtitles = project.subtitles ?? [];
  const style = project.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE;

  const fillerCandidates = useMemo(
    () => detectFillerWordCandidates(subtitles),
    [subtitles],
  );

  const handleTranscribeAudio = async () => {
    if (project.clips.length === 0) {
      setErrorMsg('Adicione um vídeo com fala na linha do tempo antes de transcrever.');
      return;
    }

    setIsTranscribing(true);
    setErrorMsg(null);
    try {
      const extracted = await extractProjectSpeechAudio(project, {
        includeWavBase64: true,
        windowSec: 0.05,
      });

      if (!extracted.hasRealAudio || !extracted.wavBase64) {
        setErrorMsg(
          'Nenhum áudio de voz foi encontrado nos clipes atuais (fotos ou vídeo sem som). Envie um vídeo gravado com fala ou clique em "Carregar exemplo PT-BR" para testar.',
        );
        return;
      }

      const resp = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: extracted.wavBase64,
          mimeType: 'audio/wav',
          durationSec: extracted.totalDuration,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        segments?: { startTime: number; endTime: number; text: string }[];
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'Falha ao transcrever o áudio no servidor.');
      }

      const nextCues: SubtitleCue[] = (data.segments ?? []).map((seg) => ({
        id: generateUid('sub'),
        startTime: seg.startTime,
        endTime: seg.endTime,
        text: seg.text,
      }));

      if (nextCues.length === 0) {
        setErrorMsg('Não foi detectada fala audível neste vídeo. Verifique se o clipe não está mudo.');
        return;
      }

      onSetSubtitles(nextCues);
      if (!style.enabled) {
        onUpdateSubtitleStyle({ enabled: true });
      }
      setActiveTab('transcript');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível concluir a transcrição agora.',
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleLoadPortugueseSample = () => {
    const dur = Math.max(2, getProjectDuration(project));
    const step = Number((dur / 4).toFixed(2));
    const sample: SubtitleCue[] = [
      {
        id: generateUid('sub'),
        startTime: 0,
        endTime: Number(Math.min(dur, step).toFixed(2)),
        text: 'Ééé olá pessoal, hoje vou testar essa panela Tramontinha.',
      },
      {
        id: generateUid('sub'),
        startTime: Number(Math.min(dur, step).toFixed(2)),
        endTime: Number(Math.min(dur, step * 2).toFixed(2)),
        text: 'Espera, vou repetir essa frase de novo, ahn, errei aqui.',
      },
      {
        id: generateUid('sub'),
        startTime: Number(Math.min(dur, step * 2).toFixed(2)),
        endTime: Number(Math.min(dur, step * 3).toFixed(2)),
        text: 'Olha como o revestimento antiaderente funciona super bem, né?',
      },
      {
        id: generateUid('sub'),
        startTime: Number(Math.min(dur, step * 3).toFixed(2)),
        endTime: Number(dur.toFixed(2)),
        text: 'Link do produto com desconto está na descrição do vídeo!',
      },
    ];
    setErrorMsg(null);
    onSetSubtitles(sample);
    onUpdateSubtitleStyle({ enabled: true });
    onSeek(0.15);
  };

  const handleAddManualCue = () => {
    const dur = Math.max(2, getProjectDuration(project));
    const start = Number(Math.min(Math.max(0, currentTime), Math.max(0, dur - 1)).toFixed(2));
    const end = Number(Math.min(dur, start + 2.5).toFixed(2));
    const created: SubtitleCue = {
      id: generateUid('sub'),
      startTime: start,
      endTime: Math.max(start + 0.6, end),
      text: 'Nova legenda sincronizada',
    };
    const next = [...subtitles, created].sort((a, b) => a.startTime - b.startTime);
    onSetSubtitles(next);
    setEditingCueId(created.id);
    setDraftText(created.text);
  };

  const startEditingCue = (cue: SubtitleCue) => {
    setEditingCueId(cue.id);
    setDraftText(cue.text);
  };

  const commitCueEdit = (cueId: string) => {
    const trimmed = draftText.trim();
    if (trimmed) {
      onUpdateSubtitleTextOnly(cueId, trimmed);
    }
    setEditingCueId(null);
  };

  const handleCleanFillerTextOnly = (cand: FillerCandidate) => {
    const cue = subtitles.find((c) => c.id === cand.cueId);
    if (!cue) return;
    const cleaned = removeFillerFromSubtitleText(cue.text, cand.word);
    onUpdateSubtitleTextOnly(cue.id, cleaned || cue.text);
  };

  return (
    <div className="space-y-4">
      {/* Header + Transcribe action */}
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-50/80 to-white dark:from-indigo-500/12 dark:to-[#141925] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Transcrição & Legendas PT-BR
              </h3>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                Gere legendas automáticas, corrija palavras sem mexer no vídeo ou corte tomadas
                inteiras pelo texto.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateSubtitleStyle({ enabled: !style.enabled })}
            aria-label={style.enabled ? 'Ocultar legendas no vídeo' : 'Exibir legendas no vídeo'}
            title={style.enabled ? 'Legendas visíveis no vídeo' : 'Legendas ocultas'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
              style.enabled
                ? 'border-indigo-300 bg-indigo-100 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200'
                : 'border-slate-200 dark:border-[#2B3349] text-slate-400'
            }`}
          >
            {style.enabled ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleTranscribeAudio}
            disabled={isTranscribing}
            className="studio-cta flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {isTranscribing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Wand2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {isTranscribing ? 'Transcrevendo fala...' : 'Gerar legendas automáticas'}
            </span>
          </button>

          {subtitles.length === 0 && (
            <button
              type="button"
              onClick={handleLoadPortugueseSample}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2B3349] bg-white dark:bg-[#192030] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
              title="Carregar exemplo em português para testar correção e corte pelo texto"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
              <span>Exemplo</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Sub-navigation: Transcrição / Vícios / Estilo */}
      <div
        role="tablist"
        aria-label="Ferramentas de transcrição e legendas"
        className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-[#0E121B] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'transcript'}
          onClick={() => setActiveTab('transcript')}
          className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'transcript'
              ? 'bg-white dark:bg-[#1D2436] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Texto ({subtitles.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'fillers'}
          onClick={() => setActiveTab('fillers')}
          className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'fillers'
              ? 'bg-white dark:bg-[#1D2436] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Vícios ({fillerCandidates.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'style'}
          onClick={() => setActiveTab('style')}
          className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'style'
              ? 'bg-white dark:bg-[#1D2436] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Estilo
        </button>
      </div>

      {/* TAB 1: EDIT BY TEXT + SUBTITLE CORRECTION */}
      {activeTab === 'transcript' && (
        <div className="space-y-3">
          {/* Explicit distinction callout requested by Rogério */}
          <div className="rounded-xl border border-slate-200 dark:border-[#262E42] bg-slate-50 dark:bg-[#10141F] p-2.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
              <Edit3 className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
              <span>Corrigir legenda</span>
              <span className="font-normal text-slate-500">→ muda só o texto (mantém a cena)</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 font-semibold text-red-600 dark:text-red-400">
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cortar trecho do vídeo</span>
              <span className="font-normal text-slate-500 dark:text-slate-400">
                → apaga a frase e corta a tomada inteira
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Frases sincronizadas
            </span>
            <button
              type="button"
              onClick={handleAddManualCue}
              className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#2B3349] bg-white dark:bg-[#192030] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>Adicionar</span>
            </button>
          </div>

          {subtitles.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 dark:border-[#2B3349] p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Clique em <strong>Gerar legendas automáticas</strong> para transcrever a fala em
              português ou carregue o <strong>Exemplo</strong> para testar agora.
            </p>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-0.5">
              {subtitles.map((cue) => {
                const isActive = currentTime >= cue.startTime && currentTime <= cue.endTime;
                const isEditing = editingCueId === cue.id;
                return (
                  <div
                    key={cue.id}
                    data-testid="transcript-cue-item"
                    className={`rounded-xl border p-2.5 transition-colors ${
                      isActive
                        ? 'border-indigo-400 bg-indigo-50/70 dark:border-indigo-500/60 dark:bg-indigo-500/12'
                        : 'border-slate-200 dark:border-[#252D40] bg-white dark:bg-[#141925]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSeek(cue.startTime + 0.05)}
                        className="font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer tabular-nums"
                      >
                        {formatTimecode(cue.startTime)} – {formatTimecode(cue.endTime)}
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewFrom(cue.startTime)}
                        aria-label={`Ouvir trecho ${cue.text.slice(0, 20)}`}
                        className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E2537] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Ouvir</span>
                      </button>
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-1.5">
                        <textarea
                          rows={2}
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          aria-label="Corrigir texto da legenda"
                          className="w-full rounded-lg border border-sky-400 bg-white dark:bg-[#0D111A] p-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingCueId(null)}
                            className="rounded-lg border border-slate-200 dark:border-[#2B3349] px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => commitCueEdit(cue.id)}
                            className="flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-500 cursor-pointer"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Salvar legenda</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs font-medium leading-snug text-slate-800 dark:text-slate-100">
                        {cue.text}
                      </p>
                    )}

                    {/* DISTINCT ACTION BUTTONS: Corrigir legenda vs Dividir frase vs Cortar trecho do vídeo */}
                    {!isEditing && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditingCue(cue)}
                          className="flex min-h-[30px] items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-500/35 bg-sky-50 dark:bg-sky-500/12 px-2 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/20 cursor-pointer"
                          title="Altera apenas o texto da legenda sem cortar o vídeo"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>Corrigir legenda</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSplitSubtitle(cue.id)}
                          className="flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#192030] px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                          title="Dividir esta legenda em duas frases sincronizadas"
                        >
                          <SplitSquareHorizontal className="h-3 w-3" aria-hidden="true" />
                          <span>Dividir</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onCutVideoRange(
                              { startTime: cue.startTime, endTime: cue.endTime },
                              'Trecho do vídeo cortado pela transcrição',
                            )
                          }
                          className="ml-auto flex min-h-[30px] items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-2 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-500/25 cursor-pointer"
                          title="Apaga a frase e corta esse trecho inteiro do vídeo e áudio"
                        >
                          <Scissors className="h-3 w-3" aria-hidden="true" />
                          <span>Cortar trecho do vídeo</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PORTUGUESE FILLER WORDS (Priority 5) */}
      {activeTab === 'fillers' && (
        <div className="space-y-3">
          <p className="rounded-xl border border-slate-200 dark:border-[#252D40] bg-slate-50 dark:bg-[#10141F] p-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            Detecta automaticamente vícios comuns em português (<strong>“ééé”</strong>,{' '}
            <strong>“ahn”</strong>, <strong>“né?”</strong>, <strong>“tipo”</strong>,{' '}
            <strong>“hum”</strong>). Ouça cada trecho e escolha remover só do texto ou cortar do
            vídeo.
          </p>

          {fillerCandidates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#2B3349] p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              {subtitles.length === 0
                ? 'Gere ou carregue a transcrição primeiro para identificar vícios de linguagem.'
                : 'Nenhum vício de linguagem (“ééé”, “ahn”, “né?”) encontrado nas legendas atuais!'}
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {fillerCandidates.map((cand) => (
                <div
                  key={cand.id}
                  data-testid="filler-candidate-item"
                  className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-white dark:bg-[#141925] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                      “{cand.word}”
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatTimecode(cand.startTime)} – {formatTimecode(cand.endTime)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                    {cand.contextText}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreviewFrom(Math.max(0, cand.startTime - 0.4))}
                      className="flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-200 dark:border-[#2B3349] bg-slate-50 dark:bg-[#1A2030] px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Ouvir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCleanFillerTextOnly(cand)}
                      className="flex min-h-[30px] items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-500/35 bg-sky-50 dark:bg-sky-500/12 px-2 text-[11px] font-semibold text-sky-700 dark:text-sky-300 cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>Só da legenda</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onCutVideoRange(
                          { startTime: cand.startTime, endTime: cand.endTime },
                          `Vício "${cand.word}" cortado do vídeo`,
                        )
                      }
                      className="ml-auto flex min-h-[30px] items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-2 text-[11px] font-semibold text-red-700 dark:text-red-300 cursor-pointer"
                    >
                      <Scissors className="h-3 w-3" aria-hidden="true" />
                      <span>Cortar vídeo</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SUBTITLE STYLE PRESETS (Priority 4 — brand font & colors) */}
      {activeTab === 'style' && (
        <div className="space-y-3.5">
          <div>
            <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Presets de legenda
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(Object.keys(SUBTITLE_PRESETS) as SubtitlePresetId[]).map((presetKey) => {
                const p = SUBTITLE_PRESETS[presetKey];
                const selected = style.preset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => onUpdateSubtitleStyle({ ...p.style, enabled: style.enabled })}
                    className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#FF4F38] bg-[#FFF3F0] dark:bg-[#FF4F38]/15'
                        : 'border-slate-200 dark:border-[#252D40] bg-white dark:bg-[#141925]'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {p.label}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      {p.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Tamanho</span>
              <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                {style.fontSize}px
              </span>
            </div>
            <input
              type="range"
              min={24}
              max={64}
              value={style.fontSize}
              onChange={(e) => onUpdateSubtitleStyle({ fontSize: Number(e.target.value) })}
              className="mt-1 w-full accent-[#FF4F38] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Altura na tela
              </span>
              <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                {Math.round(style.y * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.18}
              max={0.9}
              step={0.02}
              value={style.y}
              onChange={(e) => onUpdateSubtitleStyle({ y: Number(e.target.value) })}
              className="mt-1 w-full accent-[#FF4F38] cursor-pointer"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Cor do texto
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              {STYLE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateSubtitleStyle({ color: c })}
                  aria-label={`Cor do texto ${c}`}
                  style={{ backgroundColor: c }}
                  className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                    style.color === c ? 'border-[#FF4F38] scale-110' : 'border-slate-300 dark:border-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Cor da palavra falada (destaque)
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateSubtitleStyle({ accentColor: c })}
                  aria-label={`Cor de destaque ${c}`}
                  style={{ backgroundColor: c }}
                  className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                    style.accentColor === c
                      ? 'border-slate-900 dark:border-white scale-110'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-[#252D40] bg-slate-50 dark:bg-[#10141F] px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <span>Texto em MAIÚSCULAS</span>
            <input
              type="checkbox"
              checked={style.uppercase}
              onChange={(e) => onUpdateSubtitleStyle({ uppercase: e.target.checked })}
              className="h-4 w-4 accent-[#FF4F38]"
            />
          </label>
        </div>
      )}
    </div>
  );
};
