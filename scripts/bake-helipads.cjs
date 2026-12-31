#!/usr/bin/env node
/* Finds the helicopter landing places once and writes assets/helipad-data.js,
 * which the game only reads. The nearest flat, open spot to a village is looked
 * for in the same data the world is drawn from; nothing is placed by hand. Run
 * it again when land, houses, roads or trees change:
 *   node scripts/bake-helipads.cjs
 * tests/helipads.test.js fails while the file and this script disagree. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const OUT=path.join(__dirname,'../assets/helipad-data.js');
// The world as the page loads it, in the same order.
const WORLD=['regions','archipelago','sea-chart','sea-depth-data','region-apply','island-towns','archipelago-relief','outer-map-data','outer-map','outer-towns','road-data','roads','simulation/terrain','coast-data','coast','land-cover-data','land-cover','outer-view','landscape'];
const g=globalThis;
for(const file of WORLD){const made=require('../assets/'+file+'.js');if(typeof made==='function')made(g);}
const RADIUS=15,HOUSE_MARGIN=6,APART=700,MOST=2,NEAR=450,REACH=900,STEP=6,SHORE=34,SLOPE=4,HILLY=5,BOX=32;
function inside(points,x,y){
 let hit=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if(a.y>y!==b.y>y&&x<a.x+(y-a.y)/(b.y-a.y)*(b.x-a.x))hit=!hit;}
 return hit;
}
// Everything one could hit, as stretches with a half width; a round thing is a
// stretch of no length. Filed in squares.
function obstacles(){
 const squares=new Map(),W=g.SailingWorld;
 const stretch=(ax,ay,bx,by,half)=>{
  const item=[ax,ay,bx-ax,by-ay,half],far=half+RADIUS;
  for(let i=Math.floor((Math.min(ax,bx)-far)/BOX);i<=Math.floor((Math.max(ax,bx)+far)/BOX);i++)
   for(let j=Math.floor((Math.min(ay,by)-far)/BOX);j<=Math.floor((Math.max(ay,by)+far)/BOX);j++){
    const key=i+':'+j,list=squares.get(key);if(list)list.push(item);else squares.set(key,[item]);
   }
 };
 const round=(x,y,r)=>stretch(x,y,x,y,r);
 const flat=(p,from,half)=>{for(let k=from+2;k+1<p.length;k+=2)stretch(p[k-2],p[k-1],p[k],p[k+1],half);};
 const line=(p,half)=>{for(let k=1;k<p.length;k++){const a=p[k-1],b=p[k];stretch(a.x??a[0],a.y??a[1],b.x??b[0],b.y??b[1],half);}};
 for(const town of g.IslandTowns||[]){
  for(const h of town.houses)for(let k=5;k+3<h.length;k+=4)round(h[k],h[k+1],Math.hypot(h[k+2],h[k+3])/2+HOUSE_MARGIN);
  // The roads as they are drawn, with room for a pavement, and the parking places.
  const laid=g.TackRoads.of(town);
  for(const road of laid.roads)flat(road,3,road[0]/2+(road[2]?2:0));
  for(const ring of laid.paved){
   const xs=ring.filter((_,k)=>!(k%2)),ys=ring.filter((_,k)=>k%2),mx=(Math.min(...xs)+Math.max(...xs))/2,my=(Math.min(...ys)+Math.max(...ys))/2;
   round(mx,my,Math.max(...xs.map((x,k)=>Math.hypot(x-mx,ys[k]-my))));
  }
  for(const hedge of town.hedges||[])flat(hedge,0,1.5);
  for(const [x,y,size] of town.trees||[])round(x,y,size||3);
  for(const [x,y] of town.piers||[])round(x,y,4);
 }
 for(const road of W.ROADS||[])line(road.points,1.7);
 for(const port of g.SeaChart?.ports||[]){
  for(const road of port.roads||[])flat(road,1,road[0]/2);
  for(const [,,path] of port.docks||[])line(path,3);
  if(port.radius)round(port.cx,port.cy,port.radius);
 }
 for(const h of g.ArchipelagoData.harbours||[])round(h.x,h.y,h.radius*1.2);
 for(const mark of W.LANDMARKS||[])if(mark.kind!=='town'&&mark.kind!=='name')round(mark.x,mark.y,25);
 const coast=g.SailingCoast?.objects?.();
 for(const {x,y} of coast?.trees||[])round(x,y,4);
 for(const {x,y,r} of coast?.houses||[])round(x,y,r+HOUSE_MARGIN);
 // The painted land: its hedges, and every tree that could stand on it.
 const L=g.SailingLandCover,Scape=g.SailingLandscape;
 if(L&&Scape){
  for(const hedge of L.areas().hedges)line(hedge,2);
  const every=Object.assign(Object.create(Scape.prototype),{ground:new Float32Array(L.COLUMNS*L.ROWS).fill(10),groundAt:()=>10});
  for(const {x,y,size} of every.trees())round(x,y,size/2);
 }
 for(const {x,y,size} of g.TackOuterView?.trees()||[])round(x,y,size/2);
 return (x,y,within=RADIUS)=>(squares.get(Math.floor(x/BOX)+':'+Math.floor(y/BOX))||[]).every(([ax,ay,dx,dy,half])=>{
  const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(x-ax-t*dx,y-ay-t*dy)>within+half;
 });
}
// Only grass and field, out to the crowns of a wood next to them.
function open(x,y){
 const L=g.SailingLandCover,O=g.TackOuterView,far=O?.outside(x,y),good=far?['open','meadow']:['open','field','meadow','lawn'];
 const kind=far?O.kindAt:L?.kindAt;
 if(!kind)return true;
 for(const r of [0,3,6,9,12,RADIUS,RADIUS+4,RADIUS+8])for(let k=0;k<(r?24:1);k++)if(!good.includes(kind(x+r*Math.cos(k*Math.PI/12),y+r*Math.sin(k*Math.PI/12))))return false;
 return true;
}
// The steepest slope, as the tangent, of the drawn land and of the land as the
// physics has it. Null where some of it is wet.
function steepest(x,y){
 const W=g.SailingWorld,n=4,step=RADIUS/n,side=2*n+1,at=[],worst=[0,0];
 for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
  const h=W.heightAt(x+i*step,y+j*step);if(!(h>.8))return null;
  const p=[h,W.shownHeight(x+i*step,y+j*step,h)],k=at.length;at.push(p);
  for(const q of [i>-n&&at[k-1],j>-n&&at[k-side]])if(q)for(const v of [0,1])worst[v]=Math.max(worst[v],Math.abs(p[v]-q[v])/step);
  // Too steep even for the last resort.
  if(worst[1]>Math.tan(HILLY*Math.PI/180))return null;
 }
 return {ground:worst[0],seen:worst[1]};
}
// The villages of each island that is not the mainland.
function anchors(){
 const villages=[...(g.IslandTowns||[]).filter(t=>Number.isFinite(t.x)),...(g.SailingWorld.LANDMARKS||[]).filter(m=>m.kind==='town')];
 return g.SailingWorld.ISLANDS.flatMap(land=>{
  if(land.id==='fyn'||land.id==='faaborg-havnekvarter'||land.mainland)return [];
  const own=[];
  for(const v of villages)if(own.length<MOST&&inside(land.points,v.x,v.y)&&own.every(o=>Math.hypot(o.x-v.x,o.y-v.y)>APART))own.push(v);
  return own.map((v,i)=>({id:i?land.id+'-'+(i+1):land.id,land,x:v.x,y:v.y}));
 });
}
function find({id,land,x:cx,y:cy},clear){
 const W=g.SailingWorld,known=new Map();
 // All that can be said of a spot, asked once: the passes below go over it again.
 const spot=(x,y)=>{
  const key=x+':'+y;let found=known.get(key);
  if(found===undefined){
   found=null;
   if(inside(land.points,x,y)&&clear(x,y)&&open(x,y)){
    const sample=W.sample(x,y),slopes=sample.distance<=-SHORE&&steepest(x,y);
    if(slopes)found={height:sample.height,...slopes};
   }
   known.set(key,found);
  }
  return found;
 };
 // Some hilly places have no field nearby that is flat to the physics too. There
 // the land one sees decides, before looking further off. A small steep island
 // may have no field under four degrees at all; there five will do.
 for(const [from,to,seen,degrees] of [[STEP,NEAR,false,SLOPE],[STEP,NEAR,true,SLOPE],[NEAR,REACH,false,SLOPE],[NEAR,REACH,true,SLOPE],[STEP,REACH,true,HILLY]]){
  const most=Math.tan(degrees*Math.PI/180);
  for(let r=from;r<=to;r+=STEP)for(let k=0,n=Math.round(2*Math.PI*r/STEP);k<n;k++){
   const x=Math.round(cx+r*Math.cos(k*2*Math.PI/n)),y=Math.round(cy+r*Math.sin(k*2*Math.PI/n)),at=spot(x,y);
   if(!at||at.seen>most||!seen&&at.ground>most)continue;
   return {id,island:land.name,x,y,z:W.shownHeight(x,y,at.height),ground:at.height,radius:RADIUS,heading:(Math.atan2(cx-x,cy-y)+2*Math.PI)%(2*Math.PI)};
  }
 }
 return null;
}
// Rounded, so that every machine writes the same file.
const round=(v,n)=>Math.round(v*10**n)/10**n;
function all(){
 const clear=obstacles();
 return anchors().map(a=>find(a,clear)).filter(Boolean).map(p=>({...p,z:round(p.z,2),ground:round(p.ground,2),heading:round(p.heading,4)}));
}
function source(){
 return `/* Helicopter landing places. Made by scripts/bake-helipads.cjs; do not edit.
 * Read by assets/helipads.js, which explains the fields. */
(function(g){
g.TackHelipadData=[
${all().map(p=>' '+JSON.stringify(p)).join(',\n')}
];
})(globalThis);
`;
}
module.exports={source,OUT};
if(require.main===module){fs.writeFileSync(OUT,source());console.log('Skrev '+path.relative(process.cwd(),OUT));}
