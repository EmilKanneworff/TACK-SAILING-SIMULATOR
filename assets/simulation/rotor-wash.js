/* The wind of a rotor on the water, and on whatever stands in it. Metres,
 * seconds, newtons; x east, y north. A flying craft tells each step where its
 * rotor is and what it carries (set), and everything else asks here: the wind
 * (physics.windAt), the water the hulls feel (physics.hullsOf) and the drawn
 * water and spray (rotor-wash-view.js). No craft, no source, nothing changes.
 *
 * Momentum theory gives the speed the rotor drives the air through its disc,
 * vi = sqrt(T/(2 rho A)). Over water the column turns out into a thin sheet
 * along the surface that is fastest about 1.75 radii from the middle. A rotor
 * higher than one diameter reaches the water less, and not at all from three.
 * Forward flight lays the pattern astern and takes it away as the downwash
 * trails behind her (translational lift).
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const RHO_AIR=1.225,G=9.81,TAU=2*Math.PI;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// A source not told of for this long, s, is gone.
const STALE=.5;
// Radii from the middle where the sheet along the water is fastest.
const PEAK=1.75;
// The surface sheet runs out faster than the air came down (times vi).
const OUTWASH=1.5;
// The induced speed of a light helicopter hovering, m/s: strength 1.
const FULL=7.4;
// Waves the sheet drives outward over the water: height, m, length, m, speed,
// m/s. The short one is what is seen, the long one what rocks a small hull.
const RIPPLES=[[.02,.9,1.2],[.035,2.6,2.1]];
// The hollow under the rotor, m. Momentum says about 2 cm; a little more shows.
const DENT=.05;

const sources=new Map();
let best=null;
// The blast of propellers over the water: drawn on the surface only, so kept
// apart from the rotors. Nothing here reaches the wind or a hull.
const jets=new Map();
// What a running craft's propeller leaves ruffled on the water behind her: a
// straight strip that stays where it was made and lies down in a few seconds.
const trails=new Map(),TRAIL=70,LIES=9;

/* A rotor's place and load, told each physics step. agl is the height of the
 * rotor disc over the water, thrust in N, collective 0..1, mass in kg, speed
 * over the water in m/s and heading the way she moves (radians from east). */
function set(id,{x,y,agl,thrust,collective=0,mass=0,speed=0,heading=0,radius,time,water=true}){
 const T=Math.max(0,Math.min(thrust||0,mass?1.8*mass*G:thrust||0));
 if(!(T>0)||!(radius>0)||![x,y,agl,time,speed,heading].every(Number.isFinite)){sources.delete(id);return null;}
 const vi=Math.sqrt(T/(2*RHO_AIR*Math.PI*radius*radius)),way=speed/Math.max(.5,vi);
 // Under one diameter full strength, gone at three; fading with way on.
 const height=1-smooth(2*radius,6*radius,agl),fade=1-smooth(.7,2,way);
 const strength=clamp(vi/FULL,0,1.4)*height*fade;
 // The column leans back as she flies, so it meets the water astern.
 const back=Math.max(0,agl)*clamp(speed/(1.2*Math.max(.5,vi)),0,2.5),cos=Math.cos(heading),sin=Math.sin(heading);
 const s={x:x-back*cos,y:y-back*sin,cos,sin,way:Math.min(2,way),radius,strength,vi,agl,collective,speed,time,water,
  out:OUTWASH*vi*height*fade,reach:5*radius*(1+Math.min(2,way)*.5)};
 sources.set(id,s);
 return s;
}
function clear(id){if(id===undefined){sources.clear();jets.clear();trails.clear();}else{sources.delete(id);jets.delete(id);trails.delete(id);}}

/* A propeller's place and pull, told each picture or step. x,y is the hub,
 * agl its height over the water, thrust in N, radius of the disc in m, speed
 * through the water in m/s, heading the way the nose points (radians from
 * east) and pitch nose up. */
