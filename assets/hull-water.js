(function(root){
'use strict';

const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=limit((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const MAX_WAVES=34,MAX_WINDOWS=12;
// Displacement-length ratio, volume over (waterline/10)³, from a light racer to a
// heavy workboat, and the share of the speed head the dead water behind such a
// broad, deep transom gives back as it closes in: most of it.
const STERNS=4,NEAR=4,SURFS=2;
// The ridge behind a planing motor boat: how many of them are drawn (her own
// and the nearest other), and the points along each track.
const RIDGES=2,RIDGE_POINTS=19,RIDGE_BOXES=6,RIDGE_RUN=(RIDGE_POINTS-1)/RIDGE_BOXES;
// The track of a ridge, shared by the shader that lifts the sea and the one
// that paints it. At: a point of the track (world x and z), the height of the
// middle there (under nought in the hollow) and its half width. Side: metres
// run along the water there, how far out the two walls stand, and the heights
// of the port and the starboard one. Box: the reach of each sixth.
const ridgeTrack=`
uniform int ridgeCount;uniform vec4 ridgeBox[${RIDGES*RIDGE_BOXES}],ridgeAt[${RIDGES*RIDGE_POINTS}],ridgeSide[${RIDGES*RIDGE_POINTS}];
// Metres to each side of the chord of each sixth that its ridge can reach: a
// box round a long slanting piece is mostly empty water.
uniform vec4 ridgeStrip[${Math.ceil(RIDGES*RIDGE_BOXES/4)}];
// The nearest piece of one track: where on it, how far to the side (port of
// her course is positive), and what is left past either end.
bool ridgeNear(int n,vec2 p,out int near,out float part,out float y,out float past,out vec2 way){
  int first=n*${RIDGE_POINTS};near=-1;part=0.;float least=1e9;
  for(int c=0;c<${RIDGE_BOXES};c++){
    vec4 box=ridgeBox[n*${RIDGE_BOXES}+c];
    if(any(lessThan(p,box.xy))||any(greaterThan(p,box.zw)))continue;
    int b=n*${RIDGE_BOXES}+c,start=first+c*${RIDGE_RUN};
    vec2 from=ridgeAt[start].xy,chord=ridgeAt[start+${RIDGE_RUN}].xy-from,off=p-from;
    if(abs(off.x*chord.y-off.y*chord.x)>ridgeStrip[b/4][b-b/4*4]*length(chord))continue;
    for(int k=0;k<${RIDGE_RUN};k++){
      int i=first+c*${RIDGE_RUN}+k;
      vec2 a=ridgeAt[i].xy,ab=ridgeAt[i+1].xy-a,ap=p-a;
      float t=clamp(dot(ap,ab)/max(1e-4,dot(ab,ab)),0.,1.);
      vec2 d=ap-ab*t;float q=dot(d,d);
      if(q<least){least=q;near=i;part=t;}
    }
  }
  if(near<0)return false;
  vec2 a=ridgeAt[near].xy,ab=ridgeAt[near+1].xy-a,tangent=ab/max(1e-3,length(ab)),rel=p-a-ab*part;
  way=vec2(-tangent.y,tangent.x);y=dot(rel,way);past=1.;
  if((near==first&&part<=0.)||(near==first+${RIDGE_POINTS-2}&&part>=1.)){
    float along=dot(rel,tangent),wide=max(.1,ridgeAt[near].w);past=exp(-along*along/(wide*wide));
  }else if(part<=0.||part>=1.){
    // Round a bend the water beyond a joint turns with it.
    float far=length(rel),sign_=y<0.?-1.:1.;if(far>.01)way=rel*sign_/far;y=sign_*far;
  }
  return true;
}
`;
const HEAVY_FROM=4,HEAVY_FULL=12,HEAVY_HEAD=.8;
// The crest behind a transom that is running dry stands about as high as the
// transom was deep.
const ROOSTER=1;
// Where along the hull (share of her length from the middle) a sideways slide
// is felt, from how fast (m/s) it starts to show and is at its full, and the
// share of the head v²/2g that stands up against the side (estimates).
const SHOVE_STATIONS=[-.44,-.25,.30],SHOVE_FROM=.45,SHOVE_FULL=2.2,SHOVE_HEAD=.8;
// Heights of the wet edge kept along each side, and how fast it dries.
const WET_STATIONS=8,WET_SECONDS=5;
const G=9.81,CUSP_COS=Math.sqrt(2/3),PATH_STEP=.15,PATH_SECONDS=90;
const SURFACE_COLUMNS=19,SURFACE_ROWS=11,SURFACE_RANGE=12;
// How much water each hull leaves is worked out from her own numbers
// (simulation/boat-cards.js), once for each.
const worked=new WeakMap();
const numbersOf=model=>worked.get(model)??(worked.set(model,root.SailingBoatCards.water(model)),worked.get(model));
const reflectLayer=7;
// Further than this between two drawings is a jump, not sailing.
const CARRY_REACH=8;

function foamTexture(T){
  const size=128,data=new Uint8Array(size*size*4);
  const hash=(x,y,seed)=>{const n=Math.sin(x*127.1+y*311.7+seed*53.9)*43758.5453;return n-Math.floor(n);};
  const noise=(u,v,n,seed)=>{
    const x=Math.floor(u*n),y=Math.floor(v*n),fx=smooth(0,1,u*n-x),fy=smooth(0,1,v*n-y);
    const h=(a,b)=>hash((x+a+n)%n,(y+b+n)%n,seed);
    return mix(mix(h(0,0),h(1,0),fx),mix(h(0,1),h(1,1),fx),fy);
  };
  // The distance between the two nearest bubble centres vanishes on their
  // common membrane. Wrap the centres so both edges of the tile agree.
  const n=12,sites=Array.from({length:n*n},(_,i)=>[
    .12+.76*hash(i%n,Math.floor(i/n),7),.12+.76*hash(i%n,Math.floor(i/n),8)
  ]);
  const membrane=(u,v)=>{
    const x=Math.floor(u*n),y=Math.floor(v*n);
    let first=Infinity,second=Infinity;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const cx=x+i,cy=y+j,site=sites[((cy+n)%n)*n+(cx+n)%n];
      const d=(cx+site[0]-u*n)**2+(cy+site[1]-v*n)**2;
      if(d<first){second=first;first=d;}else if(d<second)second=d;
    }
    return 1-smooth(.012,.16,second-first);
  };
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,k=(y*size+x)*4;
    const warp=noise(u,v,8,1)-.5;
    data[k]=255*(.62*noise(u+warp*.044,v,5,2)+.25*noise(u,v,12,3)+.13*noise(u,v,28,1));
    data[k+1]=255*(.53*noise(u,v+warp*.041,16,4)+.47*noise(u,v,31,2));
    data[k+2]=255*membrane(u+warp*.035,v-warp*.024);
    data[k+3]=255;
  }
  const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}

const waveShader=`
uniform int contactWaveCount;
uniform vec4 contactWaveBounds;
uniform vec4 contactCentres[${MAX_WAVES}], contactShapes[${MAX_WAVES}];
uniform vec3 contactWake[${MAX_WAVES}];
// The waves the hulls have set going (simulation/boat-water.js): height and its
// slope on a grid. Box: world x and y of the first cell, cells per metre, on.
uniform sampler2D hullField;uniform vec4 hullFieldBox;
vec4 fieldWave(vec2 p){
  if(hullFieldBox.w<.5)return vec4(0.);
  vec2 cell=(vec2(p.x,-p.y)-hullFieldBox.xy)*hullFieldBox.z;
  float edge=min(min(cell.x,cell.y),min(127.-cell.x,127.-cell.y));
  if(edge<=0.)return vec4(0.);
  vec3 f=texture2D(hullField,(cell+.5)/128.).xyz*smoothstep(0.,8.,edge);
  return vec4(f,f.x);
}
vec4 packetWave(vec2 p) {
  if(contactWaveCount==0||any(lessThan(p,contactWaveBounds.xy))||any(greaterThan(p,contactWaveBounds.zw)))return vec4(0.);
  vec4 sum=vec4(0.);
  for(int i=0;i<${MAX_WAVES};i++){
    if(i>=contactWaveCount)break;
    vec4 c=contactCentres[i],s=contactShapes[i];
    vec2 d=p-c.xy;
    if(dot(d,d)>max(s.y*s.y,s.z*s.z))continue;
    vec2 right=vec2(-c.w,c.z);
    vec2 uv=vec2(dot(d,c.zw)/s.y,dot(d,right)/s.z);
    float u=uv.x,v=uv.y,r=dot(uv,uv);
    if(r>=1.)continue;
    float edge=1.-r,env=edge*edge;
    vec3 wake=contactWake[i];
    if(wake.z>0.){
      // A stretch of gravity wave with its own wave vector. The window only
      // decides where it is seen, so neighbouring stretches join up.
      float phase=dot(d,wake.xy)+s.w+wake.z*v*v,sn=sin(phase),cs=cos(phase),height=s.x*env*cs;
      vec2 slope=-4.*s.x*edge*cs*uv-s.x*env*sn*vec2(0.,2.*wake.z*v);
      sum+=vec4(height,c.zw*(slope.x/s.y)+right*(slope.y/s.z)-s.x*env*sn*wake.xy,height);
      continue;
    }
    float lateral=sqrt(v*v+.024);
    vec2 frequency=vec2(4.4,5.5);
    float phase=1.63+dot(frequency,vec2(u,lateral-.155))-s.w;
    float sn=sin(phase),cs=cos(phase),height=s.x*env*sn;
    vec2 derivative=s.x*(env*cs*frequency*vec2(1.,v/lateral)-4.*edge*sn*uv);
    sum+=vec4(height,c.zw*(derivative.x/s.y)+right*(derivative.y/s.z),height);
  }
  float limitHeight=1.+.8*abs(sum.x);
  return vec4(sum.x/limitHeight,sum.yz/(limitHeight*limitHeight),sum.w/(1.+.8*abs(sum.w)));
}
// Behind a motor boat's transom: a hole her own width, the water running in
// from the sides, the stern wave where it meets, and lower waves after that.
// Only the drawing; the hulls' water that the physics feels is as it was.
// At: the transom and the way forward. Size: half beam, depth of the hole,
// metres from transom to crest, and how much (nothing at rest).
// Keep: metres behind the transom where the propeller or jet of a small boat
// hangs; there the water is left as it was, and the hole opens behind it.
uniform int sternCount;uniform vec4 sternAt[${STERNS}],sternSize[${STERNS}];uniform float sternTime,sternKeep[${STERNS}];
vec2 sternShape(vec4 at,vec4 size,float keep,vec2 p){
  vec2 rel=p-at.xy;
  float d=-dot(rel,at.zw),y=abs(rel.x*at.w-rel.y*at.z),half_=size.x,deep=size.y,peak=size.z,far=max(d,0.);
  if(d<-.25-.1*half_||d>3.2*peak||y>half_*3.4+.25*far)return vec2(0.);
  float u=far/peak,crest=.8*deep,narrow=half_*(1.-.3*smoothstep(0.,1.,u));
  float line=u<1.?mix(-deep,crest,u*u*(3.-2.*u)):crest*cos(3.14159265*(u-1.))*exp(-.7*(u-1.));
  float across=1.-smoothstep(narrow*.8,narrow*1.45+.1*far,y),k=2.6/sqrt(half_);
  float lumps=deep*exp(-1.6*(u-1.1)*(u-1.1))*(.30*sin(d*k*1.3-sternTime*7.+2.*sin(y*k))*sin(y*k*1.7+d*k*.6+sternTime*4.3)+.16*sin(d*k*2.9+y*k*1.3-sternTime*11.)*sin(y*k*3.1-d*k+sternTime*8.));
  float w=size.w*smoothstep(-.25-.1*half_,0.,d)*(1.-smoothstep(2.*peak,3.2*peak,d))*(1.-smoothstep(half_*1.8,half_*3.4+.25*far,y));
  if(keep>0.)w*=smoothstep(.5*keep,2.*keep,d);
  return vec2((line+lumps)*across*w,w);
}
// Close round a hull the drawn water stays near its own level: the hulls'
// water digs a trough at speed that shows keel and bottom, and stands a heap
// at the stem higher than the hull throws one. At: her middle and way forward.
// Plan: stern and stem from the middle, half width, how far the hold reaches.
// Cap: how deep and how high, from her draught. Only the drawing.
uniform int hullNearCount;uniform vec4 hullNearAt[${NEAR}],hullNearPlan[${NEAR}];uniform vec2 hullNearCap[${NEAR}];
vec4 heldNear(vec4 wave,vec2 p){
  for(int i=0;i<${NEAR};i++){
    if(i>=hullNearCount)break;
    vec4 at=hullNearAt[i],plan=hullNearPlan[i];vec2 rel=p-at.xy,cap=hullNearCap[i];
    float along=dot(rel,at.zw),y=abs(rel.x*at.w-rel.y*at.z);
    float w=(1.-smoothstep(plan.z,plan.z+plan.w,y))*smoothstep(plan.x-plan.w,plan.x,along)*(1.-smoothstep(plan.y,plan.y+plan.w,along));
    if(w<=0.)continue;
    float soft=.5*cap.x,a=wave.x+cap.x,ra=sqrt(a*a+soft*soft),low=-cap.x+.5*(a+ra);
    float b=cap.y-low,rb=sqrt(b*b+soft*soft),height=mix(wave.x,cap.y-.5*(b+rb),w);
    wave.yz*=mix(1.,.25*(1.+a/ra)*(1.+b/rb),w);wave.w+=height-wave.x;wave.x=height;
  }
  return wave;
}
// The big wave a loaded tow boat pulls behind her. At: her transom and way
// forward. Size: half beam, height at surfing speed, height at towing speed,
// and the side the surf gate throws it (1 starboard, -1 port, 0 both).
// Surfing speed: one tall clean face on that side, the other washed out and
// broken. Towing speed: two sharp crests that run out from both quarters.
uniform int surfCount;uniform vec4 surfAt[${SURFS}],surfSize[${SURFS}];
// Across the crest, q metres out from its top: a hollow face that stands almost
// upright under the lip on the boat's side, and a long back.
float surfFace(float q){return q<0.?exp(-(sqrt(q*q+.04)-.2)/.62):exp(-q*q/1.21);}
float surfShape(vec4 at,vec4 size,vec2 p){
  vec2 rel=p-at.xy;
  float d=-dot(rel,at.zw),lat=rel.y*at.z-rel.x*at.w,half_=size.x;
  if(d<0.||d>26.||abs(lat)>half_+4.+.45*d)return 0.;
  float hole=exp(-(d-1.8)*(d-1.8)/4.8)*exp(-lat*lat/(half_*half_))*smoothstep(0.,.7,d);
  float h=-(.38*size.y+.3*size.z)*hole;
  float fade=max(d-3.5,0.),surf=size.y*smoothstep(0.,2.2,d)*exp(-fade*fade/42.);
  float late=max(d-4.,0.),tow=size.z*smoothstep(0.,2.,d)*exp(-late*late/81.);
  for(int i=0;i<2;i++){
    float one=i==0?-1.:1.,across=lat*one,q=across-(.85*half_+.29*d);
    float share=size.w==0.?.75:one*size.w>0.?1.:.22,crest=share*surf*surfFace(q);
    if(share<.5)crest*=1.+.8*sin(d*2.3+lat*1.7+sternTime*3.)*sin(lat*3.1-d*1.1+sternTime*5.);
    float t=across-(.8*half_+.34*d);
    h+=crest+tow*exp(-t*t/.56);
  }
  return h;
}
// Behind a planing motor boat the water leaves a hollow, closes over it in a
// broad hump, and the waves from the corners of her transom stand up as two
// breaking walls, steep inside and gentle outside. All of it lies along the
// track she has run, so it winds through her turns, where the wall on the
// outside grows high and broad.
${ridgeTrack}
// Height and slope (x and z) of one ridge.
vec3 ridgeShape(int n,vec2 p){
  int near;float part,y,past;vec2 normal;
  if(!ridgeNear(n,p,near,part,y,past,normal))return vec3(0.);
  vec4 a=ridgeAt[near],b=ridgeAt[near+1],c=ridgeSide[near],e=ridgeSide[near+1];
  vec2 ab=b.xy-a.xy;float len=max(1e-3,length(ab));vec2 tangent=ab/len;
  float centre=mix(a.z,b.z,part),wide=max(.1,mix(a.w,b.w,part)),arc=mix(c.x,e.x,part),off=mix(c.y,e.y,part);
  float yy=y-.14*wide*sin(arc*.83)-.07*wide*sin(arc*2.17+1.3),s=yy<0.?-1.:1.;
  float port=mix(c.z,e.z,part),star=mix(c.w,e.w,part),side=s>0.?port:star,other=s>0.?star:port;
  float broad=1.+1.6*clamp(side/max(other,.02)-1.,0.,1.);
  // A wall is a breaking lip: steep inside, a narrow top and a skirt outside.
  float u=abs(yy)-off-.34*sin(arc*1.07+s*2.)-.16*sin(arc*2.9+s),span=u<0.?.8*wide:2.*wide*broad,v=u/span,sharp=.3*wide,w=u/sharp;
  float middle=1.+.22*sin(arc*1.71+.4)+.16*sin(arc*3.1+1.9);
  float lump=1.+.28*sin(arc*1.31+.6+1.9*s)+.2*sin(arc*2.73+2.1-s),bell=exp(-v*v),lip=exp(-w*w);
  float root=wide*(2.5-1.4*smoothstep(1.,6.,off/wide));
  float hump=centre*exp(-yy*yy/(root*root)*1.3)*(centre>0.?middle:1.),wall=side*lump*(.76*bell+.24*lip);
  float dip=(u+1.5*wide)/(.8*wide),trough=-.2*side*exp(-dip*dip);
  // Near her the top is torn into heaps a metre or so long. Far off the sea's
  // grid is too coarse to hold them.
  float torn=.24*(1.-smoothstep(2.5,7.,off/wide)),one=arc*4.7+yy*3.3,two=arc*3.1-yy*4.6;
  float chop=1.+torn*sin(one)*sin(two),up=max(hump,0.)+wall;
  float across=-2.6*yy/(root*root)*hump*chop+s*chop*side*lump*(-1.52*v/span*bell-.48*w/sharp*lip)-s*2.*dip/(.8*wide)*trough
    +up*torn*(3.3*cos(one)*sin(two)-4.6*sin(one)*cos(two));
  // In a turn the broad outer side folds into rows that follow the track.
  if(u>0.&&broad>1.){
    float row=.2*side*clamp((broad-1.)/1.6,0.,1.),k=2.2/wide,flat_=exp(-.5*v*v);
    trough+=row*sin(k*u)*flat_;across+=s*row*flat_*(k*cos(k*u)-sin(k*u)*v/span);
  }
  // Only the middle is shaded along the track. Round a bend the slope along the
  // walls does not turn with the water, and would draw a line at every joint.
  float along=((b.z-a.z)/len)*exp(-yy*yy/(root*root)*1.3)-up*torn*(4.7*cos(one)*sin(two)+3.1*sin(one)*cos(two));
  return vec3((hump+wall+trough+up*(chop-1.))*past,(normal*across+tangent*along)*past);
}
vec4 contactWave(vec2 p){
  vec4 wave=heldNear(packetWave(p)+fieldWave(p),p);
  for(int i=0;i<${STERNS};i++){
    if(i>=sternCount)break;
    vec2 here=sternShape(sternAt[i],sternSize[i],sternKeep[i],p);
    if(here.y<=0.)continue;
    vec2 east=sternShape(sternAt[i],sternSize[i],sternKeep[i],p+vec2(.2,0.)),south=sternShape(sternAt[i],sternSize[i],sternKeep[i],p+vec2(0.,.2));
    float height=wave.x*(1.-here.y)+here.x;
    wave.yz=wave.yz*(1.-here.y)+(vec2(east.x,south.x)-here.x)/.2-wave.x*(vec2(east.y,south.y)-here.y)/.2;
    wave.w+=height-wave.x;wave.x=height;
  }
  for(int i=0;i<${RIDGES};i++){
    if(i>=ridgeCount)break;
    vec3 ridge=ridgeShape(i,p);
    wave.x+=ridge.x;wave.yz+=ridge.yz;wave.w+=ridge.x;
  }
  for(int i=0;i<${SURFS};i++){
    if(i>=surfCount)break;
    float here=surfShape(surfAt[i],surfSize[i],p);
    if(here==0.)continue;
    wave.y+=(surfShape(surfAt[i],surfSize[i],p+vec2(.2,0.))-here)/.2;
    wave.z+=(surfShape(surfAt[i],surfSize[i],p+vec2(0.,.2))-here)/.2;
    wave.x+=here;wave.w+=here;
  }
  return wave;
}
`;

// Behind a small motor boat her own wave field stands as a broad, smooth hump
// that mirrors the sky like a plate. The picture of it is lowered there and the
// water is stirred; the water the physics feels is as before.
const STERN_CALM=.75;
function sternOf(water){
  const s=water?.main;if(!s||s.airborne)return null;
  const m=root.SailPhysics.configFor(s);
  // Heavier hulls, from some 15 m3, do stand a broad heap.
  const strength=smooth(.6,2.5,Math.hypot((s.vx||0)-(s.waterX||0),(s.vy||0)-(s.waterY||0)))*(1-smooth(12,18,m.mass/m.waterDensity));
  return strength?{x:s.x,y:s.y,cos:Math.cos(s.theta),sin:Math.sin(s.theta),length:m.length,beam:m.beam,strength}:null;
}
// How much of the field is taken away at a place, from 0 to STERN_CALM.
function sternShare(a,x,y){
  if(!a)return 0;
  const dx=x-a.x,dy=y-a.y,far=3*a.length;
  if(Math.abs(dx)>far||Math.abs(dy)>far)return 0;
  const along=(dx*a.cos+dy*a.sin)/a.length,across=Math.abs(dx*a.sin-dy*a.cos)/a.beam;
  return STERN_CALM*a.strength*smooth(-2.4,-1.6,along)*(1-smooth(.1,.55,along))*(1-smooth(.8,1.8,across));
}

// The hulls the drawing holds the water close round: the sailor's own first.
function hullsNear(water){
  const list=[];
  for(const s of water?.main?[water.main,...(water.peers||[])]:[]){
    if(list.length===NEAR)break;
    if(!s||s.airborne||s.capsized||list.length&&s===water.main)continue;
    const m=root.SailPhysics.configFor(s),q=m.hullSections,aft=q[0][0],stem=q[q.length-1][0];
    const offsets=m.hullOffsets||[0],half=Math.max(...offsets.map(Math.abs))+(m.hullBeam??m.beam)/2;
    const draft=m.draft??m.hullDepth*.55,cos=Math.cos(s.theta),sin=Math.sin(s.theta);
    // The scene's z runs south.
    list.push({at:[s.x,-s.y,cos,-sin],plan:[aft,stem,half,Math.max(.6,half*.8)],cap:[.01+.05*draft,.05+.35*draft]});
  }
  return list;
}
// The shader's heldNear, for what reads the drawn height in the program.
function heldNear(hulls,height,x,z){
  for(const {at,plan,cap} of hulls){
    const dx=x-at[0],dz=z-at[1],along=dx*at[2]+dz*at[3],y=Math.abs(dx*at[3]-dz*at[2]);
    const w=(1-smooth(plan[2],plan[2]+plan[3],y))*smooth(plan[0]-plan[3],plan[0],along)*(1-smooth(plan[1],plan[1]+plan[3],along));
    if(w<=0)continue;
    const soft=.5*cap[0],a=height+cap[0],low=-cap[0]+.5*(a+Math.hypot(a,soft)),b=cap[1]-low;
    height=mix(height,cap[1]-.5*(b+Math.hypot(b,soft)),w);
  }
  return height;
}

// The transoms the drawing hollows out behind: the sailor's own boat first,
// then those of others. Every hull has one; how deep, how far and how much
// comes from her own numbers and her way through the water.
function transoms(water,drawn){
  const list=[];
  for(const s of water?.main?[water.main,...(water.peers||[])]:[]){
    if(list.length===STERNS)break;
    if(!s||s.airborne||s.capsized||list.length&&s===water.main)continue;
    const m=root.SailPhysics.configFor(s);
    const cos=Math.cos(s.theta),sin=Math.sin(s.theta),aft=m.hullSections[0][0];
    // Foilers clear of the water leave none.
    const wet=m.kind==='foiler'?limit((s.foiling?.hullWetFraction??s.hydro?.hullWetFraction??1)*4.6):1;
    const way=((s.vx||0)-(s.waterX||0))*cos+((s.vy||0)-(s.waterY||0))*sin,run=smooth(.8,2.2,way)*wet;
    if(!run)continue;
    // The water lets go at the bottom edge of the transom, so the hole goes no
    // deeper than that edge is under.
    let under=Infinity;for(const fx of drawn?.values()??[])if(fx.state===s)under=fx.sternDepth??under;
    const beam=m.hullBeam??m.beam,deep=Math.min(.25*way*way/(2*G),.25*beam,m.hullDepth*mix(.4,.6,smooth(4,10,m.length)),under);
    const peak=m.length*(.15+.75*smooth(.15,.8,way/Math.sqrt(G*m.length)));
    // A small boat under engine keeps water round her propeller or jet.
    const keep=m.kind==='motor'?1.1*(1-smooth(10,12,m.length)):0;
    // The scene's z runs south. One hole behind each hull.
    for(const off of m.hullOffsets||[0])if(list.length<STERNS)
      list.push({state:s,keep,at:[s.x+aft*cos+off*sin,-(s.y+aft*sin-off*cos),cos,-sin],size:[beam/2,deep,peak,run]});
  }
  return list;
}
// The shader's sternShape, for what reads the drawn height in the program.
function sternShape({at,size,keep},time,x,z){
  const [half,deep,peak,much]=size,dx=x-at[0],dz=z-at[1];
  const d=-(dx*at[2]+dz*at[3]),y=Math.abs(dx*at[3]-dz*at[2]),far=Math.max(d,0);
  if(d<-.25-.1*half||d>3.2*peak||y>half*3.4+.25*far)return [0,0];
  const u=far/peak,crest=.8*deep,narrow=half*(1-.3*smooth(0,1,u));
  const line=u<1?mix(-deep,crest,u*u*(3-2*u)):crest*Math.cos(Math.PI*(u-1))*Math.exp(-.7*(u-1));
  const across=1-smooth(narrow*.8,narrow*1.45+.1*far,y),k=2.6/Math.sqrt(half);
  const lumps=deep*Math.exp(-1.6*(u-1.1)*(u-1.1))*(.30*Math.sin(d*k*1.3-time*7+2*Math.sin(y*k))*Math.sin(y*k*1.7+d*k*.6+time*4.3)+.16*Math.sin(d*k*2.9+y*k*1.3-time*11)*Math.sin(y*k*3.1-d*k+time*8));
  let w=much*smooth(-.25-.1*half,0,d)*(1-smooth(2*peak,3.2*peak,d))*(1-smooth(half*1.8,half*3.4+.25*far,y));
  if(keep>0)w*=smooth(.5*keep,2*keep,d);
  return [(line+lumps)*across*w,w];
}

// How far out each wall runs for every metre astern, by her speed over the
// ground: read off photographs and film at four speeds (FYSIK.md). Running
// straight they open a clear V; the Kelvin angle while she is slow, widest as
// she climbs on to the plane, a little closer flat out.
const RIDGE_V=[[2.6,.35],[6.2,.41],[11.3,.37],[20.6,.31]];
function ridgeSpread(speed){
  let i=1;while(i<RIDGE_V.length-1&&speed>RIDGE_V[i][0])i++;
  const [a,x]=RIDGE_V[i-1],[b,y]=RIDGE_V[i];return mix(x,y,limit((speed-a)/(b-a)));
}
// The ridge a hull of this size throws up at this speed, metres above the sea.
// Next to nothing at idle; highest and steepest while she climbs on to the plane, when
// her stern digs deepest, and a little lower flat out.
function ridgeHeight(model,speed){
  const beam=model.hullBeam??model.beam,fast=speed/Math.sqrt(G*beam);
  // Already at five knots two small smooth waves leave her at the Kelvin angle.
  return Math.min(1.35,.44*beam)*smooth(.65,1.25,fast)*(1-.18*smooth(1.5,3.6,fast))+.08*smooth(.25,.5,fast)*(1-smooth(.65,1.25,fast));
}
// Metres behind the transom to the top of the hump: the water falls into the
// hollow from the sides in about the time it takes to drop the transom's depth,
// so the faster she goes the further aft it closes.
const ridgeHump=(beam,speed)=>Math.max(1.6*beam,2*speed*Math.sqrt(.24*beam/G));
// Every motor boat but the ferry, which has its own stern wave in the water.
const ridged=actor=>actor.isMotor&&!actor.isCat&&!actor.isFoiler&&!(actor.model.kind==='motor'&&actor.model.length>10);
// The ridge of one boat, point by point along the track of her transom, from
// what she did when she was there. It comes only from her track and her own
// numbers, so every graphics level and every player get the same.
function ridgeOf(fx){
  const {actor,path,time}=fx,model=actor.model;
  if(!ridged(actor)||path.length<3)return null;
  const length=model.length,beam=model.hullBeam??model.beam,aft=model.hullSections[0][0];
  // Close together near her, where the shape changes; then out to a hundred of her
  // lengths, as far as her track reaches.
  const near=[0,.6,1.3,2.2,3.4,5].map(k=>k*beam),reach=100*length;
  const at=p=>{const age=time-p.t;return {x:p.x+aft*p.forwardX+p.driftX*age,y:p.y+aft*p.forwardY+p.driftY*age};};
  const points=[];
  let i=0,from=at(path[0]),gone=0,high=0;
  for(let n=0;n<RIDGE_POINTS;n++){
    const d=n<near.length?near[n]:near.at(-1)+(reach-near.at(-1))*((n-near.length+1)/(RIDGE_POINTS-near.length))**1.8;
    let to=at(path[Math.min(i+1,path.length-1)]),step=Math.hypot(to.x-from.x,to.y-from.y);
    while(gone+step<d&&i<path.length-2){gone+=step;from=to;to=at(path[++i+1]);step=Math.hypot(to.x-from.x,to.y-from.y);}
    const t=limit((d-gone)/Math.max(1e-6,step)),a=path[i],b=path[i+1];
    const x=mix(from.x,to.x,t),y=mix(from.y,to.y,t),age=time-mix(a.t,b.t,t);
    const speed=mix(a.speed,b.speed,t),fast=speed/Math.sqrt(G*beam);
    // What is left of it: none past the start of her track or at the far end.
    const kept=gone+step>=d&&n<RIDGE_POINTS-1?1:0;
    const full=ridgeHeight(model,speed)*kept,wave=full*Math.exp(-age/45);
    const u=d/ridgeHump(beam,speed);
    // The hollow, the hump where the sides meet, and a low tail after it. Flat
    // out the middle lies low and the walls are what is seen.
    const middle=1-.4*smooth(1.4,3.4,fast);
    const hump=.65*u*u*Math.exp(2*(1-u)),tail=.3*smooth(.6,2,u)/(1+(d/(9*beam))**1.2);
    const centre=wave*(middle*Math.max(hump,tail)-.45*Math.exp(-4*u*u));
    const crest=1.4*beam,fall=Math.max(1/(1+(Math.max(0,d-crest)/(9*beam))**1.3),.3/(1+d/(50*beam)));
    const wall=.8*wave*smooth(0,crest,d)*fall;
    // How hard she was turning there, in g, over nought to starboard: the wall
    // on the other side, the outer one, grows and the inner one sinks.
    const turn=(a.forwardX*b.forwardY-a.forwardY*b.forwardX)/Math.max(.05,a.t-b.t);
    const pull=limit(turn*speed/G,-1,1),lean=smooth(.06,.3,Math.abs(pull));
    const outer=Math.min(1.9,wall*(1+1.7*lean)),inner=wall*(1-.6*lean);
    // In a turn the walls stay by the track, which bends them itself.
    const spread=mix(ridgeSpread(speed),1.1*(root.TackFastWater?.wakeSlope(speed,model.referenceWaterline??length*.91)??.2),lean);
    const wide=beam*.28+.016*d,off=beam*mix(.3,.75,lean)+d*spread;
    // White on top for a while, lace for longer, and the smooth lane longest.
    const made=smooth(.75,1.25,fast)*kept;
    const white=.97*made*Math.exp(-age/30)*(.5+.5*smooth(0,.8*beam,d));
    const old=.85*made*Math.exp(-age/75),slick=made*Math.exp(-age/200);
    // Counted from a start that wraps where all the waves along it do.
    const odo=mix(a.odo??0,b.odo??0,t),first=points[0];
    const arc=first?first.arc-(first.odo-odo):odo%(200*Math.PI);
    points.push({x,y,d,centre,wide,odo,arc,off,port:pull>0?outer:inner,star:pull>0?inner:outer,white,old,slick});
    high=Math.max(high,wall,Math.abs(centre),slick*.1);
  }
  if(high<=.02)return null;
  const strips=[];
  const boxes=Array.from({length:RIDGE_BOXES},(_,c)=>{
    const box=[Infinity,Infinity,-Infinity,-Infinity],run=points.slice(c*RIDGE_RUN,(c+1)*RIDGE_RUN+1);
    const head=run[0],cx=run.at(-1).x-head.x,cy=run.at(-1).y-head.y,len=Math.hypot(cx,cy);
    let reach=0,sag=0;
    for(const p of run){
      // Only the outer side of a turn throws its white far out.
      const turned=limit(Math.max(p.port,p.star)/Math.max(.02,Math.min(p.port,p.star))-1),far=p.off+(4.5+5*turned)*p.wide+1;
      box[0]=Math.min(box[0],p.x-far);box[1]=Math.min(box[1],-p.y-far);box[2]=Math.max(box[2],p.x+far);box[3]=Math.max(box[3],-p.y+far);
      reach=Math.max(reach,far);if(len>.01)sag=Math.max(sag,Math.abs((p.x-head.x)*cy-(p.y-head.y)*cx)/len);
    }
    strips.push(len>.01?reach+sag:1e6);
    return box;
  });
  return {state:fx.state,points,boxes,strips};
}
// The shader's ridgeShape, for what reads the drawn height in the program.
function ridgeShape({points,boxes},x,z){
  let least=Infinity,near=-1,part=0;
  boxes.forEach((box,c)=>{
    if(x<box[0]||z<box[1]||x>box[2]||z>box[3])return;
    for(let i=c*RIDGE_RUN;i<(c+1)*RIDGE_RUN;i++){
      const a=points[i],b=points[i+1],abx=b.x-a.x,abz=a.y-b.y,apx=x-a.x,apz=z+a.y;
      const t=limit((apx*abx+apz*abz)/Math.max(1e-4,abx*abx+abz*abz)),q=(apx-abx*t)**2+(apz-abz*t)**2;
      if(q<least){least=q;near=i;part=t;}
    }
  });
  if(near<0)return 0;
  const a=points[near],b=points[near+1],abx=b.x-a.x,abz=a.y-b.y,len=Math.max(1e-3,Math.hypot(abx,abz)),tx=abx/len,tz=abz/len;
  const rx=x-a.x-abx*part,rz=z+a.y-abz*part,of=k=>mix(a[k],b[k],part);
  const centre=of('centre'),wide=Math.max(.1,of('wide')),arc=of('arc'),off=of('off');
  let y=-rx*tz+rz*tx,past=1;
  if(near===0&&part<=0||near===RIDGE_POINTS-2&&part>=1){const along=rx*tx+rz*tz,w=Math.max(.1,a.wide);past=Math.exp(-along*along/(w*w));}
  else if(part<=0||part>=1)y=(y<0?-1:1)*Math.hypot(rx,rz);
  const yy=y-.14*wide*Math.sin(arc*.83)-.07*wide*Math.sin(arc*2.17+1.3),s=yy<0?-1:1;
  const side=of(s>0?'port':'star'),other=of(s>0?'star':'port'),broad=1+1.6*limit(side/Math.max(other,.02)-1);
  const u=Math.abs(yy)-off-.34*Math.sin(arc*1.07+s*2)-.16*Math.sin(arc*2.9+s),v=u/(u<0?.8*wide:2*wide*broad),w=u/(.3*wide);
  const middle=1+.22*Math.sin(arc*1.71+.4)+.16*Math.sin(arc*3.1+1.9);
  const lump=1+.28*Math.sin(arc*1.31+.6+1.9*s)+.2*Math.sin(arc*2.73+2.1-s),dip=(u+1.5*wide)/(.8*wide);
  const root=wide*(2.5-1.4*smooth(1,6,off/wide));
  const hump=centre*Math.exp(-yy*yy/(root*root)*1.3)*(centre>0?middle:1),wall=side*lump*(.76*Math.exp(-v*v)+.24*Math.exp(-w*w));
  const torn=.24*(1-smooth(2.5,7,off/wide)),chop=torn*Math.sin(arc*4.7+yy*3.3)*Math.sin(arc*3.1-yy*4.6);
  const row=u>0&&broad>1?.2*side*limit((broad-1)/1.6)*Math.sin(2.2*u/wide)*Math.exp(-.5*v*v):0;
  return (hump+wall+row-.2*side*Math.exp(-dip*dip)+(Math.max(hump,0)+wall)*chop)*past;
}

// The boats that pull a surf wave now (simulation/wakes.js).
function surfs(water){
  const list=[];
  for(const state of water?.main?[water.main,...(water.peers||[])]:[]){
    if(list.length===SURFS)break;
    if(list.length&&state===water.main)continue;
    const wave=root.SailingWakes?.surfOf(state);
    if(wave)list.push(wave);
  }
  return list;
}
// What the surf wave looks like at a place, only for the picture of the sea:
// face (the clean wall of water the daylight shines through), lip (the white,
// aerated band on top and down the back), zone (the sea's own froth is kept off
// there) and thin (1 under the lip, 0 at the foot, where the wall is thick).
const surfLookShader=`
${ridgeTrack}
// What lies white and smooth on the ridge behind a motor boat, and for long
// after: fresh white on the crests and the hump, old lace between and outside
// them, the smooth lane, and the clean face inside each wall.
uniform vec4 ridgeFoam[${RIDGES*RIDGE_POINTS}];uniform float ridgeFine;
// Where along the water and how far out the ridge was last found, for the
// grain of its foam, which lies in threads along the way she went.
vec2 ridgeRun;
// x: solid white, y: thin lace, z: the smooth lane, w: dark, clear water.
vec4 ridgeLook(vec2 p){
  vec4 look=vec4(0.);ridgeRun=vec2(0.);float most=0.;
  for(int n=0;n<${RIDGES};n++){
    if(n>=ridgeCount)break;
    int near;float part,y,past;vec2 way;
    if(!ridgeNear(n,p,near,part,y,past,way))continue;
    float wide=max(.1,mix(ridgeAt[near].w,ridgeAt[near+1].w,part)),arc=mix(ridgeSide[near].x,ridgeSide[near+1].x,part),
      off=mix(ridgeSide[near].y,ridgeSide[near+1].y,part);
    float yy=y-.14*wide*sin(arc*.83)-.07*wide*sin(arc*2.17+1.3),s=yy<0.?-1.:1.;
    if(abs(yy)>off+10.*wide)continue;
    vec3 laid=mix(ridgeFoam[near].xyz,ridgeFoam[near+1].xyz,part)*past;
    if(laid.x+laid.y+laid.z<.01)continue;
    float port=mix(ridgeSide[near].z,ridgeSide[near+1].z,part),star=mix(ridgeSide[near].w,ridgeSide[near+1].w,part),
      side=s>0.?port:star,turned=clamp(side/max(s>0.?star:port,.02)-1.,0.,1.);
    float u=abs(yy)-off-.34*sin(arc*1.07+s*2.)-.16*sin(arc*2.9+s),v=u/(u<0.?.8*wide:2.*wide*(1.+1.6*turned));
    float tear=.8+.2*sin(arc*3.7+yy*2.3)*sin(arc*1.9-yy*3.1);
    float high=smoothstep(.04,.4,side),crest=high*smoothstep(-.95,-.2,v)*(1.-smoothstep(.2,1.1,v));
    // The white in the middle thins once the walls are far out: they are what is seen.
    float root=wide*(2.5-1.4*smoothstep(1.,6.,off/wide)),middle=exp(-yy*yy/(root*root*.9))*(1.-.25*smoothstep(3.5,10.,off/wide));
    float skirt=(1.-smoothstep(1.4,4.2,v))*smoothstep(0.,.6,v);
    float white=laid.x*tear*max(.9*crest,.78*middle);
    if(white+laid.y*high>most){most=white+laid.y*high;ridgeRun=vec2(arc,yy+turned*(.7*sin(arc*1.3+yy*.9)+.4*sin(arc*2.9-yy*2.1)));}
    look.x=max(look.x,white);
    look.y=max(look.y,laid.y*tear*max(.55*middle,.6*high*skirt));
    // The fine detail is left out on the lowest level; the field is the same.
    if(ridgeFine>.5){
      // Between the walls a few thin threads of foam, and past the crest ragged fingers.
      float inside=1.-smoothstep(off*.75,off,abs(yy));
      float line=exp(-pow((abs(yy)-.55*off)/(.3*wide),2.));
      float finger=max(0.,sin(arc*.93+2.*s)*sin(arc*2.3+yy*1.4));
      look.y=max(look.y,laid.y*high*max(.22*inside+.3*line*inside,finger*smoothstep(0.,1.,v)*(1.-smoothstep(2.,4.2,v))));
      // In a turn the outer side is one broad sheet of white, out over its wall.
      look.x=max(look.x,min(.8,laid.x)*tear*turned*high*(1.-smoothstep(.5,1.6,v)));
      look.y=max(look.y,laid.y*tear*turned*high*(1.-smoothstep(1.2,2.4,v)));
    }
    // Out over the outer side of a turn the white lies in rows with darker water between.
    if(u>0.&&turned>0.){float row=1.-.38*turned*smoothstep(.1,-.9,sin(2.2*u/wide+.9*sin(arc*.23)+.5*sin(arc*1.7+yy)));look.x*=row;look.y*=row;}
    look.z=max(look.z,laid.z*(1.-smoothstep(off*.7,off+1.5*wide,abs(yy))));
    // The face inside each wall and the water on to the middle stand dark.
    float gap=smoothstep(.55*root,1.5*root,abs(yy))*(1.-smoothstep(-1.4,-.5,v));
    look.w=max(look.w,past*smoothstep(.15,.6,side)*max(gap,smoothstep(-2.4,-1.4,v)*(1.-smoothstep(-.8,-.2,v))));
  }
  return look;
}
uniform int surfCount;uniform vec4 surfAt[${SURFS}],surfSize[${SURFS}];
vec4 surfLook(vec2 p){
  vec4 look=vec4(0.);
  for(int i=0;i<${SURFS};i++){
    if(i>=surfCount)break;
    vec4 at=surfAt[i],size=surfSize[i];vec2 rel=p-at.xy;
    float d=-dot(rel,at.zw),lat=rel.y*at.z-rel.x*at.w,half_=size.x;
    if(d<0.||d>30.||abs(lat)>half_+5.+.45*d)continue;
    float tall=smoothstep(.25,1.,size.y),towed=smoothstep(.25,.9,size.z),fade=max(d-4.,0.),late=max(d-4.,0.);
    for(int j=0;j<2;j++){
      float one=j==0?-1.:1.,across=lat*one,q=across-(.85*half_+.29*d);
      float share=size.w==0.?.75:one*size.w>0.?1.:.2,clean=step(.5,share);
      float tear=.5+.5*sin(d*3.1+lat*2.3-time*6.)*sin(lat*4.7-d*1.9+time*4.3);
      float wall=clean*tall*smoothstep(0.,1.4,d)*exp(-fade*fade/70.);
      float face=wall*smoothstep(-2.2,-1.2,q)*(1.-smoothstep(.8,1.7,q));
      // From just behind the edge of the lip, wider the further aft.
      float back=.55+.07*d;
      float lip=tall*(clean+.3*(1.-clean)*tear)*smoothstep(.6,2.,d)*exp(-fade*fade/130.)
        *smoothstep(-.16-.008*d,.06,q+.07*(tear-.5))*(1.-smoothstep(back,back+.55,q+.3*(tear-.5)));
      float t=across-(.8*half_+.34*d);
      lip=max(lip,.7*towed*smoothstep(.5,2.,d)*exp(-late*late/81.)*exp(-t*t/.18)*(.6+.4*tear));
      float zone=wall*smoothstep(-2.6,-1.6,q)*(1.-smoothstep(2.,2.8,q));
      if(face>look.x)look.w=exp(-max(-q,0.)/.75);
      look.xyz=max(look.xyz,vec3(face,lip,zone));
    }
  }
  return look;
}
`;
// The shader's surfShape, for what reads the drawn height in the program.
const surfShape=(wave,time,x,z)=>root.SailingWakes.surfShape(wave,time,x,z);

// A small inflatable is too narrow for the shared water grid, so the water
// round her is laid as short stretches of wave. Positions are metres: x forward,
// z to the side.
function skiffWaves(model,time,way,planing=0,running=true){
  const run=smooth(.6,3.2,way),waves=[];
  if(run<=0)return waves;
  const L=model.length,half=model.beam/2,high=.15*run*(1-.4*planing),back=.22*L*planing;
  waves.push({x:.47*L-back,z:0,amplitude:high,len:.7,width:.85,angle:0});
  for(const side of [-1,1])for(const [x,out,share,len] of [[.20,.22,1,1.15],[-.14,.34,-.75,1.2],[-.52,.55,.75,1.25]])
    waves.push({x:x*L-back,z:side*(half+out),amplitude:high*share,len,width:.66,angle:side*.34});
  // No two humps of the boil behind the motor are alike, and none stands still.
  const transom=-.48*model.length;
  for(let i=0;running&&i<4;i++){
    const beat=Math.sin(time*(8.3+2.9*i)+1.7*i)*.6+Math.sin(time*(13.1-1.3*i)+4.2*i)*.4;
    waves.push({x:transom-.45-.6*i,z:.30*Math.sin(time*(5.3+1.9*i)+2.1*i),amplitude:run*(.03+.085*beat)*(1-.17*i),len:.62,width:.55,angle:0});
  }
  return waves;
}

class HullWater {
  constructor(scene){
    this.scene=scene;const T=this.T=scene.T;
    const vectors=n=>Array.from({length:n},()=>new T.Vector4());
    this.target=new T.WebGLRenderTarget(640,360,{depthBuffer:true,magFilter:T.LinearFilter,minFilter:T.LinearMipmapLinearFilter});
    this.target.texture.generateMipmaps=true;
    this.mirror=new T.PerspectiveCamera();this.mirror.layers.set(reflectLayer);
    this.mirrorClip=[new T.Plane(new T.Vector3(0,1,0),.025)];
    this.clear=new T.Color();this.look=new T.Vector3();
    this.actors=new Map();this.lastReflection=-Infinity;
    this.drawnMatrix=new T.Matrix4();this.shift=new T.Matrix4();
    const layers=new URLSearchParams(root.location.search).get('vandlag');
    this.layers=new Set(layers?.split(',')||[]);
    this.uniforms={
      contactWaveCount:{value:0},wakeBreak:{value:.085},contactWaveBounds:{value:new T.Vector4()},contactCentres:{value:vectors(MAX_WAVES)},contactShapes:{value:vectors(MAX_WAVES)},contactWake:{value:Array.from({length:MAX_WAVES},()=>new T.Vector3())},
      contactWindowCount:{value:0},contactWindowBounds:{value:new T.Vector4()},contactWindows:{value:vectors(MAX_WINDOWS)},
      boatReflection:{value:this.target.texture},boatReflectionMatrix:{value:new T.Matrix4()},boatReflectionEnabled:{value:0},boatReflectionHeight:{value:0}
    };
    const field=new T.DataTexture(new Uint16Array(128*128*4),128,128,T.RGBAFormat,T.HalfFloatType);
    field.minFilter=field.magFilter=T.LinearFilter;field.generateMipmaps=false;
    this.uniforms.hullField={value:field};this.uniforms.hullFieldBox={value:new T.Vector4()};
    this.uniforms.sternChurn={value:new T.Vector4()};this.uniforms.sternChurnSize={value:new T.Vector3()};
    this.fieldStep=-1;
    this.sterns=[];this.near=[];this.surfs=[];this.ridges=[];
    Object.assign(this.uniforms,{ridgeCount:{value:0},ridgeBox:{value:vectors(RIDGES*RIDGE_BOXES)},ridgeAt:{value:vectors(RIDGES*RIDGE_POINTS)},ridgeSide:{value:vectors(RIDGES*RIDGE_POINTS)},ridgeFine:{value:1},ridgeStrip:{value:vectors(Math.ceil(RIDGES*RIDGE_BOXES/4))},ridgeFoam:{value:vectors(RIDGES*RIDGE_POINTS)}});
    Object.assign(this.uniforms,{hullNearCount:{value:0},hullNearAt:{value:vectors(NEAR)},hullNearPlan:{value:vectors(NEAR)},hullNearCap:{value:Array.from({length:NEAR},()=>new T.Vector2())}});
    Object.assign(this.uniforms,{sternCount:{value:0},sternTime:{value:0},sternAt:{value:vectors(STERNS)},sternSize:{value:vectors(STERNS)},sternKeep:{value:new Array(STERNS).fill(0)}});
    Object.assign(this.uniforms,{surfCount:{value:0},surfAt:{value:vectors(SURFS)},surfSize:{value:vectors(SURFS)}});
    // The harbours' moored boats ride the same water.
    root.SailingHullWater.field={hullField:this.uniforms.hullField,hullFieldBox:this.uniforms.hullFieldBox};
    this.texture=foamTexture(T);
    scene.hemi.layers.enable(reflectLayer);scene.sun.layers.enable(reflectLayer);
  }

  bind(actor){
    if(actor.boatRoot===actor.hullWaterBound)return;
    actor.hullWaterBound=actor.boatRoot;
    const T=this.T,wet={plane:{value:new T.Vector4()},film:{value:new T.Vector4()},active:{value:0},
      wetLine:{value:Array.from({length:WET_STATIONS/2},()=>new T.Vector4())},frame:{value:Array.from({length:3},()=>new T.Vector4())},hull:{value:new T.Vector3(1,0,0)},
      bounds:{value:new T.Vector4()},basis:{value:new T.Vector2(1,0)},datum:{value:0},sampled:{value:0},surface:{value:null},resolution:{value:new T.Vector2()}};
    actor.hullWetUniforms=wet;
    const surface=actor.laserHullSurfaces||[actor.hullMesh,...(actor.catHulls||[]).map(h=>h.shell)];
    const optical=[...surface,actor.daggerboard,actor.keel];
    for(const part of [actor.rudder,...Object.values(actor.catRudders||{}),actor.rudderElevator,...Object.values(actor.foilVisuals||{}).flatMap(v=>[v.arm,v.group,v.root,v.wing,v.strut])]){
      part?.traverse?.(node=>{if(node.isMesh)optical.push(node);});
    }
    for(const node of [actor.hullMesh,...surface,actor.sailMesh,actor.sailSkinMesh,actor.jibMesh,actor.wingMain,actor.wingFlap]){
      if(node?.isMesh&&!node.userData.unmirrored)node.layers.enable(reflectLayer);
    }
    this.lid(actor);
    // Low on the water the whole ship is mirrored, not only the topsides.
    if(actor.isMotor)actor.hull.traverse(node=>{if(node.isMesh&&!node.material.transparent&&!node.userData.unmirrored)node.layers.enable(reflectLayer);});
    const materials=new Set(optical.filter(Boolean).map(node=>node.material)),sea=this.scene.waterUniforms;
    for(const material of materials){
      if(!material?.isMeshStandardMaterial)continue;
      material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{hullWaterPlane:wet.plane,hullWetFilm:wet.film,hullWaterActive:wet.active,
          hullSurface:wet.surface,hullResolution:wet.resolution,hullSurfaceBounds:wet.bounds,hullSurfaceBasis:wet.basis,hullSeaDatum:wet.datum,hullSurfaceSampled:wet.sampled,hullWetLine:wet.wetLine,hullFrame:wet.frame,hullLength:wet.hull,
          hullSunDir:sea.sunDir,hullSunTint:sea.sunTint,hullSunStrength:sea.sunStrength,hullTime:sea.time,hullDetail:sea.waterDetail,hullRipples:sea.rippleNormals});
        shader.vertexShader='varying vec3 contactWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
          `#include <project_vertex>
          vec4 contactAt=vec4(transformed,1.);
          #ifdef USE_INSTANCING
          contactAt=instanceMatrix*contactAt;
          #endif
          contactWorld=(modelMatrix*contactAt).xyz;`);
        shader.fragmentShader=`
          uniform vec4 hullWaterPlane,hullWetFilm,hullSurfaceBounds;
          uniform vec2 hullSurfaceBasis,hullResolution;
          uniform float hullWaterActive,hullSeaDatum,hullSurfaceSampled;
          uniform sampler2D hullSurface;
          uniform vec4 hullWetLine[${WET_STATIONS/2}],hullFrame[3];
          uniform vec3 hullLength,hullSunDir,hullSunTint;uniform float hullSunStrength,hullTime,hullDetail;uniform sampler2D hullRipples;
          float wetLineAt(int side,float along){
            float at=clamp(along,0.,1.)*${WET_STATIONS-1}.,level=0.;
            // One smooth line through the stations of this side.
            for(int i=0;i<${WET_STATIONS};i++){float w=max(0.,1.-abs(at-float(i)));if(w>0.){int k=i+side*${WET_STATIONS};level+=w*hullWetLine[k/4][k-(k/4)*4];}}
            return level;
          }
          varying vec3 contactWorld;
        `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          float waterHeight=dot(hullWaterPlane.xyz,contactWorld)+hullWaterPlane.w;
          vec2 delta=contactWorld.xz-hullSurfaceBounds.xy;
          vec2 starboard=vec2(-hullSurfaceBasis.y,hullSurfaceBasis.x);
          vec2 uv=.5+vec2(dot(delta,hullSurfaceBasis),dot(delta,starboard))*hullSurfaceBounds.zw;
          if(hullSurfaceSampled>.5&&all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)))){
            vec2 encoded=texture2D(hullSurface,(uv*(hullResolution-1.)+.5)/hullResolution).rg;
            waterHeight=contactWorld.y-hullSeaDatum-${SURFACE_RANGE}.*(dot(encoded,vec2(256./257.,1./257.))-.5);
          }
          float side=smoothstep(.43,.57,uv.y),along=smoothstep(.27,.73,uv.x);
          float filmHeight=mix(mix(hullWetFilm.x,hullWetFilm.y,side),mix(hullWetFilm.z,hullWetFilm.w,side),along);
          float wetFilm=hullWaterActive*(1.-smoothstep(.012,filmHeight+.037,waterHeight))*smoothstep(-.10,-.012,waterHeight);
          if(hullSurfaceSampled>.5){
            // Planking the sea has just left is still wet. The line belongs to
            // the hull, so it stays where a wave reached and dries from the top.
            vec3 body=vec3(dot(hullFrame[0],vec4(contactWorld,1.)),dot(hullFrame[1],vec4(contactWorld,1.)),dot(hullFrame[2],vec4(contactWorld,1.)));
            float line=wetLineAt(body.z<0.?0:1,body.x*hullLength.x+.5);
            float runs=.010*sin(body.x*5.3+2.*sin(body.x*2.1))+.006*sin(body.x*31.+3.*sin(body.x*7.7));
            wetFilm=max(wetFilm,.55*hullWaterActive*(1.-smoothstep(-.05,.05,body.y+runs-line))*smoothstep(-.10,-.012,waterHeight));
          }
          roughnessFactor=mix(roughnessFactor,max(.11,roughnessFactor*.53),wetFilm*.78);
        `).replace('#include <opaque_fragment>',`
          float submerged=hullWaterActive*smoothstep(.009,.77,-waterHeight);
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(.33,.57,.63)+vec3(.005,.012,.015),submerged*.72);
          outgoingLight*=1.-.20*wetFilm;
          // The sea throws the sun up along the side in a moving net of light.
          // It is the sun mirrored (Fresnel) and gathered by the small waves, so
          // it is faint at noon and strong when the sun stands low.
          if(hullWaterActive>.5&&hullDetail>.6&&hullSunStrength>.08&&waterHeight>0.&&waterHeight<4.){
            float low=max(.09,hullSunDir.y);
            vec3 outward=inverseTransformDirection(normal,viewMatrix);
            float facing=max(0.,dot(outward,vec3(hullSunDir.x,-hullSunDir.y,hullSunDir.z)));
            if(facing>.02){
              // Where on the water this light came from.
              vec2 source=contactWorld.xz+hullSunDir.xz/low*min(waterHeight,1.6);
              float net=texture2D(hullRipples,source/3.4+vec2(hullTime*.061,.0)).w+texture2D(hullRipples,source.yx/2.5-vec2(hullTime*.047,.3)).w;
              float fine=pow(max(0.,1.-2.6*abs(net-1.)),3.)*2.6;
              outgoingLight+=diffuseColor.rgb*hullSunTint*(.99*hullSunStrength*facing*(.02+.98*pow(1.-hullSunDir.y,5.))*1.7
                *mix(fine,1.,smoothstep(.4,3.2,waterHeight))*(1.-smoothstep(2.2,4.,waterHeight)));
            }
          }
          // Dark, wet planks right above the water, where little light comes in.
          outgoingLight*=1.-.34*hullWaterActive*exp(-max(0.,waterHeight)/.085)*step(0.,waterHeight);
          #include <opaque_fragment>
        `);
      };
      material.customProgramCacheKey=()=>'local-hull-water-film';
      material.needsUpdate=true;
    }
    actor.drawPartsTogether?.(optical);
  }

  // The mirror looks up from under the water, where its clipping takes the
  // bottom away, and would see what lies inside an open hull as a red or dark
  // shape in the water. A lid that only the mirror has stands low inside each
  // hull, under whatever lies in her. It is painted as dark as a hull's shaded
  // underside: left unpainted it was a hole in the mirrored picture, and the sky
  // showed in the water between a boat at rest and her own reflection.
  lid(actor){
    const T=this.T,m=actor.model,q=m.hullSections;
    if(!actor.hull||!q)return;
    actor.hull.getObjectByName('mirror-lid')?.removeFromParent();
    const position=[],index=[],y=0;
    for(const off of m.hullOffsets||[0]){
      const first=position.length/3;
      q.forEach(([x,w])=>position.push(x,y,off-.85*w,x,y,off+.85*w));
      for(let i=0;i<q.length-1;i++){const a=first+2*i;index.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);
    const lid=new T.Mesh(g,new T.MeshBasicMaterial({color:'#1b2428',side:T.DoubleSide}));
    lid.name='mirror-lid';lid.layers.set(reflectLayer);lid.renderOrder=-10;actor.hull.add(lid);
  }

  // Hand the drawing the water that the hulls are sailing in.
  publishField(){
    const water=root.SailingWater?.current,box=this.uniforms.hullFieldBox.value,map=this.uniforms.hullField.value;
    this.sterns=this.layers.has('haekhul')?[]:transoms(water,this.actors);
    this.uniforms.sternCount.value=this.sterns.length;this.uniforms.sternTime.value=(water?.main?.time??0)%600;
    this.near=this.layers.has('taetvand')?[]:hullsNear(water);
    this.uniforms.hullNearCount.value=this.near.length;
    this.near.forEach(({at,plan,cap},i)=>{this.uniforms.hullNearAt.value[i].set(...at);this.uniforms.hullNearPlan.value[i].set(...plan);this.uniforms.hullNearCap.value[i].set(...cap);});
    this.sterns.forEach(({at,size,keep},i)=>{this.uniforms.sternKeep.value[i]=keep;this.uniforms.sternAt.value[i].set(...at);this.uniforms.sternSize.value[i].set(...size);});
    this.surfs=this.layers.has('lokale-boelger')?[]:surfs(water);
    this.uniforms.surfCount.value=this.surfs.length;
    this.surfs.forEach(({at,size},i)=>{this.uniforms.surfAt.value[i].set(...at);this.uniforms.surfSize.value[i].set(...size);});
    const stern=this.layers.has('lokale-boelger')?null:sternOf(water),size3=this.uniforms.sternChurnSize.value;
    size3.set(stern?.length??0,stern?.beam??0,stern?.strength??0);
    // The scene's z runs south.
    if(stern)this.uniforms.sternChurn.value.set(stern.x,-stern.y,stern.cos,-stern.sin);
    if(!water||water.i0===null||this.layers.has('lokale-boelger')||!(water.own.live||water.others.live||water.past.live||water.wave)){box.w=0;this.fieldStep=-1;return;}
    const {cell,size,i0,j0}=water;
    const late=water.lag;
    if(this.fieldStep===water.steps&&this.fieldWater===water&&box.w){box.x=i0*cell+late.x;box.y=j0*cell+late.y;return;}
    this.fieldStep=water.steps;this.fieldWater=water;
    const half=this.T.DataUtils?.toHalfFloat,data=map.image.data,fields=[water.own,water.others,water.past].filter(f=>f.live);
    if(!half)return;
    const height=this.fieldHeights??=new Float32Array(size*size),every=this.fieldAll??=new Float32Array(size*size);height.fill(0);every.fill(0);
    for(const f of fields){
      const [x0,y0,x1,y1]=f.live;
      for(let j=y0;j<=y1;j++)for(let i=x0,k=j*size+x0;i<=x1;i++,k++){
        let h=f.eta[k]+f.press[k]+f.lift[k];
        // Her own waves, also those just left behind her.
        if(stern&&f!==water.others)h*=1-sternShare(stern,(i0+i)*cell+late.x,(j0+j)*cell+late.y);
        every[k]+=h;if(!f.tracked)height[k]+=h;
      }
    }
    // The following wave is not in any field.
    if(water.wave)for(let j=1;j<size-1;j++)for(let i=1,k=j*size+1;i<size-1;i++,k++){const h=water.followAt((i0+i)*cell+late.x,(j0+j)*cell+late.y);height[k]+=h;every[k]+=h;}
    // The surf wave astern of a fast boat also rocks the moored boats she passes.
    for(const wave of this.surfs){
      const reach=Math.ceil((28+wave.size[0])/cell),ci=Math.round((wave.at[0]-late.x)/cell)-i0,cj=Math.round((-wave.at[1]-late.y)/cell)-j0;
      for(let j=Math.max(1,cj-reach);j<=Math.min(size-2,cj+reach);j++)for(let i=Math.max(1,ci-reach);i<=Math.min(size-2,ci+reach);i++)
        every[j*size+i]+=surfShape(wave,this.uniforms.sternTime.value,(i0+i)*cell+late.x,-((j0+j)*cell+late.y));
    }
    for(let j=1;j<size-1;j++)for(let i=1,k=j*size+1;i<size-1;i++,k++){
      data[k*4]=half(height[k]);data[k*4+3]=half(every[k]);
      data[k*4+1]=half((height[k+1]-height[k-1])/(2*cell));
      // The scene's z runs south.
      data[k*4+2]=half((height[k-size]-height[k+size])/(2*cell));
    }
    map.needsUpdate=true;
    box.set(i0*cell+late.x,j0*cell+late.y,1/cell,1);
  }

  contactHeight(x,y){
    // The drawing fades the hulls' water out at the rim of its grid, and so does this.
    const water=root.SailingWater?.current;let hulls=water?.drawnAt(x,y)??0;
    if(hulls){const u=x/water.cell-water.i0,v=y/water.cell-water.j0;hulls*=smooth(0,8,Math.min(u,v,127-u,127-v))*(1-sternShare(sternOf(water),x,y));}
    let height=heldNear(this.near,hulls+this.packetHeight(x,y),x,-y);
    for(const stern of this.sterns){const [t,w]=sternShape(stern,this.uniforms.sternTime.value,x,-y);height=height*(1-w)+t;}
    for(const ridge of this.ridges)height+=ridgeShape(ridge,x,-y);
    for(const wave of this.surfs)height+=surfShape(wave,this.uniforms.sternTime.value,x,-y);
    return height;
  }

  packetHeight(x,y){
    const u=this.uniforms,b=u.contactWaveBounds.value,z=-y;
    if(x<b.x||x>b.z||z<b.y||z>b.w)return 0;
    let height=0;
    for(let i=0;i<u.contactWaveCount.value;i++){
      const c=u.contactCentres.value[i],s=u.contactShapes.value[i],wake=u.contactWake.value[i];
      const dx=x-c.x,dz=z-c.y,along=(dx*c.z+dz*c.w)/s.y,across=(-dx*c.w+dz*c.z)/s.z;
      const r=along*along+across*across;
      if(r>=1)continue;
      height+=s.x*(1-r)**2*(wake.z>0?Math.cos(dx*wake.x+dz*wake.y+s.w+wake.z*across*across)
        :Math.sin(1.63+4.4*along+5.5*(Math.sqrt(across*across+.024)-.155)-s.w));
    }
    return height/(1+.8*Math.abs(height));
  }

  updateSurface(fx){
    const {actor,state:s,env}=fx,wet=actor.hullWetUniforms,m=actor.model;
    const P=this.scene.P,{fx:fxAxis,fy:fyAxis,rx,ry}=P.axes(s.theta);
    // All texels share the same sea state and time, including on a remote boat.
    const heightAt=P.waterForInstant(s.time,env)?.height??P.waveHeightAt;
    const length=m.length*1.19+1.15,width=(actor.isCat?Math.max(...m.hullOffsets.map(Math.abs))*2+(m.hullBeam??m.beam):m.beam)+1.12;
    // Only the visual wet line is resampled. Keep the full grid on long
    // and wide hulls, where a texel would otherwise span a short wave.
    const spacing=this.scene.graphicsProfile?.filmSpacing;
    const columns=spacing?Math.min(SURFACE_COLUMNS,2*Math.ceil(length/(2*spacing))+1):SURFACE_COLUMNS;
    const rows=spacing?Math.min(SURFACE_ROWS,2*Math.ceil(width/(2*spacing))+1):SURFACE_ROWS;
    if(wet.surface.value?.image.width!==columns||wet.surface.value.image.height!==rows){
      wet.surface.value?.dispose();
      wet.resolution.value.set(columns,rows);
      const T=this.T,map=new T.DataTexture(new Uint8Array(columns*rows*4),columns,rows,T.RGBAFormat);
      map.minFilter=map.magFilter=T.LinearFilter;map.generateMipmaps=false;
      wet.surface.value=map;
    }
    const map=wet.surface.value,bytes=map.image.data,datum=s.heave||0;
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const f=(i/(columns-1)-.5)*length,r=(j/(rows-1)-.5)*width;
      const x=s.x+f*fxAxis+r*rx,y=s.y+f*fyAxis+r*ry;
      const surface=heightAt(x,y,s.time,env)+this.contactHeight(x,y);
      const value=Math.round(65535*limit(.5+(surface-datum)/SURFACE_RANGE));
      const k=(j*columns+i)*4;
      bytes[k]=value>>8;bytes[k+1]=value&255;
    }
    wet.bounds.value.set(s.x,-s.y,1/length,1/width);
    wet.datum.value=datum;wet.basis.value.set(fxAxis,-fyAxis);wet.sampled.value=1;
    map.needsUpdate=true;
    if(wet.wetLine)this.updateWetLine(fx);
  }

  // How high up the planking is wet, along each side, in the hull's own height.
  // Water and spray raise it at once; it runs off and dries in some seconds.
  updateWetLine(fx){
    const {actor,state:s}=fx,m=actor.model,P=this.scene.P,wet=actor.hullWetUniforms;
    const at=(x,y,z)=>P.bodyPoint(s,{x,y,z}),o=at(0,0,0);
    [at(1,0,0),at(0,1,0),at(0,0,1)].forEach((p,i)=>{
      const x=p.x-o.x,y=p.z-o.z,z=-(p.y-o.y);
      wet.frame.value[i].set(x,y,z,-(x*o.x+y*o.z-z*o.y));
    });
    wet.hull.value.set(1/m.length,0,0);
    const since=s.time-(fx.wetTime??-Infinity),first=!(since<1);fx.wetTime=s.time;
    const lines=fx.wetLine??=new Float64Array(WET_STATIONS*2),up=wet.frame.value[1].y;
    for(let side=0;side<2;side++)for(let i=0;i<WET_STATIONS;i++){
      const k=side*WET_STATIONS+i,x=(i/(WET_STATIONS-1)-.5)*m.length*.96;
      const z=(side?1:-1)*(actor.isCat?Math.max(...m.hullOffsets):actor.halfBeamAt(x)*.97);
      let y=0,sea=null;
      // Down the topside to where the sea stands, in two steps.
      if(up>.35)for(let n=0;n<2;n++){
        const p=at(x,y,z);sea=this.surfaceHeight(actor,p.x,p.y);
        if(sea==null)break;
        y=limit(y+(sea-p.z)/up,-m.hullDepth-.6,m.deckY);
      }
      const thrown=x>-.1*m.length?(fx.thrown?.[side]??0)*.10*Math.min(2,m.deckY):0;
      const now=sea==null?-m.hullDepth-.6:y+(y>-m.hullDepth*.9?.02+thrown:0);
      const kept=first?now:now+(lines[k]-now)*Math.exp(-since/WET_SECONDS);
      lines[k]=Math.max(now,kept);
      wet.wetLine.value[k>>2].setComponent(k&3,lines[k]);
    }
  }

  surfaceHeight(actor,x,y){
    const {bounds,basis,datum,sampled,surface}=actor.hullWetUniforms;
    if(!sampled.value)return null;
    const b=bounds.value,d=basis.value,dx=x-b.x,dz=-y-b.y;
    const {width:columns,height:rows}=surface.value.image;
    const u=(.5+(dx*d.x+dz*d.y)*b.z)*(columns-1);
    const v=(.5+(-dx*d.y+dz*d.x)*b.w)*(rows-1);
    if(u<0||v<0||u>columns-1||v>rows-1)return null;
    const i=Math.min(columns-2,Math.floor(u)),j=Math.min(rows-2,Math.floor(v));
    const bytes=surface.value.image.data,base=(j*columns+i)*4,row=columns*4;
    const read=k=>bytes[k]*256+bytes[k+1],a=u-i,c=v-j;
    return datum.value+SURFACE_RANGE*(mix(mix(read(base),read(base+4),a),mix(read(base+row),read(base+row+4),a),c)/65535-.5);
  }

  track(fx,id,hit,params,s){
    // Below planing a dinghy leaves a narrow line of bubbles, not a white sheet.
    if(fx.actor?.model.kind==='dinghy'){
      const on=smooth(.48,.66,(hit?.speed??0)/Math.sqrt(G*Math.max(4,fx.actor.model.length)));
      params={...params,strength:params.strength*mix(.14,1,on),width:params.width*mix(.55,1,on),life:params.life*mix(.6,1,on)};
    }
    let track=fx.tracks[id];
    if(!track)track=fx.tracks[id]=[];
    const ageLimit=params.life,time=s.time;
    while(track.length&&time-track.at(-1).t>ageLimit)track.pop();
    const from=fx.previous[id];
    if(!hit){fx.previous[id]=null;return track;}
    const to={...hit,...params,t:time};
    if(!from){fx.segment++;to.segment=fx.segment;to.serial=0;track.unshift(to);fx.previous[id]=to;fx.distance[id]=0;return track;}
    // The release point can move aft between the quarter and the transom as the
    // stern lifts. Wait there until the boat has passed it, so the trace never
    // folds back over itself.
    if((to.x-from.x)*(to.dirX??0)+(to.y-from.y)*(to.dirY??0)<0)return track;
    const distance=Math.hypot(to.x-from.x,to.y-from.y),spacing=params.spacing;
    let offset=spacing-(fx.distance[id]||0);
    to.segment=from.segment;
    to.serial=from.serial;
    while(offset<=distance&&track.length<224){
      const t=offset/distance,point={...to};
      for(const key of ['x','y','t','strength','width','speed','dirX','dirY','driftX','driftY','orbitalX','orbitalY','period'])point[key]=mix(from[key]??0,to[key]??0,t);
      if(to.wakeHeight!=null)point.wakeHeight=mix(from.wakeHeight??to.wakeHeight,to.wakeHeight,t);
      point.serial=++to.serial;
      track.unshift(point);offset+=spacing;
    }
    // Bound memory even after a long run, keeping the newest samples.
    if(track.length>216)track.length=216;
    fx.distance[id]=(distance+(fx.distance[id]||0))%spacing;
    fx.previous[id]=to;
    return track;
  }

  // Height of the waves the hull makes now. A wave train of amplitude a holds
  // rho g a²/2 per square metre and is left behind at half the boat speed, so
  // the wave drag from the physics gives a over the width that carries it.
  waveMaking(s,model,way,planing,density,wet){
    const reference=model.referenceWaterline??model.length*.91,froude=way/Math.sqrt(G*reference);
    const heelDrag=1+(model.hullWaveHeelDrag??0)*Math.sin(s.heel)**2,hulls=model.hullOffsets?.length||1;
    const drag=(this.scene.P.hullWaveForce(model,way,froude,(1-planing)**2*heelDrag)*wet+.055*planing*model.mass*G)/hulls;
    const wavelength=2*Math.PI*way*way/G,beam=model.hullBeam??model.beam;
    const width=beam+.7*Math.min(wavelength,1.5*reference);
    const volume=s.hydro?.submergedVolume??model.mass*wet/density;
    const load=limit(volume*density/model.mass,0,1.7);
    // Below hull speed the drag formula fades to nothing, but the pressure
    // round the ends still lifts the surface a share of the velocity head.
    const local=.15*Math.min(way*way/(2*G),.07*reference)*wet*Math.min(1,beam/model.length*4);
    const height=1.05*Math.hypot(Math.sqrt(2*Math.max(0,drag)/(density*G*width)),local)*load**.8;
    // Nothing steeper than a breaking wave survives.
    return Math.min(height,.045*wavelength,.42);
  }

  recordPath(fx,s,way,height,planing,forwardX,forwardY){
    const path=fx.path,dt=limit(s.time-(path[0]?.t??s.time),0,.25);
    // The wave system answers over a second or two, not to each surge.
    fx.waveSpeed=fx.waveSpeed==null?way:mix(fx.waveSpeed,way,1-Math.exp(-dt/1.4));
    fx.waveHeight=fx.waveHeight==null?height:mix(fx.waveHeight,height,1-Math.exp(-dt/.6));
    let live=path[0];
    if(!live||path.length<2||live.t-path[1].t>=PATH_STEP){
      while(path.length>1&&s.time-path.at(-1).t>PATH_SECONDS)path.pop();
      path.unshift(live={});
    }
    // Metres run, so that the lumps of the ridge stay where the water is.
    live.odo=path[1]?path[1].odo+Math.hypot(s.x-path[1].x,s.y-path[1].y):0;
    live.t=s.time;live.x=s.x;live.y=s.y;live.forwardX=forwardX;live.forwardY=forwardY;
    live.speed=fx.waveSpeed;live.height=fx.waveHeight;live.planing=planing;
    live.driftX=s.waterX||0;live.driftY=s.waterY||0;
  }

  // The boat as it was the given number of seconds ago.
  pathAt(path,time){
    let low=0,high=path.length-1;
    if(high<0||path[high].t>time)return null;
    if(path[0].t<=time)return path[0];
    while(high-low>1){const middle=(low+high)>>1;if(path[middle].t>time)low=middle;else high=middle;}
    if(path[low].t-path[high].t>1.5)return null;
    const a=path[low],b=path[high],t=(a.t-time)/Math.max(1e-6,a.t-b.t),point={};
    for(const key in a)point[key]=mix(a[key],b[key],t);
    return point;
  }

  // A motor boat's long wake is in the hulls' water (simulation/boat-water.js);
  // here only the heap right behind her stern. Sail and paddle craft have their
  // whole wake drawn from their track:
  // waves are left in the water where the boat made them and travel on at half
  // their phase speed. Reading the boat's past at fixed ages puts each stretch
  // of wave in its true place, so the pattern is steady behind a steady boat,
  // bends with the track and runs on when the boat stops.
  wakeWaves(fx,time,centre,push,{along,arms,inner=arms}){
    const {path,actor}=fx,model=actor.model,length=model.length,beam=model.hullBeam??model.beam;
    const offsets=actor.isCat?model.hullOffsets:[0],waterline=model.referenceWaterline??length*.91;
    const segments=this.scene.graphicsProfile?.waterSegments||144;
    const visible=(x,y,k)=>{
      // The water grid opens out with distance. Drop waves it cannot carry.
      const r=Math.hypot(x-centre.x,y-centre.y),step=Math.max(.33+.045*Math.max(0,r-14),2*Math.PI*r/segments);
      return 1-smooth(.24,.44,step*k/(2*Math.PI));
    };
    const place=(p,age,start,offset,travelX,travelY)=>({
      x:p.x+start*p.forwardX+offset*p.forwardY+(p.driftX+travelX)*age,
      y:p.y+start*p.forwardY-offset*p.forwardX+(p.driftY+travelY)*age});
    const drawn=model.kind!=='motor';
    for(const offset of offsets){
      // Behind a planing transom the water leaves clean, sinks into a hollow
      // and closes in a crest. Savitsky's centreline profile gives the length.
      const p=path[0],hollow=this.transomHollow(p,beam);
      if(drawn&&p.planing>.04&&p.height>0){
        const k=2*Math.PI/(1.45*hollow),shift=-length*.48-hollow*.72;
        push({...place(p,0,shift,offset,0,0),dirX:p.forwardX,dirY:p.forwardY,amplitude:Math.min(1,p.planing*2.2)*beam*.055,
          len:hollow*.95,width:beam*.95,phase:k*hollow*.28},k*p.forwardX,k*p.forwardY,.0001);
      }
      // Right behind a stern that runs near hull speed the two sides meet again
      // and heap up in the stern wave proper.
      // A heavy, full hull that sits deep drags the water round her stern at a
      // walk already: the flow closes in behind her and rises by a share of its
      // speed head, the more the heavier she is for her length.
      const f0=p.speed/Math.sqrt(G*waterline),lifted=1-Math.min(1,p.planing*3);
      const heaviness=fx.heaviness??0,heavy=smooth(HEAVY_FROM,HEAVY_FULL,heaviness)*Math.sqrt(Math.max(1,heaviness/HEAVY_FULL)),draft=model.draft??model.hullDepth*.55;
      const closing=Math.min(HEAVY_HEAD*heavy*p.speed*p.speed/(2*G),Math.max(.3*draft,fx.sternDepth??0))*smooth(.06,.16,f0)*(1-smooth(.55,.85,f0));
      // A transom deep in the water at speed leaves a hole that closes in a high
      // crest close behind her, highest as the transom first runs dry, at a
      // transom Froude number of two to three. Further on it lengthens and lies
      // down flat, as she gets up on the plane.
      const transomDepth=fx.sternDepth??0,fT=p.speed/Math.sqrt(G*Math.max(.02,transomDepth));
      const rooster=actor.isMotor?ROOSTER*transomDepth*smooth(1.2,2.6,fT)*(1-smooth(4,6.5,fT)):0;
      const loaded=root.SailingBoatCards.surf(model,fx.state);
      const heap=(loaded?.rise??1)*Math.max(Math.max(p.height*.95*smooth(.20,.36,f0)*(1-smooth(.55,.85,f0)),closing)*lifted,rooster)
        // It stands only as long as the hull drives it, and falls with the speed.
        *limit(Math.hypot(fx.state.vx-p.driftX,fx.state.vy-p.driftY)/Math.max(.3,p.speed));
      fx.sternHeap=null;
      if(heap>.006){
        const long=Math.min(2*Math.PI*p.speed*p.speed/G,length)*.62/(loaded?.steep??1),k=2*Math.PI/long,
          at=place(p,0,-length*.5-long*.42,offset+(loaded?.side??0)*beam*.35,0,0);
        // The ferry's stern wave stands in the hulls' water itself; a second one
        // tied to her stern would follow her track like a wall.
        if(!(model.kind==='motor'&&length>10))push({...at,dirX:p.forwardX,dirY:p.forwardY,amplitude:heap,len:long*.72,width:beam*.72,phase:0},k*p.forwardX,k*p.forwardY,.0001);
        // A crest steeper than about one in seven of its length tumbles over.
        fx.sternHeap={...at,dirX:p.forwardX,dirY:p.forwardY,height:heap,long,width:beam*.72,white:smooth(.10,.16,2*heap/long)*smooth(.13,.30,f0)};
      }
      if(!drawn)continue;
      // Transverse waves, crest at the stem and one wavelength between crests.
      let age=0,size=0;
      for(let i=0,tries=0;i<along&&tries<24;tries++){
        const now=this.pathAt(path,time-age);
        if(!now)break;
        const speed=Math.max(.3,now.speed),wavelength=2*Math.PI*speed*speed/G;
        const next=Math.max(wavelength,length*.42)*(1+.12*i),step=size?(size+next)*.5:next*.75;
        age+=2*step/speed;size=next;
        const p=this.pathAt(path,time-age);
        if(!p)break;
        const k=G/Math.max(.09,p.speed*p.speed),distance=p.speed*age*.5;
        const froude=p.speed/Math.sqrt(G*waterline),at=place(p,age,length*.46,offset,p.forwardX*p.speed*.5,p.forwardY*p.speed*.5);
        const amplitude=p.height*1.1/(1+(froude/.62)**5)/Math.sqrt(1+distance*k/(2*Math.PI)*.6)*Math.exp(-age/30)*visible(at.x,at.y,k);
        if(amplitude<.004){if(p.speed<.6)age+=.5;continue;}
        const width=1.3*(beam*.6+.385*distance);
        push({...at,dirX:p.forwardX,dirY:p.forwardY,amplitude,len:size,width,phase:-k*distance},
          k*p.forwardX,k*p.forwardY,.23*k*width);
        i++;
      }
      // Diverging waves along the two arms, from the bow and from the quarters.
      // A hull cannot drive waves much longer than itself, so above hull speed
      // the arms close in from the Kelvin angle.
      // The stern lets the water go to both sides: those two are the waves one
      // sees part behind a boat, so they stand highest.
      for(const [start,out,count,share] of [[-.47,.44,arms,1.75],[.44,.10,arms-1,.9]])for(const side of [-1,1]){
        // Between two hulls the inner arms cross and add up to a rooster tail.
        const reachable=offset&&side!==Math.sign(offset)?Math.min(count,inner):count;
        age=0;size=0;
        for(let i=0,tries=0;i<reachable&&tries<24;tries++){
          const now=this.pathAt(path,time-age);
          if(!now)break;
          const speed=Math.max(.3,now.speed),reach=Math.max(2*Math.PI*speed*speed/G*.55,length*.46);
          const next=Math.min(reach,length*.95)*(1+.42*i),step=size?(size+next)*.5:next*.8;
          size=next;
          const pace=q=>{const cos=Math.min(CUSP_COS,Math.sqrt(.92*length*G/(2*Math.PI))/Math.max(.3,q.speed)),sin=Math.sqrt(1-cos*cos);
            return {cos,sin,back:1-.5*cos*cos,aside:.5*sin*cos};};
          const a=pace(now);age+=step/(speed*Math.hypot(a.back,a.aside));
          const p=this.pathAt(path,time-age);
          if(!p)break;
          const {cos,sin,back,aside}=pace(p),v=Math.max(.3,p.speed),k=G/(v*v*cos*cos);
          const wx=p.forwardX*cos+side*sin*p.forwardY,wy=p.forwardY*cos-side*sin*p.forwardX,travel=v*cos*.5;
          const at=place(p,age,length*start,offset+side*out*beam,wx*travel,wy*travel);
          const r=Math.hypot(back,aside),distance=v*age*r;
          const amplitude=p.height*share*Math.cbrt(1/(1+distance*k/(2*Math.PI)*.5))*Math.exp(-age/32)*visible(at.x,at.y,k)*(1-.3*i/count);
          if(amplitude<.004){if(p.speed<.6)age+=.5;continue;}
          push({...at,dirX:(p.forwardX*back-side*aside*p.forwardY)/r,dirY:(p.forwardY*back+side*aside*p.forwardX)/r,
            amplitude,len:size,width:(.62-.30*(1-cos/CUSP_COS))*2*Math.PI/k*(cos/CUSP_COS)+.10*distance*(cos/CUSP_COS)+beam*.12,phase:-k*travel*age},k*wx,k*wy,.0001);
          i++;
        }
      }
    }
  }

  transomHollow(p,beam){return 3*beam*Math.cbrt((p.speed/Math.sqrt(G*beam))**2);}

  // Height of the bow wave of a slender hull (Noblesse and others, Ocean
  // Engineering 2006): Z g/V² = 2.2/(1+Fd) tan a/cos a, Fd = V/sqrt(g T), a the
  // half angle of the entrance. No steeper than the waves may stand.
  bowWave(way,draft,entrance){
    const Z=way*way/G*2.2/(1+way/Math.sqrt(G*draft))*Math.tan(entrance)/Math.cos(entrance);
    return Math.min(Z,.045*2*Math.PI*way*way/G);
  }

  sample(id,actor,s,env,{reset=false,local=false}={}){
    this.bind(actor);
    const model=actor.model,profile=numbersOf(model);
    let fx=this.actors.get(id);
    const recovering=!!s.recovering;
    if(reset||!fx||fx.actor!==actor||fx.boat!==actor.boatRoot||s.time<fx.time||
      Math.hypot(s.x-fx.x,s.y-fx.y)>Math.max(8,Math.hypot(s.vx,s.vy)*(s.time-fx.time)*2+2)||recovering!==fx.recovering){
      fx={actor,boat:actor.boatRoot,time:s.time,path:[],tracks:{},previous:{},distance:{},segment:0,contacts:[],packets:[],windows:[],strengths:{},films:[0,0,0,0],recovering};
      this.actors.set(id,fx);
    }
    const dt=limit(s.time-fx.time,0,.2);
    if(!local&&fx.contacts.length&&dt<(this.scene.quality==='low'?.035:.018))return fx;
    Object.assign(fx,{time:s.time,x:s.x,y:s.y,local,profile,env,state:s});
    fx.packets.length=fx.windows.length=fx.contacts.length=0;
    const drain=Math.exp(-dt*.58);
    for(let i=0;i<fx.films.length;i++)fx.films[i]*=drain;
    const P=this.scene.P,{fx:forwardX,fy:forwardY,rx,ry}=P.axes(s.theta);
    const density=P.configFor(s).waterDensity;
    const way=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0));
    const makingWake=way>.34&&!recovering&&!s.capsized;
    const offsets=actor.isCat?model.hullOffsets:[0],beam=model.hullBeam??model.beam;
    const planing=limit((s.forces?.planingLift||0)/(model.mass*9.81));
    const flightWet=actor.isFoiler?limit((s.foiling?.hullWetFraction??s.hydro?.hullWetFraction??1)*4.6):1;
    fx.planing=planing;
    // How heavy she is for her length, with what she carries. Lifting on the
    // plane does not make her lighter, and a swell does not make her heavier.
    {const line=(model.referenceWaterline??model.length*.91)/10,load=Math.max(model.mass/density,s.hydro?.submergedVolume??0)/(line*line*line);
     fx.heaviness=fx.heaviness==null?load:mix(fx.heaviness,load,1-Math.exp(-dt/1.5));}
    this.recordPath(fx,s,way,makingWake?this.waveMaking(s,model,way,planing,density,flightWet):0,planing,forwardX,forwardY);
    const height=fx.waveHeight,transom=planing>.04?this.transomHollow({speed:way},beam)*Math.min(1,planing*3):0;
    const probe=(x,z,y,joint)=>P.waterContact(s,{x,y,z},env,joint);
    // Resolve the initial orbital motion on the time scale of the dominant sea.
    // Only the background current can transport detached foam indefinitely.
    const sea=s.waveProfile?.to??P.waveProfileFor(env),waves=P.waveBand(sea,s.seaState);
    const windSea=P.windWaveAt(s.time,s.waveProfile,env).scale*(sea.managed?1:s.seaState);
    const period=waves.periods[s.seaState*waves.units[0]>=windSea*waves.units[1]?0:1];
    const flow=contact=>{
      const {relativeX,relativeY}=contact,speed=Math.hypot(relativeX,relativeY);
      return {speed,dirX:speed>.025?relativeX/speed:forwardX,dirY:speed>.025?relativeY/speed:forwardY,
        driftX:s.waterX||0,driftY:s.waterY||0,period,
        orbitalX:contact.waterX-(s.waterX||0),orbitalY:contact.waterY-(s.waterY||0)};
    };
    const append=(id,kind,hit,side,depthScale,support=1)=>{
      const current=flow(hit),wet=smooth(-.045,depthScale,hit.depth)*support;
      const outward=side*(hit.relativeX*rx+hit.relativeY*ry);
      const impact=smooth(.40,1.8,hit.closing)*hit.entry;
      const target=smooth(.42,kind==='appendage'?7:4.2,current.speed)*wet;
      const previous=fx.strengths[id]??0,strength=mix(previous,target,1-Math.exp(-dt/profile.response));
      fx.strengths[id]=strength;
      const sample={...hit,...current,id,kind,side,wet,strength,impact,outward};
      fx.contacts.push(sample);
      return sample;
    };
    for(const [index,offset] of offsets.entries()){
      const wetHull=actor.isFoiler?limit((s.foiling?.hulls?.[index]?.wetFraction??s.foiling?.hullWetFraction??s.hydro?.hullWetFraction??1)*4.6):1;
      const sternX=model.flatRun?model.hullSections[0][0]+.02:model.length*-.465;
      const bowX=model.length*.37;
      const span=actor.halfBeamAt(sternX)*.63;
      const sternProbes=[0,-span,span].map(z=>probe(sternX,offset+z,actor.bottomAt(sternX,z)));
      const weights=sternProbes.map(hit=>smooth(-.045,.13,hit.depth));
      const sternZ=span*(weights[2]-weights[1])/Math.max(.01,weights[0]+weights[1]+weights[2]);
      const sternHit=probe(sternX,offset+sternZ,actor.bottomAt(sternX,sternZ));
      const stern=append('stern'+index,'stern',sternHit,Math.sign(sternHit.point.z-offset),.13,wetHull);
      // The water closing behind the transom fills the hole she leaves, and rises no higher than that is deep.
      if(index===0)fx.sternDepth=Math.max(0,sternHit.depth);
      const bow=append('bow'+index,'bow',probe(bowX,offset,actor.bottomAt(bowX,0)),0,.15,wetHull*(1-.49*planing));
      if(local)bow.impact=Math.max(bow.impact,smooth(.45,1.6,bow.closing)*bow.entry*.95);
      const shoulders=[],middle=probe(0,offset,actor.bottomAt(0,0));
      for(const side of [-1,1])for(const [station,x] of [[0,model.length*.20],[1,-model.length*.22]]){
        const z=side*actor.halfBeamAt(x)*.72;
        let hit=probe(x,offset+z,actor.bottomAt(x,z));
        if(!model.flatRun&&wetHull>.025){
          // On the larger hulls the shoulders can be dry while the round
          // bottom is already displacing water and making a surface wave.
          const inner=z*.37,belly=probe(x,offset+inner,actor.bottomAt(x,inner));
          if(hit.depth<-.035&&belly.depth>hit.depth)hit=belly;
        }
        const shoulder=append('side'+index+side+station,'side',hit,side,Math.max(.105,model.hullDepth*.25),wetHull*(station===0?1-.46*planing:1));
        shoulder.hullIndex=index;
        shoulders.push(shoulder);
        const film=(station===0?2:0)+(side+1)/2;
        const band=limit(hit.depth*.56+shoulder.impact*.11+.014,0,.16);
        fx.films[film]=Math.max(fx.films[film],band);
      }
      // A hull that slides sideways in a hard turn shoves the water on the side
      // it moves toward: the stern swings out fastest. The water heaps up in
      // front of that side, most of the head v²/2g, as high as the
      // draft allows, and is torn white along the waterline.
      if(!actor.isCat&&!actor.isFoiler&&!model.sailboard&&wetHull>.3){
        const draft=Math.max(.05,model.draft??model.hullDepth*.55);
        for(const side of [-1,1]){
          let most=null,push=0;
          const outX=side*rx,outY=side*ry;
          for(let k=0;k<SHOVE_STATIONS.length;k++){
            const at=SHOVE_STATIONS[k]*model.length,z=side*actor.halfBeamAt(at)*.72,hit=probe(at,offset+z,actor.bottomAt(at,z));
            const out=hit.depth>-.05?side*(hit.relativeX*rx+hit.relativeY*ry):0;
            if(out>push){push=out;most=hit;}
          }
          const key='shove'+index+side,target=most?smooth(SHOVE_FROM,SHOVE_FULL,push):0;
          const strength=fx.strengths[key]=mix(fx.strengths[key]??0,target,1-Math.exp(-dt/.35));
          // Where the side is shoved hardest it tears the water white along it.
          this.track(fx,key,most&&strength>.04&&(makingWake||push>SHOVE_FULL*.5)?{...most,...flow(most),x:most.x+outX*beam*.06,y:most.y+outY*beam*.06}:null,
            {spacing:profile.spacing,width:beam*.34+.8*Math.min(SHOVE_HEAD*push*push/(2*G),.6*draft),life:profile.life*.55,strength,wakeSide:side},s);
          if(strength<.02||!most)continue;
          const height=Math.min(SHOVE_HEAD*push*push/(2*G),.6*draft)*strength,reach=limit(.6+.8*push,1,beam*1.2);
          fx.packets.push({...most,x:most.x+outX*(.5*reach+beam*.06),y:most.y+outY*(.5*reach+beam*.06),dirX:outX,dirY:outY,
            amplitude:height,len:reach,width:Math.max(1.5,model.length*.34),phase:0,heap:true,shove:true});
        }
      }
      const aft=shoulders.filter((_,i)=>i%2===1).reduce((a,b)=>a.depth>=b.depth?a:b);
      const belly=actor.isFoiler?append('belly'+index,'side',middle,0,.17,wetHull):null;
      const trackContact=stern.depth>-.065?stern:belly&&aft.depth<-.055?belly:aft;
      // A dry, planing transom still leaves a white track behind it.
      const activity=Math.max(stern.strength,aft.strength*.84,(belly?.strength??0)*.73,.8*limit(planing*2.5));
      const width=beam*profile.wake*(.82+.36*activity);
      const hullBuoyancy=s.hydro?.hulls?.[index]?.buoyancy;
      const totalDisplacement=s.hydro?.submergedVolume??model.mass*wetHull/density;
      const displaced=hullBuoyancy==null?totalDisplacement/offsets.length:hullBuoyancy/(density*9.81);
      const displacement=limit(Math.cbrt(Math.max(0,displaced)/.16),0,2.65);
      const wakeHeight=height*limit(activity*12)+.02*stern.impact;
      this.track(fx,'h'+index,makingWake&&wetHull>.022&&trackContact.speed>.36&&activity>.018?trackContact:null,
        {spacing:profile.spacing,width,life:profile.life,strength:limit(activity*(1.10+.14*displacement)+stern.impact*.13),wakeHeight},s);
      // Slow water closes quietly round the stern. It tears loose near hull speed.
      const churning=.35+.65*smooth(.16,.38,way/Math.sqrt(G*model.length));
      const aftStation=-model.length*.22;
      fx.tossed=mix(fx.tossed??0,smooth(.04,.22,Math.max(Math.abs(stern.closing),Math.abs(bow.closing)*.6)),1-Math.exp(-dt/3));
      // A hull that has outrun her own wave tears the water up behind her. A
      // keelboat does so when the sea tosses her; on flat water she runs clean.
      // Two big propellers fill the hollow behind her transom with foam at once.
      const churned=actor.craft?.effects?.churn?.(s)??0;
      const boil=actor.isMotor?churned:smooth(.44,.74,way/Math.sqrt(G*model.length))*(model.flatRun?1:fx.tossed);
      const keel=model.flatRun&&makingWake?probe(aftStation,0,actor.bottomAt(aftStation,0)):null;
      if(!actor.isCat)for(const side of [-1,1]){
        const corner=sternProbes[side<0?1:2],shoulder=shoulders[side<0?1:3];
        // A planing transom can run dry on both sides while the aft
        // bottom is still wet. Locate the release between keel and chine.
        const innerWet=keel?smooth(0,.08,keel.depth)*(1-smooth(.05,.35,Math.abs(s.heel))):0;
        const innerWash=innerWet*(1-shoulder.wet);
        const inward=keel&&keel.depth>0&&shoulder.depth<0?-shoulder.depth/(keel.depth-shoulder.depth):0;
        const releaseX=shoulder.x+(keel?keel.x-shoulder.x:0)*inward;
        const releaseY=shoulder.y+(keel?keel.y-shoulder.y:0)*inward;
        const forwardMix=(1-smooth(-.08,.045,corner.depth))*Math.max(shoulder.wet,innerWash);
        const current=flow({
          relativeX:mix(corner.relativeX,shoulder.relativeX,forwardMix),relativeY:mix(corner.relativeY,shoulder.relativeY,forwardMix),
          waterX:mix(corner.waterX,shoulder.waterX,forwardMix),waterY:mix(corner.waterY,shoulder.waterY,forwardMix)
        });
        const immersion=Math.max(smooth(-.035,.07,corner.depth)*wetHull,.87*shoulder.wet,.55*innerWash);
        const pressure=smooth(.46,3.35,current.speed)*immersion;
        const impact=smooth(.35,1.55,corner.closing)*corner.entry*immersion;
        const key=side<0?'sternPort':'sternStarboard';
        const previous=fx.strengths[key]??0;
        const strength=mix(previous,Math.max(limit((pressure*churning+.27*impact)*(.91+.15*displacement)),.75*limit(planing*2.5),.8*churned),1-Math.exp(-dt/profile.response));
        fx.strengths[key]=strength;
        // As the corner emerges, follow the water releasing from the wet
        // quarter ahead of it. The detached trace keeps its world position.
        const contact=makingWake&&(immersion>.025||planing>.1||churned>.1)&&current.speed>.48&&strength>.020
          ?{x:mix(corner.x,releaseX,forwardMix),y:mix(corner.y,releaseY,forwardMix),...current}:null;
        this.track(fx,key,contact,{
          spacing:profile.spacing,width:beam*((model.flatRun?.25:.36)+.05*pressure+(model.flatRun?0:.14*smooth(.42,.72,way/Math.sqrt(G*model.length)))),life:profile.life,strength,
          wakeHeight:wakeHeight*immersion,wakeSide:side,hollow:transom*(1-churned),boil,
          // The flat run of a dinghy leaves a strip of fine bubbles straight aft.
          // A keelboat has dark water there on a flat sea. Tossed about by the
          // waves she churns the whole width of her wake into one torn band.
          clear:actor.isMotor?0:(model.flatRun?.18:.92*(1-fx.tossed))*(1-.7*boil)*smooth(.42,.72,way/Math.sqrt(G*model.length))
        },s);
      }
      // The bow wave breaks along both sides and lies there as a band of foam
      // that the hull runs out of. It takes a wave of some height to break, so
      // a heavy ferry has it at six knots and a slim racer hardly at eight.
      if(!actor.isCat&&!actor.isFoiler){
        // A fast light boat lifts her bow, and the water is thrown aside where
        // the bottom meets it further aft. Those two bands are then the wake.
        const fast=actor.isMotor?0:smooth(.42,.72,way/Math.sqrt(G*model.length));
        const breaks=makingWake?Math.max(smooth(.045,.17,height)*(1-.6*planing),.95*fast)+.5*smooth(.3,1.1,bow.closing)*bow.entry:0;
        const stem=model.length*mix(.40,model.flatRun?.06:.22,fast),out=actor.halfBeamAt(stem);
        for(const side of [-1,1]){
          const hit=probe(stem,offset+side*out*.8,actor.bottomAt(stem,side*out*.8)),key=side<0?'bowPort':'bowStarboard';
          // A light hull skims: she only folds over a low crest where the bottom meets the sea.
          const thrown=makingWake?.9*(fx.thrown?.[side<0?0:1]??0):0;
          const target=limit(Math.max(thrown,breaks*(model.flatRun?1-.62*fast:1)*smooth(-.7,-.1,hit.depth+height))),before=fx.strengths[key]??0;
          const strength=fx.strengths[key]=mix(before,target,1-Math.exp(-dt/.25));
          this.track(fx,key,makingWake&&strength>.04?{...hit,...flow(hit)}:null,
            {spacing:profile.spacing,width:Math.min(beam*.10+2.6*height,beam*(model.flatRun?.13:.24))*(1+.9*Math.max(fast,.6*strength)),life:profile.life*(model.flatRun?.25:.4),strength:strength*.9,wakeSide:side,bow:true,run:model.length*.20,throwOut:beam*(model.flatRun?.06:.32)*fast},s);
        }
      }
      if(actor.isYacht&&!actor.isCat){
        // The lee shoulder of a heeled keelboat rolls out a white band that
        // runs aft along the topside and joins the wake.
        const side=Math.sign(s.heel)||1,lee=shoulders[side<0?1:3],load=smooth(.08,.30,Math.abs(s.heel))*smooth(.22,.40,way/Math.sqrt(G*model.length));
        const reach=side*(actor.halfBeamAt(lee.point.x)*.28+beam*.05);
        this.track(fx,'lee',makingWake&&lee.wet>.1&&load>.03?{...lee,x:lee.x+rx*reach,y:lee.y+ry*reach}:null,
          {spacing:profile.spacing,width:beam*.20+.06,life:12,strength:load*lee.strength*.9,wakeHeight:.10*load,wakeSide:side},s);
      }
      // A dinghy is narrower than the grid of the shared water, and its short
      // waves at walking pace are too. They are laid here: the bow wave stands
      // up at the stem, and a transom that runs dry leaves a furrow astern.
      if(model.kind==='dinghy'&&!recovering&&makingWake){
        // The bow wave stands at the stem and the wave leaving it has the
        // length 2πv²/g: at five knots one length is the hull, so there is a
        // hollow amidships and a second crest at the transom. Shorter than
        // 1.3 m the water mesh cannot show it. Near hull speed and on the
        // plane the trains from her track take over.
        const draft=Math.max(.08,model.draft??model.hullDepth*.45),
          hump=1-smooth(.38,.57,way/Math.sqrt(G*(model.referenceWaterline??model.length*.91))),
          stem=model.length*.40,back=model.length*.15,half=Math.max(.05,actor.halfBeamAt(stem-back)-actor.halfBeamAt(stem)),
          crest=Math.min(.09,this.bowWave(way,draft,Math.atan2(half,back)))*limit(wetHull)*hump;
        const length=Math.max(1.3,2*Math.PI*way*way/G),k=2*Math.PI/length;
        if(crest>.004)for(const [x,amplitude] of [[stem,crest],[-model.length*.52,crest*.75]]){
          const at=probe(x,offset,actor.bottomAt(x,0));
          fx.packets.push({...at,dirX:forwardX,dirY:forwardY,kx:forwardX*k,ky:forwardY*k,amplitude,
            len:limit(length*.8,1.1,3.2),width:beam*1.35,phase:0});
        }
        // Heeled, she presses the lee side into the water: a hollow runs along
        // the lee topsides with a ridge ahead of it and one behind.
        const tilt=Math.abs(Math.sin(s.heel)),press=Math.min(.085,way*way/(2*G)*tilt)*smooth(.06,.2,tilt)*limit(wetHull);
        if(press>.004){
          const side=Math.sign(s.heel),span=model.length*.56,q=2*Math.PI/span,
            at=probe(0,offset+side*actor.halfBeamAt(0)*1.25,actor.bottomAt(0,0));
          fx.packets.push({...at,dirX:forwardX,dirY:forwardY,kx:forwardX*q,ky:forwardY*q,amplitude:-press,
            len:span*1.15,width:beam*.55,phase:0});
        }
        // No deeper than the transom is under water, and heeled no deeper than
        // her own draught: the deep lee corner is not the whole transom.
        const sunk=Math.min(fx.sternDepth??0,draft),dry=sunk*smooth(.8,2.5,way/Math.sqrt(G*Math.max(.02,sunk)))*wetHull;
        if(dry>.004){
          const long=this.transomHollow({speed:way},beam),x=model.hullSections[0][0]-long*.45,at=probe(x,offset,actor.bottomAt(model.hullSections[0][0],0));
          fx.packets.push({...at,dirX:forwardX,dirY:forwardY,amplitude:-dry*.55,len:long*.9,width:beam*.8,phase:0,heap:true});
        }
      }
      if(root.SailingBoatCards.form(model).tender&&!recovering&&wetHull>.1)for(const w of skiffWaves(model,s.time,way,planing,root.SailingPropWash?.running(s)!==false)){
        const c=Math.cos(w.angle),n=Math.sin(w.angle);
        fx.packets.push({x:s.x+forwardX*w.x+rx*w.z,y:s.y+forwardY*w.x+ry*w.z,dirX:forwardX*c-rx*n,dirY:forwardY*c-ry*n,
          amplitude:w.amplitude*wetHull,len:w.len,width:w.width,phase:0,heap:true,skiff:true});
      }
      if(!recovering){
        const fore=shoulders.filter((_,i)=>i%2===0).reduce((a,b)=>a.depth>=b.depth?a:b);
        const root=bow.depth>-.055?bow:belly&&fore.depth<-.055?belly:fore;
        const pressed=Math.max(bow.strength,fore.strength*.6,(belly?.strength??0)*.55);
        const core=Math.max(height*pressed,profile.wave*.66*Math.max(bow.impact,root.impact));
        // The bow crest is as short as the waves that leave it.
        const ahead=root===bow?model.length*.075:0;
        if(core>.004&&actor.isMotor&&root===bow){
          // A bluff stem stops the water and heaps it up against itself.
          const stem=model.hullSections.at(-1)[0]-bowX-.35;
          fx.packets.push({...root,x:root.x+forwardX*stem,y:root.y+forwardY*stem,amplitude:core,len:model.length*.17,width:beam*.72,phase:0,heap:true});
        }else if(core>.004)fx.packets.push({...root,x:root.x+forwardX*ahead,y:root.y+forwardY*ahead,amplitude:core,len:limit(way*way*.45,model.length*.14,model.length*.30),width:Math.max(1.02,beam*.98),phase:0});
        for(const h of shoulders.filter((_,i)=>i%2===0)){
          const power=.8*height*h.strength+.24*profile.wave*h.impact;
          if(power<=.004)continue;
          const rail=P.bodyPoint(s,{x:h.point.x,y:model.deckY,z:offset+h.side*actor.halfBeamAt(h.point.x)});
          // Intersect the wet section with the local wave tangent toward the rail.
          const rise=rail.z-h.z-h.dx*(rail.x-h.x)-h.dy*(rail.y-h.y);
          const fraction=rise>.001?limit(h.depth/rise):0;
          const sideX=h.dirY*h.side,sideY=-h.dirX*h.side;
          fx.packets.push({...h,x:mix(h.x,rail.x,fraction)+sideX*beam*.05,
            y:mix(h.y,rail.y,fraction)+sideY*beam*.05,
            dirX:.47*h.dirX+.883*sideX,dirY:.47*h.dirY+.883*sideY,
            amplitude:power,len:Math.max(.72,beam*.82),width:Math.max(1.28,model.length*.41),phase:0});
        }
      }
    }
    const gear=(key,point,hinge,joint,support=1)=>{
      const tip=probe(point.x,point.z,point.y,joint),top=probe(hinge.x,hinge.z,hinge.y);
      let surface=tip,piercing=tip.depth>0&&top.depth<0;
      if(piercing){const f=limit(-top.depth/(tip.depth-top.depth));surface=probe(mix(hinge.x,point.x,f),mix(hinge.z,point.z,f),mix(hinge.y,point.y,f),
        joint&&{x:joint.x*f,y:joint.y*f,z:joint.z*f});}
      const contact=append(key,'appendage',surface,Math.sign(point.z),.12,piercing?1:smooth(0,.22,tip.depth));
      contact.piercing=piercing;
      if(tip.depth>0){
        // None round a dinghy's thin blades: there it reads as a pale disc.
        if(model.kind!=='dinghy'){
          fx.windows.push({x:tip.x,y:tip.y,radius:Math.max(.29,beam*.30),strength:.43*Math.exp(-tip.depth*1.65)});
          if(piercing)fx.windows.push({x:surface.x,y:surface.y,radius:Math.max(.25,beam*.17),strength:.31});
        }
      }
      // A foil on its way up carries nothing and leaves no trail. The arm is a blade a
      // hand or two thick: what it leaves on the water is a narrow white line.
      const carry=key==='rudder'?.62:smooth(.05,.28,support);
      if(actor.isFoiler||key==='mast')this.track(fx,'f'+key,makingWake&&piercing&&carry>.02&&contact.speed>2.6&&contact.strength>(fx.previous['f'+key]?.008:.023)?contact:null,
        {spacing:1.4,width:key==='mast'?.08:(key==='rudder'?.14:.18)+.06*carry,life:30,strength:smooth(2.6,9,contact.speed)*(.55+.45*Math.sqrt(carry))*(.85+.15*support)},s);
    };
    if(actor.isFoiler)for(const key of actor.foilKeys(s)){
      const p=root.FoilingPhysics.foilPose(s,key==='rudder'?0:key),f=s.foils?.[key];
      gear(key,p.wingCentre,p.hinge,p.jointVelocity,limit(Math.abs(f?.lift||0)/(model.mass*9.81)*2));
    }else{
      if(actor.isYacht&&actor.keel){
        const x=actor.keel.position.x;
        gear('keel',{x,y:-actor.keel.userData.physicalDepth,z:0},{x,y:model.deckY-model.hullDepth*.55,z:0});
      }
      if(!actor.isYacht&&model.daggerX!=null&&actor.daggerboard)gear('board',{x:model.daggerX,y:model.waterBlades?.board.tip??-(model.daggerDepth||.9)*.92,z:0},{x:model.daggerX,y:model.deckY,z:0});
      const rudderOffsets=model.rudderOffsets||[0];
      for(const [i,z] of rudderOffsets.entries()){
        const blade={...model.waterBlades.rudder,z};
        gear('rudder'+i,root.SailingBoats.rudderPoint(blade,1,s.rudder),root.SailingBoats.rudderPoint(blade,0,s.rudder));
      }
      // A board up on its foil stands on one thin mast, and that is all that cuts
      // the water: it leaves a single narrow line.
      if(model.sailboard&&s.motor?.foil&&(s.motor.lift||0)>.5)gear('mast',{x:-.89,y:-.95,z:0},{x:-.89,y:0,z:0},null,1);
    }
    const h=P.waveAt(s.x,s.y,s.time,env),film=actor.hullWetUniforms;
    // Tangent fallback for boats too far away to need a sampled waterline.
    film.plane.value.set(-h.dx,1,h.dy,h.dx*s.x+h.dy*s.y-h.height);
    film.bounds.value.set(s.x,-s.y,1/model.length,1/model.beam);
    film.basis.value.set(forwardX,-forwardY);film.sampled.value=0;
    film.film.value.set(...fx.films);film.active.value=this.layers.has('materiale')?0:1;
    return fx;
  }

  foamPaths(fx){
    const keys=fx.actor.isCat?['h0','h1']:['sternPort','sternStarboard'];
    for(const key of ['bowPort','bowStarboard','lee'])if(fx.tracks[key]?.length)keys.push(key);
    // The water a side shoves white in a hard turn.
    for(const key in fx.tracks)if(key.startsWith('shove')&&fx.tracks[key].length)keys.push(key);
    return keys.map(key=>({track:fx.tracks[key]||[],head:fx.previous[key]}));
  }

  remote(id,actor,s,env,near){
    this.bind(actor);
    if(near)this.sample(id,actor,s,env);
    else actor.hullWetUniforms.sampled.value=0;
  }

  forget(actor){
    actor.hullWetUniforms?.surface.value?.dispose();
    for(const [id,fx] of this.actors)if(fx.actor===actor)this.actors.delete(id);
    this.lastReflection=-Infinity;
  }

  publish(s,camera){
    this.publishField();
    const {contactCentres,contactShapes,contactWake,contactWindows,contactWaveCount,contactWindowCount,contactWaveBounds,contactWindowBounds}=this.uniforms;
    let waves=0,windows=0;
    const nearby=[...this.actors.entries()].filter(([,fx])=>s.time-fx.time<.48&&s.time-fx.time>-.5)
      .sort(([,a],[,b])=>Number(b.local)-Number(a.local)||Math.hypot(a.x-s.x,a.y-s.y)-Math.hypot(b.x-s.x,b.y-s.y));
    for(const [id,fx] of this.actors)if(Math.abs(s.time-fx.time)>2)this.actors.delete(id);
    this.publishRidges(nearby);
    if(camera.position.y>=135){
      contactWaveCount.value=contactWindowCount.value=0;
      for(const [,fx] of nearby)fx.actor.hullWetUniforms.sampled.value=0;
      return;
    }
    const extend=(b,x,z,r)=>{
      b.x=Math.min(b.x,x-r);b.y=Math.min(b.y,z-r);
      b.z=Math.max(b.z,x+r);b.w=Math.max(b.w,z+r);
    };
    contactWaveBounds.value.set(s.x,-s.y,s.x,-s.y);
    contactWindowBounds.value.set(s.x,-s.y,s.x,-s.y);
    const push=({x,y,dirX,dirY,amplitude,len,width,phase},waveX=0,waveY=0,bend=0)=>{
      if(waves===MAX_WAVES)return;
      extend(contactWaveBounds.value,x,-y,Math.max(len,width));
      contactCentres.value[waves].set(x,-y,dirX,-dirY);
      contactShapes.value[waves].set(amplitude,len,width,phase);
      contactWake.value[waves++].set(waveX,-waveY,bend);
    };
    // A dinghy's stern wave breaks at a few centimetres, a ferry's at many.
    const own=nearby.find(([,fx])=>fx.local)?.[1];
    // Her bow and lee waves are smooth water: they do not break below planing.
    this.uniforms.wakeBreak.value=limit((own?.waveHeight??.1)*.8,own?.actor.model.kind==='dinghy'?.1*(1-smooth(.48,.66,Math.hypot(s.vx,s.vy)/Math.sqrt(G*Math.max(4,own.actor.model.length)))):.03,.24);
    const inView=nearby.filter(([,fx])=>fx.local||Math.hypot(fx.x-camera.position.x,fx.y+camera.position.z)<=36);
    const light=(this.scene.graphicsProfile?.waterSegments||144)<120;
    for(const [,fx] of inView){
      {
        // Her own crests first, then the water she shoves aside in a slide.
        const own=fx.packets.filter(p=>!p.shove&&!p.skiff).slice(0,fx.local?(fx.actor.isCat||fx.actor.model.kind==='dinghy'?8:4):1);
        for(const p of fx.local?[...fx.packets.filter(p=>p.skiff),...own,...fx.packets.filter(p=>p.shove)]:own)push(p,p.kx||0,p.ky||0,p.heap||p.kx?.0001:0);
      }
      this.wakeWaves(fx,s.time,s,push,!fx.local?{along:1,arms:1}:light?{along:fx.actor.isCat?2:4,arms:fx.actor.isCat?2:3,inner:1}:{along:fx.actor.isCat?3:5,arms:fx.actor.isCat?3:4,inner:2});
      // Behind a transom that stands clear in its hole, the water is churned and
      // nothing is seen down through it: it would show as a smooth, grey plate.
      const holed=this.sterns.find(stern=>stern.state===fx.state)?.size[3]??0;
      for(const p of fx.windows){
        if(windows===MAX_WINDOWS||camera.position.y>=47)break;
        contactWindows.value[windows++].set(p.x,-p.y,p.radius,p.strength*(1-holed));
        extend(contactWindowBounds.value,p.x,-p.y,p.radius*1.59);
      }
    }
    contactWaveCount.value=this.layers.has('lokale-boelger')?0:waves;
    contactWindowCount.value=this.layers.has('gennemsigtighed')?0:windows;
    // Sample the local hull and at most one close rival. Distant vessels
    // retain the tangent while the differences are subpixel.
    let remoteSampled=false;
    for(const [,fx] of nearby){
      const close=Math.hypot(fx.x-camera.position.x,fx.y+camera.position.z)<22;
      if(fx.local||(!remoteSampled&&close&&this.scene.quality!=='low')){
        this.updateSurface(fx);
        if(!fx.local)remoteSampled=true;
      }else fx.actor.hullWetUniforms.sampled.value=0;
    }
  }

  publishRidges(nearby){
    const {ridgeCount,ridgeBox,ridgeAt,ridgeSide,ridgeFoam,ridgeFine,ridgeStrip}=this.uniforms;
    ridgeFine.value=this.scene.quality==='low'?0:1;
    this.ridges=[];
    for(const [,fx] of nearby){
      if(this.ridges.length===RIDGES)break;
      const ridge=ridgeOf(fx);
      if(!ridge)continue;
      const n=this.ridges.push(ridge)-1;
      ridge.boxes.forEach((box,i)=>ridgeBox.value[n*RIDGE_BOXES+i].fromArray(box));
      ridge.strips.forEach((reach,i)=>{const k=n*RIDGE_BOXES+i;ridgeStrip.value[k>>2].setComponent(k&3,reach);});
      ridge.points.forEach((p,i)=>{
        ridgeAt.value[n*RIDGE_POINTS+i].set(p.x,-p.y,p.centre,p.wide);
        ridgeSide.value[n*RIDGE_POINTS+i].set(p.arc,p.off,p.port,p.star);
        ridgeFoam.value[n*RIDGE_POINTS+i].set(p.white,p.old,p.slick,0);
      });
    }
    // The owner's choice (2 Jan): the lowest level goes without the walls far astern,
    // so it costs nothing there; the field and the physics are the same.
    ridgeCount.value=this.layers.has('lokale-boelger')||this.scene.quality==='low'?0:this.ridges.length;
  }

  reflect(s,env){
    const {renderer,scene,camera,graphicsProfile}=this.scene,u=this.uniforms;
    const active=graphicsProfile.reflectionSize>0&&!this.layers.has('refleksion')&&camera.position.y>.20&&camera.position.y<39;
    if(!active){u.boatReflectionEnabled.value=0;return;}
    // This pass shares a single viewport for all boats and renders the sails
    // and shells only. The above-water clipping plane excludes appendages.
    const now=s.time;
    const aspect=camera.aspect;
    // Between two drawings the picture is carried along with the boat, camera
    // and all, so a fast boat does not run out from under it. That holds for one
    // boat: with others in the picture, or after a jump, it is drawn again once
    // she is half a metre on, at most every .016 s.
    const goneX=s.x-this.reflectionX,goneY=s.y-this.reflectionY,moved=Math.hypot(goneX,goneY);
    const carried=this.actors.size<2&&moved<CARRY_REACH;
    const interval=carried||moved<.5?graphicsProfile.reflectionInterval:.016;
    if(this.reflectionMode===this.scene.cameraMode&&this.reflectionQuality===graphicsProfile.id&&this.reflectionAspect===aspect&&now>=this.lastReflection&&now-this.lastReflection<interval){
      if(carried)u.boatReflectionMatrix.value.copy(this.drawnMatrix).multiply(this.shift.makeTranslation(-goneX,0,goneY));
      if(camera.position.y<=u.boatReflectionHeight.value+.21)u.boatReflectionEnabled.value=0;
      return;
    }
    this.reflectionMode=this.scene.cameraMode;
    this.reflectionQuality=graphicsProfile.id;this.reflectionAspect=aspect;
    const width=graphicsProfile.reflectionSize;
    const height=Math.round(limit(width/aspect,160,512));
    if(this.target.width!==width||this.target.height!==height)this.target.setSize(width,height);
    this.lastReflection=now;this.reflectionX=s.x;this.reflectionY=s.y;
    const mirror=this.mirror,P=this.scene.P,{fx,fy,rx,ry}=P.axes(s.theta),m=this.scene.model;
    const samples=[[0,0],[-m.length*.24,0],[m.length*.24,0],[0,-m.beam*.32],[0,m.beam*.32]];
    // Anchor the common reflection pass to the surface beneath the boat.
    // A small footprint average removes short ripples from the mirror pose.
    const heightAt=P.waterForInstant(s.time,env)?.height??P.waveHeightAt;
    const plane=samples.reduce((sum,[f,r])=>sum+heightAt(s.x+f*fx+r*rx,s.y+f*fy+r*ry,s.time,env),0)/samples.length;
    if(camera.position.y<=plane+.21){u.boatReflectionEnabled.value=0;return;}
    u.boatReflectionEnabled.value=1;
    camera.getWorldDirection(this.look);mirror.position.copy(camera.position);
    u.boatReflectionHeight.value=plane;
    mirror.position.y=2*plane-camera.position.y;
    this.look.y*=-1;
    mirror.lookAt(this.look.add(mirror.position));mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirror.updateMatrixWorld();
    u.boatReflectionMatrix.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    this.drawnMatrix.copy(u.boatReflectionMatrix.value);
    this.mirrorClip[0].constant=-plane+.074;
    const target=renderer.getRenderTarget(),background=scene.background,clipping=renderer.clippingPlanes,
      shadow=renderer.shadowMap.enabled,alpha=renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    try{
      scene.background=null;renderer.setClearColor(0,0);renderer.shadowMap.enabled=false;renderer.clippingPlanes=this.mirrorClip;
      renderer.setRenderTarget(this.target);renderer.render(scene,mirror);
    }finally{
      renderer.setRenderTarget(target);renderer.clippingPlanes=clipping;renderer.shadowMap.enabled=shadow;
      renderer.setClearColor(this.clear,alpha);scene.background=background;
    }
  }
}

HullWater.waveShader=waveShader;HullWater.reflectLayer=reflectLayer;HullWater.stern={of:sternOf,share:sternShare};HullWater.skiffWaves=skiffWaves;HullWater.surf={of:surfs,shape:surfShape,look:surfLookShader};HullWater.transoms=transoms;HullWater.ridge={of:ridgeOf,shape:ridgeShape,height:ridgeHeight,hump:ridgeHump,spread:ridgeSpread};
root.SailingHullWater=HullWater;
})(typeof window==='undefined'?globalThis:window);
