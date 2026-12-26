'use strict';
// In a tack the jib crosses last. It is held on the old side until the bow is
// through the wind's eye, so the wind takes it from behind and pushes the bow on.
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node.js');
const sim=createSimulation(),P=sim.physics,D=P.DEG;

// Nine seconds close-hauled and then a tack in 10 m/s of wind and half a metre of
// sea. The new lee side is -side, so the jib is aback while its angle has the sign of side.
function tack(id,side,{y=-12000,wave=.5,sheet=.74,orders=()=>({}),seconds=24,from=9}={}){
 const heading=(90-side*55)*D,env={...P.DEFAULT_ENV,boatId:id,difficulty:'easy',speed:10,direction:0,shelter:false,
  waveHeight:wave,chop:wave?.24:0,gusts:.28,windSeed:318031,ironsHelp:false,autoRecovery:false};delete env.waves;
 const s=sim.createBoat(id,{x:0,y,theta:heading,sheet,crewPose:3,vx:3.5*Math.cos(heading),vy:3.5*Math.sin(heading)},env);
 const run={s,aback:0,push:0,belly:0,late:0,knots:0,jump:0};let before=s.sail.jib?.angle;
 for(let i=0;i<seconds*60;i++){
  const t=i/60,target=t>=from?(90+side*55)*D:heading,awa=(s.wind.awa??0)*side;
  sim.stepBoat(s,{steer:P.clamp(2.1*P.wrap(s.theta-target)+1.3*s.omega,-.95,.95),steerDigital:false,crew:-side,crewPose:3,difficulty:'easy',...orders(t,s)},env,1/60);
  const jib=s.sail.jib,back=jib.angle*side>8*D&&awa>2*D;
  run.jump=Math.max(run.jump,Math.abs(jib.angle-before));before=jib.angle;
  if(back&&awa<20*D){run.aback++;run.push-=side*jib.point.x*jib.sideForce;run.belly+=side*s.rig.jibDraft;}
  if(awa>32*D&&jib.angle*side>0)run.late++;
 }
 run.knots=(s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta))*1.944;
 return run;
}

for(const id of ['dinghy','yacht'])test(`${id} comes through the wind and sails on from every start`,()=>{
 for(const y of [-13000,-12000,-11000,-10000])for(const side of [-1,1]){
  const run=tack(id,side,{y}),at=JSON.stringify({y,side,knots:run.knots,aback:run.aback});
  assert.ok(run.knots>4,at);
  assert.ok((run.s.wind.twa??0)*side>30*D,at);
 }
});

for(const id of ['dinghy','yacht'])test(`the wind catches the back of the ${id} jib and turns her bow`,()=>{
 for(const side of [-1,1]){
  const run=tack(id,side,{wave:0,seconds:20}),at=JSON.stringify({side,...run,s:0});
  assert.ok(run.aback>20,at);
  // The side force lies on the new lee side, before the mast, and the cloth bellies that way.
  assert.ok(run.push/run.aback>1500,at);
  assert.ok(run.belly/run.aback<-.05,at);
  // It is let go when the main draws, and swings over instead of jumping.
  assert.equal(run.late,0,at);
  assert.ok(run.jump<6*D,at);
  assert.equal(run.s.jibHeld,0,at);
 }
});

test('a sailor who works the jib sheet himself, or has rolled the jib in, keeps it his own way',()=>{
 const own=tack('dinghy',1,{wave:0,seconds:20,orders:t=>({rig:{jibSheet:t<11?.80:.70}})});
 // He eases it at 11 s, before the bow is through.
 const during=tack('dinghy',1,{wave:0,seconds:20,orders:(t,s)=>({rig:{jibSheet:(s.wind.awa??0)>0||s.eased?(s.eased=true,.55):.80}})});
 const kept=tack('dinghy',1,{wave:0,seconds:20,orders:()=>({rig:{jibSheet:.80}})});
 const down=tack('dinghy',1,{wave:0,seconds:20,orders:()=>({rig:{jibDown:true}})});
 const slack=tack('dinghy',1,{wave:0,seconds:20,sheet:.40});
 assert.equal(down.aback,0);assert.equal(slack.aback,0);
 // Eased, it is let go at once. Cloth has mass, so it takes a quarter of a second
 // to cross the deck: a jib that is held stays aback for more than a second.
 assert.ok(during.aback<20&&during.aback<own.aback/3,`${during.aback} of ${own.aback}`);
 assert.ok(own.aback>20&&kept.aback>20,'a jib he has set and left alone is held like any other');
});

test('a self-tacking jib crosses by itself',()=>{
 for(const side of [-1,1]){const run=tack('skiff',side,{wave:0,seconds:20,sheet:.6});assert.equal(run.s.jibHeld,undefined);assert.equal(run.s.capsized,false);assert.ok((run.s.wind.twa??0)*side>30*D,'she comes through');}
});

test('the jib is left alone when she lies head to wind or heaves to, and in the boats with wings',()=>{
 for(const {id,kind,jibArea} of sim.profiles.LIST){
  if(!jibArea)continue;
  const env={...P.DEFAULT_ENV,boatId:id,difficulty:'easy',speed:8,direction:0,shelter:false,waveHeight:.5,chop:.24,gusts:.28,windSeed:318031,ironsHelp:false,autoRecovery:false};delete env.waves;
  const at=(degrees,speed)=>sim.createBoat(id,{x:0,y:-12000,theta:(90+degrees)*D,sheet:.74,crewPose:1,vx:0,vy:speed},env);
  if(kind==='foiler'){const s=at(4,0);sim.stepBoat(s,{steer:-1},env,1/60);assert.equal(s.jibLee,undefined,id);continue;}
  let crossings=0;
  for(const degrees of [-3,3]){
   const s=at(degrees,0);let before=Math.sign(s.wind.awa);
   for(let i=0;i<20*60;i++){
    sim.stepBoat(s,{steer:0,crewPose:1,difficulty:'easy'},env,1/60);assert.ok(!s.jibHeld,`${id} ${degrees} ${i/60}`);
    if(Math.sign(s.wind.awa)===-before){crossings++;before=-before;}
   }
  }
  assert.ok(crossings>0,`${id}: the wind never changed side, so nothing was tried`);
  const s=at(50,2);
  for(let i=0;i<30*60;i++){sim.stepBoat(s,{steer:0,crewPose:1,difficulty:'easy',gear:{heaveTo:true}},env,1/60);assert.ok(!s.jibHeld,`${id} hove to ${i/60}`);}
 }
});
