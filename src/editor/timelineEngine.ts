import {
  AspectRatio,
  ColorAdjustments,
  ComputedClipSpan,
  Keyframe,
  KeyframeEasing,
  KeyframeValues,
  LayerTrack,
  OverlayLayer,
  TransitionType,
  VideoClip,
  VideoProject,
} from './types';

export const MIN_CLIP_DURATION = 0.3;
export const KEYFRAME_TIME_TOLERANCE = 0.15;

export function getClipEffectiveDuration(clip: VideoClip): number {
  const raw = Math.max(0.1, clip.trimEnd - clip.trimStart);
  const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
  return Math.max(MIN_CLIP_DURATION, Number((raw / speed).toFixed(3)));
}

export function computeClipSpans(clips: VideoClip[]): ComputedClipSpan[] {
  let cursor = 0;
  return clips.map((clip, index) => {
    const effectiveDuration = getClipEffectiveDuration(clip);
    const timelineStart = Number(cursor.toFixed(3));
    const timelineEnd = Number((cursor + effectiveDuration).toFixed(3));
    cursor = timelineEnd;
    return {
      clip,
      index,
      timelineStart,
      timelineEnd,
      effectiveDuration,
    };
  });
}

export function getProjectDuration(project: VideoProject): number {
  const spans = computeClipSpans(project.clips);
  const videoEnd = spans.length > 0 ? spans[spans.length - 1].timelineEnd : 0;
  const layerEnd = (project.overlayLayers ?? []).reduce((max, l) => Math.max(max, l.endTime), 0);
  const textEnd = project.texts.reduce((max, t) => Math.max(max, t.endTime), 0);
  const subEnd = (project.subtitles ?? []).reduce((max, s) => Math.max(max, s.endTime), 0);
  const stickerEnd = project.stickers.reduce((max, s) => Math.max(max, s.endTime), 0);
  const audioEnd = project.audios.reduce((max, a) => Math.max(max, a.startTime + a.duration), 0);
  return Number(Math.max(videoEnd, layerEnd, textEnd, subEnd, stickerEnd, audioEnd, 0).toFixed(3));
}

export interface PlaybackFrameState {
  currentSpan: ComputedClipSpan | null;
  currentMediaTime: number;
  currentProgress: number; // 0..1 within clip
  nextSpan: ComputedClipSpan | null;
  nextMediaTime: number;
  transitionType: TransitionType;
  transitionProgress: number; // 0 = fully current, 1 = fully next
}

export function resolveFrameAtTime(clips: VideoClip[], time: number): PlaybackFrameState {
  const spans = computeClipSpans(clips);
  if (spans.length === 0) {
    return {
      currentSpan: null,
      currentMediaTime: 0,
      currentProgress: 0,
      nextSpan: null,
      nextMediaTime: 0,
      transitionType: 'none',
      transitionProgress: 0,
    };
  }

  const clampedTime = Math.max(0, Math.min(time, spans[spans.length - 1].timelineEnd));

  let activeIdx = spans.length - 1;
  for (let i = 0; i < spans.length; i++) {
    if (clampedTime < spans[i].timelineEnd || i === spans.length - 1) {
      activeIdx = i;
      break;
    }
  }

  const currentSpan = spans[activeIdx];
  const elapsedInClip = Math.max(0, clampedTime - currentSpan.timelineStart);
  const currentProgress =
    currentSpan.effectiveDuration > 0
      ? Math.min(1, elapsedInClip / currentSpan.effectiveDuration)
      : 0;
  const currentMediaTime = Math.min(
    currentSpan.clip.trimEnd,
    currentSpan.clip.trimStart + elapsedInClip * currentSpan.clip.speed,
  );

  // Check outgoing transition into next clip
  const nextSpan = activeIdx + 1 < spans.length ? spans[activeIdx + 1] : null;
  let transitionType: TransitionType = 'none';
  let transitionProgress = 0;
  let nextMediaTime = 0;

  if (nextSpan && currentSpan.clip.transitionOut !== 'none') {
    const maxTrans = Math.min(
      currentSpan.clip.transitionDuration,
      currentSpan.effectiveDuration * 0.45,
      nextSpan.effectiveDuration * 0.45,
    );
    const timeRemaining = currentSpan.timelineEnd - clampedTime;
    if (maxTrans > 0.05 && timeRemaining <= maxTrans) {
      transitionType = currentSpan.clip.transitionOut;
      transitionProgress = Math.max(0, Math.min(1, 1 - timeRemaining / maxTrans));
      nextMediaTime = nextSpan.clip.trimStart + transitionProgress * maxTrans * nextSpan.clip.speed;
    }
  }

  return {
    currentSpan,
    currentMediaTime,
    currentProgress,
    nextSpan,
    nextMediaTime,
    transitionType,
    transitionProgress,
  };
}

