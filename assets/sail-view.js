/* Draws the Laser's sail, mast and boom from the net of cloth the physics moves.
 * Nothing here is made up along the way: a fold, a bent mast or a lifted boom on
 * screen is a fold, a bend or a lift in the net. Low quality draws the same net
 * with a coarser surface. */
(function(global){
'use strict';
const K=global.SailingCloth,{ROWS,COLS,WIDE,HEAD,NODES,CLEW}=K;
// Narrow folds have FOLD radians to the metre. The way they have run starts over
// after a hundred turns, so that the numbers stay small.
const FOLD=8.5,FAR=200*Math.PI/FOLD;
const DEG=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// A smooth curve through n+1 evenly spaced points: which four to mix, and how
// much of each. Past the ends the curve goes straight on.
function mix(n,t){
 const f=clamp(t,0,1)*n,i=Math.min(n-1,Math.floor(f)),q=f-i,q2=q*q,q3=q2*q;
 const w=[-.5*q3+q2-.5*q,1.5*q3-2.5*q2+1,-1.5*q3+2*q2+.5*q,.5*q3-.5*q2],out=new Float64Array(n+1);
 const put=(k,v)=>{if(k<0){out[0]+=2*v;out[1]-=v;}else if(k>n){out[n]+=2*v;out[n-1]-=v;}else out[k]+=v;};
 for(let k=0;k<4;k++)put(i-1+k,w[k]);
 return out;
}
class SailView{
 constructor(scene){
  this.scene=scene;this.net=null;this.grids=new Map();this.spots=new Map();this.point=scene.V(0,0,0);
  this.x=new Float64Array(NODES);this.y=new Float64Array(NODES);this.z=new Float64Array(NODES);
  // Which way the cloth faces at every node. The head has one for each column.
  this.face=[0,1,2].map(()=>new Float64Array(NODES+COLS));
  this.line=Array.from({length:6},()=>new Float64Array(WIDE));
  this.aft=this.out=this.boom=this.rise=0;
  // Slackness, strength and how far the narrow folds have run. See foldsOf().
  this.slack=this.beat=this.run=0;this.steep=new Float32Array(WIDE);
 }
 // Take over the net at a moment between its last two steps. A boat without
 // a net of its own, such as a friend's, gets one that follows what is known.
 read(s,env,dt,still){
  const seen=K.seen(s)||this.follow(s,env,dt,still),t=seen.net,part=seen.part,{was}=t;this.net=t;
  for(let k=0;k<NODES;k++){
   this.x[k]=was[k]+(t.x[k]-was[k])*part;
   this.y[k]=was[k+NODES]+(t.y[k]-was[k+NODES])*part;
   this.z[k]=was[k+2*NODES]+(t.z[k]-was[k+2*NODES])*part;
  }
  const c=t.config;
  this.lean=t.net.lean[ROWS];this.aft=c.mastX-this.lean-this.x[HEAD];this.out=this.z[HEAD];
  this.boom=Math.atan2(this.z[CLEW],c.mastX-this.x[CLEW]);
  this.rise=this.y[CLEW]-c.boomY;
  // The part of a struck sail that is rolled up lies on the mast.
  if(t.furl<1)for(let j=0;j<ROWS;j++)for(let i=1,l=j*WIDE;i<WIDE;i++){
   const n=l+i;this.x[n]=this.x[l]+(this.x[n]-this.x[l])*t.furl;this.y[n]=this.y[l]+(this.y[n]-this.y[l])*t.furl;this.z[n]=this.z[l]+(this.z[n]-this.z[l])*t.furl;
  }
  this.reach=t.net.clewReach;
 }
 follow(s,env,dt,still=!!this.scene.graphicsProfile?.compactSails){
  this.own=K.follow(this.own,s,env,dt,still);
  return {net:this.own,part:1};
 }
 // Where a place in the sail is: u from luff to leech, v from foot to head.
 at(u,v,to=this.point){
  const {n,w}=this.spot(u,v);let x=0,y=0,z=0;
  for(let i=0;i<n.length;i++){const k=n[i],f=w[i];x+=f*this.x[k];y+=f*this.y[k];z+=f*this.z[k];}
  return to.set(x,y,z);
 }
 // The nodes round a place and how much each counts. The same places are asked
 // for in every picture.
 spot(u,v){
  const key=Math.round(u*1e5)*2e5+Math.round(v*1e5);let spot=this.spots.get(key);
  if(!spot){
   const a=mix(COLS,u),b=mix(ROWS,v),share=new Map();
   for(let j=0;j<=ROWS;j++)for(let i=0;i<WIDE;i++){const f=b[j]*a[i],n=j===ROWS?HEAD:j*WIDE+i;if(f)share.set(n,(share.get(n)||0)+f);}
   spot={n:Uint8Array.from(share.keys()),w:Float64Array.from(share.values())};
   this.spots.set(key,spot);
  }
  return spot;
 }
 weights(rows,cols){
  const key=rows*100+cols;let g=this.grids.get(key);
  if(!g){
   g={up:Array.from({length:rows+1},(_,j)=>mix(ROWS,j/rows)),along:Array.from({length:cols+1},(_,i)=>{const w=mix(COLS,i/cols),first=w.findIndex(v=>v);let last=COLS;while(!w[last])last--;return {first,share:w.slice(first,last+1)};})};
   this.grids.set(key,g);
  }
  return g;
 }
 // Folds narrower than the net are drawn as relief in the light on the cloth.
 // The net tells how slack it is and how hard it beats. No clock drives them:
 //  the cloth's own speed square to the sail, over how steeply it lies, is the
 //  speed its waves run aft with. A drawing sail gives a tenth of the wind or
 //  less, one that flogs a third or more. A short wave on light cloth is carried
 //  with about .6 of the wind: air of 2 x density / wave number against its weight.
 foldsOf(aws,dt){
  const {x:X,y:Y,z:Z,u,w,net:{row}}=this.net,{x,z,steep:fold}=this,near=1-Math.exp(-dt/.2);let speed=0,steep=0,n=0;
  // Cloth that the net cannot hold in its threads stands in folds: a thread that
  // is short by e lies as a wave with a slope of sqrt(2 e), root mean square.
  for(let i=0,last=0;i<=COLS;i++){
   let short=0;if(i<COLS)for(let j=1;j<ROWS-1;j++){const k=j*WIDE+i,a=X[k+1]-X[k],b=Y[k+1]-Y[k],c=Z[k+1]-Z[k];short+=Math.max(0,1-Math.sqrt(a*a+b*b+c*c)/row[k]);}
   const here=i<COLS?Math.sqrt(2*short/(ROWS-2)):last;fold[i]+=((i?.5*(last+here):here)-fold[i])*near;last=here;
  }
  for(let j=1;j<ROWS-1;j++){
   const a=j*WIDE,b=a+COLS,dx=x[a]-x[b],dz=z[b]-z[a],l=Math.sqrt(dx*dx+dz*dz)+1e-9,cx=dx/l,cz=dz/l;
   const first=w[a]*cx+u[a]*cz,last=w[b]*cx+u[b]*cz;
   for(let i=1;i<COLS;i++){
    const k=a+i,move=w[k]*cx+u[k]*cz-first-(last-first)*i/COLS,slope=((z[k+1]-z[k-1])*cx+(x[k+1]-x[k-1])*cz)*COLS/(2*l);
    speed+=move*move;steep+=slope*slope;n++;
   }
  }
  speed=Math.sqrt(speed/n);
  const run=Math.min(.6*aws,speed/(Math.sqrt(steep/n)+.02)),share=clamp((run/(aws+.5)-.12)/.33,0,1);
  this.slack+=(share*share*(3-2*share)-this.slack)*near;
  this.beat+=(Math.min(1,speed)-this.beat)*near;
  this.run=(this.run+run*dt)%FAR;
 }
 // The way every node faces, square to the lines through its neighbours.
 turnFaces(){
  const {x,y,z,face:[fx,fy,fz]}=this;
  for(let j=0;j<ROWS;j++)for(let i=0;i<WIDE;i++){
   const n=j*WIDE+i,l=i?n-1:n,r=i<COLS?n+1:n,d=j?n-WIDE:n,u=j===ROWS-1?HEAD:n+WIDE;
   const ax=x[r]-x[l],ay=y[r]-y[l],az=z[r]-z[l],bx=x[u]-x[d],by=y[u]-y[d],bz=z[u]-z[d];
   const cx=az*by-ay*bz,cy=ax*bz-az*bx,cz=ay*bx-ax*by,q=1/(Math.sqrt(cx*cx+cy*cy+cz*cz)+1e-12);
   fx[n]=cx*q;fy[n]=cy*q;fz[n]=cz*q;
  }
  for(const f of this.face)f.copyWithin(HEAD,HEAD-WIDE,HEAD);
 }
 fill(mesh){
  const {rows,cols}=mesh.userData.grid,{up,along}=this.weights(rows,cols),{position}=mesh.geometry.attributes;
  const normal=mesh.geometry.attributes.normal||mesh.geometry.setAttribute('normal',position.clone()).attributes.normal,a=position.array,b=normal.array;
  const [lx,ly,lz,mx,my,mz]=this.line,{x:X,y:Y,z:Z,face:[fx,fy,fz]}=this;
  this.turnFaces();
  let o=0;
  for(let j=0;j<=rows;j++){
   const w=up[j];for(const line of this.line)line.fill(0);
   for(let k=0;k<=ROWS;k++){
    const f=w[k];if(!f)continue;
    for(let i=0,m=k*WIDE;i<WIDE;i++,m++){const n=k===ROWS?HEAD:m;lx[i]+=f*X[n];ly[i]+=f*Y[n];lz[i]+=f*Z[n];mx[i]+=f*fx[m];my[i]+=f*fy[m];mz[i]+=f*fz[m];}
   }
   for(let i=0;i<=cols;i++,o+=3){
    const {first,share:q}=along[i];let x=0,y=0,z=0,u=0,v=0,t=0;
    for(let k=0;k<q.length;k++){const f=q[k],n=first+k;x+=f*lx[n];y+=f*ly[n];z+=f*lz[n];u+=f*mx[n];v+=f*my[n];t+=f*mz[n];}
    const l=1/(Math.sqrt(u*u+v*v+t*t)+1e-12);
    a[o]=x;a[o+1]=y;a[o+2]=z;b[o]=u*l;b[o+1]=v*l;b[o+2]=t*l;
   }
  }
  position.needsUpdate=normal.needsUpdate=true;
 }
 // The mast leans and bends from the gooseneck up, in the shape of its own tubes.
 mastAt(y,to=this.scene.V(0,0,0)){
  const m=this.scene.model,v=(y-m.boomY)/m.sailLuff,k=K.bent(v);
  return to.set(m.mastX-this.lean*Math.max(0,v)-this.aft*k,y,this.out*k);
 }
 // A place on the boom, `along` metres from the gooseneck.
 boomAt(along,below=0,to=this.scene.V(0,0,0)){
  const m=this.scene.model,tilt=Math.asin(clamp(this.rise/this.reach,-.6,.6)),flat=along*Math.cos(tilt);
  return to.set(m.mastX-flat*Math.cos(this.boom),m.boomY+along*Math.sin(tilt)-below,flat*Math.sin(this.boom));
 }
 update(s,env,dt){
  this.read(s,env,dt);
  const {scene}=this,m=scene.model,deck=m.deckY,top=scene.rig.mastTop,parts=scene.mast.length;
  scene.boomPivot.rotation.set(0,this.boom,-Math.asin(clamp(this.rise/this.reach,-.6,.6)),'YZX');
  let from=this.mastAt(deck);
  for(let i=0;i<parts;i++){const to=this.mastAt(deck+(top-deck)*(i+1)/parts);scene.rod(scene.mast[i],from,to);from=to;}
  scene.fitSailGrid(scene.sailMesh);this.fill(scene.sailMesh);
  const load=clamp(s.sail?.load||0,0,1);
  this.foldsOf(s.wind?.aws||0,Math.min(.1,Math.max(0,dt||0)));
  const cloth=scene.sailMesh.material.userData.cloth;
  if(cloth){cloth.state.value.set(this.slack,this.beat,this.run*FOLD,load);cloth.folds.value.set(this.steep);}
  for(const batten of scene.sportBattens||[]){
   const a=batten.line.geometry.attributes.position,start=batten.start??.035;
   for(let i=0;i<17;i++){const p=this.at(start+(1-start)*.98*i/16,batten.v);a.setXYZ(i,p.x,p.y,p.z+.003);}
   a.needsUpdate=true;
  }
  for(const g of scene.sailGrommets){this.at(g.u,g.v,g.mesh.position);g.mesh.rotation.y=this.boom;}
  const edge=scene.sailEdge.geometry.attributes.position;
  for(let i=0;i<57;i++){const p=i<29?this.at(1,i/28):this.at(0,(56-i)/27);edge.setXYZ(i,p.x,p.y,p.z);}
  edge.needsUpdate=true;
  for(const t of scene.telltales){
   const point=this.at(.28,t.v,scene.V(0,0,0)),chord=this.at(.30,t.v).clone().sub(point);
   chord.y=0;chord.normalize();
   scene.updateTelltale(t,point,s,.27,chord);
  }
  if(global.SailForces.on&&!scene.isRemoteActor)(this.forces||=new global.SailForces(this)).update(this.net,s,env);
 }
 // How far a rope hangs below a straight line when it is `spare` metres too long.
 static hang(length,spare){return Math.sqrt(Math.max(0,.375*length*spare));}
}
// The mainsheet as a rope that can be seen to run: from the traveller over the
// blocks to the hand, and on to the tail that lies in the cockpit. Marks are
// woven into it at even distances. The rope has one length, so what runs out over
// the blocks is picked up from the tail, and what is hauled in lands on it.
const ROPE=11.4,THICK=.0045,MARKS=.37;   // m; a metre is left with the boom right out (estimate)
const HAND=36,LIFT=14,TAIL=150,STEP=.045,RINGS=HAND+LIFT+TAIL+1,SIDES=4,FLOOR=HAND+LIFT;
class SheetRope{
 constructor(scene){
  const T=scene.T,m=scene.model,c=m.cockpit,g=new T.BufferGeometry(),count=RINGS*SIDES,index=[];this.scene=scene;
  for(const [name,size] of [['position',3],['normal',3],['uv',2]])g.setAttribute(name,new T.BufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage));
  for(let i=0;i<RINGS-1;i++)for(let k=0;k<SIDES;k++){const a=i*SIDES+k,b=i*SIDES+(k+1)%SIDES;index.push(a,a+SIDES,b,b,a+SIDES,b+SIDES);}
  g.setIndex(index);
  const canvas=document.createElement('canvas');canvas.width=4;canvas.height=64;
  const q=canvas.getContext('2d');q.fillStyle='#e4dfcf';q.fillRect(0,0,4,64);q.fillStyle='#4b7288';q.fillRect(0,0,4,10);
  const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  this.mesh=scene.mesh(g,new T.MeshStandardMaterial({map,roughness:.85,envMapIntensity:.25}),scene.hull);
  this.mesh.name='mainsheet';this.mesh.frustumCulled=false;this.mesh.castShadow=false;
  this.path=new Float64Array(RINGS*3);this.length=this.time=this.rest=null;this.speed=0;
  // How the whole tail would lie, from its end. Only the part that is left is drawn.
  const w=c.halfWidth-.07;this.heap=global.SailingDeckLife.heap(8,[c.minX+.22,c.maxX-.16,-w,w],TAIL*STEP,c.floorY+.004,THICK);
 }
 lie(l,o){
  const at=clamp(l/STEP,0,this.heap.length-1.001),i=Math.floor(at),f=at-i,a=this.heap[i],b=this.heap[i+1];
  for(let k=0;k<3;k++)this.path[o+k]=a[k]+(b[k]-a[k])*f;
 }
 // Rope from the end of the boom to the hand, with the boom as far out as the
 // sheet lets it: a boom that swings inside its sheet takes none from the hand.
 paidOut(s){
  const {scene,path:p}=this,m=scene.model,lead=scene.sheetLead.position,beta=s.sheetLoad?.limit??Math.abs(s.boom),side=Math.sign(s.boom)||1;
  const co=Math.cos(beta),si=Math.sin(beta)*side,[a,b]=scene.sheetBlocks.map(block=>-block.position.x),y=m.boomY-.04;
  const ax=m.mastX-a*co,az=a*si,bx=m.mastX-b*co,bz=b*si,wide=scene.travelerHalfWidth*.9,h=HAND*3;
  return 2*Math.hypot(ax-scene.travelerX,y-.345,az-clamp(.28*az,-wide,wide))+(a-b)+Math.hypot(bx-lead.x,y-lead.y,bz-lead.z)+Math.hypot(p[h]-lead.x,p[h+1]-lead.y,p[h+2]-lead.z);
 }
 // The rope lies on the side deck and goes over the edge of the cockpit.
 overEdge(o){
  const p=this.path,B=global.SailingBoats,m=this.scene.model,inside=Math.max(0,B.cockpitHalfAt(m,p[o])-.03-Math.abs(p[o+2]));
  p[o+1]=Math.max(p[o+1],B.deckAt(m,p[o],p[o+2])+.012-5*inside);
 }
 // `sheet` holds the points from the traveller to the hand.
 update(s,sheet,show){
  const {path:p,mesh}=this,h=HAND*3,o=FLOOR*3;
  mesh.visible=show;if(!show){this.length=this.rest=null;return;}
  for(let i=0;i<h+3;i++)p[i]=sheet[i];
  for(let i=h-24;i<h;i+=3){this.overEdge(i);sheet[i+1]=p[i+1];}
  const out=this.paidOut(s),gone=this.time===null?0:s.time-this.time;
  if(gone>0&&gone<.5&&this.length!==null)this.speed+=((out-this.length)/gone-this.speed)*Math.min(1,gone*12);else if(gone)this.speed=0;
  if(gone||this.length===null){this.length=out;this.time=s.time;}
  // The last bit hangs from the hand down to where it is picked up. When the
  // rope runs, it is pulled straighter and whips from side to side.
  const left=Math.max(.3,ROPE-out),fast=clamp(Math.abs(this.speed)/2,0,1),rest=left-Math.min(left*.7,.75);
  this.lie(rest,o);
  const x=p[h],y=p[h+1],z=p[h+2],dx=p[o]-x,dy=p[o+1]-y,dz=p[o+2]-z,drop=SailView.hang(Math.sqrt(dx*dx+dy*dy+dz*dz),.10*(1-fast));
  for(let i=1;i<LIFT;i++){
   const u=i/LIFT,k=h+i*3,arch=Math.sin(Math.PI*u),whip=.035*fast*arch*Math.sin(9*u+27*s.time);
   p[k]=x+dx*u+whip;p[k+1]=y+dy*u-drop*arch;p[k+2]=z+dz*u+whip;this.overEdge(k);
  }
  // What lies still on the floor is only drawn anew when some of it is taken.
  const moved=this.rest===null||Math.abs(rest-this.rest)>.002;
  if(moved){this.rest=rest;for(let i=1;i<=TAIL;i++)this.lie(rest-i*STEP,o+i*3);}
  this.fill(out,rest,moved?RINGS:FLOOR+1);
 }
 fill(out,rest,rings){
  const {position,normal,uv}=this.mesh.geometry.attributes,a=position.array,b=normal.array,w=uv.array,p=this.path;
  const far=(o,l)=>{const x=p[o]-p[l],y=p[o+1]-p[l+1],z=p[o+2]-p[l+2];return Math.sqrt(x*x+y*y+z*z);};
  let mark=out;for(let i=1;i<=HAND;i++)mark-=far(i*3,i*3-3);
  for(let i=0,k=0;i<rings;i++){
   const o=i*3,l=Math.max(0,o-3),r=Math.min(RINGS*3-3,o+3);
   // The marks follow the rope, so each place is told in metres of rope.
   if(i&&i<=HAND)mark+=far(o,l);else if(i>HAND)mark=i<FLOOR?out+(ROPE-rest-out)*(i-HAND)/LIFT:ROPE-Math.max(0,rest-(i-FLOOR)*STEP);
   let x=p[r]-p[l],y=p[r+1]-p[l+1],z=p[r+2]-p[l+2],q=1/(Math.sqrt(x*x+y*y+z*z)+1e-9);x*=q;y*=q;z*=q;
   // Two directions square to the rope.
   let ux=z,uz=-x;q=Math.sqrt(ux*ux+uz*uz);if(q<.05){ux=1;uz=0;q=1;}ux/=q;uz/=q;
   const vx=y*uz,vy=z*ux-x*uz,vz=-y*ux;
   for(let n=0;n<SIDES;n++,k++){
    const co=n===0?1:n===2?-1:0,si=n===1?1:n===3?-1:0,nx=ux*co+vx*si,ny=vy*si,nz=uz*co+vz*si,m=k*3;
    a[m]=p[o]+THICK*nx;a[m+1]=p[o+1]+THICK*ny;a[m+2]=p[o+2]+THICK*nz;b[m]=nx;b[m+1]=ny;b[m+2]=nz;
    w[k*2]=n/SIDES;w[k*2+1]=mark/MARKS;
   }
  }
  position.needsUpdate=normal.needsUpdate=uv.needsUpdate=true;
 }
}
SailView.SheetRope=SheetRope;
global.SailView=SailView;
})(globalThis);
