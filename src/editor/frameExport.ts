import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output,
  WebMOutputFormat, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { StudioAudioController } from './audioEngine';
import { renderProjectFrame, type LoadedMediaMap, type VideoFrameCache } from './canvasRenderer';
import { syncProjectVideos } from './videoSync';
import type { VideoProject } from './types';

function ready(video: HTMLVideoElement, signal: AbortSignal) {
  if (!video.seeking && video.readyState >= 2) return;
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      video.removeEventListener('seeked', check);
      video.removeEventListener('loadeddata', check);
      video.removeEventListener('error', finish);
      signal.removeEventListener('abort', finish);
      if (signal.aborted) reject(signal.reason);
      else if (video.error || video.seeking || video.readyState < 2) reject(new Error('Não foi possível obter o quadro do vídeo.'));
      else resolve();
    };
    function check() { if (!video.seeking && video.readyState >= 2) finish(); }
    const timer = setTimeout(finish, 8000);
    video.addEventListener('seeked', check);
    video.addEventListener('loadeddata', check);
    video.addEventListener('error', finish);
    signal.addEventListener('abort', finish);
  });
}

export async function exportFrames(project: VideoProject, media: LoadedMediaMap, canvas: HTMLCanvasElement,
  fps: number, duration: number, webm: boolean, withAudio: boolean, signal: AbortSignal, progress: (n:number)=>void) {
  const ctx = canvas.getContext('2d')!;
  const {width, height} = canvas;
  const bitrate = width * height > 1000000 ? 6500000 : 3200000;
  const codec = webm ? 'vp8' : await canEncodeVideo('avc', {width, height, bitrate}) ? 'avc' : 'vp9';
  const rate = 48000;
  const sound = {numberOfChannels: 2, sampleRate: rate, bitrate: 128000};
  const audioCodec = withAudio && !webm && await canEncodeAudio('aac', sound) ? 'aac' : 'opus';
  if (!await canEncodeVideo(codec, {width, height, bitrate}) || (withAudio && !await canEncodeAudio(audioCodec, sound))) {
    throw new Error('O navegador não oferece este codificador. Escolha o modo em tempo real.');
  }
  const target = new BufferTarget();
  const output = new Output({ format: webm ? new WebMOutputFormat() : new Mp4OutputFormat(), target });
  const frames = new CanvasSource(canvas, { codec, bitrate });
  output.addVideoTrack(frames, {frameRate:fps});
  const audio = withAudio ? new AudioBufferSource({codec:audioCodec, bitrate:sound.bitrate}) : null;
  if (audio) output.addAudioTrack(audio);
  const mixer = new StudioAudioController();
  const cache: VideoFrameCache = new Map();
  const hidden = new Set(project.layerTracks?.filter(t=>!t.visible).map(t=>t.id));
  const sources = new Set(project.clips.filter(c=>c.kind==='video').map(c=>c.src));
  for (const layer of project.overlayLayers ?? []) {
    if (layer.kind==='video' && !hidden.has(layer.trackId)) sources.add('layer:'+layer.id);
  }
  const videos = [...sources].map(key=>media.get(key)).filter((v):v is HTMLVideoElement=>v instanceof HTMLVideoElement);
  try {
    signal.throwIfAborted();
    await output.start();
    if (audio) {
      const offline = new OfflineAudioContext(2,Math.ceil(duration*rate),rate);
      await mixer.playFrom(project.audios,0,offline.destination,{
        offline, prepareSuspended:true, includeVideoVoice:true, videoClips:project.clips,
        audioMix:project.audioMix, subtitles:project.subtitles,
        overlayLayers:project.overlayLayers, layerTracks:project.layerTracks,
      });
      signal.throwIfAborted();
      const mixed = await offline.startRendering();
      signal.throwIfAborted();
      await audio.add(mixed);
      audio.close();
    }
    const count = Math.ceil(duration*fps);
    for(let i=0;i<count;i++) {
      signal.throwIfAborted();
      const t=i/fps;
      syncProjectVideos(project,media,t,false,{forceMuted:true, precise:true});
      await Promise.all(videos.map(video=>ready(video,signal)));
      signal.throwIfAborted();
      renderProjectFrame(ctx,project,media,t,width,height,cache);
      await frames.add(t, Math.min(1/fps, duration-t));
      progress(Math.min(99,Math.ceil(100*(i+1)/count)));
      if(i%8===7) await new Promise(resolve=>setTimeout(resolve,0));
    }
    frames.close();
    await output.finalize();
    if(!target.buffer?.byteLength) throw new Error('Vídeo vazio. Tente o modo em tempo real.');
    return new Blob([target.buffer],{type:'video/'+(webm?'webm':'mp4')+';codecs='+codec+(audio?','+audioCodec:'')});
  } catch (error) {
    await output.cancel().catch(()=>{});
    throw error;
  } finally {
    mixer.dispose();
  }
}
