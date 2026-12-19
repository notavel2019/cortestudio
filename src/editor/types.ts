export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5';

export type MediaKind = 'video' | 'image';

export type TransitionType = 'none' | 'fade' | 'slide-left' | 'zoom' | 'flash';

export type FilterPresetId =
  | 'original'
  | 'cinema'
  | 'quente'
  | 'frio'
  | 'vintage'
  | 'pb'
  | 'vibrante'
  | 'retro';

export type VideoEffectId =
  | 'none'
  | 'vhs'
  | 'glitch'
  | 'cinema-bars'
  | 'soft-glow'
  | 'handheld'
  | 'zoom-pulse'
  | 'film-grain'
  | 'mirror-split';

export type TextAnimation = 'none' | 'fade' | 'slide-up' | 'zoom' | 'typewriter';

export type BulletListStyle = 'none' | 'dot' | 'check' | 'number' | 'arrow';

export type StickerKind =
  | 'arrow-right'
  | 'star-burst'
  | 'heart'
  | 'play-badge'
  | 'location-pin'
  | 'rec-frame'
  | 'music-note'
  | 'check-circle';

export type SynthTrackId =
  | 'lofi-suave'
  | 'batida-urbana'
  | 'ambiente-calmo'
  | 'pulso-energia'
  | 'sfx-pop'
  | 'sfx-whoosh'
  | 'sfx-shutter'
  | 'sfx-chime';

export interface ColorAdjustments {
  preset: FilterPresetId;
  brightness: number; // -50 to 50 (0 default)
  contrast: number; // -50 to 50 (0 default)
  saturation: number; // -100 to 100 (0 default)
  warmth: number; // -50 to 50 (0 default)
  vignette: number; // 0 to 100 (0 default)
}

export type KeyframeEasing = 'linear' | 'ease-in-out';

export interface KeyframeValues {
  x?: number; // 0..1 normalized position (for VideoClip: 0.5 = center)
  y?: number; // 0..1 normalized position (for VideoClip: 0.5 = center)
  scale?: number; // 0.2..3
  rotation?: number; // degrees (-180..180)
  opacity?: number; // 0..1
  effectIntensity?: number; // 0..100 (for VideoClip)
}

export interface Keyframe extends KeyframeValues {
  id: string;
  time: number; // local offset in seconds from clip/item start
  easing: KeyframeEasing;
}

export interface LayerTrack {
  id: string;
  name: string;
  visible: boolean;
}

export type OverlayLayerKind = 'image' | 'video' | 'color-card';

export interface OverlayLayer {
  id: string;
  trackId: string;
  name: string;
  kind: OverlayLayerKind;
  src?: string;
  color?: string;
  sourceDuration?: number; // total source media duration in seconds (for video PiP)
  trimStart?: number; // source trim offset in seconds (for video PiP)
  startTime: number;
  endTime: number;
  x: number; // 0 to 1
  y: number; // 0 to 1
  scale: number; // 0.2 to 2.5
  rotation: number; // degrees
  opacity: number; // 0.1 to 1
  borderRadius?: number; // 0 to 48 px
  volume?: number; // 0 to 200 (%) for video PiP
  muted?: boolean; // mute toggle for video PiP
  effect?: VideoEffectId; // visual effect on PiP layer
  effectIntensity?: number; // 0 to 100 (default 65)
  filterPreset?: FilterPresetId; // color filter preset on PiP layer
  keyframes?: Keyframe[];
}

export interface VideoClip {
  id: string;
  name: string;
  kind: MediaKind;
  src: string;
  sourceDuration: number; // total source length in seconds (for images, default 10s max)
  trimStart: number; // seconds inside source
  trimEnd: number; // seconds inside source
  speed: number; // 0.25 to 4
  volume: number; // 0 to 200 (%)
  muted: boolean;
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  scale: number; // 0.5 to 2.5
  opacity?: number; // 0.1 to 1 (default 1)
  fadeIn?: number; // 0 to 2s video fade-in from black
  fadeOut?: number; // 0 to 2s video fade-out to black
  freezeFrameTime?: number; // if set on a video clip, holds this exact frame
  fitMode: 'cover' | 'contain';
  kenBurns: 'none' | 'zoom-in' | 'zoom-out' | 'pan-right';
  filters: ColorAdjustments;
  effect?: VideoEffectId;
  effectIntensity?: number; // 0 to 100 (default 65)
  transitionOut: TransitionType;
  transitionDuration: number; // 0.2 to 1.2s
  keyframes?: Keyframe[];
}

