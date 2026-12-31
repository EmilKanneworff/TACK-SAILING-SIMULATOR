'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../assets/exhaust-spray');
const { engines, gearboxes }=require('./boats.cjs');
const sim=require('../assets/simulation/node').createSimulation();
const E=globalThis.TackExhaust;

test('one rule gives every engine a thin grey haze from its own figures',()=>{
  const B=sim.profiles,G=globalThis.SailingGear=sim.gear,seen={};
  assert.ok(G.ENGINE);
  for(const c of Object.keys(B.CONFIGS).map(id=>B.get(id))){
    const kw=E.power(c);seen[c.id]=Math.round(kw);
    if(!c.ignition&&!G.ENGINE[c.id]){assert.equal(kw,0,c.id+' has no engine');assert.equal(E.haze(kw,1).rate,0);continue;}
    // No engine gives more than a kilowatt for each kilo of boat: a jetski has .6.
    assert.ok(kw>5&&kw<c.hullMass,c.id+' '+kw+' kW, '+c.hullMass+' kg');
    for(const gas of [0,.5,1])for(const strain of [0,1]){
      const h=E.haze(kw,gas,strain);
      assert.ok(h.alpha<.7&&h.shade>=.25&&h.shade<=.55&&h.grow>=5*h.size&&h.life<6,c.id);
    }
  }
  console.log(JSON.stringify(seen));
  assert.ok(E.haze(400,1).size>E.haze(20,1).size&&E.haze(400,1).rate>E.haze(400,0).rate);
});

test('petrol exhaust is paler and thinner than a diesel of the same power',()=>{
  const petrol=E.haze(100,1,0,true),diesel=E.haze(100,1);
  assert.ok(petrol.alpha<diesel.alpha/2&&petrol.shade>diesel.shade);
});

// The rule fed by the real engines, in wind and waves.
function drive(id,levers){
  const dt=sim.fixedDt,sea={speed:8,direction:1,gusts:0,waveHeight:.5,chop:.5,shelter:false,difficulty:'easy'};
  const s=sim.createBoat(id,{x:0,y:-13000,theta:0,vx:0,vy:0},sea),scene={},seen=[];
  let time=0;
  for(const [seconds,lever] of levers)for(let i=0;i<Math.round(seconds/dt);i++){
    sim.stepBoat(s,{steer:0,trim:0,crewPose:2,helmHold:true,difficulty:'easy',motor:{throttle:lever},gear:{engine:lever}},sea,dt);
    time+=dt;seen.push({at:time,thick:E.thick(scene,{...s,time})});
  }
  return (from,to)=>seen.filter(q=>q.at>=from&&q.at<to).map(q=>q.thick);
}

test('smoke is thick as gas is given and as a gear goes in or out, and thin at even revs',()=>{
  for(const id of engines){
    const t=drive(id,[[10,0],[30,1],[8,0]]),mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
    assert.ok(Math.max(...t(10,14))>.9,id+' gas '+Math.max(...t(10,14)));
    assert.ok(mean(t(30,40))<.35,id+' even revs '+mean(t(30,40)));
    assert.ok(mean(t(5,10))<.35,id+' idle '+mean(t(5,10)));
  }
  for(const id of gearboxes){
    // Just into gear and out again, hardly any gas.
    const t=drive(id,[[10,0],[8,.1],[4,0]]);
    assert.ok(Math.max(...t(10,18))>.9,id+' into gear '+Math.max(...t(10,18)));
    assert.ok(Math.max(...t(18,22))>.9,id+' out of gear '+Math.max(...t(18,22)));
  }
});

test('thick smoke is more, denser and darker than thin, petrol too',()=>{
  for(const petrol of [false,true]){
    const thin=E.haze(100,1,0,petrol),full=E.haze(100,1,0,petrol,1);
    assert.ok(full.rate>thin.rate&&full.alpha>thin.alpha&&full.shade<thin.shade);
  }
});
