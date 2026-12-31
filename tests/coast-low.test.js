'use strict';
const test=require('node:test'),assert=require('node:assert');
const T=require('../assets/three-r160.min.js');

// A made-up island, 400 m across and steep at the water, with one stretch of
// every kind of shore. What the low graphics levels keep in memory must be what
// it was before the finer shore came: not one point more.
// The count of main's coast.js on this island (31 Dec 2026).
const PLAIN=33485;
test('the low levels build no more shore than the plain one, the finer levels add to it',()=>{
  const inside=(x,y)=>Math.min(200-Math.abs(x),200-Math.abs(y));
  globalThis.ArchipelagoData={harbours:[],horizontalScale:1,fromMetric:(x,y)=>({x,y})};
  globalThis.SailingWorld={
    ISLANDS:[{points:[{x:-200,y:-200},{x:200,y:-200},{x:200,y:200},{x:-200,y:200}]}],
    heightAt:(x,y)=>inside(x,y)>0?Math.min(9,inside(x,y)*.7):-3
  };
  // Each side of the square, as east and north steps.
  globalThis.TackCoast={faaborg:{sand:[[-200,-200,400,0]],cliff:[[200,-200,0,400]],reed:[[200,200,-400,0]],shingle:[[-200,200,0,-400]]}};
  require('../assets/coast.js')(globalThis);
  // The game builds while the level still reads high, and chooses afterwards.
  const scene={T,quality:'high',coastTerrain:[],coastDecorations:new T.Group(),coastDetail(){},simpleLandMaterial:{onBeforeCompile(){}}};
  const points=()=>{let n=0;scene.coastShore.full.traverse(m=>{n+=m.geometry?.attributes.position.count||0;});return n;};
  globalThis.SailingCoast.build(scene);
  scene.quality='low';globalThis.SailingCoast.level(scene);
  assert.strictEqual(points(),PLAIN);
  scene.quality='balanced';globalThis.SailingCoast.level(scene);
  const fine=points();
  assert.ok(fine>PLAIN*1.1,`the finer levels add to the shore, ${fine}`);
  // Built once only.
  scene.quality='low';globalThis.SailingCoast.level(scene);
  scene.quality='high';globalThis.SailingCoast.level(scene);
  assert.strictEqual(points(),fine);
});
