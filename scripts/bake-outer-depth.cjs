'use strict';
// node --max-old-space-size=8000 scripts/bake-outer-depth.cjs <data.js> <ddm.tif> <emodnet.tif> [--box x0,y0,x1,y1] [--step metres] [--fetched "date"]
// Rebakes the depth grid of a map's open sea from Danmarks Dybdemodel (50 m),
// with EMODnet only where the Danish model has nothing. <data.js> is the map's
// data file (assets/outer-map-data.js, assets/oeresund-data.js); its "depth"
// entry is replaced. The box is in game metres and the step in real metres;
// without them the old grid's extent and 50 m are used. Run it again after the
// script that made the data file, which writes its own coarser depths.
// The South Funen map has a finer grid of its own inshore (sea-depth-data.js):
// inside it the outer grid repeats it, and round it the two are blended.
const fs=require('node:fs'),path=require('node:path');
const {readTiff,sampler}=require('./bake-sea-depth.cjs');
const UNIT=.25,BLEND=400,SHORE=500;
const smooth=t=>{const q=Math.max(0,Math.min(1,t));return q*q*(3-2*q);};

// The same symbols as `unpack` in assets/simulation/terrain.js: what a cell
// differs from its three neighbours above and left, in runs where it does not.
const symbol=s=>String.fromCharCode(35+s+(s+35>=92));
function pack(values,width){
 let out='',run=0;
 const flush=()=>{while(run){const n=Math.min(49,run);out+=symbol(n===1?20:39+n);run-=n;}};
 values.forEach((v,k)=>{
  const x=k%width,pred=(x?values[k-1]:0)+(k>=width?values[k-width]-(x?values[k-width-1]:0):0);
  const r=(((v-pred+128)%256)+256)%256-128;
  if(!r){run++;return;}
  flush();
  out+=Math.abs(r)<=20?symbol(r+20):symbol(89)+symbol(v/91|0)+symbol(v%91);
 });
 flush();return out;
}

// Depth in metres of a baked grid at a game point, as the game reads it.
function gridDepth(grid,cells,x,y){
 const {minX,minY,step,unit,width,height}=grid,u=(x-minX)/step,v=(y-minY)/step,i=Math.floor(u),j=Math.floor(v);
 let sum=0,weight=0;
 for(let dj=0;dj<2;dj++)for(let di=0;di<2;di++){
  const a=i+di,b=j+dj;if(a<0||b<0||a>=width||b>=height)continue;
  const value=cells[b*width+a],w=(di?u-i:1-u+i)*(dj?v-j:1-v+j);
  if(value){sum+=value*w;weight+=w;}
 }
 return weight>.05?sum/weight*unit:null;
}

// `real(x,y)` is the survey at a game point, `inner` a finer grid with its cells.
function bake({box,step,real,inner,innerCells,scale}){
 const width=Math.ceil((box.maxX-box.minX)/step)+1,height=Math.ceil((box.maxY-box.minY)/step)+1;
 const band=BLEND*scale,edge=inner&&{x0:inner.minX,y0:inner.minY,x1:inner.minX+(inner.width-1)*inner.step,y1:inner.minY+(inner.height-1)*inner.step};
 const stats={danish:0,wide:0,inner:0};
 const unused=new Uint8Array(width*height);
 let cells=Array.from({length:width*height},(_,k)=>{
  const x=box.minX+(k%width)*step,y=box.minY+Math.floor(k/width)*step;
  if(edge&&x>=edge.x0&&x<=edge.x1&&y>=edge.y0&&y<=edge.y1){
   // Only the rim is ever read from the outer grid.
   if(Math.min(x-edge.x0,edge.x1-x,y-edge.y0,edge.y1-y)>2*step){unused[k]=1;return null;}
   stats.inner++;return gridDepth(inner,innerCells,x,y)??real(x,y,stats);
  }
  const depth=real(x,y,stats);
  if(!edge||depth===null)return depth;
  const nx=Math.max(edge.x0,Math.min(edge.x1,x)),ny=Math.max(edge.y0,Math.min(edge.y1,y)),away=Math.hypot(x-nx,y-ny);
  if(away>=band)return depth;
  const there=gridDepth(inner,innerCells,nx,ny),own=real(nx,ny);
  return there===null||own===null?depth:Math.max(UNIT,depth+(there-own)*(1-smooth(away/band)));
 });
 // The game's coast is not quite the model's: carry depths in under the land.
 for(let pass=0;pass<Math.ceil(SHORE*scale/step);pass++){
  const next=cells.slice();
  for(let k=0;k<cells.length;k++){
   if(cells[k]!==null||unused[k])continue;
   const i=k%width,j=Math.floor(k/width);let sum=0,n=0;
   for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const a=i+di,c=j+dj;if(a>=0&&c>=0&&a<width&&c<height&&cells[c*width+a]!==null){sum+=cells[c*width+a];n++;}}
   if(n)next[k]=sum/n;
  }
  cells=next;
 }
 const values=Uint8Array.from(cells,d=>d===null?0:Math.max(1,Math.min(255,Math.round(d/UNIT))));
 // Cells no one reads cost nothing when they follow their neighbours.
 for(let k=0;k<values.length;k++)if(unused[k]){const x=k%width;values[k]=(x?values[k-1]:0)+(k>=width?values[k-width]-(x?values[k-width-1]:0):0);}
 return {grid:{minX:box.minX,minY:box.minY,step,unit:UNIT,width,height,packed:pack(values,width)},values,stats};
}
module.exports={bake,pack,gridDepth};

