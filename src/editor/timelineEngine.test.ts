import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCssFilterString,
  computeClipSpans,
  createHistory,
  duplicateClip,
  formatTimecode,
  getCanvasDimensions,
  getClipEffectiveDuration,
  getProjectDuration,
  pushHistory,
  redoHistory,
  reorderClips,
  resolveFrameAtTime,
  splitClipAtTime,
  trimClipBounds,
  undoHistory,
} from './timelineEngine';
import { createDemoProject, DEFAULT_FILTERS } from './presets';
import { VideoClip } from './types';

function makeClip(overrides: Partial<VideoClip> = {}): VideoClip {
  return {
    id: 'c1',
    name: 'Clipe 1',
    kind: 'video',
    src: '/sample.mp4',
    sourceDuration: 10,
    trimStart: 0,
    trimEnd: 4,
    speed: 1,
    volume: 100,
    muted: false,
    rotation: 0,
    flipH: false,
    scale: 1,
    fitMode: 'cover',
    kenBurns: 'none',
    filters: { ...DEFAULT_FILTERS },
    transitionOut: 'none',
    transitionDuration: 0.5,
    ...overrides,
  };
}

test('computeClipSpans accounts for speed and accumulates contiguous offsets', () => {
  const clips = [
    makeClip({ id: 'a', trimStart: 0, trimEnd: 4, speed: 2 }), // 2s
    makeClip({ id: 'b', trimStart: 1, trimEnd: 4, speed: 1 }), // 3s
  ];
  const spans = computeClipSpans(clips);
  assert.equal(spans.length, 2);
  assert.equal(spans[0].effectiveDuration, 2);
  assert.equal(spans[0].timelineStart, 0);
  assert.equal(spans[0].timelineEnd, 2);
  assert.equal(spans[1].timelineStart, 2);
  assert.equal(spans[1].timelineEnd, 5);
});

test('getProjectDuration returns max across video, text, sticker, and audio tracks', () => {
  const project = createDemoProject();
  assert.equal(getProjectDuration(project), 13);
  project.texts[0].endTime = 16.5;
  assert.equal(getProjectDuration(project), 16.5);
});

test('resolveFrameAtTime resolves active clip, media time with speed, and transition progress', () => {
  const clips = [
    makeClip({
      id: 'a',
      trimStart: 1,
      trimEnd: 5,
      speed: 1,
      transitionOut: 'fade',
      transitionDuration: 1,
    }),
    makeClip({ id: 'b', trimStart: 0, trimEnd: 4, speed: 1 }),
  ];

  // Midpoint of first clip (no transition yet)
  const mid = resolveFrameAtTime(clips, 1.5);
  assert.equal(mid.currentSpan?.clip.id, 'a');
  assert.equal(mid.currentMediaTime, 2.5);
  assert.equal(mid.transitionType, 'none');
  assert.equal(mid.transitionProgress, 0);

  // Inside outgoing transition (last 1s of clip a: 3.0 -> 4.0)
  const trans = resolveFrameAtTime(clips, 3.5);
  assert.equal(trans.currentSpan?.clip.id, 'a');
  assert.equal(trans.nextSpan?.clip.id, 'b');
  assert.equal(trans.transitionType, 'fade');
  assert.ok(Math.abs(trans.transitionProgress - 0.5) < 0.01);

  // Inside second clip
  const second = resolveFrameAtTime(clips, 5.2);
  assert.equal(second.currentSpan?.clip.id, 'b');
  assert.ok(Math.abs(second.currentMediaTime - 1.2) < 0.01);
});

test('splitClipAtTime splits a clip cleanly preserving total duration and rejecting edge splits', () => {
  const clips = [makeClip({ id: 'a', trimStart: 0, trimEnd: 6, speed: 1 })];
  let seq = 0;
  const genId = () => `split-${++seq}`;

  // Too close to edge -> no split
  const edgeRes = splitClipAtTime(clips, 0.1, genId);
  assert.equal(edgeRes.splitClipId, null);
  assert.equal(edgeRes.clips.length, 1);

  // Valid split at 2.5s
  const validRes = splitClipAtTime(clips, 2.5, genId);
  assert.equal(validRes.splitClipId, 'split-1');
  assert.equal(validRes.clips.length, 2);
  assert.equal(validRes.clips[0].trimEnd, 2.5);
  assert.equal(validRes.clips[1].trimStart, 2.5);
  assert.equal(validRes.clips[1].trimEnd, 6);
  assert.equal(
    getClipEffectiveDuration(validRes.clips[0]) + getClipEffectiveDuration(validRes.clips[1]),
    6,
  );
});

