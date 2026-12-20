import { computeClipSpans } from './timelineEngine';
import { AudioClip, SynthTrackId } from './types';

// Deterministic procedural Web Audio synthesizer for built-in royalty-free background tracks
// plus playback for user-imported audio files.
type MusicTrackId = 'lofi-suave' | 'batida-urbana' | 'ambiente-calmo' | 'pulso-energia';

const TRACK_PATTERNS: Record<
  MusicTrackId,
  { bpm: number; chords: number[][]; bass: number[]; style: 'warm' | 'punch' | 'pad' | 'drive' }
> = {
  'lofi-suave': {
    bpm: 84,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    style: 'warm',
  },
  'batida-urbana': {
    bpm: 108,
    chords: [
      [293.66, 349.23, 440.0], // Dm
      [233.08, 293.66, 349.23], // Bb
      [261.63, 329.63, 392.0], // C
      [220.0, 261.63, 329.63], // Am
    ],
    bass: [146.83, 116.54, 130.81, 110.0],
    style: 'punch',
  },
  'ambiente-calmo': {
    bpm: 72,
    chords: [
      [246.94, 311.13, 369.99, 493.88],
      [207.65, 246.94, 311.13, 369.99],
      [164.81, 207.65, 246.94, 329.63],
      [185.0, 220.0, 277.18, 369.99],
    ],
    bass: [123.47, 103.83, 82.41, 92.5],
    style: 'pad',
  },
  'pulso-energia': {
    bpm: 124,
    chords: [
      [329.63, 392.0, 493.88], // Em
      [261.63, 329.63, 392.0], // C
      [293.66, 369.99, 440.0], // D
      [246.94, 293.66, 369.99], // Bm
    ],
    bass: [164.81, 130.81, 146.83, 123.47],
    style: 'drive',
  },
};

export function renderSynthAudioBuffer(
  ctx: BaseAudioContext,
  trackId: SynthTrackId,
  durationSeconds: number,
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const totalSamples = Math.max(1, Math.floor(durationSeconds * sampleRate));
  const buffer = ctx.createBuffer(2, totalSamples, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  // Built-in one-shot sound effects (SFX)
  if (trackId.startsWith('sfx-')) {
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const p = t / Math.max(0.05, durationSeconds);
      let s = 0;

      if (trackId === 'sfx-pop') {
        const freq = 260 + 520 * Math.exp(-t * 28);
        s = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 16) * 0.7;
      } else if (trackId === 'sfx-whoosh') {
        const noise = Math.sin(i * 12.9898) * 43758.5453;
        const white = (noise - Math.floor(noise)) * 2 - 1;
        const env = Math.sin(Math.min(1, p) * Math.PI);
        const sweep = Math.sin(2 * Math.PI * (140 + 380 * env) * t) * 0.22;
        s = (white * 0.25 + sweep) * env;
      } else if (trackId === 'sfx-shutter') {
        const click1 = t < 0.04 ? Math.exp(-t * 110) : 0;
        const click2 = t > 0.09 && t < 0.14 ? Math.exp(-(t - 0.09) * 90) : 0;
        const noise = Math.sin(i * 78.233) * 43758.5453;
        const white = (noise - Math.floor(noise)) * 2 - 1;
        s = (click1 + click2 * 0.8) * (white * 0.55 + Math.sin(2 * Math.PI * 1400 * t) * 0.35);
      } else if (trackId === 'sfx-chime') {
        const env = Math.exp(-t * 4.2);
        s =
          (Math.sin(2 * Math.PI * 880 * t) * 0.4 +
            Math.sin(2 * Math.PI * 1318.5 * t) * 0.28 +
            Math.sin(2 * Math.PI * 1760 * t) * 0.14) *
          env;
      }

      const clamped = Math.max(-0.92, Math.min(0.92, s));
      left[i] = clamped;
      right[i] = clamped;
    }
    return buffer;
  }

  const spec = TRACK_PATTERNS[trackId as keyof typeof TRACK_PATTERNS] ?? TRACK_PATTERNS['lofi-suave'];
  const beatDur = 60 / spec.bpm;
  const barDur = beatDur * 4;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIndex = Math.floor(t / barDur) % spec.chords.length;
    const beatInBar = (t % barDur) / beatDur;
    const beatFrac = beatInBar - Math.floor(beatInBar);

    const chord = spec.chords[barIndex];
    const bassFreq = spec.bass[barIndex];

    // Warm electric piano / pad chord
    let chordSample = 0;
    const barFrac = (t % barDur) / barDur;
    const chordEnv =
      spec.style === 'pad'
        ? Math.sin(Math.min(1, barFrac * 2) * Math.PI * 0.5) * (1 - barFrac * 0.25)
        : Math.exp(-barFrac * 1.9);

    for (let n = 0; n < chord.length; n++) {
      const f = chord[n];
      chordSample += Math.sin(2 * Math.PI * f * t) * 0.12;
      chordSample += Math.sin(2 * Math.PI * f * 2 * t) * 0.025;
    }
    chordSample *= chordEnv;

    // Bass pulse
    const bassEnv = Math.exp(-beatFrac * (spec.style === 'drive' ? 3.5 : 2.2));
    const bassSample = Math.sin(2 * Math.PI * bassFreq * t) * 0.22 * bassEnv;

    // Subtle kick on beats 0 and 2
    let drumSample = 0;
    const beatNum = Math.floor(beatInBar);
    if (spec.style !== 'pad') {
      if (beatNum === 0 || beatNum === 2 || (spec.style === 'drive' && (beatNum === 1 || beatNum === 3))) {
        const kickT = beatFrac * beatDur;
        if (kickT < 0.14) {
          const kickFreq = 120 * Math.exp(-kickT * 24) + 42;
          drumSample += Math.sin(2 * Math.PI * kickFreq * kickT) * Math.exp(-kickT * 22) * 0.26;
        }
      }
      // Crisp hi-hat tick on eighth notes
      const eighthFrac = (beatInBar * 2) % 1;
      const hatT = (eighthFrac * beatDur) / 2;
      if (hatT < 0.03) {
        const pseudoNoise = Math.sin(i * 12.9898) * 43758.5453;
        const nVal = (pseudoNoise - Math.floor(pseudoNoise)) * 2 - 1;
        drumSample += nVal * Math.exp(-hatT * 120) * 0.045;
      }
    }

    const mix = Math.max(-0.92, Math.min(0.92, chordSample + bassSample + drumSample));
    // Gentle stereo spread
    left[i] = mix * 0.96 + chordSample * 0.08;
    right[i] = mix * 0.96 - chordSample * 0.08;
  }

  return buffer;
}

