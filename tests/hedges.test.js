'use strict';
const test=require('node:test'),assert=require('node:assert');
for(const file of ['archipelago','land-cover-data','land-cover']){const made=require('../assets/'+file+'.js');if(typeof made==='function')made(globalThis);}
require('../assets/landscape.js');

test('no hedge on the map gives a corner that is not a number',()=>{
 const {prototype}=globalThis.SailingLandscape,dry={groundAt:()=>3,inHarbour:()=>false};
 for(const line of globalThis.SailingLandCover.areas().hedges){
  const at=[];prototype.hedge.call(dry,line,at,[],[],[]);
  assert.ok(at.every(Number.isFinite),'hedge near '+line[0]);
 }
});
