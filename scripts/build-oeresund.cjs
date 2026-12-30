'use strict';
// node --max-old-space-size=8000 scripts/build-oeresund.cjs <data folder>
// Writes assets/oeresund-data.js, the map from Rungsted to Helsingør with Ven and the Swedish coast.
// The folder holds: gd*.gpkg (GeoDanmark from Dataforsyningen, CRS84, strip along the Danish coast),
// ddm.tiff (Danmarks Dybdemodel), emodnet.tiff (depths where the Danish model has none),
// osm.json and osm-se.json (Overpass "out body geom": only what GeoDanmark does not hold or cover).
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {readTiff,sampler}=require('./bake-sea-depth.cjs');
const root=path.resolve(__dirname,'..'),dir=process.argv[2];
if(!dir)throw Error('Usage: build-oeresund.cjs <data folder>');
const round=(n,d=1)=>+n.toFixed(d),hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
const origin={lat:55.965,lon:12.62},metresPerDegree={east:62300,north:111340},quarter=.25;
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
 const points=()=>{const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){out.push(metric(b.readDoubleLE(o),b.readDoubleLE(o+8)));o+=8*dim;}return out;};
 if(kind===2)return [[points()],o];
 if(kind===3){const n=b.readUInt32LE(o);o+=4;const rings=[];for(let i=0;i<n;i++)rings.push(points());return [[rings[0]],o];}
 if(kind===1)return [[],o+8*dim];
 const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){const [g,next]=wkb(b,o);out.push(...g);o=next;}return [out,o];
}
const sheets=fs.readdirSync(dir).filter(f=>/^gd\d*\.gpkg$/.test(f)).map(f=>new DatabaseSync(path.join(dir,f),{readOnly:true}));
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
const osm=read('osm.json'),swedish=read('osm-se.json');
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

// ---- The harbours. Centre, the reach of true scale, and where the compression ends. ----
const HARBOURS=[
 // id, name, lat, lon, radius of the zone, outer
 ['rungsted-havn','Rungsted',55.8847,12.5462,330,2100],
 ['nivaa-havn','Nivå',55.9398,12.5281,210,950],
 ['sletten-havn','Sletten',55.9536,12.5369,140,660],
 ['humlebaek-havn','Humlebæk',55.9710,12.5462,170,900],
 ['espergaerde-havn','Espergærde',55.9924,12.5624,170,900],
 ['snekkersten-havn','Snekkersten',56.0079,12.5889,170,800],
 ['helsingoer','Helsingør',56.0385,12.6175,680,2900]
];
// `keep`: how far from the middle the dredged bed holds before the surveyed depths take over.
const zones=HARBOURS.map(([id,name,lat,lon,inner,outer])=>{const [x,y]=at(lat,lon);return {id,name,x:round(x),y:round(y),inner,outer,deck:1.4,depth:4,keep:Math.round(inner*.75)};});
// Three parts of Helsingør share its zone, each drawn as a harbour of its own.
const PORTS=[...zones.slice(0,6).map(z=>({id:z.id,name:z.name,x:z.x,y:z.y,radius:z.inner,zone:z})),
 ...[['helsingoer-nordhavn','Helsingør Nordhavn',56.0428,12.6178,230],['helsingoer-havn','Helsingør Havn',56.0342,12.6163,320],['kronborg','Kronborg',56.0390,12.6213,195]]
  .map(([id,name,lat,lon,radius])=>{const [x,y]=at(lat,lon);return {id,name,x,y,radius,zone:zones[6]};})];
const inZone=(p,pad=0)=>zones.some(z=>Math.hypot(p[0]-z.x,p[1]-z.y)<z.inner+pad);