export class StudioAudioController {
  private ctx: AudioContext | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private activeHtmlAudios: HTMLAudioElement[] = [];
  private synthCache = new Map<string, AudioBuffer>();
  private decodedFileCache = new Map<string, AudioBuffer>();

  public ensureContext(resume = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (resume && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setBuffering(waiting:boolean):void {
    if (!this.ctx || this.ctx.state === 'closed') return;
    const action = waiting ? this.ctx.suspend() : this.ctx.resume();
    void action.catch(()=>{});
  }

  public stopAll(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources = [];

    for (const el of this.activeHtmlAudios) {
      try {
        el.pause();
      } catch {
        // Ignore
      }
    }
    this.activeHtmlAudios = [];
  }

  public async playFrom(
    audios: AudioClip[],
    startTimelineTime: number,
    destination?: AudioNode,
    options?: {
      audioMix?: import('./types').AudioMixSettings;
      subtitles?: import('./types').SubtitleCue[];
      videoClips?: import('./types').VideoClip[];
      overlayLayers?: import('./types').OverlayLayer[];
      layerTracks?: import('./types').LayerTrack[];
      includeVideoVoice?: boolean;
      prepareSuspended?: boolean;
      offline?: OfflineAudioContext;
    },
  ): Promise<void> {
    this.stopAll();
    const ctx = options?.offline ?? this.ensureContext(!options?.prepareSuspended);
    if (!ctx) return;

    const targetDest = destination ?? ctx.destination;
    const now = ctx.currentTime;
    const mix = options?.audioMix;
    const musicMaster = Math.max(0, Math.min(1.5, (mix?.musicVolume ?? 100) / 100));
    const voiceMaster = Math.max(0, Math.min(2, (mix?.voiceVolume ?? 100) / 100));
    const autoDucking = Boolean(mix?.autoDucking);
    const duckFactor = Math.max(0.15, 1 - Math.max(0, Math.min(85, mix?.duckingAmount ?? 55)) / 100);

    // Determine speech windows for music auto-ducking (from subtitles or active unmuted video clips)
    const speechWindows: { start: number; end: number }[] = [];
    if (autoDucking) {
      if (options?.subtitles && options.subtitles.length > 0) {
        for (const s of options.subtitles) {
          if (s.endTime > startTimelineTime) {
            speechWindows.push({ start: Math.max(startTimelineTime, s.startTime), end: s.endTime });
          }
        }
      } else if (options?.videoClips) {
        let cursor = 0;
        for (const vc of options.videoClips) {
          const effDur = Math.max(0.1, (vc.trimEnd - vc.trimStart) / Math.max(0.25, vc.speed || 1));
          const spanEnd = cursor + effDur;
          if (vc.kind === 'video' && !vc.muted && vc.volume > 0 && spanEnd > startTimelineTime) {
            speechWindows.push({ start: Math.max(startTimelineTime, cursor), end: spanEnd });
          }
          cursor = spanEnd;
        }
      }
    }

    // Optional: Route cleaned video clip voice tracks into export destination
    if (options?.includeVideoVoice && options.videoClips && voiceMaster > 0) {
      const noiseRed = Math.max(0, Math.min(100, mix?.noiseReduction ?? 0)) / 100;

      // Build real voice cleanup chain: High-pass (rumble/AC hum) -> Low-pass (hiss) -> Presence EQ -> Compressor
      const voiceInput = ctx.createGain();
      voiceInput.gain.setValueAtTime(voiceMaster, now);

      let chainTail: AudioNode = voiceInput;
      if (noiseRed > 0.02) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(80 + noiseRed * 95, now); // 80Hz..175Hz rumble cut
        hp.Q.setValueAtTime(0.75, now);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(12000 - noiseRed * 4800, now); // tames high-freq hiss
        lp.Q.setValueAtTime(0.7, now);

        const presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.setValueAtTime(2900, now);
        presence.Q.setValueAtTime(1.1, now);
        presence.gain.setValueAtTime(1.5 + noiseRed * 2.5, now);

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-24, now);
        comp.knee.setValueAtTime(16, now);
        comp.ratio.setValueAtTime(3 + noiseRed * 2, now);
        comp.attack.setValueAtTime(0.006, now);
        comp.release.setValueAtTime(0.14, now);

        chainTail.connect(hp);
        hp.connect(lp);
        lp.connect(presence);
        presence.connect(comp);
        chainTail = comp;
      }
      chainTail.connect(targetDest);

      for (const {clip:vc, timelineStart:spanStart, timelineEnd:spanEnd, effectiveDuration:effDur}
        of computeClipSpans(options.videoClips)) {
        if (vc.kind !== 'video' || vc.muted || vc.volume <= 0 || vc.freezeFrameTime !== undefined) continue;
        if (spanEnd <= startTimelineTime) continue;

        let buf = this.decodedFileCache.get(vc.src) ?? null;
        if (!buf) {
          try {
            const resp = await fetch(vc.src);
            const arr = await resp.arrayBuffer();
            buf = await ctx.decodeAudioData(arr);
            this.decodedFileCache.set(vc.src, buf);
          } catch {
            buf = null;
          }
        }
        if (!buf) continue;

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.setValueAtTime(Math.max(0.25, Math.min(4, vc.speed || 1)), now);

        const clipGain = ctx.createGain();
        clipGain.gain.setValueAtTime(Math.max(0, Math.min(2, vc.volume / 100)), now);
        src.connect(clipGain);
        clipGain.connect(voiceInput);

        const delay = Math.max(0, spanStart - startTimelineTime);
        const offsetInSpan = Math.max(0, startTimelineTime - spanStart);
        const playDur = Math.max(0.05, effDur - offsetInSpan);
        const mediaOffset = Math.min(
          Math.max(0, buf.duration - 0.05),
          vc.trimStart + offsetInSpan * (vc.speed || 1),
        );
        try {
          src.start(now + delay, mediaOffset, playDur * (vc.speed || 1));
          this.activeSources.push(src);
        } catch {
          // Ignore scheduling edge errors
        }
      }
    }

    // Optional: Route unmuted visible PiP video overlay audio into export destination
    if (options?.includeVideoVoice && options.overlayLayers && options.overlayLayers.length > 0) {
      const hiddenTracks = new Set(
        (options.layerTracks ?? []).filter((t) => !t.visible).map((t) => t.id),
      );
      for (const layer of options.overlayLayers) {
        if (layer.kind !== 'video' || !layer.src || hiddenTracks.has(layer.trackId)) continue;
        const layerVol = Math.max(0, Math.min(2, (layer.volume ?? 100) / 100));
        if (layer.muted || layerVol <= 0.001) continue;
        if (layer.endTime <= startTimelineTime) continue;

        let buf = this.decodedFileCache.get(layer.src) ?? null;
        if (!buf) {
          try {
            const resp = await fetch(layer.src);
            const arr = await resp.arrayBuffer();
            buf = await ctx.decodeAudioData(arr);
            this.decodedFileCache.set(layer.src, buf);
          } catch {
            buf = null;
          }
        }
        if (!buf) continue;

        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(layerVol, now);
        src.connect(gain);
        gain.connect(targetDest);

        const delay = Math.max(0, layer.startTime - startTimelineTime);
        const offsetInLayer = Math.max(0, startTimelineTime - layer.startTime);
        const layerDur = Math.max(0.05, layer.endTime - layer.startTime - offsetInLayer);
        const mediaOffset = Math.min(
          Math.max(0, buf.duration - 0.05),
          (layer.trimStart ?? 0) + offsetInLayer,
        );
        try {
          src.start(now + delay, mediaOffset, Math.min(layerDur, Math.max(0.05, buf.duration - mediaOffset)));
          this.activeSources.push(src);
        } catch {
          // Ignore scheduling edge errors
        }
      }
    }

    for (const clip of audios) {
      if (clip.muted || clip.volume <= 0) continue;
      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= startTimelineTime) continue;

      const delay = Math.max(0, clip.startTime - startTimelineTime);
      const offsetInClip = Math.max(0, startTimelineTime - clip.startTime);
      const playDuration = Math.max(0.05, clip.duration - offsetInClip);
      const isSfx = clip.sourceType === 'synth' && Boolean(clip.synthId?.startsWith('sfx-'));
      const gainLevel = Math.max(0, Math.min(1.5, (clip.volume / 100) * (isSfx ? 1 : musicMaster)));
      if (gainLevel <= 0.001) continue;

      let buffer: AudioBuffer | null = null;

      if (clip.sourceType === 'synth' && clip.synthId) {
        const key = `${clip.synthId}:${Math.ceil(clip.sourceDuration)}`;
        buffer = this.synthCache.get(key) ?? null;
        if (!buffer) {
          buffer = renderSynthAudioBuffer(ctx, clip.synthId, Math.max(clip.sourceDuration, clip.duration + 1));
          this.synthCache.set(key, buffer);
        }
      } else if (clip.sourceType === 'file' && clip.src) {
        buffer = this.decodedFileCache.get(clip.src) ?? null;
        if (!buffer) {
          try {
            const resp = await fetch(clip.src);
            const arr = await resp.arrayBuffer();
            buffer = await ctx.decodeAudioData(arr);
            this.decodedFileCache.set(clip.src, buffer);
          } catch {
            buffer = null;
          }
        }
      }

      if (!buffer && options?.prepareSuspended && clip.sourceType === 'file') {
        throw new Error('Não foi possível ler a faixa de áudio: ' + clip.name);
      }
      if (!buffer) continue;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = clip.sourceType === 'synth' && !isSfx;

      const gain = ctx.createGain();
      const startAt = now + delay;
      const endAt = startAt + playDuration;

      // Apply fade-in and fade-out envelopes
      if (clip.fadeIn > 0.05 && offsetInClip < clip.fadeIn) {
        const remainFadeIn = clip.fadeIn - offsetInClip;
        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.linearRampToValueAtTime(gainLevel, startAt + Math.min(remainFadeIn, playDuration * 0.5));
      } else {
        gain.gain.setValueAtTime(gainLevel, startAt);
      }

      // Apply smooth auto-ducking envelopes during speech windows on music tracks
      if (!isSfx && autoDucking && speechWindows.length > 0) {
        const duckedGain = Math.max(0.02, gainLevel * duckFactor);
        for (const w of speechWindows) {
          const duckStart = now + Math.max(0, w.start - startTimelineTime);
          const duckEnd = now + Math.max(0, w.end - startTimelineTime);
          if (duckEnd <= startAt || duckStart >= endAt) continue;
          const clampedS = Math.max(startAt + 0.02, duckStart);
          const clampedE = Math.min(endAt - 0.02, duckEnd);
          if (clampedE > clampedS + 0.05) {
            gain.gain.setTargetAtTime(duckedGain, clampedS, 0.06);
            gain.gain.setTargetAtTime(gainLevel, clampedE, 0.12);
          }
        }
      }

      if (clip.fadeOut > 0.05 && playDuration > clip.fadeOut) {
        gain.gain.setValueAtTime(gainLevel, endAt - clip.fadeOut);
        gain.gain.linearRampToValueAtTime(0.001, endAt);
      }

      source.connect(gain);
      gain.connect(targetDest);

      const bufferOffset = (clip.trimStart + offsetInClip) % Math.max(0.1, buffer.duration);
      try {
        source.start(startAt, bufferOffset, playDuration);
        this.activeSources.push(source);
      } catch {
        // Ignore scheduling errors
      }
    }
  }

  public dispose(): void {
    this.stopAll();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
