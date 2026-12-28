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
const VILLAGES=[{id:'lyo-by',x:-5445,y:-5480,radius:300,at:[-1380,-1444]},{id:'avernako-by',x:1075,y:-6633,radius:300,at:[208,-1756]},{id:'bjorno-by',x:685,y:-3044,radius:300,at:[180,-830],room:3}];
// Beyond the island villages the fourth file holds the buildings of the whole
// map and the fifth Svendborgvej. A road is followed house by house where each
// one is mapped, so it keeps to the coast and the roads of the quarter map.
const road=layers[4]?.map(e=>e.geometry.map(metric))||[];
const lineDistance=([x,y],line)=>{let best=Infinity;for(let i=1;i<line.length;i++){const [a,b]=line[i-1],[u,v]=line[i],dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(x-a-t*dx,y-b-t*dy));}return best;};
const AREAS=[{id:'svendborgvej',mapped:true,room:6,select:([x,y])=>x>500&&x<5500&&road.some(line=>lineDistance([x,y],line)<150)},
 {id:'dyreborg-by',x:-1851,y:-2558,radius:450,room:5},{id:'ny-dyreborg-by',x:-2038,y:-2060,radius:400,room:5},
 {id:'nab-by',x:5339,y:-3873,radius:450,room:5},{id:'fjaellebroen-by',x:9056,y:-3563,radius:450,room:5},{id:'strandhuse-by',x:9622,y:-4161,radius:400,room:5},
 {id:'horne-by',x:-4647,y:1764,radius:250,room:5},{id:'horne-sommerland',x:-7214,y:-38,radius:350,room:5},{id:'boejden-by',x:-8300,y:1237,radius:450,room:5}];
// The streets the game draws: nothing is built across them.
const pairs=flat=>Array.from({length:(flat.length-1)/2},(_,k)=>[flat[1+2*k],flat[2+2*k]]);
const streets=[...map.roads.map(r=>({line:r.points.map(p=>[p.x,p.y]),half:3})),...scope.SeaChart.ports.flatMap(p=>(p.roads||[]).map(r=>({line:pairs(r),half:r[0]/2})))];
const boxOf=b=>{const boxes=[];for(let k=5;k<b.length;k+=4)boxes.push([b[k],b[k+1],Math.hypot(b[k+2],b[k+3])/2]);return boxes;};
const overlaps=(boxes,others,share)=>boxes.some(a=>others.some(b=>Math.hypot(a[0]-b[0],a[1]-b[1])<(a[2]+b[2])*share));
// What stands already, in the game.
const drawn=scope.SeaChart.ports.flatMap(p=>[...p.buildings||[],...p.town||[]].flatMap(boxOf));
const towns=[],used=new Set(charted);
for(const [i,village] of [...VILLAGES,...AREAS.filter(()=>layers[3])].entries()){
 const houses=[],c=village.at?{x:village.at[0],y:village.at[1]}:village.mapped?null:map.fromMetric(village.x,village.y);
 // Full size: a metre of a house is a metre in the game.
 const {room=12,mapped=false}=village,later=i>=VILLAGES.length;
 const candidates=(layers[later?3:i]).filter(e=>{const t=e.tags||{};return t.building&&t.building!=='roof'&&(e.geometry||e.members)&&!used.has(e.id);})
  .map(e=>({e,pts:segmentsOf(e).flat()})).filter(({pts})=>pts.length);
 for(const {e,pts} of later?candidates.sort((a,b)=>a.e.id-b.e.id):candidates){
  const t=e.tags;
  const centre=[pts.reduce((s,p)=>s+p[0],0)/pts.length,pts.reduce((s,p)=>s+p[1],0)/pts.length];
  if(village.select?!village.select(centre):pts.some(p=>Math.hypot(p[0]-village.x,p[1]-village.y)>village.radius))continue;
  const w=wings(e);if(w.area<=9)continue;
  const [cx,cy]=w.out[0],here=mapped&&map.fromMetric(cx,cy);
  const place=mapped?([x,y])=>[here.x+x-cx,here.y+y-cy]:([x,y])=>[c.x+x-village.x,c.y+y-village.y];
  // Ashore, with room to the water, and not through a house or a street.
  if(pts.some(p=>world.sample(...place(p)).distance>-room))continue;
  const boxes=w.out.map(([x,y,width,depth])=>[...place([x,y]),Math.hypot(width,depth)/2]);
  if(later&&(overlaps(boxes,drawn,.6)||boxes.some(([x,y,r])=>streets.some(s=>lineDistance([x,y],s.line)<s.half+r*.7))))continue;
  drawn.push(...boxes);used.add(e.id);
  const levels=Number(t['building:levels'])||0,n=hash(e.id%9973),m=hash(e.id%7919);
  // Appearance is not mapped: white, yellow and red village houses.
  const small=w.area<60;
  const eaves=levels?levels*2.8+.2:small?2.3:n<.6?2.7:3.2;
  const wall=small?(n<.5?5:7):[[.34,1],[.56,0],[.78,4],[.9,2],[1,13]].find(([limit])=>n<limit)[1];
  const roof=t['roof:shape']==='flat'?2:small?1:m>.82?4:m>.62?1:0;
  houses.push([e.id,wall,roof,Math.round(eaves*10),round(w.angle,3),...w.out.flatMap(([x,y,width,depth])=>{const [u,v]=place([x,y]);return [round(u),round(v),round(width),round(depth)];})]);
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
fs.writeFileSync(at('island-towns'),`/* Houses of the island and coast villages and along Svendborgvej © OpenStreetMap contributors · ODbL 1.0.
 * Footprints are mapped; walls and roofs are not. Game metres.
 * Generated by scripts/extract-island-towns.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
g.IslandTowns=${JSON.stringify(towns).replace(/\],\[(?=\d{7,},)/g,'],\n[')};
});
`);
