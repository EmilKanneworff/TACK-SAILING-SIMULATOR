/* FRI VIND — fixed archipelago and compliant seabed contact. Metres, SI units.
 * World x=east, y=north, z=up. Terrain never follows the boat or camera.
 * Calibrated game bathymetry; no survey data, structural damage or tidal model.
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
const ISLANDS=DATA.lands.map(i=>{const xs=i.points.map(p=>p.x),ys=i.points.map(p=>p.y);return {...i,minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys),cx:(Math.min(...xs)+Math.max(...xs))/2,cy:(Math.min(...ys)+Math.max(...ys))/2,rx:(Math.max(...xs)-Math.min(...xs))/2,ry:(Math.max(...ys)-Math.min(...ys))/2,phase:0};});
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
function sample(x,y){
 let best={distance:900,height:-90,island:null};
 for(const i of ISLANDS){
  const bx=Math.max(i.minX-x,0,x-i.maxX),by=Math.max(i.minY-y,0,y-i.maxY);
  if(Math.hypot(bx,by)>Math.max(800,Math.abs(best.distance)))continue;
  const p=islandSample(i,x,y);if(p.height>best.height)best.height=p.height;if(p.distance<best.distance){best.distance=p.distance;best.island=p.island;}
 }
 if(g.SailingSlipway)best.height=Math.max(best.height,g.SailingSlipway.height(x,y));
 return best;
}
function heightAt(x,y){return sample(x,y).height;}
// Distances are drawn at a quarter of their length away from the harbours. A
// hill of full height on a quarter of the ground stands like a volcano, so the
// drawn land is lower there. Wind and grounding still use the surveyed height.
function shownHeight(x,y,height=heightAt(x,y)){
 if(height<=1.5)return height;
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
for(const i of ISLANDS.filter(q=>q.id!=='fyn')){areaBounds.minX=Math.min(areaBounds.minX,i.minX-mapMargin);areaBounds.maxX=Math.max(areaBounds.maxX,i.maxX+mapMargin);areaBounds.minY=Math.min(areaBounds.minY,i.minY-mapMargin);areaBounds.maxY=Math.max(areaBounds.maxY,i.maxY+mapMargin);}
// Pier widths follow the drawing. Older quarter-scale ports have no width.
// Index only fixed structures. A moving buoy is a visual aid, not a wall.
// Expand each bucket by the reach of the largest boat to avoid searching
// neighbouring cells or testing hundreds of pier segments in open water.
const dockGrid=new Map(),cell=x=>Math.floor(x/32),key=(i,j)=>i*65536+j;
function addEdge(id,x,y,u,v,half,what=id){
  const dx=u-x,dy=v-y,len2=dx*dx+dy*dy;
  if(len2<.01)return;
  const edge={id,x,y,dx,dy,len2,half,what};
  for(let col=cell(Math.min(x,u)-22);col<=cell(Math.max(x,u)+22);col++)
   for(let row=cell(Math.min(y,v)-22);row<=cell(Math.max(y,v)+22);row++){
    const k=key(col,row);
    if(!dockGrid.has(k))dockGrid.set(k,[]);
    dockGrid.get(k).push(edge);
   }
}
for(const harbour of g.SeaChart?.ports||[]){
 for(const [id,stone,path,width=stone?1.45:.85] of harbour.docks)for(let i=1;i<path.length;i++)
  addEdge(id,...path[i-1],...path[i],width/2,stone?'mole':'pier');
 const {cx,cy}=harbour;
 for(const [x,y,bearing,length,kind] of harbour.boats||[]){
  // Ships are slimmer for their length than yachts.
  const a=bearing*Math.PI/180,half=length*(kind===2||kind>3?.11:.15),reach=length/2-half,c=Math.cos(a)*reach,d=Math.sin(a)*reach;
  addEdge('moored',cx+x-c,cy+y-d,cx+x+c,cy+y+d,half);
 }
 for(const [x,y] of harbour.piles||[])addEdge('pile',cx+x-.06,cy+y,cx+x+.06,cy+y,.12);
}
if(g.SeaChart)for(const island of ISLANDS)for(const [from,to] of island.quays||[])for(let i=from+1;i<=to;i++){
 for(const [a,b] of g.SailingSlipway?.opening(island.points[i-1],island.points[i])||[[island.points[i-1],island.points[i]]])addEdge('quay',a.x,a.y,b.x,b.y,.12);
}
for(const edge of g.SailingSlipway?.edges()||[])addEdge(...edge);
// Where a line is made fast ashore: along the quays a bollard every 11 metres
// with two rings between them, a pair of bollards at each berth of the ferry,
// and the piles of the jetties, which stand a hand above the planks. The
// harbours are drawn from the same list.
const moorings=new Map(),mooringGrid=new Map();
for(const port of g.SeaChart?.ports||[]){
 const list=[],{cx,cy,deck=1.3}=port,island=ISLANDS.find(i=>i.id===sample(cx,cy).island);
 let area=0,bollard=4;const edges=[];
 island?.points.forEach((p,i)=>{const q=island.points[(i+1)%island.points.length];area+=p.x*q.y-q.x*p.y;});
 for(const [from,to] of island?.quays||[])for(let i=from+1;i<=to;i++){
  let a=island.points[i-1],b=island.points[i];
  if(Math.hypot(a.x-cx,a.y-cy)>port.radius+12&&Math.hypot(b.x-cx,b.y-cy)>port.radius+12)continue;
  // Land lies to the left of a counter-clockwise outline.
  if(area<0)[a,b]=[b,a];
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len>1.5)edges.push({a,dx:dx/len,dy:dy/len,len});
  const put=(run,out,height,what)=>{const x=a.x+dx*run/len-dy/len*out,y=a.y+dy*run/len+dx/len*out;if(run>=0&&run<len&&!g.SailingSlipway?.over(x,y))list.push({x,y,height,angle:Math.atan2(dy,dx),what});};
  for(let run=bollard-11;run<len;run+=11){put(run,.75,deck+.34,'bollard');for(const k of [1,2])put(run+k*11/3,.16,deck+.05,'ring');}
  bollard=len<bollard?bollard-len:(11-(len-bollard)%11);
 }
 const f=port.ferryBerth;
 if(Number.isFinite(f?.quayX))for(const side of [-1,1]){
  // On either side of her stern, as far as the quay reaches.
  const c=Math.cos(f.heading),s=Math.sin(f.heading),x=f.quayX+s*side*3.4,y=f.quayY-c*side*3.4;let best=null;
  for(const {a,dx,dy,len} of edges){
   const along=clamp((x-a.x)*dx+(y-a.y)*dy,.75,len-.75),q={x:a.x+dx*along-dy*.75,y:a.y+dy*along+dx*.75,angle:Math.atan2(dy,dx)},distance=Math.hypot(a.x+dx*along-x,a.y+dy*along-y);
   if(!best||distance<best.distance)best={...q,distance};
  }
  if(!best)continue;
  let own=list.find(q=>q.what==='bollard'&&!q.ferry&&Math.hypot(q.x-best.x,q.y-best.y)<2.6);
  if(!own)list.push(own={x:best.x,y:best.y,height:deck+.34,angle:best.angle,what:'bollard'});
  own.ferry=side;
 }
 for(const [,stone,path,width=.85,closed] of port.docks||[])if(!stone)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b),n=Math.max(1,Math.round(len/4)),s=(v-b)/len,c=(u-a)/len;
  if(len<.3)continue;
  // A platform has its piles along the rim, a jetty along both sides.
  for(let k=0;k<=n;k++)for(const side of closed?[0]:[-1,1]){const q=side*(width/2-.1);list.push({x:a+(u-a)*k/n-q*s,y:b+(v-b)*k/n+q*c,height:1.20,angle:Math.atan2(v-b,u-a),what:'pile'});}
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
function dockContact(s,c,out,edges){
 const P=g.SailPhysics,axis=P.axes(s.theta),mass=c.mass*(s.massScale||1);
 const ferry=c.kind==='motor',gear=g.SailingGear,offsets=c.hullOffsets||[0],share=mass/(5*offsets.length),radius=dockRadius(c),dt=P.CONFIG.fixedDt;
 // The strongest contact this step, and the work done on the hull itself.
 let blow=null,work=0,total=0;
 const push=(p,nx,ny,force)=>{
  const fx=force*nx,fy=force*ny,moment=P.forceMoment(s,p,fx*axis.fx+fy*axis.fy,fx*axis.rx+fy*axis.ry);
  out.fx+=fx;out.fy+=fy;out.yaw+=moment.yaw;out.roll+=moment.roll;out.pitch+=moment.pitch;out.contact=true;total+=force;
 };
 const strike=(hull,force,closing,hit,x,z,v)=>{
  if(blow&&(blow.hull&&!hull||blow.hull===hull&&blow.force>=force))return;
  const across=hit.nx*axis.rx+hit.ny*axis.ry;
  blow={hull,force,closing,against:hit.what,x,z,nx:hit.nx,ny:hit.ny,across,side:across>0?-1:1,slide:v.x*axis.fx+v.y*axis.fy};
 };
 for(const offset of offsets)for(const fraction of [-.42,-.22,0,.22,.42]){
  const x=fraction*c.length,beam=g.SailingBoats.sideBeamAt(c,x);
  let nearest=null;
  for(const side of [-1,0,1]){
   const p={x,y:ferry?c.hullCGY:c.deckY*.4,z:offset+side*Math.max(0,beam-radius)};
   const wp=P.bodyPoint(s,p);
   if(wp.z>c.hullDepth*.55+1)continue;
   const hit=nearestDock(edges,wp.x,wp.y,radius);
   if(hit&&(!nearest||hit.penetration>nearest.hit.penetration))nearest={hit,wp,p};
  }
  if(!nearest)continue;
  const {hit,wp,p}=nearest,{nx,ny,penetration,id}=hit,q=P.bodyOffset(s,p),v=P.pointMotion(s,q,axis);
  const approach=v.x*nx+v.y*ny;
  // The ferry lies on soft fenders at her rubbing strake, and the RIB on her
   // tubes: a push, not a kick.
  const force=share*(ferry?clamp(150*penetration-20*approach,0,30):clamp(625*penetration-46*approach,0,125));
  push(p,nx,ny,force);out.dockId=id;
  if(force){work+=force*Math.max(0,-approach)*dt;strike(true,force,-approach,hit,clamp(x-radius*(nx*axis.fx+ny*axis.fy),-.49*c.length,.49*c.length),offset,v);}
  if(!out.point||force>out.peak){out.peak=force;out.part='pier';out.point={...wp,penetration};}
 }
 if(!gear)return;
 // Fenders reach out past the hull, and only where they hang.
 const fenders=gear.fend(s,c,(at,reach)=>at.z>c.hullDepth*.55+1?null:nearestDock(edges,at.x,at.y,reach),({p,at,place,hit,force,closing})=>{
  push(p,hit.nx,hit.ny,force);out.dockId??=hit.id;strike(false,force,closing,hit,place.x,0,P.pointMotion(s,P.bodyOffset(s,p),axis));
  if(!out.point){out.peak=force;out.part='pier';out.point={...at,penetration:0};}
 });
 if(fenders)out.fenders=fenders;
 if(blow){blow.force=total;blow.work=work;gear.knock(s,c,blow,dt);}
}
const contactCache=new Map();
function contactPoints(c){
 if(contactCache.has(c))return contactCache.get(c);
 const B=g.SailingBoats,points=[];
 // A catamaran contacts the bed at the two actual hulls, never at an
 // imaginary wide hull under its open trampoline.
 for(const offset of c.hullOffsets||[0])for(const x of [-.40*c.length,0,.40*c.length])for(const side of [-.62,0,.62]){
  const localZ=side*B.halfBeamAt(c,x);
  points.push({x,y:B.hullBottom(c,x,localZ),z:localZ+offset,kind:offset<0?'port hull':offset>0?'starboard hull':'hull'});
 }
 if(c.kind!=='foiler'){
  points.push({x:c.daggerX,y:c.waterBlades?.board.tip??c.deckY-c.daggerDepth,z:0,kind:c.kind==='keelboat'?'keel':'daggerboard'});
  for(const z of c.rudderOffsets||[0])points.push({x:c.rudderX,y:c.waterBlades?.rudder.tip??c.deckY-c.rudderDepth,z,kind:'rudder'});
 }
 contactCache.set(c,points);return points;
}
function contact(s,c,env={}){
 const mid=sample(s.x,s.y),out={fx:0,fy:0,fz:0,yaw:0,roll:0,pitch:0,contact:false,depth:-mid.height,distance:mid.distance,peak:0,part:null,point:null};
 const docks=dockGrid.get(key(cell(s.x),cell(s.y)));
 if(docks&&g.SailPhysics&&!s.tow?.lashed)dockContact(s,c,out,docks);
 if(s.tow){g.SailingTow.support(s,c,out);if(s.tow.lashed)return out;}
 // Entire hull/appendages are far above the deep seabed in ordinary sailing.
 if(mid.distance>Math.max(95,c.length*3))return out;
 // Near the coast the midpoint can still be safely over deep water. Account
 // for appendage depth, heave and the maximum bed rise across the hull before
 // skipping its expensive individual contact samples.
 const reach=c.length*.6+c.beam*.5,clearance=Math.max(c.hullDepth||0,c.daggerDepth||0,c.rudderDepth||0,c.foilDrop||0)+c.length*.12+2+Math.abs(s.heave||0);
 if(mid.distance>reach&&seabedDepth(mid.distance-reach)>clearance&&!g.SailingSlipway?.near(s.x,s.y,reach))return out;
 const P=g.SailPhysics;if(!P)return out;
 const a=P.axes(s.theta),cp=Math.cos(s.pitch||0),sp=Math.sin(s.pitch||0);
 const mass=c.mass*(s.massScale||1),points=contactPoints(c),F=g.FoilingPhysics;
 const foilKeys=c.kind==='foiler'&&s.foils&&F?F.foilKeys(s):[];
 const m=mass/(points.length+foilKeys.length),k=m*9.81/.045,damping=2*Math.sqrt(k*m)*.82;
 function inspect(p){
  if(s.gear)p=g.SailingGear.lifted(s,c,p);
  if(c.vee)p=g.SailingPowerboat.lifted(s,c,p);
  if(c.rudderRake&&p.kind==='rudder'&&!p.lifted)p={...p,...g.SailingBoats.rudderPoint({...c.waterBlades.rudder,z:p.z},1,s.rudder)};
  const w=P.bodyPoint(s,p),bed=heightAt(w.x,w.y),penetration=bed-w.z;
  return penetration>0?{p,w,bed,penetration}:null;
 }
 function apply({p,w,bed,penetration}){
  const q=P.bodyOffset(s,p);
  const dx=(heightAt(w.x+.5,w.y)-heightAt(w.x-.5,w.y)),dy=(heightAt(w.x,w.y+.5)-heightAt(w.x,w.y-.5));
  const norm=Math.hypot(dx,dy,1),nx=-dx/norm,ny=-dy/norm,nz=1/norm;
  const {x:vx,y:vy,z:vz}=p.jointVelocity?F.pointVelocity(s,p,p.jointVelocity):P.pointMotion(s,q,a);
  const vn=vx*nx+vy*ny+vz*nz;
  // Elastic normal support + one-way damping. Friction only removes energy.
  // A fast motor craft digs into the sand, which gives way and does not throw
  // her back: on the way out it carries little more than her weight.
  const force=clamp(k*penetration-damping*vn,0,m*9.81*(c.vee&&vn>0?1.5:c.vee?9:18));
  const tx=vx-vn*nx,ty=vy-vn*ny,tz=vz-vn*nz,vt=Math.hypot(tx,ty,tz);
  const friction=vt>1e-6?Math.min(.62*force/vt,m*20):0;
  const fx=nx*force-friction*tx,fy=ny*force-friction*ty,fz=nz*force-friction*tz;
  const ff=fx*a.fx+fy*a.fy,fr=fx*a.rx+fy*a.ry;
  out.fx+=fx;out.fy+=fy;out.fz+=fz;
  out.yaw+=q.r*ff-q.f*fr;
  out.roll+=cp*q.up*fr+sp*(q.r*ff-q.f*fr)+q.dHeel*fz;
  out.pitch+=-q.up*ff+q.f*fz;
  out.contact=true;
  if(!out.point||force>out.peak||force===out.peak&&penetration>out.point.penetration){
   out.peak=force;out.part=p.kind;out.point={...w,bedHeight:bed,penetration};
  }
 }
 for(const p of points){const hit=inspect(p);if(hit)apply(hit);}
 // A foil can touch at a tip with its centre still clear. Resolve one
 // support per foil so extra samples do not multiply the spring force.
 for(const key of foilKeys){
  let deepest=null;
  for(const p of F.groundingPoints(s,key)){
   const hit=inspect(p);
   if(hit&&(!deepest||hit.penetration>deepest.penetration))deepest=hit;
  }
  if(deepest)apply(deepest);
 }
 // Lying in the sand she cannot roll like a ball.
 if(c.vee&&out.point){out.roll-=6*c.rollInertia*(s.heelRate||0);out.pitch-=5*c.pitchInertia*(s.pitchRate||0);out.yaw-=2.5*c.yawInertia*(s.omega||0);}
 return out;
}
g.SailingWorld={shownHeight,ISLANDS,LANDMARKS,dockClear,dockRadius,docksNear,mooringsNear,mooringsOf:id=>moorings.get(id)||NONE,ROADS:DATA.roads||[],bounds:areaBounds,version:DATA.version,radius,islandSample,shorePoint,sample,heightAt,seabedDepth,contact};

});
