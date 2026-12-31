'use strict';
// Husfabrik, before the photographs: where each house of a village really
// stands, its outline, the ground under it and its roof edge.
//
//   node scripts/husfabrik-omrids.cjs <houses.json> <town id> [more ids] [--alle]
//
// Town ids are those of assets/island-towns.js (horne-by, soeby-by ...). Houses
// already described or built by hand are left out; --alle takes the described
// ones too. The result is what husfabrik-fotos.py and husfabrik-ark.py read;
// write it outside the repository.
// A house's id is its OpenStreetMap way, so its real place is asked of Overpass
// (only the way ids are sent; no key). Outline and heights come from
// GeoDanmark: husfabrik-hent.cjs reads the Dataforsyningen key from
// ~/Documents/TACK-referencer/byer/dataforsyningen-token.txt, never printed.
// A house GeoDanmark has no footprint for gets the game's own box.
// Contains data © OpenStreetMap contributors (ODbL) and GeoDanmark (CC BY 4.0).
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {metric,degrees,utm,reader}=require('./husfabrik-geo.cjs');
const root=path.resolve(__dirname,'..'),RAW=path.join(os.homedir(),'Documents/TACK-referencer/data-klodser/husfabrik/raa');
const SERVER='https://overpass-api.de/api/interpreter',MARGIN=60;

const inside=([x,y],ring)=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(a[1]>y!==b[1]>y&&x<a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]))hit=!hit;}return hit;};
// Height from the six nearest points of roads, slopes and coast.
const groundAt=(points,[x,y])=>{
 let sum=0,weight=0;
 for(const [d,z] of points.map(p=>[Math.hypot(p[0]-x,p[1]-y),p[2]]).sort((a,b)=>a[0]-b[0]).slice(0,6)){const k=1/Math.max(d,1)**2;sum+=k*z;weight+=k;}
 return weight?sum/weight:null;
};
// One house: its game row, its real place in metres and GeoDanmark around it.
function record(town,house,place,ground,feet){
 const floor=groundAt(ground,place),ring=feet.find(r=>inside(place,r));
 const [w,d]=house.slice(7,9),c=Math.cos(house[4]),s=Math.sin(house[4]);
 const box=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[place[0]+i*w/2*c-j*d/2*s,place[1]+i*w/2*s+j*d/2*c]);
 const z=ring?ring.filter(p=>p.length>2).map(p=>p[2]).sort((a,b)=>a-b):[];
 const eaves=z.length&&floor!==null?Math.max(2,Math.min(12,z[z.length>>1]-floor)):house[3]/10;
 return {id:String(house[0]),town,omrids:{v:(ring?ring.slice(0,-1):box).map(p=>utm(degrees(p)))},jordhoejde:{v:floor},hoejdeTagkant:{v:eaves},hoejdeKip:{v:null},matched:!!ring};
}
async function centres(ids){
 const out=new Map();
 for(let i=0;i<ids.length;i+=400){
  const r=await fetch(SERVER,{method:'POST',headers:{'User-Agent':'house-outline/1.0','Content-Type':'application/x-www-form-urlencoded'},
   body:'data='+encodeURIComponent(`[out:json][timeout:90];way(id:${ids.slice(i,i+400).join(',')});out center;`)});
  if(!r.ok)throw Error('Overpass svarede '+r.status);
  for(const e of (await r.json()).elements)if(e.center)out.set(e.id,metric(e.center.lon,e.center.lat));
 }
 return out;
}
async function run(file,towns,all){
 const world={};for(const name of ['island-towns','outer-towns'])require(path.join(root,'assets',name+'.js'))(world);
 const described=require(path.join(root,'assets/house-details.js')),guarded=require(path.join(root,'data/husfabrik/beskyttet.json'));
 const huse=[];
 for(const id of towns){
  const town=world.IslandTowns.find(t=>t.id===id);if(!town)throw Error('Ukendt by: '+id);
  const houses=town.houses.filter(h=>!guarded[h[0]]&&(all||!described[h[0]]));
  const at=await centres(houses.map(h=>h[0])),found=houses.filter(h=>at.has(h[0]));
  if(!found.length){console.log(id,'ingen huse at hente');continue;}
  const xs=found.map(h=>at.get(h[0])[0]),ys=found.map(h=>at.get(h[0])[1]);
  const bbox=[[Math.min(...xs)-MARGIN,Math.min(...ys)-MARGIN],[Math.max(...xs)+MARGIN,Math.max(...ys)+MARGIN]].flatMap(p=>utm(degrees(p))).map(Math.round);
  const raw=path.join(RAW,id);
  if(!fs.existsSync(raw)||!fs.readdirSync(raw).some(f=>f.endsWith('.gpkg')))await require('./husfabrik-hent.cjs')(bbox,raw);
  const layer=reader(raw);
  const ground=['vejmidte','vejkant','skraent','kyst'].flatMap(t=>layer(t).flatMap(r=>r.lines.flat())).filter(p=>p.length>2);
  const feet=layer('bygning').flatMap(b=>b.lines);
  const records=found.map(h=>record(id,h,at.get(h[0]),ground,feet));
  console.log(id,records.length,'huse,',records.filter(r=>r.matched).length,'med omrids fra GeoDanmark,',houses.length-found.length,'ikke fundet i OSM');
  huse.push(...records.map(({matched,...r})=>r));
 }
 fs.writeFileSync(file,JSON.stringify({huse}));
}
module.exports={record,groundAt};
if(require.main===module){
 const args=process.argv.slice(2),[file,...towns]=args.filter(a=>!a.startsWith('--'));
 if(!towns.length){console.error('Brug: husfabrik-omrids.cjs <huse.json> <by-id> [flere] [--alle]');process.exit(1);}
 run(file,towns,args.includes('--alle')).catch(error=>{console.error(error.message);process.exitCode=1;});
}
