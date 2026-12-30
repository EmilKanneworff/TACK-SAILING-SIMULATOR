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
  require('../assets/coast.js');
  const samples=globalThis.SailingCoast.plan().runs.flat();
  assert.ok(samples.length>200,'the whole shore is sampled');
  for(const p of samples){
    assert.ok(['sand','shingle','stone','reed','grass','cliff'].includes(p.kind));
    if(Math.abs(p.x)<180||Math.abs(p.y)<180)assert.ok(inside(p.x+p.nx*5,p.y+p.ny*5)>0,'the normal points inland');
  }
  assert.strictEqual(globalThis.SailingCoast.typeAt(0,-200),'sand');
});