function prop(id,{x,y,agl,thrust,radius,speed=0,heading=0,pitch=0,time,water=true}){
 if(!(water&&thrust>20&&radius>0)||![x,y,agl,time,speed,heading,pitch].every(Number.isFinite)){jets.delete(id);return null;}
 // Momentum theory: how much faster than the air around her the stream leaves.
 const v=Math.max(0,speed),excess=Math.sqrt(v*v+2*thrust/(RHO_AIR*Math.PI*radius*radius))-v;
 // Gone with the hub two and a half diameters up.
 const strength=clamp(excess/25,0,1.2)*(1-smooth(2*radius,5*radius,agl));
 if(!(strength>.01)){jets.delete(id);return null;}
 const s={x,y,agl:Math.max(0,agl),cos:Math.cos(heading),sin:Math.sin(heading),drop:Math.sin(pitch),radius,excess,strength,length:clamp(6+.7*excess,8,30),time};
 jets.set(id,s);
 if(v>6&&strength>.15)leave(id,s);
 return s;
}
// The strip's far end follows her, a few metres astern of the hub.
function leave(id,s){
 const x=s.x-4*s.cos,y=s.y-4*s.sin;
 let t=trails.get(id);
 if(!t||Math.abs(s.time-t.made)>1||Math.hypot(x-t.bx,y-t.by)>15)trails.set(id,t={ax:x,ay:y,level:0});
 // As plain as it was at its plainest: her last faint blow as she lifts must
 // not wipe out what the run left.
 t.level=Math.max(Math.min(1,1.7*s.strength),t.level-.05*Math.max(0,s.time-(t.made??s.time)));
 t.bx=x;t.by=y;t.made=s.time;
 const long=Math.hypot(t.bx-t.ax,t.by-t.ay);
 if(long>TRAIL){t.ax=t.bx+(t.ax-t.bx)*TRAIL/long;t.ay=t.by+(t.ay-t.by)*TRAIL/long;}
}
// The plainest strip still on the water at this time, or null.
function trail(time){
 let most=null,best=0;
 for(const [id,t] of trails){
  const age=time-t.made;
  if(age>=LIES||age<-STALE){trails.delete(id);continue;}
  const strength=t.level*(1-smooth(1,LIES,age));
  if(strength>best){best=strength;most={ax:t.ax,ay:t.ay,bx:t.bx,by:t.by,strength};}
 }
 return most;
}
// The strongest propeller still being told of at this time, or null.
function jet(time){
 let most=null;
 for(const s of jets.values())if(Math.abs(time-s.time)<STALE&&(!most||s.strength>most.strength))most=s;
 return most;
}
// The stream's share at the water, `back` metres astern of the hub and `aside`
// metres off its line: a wedge that widens, its axis going down with the nose up.
function blast(s,back,aside){
 if(back<=0||back>=s.length)return 0;
 const half=.8*s.radius+.12*back,over=Math.max(0,s.agl-back*s.drop)/(1.6*half);
 return s.strength*smooth(0,2*s.radius,back)*Math.min(1,9*s.radius/back)*(1-smooth(.6*s.length,s.length,back))*Math.exp(-over*over-(aside/half)**2);
}
// The strongest source that is still being told of at this time, or null.
function live(time){
 if(!sources.size)return null;
 best=null;
 for(const s of sources.values())if(Math.abs((time??s.time)-s.time)<STALE&&s.strength>.01&&(!best||s.strength>best.strength))best=s;
 return best;
}

// How fast the sheet runs at rho radii from the middle, as a share of its most.
const profile=rho=>rho<PEAK?Math.pow(smooth(0,PEAK,rho),1.2):Math.pow(PEAK/rho,1.6)*(1-smooth(3.6,5,rho));
// Its gusts: no beat, and not the same all round.
const pulse=(angle,t)=>1+.24*Math.sin(angle*3+t*7.1)*Math.sin(t*2.3+1)+.15*Math.sin(angle*5-t*11.3)+.11*Math.sin(t*4.7+angle);

