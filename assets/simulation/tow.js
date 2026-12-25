/* The boat trailer behind the pickup, the boat while she rests on it, and the
 * steps of a launch. SI units. The car itself is in pickup.js. The trailer's own
 * frame has its origin on the ground between its axles: x forward, y up, z to the
 * right. Car and trailer are posed like a boat (x, y, heave, theta, pitch, heel),
 * so points on them are found the same way.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const D=Math.PI/180,G=9.81,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,move=(a,b,d)=>a+clamp(b-a,-d,d);
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);},wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const {CAR,ground,axes,stand,pose:poseCar}=g.SailingPickup;
// What each boat rides on. The seat is where the boat's own origin stands, so
// that her keel lies on the rollers and her weight a little ahead of the axles.
const TRAILERS={
 // Her own brakes work when the car holds back, and not astern.
 rib:{mass:690,brakes:6000,ball:480,tilts:true,hitch:{x:7.6,y:.48},axles:[.43,-.43],tyre:.33,tyreWidth:.20,track:2.10,width:2.36,tail:-2.35,frame:.44,
  seat:{x:2.0,y:1.12},
  // Rollers under the keel, a pair on each side of it, and the stop at the bow.
  keel:[-2.1,-.6,1.0,2.6,4.2],roller:.62,side:{at:[-1.85,-.35],z:.62},stop:{x:6.22,y:1.42},
  winch:{x:6.36,y:1.27},eye:{x:4.0,y:.17},straps:{x:-3.75,z:.98,y:.10},bow:4.72,beam:1.35},
 // A light trailer with one axle. Two carpeted bunks take the side rollers' place.
 jetski:{mass:170,brakes:0,ball:90,hitch:{x:3.8,y:.48},axles:[0],tyre:.29,tyreWidth:.155,track:1.46,width:1.64,tail:-1.55,frame:.38,
  seat:{x:.46,y:.80},
  keel:[-1.2,-.4,.4],roller:.53,side:{at:[-1.05,-.05],z:.32},bunks:{z:.32,from:-1.35,to:.55},stop:{x:2.13,y:.89},
  winch:{x:2.24,y:.84},eye:{x:1.66,y:.05},straps:{x:-1.79,z:.27,y:.03},bow:1.86,beam:.595}
};
// The angle between car and trailer where the corner of the tray meets the bow.
const LOCK=62*D,SHARP=38*D;
// A keel on rollers: stiff grease up on the dry, easy once they are wet.
const ROLL={dry:.20,wet:.07};
const slip=()=>g.SailingSlipway;
// A vector in the frame of a pose, out to the world and back.
function turn(p,v){
 const ch=Math.cos(p.heel),sh=Math.sin(p.heel),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch),a=axes(p.theta),uy=ch*v.y-sh*v.z,r=sh*v.y+ch*v.z,f=cp*v.x-sp*uy;
 return {x:f*a.fx+r*a.rx,y:f*a.fy+r*a.ry,z:sp*v.x+cp*uy};
}
function unturn(p,w){
 const ch=Math.cos(p.heel),sh=Math.sin(p.heel),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch),a=axes(p.theta),f=w.x*a.fx+w.y*a.fy,r=w.x*a.rx+w.y*a.ry,uy=cp*w.z-sp*f;
 return {x:cp*f+sp*w.z,y:ch*uy+sh*r,z:ch*r-sh*uy};
}
const at=(p,v)=>{const w=turn(p,v);return {x:p.x+w.x,y:p.y+w.y,z:p.heave+w.z};};
const into=(p,w)=>unturn(p,{x:w.x-p.x,y:w.y-p.y,z:w.z-p.heave});
const still=()=>({x:0,y:0,heave:0,theta:0,pitch:0,heel:0,vx:0,vy:0,heaveVelocity:0,omega:0,pitchRate:0,heelRate:0});

// The trailer hangs on the ball and stands on its wheels.
function poseTrailer(t){
 const T=TRAILERS[t.id],p=t.trailer,ball=at(t.car,{x:CAR.hitch.x,y:CAR.hitch.y,z:0}),a=axes(p.theta),h=T.track/2;
 let run=T.hitch.x;
 for(let i=0;i<3;i++){
  p.x=ball.x-run*a.fx;p.y=ball.y-run*a.fy;
  const feet=stand(p,T.axles.flatMap(x=>[[x,-h],[x,h]]));
  p.heave=feet.height;p.heel=Math.atan2(feet.lean,T.track);
  p.pitch=Math.asin(clamp((ball.z-p.heave-T.hitch.y*Math.cos(p.pitch))/T.hitch.x,-.6,.6));
  run=T.hitch.x*Math.cos(p.pitch)-T.hitch.y*Math.sin(p.pitch);
 }
}
// Where the boat's origin is when she lies in her cradle, and how it moves.
function seat(t,s){
 const T=TRAILERS[t.id],p=t.trailer,q=turn(p,{x:T.seat.x,y:T.seat.y,z:0});
 Object.assign(s,{x:p.x+q.x,y:p.y+q.y,heave:p.heave+q.z,theta:p.theta,pitch:p.pitch,heel:p.heel,omega:p.omega,pitchRate:p.pitchRate,heelRate:p.heelRate,
  vx:p.vx-p.omega*q.y,vy:p.vy+p.omega*q.x,heaveVelocity:p.heaveVelocity+p.pitchRate*T.seat.x});
}

// What may not be driven through: the walls beside the ramp, the edge of the
// quay, the beam at the foot of the ramp, the ends of the yard and its posts. Positive is
// how far the worst corner is on the wrong side.
function outside(t){
 const S=slip(),T=TRAILERS[t.id],a=axes(t.car.theta),b=axes(t.trailer.theta),y=S.yard;let worst=-1;
 const test=(p,q,x,z,reach)=>{
  const {u,v}=S.local(p.x+x*q.fx+z*q.rx,p.y+x*q.fy+z*q.ry),side=Math.abs(v);
  const yard=Math.max(u-y.to,y.from-u,y.left-v,v-y.right),ramp=Math.max(side-S.half,reach?u-reach:-1,-2-u);
  worst=Math.max(worst,Math.min(yard,ramp));
 };
 for(const z of [-CAR.width/2,CAR.width/2]){test(t.car,a,CAR.wheelbase+CAR.front,z,0);test(t.car,a,1.6,z,0);test(t.car,a,-CAR.rear,z,0);}
 for(const z of [-T.width/2,T.width/2]){test(t.trailer,b,T.axles.at(-1)-T.tyre,z,S.end-.3);test(t.trailer,b,T.axles[0]+T.tyre,z,0);}
 // A post against the side of the car or of the trailer.
 for(const [u,v,r] of S.posts){
  const w=S.world(u,v);
  for(const [p,q,from,to,half] of [[t.car,a,-CAR.rear,CAR.wheelbase+CAR.front,CAR.width/2],[t.trailer,b,T.tail,T.hitch.x-1,T.width/2]]){
   const dx=w.x-p.x,dy=w.y-p.y,x=dx*q.fx+dy*q.fy,z=dx*q.rx+dy*q.ry,ox=Math.max(from-x,x-to),oz=Math.abs(z)-half;
   worst=Math.max(worst,r-(ox>0&&oz>0?Math.hypot(ox,oz):Math.max(ox,oz)));
  }
 }
 return worst;
}

// Easy starts in line with the ramp, Hard a little askew.
const START={easy:{u:-13.5,v:0,turn:0},hard:{u:-17,v:2.6,turn:-8*D}};
// Where to stop on the dry: the trailer's axles so far from the edge.
const STOP={from:-8.5,to:.2};
function create(id='rib',{difficulty='easy',place=START[difficulty]||START.easy}={}){
 const S=slip(),T=TRAILERS[id],axle=S.world(place.u,place.v),theta=S.heading+place.turn,run=T.hitch.x-CAR.hitch.x;
 const t={id,car:{...still(),...g.SailingPickup.create()},trailer:{...still(),roll:[0,0]},
  lashed:true,strap:{on:true,length:0,pull:0},line:{on:false,length:0,pull:0},bristle:0,rollers:0,winch:0,share:1,load:0,pull:0,depth:0,touching:0,
  work:null,stage:'drive',notice:null,aboard:false,lowered:!T.tilts,started:false,wet:false,down:!T.tilts,near:false,deep:false,halt:false,soon:0,shove:0,far:9,free:0,adrift:false,gap:-1,closing:0,bendRate:0,home:null,sharp:false,parked:false,blocked:null,waited:0,time:0,bumps:0,straightened:0,lastWay:0};
 t.car.theta=t.trailer.theta=theta;t.car.x=axle.x+run*Math.cos(theta);t.car.y=axle.y+run*Math.sin(theta);
 poseCar(t.car);poseTrailer(t);poseTrailer(t);t.strap.length=reach(t);
 return t;
}
// From the winch to the eye in the stem when she lies against the stop.
const reach=t=>{const T=TRAILERS[t.id];return Math.hypot(T.winch.x-T.seat.x-T.eye.x,T.winch.y-T.seat.y-T.eye.y);};
// Places the boat on her trailer in the yard, with everything made fast.
function begin(s,id,options){
 s.tow=create(id,options);seat(s.tow,s);
 if(s.motor){s.motor.trim=62*D;s.motor.order=s.motor.throttle=0;}
 return s;
}

// The hand on the wheel. A trailer turns the opposite way when it is pushed,
// and it runs away sideways unless the car keeps following it. On Easy that is
// done for the player, who only says where the trailer should go.
function steering(t,ask,dt,easy){
 const car=t.car,p=t.trailer,T=TRAILERS[t.id],steer=clamp(ask.steer||0,-1,1);let want=steer*g.SailingPickup.lock(car.speed);
 if(ask.wheel!=null)want=ask.wheel;
 else if(easy&&(car.speed<-.02||ask.drive<0&&car.speed<.3)){
  const S=slip(),bend=wrap(car.theta-p.theta),off=wrap(p.theta-S.heading),side=S.local(p.x,p.y).v;
  // Left alone, the trailer is guided back to the middle of the ramp.
  const aim=clamp(.20*side,-.5,.5),hold=steer?steer*.34:clamp(T.hitch.x*.34*(off-aim),-.55,.55);
  const c=-CAR.hitch.x,rate=(-Math.sin(bend)/T.hitch.x-.75*(bend-hold))/(1+c*Math.cos(bend)/T.hitch.x);
  want=clamp(Math.atan(CAR.wheelbase*rate),-CAR.steer,CAR.steer);
 }
 g.SailingPickup.steering(car,want,dt);
}
// What the car has behind it: the trailer's weight on the slope, the boat while
// she lies on it, and the water the trailer has to push away.
function drive(t,ask,dt){
 const car=t.car,T=TRAILERS[t.id],p=t.trailer,boat=t.lashed?t.heavy*t.share:0,way=Math.cos(car.theta-p.theta),wet=clamp(-p.heave/.8,0,1);
 const train={mass:T.mass+(t.lashed?t.heavy/G:0),ball:T.ball*(1-wet*.5)+.055*t.share*t.heavy,brake:T.brakes,drag:700*wet,
  force:(-(T.mass*G*(1-.12*wet)+boat)*Math.sin(p.pitch)+(t.lashed?0:t.pull))*way};
 return g.SailingPickup.drive(car,{drive:t.work||t.halt?0:ask.drive,stop:t.halt,slow:smooth(-2,4,slip().local(p.x,p.y).u)},train,dt);
}
// One step of the train along its wheels.
function roll(t,dt){
 const car=t.car,p=t.trailer,T=TRAILERS[t.id];t.sharp=Math.abs(wrap(car.theta-p.theta))>SHARP&&!t.home;if(!car.speed){t.closing=t.bendRate=0;return true;}
 const a=axes(car.theta),bend=car.theta-p.theta,c=-CAR.hitch.x,bends=Math.abs(wrap(bend));
 // Close to folding, or to a wall, the driver creeps, so nothing meets at speed.
 const folding=car.speed<0&&t.bendRate*Math.sign(wrap(bend))>0,near=t.gap>-.7&&t.closing>.02;
 const slowly=Math.min(folding?.22+3.2*Math.max(0,LOCK-bends):9,near?.22+2*Math.max(0,-t.gap):9);
 if(!t.home&&Math.abs(car.speed)>slowly)car.speed=Math.sign(car.speed)*Math.max(slowly,Math.abs(car.speed)-5*dt);
 const turnRate=-car.speed*g.SailingPickup.curve(car.steer);
 const swing=(car.speed*Math.sin(bend)-c*turnRate*Math.cos(bend))/T.hitch.x;
 const old=[car.x,car.y,car.theta,p.theta],before=outside(t),lock=Math.abs(wrap(bend));
 car.x+=car.speed*a.fx*dt;car.y+=car.speed*a.fy*dt;car.theta+=turnRate*dt;p.theta+=swing*dt;
 poseCar(car);poseTrailer(t);
 const now=outside(t),bent=Math.abs(wrap(car.theta-p.theta));
 if(!t.home&&(now>0&&now>before+1e-7||bent>LOCK&&bent>lock)){
  [car.x,car.y,car.theta,p.theta]=old;poseCar(car);poseTrailer(t);
  const hard=Math.abs(car.speed);if(hard>.12){t.bumps++;t.notice=now>0&&now>before?'bump':'jackknife';}
  car.speed=0;t.blocked=now>0&&now>before?'bump':'jackknife';return false;
 }
 t.closing=(now-before)/dt;t.gap=now;t.bendRate=turnRate-swing;t.blocked=null;return true;
}

// What the helper drives once the boat is afloat: up, round and into a bay.
const PATH=[[2,0],[-11,0],[-15,.9],[-18.6,3.3],[-21,7],[-22,11],[-22,18.5]];
function bringHome(t,dt){
 const S=slip(),car=t.car,L=CAR.wheelbase,here=S.local(car.x,car.y),h=t.home;
 while(h.leg<PATH.length-1&&Math.hypot(PATH[h.leg][0]-here.u,PATH[h.leg][1]-here.v)<3.4)h.leg++;
 const last=PATH.at(-1),left=Math.hypot(last[0]-here.u,last[1]-here.v);
 if(h.leg===PATH.length-1&&(left<1.6||here.v>last[1]-1.4)){t.parked=Math.abs(car.speed)<.02;return {drive:-.8*Math.sign(car.speed>.05),wheel:0};}
 // Up the ramp he keeps to the middle of it.
 const goal=here.u>-7?S.world(here.u-6,0):S.world(...PATH[h.leg]);
 const ahead=wrap(Math.atan2(goal.y-car.y,goal.x-car.x)-car.theta),d=Math.max(3,Math.hypot(goal.x-car.x,goal.y-car.y));
 return {drive:left<6?.18:here.u>0?.34:.42,wheel:clamp(-Math.atan(2*L*Math.sin(ahead)/d),-CAR.steer,CAR.steer)};
}

// What takes time. The rest is done at once.
const JOBS={lashings:2.6,strap:2.2,board:1.8,lower:.3,start:1.1,cast:.7};
/* The one next thing to do, and what stands in the way of it. First the driver:
 * drive, stop, lashings, back, brake, strap, slide, board. Then the skipper:
 * lower, start, cast. `again` is for an engine full of water. */
