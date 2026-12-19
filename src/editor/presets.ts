import {
  AspectRatio,
  BulletListStyle,
  ColorAdjustments,
  FilterPresetId,
  StickerKind,
  SynthTrackId,
  TextAnimation,
  TransitionType,
  VideoEffectId,
  VideoProject,
} from './types';

export const DEMO_MEDIA = {
  sunset: '/src/assets/images/demo_clip_sunset_coast_1797300157160.jpg',
  coffee: '/src/assets/images/demo_clip_coffee_studio_1797300157340.jpg',
  city: '/src/assets/images/demo_clip_city_night_1797300159404.jpg',
} as const;

export const DEFAULT_FILTERS: ColorAdjustments = {
  preset: 'original',
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  vignette: 0,
};

export interface FilterPresetDefinition {
  id: FilterPresetId;
  label: string;
  swatch: string;
  values: Omit<ColorAdjustments, 'preset'>;
}

export const FILTER_PRESETS: FilterPresetDefinition[] = [
  {
    id: 'original',
    label: 'Original',
    swatch: 'linear-gradient(135deg, #4B5563, #1F2937)',
    values: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0 },
  },
  {
    id: 'cinema',
    label: 'Cinema',
    swatch: 'linear-gradient(135deg, #0F766E, #B45309)',
    values: { brightness: -4, contrast: 18, saturation: -12, warmth: 10, vignette: 35 },
  },
  {
    id: 'quente',
    label: 'Quente',
    swatch: 'linear-gradient(135deg, #EA580C, #F59E0B)',
    values: { brightness: 6, contrast: 8, saturation: 18, warmth: 32, vignette: 15 },
  },
  {
    id: 'frio',
    label: 'Frio',
    swatch: 'linear-gradient(135deg, #2563EB, #0EA5E9)',
    values: { brightness: 2, contrast: 10, saturation: -8, warmth: -32, vignette: 12 },
  },
  {
    id: 'vintage',
    label: 'Vintage',
    swatch: 'linear-gradient(135deg, #92400E, #78716C)',
    values: { brightness: 4, contrast: -10, saturation: -35, warmth: 24, vignette: 45 },
  },
  {
    id: 'pb',
    label: 'P&B',
    swatch: 'linear-gradient(135deg, #E5E7EB, #111827)',
    values: { brightness: 0, contrast: 24, saturation: -100, warmth: 0, vignette: 25 },
  },
  {
    id: 'vibrante',
    label: 'Vibrante',
    swatch: 'linear-gradient(135deg, #E11D48, #F97316)',
    values: { brightness: 5, contrast: 14, saturation: 42, warmth: 6, vignette: 0 },
  },
  {
    id: 'retro',
    label: 'Retrô',
    swatch: 'linear-gradient(135deg, #7C2D12, #065F46)',
    values: { brightness: -6, contrast: 12, saturation: -18, warmth: 18, vignette: 55 },
  },
];

export const VIDEO_EFFECTS: { id: VideoEffectId; label: string; desc: string }[] = [
  { id: 'none', label: 'Nenhum', desc: 'Vídeo limpo' },
  { id: 'cinema-bars', label: 'Faixas Cinema', desc: 'Moldura widescreen' },
  { id: 'vhs', label: 'VHS Retrô', desc: 'Linhas e cor analógica' },
  { id: 'glitch', label: 'Glitch Digital', desc: 'Falha estilizada' },
  { id: 'handheld', label: 'Câmera na Mão', desc: 'Movimento orgânico' },
  { id: 'zoom-pulse', label: 'Pulso Rítmico', desc: 'Batida suave de zoom' },
  { id: 'soft-glow', label: 'Brilho Suave', desc: 'Atmosfera sonhadora' },
  { id: 'film-grain', label: 'Película 35mm', desc: 'Granulação clássica' },
  { id: 'mirror-split', label: 'Espelho Duplo', desc: 'Reflexo simétrico' },
];

