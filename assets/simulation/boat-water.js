/* The water that the hulls move. Metres, seconds; x east, y north.
 *
 * A height field round the sailor, on top of the wind sea, with the linear
 * free-surface law of water of depth h: every ripple of wavenumber k runs at
 * w² = g k tanh(k h) (Tessendorf's iWave: the operator k tanh(k h) is applied
 * as a small convolution). That gives long waves that outrun short ones, a
 * group speed of about half the wave speed and slower waves on shoals. A hull
 * is a patch of pressure that pushes the surface down by the draught of what
 * it displaces, so bow waves, the Kelvin V, the stern hollow and rings from a
 * sinking weight all follow by themselves. Quays and land are walls the field
 * meets; shoals and the rim of the field damp.
 *
 * A method with wave packets was weighed against this: it is cheaper but has to
 * be told where the Kelvin arms go, how waves bend round a mole and how they
 * meet a wall. The field needs none of that and costs about a millisecond.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const G=9.81,PI=Math.PI;
// The most a moored boat tips in a passing wake. A 6-8 m keelboat at her berth
// rolls some 5-15 degrees when a motorboat's wake of 10-20 cm goes by; the
// owner's stronger roll (TUNE.roll) stays up to that, and no further.
const MOORED_TILT=Math.tan(12*PI/180);
// The owner's choices; these values leave the water as it is.
const TUNE={
 roll:2,   // how far moored boats roll (owner chose A2, 28 Dec)
 stop:1,   // how hard her own wake takes her when she is stopped
 past:2,   // how much the waves she leaves in a turn are raised (1: the field's own)
 catch:1.5,// a modelled following wave at a hard stop from the plane, which the
           // field does not raise in time by itself (owner chose both, 28 Dec)
 sooner:0, // 1: her own wake is felt at slow speeds too
 slow:1,   // how much harder a small motor boat presses at those speeds
 wake:1,   // height of small motor boats' wakes
 wall:0    // what a quay takes of a wave; 0 throws it all back
};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Half width of the convolution, in cells.
const R=6,SIDE=128,R_=R;
// Cells to a side of the blocks that carry the long waves, and blocks to a side
// of the field with a margin of R empty ones all round.
const BLOCK=4,ACROSS=SIDE/BLOCK+2*R;
// The offsets of the same kernel among the blocks.
const FAR=[];
// Depths, in metres, that each have a kernel of their own.
const DEPTHS=[.7,1.4,2.8,6,60];
// Seconds between the steps of the field. Fixed, whatever the frame rate is.
const STEP=1/20;
// Cells of damped rim, so that nothing comes back from the edge of the field.
const RIM=14;
// Loss of the free waves, 1/s. Stands for breaking and viscosity, which the
// linear law lacks. Spreading takes most of a wake's height by itself.
const DECAY=.035;
// Between quays the ferry's long waves cross the basin many times before they
// are spent: they lose less there than the steep, breaking water of a wake.
const HARBOUR_DECAY=.018;
// The share of its displacement that a hull presses the sea with. Linear theory
// raises too high a wave next to a blunt hull; a real one loses some of it in
// its boundary layer, in eddies and in spray. Tunable: it scales every wake.
const SHARE=.75;
/* A grid of .75 m cells loses most of the short steep waves that a hull under
 * way raises, so a moving hull presses harder than a still one. The factor is
 * fitted to the maximum wake height Maynord measured for small semi-planing
 * and planing boats (River Res. Applic. 21, 2005, eq. 16):
 *   H/V^(1/3) = C Fr^-.58 (y/V^(1/3))^-.42,  Fr = v/sqrt(g V^(1/3)),
 * V the displaced volume, y the distance from the track, C .82 flat to 1 vee.
 * Still hulls keep their own displacement, and so do sailing hulls and ships:
 * the measurements are of small motor boats, and the grid resolves long hulls. */
const wakeGain=froude=>1+smooth(.4,1.1,froude)*(2+2*smooth(1.6,4.5,froude));
// What the screws drive out stays in the water and dies over some seconds.
// Water that lies this many hull lengths from her has left her: it is a wave of
// its own, which she meets like any other if she comes back to it.
const BEHIND=1.2,HANDOVER=.4;
// In a turn the field lies round the middle of the circle, up to this far from
// her, so that it still holds the wake she comes round to.
const TURN_REACH=24;
// The most a wave stands under a hull that is being overtaken by her own wake,
// in metres: higher than that it breaks, within a fraction of a second.
const BREAK=.35,BREAK_SECONDS=.1;
// The share of its box, length by beam by draught, that an extra patch displaces.
const PAD_BLOCK=.55,PAD_GAIN=.4;
// The share of her own waves a motor boat takes when she is eased down.
const EASED=.3;
const FOLLOW_HEIGHT=.25,FOLLOW_LONG=2,FOLLOW_GAP=2.5,FOLLOW_SECONDS=4;
const CURRENT_CELL=2,CURRENT_SECONDS=7;
/* The ferry. A 12.5 m hull of 22 t makes waves of 5 to 12 m, which the field
 * holds with cells of 1 m, and it then reaches a third further: 128 m, enough
 * for the boats moored across a harbour. She moves the field aft of herself,
 * where her waves are. FERRY_SHARE brings the wave heights 12 m off her track
 * to what ship wake measurements give (Kriebel and Seelig 2005: about .2 m at
 * 6 knots and .4 m at 8.5). Her big slow screw leaves eddies that live three
 * times as long as an outboard's. All four are for tuning. */
// The ferry's full, round bilge spreads her pressure further still, m.
const FERRY_ROUND=.3;
// The round motor hull whose big screw sits fixed under her: her waves reach
// further astern and her screw's eddies live longer.
const shipScrew=m=>root.SailingBoatCards.form(m).shipHull&&!m.azimuth;
const shipScrewOf=s=>shipScrew(root.SailPhysics.configFor(s));
const BIG_SHIP_CELL=1.25,FERRY_CELL=1,FERRY_SHARE=.7,FERRY_CURRENT_SECONDS=20,FERRY_LEAD=16;
/* What the flow round a hull does to the surface beside it, which the field's
 * pressure patch cannot show: the water stops and climbs at the stem and stern
 * and runs fast and sinks along the sides. It is the flow round an elliptic
 * cylinder of her length and beam, and Bernoulli's law gives the height,
 * (V² - |u|²)/2g. RELIEF is what is left of it because water also passes under
 * her (tunable), and STERN what her own boundary layer leaves of it aft. */
const RELIEF=.4,STERN=.6;
// Faster than about her hull speed that standing water cannot grow any higher:
// the wave breaks, and she rides up over it. Without this it grew with the speed
// squared, and stood as a dark hump free of the stem. So the flow is counted at
// no more than her hull speed, and less of it still stands the faster she goes.
const bulgeShare=(speed,length)=>{const froude=speed/Math.sqrt(G*length);return Math.min(1,(.4/Math.max(1e-6,froude))**2)*(1-.6*smooth(.45,.9,froude));};
// The most the ferry sinks into her own hollow, m, and how quickly.
const SQUAT=.35,SQUAT_SECONDS=1;
// The race against a quay: how far off it still strikes, m, the most it stands
// up, m, and how quickly.
const PILE_REACH=18,PILE_MOST=.45,PILE_SECONDS=.5;

// The offsets of one eighth of the disc of the kernel; the rest mirror them.
const ARMS=[];
for(let i=0;i<=R;i++)for(let j=0;j<=i;j++)if(i*i+j*j<=R*R+1)ARMS.push([i,j]);
const mirrored=(i,j)=>{
 const set=new Map();
 for(const [a,b] of [[i,j],[j,i]])for(const sa of [-1,1])for(const sb of [-1,1])set.set((a*sa)+':'+(b*sb),[a*sa,b*sb]);
 return [...set.values()];
};

const basis=(points,kx,ky,d)=>{let sum=0;for(const [i,j] of points)sum+=Math.cos((kx*i+ky*j)*d)-1;return sum;};
// What averaging over a block of cells and reading between the blocks again
// does to a wave of wavenumber k along one side.
const through=(k,dx)=>{
 if(Math.abs(k)<1e-9)return 1;
 const D=dx*BLOCK,t=Math.sin(k*D/2)/(k*D/2);
 return Math.sin(k*D/2)/(BLOCK*Math.sin(k*dx/2))*t*t;
};
/* The kernels that together come closest to k tanh(k h), by least squares over
 * the plane of wavenumbers: one on the cells for the short waves and one on
 * blocks of cells for the long, which reaches four times as far. A single small
 * kernel would let no wave run faster than over 4 m of water, and a boat at
 * 10 knots would throw a far too wide wake. Nothing moves a flat sea. */
function fitKernel(dx,h){
 const n=ARMS.length-1,N=2*n,A=Array.from({length:N},()=>new Float64Array(N+1)),row=new Float64Array(N);
 const points=ARMS.map(([i,j])=>mirrored(i,j));
 const add=(kx,ky,share)=>{
  const k=Math.hypot(kx,ky);if(!k)return;
  const want=k*Math.tanh(k*h),length=2*PI/k;
  // Waves of 2.5 to 90 m are what boats make and what rock them.
  const weight=(length>2.5?length<90?1:.3:.12)*k/(want*want+.02)*share;
  const coarse=Math.abs(kx)<PI/dx*.5&&Math.abs(ky)<PI/dx*.5?through(kx,dx)*through(ky,dx):0;
  for(let m=0;m<n;m++){row[m]=basis(points[m+1],kx,ky,dx);row[n+m]=coarse?coarse*basis(points[m+1],kx,ky,dx*BLOCK):0;}
  for(let m=0;m<N;m++){if(!row[m])continue;for(let o=0;o<N;o++)A[m][o]+=weight*row[m]*row[o];A[m][N]+=weight*row[m]*want;}
 };
 for(let a=0;a<=26;a++)for(let b=0;b<=a;b++)add(a/26*PI/dx,b/26*PI/dx,1);
 for(let a=0;a<=20;a++)for(let b=0;b<=a;b++)add(a/20*PI/BLOCK,b/20*PI/BLOCK,3*(26/(20*BLOCK))**2);
 for(let m=0;m<N;m++)A[m][m]+=1e-7;
 for(let m=0;m<N;m++)for(let r=m+1;r<N;r++){const f=A[r][m]/A[m][m];for(let c=m;c<=N;c++)A[r][c]-=f*A[m][c];}
 const x=new Float64Array(N);
 for(let m=N-1;m>=0;m--){let v=A[m][N];for(let c=m+1;c<N;c++)v-=A[m][c]*x[c];x[m]=v/A[m][m];}
 return [x.subarray(0,n),x.subarray(n)].map(part=>{
  const weights=new Float64Array(ARMS.length);weights.set(part,1);
  weights[0]=-part.reduce((sum,w,m)=>sum+w*points[m+1].length,0);
  return weights;
 });
}

