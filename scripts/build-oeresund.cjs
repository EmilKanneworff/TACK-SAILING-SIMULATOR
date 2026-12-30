'use strict';
// node --max-old-space-size=8000 scripts/build-oeresund.cjs <data folder>
// Writes assets/oeresund-data.js, the map from Rungsted to Helsingør with Ven and the Swedish coast.
// True size: one game metre is one metre.
// The folder holds: gd*.gpkg (GeoDanmark from Dataforsyningen, CRS84, strip along the Danish coast),
// heights-*.json ([lon,lat,metres] from GeoDanmark's road and slope lines inland), glo30/*.tif
// (Copernicus GLO-30, where GeoDanmark has no heights), ddm.tiff (Danmarks Dybdemodel), emodnet.tiff
// (depths where the Danish model has none), osm.json, osm-kyst.json and osm-se.json (Overpass "out body
// geom": only what GeoDanmark does not hold or cover), osm-broer.json (canals and bridges at Helsingborg).
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {readTiff,sampler}=require('./bake-sea-depth.cjs');
const root=path.resolve(__dirname,'..'),dir=process.argv[2];
if(!dir)throw Error('Usage: build-oeresund.cjs <data folder>');
const round=(n,d=1)=>+n.toFixed(d),hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
const origin={lat:55.965,lon:12.62},metresPerDegree={east:62300,north:111340};
const metric=(lon,lat)=>[(lon-origin.lon)*metresPerDegree.east,(lat-origin.lat)*metresPerDegree.north];
const at=(lat,lon)=>metric(lon,lat);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const toSegment=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
// Segments in 50 m squares, for "how near is a line".
function index(lines){
 const cells=new Map(),key=(i,j)=>i+':'+j;
 for(const line of lines)for(let k=1;k<line.length;k++){
  const a=line[k-1],b=line[k];
  for(let i=Math.floor((Math.min(a[0],b[0])-20)/50);i<=Math.floor((Math.max(a[0],b[0])+20)/50);i++)
   for(let j=Math.floor((Math.min(a[1],b[1])-20)/50);j<=Math.floor((Math.max(a[1],b[1])+20)/50);j++){
    const id=key(i,j);if(!cells.has(id))cells.set(id,[]);cells.get(id).push([a,b]);
   }
 }
 return (p,reach)=>(cells.get(key(Math.floor(p[0]/50),Math.floor(p[1]/50)))||[]).some(([a,b])=>toSegment(p,a,b)<reach);
}
function simplify(points,tolerance){
 if(points.length<3)return points;
 let far=0,split=0;
 for(let i=1;i<points.length-1;i++){const d=toSegment(points[i],points[0],points.at(-1));if(d>far){far=d;split=i;}}
 if(far<=tolerance)return [points[0],points.at(-1)];
 return [...simplify(points.slice(0,split+1),tolerance).slice(0,-1),...simplify(points.slice(split),tolerance)];
}
const length=line=>line.slice(1).reduce((n,p,i)=>n+dist(p,line[i]),0);
const area=ring=>ring.reduce((n,p,i)=>{const q=ring[(i+1)%ring.length];return n+p[0]*q[1]-q[0]*p[1];},0)/2;
const inside=(p,ring)=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(a[1]>p[1]!==b[1]>p[1]&&p[0]<a[0]+(p[1]-a[1])/(b[1]-a[1])*(b[0]-a[0]))hit=!hit;}return hit;};
const middle=ring=>{const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];};

// ---- GeoDanmark ----
function wkb(b,o){
 const type=b.readUInt32LE(o+1),dim=2+(Math.floor(type/1000)===3?2:Math.floor(type/1000)?1:0),kind=type%1000;o+=5;
 const points=()=>{const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){const p=metric(b.readDoubleLE(o),b.readDoubleLE(o+8));if(dim>2){const z=b.readDoubleLE(o+16);if(z>-5&&z<200)p.push(z);}out.push(p);o+=8*dim;}return out;};
 if(kind===2)return [[points()],o];
 if(kind===3){const n=b.readUInt32LE(o);o+=4;const rings=[];for(let i=0;i<n;i++)rings.push(points());rings[0].holes=rings.slice(1);return [[rings[0]],o];}
 if(kind===1)return [[],o+8*dim];
 const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){const [g,next]=wkb(b,o);out.push(...g);o=next;}return [out,o];
}
const sheets=fs.readdirSync(dir).filter(f=>/^gd(x-)?[\d_]*\.gpkg$/.test(f)).map(f=>new DatabaseSync(path.join(dir,f),{readOnly:true}));
function layer(name){
 const seen=new Map();
 for(const db of sheets)for(const row of db.prepare('select id_lokalid id,geometri blob from '+name).all()){
  const blob=Buffer.from(row.blob),envelope=[0,32,48,48,64][(blob[3]>>1)&7];
  seen.set(row.id,wkb(blob,8+envelope)[0]);
 }
 return [...seen].flatMap(([id,parts])=>parts.map(line=>({id,line})));
}

// ---- OpenStreetMap, where GeoDanmark has no coast, no pontoon name or no ground ----
const read=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8')).elements;
const osm=[...new Map([...read('osm.json'),...read('osm-kyst.json'),...read('osm-se.json').filter(e=>e.tags?.man_made)].map(e=>[e.type+e.id,e])).values()],swedish=read('osm-se.json');
const geometry=e=>e.geometry.map(g=>metric(g.lon,g.lat));
const closedWay=e=>e.nodes?e.nodes[0]===e.nodes.at(-1):dist(geometry(e)[0],geometry(e).at(-1))<.5;
function stitch(lines){
 const open=lines.map(l=>[...l]),out=[];
 while(open.length){
  let chain=open.shift();
  for(let grew=true;grew;){
   grew=false;
   for(let i=0;i<open.length;i++){
    if(dist(chain.at(-1),open[i][0])<1.5)chain=[...chain,...open.splice(i,1)[0].slice(1)];
    else if(dist(open[i].at(-1),chain[0])<1.5)chain=[...open.splice(i,1)[0],...chain.slice(1)];
    else continue;
    grew=true;break;
   }
  }
  out.push(chain);
 }
 return out;
}

