'use strict';
// Shared by the husfabrik scripts: the game's metres, UTM and GeoDanmark's
// downloaded sheets (GeoPackage, CRS84).
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const world={};require('../assets/archipelago.js')(world);
const {origin}=world.ArchipelagoData,PER_LON=63703.5624,PER_LAT=111325;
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
function wkb(b,o){
 const type=b.readUInt32LE(o+1),dim=type>=3000?4:type>=1000?3:2,kind=type%1000;o+=5;
 const points=()=>{const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){const p=metric(b.readDoubleLE(o),b.readDoubleLE(o+8));if(dim>2){const z=b.readDoubleLE(o+16);if(z>-5&&z<200)p.push(z);}out.push(p);o+=8*dim;}return out;};
 if(kind===2)return [[points()],o];
 if(kind===3){const n=b.readUInt32LE(o);o+=4;const rings=[];for(let i=0;i<n;i++)rings.push(points());return [[rings[0]],o];}
 if(kind===1)return [[],o+8*dim];
 const n=b.readUInt32LE(o);o+=4;const out=[];for(let i=0;i<n;i++){const [g,next]=wkb(b,o);out.push(...g);o=next;}return [out,o];
}
// reader(folder)(table) gives each row once, its lines in game metres.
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
module.exports={metric,degrees,utm,reader};
