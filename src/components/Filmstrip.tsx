import React, { useEffect, useRef } from 'react';
import { filmstripTimes } from '../editor/timelineView';

type Props = { src: string; start: number; end: number; width: number };

export const Filmstrip = React.memo(function Filmstrip({ src, start, end, width }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const count = Math.min(24, Math.max(1, Math.ceil(width / 84)));
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !src.startsWith('blob:')) return;
    const times = filmstripTimes(start, end, count);
    let video: HTMLVideoElement | undefined;
    let index = 0;
    let timer = 0;
    function release() {
      clearTimeout(timer);
      if (!video) return;
      video.onloadedmetadata = video.onseeked = video.onerror = null;
      video.removeAttribute('src');
      video.load();
      video = undefined;
    }
    function decode() {
      if (video || index === count) return;
      const el = document.createElement('video');
      video = el;
      el.muted = true;
      el.preload = 'auto';
      el.onerror = release;
      el.onloadedmetadata = () => { el.currentTime = times[index]; };
      el.onseeked = () => {
        if (!el.videoWidth || !el.videoHeight || !ctx) return release();
        const scale = Math.max(128 / el.videoWidth, 72 / el.videoHeight);
        const w = 128 / scale, h = 72 / scale;
        ctx.drawImage(el, (el.videoWidth-w)/2, (el.videoHeight-h)/2, w, h, index*128, 0, 128, 72);
        index++;
        if (index === count) release();
        else el.currentTime = times[index];
      };
      el.src = src;
    }
    // Do not keep a video decoder open for offscreen clips or while trimming.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) timer = window.setTimeout(decode, 180);
      else release();
    });
    observer.observe(canvas);
    return () => { observer.disconnect(); release(); };
  }, [src, start, end, count]);
  return <canvas ref={ref} aria-hidden="true" width={128 * count} height={72}
    className="pointer-events-none absolute inset-0 h-full w-full opacity-80" />;
});