// ---- The harbours: where the quays are level and the basins dredged. ----
const HARBOURS=[
 // id, name, lat, lon, radius of the zone, deepest the dredged bed reaches
 ['rungsted-havn','Rungsted',55.8847,12.5462,330],
 ['nivaa-havn','Nivå',55.9398,12.5281,210],
 ['sletten-havn','Sletten',55.9536,12.5369,140],
 ['humlebaek-havn','Humlebæk',55.9710,12.5462,170],
 ['espergaerde-havn','Espergærde',55.9924,12.5624,170],
 ['snekkersten-havn','Snekkersten',56.0079,12.5889,170],
 ['helsingoer','Helsingør',56.0385,12.6175,680],
 ['baeckviken','Bäckviken',55.9032,12.7222,240],
 ['kyrkbacken','Kyrkbacken',55.9098,12.6735,240],
 ['norreborg','Norreborg',55.9201,12.6975,200],
 ['helsingborg-norra','Helsingborg Norra Hamnen',56.0492,12.6856,380],
 ['helsingborg-soedra','Helsingborg Södra Hamnen',56.0426,12.6921,380],
 ['raa','Råå',55.9903,12.7403,320],
 ['aalabodarna','Ålabodarna',55.9398,12.7724,220]
];
// `keep`: how far from the middle the dredged bed holds before the surveyed depths take over.
const zones=HARBOURS.map(([id,name,lat,lon,inner])=>{const [x,y]=at(lat,lon);return {id,name,x:round(x),y:round(y),inner,outer:inner+400,deck:1.4,depth:4,keep:Math.round(inner*.75)};});
// Three parts of Helsingør share its zone, each drawn as a harbour of its own.
const PORTS=[...zones.filter(z=>z.id!=='helsingoer').map(z=>({id:z.id,name:z.name,x:z.x,y:z.y,radius:z.inner,zone:z})),
 ...[['helsingoer-nordhavn','Helsingør Nordhavn',56.0428,12.6178,230],['helsingoer-havn','Helsingør Havn',56.0342,12.6163,320],['kronborg','Kronborg',56.0390,12.6213,270]]
  .map(([id,name,lat,lon,radius])=>{const [x,y]=at(lat,lon);return {id,name,x,y,radius,zone:zones[6]};})];
const inZone=(p,pad=0)=>zones.some(z=>Math.hypot(p[0]-z.x,p[1]-z.y)<z.inner+pad);

// ---- Coast. OpenStreetMap's line holds it together; on the Danish side every point
// of it is moved onto GeoDanmark's coast or quay line, where one runs close by. ----
const gdLines=[...layer('kyst'),...layer('havn')].map(k=>k.line);
function nearest(lines){
 const cells=new Map(),SIZE=50;
 for(const line of lines)for(let k=1;k<line.length;k++){
  const a=line[k-1],b=line[k];
  for(let i=Math.floor((Math.min(a[0],b[0])-25)/SIZE);i<=Math.floor((Math.max(a[0],b[0])+25)/SIZE);i++)
   for(let j=Math.floor((Math.min(a[1],b[1])-25)/SIZE);j<=Math.floor((Math.max(a[1],b[1])+25)/SIZE);j++){
    const id=i+':'+j;if(!cells.has(id))cells.set(id,[]);cells.get(id).push([a,b]);
   }
 }
 return (p,reach)=>{
  let best=null,far=reach;
  for(const [a,b] of cells.get(Math.floor(p[0]/SIZE)+':'+Math.floor(p[1]/SIZE))||[]){
   const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1))),q=[a[0]+t*dx,a[1]+t*dy],d=dist(p,q);
   if(d<far){far=d;best=q;}
  }
  return best&&{point:best,moved:far};
 };
}
const onGd=nearest(gdLines),snap={onIt:0,total:0,sum:0,max:0};
const densify=(line,step)=>line.flatMap((a,i)=>{const b=line[i+1];if(!b)return [a];const n=Math.ceil(dist(a,b)/step)||1;return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);});
const preferGeoDanmark=chain=>densify(chain,4).map(p=>{
 snap.total++;const hit=onGd(p,inZone(p,30)?8:20);
 if(!hit)return p;
 snap.onIt++;snap.sum+=hit.moved;snap.max=Math.max(snap.max,hit.moved);
 return hit.point;
});
const coast=stitch(osm.filter(e=>e.tags?.natural==='coastline').map(geometry));
const LAT=[at(55.848,0)[1],at(56.092,0)[1]],LON=[metric(12.42,0)[0],metric(12.858,0)[0]];
const within=p=>p[1]>=LAT[0]&&p[1]<=LAT[1]&&p[0]>LON[0]&&p[0]<LON[1];
const rings=[],open=[];
for(const chain of coast){
 if(dist(chain[0],chain.at(-1))<1.5&&chain.every(within)){rings.push(chain.slice(0,-1));continue;}
 let run=[];const runs=[run];
 for(const p of chain){if(within(p))run.push(p);else if(run.length)runs.push(run=[]);}
 open.push(...runs.filter(r=>length(r)>2000));
}
const sound=metric(12.66,0)[0];
const mainland=(side,name)=>{
 const runs=open.filter(r=>(middle(r)[0]<sound)===(side<0)).sort((a,b)=>length(b)-length(a));
 if(!runs.length)throw Error('No coast for '+name);
 const line=runs[0],edge=side<0?metric(12.43,0)[0]:metric(12.86,0)[0],end=line.at(-1),start=line[0];
 return [...(side<0?preferGeoDanmark(line):line),[edge,end[1]],[edge,start[1]]];
};
// Fine in the harbours, a little coarser between them.
function outline(points){
 const out=[];
 for(let i=0;i<points.length;){
  const fine=inZone(points[i],60);let j=i+1;
  while(j<points.length&&inZone(points[j],60)===fine)j++;
  out.push(...simplify(points.slice(i,Math.min(points.length,j+1)),fine?.3:1.5).slice(0,j<points.length?-1:undefined));
  i=j;
 }
 return out.filter((p,i,list)=>!i||dist(p,list[i-1])>.6);
}
const venAt=at(55.908,12.70);
const lands=[
 {id:'sjaelland',name:'Sjælland',mainland:true,hill:5,forest:.25,metric:outline(mainland(-1,'Zealand'))},
 {id:'skaane',name:'Skåne',mainland:true,hill:8,forest:.15,metric:outline(mainland(1,'Scania'))},
 ...rings.filter(r=>Math.abs(area(r))>150).map((r,i)=>{
  const ven=inside(venAt,r);
  return {id:ven?'ven':'holm-'+i,name:ven?'Ven':'',hill:ven?20:2,forest:.06,metric:outline(r)};
 })
];
// ---- Canals that the coastline leaves out: cut through the land between their two mouths. ----
const extra=read('osm-broer.json').filter(e=>e.geometry);
const nearOn=(ring,p)=>ring.reduce((best,a,i)=>{const b=ring[(i+1)%ring.length],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1))),q=[a[0]+t*dx,a[1]+t*dy],d=dist(p,q);return d<best.d?{d,i,t,q}:best;},{d:Infinity});
// `banks` are the two sides of the canal, each from one mouth to the other.
function cut(ring,[a,b]){
 const ends=[a[0],a.at(-1),b[0],b.at(-1)].map((p,k)=>({k,...nearOn(ring,p)}));
 if(ends.some(e=>e.d>6))throw Error('A canal mouth is off the shore');
 const marks=[...ends].sort((m,n)=>m.i-n.i||m.t-n.t),n=ring.length;
 const arc=(from,to)=>{const out=[from.q];for(let i=(from.i+1)%n,left=(to.i-from.i+n)%n||(to.t<from.t?n:0);left--;i=(i+1)%n)out.push(ring[i]);out.push(to.q);return out;};
 const pieces=[];
 for(let k=0;k<4;k++){
  const from=marks[k],to=marks[(k+1)%4],bank=[a,b].find((_,s)=>Math.floor(from.k/2)===s&&Math.floor(to.k/2)===s);
  // A stretch between two ends of the same bank is closed by that bank; the others are the mouths.
  if(bank)pieces.push([...arc(from,to),...(to.k%2?[...bank].reverse():bank).slice(1,-1)]);
 }
 if(pieces.length!==2)throw Error('A canal does not split its land in two');
 return pieces.sort((x,y)=>Math.abs(area(y))-Math.abs(area(x)));
}
const oceanhamnen=extra.find(e=>e.id===1076639371);
{
 const p=geometry(oceanhamnen).slice(0,-1),skaane=lands.find(l=>l.id==='skaane');
 const [main,pier]=cut(skaane.metric,[p.slice(0,8),p.slice(8,14)]);
 skaane.metric=main;
 lands.push({id:'oceanpiren',name:'',hill:2,forest:0,metric:pier});
}
// Harbours whose shore is stone quay all the way round, though no jetty line says so.
const QUAYED=['helsingborg-soedra'];

