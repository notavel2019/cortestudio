import { resolveFrameAtTime } from './timelineEngine';
import { VideoProject } from './types';

export interface VideoSyncInput {
  isPlaying: boolean;
  isFrozen: boolean;
  targetTime: number;
  duration: number;
  playbackRate: number;
  videoCurrentTime: number;
  videoPaused: boolean;
  videoSeeking: boolean;
  videoReadyState: number;
  videoPlaybackRate: number;
  videoEnded: boolean;
  changedClip?: boolean;
}

export interface VideoSyncAction {
  shouldPlay: boolean;
  shouldPause: boolean;
  seekTo: number | null;
  setPlaybackRate: number | null;
}

export function clampVideoTime(targetTime: number, duration: number): number {
  const safeTarget = Number.isFinite(targetTime) ? Math.max(0, targetTime) : 0;
  if (Number.isFinite(duration) && duration > 0) {
    // Keep slightly inside the end so the video does not snap to ended/black frame
    return Math.min(safeTarget, Math.max(0, duration - 0.02));
  }
  return safeTarget;
}

/**
 * Pure playback/sync decision engine for HTMLVideoElement.
 * Prevents the classic "seek storm" where seeking a paused or already-playing video
 * drops readyState to HAVE_METADATA and makes canvas playback flash black/gray.
 */
export function computeVideoSyncAction(input: VideoSyncInput): VideoSyncAction {
  const clampedTarget = clampVideoTime(input.targetTime, input.duration);
  const safeRate = Math.max(0.25, Math.min(4, input.playbackRate || 1));
  const drift = Math.abs(input.videoCurrentTime - clampedTarget);

  if (!input.isPlaying || input.isFrozen) {
    const shouldPause = !input.videoPaused;
    // When paused/scrubbing, avoid canceling an in-flight seek unless the user jumped far
    const canSeek =
      input.videoReadyState >= 1 &&
      (!input.videoSeeking ? drift > 0.04 : drift > 1.25);

    return {
      shouldPlay: false,
      shouldPause,
      seekTo: canSeek ? clampedTarget : null,
      setPlaybackRate: null,
    };
  }

  // Active continuous playback: let the browser decode smoothly via native play()!
  const setPlaybackRate =
    Math.abs(input.videoPlaybackRate - safeRate) > 0.02 ? safeRate : null;

  // Generous drift threshold while playing natively prevents micro-seeks & flickering.
  // Scale tolerance slightly for fast playback speeds (e.g., 2x-4x).
  const playingDriftTolerance = Math.max(0.45, 0.25 * safeRate);
  const needsInitialOrHardSeek =
    input.videoReadyState >= 1 &&
    !input.videoSeeking &&
    drift > (input.changedClip ? 0.015 : input.videoPaused ? 0.08 : playingDriftTolerance);

  const shouldPlay = input.videoPaused && (!input.videoEnded || needsInitialOrHardSeek) && input.videoReadyState >= 1;

  return {
    shouldPlay,
    shouldPause: false,
    seekTo: needsInitialOrHardSeek ? clampedTarget : null,
    setPlaybackRate,
  };
}

export interface SyncVideosOptions {
  /** Force muted (e.g., during canvas MediaRecorder export or when audio is handled separately) */
  forceMuted?: boolean;
  precise?: boolean;
}

// Silence cuts keep the same URL. A new clip on that element must not inherit
// the drift tolerance used for continuous playback.
const activeClip = new WeakMap<HTMLVideoElement, string>();

function applyVideoSync(
  video: HTMLVideoElement,
  targetTime: number,
  playbackRate: number,
  isPlaying: boolean,
  isFrozen: boolean,
  muted: boolean,
  volume: number,
  precise = false,
  changedClip = false,
) {
  const action = computeVideoSyncAction({
    isPlaying,
    isFrozen,
    targetTime,
    duration: video.duration,
    playbackRate,
    videoCurrentTime: video.currentTime,
    videoPaused: video.paused,
    videoSeeking: video.seeking,
    videoReadyState: video.readyState,
    videoPlaybackRate: video.playbackRate,
    videoEnded: video.ended,
    changedClip,
  });

  if (action.setPlaybackRate !== null) {
    try {
      video.playbackRate = action.setPlaybackRate;
    } catch {
      // Some browsers reject extreme playback rates temporarily
    }
  }

  if (precise) {
    const target = clampVideoTime(targetTime, video.duration);
    if (Math.abs(video.currentTime - target) > 0.00001) video.currentTime = target;
  } else if (action.seekTo !== null) {
    try {
      video.currentTime = action.seekTo;
    } catch {
      // Ignore seek guard before metadata is ready
    }
  }

  const targetMuted = muted || !isPlaying || isFrozen || volume <= 0;
  if (video.muted !== targetMuted) {
    video.muted = targetMuted;
  }
  const safeVol = Math.max(0, Math.min(1, volume));
  if (!targetMuted && Math.abs(video.volume - safeVol) > 0.02) {
    try {
      video.volume = safeVol;
    } catch {
      // Ignore volume assignment on restricted mobile platforms
    }
  }

  if (action.shouldPause) {
    video.pause();
  } else if (action.shouldPlay) {
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback to muted playback if browser autoplay policy blocks unmuted play
        if (!video.muted) {
          video.muted = true;
          video.play().catch(() => {});
        }
      });
    }
  }
}

