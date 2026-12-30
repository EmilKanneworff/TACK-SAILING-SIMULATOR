'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../assets/exhaust-spray');
const sim=require('../assets/simulation/node').createSimulation();
const E=globalThis.TackExhaust;

test('one rule gives every engine a thin grey haze from its own figures',()=>{
  const B=sim.profiles,G=globalThis.SailingGear=sim.gear,seen={};
  assert.ok(G.ENGINE);
  for(const c of Object.keys(B.CONFIGS).map(id=>B.get(id))){
    const kw=E.power(c);seen[c.id]=Math.round(kw);
    if(!c.ignition&&!G.ENGINE[c.id]){assert.equal(kw,0,c.id+' has no engine');assert.equal(E.haze(kw,1).rate,0);continue;}
    assert.ok(kw>5&&kw<1000,c.id+' '+kw);
    for(const gas of [0,.5,1])for(const strain of [0,1]){
      const h=E.haze(kw,gas,strain);
      assert.ok(h.alpha<.6&&h.shade>=.3&&h.shade<=.55&&h.grow>=5*h.size&&h.life<6,c.id);
    }
  }
  console.log(JSON.stringify(seen));
  assert.ok(E.haze(400,1).size>E.haze(20,1).size&&E.haze(400,1).rate>E.haze(400,0).rate);
});

test('petrol exhaust is paler and thinner than a diesel of the same power',()=>{
  const petrol=E.haze(100,1,0,true),diesel=E.haze(100,1);
  assert.ok(petrol.alpha<diesel.alpha/2&&petrol.shade>diesel.shade);
});

test('one knob makes every engine\'s smoke thicker and darker',()=>{
  assert.equal(E.SMOKE.thick,0);
  const thin=[E.haze(300,1),E.haze(100,1,0,true)];
  E.SMOKE.thick=1;
  const thick=[E.haze(300,1),E.haze(100,1,0,true)];
  E.SMOKE.thick=0;
  thick.forEach((h,i)=>assert.ok(h.rate>thin[i].rate&&h.alpha>thin[i].alpha&&h.shade<thin[i].shade));
});