// Quays: the edges in a harbour that a jetty line or a mole of either source runs along.
const gdHarbour=layer('havn'),gdBridges=layer('badebaadebro');
const osmMoles=osm.filter(e=>e.type==='way'&&e.tags?.man_made==='breakwater').map(e=>({id:e.id,line:geometry(e),closed:closedWay(e)}));
const osmPiers=osm.filter(e=>e.type==='way'&&e.tags?.man_made==='pier').map(e=>({id:e.id,line:geometry(e),closed:closedWay(e)}));
const built=index([...gdHarbour.map(h=>h.line),...osmMoles.map(m=>m.line),...osmPiers.map(m=>m.line)]);
for(const land of lands){
 const p=land.metric,quays=[];
 for(let i=1;i<p.length;i++){
  const a=p[i-1],b=p[i],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  if(!inZone(mid)||!zones.some(z=>QUAYED.includes(z.id)&&Math.hypot(mid[0]-z.x,mid[1]-z.y)<z.inner)&&!(built(a,3.5)&&built(mid,3.5)&&built(b,3.5)))continue;
  if(quays.length&&quays.at(-1)[1]===i-1)quays.at(-1)[1]=i;else quays.push([i-1,i]);
 }
 if(quays.length)land.quays=quays;
}

// ---- The warp needs the zones first; everything after is in game metres. ----
const landmark=(id,name,lat,lon,kind='town')=>{const [x,y]=at(lat,lon);return {id,name,kind,x:round(x),y:round(y)};};
const BOX={minX:metric(12.45,0)[0],maxX:metric(12.835,0)[0],minY:at(55.858,0)[1],maxY:at(56.082,0)[1]};
// Whole cells of the wind's and the depths' grids.
const spread=m=>{const whole=(n,f)=>f(n/160)*160;return {minX:whole(BOX.minX-m,Math.floor),maxX:whole(BOX.maxX+m,Math.ceil),minY:whole(BOX.minY-m,Math.floor),maxY:whole(BOX.maxY+m,Math.ceil)};};
const world={id:'oeresund',version:'oeresund-draft-2',origin,metresPerDegree,horizontalScale:1,
 // Coarser grids than South Funen's: the sea here is 25 km across.
 cell:{depth:40,wind:80},
 zones:zones.map(({id,x,y,inner,outer,deck,depth,keep})=>({id,x,y,inner,outer,deck,depth,keep})),growths:[],
 bounds:spread(0),fieldBounds:spread(500),
 spawn:at(56.030,12.628).map(n=>round(n)),roads:[],
 lands:lands.map(({metric:points,...l})=>({...l,points:points.map(p=>p.map(n=>round(n)))})),
 landmarks:[landmark('rungsted','Rungsted',55.8875,12.536),landmark('nivaa','Nivå',55.936,12.508),landmark('sletten','Sletten',55.954,12.53),
  landmark('humlebaek','Humlebæk',55.963,12.533),landmark('espergaerde','Espergærde',55.991,12.553),landmark('snekkersten','Snekkersten',56.01,12.58),
  landmark('helsingoer','Helsingør',56.034,12.608),landmark('kronborg','Kronborg',56.0390,12.6218),landmark('helsingborg','Helsingborg',56.047,12.697),
  landmark('ven','Ven',55.908,12.70,'island'),landmark('sankt-ibb','Sankt Ibb',55.903,12.677),landmark('baeckviken','Bäckviken',55.904,12.722)]
};
const scope={TackRegion:{world}};
require(path.join(root,'assets/archipelago.js'))(scope);
const map=scope.ArchipelagoData;
const game=(p,d=2)=>{const q=map.fromMetric(...p);return [round(q.x,d),round(q.y,d)];};
const shore=map.lands.map(l=>l.points.map(p=>[p.x,p.y]));
const onLand=(p,margin=0)=>shore.some((ring,i)=>inside(p,ring));

