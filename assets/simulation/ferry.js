/* Motor ferry: M/F Lillebjørn, Faaborg-Bjørnø. SI units.
 * Length 12.50 m, beam 4.23 m, draught 2.03 m, 20 passengers or one small car
 * are published figures, and so are the single Perkins M215C diesel (158 kW),
 * the one propeller and the bow thruster. AIS shows about 8.5 knots at most.
 * Displacement, propeller size, thruster force and gate are estimates.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),move=(a,b,d)=>a+clamp(b-a,-d,d);
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),KNOT=.514444;
const PERSON=80,CAR=1250,CAR_PLACES=20;
const RAMP={seconds:9,length:1.9,maxSpeed:2.5*KNOT};
// How close the ferry must lie before the crew can get the lines ashore.
const BERTH={distance:4.5,speed:.75,angle:30*Math.PI/180};
const ORDER=['faaborg-havn','bjorno-havn'];
// Which boats are ferries, and where each lies at a quay. A longer ferry than
// Lillebjørn lies further out from the same ramp (berthReach in her config),
// and one with her port in the bow lies bow to the quay (berthBow).
const config=id=>root.SailingBoats?.CONFIGS?.[id];
const isFerry=id=>id==='ferry'||!!config(id)?.carFerry;
const berths=id=>{const c=config(id),reach=c?.berthReach;// A car ferry has her own berth where the chart lays one, such as in Faaborg.
 const at=p=>(c?.carFerry&&p.carBerth)||p.ferryBerth;
 return (root.SeaChart?.ports||[]).filter(p=>at(p)&&(!c?.berthPorts||c.berthPorts.includes(p.id))).map(p=>{
 const b=at(p),fx=Math.cos(b.heading),fy=Math.sin(b.heading),aside=c?.berthAside||0;return reach?{...b,id:p.id,x:b.quayX+fx*reach+fy*aside,y:b.quayY+fy*reach-fx*aside,quayHeading:b.heading,heading:b.heading+(c.berthBow?Math.PI:0)}:{id:p.id,...b};});};
const nameOf=id=>({'faaborg-havn':'Faaborg','bjorno-havn':'Bjørnø','dyreborg-havn':'Dyreborg','avernako-havn':'Avernakø','lyo-havn':'Lyø'})[id]||id;

function create(){
 return {throttle:0,order:0,shaft:0,thrust:0,wash:0,bow:0,bowForce:0,ramp:0,rampOrder:0,moored:null,moorOrder:false,
  passengers:0,car:false,waiting:{},exchange:0,delivered:0,trips:0,lights:false,searchlight:false,horn:0,lastPort:null,notice:null};
}
// Two six-cylinder diesels on one gearbox. The shaft goes its own way; these are
// the counters and what the engines have to carry. As the clutch bites the revs
// sag, and then the heavy machines gather speed one after the other.
const REVS={idle:650,full:2500};
function diesels(s,m,p,dt){
 const all=m.diesels??=[0,1].map(()=>({rpm:REVS.idle,shown:REVS.idle,load:0,sag:0})),turns=Math.abs(m.shaft),bite=m.throttle&&turns<p.idle?turns/p.idle:0;
 const push=clamp(Math.abs(m.thrust||0)/15900,0,1),load=clamp(.10+.70*push+.65*Math.max(0,Math.abs(m.throttle)-turns)+.5*4*bite*(1-bite),0,1);
 all.forEach((e,i)=>{
  e.sag=move(e.sag,4*bite*(1-bite),dt/(bite?.22:.5));
  // The governor lets the revs rise a little when the load goes, never away.
  const wanted=Math.max(REVS.idle,REVS.full*turns*(1+.06*(1-(m.under??1))))-85*e.sag;
  e.rpm+=(wanted-e.rpm)*(1-Math.exp(-dt/(wanted>e.rpm?.55+.13*i:.60+.10*i)));
  e.load+=(load-e.load)*(1-Math.exp(-dt/.18));
  if(m.key){e.rpm=root.TackIgnition.revs('ferry',m.key,i,REVS.idle);e.load=Math.max(e.load,.8*root.TackIgnition.smoke('ferry',m.key,i));}
  e.shown=m.key?e.rpm:root.SailingPowerboat?root.SailingPowerboat.counter(e.rpm,REVS.full,s.time*.6,i):e.rpm;
 });
}
// The gear is thrown with the order, as the clunk is heard: ahead, astern or out.
function clutch(s,m,dt){
 const P=root.SailingPowerboat,was=m.clutch||0,now=Math.sign(m.throttle);
 P?.age(m,dt);if(now===was)return;
 m.clutch=now;P?.kick(m,was,now,m.diesels?.[0]?.rpm??REVS.idle,REVS.idle,1);
}
const loadMass=m=>m.passengers*PERSON+(m.car?CAR:0);
function nearestBerth(s){
 let best=null;
 for(const b of berths(s.boatId)){
  const distance=Math.hypot(b.x-s.x,b.y-s.y);
  if(!best||distance<best.distance)best={...b,distance,off:Math.abs(wrap(s.theta-b.heading))};
 }
 return best;
}
function canMoor(s,berth=nearestBerth(s)){
 return isFerry(s.boatId??'ferry')&&!!berth&&berth.distance<BERTH.distance&&berth.off<BERTH.angle&&Math.hypot(s.vx,s.vy)<BERTH.speed;
}
// People waiting repeat for the same trip number, also in another browser.
function crowd(id,trip){
 const seed=Math.sin((trip+1)*78.233+(id.charCodeAt(0)+id.length)*12.9898)*43758.5453,u=seed-Math.floor(seed);
 return {passengers:3+Math.floor(u*13),car:trip%3===2};
}
function service(s,m,dt){
 if(!m.moored||m.ramp<.98){m.exchange=0;return;}
 const id=m.moored;
 if(m.lastPort!==id){
  // Everybody on board gets off first, one at a time over the ramp.
  if(m.passengers||m.car){
   m.exchange+=dt;
   if(m.car){if(m.exchange>6){m.car=false;m.exchange=0;m.delivered++;}}
   else if(m.exchange>.8){m.passengers--;m.delivered++;m.exchange=0;}
   return;
  }
  if(m.lastPort)m.trips++;
  m.lastPort=id;m.waiting[id]=crowd(id,m.trips);
 }
 const queue=m.waiting[id]??=crowd(id,m.trips);
 if(queue.car){m.exchange+=dt;if(m.exchange>6){queue.car=false;queue.passengers=0;m.car=true;m.exchange=0;}return;}
 if(queue.passengers>0&&!m.car&&m.passengers<CAR_PLACES){m.exchange+=dt;if(m.exchange>.8){queue.passengers--;m.passengers++;m.exchange=0;}}
}
// Before the rudder is solved: engine, gate and lines follow the bridge.
function prepare(s,c,control,dt){
 const m=s.motor??=create(),p=c.propulsion,ask=control?.motor||{};
 if(Number.isFinite(ask.throttle))m.order=clamp(ask.throttle,-1,1);
 const speed=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0));
 root.TackIgnition?.turn(m,'ferry',ask.off,dt,(m.diesels||[{rpm:REVS.idle},{rpm:REVS.idle}]).map(e=>e.rpm));
 // No drive and no thruster with the engines off.
 if(m.key)m.order=0;
 // The gearbox goes through neutral before it takes the other way.
 // In gear the propeller turns with the idling engine at once, 650 of 2500 rpm.
 // The lowest notches slip the clutch, so she can be moved at a walking pace.
 const asked=Math.abs(m.order),inGear=o=>mix(p.idle,1,(o-.04)/.96);
 const target=asked<.04?0:Math.sign(m.order)*(asked<p.slipOrder?mix(p.slipShaft,inGear(p.slipOrder),(asked-.04)/(p.slipOrder-.04)):inGear(asked)),against=target*m.shaft<0;
 const pace=against?p.reverseSeconds:target&&Math.abs(m.shaft)<p.idle?p.clutchSeconds/p.idle:p.spoolSeconds;
 m.throttle=target;m.shaft=move(m.shaft,against?0:target,dt/pace);
 clutch(s,m,dt);
 diesels(s,m,p,dt);
 // Screws driving against the way she carries, or biting while she still
 // stands, whip the water white. Only the fight against her way shudders in the
 // hull. Both 0 to 1.
 if(c.handling){
  const u=(s.vx-(s.waterX||0))*Math.cos(s.theta)+(s.vy-(s.waterY||0))*Math.sin(s.theta),turns=Math.abs(m.shaft);
  const against=smooth(.3,1.5,-Math.sign(m.shaft)*u),bite=m.key?.off?0:smooth(p.idle,.75,turns)*(m.under??1);
  m.churn=move(m.churn||0,bite*Math.max(against,.6*(1-smooth(.5,2.2,Math.abs(u)))),dt*2);
  m.shudder=move(m.shudder||0,bite*against,dt*2);
 }
 m.bow=move(m.bow,m.key?.off?0:clamp(ask.bow||0,-1,1),dt/(c.propulsion.bowSpool||.7));
 m.lights=!!ask.lights;m.searchlight=!!ask.searchlight;m.horn=ask.horn?1:Math.max(0,m.horn-dt*3);
 m.notice=null;
 if(ask.ramp&&speed>RAMP.maxSpeed&&!m.moored){m.notice='ramp-speed';m.rampOrder=0;}
 else m.rampOrder=ask.ramp?1:0;
 m.ramp=move(m.ramp,m.rampOrder,dt/RAMP.seconds);
 m.moorOrder=!!ask.moor;
 if(!m.moorOrder)m.moored=null;
 else if(!m.moored){const b=nearestBerth(s);if(canMoor(s,b))m.moored=b.id;else m.notice='moor-far';}
 if(c.azimuth)root.SailingAzimuth.service(s,m,c,dt);else service(s,m,dt);
 return m;
}
// Extra axial speed the propeller race gives the rudder behind it.
function race(s){return s.motor?.wash||0;}
// Thrust and race with her own standard: the same propeller, pushing harder.
function stronger(p,c,{thrust,wash},u){
 const k=root.SailingPowerboat?.boostOf(c)??1;if(k===1)return [thrust,wash];
 const T=thrust*k,area=Math.PI*p.diameter**2/4;
 return [T,T>0?.72*(Math.sqrt(Math.max(0,u)**2+2*T/(c.waterDensity*area))-Math.max(0,u)):0];
}
// Open-water thrust, linear in the advance ratio, and the race behind it.
function propeller(p,rho,shaft,u){
 const n=shaft*p.revs,D=p.diameter,area=Math.PI*D*D/4,way=Math.sign(n)||1;
 const kt=n?clamp(p.kt0-p.kt1*way*u*(1-p.wake)/(Math.abs(n)*D),-.15,p.kt0*1.15):0;
 const thrust=way*rho*n*n*D**4*kt*(n<0?p.astern:1);
 return {n,thrust,wash:thrust>0?.72*(Math.sqrt(Math.max(0,u)**2+2*thrust/(rho*area))-Math.max(0,u)):0};
}
function forces(s,c,a,wind,P,env,dt){
 const m=s.motor,p=c.propulsion,out={forward:0,side:0,vertical:0,roll:0,pitch:0,yaw:0};
 const add=(point,forward,side,up=0)=>{const t=P.forceMoment(s,point,forward,side,up);
  out.forward+=forward;out.side+=side;out.vertical+=up;out.roll+=t.roll;out.pitch+=t.pitch;out.yaw+=t.yaw;};
 const u=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy;
 // The part of the disc a sea lifts clear of the water gives nothing.
 m.under=root.SailingPowerboat?root.SailingPowerboat.dipped(P.waterContact(s,p.position,env).depth,p.diameter/2):1;
 // With the player's power setting the screw turns as much faster as that engine would swing it.
 const screw=propeller(p,c.waterDensity,m.shaft*(root.SailingPowerboat?.revsOf(c)??1),u),n=screw.n,[full,race]=stronger(p,c,screw,u),thrust=full*m.under,wash=race*m.under;
 m.thrust=thrust;m.wash=wash;
 // A propeller that stands still is a brake, and the square stern digs in
 // when she goes astern.
 const idle=1-smooth(.05,.4,Math.abs(m.shaft));
 add(p.position,-(p.idleDrag*idle+(u<0?p.sternDrag:0))*u*Math.abs(u),0);
 add(p.position,thrust,-(n<0?p.walkAstern:p.walkAhead)*Math.abs(thrust));
 // The tunnel loses grip when water runs past the openings. It is weaker the
 // faster she goes, but always worth using: two fifths are left from 5 knots.
 // A tunnel thruster loses its grip as the water streams past its mouth.
 m.bowForce=m.bow*p.bowThrust*(1-(p.bowFade??.6)*smooth(0,p.bowFadeSpeed||2.6,Math.abs(u)));
 add(p.bowPosition,0,m.bowForce);
 // Air drag on hull and wheelhouse.
 const f=wind.awx*a.fx+wind.awy*a.fy,r=wind.awx*a.rx+wind.awy*a.ry,q=.5*c.airDensity*Math.hypot(f,r),w=c.windage;
 add(w.point,q*w.front*f,q*w.side*r);
 const people=m.passengers*PERSON*c.gravity,car=m.car?CAR*c.gravity:0;
 if(people)add(c.loadPoints.passengers,0,0,-people);
 if(car)add(c.loadPoints.car,0,0,-car);
 // A lowered gate drags through the water once she moves.
 if(m.ramp>.6&&!m.moored)add({x:c.rampHinge.x-1,y:0,z:0},-(m.ramp-.6)*900*u*Math.abs(u),0);
 root.SailingPowerboat?.jolt(m,c,out,dt);
 const b=m.moored&&berths(s.boatId).find(b=>b.id===m.moored);
 if(b){
  const hold=c.berthHold||{k:9000,d:16000,limit:26000,yawK:130000,yawD:160000,yawLimit:90000};
  // Lines and quay take all her own screw and bow thruster can give: full
  // power at the quay moves her a hand's breadth, never off with the ramp down.
  const push=1.5*(Math.abs(m.thrust||0)+Math.abs(m.bowForce||0)),dx=b.x-s.x,dy=b.y-s.y,limit=Math.max(hold.limit,push),yawLimit=Math.max(hold.yawLimit,push*c.length*.5);
  const k=Math.max(hold.k,push/.4),d=Math.max(hold.d,2*Math.sqrt(k*c.mass));
  const fx=k*dx-d*s.vx,fy=k*dy-d*s.vy,scale=Math.min(1,limit/(Math.hypot(fx,fy)||1));
  add({x:0,y:0,z:0},(fx*a.fx+fy*a.fy)*scale,(fx*a.rx+fy*a.ry)*scale);
  // And she does not swing at the lines either: her full rudder turns her a couple of degrees.
  const yawK=Math.max(hold.yawK,yawLimit/.04),yawD=Math.max(hold.yawD,2*Math.sqrt(yawK*c.mass*c.length*c.length/12));
  out.yaw+=clamp(-yawK*wrap(s.theta-b.heading)-yawD*s.omega,-yawLimit,yawLimit);
 }
 return out;
}
root.SailingFerry={create,prepare,forces,propeller,race,canMoor,isFerry,nearestBerth,berths,nameOf,crowd,loadMass,RAMP,BERTH,PERSON,CAR,ORDER,REVS};
});
