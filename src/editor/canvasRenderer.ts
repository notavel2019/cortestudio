import {
  buildCssFilterString,
  formatBulletLines,
  getVisibleBulletCount,
  interpolateKeyframes,
  resolveFrameAtTime,
} from './timelineEngine';
import { FILTER_PRESETS } from './presets';
import {
  DEFAULT_SUBTITLE_STYLE,
  getActiveSubtitleAtTime,
} from './speechCutEngine';
import {
  OverlayLayer,
  StickerOverlay,
  SubtitleCue,
  SubtitleStyle,
  TextOverlay,
  VideoClip,
  VideoProject,
} from './types';

export type LoadedMediaMap = Map<string, HTMLImageElement | HTMLVideoElement>;
export type VideoFrameCache = Map<string, HTMLCanvasElement>;

const defaultFrameCache: VideoFrameCache = new Map();

function getStableVideoSource(
  video: HTMLVideoElement,
  cacheKey: string,
  frameCache: VideoFrameCache,
): { source: CanvasImageSource | null; width: number; height: number } {
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  if (video.readyState >= 2 && vw > 0 && vh > 0) {
    if (!video.seeking) {
      let cached = frameCache.get(cacheKey);
      const maxEdge = 1280;
      const scale = Math.min(1, maxEdge / Math.max(vw, vh));
      const cw = Math.max(2, Math.round(vw * scale));
      const ch = Math.max(2, Math.round(vh * scale));
      if (!cached) {
        cached = document.createElement('canvas');
        frameCache.set(cacheKey, cached);
      }
      if (cached.width !== cw || cached.height !== ch) {
        cached.width = cw;
        cached.height = ch;
      }
      const cctx = cached.getContext('2d');
      if (cctx) {
        try {
          cctx.drawImage(video, 0, 0, cw, ch);
          // Keep the small cache only for seeks. Render the decoded frame at native resolution.
          return { source: video, width: vw, height: vh };
        } catch {
          // Ignore transient frame copy errors
        }
      }
      return { source: video, width: vw, height: vh };
    }

    const cached = frameCache.get(cacheKey);
    if (cached && cached.width > 0 && cached.height > 0) {
      return { source: cached, width: vw, height: vh };
    }
    return { source: video, width: vw, height: vh };
  }

  const cached = frameCache.get(cacheKey);
  if (cached && cached.width > 0 && cached.height > 0) {
    return { source: cached, width: vw || cached.width, height: vh || cached.height };
  }

  return { source: null, width: vw || 1280, height: vh || 720 };
}