// ---- Heights. GeoDanmark's lines carry their height; Copernicus GLO-30 elsewhere. ----
const RELIEF=50,field=map.fieldBounds,wide_=Math.ceil((field.maxX-field.minX)/RELIEF)+1,high_=Math.ceil((field.maxY-field.minY)/RELIEF)+1;
const sum=new Float64Array(wide_*high_),hits=new Int32Array(wide_*high_);
const add=(x,y,z)=>{const i=Math.round((x-field.minX)/RELIEF),j=Math.round((y-field.minY)/RELIEF);if(i>=0&&j>=0&&i<wide_&&j<high_){sum[j*wide_+i]+=z;hits[j*wide_+i]++;}};
for(const file of fs.readdirSync(dir).filter(f=>/^heights-\d+\.json$/.test(f)))for(const [lon,lat,z] of JSON.parse(fs.readFileSync(path.join(dir,file),'utf8')))add(...metric(lon,lat),z);
for(const name of ['vejmidte','skraent'])for(const {line} of layer(name))for(const p of line)if(p.length>2)add(p[0],p[1],p[2]);
const tiles=fs.readdirSync(path.join(dir,'glo30')).filter(f=>f.endsWith('.tif')).map(f=>readTiff(fs.readFileSync(path.join(dir,'glo30',f))));
function copernicus(x,y){
 const lat=origin.lat+y/metresPerDegree.north,lon=origin.lon+x/metresPerDegree.east;
 for(const t of tiles){
  const u=(lon-t.left)/t.scaleX,v=(t.top-lat)/t.scaleY,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  if(i<0||j<0||i>=t.width-1||j>=t.height-1)continue;
  const at_=(p,q)=>t.values[q*t.width+p];
  return (at_(i,j)*(1-a)+at_(i+1,j)*a)*(1-b)+(at_(i,j+1)*(1-a)+at_(i+1,j+1)*a)*b;
 }
 return 0;
}
const heights=new Float32Array(wide_*high_),check={cells:0,difference:0,fromGeoDanmark:0};
for(let j=0;j<high_;j++)for(let i=0;i<wide_;i++){
 const k=j*wide_+i,x=field.minX+i*RELIEF,y=field.minY+j*RELIEF;
 if(hits[k]){heights[k]=sum[k]/hits[k];check.cells++;check.difference+=copernicus(x,y)-heights[k];check.fromGeoDanmark++;continue;}
 // Nearby measured cells, weighted by nearness; inland gaps between the sample boxes are up to 500 m.
 let total=0,weight=0;
 for(let dj=-6;dj<=6;dj++)for(let di=-6;di<=6;di++){
  const u=i+di,v=j+dj;if(u<0||v<0||u>=wide_||v>=high_||!hits[v*wide_+u])continue;
  const w=1/(di*di+dj*dj)**2;total+=w*sum[v*wide_+u]/hits[v*wide_+u];weight+=w;
 }
 if(weight){heights[k]=total/weight;check.fromGeoDanmark++;}else heights[k]=copernicus(x,y);
}
const ground=(x,y)=>{const i=Math.max(0,Math.min(wide_-1,Math.round((x-field.minX)/RELIEF))),j=Math.max(0,Math.min(high_-1,Math.round((y-field.minY)/RELIEF)));return heights[j*wide_+i];};
const relief={minX:field.minX,minY:field.minY,step:RELIEF,unit:.5,width:wide_,height:high_,
 data:Buffer.from(Array.from(heights,h=>Math.max(0,Math.min(255,Math.round(h*2))))).toString('base64')};

// ---- Buildings ----
// The smallest rectangle round a footprint: centre, width along `angle`, depth.
function box(ring){
 let best=null;
 for(let i=1;i<ring.length;i++){
  const a=Math.atan2(ring[i][1]-ring[i-1][1],ring[i][0]-ring[i-1][0]),c=Math.cos(a),s=Math.sin(a);
  const u=ring.map(p=>p[0]*c+p[1]*s),v=ring.map(p=>p[1]*c-p[0]*s),w=Math.max(...u)-Math.min(...u),d=Math.max(...v)-Math.min(...v);
  if(!best||w*d<best.size){const m=(Math.max(...u)+Math.min(...u))/2,n=(Math.max(...v)+Math.min(...v))/2;best={size:w*d,x:m*c-n*s,y:m*s+n*c,w,d,angle:a};}
 }
 if(best.d>best.w)[best.w,best.d,best.angle]=[best.d,best.w,best.angle+Math.PI/2];
 return best;
}
const footprints=layer('bygning').map(b=>b.line);
const houses=[...footprints,...swedish.filter(e=>e.geometry&&e.tags?.building).map(geometry)]
 .filter(r=>r.length>3&&Math.abs(area(r))>12).map((ring,i)=>{
  const z=ring.map(p=>p[2]).filter(n=>n!==undefined).sort((a,b)=>a-b);
  return {ring,i,...box(ring),real:Math.abs(area(ring)),top:z.length?z[z.length>>1]:null,holes:ring.holes||[]};
 });