// Each depth's kernel is fitted the first time a field meets that depth.
const kernels=new Map();
function kernelsFor(dx){
 let made=kernels.get(dx);
 if(made)return made;
 const weights=[];
 made={of:bin=>weights[bin]??=fitKernel(dx,DEPTHS[bin])};
 kernels.set(dx,made);return made;
}

for(const [i,j] of ARMS)FAR.push(Int32Array.from(mirrored(i,j),([a,b])=>b*ACROSS+a));

// The convolution written out for a field of 128 cells: a loop over the
// offsets took several times as long. `w` follows ARMS.
function convolve(t,w,k){
 return w[0]*t[k]
  +w[1]*(t[k-1]+t[k+1]+t[k-128]+t[k+128])
  +w[2]*(t[k-129]+t[k+127]+t[k-127]+t[k+129])
  +w[3]*(t[k-2]+t[k+2]+t[k-256]+t[k+256])
  +w[4]*(t[k-130]+t[k+126]+t[k-126]+t[k+130]+t[k-257]+t[k+255]+t[k-255]+t[k+257])
  +w[5]*(t[k-258]+t[k+254]+t[k-254]+t[k+258])
  +w[6]*(t[k-3]+t[k+3]+t[k-384]+t[k+384])
  +w[7]*(t[k-131]+t[k+125]+t[k-125]+t[k+131]+t[k-385]+t[k+383]+t[k-383]+t[k+385])
  +w[8]*(t[k-259]+t[k+253]+t[k-253]+t[k+259]+t[k-386]+t[k+382]+t[k-382]+t[k+386])
  +w[9]*(t[k-387]+t[k+381]+t[k-381]+t[k+387])
  +w[10]*(t[k-4]+t[k+4]+t[k-512]+t[k+512])
  +w[11]*(t[k-132]+t[k+124]+t[k-124]+t[k+132]+t[k-513]+t[k+511]+t[k-511]+t[k+513])
  +w[12]*(t[k-260]+t[k+252]+t[k-252]+t[k+260]+t[k-514]+t[k+510]+t[k-510]+t[k+514])
  +w[13]*(t[k-388]+t[k+380]+t[k-380]+t[k+388]+t[k-515]+t[k+509]+t[k-509]+t[k+515])
  +w[14]*(t[k-516]+t[k+508]+t[k-508]+t[k+516])
  +w[15]*(t[k-5]+t[k+5]+t[k-640]+t[k+640])
  +w[16]*(t[k-133]+t[k+123]+t[k-123]+t[k+133]+t[k-641]+t[k+639]+t[k-639]+t[k+641])
  +w[17]*(t[k-261]+t[k+251]+t[k-251]+t[k+261]+t[k-642]+t[k+638]+t[k-638]+t[k+642])
  +w[18]*(t[k-389]+t[k+379]+t[k-379]+t[k+389]+t[k-643]+t[k+637]+t[k-637]+t[k+643])
  +w[19]*(t[k-6]+t[k+6]+t[k-768]+t[k+768])
  +w[20]*(t[k-134]+t[k+122]+t[k-122]+t[k+134]+t[k-769]+t[k+767]+t[k-767]+t[k+769])
  ;
}

const grow=(box,x0,y0,x1,y1)=>box?[Math.min(box[0],x0),Math.min(box[1],y0),Math.max(box[2],x1),Math.max(box[3],y1)]:[x0,y0,x1,y1];
// Move the contents of a square grid `cx`,`cy` cells.
function slide(a,n,cx,cy,fill=0){
 // In place, without a copy of the grid: rows are taken in the order that reads
 // each one before it is written over, and copyWithin does the same along a row.
 const count=n-Math.abs(cx),step=cy<0?-1:1;
 for(let c=0,y=cy<0?n-1:0;c<n;c++,y+=step){
  const to=y*n,from=(y+cy)*n+Math.max(0,cx),start=to+Math.max(0,-cx);
  if(y+cy<0||y+cy>=n||count<=0){a.fill(fill,to,to+n);continue;}
  a.copyWithin(start,from,from+count);
  if(cx>0)a.fill(fill,to+count,to+n);else if(cx<0)a.fill(fill,to,start);
 }
}

// A value read between four cells of a grid with rows of n.
const between=(g,k,n,p,q)=>(g[k]*(1-p)+g[k+1]*p)*(1-q)+(g[k+n]*(1-p)+g[k+n+1]*p)*q;
const felt=new Float64Array(6);
// Adds one field's share at (u,v), in cells, to out. With `pressed`, the hull's
// own pressure stands in the place of the standing water round a ferry.
function gather(f,share,pressed,n,d,u,v,out){
 if(!share||!f.live)return;
 const i=Math.floor(u),j=Math.floor(v),box=f.live;
 if(i<box[0]-2||i>box[2]+2||j<box[1]-2||j>box[3]+2)return;
 const p=u-i,q=v-j,a=(1-p)*(1-q),b=p*(1-q),c=(1-p)*q,e=p*q,k=j*n+i;
 const {eta,old}=f,under=pressed?f.press:f.lift;
 // Her own standing wave is part of her resistance already. The reads of the
 // four cells are written out: a function that hands back a number makes one
 // on the heap when it is not inlined.
 const w=k-1,x=k+1,s=k-n,t=k+n;
 out[0]+=share*((eta[k]*a+eta[k+1]*b+eta[k+n]*c+eta[k+n+1]*e)+(under[k]*a+under[k+1]*b+under[k+n]*c+under[k+n+1]*e));
 out[1]+=share*(((eta[x]*a+eta[x+1]*b+eta[x+n]*c+eta[x+n+1]*e)+(under[x]*a+under[x+1]*b+under[x+n]*c+under[x+n+1]*e))-((eta[w]*a+eta[w+1]*b+eta[w+n]*c+eta[w+n+1]*e)+(under[w]*a+under[w+1]*b+under[w+n]*c+under[w+n+1]*e)))/(2*d);
 out[2]+=share*(((eta[t]*a+eta[t+1]*b+eta[t+n]*c+eta[t+n+1]*e)+(under[t]*a+under[t+1]*b+under[t+n]*c+under[t+n+1]*e))-((eta[s]*a+eta[s+1]*b+eta[s+n]*c+eta[s+n+1]*e)+(under[s]*a+under[s+1]*b+under[s+n]*c+under[s+n+1]*e)))/(2*d);
 out[3]+=share*((eta[k]*a+eta[k+1]*b+eta[k+n]*c+eta[k+n+1]*e)-(old[k]*a+old[k+1]*b+old[k+n]*c+old[k+n+1]*e))/STEP;
 const{u:vx,v:vy}=f;
 out[4]+=share*(vx[k]*a+vx[k+1]*b+vx[k+n]*c+vx[k+n+1]*e);out[5]+=share*(vy[k]*a+vy[k+1]*b+vy[k+n]*c+vy[k+n+1]*e);
}

// One field: heights, the draught pressed into it and the motion of its water.
class Field{
 constructor(size){
  this.size=size;const n=size*size;
  this.eta=new Float32Array(n);this.old=new Float32Array(n);this.next=new Float32Array(n);
  this.press=new Float32Array(n);this.total=new Float32Array(n);
  this.u=new Float32Array(n);this.v=new Float32Array(n);
  // The standing water round a ferry, and where it lies.
  this.lift=new Float32Array(n);this.lifted=null;
  this.live=null;this.pressed=null;this.max=0;
 }
 clear(){for(const a of [this.eta,this.old,this.next,this.press,this.total,this.u,this.v,this.lift])a.fill(0);this.live=this.pressed=this.lifted=this.fed=null;this.max=0;}
 shift(cx,cy){
  const n=this.size;
  for(const a of [this.eta,this.old,this.press,this.u,this.v,this.lift])slide(a,n,cx,cy);
  // The outermost cells are never reckoned: what slides into them would stand
  // there for good.
  for(const a of [this.eta,this.old,this.u,this.v])for(let j=0;j<n;j++){
   if(j<R||j>=n-R)a.fill(0,j*n,j*n+n);
   else{a.fill(0,j*n,j*n+R);a.fill(0,j*n+n-R,j*n+n);}
  }
  this.total.fill(0);
  const move=box=>{
   if(!box)return null;
   const b=[Math.max(0,box[0]-cx),Math.max(0,box[1]-cy),Math.min(n-1,box[2]-cx),Math.min(n-1,box[3]-cy)];
   return b[0]<=b[2]&&b[1]<=b[3]?b:null;
  };
  this.live=move(this.live);this.pressed=move(this.pressed);this.lifted=move(this.lifted);this.fed=move(this.fed);
 }
}

/* The water round one sailor. `own` holds the waves of her boat, `others` those
 * of every other hull, so that she can tell them apart; `past` holds the waves
 * of her own that have left her. `depth(x,y)` gives the
 * depth of the sea, and nought or less for quays and land. */
