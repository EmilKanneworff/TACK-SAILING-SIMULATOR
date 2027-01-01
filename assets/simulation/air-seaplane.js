/* A small two-seat high-wing seaplane on two floats. Her numbers stand on a
 * typical light trainer of that kind on floats (sources and which numbers are
 * estimates: docs/LUFT.md); she carries no maker's name.
 *
 * On the water each float is sampled at points along its keel. Every point
 * gives buoyancy from the water above it, a planing force from the water
 * flowing under its bottom, skin friction and side resistance. Taxi, plowing,
 * the hump, getting on the step and lifting off come out of those and the wing.
 * Porpoising is the one thing added on top: the FAA handbook's band of safe
 * planing attitudes, outside which a pitching swing grows.
 * In the air: two wing halves with flaps, two aileron sections, a tailplane
 * with elevator, a fin with rudder, the propeller and its slipstream, the
 * engine's torque, and ground effect over the water.
 *
 * Frames as in air.js: body x forward, y left, z up; the centre of mass at 0. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const A=root.TackAir,{D,G,RHO_AIR,RHO_WATER,clamp,mix,smooth,V}=A;
// A surface set at an incidence: its chord and normal tilted nose up by i.
const set=i=>({chord:[Math.cos(i),0,Math.sin(i)],normal:[-Math.sin(i),0,Math.cos(i)]});

const CARD={
 id:'terne',name:'Terne',kind:'air',type:'seaplane',
 // Two aboard and some fuel; empty on floats about 540 kg, full 806 kg.
 mass:750,inertia:[1450,1250,2400],
 length:7.0,span:10.73,height:3.2,
 // The cambered wing is set at 4 degrees: it lifts at a level body, as in cruise.
 // rig (m³): the roll the rigging gives per unit of dynamic pressure, about the
 // torque at cruise; dihedral: the rolling moment per radian of sideslip. A
 // Cessna 172's is .09 (Roskam); .15 here, because what this model leaves out
 // (the prop's side force; here the whole fin sits in the slipstream, not part
 // of it) would leave her less spirally stable
 // than the real one, and with .15 she holds level hands off as it does.
 wing:{area:16.58,height:1.25,x:.05,cd0:.012,induced:.061,incidence:4*D,rig:.48,dihedral:.15,
  curve:{slope:4.9,stall:16.5*D,clMax:1.4},
  // Flap notches 0, 25 and 50 degrees as 0, .5 and 1.
  flap:{lift:.7,alpha:10*D,drag:.06,stall:2*D},notches:[0,.5,1],
  aileron:{span:.28,y:4.55,lift:.55,alpha:9*D}},
 tail:{at:[-4.35,0,.55],area:2.75,slope:3.9,cd0:.012,incidence:-1.5*D,elevator:{lift:.75,alpha:14*D}},
 fin:{at:[-4.5,0,1.05],area:1.45,slope:3.2,cd0:.012,rudder:{lift:.7,alpha:16*D}},
 // Parasite drag of fuselage, struts and floats as areas (m²): forward, side, down.
 // munk: the yawing moment per radian of sideslip that body and floats give.
 drag:{front:.78,side:5.5,down:9,munk:.05},
 engine:{power:110000,rpm:2700,idle:.07,prop:{at:[2.25,0,.35],radius:1.0,statik:3200,eta:.8},
  // Fuel in US gallons, as a Cessna's gauges show it: 38 usable, about 8 an
  // hour at 75 % power leaned (the floatplane supplement's cruise table) and
  // 1.5 at idle. Oil pressure (psi) with the revolutions, its temperature (°F)
  // following the power over minutes, as a light engine's does.
  fuel:{usable:38,start:30,idle:1.5,full:10.5},oil:{idle:25,cruise:75,cold:60,hot:205,minutes:4}},
 // The step stands aft of the centre of gravity, so that at rest she floats
 // nearly level (1-2 degrees nose up, as filmed) and on the step at 4.
 floats:{count:2,y:1.0,length:5.36,width:.74,height:.58,bow:2.15,step:-.6,stepHeight:.10,
  keel:-1.45,top:-.87,afterbody:7*D,rocker:.40,points:11,displacement:1054,
  // The bottom is a V, its sides rising this far from level to the chines.
  deadrise:22*D,
  rudder:{x:-3.15,area:.035,downBelow:7}},
 tips:[[0,5.3,1.25],[0,-5.3,1.25]],
 // The planing attitudes the FAA handbook calls safe (degrees of keel trim).
 // plow: how far aft the water's push moves while she plows, as a lever (m);
 // filmed, the nose stands 10-12 degrees up at the top of the hump.
 // squat: how high her bow wave stands over her trough aft at the hump (m).
 planing:{low:2*D,high:8*D,best:5*D,glassy:1.15,plow:1.9,squat:.32},
 limits:{soft:.9,hard:2.2,crash:3.3,roll:38*D,pitch:30*D,noseDown:-2*D},
 easy:{pitchMax:14*D,bank:30*D,climbPitch:8*D,planing:5*D,power:.45,landing:1.4}
};

// The keel line and beam of a float at x (body), and the depth it can hold.
function keel(c,x){
 const f=c.floats;
 if(x>=f.step){const t=smooth(f.bow-1.2,f.bow,x);return {z:f.keel+f.rocker*t,w:f.width*(1-.55*t)};}
 const back=f.step-x;return {z:f.keel+f.stepHeight+back*Math.tan(f.afterbody),w:f.width*(1-.6*smooth(0,f.length*.55,back))};
}
// A float's cross-section under water at a depth d over its keel: a V up to
// the chines, then square sides. `area` (m²) and the half beam the water wets,
// which in a V meeting the water is wider than the V by the water piled up
// along its sides (Wagner: pi/2).
function section(w,h,deadrise,d){
 const b=w/2,t=Math.tan(deadrise),chine=b*t,dd=Math.min(d,h);
 const area=dd<chine?dd*dd/t:b*chine+w*(dd-chine);
 return {area,half:Math.min(b,Math.PI/2*dd/t),chine};
}
// Sample points on both floats, with the share of volume each holds, scaled
// so that a float under water displaces what its maker says.
function floatPoints(c){
 const f=c.floats,n=f.points,dx=f.length/n,out=[];let volume=0;
 for(let i=0;i<n;i++){const x=f.bow-dx*(i+.5),k=keel(c,x);volume+=section(k.w,f.top-k.z,f.deadrise||0,f.top-k.z).area*dx;}
 const fill=f.displacement/RHO_WATER/volume;
 for(const side of [1,-1])for(let i=0;i<n;i++){const x=f.bow-dx*(i+.5),k=keel(c,x);
  out.push({r:[x,side*f.y,k.z],x,side,w:k.w,h:f.top-k.z,dx,fill,after:x<f.step,slope:clamp((keel(c,x+dx*.5).z-keel(c,x-dx*.5).z)/dx,-.5,.5)});}
 return out;
}

// Open water near (x,y), clear of land for a wingspan around, and a heading
// with a free run of 500 m for the takeoff: the one closest to into the wind,
// as a pilot would take off, or the longest when it is calm. Null when none.
function openWater(world,x,y,card=CARD){
 if(!world.ground)return null;
 // Land, and anything standing in the water: piers, boathouses, moored boats.
 const dry=(px,py)=>world.ground(px,py)!=null||!!world.obstacles?.(px,py,1.5,card.span/2),clear=(px,py)=>{if(dry(px,py))return false;for(let k=0;k<8;k++){const a=k*Math.PI/4;if(dry(px+Math.cos(a)*card.span,py+Math.sin(a)*card.span))return false;}return true;};
 // Every 10 m, so that a pier no wider than the wing's half span is not stepped over.
 const run=(px,py,a)=>{let d=0;for(;d<600;d+=10)if(dry(px+Math.cos(a)*d,py+Math.sin(a)*d))break;return d;};
 for(let r=0;r<=900;r+=20){const n=r?Math.max(8,Math.round(r/8)):1;let best=null;
  for(let k=0;k<n;k++){const b=k/n*Math.PI*2,px=x+Math.cos(b)*r,py=y+Math.sin(b)*r;if(!clear(px,py))continue;
   const wv=world.wind?.(px,py,0)||[0,0],into=Math.atan2(-wv[1],-wv[0]),windy=Math.hypot(wv[0],wv[1])>1;
   for(let j=0;j<16;j++){const a=j/16*Math.PI*2,d=run(px,py,a);if(d<500)continue;
    const off=windy?Math.abs(Math.atan2(Math.sin(a-into),Math.cos(a-into))):-d;
    if(!best||off<best.off)best={x:px,y:py,theta:a,run:d,off};}}
  if(best)return best;
 }
 return null;
}

function create(world,{x=0,y=0,z,theta=0,card=CARD,place=false}={}){
 // Put in the game (place): on open water, as a seaplane cannot start on a
 // quay or among moored boats, facing a free run into the wind.
 if(place&&z==null&&world.ground){const w=openWater(world,x,y,card);if(w){x=w.x;y=w.y;theta=w.theta;}}
 const g=world.ground?.(x,y),water=world.water(x,y,0);
 const s=A.createBody(card,{x,y,z:z??(g!=null&&g>water?g:water)+1.2,theta});
 Object.assign(s,{kind:'seaplane',points:floatPoints(card),throttle:0,engineOn:false,engineStart:0,rpm:0,propAngle:0,fuel:card.engine.fuel?.start??30,oilTemp:card.engine.oil?.cold??60,
  flaps:0,notch:0,surfaces:{elevator:0,aileron:0,rudder:0},waterRudder:true,
  onWater:true,airborne:false,stall:false,alpha:0,airspeed:0,thrust:0,load:0,wet:0,support:1,
  phase:'tomgang',porpoise:0,porpoisePhase:0,trim:0,landing:null,touch:null,glassy:false,rough:0,spray:0,
  easyI:0});
 return s;
}

function step(s,input,world,dt,env={}){
 if(s.crashed){settleWreck(s,world,dt);return s;}
 const sub=4,h=dt/sub;s.slamPeak=0;
 for(let i=0;i<sub&&!s.crashed;i++)substep(s,input||{},world,h,env);
 if(s.crashed){s.airspeed=0;s.stall=false;}
 s.time+=dt;
 return s;
}

function substep(s,input,world,dt,env){
 const c=s.card,t=s.time,air=A.airOf(world,t),acc=A.accumulator(s),easy=env.difficulty!=='hard';
 const ang=A.angles(s.q);
 engine(s,input,dt,c);
 const vAir=acc.toBody(V.sub([s.vx,s.vy,s.vz],air.at([s.x,s.y,s.z+1])));
 s.airspeed=Math.max(0,vAir[0]);
 s.easyLow=easy&&!s.onWater?heightAbove(s,world,t):null;
 controls(s,input,ang,vAir,easy,dt,c);
 // Propeller: thrust along the nose, its slipstream over the tail, its torque.
 const e=c.engine,power=s.engineOn?mix(e.idle,1,s.throttle)*e.power*s.engineStart:0;
 const thrust=power>0?A.propThrust(power,s.airspeed,{statik:e.prop.statik*Math.cbrt(power/e.power)**2,eta:e.prop.eta}):0;
 s.thrust=thrust;s.load=power/e.power;
 // Fuel burns with the power; when the tank is dry the engine stops.
 if(e.fuel&&s.engineOn){s.fuelFlow=mix(e.fuel.idle,e.fuel.full,clamp((s.load-e.idle)/(1-e.idle),0,1));s.fuel=Math.max(0,s.fuel-s.fuelFlow/3600*dt);if(s.fuel<=0){s.engineOn=false;s.events.push('tom tank');}}else s.fuelFlow=0;
 if(e.oil){const o=e.oil,hot=s.engineOn?mix(o.cold+80,o.hot,s.load):o.cold;s.oilTemp+=(hot-s.oilTemp)*dt/(o.minutes*60);
  s.oilPressure=s.engineOn?mix(o.idle,o.cruise,smooth(650,2300,s.rpm))*(1+.25*clamp((150-s.oilTemp)/90,0,1)):0;}
 acc.body([thrust,0,0],e.prop.at);
 const disc=Math.PI*e.prop.radius**2,wash=thrust>0?(Math.sqrt(s.airspeed**2+2*thrust/(RHO_AIR*disc))-s.airspeed)*.7:0;
 const omega=Math.max(20,s.rpm*2*Math.PI/60),torque=power/omega;
 // A propeller turning clockwise seen from the seat rolls her left and pulls the nose left.
 acc.moment([-torque,0,torque*.06]);
 // The wing is rigged so that she flies wings level hands off at cruise, against
 // that torque; and the high wing's dihedral effect (Cl-beta) rolls her away from
 // a slip, so a bank let go comes back slowly, as in the real aeroplane.
 // Both are linear only in a small slip: on the water she can slide much further sideways.
 const qa=.5*RHO_AIR*s.airspeed*s.airspeed,beta=clamp(Math.atan2(vAir[1],Math.max(5,Math.abs(vAir[0]))),-12*D,12*D);
 // The fuselage and floats ahead of the centre of gravity turn her away from the
 // relative wind (Munk), so the fin's weathercock is about a Cessna's in all.
 acc.moment([qa*(c.wing.rig+c.wing.area*c.span*c.wing.dihedral*beta),0,-qa*c.wing.area*c.span*c.drag.munk*beta]);
 // Wing: two halves with flaps, two aileron sections at the tips.
 const wg=c.wing,ail=wg.aileron,inner=wg.area*(1-ail.span)/2,outer=wg.area*ail.span/2;
 // The wing stands high over the floats: its own height counts for ground effect.
 const height=heightAbove(s,world,t),ground=A.groundFactor(height+c.wing.height-c.floats.keel,c.span);
 const curve=wg.curve,flap=wg.flap;let alpha=0,stalled=false;
 for(const side of [1,-1]){
  const w1=A.surface(acc,s,air,{at:[wg.x,side*2.35,wg.height],area:inner,cd0:wg.cd0,induced:wg.induced,curve,flap,...set(wg.incidence)},s.flaps,0,ground);
  const w2=A.surface(acc,s,air,{at:[wg.x,side*ail.y,wg.height],area:outer,cd0:wg.cd0,induced:wg.induced,curve,flap:{lift:ail.lift,alpha:ail.alpha,drag:.02},...set(wg.incidence)},side*s.surfaces.aileron,0,ground);
  alpha+=(w1.alpha||0)/2;if((w1.alpha||0)>curve.stall-(flap.stall*s.flaps)||(w2.alpha||0)>curve.stall)stalled=true;
 }
 s.alpha=alpha;s.stall=stalled&&s.airspeed>5&&!s.onWater;
 // Tail: tailplane with elevator, fin with rudder, both in the slipstream.
 const tl=c.tail,fn=c.fin;
 A.surface(acc,s,air,{at:tl.at,area:tl.area,cd0:tl.cd0,...set(tl.incidence),curve:{slope:tl.slope,stall:16*D,clMax:1.1},flap:tl.elevator},s.surfaces.elevator,wash);
 A.surface(acc,s,air,{at:fn.at,area:fn.area,cd0:fn.cd0,normal:[0,1,0],curve:{slope:fn.slope,stall:18*D,clMax:1},flap:fn.rudder},s.surfaces.rudder,wash);
 // Fuselage, struts and floats in the air.
 const q=.5*RHO_AIR,dr=c.drag;
 acc.body([-q*dr.front*vAir[0]*Math.abs(vAir[0]),-q*dr.side*vAir[1]*Math.abs(vAir[1]),-q*dr.down*vAir[2]*Math.abs(vAir[2])],[-.3,0,.2]);
 // Rates are damped a little by everything the surfaces do not catch.
 acc.moment([-s.w[0]*300,-s.w[1]*400,-s.w[2]*500]);
 water(s,acc,world,dt,t,input,env);
 A.integrate(s,acc,c.mass,c.inertia,dt);
 A.limits(s,world,dt);
 judge(s,world,t,env);
}

function heightAbove(s,world,t){
 const g=world.ground?.(s.x,s.y),w=world.water(s.x,s.y,t);
 return s.z+s.card.floats.keel-(g!=null&&g>w?g:w);
}

function engine(s,input,dt,c){
 if(input.engine==='start'&&!s.engineOn){s.engineOn=true;s.engineStart=0;}
 if(input.engine==='stop')s.engineOn=false;
 s.engineStart=s.engineOn?Math.min(1,s.engineStart+dt/2.5):Math.max(0,s.engineStart-dt/3);
 // The lever: Easy and Hard both move it with W/S and it stays where it is left.
 if(input.throttle!=null)s.throttle=clamp(input.throttle,0,1);
 else s.throttle=clamp(s.throttle+(input.climb||0)*.5*dt,0,1);
 // A fixed-pitch propeller turns faster with the lever and with speed through the air.
 const want=s.engineOn?clamp(mix(650,2350,s.throttle)+s.airspeed*9*mix(.4,1,s.throttle),0,c.engine.rpm*1.05)*s.engineStart:0;
 s.rpm+=(want-s.rpm)*(1-Math.exp(-dt/.6));
 s.propAngle=(s.propAngle+s.rpm*2*Math.PI/60*dt)%(Math.PI*2);
}

function controls(s,input,ang,vAir,easy,dt,c){
 const ramp=(v,want,rate)=>v+clamp(want-v,-rate*dt,rate*dt),sf=s.surfaces;
 const pitch=clamp(input.pitch||0,-1,1),roll=clamp(input.roll||0,-1,1),yaw=clamp(input.yaw||0,-1,1);
 s.flaps=ramp(s.flaps,c.wing.notches[s.notch]??0,.25);
 // Water rudders go up by themselves once she is fast enough to steer with the air rudder.
 s.waterRudder=s.waterRudderUp?false:(s.onWater&&Math.hypot(s.vx,s.vy)<c.floats.rudder.downBelow);
 if(!easy){
  sf.elevator=ramp(sf.elevator,pitch,4);sf.aileron=ramp(sf.aileron,roll,5);sf.rudder=ramp(sf.rudder,yaw,4);
  return;
 }
 // Easy: the stick asks for an attitude and a bank, the rudder follows the turn.
 const e=c.easy;
 if(s.onWater){
  // On the water: stick held back at taxi, as the handbook says; on the step
  // she holds the best planing attitude herself, so she does not porpoise;
  // pulling lifts her off.
  if(pitch)sf.elevator=pitch;
  // With the power up and fast enough to fly, she lifts herself off.
  else if(s.throttle>.7&&s.airspeed>liftoff(s)){sf.elevator=clamp((ang.pitch-e.climbPitch)*8-s.w[1]*2.5,-1,1);}
  else if(s.airspeed>7){const err=s.trim-e.planing;sf.elevator=clamp(err*14-s.w[1]*2,-1,1);}
  else sf.elevator=-.8;
  s.easyHold=ang.pitch;s.easyAlt=null;
  // With the pedals let go she keeps her heading: the pilot holds her against weathervaning.
  if(yaw||s.easyHeading==null){s.easyHeading=ang.theta;s.easyYaw=0;}
 }else{
  s.easyHeading=null;
  // In the air the stick moves the attitude she holds, and she keeps it when
  // the stick is let go. Near the stall she lowers the nose herself.
  let hold=(s.easyHold??ang.pitch)-pitch*10*D*dt;
  // Low over the water she flares herself, unless the pilot pushes: from about
  // two seconds above it the nose comes up as the sink should die away, to touch at about half a metre a
  // second. The stall guard below still has the last word.
  const low=s.easyLow;if(low!=null&&low<Math.max(8,-s.vz*2.2)&&pitch<=0){const want=-(.3+low*.3);if(s.vz<want)hold+=Math.min(12,(want-s.vz)*10)*D*dt;}
  // With the stick let go the throttle says what she does: full power, she
  // climbs at the climbing attitude; cruise power, she holds her height;
  // power off, she glides at the attitude she was given.
  if(pitch||s.throttle<e.power)s.easyAlt=null;
  else if(s.throttle>.9){s.easyAlt=null;hold+=clamp(e.climbPitch-hold,-4*D*dt,4*D*dt);}
  else{if(s.easyAlt==null)s.easyAlt=s.z;const want=clamp((s.easyAlt-s.z)*.4,-2.5,2.5);hold+=clamp((want-s.vz)*1.5,-4,4)*D*dt;}
  if(s.alpha>c.wing.curve.stall-c.wing.flap.stall*s.flaps-(low!=null&&low<3?2:3.5)*D)hold-=12*D*dt;
  s.easyHold=hold=clamp(hold,-e.pitchMax,e.pitchMax+4*D);
  sf.elevator=clamp((ang.pitch-hold)*8-s.w[1]*2.5,-1,1);
 }
 const bank=roll*e.bank,rollErr=bank-ang.roll;
 sf.aileron=s.onWater?roll:clamp(rollErr*2.6-s.w[0]*.8,-1,1);
 // Coordinated: the rudder takes out the slip; on the water it is the pilot's.
 const slip=vAir[1]/Math.max(5,Math.abs(vAir[0]));
 if(s.onWater){const err=Math.atan2(Math.sin(ang.theta-s.easyHeading),Math.cos(ang.theta-s.easyHeading));
  s.easyYaw=yaw?0:clamp((s.easyYaw||0)+err*2*dt,-.7,.7);sf.rudder=yaw||clamp(err*4+s.w[2]*1.5+s.easyYaw,-1,1);}
 else sf.rudder=clamp(yaw-slip*3,-1,1);
}

// The floats on the water (or on land), the water rudders and porpoising.
function water(s,acc,world,dt,t,input,env){
 const c=s.card,f=c.floats,pl=c.planing,sea=world.sea||((x,y,tt)=>({height:world.water(x,y,tt),slopeX:0,slopeY:0,vx:0,vy:0,vz:0}));
 const dbg={friction:0,hump:0,bow:0,planing:0,wetPoints:0,slam:0};s.drag=dbg;const fw=[null,null];let wet=0,support=0,buoyancy=0,touching=false,ground=false,deep=0,bowDeep=0,wetArea=0;
 s.contacts.length=0;
 const ang=A.angles(s.q);
 // Keel trim: the forebody's angle to the water, about the body's pitch.
 s.trim=ang.pitch;
 // How rough the water is: given by the game, or read off the sea around her.
 let rough=env.waveHeight;if(rough==null){let lo=Infinity,hi=-Infinity;for(const [dx,dy] of [[0,0],[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2]]){const h=world.water(s.x+dx,s.y+dy,t);lo=Math.min(lo,h);hi=Math.max(hi,h);}rough=hi-lo;}
 const wind=env.wind??Math.hypot(...(world.wind?.(s.x,s.y,t)||[0,0]));
 s.rough=rough;s.glassy=rough<.05&&wind<1.5;
 // Her own waves: plowing, slower than the waves she makes are long, she
 // lifts a bow wave under her bows and leaves a trough under her sterns, so
 // the sterns sink and the nose rises (the hump). Gone once she planes.
 const vx0=acc.toBody([s.vx,s.vy,s.vz])[0],fr=Math.max(0,vx0)/Math.sqrt(G*f.length),squat=(pl.squat||0)*smooth(.3,.45,fr)*(1-smooth(.6,.9,fr)),mid=f.bow-f.length/2,early=smooth(.35,.7,fr);
 for(const p of s.points){
  const wp=A.pointWorld(s,p.r),g=world.ground?.(wp[0],wp[1]),sw=sea(wp[0],wp[1],t);
  if(g!=null&&g>sw.height-.02){
   const hit=A.groundContact(acc,s,world,p.r,{k:40000,c:5000,mu:.35});
   if(hit){ground=true;touching=true;s.contacts.push({at:hit.p,v:hit.v,ground:true});}
   continue;
  }
  const depth=sw.height-wp[2]+squat*(p.x-mid)/(f.length/2);if(depth<=0)continue;
  const d=Math.min(depth,p.h),v=A.pointVelocity(s,p.r),rel=[v[0]-sw.vx,v[1]-sw.vy,v[2]-sw.vz],vb=acc.toBody(rel);
  const sec=section(p.w,p.h,f.deadrise||0,d),bw=2*sec.half;
  touching=true;wet+=sec.area*p.dx;wetArea+=(bw+2*Math.max(0,d-sec.chine))*p.dx;deep=Math.max(deep,depth);if(p.x>f.bow-1)bowDeep=Math.max(bowDeep,depth);
  const k=p.side>0?0:1,o=fw[k]||(fw[k]={side:p.side,front:-Infinity,back:Infinity,beam:0,draft:0});o.front=Math.max(o.front,p.x+p.dx/2);o.back=Math.min(o.back,p.x-p.dx/2);o.beam=Math.max(o.beam,bw);o.draft=Math.max(o.draft,d);
  // Buoyancy, square to the water's surface, from the V-bottomed section under it.
  const lift=RHO_WATER*G*sec.area*p.fill*p.dx,n=V.norm([-sw.slopeX,-sw.slopeY,1]);
  acc.at(V.scale(n,lift),p.r);support+=lift;buoyancy+=lift;
  // Slamming: a V that meets the water faster than it can get out of the way
  // must set it moving, and the water's push grows with the square of that
  // speed while the wetted width spreads (von Karman, Wagner). It is what
  // makes the floats pound on a short chop. It ends at the chines.
  const into=-V.dot(rel,n);
  if(into>0&&d<sec.chine*1.2){const fs=RHO_WATER*Math.PI*sec.half*Math.PI/2/Math.tan(f.deadrise||.4)*into*into*p.dx;acc.at(V.scale(n,fs),p.r);support+=fs;dbg.slam+=fs;}
  // Heave and roll damping of the water around the float.
  acc.at([0,0,-rel[2]*720*p.w*p.dx*smooth(0,.06,d)],p.r);
  // Planing: water flowing under the bottom at an angle lifts it.
  const u=Math.max(0,vb[0]),tau=Math.atan2(-vb[2],Math.max(.3,u))+p.slope;
  if(u>.5&&tau>0){
   const N=.5*RHO_WATER*u*u*bw*p.dx*1.5*Math.sin(Math.min(tau,25*D))*smooth(0,.05,d)*early;
   acc.body([0,0,N],p.r);support+=N;dbg.planing+=N;
  }
  // Skin friction along the float, more on glassy water.
  const cf=.0032*(s.glassy?pl.glassy:1);
  const fr=.5*RHO_WATER*vb[0]*Math.abs(vb[0])*cf*(bw/Math.cos(f.deadrise||0)+2*Math.max(0,d-sec.chine))*p.dx;acc.body([-fr,0,0],p.r);dbg.friction+=fr;dbg.wetPoints++;
  // Side resistance: the floats are keels, which is why she weathervanes.
  acc.body([0,-.5*RHO_WATER*vb[1]*Math.abs(vb[1])*1.1*d*p.dx-vb[1]*30*d*p.dx,0],p.r);
 }
 // How much of each float is in the water, for the wake (body frame, metres).
 s.floatWet=fw.filter(Boolean).map(o=>({side:o.side,y:o.side*f.y,length:o.front-o.back,x:(o.front+o.back)/2,beam:o.beam,draft:o.draft}));
 // The blow, in her own weight; the hardest of a frame's steps is kept for the sound.
 s.slam=dbg.slam/(c.mass*G);s.slamPeak=Math.max(s.slamPeak||0,s.slam);s.wetArea=wetArea;
 s.wet=wet;s.support=support/(c.mass*G);s.buoyancy=buoyancy/(c.mass*G);s.onWater=touching&&!ground;
 // The hump: making waves costs most between plowing and the step.
 const vf=acc.toBody([s.vx,s.vy,s.vz])[0],x=Math.max(0,vf)/9.5;
 if(touching&&!ground&&wet>0){
  const hump=x*x*Math.exp(1-x*x),buoyant=Math.min(1,s.buoyancy);
  const drag=.17*c.mass*G*hump*buoyant*(s.glassy?pl.glassy:1)*(1+rough*1.2);
  acc.body([-drag*Math.sign(vf||1),0,0],[-.6,0,f.keel]);dbg.hump=drag;
  // Plowing: the water's pressure moves back, the sterns sink and the nose rises.
  acc.moment([0,-drag*pl.plow*smooth(.2,.6,x)*(1-smooth(1,1.4,x)),0]);
  // Slow through the water the floats push a bow wave too.
  const bw=(Math.sign(vf)*vf*vf*15+vf*30)*buoyant*buoyant;acc.body([-bw,0,0],[0,0,f.keel]);dbg.bow=bw;
 }
 // Water rudders behind the floats.
 if(s.waterRudder){
  const vb=acc.toBody([s.vx,s.vy,s.vz]),u=Math.max(.6,Math.abs(vb[0])),k=.5*RHO_WATER*u*u*f.rudder.area*2*Math.PI*25*D;
  for(const side of [1,-1])acc.body([0,s.surfaces.rudder*k*Math.sign(vb[0]||1),0],[f.rudder.x,side*f.y,f.keel+.2]);
 }
 // Porpoising: on the step with the keel outside the safe band, a pitching
 // swing grows; inside it dies away.
 const onStep=s.onWater&&vf>8&&s.support<1.4;
 const outside=onStep?Math.max(pl.low-s.trim,s.trim-pl.high,0):0;
 s.porpoise=clamp(s.porpoise+(outside>1.5*D?outside*2.2:-.6*s.porpoise-.05)*dt,0,1);
 if(s.porpoise>0){
  s.porpoisePhase+=dt*2*Math.PI*1.4;
  acc.moment([0,Math.sin(s.porpoisePhase)*s.porpoise*c.mass*G*.55,0]);
 }
 // Nose low on the step: the bows dig in and drag.
 if(onStep&&bowDeep>.12&&s.trim<pl.low)acc.body([-c.mass*G*.25*smooth(.12,.4,bowDeep),0,0],[f.bow,0,f.keel]);
 // The phase the instruments and the sound show.
 const was=s.airborne;
 s.airborne=!touching&&heightAbove(s,world,t)>.3;
 if(!touching)s.phase=s.stall?'stall':'i luften';
 else if(ground)s.phase='på land';
 else if(vf<3.5)s.phase='tomgang';
 else if(s.support>.75&&vf<11)s.phase='pløjer';
 else s.phase='på trinet';
 // Spray: heaviest over the hump, while she plows, from the bows; less once on
 // the step, from the step. At full power and low speed the propeller blows it aft.
 const sp=smooth(2.5,6,vf)*(1-.6*smooth(11,17,vf))+.3*smooth(12,20,vf);
 // On the step little of her is wet, but the water leaves it fast: there the
 // spray goes by the speed through the spray root, not the wetted area.
 s.spray=touching?clamp(sp,0,1)*Math.min(1,wetArea/(onStep?1:3)):0;s.sprayFrom=onStep?'trin':'stævn';
 s.propSpray=s.engineOn&&touching&&!ground?smooth(1100,2500,s.rpm)*(1-smooth(5,15,vf)):0;
 // A touchdown: remember how she met the water.
 if(touching&&!s.touch&&s.flown){
  // She meets the water, not the level sea: in waves the surface under her
  // rises and falls, and running into a wave's face it comes up at her.
  const h=.05,here=ground?0:(world.water(s.x+s.vx*h,s.y+s.vy*h,t+h)-world.water(s.x,s.y,t))/h;
  const sink=-(s.vz-here);s.touch={sink,fall:-s.vz,speed:vf,pitch:s.trim,time:t};
  // The waves are in the sink itself now, so the limits are the same in any sea.
  // Easy forgives a firmer touchdown.
  const lim=c.limits,k=env?.difficulty!=='hard'?c.easy.landing:1;
  s.landing=sink>lim.crash*k?'havari':sink>lim.hard*k?'hård':sink>lim.soft*k?'fast':'blød';
  s.events.push('landing:'+s.landing);
  if(s.landing==='havari')crash(s,ground?'for hårdt ned på land':'for hårdt ned på vandet');
  else if(!ground&&vf>15&&s.trim<lim.noseDown)crash(s,'næsen gravede i vandet');
 }
 if(!touching&&heightAbove(s,world,t)>1.5)s.flown=true;
 if(!touching)s.touch=null;
 if(was&&touching)s.events.push('nedsat');
}

// Capsizing, a wing tip or the propeller in the water, hitting things.
function judge(s,world,t){
 if(s.crashed)return;
 const c=s.card,ang=A.angles(s.q);
 // Running into a quay, a beach or a roof at speed: floats are not wheels.
 if(s.contacts.some(k=>k.ground)&&Math.hypot(s.vx,s.vy)>6)return crash(s,'ramte land');
 if(s.onWater||s.contacts.length){
  if(Math.abs(ang.roll)>c.limits.roll)return crash(s,'kæntret');
  if(Math.abs(ang.pitch)>c.limits.pitch&&s.wet>0)return crash(s,'slog kolbøtte');
 }
 for(const tip of c.tips){const p=A.pointWorld(s,tip),w=world.water(p[0],p[1],t),g=world.ground?.(p[0],p[1]);
  if(p[2]<(g!=null&&g>w?g:w)+.05)return crash(s,'vingespidsen ramte '+(g!=null&&g>w?'jorden':'vandet'));}
 if(s.rpm>300){const pr=c.engine.prop,bottom=A.pointWorld(s,[pr.at[0],0,pr.at[2]-pr.radius]),w=world.water(bottom[0],bottom[1],t);
  if(bottom[2]<w)return crash(s,'propellen ramte vandet');}
 const nose=A.pointWorld(s,c.engine.prop.at),gn=world.ground?.(nose[0],nose[1]);
 if(gn!=null&&nose[2]<gn)return crash(s,'fløj ind i land');
 if(world.obstacles){const hit=world.obstacles(s.x,s.y,s.z,c.span/2);if(hit)return crash(s,hit);}
}
function crash(s,why){if(s.crashed)return;s.crashed=why;s.events.push('havari');s.engineOn=false;s.throttle=0;s.airspeed=0;s.stall=false;s.phase='havari';
 // How she lies comes from how she met the water, not from what is written:
 // banked hard she goes over on her side with a wing under; nose down at speed
 // the floats dig in and she somersaults onto her back, floats in the air, as
 // floatplanes do; otherwise she settles by the nose.
 const a=A.angles(s.q),speed=Math.hypot(s.vx,s.vy,s.vz),side=a.roll>=0?1:-1;
 s.wreck=Math.abs(a.roll)>30*D?{speed,pitch:-8*D,roll:side*80*D,sink:.55,how:'på siden'}:
  // Over the nose, about her own wing axis: nose down, through the vertical,
  // onto her back with the nose pointing back the way she came.
  a.pitch<-5*D&&speed>12?{speed,q:A.Q.mul(A.Q.fromEuler(a.theta,0,0),A.Q.fromEuler(0,-174*D,0)),rate:1.6,sink:.2,how:'på ryggen'}:
  {speed,pitch:-18*D,roll:side*14*D,sink:.85,how:'næsen nede'};}
function settleWreck(s,world,dt){
 // In the water the wreck turns to the way she lies (see crash) and sinks to it; on land she stays as she lies.
 const water=world.water(s.x,s.y,s.time),g=world.ground?.(s.x,s.y),dry=g!=null&&g>water,floor=dry?g+.3:water-(s.wreck?.sink??.85);
 if(!dry){const wk=s.wreck||{pitch:-18*D,roll:14*D},want=wk.q||A.Q.fromEuler(A.angles(s.q).theta,wk.pitch,wk.roll),k=Math.min(1,dt*(wk.rate||.6));let q=s.q;
  if(q[0]*want[0]+q[1]*want[1]+q[2]*want[2]+q[3]*want[3]<0)q=q.map(v=>-v);s.q=A.Q.norm(q.map((v,i)=>v+(want[i]-v)*k));}
 // Come down on a boat, a quay or a pier, she slides off it into the nearest open
 // water, found once: the wreck never lies inside a hull.
 const wk=s.wreck;if(!dry&&wk&&world.obstacles){const r=(s.card?.span||CARD.span)/2,z=water+.3;
  if(wk.free===undefined){wk.free=null;if(world.obstacles(s.x,s.y,z,r))find:for(let d=2;d<=40;d+=2)for(let k=0;k<16;k++){const a=k*Math.PI/8,x=s.x+Math.cos(a)*d,y=s.y+Math.sin(a)*d;
   if(world.ground?.(x,y)==null&&!world.obstacles(x,y,z,r)){wk.free=[x,y];break find;}}}
  if(wk.free){const dx=wk.free[0]-s.x,dy=wk.free[1]-s.y,l=Math.hypot(dx,dy),m=Math.min(l,2*dt);s.x+=dx/(l||1)*m;s.y+=dy/(l||1)*m;if(l<.02)wk.free=null;}}
 s.vx*=.95;s.vy*=.95;s.vz=0;s.w=[0,0,0];s.rpm*=.9;s.airspeed=0;s.alpha=0;s.stall=false;s.spray=0;s.z+=(floor-s.z)*Math.min(1,dt*.8);s.time+=dt;
}

// Keys of her own: F flaps one notch further (round to up), G water rudders up or down.
function tap(code,s){
 if(code==='KeyF'){s.notch=(s.notch+1)%s.card.wing.notches.length;return 'Flaps '+['op','25°','50°'][s.notch];}
 if(code==='KeyG'){s.waterRudderUp=!s.waterRudderUp;return s.waterRudderUp?'Vandror oppe':'Vandror nede';}
 return null;
}

function hud(s,world){
 const ang=A.angles(s.q),g=world.ground?.(s.x,s.y),w=world.water(s.x,s.y,s.time);
 return {speed:Math.hypot(s.vx,s.vy),airspeed:s.airspeed,height:Math.max(0,heightAbove(s,world,s.time)),climb:s.vz,heading:ang.theta,
  pitch:ang.pitch,roll:ang.roll,rpm:s.rpm,throttle:s.throttle,load:s.load,engine:s.engineOn,flaps:['op','25°','50°'][s.notch],
  stall:s.stall,phase:s.phase,waterRudder:s.waterRudder,porpoise:s.porpoise,landing:s.landing,crashed:s.crashed,
  surface:g!=null&&g>w?'land':'vand',glassy:s.glassy,rough:s.rough,liftoff:liftoff(s),
  // For the panel: the height of the floats above the sea's mean level (the
  // altimeter), the speed over the ground, the flaps in degrees, fuel and oil.
  altitude:s.z+s.card.floats.keel,groundSpeed:Math.hypot(s.vx,s.vy),flapDeg:s.flaps*50,
  fuel:s.fuel,fuelFlow:s.fuelFlow||0,oilPressure:s.oilPressure||0,oilTemp:s.oilTemp,thrust:s.thrust||0};
}
// The speed she flies off at with the flaps she has out: a tenth over the
// stall in level flight, as a pilot lifts off on the step.
function liftoff(s){const c=s.card,wg=c.wing;return 1.1*Math.sqrt(2*c.mass*G/(RHO_AIR*wg.area*(wg.curve.clMax+wg.flap.lift*s.flaps)));}

root.TackSeaplane={CARD,create,step,hud,tap,keel,floatPoints,openWater};
});
