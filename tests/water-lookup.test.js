'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../assets/simulation/node.js').createSimulation().physics;

// A hull asks for the water at hundreds of points in one instant. The quick
// answer it gets has to be the sea itself.
const sea=(speed,waveHeight,chop)=>{
  const env={speed,direction:250,waveHeight,chop,gusts:0,shelter:false};
  const s=P.createState({boatId:'yacht',x:0,y:-9000,time:33},env);
  return {...env,waveCurrent:s.seaState,waveCurrentRate:.02,waveProfile:s.waveProfile};
};
const points=n=>Array.from({length:n},(_,i)=>[Math.sin(i*1.7)*12,-9000+Math.cos(i*2.3)*9,(i%7)*.3]);

test('the quick water lookups of a hull give the same sea as the full sum',()=>{
  for(const field of [[5,.35,.35],[14,1.1,.8],[6,.6,0]]){
    const env=sea(...field),water=P.waterForInstant(33,env);
    for(const [x,y,depth] of points(1200)){
      const full=P.waveAt(x,y,33,env,depth),cell=water.cell(x,y,33,env,depth),sample=water.sample(x,y,33,env,depth);
      assert.ok(Math.abs(full.height-cell.height)<1e-6&&Math.abs(full.height-water.height(x,y,33,env))<1e-6);
      for(const key of ['waterVz','waterAz'])assert.ok(Math.abs(full[key]-cell[key])<1e-5,`${key} ${full[key]} ${cell[key]}`);
      for(const key in full)assert.ok(Math.abs(full[key]-sample[key])<1e-5,`${key} ${full[key]} ${sample[key]}`);
    }
  }
});

test('a point is called dry only when the water stays below it',()=>{
  const env=sea(12,.9,.6),water=P.waterForInstant(33,env);
  for(const [x,y] of points(3000)){
    const height=P.waveHeightAt(x,y,33,env);
    for(const above of [.001,.05,.3,1.2])assert.equal(water.dry(x,y,33,env,height+above),true);
    for(const below of [.001,.05,.3,1.2])assert.equal(water.dry(x,y,33,env,height-below),false);
  }
});

test('the vertical acceleration of the water is the rate of its vertical speed',()=>{
  const env={...sea(12,.9,.6),waveCurrentRate:0},h=1e-3;
  for(const [x,y,depth] of points(300)){
    const at=t=>P.waveAt(x,y,t,env,depth);
    assert.ok(Math.abs((at(33+h).waterVz-at(33-h).waterVz)/(2*h)-at(33).waterAz)<1e-3);
  }
});

test('over a level surveyed flat a patch answers for the water, close to the full sum',()=>{
  // Lyø Sand and the flats by Bjørnø are 1-2 m deep over hundreds of metres.
  const open={speed:12,direction:225,waveHeight:.9,chop:.6,gusts:0,shelter:true};
  for(const [cx,cy] of [[535,-880],[-845,-1240]]){
    const s=P.createState({boatId:'rib',x:cx,y:cy,time:33},open),env={...open,waveCurrent:s.seaState,waveCurrentRate:.02,waveProfile:s.waveProfile};
    const water=P.waterForInstant(33,env);
    for(let i=0;i<400;i++){
      const x=cx+Math.sin(i*1.7)*6,y=cy+Math.cos(i*2.3)*4,depth=(i%5)*.15,full=P.waveAt(x,y,33,env,depth);
      assert.ok(Math.abs(full.height-water.height(x,y,33,env))<.004);
      const sample=water.sample(x,y,33,env,depth);
      assert.ok(Math.abs(full.height-sample.height)<.004&&Math.abs(full.waterVz-sample.waterVz)<.006);
    }
  }
});
