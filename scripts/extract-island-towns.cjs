'use strict';
// node scripts/extract-island-towns.cjs lyo.json avernako.json bjorno.json buildings.json svendborgvej.json
// Overpass JSON ("out body geom"): the buildings of each grown island and of
// Bjørnø, then those of the whole map, then Svendborgvej. Writes
// assets/island-towns.js, each house in full size. The island villages and the
// villages on the coast have their true layout round one point; along
// Svendborgvej each house stands where the quarter-scale map puts it.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),files=process.argv.slice(2);
const at=name=>path.join(root,'assets',name+'.js');
const scope={};for(const name of ['archipelago','sea-chart','archipelago-relief','simulation/terrain'])require(at(name))(scope);
// Houses the harbour charts already draw are not built twice.
const charted=new Set(scope.SeaChart.ports.flatMap(p=>[...p.buildings||[],...p.town||[]].map(b=>b[0])));
const map=scope.ArchipelagoData,world=scope.SailingWorld,{origin}=map;
const round=(n,d=1)=>+n.toFixed(d);
const metric=p=>[(p.lon-origin.lon)*63703.5624,(p.lat-origin.lat)*111325];
const {wings,segmentsOf}=require('./footprints.cjs')(metric);
const hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
const layers=files.map(f=>JSON.parse(fs.readFileSync(f,'utf8')).elements);
// The middle of each village in metres from the map origin, its reach, and
// its place in the game: `at`, where it lies on the island. `spread` draws the
// houses closer together where the island is too small for the true layout, and
// `room` is how near the water a corner may be.
const VILLAGES=[{id:'lyo-by',kind:'island',x:-5445,y:-5480,radius:300,at:[-1380,-1444]},{id:'avernako-by',kind:'island',x:1075,y:-6633,radius:300,at:[208,-1756]},{id:'bjorno-by',kind:'island',x:685,y:-3044,radius:300,at:[180,-830],room:3}];
// Beyond the island villages the fourth file holds the buildings of the whole
// map and the fifth Svendborgvej. A road is followed house by house where each
// one is mapped, so it keeps to the coast and the roads of the quarter map.
const road=layers[4]?.map(e=>e.geometry.map(metric))||[];
const lineDistance=([x,y],line)=>{let best=Infinity;for(let i=1;i<line.length;i++){const [a,b]=line[i-1],[u,v]=line[i],dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(x-a-t*dx,y-b-t*dy));}return best;};
const AREAS=[{id:'svendborgvej',kind:'suburb',mapped:true,room:14,apart:.85,select:([x,y])=>x>500&&x<5500&&road.some(line=>lineDistance([x,y],line)<150)},
 {id:'dyreborg-by',x:-1851,y:-2558,radius:450,room:10},{id:'ny-dyreborg-by',x:-2038,y:-2060,radius:400,room:10},
 {id:'nab-by',x:5339,y:-3873,radius:450,room:10},{id:'fjaellebroen-by',x:9056,y:-3563,radius:450,room:10},{id:'strandhuse-by',x:9622,y:-4161,radius:400,room:10},
 {id:'horne-by',kind:'island',x:-4647,y:1764,radius:250,room:10},{id:'horne-sommerland',kind:'summer',x:-7214,y:-38,radius:350,room:10},{id:'boejden-by',x:-8300,y:1237,radius:450,room:10}];
// The streets the game draws: nothing is built across them.
const pairs=flat=>Array.from({length:(flat.length-1)/2},(_,k)=>[flat[1+2*k],flat[2+2*k]]);
const streets=[...map.roads.map(r=>({line:r.points.map(p=>[p.x,p.y]),half:3})),...scope.SeaChart.ports.flatMap(p=>(p.roads||[]).map(r=>({line:pairs(r),half:r[0]/2})))];
const boxOf=b=>{const boxes=[];for(let k=5;k<b.length;k+=4)boxes.push([b[k],b[k+1],Math.hypot(b[k+2],b[k+3])/2]);return boxes;};
const overlaps=(boxes,others,share)=>boxes.some(a=>others.some(b=>Math.hypot(a[0]-b[0],a[1]-b[1])<(a[2]+b[2])*share));
// What stands already, in the game.
const drawn=scope.SeaChart.ports.flatMap(p=>[...p.buildings||[],...p.town||[]].flatMap(boxOf));
const towns=[],used=new Set(charted);
// Appearance is mapped only here and there. Otherwise it follows what drone
// films and photographs show of each sort of place: white and yellow houses
// with red or black tiles in the old villages, low dark wooden summer houses,
// long farm buildings under grey fibre cement, and dark sheds.
const pick=(n,list)=>list.find(([limit])=>n<limit)[1];
const MAPPED_ROOF={thatch:4,reed:4,slate:1,roof_tiles:0,tar_paper:5,metal:5,eternit:3,asbestos:3};
const tone=colour=>{const m=/^#?([0-9a-f]{6})$/i.exec(colour||'');if(!m)return {red:0,black:6,grey:3}[colour];
 const [r,g,b]=[0,2,4].map(k=>parseInt(m[1].slice(k,k+2),16));return r>g*1.25?0:r<85?6:3;};