// ---- Coast. GeoDanmark outside the harbours, OpenStreetMap in them and in Sweden. ----
const gdCoast=stitch(layer('kyst').map(k=>k.line));
function fromGeoDanmark(run){
 let best=null;
 for(const chain of gdCoast){
  const near=p=>chain.reduce((b,q,i)=>{const d=dist(p,q);return d<b[0]?[d,i]:b;},[Infinity,0]);
  const a=near(run[0]),b=near(run.at(-1));
  if(a[0]>25||b[0]>25||a[1]===b[1])continue;
  const part=a[1]<b[1]?chain.slice(a[1],b[1]+1):chain.slice(b[1],a[1]+1).reverse();
  if(length(part)<length(run)*1.3&&(!best||a[0]+b[0]<best.score))best={part,score:a[0]+b[0]};
 }
 return best?.part;
}
let replaced=0,kept=0;
function preferGeoDanmark(chain){
 const out=[];
 for(let i=0;i<chain.length;){
  if(inZone(chain[i],20)){out.push(chain[i++]);continue;}
  // Short runs, so that a gap in one only costs that run.
  let j=i+1;while(j<chain.length&&!inZone(chain[j],20)&&length(chain.slice(i,j+1))<400)j++;
  const run=chain.slice(i,j),part=run.length>1&&fromGeoDanmark(run);
  if(part){out.push(...part);replaced+=length(run);}else{out.push(...run);kept+=length(run);}
  i=j;
 }
 return out;
}
const coast=stitch(osm.filter(e=>e.tags?.natural==='coastline').map(geometry));
const LAT=[at(55.858,0)[1],at(56.069,0)[1]],LON=[metric(12.44,0)[0],metric(12.84,0)[0]];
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
 const line=runs[0],edge=side<0?metric(12.455,0)[0]:metric(12.825,0)[0],end=line.at(-1),start=line[0];
 return [...(side<0?preferGeoDanmark(line):line),[edge,end[1]],[edge,start[1]]];
};
// Fine in the harbours, coarse in the compressed water, and no long edges near a
// zone, where the scale bends.
function outline(points){
 const out=[];
 for(let i=0;i<points.length;){
  const fine=inZone(points[i],60);let j=i+1;
  while(j<points.length&&inZone(points[j],60)===fine)j++;
  out.push(...simplify(points.slice(i,Math.min(points.length,j+1)),fine?.3:7).slice(0,j<points.length?-1:undefined));
  i=j;
 }
 return out.flatMap((a,i)=>{
  const b=out[(i+1)%out.length],bent=zones.some(z=>toSegment([z.x,z.y],a,b)<z.outer),n=bent?Math.max(1,Math.ceil(dist(a,b)/60)):1;
  return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);
 }).filter((p,i,list)=>!i||dist(p,list[i-1])>.6);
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
// Quays: the edges in a harbour that a jetty line or a mole of either source runs along.
const gdHarbour=layer('havn'),gdBridges=layer('badebaadebro');
const osmMoles=osm.filter(e=>e.type==='way'&&e.tags?.man_made==='breakwater').map(e=>({id:e.id,line:geometry(e),closed:closedWay(e)}));
const osmPiers=osm.filter(e=>e.type==='way'&&e.tags?.man_made==='pier').map(e=>({id:e.id,line:geometry(e),closed:closedWay(e)}));
const built=index([...gdHarbour.map(h=>h.line),...osmMoles.map(m=>m.line),...osmPiers.map(m=>m.line)]);
for(const land of lands){
 const p=land.metric,quays=[];
 for(let i=1;i<p.length;i++){
  const a=p[i-1],b=p[i],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  if(!inZone(mid)||!built(a,3.5)||!built(mid,3.5)||!built(b,3.5))continue;
  if(quays.length&&quays.at(-1)[1]===i-1)quays.at(-1)[1]=i;else quays.push([i-1,i]);
 }
 if(quays.length)land.quays=quays;
}