test('trimClipBounds enforces source boundaries and minimum duration', () => {
  const clip = makeClip({ sourceDuration: 8, trimStart: 0, trimEnd: 8, speed: 1 });
  const trimmed = trimClipBounds(clip, -2, 12);
  assert.equal(trimmed.trimStart, 0);
  assert.equal(trimmed.trimEnd, 8);

  const tooShort = trimClipBounds(clip, 4, 4.05);
  assert.ok(Number((tooShort.trimEnd - tooShort.trimStart).toFixed(2)) >= 0.3);
});

test('reorderClips and duplicateClip update clip ordering without mutating original array', () => {
  const clips = [makeClip({ id: '1' }), makeClip({ id: '2' }), makeClip({ id: '3' })];
  const reordered = reorderClips(clips, 0, 2);
  assert.deepEqual(
    reordered.map((c) => c.id),
    ['2', '3', '1'],
  );
  assert.deepEqual(
    clips.map((c) => c.id),
    ['1', '2', '3'],
  );

  const dup = duplicateClip(clips, '2', () => '2-copy');
  assert.equal(dup.newId, '2-copy');
  assert.deepEqual(
    dup.clips.map((c) => c.id),
    ['1', '2', '2-copy', '3'],
  );
});

test('history stack supports push, undo, redo, and clears future on new push', () => {
  let h = createHistory(1);
  h = pushHistory(h, 2);
  h = pushHistory(h, 3);
  assert.equal(h.present, 3);

  h = undoHistory(h);
  assert.equal(h.present, 2);
  h = redoHistory(h);
  assert.equal(h.present, 3);

  h = undoHistory(h);
  h = pushHistory(h, 99);
  assert.equal(h.present, 99);
  assert.equal(h.future.length, 0);
});

test('formatTimecode, buildCssFilterString, and getCanvasDimensions format accurately', () => {
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(65.47), '01:05.4');
  assert.deepEqual(getCanvasDimensions('9:16', '720p'), { width: 720, height: 1280 });
  assert.deepEqual(getCanvasDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getCanvasDimensions('1:1', '720p'), { width: 720, height: 720 });
  const filterStr = buildCssFilterString({ ...DEFAULT_FILTERS, brightness: 10, warmth: -25 });
  assert.match(filterStr, /brightness\(1\.10\)/);
  assert.match(filterStr, /hue-rotate\(-9deg\)/);
});

test('formatBulletLines and getVisibleBulletCount handle bullet styles and staggered reveal', async () => {
  const { formatBulletLines, getVisibleBulletCount } = await import('./timelineEngine');
  const checks = formatBulletLines('Passo um\nPasso dois\nPasso três', 'check');
  assert.deepEqual(checks, [
    { marker: '✓', text: 'Passo um' },
    { marker: '✓', text: 'Passo dois' },
    { marker: '✓', text: 'Passo três' },
  ]);

  const nums = formatBulletLines('Abrir\nEditar', 'number');
  assert.deepEqual(nums, [
    { marker: '1.', text: 'Abrir' },
    { marker: '2.', text: 'Editar' },
  ]);

  assert.equal(getVisibleBulletCount(3, 0.05, 4, true), 1);
  assert.equal(getVisibleBulletCount(3, 3.5, 4, true), 3);
  assert.equal(getVisibleBulletCount(3, 0.05, 4, false), 3);
});

test('createFreezeFrameClip splits and inserts a frozen frame at playhead', async () => {
  const { createFreezeFrameClip } = await import('./timelineEngine');
  const clips = [makeClip({ id: 'v1', kind: 'video', trimStart: 0, trimEnd: 6, speed: 1 })];
  let i = 0;
  const res = createFreezeFrameClip(clips, 2.5, () => `gen-${++i}`, 2.5);
  assert.ok(res.freezeId);
  assert.equal(res.clips.length, 3);
  assert.equal(res.clips[1].id, res.freezeId);
  assert.equal(res.clips[1].freezeFrameTime, 2.5);
  assert.equal(res.clips[1].muted, true);
});

test('upsertKeyframe, findKeyframeAtTime, and removeKeyframeAtTime manage sorted keyframes with tolerance', async () => {
  const { upsertKeyframe, findKeyframeAtTime, removeKeyframeAtTime } = await import('./timelineEngine');
  let seq = 0;
  const gen = () => `kf-${++seq}`;

  let kfs = upsertKeyframe([], 2.0, { scale: 1.4, x: 0.7 }, 'ease-in-out', gen);
  kfs = upsertKeyframe(kfs, 0.0, { scale: 1.0, x: 0.3 }, 'linear', gen);
  assert.equal(kfs.length, 2);
  assert.equal(kfs[0].time, 0);
  assert.equal(kfs[1].time, 2);

  // Updating within tolerance (0.15s) merges instead of duplicating
  kfs = upsertKeyframe(kfs, 1.95, { scale: 1.6 }, 'ease-in-out', gen);
  assert.equal(kfs.length, 2);
  assert.equal(kfs[1].scale, 1.6);
  assert.equal(kfs[1].x, 0.7);

  assert.equal(findKeyframeAtTime(kfs, 2.05)?.id, kfs[1].id);
  assert.equal(findKeyframeAtTime(kfs, 1.0), null);

  kfs = removeKeyframeAtTime(kfs, 0.05);
  assert.equal(kfs.length, 1);
  assert.equal(kfs[0].time, 2);
});

