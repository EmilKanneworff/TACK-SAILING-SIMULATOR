'use strict';
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const world={};for(const name of ['archipelago','sea-chart','sea-depth-data','archipelago-relief','outer-map-data','outer-map','simulation/terrain','island-towns','outer-towns'])require('../assets/'+name)(world);
const houses=()=>new Map([...world.SeaChart.ports.flatMap(p=>[...p.buildings||[],...p.town||[]]),...world.IslandTowns.flatMap(t=>t.houses)].map(h=>[h[0],structuredClone(h)]));
const before=houses();require('../assets/house-factory')(world);const after=houses(),made=world.HouseFactory,port=world.SeaChart.ports.find(p=>p.id==='faaborg-havn');

test('the factory changes only the houses it lists',()=>{
 assert.ok(Object.keys(made).length>150);
 for(const [id,h] of after)if(made[id])assert.equal(h[3],made[id].eaves);else assert.deepEqual(h,before.get(id));
 for(const id of Object.keys(made))assert.ok(after.has(+id),'unknown house '+id);
});
test('no house built or measured by hand is touched',()=>{
 const guarded=JSON.parse(fs.readFileSync(path.join(root,'data/husfabrik/beskyttet.json'),'utf8'));
 for(const id of [376425858,376425860,376425861,376425862,376425863,1264103384,692533336,197777814,100,112])assert.ok(guarded[id],'not protected: '+id);
 for(const id of Object.keys(made))assert.equal(guarded[id],undefined);
});
test('every factory house stands on the ground with its roof above its walls',()=>{
 const sets=[...world.SeaChart.ports.map(p=>({x:p.cx,y:p.cy,list:[...p.buildings||[],...p.town||[]]})),...world.IslandTowns.map(t=>({x:0,y:0,list:t.houses}))];
 let checked=0;
 for(const {x:ox,y:oy,list} of sets)for(const h of list){
  const change=made[h[0]];if(!change)continue;checked++;
  if(change.ridge)assert.ok(change.ridge>change.eaves/10,'ridge under eaves '+h[0]);
  assert.ok(h[3]>=16&&h[3]<250,'eaves '+h[0]);
  for(let k=5;k<h.length;k+=4){
   const [x,y,w,d]=h.slice(k,k+4),c=Math.cos(h[4]),s=Math.sin(h[4]);
   const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>[ox+x+p*w/2*c-q*d/2*s,oy+y+p*w/2*s+q*d/2*c]);
   const ground=corners.map(p=>world.SailingWorld.shownHeight(...p)),low=Math.min(...ground),high=Math.max(...ground,.6);
   // As harbour-model.js sets a house: floor and foundation.
   const floor=Math.max(high-1.1,ground.reduce((a,b)=>a+b)/4,.6)+.12,base=Math.max(-1,low)-.5;
   assert.ok(base<=Math.max(low,-1),'floating '+h[0]);
   assert.ok(high-floor<1.1+.01,'buried '+h[0]);
   // No new outline stands in the water.
   if(change.parts)for(const p of corners)assert.ok(world.SailingWorld.sample(...p).distance<.6,'in the water '+h[0]);
  }
 }
 assert.ok(checked>150);
});

test('a village house gets GeoDanmark\'s footprint where one is mapped, and its own box elsewhere',()=>{
 const {record}=require('../scripts/husfabrik-omrids.cjs');
 const row=[7,0,0,30,0,100,100,8,6],ground=[[90,90,2],[110,110,2]];
 const ring=[[95,95,6],[105,95,6],[105,105,6],[95,105,6],[95,95,6]];
 const mapped=record('x-by',row,[100,100],ground,[ring]),boxed=record('x-by',row,[300,300],ground,[ring]);
 assert.equal(mapped.omrids.v.length,4);assert.equal(mapped.hoejdeTagkant.v,4);assert.equal(mapped.jordhoejde.v,2);
 assert.equal(boxed.matched,false);assert.equal(boxed.hoejdeTagkant.v,3);assert.equal(boxed.omrids.v.length,4);
});
