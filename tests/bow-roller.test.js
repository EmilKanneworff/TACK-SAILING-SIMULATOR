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
test('the drops whiten the sea where they come down, not on the way there',()=>{
 const p={vh:2.5,out:2,strength:1},thrown=Array(41).fill(null),gap=.1,pace=4,air=2*p.vh/9.81;thrown[40]=p;
 const row=roll(thrown,gap,pace);
 for(let i=0;i<=40;i++){
  const t=(40-i)*gap/pace;
  assert.ok(Math.abs(row[i].reach-p.out*air)<1e-9,'they land at the end of their flight');
  if(t<.6*air)assert.equal(row[i].down,0,`still in the air after ${t.toFixed(2)} s`);
  if(t>1.2*air)assert.equal(row[i].down,1,`down after ${t.toFixed(2)} s`);
 }
});
test('ahead of the bow wave the side is clean, and behind it the white boils away',()=>{
 const row=roll(thrownAt(20,{vh:2.4,out:2,strength:.9}),.35,5);
 for(let i=21;i<29;i++)assert.deepEqual(row[i],{rise:0,away:0,white:0,reach:0,down:0});
 for(let i=1;i<20;i++)assert.ok(row[i-1].white<=row[i].white+1e-9);
 assert.ok(row[0].white<.35&&row[14].white>.6);
});
test('a boat that only parts the water has no roll',()=>{
 for(const p of roll(Array(29).fill({vh:.4,out:.5,strength:0}),.15,1.5))assert.deepEqual(p,{rise:0,away:0,white:0,reach:0,down:0});
});
test('the bow wave stands as high as a fine bow at that speed raises it, and only where the hull meets the sea',()=>{
 require('../assets/spray-sheet.js');const {launch}=globalThis.SailingSpraySheet;
 // An upright wedge with half its angle a, run at V: 2.2/(1+F) V² tan a/(g cos a) (Noblesse et al. 2008).
 const a=14*Math.PI/180,draft=.37,normal={x:Math.sin(a),y:0,z:Math.cos(a)};
 for(const V of [2.5,4,7.5]){
  const height=2.2/(1+V/Math.sqrt(9.81*draft))*V*V*Math.tan(a)/Math.cos(a)/9.81,at=entry=>launch(normal,{x:V,y:0,z:0},0,2.4,entry,draft);
  const rise=at(1).vh-.2*V*Math.sin(a);
  assert.ok(Math.abs(rise*rise/(2*9.81)/height-1)<.07,`${V} m/s: ${(rise*rise/19.62).toFixed(2)} m against ${height.toFixed(2)} m`);
  assert.ok(at(0).vh<=at(.5).vh&&at(.5).vh<at(1).vh,'further aft the planking only parts the water');
  assert.equal(at(0).strength,at(1).strength,'and it is no whiter for being higher');
 }
});
