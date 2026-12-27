'use strict';
// The houses round a harbour take the wind away near the water: in Faaborg's
// canal a northerly is a fraction of the open wind, while the open water and
// the wind over the roofs keep theirs.
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node');
const sim=createSimulation(),P=sim.physics,PORT={x:-5,y:32.5};
const env={...P.DEFAULT_ENV,speed:10,gusts:0,waves:0};
const ratio=(x,y,direction,height)=>P.windAt(x,y,0,{...env,direction},height).speed/P.windAt(x,y,0,{...env,direction,shelter:false},height).speed;

test('a northerly in the canal is well under half the open wind, and gustier',()=>{
  const x=PORT.x+124,y=PORT.y-12.2,w=P.windAt(x,y,0,{...env,direction:0});
  assert.ok(ratio(x,y,0)<.45,String(ratio(x,y,0)));
  assert.ok(w.turbulence>.2,String(w.turbulence));
});

test('open water and wind well over the roofs keep the wind',()=>{
  assert.ok(ratio(PORT.x-300,PORT.y-1200,0)>.99);
  const x=PORT.x+124,y=PORT.y-12.2;
  assert.ok(ratio(x,y,0,40)>ratio(x,y,0)+.3);
});

test('the lee is downwind of the houses: it moves with the wind',()=>{
  const x=PORT.x+160,y=PORT.y-18.8;
  assert.ok(Math.abs(ratio(x,y,0)-ratio(x,y,270))>.3);
});

test('a new bearing costs a few milliseconds, and the water reads the same raster',()=>{
  const W=sim.wind;W.buildingLee(0,0,1);
  const t=performance.now();for(let d=7;d<360;d+=45)W.buildingLee(PORT.x,PORT.y,d);
  assert.ok((performance.now()-t)/8<40);
  const r=W.buildingLeeRaster(PORT.x+124,PORT.y-12.2,0),i=Math.round((PORT.x+124-r.x0)/r.cell),j=Math.round((PORT.y-12.2-r.y0)/r.cell);
  assert.ok(Math.abs(r.data[j*r.w+i]-W.buildingLee(r.x0+i*r.cell,r.y0+j*r.cell,0))<1e-6);
  assert.equal(W.buildingLeeRaster(PORT.x-300,PORT.y-1200,0),null);
});