export function splitClipAtTime(
  clips: VideoClip[],
  playheadTime: number,
  generateId: () => string,
): { clips: VideoClip[]; splitClipId: string | null } {
  const spans = computeClipSpans(clips);
  const target = spans.find(
    (s) => playheadTime > s.timelineStart + MIN_CLIP_DURATION && playheadTime < s.timelineEnd - MIN_CLIP_DURATION,
  );
  if (!target) {
    return { clips, splitClipId: null };
  }

  const { clip, index, timelineStart } = target;
  const offsetTimeline = playheadTime - timelineStart;
  const splitSourcePoint = Number((clip.trimStart + offsetTimeline * clip.speed).toFixed(3));

  const existingKfs = clip.keyframes ?? [];
  const firstKfs = existingKfs
    .filter((kf) => kf.time <= offsetTimeline + 0.001)
    .map((kf) => ({ ...kf }));
  const secondKfs = existingKfs
    .filter((kf) => kf.time > offsetTimeline + 0.001)
    .map((kf) => ({
      ...kf,
      id: generateId(),
      time: Number(Math.max(0, kf.time - offsetTimeline).toFixed(2)),
    }));

  const firstHalf: VideoClip = {
    ...clip,
    trimEnd: splitSourcePoint,
    transitionOut: 'none',
    keyframes: firstKfs.length > 0 ? firstKfs : undefined,
  };

  const secondId = generateId();
  const secondHalf: VideoClip = {
    ...clip,
    id: secondId,
    name: clip.name.endsWith(' (2)') ? clip.name : `${clip.name} (2)`,
    trimStart: splitSourcePoint,
    filters: { ...clip.filters },
    keyframes: secondKfs.length > 0 ? secondKfs : undefined,
  };

  const updated = [...clips.slice(0, index), firstHalf, secondHalf, ...clips.slice(index + 1)];
  return { clips: updated, splitClipId: secondId };
}

export function trimClipBounds(
  clip: VideoClip,
  newTrimStart: number,
  newTrimEnd: number,
): VideoClip {
  const minRaw = Number((MIN_CLIP_DURATION * clip.speed).toFixed(2));
  const clampedStart = Number(
    Math.max(0, Math.min(newTrimStart, clip.sourceDuration - minRaw)).toFixed(2),
  );
  const clampedEnd = Number(
    Math.max(clampedStart + minRaw, Math.min(newTrimEnd, clip.sourceDuration)).toFixed(2),
  );
  return {
    ...clip,
    trimStart: clampedStart,
    trimEnd: clampedEnd,
  };
}

export function reorderClips(clips: VideoClip[], fromIndex: number, toIndex: number): VideoClip[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= clips.length ||
    toIndex >= clips.length ||
    fromIndex === toIndex
  ) {
    return clips;
  }
  const next = [...clips];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function duplicateClip(
  clips: VideoClip[],
  clipId: string,
  generateId: () => string,
): { clips: VideoClip[]; newId: string | null } {
  const idx = clips.findIndex((c) => c.id === clipId);
  if (idx === -1) return { clips, newId: null };
  const source = clips[idx];
  const newId = generateId();
  const copy: VideoClip = {
    ...source,
    id: newId,
    name: `${source.name} cópia`,
    filters: { ...source.filters },
    keyframes: source.keyframes?.map((kf) => ({ ...kf, id: generateId() })),
  };
  return {
    clips: [...clips.slice(0, idx + 1), copy, ...clips.slice(idx + 1)],
    newId,
  };
}

