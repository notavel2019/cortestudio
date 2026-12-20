import type { VideoClip } from './types';

export const validDuration = (n:number) => Number.isFinite(n) && n > 0;

export async function fileDuration(file: Blob): Promise<number | null> {
  try {
    const { Input, BlobSource, ALL_FORMATS } = await import('mediabunny');
    const input = new Input({formats:ALL_FORMATS, source:new BlobSource(file)});
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const read = async () => {
        const track = await input.getPrimaryVideoTrack();
        const seconds = await track?.computeDuration({skipLiveWait:true});
        return seconds && validDuration(seconds) ? seconds : null;
      };
      return await Promise.race([read(), new Promise<null>(resolve=>{
        timer=setTimeout(()=>resolve(null),15000);
      })]);
    } finally {
      clearTimeout(timer);
      input.dispose();
    }
  } catch {
    return null;
  }
}

export class UnsupportedVideo extends Error {}

export async function videoDuration(file: Blob): Promise<number | null> {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  try {
    const native = await new Promise<number>((resolve) => {
      const timer = setTimeout(()=>resolve(NaN),5000);
      const finish = (n:number) => { clearTimeout(timer); resolve(n); };
      video.preload='metadata';
      video.muted=true;
      video.onloadedmetadata=()=>finish(video.duration);
      video.onerror=()=>finish(NaN);
      video.src=url;
    });
    // Chrome may accept the AAC track while ignoring an unsupported video track.
    if ((file.type === 'video/mp4' || (file instanceof File && /\.mp4$/i.test(file.name))) &&
        (video.error || (video.readyState >= 1 && !video.videoWidth))) {
      const { Input, BlobSource, ALL_FORMATS } = await import('mediabunny');
      const input = new Input({formats:ALL_FORMATS, source:new BlobSource(file)});
      let codec;
      try {
        codec = await (await input.getPrimaryVideoTrack())?.getCodec();
      } catch { /* Fall back to the generic MP4 message. */ }
      finally { input.dispose(); }
      const format = codec === 'hevc' ? 'HEVC (H.265)' : 'deste MP4';
      throw new UnsupportedVideo('O navegador não conseguiu abrir a imagem ' + format +
        '. Converta o vídeo para MP4 com vídeo H.264 e áudio AAC e importe a cópia.');
    }
    if (validDuration(native) && native > .4 && native !== 6) return native;
    // MediaRecorder WebM and fragmented files may report Infinity or zero.
    return (await fileDuration(file)) ?? (validDuration(native) ? native : null);
  } finally {
    video.onloadedmetadata=video.onerror=null;
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export function repairLegacyClip(clip: VideoClip, measured: number | null): VideoClip {
  if (clip.kind !== 'video' || clip.sourceDuration !== 6 || clip.freezeFrameTime !== undefined ||
      measured === null || !validDuration(measured) || measured <= 6.05) return clip;
  // Only extend the original full-length placeholder, never a cut or a split.
  const untouched = clip.trimStart === 0 && clip.trimEnd === 6;
  return {...clip, sourceDuration: measured, trimEnd: untouched ? measured : clip.trimEnd};
}
