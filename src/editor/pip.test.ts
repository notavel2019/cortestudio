import test from 'node:test';
import assert from 'node:assert/strict';
import { dragCoordinate, pipAnchor, pipGeometry, visiblePips } from './pip';
import type { OverlayLayer } from './types';

const pic:OverlayLayer = {id:'a',trackId:'a',kind:'image',name:'Foto',x:.5,y:.5,scale:1,rotation:0,opacity:1,startTime:0,endTime:4};
test('overlay stack follows track order, visibility and time without sorting the source',()=>{
  const list=[pic,{...pic,id:'b',trackId:'b'}];
  const tracks=['b','a'].map(id=>({id,name:id,visible:true}));
  assert.deepEqual(visiblePips(list,tracks,1).map(x=>x.id),['b','a']);
  assert.equal(list[0].id,'a');
  tracks[1].visible=false;
  assert.deepEqual(visiblePips(list,tracks,1).map(x=>x.id),['b']);
  assert.deepEqual(visiblePips(list,tracks,5),[]);
});
test('dragging preserves initial offset, snaps near center and stays on stage',()=>{
  assert.equal(dragCoordinate(.3,30,300,true),.4);
  assert.equal(dragCoordinate(.3,58,300,true),.5);
  assert.equal(dragCoordinate(.3,58,300,false),.4933);
  assert.equal(dragCoordinate(.3,-400,300,false),0);
});
test('portrait PiP uses source aspect ratio and four percent safe margins after rotation',()=>{
  const box=pipGeometry({...pic,rotation:90},1,720,1280,9/16);
  assert.ok(Math.abs(box.w*720/(box.h*1280)-9/16)<1e-6);
  const anchor=pipAnchor(box,720/1280,1,-1);
  assert.ok(Math.abs(anchor.x+box.h*1280/720/2-.96)<1e-6);
  assert.ok(Math.abs(anchor.y-box.w*720/1280/2-.04)<1e-6);
});
