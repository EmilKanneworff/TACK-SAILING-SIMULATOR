/* A car ferry driven by two azimuth thrusters aft, built on top of ferry.js:
 * the bridge, gate, lines, diesels and mooring are those of the motor ferry.
 * Here are only the pods that turn all the way round, the big bow port, and a
 * service that counts many cars and passengers. SI units.
 *
 * Helm and lever: the lever gives the revs of both pods. Ahead they point
 * forward and the helm turns them. Astern they swing half round, each over its
 * own side, so their side forces cancel. With the lever in neutral the helm
 * turns both pods square across and they push the stern sideways.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),move=(a,b,d)=>a+clamp(b-a,-d,d);
const PI=Math.PI,NEUTRAL=.04;
// The share of the revs the helm alone asks for with the lever in neutral, and
// the most she gives with the port open.
const SIDEWAYS=.45,OPEN=.25;
function prepare(s,c,control,dt){
 const F=root.SailingFerry,m=s.motor??=F.create(),p=c.propulsion,ask={...control?.motor};
 let order=Number.isFinite(ask.throttle)?clamp(ask.throttle,-1,1):m.order;
 const open=m.ramp>.02;
 // At the quay the lines stay and the screws stand until the port is shut.
 if(open&&m.moored){ask.moor=true;order=0;}
 else if(open)order=clamp(order,-OPEN,OPEN);
 const helm=clamp((s.rudder||0)/c.rudderMax,-1,1),still=Math.abs(order)<NEUTRAL,kick=still&&!ask.moor&&Math.abs(helm)>.05;
 // ferry.js runs the engines, the gate, the lines and the service. It is given
 // the size of the order; the direction is where the pods point.
 m.shaft=m.revs||0;m.order=Math.abs(m.order);
 F.prepare(s,c,{motor:{...ask,throttle:kick?Math.abs(helm)*SIDEWAYS:Math.abs(order)}},dt);
 m.revs=m.shaft;m.order=order;
 if(!still)m.astern=order<0;
 m.pods??=[{angle:0},{angle:0}];
 const turn=s.rudder||0;
 m.pods.forEach((pod,i)=>{
  // Port is i=0: it goes round through negative angles, starboard through positive.
  const to=kick?-Math.sign(helm)*PI/2:m.astern?(i?PI:-PI)-turn:-turn;
  pod.angle=move(pod.angle,to,p.swing*dt);
  // A pod that is still swinging round gives way to its own wash: the bridge
  // holds it back until it points within a quarter turn of where it is sent,
  // so the lever astern never first drives her ahead.
  pod.aim=Math.max(0,Math.cos(to-pod.angle));
 });
 const along=(Math.cos(m.pods[0].angle)+Math.cos(m.pods[1].angle))/2;
 // What the lever, the sounds and the words see: revs with the way they push.
 m.shaft=m.revs*along;m.throttle*=order<0?-1:1;
 return m;
}
function forces(s,c,a,wind,P,env,dt){
 const F=root.SailingFerry,m=s.motor,p=c.propulsion,shaft=m.shaft;
 // Air, loads, port, bow thrusters and the hold of the berth are the ferry's.
 m.shaft=0;const out=F.forces(s,c,a,wind,P,env,dt);m.shaft=shaft;
 const add=(point,forward,side,up=0)=>{const t=P.forceMoment(s,point,forward,side,up);
  out.forward+=forward;out.side+=side;out.vertical+=up;out.roll+=t.roll;out.pitch+=t.pitch;out.yaw+=t.yaw;};
 const u=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,v=(s.vx-(s.waterX||0))*a.rx+(s.vy-(s.waterY||0))*a.ry,omega=s.omega||0;
 let total=0;
 p.pods.forEach((at,i)=>{
  const pod=m.pods[i],cos=Math.cos(pod.angle),sin=Math.sin(pod.angle);
  // The water that meets the pod, along the way it points.
  const inflow=u*cos+(v+omega*at.x)*sin;
  m.under=root.SailingPowerboat?root.SailingPowerboat.dipped(P.waterContact(s,at,env).depth,p.diameter/2):1;
  // The player's Motorkraft turns the pods faster, as on the other motor boats.
  const thrust=F.propeller(p,c.waterDensity,(m.revs||0)*(root.SailingPowerboat?.revsOf(c)??1),inflow).thrust*m.under*(pod.aim??1);
  pod.thrust=thrust;total+=thrust;
  add(at,thrust*cos,thrust*sin);
 });
 m.thrust=total*(Math.cos(m.pods[0].angle)<0?-1:1);m.wash=0;
 // The bulb's own drag: felt creeping ahead, gone at service speed, and
 // larger going astern, where the water meets its blunt back.
 const b=c.bulb;
 if(b){const t=clamp((Math.abs(u)-b.from)/(b.to-b.from),0,1),k=u<0?b.astern:b.creep*(1-t*t*(3-2*t));add(b.point,-k*u*Math.abs(u),0);}
 // ferry.js knows of one car; the rest of the deck load is added here.
 const more=Math.max(0,(m.cars||0)-(m.car?1:0));
 if(more)add(c.loadPoints.car,0,0,-more*F.CAR*c.gravity);
 return out;
}
// People and cars waiting for a trip, the same in every browser.
function crowd(id,trip,c){
 const F=root.SailingFerry,n=F.crowd(id,trip).passengers,k=F.crowd(id,trip+7).passengers;
 return {passengers:Math.min(c.service.passengers,n*4+k),cars:Math.min(c.service.cars,4+k)};
}
// First everything off over the ramp, then on: one car at a time.
function service(s,m,c,dt){
 m.cars??=0;
 const F=root.SailingFerry,last=F.berths(c.id).find(b=>b.id===m.lastPort);
 // With no other berth to call at she comes back: once well away, it is a new call.
 if(!m.moored&&last&&Math.hypot(s.x-last.x,s.y-last.y)>300)m.lastPort='sea';
 m.car=m.cars>0;
 if(!m.moored||m.ramp<.98){m.exchange=0;return;}
 const id=m.moored,{carSeconds,boardSeconds}=c.service;
 const step=(seconds,act)=>{m.exchange+=dt;if(m.exchange>seconds){act();m.exchange=0;m.car=m.cars>0;}};
 if(m.lastPort!==id){
  if(m.cars){step(carSeconds,()=>{m.cars--;m.delivered++;});return;}
  if(m.passengers){step(boardSeconds,()=>{m.passengers--;m.delivered++;});return;}
  if(m.lastPort)m.trips++;
  m.lastPort=id;m.waiting[id]=crowd(id,m.trips,c);
 }
 const queue=m.waiting[id]??=crowd(id,m.trips,c);
 if(queue.cars>0&&m.cars<c.service.cars)step(carSeconds,()=>{queue.cars--;m.cars++;});
 else if(queue.passengers>0&&m.passengers<c.service.passengers)step(boardSeconds,()=>{queue.passengers--;m.passengers++;});
 else m.exchange=0;
}
root.SailingAzimuth={prepare,forces,service,crowd,race:()=>0};
});
