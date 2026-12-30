'use strict';
// node scripts/extract-outer-map.cjs <dir>
// The sea and coasts round the first map. <dir> holds Overpass JSON ("out body
// geom") coast.json (natural=coastline), things.json (piers, breakwaters,
// lighthouses, places, seamarks), cover.json (woods, wetland, beaches, towns) and
// buildings.json, the EMODnet raster emodnet.tif and the Copernicus GLO-30 tiles
// N54_00_E010_00.tif and N55_00_E010_00.tif. All of the box 54.93-55.15 N,
// 10.05-10.54 E. Writes assets/outer-map-data.js and assets/outer-towns.js.
// The depths written here are EMODnet's alone: run scripts/bake-outer-depth.cjs
// afterwards for Danmarks Dybdemodel.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),dir=process.argv[2];
if(!dir)throw Error('Usage: extract-outer-map.cjs <dir>');
const at=name=>path.join(root,'assets',name+'.js');
const base={};for(const name of ['archipelago','sea-chart'])require(at(name))(base);
const {readTiff,sampler}=require('./bake-sea-depth.cjs');
const map=base.ArchipelagoData,{origin}=map;
const EAST=origin.lon,NORTH=origin.lat,PER_LON=63703.5624,PER_LAT=111325;
const metric=p=>[(p.lon-EAST)*PER_LON,(p.lat-NORTH)*PER_LAT];
const game=([x,y])=>{const q=map.fromMetric(x,y);return [q.x,q.y];};
const load=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8')).elements;
const round=(n,d=1)=>+n.toFixed(d);
// The playable sea, in metres from the map origin: 54.936-55.145 N, 10.060-10.530 E.
const BOX={x0:-11500,x1:18500,y0:-17500,y1:5800};

const away=([x,y],[a,b],[u,v])=>{const dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a-t*dx,y-b-t*dy);};
function simplify(points,tolerance){
  if(points.length<3)return points;
  let far=0,index=0;
  for(let i=1;i<points.length-1;i++){const d=away(points[i],points[0],points.at(-1));if(d>far){far=d;index=i;}}
  if(far<=tolerance)return [points[0],points.at(-1)];
  return [...simplify(points.slice(0,index+1),tolerance).slice(0,-1),...simplify(points.slice(index),tolerance)];
}
const area=ring=>ring.reduce((sum,[x,y],i)=>{const [u,v]=ring[(i+1)%ring.length];return sum+(x*v-u*y)/2;},0);
function ring(points,tolerance){
  if(Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])<.5)points=points.slice(0,-1);
  if(points.length<3)return null;
  let far=0,i0=0;points.forEach((p,i)=>{const d=Math.hypot(p[0]-points[0][0],p[1]-points[0][1]);if(d>far){far=d;i0=i;}});
  const out=[...simplify(points.slice(0,i0+1),tolerance).slice(0,-1),...simplify([...points.slice(i0),points[0]],tolerance).slice(0,-1)];
  return out.length<3?null:out;
}
function clip(points){ // Sutherland-Hodgman against the box
  const sides=[p=>p[0]-BOX.x0,p=>BOX.x1-p[0],p=>p[1]-BOX.y0,p=>BOX.y1-p[1]];
  for(const inside of sides){
    const out=[];
    points.forEach((p,i)=>{const q=points[(i+1)%points.length],a=inside(p),b=inside(q);
      if(a>=0)out.push(p);
      if(a>=0!==b>=0){const t=a/(a-b);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}});
    points=out;if(points.length<3)return null;
  }
  return points;
}
function chains(lines){ // Ways end to start, keeping their direction.
  const key=p=>p[0].toFixed(1)+':'+p[1].toFixed(1),starts=new Map(lines.map(l=>[key(l[0]),l])),ends=new Set(lines.map(l=>key(l.at(-1))));
  const used=new Set(),out=[];
  for(const first of [true,false])for(const l of lines){
    if(used.has(l)||first&&ends.has(key(l[0])))continue;
    const line=[...l];used.add(l);
    for(let n=starts.get(key(line.at(-1)));n&&!used.has(n);n=starts.get(key(line.at(-1)))){used.add(n);line.push(...n.slice(1));}
    out.push(line);
  }
  return out;
}
const coast=chains(load('coast').map(e=>e.geometry.map(metric)));