export function buildCssFilterString(adj: ColorAdjustments): string {
  const brightness = Math.max(0.2, 1 + adj.brightness / 100);
  const contrast = Math.max(0.2, 1 + adj.contrast / 100);
  const saturate = Math.max(0, 1 + adj.saturation / 100);
  const sepia = adj.warmth > 0 ? (adj.warmth / 100) * 0.45 : 0;
  const hueRotate = adj.warmth < 0 ? Math.round((adj.warmth / 50) * 18) : 0;

  const parts = [
    `brightness(${brightness.toFixed(2)})`,
    `contrast(${contrast.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
  ];
  if (sepia > 0.01) parts.push(`sepia(${sepia.toFixed(2)})`);
  if (hueRotate !== 0) parts.push(`hue-rotate(${hueRotate}deg)`);
  return parts.join(' ');
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function getCanvasDimensions(
  ratio: AspectRatio,
  quality: '720p' | '1080p' = '720p',
): { width: number; height: number } {
  const base = quality === '1080p' ? 1080 : 720;
  switch (ratio) {
    case '9:16':
      return { width: base, height: Math.round((base * 16) / 9) };
    case '16:9':
      return { width: Math.round((base * 16) / 9), height: base };
    case '1:1':
      return { width: base, height: base };
    case '4:5':
      return { width: base, height: Math.round((base * 5) / 4) };
  }
}

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T, maxSize = 40): HistoryStack<T> {
  const nextPast = [...stack.past, stack.present].slice(-maxSize);
  return {
    past: nextPast,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
  };
}

export function formatBulletLines(
  content: string,
  listStyle: 'none' | 'dot' | 'check' | 'number' | 'arrow' = 'none',
): { marker: string; text: string }[] {
  const rawLines = content.split('\n');
  if (listStyle === 'none') {
    return rawLines.map((line) => ({ marker: '', text: line }));
  }

  const nonEmpty = rawLines.filter((l) => l.trim().length > 0);
  const lines = nonEmpty.length > 0 ? nonEmpty : [''];
  return lines.map((line, idx) => {
    const clean = line.trim();
    switch (listStyle) {
      case 'dot':
        return { marker: '•', text: clean };
      case 'check':
        return { marker: '✓', text: clean };
      case 'number':
        return { marker: `${idx + 1}.`, text: clean };
      case 'arrow':
        return { marker: '→', text: clean };
    }
  });
}

export function getVisibleBulletCount(
  totalItems: number,
  elapsed: number,
  duration: number,
  stagger: boolean,
): number {
  if (!stagger || totalItems <= 1) return totalItems;
  const revealWindow = Math.max(0.4, Math.min(duration * 0.72, totalItems * 0.7));
  const step = revealWindow / totalItems;
  const count = Math.floor(Math.max(0, elapsed) / step) + 1;
  return Math.max(1, Math.min(totalItems, count));
}

export function createFreezeFrameClip(
  clips: VideoClip[],
  playheadTime: number,
  generateId: () => string,
  freezeDuration = 2.5,
): { clips: VideoClip[]; freezeId: string | null } {
  const frame = resolveFrameAtTime(clips, playheadTime);
  if (!frame.currentSpan) {
    return { clips, freezeId: null };
  }

  const { clip, index } = frame.currentSpan;
  const freezeId = generateId();
  const freezeClip: VideoClip = {
    ...clip,
    id: freezeId,
    name: `${clip.name} (Congelado)`,
    trimStart: 0,
    trimEnd: freezeDuration,
    sourceDuration: Math.max(10, freezeDuration),
    speed: 1,
    muted: true,
    kenBurns: 'none',
    freezeFrameTime: clip.kind === 'video' ? Number(frame.currentMediaTime.toFixed(2)) : undefined,
    filters: { ...clip.filters },
    transitionOut: 'none',
  };

  // If playhead is strictly inside the clip, split it and insert freeze in between; otherwise insert right after
  const splitRes = splitClipAtTime(clips, playheadTime, generateId);
  if (splitRes.splitClipId) {
    const updated = [
      ...splitRes.clips.slice(0, index + 1),
      freezeClip,
      ...splitRes.clips.slice(index + 1),
    ];
    return { clips: updated, freezeId };
  }

  const updated = [...clips.slice(0, index + 1), freezeClip, ...clips.slice(index + 1)];
  return { clips: updated, freezeId };
}

// ============================================================================
// KEYFRAME ENGINE (CRUD + LINEAR / EASE-IN-OUT INTERPOLATION)
// ============================================================================

export function findKeyframeAtTime(
  keyframes: Keyframe[] | undefined,
  localTime: number,
  tolerance = KEYFRAME_TIME_TOLERANCE,
): Keyframe | null {
  if (!keyframes || keyframes.length === 0) return null;
  let best: Keyframe | null = null;
  let bestDist = Infinity;
  for (const kf of keyframes) {
    const dist = Math.abs(kf.time - localTime);
    if (dist <= tolerance && dist < bestDist) {
      best = kf;
      bestDist = dist;
    }
  }
  return best;
}

export function upsertKeyframe(
  keyframes: Keyframe[] | undefined,
  localTime: number,
  values: KeyframeValues,
  easing: KeyframeEasing,
  generateId: () => string,
  tolerance = KEYFRAME_TIME_TOLERANCE,
): Keyframe[] {
  const safeTime = Math.max(0, Number(localTime.toFixed(2)));
  const list = keyframes ? keyframes.map((k) => ({ ...k })) : [];
  const match = findKeyframeAtTime(list, safeTime, tolerance);

  if (match) {
    return list
      .map((kf) => (kf.id === match.id ? { ...kf, ...values, easing } : kf))
      .sort((a, b) => a.time - b.time);
  }

  const created: Keyframe = {
    id: generateId(),
    time: safeTime,
    easing,
    ...values,
  };
  return [...list, created].sort((a, b) => a.time - b.time);
}

export function removeKeyframeAtTime(
  keyframes: Keyframe[] | undefined,
  localTime: number,
  tolerance = KEYFRAME_TIME_TOLERANCE,
): Keyframe[] {
  if (!keyframes || keyframes.length === 0) return [];
  const match = findKeyframeAtTime(keyframes, localTime, tolerance);
  if (!match) return keyframes;
  return keyframes.filter((kf) => kf.id !== match.id);
}

export function removeKeyframeById(
  keyframes: Keyframe[] | undefined,
  keyframeId: string,
): Keyframe[] {
  if (!keyframes || keyframes.length === 0) return [];
  return keyframes.filter((kf) => kf.id !== keyframeId);
}

export function interpolateKeyframes(
  keyframes: Keyframe[] | undefined,
  localTime: number,
  defaults: Required<KeyframeValues>,
): Required<KeyframeValues> {
  if (!keyframes || keyframes.length === 0) {
    return { ...defaults };
  }

  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  const t = Math.max(0, localTime);

  if (sorted.length === 1 || t <= sorted[0].time) {
    const kf = sorted[0];
    return {
      x: kf.x ?? defaults.x,
      y: kf.y ?? defaults.y,
      scale: kf.scale ?? defaults.scale,
      rotation: kf.rotation ?? defaults.rotation,
      opacity: kf.opacity ?? defaults.opacity,
      effectIntensity: kf.effectIntensity ?? defaults.effectIntensity,
    };
  }

  const last = sorted[sorted.length - 1];
  if (t >= last.time) {
    return {
      x: last.x ?? defaults.x,
      y: last.y ?? defaults.y,
      scale: last.scale ?? defaults.scale,
      rotation: last.rotation ?? defaults.rotation,
      opacity: last.opacity ?? defaults.opacity,
      effectIntensity: last.effectIntensity ?? defaults.effectIntensity,
    };
  }

  let prev = sorted[0];
  let next = sorted[1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (t >= sorted[i].time && t <= sorted[i + 1].time) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.time - prev.time);
  const rawU = Math.max(0, Math.min(1, (t - prev.time) / span));
  const easeU = next.easing === 'ease-in-out' ? rawU * rawU * (3 - 2 * rawU) : rawU;

  const lerp = (a: number, b: number) => Number((a + (b - a) * easeU).toFixed(4));

  return {
    x: lerp(prev.x ?? defaults.x, next.x ?? defaults.x),
    y: lerp(prev.y ?? defaults.y, next.y ?? defaults.y),
    scale: lerp(prev.scale ?? defaults.scale, next.scale ?? defaults.scale),
    rotation: lerp(prev.rotation ?? defaults.rotation, next.rotation ?? defaults.rotation),
    opacity: lerp(prev.opacity ?? defaults.opacity, next.opacity ?? defaults.opacity),
    effectIntensity: lerp(
      prev.effectIntensity ?? defaults.effectIntensity,
      next.effectIntensity ?? defaults.effectIntensity,
    ),
  };
}

// ============================================================================
// CUSTOM LAYER TRACKS ENGINE (CREATE / DELETE / REORDER)
// ============================================================================

export function createLayerTrack(
  tracks: LayerTrack[] | undefined,
  generateId: () => string,
  customName?: string,
): { tracks: LayerTrack[]; track: LayerTrack } {
  const existing = tracks ?? [];
  let num = existing.length + 1;
  const usedNames = new Set(existing.map((t) => t.name.toLowerCase()));
  while (!customName && usedNames.has(`camada ${num}`)) {
    num += 1;
  }
  const track: LayerTrack = {
    id: generateId(),
    name: customName?.trim() || `Camada ${num}`,
    visible: true,
  };
  return {
    tracks: [...existing, track],
    track,
  };
}

export function deleteLayerTrack(
  tracks: LayerTrack[] | undefined,
  overlayLayers: OverlayLayer[] | undefined,
  trackId: string,
): { tracks: LayerTrack[]; overlayLayers: OverlayLayer[] } {
  return {
    tracks: (tracks ?? []).filter((t) => t.id !== trackId),
    overlayLayers: (overlayLayers ?? []).filter((l) => l.trackId !== trackId),
  };
}

export function moveLayerTrack(
  tracks: LayerTrack[] | undefined,
  trackId: string,
  direction: -1 | 1,
): LayerTrack[] {
  const list = tracks ? [...tracks] : [];
  const idx = list.findIndex((t) => t.id === trackId);
  if (idx === -1) return list;
  const nextIdx = idx + direction;
  if (nextIdx < 0 || nextIdx >= list.length) return list;
  const [moved] = list.splice(idx, 1);
  list.splice(nextIdx, 0, moved);
  return list;
}

// ============================================================================
// CAPCUT-STYLE TIMELINE DRAG & EDGE-TRIM + PIP RESIZE MATH
// ============================================================================

export function moveTimedRange(
  startTime: number,
  endTime: number,
  deltaSeconds: number,
): { startTime: number; endTime: number } {
  const duration = Math.max(MIN_CLIP_DURATION, Number((endTime - startTime).toFixed(2)));
  const nextStart = Math.max(0, Number((startTime + deltaSeconds).toFixed(2)));
  const nextEnd = Number((nextStart + duration).toFixed(2));
  return { startTime: nextStart, endTime: nextEnd };
}

export function resizeTimedRangeEdge(
  startTime: number,
  endTime: number,
  edge: 'left' | 'right',
  deltaSeconds: number,
  maxDuration = 120,
): { startTime: number; endTime: number } {
  if (edge === 'right') {
    const minEnd = startTime + MIN_CLIP_DURATION;
    const maxEnd = startTime + maxDuration;
    const nextEnd = Number(Math.max(minEnd, Math.min(endTime + deltaSeconds, maxEnd)).toFixed(2));
    return { startTime, endTime: nextEnd };
  }
  const minStart = Math.max(0, endTime - maxDuration);
  const maxStart = Math.max(0, endTime - MIN_CLIP_DURATION);
  const nextStart = Number(Math.max(minStart, Math.min(startTime + deltaSeconds, maxStart)).toFixed(2));
  return { startTime: nextStart, endTime };
}

export function moveOverlayLayerTime(layer: OverlayLayer, deltaSeconds: number): OverlayLayer {
  const { startTime, endTime } = moveTimedRange(layer.startTime, layer.endTime, deltaSeconds);
  return {
    ...layer,
    startTime,
    endTime,
  };
}

export function resizeOverlayLayerEdge(
  layer: OverlayLayer,
  edge: 'left' | 'right',
  deltaSeconds: number,
  maxImageDuration = 120,
): OverlayLayer {
  const currentTrimStart = Math.max(0, layer.trimStart ?? 0);
  const hasBoundedVideo =
    layer.kind === 'video' &&
    typeof layer.sourceDuration === 'number' &&
    Number.isFinite(layer.sourceDuration) &&
    layer.sourceDuration > MIN_CLIP_DURATION;

  if (edge === 'right') {
    const maxDur = hasBoundedVideo
      ? Math.max(MIN_CLIP_DURATION, layer.sourceDuration! - currentTrimStart)
      : maxImageDuration;
    const minEnd = layer.startTime + MIN_CLIP_DURATION;
    const maxEnd = layer.startTime + maxDur;
    const nextEnd = Number(Math.max(minEnd, Math.min(layer.endTime + deltaSeconds, maxEnd)).toFixed(2));
    return {
      ...layer,
      endTime: nextEnd,
    };
  }

  // Left edge trim
  if (layer.kind === 'video') {
    // Shifting left edge changes both startTime and trimStart in lockstep so audio/video stay aligned
    const maxLeftPull = -Math.min(layer.startTime, currentTrimStart);
    const maxRightPush = Math.max(0, layer.endTime - layer.startTime - MIN_CLIP_DURATION);
    const appliedDelta = Number(Math.max(maxLeftPull, Math.min(deltaSeconds, maxRightPush)).toFixed(2));
    const nextStart = Number(Math.max(0, layer.startTime + appliedDelta).toFixed(2));
    const nextTrimStart = Number(Math.max(0, currentTrimStart + appliedDelta).toFixed(2));
    return {
      ...layer,
      startTime: nextStart,
      trimStart: nextTrimStart,
    };
  }

  const { startTime } = resizeTimedRangeEdge(
    layer.startTime,
    layer.endTime,
    'left',
    deltaSeconds,
    maxImageDuration,
  );
  return {
    ...layer,
    startTime,
  };
}

export function resizeClipEdge(
  clip: VideoClip,
  edge: 'left' | 'right',
  deltaTimelineSeconds: number,
  maxImageDuration = 120,
): VideoClip {
  const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
  const deltaSource = deltaTimelineSeconds * speed;
  const minRaw = Number((MIN_CLIP_DURATION * speed).toFixed(2));
  const isExtendableStill = clip.kind === 'image' || clip.freezeFrameTime !== undefined;

  if (isExtendableStill) {
    if (edge === 'right') {
      const nextTrimEnd = Number(
        Math.max(
          clip.trimStart + minRaw,
          Math.min(clip.trimStart + maxImageDuration, clip.trimEnd + deltaSource),
        ).toFixed(2),
      );
      return {
        ...clip,
        trimEnd: nextTrimEnd,
        sourceDuration: Number(Math.max(clip.sourceDuration, nextTrimEnd).toFixed(2)),
      };
    }

    // Left edge on an image/freeze clip: pull right shortens, pull left restores trimStart or extends duration
    if (deltaSource < 0 && clip.trimStart <= 0.001) {
      const nextTrimEnd = Number(
        Math.min(maxImageDuration, clip.trimEnd + Math.abs(deltaSource)).toFixed(2),
      );
      return {
        ...clip,
        trimStart: 0,
        trimEnd: nextTrimEnd,
        sourceDuration: Number(Math.max(clip.sourceDuration, nextTrimEnd).toFixed(2)),
      };
    }
    const nextTrimStart = Number(
      Math.max(0, Math.min(clip.trimEnd - minRaw, clip.trimStart + deltaSource)).toFixed(2),
    );
    return {
      ...clip,
      trimStart: nextTrimStart,
    };
  }

  // Video clip: strictly clamp within [0, sourceDuration]
  if (edge === 'right') {
    return trimClipBounds(clip, clip.trimStart, clip.trimEnd + deltaSource);
  }
  return trimClipBounds(clip, clip.trimStart + deltaSource, clip.trimEnd);
}

export function computeScaleFromCornerDrag(
  centerX: number,
  centerY: number,
  startClientX: number,
  startClientY: number,
  currentClientX: number,
  currentClientY: number,
  startScale: number,
  minScale = 0.2,
  maxScale = 2.5,
): number {
  const startDist = Math.max(12, Math.hypot(startClientX - centerX, startClientY - centerY));
  const currentDist = Math.max(4, Math.hypot(currentClientX - centerX, currentClientY - centerY));
  const ratio = currentDist / startDist;
  const clamped = Math.max(minScale, Math.min(maxScale, startScale * ratio));
  return Number(clamped.toFixed(2));
}



