/* The Laser's sail as real cloth.
 *
 * The sail is a net of small masses. Threads run along the chord and up the
 * sail, and the diagonals carry shear. Every panel feels the pressure of the air
 * that passes it. The luff sits on a mast that bends, the clew on a boom that
 * the sheet and the kicker hold. The boat feels only what comes through them.
 *
 * Units are SI. Positions are in the boat's own frame: x forward, y up, z to
 * starboard. The net steps on the physics clock and never on the frame clock.
 *
 * Sources
 *  Small steps and compliant threads: Macklin et al., "Small Steps in Physics
 *   Simulation" and "XPBD" (2016 and 2019).
 *  Load along the chord: thin-aerofoil theory with Fourier terms from the local
 *   angle of each panel (Katz & Plotkin, "Low-Speed Aerodynamics", chapter 5).
 *  Time for lift to build: half at once and the rest over some chords of travel,
 *   as in Wagner's step response.
 *  Mast: two tubes, E 60 GPa, I .261 and .0941e-6 m4 (Chalmers 2017, table 2).
 *  Sail: luff, foot, leech and area from the class's drawings.
 *  Drag of the loose sail is a result, not a setting: .04 of its area at 5 m/s,
 *   .08-.13 at 8 and .12-.15 at 12. Measured flags lie from there up to .55
 *   (arXiv 2602.06237); they are free at the corner that the boom holds here.
 *  Values marked "estimate" have no measured source.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const PI=Math.PI,DEG=PI/180,G=9.81;
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

// ---- Net ------------------------------------------------------------------
const ROWS=12,COLS=8,WIDE=COLS+1,HEAD=ROWS*WIDE,NODES=HEAD+1,CLEW=COLS,RATE=480;
// The push of the air is found anew every so many small steps. It is the costly
// part, and changes slowly beside the pull in the threads.
const HOLD=2;
const SETUP={
 cloth:.20,          // kg/m2 with seams, battens and window (estimate; 3.8 oz Dacron alone is .16)
 air:.50,            // share of density x chord that has to move with the cloth (a stiff plate drags pi/4, short folds less)
 stretch:60e3,       // N/m along the threads (estimate: polyester sailcloth has 175e3, seams and crimp give more)
 shear:8e3,          // N/m on the bias (estimate)
 slack:120,          // N/m left when a thread is pushed together (estimate)
 bend:.04,           // N m of bending stiffness across the folds (estimate)
 batten:.45,         // N m where the battens lie (estimate)
 crease:.05,         // N s/m that a moving fold loses in the cloth (estimate)
 depth:.075,         // depth of the cut, as a share of the chord (estimate, tuned on the polar)
 cutTwist:6*DEG,     // twist that is sewn in (estimate)
 rake:3.6*DEG,       // the mast leans aft in its step: 3.83 m from the top of the lower mast to the aft deck (Rooster's tuning guide, 3.80-3.86 on five boats)
 cutBend:.35,        // m of mast bend the luff curve is cut for (estimate)
 outhaul:.992,       // boom length to the clew over the length of the foot (estimate)
 mastTip:167,        // N/m at the tip, from the two tubes
 mastMass:1.01,      // kg that move with the tip in the first bending shape, from the two tubes
 mastDamping:4,      // N s/m (estimate)
 boomSpring:2800,    // N/m up at the clew with the kicker at .6 m, from the bending of the boom tube
 kicker:[-.4,-.15,.3], // m that the boom end can rise above level: hard, usual and slack kicker (estimate)
 sheetTop:[-.08,.3],  // m the sheet lets the end rise when hauled home, and more per radian it is eased (estimate, tuned on heel and polar)
 sheetTurn:120,      // 1/s2, how firmly the sheet stops the boom, over the boom's inertia (as in the shared sheet)
 sheetEnd:48000,     // N m, once the slack in it is out: rope and boom give a degree for 840 N m (estimate)
 sheetSpring:9000,   // N/m when the sheet itself holds the boom end down (estimate)
 grip:.68,           // lift of a sail on a mast over that of thin-aerofoil theory (tuned on the polar)
 suction:.90,        // share of the pull at the leading edge that a mast and cloth keep (tuned on the polar)
 stallEdge:.24,      // load at the leading edge, in radians, where half the flow has let go (tuned on the polar)
 stallLoad:.34,      // the same for the whole section, as lift over 2 pi (tuned on the polar)
 stallTravel:2.2     // chords of travel before the flow has let go or joined again (estimate)
};
// Bent shape of the ILCA 7 mast for a load at its tip.
const BENT=[0,.011,.042,.090,.155,.239,.354,.494,.653,.823,1];
const bent=v=>{const t=clamp(v,0,1)*10,i=Math.min(9,Math.floor(t));return BENT[i]+(BENT[i+1]-BENT[i])*(t-i);};
// Mast mass times the bent shape, and times shape and height: its pull on the step.
const MAST_PUSH=1.96,MAST_TURN=7.9;
const HEIGHT=new Float64Array(ROWS+1),PSI=new Float64Array(ROWS+1);
for(let j=0;j<=ROWS;j++){HEIGHT[j]=j/ROWS;PSI[j]=bent(j/ROWS);}
const depthAt=u=>u*(1-u)*(1.6-u)/.288;
const SHAPE=new Float64Array(WIDE);
for(let i=0;i<WIDE;i++)SHAPE[i]=depthAt(i/COLS);

// ---- Thin aerofoil --------------------------------------------------------
// The angle of the air to each panel gives the Fourier terms of the load, and
// the load of each term is integrated exactly over every panel.
const MODES=6,EDGE=new Float64Array(COLS),LEAD=new Float64Array(COLS),CURVE=new Float64Array(COLS),MATRIX=new Float64Array(COLS*COLS);
{
 const angle=i=>Math.acos(1-2*i/COLS);
 const part=(n,t)=>n===1?t/2-Math.sin(2*t)/4:Math.sin((n-1)*t)/(2*(n-1))-Math.sin((n+1)*t)/(2*(n+1));
 for(let i=0;i<COLS;i++){
  const a=angle(i),b=angle(i+1);
  EDGE[i]=(b-a)/PI;
  LEAD[i]=2*COLS*(b+Math.sin(b)-a-Math.sin(a));
  CURVE[i]=-(2/PI)*(Math.sin(b)-Math.sin(a));
  for(let k=0;k<COLS;k++){
   const c=angle(k),d=angle(k+1);let sum=0;
   for(let n=1;n<=MODES;n++)sum+=-(2/PI)*(Math.sin(n*d)-Math.sin(n*c))/n*(part(n,b)-part(n,a));
   MATRIX[i*COLS+k]=2*COLS*sum;
  }
 }
}

// ---- Rest lengths ---------------------------------------------------------
const widthOf=(c,v)=>c.sailFoot*(1-v)+(c.sailRoach??0)*Math.sin(PI*v);
// Straight chord of a row whose cloth is `girth` long and `depth` deep.
const chordOf=(girth,depth)=>girth*(1-8/3*depth*depth);
// Fill x, y and z with an ideal sail: boom, twist and depth given per height.
function shapeInto(x,y,z,c,chi,boom,shape){
 const side=shape.side,slope=Math.tan(SETUP.rake),lean=slope*c.sailLuff,rise=(shape.rise||0)+slope*widthOf(c,0)*chi*(1-Math.cos(boom));
 for(let j=0;j<ROWS;j++){
  const v=HEIGHT[j],depth=shape.depth(v),chord=chordOf(widthOf(c,v)*chi,depth),angle=boom+shape.twist(v),co=Math.cos(angle),si=Math.sin(angle);
  const lx=c.mastX-lean*v-shape.bendAft*PSI[j],lz=shape.bendSide*PSI[j],h=c.boomY+c.sailLuff*v;
  for(let i=0;i<WIDE;i++){
   const n=j*WIDE+i,along=chord*i/COLS,off=side*depth*chord*SHAPE[i];
   x[n]=lx-along*co+off*si;y[n]=h+rise*(1-v)*(1-v)*i/COLS;z[n]=lz+along*si+off*co;
  }
 }
 x[HEAD]=c.mastX-lean-shape.bendAft;y[HEAD]=c.boomY+c.sailLuff;z[HEAD]=shape.bendSide;
}
// `small` is the length of a small step: it decides how much a thread may give in one.
function restLengths(net,c,chi,small=net.small??1/RATE){
 const x=new Float64Array(NODES),y=new Float64Array(NODES),z=new Float64Array(NODES);
 shapeInto(x,y,z,c,chi,0,{side:1,depth:()=>SETUP.depth,twist:v=>SETUP.cutTwist*v*v,bendAft:SETUP.cutBend,bendSide:0});
 const far=(a,b)=>Math.hypot(x[a]-x[b],y[a]-y[b],z[a]-z[b]),h2=small*small;
 net.chi=chi;net.small=small;net.clewReach=Math.max(.04,widthOf(c,0)*chi*SETUP.outhaul);
 net.mass.fill(0);net.cloth.fill(0);
 net.slope=Math.tan(SETUP.rake);for(let j=0;j<=ROWS;j++)net.lean[j]=net.slope*c.sailLuff*HEIGHT[j];
 const share=c.sailLuff/ROWS;
 for(let j=0;j<ROWS;j++){
  const girth=widthOf(c,HEIGHT[j])*chi,tall=(j?1:.5)*share;
  let round=0;for(let i=0;i<COLS;i++)round+=far(j*WIDE+i,j*WIDE+i+1);
  for(let i=0;i<COLS;i++){
   const n=j*WIDE+i,area=girth/COLS*tall;
   net.row[n]=far(n,n+1)*girth/round;net.rowGive[n]=1/(h2*SETUP.stretch*tall/net.row[n]);
   for(const k of [n,n+1]){net.cloth[k]+=.5*area*SETUP.cloth;net.mass[k]+=.5*area*(SETUP.cloth+SETUP.air*c.airDensity*girth);}
  }
  for(let i=0;i<WIDE;i++){
   const n=j*WIDE+i,up=j===ROWS-1?HEAD:n+WIDE,wide=girth/COLS*(i&&i<COLS?1:.5);
   net.column[n]=far(n,up);net.columnGive[n]=1/(h2*SETUP.stretch*Math.max(.02,wide)/net.column[n]);
   if(j<ROWS-1&&i<COLS){const a=far(n,n+WIDE+1),b=far(n+1,n+WIDE);net.rise[n]=1/(a*a);net.fall[n]=1/(b*b);}
  }
  // Three battens hold the leech out. They lie in the aft third of the sail.
  net.stiff[j]=(SETUP.bend+SETUP.batten*(j===3||j===6||j===9?1:0))*tall/Math.max(.02,girth/COLS)**3;
 }
 net.slackGive=1/(h2*SETUP.slack);
 // The boom end carries the boom; the luff rides on the mast.
 net.boomMass=c.boomInertia/(net.clewReach*net.clewReach);
 net.mass[CLEW]+=net.boomMass;
 let mast=SETUP.mastMass;for(let j=0;j<ROWS;j++)mast+=net.mass[j*WIDE]*PSI[j]*PSI[j];
 net.mast=mast+net.mass[HEAD];
 for(let n=0;n<NODES;n++)net.free[n]=net.mass[n]>0?1/net.mass[n]:0;
 for(let j=0;j<ROWS;j++)net.free[j*WIDE]=0;net.free[HEAD]=0;
 const {free}=net,tight=1/(h2*SETUP.shear*.5);
 for(let j=0;j<ROWS-1;j++)for(let i=0;i<COLS;i++){
  const n=j*WIDE+i,a=free[n]+free[n+WIDE+1],b=free[n+1]+free[n+WIDE];
  net.riseTight[n]=1/(a+tight);net.riseSlack[n]=1/(a+net.slackGive);net.fallTight[n]=1/(b+tight);net.fallSlack[n]=1/(b+net.slackGive);
 }
 return net;
}
function makeNet(c,chi=1){
 const f=()=>new Float64Array(NODES);
 return restLengths({row:f(),rowGive:f(),column:f(),columnGive:f(),rise:f(),fall:f(),riseTight:f(),riseSlack:f(),fallTight:f(),fallSlack:f(),mass:f(),cloth:f(),free:f(),stiff:new Float64Array(ROWS),lean:new Float64Array(ROWS+1)},c,chi);
}

// ---- State ----------------------------------------------------------------
// One line of numbers per row: force, moment, and what the flow does there.
const FX=0,FY=1,FZ=2,MX=3,MY=4,MZ=5,NORMAL=6,LIFT=7,LEADING=8,FLOW=9,SPEED=10,ANGLE=11,FIELDS=12;
// Pulls in the fastenings: luff and head on the mast (x, y, z), gooseneck (x, y, z),
// sheet (x, z), sheet down, and kicker.
const PINS=10;
function make(c,chi=1){
 const f=()=>new Float64Array(NODES),r=()=>new Float64Array(ROWS);
 return {config:c,net:makeNet(c,chi),x:f(),y:f(),z:f(),u:f(),v:f(),w:f(),px:f(),py:f(),pz:f(),fx:f(),fy:f(),fz:f(),
  // Last step's raw speed and its change, for the filter in advance().
  past:new Float64Array(6*NODES),
  // Where every node was a step ago, so a picture between two steps can be drawn.
  was:new Float64Array(3*NODES),
  // Mast: tip bend aft and its speed, then the same to starboard.
  bend:new Float64Array(4),flow:r().fill(1),wake:r(),
  pressure:new Float64Array(ROWS*COLS),row:new Float64Array(ROWS*FIELDS),area:r(),pins:new Float64Array(PINS),
  // Pull on the boat: force x, y, z and moment about its axes.
  load:new Float64Array(6),
  // What can be heard: how fast the push on the cloth and the pull in the sheet change.
  heard:new Float64Array(ROWS*COLS),beat:0,strain:0,
  furl:1,boom:0,boomRate:0,sheet:0,sheetUp:0,kicker:0,snap:0,leech:0,account:null};
}
const COPIED=['x','y','z','u','v','w','past','was','bend','flow','wake','pressure','row','area','pins','load','heard'],NUMBERS=['furl','beat','strain','boom','boomRate','sheet','sheetUp','kicker','snap','leech'];
function copy(from,to=make(from.config,from.net.chi)){
 if(to.net.chi!==from.net.chi)restLengths(to.net,to.config,from.net.chi);
 for(const key of COPIED)to[key].set(from[key]);
 for(const key of NUMBERS)to[key]=from[key];
 return to;
}
function place(t,boom,boomRate,shape){
 const c=t.config;shapeInto(t.x,t.y,t.z,c,t.net.chi,boom,shape);
 const reach=t.net.clewReach;t.x[CLEW]=c.mastX-reach*Math.cos(boom);t.y[CLEW]=c.boomY+(shape.rise||0)+level(t.net,reach*Math.cos(boom));t.z[CLEW]=reach*Math.sin(boom);
 for(let n=0;n<NODES;n++){t.u[n]=boomRate*t.z[n];t.v[n]=0;t.w[n]=boomRate*(c.mastX-t.x[n]);}
 for(let j=0;j<=ROWS;j++){const n=j*WIDE;t.u[n]=t.w[n]=0;}
 t.bend[0]=shape.bendAft;t.bend[1]=0;t.bend[2]=shape.bendSide;t.bend[3]=0;
 t.boom=boom;t.boomRate=boomRate;settleSpeed(t);return t;
}
function settleSpeed(t){
 t.past.fill(0);t.past.set(t.u,0);t.past.set(t.v,NODES);t.past.set(t.w,2*NODES);
 remember(t);
}
function remember(t){t.was.set(t.x,0);t.was.set(t.y,NODES);t.was.set(t.z,2*NODES);}
// Something outside the cloth moved the boom: take the whole sail with it.
function turn(t,boom,boomRate){
 const d=boom-t.boom,co=Math.cos(d),si=Math.sin(d);
 for(let j=0;j<ROWS;j++)for(let i=1;i<WIDE;i++){
  const n=j*WIDE+i,l=j*WIDE,ax=t.x[l]-t.x[n],az=t.z[n]-t.z[l],u=-t.u[n],w=t.w[n];
  t.x[n]=t.x[l]-(ax*co-az*si);t.z[n]=t.z[l]+az*co+ax*si;
  t.u[n]=-(u*co-w*si);t.w[n]=w*co+u*si;
 }
 t.boom=boom;t.boomRate=boomRate;settleSpeed(t);
}

// ---- Air on the cloth -----------------------------------------------------
const angles=new Float64Array(COLS),areaX=new Float64Array(COLS),areaY=new Float64Array(COLS),areaZ=new Float64Array(COLS),size=new Float64Array(COLS),moves=new Float64Array(COLS);
// Pressure on every panel from the air that passes it. `air` holds the wind
// relative to the boat at each row, and the share of the row that is out of the
// water. With h=0 the flow is taken as settled and the cloth as still.
function blow(t,air,h){
 const {x,y,z,u,v,w,fx,fy,fz,flow,wake,pressure,row,area,config:c}=t,still=h===0,rho=c.airDensity,plate=c.sailPlateCD;
 const grip=SETUP.grip,down=c.sailInducedCD*grip,turned=1/(1+2*PI*down),keep=2*PI*SETUP.suction,half=c.sailProfileCD*.5/COLS;
 fx.fill(0);fy.fill(0);fz.fill(0);if(still)moves.fill(0);
 for(let j=0;j<ROWS;j++){
  const a=j*WIDE,low=j?a-WIDE:a,top=j===ROWS-1,high=a+WIDE,r=j*FIELDS,first=j*COLS;
  let mu=0,mv=0,mw=0,sx0=0,sy0=0,sz0=0,total=0,spanX=0,spanY=0,spanZ=0;
  if(!still){for(let i=0;i<WIDE;i++){mu+=u[a+i];mv+=v[a+i];mw+=w[a+i];}mu/=WIDE;mv/=WIDE;mw/=WIDE;}
  for(let i=0;i<WIDE;i++){
   const b=top?HEAD:high+i,d=low+i,sx=.5*(x[b]-x[d]),sy=.5*(y[b]-y[d]),sz=.5*(z[b]-z[d]);
   if(i){
    const n=a+i,ex=x[n]-x[n-1],ey=y[n]-y[n-1],ez=z[n]-z[n-1],hx=.5*(sx+sx0),hy=.5*(sy+sy0),hz=.5*(sz+sz0),k=i-1;
    const nx=ey*hz-ez*hy,ny=ez*hx-ex*hz,nz=ex*hy-ey*hx,s=Math.sqrt(nx*nx+ny*ny+nz*nz)+1e-12;
    areaX[k]=nx;areaY[k]=ny;areaZ[k]=nz;size[k]=s;total+=s;
   }
   else{spanX=sx;spanY=sy;spanZ=sz;}
   sx0=sx;sy0=sy;sz0=sz;
  }
  // Only the wind that crosses the mast counts, so a heeled sail meets a smaller
  // angle. Day (Ocean Engineering 2017) reckons a Laser's sail in the heeled plane too.
  const wet=air.scale[j],rx=air.x[j]-mu,ry=air.y[j]-mv,rz=air.z[j]-mw;
  const run=(rx*spanX+ry*spanY+rz*spanZ)/(spanX*spanX+spanY*spanY+spanZ*spanZ+1e-12);
  const ax=rx-run*spanX,ay=ry-run*spanY,az=rz-run*spanZ,calm=ax*ax+ay*ay+az*az;
  area[j]=total;
  // A fold that swings feels its own wind, also in still air.
  let swing=0;
  if(!still){
   for(let k=0;k<COLS;k++){
    const n=a+k,m=((mu-.5*(u[n]+u[n+1]))*areaX[k]+(mv-.5*(v[n]+v[n+1]))*areaY[k]+(mw-.5*(w[n]+w[n+1]))*areaZ[k])/size[k];
    moves[k]=m;swing+=m*m;
   }
   swing/=COLS;
  }
  const speed2=calm+swing,speed=Math.sqrt(speed2);
  row[r+SPEED]+=Math.sqrt(calm);
  if(speed<.02||wet<=0){for(let k=0;k<COLS;k++)pressure[first+k]=0;row[r+FLOW]+=1;continue;}
  const cx=x[a+COLS]-x[a],cy=y[a+COLS]-y[a],cz=z[a+COLS]-z[a],chord=Math.sqrt(cx*cx+cy*cy+cz*cz)+1e-9,back=ax*cx+ay*cy+az*cz<0;
  let lead=0,curve=0,cross=0;
  for(let k=0;k<COLS;k++){
   const s=back?COLS-1-k:k;
   let g=((ax*areaX[k]+ay*areaY[k]+az*areaZ[k])/size[k]+moves[k])/speed;if(g>1)g=1;else if(g<-1)g=-1;
   angles[s]=g;lead+=g*EDGE[s];curve+=g*CURVE[s];cross+=g*size[k];
  }
  // A sail of finite height turns the air that meets it (lifting line).
  const flat=(lead-down*PI*curve)*turned,swirl=flat+.5*curve;
  if(still)wake[j]=swirl;
  const edge=flat-.5*(swirl-wake[j]),lift=edge+.5*curve;
  const e=edge/SETUP.stallEdge,l=lift/SETUP.stallLoad,e2=e*e,l2=l*l,e4=e2*e2,l4=l2*l2,joined=1/(1+e4*e4+l4*l4);
  if(still)flow[j]=joined;
  else{
   const travel=h*speed/chord;
   wake[j]+=(swirl-wake[j])*Math.min(1,.4*travel);
   flow[j]+=(joined-flow[j])*Math.min(1,travel/SETUP.stallTravel);
  }
  const held=flow[j],loose=1-held,q=.5*rho*speed2*wet;
  let tx=0,ty=0,tz=0,qx=0,qy=0,qz=0,push=0;
  // Skin friction and the mast in its sleeve pull along the air.
  const rub=q*half*total/speed,bx=rub*ax,by=rub*ay,bz=rub*az;
  for(let k=0;k<COLS;k++){
   const s=back?COLS-1-k:k;let cp=0;
   if(held>.001){cp=LEAD[s]*edge;for(let m=0,o=s*COLS;m<COLS;m++)cp+=MATRIX[o+m]*angles[m];cp*=grip;}
   const g=angles[s],apart=g*(plate+.72*(1-(g<0?-g:g)))*(1.15-.3*(s+.5)/COLS),p=q*(held*cp+loose*apart);
   pressure[first+k]=p;push+=p*size[k];
   const gx=p*areaX[k]+bx,gy=p*areaY[k]+by,gz=p*areaZ[k]+bz,n=a+k,hx=.5*gx,hy=.5*gy,hz=.5*gz;
   fx[n]+=hx;fy[n]+=hy;fz[n]+=hz;fx[n+1]+=hx;fy[n+1]+=hy;fz[n+1]+=hz;
   tx+=gx;ty+=gy;tz+=gz;
   const mx=.5*(x[n]+x[n+1]),my=.5*(y[n]+y[n+1]),mz=.5*(z[n]+z[n+1]);
   qx+=my*gz-mz*gy;qy+=mz*gx-mx*gz;qz+=mx*gy-my*gx;
  }
  // The pull at a rounded leading edge. A sharp leech keeps none of it.
  let ox=COLS*bx,oy=COLS*by,oz=COLS*bz;
  if(!back){
   const ex=x[a]-x[a+1],ey=y[a]-y[a+1],ez=z[a]-z[a+1],pull=q*total*keep*edge*edge*held/(Math.sqrt(ex*ex+ey*ey+ez*ez)+1e-9);
   ox+=pull*ex;oy+=pull*ey;oz+=pull*ez;
  }
  fx[a]+=ox;fy[a]+=oy;fz[a]+=oz;tx+=ox;ty+=oy;tz+=oz;
  qx+=y[a]*oz-z[a]*oy;qy+=z[a]*ox-x[a]*oz;qz+=x[a]*oy-y[a]*ox;
  row[r]+=tx;row[r+1]+=ty;row[r+2]+=tz;row[r+3]+=qx;row[r+4]+=qy;row[r+5]+=qz;
  row[r+NORMAL]+=push/total;row[r+LIFT]+=push/(q*total);row[r+LEADING]+=edge;row[r+FLOW]+=held;row[r+ANGLE]+=cross/total;
 }
}

// ---- Threads --------------------------------------------------------------
// Each line of threads is solved as one, so a pull at the leech reaches the
// mast in the same small step however many threads lie between.
const TX=new Float64Array(ROWS+1),TY=new Float64Array(ROWS+1),TZ=new Float64Array(ROWS+1),GAP=new Float64Array(ROWS+1),CUP=new Float64Array(ROWS+1);
// Tip of the mast while a step is solved: aft and starboard.
const tip=new Float64Array(2);
function chordThreads(t,mast,luffX){
 const {px,py,pz,net:n,pins}=t,{free,row,rowGive,slackGive,lean}=n;
 for(let j=ROWS-1;j>=0;j--){
  const a=j*WIDE,psi=PSI[j],luff=luffX-lean[j];
  px[a]=luff-tip[0]*psi;pz[a]=tip[1]*psi;
  for(let i=0;i<COLS;i++){
   const m=a+i,dx=px[m+1]-px[m],dy=py[m+1]-py[m],dz=pz[m+1]-pz[m],l=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9,o=1/l;
   TX[i]=dx*o;TY[i]=dy*o;TZ[i]=dz*o;GAP[i]=l-row[m];
  }
  for(let i=0;i<COLS;i++){
   const m=a+i,wa=i?free[m]:mast*psi*psi*(1-TY[0]*TY[0]),wb=free[m+1];
   let diag=wa+wb+(GAP[i]<0?slackGive:rowGive[m]);
   if(i){const off=-wa*(TX[i]*TX[i-1]+TY[i]*TY[i-1]+TZ[i]*TZ[i-1]);diag-=off*CUP[i-1];GAP[i]-=off*GAP[i-1];}
   const inv=1/diag;GAP[i]*=inv;
   if(i<COLS-1)CUP[i]=-wb*(TX[i]*TX[i+1]+TY[i]*TY[i+1]+TZ[i]*TZ[i+1])*inv;
  }
  for(let i=COLS-2;i>=0;i--)GAP[i]-=CUP[i]*GAP[i+1];
  // GAP now holds how hard each thread pulls its two ends together.
  const g=GAP[0],lx=g*TX[0],ly=g*TY[0],lz=g*TZ[0];
  pins[0]+=lx;pins[1]+=ly;pins[2]+=lz;
  if(j){tip[0]-=mast*psi*lx;tip[1]+=mast*psi*lz;px[a]=luff-tip[0]*psi;pz[a]=tip[1]*psi;}
  for(let i=1;i<COLS;i++){
   const m=a+i,f=free[m],p=GAP[i-1],q=GAP[i];
   px[m]+=f*(q*TX[i]-p*TX[i-1]);py[m]+=f*(q*TY[i]-p*TY[i-1]);pz[m]+=f*(q*TZ[i]-p*TZ[i-1]);
  }
  const m=a+COLS,p=free[m]*GAP[COLS-1];px[m]-=p*TX[COLS-1];py[m]-=p*TY[COLS-1];pz[m]-=p*TZ[COLS-1];
 }
}
function risingThreads(t,mast,luffX){
 const {px,py,pz,net:n,pins}=t,{free,column,columnGive,slackGive}=n,last=ROWS-1;
 for(let i=1;i<WIDE;i++){
  px[HEAD]=luffX-n.lean[ROWS]-tip[0];pz[HEAD]=tip[1];
  for(let j=0;j<ROWS;j++){
   const m=j*WIDE+i,b=j===last?HEAD:m+WIDE,dx=px[b]-px[m],dy=py[b]-py[m],dz=pz[b]-pz[m],l=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9,o=1/l;
   TX[j]=dx*o;TY[j]=dy*o;TZ[j]=dz*o;GAP[j]=l-column[m];
  }
  for(let j=0;j<ROWS;j++){
   const m=j*WIDE+i,wa=free[m],wb=j===last?mast*(1-TY[j]*TY[j]):free[m+WIDE];
   let diag=wa+wb+(GAP[j]<0?slackGive:columnGive[m]);
   if(j){const off=-wa*(TX[j]*TX[j-1]+TY[j]*TY[j-1]+TZ[j]*TZ[j-1]);diag-=off*CUP[j-1];GAP[j]-=off*GAP[j-1];}
   const inv=1/diag;GAP[j]*=inv;
   if(j<last)CUP[j]=-wb*(TX[j]*TX[j+1]+TY[j]*TY[j+1]+TZ[j]*TZ[j+1])*inv;
  }
  for(let j=last-1;j>=0;j--)GAP[j]-=CUP[j]*GAP[j+1];
  let p=0,qx=0,qy=0,qz=0;
  for(let j=0;j<ROWS;j++){
   const m=j*WIDE+i,f=free[m];p=GAP[j];const ex=p*TX[j],ey=p*TY[j],ez=p*TZ[j];
   px[m]+=f*(ex-qx);py[m]+=f*(ey-qy);pz[m]+=f*(ez-qz);qx=ex;qy=ey;qz=ez;
  }
  // The head hangs from the top of the mast.
  tip[0]+=mast*qx;tip[1]-=mast*qz;pins[0]-=qx;pins[1]-=qy;pins[2]-=qz;
  if(i===COLS)t.leech+=GAP[4];
 }
}
function biasThreads(t,mast){
 const {px,py,pz,net:n,pins}=t,{free,rise,fall,riseTight,riseSlack,fallTight,fallSlack}=n;
 let da=0,dz=0;
 for(let j=0;j<ROWS-1;j++)for(let i=0;i<COLS;i++){
  const a=j*WIDE+i,b=a+1,c=a+WIDE,d=c+1,wa=free[a],wb=free[b],wc=free[c],wd=free[d];
  // 1 - rest/length from the squared length: a series, close while a bias
  // thread is within a fifth of its length. Past that it would turn the wrong
  // way, so a thread that is jerked longer pulls no harder than at a quarter more.
  let ex=px[d]-px[a],ey=py[d]-py[a],ez=pz[d]-pz[a],r=(ex*ex+ey*ey+ez*ez)*rise[a]-1;if(r>.6)r=.6;
  let s=r*(.5-r*(.375-r*(.3125-.2734375*r)))*(r<0?riseSlack[a]:riseTight[a]),qx=s*ex,qy=s*ey,qz=s*ez;
  px[a]+=wa*qx;py[a]+=wa*qy;pz[a]+=wa*qz;px[d]-=wd*qx;py[d]-=wd*qy;pz[d]-=wd*qz;
  if(!i){const f=PSI[j];da-=f*qx;dz+=f*qz;pins[0]+=qx;pins[1]+=qy;pins[2]+=qz;}
  ex=px[c]-px[b];ey=py[c]-py[b];ez=pz[c]-pz[b];r=(ex*ex+ey*ey+ez*ez)*fall[a]-1;if(r>.6)r=.6;
  s=r*(.5-r*(.375-r*(.3125-.2734375*r)))*(r<0?fallSlack[a]:fallTight[a]);qx=s*ex;qy=s*ey;qz=s*ez;
  px[b]+=wb*qx;py[b]+=wb*qy;pz[b]+=wb*qz;px[c]-=wc*qx;py[c]-=wc*qy;pz[c]-=wc*qz;
  if(!i){const f=PSI[j+1];da+=f*qx;dz-=f*qz;pins[0]-=qx;pins[1]-=qy;pins[2]-=qz;}
 }
 tip[0]+=mast*da;tip[1]+=mast*dz;
}
// Folds: a node resists leaving the middle of its neighbours along the chord,
// and a moving fold loses energy in the cloth. Solved like a compliant thread.
function folds(t,mast,h){
 const {x,y,z,px,py,pz,net:n,pins}=t,{free,stiff}=n,soft=SETUP.bend/(SETUP.bend+SETUP.batten),d=4*SETUP.crease*h;
 let da=0,dz=0;
 for(let j=0;j<ROWS;j++)for(let i=1;i<COLS;i++){
  const m=j*WIDE+i,k=4*stiff[j]*h*h*(i>=COLS-3?1:soft),wl=free[m-1],wm=free[m],wr=free[m+1];
  const cx=.5*(px[m-1]+px[m+1])-px[m],cy=.5*(py[m-1]+py[m+1])-py[m],cz=.5*(pz[m-1]+pz[m+1])-pz[m];
  const ox=.5*(x[m-1]+x[m+1])-x[m],oy=.5*(y[m-1]+y[m+1])-y[m],oz=.5*(z[m-1]+z[m+1])-z[m],s=1/(1+(k+d)*(wm+.25*(wl+wr)));
  const bx=s*(k*cx+d*(cx-ox)),by=s*(k*cy+d*(cy-oy)),bz=s*(k*cz+d*(cz-oz));
  px[m]+=wm*bx;py[m]+=wm*by;pz[m]+=wm*bz;px[m-1]-=.5*wl*bx;py[m-1]-=.5*wl*by;pz[m-1]-=.5*wl*bz;px[m+1]-=.5*wr*bx;py[m+1]-=.5*wr*by;pz[m+1]-=.5*wr*bz;
  if(i===1){const f=.5*PSI[j];da+=f*bx;dz-=f*bz;pins[0]-=.5*bx;pins[1]-=.5*by;pins[2]-=.5*bz;}
 }
 tip[0]+=mast*da;tip[1]+=mast*dz;
}
// How much higher the boom end lies than when it is amidships, square to the mast.
const level=(n,ax)=>n.slope*(n.clewReach-ax);
// The boom end: a stiff boom on its gooseneck, the kicker, and the sheet.
function boomEnd(t,line,h,luffX){
 const {px,py,pz,net:n,pins,config:c}=t,f=n.free[CLEW],h2=h*h,m=1/f,az=pz[CLEW];
 let ax=luffX-px[CLEW],ay=py[CLEW]-c.boomY;
 // The kicker holds the boom square to the mast, which leans aft. So the end
 // rises as the boom swings out, and the kicker pulls a little forward too.
 const over=ay-level(n,ax)-line.top;
 if(over>0){const pull=over/(f*(1+n.slope*n.slope)+1/(SETUP.boomSpring*h2));ay-=f*pull;ax-=f*pull*n.slope;pins[9]-=pull;}
 if(line.taut&&ay>line.sheetTop){const pull=(ay-line.sheetTop)/(f+1/(SETUP.sheetSpring*h2));ay-=f*pull;pins[8]-=pull;}
 const low=py[CLEW];
 if(ay<-.55){pins[4]+=(-.55-ay)*m;ay=-.55;}
 const flat=Math.sqrt(Math.max(1e-6,n.clewReach*n.clewReach-ay*ay));
 // The angle from amidships follows the boom past the beam.
 let beta=Math.atan2(az,ax);const side=beta<0?-1:1,lever=flat*flat*m,stretch=side*beta-line.limit,reach=beta;
 if(line.swing!==undefined)beta=t.boom+line.swing*h;
 else if(stretch>0){
  const moving=side*wrap(beta-t.boom),d=moving>0?line.damping*smooth(0,DEG,stretch)*h:0,k=line.spring*h2;
  let pull=(k*stretch+d*moving)/(1+(k+d)/lever);
  const past=stretch-pull/lever-line.margin;
  if(past>0){const hard=past/(1/lever+1/(line.stop*h2));pull+=hard;if(hard>t.snap)t.snap=hard;}
  beta-=side*pull/lever;t.sheet+=pull;
 }
 const cx=luffX-flat*Math.cos(beta),cz=flat*Math.sin(beta),sx=luffX-flat*Math.cos(reach),sz=flat*Math.sin(reach);
 pins[3]+=(sx-px[CLEW])*m;pins[5]+=(sz-pz[CLEW])*m;pins[6]+=(cx-sx)*m;pins[7]+=(cz-sz)*m;
 px[CLEW]=cx;py[CLEW]=c.boomY+ay;pz[CLEW]=cz;
 t.boomRate=wrap(beta-t.boom)/h;t.boom=beta;
}
// Move the net on by h seconds. `line` is what holds the boom. The air is asked
// for the push it gives over the next `ask` seconds; without it the last push stands.
function advance(t,air,line,h,ask=h){
 const n=t.net,{x,y,z,u,v,w,px,py,pz,fx,fy,fz,bend,config:c}=t,{cloth,free}=n,rate=1/h,h2=h*h;
 const {gx,gy,gz}=line,luffX=c.mastX,mast=1/n.mast;
 if(ask)blow(t,air,ask);
 // The mast: what the air gives the luff, its own stiffness and its own mass.
 let luffFx=fx[HEAD],luffFz=fz[HEAD];
 for(let j=0;j<ROWS;j++){luffFx+=fx[j*WIDE]*PSI[j];luffFz+=fz[j*WIDE]*PSI[j];}
 const give=1/(1+mast*(SETUP.mastTip*h2+SETUP.mastDamping*h));
 tip[0]=bend[0]+(h*bend[1]+mast*h2*(-luffFx-SETUP.mastTip*bend[0]))*give;
 tip[1]=bend[2]+(h*bend[3]+mast*h2*(luffFz-SETUP.mastTip*bend[2]))*give;
 // Free flight of every mass, before the threads pull. Water holds wet cloth.
 const held=line.water?Math.exp(-line.water*h):1;
 for(let j=0,k=0;j<ROWS;j++){
  const wet=h*(held===1?1:1-(1-held)*(1-air.scale[j]));
  px[k]=x[k];py[k]=y[k];pz[k]=z[k];k++;
  for(let i=1;i<WIDE;i++,k++){
   const f=free[k]*h2,s=cloth[k]*f;
   px[k]=x[k]+wet*u[k]+f*fx[k]+s*gx;py[k]=y[k]+wet*v[k]+f*fy[k]+s*gy;pz[k]=z[k]+wet*w[k]+f*fz[k]+s*gz;
  }
 }
 py[HEAD]=y[HEAD];
 // The boom has its own weight and friction, and hands that push it.
 {
  const f=free[CLEW]*h2,b=n.boomMass*f*.5,ax=luffX-x[CLEW],az=z[CLEW],torque=line.torque/(ax*ax+az*az+1e-9),damp=c.boomDamping/(n.clewReach*n.clewReach);
  px[CLEW]+=b*gx+f*(torque*az-damp*u[CLEW]);py[CLEW]+=b*gy;pz[CLEW]+=b*gz+f*(torque*ax-damp*w[CLEW]);
 }
 folds(t,mast,h);
 biasThreads(t,mast);
 risingThreads(t,mast,luffX);
 chordThreads(t,mast,luffX);
 boomEnd(t,line,h,luffX);
 const aft=tip[0],out=tip[1];
 for(let j=0;j<ROWS;j++){const k=j*WIDE;px[k]=luffX-n.lean[j]-aft*PSI[j];pz[k]=out*PSI[j];}
 px[HEAD]=luffX-n.lean[ROWS]-aft;pz[HEAD]=out;
 if(t.account)keepBook(t,air,line,h);
 bend[1]=(aft-bend[0])*rate;bend[3]=(out-bend[2])*rate;bend[0]=aft;bend[2]=out;
 // Threads that pull against each other can pass a small error to and fro every
 // step. A 1-2-1 filter in time takes that out and leaves the momentum alone.
 const {past}=t;
 for(let k=0,b=NODES,d=2*NODES,e=3*NODES,f=4*NODES,g=5*NODES;k<NODES;k++,b++,d++,e++,f++,g++){
  const nu=(px[k]-x[k])*rate,nv=(py[k]-y[k])*rate,nw=(pz[k]-z[k])*rate,du=nu-past[k],dv=nv-past[b],dw=nw-past[d];
  u[k]=nu-.25*(du-past[e]);v[k]=nv-.25*(dv-past[f]);w[k]=nw-.25*(dw-past[g]);
  past[k]=nu;past[b]=nv;past[d]=nw;past[e]=du;past[f]=dv;past[g]=dw;
  x[k]=px[k];y[k]=py[k];z[k]=pz[k];
 }
}

// Momentum of cloth, boom and the air that follows them, about the boat's origin.
function momentum(t,out,fixed=true){
 const {x,y,z,u,v,w,bend,net:{mass}}=t,c=t.config;
 let a=0,b=0,d=0,e=0,f=0,g=0;
 for(let k=0;k<NODES;k++){
  if(!fixed&&k%WIDE===0)continue;
  const m=mass[k],mu=m*u[k],mv=m*v[k],mw=m*w[k];
  a+=mu;b+=mv;d+=mw;e+=y[k]*mw-z[k]*mv;f+=z[k]*mu-x[k]*mw;g+=x[k]*mv-y[k]*mu;
 }
 if(fixed){
  // The mast's own mass follows the bent shape from the step up.
  const au=-bend[1]*MAST_PUSH,aw=bend[3]*MAST_PUSH,tu=-bend[1]*MAST_TURN,tw=bend[3]*MAST_TURN;
  a+=au;d+=aw;e+=tw+c.boomY*aw;f-=c.mastX*aw;g-=tu+c.boomY*au;
 }
 out[0]=a;out[1]=b;out[2]=d;out[3]=e;out[4]=f;out[5]=g;return out;
}
const before=new Float64Array(6),after=new Float64Array(6);
// One physics step. The pull on the boat is the air's push on the sail less
// what went into moving cloth, boom and mast.
function step(t,air,line,dt){
 const parts=Math.max(1,Math.ceil(dt*RATE-1e-6)),h=dt/parts,load=t.load,row=t.row,pins=t.pins,pulled=t.sheet;
 if(Math.abs(h-t.net.small)>1e-6*h)restLengths(t.net,t.config,t.net.chi,h);
 t.heard.set(t.pressure);
 momentum(t,before);remember(t);
 t.sheet=t.leech=t.snap=0;row.fill(0);pins.fill(0);load.fill(0);
 for(let k=0;k<parts;k++)advance(t,air,line,h,k%HOLD?0:Math.min(HOLD,parts-k)*h);
 const share=1/Math.ceil(parts/HOLD),force=1/(dt*h);
 for(let k=0;k<row.length;k++)row[k]*=share;
 for(let j=0;j<ROWS;j++)for(let k=0;k<6;k++)load[k]+=row[j*FIELDS+k];
 momentum(t,after);
 for(let k=0;k<6;k++)load[k]-=(after[k]-before[k])/dt;
 for(let k=0;k<PINS;k++)pins[k]*=force;
 t.sheet*=force;t.leech*=force;t.snap/=h*h;t.sheetUp=-pins[8];t.kicker=-pins[9];
 let beat=0;for(let k=0;k<ROWS*COLS;k++)beat+=Math.abs(t.pressure[k]-t.heard[k])*t.area[(k/COLS)|0];
 t.beat=beat/(COLS*dt);t.strain=Math.abs(t.sheet-pulled)/(t.net.clewReach*dt);
 return t;
}

// ---- Energy ---------------------------------------------------------------
// Work since the account was opened, in joules. `given` is what the passing air
// spends on the sail, `cloth` the part that moves it, and the rest stays in the
// eddies. `lost` is what threads, folds, boom and water have taken. The little
// that lies in stretched threads is counted there too, so it can swing about nought.
function openAccount(t,line){
 const stored=energy(t,line);
 return t.account={given:0,cloth:0,weight:0,hands:0,start:stored.total,stored:stored.total,lost:0,eddies:0,time:0};
}
// What lies in the kicker and the sheet, which hold the boom end down.
function strain(t,line){
 if(!line)return 0;
 const {net:n,config:c}=t,up=t.py[CLEW]-c.boomY,kicker=Math.max(0,up-level(n,c.mastX-t.px[CLEW])-line.top),sheet=line.taut?Math.max(0,up-line.sheetTop):0;
 return .5*(SETUP.boomSpring*kicker*kicker+SETUP.sheetSpring*sheet*sheet);
}
function energy(t,line){
 const {u,v,w,bend,net:{mass}}=t;let moving=0;
 for(let k=0;k<NODES;k++)moving+=.5*mass[k]*(u[k]*u[k]+v[k]*v[k]+w[k]*w[k]);
 moving+=.5*SETUP.mastMass*(bend[1]*bend[1]+bend[3]*bend[3]);
 const mast=.5*SETUP.mastTip*(bend[0]*bend[0]+bend[2]*bend[2]),ropes=strain(t,line);
 return {moving,mast,ropes,total:moving+mast+ropes};
}
function keepBook(t,air,line,h){
 const {x,y,z,px,py,pz,fx,fy,fz,bend,net:{cloth,mass,boomMass}}=t,b=t.account,{gx,gy,gz}=line;
 let work=0,weight=0,given=0,moving=0;
 for(let k=0;k<NODES;k++){
  const j=Math.min(ROWS-1,(k/WIDE)|0),dx=px[k]-x[k],dy=py[k]-y[k],dz=pz[k]-z[k],m=k===CLEW?cloth[k]+.5*boomMass:k===HEAD||k%WIDE===0?0:cloth[k];
  work+=fx[k]*dx+fy[k]*dy+fz[k]*dz;weight+=m*(gx*dx+gy*dy+gz*dz);
  given+=h*(fx[k]*air.x[j]+fy[k]*air.y[j]+fz[k]*air.z[j]);
  moving+=.5*mass[k]*(dx*dx+dy*dy+dz*dz)/(h*h);
 }
 const da=tip[0]-bend[0],ds=tip[1]-bend[2],ax=t.config.mastX-x[CLEW],az=z[CLEW],torque=line.torque/(ax*ax+az*az+1e-9);
 moving+=.5*SETUP.mastMass*(da*da+ds*ds)/(h*h);
 b.time+=h;b.given+=given;b.cloth+=work;b.weight+=weight;b.eddies+=given-work;
 b.hands+=torque*(az*(px[CLEW]-x[CLEW])+ax*(pz[CLEW]-z[CLEW]));
 b.stored=moving+.5*SETUP.mastTip*(tip[0]*tip[0]+tip[1]*tip[1])+strain(t,line);
 b.lost=b.cloth+b.weight+b.hands-(b.stored-b.start);
}

// ---- On the boat ----------------------------------------------------------
// The net lives beside the boat's state and never in it, so nothing new is
// saved or sent. A state that has none gets one built from its boom and rig.
const sails=new WeakMap(),physics=()=>root.SailPhysics;
const has=s=>!!root.SailingBoats.get(s.boatId).cloth;
// The Laser reefs by rolling the sail round the mast.
const rolled=(s,c)=>root.SailingBoats.softSailReefScale(c,s.cruiserRig?.reef)*root.SailingBoats.sailSpread(c,'main',s);
const VANG=.55;
// How high the kicker lets the boom end go.
const kickerTop=v=>{const [hard,usual,slack]=SETUP.kicker;return v==null?usual:v>VANG?usual+(hard-usual)*(v-VANG)/(1-VANG):slack+(usual-slack)*v/VANG;};
// A sail that is struck ends as a roll on the mast. Below a quarter of its width
// the net stays a quarter wide, and carries the smaller part as less air on it.
const NARROW=.25;
function fit(t,s,c){
 const chi=rolled(s,c),wide=Math.max(chi,NARROW);t.furl=chi/wide;
 if(Math.abs(t.net.chi-wide)>1e-6)restLengths(t.net,c,wide);
 return t;
}
// The sail as the shared rig numbers describe it.
function drawnShape(s,c){
 const r=s.rig,side=Math.sign(s.boom)||r?.side||-1,angle=(r?.twist??c.baseTwist)*(r?.sideBlend??side);
 const depth=v=>{const d=r?physics().mainDraftAt(r,v):undefined;return Math.abs(d??r?.camber??SETUP.depth);};
 // The cloth turns evenly up the mast. The shared number is told as if it grew
 // with the height squared, and .6 of it is the same turn at half and three quarters.
 return {side:r?.mainDraft?Math.sign(r.mainDraft):side,depth:v=>clamp(depth(v),.01,.2),twist:v=>.6*angle*v,
  bendAft:.37,bendSide:.4*clamp(s.sail?.load??0,0,1)*side,rise:-.1};
}
function prepare(s,c,env){
 let t=sails.get(s);const fresh=!t;
 if(fresh)sails.set(s,t=make(c));
 fit(t,s,c);
 // A boat that has just been righted gets her boom on the other side at once.
 // The sail cannot be swung there in one step, so it is hung there anew.
 if(fresh||env&&Math.abs(wrap(s.boom-t.boom))>1.2){place(t,s.boom,s.boomRate||0,drawnShape(s,c));if(env)settle(t,s,c,env);}
 if(t.boom!==s.boom)turn(t,s.boom,s.boomRate||0);
 return t;
}
// A new sail, or one whose cloth was lost on the way here, finds its shape with
// the boom held and the cloth slowed, before it pulls on the boat.
function settle(t,s,c,env){
 const line=ropes(s,c,env),air=meet(t,s,c,env);line.swing=0;
 for(let i=0;i<40;i++){
  step(t,air,line,1/60);
  for(let k=0;k<NODES;k++){t.u[k]*=.8;t.v[k]*=.8;t.w[k]*=.8;}
  t.bend[1]*=.8;t.bend[3]*=.8;t.past.fill(0);t.past.set(t.u,0);t.past.set(t.v,NODES);t.past.set(t.w,2*NODES);
 }
}
const SPOTS=[1,5,10],SPREAD=SPOTS.map((a,i)=>Float64Array.from({length:ROWS},(_,j)=>SPOTS.reduce((p,b,k)=>k===i?p:p*(j-b)/(a-b),1)));
const flowing={x:new Float64Array(ROWS),y:new Float64Array(ROWS),z:new Float64Array(ROWS),scale:new Float64Array(ROWS),dry:new Float64Array(ROWS),speed:0,power:1};
// The air each row meets: the wind at its place and height, less the way the
// boat, its roll and its pitch move that place. Three heights carry the rest.
function meet(t,s,c,env,override){
 const P=physics(),a=P.axes(s.theta),fx=P.bodyOffset(s,{x:1,y:0,z:0}),fy=P.bodyOffset(s,{x:0,y:1,z:0}),fz=P.bodyOffset(s,{x:0,y:0,z:1}),air=flowing;
 air.x.fill(0);air.y.fill(0);air.z.fill(0);air.speed=0;
 let point=null;
 for(let i=0;i<3;i++){
  const n=SPOTS[i]*WIDE+4,p={x:t.x[n],y:t.y[n],z:t.z[n]},q=P.sailAirAt(s,env,p,override),f=q.x*a.fx+q.y*a.fy,r=q.x*a.rx+q.y*a.ry,k=SPREAD[i];
  const x=fx.f*f+fx.r*r+fx.up*q.z,y=fy.f*f+fy.r*r+fy.up*q.z,z=fz.f*f+fz.r*r+fz.up*q.z;
  for(let j=0;j<ROWS;j++){air.x[j]+=k[j]*x;air.y[j]+=k[j]*y;air.z[j]+=k[j]*z;}
  air.speed+=q.trueSpeed/3;if(i===1)point=q.point;
 }
 // Cloth under water has no wind on it. Upright the foot is clear of the waves.
 const low=Math.abs(P.wrap(s.heel))>.45||Math.abs(P.wrap(s.pitch||0))>.45,sea=low?P.waveHeightAt(point.x,point.y,s.time,env):0;
 air.power=clamp(s.recoveryAeroScale??1,0,1)*t.furl;
 for(let j=0;j<ROWS;j++){
  const n=j*WIDE+4;
  const dry=low?smooth(-.05,.22,(s.heave||0)+fx.up*t.x[n]+fy.up*t.y[n]+fz.up*t.z[n]-sea):1;
  air.dry[j]=dry;air.scale[j]=dry*air.power;
 }
 return air;
}
// Sheet, kicker and hands on the boom, and which way is down.
function ropes(s,c,env,hands=0){
 const P=physics(),gear=root.SailingGear,g=s.gear,limit=g?gear.boomLimit(s,c,P.boomLimit(s.sheet,c)):P.boomLimit(s.sheet,c),stop=Math.min(g?gear.boomStop(s,c):c.boomMax,limit+5*DEG);
 const cp=Math.cos(s.pitch||0),side=Math.sign(s.boom)||1;
 return {limit,stopAt:stop,margin:Math.max(0,stop-limit),stop:SETUP.sheetEnd,spring:SETUP.sheetTurn*c.boomInertia,damping:15*c.boomInertia,
  taut:side*s.boom>=limit-2*DEG,top:kickerTop(g?.vang),sheetTop:SETUP.sheetTop[0]+SETUP.sheetTop[1]*Math.max(0,limit-c.boomMin),
  gx:-G*Math.sin(s.pitch||0),gy:-G*cp*Math.cos(s.heel||0),gz:G*cp*Math.sin(s.heel||0),
  torque:hands+(g?gear.boomTorque(s,c):0),water:9};
}
const smoothLuff=cn=>1-smooth(.14,.63,Math.abs(cn));
// The same report as the tabulated sails give, from the pressure on the cloth.
// `load` is the pull on the boat; without one the pressure alone is reported.
function report(s,c,env,t,air,wind,load){
 const P=physics(),fx=P.bodyOffset(s,{x:1,y:0,z:0}),fy=P.bodyOffset(s,{x:0,y:1,z:0}),fz=P.bodyOffset(s,{x:0,y:0,z:1}),a=P.axes(s.theta),{row,net}=t;
 const out=(x,y,z)=>({f:fx.f*x+fy.f*y+fz.f*z,r:fx.r*x+fy.r*y+fz.r*z,up:fx.up*x+fy.up*y+fz.up*z});
 const chi=net.chi*t.furl,nominal=c.sailArea*chi,sections=[],side=s.rig?.side??(Math.sign(s.boom)||-1),sum=new Float64Array(6);
 let cl=0,cd=0,alpha=0,luff=0,stall=0,lift=0,drag=0,qArea=0,area=0,exposure=0,push=0,weight=0,cx=0,cy=0,cz=0;
 for(let part=0;part<3;part++){
  let sx=0,sy=0,sz=0,sa=0,sn=0,sl=0,sf=0,sg=0,sv=0,sq=0,ux=0,uz=0,px=0,py=0,pz=0;
  for(let j=part*4;j<part*4+4;j++){
   const r=j*FIELDS,A=t.area[j],q=.5*c.airDensity*row[r+SPEED]**2*air.scale[j]*A,x=row[r],y=row[r+1],z=row[r+2],n=j*WIDE+3;
   for(let k=0;k<6;k++)sum[k]+=row[r+k];
   sx+=x;sy+=y;sz+=z;sa+=A;sn+=row[r+NORMAL]*A;sl+=row[r+LIFT]*A;sf+=row[r+FLOW]*A;sg+=row[r+ANGLE]*A;sv+=row[r+SPEED]*A;sq+=q;
   const v=Math.hypot(air.x[j],air.y[j],air.z[j])+1e-9;ux+=air.x[j]*A;uz+=air.z[j]*A;
   drag+=(x*air.x[j]+y*air.y[j]+z*air.z[j])/v;
   px+=t.x[n]*A;py+=t.y[n]*A;pz+=t.z[n]*A;exposure+=air.dry[j]*A;
   const w=Math.abs(row[r+NORMAL])*A;weight+=w;cx+=w*t.x[n];cy+=w*t.y[n];cz+=w*t.z[n];
  }
  const force=out(sx,sy,sz),cn=sl/sa,u=Math.hypot(ux,uz)+1e-9,flow=out(ux/u,0,uz/u),point={x:px/sa,y:py/sa,z:pz/sa},speed=sv/sa;
  const section={height:[7/45,13/27,7/9][part],pressurePa:-sn/sa,point,drive:force.f,sideForce:force.r,vertical:force.up,alpha:Math.asin(clamp(sg/sa,-1,1)),luff:speed<.05?1:smoothLuff(cn),stall:1-sf/sa,
   airForward:flow.f,airRight:flow.r,localAirSpeed:speed,apparentSpeed:speed,trueSpeed:air.speed,load:Math.hypot(sx,sy,sz)};
  sections.push(section);
  area+=sa;qArea+=sq;push+=sn;cl+=cn*sa;alpha+=section.alpha*sa;luff+=section.luff*sa;stall+=section.stall*sa;
 }
 cl/=area;alpha/=area;luff/=area;stall/=area;exposure/=area;cd=qArea>1e-9?drag/qArea:0;lift=cl*qArea;
 const use=load||sum,total=out(use[0],use[1],use[2]),turnBy=out(use[3],use[4],use[5]);
 const rollMoment=Math.cos(s.pitch||0)*turnBy.f+Math.sin(s.pitch||0)*turnBy.up,pitchMoment=turnBy.r,yawMoment=turnBy.up;
 const twist=s.rig?.twist??c.baseTwist,camber=s.rig?.camber??c.camber,fill=s.rig?.fill??1,pull=Math.hypot(total.f,total.r),aws=wind.aws;
 const centre=weight>1e-9?{x:cx/weight,y:cy/weight,z:cz/weight}:{x:c.mastX-c.sailCPChord*chi*Math.cos(s.boom),y:c.sailCPHeight,z:c.sailCPChord*chi*Math.sin(s.boom)};
 const main={area:nominal,pressurePa:-push/area,luffScale:1,chordScale:chi,trim:s.sheet,centre,angle:s.boom,drive:total.f,sideForce:total.r,vertical:total.up,rollMoment,alpha,luff,stall,
  load:clamp(Math.hypot(total.f,total.r,total.up)/190,0,1),side,twist,camber,fill,sections,boomTorque:sum[4]+c.mastX*sum[2]};
 const running=wind.awa!=null&&Math.abs(wind.awa)>125*DEG&&total.f>0&&cd>.55*Math.abs(cl),flow=aws<.15||luff>.48?'luff':running?'running':stall>.55?'stalled':'attached';
 return {wind,main,jib:null,spinnaker:null,alpha,cl,cd,lift,drag,qArea,fx:total.f*a.fx+total.r*a.rx,fy:total.f*a.fy+total.r*a.ry,fz:total.up,drive:total.f,sideForce:total.r,side,load:clamp(pull/190,0,1),luff,stall,flow,twist,camber,fill,
  cpX:centre.x,cpR:centre.z,rollMoment,pitchMoment,yawMoment,exposure};
}
// The pull a sail would settle at, without moving any cloth. It answers for any
// state, also a copy that only asks "what if": the shape comes from the boom,
// the twist and the depth in the state.
let ghost=null;
function steady(s,c,env,override){
 const P=physics(),wind=P.windForState(s,env,override);
 if(!ghost||ghost.config!==c)ghost=make(c);
 const t=fit(ghost,s,c);
 place(t,s.boom,0,drawnShape(s,c));
 const air=meet(t,s,c,env,override);
 if(s.boomRate)for(let j=0;j<ROWS;j++){const n=j*WIDE+4;air.x[j]-=s.boomRate*t.z[n];air.z[j]-=s.boomRate*(c.mastX-t.x[n]);}
 t.row.fill(0);blow(t,air,0);slacken(t);
 return report(s,c,env,t,air,wind,null);
}
// A sail that is let out past the wind does not keep its depth: it flaps. The
// moving cloth finds this for itself, so the still one is told from the load at
// the leading edge. The limits follow runs of the net itself.
function slacken(t){
 const {row}=t;
 for(let j=0;j<ROWS;j++){
  const r=j*FIELDS,sign=Math.sign(row[r+LIFT])||1,lost=smooth(.02,-.10,sign*row[r+LEADING]);
  if(!lost)continue;
  for(const k of [FX,FY,FZ,MX,MY,MZ,NORMAL,LIFT])row[r+k]*=1-.9*lost;
 }
}
// One step of the boat's own sail. Returns what pulls on the boat.
function sail(s,c,env,h,hands,wind){
 const t=prepare(s,c,env),line=ropes(s,c,env,hands),air=meet(t,s,c,env);
 step(t,air,line,h);
 s.boom=t.boom;s.boomRate=t.boomRate;
 shareRig(s,c,t);
 const moment=t.sheet;
 s.sheetLoad={limit:line.limit,stop:line.stopAt,taut:moment>1e-6,momentNm:moment,mechanicalStop:line.stopAt===c.boomMax&&Math.abs(s.boom)>c.boomMax};
 return {sail:report(s,c,env,t,air,wind,t.load),limit:line.limit,moment,snap:t.snap};
}
// ---- To be looked at ------------------------------------------------------
// A picture is drawn between two steps, from a copy of the boat's state. `show`
// tells which net the copy belongs to and how far it is towards the last step.
const shown=new WeakMap();
function show(copy,state,part=1){const net=sails.get(state);if(net)shown.set(copy,{net,part});}
const seen=s=>shown.get(s)||(sails.has(s)?{net:sails.get(s),part:1}:null);
// A friend's boat sends its boom, its sheet and its motion, but no cloth. The
// cloth on this screen is moved here, by the same air, round the boom that came.
// It pulls on nothing. `still` only gives it the shape the rig numbers tell of.
function follow(t,s,env,dt,still=false){
 const c=root.SailingBoats.get(s.boatId),steps=still?0:Math.min(12,Math.round(dt*60));
 const fresh=!t||t.config!==c;if(fresh)t=make(c);
 fit(t,s,c);
 if(fresh||still||Math.abs(wrap(s.boom-t.boom))>1.2)place(t,s.boom,0,drawnShape(s,c));
 if(!steps)return t;
 const line=ropes(s,c,env),air=meet(t,s,c,env);line.swing=wrap(s.boom-t.boom)*60/steps;
 for(let i=0;i<steps;i++)step(t,air,line,1/60);
 return t;
}
// ---- Lee ------------------------------------------------------------------
// What the air gave the sail it is missing behind her. The loss spreads as it
// drifts off, so that the air's lost momentum always equals the pull on the sail:
//   force = density x wind x loss x area of the wake.
// The wake lies along the apparent wind, since the boat moves on while the air
// drifts. It wanders from side to side as eddies let go of the edges in turn.
const LEE={wide:.45,tall:1.5,   // m, half width and height just behind the sail (from its size)
 spread:.09,rise:.05,           // growth per metre (estimate, as for wakes in open wind)
 reach:60,                      // m, where it is forgotten
 most:.6,                       // largest loss, as a share of the wind (estimate)
 sway:.5,shedding:.2};          // share of the half width it wanders, and Strouhal's number
function leeOf(s){
 if(!has(s)||s.capsized||s.recovering||!s.sail||!s.wind||!(s.wind.aws>.5))return null;
 const {avx,avy,aws}=s.wind,m=s.sail.main?.centre,p=physics().bodyPoint(s,m&&Number.isFinite(m.x)?m:{x:0,y:2.7,z:0});
 return {x:p.x,y:p.y,z:Math.max(.5,p.z),vx:s.vx,vy:s.vy,time:s.time,ux:avx/aws,uy:avy/aws,speed:aws,fx:s.sail.fx||0,fy:s.sail.fy||0};
}
// The lees that others feel, one for each boat that has one.
const lees=states=>states.map(leeOf).filter(Boolean);
function inLee(wind,sources,x,y,z,time){
 let vx=0,vy=0;
 for(const s of sources){
  const age=time-s.time,dx=x-s.x-s.vx*age,dy=y-s.y-s.vy*age,along=dx*s.ux+dy*s.uy;
  if(!(along>0&&along<LEE.reach))continue;
  const wide=LEE.wide+LEE.spread*along,tall=LEE.tall+LEE.rise*along,turn=2*PI*LEE.shedding*s.speed/(2*LEE.wide+1);
  const across=(dy*s.ux-dx*s.uy)/wide-LEE.sway*Math.sin(turn*(time-along/s.speed));
  if(across>3.5||across<-3.5)continue;
  const up=(z-s.z)/tall,down=(z+s.z)/tall,share=(Math.exp(-.5*up*up)+Math.exp(-.5*down*down))*Math.exp(-.5*across*across)*smooth(0,1.5,along)*smooth(LEE.reach,LEE.reach*.7,along);
  const loss=share/(1.225*s.speed*2*PI*wide*tall),lx=-s.fx*loss,ly=-s.fy*loss,most=LEE.most*s.speed,soft=1/Math.sqrt(1+(lx*lx+ly*ly)/(most*most));
  vx+=lx*soft;vy+=ly*soft;
 }
 if(!vx&&!vy)return wind;
 vx+=wind.vx;vy+=wind.vy;
 return {...wind,vx,vy,speed:Math.hypot(vx,vy)};
}
// Depth and turn of one row, read off the net.
function rowShape(t,j){
 const a=j*WIDE,ax=t.x[a]-t.x[a+COLS],az=t.z[a+COLS]-t.z[a],l=Math.sqrt(ax*ax+az*az)+1e-9;let d=0;
 for(let i=1;i<COLS;i++){const q=((t.z[a+i]-t.z[a])*ax-(t.x[a]-t.x[a+i])*az)/l;if(Math.abs(q)>Math.abs(d))d=q;}
 return {angle:Math.atan2(az,ax),depth:d/l};
}
// The numbers that are shared with the others keep their old names and meaning.
function shareRig(s,c,t){
 const r=s.rig,low=rowShape(t,2),mid=rowShape(t,6),high=rowShape(t,9);
 r.mainDraft=low.depth;r.midDraft=mid.depth;r.headDraft=high.depth;
 r.camber=(Math.abs(low.depth)*5+Math.abs(mid.depth)*3+Math.abs(high.depth))/9;
 const twist=.5*wrap(high.angle-t.boom)/.5625+.5*wrap(mid.angle-t.boom)/.25;
 r.side=t.boom>.035?1:t.boom<-.035?-1:r.side;r.twist=twist*r.side;
 let shake=0;for(let j=2;j<ROWS;j++)for(let i=2;i<WIDE;i+=2){const n=j*WIDE+i,du=t.u[n]-t.boomRate*t.z[n],dw=t.w[n]-t.boomRate*(c.mastX-t.x[n]);shake+=du*du+dw*dw;}
 shake=Math.sqrt(shake/((ROWS-2)*4));
 // Metres per second of cloth against the old share of the chord.
 r.flutter=Math.min(.14,.03*shake);
}

root.SailingCloth={ROWS,COLS,WIDE,HEAD,NODES,CLEW,RATE,FIELDS,SETUP,HEIGHT,PSI,FIELD:{FX,FY,FZ,MX,MY,MZ,NORMAL,LIFT,LEADING,FLOW,SPEED,ANGLE},make,copy,place,turn,step,advance,blow,momentum,restLengths,widthOf,chordOf,bent,openAccount,energy,
 has,prepare,sail,steady,meet,ropes,rowShape,show,seen,follow,LEE,leeOf,lees,inLee,of:s=>sails.get(s),give:(s,t)=>{if(t)sails.set(s,t);else sails.delete(s);}};
});
