'use strict';
// The picture of a light hull's own wave is lowered close behind her stern,
// under way only, and nowhere else. Since 30 Dec the rule is the hull's
// volume, the same for every craft: heavy hulls (from some 15 m3) stand a
// broad heap and keep it.
const test=require('node:test'),assert=require('node:assert/strict');
require('../assets/simulation/node.js').createSimulation();
global.SailPhysics??=require('../assets/simulation/node.js').createSimulation().physics;
require('../assets/hull-water.js');
const {of,share}=globalThis.SailingHullWater.stern;
const boat=(boatId,speed)=>({main:{boatId,x:0,y:0,theta:0,vx:speed,vy:0}});

test('only a light hull under way has it',()=>{
  assert.equal(of(boat('gummi',0)),null);
  assert.equal(of(boat('ferry',4)),null);
  assert.equal(of(boat('faaborg3',4)),null);
  for(const id of ['gummi','rib','laser','yacht'])assert.ok(of(boat(id,4)),id);
});
test('it lies behind the stern and ends',()=>{
  const a=of(boat('gummi',4)),L=a.length;
  assert.ok(share(a,-.8*L,0)>.5);
  assert.equal(share(a,.8*L,0),0);
  assert.equal(share(a,-3.5*L,0),0);
  assert.equal(share(a,-.8*L,3*a.beam),0);
});