class BoatWater{
 constructor({cell=.75,size=SIDE,depth=null}={}){
  this.cell=this.baseCell=cell;this.size=size;this.depthAt=depth;
  // The written-out convolution fixes the side of the field.
  if(size!==SIDE)throw Error('Vandfeltet har en fast størrelse.');
  this.kernels=kernelsFor(cell);
  this.own=new Field(size);this.others=new Field(size);this.past=new Field(size);
  const n=size*size;
  // Water depth bin per cell, 255 for land, 254 until asked for.
  this.bin=new Uint8Array(n).fill(254);this.loss=new Float32Array(n);
  this.walls=new Uint8Array(n);
  this.streamSize=Math.round(size*cell/CURRENT_CELL);
  // Her own jets and the others' are kept apart: a boat is not moved by her own
  // race, which her engine and rudder already reckon with.
  const cells=this.streamSize**2;
  this.streams=[0,1].map(()=>({u:new Float32Array(cells),v:new Float32Array(cells),live:false}));
  // The sailor's own boat, and the other hulls that press this water.
  this.main=null;this.peers=[];this.readers=new WeakMap();
  // The surf waves the others pull now (wakes.js): too tall for the field.
  this.surfs=[];
  // The waves of ships far off, which no grid holds (ferry-lines.js wakes).
  this.ships=null;
  // Extra patches of pressure, such as a towed tube: {x,y,heading,length,beam,draught,u}.
  this.pads=null;
  this.reset();
 }
 // Who reads what: the physics of one boat asks through this.
 reader(state){
  const own=state===this.main;
  let made=this.readers.get(state);
  if(made?.own===own)return made.read;
  const read=(x,y)=>this.feel(x,y,own);read.water=this;
  // Most points of a hull only ask how high the water stands.
  read.height=(x,y)=>this.riseAt(x,y,own);
  this.readers.set(state,{own,read});return read;
 }
 reset(){
  this.own.clear();this.others.clear();this.past.clear();this.bin.fill(254);this.clearStreams();
  for(const f of [this.own,this.others,this.past])f.motor=f.tracked=false;
  this.i0=null;this.j0=null;this.off={x:0,y:0};this.wave=null;this.planed=0;this.was=undefined;this.brake=0;this.jolt=0;this.lag={x:0,y:0};this.time=null;this.steps=0;this.memory=0;this.selfShare=0;this.seen=null;
  this.surfs=[];this.padded=false;this.lead={x:0,y:0};this.flows=new WeakMap();this.squat=null;this.piled=[];
 }
 // How far the water has dropped along the ferry's sides, forward and aft: she
 // lies that much lower, so the sea stays at her waterline and her bottom
 // paint stays under.
 settleInto(state){
  const hull=BoatWater.hull(state);
  if(!hull?.ferry||this.i0===null){this.squat=null;return;}
  const c=Math.cos(state.theta),s=Math.sin(state.theta),half=hull.length*.5,out=hull.beam*.6;
  const drop=(from,to)=>{
   let sum=0,n=0;
   for(let f=from;f<=to+1e-9;f+=(to-from)/3)for(const r of [-out,out]){
    const x=state.x+f*half*c+r*s,y=state.y+f*half*s-r*c;
    sum+=this.sample(this.own.eta,x,y)+this.sample(this.own.press,x,y)+this.sample(this.own.lift,x,y);n++;
   }
   return clamp(sum/n,-SQUAT,0);
  };
  const was=this.squat,rate=was?1-Math.exp(-STEP/SQUAT_SECONDS):1,way=smooth(.5,2.5,Math.hypot((state.vx||0)-(state.waterX||0),(state.vy||0)-(state.waterY||0))),fore=way*drop(.1,.85),aft=way*drop(-.85,-.1);
  this.squat={x:state.x,y:state.y,c,s,half,fore:(was?.fore??0)+(fore-(was?.fore??0))*rate,aft:(was?.aft??0)+(aft-(was?.aft??0))*rate};
 }
 // The grid follows the sailor's boat: the ferry has longer waves.
 // Faaborg III is 40 m long and sails at 8 to 10 knots, where her waves are
 // 11 to 17 m: cells of 1.25 m hold them with eight cells or more, reach 160 m
 // round her and cost a third of the small cells.
 suit(state){
  const own=[0,FERRY_CELL,BIG_SHIP_CELL][root.SailingBoatCards.sizeClass(root.SailPhysics.configFor(state))],cell=Math.max(own,this.baseCell);
  if(cell===this.cell)return false;
  this.cell=cell;this.kernels=kernelsFor(cell);this.streamSize=Math.round(this.size*cell/CURRENT_CELL);
  const cells=this.streamSize**2;
  this.streams=[0,1].map(()=>({u:new Float32Array(cells),v:new Float32Array(cells),live:false}));
  return true;
 }
 clearStreams(){for(const c of this.streams){c.u.fill(0);c.v.fill(0);c.live=false;}}
 centre(x,y){
  const n=this.size,i=Math.round(x/this.cell)-n/2,j=Math.round(y/this.cell)-n/2;
  if(this.i0===null){this.i0=i;this.j0=j;return;}
  // Steps of 6 m, whole cells of the current grid, so that it moves with the waves.
  const per=Math.round(6/this.cell),cx=Math.trunc((i-this.i0)/per)*per,cy=Math.trunc((j-this.j0)/per)*per;
  if(!cx&&!cy)return;
  if(Math.abs(cx)>=n||Math.abs(cy)>=n){this.own.clear();this.others.clear();this.past.clear();this.bin.fill(254);this.clearStreams();}
  else{
   this.own.shift(cx,cy);this.others.shift(cx,cy);this.past.shift(cx,cy);
   slide(this.bin,n,cx,cy,254);slide(this.loss,n,cx,cy);
   const sx=Math.round(cx*this.cell/CURRENT_CELL),sy=Math.round(cy*this.cell/CURRENT_CELL);
   for(const c of this.streams){slide(c.u,this.streamSize,sx,sy);slide(c.v,this.streamSize,sx,sy);}
  }
  this.i0+=cx;this.j0+=cy;
 }
 look(k,i,j){
  const h=this.depthAt?this.depthAt((this.i0+i)*this.cell,(this.j0+j)*this.cell):60;
  let bin=255;
  if(h>.05){bin=0;while(bin<DEPTHS.length-1&&h>Math.sqrt(DEPTHS[bin]*DEPTHS[bin+1]))bin++;}
  // Waves spend themselves on a shelving shore. A quay stands in deep water and
  // is met at full height, and throws them back.
  this.loss[k]=2.5*smooth(1.3,.1,h);
  if(TUNE.wall&&h>.05&&this.depthAt){const x=(this.i0+i)*this.cell,y=(this.j0+j)*this.cell;
   if([1.5,3,4.5].some(r=>[[r,0],[-r,0],[0,r],[0,-r]].some(([a,b])=>this.depthAt(x+a,y+b)<=.05)))this.loss[k]=Math.max(this.loss[k],TUNE.wall);}
  return this.bin[k]=bin;
 }

 // Press one hull into a field: `volume` cubic metres of displaced water with
 // the shape of a hull seen from above, its weight shifted by `trim` (the
 // centre of buoyancy as a share of the length, forward positive).
 stamp(field,{x,y,theta,length,beam,volume,trim=0,offsets,transom=false,gain=1,ferry=false}){
  if(!(volume>0))return;
  const n=this.size,c=Math.cos(theta),s=Math.sin(theta),dx=this.cell;
  const hulls=offsets?.length>1?offsets:[0],wide=beam/(hulls.length>1?3:1);
  // Nothing narrower than the grid can hold.
  const halfL=Math.max(length/2,dx*1.5),halfB=Math.max(wide/2,dx);
  const along=Math.max(6,Math.ceil(2*halfL/(dx*.7))),across=Math.max(3,Math.ceil(2*halfB/(dx*.7)));
  const points=[];let sum=0;
  const lean=clamp(trim*5,-.8,.8);
  for(const off of hulls)for(let a=0;a<along;a++){
   // A transom stern carries its breadth and depth right to the end and lets go
   // there, which raises a deeper hollow and a bigger wave after it.
   const f=(a+.5)/along*2-1,round=f>0?1:transom?0:.45,half=halfB*Math.sqrt(Math.max(0,1-f*f*round));
   for(let b=0;b<across;b++){
    const g=(b+.5)/across*2-1,weight=(1-f*f*(f>0?1:transom?.15:.6))*(1-g*g*.8)*(1+lean*f)*half;
    if(weight<=0)continue;
    const px=f*halfL,py=off+g*half;
    // Ahead is (cos, sin) and starboard (sin, -cos).
    points.push(x+px*c+py*s,y+px*s-py*c,weight);sum+=weight;
   }
  }
  const per=SHARE*gain*volume/(sum*dx*dx),sheet=this.sheet??=new Float32Array(n*n);
  let x0=n,y0=n,x1=-1,y1=-1;
  for(let p=0;p<points.length;p+=3){
   const u=points[p]/dx-this.i0,v=points[p+1]/dx-this.j0,i=Math.floor(u),j=Math.floor(v);
   if(i<1||j<1||i>n-3||j>n-3)continue;
   const a=u-i,b=v-j,d=points[p+2]*per,k=j*n+i;
   sheet[k]+=d*(1-a)*(1-b);sheet[k+1]+=d*a*(1-b);
   sheet[k+n]+=d*(1-a)*b;sheet[k+n+1]+=d*a*b;
   x0=Math.min(x0,i);y0=Math.min(y0,j);x1=Math.max(x1,i+1);y1=Math.max(y1,j+1);
  }
  if(x1<0)return;
  // What a deep hull does under water reaches the surface spread out and weak in
  // its short lengths (Michell: e^-kz). So a draught of T spreads the pressure
  // over about .6 T, which leaves a skiff sharp and softens a deep ship. The
  // ferry's full, round body spreads it further, and below her hull speed she
  // presses less, for her waves then are low and round.
  const spread=.6*volume/(.6*length*wide*hulls.length)+(ferry?FERRY_ROUND:0),exact=Math.min(12,2*(spread/dx)**2);
  // On the ferry's coarse cells a whole pass more or less would outweigh what
  // a load adds, so hers go in shares.
  const passes=ferry?Math.ceil(exact):Math.round(exact);
  const margin=Math.ceil(2.5*spread/dx)+1;
  x0=Math.max(1,x0-margin);y0=Math.max(1,y0-margin);x1=Math.min(n-2,x1+margin);y1=Math.min(n-2,y1+margin);
  const row=this.blurRow??=new Float32Array(n);
  for(let pass=0;pass<passes;pass++){
   const side=ferry?.25*Math.min(1,exact-pass):.25,mid=1-2*side;
   for(let j=y0;j<=y1;j++){let before=0;for(let i=x0,k=j*n+i;i<=x1;i++,k++){const here=sheet[k];sheet[k]=side*before+mid*here+side*(i<x1?sheet[k+1]:0);before=here;}}
   row.fill(0,x0,x1+1);
   for(let j=y0;j<=y1;j++)for(let i=x0,k=j*n+i;i<=x1;i++,k++){const here=sheet[k];sheet[k]=side*row[i]+mid*here+side*(j<y1?sheet[k+n]:0);row[i]=here;}
  }
  for(let j=y0;j<=y1;j++)for(let i=x0,k=j*n+i;i<=x1;i++,k++){field.press[k]+=sheet[k];sheet[k]=0;}
  field.pressed=grow(field.pressed,x0,y0,x1,y1);
 }