// Where (x,y) lies in the pattern: the way out from the middle and how many
// radii, the pattern drawn out astern of a craft that moves.
const at={ux:0,uy:0,rho:0,angle:0,r:0};
function place(s,x,y){
 const dx=x-s.x,dy=y-s.y;
 let along=dx*s.cos+dy*s.sin;const across=dy*s.cos-dx*s.sin;
 along=along>0?along*(1+.8*s.way):along/(1+.5*s.way);
 const r=Math.hypot(along,across),d=Math.hypot(dx,dy)||1;
 at.ux=dx/d;at.uy=dy/d;at.r=r;at.rho=r/s.radius;at.angle=Math.atan2(across,along);
 return at;
}

// The wind `w` with the rotor's on it, at height z over the water.
function wind(w,x,y,z,time){
 let vx=0,vy=0;
 for(const s of sources.values()){
  if(!(Math.abs(time-s.time)<STALE&&s.out>.05)||z>s.agl+s.radius*.5)continue;
  if(Math.abs(x-s.x)>s.reach*1.6||Math.abs(y-s.y)>s.reach*1.6)continue;
  const p=place(s,x,y),up=Math.max(0,z-1.5)/3,v=s.out*profile(p.rho)*pulse(p.angle,time)*Math.exp(-up*up);
  vx+=p.ux*v;vy+=p.uy*v;
 }
 if(!vx&&!vy)return w;
 vx+=w.vx;vy+=w.vy;
 return {...w,vx,vy,speed:Math.hypot(vx,vy),direction:(Math.atan2(-vx,-vy)*180/Math.PI+360)%360};
}

// What a hull feels there: height, slopes, rise and the drift of the surface.
function feel(x,y,time){
 let height=0,dx=0,dy=0,rise=0,flowX=0,flowY=0;
 for(const s of sources.values()){
  if(!(s.water&&Math.abs(time-s.time)<STALE&&s.strength>.01))continue;
  if(Math.abs(x-s.x)>s.reach*1.6||Math.abs(y-s.y)>s.reach*1.6)continue;
  const p=place(s,x,y),w=profile(p.rho),gust=pulse(p.angle,time);
  const dent=DENT*s.strength*Math.exp(-((p.rho/.9)**2));
  let h=-dent,slope=2*dent*p.rho/(.81*s.radius);
  for(const [high,long,speed] of RIPPLES){
   const k=TAU/long,phase=k*(p.r-speed*time)+1.3*Math.sin(3*p.angle+time*.9),a=high*s.strength*w*gust;
   h+=a*Math.cos(phase);slope-=a*k*Math.sin(phase);rise+=a*k*speed*Math.sin(phase);
  }
  height+=h;dx+=p.ux*slope;dy+=p.uy*slope;
  // The wind drags the top of the water along at a few hundredths of its speed.
  const drift=.03*s.out*w*gust;flowX+=p.ux*drift;flowY+=p.uy*drift;
 }
 return height||dx||dy||flowX||flowY?{height,dx,dy,rise,flowX,flowY}:null;
}

// The hulls' water as the physics reads it (env.hullWater), with the rotor's on
// top of what was there.
function join(under,time){
 const read=(x,y)=>{
  const a=under?.(x,y),b=feel(x,y,time);
  if(!b)return a??null;
  if(!a)return b;
  return {height:a.height+b.height,dx:a.dx+b.dx,dy:a.dy+b.dy,rise:a.rise+b.rise,flowX:(a.flowX||0)+b.flowX,flowY:(a.flowY||0)+b.flowY};
 };
 read.height=(x,y)=>(under?(under.height?under.height(x,y):under(x,y)?.height??0):0)+(feel(x,y,time)?.height??0);
 read.water={crest:(under?.water?.crest??0)+.2,streams:under?.water?.streams??[]};
 return read;
}

root.TackRotorWash={set,clear,live,prop,jet,trail,blast,jets,wind,feel,join,place,profile,pulse,sources,PEAK,RIPPLES,DENT,STALE};
});
