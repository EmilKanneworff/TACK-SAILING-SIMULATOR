const {test}=require('node:test');
const assert=require('node:assert');
const {createSimulation}=require('../assets/simulation/node');

const sim=createSimulation(),env={direction:0,speed:0,gusts:0,waveHeight:0,chop:0,shelter:false,difficulty:'hard',windReferenceHeight:10,windSeed:1};
const make=(boatId,x,y,vx)=>{const calm={...env,boatId};return {s:sim.createBoat(boatId,{x,y:-13000+y,theta:0,vx,vy:0},calm),env:calm,vx};};
// The first boat is left to lie; the others are driven past at a held speed.
function run(boats,wakes,seconds=20){
  const trace=[],world={time:0,boatId:'laser',seaState:0};
  sim.physics.advanceWaveProfile(world,env);
  for(let step=0;step<seconds/sim.fixedDt;step++){
    world.time+=sim.fixedDt;
    wakes?.record(boats.map(b=>b.s),world.time);
    for(const b of boats){
      if(b.vx)Object.assign(b.s,{vx:b.vx,vy:0,theta:0,omega:0});
      const control={difficulty:'hard',steer:0,trim:0,motor:{throttle:b.vx?.7:0}};
      sim.stepFleetBoat(b.s,control,{...b.env,wakes},sim.fixedDt,world,step*sim.fixedDt*1000);
    }
    const s=boats[0].s;trace.push([s.x,s.y,s.heave??0,s.phi??0,s.pitch??0]);
  }
  return trace;
}
const scene=(slow,others)=>[make(slow,0,0,0),...others.map(([id,x,y,v])=>make(id,x,y,v))];
const differ=(a,b,n)=>Math.max(...a.map((row,i)=>Math.abs(row[n]-b[i][n])));
const finite=boats=>boats.every(({s})=>Object.values(s).every(v=>typeof v!=='number'||Number.isFinite(v)));

test('a fast boat passing moves a slow one, and not without bound',()=>{
  const still=run(scene('laser',[['rib',-60,10,9]]),null);
  const rocked=run(scene('laser',[['rib',-60,10,9]]),sim.wakes());
  assert.ok(differ(still,rocked,2)>.02||differ(still,rocked,3)>.02,'she does not feel the wake');
  assert.ok(differ(still,rocked,2)<.6,'thrown about');
  assert.ok(differ(still,rocked,3)<.6,'rolled over');
});

test('a boat alone is not touched by her own wave',()=>{
  for(const id of ['rib','laser','faaborg3']){
    const alone=()=>[make(id,0,0,0)];
    assert.deepStrictEqual(run(alone(),sim.wakes(),5),run(alone(),null,5),id);
  }
});

test('nine boats close together stay finite',()=>{
  const ids=['rib','laser','speedboat','optimist','ferry','jetski','wakeboard','faaborg3'];
  const boats=scene('laser',ids.map((id,i)=>[id,-30-7*i,(i%2?1:-1)*(5+i),6+i%4*3]));
  run(boats,sim.wakes(),15);
  assert.ok(finite(boats));
});