 // One step of one field.
 run(f,dt){
  const n=this.size,{offsets,starts,of}=this.kernels,{eta,old,next,press,total,u,v}=f,bin=this.bin,loss=this.loss;
  let box=f.live;
  if(f.pressed)box=grow(box,...f.pressed);
  if(!box){f.max=0;return;}
  // A wave runs at most a cell or two in one step.
  const x0=Math.max(R,box[0]-2),y0=Math.max(R,box[1]-2),x1=Math.min(n-1-R,box[2]+2),y1=Math.min(n-1-R,box[3]+2);
  const lx0=x0-R,ly0=y0-R,lx1=x1+R,ly1=y1+R;
  let walls=false;
  for(let j=ly0;j<=ly1;j++)for(let i=lx0,k=j*n+lx0;i<=lx1;i++,k++){
   let b=bin[k];if(b===254)b=this.look(k,i,j);
   if(b===255)walls=true;
   total[k]=b===255?0:eta[k]+press[k];
  }
  const decay=walls&&this.cell>=FERRY_CELL?HARBOUR_DECAY:DECAY;
  // A wall sends the water back: just inside it stands the mirror of what is
  // just outside.
  if(walls){
   const done=this.walls;done.fill(0);
   for(let pass=1;pass<=3;pass++){
    for(let j=Math.max(1,ly0);j<=Math.min(n-2,ly1);j++)for(let i=Math.max(1,lx0),k=j*n+i;i<=Math.min(n-2,lx1);i++,k++){
     if(bin[k]!==255||done[k])continue;
     let sum=0,count=0;
     for(let a=0;a<4;a++){const m=a===0?k-1:a===1?k+1:a===2?k-n:k+n;if(bin[m]!==255||done[m]&&done[m]<pass){sum+=total[m];count++;}}
     if(count){total[k]=sum/count;done[k]=pass;}
    }
   }
  }
  const far=this.longWaves(total,x0,y0,x1,y1);
  const gdt=G*dt*dt;
  let max=0,ax0=n,ay0=n,ax1=-1,ay1=-1;
  for(let j=y0;j<=y1;j++)for(let i=x0,k=j*n+x0;i<=x1;i++,k++){
   const b=bin[k];
   if(b===255){next[k]=0;continue;}
   // Against a wall the nearest water gives the depth.
   // The long waves' share, read between the four blocks round the cell.
   const at=(j+.5)/BLOCK-.5+R,q=at-(at|0),over=(i+.5)/BLOCK-.5+R,p=over-(over|0),m=(at|0)*ACROSS+(over|0);
   const pull=convolve(total,of(b)[0],k)+(far[m]*(1-p)+far[m+1]*p)*(1-q)+(far[m+ACROSS]*(1-p)+far[m+ACROSS+1]*p)*q;
   const edge=Math.min(i,j,n-1-i,n-1-j),rim=edge<RIM+R?((RIM+R-edge)/RIM)**2*5:0;
   const damp=(decay+loss[k]+rim)*dt*.5;
   let h=(2*eta[k]-(1-damp)*old[k]-gdt*pull)/(1+damp);
   // No wave here is higher than a breaking one. The wave is what stands above
   // or below the hollow of a hull, which itself may be deeper.
   const wave=h+press[k];
   h=wave>.9?.9-press[k]:wave<-.9?-.9-press[k]:h>-1e-5&&h<1e-5?0:h;
   // (The smallest numbers are dropped: the machine reckons very slowly with them.)
   next[k]=h;
   const size=Math.abs(h+press[k])>Math.abs(press[k])?Math.abs(h+press[k]):Math.abs(press[k]);
   if(size>.0015){if(size>max)max=size;if(i<ax0)ax0=i;if(i>ax1)ax1=i;if(j<ay0)ay0=j;if(j>ay1)ay1=j;}
  }
  // The water's own motion follows the slope of its surface and of what presses.
  const push=G*dt/(2*this.cell),slow=Math.exp(-dt*.25);
  for(let j=y0;j<=y1;j++)for(let i=x0,k=j*n+x0;i<=x1;i++,k++){
   if(bin[k]===255){u[k]=v[k]=0;continue;}
   u[k]=(u[k]-push*(total[k+1]-total[k-1]))*slow;
   v[k]=(v[k]-push*(total[k+n]-total[k-n]))*slow;
   if(u[k]<1e-5&&u[k]>-1e-5)u[k]=0;
   if(v[k]<1e-5&&v[k]>-1e-5)v[k]=0;
  }
  for(let j=y0;j<=y1;j++){const a=j*n+x0,b=j*n+x1+1;old.set(eta.subarray(a,b),a);eta.set(next.subarray(a,b),a);}
  f.max=max;
  f.live=ax1<0?null:[ax0,ay0,ax1,ay1];
  // Water just handed over comes in small shares: it must stay reckoned while it
  // gathers, or a small boat's waves would be dropped share by share.
  if(f.fed){f.live=grow(f.live,...f.fed);f.fed=null;}
  if(!f.live){eta.fill(0);old.fill(0);u.fill(0);v.fill(0);}
  if(f.lifted)f.live=grow(f.live,...f.lifted);
 }

 // The long waves' pull, reckoned on blocks of cells round the box in use.
 longWaves(total,x0,y0,x1,y1){
  const n=this.size,side=n/BLOCK,{of}=this.kernels,mean=this.mean??=new Float32Array(ACROSS*ACROSS),out=this.far??=new Float32Array(ACROSS*ACROSS);
  const depth=this.blockBin??=new Uint8Array(ACROSS*ACROSS);
  mean.fill(0);depth.fill(255);
  const shut=[];
  const cx0=Math.max(0,(x0-R)/BLOCK|0),cy0=Math.max(0,(y0-R)/BLOCK|0),cx1=Math.min(side-1,(x1+R)/BLOCK|0),cy1=Math.min(side-1,(y1+R)/BLOCK|0);
  for(let j=cy0;j<=cy1;j++)for(let i=cx0;i<=cx1;i++){
   let sum=0,count=0,bin=255;
   for(let b=0;b<BLOCK;b++)for(let a=0,k=(j*BLOCK+b)*n+i*BLOCK;a<BLOCK;a++,k++)if(this.bin[k]!==255){
    // Cells that nothing has asked about yet lie outside the box, and are still.
    sum+=this.bin[k]===254?0:total[k];count++;if(this.bin[k]!==254)bin=this.bin[k];
   }
   const m=(j+R)*ACROSS+i+R;
   if(count){mean[m]=sum/count;depth[m]=bin===255?DEPTHS.length-1:bin;}
   else shut.push(m);
  }
  // A block that is all land stands as the sea beside it, so that a long wave
  // meets a wall as a short one does.
  for(let pass=0;pass<2&&shut.length;pass++){
   const filled=[];
   for(const m of shut){
    let sum=0,count=0;
    for(const o of [m-1,m+1,m-ACROSS,m+ACROSS])if(depth[o]!==255){sum+=mean[o];count++;}
    if(count)filled.push(m,sum/count);
   }
   for(let a=0;a<filled.length;a+=2){mean[filled[a]]=filled[a+1];depth[filled[a]]=DEPTHS.length;}
  }
  const bx0=Math.max(1,(x0/BLOCK|0)-1+R),by0=Math.max(1,(y0/BLOCK|0)-1+R),bx1=Math.min(ACROSS-2,(x1/BLOCK|0)+1+R),by1=Math.min(ACROSS-2,(y1/BLOCK|0)+1+R);
  out.fill(0);
  for(let j=by0;j<=by1;j++)for(let i=bx0,m=j*ACROSS+i;i<=bx1;i++,m++){
   // Land, or land that only stands in for the sea beside it.
   if(depth[m]>=DEPTHS.length)continue;
   const w=of(depth[m])[1];let pull=w[0]*mean[m];
   for(let a=1;a<FAR.length;a++){
    const o=FAR[a];let sum=0;
    for(let c=0;c<o.length;c++){const at=m+o[c];if(at>=0&&at<mean.length)sum+=mean[at];}
    pull+=w[a]*sum;
   }
   out[m]=pull;
  }
  return out;
 }

