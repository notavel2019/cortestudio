export function peaks(channels: Float32Array[], rate: number, start: number, duration: number, count: number) {
  const boundary = (i: number) => Math.max(0, Math.floor((start + duration * i / count) * rate));
  return Array.from({length: count}, (_, i) => {
    let peak = 0;
    for (const channel of channels) {
      const end = Math.min(channel.length, boundary(i + 1));
      for (let j = boundary(i); j < end; j++) peak = Math.max(peak, Math.abs(channel[j]));
    }
    return Math.min(1, peak);
  });
}

export function zoomScroll(left: number, width: number, time: number, before: number, after: number) {
  const cursor = time * before - left;
  const anchor = cursor >= 0 && cursor <= width ? cursor : width / 2;
  return Math.max(0, (left + anchor) * after / before - anchor);
}

// Keep the magnetic range constant on screen at any zoom.
export function snapDelta(delta: number, edges: number[], targets: number[], zoom: number) {
  let best = 7 / zoom;
  let result = delta;
  for (const edge of edges) {
    for (const target of targets) {
      const candidate = target - edge;
      if (Math.abs(candidate - delta) < best) {
        best = Math.abs(candidate - delta);
        result = candidate;
      }
    }
  }
  return result;
}

export function filmstripTimes(start: number, end: number, count: number) {
  return Array.from({ length: count }, (_, i) => start + (end - start) * (i + 0.5) / count);
}
