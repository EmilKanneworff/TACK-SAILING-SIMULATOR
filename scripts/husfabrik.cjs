'use strict';
// Husfabrik, step 1: one area in, house data out. No hand work per house.
//   node scripts/husfabrik.cjs <area|e0,n0,e1,n1> [--vaelg 20] [--spil <list.json>]
// An area is a name in AREAS or a box in EPSG:25832. Writes
// data/husfabrik/<area>.json with every GeoDanmark building in the box; each
// field carries where it came from: "data", "aflæst fra foto" or "gættet".
// --spil also writes assets/house-factory.js, which gives the listed houses of
// the game their real outline, roof edge and ridge. Houses built or measured by
// hand are never touched. Exceptions go in scripts/husfabrik-rettelser.json.
// Indeholder data fra GeoDanmark og Skråfoto, Klimadatastyrelsen og GeoDanmark, CC BY 4.0.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{DatabaseSync}=require('node:sqlite');
const hent=require('./husfabrik-hent.cjs');
const root=path.resolve(__dirname,'..'),REF=path.join(os.homedir(),'Documents/TACK-referencer/data-klodser/husfabrik');
const AREAS={'faaborg-havn':{port:'faaborg-havn',reach:320}};
const args=process.argv.slice(2),area=args[0],option=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
if(!area)throw Error('Usage: husfabrik.cjs <area|e0,n0,e1,n1> [--vaelg n] [--spil list.json]');
const round=(n,d=1)=>+n.toFixed(d),started=Date.now();
const DATA='data',PHOTO='aflæst fra foto',GUESS='gættet';
const field=(v,kilde)=>({v,kilde});

// ---- The game's world ----
const world={};for(const name of ['archipelago','sea-chart','sea-depth-data','archipelago-relief','outer-map-data','outer-map','simulation/terrain','island-towns','outer-towns'])require(path.join(root,'assets',name+'.js'))(world);
const map=world.ArchipelagoData,{origin}=map,quarter=map.horizontalScale,PER_LON=63703.5624,PER_LAT=111325;
const metric=(lon,lat)=>[(lon-origin.lon)*PER_LON,(lat-origin.lat)*PER_LAT];
const degrees=([x,y])=>[origin.lon+x/PER_LON,origin.lat+y/PER_LAT];
// ETRS89 / UTM zone 32N.
function utm([lon,lat]){
 const a=6378137,f=1/298.257222101,e=f*(2-f),p=e/(1-e),r=Math.PI/180,phi=lat*r,s=Math.sin(phi),c=Math.cos(phi);
 const N=a/Math.sqrt(1-e*s*s),T=Math.tan(phi)**2,C=p*c*c,A=(lon-9)*r*c;
 const M=a*((1-e/4-3*e*e/64-5*e**3/256)*phi-(3*e/8+3*e*e/32+45*e**3/1024)*Math.sin(2*phi)+(15*e*e/256+45*e**3/1024)*Math.sin(4*phi)-35*e**3/3072*Math.sin(6*phi));
 return [500000+.9996*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*p)*A**5/120),
  .9996*(M+N*Math.tan(phi)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*p)*A**6/720))];
}

// ---- Which box ----
const preset=AREAS[area];
let bbox;
if(preset){
 const port=world.SeaChart.ports.find(p=>p.id===preset.port),centre=[port.cx/quarter,port.cy/quarter];
 const [e,n]=utm(degrees(centre));bbox=[e-preset.reach,n-preset.reach,e+preset.reach,n+preset.reach].map(Math.round);
}else{bbox=area.split(',').map(Number);if(bbox.length!==4||!bbox.every(Number.isFinite))throw Error('Unknown area: '+area);}
const name=preset?area:bbox.join('_');

