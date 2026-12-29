'use strict';
// The sheet guide must point where the boat is fastest, and a boat is only as fast
// as her crew can hold her down. A sailor who follows it in a breeze should go as
// fast as the best fixed sheet does.
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node.js');
const G=require('../assets/trim-guide.js');
const sim=createSimulation(),P=sim.physics,D=P.DEG,KN=.514444,dt=1/60;

// Sail a straight course on Let, where the crew hikes as far as it must. With
// `follow` the sheet goes where the guide's best is, once a second.
function sail(id,tws,twa,{trim=.5,seconds=25,follow=false}={}){
 const env={...P.DEFAULT_ENV,boatId:id,windReferenceHeight:2,difficulty:'easy',speed:tws,direction:0,gusts:0,waveHeight:.2,chop:.2,shelter:false,helmHold:true,windSeed:4242};
 const th=(90-twa)*D,s=sim.createBoat(id,{x:0,y:-13000,theta:th,vx:3*Math.cos(th),vy:3*Math.sin(th),sheet:P.sheetFromTrim(trim,id)},env),guide=new G.Guide(P);
 let held=0,n=0,knots=0,clock=0;
 for(let i=0;i<seconds*60;i++){
  const off=P.wrap(th-s.theta);held=Math.abs(off)<.2?P.clamp(held+off*dt,-.5,.5):0;
  sim.stepBoat(s,{steer:P.clamp(-3.2*off+1.3*s.omega-1.1*held,-1,1),steerDigital:false,trim:0,difficulty:'easy'},env,dt);
  clock+=dt*1000;sim.recovery.update(s,env,clock);
  if(follow&&!s.capsized&&!s.recovering){const r=guide.step(s,env,'main',null,dt);if(r&&i%60===0)s.sheet=P.sheetFromTrim(r.best,id);}
  if(i>(seconds-12)*60&&!s.capsized&&!s.recovering){n++;knots+=Math.hypot(s.vx,s.vy)/KN;}
 }
 return n?knots/n:0;
}

test('the crew\'s strength written in the guide is what the hull gives',()=>{
 for(const [id,[heel,most]] of Object.entries(G.HELD)){
  const found=G.holdable(P,id,heel);
  assert.ok(Math.abs(found-most)<=.05*found,`${id} at ${heel}°: written ${most} N·m, the hull gives ${found.toFixed(0)}`);
 }
});

for(const [id,tws,twa] of [['29er',9,90],['skiff',9,45]])
 test(`${id} in ${tws} m/s at ${twa}° goes as fast on the guide's sheet as on the best fixed one`,()=>{
  const best=Math.max(...[.3,.4,.5,.6,.7].map(trim=>sail(id,tws,twa,{trim}))),guided=sail(id,tws,twa,{follow:true,seconds:40});
  assert.ok(guided>=.93*best,`guide ${guided.toFixed(1)} kn, best fixed sheet ${best.toFixed(1)} kn`);
 });
