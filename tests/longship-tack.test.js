'use strict';
// The longship tacks slowly: with the helm held over, no helper and no second
// press, her bow goes through the wind and her sail fills on the other side.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const sim=require('../assets/simulation/node').createSimulation();
const D=Math.PI/180,dt=sim.fixedDt,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Wind from the north, on her starboard side; returns the seconds to turn
// from close-hauled on one tack to close-hauled on the other.
function tack(speed,angle,limit){
 const env={speed,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false,difficulty:'hard',helmHold:false};
 const course=(90+angle)*D;
 const s=sim.createBoat('longship',{x:0,y:-16000,theta:course,vx:2*Math.cos(course),vy:2*Math.sin(course)},env);
 const step=controls=>sim.stepBoat(s,{sheetTarget:1,crewPose:2,...controls},env,dt);
 for(let i=0;i<60/dt;i++)step({steer:Math.max(-.8,Math.min(.8,3*wrap(s.theta-course)+4*s.omega)),steerDigital:false});
 let turned=0,previous=s.theta;
 for(let i=0;i<limit/dt;i++){
  step({steer:1});turned-=wrap(s.theta-previous)/D;previous=s.theta;
  if(turned>=2*angle-5)return i*dt;
 }
 return null;
}

for(const [speed,angle,limit] of [[4,55,95],[7,60,65],[11,60,70]]){
 test(`the longship tacks in ${speed} m/s with the helm held over`,()=>{
  const seconds=tack(speed,angle,limit);
  assert.notEqual(seconds,null,`not through after ${limit} s`);
  // She is 29 m long: going about is never quick.
  assert.ok(seconds>25,`through in ${seconds.toFixed(0)} s`);
 });
}