function drawClipLayer(
  ctx: CanvasRenderingContext2D,
  clip: VideoClip,
  media: HTMLImageElement | HTMLVideoElement | undefined,
  frameCache: VideoFrameCache,
  width: number,
  height: number,
  progress: number,
  currentTime: number,
  elapsedInClip: number,
  effectiveDuration: number,
  alpha = 1,
  offsetX = 0,
  extraScale = 1,
) {
  const kf = interpolateKeyframes(clip.keyframes, elapsedInClip, {
    x: 0.5,
    y: 0.5,
    scale: clip.scale,
    rotation: 0,
    opacity: clip.opacity ?? 1,
    effectIntensity: clip.effectIntensity ?? 65,
  });

  const effect = clip.effect ?? 'none';
  const intensity = Math.max(0, Math.min(1, kf.effectIntensity / 100));

  // Clip opacity + video fade-in / fade-out
  let clipAlpha = alpha * kf.opacity;
  if (clip.fadeIn && clip.fadeIn > 0.05 && elapsedInClip < clip.fadeIn) {
    clipAlpha *= Math.max(0, elapsedInClip / clip.fadeIn);
  }
  const timeLeft = Math.max(0, effectiveDuration - elapsedInClip);
  if (clip.fadeOut && clip.fadeOut > 0.05 && timeLeft < clip.fadeOut) {
    clipAlpha *= Math.max(0, timeLeft / clip.fadeOut);
  }

  // Animated transform offsets for Handheld & Zoom-Pulse video effects
  let fxOffsetX = 0;
  let fxOffsetY = 0;
  let fxScale = 1;
  let fxRotRad = 0;

  if (effect === 'handheld') {
    fxOffsetX = Math.sin(currentTime * 6.5) * width * 0.012 * intensity;
    fxOffsetY = Math.cos(currentTime * 5.2) * height * 0.012 * intensity;
    fxRotRad = Math.sin(currentTime * 3.8) * 0.018 * intensity;
    fxScale = 1 + 0.04 * intensity;
  } else if (effect === 'zoom-pulse') {
    const beat = Math.pow(Math.abs(Math.sin(currentTime * Math.PI * 1.6)), 3);
    fxScale = 1 + beat * 0.1 * intensity;
  }

  const kfOffsetX = (kf.x - 0.5) * width;
  const kfOffsetY = (kf.y - 0.5) * height;
  const kfRotRad = (kf.rotation * Math.PI) / 180;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, clipAlpha));
  ctx.translate(width / 2 + offsetX + fxOffsetX + kfOffsetX, height / 2 + fxOffsetY + kfOffsetY);

  // Clip rotation & mirror
  if (clip.rotation !== 0 || fxRotRad !== 0 || kfRotRad !== 0) {
    ctx.rotate((clip.rotation * Math.PI) / 180 + fxRotRad + kfRotRad);
  }
  const flipX = clip.flipH ? -1 : 1;

  // Ken Burns subtle motion for images
  let kbScale = 1;
  let kbPanX = 0;
  if (clip.kind === 'image') {
    if (clip.kenBurns === 'zoom-in') {
      kbScale = 1 + progress * 0.09;
    } else if (clip.kenBurns === 'zoom-out') {
      kbScale = 1.09 - progress * 0.09;
    } else if (clip.kenBurns === 'pan-right') {
      kbScale = 1.08;
      kbPanX = (progress - 0.5) * width * 0.06;
    }
  }

  const totalScale = kf.scale * extraScale * kbScale * fxScale;
  ctx.scale(flipX * totalScale, totalScale);

  // Combine color filters with soft-glow blur if active
  const { brightness, contrast, saturation, warmth } = clip.filters;
  const baseFilter = brightness || contrast || saturation || warmth
    ? buildCssFilterString(clip.filters) : 'none';
  ctx.filter =
    effect === 'soft-glow'
      ? `${baseFilter === 'none' ? '' : baseFilter + ' '}brightness(${(1 + 0.15 * intensity).toFixed(2)}) blur(${(2.4 * intensity).toFixed(1)}px)`
      : baseFilter;

  let mediaW = 16;
  let mediaH = 9;
  let drawSource: CanvasImageSource | null = null;

  if (media instanceof HTMLImageElement) {
    mediaW = media.naturalWidth || 1280;
    mediaH = media.naturalHeight || 720;
    if (media.complete && media.naturalWidth > 0) {
      drawSource = media;
    }
  } else if (media instanceof HTMLVideoElement) {
    const resolved = getStableVideoSource(media, clip.src, frameCache);
    mediaW = resolved.width;
    mediaH = resolved.height;
    drawSource = resolved.source;
  }

  if (drawSource) {
    const isRotated90 = clip.rotation === 90 || clip.rotation === 270;
    const targetW = isRotated90 ? height : width;
    const targetH = isRotated90 ? width : height;

    const scaleRatio =
      clip.fitMode === 'cover'
        ? Math.max(targetW / mediaW, targetH / mediaH)
        : Math.min(targetW / mediaW, targetH / mediaH);

    const drawW = mediaW * scaleRatio;
    const drawH = mediaH * scaleRatio;

    if (effect === 'mirror-split') {
      // Draw left half normally, right half mirrored
      ctx.save();
      ctx.beginPath();
      ctx.rect(-width, -height, width, height * 2);
      ctx.clip();
      ctx.drawImage(drawSource, -drawW / 2 + kbPanX, -drawH / 2, drawW, drawH);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -height, width, height * 2);
      ctx.clip();
      ctx.scale(-1, 1);
      ctx.drawImage(drawSource, -drawW / 2 + kbPanX, -drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(drawSource, -drawW / 2 + kbPanX, -drawH / 2, drawW, drawH);

      // Soft glow crisp foreground pass
      if (effect === 'soft-glow') {
        ctx.filter = baseFilter;
        ctx.globalAlpha = Math.max(0.25, clipAlpha * 0.72);
        ctx.drawImage(drawSource, -drawW / 2 + kbPanX, -drawH / 2, drawW, drawH);
      }

      // Chromatic / Glitch horizontal offset pass
      if (effect === 'glitch' || effect === 'vhs') {
        const shiftPx = (effect === 'glitch' ? 14 : 6) * intensity;
        const pulse = effect === 'glitch' ? (Math.sin(currentTime * 19) > 0.35 ? 1 : 0.25) : 0.7;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.28 * intensity * pulse;
        ctx.drawImage(drawSource, -drawW / 2 + kbPanX + shiftPx * pulse, -drawH / 2, drawW, drawH);
        ctx.drawImage(drawSource, -drawW / 2 + kbPanX - shiftPx * pulse, -drawH / 2, drawW, drawH);
        ctx.restore();
      }
    }
  } else {
    const grad = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2);
    grad.addColorStop(0, '#181B22');
    grad.addColorStop(1, '#252A36');
    ctx.fillStyle = grad;
    ctx.fillRect(-width / 2, -height / 2, width, height);
  }

  ctx.restore();

  // Screen-space Post-Process Video Effects
  if (effect === 'vhs' && clipAlpha > 0.05) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.22 * intensity).toFixed(2)})`;
    const step = Math.max(4, Math.round(height / 140));
    for (let y = 0; y < height; y += step * 2) {
      ctx.fillRect(0, y, width, Math.max(1, step * 0.55));
    }
    // Moving VHS tracking bar
    const trackY = ((currentTime * 110) % (height + 80)) - 40;
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.08 * intensity).toFixed(2)})`;
    ctx.fillRect(0, trackY, width, 12);
    ctx.restore();
  } else if (effect === 'glitch' && clipAlpha > 0.05) {
    ctx.save();
    const bands = Math.max(2, Math.round(5 * intensity));
    for (let b = 0; b < bands; b++) {
      const seed = Math.sin(currentTime * 13 + b * 4.7);
      if (Math.abs(seed) > 0.45) {
        const by = ((seed * 0.5 + 0.5) * height) % height;
        const bh = Math.max(4, height * 0.028 * Math.abs(seed));
        ctx.fillStyle = b % 2 === 0 ? 'rgba(240, 82, 50, 0.24)' : 'rgba(56, 189, 248, 0.24)';
        ctx.fillRect(0, by, width, bh);
      }
    }
    ctx.restore();
  } else if (effect === 'film-grain' && clipAlpha > 0.05) {
    ctx.save();
    const specks = Math.round(140 * intensity);
    const frameSeed = Math.floor(currentTime * 24);
    for (let i = 0; i < specks; i++) {
      const rx = Math.abs(Math.sin(frameSeed * 12.989 + i * 78.233)) % 1;
      const ry = Math.abs(Math.cos(frameSeed * 45.164 + i * 31.719)) % 1;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect(rx * width, ry * height, 2, 2);
    }
    ctx.restore();
  } else if (effect === 'cinema-bars' && clipAlpha > 0.05) {
    ctx.save();
    const barH = Math.round(height * (0.07 + 0.08 * intensity));
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
    ctx.restore();
  }

  // Optional Vignette pass
  if (clip.filters.vignette > 0 && clipAlpha > 0.05) {
    ctx.save();
    ctx.globalAlpha = (clip.filters.vignette / 100) * 0.72 * clipAlpha;
    const radius = Math.max(width, height) * 0.68;
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      radius * 0.35,
      width / 2,
      height / 2,
      radius,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function drawOverlayLayer(
  ctx: CanvasRenderingContext2D,
  layer: OverlayLayer,
  media: HTMLImageElement | HTMLVideoElement | undefined,
  frameCache: VideoFrameCache,
  width: number,
  height: number,
  currentTime: number,
) {
  const localTime = Math.max(0, currentTime - layer.startTime);
  const kf = interpolateKeyframes(layer.keyframes, localTime, {
    x: layer.x,
    y: layer.y,
    scale: layer.scale,
    rotation: layer.rotation,
    opacity: layer.opacity,
    effectIntensity: layer.effectIntensity ?? 65,
  });

  const effect = layer.effect ?? 'none';
  const intensity = Math.max(0, Math.min(1, kf.effectIntensity / 100));

  let fxOffsetX = 0;
  let fxOffsetY = 0;
  let fxScale = 1;
  let fxRotRad = 0;
  if (effect === 'handheld') {
    fxOffsetX = Math.sin(currentTime * 6.5) * width * 0.008 * intensity;
    fxOffsetY = Math.cos(currentTime * 5.2) * height * 0.008 * intensity;
    fxRotRad = Math.sin(currentTime * 3.8) * 0.025 * intensity;
    fxScale = 1 + 0.03 * intensity;
  } else if (effect === 'zoom-pulse') {
    const beat = Math.pow(Math.abs(Math.sin(currentTime * Math.PI * 1.6)), 3);
    fxScale = 1 + beat * 0.1 * intensity;
  }

  const cx = kf.x * width + fxOffsetX;
  const cy = kf.y * height + fxOffsetY;
  const baseDim = Math.min(width, height) * 0.42 * kf.scale * fxScale;

  let drawW = baseDim * 1.15;
  let drawH = baseDim * 0.78;
  let drawSource: CanvasImageSource | null = null;

  if (layer.kind === 'image' && media instanceof HTMLImageElement) {
    if (media.complete && media.naturalWidth > 0) {
      drawSource = media;
      const ar = media.naturalWidth / media.naturalHeight;
      if (ar >= 1) {
        drawW = baseDim;
        drawH = baseDim / ar;
      } else {
        drawH = baseDim;
        drawW = baseDim * ar;
      }
    }
  } else if (layer.kind === 'video' && media instanceof HTMLVideoElement) {
    const resolved = getStableVideoSource(media, `layer:${layer.id}:${layer.src || ''}`, frameCache);
    if (resolved.source) {
      drawSource = resolved.source;
      const ar = (resolved.width || 16) / (resolved.height || 9);
      if (ar >= 1) {
        drawW = baseDim;
        drawH = baseDim / ar;
      } else {
        drawH = baseDim;
        drawW = baseDim * ar;
      }
    }
  }

  const radius = Math.min(drawW * 0.45, drawH * 0.45, ((layer.borderRadius ?? 16) * Math.min(width, height)) / 720);

  // Resolve PiP color filter preset
  const filterPreset =
    layer.filterPreset && layer.filterPreset !== 'original'
      ? FILTER_PRESETS.find((f) => f.id === layer.filterPreset)
      : undefined;
  const baseFilter = filterPreset
    ? buildCssFilterString({ preset: filterPreset.id, ...filterPreset.values })
    : 'none';

  ctx.save();
  ctx.globalAlpha = Math.max(0.02, Math.min(1, kf.opacity));
  ctx.translate(cx, cy);
  if (kf.rotation !== 0 || fxRotRad !== 0) {
    ctx.rotate((kf.rotation * Math.PI) / 180 + fxRotRad);
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;

  ctx.beginPath();
  ctx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, radius);

  if (layer.kind === 'color-card') {
    ctx.fillStyle = layer.color || '#FF4F38';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.save();
    ctx.clip();
    drawOverlayPostEffects(ctx, effect, intensity, drawW, drawH, currentTime);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.003);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#181B22';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.save();
    ctx.clip();
    if (drawSource) {
      const effectiveFilter =
        effect === 'soft-glow'
          ? `${baseFilter === 'none' ? '' : `${baseFilter} `}brightness(${(1 + 0.16 * intensity).toFixed(2)}) blur(${(2.4 * intensity).toFixed(1)}px)`
          : baseFilter;
      ctx.filter = effectiveFilter;

      if (effect === 'mirror-split') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-drawW / 2, -drawH / 2, drawW / 2, drawH);
        ctx.clip();
        ctx.drawImage(drawSource, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, -drawH / 2, drawW / 2, drawH);
        ctx.clip();
        ctx.scale(-1, 1);
        ctx.drawImage(drawSource, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      } else {
        ctx.drawImage(drawSource, -drawW / 2, -drawH / 2, drawW, drawH);

        if (effect === 'soft-glow') {
          ctx.filter = baseFilter;
          ctx.globalAlpha = Math.max(0.25, kf.opacity * 0.72);
          ctx.drawImage(drawSource, -drawW / 2, -drawH / 2, drawW, drawH);
        }

        if (effect === 'glitch' || effect === 'vhs') {
          const shiftPx = (effect === 'glitch' ? 10 : 5) * intensity;
          const pulse = effect === 'glitch' ? (Math.sin(currentTime * 19) > 0.35 ? 1 : 0.25) : 0.7;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.3 * intensity * pulse;
          ctx.drawImage(drawSource, -drawW / 2 + shiftPx * pulse, -drawH / 2, drawW, drawH);
          ctx.drawImage(drawSource, -drawW / 2 - shiftPx * pulse, -drawH / 2, drawW, drawH);
          ctx.restore();
        }
      }
      ctx.filter = 'none';
    }

    drawOverlayPostEffects(ctx, effect, intensity, drawW, drawH, currentTime);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.003);
    ctx.stroke();
  }

  ctx.restore();
}

