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
 // A multihull has these strips under each of her hulls, `offset` from her middle.
 const offsets=c.hullOffsets||[0];
 for(const offset of offsets)for(let i=0;i<STRIPS;i++){
  const x=v.transom+(i+.5)*dx,keel=v.keel(x),half=v.chineZ(x),chine=v.chineY(x),rise=(chine-keel)/half,beta=Math.atan(rise);
  const slope=(at(x+.05,half*.45)-at(x-.05,half*.45))/.1;
  const panels=[-1,1].map(side=>{
   const n=Math.hypot(slope,1,rise);
   return {side,normal:{x:slope/n,y:-1/n,z:side*rise/n}};
  });
  // Close to the transom the pressure runs out into the open air.
  const end=.35+.65*smooth(0,k.runOut,x-v.transom);
  data.push({offset,x,dx,keel,half,chine,beta,panels,end,
   entry:k.entry*PI*PI/4*end,wet:.5*k.chineWet/Math.cos(beta)**2*end});
 }
 // The tubes: four short lengths a side that only work when they are down.
 data.tubes=!v.tube?[]:(v.tube.stations||[-3.7,-1.6,.5,2.5]).flatMap(x=>[-1,1].map(side=>({x,side,dx:v.tube.step||2.1,z:side*(v.tube.z(x)+.05),y:v.tube.y(x)-v.tube.radius(x),radius:v.tube.radius(x)})));
 data.area=data.reduce((sum,q)=>sum+2*q.half/Math.cos(q.beta)*q.dx*(q.x<k.fullTo?1:.4),0);
 data.hulls=offsets.length;
 shapes.set(c.id,data);return data;
}
function create(count=2){
 return {throttle:0,order:0,shaft:0,thrust:0,wash:0,trim:0,trimAuto:true,trimStop:0,trimHeld:0,hand:1,turning:1,ease:1,load:0,wetArea:9,bow:0,bowForce:0,ramp:0,rampOrder:0,moored:null,moorOrder:false,
  engines:Array.from({length:count},()=>({order:0,gear:0,rpm:650,thrust:0,wash:0,wet:1})),bottom:null,slam:0,air:0,aloft:0,
  passengers:0,car:false,waiting:{},exchange:0,delivered:0,trips:0,lights:false,searchlight:false,horn:0,lastPort:null,notice:null};
}
/* The jolt when a gear bites or lets go: a short half-sine of force and pitch.
 * dv is the change of speed in m/s and dw of pitch rate in rad/s that the whole
 * pulse would give a free boat. The water takes some of it at once. A boat's
 * own numbers are `kick` on her card (boat-cards.js); the others get `other`. */
