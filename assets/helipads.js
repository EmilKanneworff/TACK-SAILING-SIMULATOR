/* Informal helicopter landing places: an "H" painted on the grass of a field by
 * a village. One for every inhabited island, two where its villages lie far
 * apart. Nothing is placed by hand: the nearest flat, open spot to the village
 * is found from the same data the world is drawn from, so a new island gets its
 * own (docs/UDVIDELSE.md). World x=east, y=north, z=up.
 *
 * TackHelipads.list() → [{id, island, x, y, z, ground, radius, heading}]
 *   z       height of the drawn land at the middle
 *   ground  SailingWorld.heightAt there, the height the physics uses. Away from
 *           the harbours the land is drawn lower than that on hills.
 *   radius  metres kept free of houses, trees, hedges and roads
 *   heading the way the top of the H points: radians, 0 north, clockwise */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const RADIUS=15,HOUSE_MARGIN=6,APART=700,MOST=2,NEAR=450,REACH=900,STEP=6,SHORE=34,SLOPE=4,HILLY=5,BOX=32;
const hash=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v);};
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
  for(const road of town.roads||[])flat(road,2,road[0]/2);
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
let pads,padsOf;
function list(){
 const W=g.SailingWorld;
 if(!pads||padsOf!==W){
  // Another map than the South Funen one has no landing places yet.
  if(!W||g.TackRegion?.world)return [];
  const clear=obstacles();
  padsOf=W;pads=anchors().map(a=>find(a,clear)).filter(Boolean);
 }
 return pads.map(p=>({...p}));
}
// The paint and the things round it, as triangles about the middle of one place:
// [along right, along the top of the H, height over the ground, colour, shade].
function sketch(seed){
 const paint=[],sock=[];
 // A patch of ground, cut small enough to follow the land. Worn: some bits are
 // thin and greenish, a few are gone.
 const patch=(a,b,c,d,n,m)=>{
  const at=(u,v)=>[0,1].map(k=>(a[k]*(1-u)+b[k]*u)*(1-v)+(d[k]*(1-u)+c[k]*u)*v);
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
   const wear=hash(seed+i*7.3+a[0],j*3.1+a[1]);if(wear<.04)continue;
   const colour=wear<.2?'#c4c7ab':wear<.45?'#dedecf':'#eceade';
   const q=[at(i/n,j/m),at((i+1)/n,j/m),at((i+1)/n,(j+1)/m),at(i/n,(j+1)/m)];
   for(const k of [0,1,2,0,2,3])paint.push([q[k][0],q[k][1],.09,colour,.93+.07*hash(i,j+seed)]);
  }
 };
 const bar=(x0,y0,x1,y1)=>patch([x0,y0],[x1,y0],[x1,y1],[x0,y1],Math.ceil((x1-x0)/.8),Math.ceil((y1-y0)/.8));
 bar(-2.8,-3.6,-1.6,3.6);bar(1.6,-3.6,2.8,3.6);bar(-1.6,-.6,1.6,.6);
 const ring=(k,r,n)=>[r*Math.cos(k*2*Math.PI/n),r*Math.sin(k*2*Math.PI/n)];
 for(let k=0;k<56;k++)patch(ring(k,7.3,56),ring(k,7.9,56),ring(k+1,7.9,56),ring(k+1,7.3,56),1,1);
 // A thing that stands up: its foot follows the ground where it stands.
 const solid=(list,x,y,corners,faces,colour)=>{for(const f of faces)for(const k of f){const [u,v,h]=corners[k];list.push([x+u,y+v,h,colour,1,x,y]);}};
 // Painted stones round the ring.
 for(let k=0;k<8;k++){
  const [x,y]=ring(k+.5,9.6,8),s=.32+.12*hash(seed,k);
  solid(paint,x,y,[[-s,0,0],[0,-s,0],[s,0,0],[0,s,0],[0,0,s*1.1]],[[0,1,4],[1,2,4],[2,3,4],[3,0,4]],'#dedbd0');
 }
 // A small wind sock on a pole, just outside.
 const [x,y]=[-10.5,9];
 solid(sock,x,y,[[-.07,-.04,0],[.07,-.04,0],[0,.08,0],[-.07,-.04,3.4],[.07,-.04,3.4],[0,.08,3.4]],[[0,1,4],[0,4,3],[1,2,5],[1,5,4],[2,0,3],[2,3,5]],'#8d8f8c');
 for(let s=0;s<4;s++){
  const corners=[];for(const k of [0,1]){const r=.34-.06*(s+k),u=(s+k)*.45,drop=3.35-.09*(s+k)**2;for(let j=0;j<5;j++){const a=j*2*Math.PI/5;corners.push([u,r*Math.cos(a),drop+r*Math.sin(a)]);}}
  solid(sock,x,y,corners,[0,1,2,3,4].flatMap(j=>[[j,(j+1)%5,5+(j+1)%5],[j,5+(j+1)%5,5+j]]),s%2?'#ece9df':'#e0631f');
 }
 return {paint,sock};
}
function build(scene){
 const T=scene.T,here=list();
 if(!here.length)return;
 const plans=here.map((pad,i)=>{
  const sin=Math.sin(pad.heading),cos=Math.cos(pad.heading),turn=(u,v)=>[pad.x+u*cos+v*sin,pad.y-u*sin+v*cos];
  const {paint,sock}=sketch(i*31+1);
  return {pad,most:paint.length,points:[...paint,...sock].map(([u,v,h,colour,shade,fu,fv])=>({at:turn(u,v),foot:fu===undefined?turn(u,v):turn(fu,fv),h,colour,shade}))};
 });
 const ground=g.SailingCoast.drawn(scene.coastTerrain,plans.flatMap(p=>p.points.map(q=>q.foot)),Infinity);
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6});
 material.onBeforeCompile=shader=>{
  scene.simpleLandMaterial.onBeforeCompile(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
 };
 const colour=new T.Color();
 scene.helipads=plans.map(({pad,most,points})=>{
  const at=[],tint=[];
  for(const {at:[x,y],foot,h,colour:hex,shade} of points){
   at.push(x,(ground(...foot)??pad.z)+h,-y);
   colour.set(hex);tint.push(colour.r*shade,colour.g*shade,colour.b*shade);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(at,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geometry.computeVertexNormals();
  // The paint and the stones are lit from the sky.
  for(let i=0;i<most;i++)geometry.attributes.normal.setXYZ(i,0,1,0);
  const mesh=scene.mesh(geometry,material,scene.coastDecorations);
  mesh.name='Landingsplads '+pad.island;mesh.receiveShadow=true;
  mesh.userData.painted=most;scene.coastDetail(mesh,2);
  return mesh;
 });
 quality(scene);
}
// Low leaves out the wind sock: it is the last part of each mesh.
function quality(scene){
 for(const mesh of scene.helipads||[])mesh.geometry.setDrawRange(0,scene.quality==='low'?mesh.userData.painted:Infinity);
}
g.TackHelipads={list,build,level:quality};
});