// Along Svendborgvej walls, roofs and eaves heights are read from oblique
// aerial photographs and GeoDanmark roof edges (Klimadatastyrelsen):
// id: [wall, roof, eaves in decimetres].
const observed=require('./svendborgvej-houses.json');
function look(e,w,kind='village'){
 const t=e.tags,n=hash(e.id%9973),m=hash(e.id%7919),levels=Number(t['building:levels'])||0;
 const summer=kind==='summer'||t.building==='allotment_house';
 const shed=['shed','garage','carport','hut'].includes(t.building)||w.area<55;
 const farm=['barn','farm_auxiliary','stable','cowshed'].includes(t.building)||w.area>(kind==='suburb'?600:260);
 let wall,roof,eaves=levels?levels*2.8+.2:n<.6?2.7:3.2;
 if(summer){eaves=shed?2:2.3;wall=pick(n,[[.3,8],[.52,5],[.74,11],[.88,6],[1,2]]);roof=pick(m,[[.6,5],[.85,3],[1,6]]);}
 else if(shed){eaves=2.2;wall=pick(n,[[.35,8],[.6,5],[.8,6],[1,2]]);roof=m<.6?5:3;
  // Along Svendborgvej most garages have a flat roof of dark felt.
  if(kind==='suburb'){wall=pick(n,[[.3,2],[.55,4],[.8,8],[1,7]]);roof=m<.75?2:3;}}
 else if(farm){eaves=3.2;wall=pick(n,[[.4,4],[.7,2],[.85,5],[1,0]]);roof=pick(m,[[.65,3],[.85,0],[1,6]]);}
 else if(kind==='suburb'){wall=pick(n,[[.35,4],[.6,0],[.9,2],[1,5]]);roof=pick(m,[[.5,0],[.8,6],[1,3]]);}
 else{
  wall=pick(n,[[.45,2],[.65,0],[.73,1],[.88,4],[1,5]]);
  roof=pick(m,[[.55,0],[.77,6],[.93,3],[1,kind==='island'?4:0]]);
 }
 if(t['building:material']==='wood')wall=wall===2?2:8;
 const mapped=MAPPED_ROOF[t['roof:material']]??tone(t['roof:colour']);
 if(mapped!==undefined)roof=mapped;
 if(t['roof:shape']==='flat')roof=2;
 // Ten more for a half-hipped or hipped roof.
 if(/hipped/.test(t['roof:shape']||'')||roof===4)roof+=10;
 return [wall,eaves,roof];
}
for(const [i,village] of [...VILLAGES,...AREAS.filter(()=>layers[3])].entries()){
 const houses=[],c=village.at?{x:village.at[0],y:village.at[1]}:village.mapped?null:map.fromMetric(village.x,village.y);
 // Full size: a metre of a house is a metre in the game.
 const {room=12,mapped=false}=village,later=i>=VILLAGES.length;
 const candidates=(layers[later?3:i]).filter(e=>{const t=e.tags||{};return t.building&&t.building!=='roof'&&(e.geometry||e.members)&&!used.has(e.id);})
  .map(e=>({e,pts:segmentsOf(e).flat()})).filter(({pts})=>pts.length);
 // Along Svendborgvej a footprint keeps its notches, so that L and U plans
 // read as such, and garages and sheds are built too.
 const full=mapped?.92:undefined;
 for(const {e,pts} of later?candidates.sort((a,b)=>(b.e.id in observed)-(a.e.id in observed)||wings(b.e,full).area-wings(a.e,full).area||a.e.id-b.e.id):candidates){
  const t=e.tags;
  const centre=[pts.reduce((s,p)=>s+p[0],0)/pts.length,pts.reduce((s,p)=>s+p[1],0)/pts.length];
  if(village.select?!village.select(centre):pts.some(p=>Math.hypot(p[0]-village.x,p[1]-village.y)>village.radius))continue;
  // A house seen on the photographs falls back to the plainer plan if its
  // notched one does not fit.
  let found=null;
  for(const fill of mapped&&e.id in observed?[full,undefined]:[full]){
   const w=wings(e,fill);// Where the road is pressed together, the small sheds give way.
   if(w.area<=(mapped?18:9))continue;
   const [cx,cy]=w.out[0],here=mapped&&map.fromMetric(cx,cy);
   const place=mapped?([x,y])=>[here.x+x-cx,here.y+y-cy]:([x,y])=>[c.x+x-village.x,c.y+y-village.y];
   // Ashore, with room to the water, and not through a house or a street.
   if(pts.some(p=>world.sample(...place(p)).distance>-room))continue;
   const boxes=w.out.map(([x,y,width,depth])=>[...place([x,y]),Math.hypot(width,depth)/2]);
   if(later&&(overlaps(boxes,drawn,e.id in observed?.7:village.apart??.6)||boxes.some(([x,y,r])=>streets.some(s=>lineDistance([x,y],s.line)<s.half+r*.7))))continue;
   found={w,place,boxes};break;
  }
  if(!found)continue;
  const {w,place,boxes}=found;
  drawn.push(...boxes);used.add(e.id);
  const [wall,roof,eaves]=observed[e.id]??(([a,h,r])=>[a,r,Math.round(h*10)])(look(e,w,village.kind));
  houses.push([e.id,wall,roof,eaves,round(w.angle,3),...w.out.flatMap(([x,y,width,depth])=>{const [u,v]=place([x,y]);return [round(u),round(v),round(width),round(depth)];})]);
 }
 houses.sort((a,b)=>a[0]-b[0]);
 // A long road is cut in pieces, so that only what is near is built and drawn.
 if(mapped){
  const pieces=new Map();
  for(const h of houses){const key=Math.floor(h[5]/250);if(!pieces.has(key))pieces.set(key,[]);pieces.get(key).push(h);}
  for(const [n,[,list]] of [...pieces].sort((a,b)=>a[0]-b[0]).entries())towns.push({id:village.id+'-'+(n+1),houses:list});
 }else towns.push({id:village.id,x:round(c.x),y:round(c.y),radius:village.radius,houses});
 console.error(village.id,'houses',houses.length);
}
// The sixth file holds roads, hedges, trees and jetties of the whole map.
const details=files[5]?JSON.parse(fs.readFileSync(files[5],'utf8')).elements:[];
const ROADS={primary:[6,0],secondary:[6,0],tertiary:[5.5,0],residential:[4.5,0],unclassified:[4,0],service:[2.8,1],track:[2.4,1],path:[1.2,1]};
// The harbour charts draw their own ground.
const onQuay=([x,y])=>scope.SeaChart.ports.some(p=>Math.hypot(x-p.cx,y-p.cy)<p.radius+15);
// The points of a mapped line, no more than `step` metres apart.
const dense=(line,step)=>line.flatMap((a,i)=>{if(!i)return [a];const b=line[i-1],n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/step));return Array.from({length:n},(_,k)=>[b[0]+(a[0]-b[0])*(k+1)/n,b[1]+(a[1]-b[1])*(k+1)/n]);});
// Cut a line where it may not go.
const runs=(line,ok)=>{const out=[[]];for(const p of line)if(ok(p))out.at(-1).push(p);else if(out.at(-1).length)out.push([]);return out.filter(r=>r.length>1);};
const flat=points=>points.flatMap(([x,y])=>[round(x),round(y)]);
const lines=details.filter(e=>e.type==='way'&&e.geometry).map(e=>({tags:e.tags||{},line:e.geometry.map(metric)}));
const mappedTrees=details.filter(e=>e.type==='node').map(metric);
const all=towns.flatMap(t=>t.houses.flatMap(boxOf));
const clear=([x,y],r)=>!all.some(([u,v,q])=>Math.abs(x-u)<q+r&&Math.abs(y-v)<q+r&&Math.hypot(x-u,y-v)<q*.8+r);
const dry=([x,y],room)=>world.sample(x,y).distance<-room;
const planted=new Set(),jetties=[];
// A mapped jetty keeps its true length and bearing, and is moved along that
// bearing until it starts on the game's shore.
const jetty=(line,place)=>{
 const a=line[0],b=line.at(-1),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 if(length<6||length>80)return null;
 const m=place([(a[0]+b[0])/2,(a[1]+b[1])/2]),u=[(b[0]-a[0])/length,(b[1]-a[1])/length];
 const at=(d,t)=>[m[0]+d[0]*t,m[1]+d[1]*t];
 for(let step=0;step<=60;step++)for(const d of [u,[-u[0],-u[1]]])for(const t of step?[step*2,-step*2]:[0]){
  const shore=at(d,t);
  if(world.sample(...shore).distance>0||world.sample(...at(d,t+4)).distance<1)continue;
  const start=at(d,t-2),end=at(d,t+length);
  for(let k=6;k<=length;k+=3){const p=at(d,t+k);if(world.sample(...p).distance<1||onQuay(p))return null;}
  const middle=at(d,t+length/2);
  if(onQuay(start)||jetties.some(j=>Math.hypot(j[0]-middle[0],j[1]-middle[1])<7))return null;
  jetties.push(middle);
  return [...start,...end].map(v=>round(v));
 }
 return null;
};
for(const [i,village] of [...VILLAGES,...AREAS].entries()){
 const mine=towns.filter(t=>t.id===village.id||village.mapped&&t.id.startsWith(village.id+'-'));
 if(!mine.length||!details.length)continue;
 // Where a mapped point lies in the game, and whether it belongs here.
 const c=village.at?{x:village.at[0],y:village.at[1]}:village.mapped?null:map.fromMetric(village.x,village.y);
 const place=village.mapped?([x,y])=>{const p=map.fromMetric(x,y);return [p.x,p.y];}:([x,y])=>[c.x+x-village.x,c.y+y-village.y];
 const here=village.select??(([x,y])=>Math.hypot(x-village.x,y-village.y)<village.radius+40);
 const open=p=>dry(p,8)&&!onQuay(p)&&!streets.some(s=>lineDistance(p,s.line)<s.half+3);
 const roads=[],hedges=[],trees=[],piers=[];
 for(const {tags,line} of lines){
  const road=village.kind==='suburb'&&tags.highway==='service'?null:ROADS[tags.highway],hedge=tags.barrier==='hedge'||tags.natural==='tree_row';
  // Areas drawn as jetties are quays and moles, which the charts have.
  if(tags.man_made==='pier'&&Math.hypot(line[0][0]-line.at(-1)[0],line[0][1]-line.at(-1)[1])>1&&here(line[0])){const laid=jetty(line,place);if(laid)piers.push(laid);}
  if(!road&&!hedge)continue;
  for(const run of runs(dense(line,road?7:5),here)){
   const points=run.map(place);
   if(road)for(const part of runs(points,open))roads.push([...road,...flat(part)]);
   else for(const part of runs(points,p=>dry(p,4)&&!onQuay(p)&&clear(p,.6)))hedges.push(flat(part));
  }
 }
 const near=(p,r)=>roads.some(road=>{for(let k=2;k<road.length;k+=2)if(Math.hypot(p[0]-road[k],p[1]-road[k+1])<r+road[0]/2)return true;return false;});
 const plant=(p,r)=>{const key=Math.round(p[0]/3)+':'+Math.round(p[1]/3);if(planted.has(key)||!dry(p,3)||onQuay(p)||!clear(p,r*.7)||near(p,r*.6))return;planted.add(key);trees.push([round(p[0]),round(p[1]),round(r)]);return true;};
 for(const p of mappedTrees.filter(here))plant(place(p),3.2);
 // Gardens: a fruit tree or two beside most houses, more among summer houses.
 for(const h of mine.flatMap(t=>t.houses)){
  const [x,y,q]=boxOf(h)[0],count=Math.floor(hash(h[0]%8831)*(village.kind==='summer'?4:2.6));
  for(let k=0;k<count;k++){const a=hash(h[0]%7717+k*13)*Math.PI*2,d=q+2.5+hash(h[0]%6607+k*7)*5;plant([x+Math.cos(a)*d,y+Math.sin(a)*d],2+1.6*hash(h[0]%5501+k));}
 }
 // A road or a wood is shared among the pieces of a long village.
 const piece=x=>mine.length===1?mine[0]:mine.reduce((a,b)=>Math.abs(b.houses[0][5]-x)<Math.abs(a.houses[0][5]-x)?b:a);
 for(const t of mine)Object.assign(t,{roads:[],hedges:[],trees:[],piers:[]});
 for(const r of roads)piece(r[2]).roads.push(r);
 for(const h of hedges)piece(h[0]).hedges.push(h);
 for(const t of trees)piece(t[0]).trees.push(t);
 for(const p of piers)piece(p[0]).piers.push(p);
 console.error(village.id,'roads',roads.length,'hedges',hedges.length,'trees',trees.length,'jetties',piers.length);
}
fs.writeFileSync(at('island-towns'),`/* Houses of the island and coast villages and along Svendborgvej © OpenStreetMap contributors · ODbL 1.0.
 * Footprints are mapped. Along Svendborgvej walls, roofs and eaves are read
 * from aerial photographs and GeoDanmark (Klimadatastyrelsen). Game metres.
 * Generated by scripts/extract-island-towns.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
g.IslandTowns=${JSON.stringify(towns).replace(/\],\[(?=\d{7,},)/g,'],\n[')};
});
`);