// ---- Houses that are built or measured by hand ----
function protectedHouses(){
 const out=new Map(),keep=(id,why)=>{if(!out.has(+id))out.set(+id,why);};
 const block=(file,from,to)=>{const s=fs.readFileSync(path.join(root,file),'utf8'),a=s.indexOf(from),b=s.indexOf(to,a);if(a<0||b<0)throw Error('Cannot find '+from+' in '+file);return s.slice(a,b);};
 const keys=text=>[...text.matchAll(/(?<![\w.#-])(\d{3,})\s*:/g)].map(m=>m[1]);
 for(const id of keys(block('scripts/extract-harbours.cjs','const LOOKS={','\n};')))keep(id,'havnefront målt på fotos');
 for(const id of keys(block('assets/harbour-model.js','const TRAITS={','\n };')))keep(id,'tag målt på luftfoto');
 for(let id=100;id<200;id++)keep(id,'husrække delt i hånden');
 for(const file of ['landmark-houses','kanalvej','kanalvej16'])for(const m of fs.readFileSync(path.join(root,'assets',file+'.js'),'utf8').matchAll(/(?<![\d.])(\d{8,10})(?![\d.])/g))
  if(!/ways? |ways?\n/.test(m.input.slice(Math.max(0,m.index-12),m.index)))keep(m[1],'bygget i hånden ('+file+')');
 for(const id of Object.keys(require('./svendborgvej-houses.json')))keep(id,'Svendborgvej aflæst i hånden');
 for(const town of world.IslandTowns)if(town.id.startsWith('svendborgvej'))for(const h of town.houses)keep(h[0],'Svendborgvej aflæst i hånden');
 for(const b of world.SeaChart.ports.find(p=>p.id==='avernako-havn').buildings)keep(b[0],'Avernakø havn sat i hånden');
 return out;
}

// ---- The game's houses, each moved back to where it really stands ----
// A harbour chart is full size round its own centre. Island villages were laid
// out full size round one point (see extract-island-towns.cjs).
const VILLAGES={'lyo-by':[[-5445,-5480],[-1380,-1444]],'avernako-by':[[1075,-6633],[208,-1756]],'bjorno-by':[[685,-3044],[180,-830]]};
function gameHouses(){
 const out=[];
 const add=(h,source,toGame,shift)=>{const boxes=[];for(let k=5;k<h.length;k+=4)boxes.push([h[k],h[k+1],h[k+2],h[k+3]]);
  const [gx,gy]=toGame(boxes[0]),[dx,dy]=shift(gx,gy);
  out.push({id:h[0],house:h,source,game:[gx,gy],shift:[dx,dy],angle:h[4],real:boxes.map(([x,y,w,d])=>{const [u,v]=toGame([x,y]);return [u+dx,v+dy,w,d];})});};
 for(const port of world.SeaChart.ports){
  if(!port.buildings)continue;
  const local=([x,y])=>[port.cx+x,port.cy+y],centre=[port.cx/quarter-port.cx,port.cy/quarter-port.cy];
  for(const h of port.buildings)add(h,{port:port.id,list:'buildings'},local,()=>centre);
  for(const h of port.town||[])add(h,{port:port.id,list:'town'},local,(x,y)=>{const m=map.toMetric(x,y);return [m.x-x,m.y-y];});
 }
 for(const town of world.IslandTowns){const v=VILLAGES[town.id];if(!v)continue;for(const h of town.houses)add(h,{town:town.id},p=>p,()=>[v[0][0]-v[1][0],v[0][1]-v[1][1]]);}
 return out;
}
const inside=([x,y],ring)=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(a[1]>y!==b[1]>y&&x<a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]))hit=!hit;}return hit;};
const inBox=([x,y],[u,v,w,d],angle)=>{const c=Math.cos(angle),s=Math.sin(angle),a=(x-u)*c+(y-v)*s,b=(y-v)*c-(x-u)*s;return Math.abs(a)<=w/2&&Math.abs(b)<=d/2;};
// Shared ground of a game house and a mapped footprint, as a share of both.
function likeness(house,ring){
 const xs=[...ring.map(p=>p[0]),...house.real.flatMap(([x,,w,d])=>[x-Math.hypot(w,d)/2,x+Math.hypot(w,d)/2])],ys=[...ring.map(p=>p[1]),...house.real.flatMap(([,y,w,d])=>[y-Math.hypot(w,d)/2,y+Math.hypot(w,d)/2])];
 let both=0,either=0;
 for(let x=Math.min(...xs)+.25;x<Math.max(...xs);x+=.5)for(let y=Math.min(...ys)+.25;y<Math.max(...ys);y+=.5){
  const a=inside([x,y],ring),b=house.real.some(box=>inBox([x,y],box,house.angle));
  if(a&&b)both++;if(a||b)either++;
 }
 return either?both/either:0;
}