// The owner asked for the jolt 15 % softer than first shown (28 Dec): GENTLER scales it all.
const JOLT=.10,GENTLER=.85,KICKS=Object.fromEntries(Object.entries({...root.SailingBoatCards.table('kick'),other:{dv:.13,dw:.13}}).map(([id,k])=>[id,{dv:k.dv*GENTLER,dw:k.dw*GENTLER}]));
// kick() is the one place a gear change is felt. It is called in the step where
// s.motor.engines[i].gear changes (ferry: the sign of s.motor.throttle; a sailing
// boat's diesel: when the shaft takes hold, on s.gear.engine), the
// same change the clunk is heard on. `way` is 1 for a bite ahead, -1 astern,
// and less the other way when it lets go.
// It is harder the faster the engine idles.
function kick(m,from,to,rpm,idle,share){
 const way=(to||-.6*from)*clamp(rpm/idle,1,1.8)*share;
 if(m.kick?.age===0)m.kick.way+=way;else m.kick={age:0,way};
}
function age(m,dt){if(m.kick&&(m.kick.age+=dt)>1.2)delete m.kick;}
function jolt(m,c,out,dt){
 const k=m.kick,t=k?k.age+dt/2:JOLT;if(t>=JOLT)return;
 // The lurch goes forward and back again: a gear taking hold gives the hull no
 // way of its own, so it peaks at dv and leaves the speed where the shaft has it.
 const size=KICKS[c.id]||KICKS.other,shape=k.way*PI/(2*JOLT)*Math.sin(PI*t/JOLT),lurch=k.way*PI/JOLT*Math.sin(2*PI*t/JOLT);
 out.forward+=c.mass*size.dv*lurch;out.pitch+=c.pitchInertia*size.dw*shape;
}
// Levers, gears and trim follow the hand at the wheel.
function prepare(s,c,control,dt){
 const m=s.motor??=create(c.propulsion.positions.length),p=c.propulsion,ask=control?.motor||{};
 if(Number.isFinite(ask.throttle))m.order=clamp(ask.throttle,-1,1);
 // The lever that turns the ferry's bow thruster works the engines against each other here.
 m.bow=move(m.bow,clamp(ask.bow||0,-1,1),dt/.35);
 // They lean forward or sit back in under half a second.
 if(c.lean)m.lean=move(m.lean||0,ask.lean?1:0,dt/.4);
 // 1, 2 and 3 send the people forward, amidships or aft, at a walking pace.
 if(ask.stance||m.shift)m.shift=move(m.shift||0,ask.stance||0,dt/.6);
 m.lights=!!ask.lights;m.searchlight=!!ask.searchlight;m.horn=ask.horn?1:Math.max(0,m.horn-dt*3);m.notice=null;
 // On Easy the hand on the levers eases off when she leaves the water, and
 // opens up again once she has settled. On Hard that is up to the player. A
 // light boat heavy aft climbs her bow wave steeper than that, and he holds on.
 m.aloft=m.bottom&&m.wetArea<.05?m.aloft+dt:0;
 const easy=(control?.difficulty??s.crewDifficulty)!=='hard',flying=m.aloft>.16&&Math.abs(m.shaft)>.4||Math.abs(s.pitch)>(c.bottom?.climb??.26)||Math.abs(s.heel)>.85;
 // On either level he eases the throttle as the bow climbs towards where a
 // boat with too much engine for her goes over backwards, quickly, and opens
 // it again slowly as she comes down. Short of that, on Hard, it is up to the
 // player.
 // He remembers how much she would take: each time the bow goes up too far he
 // gives her less than he had then, and only slowly more while she runs level.
 // Opened full again each time, a boat with too heavy an engine for her rode
 // up and came down for as long as she ran.
 const upright=1-smooth(18*D,26*D,s.pitch||0);
 if((m.order??0)<=0)m.most=1;
 if(upright<1&&!m.over)m.most=Math.min(m.most??1,Math.max(.05,m.hand*.7));
 m.over=upright<1;
 // A boat given more than her own engines gets the throttle back sooner: at 3 %
 // a second the 3.8 m inflatable with 200 hp took a quarter of a minute to get
 // it all. Quicker than this and she porpoises, and so does a catamaran at 200
 // knots at this rate, so a multihull keeps the slow one.
 if((s.pitch||0)<12*D)m.most=Math.min(1,(m.most??1)+dt*(!c.hullOffsets&&tuned(c,'power')>1?.1:.03));
 const hand=Math.min(upright,m.most??1,easy&&flying?.25:1);
 m.hand=move(m.hand,hand,dt*(upright<1&&hand<m.hand?10:easy&&flying?5:.55));
 age(m,dt);
 // In a hard turn he keeps her at a speed where she grips, and meets the
 // stern with the wheel before it slides away.
 const steer=clamp(Math.abs(control?.steer||0),0,1),vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),cos=Math.cos(s.theta),sin=Math.sin(s.theta),way=vx*cos+vy*sin;
 const slip=way>5?Math.abs(Math.atan2(vx*sin-vy*cos,way))/D:0,gas=easy?1-steer*clamp((way-11)/6.5,0,c.handling?.gasCut??.75):1;
 m.turning=move(m.turning,gas,dt*(gas<m.turning?1.6:c.handling?.gasBack??.7));
 m.ease=easy?(1-.85*smooth(c.bottom.slipFrom,c.bottom.slipTo,slip)*smooth(8,13,way))*(1-.9*smooth(.02,.12,m.aloft)):1;
 // Turning on the spot, the skipper keeps her from creeping off.
 const keep=m.engines.length>1&&Math.abs(m.order)<.05?clamp(-.10*way,-.1,.1)*Math.abs(m.bow):0;
 m.engines.forEach((e,i)=>{
  // Port ahead and starboard astern turns her to starboard on the spot. A
  // propeller bites less astern, so that engine has to work harder.
  const turn=m.engines.length<2?0:(i?-1:1)*m.bow,order=clamp(m.order*m.hand*m.turning+keep+turn*(turn>0?p.twist.ahead:p.twist.astern),-1,1),gear=Math.abs(order)<.04?0:Math.sign(order);
  e.order=order;
  // Through neutral first, and into gear only when the revs have fallen.
  if(gear!==e.gear){
   e.shift=(e.shift||0)+dt;
   if(e.gear&&e.shift>.15||!e.gear&&e.shift>.25){const was=e.gear;e.gear=was?0:gear;e.shift=0;
    if(!(s.tow&&!s.tow.started))kick(m,was,e.gear,e.rpm,p.idle,1/m.engines.length);}
  }else e.shift=0;
 });
 // On the trailer the engines are off and tilted up out of harm's way. They can
 // be let down and tilted anywhere, and starting them leaves them as they are.
 m.off=!!(s.tow&&!s.tow.started);
 const push=Math.abs(ask.trim)>.02?clamp(ask.trim,-1,1):0;
 if(m.off){
  m.order=m.throttle=0;for(const e of m.engines){e.order=e.gear=0;}
  if(m.churn)m.churn=0;
  // By hand they go where they are put; else where the trailer work left them.
  if(push){m.trim=clamp(m.trim+push*(p.trim.hand[2]||20)*D*dt,p.trim.in*D,p.trim.tilt*D);m.kept=s.tow.tilted=push>0;}
  else if(m.kept!==s.tow.tilted){delete m.kept;m.trim=move(m.trim,s.tow.tilted?p.trim.tilt*D:0,20*D*dt);}
  return m;
 }
 delete m.kept;
 // Off means no drive, whatever the lever says.
 root.TackIgnition.turn(m,root.TackIgnition.kindOf(c.id),ask.off,dt,m.engines.map(e=>e.rpm));
 if(m.key){m.order=0;m.bow=0;}
 m.throttle=m.order;
 // The bow he trims by is the one that stays up, not one thrown up by a wave.
 m.bowHeld=(m.bowHeld??0)+((s.pitch||0)-(m.bowHeld??0))*Math.min(1,dt/.8);
 trim(m,p.trim,ask,way,steer,dt,m.bowHeld);
 if(s.tow&&push)s.tow.tilted=m.trim>(p.trim.out+.5)*D;
 if(s.tow&&!s.tow.tilted&&m.trimAuto&&m.trim>p.trim.out*D)m.trim=move(m.trim,p.trim.out*D,20*D*dt);
 return m;
}
// The engines swing about a bracket on the transom: in towards it, or out and
// up. The trim range is for planing. Beyond it they are tilted up for shallow
// water, and stay there until they are lowered. Only way on presses a powered
// tilt back down.
function trim(m,t,ask,way,steer,dt,bowUp=0){
 const push=Math.abs(ask.trim)>.02?clamp(ask.trim,-1,1):0;
 m.trimAuto=ask.trimAuto!==false;
 // A tap moves them a little. Held, they soon run at full pace.
 m.trimHeld=push?m.trimHeld+dt:0;
 if(m.trimAuto&&!push&&m.trim<=t.out*D+1e-3){
  // Past a speed the bottom will run at less bow-up before she porpoises, and
  // the driver keeps the engines in below that: `high` is the most trim, in
  // degrees, for each speed in m/s.
  const best=Math.min(mix(t.start,t.best,smooth(8,17,way)),t.high?curve(t.high,way):Infinity);
  // With the bow standing high at speed he trims them in, before he eases the
  // throttle.
  const most=mix(best,t.start,smooth(12*D,20*D,bowUp)*smooth(8,17,way));
  m.trim=move(m.trim,(way>13?mix(most,t.turn,steer):most)*D,t.rate*(m.trim>t.out*D?1:.45)*D*dt);
 }else if(push){
  // The switch stops at the end of the trim range. Held on, it tilts them up.
  const end=t.out*D,held=m.trim>=end-1e-6&&push>0;m.trimStop=held?m.trimStop+dt:0;
  const past=m.trim>end+1e-6||m.trimStop>t.stop;
  m.trim=clamp(m.trim+push*mix(t.hand[0],past?t.hand[2]:t.hand[1],smooth(0,.35,m.trimHeld))*D*dt,t.in*D,past?t.tilt*D:end);
 }else m.trimStop=0;
 if(!t.manual&&m.trim>t.out*D&&way>6)m.trim=Math.max(t.out*D,m.trim-t.hand[2]*D*dt);
}
const hub=(p,at,t)=>{const b=p.trim.pivot,x=at.x-b.x,y=at.y-b.y,c=Math.cos(t),s=Math.sin(t);return {x:b.x+x*c+y*s,y:b.y+y*c-x*s,z:at.z};};
// The lower units as steering blades, and as what touches the seabed first.
const tilted=new Map();
function blades(s,c){
 const step=Math.round((s.motor?.trim||0)/D*2)/2,key=c.id+step;let model=tilted.get(key);if(model)return model;
 const b=c.waterBlades.rudder,t=step*D,at=y=>hub(c.propulsion,{x:b.x,y,z:0},t),top=at(b.root),tip=at(b.tip);
 model=Object.create(c);model.waterBlades={...c.waterBlades,rudder:{...b,x:(top.x+tip.x)/2,root:top.y,tip:Math.min(top.y-.02,tip.y),area:b.area*Math.max(.1,Math.cos(t))}};
 tilted.set(key,model);return model;
}
const lifted=(s,c,p)=>p.kind==='rudder'?{...p,...hub(c.propulsion,p,s.motor?.trim||0)}:p;
// The boats with a motor. Each has two settings of the player's own: how strong
// her engines are and how hard she steers, times her standard. Kept by the page,
// never sent to others. 1 is the boat as she is.
// A windsurfer has no engine, and the longship's `engine` is her oars.
const TUNABLE=root.SailingBoats.ALL.filter(c=>c.kind==='motor'&&!c.sailboard||!c.oars&&root.SailingBoatCards.CARDS[c.id]?.gear.includes('engine')).map(c=>c.id);
const tuning={},tuned=(c,key)=>clamp(tuning[c.id]?.[key]??1,.5,key==='steer'?2:10);
// Boats with sails of their own get a third slider: how hard the sails drive
// her. Only the push ahead grows, not the heel, so she sails faster upright.
const sailable=c=>c.kind==='dinghy'||c.kind==='keelboat',sailOf=c=>sailable(c)?tuned(c,'sail'):1;
const powerOf=c=>tuned(c,'power');
const pullOf=c=>(c.handling?.power??1)*tuned(c,'power');
// A bigger engine is matched to its propeller: with k times the power the
// propeller turns the cube root of k faster, as with a taller gear or more
// pitch, so it both pushes harder and screws itself on faster.
const revsOf=c=>Math.cbrt(tuned(c,'power'));
// Her own standard pushes harder with the same propeller, as set for her handling.
const boostOf=c=>c.handling?.power??1;
// More steering counts in full up to half speed and not at all at top speed,
// where more lock or a quicker wheel would throw her over.
// A sailing boat with only a rudder gets more lock, but no more than 40
// degrees, where a rudder starts to stall and turns her less, and a blade
// that grips harder (owner, 30 Dec).
const ruddered=c=>sailable(c)&&!TUNABLE.includes(c.id),rudderGrip=c=>ruddered(c)?tuned(c,'steer'):1,lockOf=c=>ruddered(c)?40*D:60*D;
// Backing, no one gives a boat more than twice her engines: the flat transom
// pushes a wall of water, and with ten times the power she went 58 knots astern
// and lay with her deck under water. With way on ahead all of it is there to
// stop her with. `way` is her speed along the hull, m/s.
const asternPower=(c,way=0)=>{const f=tuned(c,'power');return f>2?mix(2,f,smooth(3,8,way)):f;};
// A hull run far faster than she was drawn for rides on a strip of her keel and
// falls over on one chine: the sports fisher lay at 35 degrees going straight.
// With more power than her own the helmsman and her trim tabs hold her level,
// straight ahead; in a hard turn she leans as before, but no further than
// LEAN. A multihull stands on her hulls and needs none of it. Nothing at x1.
const LEVEL={share:.35,full:4,damp:.3,lean:35*D};
function level(s,c,deep){
 // Her speed through the water, also while she slides or spins.
 const speed=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0));
 const extra=c.hullOffsets?0:smooth(1,LEVEL.full,tuned(c,'power'))*smooth(10,20,speed)*Math.min(1,deep*8);
 if(!extra)return 0;
 const heel=Math.sin(s.heel),straight=1-clamp(Math.abs(s.steerIntent||0),0,1),over=Math.max(0,Math.abs(heel)-Math.sin(LEVEL.lean))*Math.sign(heel);
 return -LEVEL.share*c.mass*c.gravity*(c.hullBeam||c.beam)*extra*(straight*(heel+LEVEL.damp*s.heelRate)+2*over);
}
const steerFactor=(c,way=0)=>{const f=(c.handling?.steer??1)*tuned(c,'steer');return f>1?mix(f,1,smooth(8,20,Math.abs(way))):f;};
// The angle a full wheel gives the engines at this speed.
const travel=(c,forward,m)=>Math.min(50*D,curve(c.hand,Math.abs(forward))*steerFactor(c,forward))*(m?.ease??1);
const curve=(table,x)=>{let i=1;while(i<table.length-1&&x>table[i][0])i++;const [a,p]=table[i-1],[b,q]=table[i];return mix(p,q,clamp((x-a)/(b-a),0,1));};
function wantedRpm(p,e){
 const lever=clamp((Math.abs(e.order)-.04)/.96,0,1);
 return e.gear?mix(p.idle,e.gear>0?p.limit:p.astern,lever):p.idle;
}
// The lever position that asks for these revs ahead.
const leverFor=(c,rpm)=>.04+.96*clamp((rpm-c.propulsion.idle)/(c.propulsion.limit-c.propulsion.idle),0,1);
// Thrust and torque of one propeller at the given turns per second and inflow.
// `blade` is how much more blade a bigger engine's propeller carries before it cavitates.
function propeller(p,rho,n,u,wet,blade=1){
 const d=p.diameter,way=Math.sign(n)||1,turns=Math.abs(n);
 if(turns<.2||wet<=0)return {thrust:-wet*18*u*Math.abs(u),torque:0,wash:0,cavitation:0};
 const J=way*u/(turns*d),kt=clamp(p.kt*(p.advance-J),-.25,p.kt*p.advance*1.1),q=rho*turns*turns*d**4;
 const tip=.5*rho*(u*u+(.7*PI*turns*d)**2),limit=p.cavitation*Math.pow(9.4e5/tip,.6)*tip*p.blade*blade,raw=kt*q*(way<0?p.reverse:1);
 const held=Math.abs(raw)/Math.pow(1+Math.pow(Math.abs(raw)/limit,6),1/6),loss=Math.abs(raw)>1?held/Math.abs(raw):1;
 const thrust=way*Math.sign(raw)*held*wet,area=PI*d*d/4;
 const torque=Math.max(.012,p.kq0-p.kq1*J)*q*d*mix(.25,1,loss)*mix(.12,1,wet)*(way<0?.8:1);
 const wash=thrust>0?Math.sqrt(Math.max(0,u)**2+2*thrust/(rho*area))-Math.max(0,u):0;
 return {thrust,torque,wash,cavitation:1-loss};
}
// How much of a disc or a pipe is below the surface, 0 to 1: its middle lies
// `depth` down and it reaches `r` to either side.
const dipped=(depth,r)=>{const x=clamp(depth/r,-1,1);return .5+(Math.asin(x)+x*Math.sqrt(1-x*x))/PI;};
function accumulator(s,P){
 const out={forward:0,side:0,vertical:0,roll:0,pitch:0,yaw:0};
 out.add=(point,forward,side,up)=>{const t=P.forceMoment(s,point,forward,side,up);
  out.forward+=forward;out.side+=side;out.vertical+=up;out.roll+=t.roll;out.pitch+=t.pitch;out.yaw+=t.yaw;};
 return out;
}
// The lift of the air rammed in under a wing deck between two hulls, N. `head`
// is the wind met from ahead. It grows as her bow comes up and breaks away past
// twelve degrees, and it never carries more than its share of her weight, so it
// helps her over the waves and cannot throw her over backwards.
function tunnelLift(s,c,head){
 const t=c.tunnel,pitch=s.pitch||0,cl=clamp(t.lift+t.slope*pitch,0,t.most)*(1-smooth(12*D,20*D,pitch))*Math.max(0,Math.cos(s.heel));
 return head>0?Math.min(.5*c.airDensity*head*head*t.area*cl,t.share*c.mass*c.gravity):0;
}
function forces(s,c,a,wind,P,env,dt){
 // On shafts the propellers stay put and the rudders behind them turn.
 const m=s.motor,p=c.propulsion,out=accumulator(s,P),angle=c.shafts?0:s.rudder||0,slope=p.slope||0;
 const speed=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy;
 // Tilted out, the thrust points a little down at the stern and lifts the bow.
 const axis={x:Math.cos(angle)*Math.cos(m.trim-slope),y:-Math.sin(m.trim-slope),z:-Math.sin(angle)*Math.cos(m.trim-slope)},w=P.bodyOffset(s,axis);
 let thrust=0,wash=0,shaft=0;
 m.engines.forEach((e,i)=>{
  const at=hub(p,p.positions[i],m.trim),point={x:at.x-(Math.cos(angle)-1)*.25,y:at.y,z:at.z+Math.sin(angle)*.25},hit=P.waterContact(s,point,env);
  const f=hit.relativeX*a.fx+hit.relativeY*a.fy,r=hit.relativeX*a.rx+hit.relativeY*a.ry,u=w.f*f+w.r*r+w.up*hit.relativeZ;
  // Near the surface, or tilted far out at speed, the propeller draws air.
  e.wet=smooth(-.12,.16,hit.depth)*(1-p.air*smooth(p.airFrom,p.airTo,m.trim/D-34*(hit.depth-.42))*smooth(9,18,u)*smooth(.1,.5,Math.abs(e.order)));
  if(s.ground?.depth<c.length)e.wet*=smooth(.04,.35,hit.depth+root.SailingContact.overBed(s,point));
  const engine=e.gear<0?asternPower(c,speed):tuned(c,'power'),strength=(c.handling?.power??1)*engine,rev=Math.cbrt(engine),boost=boostOf(c),load=propeller(p,c.waterDensity,e.gear*e.rpm/60/p.gear*rev,u,e.wet,Math.max(1,rev*rev));
  if(boost!==1){load.thrust*=boost;load.torque*=boost;
   load.wash=load.thrust>0?Math.sqrt(Math.max(0,u)**2+8*load.thrust/(c.waterDensity*PI*p.diameter**2))-Math.max(0,u):0;}
  // What the eye would say: the share of the disc below the surface, tilted as
  // it is, and the same for the mouth of the exhaust. The outboards blow out
  // through the hub.
  e.under=dipped(hit.depth,p.diameter/2*Math.max(.3,Math.cos(m.trim)));
  e.exhaust=p.exhaust?dipped(hit.depth+P.bodyOffset(s,point).up-P.bodyOffset(s,{x:p.exhaust.x,y:p.exhaust.y,z:at.z}).up,p.exhaust.r):dipped(hit.depth,.07);
  // The governor opens the throttle for the revs asked for, as far as the
  // engine can pull. The propeller holds against it through the gearbox.
  // With nothing to hold against, the revs run away, whatever the lever asks for.
  const free=e.gear&&!m.off?(1-smooth(.1,.7,e.wet))*smooth(.04,.16,Math.abs(e.order)):0,half=4*e.under*(1-e.under);
  // Blade by blade in and out of the water the load comes and goes.
  const chop=1+.6*half*(Math.sin(s.time*(9.1+i)+i)+.7*Math.sin(s.time*(15.3-i)+2*i));
  const omega=e.rpm*PI/30,target=mix(wantedRpm(p,e),p.limit*1.02,free)*PI/30,drag=e.gear?load.torque*rev/p.gear/.97*chop:0;
  const open=curve(p.load,wantedRpm(p,e))*(1+p.droop*Math.max(0,1-omega/target));
  // At the limit the ignition is cut until the revs have fallen a little.
  e.cut=e.cut?free>.1&&e.rpm>p.limit*.965:free>.3&&e.rpm>p.limit;
  const pull=e.cut?-45-.03*omega:clamp(drag+6*(target-omega),-45-.03*omega,Math.min(open,curve(p.torque,e.rpm))*strength);
  e.rpm=m.off?Math.max(0,e.rpm-2500*dt):Math.max(p.idle*.6,e.rpm+(pull-drag)/p.inertia*dt*30/PI);
  if(m.key)e.rpm=root.TackIgnition.revs(root.TackIgnition.kindOf(c.id),m.key,i,p.idle);
  e.shown=m.key?e.rpm:counter(e.rpm,p.limit,s.time,i);
  e.thrust=load.thrust;e.wash=load.wash;e.cavitation=load.cavitation;e.load=clamp(pull/(curve(p.torque,e.rpm)*strength)||0,0,1);
  out.add(point,load.thrust*w.f,load.thrust*w.r,load.thrust*w.up);
  // Prop walk: a fixed screw going astern also shoves the stern to one side.
  // As gear.js has it for a sailing boat's screw: above nought to port, below
  // to starboard. Twin screws turning against each other have none.
  if(p.walkAstern&&load.thrust<0)out.add(point,0,p.walkAstern*load.thrust,0);
  // The gearcase below the hull meets the water at the trim she runs at. Set
  // in, it lifts the stern. Set out, it holds the stern down and the bow comes up.
  const ny=P.bodyOffset(s,{x:Math.sin(m.trim)*Math.cos(angle),y:Math.cos(m.trim),z:-Math.sin(m.trim)*Math.sin(angle)}),vn=ny.f*f+ny.r*r+ny.up*hit.relativeZ;
  // Tucked right in at speed, the flow leaves much of the gearcase. With the
  // whole of its side lifting, the stern rose until she ran on a strip of keel
  // too narrow to stand on, and she fell over on one side and turned.
  const tucked=1-(1-1/(1+.4*Math.max(0,-m.trim/D)))*smooth(14,20,u);
  const press=-.5*c.waterDensity*p.gearcase*tucked*e.wet*Math.abs(u)*vn;out.add(point,press*ny.f,press*ny.r,press*ny.up);
  thrust+=load.thrust;wash+=load.wash/m.engines.length;shaft+=e.gear*(e.rpm/6000)/m.engines.length;
 });
 m.thrust=thrust;m.wash=wash*.85;m.shaft=shaft;
 // Screws that fight her way through the water, or bite hard while she all but
 // stands, whip it white and set the hull shaking. 0 to 1.
 if(c.handling){
  const now=m.key?.off?0:Math.max(...m.engines.map(e=>e.gear&&e.wet?smooth(.3,.9,Math.abs(e.order))*Math.max(smooth(1,5,-e.gear*speed),.6*(1-smooth(2,7,Math.abs(speed)))):0));
  m.churn=move(m.churn||0,now,dt*4);
 }
 m.air=m.engines.every(e=>e.wet<.25)?Math.min(1,m.air+dt/.06):m.air<.01?0:m.air*Math.exp(-dt/.35);
 jolt(m,c,out,dt);
 const f=wind.awx*a.fx+wind.awy*a.fy,r=wind.awx*a.rx+wind.awy*a.ry,q=.5*c.airDensity*Math.hypot(f,r),k=c.windage;
 out.add(k.point,q*k.front*f,q*k.side*r,0);
 if(c.tunnel)out.add({x:c.tunnel.x,y:c.tunnel.y,z:0},0,0,tunnelLift(s,c,-f));
 return out;
}
// Slope of the water she sits in: she climbs her own bow wave below planing speed.
const hump=(fn,to=1.15)=>smooth(.24,.52,fn)*(1-smooth(.60,to,fn));
// Pressure, friction and spray on the bottom, and the tubes when they are down.
// Damping that would stop a light craft in less than a step. Taken for the whole
// step at the rate she had when it began, it threw a jetski's bow back harder each
// time, 47 g at the stem. The rate dies away during the step, so the mean of it
// counts, and it is not held back with the load of a slam.
const slowed=(damping,inertia,dt)=>{const share=damping*dt/inertia;return share>1e-3?damping*(1-Math.exp(-share))/share:damping;};
function hull(s,c,a,env,dt,hydro){
 const P=root.SailPhysics,data=strips(c),k=c.bottom,rho=c.waterDensity,out=accumulator(s,P);
 const upAxis=P.bodyOffset(s,{x:0,y:1,z:0}),sideAxis=P.bodyOffset(s,{x:0,y:0,z:1}),mass=c.mass,weight=mass*c.gravity;
 let stiff=0,wettedArea=0,friction=0,length=0,entry=0;
 const speed=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,fn=Math.abs(speed)/Math.sqrt(c.gravity*c.referenceWaterline);
 const reynolds=Math.max(1e5,Math.abs(speed)*4/VISCOSITY),cf=.075/(Math.log10(reynolds)-2)**2+.0004;
 for(const strip of data){
  const keel={x:strip.x,y:strip.keel,z:strip.offset},water=P.waterContact(s,keel,env),slopeF=water.dx*a.fx+water.dy*a.fy,slopeR=water.dx*a.rx+water.dy*a.ry;
  const depthY=slopeF*upAxis.f+slopeR*upAxis.r-upAxis.up,depthZ=slopeF*sideAxis.f+slopeR*sideAxis.r-sideAxis.up;
  if(water.depth<-1.6)continue;
  const keelMotion=P.pointMotion(s,P.bodyOffset(s,keel),a),flowX=keelMotion.x-water.relativeX,flowY=keelMotion.y-water.relativeY,flowZ=keelMotion.z-water.relativeZ;
  for(const {side,normal} of strip.panels){
   const chineDepth=water.depth+depthY*(strip.chine-strip.keel)+depthZ*side*strip.half;
   const low=Math.max(water.depth,chineDepth),high=Math.min(water.depth,chineDepth);
   if(low<=0)continue;
   const fromKeel=water.depth>=chineDepth;
   const at=share=>({x:strip.x,y:mix(strip.keel,strip.chine,share),z:strip.offset+side*strip.half*share});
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
    const rise=Math.max(k.flat,(low-high)/strip.half),wedge=strip.entry/rise*(1+rise*rise)**1.5;
    const q=rho*strip.dx*half*(wedge*dry+strip.wet),load=q*press*press;
    stiff+=2*q*press;entry=Math.max(entry,-vz);
    fx-=n.f*load;fy-=n.r*load;fz-=n.up*load;
    // Spray that reaches the flat chine is turned down and lifts that edge.
    const reach=smooth(.85,1.35,still*pile);
    if(reach){
     const jet=Math.min(9,1.4*press/rise),rail=reach*rho*k.rail*strip.dx*strip.end*jet*jet;
     stiff+=2*rail*jet/Math.max(.05,press)*jet/Math.max(1,jet);
     out.add({x:strip.x,y:strip.chine,z:strip.offset+side*strip.half},upAxis.f*rail,upAxis.r*rail,upAxis.up*rail);
    }
   }
   // The spray rails run fore and aft and stand up from the bottom. Water that
   // comes from outboard meets their upright faces, so they hold her against
   // sliding out. From the keel it runs over their sloping sides.
   const sliding=sideAxis.f*f+sideAxis.r*r+sideAxis.up*vz,held=low>.02?smooth(.25,.8,wet):0;
   const grip=-.5*rho*k.strake*(sliding*side>0?1:.35)*strip.dx*held*sliding*Math.abs(sliding);
   fx+=sideAxis.f*grip;fy+=sideAxis.r*grip;fz+=sideAxis.up*grip;
   out.add(point,fx,fy,fz);
  }
 }
 for(const tube of data.tubes){
  const point={x:tube.x,y:tube.y,z:tube.z},hit=P.waterContact(s,point,env);
  if(hit.depth<=0)continue;
  const depth=Math.min(hit.depth,2*tube.radius),f=hit.relativeX*a.fx+hit.relativeY*a.fy,r=hit.relativeX*a.rx+hit.relativeY*a.ry,down=-hit.relativeZ;
  const width=2*Math.sqrt(Math.max(0,depth*(2*tube.radius-depth)))||0,flat=Math.max(width,tube.radius*.8);
  const cushion=down>0?.5*rho*2.2*flat*tube.dx:.5*rho*.5*flat*tube.dx,vertical=cushion*down*Math.abs(down)+260*depth/tube.radius*tube.dx*down;
  const outward=r*tube.side,sideways=-.5*rho*(outward>0?k.tubeGrip:.5)*depth*tube.dx*r*Math.abs(r);
  // Pushed sideways she rides up on the round of the tube.
  const ride=outward>0?.5*rho*k.tubeRide*Math.min(depth,tube.radius)*tube.dx*r*r*(1-smooth(tube.radius,2*tube.radius,depth)):0;
  stiff+=2*cushion*Math.abs(down);
  out.add(point,-.5*rho*(.006*(width+depth)+.035*depth)*(k.tubeDrag??1)*tube.dx*f*Math.abs(f),sideways,vertical+ride);
 }
 // A bow that swings up or down has to turn the water leaving at the transom.
 const deep=clamp(wettedArea/data.area,0,1);
 // With the engines too far out this grip is lost and she porpoises.
 const calm=1-c.propulsion.bounce*smooth(8,12,(s.motor?.trim||0)/D);
 const steadyPitch=-slowed(k.pitchDamping*calm*data.hulls*rho*PI/2*data[0].half**2*Math.abs(speed)*data[0].x**2*deep,c.pitchInertia,dt)*s.pitchRate;
 const steadyRoll=-slowed(k.rollDamping*data.hulls*rho*data[0].half**4*Math.abs(speed)*deep,c.rollInertia,dt)*s.heelRate;
 // Water in the tanks can also make her slow to turn: ballast.hold is the grip
 // against turning that full tanks add (N m s a radian per m/s). Under power ahead
 // it counts at least as at 12 m/s; gliding, only her own way.
 const tanks=c.ballast?.hold?c.ballast.hold*(s.wakeBallast||0)/c.ballast.max:0;
 out.yaw-=(k.yawHold/steerFactor(c,speed)*smooth(5,13,Math.abs(speed))*Math.abs(speed)+tanks*Math.max(Math.abs(speed),12*smooth(.1,.3,s.motor?.shaft||0)))*deep*s.omega;
 // What a steady turn does to her, as it is seen on film: the bow stays up and
 // she leans well in. A blow from a wave is too short to have this effect.
 // A light craft is thrown about too much to tell the two apart by the time they
 // last, so there only the force that bends her path counts, fins and all.
 const held=out.side+(s.motor?.bite||0),bend=k.turnPath?clamp(held,Math.min(0,-mass*speed*s.omega),Math.max(0,-mass*speed*s.omega)):out.side;
 const m=s.motor??=create(c.propulsion.positions.length);m.load+=(clamp(bend,-k.turnLimit*weight,k.turnLimit*weight)*smooth(3,7,Math.abs(speed))-m.load)*(1-Math.exp(-dt/k.turnTime*mix(k.turnHold,1,smooth(0,.12,deep))));
 out.pitch+=k.turnTrim*Math.abs(m.load)*deep;
 // High on the plane little of her is wet, but that little still leans her.
 // A narrow craft rests on her flat inner panel before she goes right over.
 const rest=k.turnHeel?1-smooth(k.turnHeel*.4,k.turnHeel,s.heel*Math.sign(m.load)):1;
 out.roll+=k.turnRoll*m.load*smooth(0,k.turnWet,deep)*rest;
 // The water she throws out of the turn takes way off her, while she planes.
 out.add(k.centre,-k.turnDrag*Math.abs(m.load)*Math.sign(speed)*smooth(0,.08,deep)*smooth(5,10,Math.abs(speed)),0,0);
 // Below planing speed she sits in the hollow of her own wave, bow up, and has
 // to climb it. The water also leaves the transom, which costs its pressure.
 // A bow wave takes a moment to build and to fall away. Where it is strong, as
 // under a light boat heavy aft, it is followed with that lag, from none.
 // A boat that squats in it has no such wave astern: there it stood her on her
 // bow, lifted the propeller clear and let the engine race, over and over.
 const wave=hump(fn,k.humpTo)*(k.squat?speed>0?1:0:Math.sign(speed));m.bowWave=k.bowLag?(m.bowWave||0)+(wave-(m.bowWave||0))*(1-Math.exp(-dt/k.bowLag)):wave;
 const bow=m.bowWave*k.hump*Math.cos(s.heel)**2,trimStiffness=rho*c.gravity*k.waterBeam*c.referenceWaterline**3/12*.62;
 // It fades as the bow comes clear and less of her rests on that wave.
 out.pitch+=trimStiffness*bow*Math.min(1,wettedArea/data.area)**(k.bowFade??3);
 // A light boat heavy aft squats in that hollow: the water leaving her transom
 // pulls the stern down, until she runs free of her wave and lifts out of it.
 if(k.squat)out.add({x:k.squatX??data[0].x,y:0,z:0},0,0,-k.squat*weight*Math.max(0,m.bowWave)*Math.min(1,wettedArea/data.area));
 // The propeller or the pump draws its water from under the stern. Driven hard
 // below planing speed it lowers the pressure there and pulls the stern down.
 // She weighs what she did, so the water carries the same load further forward,
 // under her centre of weight, and she swings about it: nothing pushes at the
 // bow. It goes with the thrust, and only with the engine driven hard, over half
 // its revs: cruising it is not there, it is gone when the throttle is shut, and
 // there is none going astern. With the stern already deep it draws no further,
 // and leaning or swinging into a turn she gets little of it: it is the start
 // straight ahead, not a hard turn with the throttle open.
 // The strength is set by film of real boats, not measured on a hull.
 // It is the start: the part of the thrust that is speeding her up. A boat held
 // back below planing speed, by a tube in tow or a load, has nothing over and
 // is not pulled down further; else the pull kept her bow up in the hollow
 // and she never got out of it.
 const surge=(speed-(m.lastSpeed??speed))/dt;m.lastSpeed=speed;
 m.surge=(m.surge??0)+(surge-(m.surge??0))*Math.min(1,dt/.25);
 if(k.suck&&speed>=0){
  const revs=m.engines.reduce((n,e)=>n+e.rpm,0)/m.engines.length/c.propulsion.limit;
  const spare=smooth(.03,.2,mass*m.surge/Math.max(1,m.thrust||0));
  const pull=k.suck*Math.max(0,m.thrust||0)*spare*smooth(.55,.8,revs)*hump(fn,k.suckTo??k.humpTo)*(1-smooth(13*D,20*D,s.pitch))*(1-smooth(.15,.45,Math.abs(s.heel)))*(1-smooth(4*D,12*D,Math.abs(s.omega||0)));
  out.add({x:data[0].x,y:0,z:0},0,0,-pull);out.add(hydro.cg,0,0,pull);
 }
 // Backing, a propeller throws its wash forward under the stern, where it runs
 // fast and the pressure drops: the stern digs in although the thrust, below the
 // centre of weight, would lift it. How hard is judged, not measured.
 // Only when she is put astern: one engine backing in a hard turn is not that.
 // As at the start ahead, it is the thrust that is gathering way astern: once
 // she backs at a steady speed the stern rides up again.
 if(k.dig&&m.thrust<0&&(m.order??m.throttle??0)<0){
  const pull=-k.dig*m.thrust*smooth(.03,.2,-mass*m.surge/Math.max(1,-m.thrust));
  out.add({x:data[0].x,y:0,z:0},0,0,-pull);out.add(hydro.cg,0,0,pull);
 }
 const waves=weight*(k.slowWaves*smooth(.12,.34,fn)+k.waves*smooth(.30,.50,fn))*(1-smooth(.75,k.wavesPast,fn));
 const base=k.centre;
 // A wake boat's wedge under the transom is a foil that pulls the stern down.
 // Past some speed it is feathered, so the pull grows no further.
 const down=c.wedge&&s.sternTrim||0;
 if(down&&speed>0){
  const w=c.wedge,at={x:w.x,y:w.y,z:0},hit=P.waterContact(s,at,env),load=.5*rho*Math.min(speed,w.full)**2*w.area*w.lift*w.angle*down*smooth(0,.15,hit.depth);
  if(load)out.add(at,-load*w.angle*down*.5,0,-load);
 }
 // Run too flat, she pushes her bow through the water instead of over it.
 const plough=.5*rho*k.plough*speed*Math.abs(speed)*smooth(1.7,.1,s.pitch/D)*smooth(9,16,Math.abs(speed))*deep;
 out.add(base,-plough,0,0);
 // Going astern the flat transom pushes a wall of water ahead of it. It drags her
 // stern down, and that is why no planing craft is fast this way.
 if(speed<-.2){
  const first=data[0],edge={x:first.x-first.dx/2,y:first.keel,z:0},hit=P.waterContact(s,edge,env),deep=clamp(hit.depth+speed*speed/2/c.gravity*.6,0,k.transom),wall=.5*rho*1.2*2*first.half*deep*speed*speed;
  if(hit.depth>0)out.add({x:edge.x,y:first.keel+deep*.45,z:0},wall,0,-.45*wall);
 }
 out.add(base,-Math.sign(speed)*waves-hydro.buoyancy*Math.max(0,Math.sin(s.pitch))*smooth(.34,.60,fn)*Math.sign(speed),0,0);
 // One step must not throw her back out faster than the water could. The load
 // follows the pressure over the time the entry takes, and settles on it.
 const now=[out.forward,out.side,out.vertical,out.roll,out.pitch,out.yaw],last=m.bottom||now,gain=1/(1+1.4*stiff*dt/mass);
 m.bottom=now.map((v,i)=>last[i]+(v-last[i])*gain);
 // Air under the bottom and the length of the hull take the top of a slam.
 const total=Math.hypot(m.bottom[0],m.bottom[1],m.bottom[2])/(k.slamLimit*weight),cap=Math.pow(1+total**4,-.25);
 const [forward,side,lift,roll,pitch,yaw]=m.bottom.map(v=>v*cap);
 // Weight moved forward presses the bow down, about the centre of it all.
 const leaning=c.lean&&m.lean?m.lean*c.gravity*(c.lean.helm*c.crewMass+c.lean.others*(c.guestMass||0))*Math.min(1,deep*4):0;
 m.slam=Math.max(0,lift/weight-1.25);m.wetArea=wettedArea;m.wetLength=Math.max(0,length-data[0].x);m.friction=friction;
  // Their weight moved along her, a tenth of her length at most 60 cm.
  const shifted=m.shift?m.shift*c.gravity*(c.crewMass+(c.guestMass||0))*Math.min(.6,.1*c.referenceWaterline)*Math.min(1,deep*4):0;
  // With the wheel amidships a hull with the handling for it soon stops turning.
  const stop=c.handling?.stopGrip?-slowed(c.handling.stopGrip*steerFactor(c,speed)*(1-clamp(Math.abs(s.steerIntent||0),0,1))*(1-Math.abs(m.bow))*smooth(0,.1,deep),c.yawInertia,dt)*s.omega:0;
  return {lift,drag:-forward,surge:forward,side,rise:s.heaveVelocity||0,power:0,moment:{roll:roll+steadyRoll+level(s,c,deep),pitch:pitch+steadyPitch-leaning-shifted,yaw:yaw+stop}};
}
// Whether moving the people fore and aft (keys 1, 2 and 3) is worth offering:
// only where they weigh at least 30 % of the boat. Below that it hardly trims her.
const weightShifts=c=>c?.kind==='motor'&&!c.sailboard&&((c.crewMass||0)+(c.guestMass||0))/Math.max(1,c.mass||0)>=.30;
const race=s=>s.motor?.wash||0;
// What the counter on the panel shows. No two engines run quite alike: one lies
// a little over the other, and at idle each hunts by itself. The thrust is
// worked out without it, so it never pulls her off her course.
const counter=(rpm,limit,time,i=0)=>rpm*(1+(i?-.0034:.0034)+(1-smooth(.12,.35,rpm/limit))*(.009*Math.sin(time*(2.1+i*.43)+i)+.006*Math.sin(time*(5.3+i*.7)))+.0012*Math.sin(time*(.31+i*.17)+i*2));
root.SailingPowerboat={weightShifts,TUNABLE,tuning,sailable,sailOf,rudderGrip,lockOf,powerOf,asternPower,pullOf,revsOf,boostOf,steerFactor,kick,age,jolt,KICKS,counter,dipped,create,prepare,setTrim:trim,accumulator,hub,travel,blades,lifted,forces,hull,propeller,race,hump,strips,leverFor,tunnelLift};
});