test('interpolateKeyframes computes exact linear and smooth ease-in-out values with clamping', async () => {
  const { interpolateKeyframes } = await import('./timelineEngine');
  const defaults = { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1, effectIntensity: 65 };

  // Linear interpolation
  const linearKfs = [
    { id: 'k1', time: 1, x: 0.2, y: 0.5, scale: 1, rotation: 0, opacity: 0.4, effectIntensity: 20, easing: 'linear' as const },
    { id: 'k2', time: 3, x: 0.8, y: 0.5, scale: 2, rotation: 90, opacity: 1.0, effectIntensity: 100, easing: 'linear' as const },
  ];

  // Before first keyframe clamps to first
  const before = interpolateKeyframes(linearKfs, 0.2, defaults);
  assert.equal(before.x, 0.2);
  assert.equal(before.scale, 1);

  // Midpoint (t=2 -> u=0.5)
  const mid = interpolateKeyframes(linearKfs, 2.0, defaults);
  assert.ok(Math.abs(mid.x - 0.5) < 0.001);
  assert.ok(Math.abs(mid.scale - 1.5) < 0.001);
  assert.ok(Math.abs(mid.rotation - 45) < 0.001);
  assert.ok(Math.abs(mid.effectIntensity - 60) < 0.001);

  // Quarter point linear vs ease-in-out (u=0.25 -> smoothstep = 0.15625)
  const quarterLin = interpolateKeyframes(linearKfs, 1.5, defaults);
  assert.ok(Math.abs(quarterLin.scale - 1.25) < 0.001);

  const smoothKfs = [
    { ...linearKfs[0] },
    { ...linearKfs[1], easing: 'ease-in-out' as const },
  ];
  const quarterSmooth = interpolateKeyframes(smoothKfs, 1.5, defaults);
  assert.ok(Math.abs(quarterSmooth.scale - 1.1563) < 0.001);

  // After last keyframe clamps to last
  const after = interpolateKeyframes(linearKfs, 5.0, defaults);
  assert.equal(after.scale, 2);
  assert.equal(after.opacity, 1);
});

test('createLayerTrack, moveLayerTrack, and deleteLayerTrack manage custom layers and cascade overlay deletion', async () => {
  const { createLayerTrack, deleteLayerTrack, moveLayerTrack } = await import('./timelineEngine');
  let seq = 0;
  const gen = () => `trk-${++seq}`;

  const r1 = createLayerTrack([], gen);
  const r2 = createLayerTrack(r1.tracks, gen);
  assert.equal(r2.tracks.length, 2);
  assert.equal(r2.tracks[0].name, 'Camada 1');
  assert.equal(r2.tracks[1].name, 'Camada 2');

  const moved = moveLayerTrack(r2.tracks, r2.track.id, -1);
  assert.equal(moved[0].id, r2.track.id);

  const overlays = [
    {
      id: 'ov1',
      trackId: r1.track.id,
      name: 'Logo',
      kind: 'color-card' as const,
      color: '#FF4F38',
      startTime: 0,
      endTime: 3,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotation: 0,
      opacity: 1,
    },
    {
      id: 'ov2',
      trackId: r2.track.id,
      name: 'Foto PiP',
      kind: 'image' as const,
      src: '/demo.png',
      startTime: 1,
      endTime: 4,
      x: 0.7,
      y: 0.3,
      scale: 0.6,
      rotation: 0,
      opacity: 1,
    },
  ];

  const afterDelete = deleteLayerTrack(moved, overlays, r1.track.id);
  assert.equal(afterDelete.tracks.length, 1);
  assert.equal(afterDelete.tracks[0].id, r2.track.id);
  assert.equal(afterDelete.overlayLayers.length, 1);
  assert.equal(afterDelete.overlayLayers[0].id, 'ov2');
});