export const BULLET_STYLES: { id: BulletListStyle; label: string; symbol: string }[] = [
  { id: 'none', label: 'Texto livre', symbol: 'Aa' },
  { id: 'dot', label: 'Pontos', symbol: '•' },
  { id: 'check', label: 'Check', symbol: '✓' },
  { id: 'number', label: 'Numerado', symbol: '1.' },
  { id: 'arrow', label: 'Setas', symbol: '→' },
];

export const TRANSITION_OPTIONS: { id: TransitionType; label: string; desc: string }[] = [
  { id: 'none', label: 'Corte seco', desc: 'Sem transição' },
  { id: 'fade', label: 'Dissolver', desc: 'Passagem suave' },
  { id: 'slide-left', label: 'Deslizar', desc: 'Empurra lateral' },
  { id: 'zoom', label: 'Zoom', desc: 'Aproximação dinâmica' },
  { id: 'flash', label: 'Clarão', desc: 'Pulso de luz' },
];

export const TEXT_ANIMATIONS: { id: TextAnimation; label: string }[] = [
  { id: 'none', label: 'Fixo' },
  { id: 'fade', label: 'Suave' },
  { id: 'slide-up', label: 'Subir' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'typewriter', label: 'Digitar' },
];

export const ASPECT_RATIOS: { id: AspectRatio; label: string; platform: string }[] = [
  { id: '9:16', label: '9:16', platform: 'Reels / Shorts' },
  { id: '16:9', label: '16:9', platform: 'YouTube' },
  { id: '1:1', label: '1:1', platform: 'Quadrado' },
  { id: '4:5', label: '4:5', platform: 'Feed' },
];

export const STICKER_CATALOG: { kind: StickerKind; label: string; defaultColor: string }[] = [
  { kind: 'arrow-right', label: 'Seta', defaultColor: '#F05232' },
  { kind: 'star-burst', label: 'Destaque', defaultColor: '#F59E0B' },
  { kind: 'heart', label: 'Curtir', defaultColor: '#EF4444' },
  { kind: 'play-badge', label: 'Play', defaultColor: '#F4F5F7' },
  { kind: 'location-pin', label: 'Local', defaultColor: '#38BDF8' },
  { kind: 'rec-frame', label: 'Moldura REC', defaultColor: '#F4F5F7' },
  { kind: 'music-note', label: 'Música', defaultColor: '#A78BFA' },
  { kind: 'check-circle', label: 'Confirmação', defaultColor: '#22C55E' },
];

export const BUILTIN_SYNTH_TRACKS: {
  id: SynthTrackId;
  name: string;
  mood: string;
  bpm: number;
  duration: number;
}[] = [
  { id: 'lofi-suave', name: 'Lo-Fi Suave', mood: 'Vlog e dia a dia', bpm: 84, duration: 16 },
  { id: 'batida-urbana', name: 'Batida Urbana', mood: 'Cortes dinâmicos', bpm: 108, duration: 16 },
  { id: 'ambiente-calmo', name: 'Ambiente Calmo', mood: 'Viagem e paisagens', bpm: 72, duration: 18 },
  { id: 'pulso-energia', name: 'Pulso Energia', mood: 'Esportes e destaques', bpm: 124, duration: 16 },
];

export const BUILTIN_SFX: {
  id: SynthTrackId;
  name: string;
  desc: string;
  duration: number;
}[] = [
  { id: 'sfx-whoosh', name: 'Whoosh Transição', desc: 'Passagem de vento', duration: 0.7 },
  { id: 'sfx-pop', name: 'Pop Tópico', desc: 'Aparição de texto/item', duration: 0.4 },
  { id: 'sfx-shutter', name: 'Clique Câmera', desc: 'Foto ou congelar quadro', duration: 0.35 },
  { id: 'sfx-chime', name: 'Sino Destaque', desc: 'Notificação suave', duration: 0.9 },
];

