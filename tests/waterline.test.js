'use strict';
// She lies in the water on her painted waterline, and takes waves like a heavy
// hull: hardly moved by waves shorter than herself, lifted whole by long swell.
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node.js');
const G=9.81,wave={a:0,k:1};
const sea=(x,y,t,env,depth=0)=>{
  const {k}=wave,a=wave.a*Math.min(1,t/6),w=Math.sqrt(G*k),q=-k*x-w*t,sin=Math.sin(q),cos=Math.cos(q),down=Math.exp(-k*Math.max(0,depth||0));
  return {height:a*sin,dx:-a*k*cos,dy:0,velocity:-a*w*cos,waterVx:-a*w*sin*down,waterVy:0,waterVz:-a*w*cos*down,
    waterAx:a*w*w*cos*down,waterAy:0,waterAz:-a*w*w*sin*down,curvature:a*k*k*sin};
};
const sim=createSimulation({water:sea}),P=sim.physics;
const calm=id=>({...P.DEFAULT_ENV,boatId:id,speed:0,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false,waterCurrentSpeed:0,difficulty:'hard',autoBalance:false,ironsHelp:false});

test('the big hulls rest on their painted waterline',()=>{
  wave.a=0;
  // The RIB carries her engines aft and settles a little by the stern.
  for(const [id,limit] of [['dinghy',.01],['yacht',.01],['longship',.01],['rib',.06]]){
    const env=calm(id),s=sim.createBoat(id,{x:0,y:-9000},env);
    for(let i=0;i<20*60;i++)sim.stepBoat(s,{steer:0,crewPose:1},env,1/60);
    assert.ok(Math.abs(s.heave)<limit,`${id} floats ${(s.heave*100).toFixed(1)} cm off`);
  }
});

// Heave per wave amplitude, drifting head to regular waves.
function heave(id,ratio){
  const L=P.configFor(id).referenceWaterline;wave.k=2*Math.PI/(ratio*L);wave.a=.015*ratio*L;
  const T=2*Math.PI/Math.sqrt(G*wave.k),env=calm(id),s=sim.createBoat(id,{x:0,y:-9000,theta:0,sheet:0,crewPose:1},env);
  const settle=Math.round(Math.max(14,7*T)*60),count=Math.round(6*T*60);let c=0,q=0;
  for(let i=0;i<settle+count;i++){
    P.step(s,{steer:0,trim:0,crewPose:1,crewInput:0,crew:0},env,1/60);
    Object.assign(s,{vx:0,vy:0,theta:0,omega:0,heel:0,heelRate:0,x:0,y:-9000,rudder:0});
    if(i<settle)continue;
    const phase=i*2*Math.PI/T/60;c+=s.heave*Math.cos(phase);q+=s.heave*Math.sin(phase);
  }
  return 2*Math.hypot(c,q)/count/wave.a;
}
test('a drifting hull does not hop after ripples and rides a long swell',()=>{
  for(const id of ['laser','yacht','rib','mahogni']){
    const [ripple,own,swell]=[.5,1,6].map(ratio=>heave(id,ratio)),at=`${id}: ${[ripple,own,swell].map(x=>x.toFixed(2))}`;
    assert.ok(ripple<.25&&own<.75&&Math.abs(swell-1)<.1,at);
  }
});
