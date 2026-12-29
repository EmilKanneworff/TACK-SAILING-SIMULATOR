/* Draws sails, mast and boom from nets of cloth: those the physics moves for the
 * Laser, the Racer and the cruiser, and nets only for the eye for the skiff.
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
// The same up the sail, by the share of its luff. Under a square head the cloth
// has a corner, so there the rows are joined by straight lines.
function mixUp(cut,v){
 const corner=cut.heights[ROWS-1],n=ROWS-1;if(cut.heights===K.HEIGHT)return mix(ROWS,v);
 const out=new Float64Array(ROWS+1);
 if(v>corner){const q=clamp((v-corner)/(1-corner),0,1);out[n]=1-q;out[ROWS]=q;}else out.set(mix(n,v/corner));
 return out;
}
// The battens of the Racer's mainsail hold her leech 6 cm further out at every other
// row, and the net has nothing between two rows that can bend. So a curve through its
// points has a knee at every batten, where cloth is round. This takes out what goes to
// and fro from row to row and leaves the rest: a curve of the third degree comes out as
// it went in. It moves the leech under 3 cm in a sail that draws and up to 6 in one that
// flogs, and the mast, the clew and the head not at all. Only the drawing is evened out.
// The net and the pull in it are left alone.
const column=new Float64Array(ROWS+2);
function evenOut(line){
 const c=column;
 for(let i=1;i<WIDE;i++){
  for(let j=0;j<ROWS;j++)c[j+1]=line[j*WIDE+i];
  c[0]=2*c[1]-c[2];c[ROWS+1]=2*c[ROWS]-c[ROWS-1];
  const share=i/COLS/16;
  for(let j=1;j<ROWS-1;j++)line[j*WIDE+i]+=share*(4*(c[j]+c[j+2])-6*c[j+1]-c[j-1]-c[j+3]);
 }
}
class SailView{
 // The view of a mainsail has the jib's as its `front`.
 constructor(scene,jib=false){
  this.scene=scene;this.net=null;this.cut=K.cutOf(scene.model,jib?'jib':'main');this.front=!jib&&scene.model.jibArea?new SailView(scene,true):null;this.grids=new Map();this.spots=new Map();this.point=scene.V(0,0,0);
  this.x=new Float64Array(NODES);this.y=new Float64Array(NODES);this.z=new Float64Array(NODES);
  // Which way the cloth faces at every node. The head has one for each column.
  this.face=[0,1,2].map(()=>new Float64Array(NODES+COLS));
  this.line=Array.from({length:6},()=>new Float64Array(WIDE));
  this.lean=this.aft=this.out=this.boom=this.rise=0;
  // Slackness, strength and how far the narrow folds have run. See foldsOf().
  this.slack=this.beat=this.run=0;this.steep=new Float32Array(WIDE);
 }
 // Take over the net at a moment between its last two steps. A boat without
 // a net of its own, such as a friend's, gets one that follows what is known.
 read(s,env,dt,still){
  const seen=K.seen(s)||this.follow(s,env,dt,still);this.take(seen.net,seen.net.part??seen.part);
  if(this.front)this.front.take(seen.net.jib,seen.net.jib.part??seen.part);
  if(this.scene.model.drawnRig){this.raise();this.front?.raise();}
  if(this.scene.model.drawnCloth){this.lay(s,env);this.front?.lay(s,env);}
 }
 // A rig that is drawn taller than the physics has it: every row is moved up in
 // proportion, and narrowed a little towards the head.
 raise(){
  const m=this.scene.model,R=m.drawnRig,jib=this.cut.y!==m.boomY;
  const foot=jib?m.jibTackY:m.boomY,luff=jib?m.jibHeadY-m.jibTackY:m.sailLuff,k=((jib?R.jibHeadY:foot+R.sailLuff)-foot)/luff,slim=jib?R.jibSlim:R.slim;
  const {x,y,z}=this;
  for(let n=0;n<NODES;n++){
   const v=(y[n]-foot)/luff;if(v<=0)continue;
   const l=n===HEAD?n:n-n%WIDE,w=1-slim*Math.min(1,v);
   x[n]=x[l]+(x[n]-x[l])*w;z[n]=z[l]+(z[n]-z[l])*w;y[n]=foot+v*luff*k;
  }
 }
 // Over on her side, cloth that would be under the water lies on it instead, as far
 // from the foot of the sail as it was, so that the head does not go down with the
 // mast. Only the picture is moved.
 lay(s,env){
  const share=clamp((Math.abs(Math.atan2(Math.sin(s.heel),Math.cos(s.heel)))-1)/.3,0,1);this.afloat=share>0;if(!share)return;
  const P=global.SailPhysics,fx=P.bodyOffset(s,{x:1,y:0,z:0}),fy=P.bodyOffset(s,{x:0,y:1,z:0}),fz=P.bodyOffset(s,{x:0,y:0,z:1}),sea=(s.heave||0)-P.waveHeightAt(s.x,s.y,s.time,env);
  const m=this.scene.model,ox=m.mastX,oy=m.boomY,ux=fx.up,uy=fy.up,uz=fz.up,low=sea+ux*ox+uy*oy,lie=.18; // m: clear of the small waves round her
  // Which way along the water the sail is laid: where her mast points.
  let ax=-uy*ux,ay=1-uy*uy,az=-uy*uz,l=Math.hypot(ax,ay,az);
  if(l<.2){ax=-uz*ux;ay=-uz*uy;az=1-uz*uz;l=Math.hypot(ax,ay,az);}
  ax/=l;ay/=l;az/=l;
  for(let n=0;n<NODES;n++){
   const dx=this.x[n]-ox,dy=this.y[n]-oy,dz=this.z[n],up=ux*dx+uy*dy+uz*dz,h=low+up;if(h>=lie)continue;
   // Along the water from the foot of the sail, then as far out as keeps its distance.
   const rise=lie-low,hx=dx-up*ux,hy=dy-up*uy,hz=dz-up*uz,far=Math.sqrt(Math.max(0,dx*dx+dy*dy+dz*dz-rise*rise));
   const along=hx*ax+hy*ay+hz*az,cx=hx-along*ax,cy=hy-along*ay,cz=hz-along*az,across=Math.min(far,Math.hypot(cx,cy,cz)),out=Math.sqrt(far*far-across*across),q=across/(Math.hypot(cx,cy,cz)+1e-9);
   const x=ox+out*ax+q*cx+rise*ux,y=oy+out*ay+q*cy+rise*uy,z=out*az+q*cz+rise*uz;
   this.x[n]+=(x-this.x[n])*share;this.y[n]+=(y-this.y[n])*share;this.z[n]+=(z-this.z[n])*share;
  }
 }
 take(t,part){
  const {was,cut}=t;this.net=t;this.part=part;
  for(let k=0;k<NODES;k++){
   this.x[k]=was[k]+(t.x[k]-was[k])*part;
   this.y[k]=was[k+NODES]+(t.y[k]-was[k+NODES])*part;
   this.z[k]=was[k+2*NODES]+(t.z[k]-was[k+2*NODES])*part;
  }
  if(cut.strut)for(const line of [this.x,this.y,this.z])evenOut(line);
  // The bend of the masthead, also when the sail is reefed and hangs lower.
  const high=t.net.psi[ROWS]||1;
  this.lean=t.net.lean[ROWS];this.aft=(cut.x-this.lean-this.x[HEAD])/high;this.out=this.z[HEAD]/high;
  this.boom=Math.atan2(this.z[CLEW],cut.x-this.x[CLEW]);
  this.rise=this.y[CLEW]-cut.y;
  // The part of a struck sail that is rolled up lies on the mast, or on the stay.
  // A mainsail that comes down lies on the boom.
  if(t.furl<1&&cut.lowers)for(let n=WIDE;n<NODES;n++){const l=n===HEAD?0:n%WIDE;this.x[n]=this.x[l]+(this.x[n]-this.x[l])*t.furl;this.y[n]=this.y[l]+(this.y[n]-this.y[l])*t.furl;this.z[n]=this.z[l]+(this.z[n]-this.z[l])*t.furl;}
  else if(t.furl<1)for(let j=0;j<ROWS;j++)for(let i=1,l=j*WIDE;i<WIDE;i++){
   const n=l+i;this.x[n]=this.x[l]+(this.x[n]-this.x[l])*t.furl;this.y[n]=this.y[l]+(this.y[n]-this.y[l])*t.furl;this.z[n]=this.z[l]+(this.z[n]-this.z[l])*t.furl;
  }
  this.reach=t.net.clewReach;
 }
 follow(s,env,dt,still=!!this.scene.graphicsProfile?.compactSails){
  this.own=this.scene.model.drawnCloth?K.sketch(this.own,s,env,dt):K.follow(this.own,s,env,dt,still);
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
   const a=mix(COLS,u),b=mixUp(this.cut,v),share=new Map();
   for(let j=0;j<=ROWS;j++)for(let i=0;i<WIDE;i++){const f=b[j]*a[i],n=j===ROWS?HEAD:j*WIDE+i;if(f)share.set(n,(share.get(n)||0)+f);}
   spot={n:Uint8Array.from(share.keys()),w:Float64Array.from(share.values())};
   this.spots.set(key,spot);
  }
  return spot;
 }
 // How far up the sail line j of `rows` runs. One of them meets the corner of a square head.
 shareOf(j,rows){const corner=this.cut.heights[ROWS-1];return this.cut.heights===K.HEIGHT?j/rows:j===rows?1:corner*j/(rows-1);}
 weights(rows,cols){
  const key=rows*100+cols;let g=this.grids.get(key);
  if(!g){
   g={up:Array.from({length:rows+1},(_,j)=>mixUp(this.cut,this.shareOf(j,rows))),along:Array.from({length:cols+1},(_,i)=>{const w=mix(COLS,i/cols),first=w.findIndex(v=>v);let last=COLS;while(!w[last])last--;return {first,share:w.slice(first,last+1)};})};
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
  const m=this.scene.model,v=(y-m.boomY)/(m.drawnRig?.sailLuff??m.sailLuff),k=this.cut.psi(Math.max(0,v));
  return to.set(m.mastX-this.lean*Math.max(0,v)-this.aft*k,y,this.out*k);
 }
 // A place on the boom, `along` metres from the gooseneck.
 boomAt(along,below=0,to=this.scene.V(0,0,0)){
  const m=this.scene.model,tilt=Math.asin(clamp(this.rise/this.reach,-.6,.6)),flat=along*Math.cos(tilt);
  return to.set(m.mastX-flat*Math.cos(this.boom),m.boomY+along*Math.sin(tilt)-below,flat*Math.sin(this.boom));
 }
 // Hang the net on its mesh, and tell the cloth how its narrow folds run.
 dress(mesh,s,dt,load){
  this.scene.fitSailGrid(mesh);
  // Cloth that has not moved since it was drawn is left as it lies.
  const stamp=this.scene.model.drawnCloth&&!this.afloat?this.net.stamp:undefined,part=this.part;
  const same=stamp!==undefined&&this.drawn?.stamp===stamp&&this.drawn.geometry===mesh.geometry;
  if(same&&this.drawn.part===part)return;
  if(same){this.drawn.part=part;this.fill(mesh);return;}
  const since=stamp===undefined?dt:(s.time||0)-(this.drawn?.time??(s.time||0));
  this.drawn={stamp,part,geometry:mesh.geometry,time:s.time||0};
  this.fill(mesh);
  this.foldsOf(s.wind?.aws||0,Math.min(.1,Math.max(0,since||0)));
  const cloth=mesh.material.userData.cloth;
  // A net that is only for the eye is coarse in its folds: drawn in full, the cruiser's
  // laminate looked like crumpled paper in a fresh breeze.
  const fine=this.scene.model.drawnCloth?.2:1;
  if(cloth){cloth.state.value.set(this.slack*fine,this.beat,this.run*FOLD,load);for(let i=0;i<this.steep.length;i++)cloth.folds.value[i]=this.steep[i]*fine;}
 }
 // The boom swings and lifts with the clew.
 swing(pivot){pivot.rotation.set(0,this.boom,-Math.asin(clamp(this.rise/this.reach,-.6,.6)),'YZX');}
 // Up the leech from the clew to the head, and down the luff.
 outline(line){
  const edge=line.geometry.attributes.position,n=edge.count,half=Math.ceil(n/2);
  for(let i=0;i<n;i++){const up=i<half,p=this.at(up?1:0,up?this.shareOf(i,half-1):this.shareOf(n-1-i,n-half-1));edge.setXYZ(i,p.x,p.y,p.z);}
  edge.needsUpdate=true;
 }
 // A place on the jib's stay: along her luff while she is set, else straight.
 stayAt(v,to=this.scene.V(0,0,0)){
  const {front}=this,m=this.scene.model;
  if(!front.net.away&&front.net.net.tall===1)return front.at(0,v,to);
  const top=this.mastAt(m.drawnRig?.jibHeadY??m.jibHeadY),x=top.x+m.jibHeadX-m.mastX,low=front.cut.y;
  return to.set(m.jibTackX+(x-m.jibTackX)*v,low+(top.y-low)*v,top.z*v);
 }
 // The two sheets of the jib: from the clew to the car they run through, and on to
 // the winch. The one to windward lies slack round the front of the mast.
 jibSheets(lines,winch){
  const {front,scene}=this,{net}=front,m=scene.model,clew=front.at(1,0,scene.V(0,0,0)),floor=m.deckY+.03;
  const side=net.fast||Math.sign(clew.z)||1,mast=this.mastAt(clew.y);
  for(let i=0;i<2;i++){
   const own=i?1:-1,lead=side===own,car=scene.V(net.car||m.mastX+.1,m.deckY+.05,own*(net.wide||.9)),turn=scene.V(mast.x+.17,clew.y-.1,0),path=[clew];
   if(clew.z*own<0&&clew.x<turn.x)path.push(turn);
   path.push(car);
   let long=0;for(let k=1;k<path.length;k++)long+=path[k].distanceTo(path[k-1]);
   const spare=lead?Math.max(0,net.line-long):.5,out=[],parts=path.length-1;
   for(let k=0;k<parts;k++){
    const a=path[k],b=path[k+1],n=parts===1?10:5,drop=SailView.hang(a.distanceTo(b),spare/parts);
    for(let q=0;q<n;q++){const f=q/n,p=a.clone().lerp(b,f);p.y=Math.max(Math.min(p.y,floor),p.y-drop*4*f*(1-f));out.push(p);}
   }
   out.push(car,scene.V(winch.x,winch.y,own*winch.z));scene.updateLine(lines[i],out);
  }
 }
 update(s,env,dt){
  this.read(s,env,dt);
  const {scene}=this,m=scene.model,deck=m.deckY,top=scene.rig.mastTop,parts=scene.mast.length;
  this.swing(scene.boomPivot);
  let from=this.mastAt(deck);
  for(let i=0;i<parts;i++){const to=this.mastAt(deck+(top-deck)*(i+1)/parts);scene.rod(scene.mast[i],from,to);from=to;}
  this.dress(scene.sailMesh,s,dt,clamp(s.sail?.load||0,0,1));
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
  this.debug(s,env);
 }
 debug(s,env){if(global.SailForces.on&&!this.scene.isRemoteActor)(this.forces||=new global.SailForces(this)).update(this.net,s,env);}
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
  return 2*Math.hypot(ax-scene.travelerX,y-(scene.travelerY??.345),az-clamp(.28*az,-wide,wide))+(a-b)+Math.hypot(bx-lead.x,y-lead.y,bz-lead.z)+Math.hypot(p[h]-lead.x,p[h+1]-lead.y,p[h+2]-lead.z);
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