function drawOverlayPostEffects(
  ctx: CanvasRenderingContext2D,
  effect: NonNullable<OverlayLayer['effect']>,
  intensity: number,
  drawW: number,
  drawH: number,
  currentTime: number,
) {
  if (intensity <= 0.01 || effect === 'none') return;
  const x0 = -drawW / 2;
  const y0 = -drawH / 2;

  if (effect === 'vhs') {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.24 * intensity).toFixed(2)})`;
    const step = Math.max(3, Math.round(drawH / 70));
    for (let y = y0; y < y0 + drawH; y += step * 2) {
      ctx.fillRect(x0, y, drawW, Math.max(1, step * 0.55));
    }
    const trackY = y0 + (((currentTime * 80) % (drawH + 40)) - 20);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.1 * intensity).toFixed(2)})`;
    ctx.fillRect(x0, trackY, drawW, 8);
    ctx.restore();
  } else if (effect === 'glitch') {
    ctx.save();
    const bands = Math.max(2, Math.round(4 * intensity));
    for (let b = 0; b < bands; b++) {
      const seed = Math.sin(currentTime * 13 + b * 4.7);
      if (Math.abs(seed) > 0.42) {
        const by = y0 + (((seed * 0.5 + 0.5) * drawH) % drawH);
        const bh = Math.max(3, drawH * 0.045 * Math.abs(seed));
        ctx.fillStyle = b % 2 === 0 ? 'rgba(240, 82, 50, 0.28)' : 'rgba(56, 189, 248, 0.28)';
        ctx.fillRect(x0, by, drawW, bh);
      }
    }
    ctx.restore();
  } else if (effect === 'film-grain') {
    ctx.save();
    const specks = Math.round(70 * intensity);
    const frameSeed = Math.floor(currentTime * 24);
    for (let i = 0; i < specks; i++) {
      const rx = Math.abs(Math.sin(frameSeed * 12.989 + i * 78.233)) % 1;
      const ry = Math.abs(Math.cos(frameSeed * 45.164 + i * 31.719)) % 1;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.2)';
      ctx.fillRect(x0 + rx * drawW, y0 + ry * drawH, 2, 2);
    }
    ctx.restore();
  } else if (effect === 'cinema-bars') {
    ctx.save();
    const barH = Math.round(drawH * (0.08 + 0.09 * intensity));
    ctx.fillStyle = '#000000';
    ctx.fillRect(x0, y0, drawW, barH);
    ctx.fillRect(x0, y0 + drawH - barH, drawW, barH);
    ctx.restore();
  }
}