// ---- GeoDanmark ----
function wkb(b,o){
 const type=b.readUInt32LE(o+1),dim=type>=3000?4:type>=1000?3:2,kind=type%1000;o+=5;
 const points=()=>{const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){const p=metric(b.readDoubleLE(o),b.readDoubleLE(o+8));if(dim>2){const z=b.readDoubleLE(o+16);if(z>-5&&z<200)p.push(z);}out.push(p);o+=8*dim;}return out;};
 if(kind===2)return [[points()],o];
 if(kind===3){const n=b.readUInt32LE(o);o+=4;const rings=[];for(let i=0;i<n;i++)rings.push(points());return [[rings[0]],o];}
 if(kind===1)return [[],o+8*dim];
 const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){const [g,next]=wkb(b,o);out.push(...g);o=next;}return [out,o];
}
function reader(dir){
 const sheets=fs.readdirSync(dir).filter(f=>f.endsWith('.gpkg')).map(f=>new DatabaseSync(path.join(dir,f),{readOnly:true}));
 return (table,extra='')=>{
  const seen=new Map();
  for(const db of sheets)for(const row of db.prepare(`select id_lokalid id,geometri blob${extra} from ${table}`).all()){
   const blob=Buffer.from(row.blob),envelope=[0,32,48,48,64][(blob[3]>>1)&7];
   seen.set(row.id,{...row,blob:undefined,lines:wkb(blob,8+envelope)[0]});
  }
  return [...seen.values()];
 };
}
const median=list=>{const s=[...list].sort((a,b)=>a-b);return s[s.length>>1];};
const ringArea=r=>Math.abs(r.reduce((n,p,i)=>{const q=r[(i+1)%r.length];return n+p[0]*q[1]-q[0]*p[1];},0))/2;

