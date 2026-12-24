/* Forces on a planing powerboat with outboards. SI units.
 * The V-bottom is cut into strips across the boat. Each strip meets the water
 * at its own speed and angle, so lift, spray drag, the lean into a turn, slams
 * and jumps all come from the same pressure. The method is the wedge entry of
 * Wagner and Zarnick (NSRDC 1978) with measured-type constants.
 * Propellers: linear open-water curves, limited by the blades' cavitation.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const PI=Math.PI,D=PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),move=(a,b,d)=>a+clamp(b-a,-d,d),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const STRIPS=14,VISCOSITY=1.19e-6;
const shapes=new Map();
// Each strip has a port and a starboard panel from the keel to the chine.
function strips(c){
 let data=shapes.get(c.id);if(data)return data;
 const v=root.PowerboatLines.LINES[c.id],k=c.bottom,dx=(v.stem-.15-v.transom)/STRIPS,at=(x,z)=>root.PowerboatLines.bottom(c,x,z);
 data=[];
 for(let i=0;i<STRIPS;i++){
  const x=v.transom+(i+.5)*dx,keel=v.keel(x),half=v.chineZ(x),chine=v.chineY(x),rise=(chine-keel)/half,beta=Math.atan(rise);
  const slope=(at(x+.05,half*.45)-at(x-.05,half*.45))/.1;
  const panels=[-1,1].map(side=>{
   const n=Math.hypot(slope,1,rise);
   return {side,normal:{x:slope/n,y:-1/n,z:side*rise/n}};
  });
  // Close to the transom the pressure runs out into the open air.
  const end=.35+.65*smooth(0,1.1,x-v.transom);
  data.push({x,dx,keel,half,chine,beta,panels,end,
   entry:k.entry*PI*PI/4*end,wet:.5*k.chineWet/Math.cos(beta)**2*end});
 }
 // The tubes: four short lengths a side that only work when they are down.
 data.tubes=[-3.7,-1.6,.5,2.5].flatMap(x=>[-1,1].map(side=>({x,side,dx:2.1,z:side*(v.tube.z(x)+.05),y:v.tube.y(x)-v.tube.radius(x),radius:v.tube.radius(x)})));
 data.area=data.reduce((sum,q)=>sum+2*q.half/Math.cos(q.beta)*q.dx*(q.x<2?1:.4),0);
 shapes.set(c.id,data);return data;
}
function create(){
 return {throttle:0,order:0,shaft:0,thrust:0,wash:0,trim:0,hand:1,wetArea:9,bow:0,bowForce:0,ramp:0,rampOrder:0,moored:null,moorOrder:false,
  engines:[0,1].map(()=>({order:0,gear:0,rpm:650,thrust:0,wash:0,wet:1})),bottom:null,slam:0,air:0,aloft:0,
  passengers:0,car:false,waiting:{},exchange:0,delivered:0,trips:0,lights:false,searchlight:false,horn:0,lastPort:null,notice:null};
}
// Levers, gears and trim follow the hand at the wheel.
function prepare(s,c,control,dt){
 const m=s.motor??=create(),p=c.propulsion,ask=control?.motor||{};
 if(Number.isFinite(ask.throttle))m.order=clamp(ask.throttle,-1,1);
 // The lever that turns the ferry's bow thruster works the engines against each other here.
 m.bow=move(m.bow,clamp(ask.bow||0,-1,1),dt/.35);
 m.lights=!!ask.lights;m.searchlight=!!ask.searchlight;m.horn=ask.horn?1:Math.max(0,m.horn-dt*3);m.notice=null;
 // On Easy the hand on the levers eases off when she leaves the water, and
 // opens up again once she has settled. On Hard that is up to the player.
 m.aloft=m.bottom&&m.wetArea<.05?m.aloft+dt:0;
 const easy=(control?.difficulty??s.crewDifficulty)!=='hard',flying=m.aloft>.16&&Math.abs(m.shaft)>.4||Math.abs(s.pitch)>.26||Math.abs(s.heel)>.85;
 m.hand=move(m.hand,easy&&flying?.25:1,dt*(easy&&flying?5:.55));
 // Turning on the spot, the skipper keeps her from creeping off.
 const way=(s.vx-(s.waterX||0))*Math.cos(s.theta)+(s.vy-(s.waterY||0))*Math.sin(s.theta),keep=Math.abs(m.order)<.05?clamp(-.10*way,-.1,.1)*Math.abs(m.bow):0;
 m.engines.forEach((e,i)=>{
  // Port ahead and starboard astern turns her to starboard on the spot. A
  // propeller bites less astern, so that engine has to work harder.
  const turn=(i?-1:1)*m.bow,order=clamp(m.order*m.hand+keep+turn*(turn>0?p.twist.ahead:p.twist.astern),-1,1),gear=Math.abs(order)<.04?0:Math.sign(order);
  e.order=order;
  // Through neutral first, and into gear only when the revs have fallen.
  if(gear!==e.gear){
   e.shift=(e.shift||0)+dt;
   if(e.gear&&e.shift>.15||!e.gear&&e.shift>.25){e.gear=e.gear?0:gear;e.shift=0;}
  }else e.shift=0;
 });
 m.throttle=m.order;
 return m;
}
const curve=(table,x)=>{let i=1;while(i<table.length-1&&x>table[i][0])i++;const [a,p]=table[i-1],[b,q]=table[i];return mix(p,q,clamp((x-a)/(b-a),0,1));};
function wantedRpm(p,e){
 const lever=clamp((Math.abs(e.order)-.04)/.96,0,1);
 return e.gear?mix(p.idle,e.gear>0?p.limit:p.astern,lever):p.idle;
}
// The lever position that asks for these revs ahead.
const leverFor=(c,rpm)=>.04+.96*clamp((rpm-c.propulsion.idle)/(c.propulsion.limit-c.propulsion.idle),0,1);
// Thrust and torque of one propeller at the given turns per second and inflow.
function propeller(p,rho,n,u,wet){
 const d=p.diameter,way=Math.sign(n)||1,turns=Math.abs(n);
 if(turns<.2||wet<=0)return {thrust:-wet*18*u*Math.abs(u),torque:0,wash:0,cavitation:0};
 const J=way*u/(turns*d),kt=clamp(p.kt*(p.advance-J),-.25,p.kt*p.advance*1.1),q=rho*turns*turns*d**4;
 const tip=.5*rho*(u*u+(.7*PI*turns*d)**2),limit=p.cavitation*Math.pow(9.4e5/tip,.6)*tip*p.blade,raw=kt*q*(way<0?p.reverse:1);
 const held=Math.abs(raw)/Math.pow(1+Math.pow(Math.abs(raw)/limit,6),1/6),loss=Math.abs(raw)>1?held/Math.abs(raw):1;
 const thrust=way*Math.sign(raw)*held*wet,area=PI*d*d/4;
 const torque=Math.max(.012,p.kq0-p.kq1*J)*q*d*mix(.25,1,loss)*mix(.12,1,wet)*(way<0?.8:1);
 const wash=thrust>0?Math.sqrt(Math.max(0,u)**2+2*thrust/(rho*area))-Math.max(0,u):0;
 return {thrust,torque,wash,cavitation:1-loss};
}
function accumulator(s,P){
 const out={forward:0,side:0,vertical:0,roll:0,pitch:0,yaw:0};
 out.add=(point,forward,side,up)=>{const t=P.forceMoment(s,point,forward,side,up);
  out.forward+=forward;out.side+=side;out.vertical+=up;out.roll+=t.roll;out.pitch+=t.pitch;out.yaw+=t.yaw;};
 return out;
}
function forces(s,c,a,wind,P,env,dt){
 const m=s.motor,p=c.propulsion,out=accumulator(s,P),angle=s.rudder||0;
 const speed=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy;
 // The trim runs by itself: tucked in to get over the hump, out at speed.
 m.trim=move(m.trim,mix(-3,p.trimOut??3,smooth(8,16,speed))*D,2*D*dt);
 const axis={x:Math.cos(angle)*Math.cos(m.trim),y:Math.sin(m.trim),z:-Math.sin(angle)*Math.cos(m.trim)},w=P.bodyOffset(s,axis);
 let thrust=0,wash=0,shaft=0;
 m.engines.forEach((e,i)=>{
  const at=p.positions[i],point={x:at.x-(Math.cos(angle)-1)*.25,y:at.y,z:at.z+Math.sin(angle)*.25},hit=P.waterContact(s,point,env);
  const f=hit.relativeX*a.fx+hit.relativeY*a.fy,r=hit.relativeX*a.rx+hit.relativeY*a.ry,u=w.f*f+w.r*r+w.up*hit.relativeZ;
  e.wet=smooth(-.12,.16,hit.depth);
  const load=propeller(p,c.waterDensity,e.gear*e.rpm/60/p.gear,u,e.wet);
  // The governor opens the throttle for the revs asked for, as far as the
  // engine can pull. The propeller holds against it through the gearbox.
  const omega=e.rpm*PI/30,target=wantedRpm(p,e)*PI/30,drag=e.gear?load.torque/p.gear/.97:0;
  const pull=clamp(drag+6*(target-omega),-45-.03*omega,curve(p.torque,e.rpm));
  e.rpm=Math.max(p.idle*.6,e.rpm+(pull-drag)/p.inertia*dt*30/PI);
  e.thrust=load.thrust;e.wash=load.wash;e.cavitation=load.cavitation;e.load=clamp(pull/curve(p.torque,e.rpm)||0,0,1);
  out.add(point,load.thrust*w.f,load.thrust*w.r,load.thrust*w.up);
  thrust+=load.thrust;wash+=load.wash/2;shaft+=e.gear*(e.rpm/6000)/2;
 });
 m.thrust=thrust;m.wash=wash*.85;m.shaft=shaft;
 m.air=m.engines.every(e=>e.wet<.25)?Math.min(1,m.air+dt/.06):m.air<.01?0:m.air*Math.exp(-dt/.35);
 const f=wind.awx*a.fx+wind.awy*a.fy,r=wind.awx*a.rx+wind.awy*a.ry,q=.5*c.airDensity*Math.hypot(f,r),k=c.windage;
 out.add(k.point,q*k.front*f,q*k.side*r,0);
 return out;
}
// Slope of the water she sits in: she climbs her own bow wave below planing speed.
const hump=fn=>smooth(.24,.52,fn)*(1-smooth(.60,1.15,fn));
// Pressure, friction and spray on the bottom, and the tubes when they are down.
function hull(s,c,a,env,dt,hydro){
 const P=root.SailPhysics,data=strips(c),k=c.bottom,rho=c.waterDensity,out=accumulator(s,P);
 const upAxis=P.bodyOffset(s,{x:0,y:1,z:0}),sideAxis=P.bodyOffset(s,{x:0,y:0,z:1}),mass=c.mass,weight=mass*c.gravity;
 let stiff=0,wettedArea=0,friction=0,length=0,entry=0;
 const speed=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,fn=Math.abs(speed)/Math.sqrt(c.gravity*c.referenceWaterline);
 const reynolds=Math.max(1e5,Math.abs(speed)*4/VISCOSITY),cf=.075/(Math.log10(reynolds)-2)**2+.0004;
 for(const strip of data){
  const keel={x:strip.x,y:strip.keel,z:0},water=P.waterContact(s,keel,env),slopeF=water.dx*a.fx+water.dy*a.fy,slopeR=water.dx*a.rx+water.dy*a.ry;
  const depthY=slopeF*upAxis.f+slopeR*upAxis.r-upAxis.up,depthZ=slopeF*sideAxis.f+slopeR*sideAxis.r-sideAxis.up;
  if(water.depth<-1.6)continue;
  const keelMotion=P.pointMotion(s,P.bodyOffset(s,keel),a),flowX=keelMotion.x-water.relativeX,flowY=keelMotion.y-water.relativeY,flowZ=keelMotion.z-water.relativeZ;
  for(const {side,normal} of strip.panels){
   const chineDepth=water.depth+depthY*(strip.chine-strip.keel)+depthZ*side*strip.half;
   const low=Math.max(water.depth,chineDepth),high=Math.min(water.depth,chineDepth);
   if(low<=0)continue;
   const fromKeel=water.depth>=chineDepth;
   const at=share=>({x:strip.x,y:mix(strip.keel,strip.chine,share),z:side*strip.half*share});
   const middle=P.pointMotion(s,P.bodyOffset(s,at(.4)),a),mx=middle.x-flowX,my=middle.y-flowY,mz=middle.z-flowZ;
   const n=P.bodyOffset(s,normal),mf=mx*a.fx+my*a.fy,mr=mx*a.rx+my*a.ry,press=n.f*mf+n.r*mr+n.up*mz;
   // The spray root runs ahead of the still waterline while she pushes down.
   // Water coming from the side is swept out along the panel it meets and
   // away from the other. This is what leans a V-bottom into a turn.
   const across=normal.z*(sideAxis.f*mf+sideAxis.r*mr+sideAxis.up*mz),sinking=Math.max(.012*Math.abs(speed)+.05,press-across);
   const pile=press>0?PI/2*clamp(press/sinking,.45,2.8):1;
   const still=low/Math.max(1e-6,low-high),wet=Math.min(1,still*pile),dry=1-smooth(.80,1.25,still*PI/2),half=strip.half*wet;
   // The pressure is highest near the spray root, so it acts well out.
   const share=fromKeel?.56*wet:1-.56*wet,point=at(share),motion=P.pointMotion(s,P.bodyOffset(s,point),a);
   const vx=motion.x-flowX,vy=motion.y-flowY,vz=motion.z-flowZ,f=vx*a.fx+vy*a.fy,r=vx*a.rx+vy*a.ry;
   const skinArea=half/Math.cos(strip.beta)*strip.dx,along=.5*rho*cf*k.skin*skinArea*Math.hypot(f,r,vz);
   wettedArea+=skinArea;friction+=along*f;
   if(half>.03&&Math.abs(strip.x)<9)length=Math.max(length,strip.x);
   let fx=-along*f,fy=-along*r,fz=-along*vz;
   if(press>0){
    // Heel flattens the low side against the water and sharpens the high side.
    const rise=Math.max(.14,(low-high)/strip.half),wedge=strip.entry/rise*(1+rise*rise)**1.5;
    const q=rho*strip.dx*half*(wedge*dry+strip.wet),load=q*press*press;
    stiff+=2*q*press;entry=Math.max(entry,-vz);
    fx-=n.f*load;fy-=n.r*load;fz-=n.up*load;
    // Spray that reaches the flat chine is turned down and lifts that edge.
    const reach=smooth(.85,1.35,still*pile);
    if(reach){
     const jet=Math.min(9,1.4*press/rise),rail=reach*rho*k.rail*strip.dx*strip.end*jet*jet;
     stiff+=2*rail*jet/Math.max(.05,press)*jet/Math.max(1,jet);
     out.add({x:strip.x,y:strip.chine,z:side*strip.half},upAxis.f*rail,upAxis.r*rail,upAxis.up*rail);
    }
   }
   out.add(point,fx,fy,fz);
  }
 }
 for(const tube of data.tubes){
  const point={x:tube.x,y:tube.y,z:tube.z},hit=P.waterContact(s,point,env);
  if(hit.depth<=0)continue;
  const depth=Math.min(hit.depth,2*tube.radius),f=hit.relativeX*a.fx+hit.relativeY*a.fy,r=hit.relativeX*a.rx+hit.relativeY*a.ry,down=-hit.relativeZ;
  const width=2*Math.sqrt(Math.max(0,depth*(2*tube.radius-depth)))||0,flat=Math.max(width,tube.radius*.8);
  const cushion=down>0?.5*rho*2.2*flat*tube.dx:.5*rho*.5*flat*tube.dx,vertical=cushion*down*Math.abs(down)+260*depth/tube.radius*tube.dx*down;
  const outward=r*tube.side,sideways=-.5*rho*(outward>0?1.1:.5)*depth*tube.dx*r*Math.abs(r);
  stiff+=2*cushion*Math.abs(down);
  out.add(point,-.5*rho*(.006*(width+depth)+.035*depth)*tube.dx*f*Math.abs(f),sideways,vertical);
 }
 // A bow that swings up or down has to turn the water leaving at the transom.
 const deep=clamp(wettedArea/data.area,0,1);
 out.pitch-=k.pitchDamping*rho*PI/2*data[0].half**2*Math.abs(speed)*data[0].x**2*deep*s.pitchRate;
 out.roll-=k.rollDamping*rho*data[0].half**4*Math.abs(speed)*deep*s.heelRate;
 // Below planing speed she sits in the hollow of her own wave, bow up, and has
 // to climb it. The water also leaves the transom, which costs its pressure.
 const bow=hump(fn)*k.hump*Math.sign(speed)*Math.cos(s.heel)**2,trimStiffness=rho*c.gravity*1.9*c.referenceWaterline**3/12*.62;
 // It fades as the bow comes clear and less of her rests on that wave.
 out.pitch+=trimStiffness*bow*Math.min(1,wettedArea/data.area)**3;
 const waves=weight*(k.slowWaves*smooth(.12,.34,fn)+k.waves*smooth(.30,.50,fn))*(1-smooth(.75,k.wavesPast,fn));
 const base={x:-1.2,y:-.2,z:0};
 out.add(base,-Math.sign(speed)*waves-hydro.buoyancy*Math.max(0,Math.sin(s.pitch))*smooth(.34,.60,fn)*Math.sign(speed),0,0);
 // One step must not throw her back out faster than the water could. The load
 // follows the pressure over the time the entry takes, and settles on it.
 const m=s.motor??=create(),now=[out.forward,out.side,out.vertical,out.roll,out.pitch,out.yaw],last=m.bottom||now,gain=1/(1+1.4*stiff*dt/mass);
 m.bottom=now.map((v,i)=>last[i]+(v-last[i])*gain);
 // Air under the bottom and the length of the hull take the top of a slam.
 const total=Math.hypot(m.bottom[0],m.bottom[1],m.bottom[2])/(k.slamLimit*weight),cap=Math.pow(1+total**4,-.25);
 const [forward,side,lift,roll,pitch,yaw]=m.bottom.map(v=>v*cap);
 m.slam=Math.max(0,lift/weight-1.25);m.wetArea=wettedArea;m.wetLength=Math.max(0,length-data[0].x);m.friction=friction;
 return {lift,drag:-forward,surge:forward,side,rise:s.heaveVelocity||0,power:0,moment:{roll,pitch,yaw}};
}
const race=s=>s.motor?.wash||0;
root.SailingPowerboat={create,prepare,forces,hull,propeller,race,hump,strips,leverFor};
});
