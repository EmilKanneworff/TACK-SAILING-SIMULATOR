'use strict';
// A lifted underside must not leave the rudder deeper in the water: at rest on
// still water every tip lies where it did before the hulls were raised.
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node.js');
// Height of the rudder tip over the water in metres, measured with the hulls
// floating high, before hullLift. A new boat with a rudder needs no line here
// unless her underside is lifted.
const TIP={laser:-0.568,dinghy:-1.177,yacht:-1.849,skiff:-0.917,'29er':-0.744,longship:-1.027,optimist:-0.364,'12metre':-2.41,folkboat:-1.068,hobie16:-0.772};

test('every rudder reaches as deep under the water as it did',()=>{
  const sim=createSimulation(),P=sim.physics;
  for(const c of sim.profiles.LIST){
    const blade=c.waterBlades?.rudder;
    if(c.hullLift)assert.ok(blade&&c.id in TIP,`${c.id} is lifted and has no measured rudder`);
    if(!blade||!(c.id in TIP))continue;
    const env={...P.DEFAULT_ENV,boatId:c.id,speed:0,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false,waterCurrentSpeed:0,autoBalance:false,ironsHelp:false,difficulty:'hard'};
    const s=sim.createBoat(c.id,{x:0,y:-9000},env);
    for(let i=0;i<20*60;i++)sim.stepBoat(s,{steer:0,crewPose:1},env,1/60);
    const tip=P.bodyPoint(s,{x:blade.x,y:blade.tip,z:0}).z;
    assert.ok(Math.abs(tip-TIP[c.id])<.01,`${c.id}: tip at ${tip.toFixed(3)} m, was ${TIP[c.id]} m`);
  }
});