export function syncProjectVideos(
  project: VideoProject,
  mediaMap: Map<string, HTMLImageElement | HTMLVideoElement>,
  currentTime: number,
  isPlaying: boolean,
  options: SyncVideosOptions = {},
): void {
  const activeVideos = new Set<HTMLVideoElement>();
  const forceMuted = Boolean(options.forceMuted);

  const frame = resolveFrameAtTime(project.clips, currentTime);

  if (frame.currentSpan && frame.currentSpan.clip.kind === 'video') {
    const clip = frame.currentSpan.clip;
    const vid = mediaMap.get(clip.src);
    if (vid instanceof HTMLVideoElement) {
      activeVideos.add(vid);
      const isFrozen = clip.freezeFrameTime !== undefined;
      const targetTime = isFrozen ? clip.freezeFrameTime! : frame.currentMediaTime;
      const changedClip = activeClip.get(vid) !== clip.id;
      if (!vid.seeking && vid.readyState >= 1) activeClip.set(vid,clip.id);
      const voiceMult = (project.audioMix?.voiceVolume ?? 100) / 100;
      applyVideoSync(
        vid,
        targetTime,
        clip.speed,
        isPlaying,
        isFrozen,
        forceMuted || clip.muted || voiceMult <= 0,
        (clip.volume / 100) * voiceMult,
        options.precise,
        changedClip,
      );
    }
  }

  // Also keep incoming transition video synced if it uses a different source element
  if (
    frame.nextSpan &&
    frame.transitionType !== 'none' &&
    frame.transitionProgress > 0 &&
    frame.nextSpan.clip.kind === 'video'
  ) {
    const nextClip = frame.nextSpan.clip;
    const nextVid = mediaMap.get(nextClip.src);
    if (nextVid instanceof HTMLVideoElement && !activeVideos.has(nextVid)) {
      activeVideos.add(nextVid);
      const isFrozen = nextClip.freezeFrameTime !== undefined;
      const targetTime = isFrozen ? nextClip.freezeFrameTime! : nextClip.trimStart;
      applyVideoSync(
        nextVid,
        targetTime,
        nextClip.speed,
        isPlaying,
        isFrozen,
        true,
        0,
        options.precise,
      );
    }
  }

  // Sync active video overlay layers (with independent audio volume, mute, and trimStart)
  const hiddenTrackIds = new Set(
    (project.layerTracks ?? []).filter((t) => !t.visible).map((t) => t.id),
  );
  for (const layer of project.overlayLayers ?? []) {
    if (
      layer.kind === 'video' &&
      layer.src &&
      !hiddenTrackIds.has(layer.trackId) &&
      currentTime >= layer.startTime &&
      currentTime <= layer.endTime
    ) {
      const vid = mediaMap.get(`layer:${layer.id}`) ?? mediaMap.get(layer.src);
      if (vid instanceof HTMLVideoElement && !activeVideos.has(vid)) {
        activeVideos.add(vid);
        const localT = Math.max(0, currentTime - layer.startTime);
        const mediaTargetT = Math.max(0, (layer.trimStart ?? 0) + localT);
        const layerVol = Math.max(0, Math.min(2, (layer.volume ?? 100) / 100));
        const shouldMute = forceMuted || Boolean(layer.muted) || layerVol <= 0.001;
        applyVideoSync(vid, mediaTargetT, 1, isPlaying, false, shouldMute, layerVol, options.precise);
      }
    }
  }

  // Pause all inactive video elements so they don't burn decoder cycles or leak audio
  mediaMap.forEach((media) => {
    if (media instanceof HTMLVideoElement && !activeVideos.has(media) && !media.paused) {
      media.pause();
    }
  });
}

export function pauseAllVideos(mediaMap: Map<string, HTMLImageElement | HTMLVideoElement>): void {
  mediaMap.forEach((media) => {
    if (media instanceof HTMLVideoElement && !media.paused) {
      media.pause();
    }
  });
}

export function prepareVideoElement(src: string, onFrameReady: () => void): HTMLVideoElement {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.preload = 'auto';
  video.muted = true;
  video.addEventListener('loadeddata', onFrameReady);
  video.addEventListener('canplay', onFrameReady);
  video.addEventListener('seeked', onFrameReady);
  video.src = src;
  video.load();
  return video;
}
