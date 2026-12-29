'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const sim=require('../assets/simulation/node.js').createSimulation(),P=sim.physics;
const FloatLine=require('../assets/float-line.js');

const calm=boatId=>({...P.DEFAULT_ENV,boatId,speed:0,gusts:0,waves:0,waveHeight:0,chop:0,shelter:false});
const rest=boatId=>P.createState({boatId,x:0,y:-13000,vx:0,vy:0,heel:0,pitch:0},calm(boatId));
const boats=['laser','optimist','dinghy','yacht','skiff','29er','windsurfer','rib','gummi','jetski','minijet','speedboat','mahogni','ferry','longship'];

test('at rest no hull is drawn above her painted waterline',()=>{
  for(const id of boats){
    const s=rest(id),drawn=FloatLine.shown(P,s);
    assert.ok(drawn.heave<=.001,id+' drawn '+drawn.heave.toFixed(3));
    // Only the picture moves, and never up.
    assert.ok(drawn.heave>=Math.min(0,s.heave)-1e-9,id);
    assert.equal(drawn.x,s.x);
  }
  assert.ok(FloatLine.rest(P,'rib')>.12,'the RIB stood well clear of the sea');
});

test('lowered, no deck edge comes near the water at rest',()=>{
  for(const id of boats){
    const s=FloatLine.shown(P,rest(id)),model=P.configFor(s),x0=model.hullSections[0][0],x1=model.hullSections.at(-1)[0];
    for(let i=1;i<9;i++)for(const side of [-1,1]){
      const x=x0+(x1-x0)*i/9,z=side*model.beam*.3;
      const deck=P.bodyPoint(s,{x,y:model.deckY,z});
      assert.ok(deck.z>.04,id+' deck at '+x.toFixed(1)+': '+deck.z.toFixed(3));
    }
  }
});

test('heeled hard or on her trailer she is drawn where she is',()=>{
  const s=rest('dinghy');
  const heeled={...s,heel:.5};
  assert.equal(FloatLine.shown(P,heeled),heeled);
  const carried={...s,tow:{off:false}};
  assert.equal(FloatLine.shown(P,carried),carried);
});