 // What the screws and jets of a boat drive into the water stays there.
 drive(state,into){
  const wash=root.SailingPropWash,P=root.SailPhysics;if(!wash||!P)return;
  const m=P.configFor(state),list=wash.streams(state,m),n=this.streamSize,d=CURRENT_CELL;
  for(const e of list){
   const reach=Math.min(26,6+e.D*24);
   for(let far=1;far<=reach;far+=d*.8){
    const a=P.axes(state.theta),at=P.bodyPoint(state,{x:e.x,y:e.y,z:e.z}),l=Math.hypot(e.x1,e.z1)||1;
    const ux=(e.x1*a.fx+e.z1*a.rx)/l,uy=(e.x1*a.fy+e.z1*a.ry)/l,x=at.x+ux*far,y=at.y+uy*far;
    const flow=wash.flowFrom(state,m,e,x,y);if(!flow)continue;
    const i=Math.round(x/d-this.i0*this.cell/d),j=Math.round(y/d-this.j0*this.cell/d);
    if(i<1||j<1||i>n-2||j>n-2)continue;
    // The share of a cell the jet fills.
    const k=j*n+i,width=e.D*.36+.2*far,fill=clamp(2*width/d,0,1),take=fill*STEP*2;
    into.u[k]+=(flow.x-into.u[k])*take;into.v[k]+=(flow.y-into.v[k])*take;
    into.live=true;
   }
  }
 }
 // The driven water runs on with itself, spreads, turns at walls and dies.
 runStream(c,dt){
  if(!c.live)return;
  const n=this.streamSize,d=CURRENT_CELL,fade=Math.exp(-dt/(c.ferry?FERRY_CURRENT_SECONDS:CURRENT_SECONDS)),{u,v}=c;
  const a=u.slice(),b=v.slice();let most=0;
  // The ferry's broad race mixes less into the water beside it in a step.
  const keep=c.ferry?.97:.9,share=(1-keep)/4;
  for(let j=1;j<n-1;j++)for(let i=1,k=j*n+1;i<n-1;i++,k++){
   const x=clamp(i-a[k]*dt/d,0,n-1.001),y=clamp(j-b[k]*dt/d,0,n-1.001),i0=x|0,j0=y|0,p=x-i0,q=y-j0,m=j0*n+i0;
   let su=(a[m]*(1-p)+a[m+1]*p)*(1-q)+(a[m+n]*(1-p)+a[m+n+1]*p)*q;
   let sv=(b[m]*(1-p)+b[m+1]*p)*(1-q)+(b[m+n]*(1-p)+b[m+n+1]*p)*q;
   su=(su*keep+(a[k-1]+a[k+1]+a[k-n]+a[k+n])*share)*fade;sv=(sv*keep+(b[k-1]+b[k+1]+b[k-n]+b[k+n])*share)*fade;
   u[k]=Math.abs(su)>.002?su:0;v[k]=Math.abs(sv)>.002?sv:0;
   most=Math.max(most,Math.abs(u[k]),Math.abs(v[k]));
  }
  if(c.ferry&&most>0)this.enclose(c);
  c.live=most>0;
 }
 /* Water cannot run into a quay or pile up without end: what would is pushed
  * aside, so a race that meets a wall spreads along it and curls back. A few
  * rounds of the usual pressure correction, with land as walls. */
 enclose(c){
  const n=this.streamSize,d=CURRENT_CELL,{u,v}=c,x0=this.i0*this.cell,y0=this.j0*this.cell;
  const key=this.i0+':'+this.j0;
  if(c.shut?.length!==n*n||c.shutAt!==key){
   c.shutAt=key;const shut=c.shut?.length===n*n?c.shut:(c.shut=new Uint8Array(n*n));
   this.quays??=new Map();
   const land=(i,j)=>{
    const x=Math.round(x0/d+i)*d,y=Math.round(y0/d+j)*d,at=x+':'+y;let is=this.quays.get(at);
    if(is===undefined){if(this.quays.size>20000)this.quays.clear();this.quays.set(at,is=this.depthAt&&this.depthAt(x,y)<=.05?1:0);}
    return is;
   };
   for(let j=0;j<n;j++)for(let i=0;i<n;i++)shut[j*n+i]=land(i,j);
  }
  const shut=c.shut,div=c.div?.length===n*n?c.div:(c.div=new Float32Array(n*n)),p=c.p?.length===n*n?c.p:(c.p=new Float32Array(n*n));
  for(let k=0;k<n*n;k++)if(shut[k])u[k]=v[k]=0;
  p.fill(0);
  for(let j=1;j<n-1;j++)for(let i=1,k=j*n+1;i<n-1;i++,k++)div[k]=shut[k]?0:(u[k+1]-u[k-1]+v[k+n]-v[k-n])*.5;
  for(let pass=0;pass<12;pass++)for(let j=1;j<n-1;j++)for(let i=1,k=j*n+1;i<n-1;i++,k++){
   if(shut[k])continue;
   // A wall next door stands as the cell itself. (No function per cell here:
   // this runs twelve times over every cell, twenty times a second.)
   const c=p[k];
   p[k]=((shut[k-1]?c:p[k-1])+(shut[k+1]?c:p[k+1])+(shut[k-n]?c:p[k-n])+(shut[k+n]?c:p[k+n])-div[k])*.25;
  }
  for(let j=1;j<n-1;j++)for(let i=1,k=j*n+1;i<n-1;i++,k++){
   if(shut[k])continue;
   const c=p[k];
   u[k]-=((shut[k+1]?c:p[k+1])-(shut[k-1]?c:p[k-1]))*.5;v[k]-=((shut[k+n]?c:p[k+n])-(shut[k-n]?c:p[k-n]))*.5;
   if(shut[k-1]&&u[k]<0||shut[k+1]&&u[k]>0)u[k]=0;
   if(shut[k-n]&&v[k]<0||shut[k+n]&&v[k]>0)v[k]=0;
  }
 }
 currentAt(x,y,own){
  felt[4]=felt[5]=0;
  return this.drift(x,y,own,felt)?{x:felt[4],y:felt[5]}:null;
 }
 // What the screws and jets have left moving here, added to out[4] and out[5].
 // Gives false, and adds nothing, where no water is driven.
 drift(x,y,own,out){
  const [mine,theirs]=this.streams;
  if(!theirs.live&&(own||!mine.live))return false;
  const n=this.streamSize,d=CURRENT_CELL,u=x/d-this.i0*this.cell/d,v=y/d-this.j0*this.cell/d,i=Math.floor(u),j=Math.floor(v);
  if(!(i>=0&&j>=0&&i<n-1&&j<n-1))return false;
  const p=u-i,q=v-j,k=j*n+i;
  let cx=between(theirs.u,k,n,p,q),cy=between(theirs.v,k,n,p,q);
  if(!own){cx+=between(mine.u,k,n,p,q);cy+=between(mine.v,k,n,p,q);}
  out[4]+=cx;out[5]+=cy;
  return true;
 }

 // What a hull presses into the sea, from the boat's state.
 static hull(state){
  const P=root.SailPhysics,m=P.configFor(state);
  if(state.airborne)return null;
  const weight=m.mass/m.waterDensity,volume=state.hydro?.submergedVolume??weight;
  const lift=clamp((state.forces?.planingLift||0)/(m.mass*G),0,.9);
  const centre=state.hydro?.hullCenterOfBuoyancy?.x??0;
  const way=Math.hypot((state.vx||0)-(state.waterX||0),(state.vy||0)-(state.waterY||0));
  const gain=m.kind==='motor'?1+(wakeGain(way/Math.sqrt(G*Math.cbrt(weight)))-1)*(1-smooth(4,15,weight)):1;
 const froude=way/Math.sqrt(G*Math.cbrt(weight));
  const small=m.kind==='motor'&&weight<15?TUNE.wake*(1+(TUNE.slow-1)*smooth(.2,.5,froude)*(1-smooth(.9,1.3,froude))):1;
  const ferry=shipScrew(m);
  return {ferry,vx:(state.vx||0)-(state.waterX||0),vy:(state.vy||0)-(state.waterY||0),gain:ferry?FERRY_SHARE*(.5+.5*smooth(.18,.38,way/Math.sqrt(G*(m.referenceWaterline??m.length*.91)))):gain*small,tracked:m.kind!=='motor',x:state.x,y:state.y,theta:state.theta,length:m.referenceWaterline??m.length*.91,beam:m.hullBeam??m.beam,offsets:m.hullOffsets,transom:!!m.vee&&!m.sailboard,
   // What planing lift carries is not displaced, but the hull still presses the
   // water down with it: most of that weight stays on the surface, further aft.
   volume:clamp(volume+lift*weight*.7,0,weight*1.7),trim:clamp(centre/m.length-.12*lift,-.2,.2)};
 }

