/* The pickup, the boat trailer, and the boat while she rests on it. SI units.
 * The car's own frame has its origin on the ground under the rear axle, the
 * trailer's on the ground between its axles: x forward, y up, z to the right.
 * Both are posed like a boat (x, y, heave, theta, pitch, heel), so points on
 * them are found the same way.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const D=Math.PI/180,G=9.81,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,move=(a,b,d)=>a+clamp(b-a,-d,d);
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);},wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// A double-cab pickup of the usual European size.
const CAR={mass:2150,length:5.35,width:1.90,height:1.82,wheelbase:3.22,front:.92,rear:1.21,track:1.60,tyre:.385,steer:34*D,
 hitch:{x:-1.28,y:.48},cg:{x:1.55,y:.68},
 // Walking pace in reverse, a yard's pace ahead. The front wheels turn as
 // fast as two hands wind the steering wheel.
 ahead:4.2,astern:1.4,winding:24*D,unwinding:26*D,engine:9500,brakes:17000,rolling:.014};
// What each boat rides on. The seat is where the boat's own origin stands, so
// that her keel lies on the rollers and her weight a little ahead of the axles.
const TRAILERS={
 rib:{mass:690,hitch:{x:7.6,y:.48},axles:[.43,-.43],tyre:.33,tyreWidth:.20,track:2.10,width:2.36,tail:-2.35,frame:.44,
  seat:{x:2.0,y:1.12},
  // Rollers under the keel, a pair on each side of it, and the stop at the bow.
  keel:[-2.1,-.6,1.0,2.6,4.2],roller:.62,side:{at:[-1.85,-.35],z:.62},stop:{x:6.22,y:1.42},
  winch:{x:6.36,y:1.27},eye:{x:4.0,y:.17},straps:{x:-3.75,z:.98,y:.10},bow:4.72,beam:1.35},
 // A light trailer with one axle. Two carpeted bunks take the side rollers' place.
 jetski:{mass:170,hitch:{x:3.8,y:.48},axles:[0],tyre:.29,tyreWidth:.155,track:1.46,width:1.64,tail:-1.55,frame:.38,
  seat:{x:.46,y:.80},
  keel:[-1.2,-.4,.4],roller:.53,side:{at:[-1.05,-.05],z:.32},bunks:{z:.32,from:-1.35,to:.55},stop:{x:2.13,y:.89},
  winch:{x:2.24,y:.84},eye:{x:1.66,y:.05},straps:{x:-1.79,z:.27,y:.03},bow:1.86,beam:.595}
};
// The angle between car and trailer where the corner of the tray meets the bow.
const LOCK=62*D;
// Rubber on concrete: dry, wet, and where the weed grows.
const GRIP=[.80,.45,.25],grip=z=>mix(mix(GRIP[0],GRIP[1],smooth(.5,.15,z)),GRIP[2],smooth(.12,-.05,z));
// A keel on rollers: stiff grease up on the dry, easy once they are wet.
const ROLL={dry:.20,wet:.07};
const slip=()=>g.SailingSlipway;
const ground=(x,y)=>{const h=slip().height(x,y);return h>-Infinity?h:slip().top;};
const axes=t=>({fx:Math.cos(t),fy:Math.sin(t),rx:Math.sin(t),ry:-Math.cos(t)});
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

// How a set of wheels stands on the ground.
function stand(p,wheels){
 const a=axes(p.theta);let sum=0,left=0,right=0;
 for(const [x,z] of wheels){const h=ground(p.x+x*a.fx+z*a.rx,p.y+x*a.fy+z*a.ry);sum+=h;if(z<0)left+=h;else right+=h;}
 return {height:sum/wheels.length,lean:(left-right)/(wheels.length/2)};
}
function poseCar(car){
 const h=CAR.track/2,rear=stand(car,[[0,-h],[0,h]]),front=stand(car,[[CAR.wheelbase,-h],[CAR.wheelbase,h]]);
 car.heave=rear.height;car.pitch=Math.atan2(front.height-rear.height,CAR.wheelbase);car.heel=Math.atan2((rear.lean+front.lean)/2,CAR.track);
}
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

const START={easy:{u:-8,v:0,turn:0},hard:{u:-17,v:2.6,turn:-8*D}};
function create(id='rib',{difficulty='easy',place=START[difficulty]||START.easy}={}){
 const S=slip(),T=TRAILERS[id],axle=S.world(place.u,place.v),theta=S.heading+place.turn,run=T.hitch.x-CAR.hitch.x;
 const t={id,car:{...still(),speed:0,steer:0,park:true,spin:0,slide:0,rpm:750,gear:0,brake:false,stalled:false,nod:0,nodRate:0,front:0},trailer:{...still(),roll:0},
  lashed:true,strap:{on:true,length:0,pull:0},line:{on:false,length:0,pull:0},bristle:0,rollers:0,winch:0,share:1,load:0,pull:0,depth:0,touching:0,
  work:null,stage:'drive',notice:null,aboard:false,home:null,parked:false,blocked:null,waited:0,time:0,bumps:0,straightened:0,lastWay:0};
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

// How well each axle holds where it stands. Everything drives and everything
// brakes: low range is in, as on any wet slip.
function traction(t){
 const car=t.car,tongue=.06*t.share*t.heavy,front=CAR.mass*G*CAR.cg.x/CAR.wheelbase,rear=CAR.mass*G-front+tongue;
 const a=axes(car.theta),nose=ground(car.x+CAR.wheelbase*a.fx,car.y+CAR.wheelbase*a.fy);
 return grip(car.heave)*rear+grip(nose)*front;
}
const curve=(steer)=>Math.tan(steer)/CAR.wheelbase;
// The hand on the wheel. A trailer turns the opposite way when it is pushed,
// and it runs away sideways unless the car keeps following it. On Easy that is
// done for the player, who only says where the trailer should go.
function steering(t,ask,dt,easy){
 const car=t.car,p=t.trailer,T=TRAILERS[t.id],steer=clamp(ask.steer||0,-1,1);let want=steer*CAR.steer;
 if(ask.wheel!=null)want=ask.wheel;
 else if(easy&&(car.speed<-.02||ask.drive<0&&car.speed<.3)){
  const S=slip(),bend=wrap(car.theta-p.theta),off=wrap(p.theta-S.heading),side=S.local(p.x,p.y).v;
  // Left alone, the trailer is guided back to the middle of the ramp.
  const aim=clamp(.20*side,-.5,.5),hold=steer?steer*.34:clamp(T.hitch.x*.34*(off-aim),-.55,.55);
  const c=-CAR.hitch.x,rate=(-Math.sin(bend)/T.hitch.x-.75*(bend-hold))/(1+c*Math.cos(bend)/T.hitch.x);
  want=clamp(Math.atan(CAR.wheelbase*rate),-CAR.steer,CAR.steer);
 }
 car.steer=move(car.steer,want,dt*(Math.abs(want)<Math.abs(car.steer)?CAR.unwinding:CAR.winding));
}
function drive(t,ask,dt){
 const car=t.car,T=TRAILERS[t.id],a=axes(car.theta),way=clamp(ask.drive||0,-1,1),S=slip();
 const boat=t.lashed?t.heavy*t.share:0,mass=CAR.mass+T.mass+(t.lashed?t.heavy/G:0);
 // Along the car: her own weight and the trailer's on the slope, the boat
 // while she lies on it, and the water the trailer has to push away.
 const trailerWay=Math.cos(car.theta-t.trailer.theta),wet=clamp(-t.trailer.heave/.8,0,1);
 const slope=-(CAR.mass*G*Math.sin(car.pitch)+(T.mass*G*(1-.12*wet)+boat)*Math.sin(t.trailer.pitch)*trailerWay)+(t.lashed?0:t.pull*trailerWay);
 const drag=-(CAR.rolling*(CAR.mass+T.mass)*G*Math.tanh(car.speed*20))-(700*wet+500*clamp(-car.heave,0,1))*car.speed*Math.abs(car.speed);
 const hold=traction(t),working=!car.stalled&&!car.park&&!t.work;
 const full=way>0?CAR.ahead*(ask.pace??1):CAR.astern*mix(1,.72,smooth(-2,4,S.local(t.trailer.x,t.trailer.y).u)),target=working?way*full:0;
 let force=0,slide=0;
 if(way&&working){
  // The foot follows the speed asked for and carries the slope with it.
  force=clamp(mass*clamp(1.6*(target-car.speed),-2.2,1.1)-slope-drag,-CAR.engine,CAR.engine);
  if(Math.abs(force)>hold){slide=Math.sign(force);force=slide*hold*.86;}
  car.speed+=(force+slope+drag)/mass*dt;
 }else{
  // Foot brake, or the hand brake with the box in park. Either holds only as
  // much as the wheels do.
  const pushing=(slope+drag)*dt/mass,limit=Math.min(car.park||Math.abs(car.speed)<.3?hold:Math.min(hold,mass*2.4),CAR.brakes)*dt/mass,free=car.speed+pushing;
  car.speed=Math.abs(free)<=limit?0:free-Math.sign(free)*limit;
 }
 car.brake=!car.park&&(!way||way*car.speed<-.05);
 car.slide=move(car.slide,slide*2.6,dt*9);car.gear=way&&working?Math.sign(way):car.gear&&!car.park&&!way?car.gear:way||car.park?0:car.gear;
 if(car.park)car.gear=0;
 const load=Math.abs(force)/CAR.engine;
 car.rpm+=((car.stalled?0:750+Math.abs(car.speed+car.slide)*310+1100*load)-car.rpm)*(1-Math.exp(-dt/.22));
 car.load=load;
 return {force,mass};
}
// One step of the train along its wheels.
function roll(t,dt){
 const car=t.car,p=t.trailer,T=TRAILERS[t.id];if(!car.speed)return true;
 const a=axes(car.theta),bend=car.theta-p.theta,turnRate=-car.speed*curve(car.steer),c=-CAR.hitch.x;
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
 t.blocked=null;car.spin+=(car.speed+car.slide)*dt/CAR.tyre;car.front+=car.speed/Math.cos(car.steer)*dt/CAR.tyre;
 return true;
}

// What the helper drives once the boat is afloat: up, round and into a bay.
const PATH=[[2,0],[-11,0],[-15,.9],[-18.6,3.3],[-21,7],[-22,11],[-22,18.5]];
function bringHome(t,dt){
 const S=slip(),car=t.car,L=CAR.wheelbase,here=S.local(car.x,car.y),h=t.home;
 while(h.leg<PATH.length-1&&Math.hypot(PATH[h.leg][0]-here.u,PATH[h.leg][1]-here.v)<3.4)h.leg++;
 const last=PATH.at(-1),left=Math.hypot(last[0]-here.u,last[1]-here.v);
 if(h.leg===PATH.length-1&&(left<.5||here.v>last[1]-.4)){t.parked=Math.abs(car.speed)<.02;return {drive:0,wheel:0};}
 // Up the ramp he keeps to the middle of it.
 const goal=here.u>-7?S.world(here.u-6,0):S.world(...PATH[h.leg]);
 const ahead=wrap(Math.atan2(goal.y-car.y,goal.x-car.x)-car.theta),d=Math.max(3,Math.hypot(goal.x-car.x,goal.y-car.y));
 return {drive:1,pace:left<5?.3:here.u>0?.55:.7,wheel:clamp(-Math.atan(2*L*Math.sin(ahead)/d),-CAR.steer,CAR.steer)};
}

const JOBS={lashings:2.6,strap:1.6,board:1.8};
// The next thing to do with the hands, and what stands in the way of it.
function next(s){
 const t=s.tow;if(!t||t.aboard)return t?.line.on?{id:'cast',ok:true}:null;
 const stopped=Math.abs(t.car.speed)<.03;
 if(t.lashed)return {id:'lashings',ok:stopped,why:stopped?null:'moving'};
 if(t.strap.on)return {id:'strap',ok:stopped&&t.car.park,why:!stopped?'moving':t.car.park?null:'brake'};
 if(t.stage==='afloat')return {id:'board',ok:true};
 return {id:'slide',ok:false,why:t.waited>2.5&&t.share>.5?'shallow':null};
}
function work(s,t,ask,dt){
 if(ask.act&&!t.work){
  const n=next(s);
  if(n?.ok){
   if(n.id==='cast'){t.line.on=false;t.line.pull=0;}
   else t.work={id:n.id,left:JOBS[n.id],whole:JOBS[n.id]};
  }else if(n)t.notice=n.why||t.notice;
 }
 if(!t.work||(t.work.left-=dt)>0)return;
 const id=t.work.id;t.work=null;
 if(id==='lashings'){t.lashed=false;t.bristle=0;}
 if(id==='strap'){t.strap.on=false;t.strap.pull=0;t.line.on=true;t.line.length=30;t.waited=0;}
 if(id==='board'){t.aboard=true;t.stage='aboard';t.home={leg:0,wait:1.5};}
}

// Runs before the boat's own step.
function step(s,c,ask,env,dt){
 const t=s.tow;if(!t)return;ask=ask||{};if(t.aboard&&t.line.on&&ask.act)work(s,t,ask,dt);if(t.parked)return;
 const car=t.car,p=t.trailer,was={car:[car.x,car.y,car.heave,car.theta,car.pitch,car.heel],trailer:[p.x,p.y,p.heave,p.theta,p.pitch,p.heel]};
 const easy=(ask.difficulty??env.difficulty)!=='hard';
 t.time+=dt;t.notice=null;t.heavy=c.mass*G;
 if(!t.aboard){
  if(ask.park!=null&&Math.abs(car.speed)<.6)car.park=ask.park;
  work(s,t,ask,dt);
  steering(t,ask,dt,easy);drive(t,ask,dt);
 }else if(t.home.wait>0)t.home.wait-=dt;
 else{const order=bringHome(t,dt);car.park=t.parked;steering(t,order,dt,false);drive(t,order,dt);}
 const way=Math.sign(Math.abs(car.speed)>.15?car.speed:0);if(way){if(way>0&&t.lastWay<0&&!t.aboard)t.straightened++;t.lastWay=way;}
 roll(t,dt);
 // Rate of each pose, so what stands on it is carried along.
 for(const [q,o] of [[car,was.car],[p,was.trailer]]){
  q.vx=(q.x-o[0])/dt;q.vy=(q.y-o[1])/dt;q.heaveVelocity=(q.heave-o[2])/dt;q.omega=(q.theta-o[3])/dt;q.pitchRate=(q.pitch-o[4])/dt;q.heelRate=(q.heel-o[5])/dt;
 }
 p.roll+=(p.vx*Math.cos(p.theta)+p.vy*Math.sin(p.theta))*dt/TRAILERS[t.id].tyre;
 if(t.work?.id==='strap')t.winch+=2.5*dt;
 // The body dips on its springs when she pulls away and stops.
 const accel=(car.speed-(t.speedBefore??car.speed))/dt;t.speedBefore=car.speed;
 car.nodRate+=(-55*(car.nod-clamp(accel,-3,3)*.012)-7*car.nodRate)*dt;car.nod+=car.nodRate*dt;
 // Water over the bonnet stops the engine.
 const a=axes(car.theta);if(!car.stalled&&-ground(car.x+(CAR.wheelbase+CAR.front)*a.fx,car.y+(CAR.wheelbase+CAR.front)*a.fy)>.62){car.stalled=true;t.notice='stalled';}
 t.pull=0;t.load=0;t.touching=0;
 const stern=at(p,{x:TRAILERS[t.id].tail+.35,y:0,z:0});t.depth=(s.hydro?.waterHeight??0)-ground(stern.x,stern.y);
 if(t.lashed)seat(t,s);
}
// Runs after the boat's own step. Lashed down, she goes where the trailer goes.
function settle(s,c,dt){
 const t=s.tow;if(!t||t.parked)return;
 const lift=s.hydro?.buoyancy||0;
 if(t.lashed){t.share=clamp(1-lift/t.heavy,0,1);seat(t,s);return;}
 t.share+=(clamp(t.load/t.heavy,0,1.5)-t.share)*(1-Math.exp(-dt/.12));
 if(!t.aboard&&!t.strap.on){
  const b=into(t.trailer,{x:s.x,y:s.y,z:s.heave}),T=TRAILERS[t.id];
  t.waited=Math.hypot(s.vx,s.vy)<.06?t.waited+dt:0;
  if(t.stage==='drive'&&b.x+T.bow<T.tail-.2&&!t.touching)t.stage='afloat';
 }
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
 if(t.aboard)return hold(t,s,c,push,a);
 // Off the strap, the helper leans on the stem until she is clear.
 if(!t.strap.on&&t.stage==='drive'){
  const speed=-(s.vx*X.x+s.vy*X.y),lean=clamp(560*(1-speed/1),0,560)*smooth(.9,.4,t.share);
  push({...T.eye,z:0},-X.x*lean,-X.y*lean,0);
 }else hold(t,s,c,push,a);
}
// The bow line to the outer end of the jetty. He takes it in hand over hand.
function hold(t,s,c,push){
 if(!t.line.on)return;
 const S=slip(),j=S.jetty,cleat={...S.world(j.to-.35,j.at-j.half+.12),z:j.deck+.95},eye={...TRAILERS[t.id].eye,z:0},e=at(s,eye),q={x:cleat.x-e.x,y:cleat.y-e.y,z:cleat.z-e.z},length=Math.hypot(q.x,q.y,q.z);
 const P=g.SailPhysics,v=P.pointMotion(s,P.bodyOffset(s,eye)),closing=(v.x*q.x+v.y*q.y+v.z*q.z)/length;
 // He gains what he can by hand and keeps a turn round the cleat, so she is
 // held also when the wind has more pull than he has.
 if(!(t.line.length<30))t.line.length=length;
 const pull=clamp(1500*(length-t.line.length)-900*closing,0,4200);
 if(pull<Math.min(300,c.mass*.2)&&closing<.45)t.line.length=Math.max(1.7,Math.min(t.line.length,length)-.5*P.CONFIG.fixedDt);
 // Close in he takes the way off her by hand, so a light craft does not run
 // into the jetty before the wind.
 const way=Math.hypot(s.vx,s.vy),fend=clamp(900*(way-.15),0,350)*smooth(3.6,2.6,length)/Math.max(way,.1);push(eye,-s.vx*fend,-s.vy*fend,0);
 t.line.pull=pull;push(eye,q.x/length*pull,q.y/length*pull,q.z/length*pull*.5);
}
g.SailingTow={CAR,TRAILERS,LOCK,START,create,begin,step,settle,support,next,at,into,turn,ground,outside};
});
