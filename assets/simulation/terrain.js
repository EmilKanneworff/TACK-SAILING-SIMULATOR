/* FRI VIND — fixed archipelago and compliant seabed contact. Metres, SI units.
 * World x=east, y=north, z=up. Terrain never follows the boat or camera.
 * Open water has surveyed depths, not for navigation; harbours and the lack of
 * data keep a calibrated game bed. No structural damage or tidal model.
 * Reefs and shoals are mapped, their depths assumed.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>{const q=clamp(t,0,1);return q*q*(3-2*q);};
// A single set of hand-drawn polygons drives rendering, map and collision.
const DATA=g.ArchipelagoData;
if(!DATA)throw Error('Øhavets lokale geodata mangler.');
const ISLANDS=DATA.lands.map(i=>{const xs=i.points.map(p=>p.x),ys=i.points.map(p=>p.y);return {...i,minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys),cx:(Math.min(...xs)+Math.max(...xs))/2,cy:(Math.min(...ys)+Math.max(...ys))/2,rx:(Math.max(...xs)-Math.min(...xs))/2,ry:(Math.max(...ys)-Math.min(...ys))/2,phase:0,sea:waveCoast(i)};});
// Waves pass the mouth of a notch as if it were shut: a canal a few metres wide
// lets no sea into the harbour.
function waveCoast(i){const notch=(i.quays||[]).filter(q=>q[2]);return notch.length?i.points.filter((_,k)=>!notch.some(([from,to])=>k>from&&k<to)):i.points;}
function radius(){return 1;}
function seabedDepth(worldDistance){
 // Preserve the wider depth profile of the compressed archipelago.
 const distance=worldDistance/DATA.horizontalScale;
 const near=100,shoulder=near*.115,deep=30;
 const base=distance<near?distance*.115:deep-(deep-shoulder)*Math.exp(-(distance-near)*.115/(deep-shoulder));
 if(worldDistance>=36)return base;
 // The first metres form the beach. Then the bed drops below the working
 // depth of keels and foils, with a smooth join to the offshore floor.
 const extra=6*smooth(worldDistance/6)*(1-smooth((worldDistance-9)/27));
 return base+extra;
}
const shoreEdges=new WeakMap();
function edgesFor(pts){
 const cached=shoreEdges.get(pts);
 if(cached)return cached;
 const edges=new Float64Array(pts.length*6);
 for(let k=0,j=pts.length-1;k<pts.length;j=k++){
  const a=pts[j],b=pts[k],dx=b.x-a.x,dy=b.y-a.y;
  edges.set([a.x,a.y,b.y,dx,dy,dx*dx+dy*dy||1],k*6);
 }
 shoreEdges.set(pts,edges);
 return edges;
}
// Each 1:1 harbour has level ground behind vertical quays and a dredged
// basin in front of them. Natural shores beside a quay keep their own shelf.
const HARBOURS=DATA.harbours||[],quayEdges=new WeakMap();
function quayFlags(i){
 if(!i.quays)return null;
 let flags=quayEdges.get(i);
 if(!flags){
  flags=new Uint8Array(i.points.length);
  // Edge k runs from point k-1 to point k.
  for(const [from,to] of i.quays)flags.fill(1,from+1,to+1);
  quayEdges.set(i,flags);
 }
 return flags;
}
function harbourAt(x,y,scale=1.3){
 for(const h of HARBOURS){
  const dx=x-h.x,dy=y-h.y,reach=h.radius*scale;
  if(dx*dx+dy*dy<reach*reach)return h;
 }
 return null;
}
// The ring around a 1:1 harbour squeezes the land radially. Smooth the
// surveyed heights over 80 m there, so hills do not turn into spikes.
const reliefGrids=new Map(),reliefStep=10;
function reliefGrid(h,sample){
 let grid=reliefGrids.get(h);
 if(grid)return grid;
 const n=2*Math.ceil(h.outer/reliefStep)+1,x0=h.x-(n-1)/2*reliefStep,y0=h.y-(n-1)/2*reliefStep;
 let values=new Float64Array(n*n);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)values[j*n+i]=sample(x0+i*reliefStep,y0+j*reliefStep);
 for(const [across,down] of [[1,0],[0,1]]){
  const next=new Float64Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   let sum=0;
   for(let k=-4;k<=4;k++)sum+=(5-Math.abs(k))*values[clamp(j+k*down,0,n-1)*n+clamp(i+k*across,0,n-1)];
   next[j*n+i]=sum/25;
  }
  values=next;
 }
 grid={n,x0,y0,values};reliefGrids.set(h,grid);
 return grid;
}
function reliefAt(i,x,y){
 const sample=g.ArchipelagoRelief?.sample;
 if(!sample)return Math.max(.14,i.hill);
 for(const h of HARBOURS){
  const dx=x-h.x,dy=y-h.y,r2=dx*dx+dy*dy;
  if(r2>=h.outer*h.outer)continue;
  const {n,x0,y0,values}=reliefGrid(h,sample),u=(x-x0)/reliefStep,v=(y-y0)/reliefStep;
  const a=Math.min(n-2,Math.floor(u)),b=Math.min(n-2,Math.floor(v)),p=u-a,q=v-b,k=b*n+a;
  const even=(values[k]*(1-p)+values[k+1]*p)*(1-q)+(values[k+n]*(1-p)+values[k+n+1]*p)*q;
  const inner=smooth((h.outer-Math.sqrt(r2))/60);
  return Math.max(.14,inner===1?even:even*inner+sample(x,y)*(1-inner));
 }
 return Math.max(.14,sample(x,y));
}
// A coastline has thousands of edges, but only a few can be the nearest one
// or be crossed by the inside test from a given 32 m square. Those are listed
// once per square, by way of a 256 m square, and give the same result.
const shoreTiles=new WeakMap(),COARSE=256,FINE=32;
function pickEdges(edges,flags,near,cross,x0,y0,size){
 const cx=x0+size/2,cy=y0+size/2,span=size*Math.SQRT2+1e-6,d=new Float64Array(near.length),least=[Infinity,Infinity];
 for(let n=0;n<near.length;n++){
  const k=near[n],px=cx-edges[k],py=cy-edges[k+1],dx=edges[k+3],dy=edges[k+4],t=clamp((px*dx+py*dy)/edges[k+5],0,1),kind=flags&&flags[k/6]?1:0;
  d[n]=Math.hypot(px-t*dx,py-t*dy);
  if(d[n]<least[kind])least[kind]=d[n];
 }
 const y1=y0+size+1e-6,left=x0-1e-6,low=y0-1e-6;
 return {
  near:near.filter((k,n)=>d[n]<=least[flags&&flags[k/6]?1:0]+span),
  cross:cross.filter(k=>{const a=edges[k+1],b=edges[k+2],x=edges[k];return Math.min(a,b)<=y1&&Math.max(a,b)>=low&&Math.max(x,x+edges[k+3])>=left;})
 };
}
function shoreTile(i,x,y){
 let tiles=shoreTiles.get(i);
 if(!tiles){
  const edges=edgesFor(i.points),all=Int32Array.from({length:edges.length/6},(_,k)=>k*6);
  tiles={edges,flags:quayFlags(i),all,coarse:new Map(),fine:new Map()};shoreTiles.set(i,tiles);
 }
 const col=Math.floor(x/FINE),row=Math.floor(y/FINE),key=col*65536+row;
 let tile=tiles.fine.get(key);
 if(tile)return tile;
 const a=Math.floor(x/COARSE),b=Math.floor(y/COARSE),wide=a*65536+b;
 let parent=tiles.coarse.get(wide);
 if(!parent)tiles.coarse.set(wide,parent=pickEdges(tiles.edges,tiles.flags,tiles.all,tiles.all,a*COARSE,b*COARSE,COARSE));
 tile=pickEdges(tiles.edges,tiles.flags,parent.near,parent.cross,col*FINE,row*FINE,FINE);
 if(tiles.fine.size>8000)tiles.fine.clear();
 tiles.fine.set(key,tile);
 return tile;
}
function insideShore(edges,cross,x,y){
 let inside=false;
 for(let n=0;n<cross.length;n++){
  const k=cross[n],ay=edges[k+1];
  if((ay>y)!==(edges[k+2]>y)&&x<edges[k+3]*(y-ay)/edges[k+4]+edges[k])inside=!inside;
 }
 return inside;
}
function harbourSample(i,h,x,y){
 let natural=Infinity,quay=Infinity;
 const edges=edgesFor(i.points),flags=quayFlags(i),{near,cross}=shoreTile(i,x,y);
 for(let n=0;n<near.length;n++){
  const k=near[n],dx=edges[k+3],dy=edges[k+4],px=x-edges[k],py=y-edges[k+1];
  const t=clamp((px*dx+py*dy)/edges[k+5],0,1),d=(px-t*dx)**2+(py-t*dy)**2;
  if(flags&&flags[k/6]){if(d<quay)quay=d;}else if(d<natural)natural=d;
 }
 const inside=insideShore(edges,cross,x,y);
 natural=Math.sqrt(natural);quay=Math.sqrt(quay);
 const distance=Math.min(natural,quay);
 if(!inside)return {distance,height:-Math.min(seabedDepth(natural),Math.max(h.depth,seabedDepth(quay))),island:i.id};
 const relief=reliefAt(i,x,y);
 const dx=x-h.x,dy=y-h.y,r=Math.sqrt(dx*dx+dy*dy)/h.radius;
 // Level by the water. Surveyed relief takes over inland and outside the zone.
 const level=(1-smooth((distance-14)/70))*(1-smooth((r-1)/.3));
 const ground=relief+(h.deck-relief)*level;
 return {distance:-distance,height:Math.min(distance*(quay<natural?20:.63),ground),island:i.id};
}
function islandSample(i,x,y){
 const harbour=harbourAt(x,y);
 if(harbour)return harbourSample(i,harbour,x,y);
 let best=Infinity;const edges=edgesFor(i.points),{near,cross}=shoreTile(i,x,y);
 for(let n=0;n<near.length;n++){
  const k=near[n],dx=edges[k+3],dy=edges[k+4],px=x-edges[k],py=y-edges[k+1];
  const t=clamp((px*dx+py*dy)/edges[k+5],0,1),d=(px-t*dx)**2+(py-t*dy)**2;
  if(d<best)best=d;
 }
 const inside=insideShore(edges,cross,x,y),distance=Math.sqrt(best)*(inside?-1:1);
 const height=inside?Math.min(-distance*.63,reliefAt(i,x,y)):-seabedDepth(distance);
 return {distance,height,island:i.id};
}
// Reefs and shoals of the chart. They lift the bed, so the boat grounds on
// them and the waves break there. The edge falls off by half a metre a metre.
const HAZARDS=(g.SeaChart?.hazards||[]).map(([, , ,depth,points])=>{
 const xs=points.map(q=>q[0]),ys=points.map(q=>q[1]),reach=60;
 return {depth,points,minX:Math.min(...xs)-reach,maxX:Math.max(...xs)+reach,minY:Math.min(...ys)-reach,maxY:Math.max(...ys)+reach};
});
function hazardHeight(x,y){
 let top=-Infinity;
 for(const h of HAZARDS){
  if(x<h.minX||x>h.maxX||y<h.minY||y>h.maxY)continue;
  let inside=false,near=Infinity;const pts=h.points;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
   const [ax,ay]=pts[j],[bx,by]=pts[i],dx=bx-ax,dy=by-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
   near=Math.min(near,(x-ax-t*dx)**2+(y-ay-t*dy)**2);
   if((by>y)!==(ay>y)&&x<(ax-bx)*(y-by)/(ay-by)+bx)inside=!inside;
  }
  top=Math.max(top,-h.depth-(inside?0:.5*Math.sqrt(near)));
 }
 return top;
}
// Surveyed depths (assets/sea-depth-data.js) take over from the synthetic bed in
// open water. The harbours keep their own basins, the fairways stay deep enough
// for the ferry, and the last metres shelve from the waterline.
// A grid is bytes in base64, or packed by scripts/bake-outer-depth.cjs: what each
// cell differs from its three neighbours above and left, in runs where it does not.
function unpack({packed,data,width,height}){
 const out=new Uint8Array(width*height);
 if(!packed){const raw=atob(data);for(let k=0;k<out.length;k++)out[k]=raw.charCodeAt(k);return out;}
 let at=0,k=0;
 const next=()=>{const c=packed.charCodeAt(at++);return c-35-(c>92);};
 while(at<packed.length){
  const s=next(),value=s===89?next()*91+next():null;
  let run=s>40&&s<89?s-39:1;
  const change=s>40?0:s-20;
  while(run--){
   const x=k%width;
   out[k]=value??(x?out[k-1]:0)+(k>=width?out[k-width]-(x?out[k-width-1]:0):0)+change;k++;
  }
 }
 return out;
}
const SURVEY=g.SeaDepthData,CELLS=SURVEY&&unpack(SURVEY),SHELF=12,FAIRWAY=4;
// Beyond the first survey lies another (assets/outer-map-data.js).
const OUTER=g.OuterMapData?.depth,OUTER_CELLS=OUTER&&unpack(OUTER);
function surveyedDepth(x,y){
 const outside=OUTER&&(x<SURVEY.minX||y<SURVEY.minY||x>SURVEY.minX+(SURVEY.width-1)*SURVEY.step||y>SURVEY.minY+(SURVEY.height-1)*SURVEY.step);
 const CELL=outside?OUTER_CELLS:CELLS,{minX,minY,step,unit,width,height}=outside?OUTER:SURVEY,u=(x-minX)/step,v=(y-minY)/step,i=Math.floor(u),j=Math.floor(v);
 let sum=0,weight=0;
 for(let dj=0;dj<2;dj++)for(let di=0;di<2;di++){
  const a=i+di,b=j+dj;if(a<0||b<0||a>=width||b>=height)continue;
  const value=CELL[b*width+a],w=(di?u-i:1-u+i)*(dj?v-j:1-v+j);
  if(value){sum+=value*w;weight+=w;}
 }
 return weight>.05?sum/weight*unit:null;
}
// The harbours keep their bed out past their last jetty, moored boat and buoy.
// The quarter-scale landings have no zone of their own.
const KEEP={'faaborg-havn':450,'dyreborg-havn':200,'bjorno-havn':170};
const KEPT=[...HARBOURS.map(h=>{const from=KEEP[h.id]??h.keep??h.radius*1.3;return {x:h.x,y:h.y,from,to:from+110};}),
 ...(g.SeaChart?.ports||[]).filter(p=>p.scale!==1||p.id==='avernako-havn').map(p=>({x:p.x,y:p.y,...p.id==='avernako-havn'?{from:170,to:240}:{from:60,to:110}}))];
// The bay north west of Faaborg Harbour has its own shallow bed up to the
// harbour. Its marina keeps water enough under the boats.
const BAY={x:-130,y:-400,ease:110},MARINA={x:-360,y:350,from:220,to:330,depth:3};
const fairways=new Map(),square=v=>Math.floor(v/64);
for(const points of [...(g.SeaChart?.routes||[]).map(r=>r[2]),g.SeaChart?.ferryRoute||[]])for(let k=1;k<points.length;k++){
 const [ax,ay]=points[k-1],[bx,by]=points[k],edge=[ax,ay,bx-ax,by-ay];
 for(let i=square(Math.min(ax,bx)-30);i<=square(Math.max(ax,bx)+30);i++)
  for(let j=square(Math.min(ay,by)-30);j<=square(Math.max(ay,by)+30);j++){
   const id=i*65536+j;if(!fairways.has(id))fairways.set(id,[]);fairways.get(id).push(edge);
  }
}
function bedDepth(x,y,depth,distance){
 let share=1;
 for(const k of KEPT){
  const d2=(x-k.x)**2+(y-k.y)**2;
  if(d2<k.to*k.to)share=Math.min(share,smooth((Math.sqrt(d2)-k.from)/(k.to-k.from)));
 }
 if(!g.TackRegion?.world)share=Math.max(share,smooth((BAY.x-x)/BAY.ease)*smooth((y-BAY.y)/BAY.ease));
 const real=share>0?surveyedDepth(x,y):null;
 if(real===null)return depth;
 let target=real*clamp(distance/SHELF,0,1);
 let near=Infinity;
 for(const [ax,ay,dx,dy] of fairways.get(square(x)*65536+square(y))||[]){
  const t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
  near=Math.min(near,(x-ax-t*dx)**2+(y-ay-t*dy)**2);
 }
 if(near<900)target=Math.max(target,Math.min(depth,FAIRWAY)*(1-smooth((Math.sqrt(near)-12)/18)));
 const berth=(x-MARINA.x)**2+(y-MARINA.y)**2;
 if(!g.TackRegion?.world&&berth<MARINA.to**2)target=Math.max(target,Math.min(depth,MARINA.depth)*(1-smooth((Math.sqrt(berth)-MARINA.from)/(MARINA.to-MARINA.from))));
 return depth+(target-depth)*share;
}
function sample(x,y,bare){
 let best={distance:900,height:-90,island:null};
 // A land farther off than the nearest shore found, and past the beach's own
 // profile, changes nothing. By a harbour's quays every land is asked.
 const plain=!harbourAt(x,y);
 for(const i of ISLANDS){
  const bx=Math.max(i.minX-x,0,x-i.maxX),by=Math.max(i.minY-y,0,y-i.maxY),off=Math.hypot(bx,by);
  if(off>Math.max(800,Math.abs(best.distance))||plain&&off>Math.max(36,best.distance))continue;
  const p=islandSample(i,x,y);if(p.height>best.height)best.height=p.height;if(p.distance<best.distance){best.distance=p.distance;best.island=p.island;}
 }
 if(SURVEY&&best.height<0&&best.distance>0)best.height=-bedDepth(x,y,-best.height,best.distance);
 best.height=Math.max(best.height,hazardHeight(x,y));
 if(g.SailingSlipway&&!bare)best.height=Math.max(best.height,g.SailingSlipway.height(x,y));
 return best;
}
function heightAt(x,y){return sample(x,y).height;}
// The bed as a keel meets it. A quay is a wall of its own (contact.js), and so
// are the sides of the ramp. The bottom runs on under their foot here, where
// `heightAt` rises like a cliff.
const HOME=new Map(HARBOURS.map(h=>[h,ISLANDS.filter(i=>i.quays&&i.points.some(p=>Math.hypot(p.x-h.x,p.y-h.y)<h.radius*1.3))]));
function footAt(h,x,y){
 for(const i of HOME.get(h)){
  const edges=edgesFor(i.points),flags=quayFlags(i),{near,cross}=shoreTile(i,x,y);let natural=Infinity,quay=Infinity;
  for(let n=0;n<near.length;n++){
   const k=near[n],dx=edges[k+3],dy=edges[k+4],px=x-edges[k],py=y-edges[k+1],t=clamp((px*dx+py*dy)/edges[k+5],0,1),d=(px-t*dx)**2+(py-t*dy)**2;
   if(flags[k/6]){if(d<quay)quay=d;}else if(d<natural)natural=d;
  }
  if(quay<16&&quay<natural&&insideShore(edges,cross,x,y))return -Math.min(seabedDepth(Math.sqrt(natural)),h.depth);
 }
 return null;
}
function floorAt(x,y){
 const h=harbourAt(x,y),foot=h?footAt(h,x,y):null,height=foot??sample(x,y,true).height,S=g.SailingSlipway,ramp=S?S.height(x,y):-Infinity;
 return ramp>height&&Math.abs(S.local(x,y).v)<=S.half?ramp:height;
}
// Distances are drawn at a quarter of their length away from the harbours. A
// hill of full height on a quarter of the ground stands like a volcano, so the
// drawn land is lower there. Wind and grounding still use the surveyed height.
function shownHeight(x,y,height=heightAt(x,y)){
 if(height<=1.5||DATA.horizontalScale===1)return height;
 let far=1;
 for(const h of HARBOURS){
  const edge=h.radius*1.3;
  far=Math.min(far,smooth((Math.hypot(x-h.x,y-h.y)-edge)/Math.max(60,h.outer-edge)));
 }
 return 1.5+(height-1.5)*(1-.58*far);
}
// Perimeter interpolation for existing shore effects, without changing shape.
function shorePoint(i,a,offset=0){
 if(typeof i==='string')i=ISLANDS.find(p=>p.id===i);
 const pts=i.points,n=pts.length,u=((a/(2*Math.PI)%1)+1)%1*n,j=Math.floor(u),f=u-j,p=pts[j],q=pts[(j+1)%n],x=p.x+(q.x-p.x)*f,y=p.y+(q.y-p.y)*f,dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy)||1;
 return {x:x+offset*dy/len,y:y-offset*dx/len};
}
const LANDMARKS=DATA.landmarks;
const areaBounds={...DATA.bounds},mapMargin=50*DATA.horizontalScale;
for(const i of ISLANDS.filter(q=>q.id!=='fyn'&&q.id!=='faaborg-havnekvarter'&&!q.mainland)){areaBounds.minX=Math.min(areaBounds.minX,i.minX-mapMargin);areaBounds.maxX=Math.max(areaBounds.maxX,i.maxX+mapMargin);areaBounds.minY=Math.min(areaBounds.minY,i.minY-mapMargin);areaBounds.maxY=Math.max(areaBounds.maxY,i.maxY+mapMargin);}
// Pier widths follow the drawing. Older quarter-scale ports have no width.
// Index only fixed structures. A moving buoy is a visual aid, not a wall.
// Expand each bucket by the reach of the largest boat to avoid searching
// neighbouring cells or testing hundreds of pier segments in open water.
const dockGrid=new Map(),cell=x=>Math.floor(x/32),key=(i,j)=>i*65536+j;
function addEdge(id,x,y,u,v,half,what=id){
  const dx=u-x,dy=v-y,len2=dx*dx+dy*dy;
  if(len2<.01)return null;
  const edge={id,x,y,dx,dy,len2,half,what},keys=[];
  for(let col=cell(Math.min(x,u)-22);col<=cell(Math.max(x,u)+22);col++)
   for(let row=cell(Math.min(y,v)-22);row<=cell(Math.max(y,v)+22);row++){
    const k=key(col,row);
    if(!dockGrid.has(k))dockGrid.set(k,[]);
    dockGrid.get(k).push(edge);keys.push(k);
   }
  edge.keys=keys;return edge;
}
// A harbour without a middle of its own lists its boats in world measure.
function mooredEdge({cx=0,cy=0},[x,y,bearing,length,kind]){
  // Ships are slimmer for their length than yachts.
  const a=bearing*Math.PI/180,half=length*(kind===2||kind>3?.11:.15),reach=length/2-half,c=Math.cos(a)*reach,d=Math.sin(a)*reach;
  return ['moored',cx+x-c,cy+y-d,cx+x+c,cy+y+d,half];
}
// The moored boats of a harbour as walls, made again from its list as it is
// now. sleepers.js puts boats of the game in the places of the small ones and
// lays new ones out, and a boat taken leaves another where she is: a wall kept
// from the old list stood round water where no boat lay.
const mooredWalls=new Map();
function remoor(port){
  for(const edge of mooredWalls.get(port)||[])for(const k of edge.keys){const list=dockGrid.get(k),i=list?.indexOf(edge)??-1;if(i>=0)list.splice(i,1);}
  mooredWalls.set(port,(port.boats||[]).map(row=>addEdge(...mooredEdge(port,row))).filter(Boolean));
}
// One moored boat is gone and another lies somewhere else (sleepers.js).
function reberth(port){remoor(port);}
// The chart often ends a jetty a few metres short of the shore it stands on.
// Jetties that touch are one walk, and a walk with no plank on land gets one
// gangway, from its end nearest the shore: on along the jetty's own line if
// land comes within GANGWAY metres, else straight in to the nearest land.
// A wooden jetty is never narrower than the usual one, so two feet fit on it.
const GANGWAY=5,INLAND=-.6,PLANKS_WIDE=.85;
function reachShore(port){
 for(const d of port.docks||[])if(!d[1]&&!d[4]&&d[3]<PLANKS_WIDE)d[3]=PLANKS_WIDE;
 // How far over water a point is, asking only the lands close by, as a foot does.
 const off=(x,y)=>{
  let d=GANGWAY*2;
  for(const i of ISLANDS)if(x>i.minX-d&&x<i.maxX+d&&y>i.minY-d&&y<i.maxY+d)d=Math.min(d,islandSample(i,x,y).distance);
  return d;
 };
 const docks=(port.docks||[]).filter(d=>!d[4]&&d[2].length>1),half=d=>(d[3]||(d[1]?1.45:.85))/2;
 const gap=(p,q,a,b)=>{
  // The least distance between two segments, in both directions.
  const to=([x,y],[ax,ay],[bx,by])=>{const dx=bx-ax,dy=by-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(x-ax-t*dx,y-ay-t*dy);};
  return Math.min(to(p,a,b),to(q,a,b),to(a,p,q),to(b,p,q));
 };
 // Two jetties are one walk where their planks meet.
 const box=docks.map(([,,path])=>{const xs=path.map(p=>p[0]),ys=path.map(p=>p[1]);return [Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];});
 const touch=(m,n)=>{
  const d=docks[m],e=docks[n],a=box[m],b=box[n],by=half(d)+half(e);
  if(a[0]>b[1]+by||b[0]>a[1]+by||a[2]>b[3]+by||b[2]>a[3]+by)return false;
  for(let i=1;i<d[2].length;i++)for(let j=1;j<e[2].length;j++)if(gap(d[2][i-1],d[2][i],e[2][j-1],e[2][j])<by)return true;
  return false;
 };
 const walk=docks.map((_,i)=>i);
 const root=i=>walk[i]===i?i:walk[i]=root(walk[i]);
 for(let i=0;i<docks.length;i++)for(let j=i+1;j<docks.length;j++)if(root(i)!==root(j)&&touch(i,j))walk[root(j)]=root(i);
 // A walk with a plank on land: its corners first, then every two metres.
 const members=new Map();
 docks.forEach((_,i)=>{const r=root(i);if(!members.has(r))members.set(r,[]);members.get(r).push(docks[i][2]);});
 const between=path=>path.some((p,i)=>{
  if(!i)return false;
  const [a,b]=path[i-1],n=Math.floor(Math.hypot(p[0]-a,p[1]-b)/2);
  for(let k=1;k<n;k++)if(off(a+(p[0]-a)*k/n,b+(p[1]-b)*k/n)<-.15)return true;
  return false;
 });
 const landed=new Set();
 for(const [r,paths] of members)if(paths.some(path=>path.some(p=>off(...p)<-.15))||paths.some(between))landed.add(r);
 const best=new Map();
 for(let i=0;i<docks.length;i++){
  if(landed.has(root(i)))continue;
  const path=docks[i][2];
  for(const first of [true,false]){
   const end=first?path[0]:path[path.length-1],by=first?path[1]:path[path.length-2],d=off(...end);
   if(d>0&&d<=GANGWAY&&!(best.get(root(i))?.d<=d))best.set(root(i),{path,first,end,by,d});
  }
 }
 for(const {path,first,end:[x,y],by:[bx,by],d} of best.values()){
  const len=Math.hypot(x-bx,y-by)||1,ux=(x-bx)/len,uy=(y-by)/len;
  let to=null;
  for(let t=.25;t<=GANGWAY+.6&&!to;t+=.25)if(off(x+ux*t,y+uy*t)<INLAND)to=[x+ux*t,y+uy*t];
  if(!to){
   // Down the slope of the shore's distance.
   const e=.5,gx=off(x+e,y)-off(x-e,y),gy=off(x,y+e)-off(x,y-e),gl=Math.hypot(gx,gy)||1;
   const q=[x-gx/gl*(d-INLAND),y-gy/gl*(d-INLAND)];
   if(off(...q)<-.15)to=q;
  }
  if(to)first?path.unshift(to):path.push(to);
 }
}
for(const port of g.SeaChart?.ports||[])reachShore(port);
for(const harbour of g.SeaChart?.ports||[]){
 for(const [id,stone,path,width=stone?1.45:.85] of harbour.docks)for(let i=1;i<path.length;i++)
  addEdge(id,...path[i-1],...path[i],width/2,stone?'mole':'pier');
 remoor(harbour);
 const {cx,cy}=harbour;
 for(const [x,y] of harbour.piles||[])addEdge('pile',cx+x-.06,cy+y,cx+x+.06,cy+y,.12);
}
// The timber on a quay stands .21 m out from the wall.
if(g.SeaChart)for(const island of ISLANDS)for(const [from,to] of island.quays||[])for(let i=from+1;i<=to;i++){
 for(const [a,b] of g.SailingSlipway?.opening(island.points[i-1],island.points[i])||[[island.points[i-1],island.points[i]]])addEdge('quay',a.x,a.y,b.x,b.y,.21);
}
for(const edge of g.SailingSlipway?.edges()||[])addEdge(...edge);
// Where a line is made fast ashore: along the quays a bollard every 11 metres
// with two rings between them, a pair of bollards at each berth of the ferry,
// and the piles of the jetties, which stand a hand above the planks. The
// harbours are drawn from the same list.
const moorings=new Map(),mooringGrid=new Map();
// The height of a jetty's planks: a floating one lies low on the water.
const jettyDeck=floating=>floating?.55:1.04;
for(const port of g.SeaChart?.ports||[]){
 const list=[],{cx,cy,deck=1.3}=port,found=ISLANDS.find(i=>i.id===sample(cx,cy).island),island=found?.whole||found,open=island?.open||[];
 let area=0,bollard=4;const edges=[],berths=[port.ferryBerth,port.carBerth].filter(b=>Number.isFinite(b?.quayX));
 // Nothing stands where the ferry lays her gate on the quay.
 const gate=(x,y)=>berths.some(f=>{const c=Math.cos(f.heading),s=Math.sin(f.heading),u=x-f.quayX,v=y-f.quayY;return Math.abs(u*s-v*c)<1.6&&Math.abs(u*c+v*s)<3.2;});
 island?.points.forEach((p,i)=>{const q=island.points[(i+1)%island.points.length];area+=p.x*q.y-q.x*p.y;});
 const moor=(from,to)=>{for(let i=from+1;i<=to;i++){
  let a=island.points[i-1],b=island.points[i];
  if(Math.hypot(a.x-cx,a.y-cy)>port.radius+12&&Math.hypot(b.x-cx,b.y-cy)>port.radius+12)continue;
  // Land lies to the left of a counter-clockwise outline.
  if(area<0)[a,b]=[b,a];
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len>1.5)edges.push({a,dx:dx/len,dy:dy/len,len});
  const gone=open.some(([u,v])=>i-1===u&&i===v);
  const put=(run,out,height,what)=>{const x=a.x+dx*run/len-dy/len*out,y=a.y+dy*run/len+dx/len*out;if(!gone&&run>=0&&run<len&&!g.SailingSlipway?.over(x,y)&&!gate(x,y))list.push({x,y,height,angle:Math.atan2(dy,dx),what});};
  for(let run=bollard-11;run<len;run+=11){put(run,.75,deck+.34,'bollard');for(const k of [1,2])put(run+k*11/3,.16,deck+.05,'ring');}
  bollard=len<bollard?bollard-len:(11-(len-bollard)%11);
 }}
 for(const [from,to,notch] of island?.quays||[]){
  // A notch, the canal in Faaborg, is spaced as the straight edge across its
  // mouth, so the bollards beyond it stand where they stood before it was cut.
  if(notch){const a=island.points[from],b=island.points[to],len=Math.hypot(b.x-a.x,b.y-a.y),from0=bollard;moor(from,to);bollard=len<from0?from0-len:(11-(len-from0)%11);continue;}
  moor(from,to);
 }
 for(const f of berths)for(const side of [-1,1]){
  // On either side of her stern, as far as the quay reaches.
  const c=Math.cos(f.heading),s=Math.sin(f.heading),x=f.quayX+s*side*3.4,y=f.quayY-c*side*3.4;let best=null;
  for(const {a,dx,dy,len} of edges)for(const aside of [0,-.5,.5,-1,1,-1.5,1.5,-2,2,-2.5,2.5,-3,3]){
   const along=clamp((x-a.x)*dx+(y-a.y)*dy,.75,len-.75)+aside;if(aside&&(along<.75||along>len-.75))continue;
   const q={x:a.x+dx*along-dy*.75,y:a.y+dy*along+dx*.75,angle:Math.atan2(dy,dx)},distance=Math.hypot(a.x+dx*along-x,a.y+dy*along-y);
   if((!best||distance<best.distance)&&!gate(q.x,q.y))best={...q,distance};
  }
  // The island berths have no quay in the outline: there the bollards stand
  // on the berth's own apron.
  const apron=f===port.carBerth&&(!best||best.distance>6);
  if(apron)best={x:f.quayX+s*side*3.2-c*.75,y:f.quayY-c*side*3.2-s*.75,angle:f.heading+Math.PI/2};
  if(!best)continue;
  // The car ferry's bollards are marked apart, so each berth keeps its own two.
  const tag=f===port.carBerth?'carFerry':'ferry';
  let own=list.find(q=>q.what==='bollard'&&!q.ferry&&!q.carFerry&&Math.hypot(q.x-best.x,q.y-best.y)<2.6);
  if(!own)list.push(own={x:best.x,y:best.y,height:apron?1.32:deck+.34,angle:best.angle,what:'bollard'});
  own[tag]=side;
 }
 for(const [,stone,path,width=.85,closed,floating] of port.docks||[])if(!stone)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b),n=Math.max(1,Math.round(len/4)),s=(v-b)/len,c=(u-a)/len;
  if(len<.3)continue;
  // A platform has its piles along the rim, a jetty along both sides.
  for(let k=0;k<=n;k++)for(const side of closed?[0]:[-1,1]){const q=side*(width/2-.1);list.push({x:a+(u-a)*k/n-q*s,y:b+(v-b)*k/n+q*c,height:jettyDeck(floating)+(floating?.08:.16),angle:Math.atan2(v-b,u-a),what:floating?'cleat':'pile'});}
 }
 const slip=g.SailingSlipway;
 if(slip&&Math.hypot(slip.x-cx,slip.y-cy)<port.radius)for(const [u,v] of slip.cleats)list.push({...slip.world(u,v),height:slip.jetty.deck+.10,angle:slip.bearing,what:'cleat'});
 moorings.set(port.id,list);
 for(const q of list)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const k=key(cell(q.x)+i,cell(q.y)+j);if(!mooringGrid.has(k))mooringGrid.set(k,[]);mooringGrid.get(k).push(q);
 }
}
const NONE=[],mooringsNear=(x,y)=>mooringGrid.get(key(cell(x),cell(y)))||NONE;
function nearestDock(edges,x,y,radius){
 let hit=null,best=0;
 for(const e of edges){
  const px=x-e.x,py=y-e.y,t=clamp((px*e.dx+py*e.dy)/e.len2,0,1);
  const dx=px-e.dx*t,dy=py-e.dy*t,d2=dx*dx+dy*dy,reach=radius+e.half;
  if(d2>=reach*reach)continue;
  const distance=Math.sqrt(d2),penetration=reach-distance;
  if(penetration<=best)continue;
  best=penetration;
  const len=distance||Math.sqrt(e.len2);
  hit={nx:(distance?dx:-e.dy)/len,ny:(distance?dy:e.dx)/len,penetration,id:e.id,what:e.what};
 }
 return hit;
}
function dockClear(x,y,radius){
 const edges=dockGrid.get(key(cell(x),cell(y)));
 return !edges||!nearestDock(edges,x,y,radius);
}
// Quays, jetties and pontoons a line can be made fast to.
function docksNear(x,y){
 return dockGrid.get(key(cell(x),cell(y)))?.filter(e=>e.id!=='moored');
}
// Every hull meets a quay with circles at least this wide.
const dockRadius=c=>clamp(.19*c.beam,.26,.88);
g.SailingWorld={jettyDeck,surveyedDepth:(x,y)=>SURVEY?surveyedDepth(x,y):null,shownHeight,ISLANDS,LANDMARKS,dockClear,dockRadius,docksNear,reberth,remoor,mooringsNear,mooringsOf:id=>moorings.get(id)||NONE,ROADS:DATA.roads||[],bounds:areaBounds,version:DATA.version,radius,islandSample,shorePoint,sample,heightAt,floorAt,seabedDepth};

});
