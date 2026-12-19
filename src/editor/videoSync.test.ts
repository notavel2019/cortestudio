import test from 'node:test';
import assert from 'node:assert/strict';
import { clampVideoTime, computeVideoSyncAction } from './videoSync';

test('native continuous playback does NOT trigger micro-seeks within 0.45s drift', () => {
  const action = computeVideoSyncAction({
    isPlaying: true,
    isFrozen: false,
    targetTime: 1.28,
    duration: 10,
    playbackRate: 1,
    videoCurrentTime: 1.0,
    videoPaused: false,
    videoSeeking: false,
    videoReadyState: 4,
    videoPlaybackRate: 1,
    videoEnded: false,
  });

  assert.equal(action.shouldPlay, false);
  assert.equal(action.shouldPause, false);
  assert.equal(action.seekTo, null);
});

test('starting playback from paused state plays natively and aligns initial offset', () => {
  const action = computeVideoSyncAction({
    isPlaying: true,
    isFrozen: false,
    targetTime: 2.5,
    duration: 10,
    playbackRate: 1.5,
    videoCurrentTime: 0,
    videoPaused: true,
    videoSeeking: false,
    videoReadyState: 4,
    videoPlaybackRate: 1,
    videoEnded: false,
  });

  assert.equal(action.shouldPlay, true);
  assert.equal(action.shouldPause, false);
  assert.equal(action.seekTo, 2.5);
  assert.equal(action.setPlaybackRate, 1.5);
});

test('never interrupts an in-flight seek during playback (prevents seek storms)', () => {
  const action = computeVideoSyncAction({
    isPlaying: true,
    isFrozen: false,
    targetTime: 4.0,
    duration: 10,
    playbackRate: 1,
    videoCurrentTime: 0.5,
    videoPaused: false,
    videoSeeking: true,
    videoReadyState: 1,
    videoPlaybackRate: 1,
    videoEnded: false,
  });

  assert.equal(action.seekTo, null);
});

test('paused scrubbing seeks accurately when drift exceeds 40ms and pauses playing video', () => {
  const action = computeVideoSyncAction({
    isPlaying: false,
    isFrozen: false,
    targetTime: 3.25,
    duration: 10,
    playbackRate: 1,
    videoCurrentTime: 2.8,
    videoPaused: false,
    videoSeeking: false,
    videoReadyState: 4,
    videoPlaybackRate: 1,
    videoEnded: false,
  });

  assert.equal(action.shouldPause, true);
  assert.equal(action.shouldPlay, false);
  assert.equal(action.seekTo, 3.25);
});

test('freeze frame forces pause and locks video to frozen timestamp', () => {
  const action = computeVideoSyncAction({
    isPlaying: true,
    isFrozen: true,
    targetTime: 1.5,
    duration: 10,
    playbackRate: 1,
    videoCurrentTime: 2.1,
    videoPaused: false,
    videoSeeking: false,
    videoReadyState: 4,
    videoPlaybackRate: 1,
    videoEnded: false,
  });

  assert.equal(action.shouldPause, true);
  assert.equal(action.shouldPlay, false);
  assert.equal(action.seekTo, 1.5);
});

test('clampVideoTime stays safely inside video end boundary', () => {
  assert.equal(clampVideoTime(10.5, 10), 9.98);
  assert.equal(clampVideoTime(-1, 10), 0);
});