 /* Bring the water up to the time of `own`, pressed by her and by `others`. */
 advance(own,others=[]){
  const time=own.time;
  root.SailingWater.current=this;
  const changed=this.suit(own);
  if(changed||this.time===null||time<this.time-.5||time>this.time+2||Math.hypot(own.x-this.at.x,own.y-this.at.y)>30){
   this.reset();this.time=time;this.centre(own.x,own.y);this.at={x:own.x,y:own.y};
   this.settle(own,others);return;
  }
  this.at.x=own.x;this.at.y=own.y;
  this.surfs=[];
  for(const s of others){const wave=s!==own&&root.SailingWakes?.surfOf(s);if(wave&&Math.hypot(s.x-own.x,s.y-own.y)<60)this.surfs.push(wave);}
  // The speed her own waves were made at, forgotten over some ten seconds.
  const speed=Math.hypot(own.vx-(own.waterX||0),own.vy-(own.waterY||0)),dt=Math.max(0,time-(this.seen??time));
  this.seen=time;
  this.memory=Math.max(speed,this.memory*Math.exp(-dt/12));
  // While she keeps her speed, the waves round her are the ones that the hull
  // drag and planing model already charge her for. Only as she falls behind
  // that speed do they come to her as waves of their own.
  this.selfShare=this.memory>.5?smooth(.12,.6,1-speed/this.memory)*smooth(.5,1.5,this.memory):0;
  if(TUNE.sooner&&this.memory>.5&&this.memory<3.5)this.selfShare=Math.max(this.selfShare,TUNE.sooner*smooth(.02,.15,1-speed/this.memory));
  // A boat that turns loses way too, but runs out of her own wake, not ahead of it.
  this.selfShare*=1-smooth(.08,.25,Math.abs(own.omega||0));
  this.follow(own,speed,dt);
  // A motor boat that eases down stays among her own waves, which settle with
  // her: the hull's drag and planing model charge her for those. The harder she
  // brakes, the more of them she runs ahead of, and takes on the transom.
  if(root.SailPhysics.configFor(own).kind==='motor')this.selfShare*=EASED+(1-EASED)*this.hardness(this.jolt);
  let count=0;
  while(this.time+STEP<=time+1e-9&&count++<10){
   this.time+=STEP;this.steps++;
   // The ferry's field reaches further astern of her than ahead; in a turn it
   // leans to the middle of the circle instead.
   const way=shipScrewOf(own)?Math.min(FERRY_LEAD,4*Math.hypot(own.vx,own.vy))*(1-smooth(.08,.25,Math.abs(own.omega||0))):0,speed=Math.hypot(own.vx,own.vy)||1,turn=1-Math.exp(-STEP/3);
   this.lead.x+=(way*own.vx/speed-this.lead.x)*turn;this.lead.y+=(way*own.vy/speed-this.lead.y)*turn;
   this.lean(own);
   this.centre(own.x-this.lead.x+this.off.x,own.y-this.lead.y+this.off.y);
   this.press(own,others,this.time-time);
   this.run(this.own,STEP);this.run(this.others,STEP);this.run(this.past,STEP);
   this.settleInto(own);
   this.leave(own);if(this.selfShare>0)this.breakUnder(own);
   const [mine,theirs]=this.streams;
   mine.ferry=shipScrewOf(own);theirs.ferry=others.some(s=>s&&s!==own&&shipScrewOf(s));
   this.drive(own,mine);for(const s of others)if(s&&s!==own&&Math.abs(s.x-own.x)<60&&Math.abs(s.y-own.y)<60)this.drive(s,theirs);
   this.runStream(mine,STEP);this.runStream(theirs,STEP);
  }
  if(count>=10)this.time=time;
  // The field stands at its last step, up to a twentieth of a second ago, while
  // she has run on: at fifty knots more than a metre. Her waves are drawn
  // carried on with her, or the hollow behind her transom would jump back and
  // forth and at times stand under her as a heap.
  const late=Math.max(0,time-this.time);this.lag={x:(own.vx||0)*late,y:(own.vy||0)*late};
 }
 // The water that followed her keeps her speed as she drops off the plane, and
 // so comes up from astern, lifts the transom and runs forward under her.
 follow(own,speed,dt){
  const slowing=dt>0?((this.was??speed)-speed)/dt:0;this.was=speed;
  // How hard she brakes now, and the hardest of this stop.
  if(dt>0)this.brake+=(slowing-this.brake)*(1-Math.exp(-dt/.6));
  const share=this.brake/Math.max(3,this.memory);
  this.jolt=Math.max(share,this.jolt*Math.exp(-dt/12));
  const w=this.wave;
  if(w){
   w.age+=dt;
   // The wave behind her is as high as the speed she drops faster than it.
   if(w.age<1){w.hard=Math.max(w.hard,share);w.height=w.full*this.hardness(w.hard);}
   if(w.age>FOLLOW_SECONDS)this.wave=null;
  }
  const m=root.SailPhysics.configFor(own);
  if(!TUNE.catch||m.kind!=='motor')return;
  const lift=(own.forces?.planingLift||0)/(m.mass*G);
  this.planed=Math.max(lift,this.planed-dt*.5);
  if(this.wave||this.planed<.3||slowing<1.5||speed<4||Math.abs(own.omega||0)>.1)return;
  const ux=(own.vx-(own.waterX||0))/speed,uy=(own.vy-(own.waterY||0))/speed,back=m.length/2+FOLLOW_GAP;
  this.wave={x:own.x-ux*back,y:own.y-uy*back,ux,uy,speed:this.memory,wide:1.5*(m.hullBeam??m.beam),
   full:TUNE.catch*FOLLOW_HEIGHT*smooth(4,9,this.memory),hard:Math.max(this.jolt,slowing/Math.max(3,this.memory)),height:0,age:0};
  this.wave.height=this.wave.full*this.hardness(this.wave.hard);
  this.planed=0;
 }
 // 0 as she is eased down, 1 as the throttle is shut: by the share of her
 // speed that she loses a second.
 hardness(a){return smooth(.15,.23,a);}
 followAt(x,y){
  const w=this.wave;
  if(!w)return 0;
  // It loses speed over some seconds.
  const run=4*w.speed*(1-Math.exp(-w.age/4)),dx=x-w.x,dy=y-w.y;
  const along=(dx*w.ux+dy*w.uy-run)/FOLLOW_LONG,across=(dy*w.ux-dx*w.uy)/w.wide;
  if(Math.abs(along)>3||Math.abs(across)>3)return 0;
  return w.height*smooth(0,.5,w.age)*(1-smooth(.6*FOLLOW_SECONDS,FOLLOW_SECONDS,w.age))*Math.exp(-along*along-across*across);
 }
 lean({vx=0,vy=0,omega=0}){
  const speed=Math.hypot(vx,vy),turn=Math.abs(omega);
  const reach=speed>.5?Math.min(TURN_REACH,speed/Math.max(turn,.01))*smooth(.08,.25,turn)*Math.sign(omega)/speed:0;
  const k=1-Math.exp(-STEP/2);
  this.off.x+=(-vy*reach-this.off.x)*k;this.off.y+=(vx*reach-this.off.y)*k;
 }
 // The cells round her within `far` metres that a field has waves in.
 near(box,x,y,far){
  if(!box)return null;
  const d=this.cell,a=[Math.max(box[0],Math.floor((x-far)/d)-this.i0),Math.max(box[1],Math.floor((y-far)/d)-this.j0),
   Math.min(box[2],Math.ceil((x+far)/d)-this.i0),Math.min(box[3],Math.ceil((y+far)/d)-this.j0)];
  return a[0]<=a[2]&&a[1]<=a[3]?a:null;
 }
 // Her own waves that have run clear of her pass over, a little each step, to
 // the field of the waves that have left her. The water is linear, so the sum of
 // the two is the same sea.
 leave(own){
  const from=this.own,to=this.past,box=from.live,hull=BoatWater.hull(own);
  if(!box||!hull)return;
  const R=BEHIND*hull.length,inner=(.8*R)**2,n=this.size,d=this.cell,share=1-Math.exp(-STEP/HANDOVER);
  let x0=n,y0=n,x1=-1,y1=-1;
  // Only what she leaves in a turn, and so comes round to: a straight wake
  // keeps the height the field gives it.
  const raise=1+(TUNE.past-1)*smooth(.08,.25,Math.abs(own.omega||0));
  for(let j=box[1];j<=box[3];j++){
   const dy=(this.j0+j)*d-own.y;
   for(let i=box[0],k=j*n+i;i<=box[2];i++,k++){
    const dx=(this.i0+i)*d-own.x,r=dx*dx+dy*dy;
    if(r<=inner||!(from.eta[k]||from.old[k]))continue;
    const part=share*smooth(.8*R,1.2*R,Math.sqrt(r)),a=from.eta[k]*part,b=from.old[k]*part;
    from.eta[k]-=a;from.old[k]-=b;to.eta[k]+=a*raise;to.old[k]+=b*raise;
    if(i<x0)x0=i;if(i>x1)x1=i;if(j<y0)y0=j;if(j>y1)y1=j;
   }
  }
  if(x1>=0){
   to.live=grow(to.live,x0,y0,x1,y1);to.fed=[x0,y0,x1,y1];
   // A motor boat's waves stay drawn after they have left her.
   if(from.motor)to.motor=true;
   to.tracked=!to.motor;
  }
 }
 // Waves that overtake her as she slows stand no higher under her than a wave
 // can before it breaks.
 breakUnder(own){
  const hull=BoatWater.hull(own);
  if(!hull)return;
  const R=2*BEHIND*hull.length,n=this.size,d=this.cell,rate=1-Math.exp(-STEP*this.selfShare/BREAK_SECONDS);
  for(const f of [this.own,this.past]){
   const box=this.near(f.live,own.x,own.y,R);
   if(!box)continue;
   for(let j=box[1];j<=box[3];j++){
    const dy=(this.j0+j)*d-own.y;
    for(let i=box[0],k=j*n+i;i<=box[2];i++,k++){
     const h=f.eta[k]+f.press[k];
     if(h<.5*BREAK&&h>-.5*BREAK)continue;
     const r=Math.hypot((this.i0+i)*d-own.x,dy);
     if(r>=R)continue;
     const cut=(BREAK*Math.tanh(h/BREAK)-h)*rate*(1-smooth(.5*R,R,r));
     f.eta[k]+=cut;f.old[k]+=cut;
    }
   }
  }
 }
 press(own,others,behind){
  for(const f of [this.own,this.others]){
   if(f.pressed){const n=this.size,[x0,y0,x1,y1]=f.pressed;for(let j=y0;j<=y1;j++)f.press.fill(0,j*n+x0,j*n+x1+1);}
   f.pressed=null;
   if(f.lifted){const n=this.size,[x0,y0,x1,y1]=f.lifted;for(let j=y0;j<=y1;j++)f.lift.fill(0,j*n+x0,j*n+x1+1);}
   f.lifted=null;
  }
  const one=(field,s)=>{
   const hull=BoatWater.hull(s);
   if(!hull)return;
   // Sail and paddle craft have their wake drawn from their track; the drawing
   // leaves a field out when it holds only their waves.
   if(!hull.tracked)field.motor=true;
   field.tracked=!field.motor;
   hull.x+=s.vx*behind;hull.y+=s.vy*behind;
   this.stamp(field,hull);
   if(hull.ferry)this.bulge(field,s,hull);
   if(hull.ferry&&field===this.own)this.pile(field,s);
  };
  one(this.own,own);
  const reach=this.size*this.cell/2;
  for(const s of others)if(s&&s!==own&&Math.abs(s.x-own.x)<reach&&Math.abs(s.y-own.y)<reach)one(this.others,s);
  if(this.pads?.length||this.padded)this.pressPads(behind);
 }
 // The extra patches press the sea as a hull does. They lie in the field of the
 // waves that have left her: what trails her on a line is no part of her own
 // hollow, and that field already reaches astern.
 pressPads(behind){
  const f=this.past,n=this.size;
  if(f.pressed){const [x0,y0,x1,y1]=f.pressed;for(let j=y0;j<=y1;j++)f.press.fill(0,j*n+x0,j*n+x1+1);f.pressed=null;}
  for(const p of this.pads||[]){
   const volume=PAD_BLOCK*p.length*p.beam*p.draught,run=p.u*behind;
   this.stamp(f,{x:p.x+Math.cos(p.heading)*run,y:p.y+Math.sin(p.heading)*run,theta:p.heading,length:p.length,beam:p.beam,volume,
    gain:1+PAD_GAIN*(wakeGain(p.u/Math.sqrt(G*Math.cbrt(volume)))-1)});
  }
  // Once the patches are gone the field is drawn as it was before them, or as
  // her own hull says if that draws waves of its own.
  const padded=!!f.pressed;
  if(padded){if(!this.padded)this.motorWas=f.motor;f.motor=true;f.tracked=false;}
  else if(this.padded){f.motor=this.own.motor||this.motorWas;f.tracked=!f.motor;}
  this.padded=padded;
 }
 /* The standing water round a ferry that moves. It goes with her; when her way
  * changes, what it no longer holds is let go as free water, which runs on. */
 bulge(field,state,{x,y,theta,length,beam,vx,vy}){
  const c=Math.cos(theta),s=Math.sin(theta);
  const ahead=vx*c+vy*s,aside=vx*s-vy*c;
  let was=this.flows.get(state);
  if(!was)this.flows.set(state,was={ahead,aside});
  const before={ahead:was.ahead,aside:was.aside},ease=1-Math.exp(-STEP/.7);
  was.ahead+=(ahead-was.ahead)*ease;was.aside+=(aside-was.aside)*ease;
  const speed=Math.max(Math.hypot(was.ahead,was.aside),Math.hypot(before.ahead,before.aside));
  if(speed<.15)return;
  const standsNow=bulgeShare(Math.hypot(was.ahead,was.aside),length),stoodBefore=bulgeShare(Math.hypot(before.ahead,before.aside),length);
  const n=this.size,d=this.cell,a=length/2,b=beam/2,R=a+b,R2=R*R/4,m=(a*a-b*b)/4,reach=length*1.4;
  const x0=Math.max(R_,Math.floor((x-reach)/d-this.i0)),y0=Math.max(R_,Math.floor((y-reach)/d-this.j0));
  const x1=Math.min(n-1-R_,Math.ceil((x+reach)/d-this.i0)),y1=Math.min(n-1-R_,Math.ceil((y+reach)/d-this.j0));
  if(x0>x1||y0>y1)return;
  for(let j=y0;j<=y1;j++)for(let i=x0,k=j*n+x0;i<=x1;i++,k++){
   const px=(i+this.i0)*d-x,py=(j+this.j0)*d-y,f=px*c+py*s,r=px*s-py*c,away=Math.hypot(f,r);
   if(away>=reach||this.bin[k]===255)continue;
   // The point outside a circle that maps to this one outside the ellipse.
   const wr=f*f-r*r-4*m,wi=2*f*r,size=Math.hypot(wr,wi);
   let qr=Math.sqrt(Math.max(0,(size+wr)/2)),qi=Math.sqrt(Math.max(0,(size-wr)/2))*(wi<0?-1:1);
   if(qr*f+qi*r<0){qr=-qr;qi=-qi;}
   let zr=(f+qr)/2,zi=(r+qi)/2,out=Math.hypot(zr,zi);
   // Under her: what stands at her side.
   if(out<R/2){if(out<1e-6){zr=0;zi=R/2;out=R/2;}zr*=R/2/out;zi*=R/2/out;}
   const z2r=zr*zr-zi*zi,z2i=2*zr*zi,z4=z2r*z2r+z2i*z2i;
   // 1/ζ²
   const ir=z2r/z4,ii=-z2i/z4,den_r=1-m*ir,den_i=-m*ii,den=den_r*den_r+den_i*den_i;
   // Her motion (U ahead, W to starboard) seen as a stream past her.
   const height=(U,W)=>{
    // dW/dζ = (U - iW) - R²(U + iW)/ζ²
    const nr=U-R2*(U*ir-W*ii),ni=-W-R2*(U*ii+W*ir);
    const flow=(nr*nr+ni*ni)/Math.max(.04,den),V2=U*U+W*W;
    return (V2-Math.min(flow,3*V2))/(2*G);
   };
   const fade=smooth(reach,a,away),part=RELIEF*fade*(f<-a*.5?STERN:1);
   const now=part*standsNow*height(was.ahead,was.aside),gone=part*stoodBefore*height(before.ahead,before.aside)-now;
   field.lift[k]+=now;
   if(gone>1e-5||gone<-1e-5){field.eta[k]+=gone;field.old[k]+=gone;}
  }
  field.lifted=grow(field.lifted,x0,y0,x1,y1);
  field.live=grow(field.live,x0,y0,x1,y1);
 }

