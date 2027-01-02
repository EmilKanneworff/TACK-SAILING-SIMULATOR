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
// 0 below a, 1 above b, and the other way round when a is the larger.
const soft=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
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
  // What the wind does with a cloth that is only for the eye. See stir().
  this.flog=this.bubble=this.surge=this.pop=this.popRate=this.waves=this.air=this.stirred=0;
 }
 // Take over the net at a moment between its last two steps. A boat without
 // a net of its own, such as a friend's, gets one that follows what is known.
 read(s,env,dt,still){
  const seen=K.seen(s)||this.follow(s,env,dt,still);this.take(seen.net,seen.net.part??seen.part);
  if(this.front)this.front.take(seen.net.jib,seen.net.jib.part??seen.part);
  if(this.scene.model.drawnRig){this.raise();this.front?.raise();}
  if(this.scene.model.drawnCloth){
   this.stir(s,s.sail?.main,dt);this.front?.stir(s,s.sail?.jib,dt);
   this.lay(s,env);this.front?.lay(s,env);
  }
 }
 // The nets that are only for the eye are coarse, are stepped 15 times a second and are
 // held full (sail-cloth.js: fill and lies), so they barely flog, bubble or answer a gust.
 // That is put on here, on the picture alone, from what the boat's state tells of:
 //  flog    how much of the sail shakes: its luff, or a jib whose sheet is slack. Waves
 //          run aft from the luff and grow towards the free edge, faster in more wind.
 //  bubble  a sail that is just too far out, or too close, lifts along its luff first.
 //  surge   a gust: the head falls off to leeward and the leech shakes until she is used
 //          to it. In a fresh wind the leech trembles a little all the time.
 //  pop     a sail that fills after shaking snaps full and swings once or twice.
 // Nothing goes back to the net or to the boat.
 stir(s,sail,dt){
  const {cut,net,x,y,z}=this,aws=s.wind?.aws||0,awa=s.wind?.awa??0,h=Math.min(.1,Math.max(0,dt||0));
  // A sail that is rolled away or lies down on the mast has nothing to shake.
  if(!net||net.away||!sail||s.capsized||s.recovering||net.furl<.35){this.flog=this.bubble=this.surge=this.pop=this.popRate=this.stirred=0;return;}
  const jib=!cut.boom,luff=clamp(sail.luff??0,0,1),alpha=Math.abs(sail.alpha??1),drawing=Math.abs(awa)>.3?1:0;
  const slackSheet=jib&&net.sheet!==undefined&&net.sheet<.5&&aws>1&&Math.abs(awa)<2.2?.8:0;
  const flog=Math.max(soft(.5,.97,luff),slackSheet);
  const bubble=Math.max(soft(.04,.3,luff)*(1-soft(.75,.97,luff)),drawing*soft(.17,.08,alpha)*(1-flog));
  if(!this.stirred){this.stirred=1;this.flog=flog;this.bubble=bubble;this.air=aws;}
  const was=this.flog,near=tau=>1-Math.exp(-h/tau);
  // The shaking starts at once and dies as the sail takes the wind.
  this.flog+=(flog-this.flog)*near(flog>this.flog?.12:.55);
  this.bubble+=(bubble-this.bubble)*near(.25);
  this.air+=(aws-this.air)*near(2.5);
  const surge=clamp((aws-this.air)/(this.air+1.5)*3.5,0,1);
  this.surge+=(surge-this.surge)*near(surge>this.surge?.25:1.2);
  // Filling: a damped swing, set off by the shaking that went away.
  this.popRate+=Math.max(0,was-this.flog)*9*soft(1.5,7,aws);
  for(let left=h;left>1e-6;left-=1/120){const d=Math.min(1/120,left);this.popRate-=(144*this.pop+7*this.popRate)*d;this.pop+=this.popRate*d;}
  // Waves run with the wind: about .35 of its speed in hertz for a sail of this kind.
  this.waves=(this.waves+h*(.5+.3*aws))%1000;
  const shake=this.flog*soft(.8,9,aws),lift=this.bubble*soft(1.2,7,aws),leech=.006*soft(7,12,aws)+.03*this.surge,open=.09*this.surge,pop=clamp(this.pop,-1,1);
  if(shake<.002&&lift<.002&&leech<.001&&open<.001&&Math.abs(pop)<.002)return;
  const t=this.waves*2*Math.PI,heights=cut.heights,size=jib?.8:.95;
  for(let j=0;j<ROWS;j++){
   const a=j*WIDE,dx=x[a+COLS]-x[a],dz=z[a+COLS]-z[a],chord=Math.hypot(dx,dz);
   if(chord<.05)continue;
   // Square to the chord of the row, to windward.
   let nx=-dz/chord,nz=dx/chord;if((nz<0?-1:1)!==(awa<0?-1:1)){nx=-nx;nz=-nz;}
   const v=heights[j],high=Math.sin(Math.PI*clamp(v,0,1)),
    // A jib is free along its foot; the foot of a mainsail is held by its boom.
    free=jib?(.55+.45*high)*(1-v*v*v):soft(0,.3,v)*(1-.6*v*v),gust=1+.35*Math.sin(.31*t+5*v)*Math.sin(.17*t+1.3);
   for(let i=1;i<WIDE;i++){
    const n=a+i,u=i/COLS;
    let move=shake*size*.21*Math.pow(u,jib?.7:1.15)*free*gust*(.72*Math.sin(2*Math.PI*1.25*u-t+4.2*v)+.38*Math.sin(2*Math.PI*2.1*u-1.43*t+2.1-6.5*v));
    if(u<.5)move+=lift*.045*Math.sin(2*Math.PI*u)*high*(.75+.25*Math.sin(1.9*t+7*v-9*u));
    if(u>.7){const edge=(u-.7)/.3;move+=leech*edge*edge*free*Math.sin(2.6*t+23*v+3*u);}
    // A gust twists the head off, and filling bellies the sail, both to leeward.
    move-=open*u*u*v+pop*.06*Math.sin(Math.PI*u)*high;
    const far=move*Math.min(chord,4.2);x[n]+=far*nx;z[n]+=far*nz;
   }
  }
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
  // One that shakes does look crumpled, so its folds then come out in full.
  const drawn=this.scene.model.drawnCloth,shake=drawn?this.flog*soft(1.5,8,s.wind?.aws||0):0,fine=drawn?.2+.8*shake:1;
  if(cloth){cloth.state.value.set(Math.max(this.slack*fine,.7*shake),Math.max(this.beat,shake),this.run*FOLD,load);for(let i=0;i<this.steep.length;i++)cloth.folds.value[i]=Math.max(this.steep[i]*fine,.16*shake*i/COLS);}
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
  const {position,normal,uv}=this.mesh.geometry.attributes,w=uv.array,p=this.path;
  const far=(o,l)=>{const x=p[o]-p[l],y=p[o+1]-p[l+1],z=p[o+2]-p[l+2];return Math.sqrt(x*x+y*y+z*z);};
  let mark=out;for(let i=1;i<=HAND;i++)mark-=far(i*3,i*3-3);
  for(let i=0,k=0;i<rings;i++){
   const o=i*3,l=Math.max(0,o-3),r=Math.min(RINGS*3-3,o+3);
   // The marks follow the rope, so each place is told in metres of rope.
   if(i&&i<=HAND)mark+=far(o,l);else if(i>HAND)mark=i<FLOOR?out+(ROPE-rest-out)*(i-HAND)/LIFT:ROPE-Math.max(0,rest-(i-FLOOR)*STEP);
   ring(position.array,normal.array,k,p,o,p[r]-p[l],p[r+1]-p[l+1],p[r+2]-p[l+2],THICK);
   for(let n=0;n<SIDES;n++,k++){w[k*2]=n/SIDES;w[k*2+1]=mark/MARKS;}
  }
  position.needsUpdate=normal.needsUpdate=uv.needsUpdate=true;
 }
}
// The corners of a rope round its middle at p[o], the rope running along x, y, z.
function ring(a,b,k,p,o,x,y,z,r){
 let q=1/(Math.sqrt(x*x+y*y+z*z)+1e-9);x*=q;y*=q;z*=q;
 // Two directions square to the rope.
 let ux=z,uz=-x;q=Math.sqrt(ux*ux+uz*uz);if(q<.05){ux=1;uz=0;q=1;}ux/=q;uz/=q;
 const vx=y*uz,vy=z*ux-x*uz,vz=-y*ux;
 for(let n=0;n<SIDES;n++,k++){
  const co=n===0?1:n===2?-1:0,si=n===1?1:n===3?-1:0,nx=ux*co+vx*si,ny=vy*si,nz=uz*co+vz*si,m=k*3;
  a[m]=p[o]+r*nx;a[m+1]=p[o+1]+r*ny;a[m+2]=p[o+2]+r*nz;b[m]=nx;b[m+1]=ny;b[m+2]=nz;
 }
}
// The sheets of a boat with winches as ropes with a body and a pattern: the sheet
// from the clew, the turns on the drum, the fall into the cockpit and the tail that
// lies on the floor. Each sheet has one length, so what is hauled in lands in the
// tail, and the pattern runs through the blocks and round the drum with it. It is
// all one mesh, drawn from the lines the boat has already placed. The boat's data
// `sheetGear` tells the rope: its length, its colours and the way down to the floor.
const DRUM=.103,PITCH=.017,AROUND=14,MOST=4,WIND=2.5,PIECE=.06,HEAP=8,CAPS=3,MAINS=6,WEAVE=.18;
// Rings of a jib sheet: the run to the drum, the turns, the fall and the tail.
const PART=10+2*MOST*AROUND+16+2*Math.round(HEAP/PIECE),ALL=2*PART+MAINS+4*CAPS;
// Turns on the drum of the sheet that draws and of the one that does not, as the
// crew has them through a tack.
function turnsFor(phase,working,since){
 if(phase==='klar'||phase==='drejer')return working?3.5:2;
 if(phase==='slip'||phase==='hal')return working?(since<1.6?2:3.5):.4;
 return working?3.5:1;
}
class SheetGear{
 constructor(scene){
  const T=scene.T,g=new T.BufferGeometry(),count=ALL*SIDES,index=[];this.scene=scene;this.spec=scene.model.sheetGear;
  for(const [name,size] of [['position',3],['normal',3],['uv',2]])g.setAttribute(name,new T.BufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage));
  // Rings come in pairs, one pair to each straight piece, so a rope does not
  // pinch where it turns sharply.
  for(let i=0;i<ALL;i+=2)for(let k=0;k<SIDES;k++){const a=i*SIDES+k,b=i*SIDES+(k+1)%SIDES;index.push(a,a+SIDES,b,b,a+SIDES,b+SIDES);}
  g.setIndex(index);
  this.mesh=scene.mesh(g,new T.MeshStandardMaterial({roughness:.82,envMapIntensity:.22}),scene.hull);
  this.mesh.name='sheet-gear';this.mesh.frustumCulled=false;this.mesh.castShadow=true;
  this.paint(this.spec);
  this.jib=[0,1].map(()=>({turns:null,drum:0,used:null,tail:0,heap:null}));
  this.time=null;this.on=false;this.eye=scene.V(0,0,0);
 }
 // Two ropes side by side in one picture: the jib sheets left, the mainsheet right.
 paint({jib,main}){
  const T=this.scene.T,canvas=document.createElement('canvas');canvas.width=16;canvas.height=64;
  const q=canvas.getContext('2d');
  [jib,main].forEach(([base,fleck],n)=>{
   const x=n*8;q.fillStyle=base;q.fillRect(x,0,8,64);
   // Flecks woven in on the slant, as in a braided cover.
   q.fillStyle=fleck;for(let i=0;i<8;i++)q.fillRect(x+(i%4)*2,i*8,2,5);
  });
  const map=new T.CanvasTexture(canvas);map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  this.mesh.material.map?.dispose();this.mesh.material.map=map;this.mesh.material.needsUpdate=true;
 }
 // Seen from near enough that the turns can be told from a line, and on more than Low.
 near(s){
  const {scene}=this,profile=scene.graphicsProfile,reach=Math.min(12+2.6*scene.model.length,profile?.detailRanges?.[0]??Infinity);
  if(profile?.compactSails||s.capsized)return false;
  if(!scene.camera)return true;
  scene.hull.getWorldPosition(this.eye);
  return scene.camera.position.distanceTo(this.eye)<reach*(this.on?1.1:1);
 }
 // Points of a line of the boat.
 points(line){
  const p=line.geometry.attributes.position;
  return Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);
 }
 // Straight pieces through the points. `out.mark` is how far along the rope.
 run(out,points){
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=Math.sqrt(x*x+y*y+z*z);
   out.list.push([a,x,y,z,out.mark],[b,x,y,z,out.mark+=l]);out.long+=l;
  }
 }
 // Write the rings of a part from ring `from`, and close up the rest of its room.
 write(from,room,list,column,radius){
  const {position,normal,uv}=this.mesh.geometry.attributes,w=uv.array;
  const shut=list.length?list[list.length-1]:[[0,0,0],1,0,0,0];
  for(let i=0,k=from*SIDES;i<room;i++){
   const [p,x,y,z,mark]=list[i]||shut;
   ring(position.array,normal.array,k,p,0,x,y,z,i<list.length?radius:0);
   for(let n=0;n<SIDES;n++,k++){w[k*2]=column+.06+n*.12;w[k*2+1]=mark/WEAVE;}
  }
 }
 update(s){
  const {scene,spec,mesh}=this,jibs=scene.jibSheets||[],lines=[scene.mainSheet,...jibs].filter(Boolean);
  this.on=this.near(s);mesh.visible=this.on;
  for(const line of lines)line.userData.dressed=this.on;
  if(!this.on){this.time=null;return;}
  const time=s.time??0,dt=this.time===null||time<this.time||time-this.time>.5?0:time-this.time;this.time=time;
  const tack=global.TackPhase.read(this.tack||={},s),floor=scene.model.cockpit.floorY+.004;
  const main={list:[],mark:0,long:0};
  if(scene.mainSheet?.visible)this.run(main,this.points(scene.mainSheet));
  this.write(2*PART,MAINS,main.list,.5,.010);
  const shown=jibs.length===2&&jibs[0].visible;
  // The clew tells which sheet draws; after the wind has crossed, the boom does.
  const clew=shown?this.points(jibs[0])[0]:null,acting=tack.phase==='slip'||tack.phase==='hal',lee=(acting?tack.lee:Math.sign(clew?.[2]||0))||1;
  for(let n=0;n<2;n++){
   const side=n?1:-1,part=this.jib[n],winch=global.SailingBoats.jibWinch(scene.model,side),capFrom=2*PART+MAINS+n*2*CAPS;
   const drum=scene.winches?.find(w=>w.x===winch.x&&Math.sign(w.z)===side)?.drum;
   if(!shown||!drum){this.write(n*PART,PART,[],0,0);this.write(capFrom,2*CAPS,[],.5,0);part.used=null;continue;}
   const want=turnsFor(tack.phase,side===lee,tack.since);
   part.turns=dt&&part.turns!==null?part.turns+clamp(want-part.turns,-WIND*dt,WIND*dt):want;
   // From the clew to the drum, the turns up it and off again towards the cockpit.
   const line=this.points(jibs[n]);line.pop();
   const last=line[line.length-1],start=Math.atan2(last[2]-winch.z,last[0]-winch.x);
   const at=(angle,y)=>[winch.x+DRUM*Math.cos(angle),y,winch.z+DRUM*Math.sin(angle)];
   const out={list:[],mark:0,long:0},steps=Math.max(1,Math.round(part.turns*AROUND)),turn=part.turns*2*Math.PI*side;
   const helix=Array.from({length:steps+1},(_,i)=>at(start+turn*i/steps,drum.y+PITCH*part.turns*i/steps));
   this.run(out,[...line,helix[0]]);this.run(out,helix);
   // Over the jaws at the top, over the coaming and down.
   const way=[helix[steps],[winch.x,drum.y+PITCH*part.turns+.025,winch.z-side*DRUM],...spec.fall.map(([z,y],i)=>[winch.x+.04*(i+1),y,side*z])];
   // Straight down the front of the bench to the floor.
   const edge=way[way.length-1],end=[edge[0],floor+THICK*2,edge[2]-side*.03];way.push(end);
   this.run(out,way);
   // What is left of the sheet lies on the floor.
   const left=clamp(spec.length-out.long,.5,HEAP);
   // The drum only turns when the sheet is hauled.
   if(part.used!==null&&dt&&side===lee)part.drum+=Math.max(0,part.used-out.long)/DRUM;
   part.used=out.long;part.tail=dt?part.tail+(left-part.tail)*Math.min(1,dt*6):left;
   const z=[side*.08,side*.54].sort((a,b)=>a-b);
   part.heap||=global.SailingDeckLife.heap(23+n,[winch.x-.05,winch.x+.85,...z],HEAP,floor,THICK*2);
   const lie=l=>{const q=clamp(l/.045,0,part.heap.length-1.001),i=Math.floor(q),f=q-i,a=part.heap[i],b=part.heap[i+1];return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f];};
   // The tail, from where it is picked up to its free end.
   const tail=[end,lie(part.tail)];
   for(let l=part.tail-PIECE;l>0;l-=PIECE)tail.push(lie(l));
   this.run(out,tail);
   this.write(n*PART,PART,out.list,0,.009);
   // Marks on the top of the drum that go round with it.
   const caps=[];
   for(let i=0;i<CAPS;i++){
    const a=side*part.drum+i*2*Math.PI/CAPS,r=q=>[winch.x+q*Math.cos(a),drum.top,winch.z+q*Math.sin(a)],p=r(.035),q=r(.072);
    caps.push([p,q[0]-p[0],0,q[2]-p[2],0],[q,q[0]-p[0],0,q[2]-p[2],.05]);
   }
   this.write(capFrom,2*CAPS,caps,.5,.006);
  }
  const {position,normal,uv}=mesh.geometry.attributes;position.needsUpdate=normal.needsUpdate=uv.needsUpdate=true;
 }
}
SheetGear.turnsFor=turnsFor;
SailView.SheetGear=SheetGear;
SailView.SheetRope=SheetRope;
global.SailView=SailView;
})(globalThis);
