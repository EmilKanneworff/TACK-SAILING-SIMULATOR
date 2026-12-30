'use strict';
// The water laid round the small inflatable, and the bow it is drawn with.
const test=require('node:test'),assert=require('node:assert/strict');
const sim=require('../assets/simulation/node.js').createSimulation();
global.SailPhysics??=sim.physics;
require('../assets/hull-water.js');require('../assets/craft-kit.js');require('../assets/gummi-model.js');
const {skiffWaves}=globalThis.SailingHullWater,{bowUp}=globalThis.TackGummi;
const model={length:3.8,beam:1.7};

test('a still boat lays no water round her',()=>{
  assert.equal(skiffWaves(model,1,0).length,0);
});
test('under way the water rises at the stem and boils behind the motor',()=>{
  const waves=skiffWaves(model,1,4);
  assert.ok(waves.some(w=>w.x>0&&w.z===0&&w.amplitude>.05));
  assert.ok(waves.some(w=>w.x<-model.length/2));
  assert.ok(waves.every(w=>Math.abs(w.amplitude)<.2));
});
test('the drawn bow is lifted only at half speed',()=>{
  assert.equal(bowUp(1,0),0);
  assert.ok(bowUp(5,.06)>.05);
  for(const speed of [7.8,10,11.7])assert.equal(bowUp(speed,.05),0);
  assert.equal(bowUp(5,.22),0);
});
