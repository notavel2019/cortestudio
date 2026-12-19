import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Captions,
  Diamond,
  Film,
  Layers,
  ListChecks,
  Pause,
  Play,
  Scissors,
  Volume2,
  Zap,
} from 'lucide-react';
import { DEMO_MEDIA } from '../editor/presets';

export type ShowcaseEffectId =
  | 'silencio'
  | 'legendas'
  | 'audio'
  | 'bullets'
  | 'pip'
  | 'keyframes'
  | 'vhs'
  | 'glitch';

interface ShowcasePreset {
  id: ShowcaseEffectId;
  label: string;
  tabLabel: string;
  shortDesc: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SHOWCASE_PRESETS: ShowcasePreset[] = [
  {
    id: 'silencio',
    label: 'Remover Silêncio',
    tabLabel: 'Sem Silêncio',
    shortDesc: 'Detecta pausas no áudio, permite preservar pausas de efeito e corta vídeo e som juntos fechando os espaços.',
    category: 'Corte automático',
    icon: Scissors,
  },
  {
    id: 'legendas',
    label: 'Legendas PT-BR',
    tabLabel: 'Legendas',
    shortDesc: 'Transcreve a fala em português com destaque palavra por palavra, preset CorteStudio Coral e corte direto pelo texto.',
    category: 'Texto & Legenda',
    icon: Captions,
  },
  {
    id: 'audio',
    label: 'Limpar Áudio',
    tabLabel: 'Limpar Áudio',
    shortDesc: 'Reduz ruído de fundo, separa volume da voz e da trilha e aplica auto-ducking quando sua explicação entra.',
    category: 'Áudio limpo',
    icon: Volume2,
  },
  {
    id: 'bullets',
    label: 'Bullet Points',
    tabLabel: 'Bullet Points',
    shortDesc: 'Tópicos, títulos, preços e CTAs animados em sequência para aulas, Reels e demonstrações de produtos.',
    category: 'Texto dinâmico',
    icon: ListChecks,
  },
  {
    id: 'pip',
    label: 'Camadas & PiP',
    tabLabel: 'Camadas PiP',
    shortDesc: 'Mostre um close do produto ou captura de tela enquanto sua narração ou rosto continua no canto.',
    category: 'Multicamada',
    icon: Layers,
  },
  {
    id: 'keyframes',
    label: 'Quadros-chave',
    tabLabel: 'Quadros-chave',
    shortDesc: 'Zoom suave, rotação e movimento contínuo interpolados entre pontos na timeline (tecla K).',
    category: 'Animação Pro',
    icon: Diamond,
  },
  {
    id: 'vhs',
    label: 'VHS Retrô',
    tabLabel: 'VHS Retrô',
    shortDesc: 'Linhas de varredura, aberração cromática e granulação analógica aplicadas em tempo real.',
    category: 'Efeito de vídeo',
    icon: Film,
  },
  {
    id: 'glitch',
    label: 'Glitch RGB',
    tabLabel: 'Glitch RGB',
    shortDesc: 'Cortes digitais horizontais com separação de canais vermelho e ciano para transições chamativas.',
    category: 'Efeito de vídeo',
    icon: Zap,
  },
];

const SCENES = [
  { id: 'sunset', label: 'Pôr do Sol', src: DEMO_MEDIA.sunset, accent: '#FF5A36' },
  { id: 'coffee', label: 'Café Criativo', src: DEMO_MEDIA.coffee, accent: '#F59E0B' },
  { id: 'city', label: 'Noite Urbana', src: DEMO_MEDIA.city, accent: '#38BDF8' },
];

const CAPTION_WORDS = [
  'Agora',
  'você',
  'corta',
  'pausas',
  'e',
  'legenda',
  'em',
  'português',
  'com',
  '1',
  'clique.',
];

interface LiveEffectsShowcaseProps {
  onTryInEditor: () => void;
}

export const LiveEffectsShowcase: React.FC<LiveEffectsShowcaseProps> = ({ onTryInEditor }) => {
  const [activeEffect, setActiveEffect] = useState<ShowcaseEffectId>('silencio');
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [intensity, setIntensity] = useState(75);
  const [isPlaying, setIsPlaying] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  const timeRef = useRef(1.8);

  const currentPreset =
    SHOWCASE_PRESETS.find((p) => p.id === activeEffect) ?? SHOWCASE_PRESETS[0];

  // Preload demo images once
  useEffect(() => {
    SCENES.forEach((scene) => {
      if (imagesRef.current[scene.src]) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = scene.src;
      imagesRef.current[scene.src] = img;
    });
  }, []);

  // Live interactive canvas renderer showcasing real creator features & effects
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = 0;
    let isVisible = true;
    const frameInterval = 1000 / 20;

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.05 },
          )
        : null;
    observer?.observe(canvas);

    const draw = (now: number) => {
      if (!isVisible && lastDraw > 0) {
        if (isPlaying && !reducedMotion) rafId = requestAnimationFrame(draw);
        return;
      }
      if (now - lastDraw < frameInterval && lastDraw > 0) {
        if (isPlaying && !reducedMotion) rafId = requestAnimationFrame(draw);
        return;
      }
      const dt = Math.min(0.08, (now - lastDraw) / 1000 || 0.04);
      lastDraw = now;

      if (isPlaying && !reducedMotion) {
        timeRef.current = (timeRef.current + dt) % 6;
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${(timeRef.current / 6).toFixed(4)})`;
      }

      const t = timeRef.current;
      const w = canvas.width;
      const h = canvas.height;
      const power = intensity / 100;
      const scene = SCENES[activeSceneIdx] ?? SCENES[0];
      const mainImg = imagesRef.current[scene.src];
      const pipScene = SCENES[(activeSceneIdx + 1) % SCENES.length];
      const pipImg = imagesRef.current[pipScene.src];

      ctx.save();
      ctx.fillStyle = '#0B0F1A';
      ctx.fillRect(0, 0, w, h);

      // Compute keyframe zoom / rotation when keyframes mode is active
      const kfPhase = 0.5 - 0.5 * Math.cos((t / 6) * Math.PI * 2);
      const scale =
        activeEffect === 'keyframes'
          ? 1 + 0.24 * power * kfPhase
          : 1.03 + 0.03 * Math.sin(t * 0.9);
      const rot =
        activeEffect === 'keyframes' ? ((kfPhase - 0.5) * 8 * power * Math.PI) / 180 : 0;

      // Apply base color grading
      if (activeEffect === 'vhs') {
        ctx.filter = `contrast(${108 + Math.round(14 * power)}%) saturate(${112 + Math.round(24 * power)}%)`;
      } else {
        ctx.filter = 'none';
      }

      if (mainImg && mainImg.complete && mainImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(rot);
        const imgRatio = mainImg.naturalWidth / mainImg.naturalHeight;
        const canvasRatio = w / h;
        let dw = w * scale;
        let dh = h * scale;
        if (imgRatio > canvasRatio) {
          dh = h * scale;
          dw = dh * imgRatio;
        } else {
          dw = w * scale;
          dh = dw / imgRatio;
        }
        ctx.drawImage(mainImg, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#1E293B');
        grad.addColorStop(1, '#FF4F38');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.filter = 'none';

      // Feature 1: Silence Remover live waveform + pause detection overlay
      if (activeEffect === 'silencio') {
        const scrim = ctx.createLinearGradient(0, h * 0.42, 0, h);
        scrim.addColorStop(0, 'rgba(10, 14, 24, 0.05)');
        scrim.addColorStop(1, 'rgba(10, 14, 24, 0.92)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);

        // Top-left status bar inside preview
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.beginPath();
        ctx.roundRect(20, 20, 290, 34, 10);
        ctx.fill();
        ctx.fillStyle = '#FF5A36';
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('REMOVEDOR DE SILÊNCIO', 34, 41);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(`-${Math.round(24 + 18 * power)}% pausas`, 208, 41);

        // Waveform track box
        const boxX = 22;
        const boxY = h - 122;
        const boxW = w - 44;
        const boxH = 100;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 14);
        ctx.fill();
        ctx.stroke();

        const bars = 68;
        const innerX = boxX + 16;
        const innerW = boxW - 32;
        const barSlot = innerW / bars;
        const baseY = boxY + 68;

        // Highlight two silence zones (one to cut, one preserved)
        const cutStart = Math.floor(bars * 0.28);
        const cutEnd = Math.floor(bars * 0.45);
        const keepStart = Math.floor(bars * 0.7);
        const keepEnd = Math.floor(bars * 0.8);

        ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
        ctx.fillRect(innerX + cutStart * barSlot, boxY + 14, (cutEnd - cutStart) * barSlot, 60);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
        ctx.fillRect(innerX + keepStart * barSlot, boxY + 14, (keepEnd - keepStart) * barSlot, 60);

        for (let i = 0; i < bars; i++) {
          const inCut = i >= cutStart && i <= cutEnd;
          const inKeep = i >= keepStart && i <= keepEnd;
          const rawAmp =
            inCut || inKeep
              ? 0.08 + 0.04 * Math.abs(Math.sin(i * 1.9))
              : 0.35 + 0.6 * Math.abs(Math.sin(i * 0.72 + t * 2.2) * Math.cos(i * 0.31));
          const bh = Math.max(5, Math.round(rawAmp * (42 + 12 * power)));
          const bx = innerX + i * barSlot;
          ctx.fillStyle = inCut ? '#F87171' : inKeep ? '#FBBF24' : '#34D399';
          ctx.beginPath();
          ctx.roundRect(bx, baseY - bh, Math.max(3, barSlot - 2.5), bh, 2);
          ctx.fill();
        }

        // Labels under the waveform zones
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#FCA5A5';
        ctx.fillText('Cortar pausa 1.2s', innerX + cutStart * barSlot, boxY + 89);
        ctx.fillStyle = '#FCD34D';
        ctx.fillText('Preservar', innerX + keepStart * barSlot, boxY + 89);
        ctx.fillStyle = '#94A3B8';
        ctx.fillText('Voz sincronizada', innerX, boxY + 89);

        // Moving playhead
        const px = innerX + innerW * (t / 6);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(px - 1, boxY + 10, 2, 74);
      }

      // Feature 2: Portuguese Auto Captions (CorteStudio Coral preset) + Distinct Commands
      if (activeEffect === 'legendas') {
        const scrim = ctx.createLinearGradient(0, h * 0.4, 0, h);
        scrim.addColorStop(0, 'rgba(10, 14, 24, 0.08)');
        scrim.addColorStop(1, 'rgba(10, 14, 24, 0.88)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);

        // Top mini transcript strip showing the two explicit commands
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.beginPath();
        ctx.roundRect(20, 20, w - 40, 44, 12);
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('“Tramontinha” → “Tramontina”', 34, 46);

        // Two distinct action chips in the preview
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        ctx.beginPath();
        ctx.roundRect(w - 310, 29, 134, 26, 8);
        ctx.fill();
        ctx.fillStyle = '#6EE7B7';
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Corrigir legenda', w - 294, 46);

        ctx.fillStyle = 'rgba(255, 79, 56, 0.24)';
        ctx.beginPath();
        ctx.roundRect(w - 168, 29, 136, 26, 8);
        ctx.fill();
        ctx.fillStyle = '#FF9080';
        ctx.fillText('Cortar do vídeo', w - 151, 46);

        // Active CorteStudio Coral caption at bottom
        const activeWordIdx = Math.floor((t / 6) * CAPTION_WORDS.length) % CAPTION_WORDS.length;
        const line1 = CAPTION_WORDS.slice(0, 6);
        const line2 = CAPTION_WORDS.slice(6);

        const drawCaptionLine = (words: string[], startIdx: number, cy: number) => {
          ctx.font = '800 22px "Bricolage Grotesque", sans-serif';
          const gap = 9;
          const widths = words.map((word) => ctx.measureText(word).width);
          const totalW = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
          let curX = (w - totalW) / 2;

          // Backdrop box
          ctx.fillStyle = `rgba(11, 15, 26, ${0.65 + 0.25 * power})`;
          ctx.beginPath();
          ctx.roundRect(curX - 16, cy - 26, totalW + 32, 36, 10);
          ctx.fill();

          words.forEach((word, idx) => {
            const globalIdx = startIdx + idx;
            const isCurrent = globalIdx === activeWordIdx;
            if (isCurrent) {
              ctx.fillStyle = '#FF4F38';
              ctx.beginPath();
              ctx.roundRect(curX - 6, cy - 22, widths[idx] + 12, 28, 7);
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
            } else {
              ctx.fillStyle = '#F8FAFC';
            }
            ctx.fillText(word, curX, cy);
            curX += widths[idx] + gap;
          });
        };

        drawCaptionLine(line1, 0, h - 78);
        drawCaptionLine(line2, line1.length, h - 34);
      }

      // Feature 3: Audio Cleanup & Auto-Ducking visualizer
      if (activeEffect === 'audio') {
        const scrim = ctx.createLinearGradient(0, h * 0.32, 0, h);
        scrim.addColorStop(0, 'rgba(10, 14, 24, 0.14)');
        scrim.addColorStop(1, 'rgba(10, 14, 24, 0.92)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);

        const panelX = 24;
        const panelY = h - 144;
        const panelW = w - 48;
        const panelH = 122;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(panelX, panelY, panelW, panelH, 16);
        ctx.fill();
        ctx.stroke();

        const isSpeaking = Math.sin(t * 2.1) > -0.25;
        const voiceLevel = isSpeaking ? 0.78 + 0.18 * Math.sin(t * 11) : 0.12;
        const musicLevel = isSpeaking ? 0.24 : 0.72;

        // Header line
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Limpeza de Voz + Auto-Ducking', panelX + 18, panelY + 28);
        ctx.fillStyle = '#34D399';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(`Ruído -${Math.round(45 + 40 * power)}%`, panelX + panelW - 110, panelY + 28);

        // Voice Meter
        const meterX = panelX + 135;
        const meterW = panelW - 210;
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Voz (limpa)', panelX + 18, panelY + 62);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.roundRect(meterX, panelY + 50, meterW, 14, 7);
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.roundRect(meterX, panelY + 50, Math.round(meterW * voiceLevel), 14, 7);
        ctx.fill();
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText('115%', meterX + meterW + 14, panelY + 62);

        // Music Meter (ducks when voice speaks)
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Trilha musical', panelX + 18, panelY + 96);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.roundRect(meterX, panelY + 84, meterW, 14, 7);
        ctx.fill();
        ctx.fillStyle = isSpeaking ? '#FF5A36' : '#38BDF8';
        ctx.beginPath();
        ctx.roundRect(meterX, panelY + 84, Math.round(meterW * musicLevel), 14, 7);
        ctx.fill();
        ctx.fillStyle = isSpeaking ? '#FF9080' : '#7DD3FC';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(isSpeaking ? 'Ducking' : 'Normal', meterX + meterW + 14, panelY + 96);
      }

      // Effect 4: VHS Retro
      if (activeEffect === 'vhs') {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.14 + 0.16 * power})`;
        for (let y = 0; y < h; y += 4) {
          ctx.fillRect(0, y, w, 1.5);
        }
        const bandY = ((t * 95) % (h + 60)) - 30;
        ctx.fillStyle = `rgba(255, 59, 92, ${0.18 * power})`;
        ctx.fillRect(0, bandY, w, 12);
        ctx.fillStyle = `rgba(56, 189, 248, ${0.16 * power})`;
        ctx.fillRect(0, bandY + 5, w, 7);

        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.fillText('PLAY  ▶  SP', 22, 34);
        ctx.fillText(`00:0${Math.floor(t)}:${String(Math.floor((t % 1) * 30)).padStart(2, '0')}`, w - 108, h - 22);
      }

      // Effect 5: Glitch RGB
      if (activeEffect === 'glitch' && mainImg && mainImg.complete && mainImg.naturalWidth > 0) {
        const slices = 5;
        for (let i = 0; i < slices; i++) {
          const seed = Math.sin(t * 14 + i * 3.7);
          if (seed > 0.15) {
            const sy = Math.floor(((i + 0.5) / slices) * h);
            const sh = Math.floor(14 + Math.abs(seed) * 28);
            const shift = Math.round(seed * 34 * power);
            ctx.save();
            ctx.globalAlpha = 0.72;
            ctx.drawImage(canvas, 0, sy, w, sh, shift, sy, w, sh);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 46, 99, 0.22)' : 'rgba(56, 189, 248, 0.22)';
            ctx.fillRect(0, sy, w, sh);
            ctx.restore();
          }
        }
      }

      // Effect 6: Bullet Points staggered reveal
      if (activeEffect === 'bullets') {
        const scrim = ctx.createLinearGradient(0, h * 0.3, w * 0.72, h);
        scrim.addColorStop(0, 'rgba(10, 14, 24, 0.78)');
        scrim.addColorStop(1, 'rgba(10, 14, 24, 0.12)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);

        const bullets = [
          '1. Remova silêncios e vícios em segundos',
          '2. Gere legendas em português editáveis',
          '3. Exporte Reels 1080×1920 MP4 em 1 clique',
        ];
        const visibleCount = Math.min(3, Math.floor((t / 1.45) % 4) + 1);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 18px "Bricolage Grotesque", sans-serif';
        ctx.fillText('Fluxo rápido para Reels e aulas', 28, 138);

        bullets.slice(0, visibleCount).forEach((line, idx) => {
          const y = 178 + idx * 44;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.beginPath();
          ctx.roundRect(24, y - 24, 410, 34, 10);
          ctx.fill();
          ctx.fillStyle = '#FF5A36';
          ctx.beginPath();
          ctx.arc(40, y - 7, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#F8FAFC';
          ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(line, 54, y - 2);
        });
      }

      // Effect 7: Multi-Layer PiP
      if (activeEffect === 'pip') {
        const pipW = Math.round(w * 0.34);
        const pipH = Math.round(h * 0.36);
        const pipX = w - pipW - 22;
        const pipY = 24 + Math.round(Math.sin(t * 2) * 5);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.roundRect(pipX, pipY, pipW, pipH, 14);
        ctx.clip();
        if (pipImg && pipImg.complete && pipImg.naturalWidth > 0) {
          ctx.drawImage(pipImg, pipX, pipY, pipW, pipH);
        } else {
          ctx.fillStyle = '#334155';
          ctx.fillRect(pipX, pipY, pipW, pipH);
        }
        ctx.restore();

        ctx.strokeStyle = '#FF5A36';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(pipX, pipY, pipW, pipH, 14);
        ctx.stroke();

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(pipX + 10, pipY + pipH - 30, 134, 22, 7);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Close do Produto · PiP', pipX + 18, pipY + pipH - 15);
      }

      // Effect 8: Keyframes Motion Path Overlay
      if (activeEffect === 'keyframes') {
        const padX = 40;
        const barY = h - 38;
        const barW = w - padX * 2;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.beginPath();
        ctx.roundRect(padX - 14, barY - 22, barW + 28, 42, 12);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padX, barY);
        ctx.lineTo(padX + barW, barY);
        ctx.stroke();

        [0.05, 0.5, 0.95].forEach((kfPos) => {
          const kx = padX + barW * kfPos;
          ctx.save();
          ctx.translate(kx, barY);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#F59E0B';
          ctx.fillRect(-5, -5, 10, 10);
          ctx.restore();
        });

        const px = padX + barW * (t / 6);
        ctx.fillStyle = '#FF4F38';
        ctx.fillRect(px - 1.5, barY - 12, 3, 24);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(`Zoom ${Math.round(scale * 100)}%`, padX, barY - 8);
      }

      ctx.restore();
      if (isPlaying && !reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [activeEffect, activeSceneIdx, intensity, isPlaying]);

  return (
    <div
      data-testid="live-effects-showcase"
      data-active-effect={activeEffect}
      className="neo-shadow-lg overflow-hidden rounded-2xl border-2 border-[#191817] bg-[#FFFFFF]"
    >
      {/* Interactive Stage Header — dark charcoal neo-brutalist strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#191817] bg-[#191817] px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-condensed text-lg font-black uppercase tracking-wide text-white truncate">
            {currentPreset.label}
          </span>
          <span className="hidden sm:inline font-condensed text-xs font-extrabold uppercase tracking-wider text-[#D93E12] whitespace-nowrap">
            / {currentPreset.category}
          </span>
        </div>

        {/* Scene Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#252321] p-1 shrink-0">
          {SCENES.map((scene, idx) => {
            const selected = idx === activeSceneIdx;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => setActiveSceneIdx(idx)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  selected
                    ? 'bg-[#D93E12] text-white'
                    : 'text-[#E2E1D8]/75 hover:text-white'
                }`}
              >
                {scene.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Preview Canvas + Mini Timeline Bar */}
      <div className="relative bg-[#121110]">
        <canvas
          ref={canvasRef}
          width={640}
          height={360}
          className="block aspect-video w-full object-cover"
          aria-label={`Prévia ao vivo de ${currentPreset.label}`}
        />

        {/* Bottom Scrubber & Play Control */}
        <div className="flex flex-wrap items-center gap-3 border-t-2 border-[#191817] bg-[#191817] px-4 py-3 text-white sm:px-6">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pausar demonstração' : 'Reproduzir demonstração'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-[#D93E12] hover:border-[#D93E12] transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
          </button>

          <div className="relative h-2 flex-1 min-w-[120px] overflow-hidden rounded-full bg-white/15">
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left rounded-full bg-[#D93E12]"
              style={{ transform: 'scaleX(0.3)' }}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="demo-intensity" className="text-[11px] font-semibold uppercase tracking-wide text-[#E2E1D8]/80">
              Intensidade
            </label>
            <input
              id="demo-intensity"
              type="range"
              min={20}
              max={100}
              value={intensity}
              onChange={(e) => setIntensity(Number(e.target.value))}
              className="studio-slider w-20 sm:w-24"
            />
            <span className="w-8 text-right font-mono text-[11px] font-bold text-white tabular-nums">
              {intensity}%
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Feature & Effect Tabs Grid */}
      <div className="bg-[#F4F1EC] p-4 sm:p-6">
        <div
          role="tablist"
          aria-label="Selecionar demonstração de recurso ou efeito"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {SHOWCASE_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const active = preset.id === activeEffect;
            return (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveEffect(preset.id)}
                className={`flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-xs font-bold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#191817] bg-[#D93E12] text-white shadow-[3px_3px_0px_#191817]'
                    : 'border-[#191817]/20 bg-white text-[#191817] hover:border-[#191817] hover:bg-[#E2E1D8]/50'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{preset.tabLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col gap-4 border-t-2 border-[#191817]/15 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-editorial text-sm leading-relaxed text-[#44403C]">
            {currentPreset.shortDesc}
          </p>
          <button
            type="button"
            onClick={onTryInEditor}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-[#191817] bg-[#191817] px-5 py-2 font-condensed text-sm font-black uppercase tracking-wider text-white hover:bg-[#D93E12] hover:border-[#D93E12] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Testar no editor</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