// ---- The warp needs the zones first; everything after is in game metres. ----
const landmark=(id,name,lat,lon,kind='town')=>{const [x,y]=at(lat,lon);return {id,name,kind,x:round(x),y:round(y)};};
const world={id:'oeresund',version:'oeresund-draft-1',origin,metresPerDegree,
 zones:zones.map(({id,x,y,inner,outer,deck,depth,keep})=>({id,x,y,inner,outer,deck,depth,keep})),growths:[],
 bounds:{minX:-8300,maxX:8700,minY:-10900,maxY:10900},fieldBounds:{minX:-8800,maxX:9200,minY:-11400,maxY:11400},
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
const houses=[...layer('bygning').map(b=>b.line),...swedish.filter(e=>e.geometry&&e.tags?.building).map(geometry)]
 .filter(r=>r.length>3&&Math.abs(area(r))>12).map((ring,i)=>({ring,i,...box(ring),real:Math.abs(area(ring))}));
const look=h=>{
 const n=hash(h.i),eaves=h.real<30?2.3:h.real<70?2.7:h.real<420?(n<.5?5.4:3.5):6.4;
 const wall=[[.2,0],[.33,9],[.5,1],[.74,2],[.87,4],[.91,3],[.96,12],[1,13]].find(([limit])=>hash(h.i*3+1)<limit)[1];
 const m=hash(h.i*7+2);
 return [wall,h.real>600?2:m>.8?1:0,Math.round(eaves*10)];
};
// Kronborg: the four wings round the courtyard, the towers and copper roofs.
// Palette number 9 is copper (assets/harbour-model.js). Measured by eye on the footprint.
const castle=at(56.03905,12.62178);
function kronborg(c){
 const hull=houses.filter(h=>Math.hypot(h.x-c[0],h.y-c[1])<75&&h.real>400).sort((a,b)=>b.real-a.real)[0]||{x:c[0],y:c[1],w:88,d:84,angle:-.08};
 let angle=hull.angle%(Math.PI/2);if(angle>Math.PI/4)angle-=Math.PI/2;if(angle<-Math.PI/4)angle+=Math.PI/2;
 const w=Math.min(96,hull.w),d=Math.min(96,hull.d),C=Math.cos(angle),S=Math.sin(angle),p=(u,v)=>[hull.x+u*C-v*S,hull.y+u*S+v*C];
 const part=(id,u,v,a,b,eaves,wall,roof,turn=0)=>({id,wall,roof,eaves,angle:angle+turn,at:p(u,v),w:a,d:b});
 return {centre:[hull.x,hull.y],reach:Math.max(w,d)/2+6,parts:[
  part(1,0,d/2-8,w,16,160,12,9),part(2,0,-d/2+8,w,16,160,12,9),
  part(3,w/2-8,0,d-30,15,150,12,9,Math.PI/2),part(4,-w/2+8,0,d-30,15,150,12,9,Math.PI/2),
  part(5,-w/2+6,d/2-6,13,13,330,12,29),part(6,w/2-6,d/2-6,11,11,270,12,29),
  part(7,w/2-6,-d/2+6,13,13,250,12,29),part(8,-w/2+6,-d/2+6,12,12,220,12,29),
  part(9,-w/2+6,d/2-6,5,5,440,12,29),part(10,8,-d/2+8,9,9,300,12,29)]};
}
const royal=kronborg(castle);

// ---- Ports ----
const roads=layer('vejmidte').map(r=>r.line);
const harbourLines=index(lands.flatMap(l=>[[...l.metric,l.metric[0]]]));
const moles=index(osmMoles.map(m=>m.line));
const beacons=osm.filter(e=>e.type==='node'&&/beacon|light_minor/.test(e.tags?.['seamark:type']||'')).map(e=>({id:e.id,p:metric(e.lon,e.lat),
 colour:e.tags['seamark:light:colour']||e.tags['seamark:beacon_lateral:colour']||'',height:Number(e.tags['seamark:light:height'])||4}));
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
    const stone=piece.every(p=>moles(p,3.5))?1:0,pts=simplify(piece,.15);
    real.push({line:pts,stone});docks.push([port.id+':'+(serial++),stone,pts.map(p=>game(p)),stone?1.45:.5,...stone?[]:[1]]);
   }
   piece=[];
  };
  for(const p of line)if(harbourLines(p,1.8))flush();else piece.push(p);
  flush();
 }
 // Breakwaters that neither the shore nor GeoDanmark's lines hold.
 const drawn=index(real.map(r=>r.line));
 for(const m of osmMoles){
  if(!m.line.every(p=>near(p,40)))continue;
  const share=m.line.filter(p=>harbourLines(p,3)||drawn(p,3)).length/m.line.length;
  if(share>.6)continue;
  const wide=m.closed?Math.max(1.45,Math.min(7,1.4*Math.abs(area(m.line))/length(m.line))):4;
  const pts=simplify(m.line,.3);real.push({line:pts,stone:1});docks.push([port.id+':'+(serial++),1,pts.map(p=>game(p)),round(wide)]);
 }
 // Yachts along the pontoons, bow or stern to.
 const boats=[],taken=[];
 const water=p=>!onLand(game(p))&&!harbourLines(p,1);
 let n=0;
 for(const {line,stone} of real){
  if(stone)continue;
  for(let k=1;k<line.length;k++){
   const a=line[k-1],b=line[k],len=dist(a,b);if(len<9)continue;
   const dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;
   for(const side of [-1,1])for(let along=3;along<len-2;along+=3.9){
    const r=hash(++n),size=6.4+4.2*hash(n*3)**1.4,off=1.2+size/2,nx=-dy*side,ny=dx*side;
    const p=[a[0]+dx*along+nx*off,a[1]+dy*along+ny*off];
    if(r<.25||boats.length>=110||!near(p,-3))continue;
    const ends=[-1,0,1].map(e=>[p[0]+nx*e*size/2,p[1]+ny*e*size/2]);
    if(!ends.every(water)||taken.some(q=>dist(p,q)<size*.33+1.4)||real.some(o=>o.line.some((v,i)=>i&&toSegment(p,o.line[i-1],v)<size*.42)))continue;
    taken.push(p);boats.push([...local(p),round((Math.atan2(ny,nx)+(r<.6?Math.PI:0))*180/Math.PI,0),Math.round(size),hash(n*7)<.75?0:1]);
   }
  }
 }
 const buildings=houses.filter(h=>near([h.x,h.y],-3)&&Math.hypot(h.x-royal.centre[0],h.y-royal.centre[1])>royal.reach&&game([h.x,h.y]))
  .filter(h=>onLand(game([h.x,h.y]))).map(h=>{const [wall,roof,eaves]=look(h);return [port.id==='kronborg'?1000+h.i:100000+h.i,wall,roof,eaves,round(h.angle,3),...local([h.x,h.y]),round(h.w),round(h.d)];});
 if(port.id==='kronborg')buildings.push(...royal.parts.map(q=>[q.id,q.wall,q.roof,q.eaves,round(q.angle,3),...local(q.at),round(q.w),round(q.d)]));
 const streets=roads.filter(r=>r.some(p=>near(p))).map(r=>[5,...simplify(r,.8).flatMap(local)]);
 count[port.name]={jetties:docks.length,boats:boats.length,houses:buildings.length};
 return {id:port.id,name:port.name,x:centre[0],y:centre[1],docks,houses:[],
  beacons:beacons.filter(b=>near(b.p,30)).map(b=>[b.id,...game(b.p),/green/.test(b.colour)?'green':/red/.test(b.colour)?'red':'leading',b.height]),
  scale:1,cx:centre[0],cy:centre[1],radius:port.radius,deck:zone.deck,boats,piles:[],buildings,town:[],roads:streets,parking:[],areas:[]};
});
// Ven and Sweden: coarse harbours in the compressed scale, moles and jetties only.
for(const [id,name,lat,lon,reach] of [['baeckviken','Bäckviken',55.9032,12.7222,260],['kyrkbacken','Kyrkbacken',55.9098,12.6735,260],['norreborg','Norreborg',55.9201,12.6975,220],
 ['helsingborg-norra','Helsingborg Norra Hamnen',56.0492,12.6856,450],['helsingborg-soedra','Helsingborg Södra Hamnen',56.0426,12.6921,450],['raa','Råå',55.9903,12.7403,350],['aalabodarna','Ålabodarna',55.9398,12.7724,250]]){
 const c=at(lat,lon),[x,y]=game(c);
 const docks=[...osmMoles,...osmPiers].filter(m=>m.line.every(p=>dist(p,c)<reach)&&length(m.line)>12)
  .map((m,i)=>[id+':'+i,osmPiers.includes(m)?0:1,simplify(m.line,3).map(p=>game(p)),osmPiers.includes(m)?.85:1.45]).filter(d=>d[2].length>1);
 count[name]={jetties:docks.length};
 ports.push({id,name,x,y,docks,houses:[],beacons:[]});
}