// ---- Fyn: the coast west and east of the first map -------------------------
const old=map.lands.find(l=>l.id==='fyn');
const unit=([x,y])=>{const q=map.toMetric(x,y);return [q.x,q.y];};
const P0=unit([old.whole.points[0].x,old.whole.points[0].y]),P3=unit([old.whole.points[3].x,old.whole.points[3].y]);
const fyn=coast.reduce((a,b)=>b.length>a.length?b:a);
const nearest=p=>fyn.reduce((best,q,i)=>Math.hypot(q[0]-p[0],q[1]-p[1])<Math.hypot(fyn[best][0]-p[0],fyn[best][1]-p[1])?i:best,0);
const west=nearest(P3),east=nearest(P0);
const inBox=([x,y])=>x>=BOX.x0&&x<=BOX.x1&&y<=BOX.y1;
const edge=(a,b)=>{ // Where the step from a (inside) to b (outside) meets the box.
  let t=1;
  for(const [k,limit,sign] of [[0,BOX.x0,-1],[0,BOX.x1,1],[1,BOX.y1,1]])if((b[k]-limit)*sign>0)t=Math.min(t,(limit-a[k])/(b[k]-a[k]));
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
};
// Outwards from a joint until the coast leaves the box. Points a few metres
// from the joint are dropped, so that no sliver is left there.
function outwards(from,step,joint){
  const out=[];
  for(let i=from+step;i>=0&&i<fyn.length;i+=step){
    if(Math.hypot(fyn[i][0]-joint[0],fyn[i][1]-joint[1])<30&&!out.length)continue;
    if(!inBox(fyn[i])){out.push(edge(out.at(-1)||joint,fyn[i]));break;}
    out.push(fyn[i]);
  }
  return out;
}
const COAST=12;
const westCoast=simplify(outwards(west,-1,P3),COAST),eastCoast=simplify(outwards(east,1,P0),COAST);
// The corners of the closing box, from where a coast leaves it up to the north.
const corners=(end,x)=>end[1]>=BOX.y1-1?[]:[[x,BOX.y1]];
const fynEast=eastCoast.map(game),fynWest=[...westCoast].reverse().map(game);
const northEast=corners(eastCoast.at(-1),BOX.x1).map(game),northWest=corners(westCoast.at(-1),BOX.x0).map(game);

// ---- The other islands and Ærø -------------------------------------------
const pointIn=(points,x,y)=>{let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [ax,ay]=points[i],[bx,by]=points[j];if(ay>y!==by>y&&x<ax+(y-ay)/(by-ay)*(bx-ax))inside=!inside;}return inside;};
const had=map.lands.map(l=>(l.whole||l).points.map(p=>unit([p.x,p.y])));
const places=load('things').filter(e=>e.tags?.place&&e.type==='node').map(e=>({name:e.tags.name,kind:e.tags.place,p:metric(e)}));
const slug=s=>s.toLowerCase().replace(/æ/g,'ae').replace(/ø/g,'oe').replace(/å/g,'aa').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
// Islands are areas in OpenStreetMap, so they are named here by a place on each.
const NAMED=[['Drejø',54.975,10.420],['Skarø',55.011,10.470],['Hjortø',54.963,10.490],['Birkholm',54.931,10.505]].map(([name,lat,lon])=>({name,p:metric({lat,lon})}));
const lands=[],ids=new Set(map.lands.map(l=>l.id));let holms=0;
for(const line of coast){
  if(line===fyn)continue;
  const clipped=clip(line),r=clipped&&ring(clipped,COAST);
  if(!r||Math.abs(area(r))<2500)continue;
  const centre=r.reduce((a,p)=>[a[0]+p[0]/r.length,a[1]+p[1]/r.length],[0,0]);
  const probe=[centre,...r.filter((_,i)=>i%Math.ceil(r.length/12)===0)];
  if(had.some(h=>probe.filter(([x,y])=>pointIn(h,x,y)||h.some(q=>Math.hypot(q[0]-x,q[1]-y)<40)).length>probe.length/2))continue;
  if(area(r)<0)r.reverse();
  const size=Math.abs(area(r));
  const within=([x,y])=>x>Math.min(...r.map(p=>p[0]))&&x<Math.max(...r.map(p=>p[0]))&&y>Math.min(...r.map(p=>p[1]))&&y<Math.max(...r.map(p=>p[1]));
  let name=size>5e5?NAMED.find(n=>within(n.p))?.name||'':NAMED.find(n=>pointIn(r,...n.p))?.name||'';
  if(size>2e6&&centre[1]<-14000&&centre[0]<11000)name='Ærø';
  if(size>5e5&&centre[0]>17000)name='Tåsinge';
  let id=slug(name)||'oeer-holm-'+ ++holms;while(ids.has(id))id+='-2';ids.add(id);
  lands.push({id,name,hill:size>2e6?30:size>3e5?12:3,forest:.1,size,points:r.map(game)});
}
lands.sort((a,b)=>b.size-a.size);
for(const l of lands){delete l.size;l.points=l.points.map(p=>p.map(v=>round(v,1)));}