// GeoDanmark's building heights are the roof edge above the sea.
const look=h=>{
 const n=hash(h.i),measured=h.top===null?null:h.top-ground(h.x,h.y);
 const eaves=measured>1.8&&measured<30?measured:h.real<30?2.3:h.real<70?2.7:h.real<420?(n<.5?5.4:3.5):6.4;
 const wall=[[.2,0],[.33,9],[.5,1],[.74,2],[.87,4],[.91,3],[.96,12],[1,13]].find(([limit])=>hash(h.i*3+1)<limit)[1];
 const m=hash(h.i*7+2);
 return [wall,h.real>600?2:m>.8?1:0,Math.round(eaves*10)];
};
// Kronborg: four wings between the footprint's outer wall and its courtyard,
// both GeoDanmark's. Which tower stands where, and how tall, is judged by eye
// from photographs. Palette number 9 is the castle's dark red tiles.
const castleAt=at(56.03905,12.62178);
function kronborg(c){
 const hull=houses.filter(h=>h.holes.length&&Math.hypot(h.x-c[0],h.y-c[1])<90).sort((a,b)=>b.real-a.real)[0];
 if(!hull)throw Error('No courtyard building at Kronborg');
 let angle=hull.angle%(Math.PI/2);if(angle>Math.PI/4)angle-=Math.PI/2;if(angle<-Math.PI/4)angle+=Math.PI/2;
 const C=Math.cos(angle),S=Math.sin(angle),p=(u,v)=>[u*C-v*S,u*S+v*C];
 const span=ring=>{const u=ring.map(q=>q[0]*C+q[1]*S),v=ring.map(q=>q[1]*C-q[0]*S);return {u0:Math.min(...u),u1:Math.max(...u),v0:Math.min(...v),v1:Math.max(...v)};};
 const O=span(hull.ring),I=span(hull.holes[0]),eaves=Math.round(Math.max(12,Math.min(17,(hull.top??20)-ground(hull.x,hull.y)))*10);
 const part=(id,u0,u1,v0,v1,high,roof)=>{const along=u1-u0>=v1-v0;return {id:900000+id,wall:15,roof,eaves:high,angle:angle+(along?0:Math.PI/2),
  at:p((u0+u1)/2,(v0+v1)/2),w:along?u1-u0:v1-v0,d:along?v1-v0:u1-u0};};
 // [kind, size, height of the stone shaft above the ground, x, y], in metric:
 // 0 the flat cannon tower (south east), 1 the trumpeter's tower with the tall spire
 // (south wing), 2 the king's (north west), 3 the queen's (north east), 4 the
 // pigeon tower (south west), 5 a small copper dome on a wing.
 const high=eaves/10,W=O.u1-O.u0,H=O.v1-O.v0;
 const towers=[[0,17,high+13,O.u1-7,O.v0+7],[1,10,high+12,O.u0+W*.6,I.v0-3],[2,11,high+9,O.u0+4,O.v1-4],
  [3,7,high+9,O.u1-2,O.v1-2],[4,9,high+5,O.u0+3,O.v0+3],
  [5,5,high+4,(I.u1+O.u1)/2,(O.v0+O.v1)/2+8],[5,5,high+4,O.u0+W*.3,(I.v1+O.v1)/2]]
  .map(([kind,size,tall,u,v])=>[kind,size,tall,...p(u,v)]);
 // Stone gables over the outer walls: [x, y, bearing of the wall].
 const gables=[];
 for(const [u0,v0,u1,v1] of [[O.u0,O.v0,O.u1,O.v0],[O.u1,O.v0,O.u1,O.v1],[O.u1,O.v1,O.u0,O.v1],[O.u0,O.v1,O.u0,O.v0]]){
  const run=Math.hypot(u1-u0,v1-v0),n=Math.floor((run-20)/13)+1;
  for(let i=0;i<n;i++){const t=n>1?(12+(run-24)*i/(n-1))/run:.5,u=u0+(u1-u0)*t,v=v0+(v1-v0)*t;gables.push([...p(u,v),angle+Math.atan2(v1-v0,u1-u0)]);}
 }
 return {centre:[hull.x,hull.y],reach:Math.max(hull.w,hull.d)/2+6,
  size:{outer:[round(O.u1-O.u0),round(O.v1-O.v0)],court:[round(I.u1-I.u0),round(I.v1-I.v0)],eaves:high},
  eaves:high,angle,towers,gables,
  parts:[
   part(1,O.u0,O.u1,I.v1,O.v1,eaves,9),part(2,O.u0,O.u1,O.v0,I.v0,eaves,9),
   part(3,I.u1,O.u1,I.v0,I.v1,eaves,9),part(4,O.u0,I.u0,I.v0,I.v1,eaves,9)]};
}
const royal=kronborg(castleAt);
// The ramparts round it: walls (GeoDanmark's structures), grass banks (the upper
// lines of its slopes) and the moats. [kind, height above the sea, x, y, ...]
function ramparts(port){
 const out=[],near=line=>line.every(q=>Math.hypot(q[0]-port.x,q[1]-port.y)<port.radius);
 const put=(kind,top,line)=>out.push([kind,round(top),...simplify(line,.8).flatMap(q=>[round(q[0]-port.x),round(q[1]-port.y)])]);
 const tall=line=>{const z=line.map(q=>q[2]).filter(n=>n!==undefined);return z.length?z.reduce((a,b)=>a+b,0)/z.length:null;};
 for(const [name,kind,least] of [['bygvaerk',0,2],['skraent',1,4.5],['soe',2,-5]])for(const {line} of layer(name)){
  const top=tall(line);if(line.length>1&&top!==null&&top>least&&near(line)&&length(line)>8)put(kind,top,line);
 }
 return out;
}

// ---- Ports ----
// A dock whose line closes on itself is a platform or a mole with a filled top.
const flag=line=>line.length>3&&dist(line[0],line.at(-1))<.5?[1]:[];
const roads=layer('vejmidte').map(r=>r.line);
const harbourLines=index(lands.flatMap(l=>[[...l.metric,l.metric[0]]]));
const moles=index(osmMoles.map(m=>m.line));
// How much of a line's length, not of its corners, passes the test.
const share=(line,test)=>{const q=densify(line,3);return q.filter(p=>test(p)).length/q.length;};
const beacons=osm.filter(e=>e.type==='node'&&/beacon|light_minor/.test(e.tags?.['seamark:type']||'')).map(e=>({id:e.id,p:metric(e.lon,e.lat),
 colour:e.tags['seamark:light:colour']||e.tags['seamark:beacon_lateral:colour']||'',height:Number(e.tags['seamark:light:height'])||4}));