// ---- Sea marks and ferry lines ----
const marks=osm.filter(e=>e.type==='node'&&/^buoy/.test(e.tags?.['seamark:type']||'')).flatMap(e=>{
 const t=e.tags,type=t['seamark:type']==='buoy_lateral'?t['seamark:buoy_lateral:category']:t['seamark:type']==='buoy_cardinal'?t['seamark:buoy_cardinal:category']:'special';
 return ['port','starboard','north','south','east','west','special'].includes(type)?[[e.id,...game(metric(e.lon,e.lat)),type]]:[];
});
const routes=osm.filter(e=>e.type==='way'&&e.tags?.route==='ferry').map(e=>{
 const line=geometry(e).filter(within),dense=line.flatMap((a,i)=>{const b=line[i+1];if(!b)return [a];const n=Math.ceil(dist(a,b)/80)||1;return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);});
 return [e.id,0,simplify(dense.map(p=>game(p)),.6)];
}).filter(r=>r[2].length>1);

// ---- Villages between the harbours: thinned, since the ground there is a quarter. ----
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
const b=map.fieldBounds,STEP=20,UNIT=.25,width=Math.ceil((b.maxX-b.minX)/STEP)+1,height=Math.ceil((b.maxY-b.minY)/STEP)+1;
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
const data={world,chart:{marks,ports,routes,hazards:[],shoreMarks:[]},depth,cover,towns:villages,starts,names,
 coverBox:{x0:-2200,x1:2200,y0:-2720,y1:2720}};
const out=path.join(root,'assets/oeresund-data.js');
fs.writeFileSync(out,`/* Nivå Bugt to Helsingør with Ven and the Swedish coast. Draft. Not for navigation.
 * Coast, jetties, buildings, roads and woods on the Danish side: © GeoDanmark (Klimadatastyrelsen and the municipalities), CC BY 4.0.
 * Depths: Danmarks Dybdemodel (Geodatastyrelsen) and EMODnet Bathymetry (DTM 2024), CC BY 4.0.
 * Harbour basins, moles, sea marks, fields, Ven and Sweden: © OpenStreetMap contributors, ODbL 1.0.
 * Generated by scripts/build-oeresund.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
(g.TackRegionData||={}).oeresund=${JSON.stringify(data)};
});
`);
console.log(JSON.stringify({count,lands:world.lands.map(l=>[l.id,l.points.length,l.quays?.length||0]),marks:marks.length,routes:routes.length,villages:villages.length,houses:villages.reduce((n,t)=>n+t.houses.length,0),
 cells:[width,height,fromDanish,fromWide],geodanmarkCoastKm:round(replaced/1000),osmOutsideZonesKm:round(kept/1000),bytes:fs.statSync(out).size}));