// ---- Heights and depths ----------------------------------------------------
const b64=values=>Buffer.from(values).toString('base64');
function relief(){
  const tiles=['N54_00_E010_00','N55_00_E010_00'].map(n=>readTiff(fs.readFileSync(path.join(dir,n+'.tif'))));
  const step=80,x0=BOX.x0-160,y0=BOX.y0-160,width=Math.ceil((BOX.x1-BOX.x0+320)/step)+1,height=Math.ceil((BOX.y1-BOX.y0+320)/step)+1;
  const heightAt=(lat,lon)=>{
    const t=tiles[lat>=55?1:0],u=Math.max(0,Math.min(t.width-1.001,(lon-t.left)/t.scaleX)),v=Math.max(0,Math.min(t.height-1.001,(t.top-lat)/t.scaleY));
    const i=Math.floor(u),j=Math.floor(v),a=u-i,c=v-j,k=j*t.width+i,q=t.values;
    return (q[k]*(1-a)+q[k+1]*a)*(1-c)+(q[k+t.width]*(1-a)+q[k+t.width+1]*a)*c;
  };
  const values=Array.from({length:width*height},(_,k)=>{
    const h=heightAt(NORTH+(y0+Math.floor(k/width)*step)/PER_LAT,EAST+(x0+(k%width)*step)/PER_LON);
    return Math.max(0,Math.min(255,Math.round(h*2)||0));
  });
  return {minX:x0,minY:y0,step,width,height,data:b64(values)};
}
function depth(){
  const depthAt=sampler(readTiff(fs.readFileSync(path.join(dir,'emodnet.tif'))));
  const step=40,unitDepth=.25,x0=BOX.x0*.25,y0=BOX.y0*.25,width=Math.ceil((BOX.x1-BOX.x0)*.25/step)+1,height=Math.ceil((BOX.y1-BOX.y0)*.25/step)+1;
  let cells=Array.from({length:width*height},(_,k)=>{const m=map.toMetric(x0+(k%width)*step,y0+Math.floor(k/width)*step);return depthAt(NORTH+m.y/PER_LAT,EAST+m.x/PER_LON);});
  for(let pass=0;pass<3;pass++)cells=cells.map((value,k)=>{
    if(value!==null)return value;
    const i=k%width,j=Math.floor(k/width),near=[];
    for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const a=i+di,c=j+dj;if(a>=0&&c>=0&&a<width&&c<height&&cells[c*width+a]!==null)near.push(cells[c*width+a]);}
    return near.length?near.reduce((n,d)=>n+d,0)/near.length:null;
  });
  return {minX:x0,minY:y0,step,unit:unitDepth,width,height,data:b64(cells.map(d=>d===null?0:Math.max(1,Math.min(255,Math.round(d/unitDepth)))))};
}

// ---- Woods, villages, marsh and sand, for the colour of the ground -----------
const KIND={'natural=wood':'wood','landuse=forest':'wood','natural=scrub':'wood','natural=beach':'sand','natural=wetland':'marsh',
  'landuse=residential':'town','landuse=farmyard':'town','landuse=meadow':'meadow','natural=grassland':'meadow','natural=heath':'meadow'};
