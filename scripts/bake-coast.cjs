'use strict';
// node scripts/bake-coast.cjs <geodk-dir> <osm.json> <out.js> [region]
// What the shore is made of, for assets/coast.js. <geodk-dir> holds GeoPackage
// files in CRS84 from Dataforsyningen's Download-API (process
// danmarks-geografi---geodanmark) along the coast; <osm.json> is Overpass JSON
// ("out body geom") with natural=beach|sand|shingle|bare_rock|rock|cliff|wetland
// and man_made=breakwater|groyne. Coordinates are written as metres from the
// origin of the map's own region, so the same script serves every map.
// Without a region it is South Funen (<out.js> assets/coast-data.js); otherwise
// the origin is read from assets/<region>-data.js (<out.js> assets/<region>-coast.js,
// loaded by one script tag before assets/coast.js).
// © GeoDanmark, Klimadatastyrelsen and the municipalities, CC BY 4.0.
// © OpenStreetMap contributors, ODbL 1.0. Needs Node 22.5 or later.
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..');
const [dir,osmFile,out,region]=process.argv.slice(2);
if(!out)throw Error('Usage: bake-coast.cjs <geodk-dir> <osm.json> <out.js> [region]');
let origin={lat:55.09265,lon:10.24020},perDegree={east:63703.5624,north:111325};
if(region){
 const g={};require(path.join(root,'assets',region+'-data.js'))(g);
 const world=g.TackRegionData[region].world;origin=world.origin;perDegree=world.metresPerDegree;
}
const metric=([lon,lat])=>[(lon-origin.lon)*perDegree.east,(lat-origin.lat)*perDegree.north];

// GeoPackage geometry to a list of parts, each a list of [lon,lat].
function parts(blob){
 const b=Buffer.from(blob),list=[];
 let o=8+[0,32,48,48,64][(b[3]>>1)&7];
 (function read(){
  const le=b[o]===1;o++;
  const u32=()=>{const v=le?b.readUInt32LE(o):b.readUInt32BE(o);o+=4;return v;};
  const code=u32(),type=code%1000,dims=2+([0,1,1,2][Math.floor(code/1000)]||0);
  const point=()=>{const p=le?[b.readDoubleLE(o),b.readDoubleLE(o+8)]:[b.readDoubleBE(o),b.readDoubleBE(o+8)];o+=8*dims;return p;};
  const line=()=>Array.from({length:u32()},point);
  if(type===1)list.push([point()]);
  else if(type===2)list.push(line());
  else if(type===3){const rings=Array.from({length:u32()},line);list.push(rings[0]);}
  else for(let n=u32();n>0;n--)read();
 })();
 return list;
}
const seen=new Set();
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.gpkg')).sort().map(f=>new DatabaseSync(path.join(dir,f),{readOnly:true}));
function layer(name,extra=''){
 const found=[];
 for(const db of files){
  const column=db.prepare('select column_name from gpkg_geometry_columns where table_name=?').get(name)?.column_name;
  if(!column)continue;
  for(const row of db.prepare(`select "${column}" as g,id_lokalid as id${extra} from "${name}"`).all()){
   if(!row.g||seen.has(name+row.id))continue;
   seen.add(name+row.id);
   for(const part of parts(row.g))found.push({...row,points:part.map(metric)});
  }
 }
 return found;
}
// The coast itself: a thing counts only if it is near it.
const osm=JSON.parse(fs.readFileSync(osmFile,'utf8')).elements;
const coastLines=layer('kyst').map(f=>f.points);
const cells=new Map(),CELL=100;
for(const line of coastLines)for(let i=1;i<line.length;i++){
 const [a,b]=[line[i-1],line[i]],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/20)||1;
 for(let k=0;k<=n;k++){const p=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],key=Math.floor(p[0]/CELL)+':'+Math.floor(p[1]/CELL);
  if(!cells.has(key))cells.set(key,[]);cells.get(key).push(p);}
}
function fromCoast([x,y],most){
 let best=most*most;const reach=Math.ceil(most/CELL),i=Math.floor(x/CELL),j=Math.floor(y/CELL);
 for(let a=-reach;a<=reach;a++)for(let b=-reach;b<=reach;b++)for(const p of cells.get((i+a)+':'+(j+b))||[])best=Math.min(best,(p[0]-x)**2+(p[1]-y)**2);
 return Math.sqrt(best);
}
const away=([x,y],[a,b],[u,v])=>{const dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a-t*dx,y-b-t*dy);};
function simplify(points,tolerance){
 if(points.length<3)return points;
 let far=0,index=0;
 for(let i=1;i<points.length-1;i++){const d=away(points[i],points[0],points.at(-1));if(d>far){far=d;index=i;}}
 if(far<=tolerance)return [points[0],points.at(-1)];
 return [...simplify(points.slice(0,index+1),tolerance).slice(0,-1),...simplify(points.slice(index),tolerance)];
}
// Metres, packed as steps.
const pack=points=>{let x=0,y=0;return points.flatMap(p=>{const a=Math.round(p[0]),b=Math.round(p[1]),step=[a-x,b-y];x=a;y=b;return step;});};

