import { BlobSource, BufferTarget, Conversion, Input, Output, WEBM, Mp4OutputFormat, WebMOutputFormat } from 'mediabunny';

// Browser recordings often omit the duration and cue table. Repackage the
// original packets in a seekable container, without replacing the user's file.
export async function indexWebM(blob: Blob): Promise<Blob> {
  const input = new Input({formats:[WEBM], source:new BlobSource(blob)});
  const report = (percent: number | null) => window.dispatchEvent(new CustomEvent("studio-video-progress", { detail: percent }));
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return blob;
    const audio = await input.getPrimaryAudioTrack();
    const videoCodec = await video.getCodec();
    const audioCodec = await audio?.getCodec();
    if (!videoCodec || !['vp8','vp9','av1'].includes(videoCodec) ||
        (audio && (!audioCodec || !['opus','vorbis'].includes(audioCodec)))) return blob;
    // Short GOPs keep repeated cuts inexpensive even on long-GOP VP9 recordings.
    if (videoCodec === 'vp9' && audioCodec !== 'vorbis' && typeof VideoEncoder !== 'undefined') {
      try {
        const buffer = new BufferTarget();
        const mp4 = new Output({format:new Mp4OutputFormat(), target:buffer});
        const edit = await Conversion.init({input,output:mp4,showWarnings:false,
          video:{codec:'avc',forceTranscode:true,keyFrameInterval:0.4,bitrate:6000000}});
        if (edit.isValid && !edit.discardedTracks.length) {
          report(0);
          edit.onProgress = value => report(Math.min(99, Math.floor(value * 100)));
          await edit.execute();
          if (buffer.buffer?.byteLength) return new Blob([buffer.buffer],{type:'video/mp4'});
        }
      } catch (error) { console.warn('Usando WebM indexado',error); }
    }
    const target = new BufferTarget();
    const output = new Output({format:new WebMOutputFormat({appendOnly:false,minimumClusterDuration:0.25}), target});
    const conversion = await Conversion.init({input,output,showWarnings:false});
    if (!conversion.isValid || conversion.discardedTracks.length) return blob;
    await conversion.execute();
    return target.buffer?.byteLength ? new Blob([target.buffer],{type:'video/webm'}) : blob;
  } finally {
    report(null);
    input.dispose();
  }
}