// Bridges over water: [width, height above the sea, x, y, ...], as drawn and as
// felt by boats: the deck is DECK thick, so the room under it is height - DECK.
// The room is OSM's clearance where it has one, on the way or on the outline of
// the bridge it lies on; else a guess. maxheight is left alone: on a road it is
// the room for cars on the bridge, not for boats under it.
const DECK=.35,GUESS=3.05;
const room=e=>parseFloat(e.tags?.['seamark:bridge:clearance_height']??e.tags?.['seamark:bridge:clearance']??e.tags?.clearance);
const outlines=extra.filter(e=>e.type==='way'&&e.tags&&(e.tags.man_made==='bridge'||e.tags['seamark:type']==='bridge')&&room(e)>0).map(e=>({line:geometry(e),room:room(e)}));
const onOutline=(p,line)=>inside(p,line)||nearOn(line,p).d<8;
function bridges(port){
 return extra.filter(e=>e.type==='way'&&e.tags?.bridge==='yes').map(e=>({e,line:geometry(e)}))
  .filter(({line})=>line.every(q=>Math.hypot(q[0]-port.x,q[1]-port.y)<port.radius)&&densify(line,3).some(q=>!onLand(game(q))))
  .map(({e,line})=>{
   const known=room(e)>0?room(e):outlines.find(o=>densify(line,3).every(q=>onOutline(q,o.line)))?.room;
   return {known:!!known,line:[4,round((known||GUESS)+DECK,2),...simplify(line,.5).flatMap(q=>[round(q[0]-port.x),round(q[1]-port.y)])]};
  });
}
const count={};
const ports=PORTS.map(port=>{
 const {zone}=port,centre=game([port.x,port.y],3),local=p=>[round(p[0]-port.x),round(p[1]-port.y)];
 const near=(p,pad=0)=>Math.hypot(p[0]-port.x,p[1]-port.y)<port.radius+pad;
 // Jetty lines that are not already the shore.
 const docks=[],real=[];
 let serial=0;
 for(const {id,line} of [...gdHarbour,...gdBridges]){
  if(!line.every(p=>near(p,15)))continue;
  let piece=[];
  const flush=()=>{
   if(piece.length>1&&length(piece)>2){
    // A line that mostly follows a breakwater is one: no yachts are laid along it.
    const stone=share(piece,p=>moles(p,3.5))>.5?1:0,pts=simplify(piece,.15);
    // Yachts still lie inside a mole that is not stone from end to end.
    real.push({line:pts,stone,inside:!piece.every(p=>moles(p,3.5))});docks.push([port.id+':'+(serial++),stone,pts.map(p=>game(p)),stone?1.45:.5,...flag(pts)]);
   }
   piece=[];
  };
  for(const p of line)if(harbourLines(p,1.8))flush();else piece.push(p);
  flush();
 }
 // Jetties where GeoDanmark does not reach.
 const abroad=!gdHarbour.some(h=>h.line.some(p=>near(p)));
 if(abroad)for(const m of osmPiers){
  if(!m.line.every(p=>near(p,15))||length(m.line)<10)continue;
  const pts=simplify(m.line,.4);real.push({line:pts,stone:0});docks.push([port.id+':'+(serial++),0,pts.map(p=>game(p)),.6,...flag(pts)]);
 }
 // Breakwaters that neither the shore nor GeoDanmark's lines hold.
 const drawn=index(real.map(r=>r.line));
 for(const m of osmMoles){
  if(!m.line.every(p=>near(p,40)))continue;
  if(share(m.line,p=>harbourLines(p,3)||drawn(p,3))>.85)continue;
  const wide=m.closed?Math.max(1.45,Math.min(7,1.4*Math.abs(area(m.line))/length(m.line))):4;
  const pts=simplify(m.line,.3);real.push({line:pts,stone:1});docks.push([port.id+':'+(serial++),1,pts.map(p=>game(p)),round(wide),...flag(pts)]);
 }
 // What GeoDanmark does not have of a pontoon, such as the walkway that ties a mole
 // to the shore: only the stretches nothing else holds.
 if(!abroad){
  const held=index(real.map(r=>r.line));
  for(const m of osmPiers){
   if(!m.line.every(p=>near(p,15)))continue;
   let run=[];
   const flush=()=>{
    if(run.length>1&&length(run)>6){
     const pts=simplify(run,.4),stone=share(run,p=>moles(p,3.5))>.5?1:0;real.push({line:pts,stone});docks.push([port.id+':'+(serial++),stone,pts.map(p=>game(p)),stone?1.45:.6,...flag(pts)]);
    }
    run=[];
   };
   for(const p of densify(m.line,2))if(harbourLines(p,3)||held(p,3.5))flush();else run.push(p);
   flush();
  }
 }
 // Yachts along the pontoons, bow or stern to.
 const boats=[],taken=[];
 const water=p=>!onLand(game(p))&&!harbourLines(p,1);
 let n=0;
 for(const {line,stone,inside} of real){
  if(stone&&!inside)continue;
  for(let k=1;k<line.length;k++){
   const a=line[k-1],b=line[k],len=dist(a,b);if(len<9)continue;
   const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;
   for(const side of [-1,1])for(let along=3;along<len-2;along+=3.9){
    const r=hash(++n),size=6.4+4.2*hash(n*3)**1.4,off=1.2+size/2,nx=-dy*side,ny=dx*side;
    const p=[a[0]+dx*along+nx*off,a[1]+dy*along+ny*off];
    if(r<.25||boats.length>=110||!near(p,-3))continue;
    // Along a mole only on the side toward the middle of the harbour.
    if(stone&&dist(p,[port.x,port.y])>dist([a[0]+dx*along,a[1]+dy*along],[port.x,port.y]))continue;
    const ends=[-1,0,1].map(e=>[p[0]+nx*e*size/2,p[1]+ny*e*size/2]);
    // Six metres of fairway off her outer end, so that no harbour mouth is moored shut.
    const fairway=[2,4,6].map(e=>[p[0]+nx*(size/2+e),p[1]+ny*(size/2+e)]);
    if(!fairway.every(q=>water(q)&&!real.some(o=>o.line.some((v,i)=>i&&toSegment(q,o.line[i-1],v)<3))))continue;
    if(!ends.every(water)||taken.some(q=>dist(p,q)<size*.33+1.4)||real.some(o=>o.line.some((v,i)=>i&&toSegment(p,o.line[i-1],v)<size*.42)))continue;
    taken.push(p);boats.push([...local(p),round((Math.atan2(ny,nx)+(r<.6?Math.PI:0))*180/Math.PI,0),Math.round(size),hash(n*7)<.75?0:1]);
   }
  }
 }
 const buildings=houses.filter(h=>near([h.x,h.y],-3)&&Math.hypot(h.x-royal.centre[0],h.y-royal.centre[1])>royal.reach)
  .filter(h=>onLand(game([h.x,h.y]))).map(h=>{const [wall,roof,eaves]=look(h);return [port.id==='kronborg'?1000+h.i:100000+h.i,wall,roof,eaves,round(h.angle,3),...local([h.x,h.y]),round(h.w),round(h.d)];});
 if(port.id==='kronborg')buildings.push(...royal.parts.map(q=>[q.id,q.wall,q.roof,q.eaves,round(q.angle,3),...local(q.at),round(q.w),round(q.d)]));
 const streets=roads.filter(r=>r.some(p=>near(p))).map(r=>[5,...simplify(r,.8).flatMap(local)]);
 count[port.name]={jetties:docks.length,boats:boats.length,houses:buildings.length};
 return {id:port.id,name:port.name,x:centre[0],y:centre[1],docks,houses:[],
  beacons:beacons.filter(b=>near(b.p,30)).map(b=>[b.id,...game(b.p),/green/.test(b.colour)?'green':/red/.test(b.colour)?'red':'leading',b.height]),
  scale:1,cx:centre[0],cy:centre[1],radius:port.radius,deck:zone.deck,boats,piles:[],buildings,town:[],roads:streets,parking:[],areas:[],...port.id==='kronborg'?{ramparts:ramparts(port),castle:{eaves:royal.eaves,angle:round(royal.angle,3),
   towers:royal.towers.map(([kind,size,tall,...q])=>[kind,size,round(tall),...local(q)]),gables:royal.gables.map(([x,y,turn])=>[...local([x,y]),round(turn,3)])}}:{},...(list=>list.length?{bridges:list.map(q=>q.line),bridgesGuessed:list.flatMap((q,i)=>q.known?[]:[i])}:{})(bridges(port))};
});
// ---- Sea marks and ferry lines ----
const marks=osm.filter(e=>e.type==='node'&&/^buoy/.test(e.tags?.['seamark:type']||'')).flatMap(e=>{
 const t=e.tags,type=t['seamark:type']==='buoy_lateral'?t['seamark:buoy_lateral:category']:t['seamark:type']==='buoy_cardinal'?t['seamark:buoy_cardinal:category']:'special';
 return ['port','starboard','north','south','east','west','special'].includes(type)?[[e.id,...game(metric(e.lon,e.lat)),type]]:[];
});
const routes=osm.filter(e=>e.type==='way'&&e.tags?.route==='ferry').map(e=>{
 const line=geometry(e).filter(within),dense=line.flatMap((a,i)=>{const b=line[i+1];if(!b)return [a];const n=Math.ceil(dist(a,b)/80)||1;return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);});
 return [e.id,0,simplify(dense.map(p=>game(p)),.6)];
}).filter(r=>r[2].length>1);