const cover={meadow:[],marsh:[],town:[],wood:[],sand:[]};
const pack=points=>{let x=0,y=0;return points.flatMap(p=>{const a=Math.round(p[0]),b=Math.round(p[1]),out=[a-x,b-y];x=a;y=b;return out;});};
const join=ways=>{const rings=[],left=ways.map(w=>w.slice()),same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.5;
  while(left.length){let line=left.shift();for(let more=true;more&&!same(line[0],line.at(-1));){more=false;for(let i=0;i<left.length;i++){const n=left[i],end=line.at(-1);if(same(end,n[0]))line=[...line,...n.slice(1)];else if(same(end,n.at(-1)))line=[...line,...n.slice(0,-1).reverse()];else continue;left.splice(i,1);more=true;break;}}rings.push(line);}
  return rings;};
const CORE=map.fieldBounds,{BOX:PAINTED}={BOX:{x0:-2300,x1:2620,y0:-2560,y1:980}};
const painted=([x,y])=>x>PAINTED.x0&&x<PAINTED.x1&&y>PAINTED.y0&&y<PAINTED.y1;
for(const e of load('cover')){
  const t=e.tags||{},kind=KIND['natural='+t.natural]||KIND['landuse='+t.landuse];if(!kind)continue;
  const rings=e.type==='way'?[(e.geometry||[]).map(metric)]:join((e.members||[]).filter(m=>m.geometry&&m.role!=='inner').map(m=>m.geometry.map(metric)));
  for(const r of rings){
    const c=r.length>3&&clip(r),s=c&&ring(c,18);if(!s||Math.abs(area(s))<2500)continue;
    const points=s.map(game);if(points.every(painted))continue;
    cover[kind].push(pack(points));
  }
}

// ---- Harbours, sea marks and names ------------------------------------------
const things=load('things');
const HARBOURS=[['drejoe-havn','Drejø Havn',54.9658,10.4365],['drejoe-gamle-havn','Drejø Gamle Havn',54.9746,10.4203],['soeby-havn','Søby Havn',54.9426,10.2587],
  ['boejden-faerge','Bøjden Færgehavn',55.1065,10.0968],['skaroe-havn','Skarø Havn',55.0112,10.4725],['ballen-havn','Ballen Havn',55.0419,10.4720]];
const ports=[];
for(const [id,name,lat,lon] of HARBOURS){
  const c=metric({lat,lon});
  const found=things.filter(e=>e.type==='way'&&/pier|breakwater|groyne/.test(e.tags?.man_made||'')&&e.geometry.some(p=>{const q=metric(p);return Math.hypot(q[0]-c[0],q[1]-c[1])<380;}));
  const docks=found.map(e=>{
    const stone=e.tags.man_made==='pier'?0:1;
    return [e.id,stone,simplify(e.geometry.map(metric),2.5).map(p=>game(p).map(v=>round(v,2)))];
  }).filter(d=>d[2].length>1);
  if(!docks.length){console.error(id,'no piers mapped');continue;}
  const all=docks.flatMap(d=>d[2]),x=all.reduce((n,p)=>n+p[0],0)/all.length,y=all.reduce((n,p)=>n+p[1],0)/all.length;
  ports.push({id,name,x:round(x,2),y:round(y,2),docks,houses:[],beacons:[]});
}
const markType=t=>{const type=t['seamark:type']||'';
  if(/lateral/.test(type)){const c=t[`seamark:${type}:category`]||'';return /port/.test(c)?'port':/starboard/.test(c)?'starboard':null;}
  if(/cardinal/.test(type))return t[`seamark:${type}:category`]||null;
  return /special_purpose/.test(type)?'special':null;};
const known=new Set(base.SeaChart.marks.map(m=>m[0]));
const marks=things.filter(e=>e.type==='node'&&e.tags&&markType(e.tags)&&!known.has(e.id)).map(e=>({e,p:metric(e)}))
  .filter(({p})=>p[0]>BOX.x0&&p[0]<BOX.x1&&p[1]>BOX.y0&&p[1]<BOX.y1)
  .map(({e,p})=>[e.id,...game(p).map(v=>round(v,2)),markType(e.tags)]);
