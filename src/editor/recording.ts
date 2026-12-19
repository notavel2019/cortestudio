export function recordingName(name: string, width: number, height: number, mime: string) {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'video';
  const extension = mime.toLowerCase().split(';')[0] === 'video/mp4' ? 'mp4' : 'webm';
  return `${base}-${width}x${height}.${extension}`;
}

// The browser records in real time. Never offer a truncated or empty file as a success.
export function recordFrames(
  recorder: MediaRecorder,
  duration: number,
  fps: number,
  signal: AbortSignal,
  draw: (time: number) => void,
  startAudio: () => Promise<void>,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let frame = 0;
    let nextFrame = 0;
    let complete = false;
    let timer = 0;
    const chunks: Blob[] = [];
    const cleanup = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      document.removeEventListener('visibilitychange', visibility);
      recorder.onstop = recorder.ondataavailable = recorder.onerror = null;
    };
    function fail(error: unknown) {
      cleanup();
      if (recorder.state !== 'inactive') recorder.stop();
      reject(error);
    }
    function cancel() { fail(new DOMException('Cancelado', 'AbortError')); }
    function visibility() {
      if (document.hidden && !complete) fail(new Error('Exportação interrompida. Mantenha a aba visível e tente novamente.'));
    }
    if (signal.aborted) return cancel();
    if (document.hidden) return visibility();
    signal.addEventListener('abort', cancel);
    document.addEventListener('visibilitychange', visibility);
    recorder.onerror = () => fail(new Error('O navegador não conseguiu gravar. Tente 720p a 30 fps.'));
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      cleanup();
      if (!complete || !chunks.length) {
        reject(new Error('Gravação incompleta. Tente novamente em 720p.'));
        return;
      }
      const type = chunks[0].type || recorder.mimeType;
      resolve(new Blob(chunks, { type }));
    };
    try {
      recorder.start(1000);
      const start = performance.now();
      void startAudio().catch(fail);
      const tick = () => {
        try {
          const time = (performance.now() - start) / 1000;
          if (time >= duration) {
            complete = true;
            timer = window.setTimeout(() => fail(new Error('A gravação não foi finalizada.')), 15000);
            recorder.stop();
            return;
          }
          if (time >= nextFrame) {
            draw(time);
            nextFrame = (Math.floor(time * fps) + 1) / fps;
          }
          frame = requestAnimationFrame(tick);
        } catch (error) { fail(error); }
      };
      frame = requestAnimationFrame(tick);
    } catch (error) { fail(error); }
  });
}
