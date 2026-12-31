'use strict';
// Roads, their widths and parking places for every map, from GeoDanmark.
//   node scripts/bake-roads.cjs fetch <dir> <tokenfile>   sheets round the villages of the first map
//   node scripts/bake-roads.cjs faaborg <dir>             writes assets/road-data.js
//   node scripts/bake-roads.cjs oeresund <dir>            writes assets/oeresund-roads.js
// <dir> holds GeoDanmark GeoPackages in CRS84 (vejmidte, vejkant, parkering).
// The token and the sheets stay outside the repository.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),at=name=>path.join(root,'assets',name+'.js');
const [mode,dir,tokenFile]=process.argv.slice(2);
if(!['fetch','faaborg','oeresund'].includes(mode)||!dir)throw new Error('usage: bake-roads.cjs fetch|faaborg|oeresund <dir> [tokenfile]');
const round=(n,d=1)=>+n.toFixed(d);

// ---- The map and its villages. A village is moved as a whole from its real
// middle to its place in the game; a long road and the Sound's villages are
// placed point by point. ----
function load(map){
 const g={};
 if(map==='oeresund'){require(at('oeresund-data'))(g);const data=g.TackRegionData.oeresund;g.TackRegion={id:map,data,world:data.world};}
 for(const n of ['archipelago','sea-chart'])require(at(n))(g);
 if(map==='oeresund')for(const n of ['archipelago-relief','simulation/terrain'])require(at(n))(g);
 if(map==='oeresund'){g.SeaChart=g.TackRegion.data.chart;g.IslandTowns=g.TackRegion.data.towns;}
 else for(const n of ['sea-depth-data','archipelago-relief','outer-map-data','outer-map','simulation/terrain','island-towns','outer-towns'])require(at(n))(g);
 return g;
}
// The village middles the other extractors were given, read from their source.
function villagePlaces(){
 const text=f=>fs.readFileSync(path.join(__dirname,f),'utf8'),list=(f,name)=>{const t=text(f),a=t.indexOf('const '+name+'=['),from=t.indexOf('[',a);let n=0;for(let i=from;i<t.length;i++){if(t[i]==='[')n++;if(t[i]===']'&&!--n)return Function('return '+t.slice(from,i+1).replace(/select:\(\[x,y\]\)=>[^}]*/,''))();}throw new Error(name+' not found');};
 const out={};
 for(const v of list('extract-island-towns.cjs','VILLAGES'))out[v.id]={x:v.x,y:v.y,radius:v.radius};
 const areas=text('extract-island-towns.cjs');
 for(const m of areas.matchAll(/\{id:'([\w-]+)',(?:kind:'\w+',)?x:(-?\d+),y:(-?\d+),radius:(\d+)/g))out[m[1]]||={x:+m[2],y:+m[3],radius:+m[4]};
 for(const [id,lat,lon,radius] of list('extract-outer-map.cjs','VILLAGES'))out[id]={lat,lon,radius};
 return out;
}
function placements(g,map){
 const A=g.ArchipelagoData,{origin}=A,per=map==='oeresund'?A.metresPerDegree||g.TackRegion.world.metresPerDegree:{east:63703.5624,north:111325};
 const metric=(lon,lat)=>[(lon-origin.lon)*per.east,(lat-origin.lat)*per.north];
 const lonlat=([x,y])=>[origin.lon+x/per.east,origin.lat+y/per.north];
 const warped=p=>{const q=A.fromMetric(...p);return [q.x,q.y];};
 const places=map==='faaborg'?villagePlaces():{};
 const towns=g.IslandTowns.map(town=>{
  const v=places[town.id];
  if(v){
   const centre=v.lat?metric(v.lon,v.lat):[v.x,v.y];
   return {town,centre,radius:v.radius*1.35+60,move:([x,y])=>[town.x+x-centre[0],town.y+y-centre[1]]};
  }
  const real=town.houses.map(h=>{const q=A.toMetric(h[5],h[6]);return [q.x,q.y];});
  return {town,real,move:warped};
 });
 return {metric,lonlat,towns,warped};
}

