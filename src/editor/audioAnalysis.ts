import { computeClipSpans } from './timelineEngine';
import { VideoProject } from './types';

export interface TimelineAudioExtraction {
  rmsSamples: number[];
  windowSec: number;
  totalDuration: number;
  hasRealAudio: boolean;
  wavBase64?: string;
}

/**
 * Encodes mono Float32 PCM samples into a compact 16-bit PCM WAV base64 string
 * for server-side Portuguese speech transcription.
 */
function encodeMonoWavBase64(samples: Float32Array, sampleRate: number): string {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Decodes and mixes the project's video clip audio tracks (and optional user audio files)
 * into a compact 16kHz mono PCM timeline for accurate Silence Detection and Transcription.
 */
export async function extractProjectSpeechAudio(
  project: VideoProject,
  options: { includeWavBase64?: boolean; windowSec?: number } = {},
): Promise<TimelineAudioExtraction> {
  const windowSec = options.windowSec ?? 0.05;
  const spans = computeClipSpans(project.clips);
  const totalDuration = spans.length > 0 ? spans[spans.length - 1].timelineEnd : 0;

  if (totalDuration <= 0.1 || typeof window === 'undefined') {
    return { rmsSamples: [], windowSec, totalDuration: 0, hasRealAudio: false };
  }

  const targetRate = 16000;
  const maxSeconds = Math.min(totalDuration, 300); // cap at 5 min for browser memory safety
  const totalSamples = Math.max(1, Math.ceil(maxSeconds * targetRate));
  const mixed = new Float32Array(totalSamples);

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodedCache = new Map<string, AudioBuffer | null>();
  let hasRealAudio = false;

  if (AudioCtx) {
    const tempCtx = new AudioCtx();
    try {
      for (const span of spans) {
        const clip = span.clip;
        if (clip.kind !== 'video' || clip.muted || clip.volume <= 0) continue;

        let audioBuf = decodedCache.get(clip.src);
        if (audioBuf === undefined) {
          try {
            const res = await fetch(clip.src);
            const arr = await res.arrayBuffer();
            audioBuf = await tempCtx.decodeAudioData(arr);
          } catch {
            audioBuf = null;
          }
          decodedCache.set(clip.src, audioBuf);
        }
        if (!audioBuf) continue;

        hasRealAudio = true;
        const srcRate = audioBuf.sampleRate;
        const ch0 = audioBuf.getChannelData(0);
        const ch1 = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : null;
        const vol = Math.max(0, Math.min(2, clip.volume / 100));

        const startOut = Math.floor(span.timelineStart * targetRate);
        const endOut = Math.min(totalSamples, Math.floor(span.timelineEnd * targetRate));

        for (let outIdx = startOut; outIdx < endOut; outIdx++) {
          const tInSpan = (outIdx - startOut) / targetRate;
          const srcTime = clip.trimStart + tInSpan * clip.speed;
          const srcIdx = Math.floor(srcTime * srcRate);
          if (srcIdx >= 0 && srcIdx < ch0.length) {
            const sample = ch1 ? (ch0[srcIdx] + ch1[srcIdx]) * 0.5 : ch0[srcIdx];
            mixed[outIdx] += sample * vol;
          }
        }
      }
    } finally {
      tempCtx.close().catch(() => {});
    }
  }

  // Compute RMS envelope per windowSec
  const samplesPerWindow = Math.max(1, Math.floor(windowSec * targetRate));
  const numWindows = Math.ceil(totalSamples / samplesPerWindow);
  const rmsSamples: number[] = new Array(numWindows);

  for (let w = 0; w < numWindows; w++) {
    const start = w * samplesPerWindow;
    const end = Math.min(totalSamples, start + samplesPerWindow);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      sumSq += mixed[i] * mixed[i];
    }
    rmsSamples[w] = Math.sqrt(sumSq / Math.max(1, end - start));
  }

  return {
    rmsSamples,
    windowSec,
    totalDuration: maxSeconds,
    hasRealAudio,
    wavBase64:
      options.includeWavBase64 && hasRealAudio
        ? encodeMonoWavBase64(mixed, targetRate)
        : undefined,
  };
}