function next(s){
 const t=s.tow;if(!t)return null;const car=t.car,say=(id,why)=>({id,ok:!why,why:why||null});
 if(t.aboard){
  if(!t.lowered)return say('lower');
  if(!t.started)return say('start',!t.down?'lowering':!t.wet&&'dry');
  return t.line.on?say('cast'):null;
 }
 if(car.stalled)return say('again');
 const rolls=Math.abs(car.speed)>=.03,u=slip().local(t.trailer.x,t.trailer.y).u;
 if(t.lashed){
  if(u<STOP.from)return say('drive',!car.park&&'away');
  if(u>STOP.to&&!car.park)return say('brake');
  return say(rolls?'stop':'lashings');
 }
 if(t.strap.on)return !t.deep?say('back',!car.park&&'shallow'):!car.park?say('brake'):say('strap',rolls&&'moving');
 if(t.stage!=='afloat')return t.waited>6&&t.share>.5?say('back',!car.park&&'stuck'):say('slide','sliding');
 return car.park?say('board',rolls?'moving':!t.near&&'hauling'):say('brake');
}
function work(s,t,ask,dt){
 // Asked for a moment too early, with the brake on, it is done when she stands.
 t.soon=ask.act?0:Math.max(0,t.soon-dt);
 if((ask.act||t.soon)&&!t.work){
  const n=next(s),id=n?.id;if(!n||t.soon&&!n.ok)return;
  if(!n.ok&&n.why==='moving'&&t.car.park)t.soon=2;else if(!n.ok)t.notice=n.why;
  else if(id==='brake')t.car.park=true;else if(id==='drive'||id==='back')t.car.park=false;else if(id==='stop')t.halt=true;
  else if(JOBS[id])t.soon=0,t.work={id,left:JOBS[id],whole:JOBS[id]};
 }
 // Back to the car, as long as she lies at the jetty.
 if(ask.back&&t.aboard&&t.line.on&&!t.work){if(t.near){t.aboard=t.started=false;t.stage='afloat';}else t.notice='far';}
 if(!t.work)return;
 // Nobody works on a trailer that rolls.
 if(!t.aboard&&Math.abs(t.car.speed)>.12){t.work=null;t.notice='moving';return;}
 if((t.work.left-=dt)>0)return;
 const id=t.work.id;t.work=null;
 if(id==='lashings'){t.lashed=false;t.bristle=0;}
 if(id==='strap'){t.strap.on=false;t.strap.pull=0;if(!t.line.on){t.line.on=true;t.line.length=30;}t.waited=t.free=0;t.far=9;}
 if(id==='board'){t.aboard=true;t.stage='aboard';}
 if(id==='lower')t.lowered=true;
 if(id==='start')t.started=true;
 // The ramp is left free once she is off.
 if(id==='cast'){t.line.on=false;t.line.pull=0;if(slip().local(t.car.x,t.car.y).u>-7)t.home={leg:0,wait:1.5};else t.parked=true;}
}