if(require.main===module){
 const args=process.argv.slice(2),option=name=>{const i=args.indexOf('--'+name);return i<0?null:args.splice(i,2)[1];};
 const boxText=option('box'),stepText=option('step'),fetched=option('fetched');
 const [file,ddmFile,wideFile]=args;
 if(!file||!ddmFile||!wideFile)throw Error('Usage: bake-outer-depth.cjs <data.js> <ddm.tif> <emodnet.tif>');
 const root=path.resolve(__dirname,'..');
 const source=fs.readFileSync(file,'utf8'),scope={};
 new Function('globalThis','module',source)(scope,undefined);
 // Either g.OuterMapData itself or a region under g.TackRegionData.
 const data=scope.OuterMapData||Object.values(scope.TackRegionData||{})[0];
 if(!data?.depth)throw Error(file+' has no depth grid.');
 let map,inner,innerCells,toLatLon;
 if(data.world){
  const {origin,metresPerDegree:per,horizontalScale:scale}=data.world;
  if(scale!==1||data.world.growths?.length)throw Error('A warped region needs its map projection.');
  map={horizontalScale:scale};toLatLon=(x,y)=>[origin.lat+y/per.north,origin.lon+x/per.east];
 }else{
  const g={};for(const name of ['archipelago','sea-depth-data'])require(path.join(root,'assets',name+'.js'))(g);
  map=g.ArchipelagoData;inner=g.SeaDepthData;innerCells=Buffer.from(inner.data,'base64');
  const {origin}=map;
  toLatLon=(x,y)=>{const m=map.toMetric(x,y);return [origin.lat+m.y/111325,origin.lon+m.x/63703.5624];};
 }
 const scale=map.horizontalScale,old=data.depth;
 const [x0,y0,x1,y1]=boxText?boxText.split(',').map(Number):[old.minX,old.minY,old.minX+(old.width-1)*old.step,old.minY+(old.height-1)*old.step];
 const danish=sampler(readTiff(fs.readFileSync(ddmFile))),wide=sampler(readTiff(fs.readFileSync(wideFile)));
 const real=(x,y,stats)=>{
  const at=toLatLon(x,y);let depth=danish(...at);
  if(depth!==null){if(stats)stats.danish++;return depth;}
  depth=wide(...at);if(depth!==null&&stats)stats.wide++;return depth;
 };
 const step=Number(stepText||50)*scale;
 const {grid,stats}=bake({box:{minX:x0,minY:y0,maxX:x1,maxY:y1},step,real,inner,innerCells,scale});
 if(fetched)grid.credit=`Danmarks Dybdemodel 50 m, Geodatastyrelsen, hentet ${fetched}; EMODnet Bathymetry (DTM 2024), CC BY 4.0`;
 const from=source.indexOf('"depth":{'),to=source.indexOf('}',from)+1;
 if(from<0)throw Error('No depth entry to replace.');
 let out=source.slice(0,from)+'"depth":'+JSON.stringify(grid)+source.slice(to);
 if(fetched&&!out.includes('Danmarks Dybdemodel 50 m, Geodatastyrelsen'))out=out.replace('*/',`*
 * Open-sea depths: Indeholder data fra Geodatastyrelsen, Danmarks Dybdemodel,
 * 50 m opløsning, hentet ${fetched}. Model og data er ikke egnet til navigation.
 * Depths rebaked by scripts/bake-outer-depth.cjs. */`);
 fs.writeFileSync(file,out);
 const kb=n=>(n/1024).toFixed(0)+' KB';
 console.log(grid.width+' x '+grid.height+' cells; Danish '+stats.danish+', EMODnet '+stats.wide+', inner rim '+stats.inner+
  '; '+kb(Buffer.byteLength(source))+' -> '+kb(Buffer.byteLength(out)));
}
