import test from 'node:test';
import assert from 'node:assert/strict';
import { peaks, zoomScroll } from './timelineView';

test('stereo peaks respect trim, silence and end of file', () => {
  const channels = [Float32Array.of(1,0,0,0,0,.5), Float32Array.of(0,0,0,-.75,0,0)];
  assert.deepEqual(peaks(channels,2,1,3,3), [.75,.5,0]);
  assert.deepEqual(peaks([new Float32Array(10)],10,0,1,2), [0,0]);
});
test('zoom anchors visible cursor or center, clamping at zero', () => {
  assert.equal(zoomScroll(100,400,3,100,150),250);
  assert.equal(zoomScroll(100,400,9,100,150),250);
  assert.equal(zoomScroll(0,400,2,100,50),0);
  assert.equal(zoomScroll(100,400,2,100,150),200);
});