// Runs before the boat's own step.
function step(s,c,ask,env,dt){
 const t=s.tow;if(!t)return;ask=ask||{};t.notice=null;t.heavy=c.mass*G;work(s,t,ask,dt);if(t.parked)return;
 const car=t.car,p=t.trailer,was={car:[car.x,car.y,car.heave,car.theta,car.pitch,car.heel],trailer:[p.x,p.y,p.heave,p.theta,p.pitch,p.heel]};
 const easy=(ask.difficulty??env.difficulty)!=='hard';
 t.time+=dt;
 if(!t.aboard){
  if(ask.park!=null)car.park=ask.park;
  // He brakes to a stop, and stands there until the pedal is let go of.
  if(t.halt&&!car.speed&&!ask.drive)t.halt=false;
  const held=car.held;steering(t,ask,dt,easy);drive(t,ask,dt);if(car.held&&!held)t.notice='held';
 }else if(!t.home)drive(t,{},dt);
 else if(t.home.wait>0)t.home.wait-=dt;
 else{const order=bringHome(t,dt);car.park=t.parked;steering(t,order,dt,false);drive(t,order,dt);}
 const way=Math.sign(Math.abs(car.speed)>.15?car.speed:0);if(way){if(way>0&&t.lastWay<0&&!t.aboard)t.straightened++;t.lastWay=way;}
 roll(t,dt);
 // Rate of each pose, so what stands on it is carried along.
 for(const [q,o] of [[car,was.car],[p,was.trailer]]){
  q.vx=(q.x-o[0])/dt;q.vy=(q.y-o[1])/dt;q.heaveVelocity=(q.heave-o[2])/dt;q.omega=(q.theta-o[3])/dt;q.pitchRate=(q.pitch-o[4])/dt;q.heelRate=(q.heel-o[5])/dt;
 }
 for(let i=0;i<2;i++)p.roll[i]+=(p.vx*Math.cos(p.theta)+p.vy*Math.sin(p.theta)-(i?-1:1)*p.omega*TRAILERS[t.id].track/2)*dt/TRAILERS[t.id].tyre;
 if(t.work?.id==='strap')t.winch+=2.5*dt;
 // Water over the bonnet stops the engine.
 const a=axes(car.theta);if(!car.stalled&&-ground(car.x+(CAR.wheelbase+CAR.front)*a.fx,car.y+(CAR.wheelbase+CAR.front)*a.fy)>.62){car.stalled=true;t.notice='stalled';}
 t.pull=0;t.load=0;t.touching=0;
 const stern=at(p,{x:TRAILERS[t.id].tail+.35,y:0,z:0});t.depth=(s.hydro?.waterHeight??0)-ground(stern.x,stern.y);
 if(t.lashed)seat(t,s);
}
// The engines may start when they are down and what drives her is under water.
function afloat(t,s,c,T){
 const m=s.motor,p=c.propulsion;t.down=!T.tilts||m.trim<=p.trim.out*D;
 t.wet=t.down&&p.positions.every(q=>{const h=g.SailingPowerboat.hub(p,q,m.trim);return (s.hydro?.waterHeight??0)-at(s,h).z>.08;});
}
// The outermost cleat of the jetty takes the bow line.
const cleat=()=>{const S=slip(),j=S.jetty;return {...S.world(j.to-.35,j.at-j.half+.12),z:j.deck+.95};};
// Runs after the boat's own step. Lashed down, she goes where the trailer goes.
function settle(s,c,dt){
 const t=s.tow;if(!t||t.parked)return;
 const lift=s.hydro?.buoyancy||0,T=TRAILERS[t.id];
 if(t.line.on){const q=cleat(),e=at(s,{...T.eye,z:0});t.near=Math.hypot(q.x-e.x,q.y-e.y)<2.6&&Math.hypot(s.vx,s.vy)<.8;}
 if(t.aboard&&!t.started)afloat(t,s,c,T);
 if(t.lashed){t.share=clamp(1-lift/t.heavy,0,1);t.deep=false;seat(t,s);return;}
 t.share+=(clamp(t.load/t.heavy,0,1.5)-t.share)*(1-Math.exp(-dt/.12));
 // So much of her floats that she slides off when she is let go.
 t.deep=t.share<(t.deep?.42:.34);
 if(!t.aboard&&!t.strap.on){
  const b=into(t.trailer,{x:s.x,y:s.y,z:s.heave});
  // How long since she last came a bit further off.
  if(b.x<t.far-.25){t.far=b.x;t.waited=0;}else t.waited+=dt;
  t.free=t.touching?0:t.free+dt;t.adrift=Math.abs(b.z)>1.6;
  if(t.stage==='drive'&&!t.touching&&clear(s,t,T))t.stage='afloat';
 }
}

