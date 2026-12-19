import React, { useEffect, useState } from 'react';
import { peaks } from '../editor/timelineView';

type Props = { src: string; start: number; duration: number; width: number };

function AudioWaveform({ src, start, duration, width }: Props) {
  const [data, setData] = useState<{src: string; values: Float32Array[]}>();
  useEffect(() => {
    const controller = new AbortController();
    async function analyze() {
      const response = await fetch(src, {signal: controller.signal});
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      const context = new OfflineAudioContext(2, 1, 8000);
      const audio = await context.decodeAudioData(bytes);
      if (controller.signal.aborted) return;
      const channels = Array.from({length: audio.numberOfChannels}, (_, i) => audio.getChannelData(i));
      // Retain only a compact 50 Hz envelope for subsequent trims and zooms.
      const count = Math.ceil(audio.duration * 50);
      setData({src, values: [Float32Array.from(peaks(channels, audio.sampleRate, 0, count / 50, count))]});
    }
    void analyze().catch(() => { /* Unsupported files remain editable without a waveform. */ });
    return () => controller.abort();
  }, [src]);

  if (data?.src !== src) return null;
  const bars = peaks(data.values, 50, start, duration, Math.max(1, Math.min(2048, Math.floor(width / 4), Math.floor(duration * 50))));
  return <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-5 w-full opacity-40"
    viewBox={`0 0 ${bars.length} 2`} preserveAspectRatio="none">
    <path stroke="currentColor" strokeWidth=".65" d={bars.map((v,i) => `M${i+.5} ${1-v}V${1+v}`).join(' ')} />
  </svg>;
}

export default React.memo(AudioWaveform);