// ---- Villages between the harbours. ----
const covered=h=>PORTS.some(p=>Math.hypot(h.x-p.x,h.y-p.y)<p.radius+8);
const placed=new Map(),towns=new Map();
for(const h of [...houses].sort((a,b)=>b.real-a.real)){
 if(covered(h)||h.real<60)continue;
 const [x,y]=game([h.x,h.y],1),r=Math.hypot(h.w,h.d)/2;
 let clash=false;const i=Math.floor(x/60),j=Math.floor(y/60);
 for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const q of placed.get(a+':'+b)||[])if(Math.hypot(x-q[0],y-q[1])<(r+q[2])*.8)clash=true;
 if(clash||![[0,0],[r,0],[-r,0],[0,r],[0,-r]].every(([u,v])=>onLand([x+u,y+v])))continue;
 if(!placed.has(i+':'+j))placed.set(i+':'+j,[]);placed.get(i+':'+j).push([x,y,r]);
 const [wall,roof,eaves]=look(h),id=Math.floor(x/450)+':'+Math.floor(y/450);
 if(!towns.has(id))towns.set(id,{id:'by-'+id,houses:[]});
 towns.get(id).houses.push([200000+h.i,wall,roof,eaves,round(h.angle,3),x,y,round(h.w),round(h.d)]);
}
const villages=[...towns.values()].map(t=>({...t,x:round(t.houses.reduce((n,h)=>n+h[5],0)/t.houses.length),y:round(t.houses.reduce((n,h)=>n+h[6],0)/t.houses.length),radius:330}));

// ---- Land cover: towns, woods and fields. ----
const cover={town:[],field:[],meadow:[],lawn:[],marsh:[],orchard:[],scrub:[],wood:[],hedges:[]};
const pack=ring=>{const out=[];let x=0,y=0;for(const p of ring){const [a,b]=map.fromMetric(...p)&&game(p,0);out.push(a-x,b-y);x=a;y=b;}return out;};
const kindOf=t=>t.landuse==='residential'?'town':t.landuse==='forest'||t.natural==='wood'?'wood':t.landuse==='farmland'?'field':t.landuse==='meadow'?'meadow':null;
for(const e of osm){
 const kind=e.type==='way'&&e.tags&&kindOf(e.tags);if(!kind||!closedWay(e))continue;
 const ring=simplify(geometry(e),8);if(ring.length>3)cover[kind].push([pack(ring)]);
}
for(const [name,kind] of [['skov','wood'],['lavbebyggelse','town']])for(const {line} of layer(name)){const ring=simplify(line,6);if(ring.length>3)cover[kind].push([pack(ring)]);}

