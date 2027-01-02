'use strict';
// The owner's three faults with the motor power at x10 (2 Jan): the inflatable
// was slow, the RIB sank going astern and the sports fisher fell over.
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node');
const sim=createSimulation(),P=sim.physics,dt=sim.fixedDt,KN=1/.514444,DEG=180/Math.PI;

function run(id,power,seconds,{throttle=()=>1,steer=()=>0,waves=0,wind=0,theta=0}={},see){
 sim.powerboat.tuning[id]={power};
 try{
  const env={speed:wind,direction:0,gusts:0,waveHeight:waves,chop:waves?.3:0,shelter:false,difficulty:'easy'};
  const s=sim.createBoat(id,{x:0,y:-13000,theta,vx:0,vy:0},env),c=P.configFor(s);
  for(let t=0;t<seconds;t+=dt){
   sim.stepBoat(s,{steer:steer(t),motor:{throttle:throttle(t)},difficulty:'easy',helmHold:true},env,dt);
   see(s,t+dt,Math.hypot(s.vx,s.vy)*KN,c);
  }
 }finally{delete sim.powerboat.tuning[id];}
}
// The lower of the two after corners of her deck, metres above still water.
const sternDeck=(s,c)=>Math.min(...[-1,1].map(side=>P.bodyPoint(s,{x:-c.length/2+.1,y:c.deckY,z:side*(c.hullBeam||c.beam)*.4}).z));

test('the inflatable with ten times her power is not held back for long',()=>{
 let reached=null,last=0;
 run('gummi',10,30,{},(s,t,v)=>{if(reached===null&&v>=40)reached=t;last=v;});
 assert.ok(reached!==null&&reached<10,`40 kn after ${reached} s`);
 assert.ok(last>50,`${last} kn after 30 s`);
});

for(const id of sim.powerboat.TUNABLE){
 if(sim.profiles.CONFIGS[id].kind!=='motor')continue;
 test(`${id} keeps her deck dry backing at x10`,()=>{
  let low=Infinity,fastest=0;
  run(id,10,25,{throttle:()=>-1},(s,t,v,c)=>{low=Math.min(low,sternDeck(s,c));fastest=Math.max(fastest,v);});
  assert.ok(low>-.1,`stern deck ${low.toFixed(2)} m`);
  assert.ok(fastest<30,`${fastest.toFixed(1)} kn astern`);
 });
}

test('the RIB put hard astern from full speed does not sink her stern',()=>{
 let low=Infinity;
 run('rib',10,40,{throttle:t=>t%16<10?1:-1},(s,t,v,c)=>{low=Math.min(low,sternDeck(s,c));});
 assert.ok(low>-.3,`stern deck ${low.toFixed(2)} m`);
});

test('the sports fisher runs level straight ahead at every power over her own',()=>{
 for(const power of [2,5,10])for(const [waves,wind,theta] of [[0,7.7,0],[.5,7.7,.8],[1,8,2.4]]){
  let heel=0;
  run('sportsfisker',power,45,{waves,wind,theta},s=>{heel=Math.max(heel,Math.abs(s.heel)*DEG);});
  assert.ok(heel<10,`x${power}, waves ${waves}: ${heel.toFixed(1)} degrees`);
 }
});

test('the sports fisher still leans hard in a sharp turn at x10, and rights herself after',()=>{
 let most=0,end=0;
 run('sportsfisker',10,60,{steer:t=>t>25&&t<35?1:0},s=>{most=Math.max(most,Math.abs(s.heel)*DEG);end=Math.abs(s.heel)*DEG;});
 assert.ok(most>20&&most<45,`${most.toFixed(1)} degrees in the turn`);
 assert.ok(end<5,`${end.toFixed(1)} degrees after it`);
});
