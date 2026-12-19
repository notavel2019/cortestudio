import { computeClipSpans, MIN_CLIP_DURATION } from './timelineEngine';
import {
  AudioClip,
  AudioMixSettings,
  OverlayLayer,
  StickerOverlay,
  SubtitleCue,
  SubtitlePresetId,
  SubtitleStyle,
  TextOverlay,
  VideoClip,
  VideoProject,
} from './types';

export interface TimeRange {
  startTime: number;
  endTime: number;
}

export interface SilenceSegment extends TimeRange {
  id: string;
  duration: number;
  preserve: boolean;
}

export interface FillerCandidate extends TimeRange {
  id: string;
  cueId: string;
  word: string;
  contextText: string;
}

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  noiseReduction: 35,
  voiceVolume: 100,
  musicVolume: 75,
  autoDucking: true,
  duckingAmount: 55,
};

export const SUBTITLE_PRESETS: Record<
  SubtitlePresetId,
  { label: string; description: string; style: SubtitleStyle }
> = {
  cortestudio: {
    label: 'CorteStudio Coral',
    description: 'Sua fonte e destaque coral da marca',
    style: {
      preset: 'cortestudio',
      fontFamily: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
      fontSize: 40,
      color: '#FFFFFF',
      accentColor: '#FF4F38',
      backgroundColor: 'rgba(13, 17, 27, 0.86)',
      y: 0.81,
      uppercase: false,
      enabled: true,
    },
  },
  'reels-amarelo': {
    label: 'Reels Destaque',
    description: 'Alta leitura em vídeo vertical',
    style: {
      preset: 'reels-amarelo',
      fontFamily: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
      fontSize: 44,
      color: '#FEF08A',
      accentColor: '#F59E0B',
      backgroundColor: 'rgba(11, 12, 14, 0.78)',
      y: 0.78,
      uppercase: true,
      enabled: true,
    },
  },
  minimal: {
    label: 'Limpo & Moderno',
    description: 'Sem caixa, com contorno nítido',
    style: {
      preset: 'minimal',
      fontFamily: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
      fontSize: 38,
      color: '#FFFFFF',
      accentColor: '#38BDF8',
      backgroundColor: 'transparent',
      y: 0.83,
      uppercase: false,
      enabled: true,
    },
  },
  'cinema-box': {
    label: 'Aula / Produto',
    description: 'Cartão claro com texto escuro',
    style: {
      preset: 'cinema-box',
      fontFamily: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
      fontSize: 36,
      color: '#0F172A',
      accentColor: '#FF4F38',
      backgroundColor: 'rgba(255, 255, 255, 0.94)',
      y: 0.84,
      uppercase: false,
      enabled: true,
    },
  },
};

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  ...SUBTITLE_PRESETS.cortestudio.style,
};

/**
 * Normalize and merge overlapping/adjacent time ranges to remove from the timeline.
 */
