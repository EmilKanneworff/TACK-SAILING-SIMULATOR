/* The boats of the game lying asleep in its harbours: at least one of every
 * kind on every map, spread by lot over the harbours. A sleeping boat is one more
 * row in her harbour's list of moored boats, [x, y, bearing, length, kind, boat
 * id], so she is drawn with them, heaves with them and can be run into as they
 * can. She has no physics. Where she lies follows from the lot (SEED) and her
 * measures in boats.js: in a berth or alongside a jetty that is long and deep
 * enough and that one can board her from, and only if there is none, at anchor.
 * The lot is the same in every window, so that the host of a room and its guests
 * count the same rows. A boat that sails a line by the timetable
 * (simulation/ferry-lines.js) is out on it, and so does not lie asleep too. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const chart=g.SeaChart,world=g.SailingWorld,boats=g.SailingBoats;
if(!chart||!world||!boats)return;
// The lot the boats are placed by. Another number, another harbour picture.
const SEED=20270102;
// Whole-number steps, so that every browser draws the same lot.
function lot(seed){
 let a=seed>>>0;
 return ()=>{a=a+0x6D2B79F5>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
}
const PI=Math.PI,hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
const origin=port=>[port.cx||0,port.cy||0];
// The fairways and the Bjørnø ferry's way, which the chart keeps apart. Each
// stretch with the box round it, filed under every square of CELL metres that it
// comes within REACH of, for most points are far from all of them.
const stretches=[...(chart.routes||[]).map(r=>r[2]),chart.ferryRoute||[]].flatMap(pts=>pts.slice(1).map((p,i)=>{
 const [a,b]=pts[i],[u,v]=p;return [a,b,u-a,v-b,Math.min(a,u),Math.max(a,u),Math.min(b,v),Math.max(b,v)];
}));
const CELL=64,REACH=64,squares=new Map();
for(const e of stretches)for(let i=Math.floor((e[4]-REACH)/CELL);i<=Math.floor((e[5]+REACH)/CELL);i++)for(let j=Math.floor((e[6]-REACH)/CELL);j<=Math.floor((e[7]+REACH)/CELL);j++){
 const key=i+' '+j;if(!squares.has(key))squares.set(key,[]);squares.get(key).push(e);
}
const clearOfRoutes=(x,y,by)=>(by>REACH?stretches:squares.get(Math.floor(x/CELL)+' '+Math.floor(y/CELL))||[]).every(([a,b,dx,dy,west,east,south,north])=>{
 if(x<west-by||x>east+by||y<south-by||y>north+by)return true;
 const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(x-a-t*dx,y-b-t*dy)>by;
});
// Harbours without a list of moored boats of their own have places alongside
// their jetties, on the side the small decorative boats do not take.
function alongside(port){
 // Where those small boats lie (harbours.js), with room to spare.
 const out=[],small=[];
 for(const [,stone,path] of port.docks||[])if(!stone)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[u,v]=path[i],angle=Math.atan2(v-b,u-a);
  if(Math.hypot(u-a,v-b)>5)small.push([(a+u)/2-Math.sin(angle)*1.4,(b+v)/2+Math.cos(angle)*1.4]);
 }
 for(const [,stone,path,width=stone?1.45:.85] of port.docks||[])if(!stone)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b),angle=Math.atan2(v-b,u-a),c=Math.cos(angle),s=Math.sin(angle);
  for(let at=5;at+4<=len;at+=10){
   const off=width/2+1.6,x=a+c*at+s*off,y=b+s*at-c*off;
   // Clear of every jetty and small boat from bow to stern.
   if([-3.5,0,3.5].every(d=>world.dockClear(x+c*d,y+s*d,1.4)&&small.every(([p,q])=>Math.hypot(p-x-c*d,q-y-s*d)>3.4)))out.push({port,x,y,angle,length:8,beam:2.4});
  }
 }
 return out;
}
const beamOf=(length,kind)=>length*(kind===1?.34:.335);
const free=(port,x,y,half,self)=>(port.boats||[]).every(b=>b===self||Math.hypot(x-origin(port)[0]-b[0],y-origin(port)[1]-b[1])>half+b[3]/2);
const afloat=(x,y,depth,reach)=>world.heightAt(x,y)<-depth&&[0,1,2,3,4,5,6,7].every(k=>world.heightAt(x+Math.cos(k*PI/4)*reach,y+Math.sin(k*PI/4)*reach)<-.6);
function places(port){
 if(port.boats)return port.boats.map((row,i)=>({port,row,i,length:row[3],beam:beamOf(row[3],row[4])})).filter(p=>p.row[4]<2&&!p.row[5]&&
  // Farther out than this her harbour does not draw its boats from beside her.
  Math.hypot(p.row[0],p.row[1])<=(port.radius||Infinity));
 return alongside(port).filter(p=>afloat(p.x,p.y,1,p.beam/2));
}
const rowFor=c=>[c.length,c.kind==='motor'?1:0,c.id];
const centre=port=>[port.cx??port.x,port.cy??port.y];
function take(place,c){
 const port=place.port,[cx,cy]=origin(port);
 if(place.row){place.row.splice(3,3,...rowFor(c));place.taken=true;return;}
 (port.boats||=[]).push([place.x-cx,place.y-cy,place.angle*180/PI,...rowFor(c)]);place.taken=true;
}
const where=p=>{if(!p.row)return {x:p.x,y:p.y,theta:p.angle};const [ox,oy]=origin(p.port);return {x:ox+p.row[0],y:oy+p.row[1],theta:p.row[2]*PI/180};};
// Points all over her hull, narrowing to the bow, about `step` metres apart.
function hull(at,length,beam,step=length/4){
 const c=Math.cos(at.theta),s=Math.sin(at.theta),out=[],n=Math.max(4,Math.ceil(length*.96/step)),m=Math.max(2,Math.ceil(beam/2/step));
 for(let i=0;i<=n;i++){const u=-.48+.96*i/n;for(let k=-m;k<=m;k++){const w=k/m*beam/2*Math.min(1,(.5-u)/.35);out.push([at.x+c*u*length-s*w,at.y+s*u*length+c*w]);}}
 return out;
}
// Within the outline of a jetty that is planked all over.
const onPlanks=(port,x,y)=>(port.docks||[]).some(([,,path,,closed])=>{
 if(!closed)return false;
 let is=false;for(let i=0,j=path.length-1;i<path.length;j=i++){const [a,b]=path[i],[p,q]=path[j];if((b>y)!==(q>y)&&x<(p-a)*(y-b)/(q-b)+a)is=!is;}
 return is;
});
// None of her lies in or under a jetty, mole or platform.
// The points lie closer than a jetty is wide.
const beside=(port,at,c)=>hull(at,c.length,c.beam,1).every(([x,y])=>world.dockClear(x,y,.6)&&!onPlanks(port,x,y));
const deep=(at,c)=>hull(at,c.length,c.beam).every(([x,y])=>world.heightAt(x,y)<-(c.hullDepth+.3));
// One can step aboard from a jetty or mole: its side is within reach of hers.
function boardable(port,at,c){
 const cos=Math.cos(at.theta),sin=Math.sin(at.theta),half=c.length/2;
 for(const [,stone,path,width=stone?1.45:.85] of port.docks||[])for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[p,q]=path[i];
  if(off(at.x,at.y,path[i-1],path[i])>half+width+3)continue;
  const n=Math.max(1,Math.ceil(Math.hypot(p-a,q-b)/.5));
  for(let k=0;k<=n;k++){
   const dx=a+(p-a)*k/n-at.x,dy=b+(q-b)*k/n-at.y,u=dx*cos+dy*sin,v=dy*cos-dx*sin,wide=c.beam/2*Math.max(.15,Math.min(1,(half-u)/(c.length*.35)));
   // Walking reaches 2.2 m from her side (walk.js), from anywhere on the planks.
   if(Math.hypot(Math.max(0,Math.abs(u)-half),Math.max(0,Math.abs(v)-wide))<=(stone?.65:width/2)+1.6)return true;
  }
 }
 return false;
}
// Metres from a point to a stretch.
const off=(x,y,[a,b],[p,q])=>{const dx=p-a,dy=q-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a-t*dx,y-b-t*dy);};
// Nothing else lies where her hull would be.
function clear(port,at,c){
 const [ox,oy]=origin(port),points=hull(at,c.length,c.beam,1.5);
 return (port.boats||[]).every(b=>{
  const x=ox+b[0],y=oy+b[1],t=b[2]*PI/180,beam=b[5]?boats.get(b[5]).beam:beamOf(b[3],b[4]),half=Math.max(0,b[3]-beam)/2;
  if(Math.hypot(x-at.x,y-at.y)>(b[3]+c.length)/2+3)return true;
  const end=k=>[x+Math.cos(t)*half*k,y+Math.sin(t)*half*k];
  return points.every(([u,v])=>off(u,v,end(-1),end(1))>beam/2+.35);
 });
}
// Worked out once for each harbour and kind.
const alongsides=new Map();
const along=(port,c)=>{const key=port.id+' '+c.id;if(!alongsides.has(key))alongsides.set(key,quays(port,c));return [...alongsides.get(key)];};
// Metres of open water a long one alongside is given to the other sleepers.
const AIR=14;
const roomy=(port,at,c)=>{
 const [ox,oy]=origin(port),ends=(x,y,t,length)=>[-1,1].map(k=>[x+Math.cos(t)*length/2*k,y+Math.sin(t)*length/2*k]);
 const [a,b]=ends(at.x,at.y,at.theta,c.length);
 return (port.boats||[]).every(r=>{
  if(!r[5])return true;
  const [p,q]=ends(ox+r[0],oy+r[1],r[2]*PI/180,r[3]),wide=(c.beam+boats.get(r[5]).beam)/2;
  // Sampled along both: no part of one near any part of the other.
  return [0,.25,.5,.75,1].every(k=>off(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,p,q)>wide+AIR);
 });
};
// Places alongside the jetties and moles for a boat of her size, wherever the
// water is deep enough and free: for those too long or too deep for a berth.
function quays(port,c){
 const out=[],half=c.length/2,ferries=world.mooringsOf(port.id).filter(m=>m.carFerry||m.ferry),lines=(g.TackFerryLines?.LINES||[]).flatMap(l=>l.legs||[]);
 const [cx,cy]=centre(port),spawn=g.ArchipelagoData?.spawn;
 // Only at moles and broad piers: the narrow jetties are left for one's own boat.
 for(const [,stone,path,width=stone?1.45:.85,closed] of port.docks||[])if(stone||closed)for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[p,q]=path[i],len=Math.hypot(p-a,q-b),angle=Math.atan2(q-b,p-a),cos=Math.cos(angle),sin=Math.sin(angle);
  for(let s=Math.min(len/2,half*.6);s<=len;s+=3)for(const side of [-1,1]){
   const away=(stone?.65:width/2)+c.beam/2+.9,at={x:a+cos*s-sin*away*side,y:b+sin*s+cos*away*side,theta:side<0?angle:angle+PI};
   if(port.radius&&Math.hypot(at.x-cx,at.y-cy)>port.radius)continue;
   // The ferries, their ways and the water one starts on are left free.
   if((port.piles||[]).map(([u,v])=>[u+origin(port)[0],v+origin(port)[1]]).some(([u,v])=>Math.hypot(u-at.x,v-at.y)<half+1.5&&off(u,v,[at.x-Math.cos(angle)*half,at.y-Math.sin(angle)*half],[at.x+Math.cos(angle)*half,at.y+Math.sin(angle)*half])<c.beam/2+1))continue;
   if(ferries.some(m=>Math.hypot(m.x-at.x,m.y-at.y)<half+30)||spawn&&Math.hypot(spawn.x-at.x,spawn.y-at.y)<half+45)continue;
   // Nor does she lie in a fairway.
   if(lines.some(leg=>leg.some((pt,k)=>k&&off(at.x,at.y,leg[k-1],pt)<c.beam/2+12))||!hull(at,c.length,c.beam).every(([x,y])=>clearOfRoutes(x,y,8)))continue;
   out.push({port,x:at.x,y:at.y,angle:at.theta,length:c.length,beam:c.beam});
  }
 }
 return out;
}
const fits=(p,c)=>!p.taken&&c.length<=p.length+1.2&&c.beam<=p.beam+.8;
// One of them drawn by lot that will do. Each is only looked at when drawn, for
// the looking is what takes time when the page loads.
function byLot(list,ok,random){
 while(list.length){
  const i=Math.floor(random()*list.length),p=list[i];
  if(ok(p))return p;
  list[i]=list[list.length-1];list.pop();
 }
 return null;
}
// Something right off both her ends would hold her in a slot: a quay, jetty or
// pile, or another moored boat as terrain.js walls her.
const slot=(port,at,c,own)=>[-1,1].every(side=>{
 const d=(c.length/2+1.5)*side,x=at.x+Math.cos(at.theta)*d,y=at.y+Math.sin(at.theta)*d,[ox,oy]=origin(port);
 return (world.docksNear(x,y)||[]).some(e=>off(x,y,[e.x,e.y],[e.x+e.dx,e.y+e.dy])<e.half+.1)||(port.boats||[]).some(r=>{
  if(r===own)return false;
  const half=r[3]*(r[4]===2||r[4]>3?.11:.15),reach=r[3]/2-half,t=r[2]*PI/180,u=Math.cos(t)*reach,v=Math.sin(t)*reach;
  return off(x,y,[ox+r[0]-u,oy+r[1]-v],[ox+r[0]+u,oy+r[1]+v])<half+.1;
 });
});
// Where she would lie in that berth: in the middle of it, or, being shorter,
// drawn in to the end of it from which one can board her.
function berthed(port,p,c){
 const at=where(p),room=(p.length-c.length)/2;
 for(const d of room>.3?[0,room,-room]:[0]){
  const spot={x:at.x+Math.cos(at.theta)*d,y:at.y+Math.sin(at.theta)*d,theta:at.theta};
  if(deep(spot,c)&&!slot(port,spot,c,p.row)&&boardable(port,spot,c))return spot;
 }
 return null;
}
// A place for her in this harbour, drawn by lot: a berth of about her size, or
// any she fits.
function berth(h,c,random){
 let spot;
 const ok=p=>!!(spot=berthed(h.port,p,c));
 const found=byLot(h.list.filter(p=>fits(p,c)&&p.length<c.length+4),ok,random)||byLot(h.list.filter(p=>fits(p,c)),ok,random);
 if(!found)return false;
 if(found.row){const [ox,oy]=origin(h.port);found.row[0]=spot.x-ox;found.row[1]=spot.y-oy;}
 else{found.x=spot.x;found.y=spot.y;}
 take(found,c);
 return true;
}
// For one that no berth takes: alongside a mole or a broad pier.
function alongQuay(h,c,random){
 const found=byLot(along(h.port,c),p=>{const at=where(p);return deep(at,c)&&!slot(h.port,at,c,p.row)&&boardable(h.port,at,c)&&beside(h.port,at,c)&&clear(h.port,at,c)&&roomy(h.port,at,c);},random);
 if(found)take(found,c);
 return !!found;
}
// The harbours in an order drawn by lot, the big ones more often first.
const order=(harbours,random)=>harbours.map(h=>[h,random()**(1/(h.list.length+1)**.8)]).sort((a,b)=>b[1]-a[1]).map(([h])=>h);
// Rings in the outer half of the harbour, well off its quays if there is room.
function anchor(port,c,seed,room){
 const [cx,cy]=port.cx===undefined?[port.x,port.y]:[port.cx,port.cy],radius=port.radius||120,half=c.length/2;
 // A car ferry needs the water off her berth to herself.
 const ferries=world.mooringsOf(port.id).filter(m=>m.carFerry);
 for(let r=radius*.55;r<=radius;r+=9)for(let k=0;k<48;k++){
  const a=(k/48+hash(seed)*1)*2*PI,x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;
  if(!afloat(x,y,c.hullDepth+1,half+4)||!world.dockClear(x,y,half+room)||!clearOfRoutes(x,y,Math.max(half,c.beam/2)+12))continue;
  const [ox,oy]=origin(port);
  if(!free(port,x,y,half+5)||ferries.some(m=>Math.hypot(m.x-x,m.y-y)<230+half))continue;
  (port.boats||=[]).push([x-ox,y-oy,35+(hash(seed+3)-.5)*24,...rowFor(c)]);return true;
 }
 return false;
}
function lay(){
 if(chart.sleeping)return;
 chart.sleeping=true;
 const harbours=chart.ports.map(port=>({port,list:places(port)}));
 if(!harbours.length)return;
 // How many the map draws: one of every kind and a few in each harbour but the
 // biggest. Each is one more boat to draw, so a harbour also holds no more than
 // its few, and the biggest takes the rest.
 const biggest=harbours.reduce((a,h)=>h.list.length>a.list.length?h:a);
 for(const h of harbours)h.most=h===biggest?Infinity:Math.min(6,Math.ceil(h.list.length/4));
 const hasRoom=h=>(h.port.boats||[]).filter(b=>b[5]).length<h.most;
 const many=harbours.reduce((a,h)=>a+(h===biggest?0:h.most),boats.ALL.length);
 // Those out on a timetable here are not in harbour as well.
 const here=id=>chart.ports.some(p=>p.id===id);
 const timed=new Set((g.TackFerryLines?.LINES||[]).filter(l=>l.legs&&l.stops.every(here)).map(l=>l.boat));
 const all=boats.ALL.filter(c=>!timed.has(c.id)),random=lot(SEED);
 // One of every kind, the biggest first while there is most room.
 let placed=0;
 for(const [i,c] of [...all].sort((a,b)=>b.length-a.length||(a.id<b.id?-1:1)).entries()){
  const turn=order(harbours,random);
  const open=turn.filter(hasRoom);
  // The harbour one starts in keeps its quays free, as long as others have room.
  const away=open.filter(h=>h!==biggest);
  if(open.some(h=>berth(h,c,random))||away.some(h=>alongQuay(h,c,random))||open.some(h=>alongQuay(h,c,random))||turn.some(h=>berth(h,c,random))||turn.some(h=>alongQuay(h,c,random))||[14,4].some(room=>turn.some(h=>anchor(h.port,c,i+1,room))))placed++;
 }
 // More of some, up to as many as the map has room to draw.
 // Only of those that fit an ordinary berth: one of each big one is enough.
 const small=all.filter(c=>harbours.some(h=>h.list.some(p=>c.length<=p.length+1.2&&c.beam<=p.beam+.8)));
 // First a boat in every harbour that has places for one and got none.
 const anySmall=()=>small[Math.floor(random()*small.length)];
 for(const h of harbours)if(small.length&&placed<many&&h.list.length&&!(h.port.boats||[]).some(b=>b[5]))for(let tries=0;tries<6;tries++)if(berth(h,anySmall(),random)){placed++;break;}
 for(let tries=0;small.length&&placed<many&&tries<many*6;tries++){
  const h=order(harbours,random).find(hasRoom);
  if(h&&berth(h,anySmall(),random))placed++;
 }
}
lay();
// The walls of the moored boats follow the lists as they now are.
for(const port of chart.ports||[])if(port.boats)world.remoor?.(port);
// The sleeping boats of a harbour in world measure, for drawing and boarding.
function of(port){
 const [ox,oy]=origin(port);
 return (port.boats||[]).filter(b=>b[5]).map(row=>{const [x,y,bearing,length,,id]=row;return {id,row,x:ox+x,y:oy+y,theta:bearing*PI/180,length,beam:boats.get(id).beam};});
}
// One sleeper is taken away, and the boat left behind lies asleep where she is.
// The new row takes the old one's place in the list, so that no other boat in the
// harbour changes its paint. What runs into moored boats is told of it.
function swap(port,row,left){
 const i=(port.boats||[]).indexOf(row);if(i<0||!row[5])return false;
 const [ox,oy]=origin(port),next=[left.x-ox,left.y-oy,left.theta*180/PI,...rowFor(boats.get(left.id))];
 port.boats[i]=next;
 g.SailingWorld?.reberth?.(port,row,next);g.SailingContact?.rebuild?.();
 return true;
}
// In multiplayer the host says who took which sleeper, in turn, and every window
// does the same swaps in the same order. `list` is the room's takes, each
// {port, i (her place in the harbour's list), left:{id,x,y,theta}}. Only the
// ones not yet done are done. Returns them, each with its harbour.
const taken=[];
function follow(list){
 const done=[];
 if(!Array.isArray(list))return done;
 for(let k=taken.length;k<list.length;k++){
  const take=list[k],port=chart.ports.find(p=>p.id===take?.port),row=port?.boats?.[take.i];
  taken.push(take);
  if(row&&take.left&&boats.get(take.left.id)&&swap(port,row,take.left))done.push({take,port});
 }
 return done;
}
// How often the place of this sleeper has been taken so far: the host grants a
// take only when the asker counted as it did, so two cannot take the same boat.
const times=(port,row)=>{const i=(port.boats||[]).indexOf(row);return taken.filter(t=>t.port===port.id&&t.i===i).length;};
// Her simple likeness, from her own measures. `out` is the harbour's writer,
// `at(u,v,h)` a point of hers in the scene.
const HULLS=['#eceae3','#e7e5dc','#f0eee8','#22395a','#6b2926','#d8d2bd','#2e5146'],COVERS=['#2d4f7e','#8a2f2c','#3b6a55','#c9c3b0'];
function draw(out,at,id,seed){
 const c=boats.get(id),pick=(list,n)=>list[Math.floor(hash(seed*5.1+n)*list.length)];
 const paint=pick(HULLS,1),trim=pick(COVERS,2),deck=c.deckY,low=-.1,boot=Math.min(.16,deck*.4),sections=c.hullSections,n=Math.min(12,sections.length-1);
 const line=Array.from({length:n+1},(_,i)=>sections[Math.round(i*(sections.length-1)/n)]),offsets=c.hullOffsets||[0];
 // The deck lifts a little towards bow and stern.
 const rim=line.map((_,i)=>deck*(1+.45*Math.max(0,i/n*2-1)**2+.12*Math.max(0,1-i/n*2)**2));
 for(const z of offsets){
  for(let i=1;i<line.length;i++){
   const [a,w]=line[i-1],[b,v]=line[i],p=rim[i-1],q=rim[i];
   // Bottom paint to a little above the water, the topside and a rubbing strake.
   for(const [from,h,to,k,colour] of [[.72,[low,low],.9,[boot,boot],trim],[.9,[boot,boot],1,[p-.09,q-.09],paint],[1,[p-.09,q-.09],1,[p,q],'#8a6a45']]){
    out.face([at(a,z-w*from,h[0]),at(b,z-v*from,h[1]),at(b,z-v*to,k[1]),at(a,z-w*to,k[0])],colour);
    out.face([at(b,z+v*from,h[1]),at(a,z+w*from,h[0]),at(a,z+w*to,k[0]),at(b,z+v*to,k[1])],colour);
   }
   out.face([at(b,z-v,q),at(b,z+v,q),at(a,z+w,p),at(a,z-w,p)],'#cfc6ae');
  }
  const [a,w]=line[0];
  out.face([at(a,z+w*.72,low),at(a,z-w*.72,low),at(a,z-w,rim[0]),at(a,z+w,rim[0])],paint);
  // Air tubes round the sides and the bow.
  if(c.tubes)for(let i=1;i<line.length;i++)for(const k of [-1,1])out.spar(at(line[i-1][0],z+k*line[i-1][1]*.9,rim[i-1]),at(line[i][0],z+k*line[i][1]*.9,rim[i]),c.beam*.2,c.tubes);
 }
 const L=c.length,B=c.beam;
 if(offsets.length>1){
  const half=Math.max(...offsets.map(Math.abs));
  out.face([at(-L*.3,-half,deck+.02),at(L*.15,-half,deck+.02),at(L*.15,half,deck+.02),at(-L*.3,half,deck+.02)],'#57544c');
 }
 const box=(u0,u1,w,base,high,color)=>{
  const p=[[u0,-w],[u1,-w],[u1,w],[u0,w]];
  for(let i=0;i<4;i++){const q=p[i],r=p[(i+1)%4];out.face([at(q[0],q[1],base),at(r[0],r[1],base),at(r[0],r[1],high),at(q[0],q[1],high)],color);}
  out.face(p.map(q=>at(q[0],q[1],high)),color);
 };
 if(c.kind!=='motor'){
  // A mast, a boom and the sail furled on it.
  const step_=L*.08,top=deck+c.mastHeight,boom=deck+Math.min(1.6,.3+L*.07),end=step_-(c.sailFoot||L*.4);
  out.spar(at(step_,0,deck),at(step_,0,top),Math.min(.5,.09+L*.012),'#d5d8d8',.7);
  out.spar(at(.47*L,0,deck*1.3),at(step_,0,top*.97),Math.min(.3,.04+L*.008),trim,.5);
  out.spar(at(step_,0,boom),at(end,0,boom),Math.min(.45,.08+L*.017),trim,.7);
  if(L>6)box(-L*.14,L*.2,B*.17,deck,deck+Math.min(1,L*.045),'#e6e1d2');
 }else if(c.sailboard){
  // Her rig lies flat on the board.
  out.spar(at(L*.2,0,deck+.06),at(-L*.45,B*.2,deck+.06),.07,'#3a3d40');
  out.face([at(L*.2,0,deck+.05),at(-L*.45,B*.2,deck+.05),at(-L*.3,B*.75,deck+.05),at(-L*.3,B*.75,deck+.05)],trim);
 }else if(c.mastHeight>4){
  const high=deck+Math.min(c.mastHeight,L*.1+.3);
  box(-L*.22,L*.16,B*.32,deck,deck+(high-deck)*.55,'#eceae3');
  box(-L*.16,L*.08,B*.27,deck+(high-deck)*.55,high,'#35464e');
 }else{
  // An open boat: a seat aft and a steering console with its screen.
  const up=Math.min(1,L*.09+.15);
  box(-L*.3,-L*.14,B*.24,deck,deck+up*.55,trim);
  box(-L*.04,L*.08,B*.14,deck,deck+up,'#d5d8d8');
  out.face([at(L*.08,-B*.16,deck+up),at(L*.08,B*.16,deck+up),at(L*.04,B*.14,deck+up*1.45),at(L*.04,-B*.14,deck+up*1.45)],'#35464e');
  out.face([at(L*.08,B*.16,deck+up),at(L*.08,-B*.16,deck+up),at(L*.04,-B*.14,deck+up*1.45),at(L*.04,B*.14,deck+up*1.45)],'#35464e');
 }
}
g.TackSleepers={of,swap,follow,times,draw};
});
