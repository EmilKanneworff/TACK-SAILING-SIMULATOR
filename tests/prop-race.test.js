'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node');
const Sim=createSimulation(),W=Sim.propWash,P=Sim.physics;
globalThis.SailingPropWash=W;globalThis.SailingBoats=Sim.profiles;require('../assets/prop-race.js');
const {Race}=globalThis.TackPropRace;
// The same eddies every time.
let seed=1;Race.prototype.random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
const env={speed:3,direction:250,gusts:0,waveHeight:0,chop:0,shelter:false};
// One step sets up the machinery. Then she lies where the test wants her.
const make=(id,more={})=>{
 const field={...env,boatId:id},s=Sim.createBoat(id,{x:0,y:-9000,theta:0},field);Sim.stepBoat(s,{steer:0,motor:{throttle:0}},field,1/60);
 return Object.assign(s,{x:0,y:-9000,theta:0,vx:0,vy:0,omega:0,heel:0,pitch:0,rudder:0},more);};
const actor=id=>({P,model:Sim.profiles.get(id),halfBeamAt:x=>Sim.profiles.halfBeamAt(id,x)});
const ferry=(shaft,thrust,more={})=>{const s=make('ferry',more);Object.assign(s.motor,{shaft,thrust,bow:0,bowForce:0});return s;};
// Runs the race of a boat that is held where she lies.
function run(s,seconds,race=new Race(actor(s.boatId))){for(let i=0;i<seconds*60;i++){s.time+=1/60;race.update(s);}return race;}
const alive=pool=>pool.items.filter(q=>q.life>0);
const mean=(list,f)=>list.reduce((sum,q)=>sum+f(q),0)/list.length;