const kinds={sand:[],shingle:[],stone:[],reed:[],cliff:[],mole:[]};
const add=(kind,points,near=120)=>{if(points.length>1&&points.some(p=>fromCoast(p,near)<near))kinds[kind].push(pack(simplify(points,2.5)));};
for(const e of osm){
 const t=e.tags||{},lines=e.geometry?[e.geometry]:(e.members||[]).filter(m=>m.geometry&&m.role!=='inner').map(m=>m.geometry);
 const kind=t.man_made==='breakwater'||t.man_made==='groyne'?'mole':
  t.natural==='beach'||t.natural==='sand'?/pebble|shingle|gravel|stone/.test(t.surface||'')?'shingle':'sand':
  t.natural==='shingle'?'shingle':t.natural==='bare_rock'||t.natural==='rock'?'stone':t.natural==='cliff'?'cliff':
  t.natural==='wetland'&&!/bog|fen|wet_meadow/.test(t.wetland||'')?'reed':null;
 if(kind)for(const g of lines)add(kind,g.map(p=>metric([p.lon,p.lat])),kind==='mole'?150:40);
}
for(const f of layer('hoefde'))add('mole',f.points);
for(const f of layer('sandklit'))add('sand',f.points,60);
for(const f of layer('vaadomraade'))add('reed',f.points,30);
for(const f of layer('skraent',',skraenttype'))if(f.skraenttype==='Bund')add('cliff',f.points,18);

// Trees that stand by the water.
const trees=[];
for(const name of ['trae','traegruppe'])for(const f of layer(name)){
 const p=f.points;
 if(p.length===1){if(fromCoast(p[0],60)<60)trees.push(p[0]);continue;}
 // A group is a line or an outline of crowns: one tree every seven metres.
 for(let i=1;i<p.length;i++){const n=Math.ceil(Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])/7)||1;
  for(let k=0;k<n;k++){const q=[p[i-1][0]+(p[i][0]-p[i-1][0])*k/n,p[i-1][1]+(p[i][1]-p[i-1][1])*k/n];if(fromCoast(q,60)<60)trees.push(q);}}
}
// Houses and boat sheds by the water, as [east,north,length,width,degrees].
const houses=[];
for(const f of layer('bygning',',bygningstype')){
 let p=f.points;if(p.length<4)continue;
 const c=[p.reduce((n,q)=>n+q[0],0)/p.length,p.reduce((n,q)=>n+q[1],0)/p.length];
 if(f.bygningstype!=='Bygning'||fromCoast(c,70)>=70)continue;
 // The box along the longest wall.
 let long=0,angle=0;
 for(let i=1;i<p.length;i++){const d=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);if(d>long){long=d;angle=Math.atan2(p[i][1]-p[i-1][1],p[i][0]-p[i-1][0]);}}
 const cos=Math.cos(angle),sin=Math.sin(angle),u=p.map(q=>(q[0]-c[0])*cos+(q[1]-c[1])*sin),v=p.map(q=>(q[1]-c[1])*cos-(q[0]-c[0])*sin);
 let length=Math.max(...u)-Math.min(...u),width=Math.max(...v)-Math.min(...v);
 if(width>length){[length,width]=[width,length];angle+=Math.PI/2;}
 if(length<3||length>60||width<2.4)continue;
 houses.push([Math.round(c[0]),Math.round(c[1]),Math.round(length*2)/2,Math.round(width*2)/2,Math.round(angle*180/Math.PI)]);
}
const data={...kinds,trees:pack(trees),houses};
const body=JSON.stringify(data);
fs.writeFileSync(out,`/* What the shore is made of. Made by scripts/bake-coast.cjs; do not edit.
 * © GeoDanmark, Klimadatastyrelsen and the municipalities, CC BY 4.0.
 * © OpenStreetMap contributors, ODbL 1.0. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
(g.TackCoast||(g.TackCoast={})).${region||'faaborg'}=${body};
});
`);
console.log(Object.fromEntries(Object.entries(kinds).map(([k,v])=>[k,v.length])),'trees',trees.length,'houses',houses.length,(body.length/1024).toFixed(0)+' KB');