// No part of her is over the trailer any more. The wind may take her off sideways.
function clear(s,t,T){
 for(let x=-T.bow*.8;x<=T.bow;x+=T.bow*.3)for(const z of [-T.beam,T.beam]){
  const q=into(t.trailer,at(s,{x:Math.min(x,T.bow),y:0,z:x>T.bow*.6?z*.3:z}));if(q.x>T.tail-.2&&q.x<T.hitch.x&&Math.abs(q.z)<T.width/2)return false;
 }
 return true;
}
// Forces from the rollers, the bow stop, the strap, the line and the helper's
// hands. They act at the points where they touch, so the stern lifts first and
// the bow stays down until she floats.
function support(s,c,out){
 const t=s.tow;if(!t||t.lashed)return;
 const P=g.SailPhysics,T=TRAILERS[t.id],p=t.trailer,a=axes(s.theta),X=turn(p,{x:1,y:0,z:0}),Y=turn(p,{x:0,y:1,z:0}),Z=turn(p,{x:0,y:0,z:1}),weight=c.mass*G,dt=P.CONFIG.fixedDt;
 const push=(b,x,y,z)=>{
  const m=P.forceMoment(s,b,x*a.fx+y*a.fy,x*a.rx+y*a.ry,z);
  out.fx+=x;out.fy+=y;out.fz+=z;out.roll+=m.roll;out.pitch+=m.pitch;out.yaw+=m.yaw;
 };
 const motion=(b,w)=>{
  const v=P.pointMotion(s,P.bodyOffset(s,b),a),q=turn(p,w);
  return {x:v.x-(p.vx-p.omega*q.y),y:v.y-(p.vy+p.omega*q.x),z:v.z-(p.heaveVelocity+p.pitchRate*w.x)};
 };
 const dot=(u,v)=>u.x*v.x+u.y*v.y+u.z*v.z;
 if(!t.parked){
  const k=weight/3/.018,d=2*.55*Math.sqrt(k*c.mass/5),lines=g.PowerboatLines,v=lines.LINES[c.id];let load=0,contact=null,slip=0,lead=0;
  const roller=(x,y,z)=>{
   const w={x,y,z},b=into(s,at(p,w));if(b.x<v.transom||b.x>v.stem-.1||Math.abs(b.z)>v.chineZ(b.x))return;
   const pen=b.y-lines.bottom(c,b.x,b.z);if(pen<=-.02||pen>.45)return;
   // On the side rollers the bottom leans in, and that keeps her upright.
   const rise=z?Math.sign(b.z)*Math.atan((lines.bottom(c,b.x,Math.abs(b.z)+.05)-lines.bottom(c,b.x,Math.abs(b.z)-.05))/.1):0,cn=Math.cos(rise),sn=-Math.sin(rise);
   const n={x:cn*Y.x+sn*Z.x,y:cn*Y.y+sn*Z.y,z:cn*Y.z+sn*Z.z},m=motion(b,w),force=clamp(k*(z?.55:1)*(pen+(z?.006:.018))-d*dot(m,n),0,weight*2.5);
   if(!force)return;
   push(b,n.x*force,n.y*force,n.z*force);load+=force;t.touching++;
   const along=dot(m,X);slip+=along*force;lead+=b.x*force;contact={b,w};
   // The keel runs in the waist of the roller and climbs out of it if pushed.
   if(!z){const side=clamp(k*.7*b.z-d*.8*dot(m,Z),-.7*force,.7*force);push(b,Z.x*side,Z.y*side,Z.z*side);}
  };
  for(const x of T.keel)roller(x,T.roller,0);
  for(const x of T.side.at)for(const z of [-T.side.z,T.side.z])roller(x,c.cradle??(c.cradle=T.seat.y+lines.bottom(c,T.side.at[0]-T.seat.x,T.side.z)),z);
  t.load=load;
  if(contact){
   const along=slip/load,wet=smooth(.45,.05,at(p,{x:0,y:T.roller,z:0}).z),limit=mix(ROLL.dry,ROLL.wet,wet)*load,kf=c.mass*90;
   t.bristle=clamp(t.bristle+along*dt,-limit/kf,limit/kf);
   const rub=-clamp(kf*t.bristle+c.mass*7*along,-limit,limit),b={x:lead/load,y:contact.b.y,z:0};
   push(b,X.x*rub,X.y*rub,X.z*rub);t.pull-=rub;t.rollers+=along*dt/.05;
  }else t.bristle=0;
  const here=into(p,{x:s.x,y:s.y,z:s.heave}),over=here.x-T.seat.x;
  if(over>-.02&&over<1&&Math.abs(here.z)<.6){
   const b={x:T.stop.x-T.seat.x,y:T.stop.y-T.seat.y,z:0},w={x:T.stop.x,y:T.stop.y,z:0},hold=clamp(c.mass*160*(over+.004)+c.mass*14*dot(motion(b,w),X),0,weight*3);
   push(b,-X.x*hold,-X.y*hold,-X.z*hold);t.pull+=hold;
  }
  if(t.strap.on){
   const eye={...T.eye,z:0},w={x:T.winch.x,y:T.winch.y,z:0},e=at(s,eye),h=at(p,w),q={x:h.x-e.x,y:h.y-e.y,z:h.z-e.z},length=Math.hypot(q.x,q.y,q.z),n={x:q.x/length,y:q.y/length,z:q.z/length};
   const pull=length>t.strap.length?clamp(c.mass*45*(length-t.strap.length)-c.mass*9*dot(motion(eye,w),n),0,weight*3):0;
   t.strap.pull=pull;push(eye,n.x*pull,n.y*pull,n.z*pull);t.pull-=pull*dot(n,X);
  }
 }
 // Off the strap she slides by her own weight and the water under her. Only if
 // she has stopped on the rollers does the helper lean on the stem.
 if(!t.aboard&&!t.strap.on&&t.stage==='drive'){
  // He walks her out straight, with a hand on each side of it.
  const speed=-(s.vx*X.x+s.vy*X.y),eye={...T.eye,z:0},e=into(p,at(s,eye)),v=P.pointMotion(s,P.bodyOffset(s,eye));t.shove=clamp(t.shove+(t.waited>2.5?.5:-.05)*dt,0,1);
  const lean=clamp(700*(1-speed/.7),0,700)*smooth(.9,.5,t.share)*t.shove,aside=clamp(-500*e.z-350*(v.x*Z.x+v.y*Z.y),-320,320)*t.shove*smooth(.5,.1,t.share);
  if(!t.adrift)push(eye,aside*Z.x-X.x*lean,aside*Z.y-X.y*lean,0);
 }
 hold(t,s,c,push);
}
// The bow line to the outer end of the jetty. While she is over the trailer
// he only keeps the slack out of it. Then he hauls her in hand over hand.
function hold(t,s,c,push){
 if(!t.line.on)return;
 const to=cleat(),eye={...TRAILERS[t.id].eye,z:0},e=at(s,eye),q={x:to.x-e.x,y:to.y-e.y,z:to.z-e.z},length=Math.hypot(q.x,q.y,q.z);
 const P=g.SailPhysics,v=P.pointMotion(s,P.bodyOffset(s,eye)),closing=(v.x*q.x+v.y*q.y+v.z*q.z)/length;
 // He gains what he can by hand and keeps a turn round the cleat, so she is
 // held also when the wind has more pull than he has.
 const slack=t.stage==='drive'&&!(t.adrift&&t.free>1)?1.2:0;
 if(slack)t.line.length=length+slack;else if(!(t.line.length<30))t.line.length=length;
 const pull=clamp(1500*(length-t.line.length)-900*closing,0,4200);
 const most=Math.min(1150,c.mass*.7);
 if(!slack&&pull<most&&closing<.8)t.line.length=Math.max(1.5,Math.min(t.line.length,length)-(length>4?.95:.5)*(1-pull/most)*P.CONFIG.fixedDt);
 // Close in he takes the way off her by hand, so a light craft does not run
 // into the jetty before the wind.
 const way=Math.hypot(s.vx,s.vy),fend=clamp(900*(way-.15),0,350)*smooth(3.6,2.6,length)/Math.max(way,.1);push(eye,-s.vx*fend,-s.vy*fend,0);
 t.line.pull=pull;push(eye,q.x/length*pull,q.y/length*pull,q.z/length*pull*.5);
}
g.SailingTow={CAR,TRAILERS,LOCK,SHARP,START,STOP,cleat,create,begin,step,settle,support,next,at,into,turn,ground,outside};
});
