'use strict';
const test=require('node:test'),assert=require('node:assert');

// A square island 400 m across that rises from the water, on a map of its own.
test('the shore is sampled with the way inland, and mapped shores win over guesses',()=>{
  const inside=(x,y)=>Math.min(200-Math.abs(x),200-Math.abs(y));
  globalThis.ArchipelagoData={harbours:[],horizontalScale:1,fromMetric:(x,y)=>({x,y})};
  globalThis.SailingWorld={
    ISLANDS:[{points:[{x:-200,y:-200},{x:200,y:-200},{x:200,y:200},{x:-200,y:200}]}],
    heightAt:(x,y)=>inside(x,y)>0?Math.min(2,inside(x,y)*.1):-3
  };
  globalThis.TackCoast={faaborg:{sand:[[-150,-205,300,0]]}};
  require('../assets/coast.js')(globalThis);
  const samples=globalThis.SailingCoast.plan().runs.flat();
  assert.ok(samples.length>200,'the whole shore is sampled');
  for(const p of samples){
    assert.ok(['sand','shingle','stone','reed','grass','cliff'].includes(p.kind));
    if(Math.abs(p.x)<180||Math.abs(p.y)<180)assert.ok(inside(p.x+p.nx*5,p.y+p.ny*5)>0,'the normal points inland');
  }
  assert.strictEqual(globalThis.SailingCoast.typeAt(0,-200),'sand');
});

test('a boat that sails into a mole on the open shore is stopped by it',()=>{
  const {createSimulation}=require('../assets/simulation/node');
  const sim=createSimulation();
  // The same moles the picture draws, read through the game's own scope.
  const scope={ArchipelagoData:sim.map};
  require('../assets/sea-chart')(scope);require('../assets/coast-data')(scope);require('../assets/coast')(scope);
  const length=([a,b])=>Math.hypot(b.x-a.x,b.y-a.y);
  // The longest one that has water a boat can float in beside it.
  const sides=scope.SailingCoast.moles().filter(m=>length(m)>8).flatMap(([a,b])=>[1,-1].map(side=>{
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2,nx=side*(b.y-a.y)/length([a,b]),ny=-side*(b.x-a.x)/length([a,b]);
    return {x,y,nx,ny,size:length([a,b]),deep:[3,6,9,12].every(d=>sim.terrain.heightAt(x+nx*d,y+ny*d)<-.7)};
  })).filter(q=>q.deep);
  const {x,y,nx,ny}=sides.sort((p,q)=>q.size-p.size)[0];
  assert.strictEqual(sim.contact.solidAt(x,y,.3)?.what,'mole');
  const env={speed:0,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false,difficulty:'hard',boatId:'rib'};
  const control={difficulty:'hard',steer:0,trim:0,crewPose:1,motor:{throttle:0}};
  const theta=Math.atan2(-ny,-nx),s=sim.createBoat('rib',{x:x+nx*12,y:y+ny*12,theta,vx:-nx*6,vy:-ny*6},env);
  let met=false;
  for(let i=0;i<360;i++){sim.stepBoat(s,control,env,1/60);met||=!!(s.ground?.contact||s.ground?.dockId);}
  const side=(s.x-x)*nx+(s.y-y)*ny;
  assert.ok(met,'she felt the mole');
  assert.ok(side>3,`she stays on her own side, ${side.toFixed(1)} m from the middle`);
});
