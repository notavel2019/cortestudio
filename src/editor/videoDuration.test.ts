import test from 'node:test';
import assert from 'node:assert/strict';
import { needsMp4Check, repairLegacyClip, validDuration } from './videoDuration';
import type { VideoClip } from './types';

const original = {kind:'video',sourceDuration:6,trimStart:0,trimEnd:6} as VideoClip;
test('unknown metadata is never accepted as a duration',()=>{
  for(const seconds of [Infinity,NaN,0,-1]) assert.equal(validDuration(seconds),false);
  assert.equal(validDuration(6),true);
});
test('restore only an uncut six-second placeholder backed by a longer file',()=>{
  assert.deepEqual(repairLegacyClip(original,17),{...original,sourceDuration:17,trimEnd:17});
  for(const seconds of [null,Infinity,6,6.001]) assert.equal(repairLegacyClip(original,seconds),original);
});
test('preserve cuts, freeze frames and ordinary projects',()=>{
  for(const clip of [{...original,trimEnd:3},{...original,trimStart:2}]) {
    assert.deepEqual(repairLegacyClip(clip,17),{...clip,sourceDuration:17});
  }
  for(const clip of [{...original,freezeFrameTime:0},{...original,sourceDuration:18}]) {
    assert.equal(repairLegacyClip(clip,17),clip);
  }
});

test('check MP4 codec only on video error or missing dimensions after metadata',()=>{
  const mp4 = new File([], 'phone.MP4');
  const probe = (videoWidth:number,readyState=1,error=false,file=mp4) =>
    needsMp4Check(file,{videoWidth,readyState,error:error ? {} : null} as HTMLVideoElement);
  assert.equal(probe(0),true);
  assert.equal(probe(0,0,true),true);
  assert.equal(probe(0,0),false);
  assert.equal(probe(1080),false);
  assert.equal(probe(0,1,false,new File([], 'clip.webm',{type:'video/webm'})),false);
  assert.equal(probe(0,1,false,new File([], 'clip',{type:'video/mp4'})),true);
});
