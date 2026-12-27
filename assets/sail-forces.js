/* ?sejl=kraefter shows what moves a sail of cloth: the wind each part of it
 * meets, the pressure on the cloth as colour, and the pull in sheet, kicker and
 * mast. Nothing here is simulated again; it only draws what the physics used. */
(function(global){
'use strict';
const K=global.SailingCloth,{ROWS,COLS,WIDE}=K,on=new URLSearchParams(global.location?.search||'').get('sejl')==='kraefter';
const FULL=60;          // Pa at full colour
const PER_NEWTON=1/140; // metres of arrow on the Laser, and less on a larger sail
const PER_WIND=.16;     // metres of arrow for one metre per second
class SailForces{
 constructor(view){
  const {scene}=view,T=scene.T;this.view=view;this.group=new T.Group();this.group.name='sail-forces';scene.hull.add(this.group);
  const arrow=color=>{const a=new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(),1,color,.16,.08);for(const part of [a.line,a.cone]){part.material.depthTest=false;part.material.transparent=true;part.renderOrder=30;}this.group.add(a);return a;};
  const pulls=()=>({mast:arrow('#e0402f'),sheet:arrow('#f0a020'),kicker:arrow('#9a4fd0'),sail:arrow('#16a067')});
  // The Racer has two nets, and each shows its own wind and pull.
  this.sails=[view,view.front].filter(Boolean).map(one=>({view:one,wind:[1,3,5,7,9,11].map(row=>({row,arrow:arrow('#1f7ae0')})),pulls:pulls()}));
  this.text=document.createElement('pre');this.text.className='sail-forces';
  this.text.style.cssText='position:fixed;left:12px;top:84px;margin:0;padding:8px 10px;font:12px/1.5 ui-monospace,Menlo,monospace;color:#eaf4f6;background:rgba(8,28,36,.72);border-radius:8px;z-index:40;pointer-events:none';
  document.body.append(this.text);this.shown=0;
 }
 aim(arrow,from,x,y,z,scale){
  const l=Math.hypot(x,y,z),length=l*scale;arrow.visible=length>.03;if(!arrow.visible)return;
  arrow.position.copy(from);arrow.setDirection(this.view.scene.V(x/l,y/l,z/l));arrow.setLength(length,Math.min(.18,length*.4),Math.min(.09,length*.2));
 }
 paint(net,mesh){
  const {rows,cols}=mesh.userData.grid,{heights}=net.cut,g=mesh.geometry,T=this.view.scene.T,n=(rows+1)*(cols+1);
  if(g.attributes.color?.count!==n)g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3),3));
  if(!mesh.material.vertexColors){mesh.material.vertexColors=true;mesh.material.map=null;mesh.material.needsUpdate=true;}
  const a=g.attributes.color.array,at=(j,i)=>net.pressure[Math.max(0,Math.min(ROWS-1,j))*COLS+Math.max(0,Math.min(COLS-1,i))];
  let o=0;
  for(let j=0,j0=0;j<=rows;j++){
   while(j0<ROWS-1&&heights[j0+1]<=j/rows)j0++;
   for(let i=0;i<=cols;i++){
    const u=i/cols*COLS-.5,i0=Math.floor(u),b=(j/rows-heights[j0])/(heights[j0+1]-heights[j0]),c=u-i0;
    const p=(at(j0,i0)*(1-c)+at(j0,i0+1)*c)*(1-b)+(at(j0+1,i0)*(1-c)+at(j0+1,i0+1)*c)*b,k=Math.max(-1,Math.min(1,p/FULL)),m=Math.abs(k);
    a[o++]=k>0?1:1-.86*m;a[o++]=1-.72*m;a[o++]=k>0?1-.9*m:1;
   }
  }
  g.attributes.color.needsUpdate=true;
 }
 update(net,s,env){
  const {view}=this,{scene}=view,c=net.config,V=scene.V.bind(scene),scale=PER_NEWTON*7.06/c.sailArea;
  if(!net.account)K.openAccount(net,K.ropes(s,c,env));
  this.shows=[];
  for(const sail of this.sails){
   const jib=sail.view!==view,t=jib?net.jib:net,{pins,load,cut}=t,{pulls}=sail,up=!t.away;
   for(const a of [...sail.wind.map(w=>w.arrow),...Object.values(pulls)])a.visible=up;
   this.shows.push({force:0,sheet:0});if(!up)continue;
   this.paint(t,jib?scene.jibMesh:scene.sailMesh);
   const air=K.meet(t,s,c,env);
   for(const w of sail.wind){
    const n=w.row*WIDE+2,x=air.x[w.row],y=air.y[w.row],z=air.z[w.row],at=V(sail.view.x[n]-x*PER_WIND,sail.view.y[n]-y*PER_WIND,sail.view.z[n]-z*PER_WIND);
    this.aim(w.arrow,at,x,y,z,PER_WIND);
   }
   let sheet;
   if(jib){
    // From the clew towards the car on the deck, and what the stay carries.
    const n=COLS;sheet=[pins[6],pins[8],pins[7]];pulls.kicker.visible=false;
    this.aim(pulls.sheet,V(sail.view.x[n],sail.view.y[n],sail.view.z[n]),...sheet,scale);
    const m=5*WIDE;this.aim(pulls.mast,V(sail.view.x[m],sail.view.y[m],sail.view.z[m]),pins[0],0,pins[2],scale);
   }else{
    const reach=net.net.clewReach,push=net.sheet/reach,side=Math.sign(view.boom)||1;sheet=[side*push*-Math.sin(view.boom),-net.sheetUp,-side*push*Math.cos(view.boom)];
    this.aim(pulls.sheet,view.boomAt(reach),...sheet,scale);
    this.aim(pulls.kicker,view.boomAt(reach*.35),0,-net.kicker,0,scale);
    this.aim(pulls.mast,view.mastAt(cut.y+cut.luff*.45),pins[0],0,pins[2],scale);
   }
   const m=(jib?s.sail?.jib?.point:s.sail?.main?.centre);if(m)this.aim(pulls.sail,V(m.x,m.y,m.z),load[0],load[1],load[2],scale);
   this.shows[jib?1:0]={force:Math.hypot(load[0],load[2]),sheet:Math.hypot(...sheet)};
  }
  const {pins}=net,[main,jib]=this.shows;
  const now=performance.now();if(now-this.shown<200)return;this.shown=now;
  const b=net.account,t=Math.max(.01,b.time),n=(v,d=0)=>v.toFixed(d).padStart(6),mid=K.rowShape(net,6);
  this.text.textContent=[
   `Vind i sejlet  ${n(s.wind?.aws??0,1)} m/s   grøn: sejlets træk`,
   `Frem           ${n(s.sail?.drive??0)} N     blå: vinden på dugen`,
   `Til siden      ${n(s.sail?.sideForce??0)} N     rød: træk i masten`,
   `Skøde          ${n(main.sheet)} N     gul: skødet`,
   `Kick           ${n(net.kicker)} N     lilla: kicket`,
   `Mast           ${n(Math.hypot(pins[0],pins[2]))} N     dug: ${FULL} Pa ved fuld farve`,
   `Mastens top    ${n(100*Math.hypot(view.aft,view.out))} cm bøjet`,
   `Bug i midten   ${n(100*Math.abs(mid.depth),1)} %`,
   ...(jib?[`Fok            ${n(jib.force)} N     skøde ${n(jib.sheet)} N`]:[]),
   `Energi, watt i snit over ${b.time.toFixed(0)} s`,
   `  fra vinden   ${n(b.given/t)}`,
   `  flytter dug  ${n(b.cloth/t,1)}`,
   `  til hvirvler ${n(b.eddies/t)}`,
   `  tabt i dug   ${n(b.lost/t,1)}`].join('\n');
 }
}
SailForces.on=on;global.SailForces=SailForces;
})(globalThis);
