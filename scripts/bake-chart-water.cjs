'use strict';
// node scripts/bake-chart-water.cjs <dir>
// The lakes of the sea chart, from GeoDanmark. <dir> holds GeoPackage files in
// EPSG:25832 from Dataforsyningen's Download-API (process
// danmarks-geografi---geodanmark, at most 10 km2 each) covering the chart from
// Bøjden to Fjællebroen. Writes OuterMapData.lakes in assets/outer-map-data.js,
// so run it again after scripts/extract-outer-map.cjs. Needs Node 22.5 or later.
// © GeoDanmark, Klimadatastyrelsen and the municipalities, CC BY 4.0.
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..'),dir=process.argv[2];
if(!dir)throw Error('Usage: bake-chart-water.cjs <dir>');
const SMALLEST=5000,TOLERANCE=5,ORIGIN={lat:55.09265,lon:10.24020},PER_LON=63703.5624,PER_LAT=111325;

// UTM zone 32 back to latitude and longitude (Snyder's series, GRS80).
function lonLat(x,y){
 const a=6378137,e2=.00669438002290,ep=e2/(1-e2),k=.9996,e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2));
 const mu=y/k/(a*(1-e2/4-3*e2*e2/64-5*e2**3/256));
 const f=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1*e1/16-55*e1**4/32)*Math.sin(4*mu)+151*e1**3/96*Math.sin(6*mu);
 const C=ep*Math.cos(f)**2,T=Math.tan(f)**2,s=1-e2*Math.sin(f)**2,N=a/Math.sqrt(s),R=a*(1-e2)/s**1.5,D=(x-500000)/(N*k);
 const lat=f-N*Math.tan(f)/R*(D*D/2-(5+3*T+10*C-4*C*C-9*ep)*D**4/24+(61+90*T+298*C+45*T*T-252*ep-3*C*C)*D**6/720);
 const lon=(D-(1+2*T+C)*D**3/6+(5-2*C+28*T-3*C*C+8*ep+24*T*T)*D**5/120)/Math.cos(f);
 return [9+lon*180/Math.PI,lat*180/Math.PI];
}
// The outer rings of a GeoPackage geometry.
function rings(blob){
 const b=Buffer.from(blob),out=[];
 let o=8+[0,32,48,48,64][(b[3]>>1)&7];
 const u32=()=>{const v=le?b.readUInt32LE(o):b.readUInt32BE(o);o+=4;return v;};
 let le=true;
 (function read(){
  le=b[o]===1;o++;
  const type=u32(),dims=2+({1:1,2:1,3:2}[Math.floor(type/1000)]||0),kind=type%1000;
  if(kind===6){for(let n=u32();n>0;n--)read();return;}
  if(kind!==3)return;
  const count=u32();
  for(let r=0;r<count;r++){
   const points=[];
   for(let n=u32();n>0;n--,o+=8*dims)points.push(le?[b.readDoubleLE(o),b.readDoubleLE(o+8)]:[b.readDoubleBE(o),b.readDoubleBE(o+8)]);
   if(!r)out.push(points);
  }
 })();
 return out;
}
const away=([x,y],[a,b],[u,v])=>{const dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a-t*dx,y-b-t*dy);};
function simplify(points){
 if(points.length<3)return points;
 let far=0,index=0;
 for(let i=1;i<points.length-1;i++){const d=away(points[i],points[0],points.at(-1));if(d>far){far=d;index=i;}}
 if(far<=TOLERANCE)return [points[0],points.at(-1)];
 return [...simplify(points.slice(0,index+1)).slice(0,-1),...simplify(points.slice(index))];
}
const area=r=>Math.abs(r.reduce((sum,[x,y],i)=>{const [u,v]=r[(i+1)%r.length];return sum+(x*v-u*y)/2;},0));

const seen=new Set(),lakes=[];
for(const name of fs.readdirSync(dir).sort()){
 const db=new DatabaseSync(path.join(dir,name),{readOnly:true});
 const {column_name:column}=db.prepare("select column_name from gpkg_geometry_columns where table_name='soe'").get();
 for(const {g} of db.prepare(`select "${column}" as g from soe`).all()){
  if(!g)continue;
  for(const ring of rings(g)){
   const key=ring.length+':'+ring[0].join();
   if(seen.has(key)||area(ring)<SMALLEST)continue;
   seen.add(key);
   const points=simplify(ring).map(p=>{const [lon,lat]=lonLat(...p);return [Math.round((lon-ORIGIN.lon)*PER_LON),Math.round((lat-ORIGIN.lat)*PER_LAT)];});
   // Metres from the map origin, packed as steps.
   let x=0,y=0;
   lakes.push(points.flatMap(([a,b])=>{const step=[a-x,b-y];x=a;y=b;return step;}));
  }
 }
}
const file=path.join(root,'assets','outer-map-data.js'),g={};
require(file)(g);
const source=fs.readFileSync(file,'utf8'),from=source.indexOf('g.OuterMapData=')+15,to=source.indexOf(';\n});',from);
fs.writeFileSync(file,source.slice(0,from)+JSON.stringify({...g.OuterMapData,lakes})+source.slice(to));
console.log('lakes',lakes.length,(JSON.stringify(lakes).length/1024).toFixed(0)+' KB');