export function createDemoProject(): VideoProject {
  return {
    id: 'demo-vlog-tarde',
    name: 'Vlog Fim de Tarde',
    updatedAt: Date.now(),
    aspectRatio: '16:9',
    backgroundColor: '#0B0C0E',
    clips: [
      {
        id: 'clip-costa-1',
        name: 'Mirante do Pôr do Sol',
        kind: 'image',
        src: DEMO_MEDIA.sunset,
        sourceDuration: 10,
        trimStart: 0,
        trimEnd: 4.5,
        speed: 1,
        volume: 100,
        muted: false,
        rotation: 0,
        flipH: false,
        scale: 1,
        opacity: 1,
        fadeIn: 0,
        fadeOut: 0,
        fitMode: 'cover',
        kenBurns: 'zoom-in',
        filters: { ...DEFAULT_FILTERS, preset: 'quente', brightness: 4, contrast: 8, saturation: 12, warmth: 16, vignette: 12 },
        effect: 'none',
        effectIntensity: 65,
        transitionOut: 'fade',
        transitionDuration: 0.6,
      },
      {
        id: 'clip-cafe-2',
        name: 'Pausa pro Café',
        kind: 'image',
        src: DEMO_MEDIA.coffee,
        sourceDuration: 10,
        trimStart: 0,
        trimEnd: 4.2,
        speed: 1,
        volume: 100,
        muted: false,
        rotation: 0,
        flipH: false,
        scale: 1,
        opacity: 1,
        fadeIn: 0,
        fadeOut: 0,
        fitMode: 'cover',
        kenBurns: 'pan-right',
        filters: { ...DEFAULT_FILTERS, preset: 'cinema', brightness: -2, contrast: 14, saturation: -4, warmth: 10, vignette: 24 },
        effect: 'none',
        effectIntensity: 65,
        transitionOut: 'slide-left',
        transitionDuration: 0.5,
      },
      {
        id: 'clip-cidade-3',
        name: 'Luzes da Cidade',
        kind: 'image',
        src: DEMO_MEDIA.city,
        sourceDuration: 10,
        trimStart: 0,
        trimEnd: 4.3,
        speed: 1,
        volume: 100,
        muted: false,
        rotation: 0,
        flipH: false,
        scale: 1,
        opacity: 1,
        fadeIn: 0,
        fadeOut: 0,
        fitMode: 'cover',
        kenBurns: 'zoom-out',
        filters: { ...DEFAULT_FILTERS, preset: 'vibrante', brightness: 2, contrast: 12, saturation: 20, warmth: 4, vignette: 18 },
        effect: 'none',
        effectIntensity: 65,
        transitionOut: 'none',
        transitionDuration: 0.5,
      },
    ],
    texts: [
      {
        id: 'txt-abertura',
        content: 'Roteiro de Fim de Tarde',
        startTime: 0.4,
        endTime: 3.8,
        x: 0.5,
        y: 0.78,
        fontSize: 44,
        fontWeight: '700',
        color: '#FFFFFF',
        backgroundColor: 'rgba(11, 12, 14, 0.72)',
        align: 'center',
        animation: 'slide-up',
        listStyle: 'none',
        bulletColor: '#F05232',
        bulletStagger: false,
      },
      {
        id: 'txt-cafe',
        content: 'Café especial na rota',
        startTime: 4.9,
        endTime: 8.1,
        x: 0.5,
        y: 0.82,
        fontSize: 36,
        fontWeight: '700',
        color: '#FEF3C7',
        backgroundColor: 'rgba(11, 12, 14, 0.65)',
        align: 'center',
        animation: 'fade',
        listStyle: 'none',
        bulletColor: '#F05232',
        bulletStagger: false,
      },
    ],
    stickers: [
      {
        id: 'stk-rec',
        kind: 'rec-frame',
        label: 'Moldura REC',
        startTime: 0,
        endTime: 4.4,
        x: 0.5,
        y: 0.5,
        scale: 1,
        rotation: 0,
        color: '#F4F5F7',
        opacity: 0.75,
      },
    ],
    audios: [
      {
        id: 'aud-lofi-1',
        name: 'Lo-Fi Suave',
        sourceType: 'synth',
        synthId: 'lofi-suave',
        startTime: 0,
        duration: 13,
        sourceDuration: 16,
        trimStart: 0,
        volume: 80,
        muted: false,
        fadeIn: 0.8,
        fadeOut: 1.2,
      },
    ],
  };
}
