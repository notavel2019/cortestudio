import type { LayerTrack, OverlayLayer } from './types';
import { interpolateKeyframes } from './timelineEngine';

export function visiblePips(layers: OverlayLayer[], tracks: LayerTrack[], time: number) {
  const order = new Map(tracks.map((tr,i) => [tr.id,tr.visible ? i : -1]));
  const rank = (item: OverlayLayer) => order.get(item.trackId) ?? 0;
  return layers.filter(l => rank(l) >= 0 && time >= l.startTime && time <= l.endTime)
    .sort((a,b) => rank(a) - rank(b));
}

export function pipPose(layer: OverlayLayer, time: number) {
  return interpolateKeyframes(layer.keyframes, Math.max(0,time-layer.startTime), {
    x:layer.x, y:layer.y, scale:layer.scale, opacity:layer.opacity,
    rotation:layer.rotation, effectIntensity:layer.effectIntensity ?? 65,
  });
}

export function pipGeometry(layer: OverlayLayer, time: number, width: number, height: number, aspect: number) {
  const pose = pipPose(layer,time);
  const intensity = Math.max(0,Math.min(1,pose.effectIntensity/100));
  const shake = layer.effect === 'handheld' ? intensity : 0;
  const pulse = layer.effect === 'zoom-pulse' ? Math.pow(Math.abs(Math.sin(time*Math.PI*1.6)),3)*0.1*intensity : 0;
  const base = Math.min(width,height)*0.42*pose.scale*(1+0.03*shake+pulse);
  const ar = aspect > 0 && Number.isFinite(aspect) ? aspect : 16/9;
  return {
    x: pose.x + Math.sin(time*6.5)*0.008*shake,
    y: pose.y + Math.cos(time*5.2)*0.008*shake,
    rotation: pose.rotation*Math.PI/180 + Math.sin(time*3.8)*0.025*shake,
    w: base*(layer.kind==='color-card'?1.15:Math.min(1,ar))/width,
    h: base*(layer.kind==='color-card'?0.78:Math.min(1,1/ar))/height,
  };
}

export function dragCoordinate(origin:number, distance:number, size:number, snap:boolean) {
  const value = origin + distance/Math.max(1,size);
  if (snap && Math.abs(value-0.5)*size < 5) return 0.5;
  return Math.round(Math.max(0,Math.min(1,value))*10000)/10000;
}

export function pipAnchor(box: ReturnType<typeof pipGeometry>, ratio:number, col:number, row:number) {
  const c=Math.abs(Math.cos(box.rotation)), s=Math.abs(Math.sin(box.rotation));
  const dx=Math.max(0,0.46-(box.w*c+box.h*s/ratio)/2);
  const dy=Math.max(0,0.46-(box.h*c+box.w*s*ratio)/2);
  return {x:0.5+dx*col,y:0.5+dy*row};
}
