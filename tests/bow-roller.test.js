'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {roll}=require('../assets/bow-roller.js');
// Water thrown at one station of a hull, seen from the stations behind it.
const thrownAt=(at,p,n=29)=>Array.from({length:n},(_,i)=>i===at?p:null);
const highest=row=>row.reduce((best,p,i)=>p.rise>row[best].rise?i:best,0);
test('the crest stands where the thrown water is highest, further aft the faster the boat runs',()=>{
 const gap=.35,p={vh:3,out:3,strength:1};
 for(const pace of [3,5,7]){
  const row=roll(thrownAt(24,p),gap,pace),top=highest(row),t=(24-top)*gap/pace;
  // Highest after vh/g seconds, at vh²/2g and never above it.
  assert.ok(Math.abs(t-p.vh/9.81)<gap/pace,`${pace} m/s: ${t.toFixed(2)} s`);
  assert.ok(row[top].rise<=p.vh**2/(2*9.81)+1e-9&&row[top].rise>.9*p.vh**2/(2*9.81));
  assert.ok(Math.abs(row[top].away-p.out*t)<1e-9,'it has flown out from the side');
 }
});
test('ahead of the bow wave the side is clean, and behind it the white boils away',()=>{
 const row=roll(thrownAt(20,{vh:2.4,out:2,strength:.9}),.35,5);
 for(let i=21;i<29;i++)assert.deepEqual(row[i],{rise:0,away:0,white:0});
 for(let i=1;i<20;i++)assert.ok(row[i-1].white<=row[i].white+1e-9);
 assert.ok(row[0].white<.35&&row[14].white>.6);
});
test('a boat that only parts the water has no roll',()=>{
 for(const p of roll(Array(29).fill({vh:.4,out:.5,strength:0}),.15,1.5))assert.deepEqual(p,{rise:0,away:0,white:0});
});