const spot=(id,name,kind,lat,lon)=>{const [x,y]=game(metric({lat,lon}));return {id,name,kind,x:round(x),y:round(y)};};
const lighthouse=things.find(e=>e.tags?.man_made==='lighthouse'&&/Skjoldn/i.test(e.tags.name||'')),lp=lighthouse&&(lighthouse.geometry?lighthouse.geometry[0]:lighthouse);
// `mapped`: it has a model of its own (outer-view.js).
const landmarks=[{...spot('skjoldnaes-fyr','Skjoldnæs Fyr','lighthouse',lp?.lat??54.9707,lp?.lon??10.2030),mapped:true}];
for(const [name,shown] of [['Drejø By'],['Søby'],['Bøjden'],['Skarø By','Skarø By'],['Vester Skerninge'],['Ulbølle'],['Åstrup'],['Vester Aaby'],['Ollerup'],['Horne']]){
  const found=places.find(p=>p.name===name);if(!found)continue;
  const [x,y]=game(found.p);landmarks.push({id:slug(name),name:shown||name,kind:'town',x:round(x),y:round(y)});
}

const data={box:{minX:BOX.x0*.25,maxX:BOX.x1*.25,minY:BOX.y0*.25,maxY:BOX.y1*.25},
  fyn:{east:[...fynEast,...northEast].map(p=>p.map(v=>round(v,1))),west:[...northWest,...fynWest].map(p=>p.map(v=>round(v,1))),
    chartEast:[...fynEast].reverse().map(p=>p.map(v=>round(v,1))),chartWest:[...fynWest].reverse().map(p=>p.map(v=>round(v,1)))},
  lands,relief:relief(),depth:depth(),cover,ports,marks,landmarks};
fs.writeFileSync(at('outer-map-data'),`/* The sea round the first map. Coasts, piers, sea marks, woods and names
 * © OpenStreetMap contributors, ODbL 1.0. Depths: EMODnet Bathymetry Consortium
 * (2024), EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0. Heights: produced
 * using Copernicus WorldDEM-30, see ASSETS.md. Not for navigation.
 * Generated by scripts/extract-outer-map.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
g.OuterMapData=${JSON.stringify(data)};
});
`);
console.log('fyn',data.fyn.east.length,data.fyn.west.length,'lands',lands.map(l=>l.id+':'+l.points.length).join(' '));
console.log('ports',ports.map(p=>p.id+':'+p.docks.length).join(' '),'marks',marks.length,'cover',Object.entries(cover).map(([k,v])=>k+':'+v.length).join(' '));
console.log((fs.statSync(at('outer-map-data')).size/1024).toFixed(0)+' KB');

// ---- Villages: mapped footprints in full size round one point --------------
const hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
const {wings,segmentsOf}=require('./footprints.cjs')(metric);
const pick=(n,list)=>list.find(([limit])=>n<limit)[1];
const MAPPED_ROOF={thatch:4,reed:4,slate:1,roof_tiles:0,tar_paper:5,metal:5,eternit:3,asbestos:3};
const tone=colour=>{const m=/^#?([0-9a-f]{6})$/i.exec(colour||'');if(!m)return {red:0,black:6,grey:3}[colour];
 const [r,g,b]=[0,2,4].map(k=>parseInt(m[1].slice(k,k+2),16));return r>g*1.25?0:r<85?6:3;};
