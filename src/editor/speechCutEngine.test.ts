import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveMusicMultiplier,
  cutTimelineRanges,
  DEFAULT_AUDIO_MIX,
  detectFillerWordCandidates,
  detectSilenceIntervals,
  mapTimeAfterCuts,
  removeFillerFromSubtitleText,
  splitSubtitleCue,
  updateSubtitleTextOnly,
} from './speechCutEngine';
import { DEFAULT_FILTERS } from './presets';
import { SubtitleCue, VideoClip, VideoProject } from './types';

function makeVideoClip(id: string, duration: number): VideoClip {
  return {
    id,
    name: `Clip ${id}`,
    kind: 'video',
    src: `blob:${id}`,
    sourceDuration: duration,
    trimStart: 0,
    trimEnd: duration,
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
  };
}

function makeProject(clips: VideoClip[], subtitles: SubtitleCue[] = []): VideoProject {
  return {
    id: 'proj-1',
    name: 'Demo Reels',
    updatedAt: 0,
    aspectRatio: '9:16',
    backgroundColor: '#0B0C0E',
    clips,
    texts: [
      {
        id: 't1',
        content: 'Preço especial',
        startTime: 6,
        endTime: 9,
        x: 0.5,
        y: 0.2,
        fontSize: 42,
        fontWeight: '700',
        color: '#FFFFFF',
        backgroundColor: '#FF4F38',
        align: 'center',
        animation: 'fade',
      },
    ],
    stickers: [],
    audios: [
      {
        id: 'a1',
        name: 'Lo-fi',
        sourceType: 'synth',
        synthId: 'lofi-suave',
        startTime: 0,
        duration: 10,
        sourceDuration: 10,
        trimStart: 0,
        volume: 60,
        muted: false,
        fadeIn: 0.5,
        fadeOut: 0.5,
      },
    ],
    subtitles,
  };
}

test('detectSilenceIntervals finds pauses above minDuration with breathing padding', () => {
  // 0.1s per window: 1s speech (0.4), 1.2s silence (0.001), 1s speech (0.4)
  const samples = [
    ...Array(10).fill(0.4),
    ...Array(12).fill(0.001),
    ...Array(10).fill(0.4),
  ];
  let seq = 0;
  const pauses = detectSilenceIntervals(
    samples,
    0.1,
    { minDurationSec: 0.5, thresholdDb: -34, paddingSec: 0.1, totalDuration: 3.2 },
    () => `sil-${++seq}`,
  );
  assert.equal(pauses.length, 1);
  assert.equal(pauses[0].startTime, 1.1);
  assert.equal(pauses[0].endTime, 2.1);
  assert.equal(pauses[0].duration, 1);
  assert.equal(pauses[0].preserve, false);
});

test('detectSilenceIntervals ignores short pauses below minDuration', () => {
  const samples = [
    ...Array(10).fill(0.4),
    ...Array(3).fill(0.001), // 0.3s only
    ...Array(10).fill(0.4),
  ];
  const pauses = detectSilenceIntervals(
    samples,
    0.1,
    { minDurationSec: 0.5, thresholdDb: -34, paddingSec: 0.08, totalDuration: 2.3 },
    () => 'sil-1',
  );
  assert.equal(pauses.length, 0);
});

test('cutTimelineRanges splits clip cleanly around removed silence and shifts texts & subtitles', () => {
  const subs: SubtitleCue[] = [
    { id: 's1', startTime: 0, endTime: 2, text: 'Oi, hoje vou mostrar a panela' },
    { id: 's2', startTime: 2, endTime: 4, text: 'Tomada repetida errada' },
    { id: 's3', startTime: 4, endTime: 7, text: 'Da linha Tramontina profissional' },
  ];
  const proj = makeProject([makeVideoClip('c1', 10)], subs);
  let seq = 0;

  // Cut out 2.0s..4.0s (bad take!)
  const next = cutTimelineRanges(proj, [{ startTime: 2, endTime: 4 }], () => `gen-${++seq}`);

  assert.equal(next.clips.length, 2);
  assert.equal(next.clips[0].trimStart, 0);
  assert.equal(next.clips[0].trimEnd, 2);
  assert.equal(next.clips[1].trimStart, 4);
  assert.equal(next.clips[1].trimEnd, 10);

  // Subtitle s2 inside [2,4] was removed, s3 shifted from [4,7] -> [2,5]
  assert.equal(next.subtitles?.length, 2);
  assert.equal(next.subtitles?.[0].text, 'Oi, hoje vou mostrar a panela');
  assert.equal(next.subtitles?.[1].startTime, 2);
  assert.equal(next.subtitles?.[1].endTime, 5);

  // Text overlay shifted from [6,9] -> [4,7]
  assert.equal(next.texts[0].startTime, 4);
  assert.equal(next.texts[0].endTime, 7);

  // Audio shrunk from 10s -> 8s
  assert.equal(next.audios[0].duration, 8);
});

test('updateSubtitleTextOnly fixes Tramontinha -> Tramontina without altering clips or timing', () => {
  const subs: SubtitleCue[] = [
    { id: 's1', startTime: 1.2, endTime: 3.6, text: 'Essa frigideira Tramontinha não gruda' },
  ];
  const updated = updateSubtitleTextOnly(subs, 's1', 'Essa frigideira Tramontina não gruda');
  assert.equal(updated[0].text, 'Essa frigideira Tramontina não gruda');
  assert.equal(updated[0].startTime, 1.2);
  assert.equal(updated[0].endTime, 3.6);
});

test('splitSubtitleCue divides long phrase into two proportional timed captions', () => {
  const subs: SubtitleCue[] = [
    { id: 's1', startTime: 0, endTime: 4, text: 'Primeiro corte o silêncio depois ajuste a legenda' },
  ];
  const split = splitSubtitleCue(subs, 's1', () => 's2');
  assert.equal(split.length, 2);
  assert.equal(split[0].startTime, 0);
  assert.equal(split[1].endTime, 4);
  assert.ok(split[0].endTime > 1 && split[0].endTime < 3);
  assert.equal(split[0].endTime, split[1].startTime);
  assert.equal(`${split[0].text} ${split[1].text}`, subs[0].text);
});

test('detectFillerWordCandidates highlights Portuguese fillers ééé, ahn, né? and cleans text cleanly', () => {
  const subs: SubtitleCue[] = [
    { id: 's1', startTime: 0, endTime: 5, text: 'Ééé então, ahn, essa panela é muito boa, né?' },
  ];
  const candidates = detectFillerWordCandidates(subs);
  const words = candidates.map((c) => c.word.toLowerCase());
  assert.ok(words.some((w) => w.includes('ééé')));
  assert.ok(words.some((w) => w.includes('ahn')));
  assert.ok(words.some((w) => w.includes('né')));

  const cleaned = removeFillerFromSubtitleText(subs[0].text, 'Ééé');
  assert.ok(!cleaned.toLowerCase().includes('ééé'));
  assert.ok(cleaned.includes('panela'));
});

test('mapTimeAfterCuts and computeEffectiveMusicMultiplier behave accurately', () => {
  const mapped = mapTimeAfterCuts(8, [
    { startTime: 1, endTime: 2 },
    { startTime: 4, endTime: 6 },
  ]);
  assert.equal(mapped, 5);

  const normal = computeEffectiveMusicMultiplier(DEFAULT_AUDIO_MIX, false);
  const ducked = computeEffectiveMusicMultiplier(DEFAULT_AUDIO_MIX, true);
  assert.equal(normal, 0.75);
  assert.ok(ducked < normal && ducked > 0.25);
});