// ---- GeoPackage. ----
function sheets(metric){
 const {DatabaseSync}=require('node:sqlite');
 const files=[];(function find(d){for(const e of fs.readdirSync(d,{withFileTypes:true}))e.isDirectory()?find(path.join(d,e.name)):/\.gpkg$/.test(e.name)&&files.push(path.join(d,e.name));})(dir);
 const dbs=files.map(f=>new DatabaseSync(f,{readOnly:true}));
 const wkb=(b,o,out)=>{
  const type=b.readUInt32LE(o+1),dim=type>=3000?4:type>=1000?3:2,kind=type%1000;o+=5;
  const points=()=>{const n=b.readUInt32LE(o);o+=4;const line=[];for(let i=0;i<n;i++){line.push(metric(b.readDoubleLE(o),b.readDoubleLE(o+8)));o+=8*dim;}out.push(line);};
  if(kind===2)points();
  else if(kind===3){const n=b.readUInt32LE(o);o+=4;for(let i=0;i<n;i++){const keep=out.length;points();if(i)out.length=keep;}}
  else if(kind===1)o+=8*dim;
  else{const n=b.readUInt32LE(o);o+=4;for(let i=0;i<n;i++)o=wkb(b,o,out);}
  return o;
 };
 return (name,fields=[])=>{
  const seen=new Map();
  for(const db of dbs){
   if(!db.prepare("select 1 from sqlite_master where name=?").get(name))continue;
   const column=db.prepare('select column_name c from gpkg_geometry_columns where table_name=?').get(name).c;
   for(const row of db.prepare(`select id_lokalid id,${[column+' blob',...fields].join(',')} from ${name}`).all()){
    if(!row.blob)continue;
    const blob=Buffer.from(row.blob),envelope=[0,32,48,48,64][(blob[3]>>1)&7],lines=[];wkb(blob,8+envelope,lines);
    seen.set(row.id,{...row,blob:undefined,lines});
   }
  }
  return [...seen.values()].flatMap(r=>r.lines.map(line=>({...r,lines:undefined,line})));
 };
}