function drawSticker(
  ctx: CanvasRenderingContext2D,
  sticker: StickerOverlay,
  width: number,
  height: number,
  currentTime: number,
) {
  const localTime = Math.max(0, currentTime - sticker.startTime);
  const kf = interpolateKeyframes(sticker.keyframes, localTime, {
    x: sticker.x,
    y: sticker.y,
    scale: sticker.scale,
    rotation: sticker.rotation,
    opacity: sticker.opacity,
    effectIntensity: 0,
  });

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, kf.opacity));
  const cx = kf.x * width;
  const cy = kf.y * height;
  const baseUnit = Math.min(width, height) * 0.14 * kf.scale;

  ctx.translate(cx, cy);
  ctx.rotate((kf.rotation * Math.PI) / 180);
  ctx.strokeStyle = sticker.color;
  ctx.fillStyle = sticker.color;
  ctx.lineWidth = Math.max(3, baseUnit * 0.08);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (sticker.kind) {
    case 'rec-frame': {
      const fw = width * 0.88 * kf.scale;
      const fh = height * 0.84 * kf.scale;
      const corner = Math.min(fw, fh) * 0.07;
      const hw = fw / 2;
      const hh = fh / 2;
      ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.005);
      const drawCorner = (sx: number, sy: number) => {
        ctx.beginPath();
        ctx.moveTo(sx * hw, sy * (hh - corner));
        ctx.lineTo(sx * hw, sy * hh);
        ctx.lineTo(sx * (hw - corner), sy * hh);
        ctx.stroke();
      };
      drawCorner(-1, -1);
      drawCorner(1, -1);
      drawCorner(-1, 1);
      drawCorner(1, 1);

      const dotR = Math.max(4, Math.min(width, height) * 0.01);
      ctx.fillStyle = '#F05232';
      ctx.beginPath();
      ctx.arc(-hw + corner * 0.7, -hh + corner * 0.6, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sticker.color;
      ctx.font = `600 ${Math.round(dotR * 2.5)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('REC', -hw + corner * 0.7 + dotR * 2, -hh + corner * 0.6);
      break;
    }
    case 'arrow-right': {
      ctx.beginPath();
      ctx.moveTo(-baseUnit * 0.65, 0);
      ctx.lineTo(baseUnit * 0.55, 0);
      ctx.moveTo(baseUnit * 0.15, -baseUnit * 0.38);
      ctx.lineTo(baseUnit * 0.58, 0);
      ctx.lineTo(baseUnit * 0.15, baseUnit * 0.38);
      ctx.stroke();
      break;
    }
    case 'heart': {
      const s = baseUnit * 0.48;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.75);
      ctx.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.75, -s * 1.15, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.75, -s * 1.15, s * 1.3, -s * 0.1, 0, s * 0.75);
      ctx.fill();
      break;
    }
    case 'star-burst': {
      const spikes = 8;
      const outer = baseUnit * 0.58;
      const inner = baseUnit * 0.28;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'play-badge': {
      ctx.beginPath();
      ctx.arc(0, 0, baseUnit * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(11, 12, 14, 0.72)';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sticker.color;
      ctx.beginPath();
      ctx.moveTo(-baseUnit * 0.16, -baseUnit * 0.24);
      ctx.lineTo(baseUnit * 0.26, 0);
      ctx.lineTo(-baseUnit * 0.16, baseUnit * 0.24);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'location-pin': {
      const r = baseUnit * 0.34;
      ctx.beginPath();
      ctx.arc(0, -r * 0.4, r, Math.PI * 0.85, Math.PI * 0.15, false);
      ctx.lineTo(0, baseUnit * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0B0C0E';
      ctx.beginPath();
      ctx.arc(0, -r * 0.4, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'music-note': {
      ctx.beginPath();
      ctx.ellipse(-baseUnit * 0.15, baseUnit * 0.28, baseUnit * 0.2, baseUnit * 0.14, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(baseUnit * 0.03, baseUnit * 0.24);
      ctx.lineTo(baseUnit * 0.03, -baseUnit * 0.42);
      ctx.lineTo(baseUnit * 0.42, -baseUnit * 0.52);
      ctx.lineTo(baseUnit * 0.42, -baseUnit * 0.26);
      ctx.lineTo(baseUnit * 0.03, -baseUnit * 0.16);
      ctx.stroke();
      break;
    }
    case 'check-circle': {
      ctx.beginPath();
      ctx.arc(0, 0, baseUnit * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-baseUnit * 0.22, 0.02 * baseUnit);
      ctx.lineTo(-baseUnit * 0.05, baseUnit * 0.2);
      ctx.lineTo(baseUnit * 0.25, -baseUnit * 0.18);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  text: TextOverlay,
  width: number,
  height: number,
  currentTime: number,
) {
  const elapsed = Math.max(0, currentTime - text.startTime);
  const duration = Math.max(0.1, text.endTime - text.startTime);
  const rawEnter = Math.min(1, elapsed / 0.32);
  const enterT = 0.35 + rawEnter * 0.65;
  const exitT = Math.min(1, (text.endTime - currentTime) / 0.25);
  const easeOut = 1 - Math.pow(1 - rawEnter, 3);

  let alpha = 1;
  let offsetY = 0;
  let animScale = 1;
  let rawContent = text.content;

  if (text.animation === 'fade') {
    alpha = Math.min(enterT, exitT);
  } else if (text.animation === 'slide-up') {
    alpha = Math.min(enterT, exitT);
    offsetY = (1 - easeOut) * (height * 0.04);
  } else if (text.animation === 'zoom') {
    alpha = Math.min(enterT, exitT);
    animScale = 0.8 + easeOut * 0.2;
  } else if (text.animation === 'typewriter' && (!text.listStyle || text.listStyle === 'none')) {
    const charFrac = Math.min(1, elapsed / Math.min(1.4, duration * 0.65));
    const count = Math.max(1, Math.round(text.content.length * charFrac));
    rawContent = text.content.slice(0, count);
    alpha = exitT;
  }

  const kf = interpolateKeyframes(text.keyframes, elapsed, {
    x: text.x,
    y: text.y,
    scale: 1,
    rotation: 0,
    opacity: 1,
    effectIntensity: 0,
  });

  const fontScale = Math.min(width, height) / 720;
  const fontSizePx = Math.max(16, Math.round(text.fontSize * fontScale));
  const cx = kf.x * width;
  const cy = kf.y * height + offsetY;
  const listStyle = text.listStyle ?? 'none';
  const isBulletList = listStyle !== 'none';

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * kf.opacity));
  ctx.translate(cx, cy);
  if (kf.rotation !== 0) {
    ctx.rotate((kf.rotation * Math.PI) / 180);
  }
  ctx.scale(animScale * kf.scale, animScale * kf.scale);

  ctx.font = `${text.fontWeight} ${fontSizePx}px "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = 'middle';

  const allItems = formatBulletLines(rawContent, listStyle);
  const visibleCount = isBulletList
    ? getVisibleBulletCount(allItems.length, elapsed, duration, !!text.bulletStagger)
    : allItems.length;
  const items = allItems.slice(0, visibleCount);

  const lineHeight = fontSizePx * (isBulletList ? 1.42 : 1.25);
  const markerGap = isBulletList ? fontSizePx * 1.15 : 0;

  const maxLineWidth = items.reduce(
    (m, item) => Math.max(m, ctx.measureText(item.text).width + markerGap),
    0,
  );
  const totalHeight = items.length * lineHeight;

  const padX = fontSizePx * (isBulletList ? 0.62 : 0.45);
  const padY = fontSizePx * (isBulletList ? 0.4 : 0.26);
  const boxW = maxLineWidth + padX * 2;
  const boxH = totalHeight + padY * 2;

  const effectiveAlign = isBulletList ? 'left' : text.align;
  let boxX = -boxW / 2;
  if (effectiveAlign === 'left' && !isBulletList) boxX = -padX;
  if (effectiveAlign === 'right' && !isBulletList) boxX = -boxW + padX;
  const boxY = -boxH / 2;

  if (text.backgroundColor && text.backgroundColor !== 'transparent') {
    const radius = Math.min(20, fontSizePx * 0.36);
    ctx.fillStyle = text.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, radius);
    ctx.fill();
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = Math.max(4, fontSizePx * 0.16);
  ctx.shadowOffsetY = 2;

  if (isBulletList) {
    ctx.textAlign = 'left';
    const startX = -boxW / 2 + padX;
    const bulletHex = text.bulletColor || '#F05232';

    items.forEach((item, idx) => {
      const ly = -totalHeight / 2 + lineHeight * (idx + 0.5);
      // Draw crisp bullet marker in accent color
      ctx.fillStyle = bulletHex;
      ctx.fillText(item.marker, startX, ly);
      // Draw item text
      ctx.fillStyle = text.color;
      ctx.fillText(item.text, startX + markerGap, ly);
    });
  } else {
    ctx.textAlign = text.align;
    ctx.fillStyle = text.color;
    items.forEach((item, idx) => {
      const ly = -totalHeight / 2 + lineHeight * (idx + 0.5);
      ctx.fillText(item.text, 0, ly);
    });
  }

  ctx.restore();
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: VideoProject,
  mediaMap: LoadedMediaMap,
  currentTime: number,
  width: number,
  height: number,
  frameCache: VideoFrameCache = defaultFrameCache,
): void {
  ctx.save();
  ctx.fillStyle = project.backgroundColor || '#0B0C0E';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const frame = resolveFrameAtTime(project.clips, currentTime);

  if (frame.currentSpan) {
    const currClip = frame.currentSpan.clip;
    const currMedia = mediaMap.get(currClip.src);
    const elapsedInClip = Math.max(0, currentTime - frame.currentSpan.timelineStart);
    const effDur = frame.currentSpan.effectiveDuration;

    if (frame.nextSpan && frame.transitionType !== 'none' && frame.transitionProgress > 0) {
      const nextClip = frame.nextSpan.clip;
      const nextMedia = mediaMap.get(nextClip.src);
      const p = frame.transitionProgress;
      const ease = p * p * (3 - 2 * p);

      switch (frame.transitionType) {
        case 'fade': {
          drawClipLayer(ctx, currClip, currMedia, frameCache, width, height, frame.currentProgress, currentTime, elapsedInClip, effDur, 1 - ease);
          drawClipLayer(ctx, nextClip, nextMedia, frameCache, width, height, 0, currentTime, 0, frame.nextSpan.effectiveDuration, ease);
          break;
        }
        case 'slide-left': {
          drawClipLayer(ctx, currClip, currMedia, frameCache, width, height, frame.currentProgress, currentTime, elapsedInClip, effDur, 1, -width * ease);
          drawClipLayer(ctx, nextClip, nextMedia, frameCache, width, height, 0, currentTime, 0, frame.nextSpan.effectiveDuration, 1, width * (1 - ease));
          break;
        }
        case 'zoom': {
          drawClipLayer(ctx, currClip, currMedia, frameCache, width, height, frame.currentProgress, currentTime, elapsedInClip, effDur, 1 - ease, 0, 1 + ease * 0.35);
          drawClipLayer(ctx, nextClip, nextMedia, frameCache, width, height, 0, currentTime, 0, frame.nextSpan.effectiveDuration, ease, 0, 1.25 - ease * 0.25);
          break;
        }
        case 'flash': {
          if (p < 0.5) {
            drawClipLayer(ctx, currClip, currMedia, frameCache, width, height, frame.currentProgress, currentTime, elapsedInClip, effDur, 1);
          } else {
            drawClipLayer(ctx, nextClip, nextMedia, frameCache, width, height, 0, currentTime, 0, frame.nextSpan.effectiveDuration, 1);
          }
          const flashAlpha = Math.sin(p * Math.PI);
          ctx.save();
          ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
          ctx.restore();
          break;
        }
        default: {
          drawClipLayer(ctx, currClip, currMedia, frameCache, width, height, frame.currentProgress, currentTime, elapsedInClip, effDur, 1);
          break;
        }
      }
    } else {
      drawClipLayer(ctx, currClip, currMedia, frameCache, width, height, frame.currentProgress, currentTime, elapsedInClip, effDur, 1);
    }
  } else {
    ctx.save();
    ctx.fillStyle = '#14161A';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `500 ${Math.round(Math.min(width, height) * 0.04)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Arraste vídeos ou fotos aqui, ou toque em Mídia', width / 2, height / 2);
    ctx.restore();
  }

  // Render active custom overlay layers (PiP photos/videos/cards) in track order
  const tracks = project.layerTracks ?? [];
  const overlayLayers = project.overlayLayers ?? [];
  if (overlayLayers.length > 0) {
    const trackOrder = new Map<string, number>();
    const hiddenTracks = new Set<string>();
    tracks.forEach((tr, idx) => {
      trackOrder.set(tr.id, idx);
      if (!tr.visible) hiddenTracks.add(tr.id);
    });

    const activeLayers = overlayLayers
      .filter(
        (layer) =>
          !hiddenTracks.has(layer.trackId) &&
          currentTime >= layer.startTime &&
          currentTime <= layer.endTime,
      )
      .sort((a, b) => (trackOrder.get(a.trackId) ?? 0) - (trackOrder.get(b.trackId) ?? 0));

    for (const layer of activeLayers) {
      const media =
        mediaMap.get(`layer:${layer.id}`) ?? (layer.src ? mediaMap.get(layer.src) : undefined);
      drawOverlayLayer(ctx, layer, media, frameCache, width, height, currentTime);
    }
  }

  // Render active stickers
  for (const sticker of project.stickers) {
    if (currentTime >= sticker.startTime && currentTime <= sticker.endTime) {
      drawSticker(ctx, sticker, width, height, currentTime);
    }
  }

  // Render active texts & bullet lists
  for (const text of project.texts) {
    if (currentTime >= text.startTime && currentTime <= text.endTime) {
      drawTextOverlay(ctx, text, width, height, currentTime);
    }
  }

  // Render synchronized automatic captions (Priority 4)
  const subStyle = project.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE;
  if (subStyle.enabled) {
    const activeCue = getActiveSubtitleAtTime(project.subtitles, currentTime);
    if (activeCue) {
      drawSubtitleCue(ctx, activeCue, subStyle, width, height, currentTime);
    }
  }
}

function drawSubtitleCue(
  ctx: CanvasRenderingContext2D,
  cue: SubtitleCue,
  style: SubtitleStyle,
  width: number,
  height: number,
  currentTime: number,
) {
  const rawText = style.uppercase ? cue.text.toUpperCase() : cue.text;
  const words = rawText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const minSide = Math.min(width, height);
  const scaleFactor = minSide / 720;
  const fontSize = Math.max(18, Math.round(style.fontSize * scaleFactor));
  const maxBoxWidth = width * 0.86;
  const lineHeight = fontSize * 1.28;

  ctx.save();
  ctx.font = `800 ${fontSize}px ${style.fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Wrap words into crisp 1-2 (max 3) lines
  const lines: { words: { text: string; globalIdx: number }[]; width: number }[] = [];
  const spaceW = ctx.measureText(' ').width;
  let currentLine: { text: string; globalIdx: number }[] = [];
  let currentWidth = 0;

  words.forEach((word, globalIdx) => {
    const w = ctx.measureText(word).width;
    const nextW = currentLine.length === 0 ? w : currentWidth + spaceW + w;
    if (currentLine.length > 0 && nextW > maxBoxWidth) {
      lines.push({ words: currentLine, width: currentWidth });
      currentLine = [{ text: word, globalIdx }];
      currentWidth = w;
    } else {
      currentLine.push({ text: word, globalIdx });
      currentWidth = nextW;
    }
  });
  if (currentLine.length > 0) {
    lines.push({ words: currentLine, width: currentWidth });
  }

  // Estimate currently spoken word index inside the cue for crisp dynamic emphasis
  const cueDur = Math.max(0.15, cue.endTime - cue.startTime);
  const progress = Math.max(0, Math.min(0.999, (currentTime - cue.startTime) / cueDur));
  const activeWordIdx = Math.floor(progress * words.length);

  const maxLineW = lines.reduce((m, l) => Math.max(m, l.width), 0);
  const totalTextH = lines.length * lineHeight;
  const padX = Math.round(fontSize * 0.55);
  const padY = Math.round(fontSize * 0.34);

  const anchorX = width * 0.5;
  const anchorY = Math.max(
    totalTextH / 2 + padY + 12,
    Math.min(height - totalTextH / 2 - padY - 12, height * style.y),
  );

  // Backdrop box (when not transparent)
  if (style.backgroundColor && style.backgroundColor !== 'transparent') {
    const boxW = Math.min(width * 0.92, maxLineW + padX * 2);
    const boxH = totalTextH + padY * 2;
    const bx = anchorX - boxW / 2;
    const by = anchorY - boxH / 2;
    const radius = Math.round(fontSize * 0.32);

    ctx.fillStyle = style.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, radius);
    ctx.fill();

    // Subtle brand accent bar on bottom of CorteStudio preset box
    if (style.preset === 'cortestudio') {
      ctx.fillStyle = style.accentColor;
      ctx.beginPath();
      ctx.roundRect(bx + radius, by + boxH - Math.max(3, Math.round(3 * scaleFactor)), boxW - radius * 2, Math.max(3, Math.round(3 * scaleFactor)), 2);
      ctx.fill();
    }
  }

  // Draw words line by line with active-word accent highlight
  const startY = anchorY - totalTextH / 2 + lineHeight / 2;
  const outlineWidth = Math.max(2, Math.round(fontSize * 0.11));

  lines.forEach((line, lineIdx) => {
    let cursorX = anchorX - line.width / 2;
    const lineY = startY + lineIdx * lineHeight;

    line.words.forEach((wObj, idxInLine) => {
      const isHighlighted = wObj.globalIdx === activeWordIdx && words.length > 1;
      const wordW = ctx.measureText(wObj.text).width;

      if (style.backgroundColor === 'transparent') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = outlineWidth;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.strokeText(wObj.text, cursorX, lineY);
      }

      ctx.fillStyle = isHighlighted ? style.accentColor : style.color;
      ctx.fillText(wObj.text, cursorX, lineY);

      cursorX += wordW + (idxInLine < line.words.length - 1 ? spaceW : 0);
    });
  });

  ctx.restore();
}
