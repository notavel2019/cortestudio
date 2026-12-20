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

test('precise export seeks adjacent frames while normal scrubbing tolerates small drift', async () => {
  const {syncProjectVideos} = await import('./videoSync');
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'HTMLVideoElement');
  class Video {
    currentTime = 0; duration = 3; playbackRate = 1; paused = true;
    readyState = 4; seeking = false; ended = false; muted = true;
  }
  Object.defineProperty(globalThis, 'HTMLVideoElement', {configurable:true, value:Video});
  try {
    const media = new Video() as unknown as HTMLVideoElement;
    const map = new Map([['test',media]]);
    const project = {clips:[{kind:'video', src:'test', trimStart:0, trimEnd:3, speed:1, volume:100, transitionOut:'none'}]} as unknown as import('./types').VideoProject;
    syncProjectVideos(project,map,1/30,false);
    assert.equal(media.currentTime,0);
    syncProjectVideos(project,map,1/30,false,{precise:true});
    assert.equal(media.currentTime,1/30);
  } finally {
    if (descriptor) Object.defineProperty(globalThis,'HTMLVideoElement',descriptor);
    else Reflect.deleteProperty(globalThis,'HTMLVideoElement');
  }
});

test('a silence cut on the same WebM skips even a short gap without repeatedly seeking', () => {
  const input = {isPlaying:true,isFrozen:false, targetTime:3.35,duration:7,
    playbackRate:1,videoCurrentTime:3,videoPaused:false,videoSeeking:false,
    videoReadyState:4,videoPlaybackRate:1,videoEnded:false,changedClip:true};
  assert.equal(computeVideoSyncAction(input).seekTo,3.35);
  assert.equal(computeVideoSyncAction({...input,changedClip:false}).seekTo,null);
  assert.equal(computeVideoSyncAction({...input,videoSeeking:true}).seekTo,null);
  const ended = computeVideoSyncAction({...input,videoEnded:true,videoPaused:true,videoCurrentTime:7});
  assert.equal(ended.shouldPlay,true);
  assert.equal(ended.seekTo,3.35);
});
