'use strict';
const test=require('node:test'),assert=require('node:assert');
for(const file of ['regions','archipelago','sea-chart','sea-depth-data','region-apply','island-towns','archipelago-relief','outer-map-data','outer-map','outer-towns','road-data','roads','coast-data','coast','land-cover-data','land-cover','landscape','outer-view','helipad-data','helipads','simulation/terrain']){
 const made=require('../assets/'+file+'.js');if(typeof made==='function')made(globalThis);
}
const {SailingWorld:W,TackHelipads:H,SailingLandCover:L,TackOuterView:O}=globalThis;
const pads=H.list();
const segment=(x,y,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-ax-t*dx,y-ay-t*dy);};
const DISC=[];for(let r=0;r<=15;r+=3)for(let k=0;k<(r?24:1);k++)DISC.push([r*Math.cos(k*Math.PI/12),r*Math.sin(k*Math.PI/12)]);

// The places are baked: land that has changed since calls for a new bake.
test('the baked file is what the script gives: node scripts/bake-helipads.cjs',()=>{
 const {source,OUT}=require('../scripts/bake-helipads.cjs');
 assert.strictEqual(require('node:fs').readFileSync(OUT,'utf8'),source());
});

test('every inhabited island has a landing place, the big one two',()=>{
 assert.deepStrictEqual(pads.map(p=>p.id).sort(),['aeroe','avernako','avernako-2','bjorno','drejoe','hjortoe','lyo','skaroe']);
 for(const p of pads){
  for(const key of ['x','y','z','ground','radius','heading'])assert.ok(Number.isFinite(p[key]),p.id+' '+key);
  assert.ok(p.radius>=15&&p.heading>=0&&p.heading<2*Math.PI,p.id);
 }
 assert.deepStrictEqual(H.list(),pads);
});

test('a landing place is flat dry land',()=>{
 for(const p of pads)for(const [u,v] of DISC){
  const x=p.x+u,y=p.y+v,s=W.sample(x,y);
  assert.ok(s.distance<0&&s.height>.8,p.id+' wet');
  // The slope over four metres of the land that is drawn: the one a player sees.
  for(const [dx,dy] of [[4,0],[0,4]]){
   if(Math.hypot(u+dx,v+dy)>15)continue;
   const slope=Math.atan(Math.abs(W.shownHeight(x+dx,y+dy)-W.shownHeight(x,y))/4)*180/Math.PI;
   assert.ok(slope<(p.id==='bjorno'?5.5:4.5),p.id+' slope '+slope.toFixed(1));
  }
 }
});

test('no house, tree, hedge or road within its radius',()=>{
 for(const p of pads){
  const {x,y,radius,id}=p;
  for(const town of globalThis.IslandTowns){
   for(const h of town.houses)for(let k=5;k+3<h.length;k+=4)assert.ok(Math.hypot(h[k]-x,h[k+1]-y)-Math.hypot(h[k+2],h[k+3])/2>radius,id+' house '+h[0]);
   for(const [tx,ty] of town.trees||[])assert.ok(Math.hypot(tx-x,ty-y)>radius,id+' town tree');
   const laid=globalThis.TackRoads.of(town);
   for(const ring of laid.paved)for(let k=0;k<ring.length;k+=2)assert.ok(Math.hypot(ring[k]-x,ring[k+1]-y)>radius,id+' parking in '+town.id);
   for(const [list,from] of [[laid.roads,3],[town.hedges,0]])for(const q of list||[])for(let k=from+2;k+1<q.length;k+=2)
    assert.ok(segment(x,y,q[k-2],q[k-1],q[k],q[k+1])>radius,id+' road or hedge in '+town.id);
  }
  for(const road of W.ROADS)for(let k=1;k<road.points.length;k++){const a=road.points[k-1],b=road.points[k];assert.ok(segment(x,y,a.x,a.y,b.x,b.y)>radius,id+' road');}
  for(const line of L.areas().hedges)for(let k=1;k<line.length;k++)assert.ok(segment(x,y,...line[k-1],...line[k])>radius,id+' hedge');
  for(const t of [...globalThis.SailingCoast.objects().trees,...O.trees(),...[...L.areas().singles,...L.areas().groves].map(([x,y])=>({x,y}))])
   assert.ok(Math.hypot(t.x-x,t.y-y)>radius,id+' tree');
  for(const [u,v] of DISC){
   const kind=O.outside(x+u,y+v)?O.kindAt(x+u,y+v):L.kindAt(x+u,y+v);
   assert.ok(['open','field','meadow','lawn'].includes(kind),id+' stands in '+kind);
  }
 }
});
