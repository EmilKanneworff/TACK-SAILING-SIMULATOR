/* The shapes that collide, drawn on top of the picture: what stands still, each
 * boat with her keel and her rig, where they touch, and how hard. Only made when
 * someone asks for it, with ` in the game or ?kollision in the address. */
(function(global){
'use strict';
const COLORS={concrete:[.95,.95,.95],stone:[.75,.68,.55],timber:[1,.62,.2],rubber:[1,.25,.9],steel:[.45,.8,1],laminate:[.3,.95,1],plastic:[1,.95,.3]},HULL=[.25,1,.35],BAR=[1,1,.2],HIT=[1,.12,.08],RUB=[1,.55,.9],BEND=1/25;
let lines=null,points=null,fill=null,n=0;
function line(a,b,c){
 if(n+6>fill.length)return;
 fill[n]=a[0];fill[n+1]=a[2];fill[n+2]=-a[1];fill[n+3]=b[0];fill[n+4]=b[2];fill[n+5]=-b[1];points.set(c,n);points.set(c,n+3);n+=6;
}
function ring(list,color){for(let i=0;i<list.length;i++)line(list[i],list[(i+1)%list.length],color);}
function solid(q,floor,s){
 if(q.form===3){const o=s.buoys?.[q.key],k=q.kind;if(!k)return;const at=z=>Array.from({length:10},(_,i)=>[q.x+(o?.x||0)+k.r*Math.cos(i*Math.PI/5),q.y+(o?.y||0)+k.r*Math.sin(i*Math.PI/5),z-(o?.dip||0)]);ring(at(k.high),COLORS.plastic);ring(at(k.low),COLORS.plastic);return;}
 const color=COLORS[q.stuff]||COLORS.concrete,low=Math.max(q.low,floor);
 if(q.form===2){
  const a=[q.ax,q.ay],b=[q.ax+q.tx*q.len,q.ay+q.ty*q.len];
  for(const z of [q.high,.5*q.high,0,low])line([...a,z],[...b,z],color);
  for(let t=0;t<=q.len;t+=2)line([q.ax+q.tx*t,q.ay+q.ty*t,low],[q.ax+q.tx*t,q.ay+q.ty*t,q.high],color);
  return;
 }
 const at=z=>{
  if(q.form===0)return Array.from({length:8},(_,i)=>[q.x+q.r*Math.cos(i*Math.PI/4),q.y+q.r*Math.sin(i*Math.PI/4),z]);
  return Array.from({length:q.n},(_,i)=>[q.px[i],q.py[i],z]);
 };
 const top=at(q.high),foot=at(low);ring(top,color);ring(foot,color);top.forEach((p,i)=>line(p,foot[i],color));
}
function boat(s){
 const C=global.SailingContact,P=global.SailPhysics,c=P.configFor(s),f=C.formOf(c),at=(x,y,z)=>{const p=P.bodyPoint(s,{x,y,z});return [p.x,p.y,p.z];};
 for(const off of f.offsets){
  let last=null;
  for(const q of f.sections){
   const row=[];for(let i=q.n-1;i>=0;i--)row.push(at(q.x,q.y[i],off-q.z[i]));for(let i=0;i<q.n;i++)row.push(at(q.x,q.y[i],off+q.z[i]));
   ring(row,HULL);if(last&&last.length===row.length)row.forEach((p,i)=>line(last[i],p,HULL));last=row;
  }
 }
 for(const p of C.barsOf(s,c,{bars:[],reach:0})){
  const half=(p.chord||0)/2;
  if(half){ring([at(p.ax-half,p.ay,p.az),at(p.ax+half,p.ay,p.az),at(p.bx+half*.9,p.by,p.bz),at(p.bx-half*.9,p.by,p.bz)],BAR);continue;}
  for(const [u,v] of [[p.r,0],[-p.r,0],[0,p.r],[0,-p.r]]){const flat=Math.abs(p.ay-p.by)<Math.abs(p.az-p.bz);line(at(p.ax+u,p.ay+(flat?v:0),p.az+(flat?0:v)),at(p.bx+u,p.by+(flat?v:0),p.bz+(flat?0:v)),BAR);}
 }
}
const kept=[];
function update(world,states,on){
 const C=global.SailingContact;
 if(!on){if(lines){lines.visible=false;C.trace(false);log=null;}return;}
 const T=world.T;
 if(!lines){
  fill=new Float32Array(240000);points=new Float32Array(240000);const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(fill,3).setUsage(T.DynamicDrawUsage));g.setAttribute('color',new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage));
  lines=new T.LineSegments(g,new T.LineBasicMaterial({vertexColors:true,depthTest:false,transparent:true,opacity:.85}));lines.frustumCulled=false;lines.renderOrder=999;lines.name='contact-view';world.scene.add(lines);
 }
 log??=C.trace(true);lines.visible=true;n=0;
 const s=states[0];
 for(const q of C.shapesNear(s.x,s.y))if(Math.hypot(q.x-s.x,q.y-s.y)<q.reach+45)solid(q,-4,s);
 for(const q of C.marksOf(s))solid(q,-4,s);
 if(s.tow)for(const q of C.recordOf(s).rig||[])solid(q,-4,s);
 for(const q of states)if(Math.hypot(q.x-s.x,q.y-s.y)<150)boat(q);
 // Pushes stay in sight for half a second, or they would be gone before one saw them.
 for(const q of log.splice(0))kept.push({...q,at:performance.now()});
 while(kept.length&&performance.now()-kept[0].at>500||kept.length>400)kept.shift();
 for(const q of kept){
  const long=Math.min(6,Math.sqrt(q.force)*BEND),end=[q.x+q.nx*long,q.y+q.ny*long,q.z+q.nz*long],a=[q.x,q.y,q.z];
  line(a,end,HIT);for(const [u,v,w] of [[.12,0,0],[0,.12,0],[0,0,.12]])line([q.x-u,q.y-v,q.z-w],[q.x+u,q.y+v,q.z+w],HIT);
  const rub=Math.hypot(...q.rub);if(rub>1){const k=Math.min(4,Math.sqrt(rub)*BEND)/rub;line(a,[q.x+q.rub[0]*k,q.y+q.rub[1]*k,q.z+q.rub[2]*k],RUB);}
 }
 const g=lines.geometry;g.setDrawRange(0,n/3);g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
}
let log=null;
global.TackContactView={update};
})(globalThis);