function look(e,w,kind='village'){
 const t=e.tags,n=hash(e.id%9973),m=hash(e.id%7919),levels=Number(t['building:levels'])||0;
 const summer=kind==='summer'||t.building==='allotment_house';
 const shed=['shed','garage','carport','hut'].includes(t.building)||w.area<55;
 const farm=['barn','farm_auxiliary','stable','cowshed'].includes(t.building)||w.area>(kind==='suburb'?600:260);
 let wall,roof,eaves=levels?levels*2.8+.2:n<.6?2.7:3.2;
 if(summer){eaves=shed?2:2.3;wall=pick(n,[[.3,8],[.52,5],[.74,11],[.88,6],[1,2]]);roof=pick(m,[[.6,5],[.85,3],[1,6]]);}
 else if(shed){eaves=2.2;wall=pick(n,[[.35,8],[.6,5],[.8,6],[1,2]]);roof=m<.6?5:3;}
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
// Built on the finished coasts, so that no house stands in the sea.
const world={};for(const name of ['archipelago','sea-chart','sea-depth-data','archipelago-relief','outer-map-data','outer-map','simulation/terrain'])require(at(name))(world);
const buildings=load('buildings').filter(e=>e.tags?.building&&e.tags.building!=='roof'&&(e.geometry||e.members));
const VILLAGES=[['drejoe-by',54.9707,10.4195,450,90,'island'],['soeby-by',54.9405,10.2580,420,110,'island'],['skaroe-by',55.0071,10.4685,350,50,'island'],
  ['hjortoe-by',54.9635,10.4881,250,20,'island'],['haven-by',54.9563,10.2245,350,25,'island'],['ballen-by',55.0439,10.4738,300,50,'village'],
  ['vester-aaby-by',55.0852,10.3776,350,70,'village'],['ulboelle-by',55.0740,10.4216,320,60,'village'],['vester-skerninge-by',55.0729,10.4514,350,70,'village'],['ollerup-by',55.0690,10.4976,350,70,'village']];
const towns=[];
for(const [id,lat,lon,radius,most,kind] of VILLAGES){
  const centre=metric({lat,lon}),c=game(centre),houses=[],taken=[];
  const found=buildings.map(e=>({e,pts:segmentsOf(e).flat()})).filter(({pts})=>pts.length&&pts.every(p=>Math.hypot(p[0]-centre[0],p[1]-centre[1])<radius))
    .map(({e,pts})=>({e,pts,w:wings(e)})).filter(f=>f.w.area>35).sort((a,b)=>b.w.area-a.w.area||a.e.id-b.e.id);
  const place=([x,y])=>[c[0]+x-centre[0],c[1]+y-centre[1]];
  for(const {e,pts,w} of found){
    if(houses.length>=most)break;
    if(pts.some(p=>world.SailingWorld.sample(...place(p)).distance>-8))continue;
    const boxes=w.out.map(([x,y,width,depth])=>[...place([x,y]),Math.hypot(width,depth)/2]);
    if(boxes.some(a=>taken.some(b=>Math.hypot(a[0]-b[0],a[1]-b[1])<(a[2]+b[2])*.6)))continue;
    taken.push(...boxes);
    const [wall,eaves,roof]=look(e,w,kind);
    houses.push([e.id,wall,roof,Math.round(eaves*10),round(w.angle,3),...w.out.flatMap(([x,y,width,depth])=>{const [u,v]=place([x,y]);return [round(u),round(v),round(width),round(depth)];})]);
  }
  houses.sort((a,b)=>a[0]-b[0]);
  // A garden tree beside some of the houses.
  const trees=houses.filter(h=>hash(h[0]%8831)<.45).map(h=>{const a=hash(h[0]%7717)*Math.PI*2,d=Math.hypot(h[7],h[8])/2+3;return [round(h[5]+Math.cos(a)*d),round(h[6]+Math.sin(a)*d),round(2+1.5*hash(h[0]%6607))];})
    .filter(([x,y])=>world.SailingWorld.sample(x,y).distance<-4);
  if(houses.length)towns.push({id,x:round(c[0]),y:round(c[1]),radius,houses,roads:[],hedges:[],trees,piers:[]});
  console.log(id,'houses',houses.length);
}
fs.writeFileSync(at('outer-towns'),`/* Houses of the villages round the first map © OpenStreetMap contributors · ODbL 1.0.
 * Footprints are mapped; walls and roofs are not. Game metres.
 * Generated by scripts/extract-outer-map.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
// The first villages were laid out before the coasts round them were drawn:
// what now stands in the sea there is left out.
const world=g.SailingWorld,dry=(x,y)=>!world||world.sample(x,y).distance<0;
const line=(list,from)=>{const out=list.slice(0,from);for(let k=from;k<list.length;k+=2)if(dry(list[k],list[k+1]))out.push(list[k],list[k+1]);else if(out.length>from)break;return out.length>from+2?[out]:[];};
g.IslandTowns=[...(g.IslandTowns||[]).map(t=>({...t,houses:t.houses.filter(h=>dry(h[5],h[6])),trees:t.trees?.filter(q=>dry(q[0],q[1])),
 roads:t.roads?.flatMap(r=>line(r,2)),hedges:t.hedges?.flatMap(q=>line(q,0)),piers:t.piers?.filter(([x,y])=>dry(x,y))})),...${JSON.stringify(towns)}];
});
`);