// ---- Geometry. ----
const toSegment=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
function grid(cell=25){
 const map=new Map(),k=(i,j)=>i+':'+j;
 return {add(x0,y0,x1,y1,item){for(let i=Math.floor(x0/cell);i<=Math.floor(x1/cell);i++)for(let j=Math.floor(y0/cell);j<=Math.floor(y1/cell);j++){const q=k(i,j);if(!map.has(q))map.set(q,[]);map.get(q).push(item);}},
  near([x,y],r){const out=new Set();for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++)for(let j=Math.floor((y-r)/cell);j<=Math.floor((y+r)/cell);j++)for(const v of map.get(k(i,j))||[])out.add(v);return out;}};
}
const segments=lines=>{const index=grid();for(const line of lines)for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i];index.add(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1]),[a,b]);}return index;};
function simplify(points,tolerance){
 if(points.length<3)return points;
 let far=0,split=0;
 for(let i=1;i<points.length-1;i++){const d=toSegment(points[i],points[0],points.at(-1));if(d>far){far=d;split=i;}}
 if(far<=tolerance)return [points[0],points.at(-1)];
 return [...simplify(points.slice(0,split+1),tolerance),...simplify(points.slice(split),tolerance).slice(1)];
}
const dense=(line,step)=>line.flatMap((a,i)=>{if(!i)return [a];const b=line[i-1],n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/step));return Array.from({length:n},(_,k)=>[b[0]+(a[0]-b[0])*(k+1)/n,b[1]+(a[1]-b[1])*(k+1)/n]);});
const runs=(line,ok)=>{const out=[[]];for(const p of line)if(ok(p))out.at(-1).push(p);else if(out.at(-1).length)out.push([]);return out.filter(r=>r.length>1);};
// Width of the carriageway from the road edges either side of the middle line.
function widthOf(line,edges){
 const found=[];
 const samples=dense(line,6);
 for(let i=0;i<samples.length;i++){
  const p=samples[i],a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/l,(b[0]-a[0])/l];
  const hit=[Infinity,Infinity];
  for(const [c,d] of edges.near(p,10)){
   const ex=d[0]-c[0],ey=d[1]-c[1],det=n[0]*-ey+n[1]*ex;if(Math.abs(det)<1e-6)continue;
   const rx=c[0]-p[0],ry=c[1]-p[1],t=(rx*-ey+ry*ex)/det,u=(n[0]*ry-n[1]*rx)/det;
   if(u<0||u>1||Math.abs(t)>6)continue;
   const side=t<0?0:1;hit[side]=Math.min(hit[side],Math.abs(t));
  }
  if(hit[0]<=6&&hit[1]<=6)found.push(hit[0]+hit[1]);
 }
 found.sort((a,b)=>a-b);
 return found.length>1?found[found.length>>1]:null;
}
// The map cuts its roads at every meeting. They are joined again where two of a
// sort run straight on into each other, so that a road is one band.
function joined(rows){
 const key=p=>Math.round(p[0]*3)+':'+Math.round(p[1]*3),sort=r=>[r.vejkategori,r.trafikart,r.overflade].join();
 const ends=new Map();
 for(const r of rows)for(const end of [0,1]){const k=key(end?r.line.at(-1):r.line[0]);if(!ends.has(k))ends.set(k,[]);ends.get(k).push({r,end});}
 const next=new Map(),heading=({r,end})=>{const l=end?[...r.line].reverse():r.line,a=l[0],b=l.find(p=>Math.hypot(p[0]-a[0],p[1]-a[1])>3)||l.at(-1),d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
 const id=(r,end)=>r.n*2+end;rows.forEach((r,n)=>r.n=n);
 for(const list of ends.values()){
  const pairs=[];
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
   const a=list[i],b=list[j];if(a.r===b.r||sort(a.r)!==sort(b.r))continue;
   const u=heading(a),v=heading(b),straight=u[0]*v[0]+u[1]*v[1];if(straight<-.6||list.length===2)pairs.push([straight,a,b]);
  }
  for(const [,a,b] of pairs.sort((x,y)=>x[0]-y[0]))if(!next.has(id(a.r,a.end))&&!next.has(id(b.r,b.end))){next.set(id(a.r,a.end),b);next.set(id(b.r,b.end),a);}
 }
 const used=new Set(),out=[];
 // Open chains first, from their free ends; then what is left goes round.
 for(const open of [true,false])for(const r of rows)for(const end of [0,1]){
  if(used.has(r)||open&&next.has(id(r,end)))continue;
  let at={r,end},line=[];
  while(at&&!used.has(at.r)){used.add(at.r);const l=at.end?[...at.r.line].reverse():at.r.line;line.push(...(line.length?l.slice(1):l));at=next.get(id(at.r,1-at.end));}
  out.push({...r,line});
 }
 return out;
}
const BY_CLASS={'Gennemfartsrute':6.5,'Fordelingsrute':6,'Anden vej':3.2,'Lille vej':4,'Motorvej':9,'Motortrafikvej':8};
const WIDEST={'Gennemfartsrute':8.5,'Fordelingsrute':7.5,'Anden vej':5,'Lille vej':6,'Motorvej':9,'Motortrafikvej':9};
const lengthOf=l=>l.reduce((n,p,i)=>i?n+Math.hypot(p[0]-l[i-1][0],p[1]-l[i-1][1]):0,0);
function roadsOf(layer){
 const edgeRows=layer('vejkant',['type']);
 const edges=segments(edgeRows.filter(r=>r.type==='Kørevej').map(r=>r.line));
 const all=joined(layer('vejmidte',['vejkategori','trafikart','overflade']));
 const along=r=>/langs vej/.test(r.vejkategori);
 const beside=segments(all.filter(along).map(r=>r.line));
 const measured={n:0,all:0};
 const roads=[];
 for(const r of all){
  if(along(r))continue;
  const car=r.trafikart==='Al færdsel',loose=r.overflade!=='Befæstet';
  let width=car?widthOf(r.line,edges):null;
  if(car){measured.all++;if(width)measured.n++;}
  // Unmeasured yards and drives are narrow, and the short ones are left out.
  if(car&&!width&&r.vejkategori==='Anden vej'&&lengthOf(r.line)<30)continue;
  width=car?Math.max(loose?2.4:2.8,Math.min(WIDEST[r.vejkategori]||7,width??(BY_CLASS[r.vejkategori]||4))):1.6;
  if(!car&&lengthOf(r.line)<8)continue;
  // A cycle track or pavement beside the road, on the side it is mapped.
  let walk=0;
  if(car){
   const samples=dense(r.line,8),count=[0,0];
   for(let i=0;i<samples.length;i++){
    const p=samples[i],a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/l,(b[0]-a[0])/l];
    for(const side of [0,1]){const d=side?1:-1,q=[p[0]+n[0]*d*(width/2+2.5),p[1]+n[1]*d*(width/2+2.5)];if([...beside.near(q,4)].some(([c,e])=>toSegment(q,c,e)<3.2))count[side]++;}
   }
   walk=(count[0]>samples.length*.5?1:0)|(count[1]>samples.length*.5?2:0);
  }
  roads.push({line:r.line,width:round(width),kind:car?(loose?1:0):2,walk,sort:car?r.vejkategori:'sti'});
 }
 // Many parking places are drawn as an edge that is open where one drives in.
 const parking=layer('parkering').map(r=>r.line).filter(l=>l.length>3&&Math.hypot(l[0][0]-l.at(-1)[0],l[0][1]-l.at(-1)[1])<Math.max(3,lengthOf(l)*.25))
  .map(l=>Math.hypot(l[0][0]-l.at(-1)[0],l[0][1]-l.at(-1)[1])<1?l.slice(0,-1):l).filter(l=>Math.abs(areaOf(l))>60);
 return {roads,parking,measured};
}
const areaOf=ring=>ring.reduce((n,p,i)=>{const q=ring[(i+1)%ring.length];return n+p[0]*q[1]-q[0]*p[1];},0)/2;
const flat=points=>points.flatMap(([x,y])=>[round(x),round(y)]);
const centroid=ring=>[ring.reduce((n,p)=>n+p[0],0)/ring.length,ring.reduce((n,p)=>n+p[1],0)/ring.length];

