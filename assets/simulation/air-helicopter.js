/* A small two-seat piston helicopter with a teetering two-bladed rotor, a tail
 * rotor and skids. Its numbers stand on a typical trainer of that kind (see
 * docs/LUFT.md for sources and which numbers are estimates); it carries no
 * maker's name.
 *
 * The rotor is momentum theory with blade elements for the thrust and torque,
 * an inflow that lags, ground effect (Cheeseman and Bennett), more lift with
 * speed through the inflow (translational lift), a vortex ring when she sinks
 * into her own downwash, and rotor revolutions that the engine, the governor
 * and the air keep up or let fall, so that she can autorotate.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const A=root.TackAir,{D,G,RHO_AIR,RHO_WATER,clamp,mix,smooth,V,Q}=A;

const CARD={
 id:'libel',name:'Libel',kind:'air',type:'helicopter',
 // Gross weight with two aboard and fuel, and her inertias about the centre of mass.
 mass:622,inertia:[220,700,550],
 length:8.8,height:2.7,
 rotor:{radius:3.835,blades:2,chord:.19,slope:5.7,twist:-8*D,cd0:.010,rpm:520,inertia:140,hub:[0,0,1.55],
  // Blade pitch at the root; with the twist that is about 0° to 13° three quarters out,
  // low enough that the air coming up through the disc keeps her turning with the engine off.
  collective:{low:5*D,high:20*D},cyclic:14*D,lag:.09,inflowLag:.12,blowback:.06},
 tail:{radius:.535,rpm:3330,arm:-4.4,height:.55,pitch:{low:-8*D,high:22*D},slope:5.5,solidity:.12,cd0:.012},
 // Lycoming O-320 class: four cylinders at 2,652 o/min geared down to the rotor.
 engine:{rpm:2652,cylinders:4,power:97700,idle:.18,governor:{p:8,i:8,correlator:.55},
  // Fuel in US gallons (main tank 19.2 usable) and gallons an hour; oil in °F and psi.
  fuel:{usable:19.2,start:16,idle:2.5,full:10},oil:{idle:25,cruise:75,cold:60,hot:200,minutes:4}},
 // Fuselage drag areas: forward, side and up-down, and where they act.
 drag:{front:.65,side:3.2,down:3.0},
 fin:{at:[-4.3,0,.5],area:.32},
 stabiliser:{at:[-4.0,0,.3],area:.35},
 skids:[[1.0,1.0,-1.05],[1.0,-1.0,-1.05],[-1.0,1.0,-1.05],[-1.0,-1.0,-1.05]],
 // The cabin and tail boom: where water or ground first touches if not on the skids.
 hullPoints:[[1.6,0,-.4],[.4,.6,-.6],[.4,-.6,-.6],[-1.2,0,-.5],[-4.6,0,.2],[-4.6,0,.9],[0,0,1.2]],
 limits:{landing:2.5,crash:4.5,roll:28*D},
 easy:{climb:3.5,sink:3,slowSink:1.5,touch:.45,glide:28,turnBank:30*D,cruise:44,bank:20*D,pitchMax:18*D,yawRate:45*D,speedHold:true}
};

function create(world,{x=0,y=0,z,theta=0,card=CARD,flying=false,speed=0}={}){
 const g=world.ground?.(x,y),floor=g==null?world.water(x,y,0):g,s=A.createBody(card,{x,y,z:z??floor+1.05,theta});
 Object.assign(s,{kind:'helicopter',rotorSpeed:0,rotorAngle:0,tailAngle:0,engineOn:false,engineStart:0,
  collective:0,pedal:0,cyclic:[0,0],tilt:[0,0],inflow:0,thrust:0,power:0,torque:0,tailThrust:0,
  gov:0,vrs:0,groundEffect:1,onGround:true,wet:0,hold:{x,y},climbI:0,load:0,fuel:card.engine.fuel?.start??16,oilTemp:card.engine.oil?.cold??60,oilPressure:0});
 // Already in the air: engine running, rotor at speed, lever where she hovers.
 if(flying)Object.assign(s,{engineOn:true,engineStart:1,gov:.12,rotorSpeed:card.rotor.rpm*2*Math.PI/60,onGround:false,vx:Math.cos(theta)*speed,vy:Math.sin(theta)*speed,collective:hoverCollective(s,card)});
 return s;
}

// Thrust coefficient and torque coefficient from collective, advance and inflow.
function bladeElement(c,theta0,mu,lambda){
 const r=c.rotor,sigma=r.blades*r.chord/(Math.PI*r.radius),a=r.slope;
 const ct=.5*sigma*a*(theta0*(1/3+mu*mu/2)+r.twist*(1/4+mu*mu/4)-lambda/2);
 const cq=ct*lambda+sigma*r.cd0/8*(1+4.6*mu*mu);
 return {ct,cq,sigma};
}

function step(s,input,world,dt,env={}){
 if(s.crashed){settleWreck(s,world,dt);return s;}
 const c=s.card,r=c.rotor,sub=4,h=dt/sub;
 for(let i=0;i<sub;i++)substep(s,input,world,h,env);
 s.time+=dt;
 return s;
}

function substep(s,input,world,dt,env){
 const c=s.card,r=c.rotor,t=s.time,air=A.airOf(world,t),acc=A.accumulator(s),easy=env.difficulty!=='hard';
 const ang=A.angles(s.q),R=r.radius,area=Math.PI*R*R,omega0=r.rpm*2*Math.PI/60;
 // Engine: on, off, or starting; the governor holds the rotor's revolutions.
 if(input.engine==='start'&&!s.engineOn){s.engineOn=true;s.engineStart=0;}
 if(input.engine==='stop')s.engineOn=false;
 if(s.engineOn)s.engineStart=Math.min(1,s.engineStart+dt/8);
 // Controls. Easy: the sticks ask for climb, attitude and turn; Hard: they are the controls.
 s.agl=s.z+c.skids[0][2]-surfaceUnder(world,s.x,s.y,t);
 {const g=world.ground?.(s.x,s.y);s.overWater=g==null||g<world.water(s.x,s.y,t);}
 controls(s,input,ang,easy,dt,c);
 // Rotor disc: tilted by the cyclic through the flapping lag.
 const lag=1-Math.exp(-dt/r.lag);
 s.tilt[0]+=(s.cyclic[0]*r.cyclic-s.tilt[0])*lag;s.tilt[1]+=(s.cyclic[1]*r.cyclic-s.tilt[1])*lag;
 // The disc's axis in body axes: forward cyclic tips it forward, right cyclic to the right.
 const axis=V.norm([Math.sin(s.tilt[0]),-Math.sin(s.tilt[1]),1]);
 const hub=A.pointWorld(s,r.hub),hubVel=V.sub(A.pointVelocity(s,r.hub),air.at(hub)),vb=acc.toBody(hubVel);
 const omega=Math.max(1,s.rotorSpeed),tip=omega*R;
 // Air through the disc: along the axis (climb) and across it (advance).
 const vAxis=V.dot(vb,axis),vAcross=Math.hypot(...V.sub(vb,V.scale(axis,vAxis)));
 const mu=vAcross/tip,lambdaC=vAxis/tip;
 // Blowback: with speed the disc flaps back, which steadies her.
 s.tilt[0]-=r.blowback*mu*dt*60*lag;
 const theta0=mix(r.collective.low,r.collective.high,s.collective);
 // Inflow: solved by a few fixed-point steps, then lagged.
 let li=s.inflow||.03;
 for(let k=0;k<6;k++){const {ct}=bladeElement(c,theta0,mu,lambdaC+li);const want=Math.max(0,ct)/(2*Math.sqrt(mu*mu+(lambdaC+li)**2)+1e-4);li=mix(li,want,.5);}
 s.inflow+=(li-s.inflow)*(1-Math.exp(-dt/r.inflowLag));
 let lambda=lambdaC+s.inflow,{ct,cq}=bladeElement(c,theta0,mu,lambda);
 // Vortex ring: sinking at about the speed of her own downwash with little speed
 // across, the rotor loses lift and shakes.
 const vh=Math.sqrt(c.mass*G/(2*RHO_AIR*area)),sink=-vAxis/vh,across=vAcross/vh;
 const vrs=smooth(.25,.6,sink)*(1-smooth(.9,1.5,sink))*(1-smooth(.35,.8,across))*smooth(.15,.4,s.collective);
 s.vrs+=(vrs-s.vrs)*(1-Math.exp(-dt/.6));
 ct*=1-.35*s.vrs*(1+.3*Math.sin(t*7.3+Math.sin(t*2.1)*3));
 // Ground effect from the height of the hub above whatever is under her.
 const under=surfaceUnder(world,hub[0],hub[1],t),zr=Math.max(.3,(hub[2]-under)/R);
 s.groundEffect=zr<2.5?1/Math.max(.72,1-(1/(4*zr))**2):1;
 const thrust=Math.max(0,ct)*RHO_AIR*area*tip*tip*s.groundEffect*smooth(.25,.6,omega/omega0);
 const rotorTorque=cq*RHO_AIR*area*tip*tip*R;
 s.thrust=thrust;
 acc.body(V.scale(axis,thrust),r.hub);
 // The disc's own drag in edgewise flow and damping of the fuselage's rates.
 const damp=thrust*.02;acc.moment([-s.w[0]*damp*8,-s.w[1]*damp*8,-s.w[2]*120]);
 // Through translational lift (about 3-14 m/s across the disc) the rear of the
 // disc meets air already pushed down: less lift there, and with the blades'
 // lag the disc rolls her to the right (transverse flow), and she shudders.
 s.etl=smooth(2.5,5,vAcross)*(1-smooth(9,14,vAcross))*smooth(.5,1,thrust/(c.mass*G));
 acc.moment([(c.transverse??90)*s.etl,0,0]);
 // Tail rotor: driven off the main rotor, its thrust pushes the tail to the right.
 const tr=c.tail,tOmega=s.rotorSpeed*tr.rpm/r.rpm,tTip=tOmega*tr.radius,tArea=Math.PI*tr.radius**2;
 const tPitch=mix(tr.pitch.low,tr.pitch.high,(s.pedal+1)/2);
 const tailAt=[tr.arm,0,tr.height],tailVel=acc.toBody(V.sub(A.pointVelocity(s,tailAt),air.at(A.pointWorld(s,tailAt))));
 const tLambda=(tailVel[1])/Math.max(1,tTip)+.04;
 const tct=Math.max(-.01,.5*tr.solidity*tr.slope*(tPitch/3-tLambda/2)),tThrust=tct*RHO_AIR*tArea*tTip*tTip;
 s.tailThrust=tThrust;
 acc.body([0,-tThrust,0],tailAt);
 const tailTorque=Math.abs(tThrust)*(Math.abs(tLambda)*tTip)/Math.max(1,tOmega)+tr.solidity*tr.cd0/8*RHO_AIR*tArea*tTip*tTip*tr.radius;
 // The engine turns the rotor; the rotor's drag turns the cabin the other way.
 const gearTail=tr.rpm/r.rpm,need=rotorTorque+tailTorque*gearTail;
 // The governor's memory only builds once the engine has run up, so the rotor does not overspeed.
 const err=(omega0-s.rotorSpeed)/omega0;s.gov=s.engineStart<1?0:clamp(s.gov+err*c.engine.governor.i*dt*(err<0?3:1),-.2,1.2);
 const throttle=s.engineOn?clamp(c.engine.idle+c.engine.governor.p*err+s.gov+s.collective*(c.engine.governor.correlator??.35),0,1)*s.engineStart:0;
 const engineTorque=throttle*c.engine.power/Math.max(omega0*.5,s.rotorSpeed);
 s.load=s.engineOn?clamp(engineTorque*s.rotorSpeed/c.engine.power,0,1.2):0;s.power=engineTorque*s.rotorSpeed;
 // Fuel burns with the load, and the oil warms to it (as the seaplane's).
 const e=c.engine;
 if(e.fuel&&s.engineOn){s.fuelFlow=mix(e.fuel.idle,e.fuel.full,clamp(s.load,0,1));s.fuel=Math.max(0,(s.fuel??e.fuel.start)-s.fuelFlow/3600*dt);if(s.fuel<=0){s.engineOn=false;s.events.push('tom');}}
 if(e.oil){const o=e.oil,hot=s.engineOn?mix(o.cold+80,o.hot,clamp(s.load,0,1)):o.cold;s.oilTemp=(s.oilTemp??o.cold)+(hot-(s.oilTemp??o.cold))*dt/(o.minutes*60);
  s.oilPressure=s.engineOn?mix(o.idle,o.cruise,clamp(s.rotorSpeed/omega0,0,1))*(1+.25*clamp((150-s.oilTemp)/90,0,1)):0;}
 s.rotorSpeed=clamp(s.rotorSpeed+(engineTorque-need)/r.inertia*dt,0,omega0*1.25);
 // The cabin feels the rotor's torque about the mast: a counter-clockwise rotor
 // turns her nose right.
 acc.moment(V.scale(axis,-rotorTorque*smooth(0,.3,s.rotorSpeed/omega0)));
 s.torque=rotorTorque;s.rotorAngle=(s.rotorAngle+s.rotorSpeed*dt)%(Math.PI*2);s.tailAngle=(s.tailAngle+tOmega*dt)%(Math.PI*2);
 // Fuselage, fin and stabiliser.
 const vBody=acc.toBody(V.sub([s.vx,s.vy,s.vz],air.at([s.x,s.y,s.z]))),q=.5*RHO_AIR;
 acc.body([-q*c.drag.front*vBody[0]*Math.abs(vBody[0]),-q*c.drag.side*vBody[1]*Math.abs(vBody[1]),-q*c.drag.down*vBody[2]*Math.abs(vBody[2])],[0,0,0]);
 A.surface(acc,s,air,{at:c.fin.at,area:c.fin.area,chord:[1,0,0],normal:[0,1,0],cd0:.02,curve:{slope:3.5,stall:18*D,clMax:1}});
 A.surface(acc,s,air,{at:c.stabiliser.at,area:c.stabiliser.area,chord:[1,0,0],normal:[0,0,1],cd0:.02,curve:{slope:3.5,stall:18*D,clMax:1}});
 // Skids on ground or water, and the cabin in the water.
 contacts(s,acc,world,dt,t);
 A.integrate(s,acc,c.mass,c.inertia,dt);
 A.limits(s,world,dt);
 judge(s,world,t);
}

function surfaceUnder(world,x,y,t){const g=world.ground?.(x,y),w=world.water(x,y,t);return g==null||g<w?w:g;}

function controls(s,input,ang,easy,dt,c){
 const e=c.easy,ramp=(v,want,rate)=>v+clamp(want-v,-rate*dt,rate*dt);
 if(!easy){
  // The collective lever stays where it is put; the cyclic and pedals spring back.
  if(input.collective!=null)s.collective=clamp(input.collective,0,1);
  // From the keys the lever moves slowly enough to be set by a few per cent.
  else s.collective=clamp(s.collective+(input.collectiveUp||0)*.22*dt,0,1);
  s.cyclic[0]=ramp(s.cyclic[0],clamp(input.pitch||0,-1,1),3);s.cyclic[1]=ramp(s.cyclic[1],clamp(input.roll||0,-1,1),3);
  // Right pedal (yaw +1) takes pitch off the tail rotor, and the torque turns her right.
  s.pedal=ramp(s.pedal,.2-clamp(input.yaw||0,-1,1)*.8,3);
  return;
 }
 // Easy: climb or sink at the rate asked, hold the attitude asked and turn at the rate asked.
 // She waits on the ground with the lever down until the rotor is up to speed.
 const omega0=c.rotor.rpm*2*Math.PI/60,ready=s.engineOn&&s.rotorSpeed>.95*omega0;
 // Coming down she sinks slowly when she has little speed, which keeps her out of
 // her own downwash (vortex ring), and slower still as the skids near the ground.
 const up=(input.climb||0),slow=Math.hypot(s.vx,s.vy)<8,sink=Math.min(slow?e.slowSink:e.sink,Math.max(e.touch,(s.agl??99)*.35));
 // A pilot does not ask more climb than the engine gives: near full power the
 // climb asked eases off, so the lever is not pulled until the revolutions sag.
 const spare=1-smooth(.8,.97,s.load||0),hover=hoverCollective(s,c);
 let wantVz=up>0?up*e.climb*Math.max(.15,spare):up*sink;
 // Over water Easy stops a metre above it and warns: skids are no floats. On
 // Easy she never settles in (owner, 31 Dec: Easy is to be easy).
 const floor=e.waterFloor??1;
 if(s.overWater&&!s.onGround&&up<0&&!s.dunk){
  if(s.agl<floor+.6){if(!s.warned){s.warned=true;s.events.push('vandvarsel');}s.dunkHeld=(s.dunkHeld||0)+dt;}
  wantVz=Math.max(wantVz,clamp((floor-s.agl)*1.2,-sink,1));
  if(e.dunkAfter!=null&&s.dunkHeld>e.dunkAfter)s.dunk=true;}
 if(up>=0){s.dunkHeld=0;if(!s.overWater||s.agl>floor+3){s.warned=false;s.dunk=false;}}
 // Engine stopped in the air: Easy flies the autorotation. The lever keeps the
 // rotor at its revolutions, the nose holds the gliding speed, and near the
 // ground she flares to slow down and pulls the lever to cushion the touch.
 const auto=!s.engineOn&&!s.onGround&&s.rotorSpeed>.3*omega0,h=s.agl??99,glide=e.glide;
 if(!auto)s.cushion=false;
 if(auto){const rpm=s.rotorSpeed/omega0;
  // Once she starts to cushion she keeps at it down to the ground, aiming at half a metre a second.
  s.cushion=s.cushion||h<1.2+Math.max(0,-s.vz)*.45;
  // In the flare the lever is not raised: the revolutions are let rise and
  // stored for the cushion, and she does not balloon.
  if(!s.cushion){const flare=h<20;if(!flare)s.climbI=clamp(s.climbI+(rpm-1.03)*dt*.6,0,.6);
   const gov=clamp(s.climbI+(rpm-1.03)*3,0,1);s.collective=ramp(s.collective,flare?Math.min(s.collective,gov):gov,1.5);}
  else s.collective=ramp(s.collective,clamp(s.collective+(-.5-s.vz)*.6,0,1),2.5);}
 else if(!ready||(s.onGround&&up<=0)){s.collective=ramp(s.collective,0,.6);s.climbI=0;}
 else{s.climbI=clamp(s.climbI+(wantVz-s.vz)*dt*.08,-.3,.3);s.collective=ramp(s.collective,clamp(hover+(wantVz-s.vz)*.09+s.climbI,0,1),1.2);}
 // Wanted attitude: from the stick, or to stop her drifting when the stick is let go.
 const f=[Math.cos(ang.theta),Math.sin(ang.theta)],l=[-f[1],f[0]];
 const vf=s.vx*f[0]+s.vy*f[1],vl=s.vx*l[0]+s.vy*l[1],flying=s.onGround?0:1;
 // The flare starts at about twenty metres and trades the speed for lift and
 // revolutions, a little more for each metre lower; she keeps a little nose up after it, so she touches at a run
 // and not at gliding speed.
 const autoPitch=h>20?clamp((vf-glide)*.06,-.5,.5):h>4?clamp((vf-6-(h-4)*1.3)*.08-Math.max(0,s.vz)*.5,0,1.2):clamp((vf-5)*.03,0,.3);
 // Forward stick asks for speed up to her cruise, and gives way when the lever
 // cannot hold the height.
 const short=clamp((wantVz-s.vz-1)*.4,0,.7),room=input.pitch>0?(1-smooth(.85,1,vf/e.cruise))*(1-short):1;
 // Let go at a walking pace she keeps the spot where she was let go, so W and S
 // alone take her straight up and down onto it.
 const still=!input.pitch&&!input.roll&&!input.yaw&&Math.hypot(s.vx,s.vy)<3&&flying&&!auto;
 if(s.onGround&&!auto)s.spot={x:s.x,y:s.y};else if(!still)s.spot=null;else if(!s.spot)s.spot={x:s.x,y:s.y};
 const ex=s.spot?s.spot.x-s.x:0,ey=s.spot?s.spot.y-s.y:0,toF=clamp((ex*f[0]+ey*f[1])*.25,-1.5,1.5),toL=clamp((ex*l[0]+ey*l[1])*.25,-1.5,1.5);
 const wantPitch=input.pitch?-input.pitch*e.pitchMax*room+(vf>e.cruise?(vf-e.cruise)*.02:0):auto?autoPitch*e.pitchMax:clamp((vf-toF)*.09,-.6,.6)*e.pitchMax*flying;
 // Drifting left she banks right to stop, and drifting right she banks left.
 // A slow memory of the drift trims out the tail rotor's push to the side.
 s.driftI=flying&&!input.roll?clamp((s.driftI||0)+vl*dt*.04,-.15,.15):(s.driftI||0)*.99;
 // With speed, A and D bank her into a turn as a pilot would, and the pedals
 // keep the nose along the way she goes.
 const fast=smooth(8,16,Math.abs(vf))*flying,yaw=clamp(input.yaw||0,-1,1),speed=Math.max(8,Math.hypot(s.vx,s.vy));
 const level=input.roll?input.roll*e.bank:(clamp((vl-toL)*.09,-.6,.6)+s.driftI)*e.bank*flying;
 const wantRoll=input.roll?level:mix(level,yaw*e.turnBank,fast*Math.abs(yaw));
 // Cyclic tips the disc; pitch nose down is forward cyclic.
 // Standing on the skids the stick is held in the middle: levelling the cabin
 // on a sloping quay would tip the disc and walk her off it.
 const standing=s.onGround&&up<=0&&!auto&&Math.hypot(s.vx,s.vy)<3;
 s.cyclic[0]=standing?ramp(s.cyclic[0],0,2):clamp((ang.pitch-wantPitch)*3.2+s.w[1]*-.9,-1,1);
 s.cyclic[1]=standing?ramp(s.cyclic[1],0,2):clamp((wantRoll-ang.roll)*3.2-s.w[0]*.9,-1,1);
 // Pedals: hold the turn rate asked; the integral finds the pedal that the torque needs.
 const turning=-G*Math.tan(ang.roll)/speed+clamp(vl/speed,-.3,.3)*1.5,wantYaw=mix(-yaw*e.yawRate,turning,fast),err=s.w[2]-wantYaw;
 s.yawI=clamp((s.yawI||0)-err*dt*6,-1,1);
 s.pedal=clamp(.2+s.yawI-err*6,-1,1);
}
// Collective that about holds her in a hover out of ground effect.
function hoverCollective(s,c){
 const r=c.rotor,T=c.mass*G,area=Math.PI*r.radius**2,omega=r.rpm*2*Math.PI/60,tip=omega*r.radius;
 const sigma=r.blades*r.chord/(Math.PI*r.radius),ct=T/(RHO_AIR*area*tip*tip*Math.max(.8,s.groundEffect)),li=Math.sqrt(ct/2);
 const theta0=(ct/(.5*sigma*r.slope)+li/2-r.twist/4)*3;
 return clamp((theta0-r.collective.low)/(r.collective.high-r.collective.low),0,1);
}

function contacts(s,acc,world,dt,t){
 const c=s.card;s.onGround=false;s.wet=0;s.contacts.length=0;
 for(const p of c.skids){
  const w=A.pointWorld(s,p),g=world.ground?.(w[0],w[1]),water=world.water(w[0],w[1],t);
  if(g!=null&&g>=water-.05){const hit=A.groundContact(acc,s,world,p,{k:90000,c:9000,mu:.75});if(hit){s.onGround=true;s.contacts.push({at:hit.p,v:hit.v,ground:true});}}
  else if(w[2]<water){
   // Skids are no floats: a little buoyancy from the tubes, much drag.
   const depth=water-w[2],v=A.pointVelocity(s,p);
   acc.at([-v[0]*400*Math.min(1,depth),-v[1]*400*Math.min(1,depth),Math.min(depth,.1)*RHO_WATER*G*.04-v[2]*600],p);
   s.wet=Math.max(s.wet,depth);s.contacts.push({at:w,v,water:true});
  }
 }
 // The cabin in the water floats a little, and drags.
 for(const p of c.hullPoints){
  const w=A.pointWorld(s,p),water=world.water(w[0],w[1],t),g=world.ground?.(w[0],w[1]);
  if(g!=null&&g>w[2]){A.groundContact(acc,s,world,p,{k:120000,c:12000,mu:.9});s.contacts.push({at:w,hull:true,ground:true});}
  else if(w[2]<water){const depth=water-w[2],v=A.pointVelocity(s,p);acc.at([-v[0]*900,-v[1]*900,Math.min(depth,.8)*RHO_WATER*G*.12-v[2]*1500],p);s.wet=Math.max(s.wet,depth+1);s.contacts.push({at:w,v,water:true,hull:true});}
 }
}

// Hard landings, rolling over, a blade in the water or on the ground.
function judge(s,world,t){
 const c=s.card,r=c.rotor,ang=A.angles(s.q);
 for(const k of s.contacts){const sink=-(k.v?.[2]??0);
  if(k.hull&&k.ground&&sink>c.limits.landing)return crash(s,'hård landing');
  if(!k.hull&&sink>c.limits.crash)return crash(s,'for hårdt ned');}
 if(s.onGround&&Math.abs(ang.roll)>c.limits.roll)return crash(s,'væltet');
 // The turning blades: the main rotor's disc as it is tilted, out at the tips
 // and part way in, and the tail rotor's. Under the ground or the water, or into
 // a house, a mast, a quay or a tree, they break and she goes down (owner, 31 Dec).
 if(s.rotorSpeed>5){
  for(const [p,tail] of bladePoints(c)){const w=A.pointWorld(s,p),under=surfaceUnder(world,w[0],w[1],t);
   const who=tail?'halerotoren':'rotoren';
   if(w[2]<under+.05)return crash(s,who+' ramte '+(world.ground?.(w[0],w[1])!=null?'jorden':'vandet'),true);
   const hit=world.solid?.(w[0],w[1],w[2]);if(hit)return crash(s,who+' ramte '+hit,true);}
 }
 if(s.wet>1.4)return crash(s,'i vandet');
 if(world.obstacles){const hit=world.obstacles(s.x,s.y,s.z,r.radius);if(hit)return crash(s,'rotoren '+hit,true);}
}
// Where the blades are tried, in the craft's frame: eight tips, eight points two
// thirds out, and the tail rotor's hub and four tips.
const BLADES=new WeakMap();
function bladePoints(c){
 let list=BLADES.get(c);if(list)return list;list=[];const r=c.rotor,tr=c.tail;
 for(let k=0;k<8;k++){const a=k*Math.PI/4;for(const f of [1,.62])list.push([V.add(r.hub,[Math.cos(a)*r.radius*f,Math.sin(a)*r.radius*f,0]),false]);}
 for(const [dx,dz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])list.push([[tr.arm+dx*tr.radius,.16,tr.height+dz*tr.radius],true]);
 BLADES.set(c,list);return list;
}
// broke: the blades hit something and are broken off; they stop at once.
function crash(s,why,broke=false){s.crashed=why;s.events.push('havari');s.engineOn=false;if(broke){s.broken=true;s.events.push('blade');}}
// After a crash she sinks in water or lies still on land; nothing breaks the numbers.
function settleWreck(s,world,dt){
 // On land she rests on her skids when upright and on her side when rolled over.
 const ang=A.angles(s.q),up=Math.max(0,Math.cos(ang.roll)*Math.cos(ang.pitch)),rest=.6+(-s.card.skids[0][2]-.6)*up;
 const water=world.water(s.x,s.y,s.time),g=world.ground?.(s.x,s.y),floor=g!=null&&g>water?g+rest:water-1.2;
 s.vx*=.96;s.vy*=.96;s.vz=0;s.w=[0,0,0];s.rotorSpeed*=s.broken?.75:.9;s.z+=(floor-s.z)*Math.min(1,dt*.8);s.time+=dt;
}

// What the instruments show.
function hud(s,world){
 const ang=A.angles(s.q),under=surfaceUnder(world,s.x,s.y,s.time),c=s.card,omega0=c.rotor.rpm*2*Math.PI/60;
 const rotor=s.rotorSpeed/omega0,start=s.engineStart||0;
 // The engine runs up on its own while the clutch takes up the belts; once
 // joined its needle lies on the rotor's. Stopped, it reads nothing.
 const engineRpm=s.engineOn?Math.max(rotor,.55*Math.min(1,start*5)):Math.max(0,(s.engineRpmLeft||0));
 // Manifold pressure: the air outside when the engine stands, less at idle, more with load.
 const manifold=s.engineOn&&start>.05?12+13.5*clamp(s.load,0,1.2):29.9;
 return {speed:Math.hypot(s.vx,s.vy),height:s.z-under,climb:s.vz,heading:ang.theta,pitch:ang.pitch,roll:ang.roll,
  rotor,engineRpm,manifold,starting:s.engineOn&&start<.12,clutch:s.engineOn&&start<1,onGround:s.onGround,
  load:s.load,engine:s.engineOn,collective:s.collective,vrs:s.vrs,groundEffect:s.groundEffect,crashed:s.crashed,overWater:world.ground?.(s.x,s.y)==null,
  // For the panel: the skids over the sea's mean level (the altimeter), the
  // skids over what is under her (the radar height), the speed through the air and over the ground,
  // fuel and oil.
  // The airspeed is her way through the air, the wind taken off: hovering in
  // a breeze the needle stands on the wind, flying downwind it reads less than
  // the ground speed.
  airspeed:(()=>{const w=world.wind?.(s.x,s.y,s.time)||[0,0];return Math.hypot(s.vx-w[0],s.vy-w[1]);})(),
  altitude:s.z+c.skids[0][2],agl:Math.max(0,s.z+c.skids[0][2]-under),groundSpeed:Math.hypot(s.vx,s.vy),
  fuel:s.fuel,fuelFlow:s.fuelFlow||0,oilTemp:s.oilTemp,oilPressure:s.oilPressure||0};
}

root.TackHelicopter={CARD,create,step,hud,bladeElement,hoverCollective};
});