test('the race starts at the blades, at their own depth, and comes up astern',()=>{
 const s=ferry(1,22800),race=run(s,.12),[first]=alive(race.lengths),p=Sim.profiles.get('ferry').propulsion;
 assert.ok(Math.abs(first.x-s.x-p.position.x)<.8,'at the propeller');assert.ok(first.z>.8*-p.position.y-.3,'deep under the surface: '+first.z);
 run(s,8,race);
 const old=alive(race.lengths).filter(q=>q.age>3);
 assert.ok(old.length&&old.every(q=>q.up>.9),'it has come up');assert.ok(alive(race.domes).length>40,'it boils');
 assert.ok(mean(old,q=>q.x-s.x)<-10,'and it lies astern');
});
test('the race widens and slows down with its thrust kept',()=>{
 for(const V of [0,2,5]){
  const K=22800/(1025*Math.PI);let last=Infinity;
  for(const b of [.32,.6,1,2,4]){const v=W.speedOf(K,b,V);assert.ok(v>0&&v<last);last=v;assert.ok(Math.abs(b*b*v*(V+v)-K)<1e-9,'thrust kept');}
 }
 // Fuehrer and Roemisch: 2.8 diameters over the distance.
 const D=.9,x=20,T=22800,b=W.NARROW*D+W.WIDENS*x,v0=W.speedOf(T/(1025*Math.PI),W.NARROW*D,0),v=W.speedOf(T/(1025*Math.PI),b,0);
 assert.ok(Math.abs(v/v0-2.8*D/x)<.75*2.8*D/x,`${(v/v0).toFixed(3)} against ${(2.8*D/x).toFixed(3)}`);
});
test('in neutral nothing new comes, and the old race dies out',()=>{
 const s=ferry(1,22800),race=run(s,8),born=alive(race.lengths).length;
 Object.assign(s.motor,{shaft:0,thrust:0});const youngest=()=>Math.min(...alive(race.lengths).map(q=>q.age));
 run(s,3,race);assert.ok(youngest()>2.9);assert.ok(alive(race.lengths).length<=born);const at3=alive(race.domes).length;
 run(s,20,race);assert.ok(alive(race.domes).length<.35*at3,`${alive(race.domes).length} of ${at3}`);
 run(s,60,race);assert.equal(race.live,0);
});
test('more thrust boils harder',()=>{
 const strength=T=>{const race=run(ferry(1,T),8);return mean(alive(race.domes),q=>q.w);};
 assert.ok(strength(22800)>1.5*strength(4000));
});
test('under way the race lies longer and narrower than from a standstill',()=>{
 const shape=way=>{const s=ferry(1,12000,{vx:way,vy:0}),race=new Race(actor('ferry'));for(let i=0;i<600;i++){s.time+=1/60;s.x+=way/60;race.update(s);}
  const list=alive(race.lengths).filter(q=>q.up>.5);return {long:s.x-Math.min(...list.map(q=>q.x)),wide:mean(list.filter(q=>q.age<4),q=>q.b)};};
 const still=shape(0),fast=shape(4.2);assert.ok(fast.long>1.5*still.long,JSON.stringify([still,fast]));assert.ok(fast.wide<.75*still.wide,JSON.stringify([still,fast]));
});
test('going astern it runs forward along both sides and boils at the stern',()=>{
 const s=ferry(-1,-15900),race=run(s,8),list=alive(race.lengths).filter(q=>q.age>1),half=Sim.profiles.halfBeamAt('ferry',-4);
 for(const side of [-1,1]){const here=list.filter(q=>(q.y-s.y)*side>half);assert.ok(here.length>.25*list.length,'both sides');assert.ok(mean(here,q=>q.ux)>.2,'forward');}
 const fresh=alive(race.domes).filter(q=>q.age<.4);assert.ok(fresh.length&&mean(fresh,q=>q.x-s.x)<-1.5,'near the stern: '+mean(fresh,q=>q.x-s.x));
 assert.ok(fresh.every(q=>Math.abs(q.y-s.y)>.5*half||Math.abs(q.x-s.x)>6),'none under the hull');
});
test('the rudder sends the race to the side it is turned to',()=>{
 const aside=rudder=>{const s=ferry(1,22800,{rudder}),race=run(s,6),r=P.axes(s.theta);return mean(alive(race.lengths).filter(q=>q.age>1),q=>(q.x-s.x)*r.rx+(q.y-s.y)*r.ry);};
 assert.ok(aside(.5)*aside(-.5)<0&&Math.abs(aside(.5))>1&&Math.abs(aside(0))<.6);
});
test('two propellers give two streams that run together',()=>{
 const s=make('rib');s.motor.engines.forEach(e=>Object.assign(e,{gear:1,order:1,thrust:3500,wet:1}));
 const list=W.streams(s,Sim.profiles.get('rib'));assert.equal(list.length,2);assert.ok(list[0].z<0&&list[1].z>0);
 const race=run(s,6),near=alive(race.lengths).filter(q=>q.age<.15),far=alive(race.lengths).filter(q=>q.age>3);
 assert.ok(near.every(q=>q.b<.38),'apart at the propellers');assert.ok(far.every(q=>q.b>.5),'and wider than the gap further aft');
});
test('the jetski has a thin, hard jet and no propeller',()=>{
 const s=make('jetski');s.motor.jet=30;s.motor.engines[0].wash=30;
 const [jet]=W.streams(s,Sim.profiles.get('jetski'));assert.ok(jet.D<.14&&W.speedOf(jet.T/(1025*Math.PI),jet.D*W.NARROW,0)>25&&jet.x1<0);
 s.motor.engines[0].wash=-12;assert.ok(W.streams(s,Sim.profiles.get('jetski'))[0].x1>0,'the bucket turns it forward');
 s.motor.engines[0].wash=8;s.motor.jet=8;assert.ok(W.streams(s,Sim.profiles.get('jetski'))[0].air<.4&&jet.air===1,'a slow jet takes little air down with it');
});
test('a boat under sail with her engine off leaves no race',()=>{
 for(const id of ['laser','dinghy','yacht','ac75','ac72','windsurfer']){
  const s=make(id,{vx:4}),race=run(s,3);assert.equal(W.streams(s,Sim.profiles.get(id)).length,0,id);assert.equal(race.live,0,id);
 }
});
test('a dinghy behind a ferry at full power is carried away, and only then',()=>{
 const field={...env,speed:0,boatId:'laser'},drift=shaft=>{
  const f=ferry(shaft,shaft*22800),s=make('laser',{x:-18});s.time=0;
  for(let i=0;i<60*8;i++){f.motor.shaft=shaft;f.motor.thrust=shaft*22800;Sim.runStreams([f,s],1/60);}
  return s.waterX||0;};
 const pushed=drift(1);assert.ok(pushed<-.35&&pushed>-3,'metres a second astern of her: '+pushed);assert.equal(drift(0),0);
});
test('the race reads the surface of the sea the picture shows, not the default one',()=>{
 // The default sea comes from another quarter, and its shelter from the land
 // would be worked out in the middle of a picture.
 const s=ferry(1,22800),sea={...env,waveHeight:.5,direction:70},asked=[];
 const spy={...P,waveHeightAt:(x,y,time,given)=>{asked.push(given);return P.waveHeightAt(x,y,time,given);}};
 const race=new Race({...actor('ferry'),P:spy});
 for(let i=0;i<60;i++){s.time+=1/60;race.update(s,null,sea);}
 assert.ok(asked.length>0,'lengths of water have left the screws');
 assert.ok(asked.every(given=>given===sea));
});
