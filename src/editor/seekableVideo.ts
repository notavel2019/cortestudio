import { BlobSource, BufferTarget, Conversion, Input, Output, WEBM, WebMOutputFormat } from 'mediabunny';

// Browser recordings often omit the duration and cue table. Repackage the
// original packets in a seekable container, without replacing the user's file.
export async function indexWebM(blob: Blob): Promise<Blob> {
  const input = new Input({formats:[WEBM], source:new BlobSource(blob)});
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return blob;
    const audio = await input.getPrimaryAudioTrack();
    const videoCodec = await video.getCodec();
    const audioCodec = await audio?.getCodec();
    if (!videoCodec || !['vp8','vp9','av1'].includes(videoCodec) ||
        (audio && (!audioCodec || !['opus','vorbis'].includes(audioCodec)))) return blob;
    const target = new BufferTarget();
    const output = new Output({format:new WebMOutputFormat({appendOnly:false,minimumClusterDuration:0.25}), target});
    const conversion = await Conversion.init({input,output,showWarnings:false});
    if (!conversion.isValid || conversion.discardedTracks.length) return blob;
    await conversion.execute();
    return target.buffer?.byteLength ? new Blob([target.buffer],{type:'video/webm'}) : blob;
  } finally {
    input.dispose();
  }
}