test('moveOverlayLayerTime shifts start and end preserving duration and clamping at 0', async () => {
  const { moveOverlayLayerTime } = await import('./timelineEngine');
  const layer = {
    id: 'l1',
    trackId: 't1',
    name: 'Foto',
    kind: 'image' as const,
    startTime: 2,
    endTime: 6,
    x: 0.5,
    y: 0.5,
    scale: 1,
    rotation: 0,
    opacity: 1,
  };

  const movedRight = moveOverlayLayerTime(layer, 3.5);
  assert.equal(movedRight.startTime, 5.5);
  assert.equal(movedRight.endTime, 9.5);

  const movedPastZero = moveOverlayLayerTime(layer, -5);
  assert.equal(movedPastZero.startTime, 0);
  assert.equal(movedPastZero.endTime, 4);
});

test('resizeOverlayLayerEdge extends/shortens image layers freely and respects video sourceDuration & trimStart', async () => {
  const { resizeOverlayLayerEdge } = await import('./timelineEngine');
  const imgLayer = {
    id: 'img1',
    trackId: 't1',
    name: 'Logo',
    kind: 'image' as const,
    startTime: 2,
    endTime: 5,
    x: 0.5,
    y: 0.5,
    scale: 1,
    rotation: 0,
    opacity: 1,
  };

  // Image right edge can grow freely beyond initial length
  const extendedRight = resizeOverlayLayerEdge(imgLayer, 'right', 15);
  assert.equal(extendedRight.startTime, 2);
  assert.equal(extendedRight.endTime, 20);

  // Image left edge can pull earlier down to 0
  const extendedLeft = resizeOverlayLayerEdge(imgLayer, 'left', -3);
  assert.equal(extendedLeft.startTime, 0);
  assert.equal(extendedLeft.endTime, 5);

  // Video layer respects sourceDuration and updates trimStart on left edge
  const vidLayer = {
    id: 'vid1',
    trackId: 't1',
    name: 'PiP Vídeo',
    kind: 'video' as const,
    src: '/pip.mp4',
    sourceDuration: 8,
    trimStart: 0,
    startTime: 1,
    endTime: 5,
    x: 0.7,
    y: 0.3,
    scale: 0.8,
    rotation: 0,
    opacity: 1,
  };

  // Pull right edge past sourceDuration -> clamps at startTime + sourceDuration (9s)
  const vidExtended = resizeOverlayLayerEdge(vidLayer, 'right', 10);
  assert.equal(vidExtended.endTime, 9);

  // Pull left edge right by 1.5s -> startTime=2.5, trimStart=1.5
  const vidTrimLeft = resizeOverlayLayerEdge(vidLayer, 'left', 1.5);
  assert.equal(vidTrimLeft.startTime, 2.5);
  assert.equal(vidTrimLeft.trimStart, 1.5);
  assert.equal(vidTrimLeft.endTime, 5);

  // Pull left edge back left by 5s -> stops at trimStart=0, startTime=1
  const vidRestoreLeft = resizeOverlayLayerEdge(vidTrimLeft, 'left', -5);
  assert.equal(vidRestoreLeft.startTime, 1);
  assert.equal(vidRestoreLeft.trimStart, 0);
});

test('resizeClipEdge extends image clips beyond initial sourceDuration while clamping video clips', async () => {
  const { resizeClipEdge } = await import('./timelineEngine');
  const photo = makeClip({ kind: 'image', sourceDuration: 10, trimStart: 0, trimEnd: 4, speed: 1 });
  const longerPhoto = resizeClipEdge(photo, 'right', 12);
  assert.equal(longerPhoto.trimEnd, 16);
  assert.equal(longerPhoto.sourceDuration, 16);

  const vid = makeClip({ kind: 'video', sourceDuration: 10, trimStart: 1, trimEnd: 6, speed: 1 });
  const vidRight = resizeClipEdge(vid, 'right', 20);
  assert.equal(vidRight.trimEnd, 10);
  const vidLeft = resizeClipEdge(vid, 'left', 2);
  assert.equal(vidLeft.trimStart, 3);
  assert.equal(vidLeft.trimEnd, 6);
});

test('computeScaleFromCornerDrag scales proportionally and clamps between min and max', async () => {
  const { computeScaleFromCornerDrag } = await import('./timelineEngine');
  // Center at (100, 100), start corner at (150, 150), drag out to (200, 200) -> 2x scale
  const doubled = computeScaleFromCornerDrag(100, 100, 150, 150, 200, 200, 0.8);
  assert.equal(doubled, 1.6);

  // Drag inward to half distance -> 0.5x scale
  const halved = computeScaleFromCornerDrag(100, 100, 150, 150, 125, 125, 1.0);
  assert.equal(halved, 0.5);

  // Clamping at upper and lower bounds
  assert.equal(computeScaleFromCornerDrag(100, 100, 120, 100, 500, 100, 1.0), 2.5);
  assert.equal(computeScaleFromCornerDrag(100, 100, 200, 100, 105, 100, 1.0), 0.2);
});