async function fetchSheets(){
 const g=load('faaborg'),{lonlat,towns}=placements(g,'faaborg'),token=fs.readFileSync(tokenFile,'utf8').trim();
 const boxes=towns.map(t=>{
  const points=t.centre?[[t.centre[0]-t.radius,t.centre[1]-t.radius],[t.centre[0]+t.radius,t.centre[1]+t.radius]]:t.real;
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),pad=t.centre?0:220;
  return [...lonlat([Math.min(...xs)-pad,Math.min(...ys)-pad]),...lonlat([Math.max(...xs)+pad,Math.max(...ys)+pad])].map(v=>+v.toFixed(5));
 });
 const area=([a,b,c,d])=>(c-a)*63700*(d-b)*111325;
 const batches=[[]];let sum=0;
 for(const bbox of boxes){if(sum+area(bbox)>9e6){batches.push([]);sum=0;}sum+=area(bbox);batches.at(-1).push({bbox,crs:'CRS84'});}
 const server='https://download.dataforsyningen.dk',headers={Authorization:'Bearer '+token};
 fs.mkdirSync(dir,{recursive:true});
 for(const [n,list] of batches.entries()){
  const start=await(await fetch(server+'/processes/danmarks-geografi---geodanmark:a2c2f901/execution',{method:'POST',headers:{...headers,'Content-Type':'application/json',Prefer:'respond-async'},body:JSON.stringify({inputs:{area:list,outputCrs:'CRS84'}})})).json();
  if(!start.jobID)throw new Error('no job: '+JSON.stringify(start).slice(0,400));
  let job;do{await new Promise(r=>setTimeout(r,5000));job=await(await fetch(server+'/jobs/'+start.jobID,{headers})).json();}while(['accepted','running'].includes(job.status));
  const result=await(await fetch(server+'/jobs/'+start.jobID+'/results',{headers})).json();
  const links=[];(function walk(v){if(v&&typeof v==='object'){if(typeof v.href==='string')links.push(v.href);Object.values(v).forEach(walk);}})(result);
  if(!links.length)throw new Error('no files: '+job.status+' '+JSON.stringify(result).slice(0,400));
  for(const [i,href] of links.entries()){const body=Buffer.from(await(await fetch(href)).arrayBuffer());fs.writeFileSync(path.join(dir,`sheet-${n}-${i}${/\.zip/i.test(href)?'.zip':'.gpkg'}`),body);}
  console.log('batch',n,list.length,'boxes',links.length,'files');
 }
}