 /* Where the screw's race runs into a quay it can go no further: it stands up
  * against the wall by its speed head, v²/2g, spreads along it and falls back.
  * As with the hull's own standing water, what changes is let go as waves, and
  * those run back out into the harbour. */
 pile(field,state){
  const wash=root.SailingPropWash,P=root.SailPhysics;
  if(!wash||!P||!this.depthAt)return;
  const m=P.configFor(state),a=P.axes(state.theta),d=this.cell,n=this.size,was=this.piled??[],now=[];
  for(const [at,e] of wash.streams(state,m).entries()){
   const from=P.bodyPoint(state,{x:e.x,y:e.y,z:e.z}),l=Math.hypot(e.x1,e.z1)||1,ux=(e.x1*a.fx+e.z1*a.rx)/l,uy=(e.x1*a.fy+e.z1*a.ry)/l;
   let hit=null,head=0;
   for(let far=1;far<=PILE_REACH;far+=.5){
    const x=from.x+ux*far,y=from.y+uy*far;
    if(this.depthAt(x,y)>.05)continue;
    const flow=wash.flowFrom(state,m,e,x-ux*.75,y-uy*.75),into=flow?flow.x*ux+flow.y*uy:0;
    hit={x:x-ux*.75,y:y-uy*.75,wide:1.6+.12*far};head=Math.min(PILE_MOST,Math.max(0,into)**2/(2*G));
    break;
   }
   const before=was[at],height=(before?.height??0)+(head-(before?.height??0))*(1-Math.exp(-STEP/PILE_SECONDS));
   now[at]=height>.005?{...(hit??before),height}:null;
  }
  const add=(q,share)=>{
   if(!q)return;
   const reach=2*q.wide,x0=Math.max(R_,Math.floor((q.x-reach)/d-this.i0)),y0=Math.max(R_,Math.floor((q.y-reach)/d-this.j0));
   const x1=Math.min(n-1-R_,Math.ceil((q.x+reach)/d-this.i0)),y1=Math.min(n-1-R_,Math.ceil((q.y+reach)/d-this.j0));
   if(x0>x1||y0>y1)return;
   for(let j=y0;j<=y1;j++)for(let i=x0,k=j*n+x0;i<=x1;i++,k++){
    if(this.bin[k]===255)continue;
    const r=Math.hypot((i+this.i0)*d-q.x,(j+this.j0)*d-q.y)/reach;
    if(r>=1)continue;
    const h=share*q.height*(1-r*r)**2;
    if(share>0)field.lift[k]+=h;
    field.eta[k]-=h;field.old[k]-=h;
   }
   field.lifted=grow(field.lifted,x0,y0,x1,y1);field.live=grow(field.live,x0,y0,x1,y1);
  };
  for(const q of was)add(q,-1);
  for(const q of now)add(q,1);
  this.piled=now;
 }

 // Every hull begins at rest in its own hollow, so that none sends out rings.
 settle(own,others){
  this.press(own,others,0);
  for(const f of this.padded?[this.own,this.others,this.past]:[this.own,this.others]){
   for(let k=0;k<f.eta.length;k++)f.eta[k]=f.old[k]=-f.press[k];
   f.live=f.pressed&&[...f.pressed];
  }
  this.seen=own.time;
 }