export function normalizeCutRanges(ranges: TimeRange[], maxDuration?: number): TimeRange[] {
  const valid = ranges
    .map((r) => ({
      startTime: Math.max(0, Number(r.startTime.toFixed(3))),
      endTime:
        maxDuration !== undefined
          ? Math.min(maxDuration, Number(r.endTime.toFixed(3)))
          : Number(r.endTime.toFixed(3)),
    }))
    .filter((r) => r.endTime - r.startTime >= 0.04)
    .sort((a, b) => a.startTime - b.startTime);

  if (valid.length === 0) return [];

  const merged: TimeRange[] = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = valid[i];
    if (curr.startTime <= prev.endTime + 0.03) {
      prev.endTime = Math.max(prev.endTime, curr.endTime);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/**
 * Pure RMS-envelope silence detector.
 * Returns candidate pause segments exceeding minDurationSec below thresholdDb,
 * shrunk inward by paddingSec so speech onset/offset stays natural.
 */
export function detectSilenceIntervals(
  rmsSamples: number[],
  windowSec: number,
  options: {
    minDurationSec: number;
    thresholdDb: number;
    paddingSec?: number;
    totalDuration?: number;
  },
  generateId: () => string,
): SilenceSegment[] {
  if (rmsSamples.length === 0 || windowSec <= 0) return [];

  const minDur = Math.max(0.15, options.minDurationSec);
  const padding = Math.max(0, Math.min(0.25, options.paddingSec ?? 0.08));
  const linearThreshold = Math.pow(10, options.thresholdDb / 20);
  const totalDur = options.totalDuration ?? rmsSamples.length * windowSec;

  const segments: SilenceSegment[] = [];
  let runStartIdx: number | null = null;

  const flushRun = (endIdx: number) => {
    if (runStartIdx === null) return;
    const rawStart = runStartIdx * windowSec;
    const rawEnd = Math.min(totalDur, endIdx * windowSec);
    const rawDur = rawEnd - rawStart;

    if (rawDur >= minDur) {
      // Keep breathing room at start/end unless pause touches very start or end of timeline
      const cutStart = rawStart <= 0.05 ? rawStart : rawStart + padding;
      const cutEnd = rawEnd >= totalDur - 0.05 ? rawEnd : rawEnd - padding;
      const cutDur = Number((cutEnd - cutStart).toFixed(2));
      if (cutDur >= 0.12) {
        segments.push({
          id: generateId(),
          startTime: Number(cutStart.toFixed(2)),
          endTime: Number(cutEnd.toFixed(2)),
          duration: cutDur,
          preserve: false,
        });
      }
    }
    runStartIdx = null;
  };

  for (let i = 0; i < rmsSamples.length; i++) {
    const isSilent = rmsSamples[i] <= linearThreshold;
    if (isSilent && runStartIdx === null) {
      runStartIdx = i;
    } else if (!isSilent && runStartIdx !== null) {
      flushRun(i);
    }
  }
  if (runStartIdx !== null) {
    flushRun(rmsSamples.length);
  }

  return segments;
}

/**
 * Maps an original timeline timestamp to the new timestamp after removing cut ranges.
 */
export function mapTimeAfterCuts(time: number, mergedCuts: TimeRange[]): number {
  let removed = 0;
  for (const cut of mergedCuts) {
    if (time >= cut.endTime) {
      removed += cut.endTime - cut.startTime;
    } else if (time > cut.startTime) {
      removed += time - cut.startTime;
      break;
    } else {
      break;
    }
  }
  return Number(Math.max(0, time - removed).toFixed(3));
}

function remapTimedItem<T extends { startTime: number; endTime: number }>(
  items: T[],
  mergedCuts: TimeRange[],
  minDuration = 0.15,
): T[] {
  const out: T[] = [];
  for (const item of items) {
    const newStart = mapTimeAfterCuts(item.startTime, mergedCuts);
    const newEnd = mapTimeAfterCuts(item.endTime, mergedCuts);
    if (newEnd - newStart >= minDuration) {
      out.push({
        ...item,
        startTime: Number(newStart.toFixed(2)),
        endTime: Number(newEnd.toFixed(2)),
      });
    }
  }
  return out;
}

function remapAudiosAfterCuts(audios: AudioClip[], mergedCuts: TimeRange[]): AudioClip[] {
  const out: AudioClip[] = [];
  for (const audio of audios) {
    const origEnd = audio.startTime + audio.duration;
    const newStart = mapTimeAfterCuts(audio.startTime, mergedCuts);
    const newEnd = mapTimeAfterCuts(origEnd, mergedCuts);
    const newDuration = Number((newEnd - newStart).toFixed(2));
    if (newDuration >= 0.2) {
      out.push({
        ...audio,
        startTime: Number(newStart.toFixed(2)),
        duration: newDuration,
      });
    }
  }
  return out;
}

/**
 * Cuts one or more time ranges out of the project timeline (image + audio + subtitles + overlays),
 * closing every gap cleanly. Used by Silence Remover, Delete-by-Text, and Filler-Word Cutter.
 */
export function cutTimelineRanges(
  project: VideoProject,
  ranges: TimeRange[],
  generateId: () => string,
): VideoProject {
  const spans = computeClipSpans(project.clips);
  const mergedCuts = normalizeCutRanges(ranges);
  if (mergedCuts.length === 0) return project;

  const nextClips: VideoClip[] = [];

  for (const span of spans) {
    // Compute kept sub-intervals of [span.timelineStart, span.timelineEnd]
    let kept: TimeRange[] = [{ startTime: span.timelineStart, endTime: span.timelineEnd }];

    for (const cut of mergedCuts) {
      if (cut.endTime <= span.timelineStart || cut.startTime >= span.timelineEnd) continue;
      const splitKept: TimeRange[] = [];
      for (const seg of kept) {
        if (cut.endTime <= seg.startTime || cut.startTime >= seg.endTime) {
          splitKept.push(seg);
        } else {
          if (cut.startTime > seg.startTime + 0.04) {
            splitKept.push({ startTime: seg.startTime, endTime: cut.startTime });
          }
          if (cut.endTime < seg.endTime - 0.04) {
            splitKept.push({ startTime: cut.endTime, endTime: seg.endTime });
          }
        }
      }
      kept = splitKept;
    }

    const validKept = kept.filter((seg) => seg.endTime - seg.startTime >= MIN_CLIP_DURATION * 0.5);

    validKept.forEach((seg, segIdx) => {
      const relStart = seg.startTime - span.timelineStart;
      const relEnd = seg.endTime - span.timelineStart;
      const nextTrimStart = Number((span.clip.trimStart + relStart * span.clip.speed).toFixed(3));
      const nextTrimEnd = Number(
        Math.min(
          span.clip.sourceDuration,
          span.clip.trimStart + relEnd * span.clip.speed,
        ).toFixed(3),
      );
      if (nextTrimEnd - nextTrimStart < 0.08) return;

      const shiftedKfs = span.clip.keyframes
        ?.filter((kf) => kf.time >= relStart - 0.01 && kf.time <= relEnd + 0.01)
        .map((kf) => ({
          ...kf,
          id: segIdx === 0 ? kf.id : generateId(),
          time: Number(Math.max(0, kf.time - relStart).toFixed(2)),
        }));

      nextClips.push({
        ...span.clip,
        id: segIdx === 0 ? span.clip.id : generateId(),
        trimStart: nextTrimStart,
        trimEnd: nextTrimEnd,
        filters: { ...span.clip.filters },
        transitionOut: segIdx === validKept.length - 1 ? span.clip.transitionOut : 'none',
        keyframes: shiftedKfs && shiftedKfs.length > 0 ? shiftedKfs : undefined,
      });
    });
  }

  // Never leave an empty project by accident if user selected literally every millisecond
  const safeClips = nextClips.length > 0 ? nextClips : project.clips;

  return {
    ...project,
    clips: safeClips,
    subtitles: project.subtitles ? remapTimedItem(project.subtitles, mergedCuts, 0.12) : undefined,
    texts: remapTimedItem<TextOverlay>(project.texts, mergedCuts, 0.15),
    stickers: remapTimedItem<StickerOverlay>(project.stickers, mergedCuts, 0.15),
    overlayLayers: project.overlayLayers
      ? remapTimedItem<OverlayLayer>(project.overlayLayers, mergedCuts, 0.15)
      : undefined,
    audios: remapAudiosAfterCuts(project.audios, mergedCuts),
  };
}

/**
 * Distinct command #1: "Corrigir legenda" — updates caption text ONLY,
 * preserving the video scene, clip trims, and timestamps 100% untouched.
 */
export function updateSubtitleTextOnly(
  subtitles: SubtitleCue[],
  cueId: string,
  newText: string,
): SubtitleCue[] {
  return subtitles.map((cue) =>
    cue.id === cueId ? { ...cue, text: newText.replace(/\s+/g, ' ').trim() } : cue,
  );
}

/**
 * Splits a subtitle cue into two synchronized cues at a word boundary.
 */
export function splitSubtitleCue(
  subtitles: SubtitleCue[],
  cueId: string,
  generateId: () => string,
  splitCharIndex?: number,
): SubtitleCue[] {
  const idx = subtitles.findIndex((c) => c.id === cueId);
  if (idx === -1) return subtitles;
  const cue = subtitles[idx];
  const words = cue.text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return subtitles;

  let firstWords: string[] = [];
  let secondWords: string[] = [];

  if (splitCharIndex !== undefined && splitCharIndex > 0 && splitCharIndex < cue.text.length) {
    const left = cue.text.slice(0, splitCharIndex).trim();
    const right = cue.text.slice(splitCharIndex).trim();
    if (left && right) {
      firstWords = left.split(/\s+/);
      secondWords = right.split(/\s+/);
    }
  }

  if (firstWords.length === 0 || secondWords.length === 0) {
    const mid = Math.ceil(words.length / 2);
    firstWords = words.slice(0, mid);
    secondWords = words.slice(mid);
  }

  const firstText = firstWords.join(' ');
  const secondText = secondWords.join(' ');
  const ratio = Math.max(
    0.2,
    Math.min(0.8, firstText.length / Math.max(1, firstText.length + secondText.length)),
  );
  const splitTime = Number((cue.startTime + (cue.endTime - cue.startTime) * ratio).toFixed(2));

  const firstCue: SubtitleCue = {
    ...cue,
    endTime: splitTime,
    text: firstText,
  };
  const secondCue: SubtitleCue = {
    id: generateId(),
    startTime: splitTime,
    endTime: cue.endTime,
    text: secondText,
  };

  return [...subtitles.slice(0, idx), firstCue, secondCue, ...subtitles.slice(idx + 1)];
}

/**
 * Brazilian Portuguese filler word / hesitation patterns ("ééé", "ahn", "né?", "tipo", "então assim", etc.)
 */
const PT_FILLER_REGEX =
  /(^|[\s,.;:!?()\-])((?:é{2,}|e{3,}|a+h+n*|ã+h*n*|h+u*m+|m+h+m+|né\??|tipo\s+assim|tipo|então\s+assim|aí\s+tipo|sabe\??|tá\??|enfim))(?=$|[\s,.;:!?()\-])/gi;

export function detectFillerWordCandidates(subtitles: SubtitleCue[]): FillerCandidate[] {
  const results: FillerCandidate[] = [];

  for (const cue of subtitles) {
    const text = cue.text;
    const dur = Math.max(0.15, cue.endTime - cue.startTime);
    const len = Math.max(1, text.length);

    PT_FILLER_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    let matchCount = 0;

    while ((match = PT_FILLER_REGEX.exec(text)) !== null) {
      const prefix = match[1] ?? '';
      const rawWord = match[2] ?? '';
      const charStart = match.index + prefix.length;
      const charEnd = charStart + rawWord.length;

      // Estimate timing proportional to character offset inside the cue
      const estStart = cue.startTime + (charStart / len) * dur;
      const estEnd = cue.startTime + (charEnd / len) * dur;
      const minCut = Math.max(0.28, estEnd - estStart);
      const center = (estStart + estEnd) / 2;
      const startTime = Number(Math.max(cue.startTime, center - minCut / 2).toFixed(2));
      const endTime = Number(Math.min(cue.endTime, startTime + minCut).toFixed(2));

      results.push({
        id: `${cue.id}:filler:${matchCount++}`,
        cueId: cue.id,
        word: rawWord,
        contextText: text,
        startTime,
        endTime: Math.max(Number((startTime + 0.15).toFixed(2)), endTime),
      });
    }
  }

  return results;
}

/**
 * Removes a filler word from subtitle text ONLY (without cutting video),
 * cleaning up stray commas and spaces.
 */
export function removeFillerFromSubtitleText(text: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|[\\s,.;:!?()\\-])${escaped}[,.;!?]*(?=$|[\\s,.;:!?()\\-])`, 'i');
  const cleaned = text
    .replace(pattern, '$1')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[,.;:\s]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : '';
}

/**
 * Computes effective background music volume multiplier with optional auto-ducking
 * when voice/speech is active.
 */
export function computeEffectiveMusicMultiplier(
  mix: AudioMixSettings | undefined,
  hasActiveVoice: boolean,
): number {
  const m = mix ?? DEFAULT_AUDIO_MIX;
  const base = Math.max(0, Math.min(1.5, m.musicVolume / 100));
  if (!m.autoDucking || !hasActiveVoice) return base;
  const reduction = Math.max(0, Math.min(0.85, m.duckingAmount / 100));
  return Number((base * (1 - reduction)).toFixed(3));
}

export function getActiveSubtitleAtTime(
  subtitles: SubtitleCue[] | undefined,
  time: number,
): SubtitleCue | null {
  if (!subtitles || subtitles.length === 0) return null;
  for (const cue of subtitles) {
    if (time >= cue.startTime && time <= cue.endTime) {
      return cue;
    }
  }
  return null;
}