function bake(map){
 const g=load(map),{metric,towns,warped}=placements(g,map),layer=sheets(metric),{roads,parking,measured}=roadsOf(layer);
 const world=g.SailingWorld;
 const ports=g.SeaChart.ports.filter(p=>p.cx!==undefined);
 const onQuay=([x,y])=>ports.some(p=>Math.hypot(x-p.cx,y-p.cy)<p.radius+(map==='faaborg'?15:4));
 const dry=p=>!world||world.sample(...p).distance<-3;
 const out={towns:{},ports:{}};
 // A village moved as a whole is fitted to the map's own buildings, so that
 // the roads meet the houses where its middle was once given a little otherwise.
 const houses=grid(50);for(const {line} of layer('bygning')){const c=centroid(line);houses.add(c[0],c[1],c[0],c[1],c);}
 const median=list=>list.sort((a,b)=>a-b)[list.length>>1];
 for(const t of towns){
  if(!t.centre)continue;
  const {town,centre}=t;let dx=0,dy=0;
  const hits=(u,v,r)=>town.houses.reduce((n,h)=>{const p=[centre[0]+h[5]-town.x+u,centre[1]+h[6]-town.y+v];for(const c of houses.near(p,r))if(Math.hypot(c[0]-p[0],c[1]-p[1])<r)return n+1;return n;},0);
  // Where few houses stand on a building, look much further.
  if(hits(0,0,5)<town.houses.length*.5){let best=hits(0,0,5);for(let u=-300;u<=300;u+=3)for(let v=-300;v<=300;v+=3){const n=hits(u,v,4);if(n>best*1.3&&n>10){best=n;dx=u;dy=v;}}}
  for(const reach of [30,12,5]){
   const off=[];
   for(const h of town.houses){const p=[centre[0]+h[5]-town.x+dx,centre[1]+h[6]-town.y+dy];let best=reach,found;for(const c of houses.near(p,reach)){const d=Math.hypot(c[0]-p[0],c[1]-p[1]);if(d<best){best=d;found=c;}}if(found)off.push([found[0]-p[0],found[1]-p[1]]);}
   if(off.length>4){dx+=median(off.map(o=>o[0]));dy+=median(off.map(o=>o[1]));}
  }
  t.centre=[centre[0]+dx,centre[1]+dy];t.move=([x,y])=>[town.x+x-t.centre[0],town.y+y-t.centre[1]];
  const hit=town.houses.filter(h=>{const p=[t.centre[0]+h[5]-town.x,t.centre[1]+h[6]-town.y];return [...houses.near(p,4)].some(c=>Math.hypot(c[0]-p[0],c[1]-p[1])<4);}).length;
  console.log(town.id,'fitted',round(dx),round(dy),'houses on a building',hit+'/'+town.houses.length);
 }
 const index=grid(100);
 for(const r of roads){const xs=r.line.map(p=>p[0]),ys=r.line.map(p=>p[1]);r.box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];index.add(...r.box,r);}
 // Who a road belongs to: a village takes what lies within its real reach; a
 // point-by-point village what lies near its houses, each stretch once.
 const taken=new Map();
 for(const t of towns){
  // Near the village's middle, or near its houses; each stretch once.
  const limit=map==='faaborg'?180:110;
  let mid,reach,close;
  if(t.centre){mid=t.centre;reach=t.radius;close=p=>Math.hypot(p[0]-mid[0],p[1]-mid[1])<reach;}
  else{
   const houses=grid(100);for(const p of t.real)houses.add(p[0],p[1],p[0],p[1],p);
   const xs=t.real.map(p=>p[0]),ys=t.real.map(p=>p[1]);mid=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];reach=Math.hypot(Math.max(...xs)-mid[0],Math.max(...ys)-mid[1])+limit;
   close=(p,far=limit)=>[...houses.near(p,far)].some(h=>Math.hypot(h[0]-p[0],h[1]-p[1])<far);
  }
  // Where a long road is drawn four times shorter than it is, its houses keep
  // their size: only the through road and the streets right at the houses fit,
  // and drives and paths would only be a tangle.
  const tight=!t.centre&&g.ArchipelagoData.horizontalScale<1&&map==='faaborg';
  const farthest=r=>!tight?limit:/^(sti|Anden vej)$/.test(r.sort)?0:r.sort==='Lille vej'?45:limit;
  const mine=[...index.near(mid,reach)].flatMap(r=>{
   // Villages moved as a whole each have their own copy of a road.
   if(!t.centre&&!taken.has(r))taken.set(r,new Set());const used=t.centre?new Set():taken.get(r),points=dense(r.line,6);
   const far=farthest(r),ok=points.map((p,i)=>far>0&&!used.has(i)&&close(p,far));
   ok.forEach((v,i)=>{if(v)used.add(i);});
   // Stretches meet: take one point beyond each end.
   return runs(points.map((p,i)=>[p,ok[i]||ok[i-1]||ok[i+1]]),q=>q[1]).map(run=>({...r,line:run.map(q=>q[0])}));
  });
  const list=[];
  for(const r of mine)for(const part of runs(r.line.map(t.move),p=>dry(p)&&!onQuay(p))){
   const line=simplify(part,.5);if(line.length<2)continue;
   list.push([r.width,r.kind,r.walk,...flat(line)]);
  }
  const paved=[];
  for(const ring of parking){
   const c=centroid(ring);
   if(t.centre?Math.hypot(c[0]-t.centre[0],c[1]-t.centre[1])>t.radius:!t.real.some(h=>Math.hypot(h[0]-c[0],h[1]-c[1])<50))continue;
   // A parking place keeps its true size about its moved middle.
   const [u,v]=t.move(c),moved=simplify(ring,.6).map(p=>[u+p[0]-c[0],v+p[1]-c[1]]);
   if(moved.length>2&&Math.abs(areaOf(moved))>40&&moved.every(p=>dry(p)&&!onQuay(p)))paved.push(flat(moved));
  }
  if(list.length||paved.length)out.towns[t.town.id]={roads:list,paved};
 }
 // The Sound's harbours were charted with every street five metres wide.
 if(map==='oeresund')for(const port of g.SeaChart.ports){
  if(!port.roads?.length)continue;
  const local=([x,y])=>[x-port.cx,y-port.cy],inside=p=>Math.hypot(...local(p))<port.radius;
  const list=[];
  for(const r of roads){if(r.kind===2)continue;const line=r.line.map(warped);if(!line.some(inside))continue;list.push([r.width,...flat(simplify(line,.8).map(local))]);}
  const lots=[];for(const ring of parking){const c=centroid(ring),q=warped(c);if(!inside(q))continue;const moved=simplify(ring,.6).map(p=>local([q[0]+p[0]-c[0],q[1]+p[1]-c[1]]));if(moved.length>2)lots.push(flat(moved));}
  out.ports[port.id]={roads:list,parking:lots};
 }
 const name=map==='faaborg'?'road-data':'oeresund-roads';
 fs.writeFileSync(at(name),`/* Roads, their widths, pavements and parking places: © GeoDanmark
 * (Klimadatastyrelsen and the municipalities), CC BY 4.0. Game metres.
 * Village roads are [width, kind (0 tarmac, 1 gravel, 2 path), pavement (1 left,
 * 2 right), x, y, ...]. Generated by scripts/bake-roads.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
(g.TackRoadData||={}).${map}=${JSON.stringify(out)};
});
`);
 const count=Object.values(out.towns).reduce((n,t)=>n+t.roads.length,0);
 console.log(map,'towns',Object.keys(out.towns).length,'roads',count,'parking',Object.values(out.towns).reduce((n,t)=>n+t.paved.length,0),'ports',Object.keys(out.ports).length,'width measured',measured.n+'/'+measured.all,'bytes',fs.statSync(at(name)).size);
}
if(mode==='fetch')fetchSheets().catch(e=>{console.error(e.message);process.exit(1);});else bake(mode);