(async()=>{
 const raw=path.join(REF,'raa',name);
 if(!fs.existsSync(raw)||!fs.readdirSync(raw).some(f=>f.endsWith('.gpkg')))await hent(bbox,raw);
 const layer=reader(raw);
 // Ground: GeoDanmark's road, slope and coast lines carry their height.
 const ground=new Map(),CELL=20;
 for(const table of ['vejmidte','vejkant','skraent','kyst'])for(const {lines} of layer(table))for(const line of lines)for(const p of line)if(p.length>2){
  const key=Math.floor(p[0]/CELL)+':'+Math.floor(p[1]/CELL);if(!ground.has(key))ground.set(key,[]);ground.get(key).push(p);
 }
 const groundAt=([x,y])=>{
  const near=[];
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)for(const p of ground.get((Math.floor(x/CELL)+i)+':'+(Math.floor(y/CELL)+j))||[])near.push([Math.hypot(p[0]-x,p[1]-y),p[2]]);
  near.sort((a,b)=>a[0]-b[0]);
  if(!near.length||near[0][0]>60)return null;
  let sum=0,weight=0;for(const [d,z] of near.slice(0,6)){const w=1/Math.max(d,1)**2;sum+=w*z;weight+=w;}
  return sum/weight;
 };
 const houses=gameHouses(),guarded=protectedHouses();
 const rules=JSON.parse(fs.readFileSync(path.join(__dirname,'husfabrik-rettelser.json'),'utf8'));
 const {wings}=require('./footprints.cjs')(p=>p);
 const buildings=layer('bygning',',bygningstype,metode3d').flatMap(b=>b.lines.map((line,i)=>({id:b.lines.length>1?b.id+'-'+i:b.id,line,type:b.bygningstype,method:b.metode3d}))).filter(b=>b.line.length>3&&ringArea(b.line)>9);
 // Each game house takes the footprint it shares most ground with, and each footprint one house.
 const pairs=[];
 for(const b of buildings){
  const cx=b.line.reduce((n,p)=>n+p[0],0)/b.line.length,cy=b.line.reduce((n,p)=>n+p[1],0)/b.line.length;
  for(const h of houses)if(Math.hypot(h.real[0][0]-cx,h.real[0][1]-cy)<60){const share=likeness(h,b.line);if(share>.3)pairs.push({b,h,share});}
 }
 const of=new Map(),taken=new Set();
 for(const p of pairs.sort((a,b)=>b.share-a.share))if(!of.has(p.b.id)&&!taken.has(p.h)){of.set(p.b.id,p);taken.add(p.h);}
 const stilFile=path.join(REF,`stil-${name}.json`);
 const stilRaw=fs.existsSync(stilFile)?JSON.parse(fs.readFileSync(stilFile,'utf8')):{};
 const stil=new Map(Object.entries(Array.isArray(stilRaw.huse)?Object.fromEntries(stilRaw.huse.map(h=>[h.id,h])):stilRaw.huse||stilRaw));
 const out=buildings.map(b=>{
  const ring=b.line.slice(0,-1),centre=[ring.reduce((n,p)=>n+p[0],0)/ring.length,ring.reduce((n,p)=>n+p[1],0)/ring.length];
  const z=ring.map(p=>p[2]).filter(v=>v!==undefined),floor=groundAt(centre);
  const shape=wings({geometry:[...ring,ring[0]]}),main=shape.out.reduce((a,c)=>c[2]*c[3]>a[2]*a[3]?c:a);
  // The outline is the roof edge seen from above. Its highest corner is not the
  // ridge: parts of a house stand at different heights. A ridge is only taken
  // where the outline goes up over a gable: a top corner midway between two
  // lower ones, straight across the end, at a pitch a roof can have.
  let edge=null,ridge=null;
  if(z.length&&floor!==null){
   const low=Math.min(...z),high=Math.max(...z),eaves=median(z.filter(v=>v<=(low+high)/2+.05))-floor;
   if(eaves>1.6&&eaves<25){edge=eaves;
    const tops=[];
    ring.forEach((p,i)=>{
     const q=ring[(i+ring.length-1)%ring.length],r=ring[(i+1)%ring.length];
     if([p,q,r].some(v=>v[2]===undefined))return;
     const left=Math.hypot(p[0]-q[0],p[1]-q[1]),right=Math.hypot(p[0]-r[0],p[1]-r[1]),across=Math.hypot(r[0]-q[0],r[1]-q[1]);
     const rise=p[2]-(q[2]+r[2])/2,pitch=Math.atan2(rise,across/2)*180/Math.PI;
     if(rise>.6&&Math.abs(q[2]-r[2])<.5&&Math.min(left,right)>.65*Math.max(left,right)&&(left+right)<1.08*across&&pitch>15&&pitch<55)tops.push(p[2]-floor);
    });
    if(tops.length&&median(tops)>eaves+.6)ridge=median(tops);
   }
  }
  const match=of.get(b.id),sure=match&&match.share>=.55?match:null;
  const house={id:b.id,spilId:sure?sure.h.id:null,parring:match?round(match.share,2):0,
   beskyttet:match&&guarded.get(match.h.id)||null,
   omrids:field(ring.map(p=>[...utm(degrees(p)),...p.slice(2)].map(v=>round(v,2))),DATA),
   jordhoejde:floor===null?field(null,GUESS):field(round(floor,2),DATA),
   hoejdeTagkant:edge===null?field(null,GUESS):field(round(edge,2),DATA),
   hoejdeKip:ridge===null?field(null,GUESS):field(round(ridge,2),DATA),
   tagform:ridge===null?field(null,GUESS):field('saddeltag',DATA),
   tagmateriale:field(null,GUESS),vaegmateriale:field(null,GUESS),etager:field(null,GUESS),byggeaar:field(null,GUESS),
   anvendelse:field(b.type==='Bygning'?null:b.type,b.type==='Bygning'?GUESS:DATA),tagfarve:field(null,GUESS),vaegfarve:field(null,GUESS)};
  // What the photograph and register work has found, keyed by the same id.
  const found=stil.get(b.id)||{};
  for(const key of Object.keys(house)){
   const value=found[key];
   if(!house[key]?.kilde||['omrids','jordhoejde','hoejdeTagkant','hoejdeKip'].includes(key)||value===undefined||value===null)continue;
   const v=typeof value==='object'&&!Array.isArray(value)?value.v??value.vaerdi:value,sikkerhed=value.sikkerhed,kilde=value.kilde||PHOTO;
   // Measured data stands, except the roof shape a photograph shows clearly.
   if(v===null||v===undefined||house[key].kilde===DATA&&!(key==='tagform'&&kilde===PHOTO&&sikkerhed>=.6))continue;
   house[key]={v,kilde,...sikkerhed===undefined?{}:{sikkerhed}};
  }
  // No measured ridge but a hipped roof on the photograph: a usual pitch.
  if(edge!==null&&ridge===null&&/valm/i.test(house.tagform.v||'')&&(house.tagform.sikkerhed??1)>=.6)
   house.hoejdeKip=field(round(edge+Math.min(Math.min(main[2],main[3])/2*Math.tan(40*Math.PI/180),7),2),GUESS);
  for(const [key,v] of Object.entries(rules[b.id]||{}))if(house[key]?.kilde)house[key]=field(v.v??v,v.kilde||GUESS);
  if(rules[b.id]?.springOver)house.beskyttet=house.beskyttet||'rettelsesfilen';
  return {house,match:sure,centre,area:shape.area,shape};
 });
 fs.mkdirSync(path.join(root,'data/husfabrik'),{recursive:true});
 fs.writeFileSync(path.join(root,'data/husfabrik',name+'.json'),
  `{"kilde":"Indeholder data fra GeoDanmark og Skråfoto, Klimadatastyrelsen og GeoDanmark, CC BY 4.0","bbox":${JSON.stringify(bbox)},"crs":"EPSG:25832","huse":[\n${out.map(o=>JSON.stringify(o.house)).join(',\n')}\n]}\n`);
 fs.writeFileSync(path.join(root,'data/husfabrik/beskyttet.json'),JSON.stringify(Object.fromEntries(guarded))+'\n');

 // ---- The first houses to try: in the harbour, by the water, safely paired ----
 const count=+option('--vaelg')||0;
 if(count){
  const shore=h=>-world.SailingWorld.sample(...h.game).distance;
  const chosen=out.filter(o=>o.match&&o.match.share>=.6&&!o.house.beskyttet&&o.match.h.source.list==='buildings'&&o.match.h.source.port===preset?.port&&o.house.hoejdeTagkant.v!==null&&o.area>=35)
   .sort((a,b)=>shore(a.match.h)-shore(b.match.h)).slice(0,count);
  fs.mkdirSync(REF,{recursive:true});
  fs.writeFileSync(path.join(REF,'20-huse.json'),JSON.stringify({omraade:name,crs:'EPSG:25832',huse:chosen.map(o=>{
   const c=utm(degrees(o.centre)),[lon,lat]=degrees(o.centre);
   return {id:o.house.id,osmId:o.house.spilId,midte:c.map(v=>round(v,2)),latlon:[round(lat,7),round(lon,7)],spil:o.match.h.game.map(v=>round(v)),jordhoejde:o.house.jordhoejde.v,hoejdeTagkant:o.house.hoejdeTagkant.v,hoejdeKip:o.house.hoejdeKip.v,omrids:o.house.omrids.v};
  })},null,1)+'\n');
  console.log('valgt',chosen.length);
 }

 // ---- Into the game ----
 const listFile=option('--spil');
 if(listFile){
  const wanted=new Set(JSON.parse(fs.readFileSync(listFile,'utf8')).huse.map(h=>h.id)),changes={},skipped=[];
  for(const o of out){
   if(!wanted.has(o.house.id))continue;
   if(!o.match||o.house.beskyttet||o.house.hoejdeTagkant.v===null){skipped.push(o.house.id);continue;}
   const {h}=o.match;
   // The measured outline, moved as the game's own house was moved.
   const parts=o.shape.out.flatMap(([x,y,w,d])=>[round(x-h.shift[0]-(h.source.port?world.SeaChart.ports.find(p=>p.id===h.source.port).cx:0)),
    round(y-h.shift[1]-(h.source.port?world.SeaChart.ports.find(p=>p.id===h.source.port).cy:0)),round(w),round(d)]);
   const change={eaves:Math.round(o.house.hoejdeTagkant.v*10),angle:round(o.shape.angle,3),parts};
   // Only what is measured, or read off a photograph with some certainty.
   const good=(key,least)=>{const f=o.house[key];return f.kilde!==GUESS&&(f.sikkerhed??1)>=least?f.v:null;};
   if(o.house.hoejdeKip.v!==null)change.ridge=round(o.house.hoejdeKip.v);
   for(const [key,as,least] of [['vaegfarve','wall',.5],['tagfarve','roof',.6]])if(/^#[0-9a-f]{6}$/i.test(good(key,least)))change[as]=good(key,least);
   const form=good('tagform',.6)||'';
   if(/^halvvalm/i.test(form))change.shape=10;else if(/^valm/i.test(form))change.shape=20;else if(/^sad/i.test(form))change.shape=0;
   changes[h.id]=change;
  }
  fs.writeFileSync(path.join(root,'assets/house-factory.js'),`/* Husfabrik: outline, roof edge and ridge for houses the game already shows.
 * Indeholder data fra GeoDanmark og Skråfoto, Klimadatastyrelsen og GeoDanmark, CC BY 4.0.
 * Generated by scripts/husfabrik.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
const H=g.HouseFactory=${JSON.stringify(changes)};
for(const list of [...(g.SeaChart?.ports||[]).flatMap(p=>[p.buildings||[],p.town||[]]),...(g.IslandTowns||[]).map(t=>t.houses)])for(const h of list){
 const c=H[h[0]];if(!c)continue;
 h[3]=c.eaves;h[4]=c.angle;h.splice(5,h.length-5,...c.parts);
 if(c.shape===2)h[2]=2;else if(c.shape!==undefined)h[2]=h[2]%10+c.shape;
}
});
`);
  console.log('i spillet',Object.keys(changes).length,'sprunget over',skipped.length);
 }
 const matched=out.filter(o=>o.match&&!o.house.beskyttet);
 console.log('område',name,'bbox',bbox.join(','),'bygninger',out.length,'parret sikkert',out.filter(o=>o.match).length,'(mindst .55 overlap)','heraf beskyttet',out.filter(o=>o.match&&o.house.beskyttet).length,
  'med tagkant',out.filter(o=>o.house.hoejdeTagkant.v!==null).length,'med kip',out.filter(o=>o.house.hoejdeKip.v!==null).length,
  'median forskel tagkant mod spil',round(median(matched.filter(o=>o.house.hoejdeTagkant.v!==null).map(o=>Math.abs(o.house.hoejdeTagkant.v-o.match.h.house[3]/10))),2),
  'sekunder',round((Date.now()-started)/1000));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
