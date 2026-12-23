'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const sim=require('../assets/simulation/node.js').createSimulation();
const Reflex=require('../assets/crew-reflex.js');
const P=sim.physics;

function sail(boatId,reflex,{speed=12,twa=90,sheet=.37,seconds=25}={}){
 const env={...P.DEFAULT_ENV,speed,direction:0,gusts:.34,waveHeight:.5,chop:.35,windReferenceHeight:2,windSeed:2647,boatId,difficulty:'hard',shelter:false};
 const theta=(90-twa)*P.DEG,s=P.createState({x:0,y:-13000,theta,sheet,vx:3*Math.cos(theta),vy:3*Math.sin(theta)},env);
 const sailor=reflex?new Reflex(P):null,heels=[],speeds=[];
 let order=null,count=0,moves=0;
 for(let i=0;i<60*seconds&&!s.capsized;i++){
  const control={steer:P.clamp(-2.1*P.wrap(theta-s.theta)+1.12*s.omega,-.8,.8),steerDigital:false,trim:0,sheetTarget:sheet,difficulty:'hard',crewPose:2};
  const change=sailor?.step(s,control,env,1/60);
  if(change){moves++;order={...change,order:count++,epoch:P.crewEpoch(s)};}
  sim.stepBoat(s,{...control,crewInput:order??undefined},env,1/60);
  if(i>300){heels.push(Math.abs(s.heel)/P.DEG);speeds.push(Math.hypot(s.vx,s.vy)*1.944);}
 }
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
 return {heel:mean(heels),knots:mean(speeds),capsized:s.capsized,moves};
}
test('in 12 m/s the reflex keeps the Laser flatter and faster than a sailor who stays on the edge',()=>{
 const still=sail('laser',false),hiking=sail('laser',true);
 assert.equal(hiking.capsized,false);
 assert.ok(hiking.heel<still.heel*.6,JSON.stringify({still,hiking}));
 assert.ok(hiking.knots>still.knots+1,JSON.stringify({still,hiking}));
 assert.ok(hiking.moves<60,'the sailor should not fidget: '+hiking.moves);
});
test('asking for advice never changes the boat',()=>{
 const env={...P.DEFAULT_ENV,boatId:'laser',difficulty:'hard'},s=P.createState({theta:0,vx:3},env),before=JSON.stringify(s);
 P.balanceAdvice(s,{steer:0},env,{});
 assert.equal(JSON.stringify(s),before);
});