 sample(a,x,y){
  const n=this.size,u=x/this.cell-this.i0,v=y/this.cell-this.j0,i=Math.floor(u),j=Math.floor(v);
  if(!(i>=0&&j>=0&&i<n-1&&j<n-1))return 0;
  const p=u-i,q=v-j,k=j*n+i;
  return (a[k]*(1-p)+a[k+1]*p)*(1-q)+(a[k+n]*(1-p)+a[k+n+1]*p)*q;
 }
 /* Where the hulls' waves break now, for the drawing of white water; the
  * physics never reads it. On a shelving shore the field spends a wave as it
  * runs in (loss, see look()), which stands for its breaking: it shows white
  * where a crest of some centimetres is being spent fast, in about the last
  * metre of depth (a wave breaks at some .8 of the depth, McCowan). Against a
  * quay or the land the crest thrown back stands on the one coming in, and
  * dashes white once it is a few centimetres high. Every boat's waves are
  * asked alike. At most `most` places, strongest first:
  * {x, y, strength 0-1, dirX, dirY}, the direction the water runs in. */
 breakers(most=24){
  const out=[];
  if(this.i0===null)return out;
  const n=this.size,bin=this.bin,cell=this.cell,fields=[this.own,this.others,this.past].filter(f=>f.live);
  if(!fields.length)return out;
  let x0=n,y0=n,x1=-1,y1=-1;
  for(const {live} of fields){x0=Math.min(x0,live[0]);y0=Math.min(y0,live[1]);x1=Math.max(x1,live[2]);y1=Math.max(y1,live[3]);}
  const eta=k=>{let h=0;for(const f of fields)h+=f.eta[k];return h;};
  for(let j=Math.max(1,y0);j<=Math.min(n-2,y1);j++)for(let i=Math.max(1,x0),k=j*n+i;i<=Math.min(n-2,x1);i++,k++){
   const b=bin[k];
   if(b>=254)continue;
   const wall=bin[k+1]===255||bin[k-1]===255||bin[k+n]===255||bin[k-n]===255;
   if(b>1&&!wall)continue;
   const a=eta(k);
   if(a<.03)continue;
   // Only the top of a crest, so that one crest gives one place.
   const e=bin[k+1]===255?a:eta(k+1),w=bin[k-1]===255?a:eta(k-1),s=bin[k+n]===255?a:eta(k+n),q=bin[k-n]===255?a:eta(k-n);
   if(a<e||a<w||a<s||a<q)continue;
   const x=(this.i0+i)*cell+this.lag.x,y=(this.j0+j)*cell+this.lag.y;
   const shoal=a*this.loss[k]/.035,dash=wall?a/.06:0,over=Math.max(shoal,dash);
   if(over<1)continue;
   // Toward the land: where the cells round her are shallower.
   let dirX=(bin[k+1]===255?1:0)-(bin[k-1]===255?1:0),dirY=(bin[k+n]===255?1:0)-(bin[k-n]===255?1:0);
   if(!dirX&&!dirY&&this.depthAt){dirX=this.depthAt(x-cell,y)-this.depthAt(x+cell,y);dirY=this.depthAt(x,y-cell)-this.depthAt(x,y+cell);}
   const r=Math.hypot(dirX,dirY)||1;
   out.push({x,y,strength:clamp((over-1)*.8+.25,0,1)*clamp(a/.12,.3,1),dirX:dirX/r,dirY:dirY/r,wall,height:a});
  }
  return out.sort((p,q)=>q.strength-p.strength).slice(0,most);
 }
 // The surface as it is drawn: every wave and hollow.
 heightAt(x,y,drawnOnly){
  if(this.i0===null)return 0;
  let height=0;
  const u=x-this.lag.x,v=y-this.lag.y;
  for(const f of [this.own,this.others,this.past]){
   if(drawnOnly&&f.tracked)continue;
   if(f.live)height+=this.sample(f.eta,u,v)+this.sample(f.press,u,v);
   if(f.lifted)height+=this.sample(f.lift,u,v);
  }
  return height+this.followAt(x,y);
 }
 drawnAt(x,y){return this.heightAt(x,y,true);}

 /* What one hull feels at a place: height over the sea, its slope (dx east, dy
  * north), its rise and the motion of the water. With `own`, she feels the
  * others' waves and those that have left her in full, and of the water still
  * round her only what is not the hollow she sits in.
  * Other listeners feel all. Null where the water is still. */
 feel(x,y,own){
  if(this.i0===null)return null;
  const n=this.size,d=this.cell,u=x/d-this.i0,v=y/d-this.j0;
  if(!(u>=2&&v>=2&&u<n-3&&v<n-3))return null;
  // Height, slopes, rise and flow, summed over the fields. No closures here:
  // this is asked for at every point of every hull, many times a step.
  const out=felt;out.fill(0);
  gather(this.others,1,false,n,d,u,v,out);
  gather(this.past,1,false,n,d,u,v,out);
  gather(this.own,own?this.selfShare*TUNE.stop:1,own,n,d,u,v,out);
  let height=out[0],dx=out[1],dy=out[2],rise=out[3];
  // A ship under way sinks into the hollow she makes. It moves her up and down
  // only: the slopes of her own standing waves are part of her resistance.
  const sunk=own&&this.squat;
  if(sunk){const along=clamp(((x-sunk.x)*sunk.c+(y-sunk.y)*sunk.s)/sunk.half,-1,1);height+=(1-this.selfShare)*(sunk.fore*(1+along)+sunk.aft*(1-along))/2;}
  if(this.wave){
   const here=this.followAt(x,y);
   height+=here;
   dx+=(this.followAt(x+d,y)-this.followAt(x-d,y))/(2*d);dy+=(this.followAt(x,y+d)-this.followAt(x,y-d))/(2*d);
   // Its rise, as it runs on.
   const {ux,uy,speed,age}=this.wave,go=speed*Math.exp(-age/4)*STEP;
   rise+=(this.followAt(x-ux*go,y-uy*go)-here)/STEP;
  }
  for(const wave of this.surfs){
   const shape=root.SailingWakes.surfShape,time=this.time??0,here=shape(wave,time,x,-y);
   if(!here)continue;
   height+=here;dx+=(shape(wave,time,x+.2,-y)-here)/.2;dy+=(shape(wave,time,x,-(y+.2))-here)/.2;
  }
  const far=this.ships?.(x,y);
  if(far){height+=far.height;dx+=far.dx;dy+=far.dy;rise+=far.rise;}
  this.drift(x,y,own,out);
  const flowX=out[4],flowY=out[5];
  if(!height&&!dx&&!dy&&!flowX&&!flowY)return null;
  return {height,dx,dy,rise,flowX,flowY};
 }
 // The height that `feel` gives, and nothing else: nought where it gives null.
 riseAt(x,y,own){
  if(this.i0===null)return 0;
  const n=this.size,d=this.cell,u=x/d-this.i0,v=y/d-this.j0;
  if(!(u>=2&&v>=2&&u<n-3&&v<n-3))return 0;
  const i=Math.floor(u),j=Math.floor(v),p=u-i,q=v-j,a=(1-p)*(1-q),b=p*(1-q),c=(1-p)*q,e=p*q,k=j*n+i;
  let height=0;
  for(let part=0;part<3;part++){
   const f=part===0?this.others:part===1?this.past:this.own,share=part<2?1:own?this.selfShare*TUNE.stop:1,box=f.live;
   if(!share||!box||i<box[0]-2||i>box[2]+2||j<box[1]-2||j>box[3]+2)continue;
   const eta=f.eta,under=part===2&&own?f.press:f.lift;
   height+=share*((eta[k]*a+eta[k+1]*b+eta[k+n]*c+eta[k+n+1]*e)+(under[k]*a+under[k+1]*b+under[k+n]*c+under[k+n+1]*e));
  }
  const sunk=own&&this.squat;
  if(sunk){const along=clamp(((x-sunk.x)*sunk.c+(y-sunk.y)*sunk.s)/sunk.half,-1,1);height+=(1-this.selfShare)*(sunk.fore*(1+along)+sunk.aft*(1-along))/2;}
  if(this.wave)height+=this.followAt(x,y);
  for(const wave of this.surfs)height+=root.SailingWakes.surfShape(wave,this.time??0,x,-y);
  if(this.ships)height+=this.ships.height(x,y);
  return height;
 }
 // The highest the hulls' waves stand anywhere.
 get crest(){return this.own.max+this.others.max+this.past.max+(this.wave?.height??0)+this.surfs.reduce((sum,w)=>sum+w.size[1]+w.size[2],0)+(this.ships?.water.crest??0);}
}

/* The hulls' water for every boat: `at(x,y)` gives height h, slope sx and sy,
 * horizontal velocity vx and vy and rise vz, all on top of the wind sea and
 * current. It reads the water of the sailor's own picture of the world, so it
 * costs a few array reads and may be asked at many points of many boats. */
const still=Object.freeze({h:0,sx:0,sy:0,vx:0,vy:0,vz:0});
root.SailingWater={current:null,
 at(x,y){const w=this.current?.feel(x,y,false);return w?{h:w.height,sx:w.dx,sy:w.dy,vx:w.flowX,vy:w.flowY,vz:w.rise}:still;}
};
root.SailingBoatWater={BoatWater,TUNE,MOORED_TILT,STEP,DEPTHS,CURRENT_CELL,fitKernel,ARMS,mirrored,
 /* The water as physics reads it: the sea's sample with the hulls' waves on it. */
 add(sample,w){
  return {...sample,height:sample.height+w.height,dx:(sample.dx||0)+w.dx,dy:(sample.dy||0)+w.dy,velocity:(sample.velocity||0)+w.rise,
   waterVx:(sample.waterVx||0)+w.flowX,waterVy:(sample.waterVy||0)+w.flowY,waterVz:(sample.waterVz||0)+w.rise,
   waterAx:(sample.waterAx||0)-G*w.dx,waterAy:(sample.waterAy||0)-G*w.dy,waterAz:sample.waterAz||0};
 },
 /* The depth of the game's sea for the field: land and quays are walls, which
  * throw waves back. A mole of rubble stands in the way too, but its sloping
  * stones take up most of what meets them, like a shoal. Jetties on piles let
  * the water through. */
 seaDepth(){
  let moles=null;
  return (x,y)=>{
   const depth=-(root.SailingWorld?.heightAt(x,y)??-60);
   moles??=(root.SeaChart?.ports||[]).flatMap(port=>(port.docks||[]).filter(dock=>dock[1]).flatMap(([,,path,width=1.45])=>
    path.slice(1).map(([u,v],i)=>{const a=path[i][0],b=path[i][1],reach=width/2+2.2;
     return {a,b,u,v,half:width/2,left:Math.min(a,u)-reach,right:Math.max(a,u)+reach,low:Math.min(b,v)-reach,high:Math.max(b,v)+reach};})));
   for(const m of moles){
    // A mole further off than 2.2 m changes nothing.
    if(x<m.left||x>m.right||y<m.low||y>m.high)continue;
    const dx=m.u-m.a,dy=m.v-m.b,t=clamp(((x-m.a)*dx+(y-m.b)*dy)/(dx*dx+dy*dy||1),0,1),away=Math.hypot(x-m.a-t*dx,y-m.b-t*dy)-m.half;
    if(away<.4)return 0;
    if(away<2.2)return Math.min(depth,.3+(away-.4)*.4);
   }
   return depth;
  };
 }
};
});