// ---- Depths: the Danish model, EMODnet where it has nothing. ----
const danish=sampler(readTiff(fs.readFileSync(path.join(dir,'ddm.tiff')))),wide=sampler(readTiff(fs.readFileSync(path.join(dir,'emodnet.tiff'))));
const b=map.fieldBounds,STEP=60,UNIT=.25,width=Math.ceil((b.maxX-b.minX)/STEP)+1,height=Math.ceil((b.maxY-b.minY)/STEP)+1;
let fromDanish=0,fromWide=0;
let cells=Array.from({length:width*height},(_,k)=>{
 const m=map.toMetric(b.minX+(k%width)*STEP,b.minY+Math.floor(k/width)*STEP),lat=origin.lat+m.y/metresPerDegree.north,lon=origin.lon+m.x/metresPerDegree.east;
 let depth=danish(lat,lon);if(depth!==null){fromDanish++;return depth;}
 depth=wide(lat,lon);if(depth!==null)fromWide++;return depth;
});
for(let pass=0;pass<6;pass++)cells=cells.map((value,k)=>{
 if(value!==null)return value;
 const i=k%width,j=Math.floor(k/width),near=[];
 for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const u=i+di,v=j+dj;if(u>=0&&v>=0&&u<width&&v<height&&cells[v*width+u]!==null)near.push(cells[v*width+u]);}
 return near.length?near.reduce((n,d)=>n+d,0)/near.length:null;
});
const depth={minX:b.minX,minY:b.minY,step:STEP,unit:UNIT,width,height,credit:'Danmarks Dybdemodel © Geodatastyrelsen; EMODnet Bathymetry (DTM 2024), CC BY 4.0',
 data:Buffer.from(cells.map(d=>d===null?0:Math.max(1,Math.min(255,Math.round(d/UNIT))))).toString('base64')};

const starts={default:null};
for(const [id,lat,lon] of [['rungsted',55.884,12.556],['nivaa',55.941,12.542],['sletten',55.9535,12.543],['humlebaek',55.972,12.553],['espergaerde',55.992,12.569],
 ['snekkersten',56.007,12.597],['helsingoer',56.033,12.626],['kronborg',56.040,12.630],['ven',55.899,12.733],['open',55.96,12.62]]){const [x,y]=game(at(lat,lon),0);starts[id]={x,y};}
const names={rungsted:'Rungsted',nivaa:'Nivå',sletten:'Sletten',humlebaek:'Humlebæk',espergaerde:'Espergærde',snekkersten:'Snekkersten',helsingoer:'Helsingør Havn',kronborg:'Kronborg',ven:'Ven',open:'Midt i Sundet'};
// Lakes and the small places' names on the sea chart, in the form South Funen's chart uses.
const lakes=layer('soe').map(l=>l.line).filter(r=>r.length>3&&Math.abs(area(r))>5000).map(r=>simplify(r,5).map(p=>{const [x,y]=game(p,0);return {x,y};}));
const taken=new Set(world.landmarks.map(l=>l.name));
const places=osm.filter(e=>e.type==='node'&&/^(town|village|suburb|hamlet)$/.test(e.tags?.place||'')&&e.tags.name).filter(e=>!taken.has(e.tags.name)&&taken.add(e.tags.name));
world.landmarks.push(...places.map(e=>landmark('sted-'+e.id,e.tags.name,e.lat,e.lon,'name')).filter(l=>l.x>BOX.minX&&l.x<BOX.maxX&&l.y>BOX.minY&&l.y<BOX.maxY));
const data={world,chart:{marks,ports,routes,hazards:[],shoreMarks:[],lakes},depth,relief,cover,towns:villages,starts,names,
 coverBox:{x0:field.minX,x1:field.minX+Math.ceil((field.maxX-field.minX)/12)*12,y0:field.minY,y1:field.minY+Math.ceil((field.maxY-field.minY)/12)*12},coverCell:12};
const out=path.join(root,'assets/oeresund-data.js');
fs.writeFileSync(out,`/* Nivå Bugt to Helsingør with Ven and the Swedish coast. Draft. Not for navigation.
 * Coast, jetties, buildings, roads, woods and land heights on the Danish side: © GeoDanmark (Klimadatastyrelsen and the municipalities), CC BY 4.0.
 * Heights in Sweden, on Ven and where GeoDanmark has none: Copernicus GLO-30 DEM, © DLR e.V. 2010-2014
 * and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.
 * Depths: Danmarks Dybdemodel (Geodatastyrelsen) and EMODnet Bathymetry (DTM 2024), CC BY 4.0.
 * Harbour basins, moles, sea marks, fields, Ven and Sweden: © OpenStreetMap contributors, ODbL 1.0.
 * Generated by scripts/build-oeresund.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
(g.TackRegionData||={}).oeresund=${JSON.stringify(data)};
});
`);
console.log(JSON.stringify({count,lands:world.lands.map(l=>[l.id,l.points.length,l.quays?.length||0]),marks:marks.length,routes:routes.length,villages:villages.length,houses:villages.reduce((n,t)=>n+t.houses.length,0),
 cells:[width,height,fromDanish,fromWide],coast:{onGeoDanmark:round(snap.onIt/snap.total,3),meanMoved:round(snap.sum/snap.onIt,2),maxMoved:round(snap.max)},
 heights:{copernicusMinusGd:round(check.difference/check.cells,2),gdCells:check.fromGeoDanmark,cells:heights.length},castle:royal.size,ramparts:ports.find(p=>p.id==='kronborg').ramparts.length,bytes:fs.statSync(out).size}));
