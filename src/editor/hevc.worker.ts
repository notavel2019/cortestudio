import coreUrl from '@ffmpeg/core?url';
import wasmUrl from '@ffmpeg/core/wasm?url';

// One isolated worker per conversion. WORKERFS reads the source on demand.
self.onmessage = async ({data: file}: MessageEvent<File>) => {
  try {
    const {default: createCore} = await import(/* @vite-ignore */ new URL(coreUrl, self.location.href).href);
    const core = await createCore({
      mainScriptUrlOrBlob: '#' + btoa(JSON.stringify({wasmURL:new URL(wasmUrl,self.location.href).href})),
    });
    const fs = core.FS;
    fs.mkdir('/source');
    fs.mount(fs.filesystems.WORKERFS,{blobs:[{name:'in.mp4',data:file}]},'/source');
    let last = -1;
    core.setProgress(({progress}:{progress:number})=>{
      const percent = Math.min(99,Math.floor(progress * 100));
      if (percent > last) { last = percent; self.postMessage({percent}); }
    });
    const status = core.exec('-i','/source/in.mp4','-map','0:v:0','-map','0:a:0?',
      '-vf',"scale=w='min(iw,if(gt(iw,ih),1280,720))':h='min(ih,if(gt(iw,ih),720,1280))':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=fast_bilinear",
      '-c:v','libx264','-preset','ultrafast','-crf','20','-pix_fmt','yuv420p','-g','24',
      '-c:a','aac','-b:a','160k','out.mp4');
    if (status !== 0) throw Error('FFmpeg: '+status);
    const bytes = fs.readFile('out.mp4');
    self.postMessage({bytes},{transfer:[bytes.buffer]});
  } catch (error) {
    self.postMessage({error:String(error)});
  }
};
