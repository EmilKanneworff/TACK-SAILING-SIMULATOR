/* ?sejl=kraefter shows what moves the Laser's sail: the wind each part of it
 * meets, the pressure on the cloth as colour, and the pull in sheet, kicker and
 * mast. Nothing here is simulated again; it only draws what the physics used. */
(function(global){
'use strict';
const K=global.SailingCloth,{ROWS,COLS,WIDE}=K,on=new URLSearchParams(global.location?.search||'').get('sejl')==='kraefter';
const FULL=60;          // Pa at full colour
const PER_NEWTON=1/140; // metres of arrow
const PER_WIND=.16;     // metres of arrow for one metre per second
class SailForces{
 constructor(view){
  const {scene}=view,T=scene.T;this.view=view;this.group=new T.Group();this.group.name='sail-forces';scene.hull.add(this.group);
  const arrow=color=>{const a=new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(),1,color,.16,.08);for(const part of [a.line,a.cone]){part.material.depthTest=false;part.material.transparent=true;part.renderOrder=30;}this.group.add(a);return a;};
  this.wind=[1,3,5,7,9,11].map(row=>({row,arrow:arrow('#1f7ae0')}));
  this.pulls={mast:arrow('#e0402f'),sheet:arrow('#f0a020'),kicker:arrow('#9a4fd0'),sail:arrow('#16a067')};
  this.text=document.createElement('pre');this.text.className='sail-forces';
  this.text.style.cssText='position:fixed;left:12px;top:84px;margin:0;padding:8px 10px;font:12px/1.5 ui-monospace,Menlo,monospace;color:#eaf4f6;background:rgba(8,28,36,.72);border-radius:8px;z-index:40;pointer-events:none';
  document.body.append(this.text);this.shown=0;
 }
 aim(arrow,from,x,y,z,scale){
  const l=Math.hypot(x,y,z),length=l*scale;arrow.visible=length>.03;if(!arrow.visible)return;
  arrow.position.copy(from);arrow.setDirection(this.view.scene.V(x/l,y/l,z/l));arrow.setLength(length,Math.min(.18,length*.4),Math.min(.09,length*.2));
 }
 paint(net){
  const mesh=this.view.scene.sailMesh,{rows,cols}=mesh.userData.grid,g=mesh.geometry,T=this.view.scene.T,n=(rows+1)*(cols+1);
  if(g.attributes.color?.count!==n)g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3),3));
  if(!mesh.material.vertexColors){mesh.material.vertexColors=true;mesh.material.map=null;mesh.material.needsUpdate=true;}
  const a=g.attributes.color.array,at=(j,i)=>net.pressure[Math.max(0,Math.min(ROWS-1,j))*COLS+Math.max(0,Math.min(COLS-1,i))];
  let o=0;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const v=j/rows*ROWS,u=i/cols*COLS-.5,j0=Math.floor(v),i0=Math.floor(u),b=v-j0,c=u-i0;
   const p=(at(j0,i0)*(1-c)+at(j0,i0+1)*c)*(1-b)+(at(j0+1,i0)*(1-c)+at(j0+1,i0+1)*c)*b,k=Math.max(-1,Math.min(1,p/FULL)),m=Math.abs(k);
   a[o++]=k>0?1:1-.86*m;a[o++]=1-.72*m;a[o++]=k>0?1-.9*m:1;
  }
  g.attributes.color.needsUpdate=true;
 }
 update(net,s,env){
  const {view}=this,{scene}=view,c=net.config,air=K.meet(net,s,c,env),{pins,load}=net,V=scene.V.bind(scene);
  if(!net.account)K.openAccount(net,K.ropes(s,c,env));
  this.paint(net);
  for(const w of this.wind){
   const n=w.row*WIDE+2,x=air.x[w.row],y=air.y[w.row],z=air.z[w.row],at=V(view.x[n]-x*PER_WIND,view.y[n]-y*PER_WIND,view.z[n]-z*PER_WIND);
   this.aim(w.arrow,at,x,y,z,PER_WIND);
  }
  const reach=net.net.clewReach,push=net.sheet/reach,side=Math.sign(view.boom)||1,sheet=[side*push*-Math.sin(view.boom),-net.sheetUp,-side*push*Math.cos(view.boom)];
  this.aim(this.pulls.sheet,view.boomAt(reach),...sheet,PER_NEWTON);
  this.aim(this.pulls.kicker,view.boomAt(reach*.35),0,-net.kicker,0,PER_NEWTON);
  this.aim(this.pulls.mast,view.mastAt(c.boomY+c.sailLuff*.45),pins[0],0,pins[2],PER_NEWTON);
  const m=s.sail?.main?.centre;if(m)this.aim(this.pulls.sail,V(m.x,m.y,m.z),load[0],load[1],load[2],PER_NEWTON);
  const now=performance.now();if(now-this.shown<200)return;this.shown=now;
  const b=net.account,t=Math.max(.01,b.time),n=(v,d=0)=>v.toFixed(d).padStart(6),mid=K.rowShape(net,6);
  this.text.textContent=[
   `Vind i sejlet  ${n(s.wind?.aws??0,1)} m/s   grøn: sejlets træk`,
   `Frem           ${n(s.sail?.drive??0)} N     blå: vinden på dugen`,
   `Til siden      ${n(s.sail?.sideForce??0)} N     rød: træk i masten`,
   `Skøde          ${n(Math.hypot(...sheet))} N     gul: skødet`,
   `Kick           ${n(net.kicker)} N     lilla: kicket`,
   `Mast           ${n(Math.hypot(pins[0],pins[2]))} N     dug: ${FULL} Pa ved fuld farve`,
   `Mastens top    ${n(100*Math.hypot(view.aft,view.out))} cm bøjet`,
   `Bug i midten   ${n(100*Math.abs(mid.depth),1)} %`,
   `Energi, watt i snit over ${b.time.toFixed(0)} s`,
   `  fra vinden   ${n(b.given/t)}`,
   `  flytter dug  ${n(b.cloth/t,1)}`,
   `  til hvirvler ${n(b.eddies/t)}`,
   `  tabt i dug   ${n(b.lost/t,1)}`].join('\n');
 }
}
SailForces.on=on;global.SailForces=SailForces;
})(globalThis);