export interface TextOverlay {
  id: string;
  content: string;
  startTime: number;
  endTime: number;
  x: number; // 0 to 1 normalized canvas coordinate
  y: number; // 0 to 1 normalized canvas coordinate
  fontSize: number; // px relative to 720p base (22 to 96)
  fontWeight: '500' | '700';
  color: string;
  backgroundColor: string; // 'transparent' or hex/rgba
  align: 'left' | 'center' | 'right';
  animation: TextAnimation;
  listStyle?: BulletListStyle;
  bulletColor?: string;
  bulletStagger?: boolean;
  keyframes?: Keyframe[];
}

export interface StickerOverlay {
  id: string;
  kind: StickerKind;
  label: string;
  startTime: number;
  endTime: number;
  x: number; // 0 to 1
  y: number; // 0 to 1
  scale: number; // 0.5 to 2.5
  rotation: number; // degrees
  color: string;
  opacity: number; // 0.2 to 1
  keyframes?: Keyframe[];
}

export interface AudioClip {
  id: string;
  name: string;
  sourceType: 'file' | 'synth';
  src?: string;
  synthId?: SynthTrackId;
  startTime: number; // timeline start in seconds
  duration: number; // clip length on timeline
  sourceDuration: number;
  trimStart: number;
  volume: number; // 0 to 150 (%)
  muted: boolean;
  fadeIn: number; // seconds
  fadeOut: number; // seconds
}

export type SubtitlePresetId = 'cortestudio' | 'reels-amarelo' | 'minimal' | 'cinema-box';

export interface SubtitleCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
}

export interface SubtitleStyle {
  preset: SubtitlePresetId;
  fontFamily: string;
  fontSize: number; // px relative to 720p base (24..64)
  color: string;
  accentColor: string;
  backgroundColor: string; // 'transparent' or hex/rgba
  y: number; // 0.15..0.92 normalized vertical anchor
  uppercase: boolean;
  enabled: boolean;
}

export interface AudioMixSettings {
  noiseReduction: number; // 0..100 (%)
  voiceVolume: number; // 0..200 (%)
  musicVolume: number; // 0..150 (%)
  autoDucking: boolean;
  duckingAmount: number; // 20..85 (%) reduction during voice
}

export interface VideoProject {
  id: string;
  name: string;
  updatedAt: number;
  aspectRatio: AspectRatio;
  backgroundColor: string;
  clips: VideoClip[];
  layerTracks?: LayerTrack[];
  overlayLayers?: OverlayLayer[];
  texts: TextOverlay[];
  stickers: StickerOverlay[];
  audios: AudioClip[];
  subtitles?: SubtitleCue[];
  subtitleStyle?: SubtitleStyle;
  audioMix?: AudioMixSettings;
}

export type EditorTool =
  | 'edit'
  | 'silence'
  | 'captions'
  | 'layers'
  | 'text'
  | 'effects'
  | 'filters'
  | 'transitions'
  | 'audio'
  | 'stickers'
  | 'ratio'
  | 'media';

export type SelectionTarget =
  | { type: 'clip'; id: string }
  | { type: 'layer'; id: string }
  | { type: 'text'; id: string }
  | { type: 'subtitle'; id: string }
  | { type: 'sticker'; id: string }
  | { type: 'audio'; id: string }
  | null;

export interface ComputedClipSpan {
  clip: VideoClip;
  index: number;
  timelineStart: number;
  timelineEnd: number;
  effectiveDuration: number;
}
