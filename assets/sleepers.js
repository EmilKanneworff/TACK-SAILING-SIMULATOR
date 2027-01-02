/* The boats of the game lying asleep in its harbours: at least one of each on
 * every map. A sleeping boat is one more row in her harbour's list of moored
 * boats, [x, y, bearing, length, kind, boat id], so she is drawn with them,
 * heaves with them and can be run into as they can. She has no physics. Where
 * she lies follows from her measures in boats.js: in a berth she fits, and if
 * no berth takes her, at anchor off the biggest harbour. A boat that sails a
 * line by the timetable (simulation/ferry-lines.js) is out on it, and so does
 * not lie asleep too. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const chart=g.SeaChart,world=g.SailingWorld,boats=g.SailingBoats;
if(!chart||!world||!boats)return;
const PI=Math.PI,hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
const origin=port=>[port.cx||0,port.cy||0];
// The fairways and the Bjørnø ferry's way, which the chart keeps apart.
const clearOfRoutes=(x,y,by)=>[...(chart.routes||[]).map(r=>r[2]),chart.ferryRoute||[]].every(pts=>pts.every((p,i)=>{
 if(!i)return true;
 const [a,b]=pts[i-1],dx=p[0]-a,dy=p[1]-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(x-a-t*dx,y-b-t*dy)>by;
}));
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
function take(place,c){
 const port=place.port,[cx,cy]=origin(port);
 if(place.row){place.row.splice(3,3,...rowFor(c));place.taken=true;return;}
 (port.boats||=[]).push([place.x-cx,place.y-cy,place.angle*180/PI,...rowFor(c)]);place.taken=true;
}
const fits=(p,c)=>!p.taken&&c.length<=p.length+1.2&&c.beam<=p.beam+.8;
function berth(list,c,seed){
 let best=null,score=Infinity;
 for(const [i,p] of list.entries())if(fits(p,c)){
  const v=Math.abs(p.length-c.length)+hash(seed*7.3+i)*1.5;
  if(v<score){best=p;score=v;}
 }
 if(!best)return false;
 take(best,c);return true;
}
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
function install_(){
 if(chart.sleeping)return;
 chart.sleeping=true;
 const harbours=chart.ports.map(port=>({port,list:places(port)})).sort((a,b)=>b.list.length-a.list.length);
 if(!harbours.length)return;
 // Those out on a timetable here are not in harbour as well.
 const here=id=>chart.ports.some(p=>p.id===id);
 const timed=new Set((g.TackFerryLines?.LINES||[]).filter(l=>l.legs&&l.stops.every(here)).map(l=>l.boat));
 const all=boats.ALL.filter(c=>!timed.has(c.id));
 // The biggest harbour has one of every kind.
 const [first,...others]=harbours;
 const rest=all.filter((c,i)=>!berth(first.list,c,i));
 for(const [i,c] of rest.entries())[14,4].some(room=>harbours.some(h=>anchor(h.port,c,i+1,room)));
 // Every other harbour has a few, taking turns.
 let next=0;
 for(const [h,{list}] of others.entries()){
  let want=Math.min(6,Math.ceil(list.length/4));
  for(let tries=0;want>0&&tries<all.length;tries++,next++)if(berth(list,all[next%all.length],h*31+next))want--;
 }
}
install_();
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
