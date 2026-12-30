'use strict';
// node scripts/bake-sea-depth.cjs raster.tif "credit text" [bay.tif "credit text"]
// Turns a depth raster into assets/sea-depth-data.js, a grid in game metres.
// The raster is a one-band GeoTIFF, uncompressed or deflate, in latitude and
// longitude (EMODnet, over WCS) or in EPSG:3034 (Danmarks Dybdemodel). Both
// elevations below zero and depths above zero are understood.
//  https://ows.emodnet-bathymetry.eu/wcs?service=WCS&version=2.0.1&request=GetCoverage
//  &coverageId=emodnet__mean&format=image/tiff&subset=Lat(54.98,55.13)&subset=Long(10.08,10.42)
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..');
// Grid spacing in game metres: 80 m of open water at quarter scale.
const STEP=20,UNIT=.25;

function readTiff(buffer){
 const le=buffer.toString('ascii',0,2)==='II';
 const u16=o=>le?buffer.readUInt16LE(o):buffer.readUInt16BE(o),u32=o=>le?buffer.readUInt32LE(o):buffer.readUInt32BE(o);
 if(u16(2)!==42)throw Error('Not a classic GeoTIFF.');
 const SIZE={1:1,2:1,3:2,4:4,11:4,12:8},tags={};
 const ifd=u32(4);
 for(let i=0;i<u16(ifd);i++){
  const at=ifd+2+i*12,tag=u16(at),type=u16(at+2),count=u32(at+4),size=SIZE[type];
  if(!size)continue;
  const from=size*count>4?u32(at+8):at+8;
  if(type===2){tags[tag]=buffer.toString('latin1',from,from+count).replace(/\0+$/,'');continue;}
  tags[tag]=Array.from({length:count},(_,k)=>{const o=from+k*size;return type===3?u16(o):type===4?u32(o):type===12?(le?buffer.readDoubleLE(o):buffer.readDoubleBE(o)):type===11?(le?buffer.readFloatLE(o):buffer.readFloatBE(o)):buffer[o];});
 }
 const width=tags[256][0],height=tags[257][0],bytes=tags[258][0]/8,format=tags[339]?.[0]??1;
 const compression=tags[259]?.[0]??1,predictor=tags[317]?.[0]??1,tiled=Boolean(tags[322]);
 if(![1,8,32946].includes(compression))throw Error('Unsupported compression '+compression+'. Convert to deflate.');
 if((tags[277]?.[0]??1)!==1)throw Error('One band expected.');
 const bw=tiled?tags[322][0]:width,bh=tiled?tags[323][0]:tags[278]?.[0]??height;
 const offsets=tags[tiled?324:273],counts=tags[tiled?325:279],across=Math.ceil(width/bw);
 const values=new Float32Array(width*height);
 offsets.forEach((offset,n)=>{
  let block=buffer.subarray(offset,offset+counts[n]);
  if(compression!==1)block=zlib.inflateSync(block);
  const x0=(n%across)*bw,y0=Math.floor(n/across)*bh,row=bw*bytes;
  for(let j=0;j<bh&&y0+j<height;j++){
   let line=Buffer.from(block.subarray(j*row,(j+1)*row)),little=le;
   if(predictor!==1){
    for(let i=predictor===2?bytes:1;i<line.length;i+=predictor===2?bytes:1){
     if(predictor===3){line[i]=(line[i]+line[i-1])&255;continue;}
     if(bytes===2){const v=(le?line.readUInt16LE(i)+line.readUInt16LE(i-2):line.readUInt16BE(i)+line.readUInt16BE(i-2))&65535;le?line.writeUInt16LE(v,i):line.writeUInt16BE(v,i);}
     else{const v=(le?line.readUInt32LE(i)+line.readUInt32LE(i-4):line.readUInt32BE(i)+line.readUInt32BE(i-4))>>>0;le?line.writeUInt32LE(v,i):line.writeUInt32BE(v,i);}
    }
    // The float predictor stores the byte planes, most significant first.
    if(predictor===3){const planes=line;line=Buffer.alloc(row);for(let i=0;i<bw;i++)for(let b=0;b<bytes;b++)line[i*bytes+b]=planes[b*bw+i];little=false;}
   }
   for(let i=0;i<bw&&x0+i<width;i++){
    const o=i*bytes;
    values[(y0+j)*width+x0+i]=format===3?(bytes===4?(little?line.readFloatLE(o):line.readFloatBE(o)):(little?line.readDoubleLE(o):line.readDoubleBE(o))):format===2?(little?line.readIntLE(o,bytes):line.readIntBE(o,bytes)):(little?line.readUIntLE(o,bytes):line.readUIntBE(o,bytes));
   }
  }
 });
 const keys=tags[34735]||[],key=id=>{for(let i=4;i<keys.length;i+=4)if(keys[i]===id)return keys[i+3];};
 let scaleX,scaleY,left,top;
 if(tags[33550]){const [sx,sy]=tags[33550],[i,j,,x,y]=tags[33922];scaleX=sx;scaleY=sy;left=x-i*sx;top=y+j*sy;}
 else{const m=tags[34264];if(m[1]||m[4])throw Error('A rotated raster is not supported.');scaleX=m[0];scaleY=-m[5];left=m[3];top=m[7];}
 // Coordinates of the first pixel's centre.
 if(key(1025)!==2){left+=scaleX/2;top-=scaleY/2;}
 const epsg=key(3072)??key(2048),nodata=tags[42113]===undefined?NaN:Number(tags[42113]);
 return {width,height,values,scaleX,scaleY,left,top,epsg,nodata};
}
// ETRS89-LCC Europe (EPSG:3034) on GRS80, forward only.
function lcc(lat,lon){
 const a=6378137,f=1/298.257222101,e=Math.sqrt(f*(2-f)),rad=Math.PI/180;
 const m=p=>Math.cos(p)/Math.sqrt(1-(e*Math.sin(p))**2),t=p=>Math.tan(Math.PI/4-p/2)/((1-e*Math.sin(p))/(1+e*Math.sin(p)))**(e/2);
 const p1=35*rad,p2=65*rad,p0=52*rad,n=Math.log(m(p1)/m(p2))/Math.log(t(p1)/t(p2)),F=m(p1)/(n*t(p1)**n);
 const r=a*F*t(lat*rad)**n,r0=a*F*t(p0)**n,theta=n*(lon-10)*rad;
 return [4000000+r*Math.sin(theta),2800000+r0-r*Math.cos(theta)];
}
function projectionOf(epsg){
 if(epsg===4326||epsg===4258)return (lat,lon)=>[lon,lat];
 if(epsg===3034)return lcc;
 throw Error('Unsupported coordinate system EPSG:'+epsg);
}
// Depth in metres at a point, from the pixels around it that lie in water.
function sampler(raster){
 const {width,height,values,scaleX,scaleY,left,top,nodata}=raster,project=projectionOf(raster.epsg);
 // Counted in a loop: the national model has too many pixels for an array.
 let valid=0,below=0;
 for(const v of values)if(Number.isFinite(v)&&v!==nodata&&v!==0){valid++;if(v<0)below++;}
 const sign=below>valid/2?-1:1;
 return (lat,lon)=>{
  const [x,y]=project(lat,lon),u=(x-left)/scaleX,v=(top-y)/scaleY,i=Math.floor(u),j=Math.floor(v);
  let sum=0,weight=0;
  for(const [di,dj] of [[0,0],[1,0],[0,1],[1,1]]){
   const a=i+di,b=j+dj;if(a<0||b<0||a>=width||b>=height)continue;
   const raw=values[b*width+a],depth=raw*sign,w=(di?u-i:1-u+i)*(dj?v-j:1-v+j);
   if(Number.isFinite(raw)&&raw!==nodata&&depth>0){sum+=depth*w;weight+=w;}
  }
  return weight>.05?sum/weight:null;
 };
}
// The inner part of Faaborg Fjord, metres east and north of the map origin,
// where a finer raster (Danmarks Dybdemodel) takes over when one is given.
const BAY={x0:-2300,x1:300,y0:-900,y1:1300};
function bake(raster,credit,finer){
 const scope={};require(path.join(root,'assets/archipelago.js'))(scope);
 const map=scope.ArchipelagoData,b=map.fieldBounds,depthAt=sampler(raster),bayAt=finer&&sampler(finer);
 const width=Math.ceil((b.maxX-b.minX)/STEP)+1,height=Math.ceil((b.maxY-b.minY)/STEP)+1;
 let cells=Array.from({length:width*height},(_,k)=>{
  const m=map.toMetric(b.minX+(k%width)*STEP,b.minY+Math.floor(k/width)*STEP);
  const at=[map.origin.lat+m.y/111325,map.origin.lon+m.x/63703.5624];
  const fine=bayAt&&m.x>BAY.x0&&m.x<BAY.x1&&m.y>BAY.y0&&m.y<BAY.y1?bayAt(...at):null;
  return fine??depthAt(...at);
 });
 // The raster's coast is coarser than the chart's. Carry the nearest depths a
 // few cells in under the land, so that there is a value along every shore.
 for(let pass=0;pass<6;pass++)cells=cells.map((value,k)=>{
  if(value!==null)return value;
  const i=k%width,j=Math.floor(k/width),near=[];
  for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const a=i+di,c=j+dj;if(a>=0&&c>=0&&a<width&&c<height&&cells[c*width+a]!==null)near.push(cells[c*width+a]);}
  return near.length?near.reduce((n,d)=>n+d,0)/near.length:null;
 });
 const bytes=Buffer.from(cells.map(d=>d===null?0:Math.max(1,Math.min(255,Math.round(d/UNIT)))));
 return {minX:b.minX,minY:b.minY,step:STEP,unit:UNIT,width,height,credit,data:bytes.toString('base64')};
}
module.exports={readTiff,lcc,sampler,bake};
if(require.main===module){
 const [file,credit,bayFile,bayCredit]=process.argv.slice(2);
 if(!file||!credit)throw Error('Usage: bake-sea-depth.cjs raster.tif "credit text" [bay.tif "credit text"]');
 const text=[credit,bayCredit].filter(Boolean).join('\n * ');
 const grid=bake(readTiff(fs.readFileSync(file)),[credit,bayCredit].filter(Boolean).join(' · '),bayFile&&readTiff(fs.readFileSync(bayFile))),out=path.join(root,'assets/sea-depth-data.js');
 fs.writeFileSync(out,`/* ${text}
 * Depths in steps of ${UNIT} m, 0 is no data. Not for navigation.
 * Generated by scripts/bake-sea-depth.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
g.SeaDepthData=${JSON.stringify(grid)};
});
`);
 console.error(grid.width+' x '+grid.height+' cells, '+fs.statSync(out).size+' bytes');
}
