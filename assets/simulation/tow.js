/* The boat trailer behind the pickup, the boat while she rests on it, and what
 * hands can do there. There are no steps: car, trailer, lashings, strap, winch,
 * line, engines and boat each have a state of their own, and can be used at any
 * time. What comes of it is left to the forces. SI units. The car itself is in pickup.js. The trailer's own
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
  winch:{x:6.36,y:1.27},eye:{x:4.0,y:.17},straps:{x:-3.75,z:.98,y:.10},bow:4.72,beam:1.35,flank:{at:[-2.4,2.4],y:.62,z:1.24}},
 // A light trailer with one axle. Two carpeted bunks take the side rollers' place.
 jetski:{mass:170,brakes:0,ball:90,hitch:{x:3.8,y:.48},axles:[0],tyre:.29,tyreWidth:.155,track:1.46,width:1.64,tail:-1.55,frame:.38,
  seat:{x:.46,y:.80},
  keel:[-1.2,-.4,.4],roller:.53,side:{at:[-1.05,-.05],z:.32},bunks:{z:.32,from:-1.35,to:.55},stop:{x:2.13,y:.89},
  winch:{x:2.24,y:.84},eye:{x:1.66,y:.05},straps:{x:-1.79,z:.27,y:.03},bow:1.86,beam:.595,flank:{at:[-1.1,1.0],y:.40,z:.56}}
};
// The angle between car and trailer where the drawbar meets the corner of the
// bumper, and the angle from which it is called sharp. SCRUB is what the tyres
// of the trailer hold with when the corner pushes them sideways.
const LOCK=90*D,SHARP=65*D,SCRUB=.5,DRAG=.8;
// A keel on rollers. On the flat she stays until the car jerks or bumps, and on
// the ramp nothing but the strap keeps her there.
const ROLL={dry:.06,wet:.045};
// The winch in the hand: how hard it pulls, as a share of her weight, how fast
// it winds in and lets out, and the length of its strap.
const WINCH={pull:.95,in:.42,out:.55,long:12};
// How far a hand reaches: to hook on the strap, from the coupling to the ball,
// to go aboard or ashore, and with a throwing line.
const REACH={strap:9.6,ball:1.5,step:32,line:160,walk:140};
// The one key takes him to a boat further off only from a car standing still, as
// long as she lies still off the foot of the slipway, within reach of the jetty:
// the car on the car park is some sixty metres off.
const walkable=(t,s)=>Math.abs(t.car.speed)<.05&&Math.hypot(s.vx,s.vy)<.8&&gap(t.car,s)<REACH.walk&&slip().local(s.x,s.y).u<45;
// Between the car and the helm he goes whenever she is still on the trailer, and
// else as long as the car is no more than a walk away.
const reachable=(t,s)=>!t.off||gap(t.car,s)<REACH.walk;
const slip=()=>g.SailingSlipway;
const gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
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

// The trailer hangs on the ball and stands on its wheels. Let go, it stands on
// its nose wheel. `lift` is how far a floating boat has raised it off the
// ground, and `ease` what is left of a small move to its place on the ball.
function poseTrailer(t){
 const T=TRAILERS[t.id],p=t.trailer,h=T.track/2,wheels=T.axles.flatMap(x=>[[x,-h],[x,h]]);
 if(!t.hitched){
  const a=axes(p.theta),feet=stand(p,wheels),nose=ground(p.x+(T.hitch.x-.4)*a.fx,p.y+(T.hitch.x-.4)*a.fy);
  p.heave=feet.height+t.lift;p.heel=Math.atan2(feet.lean,T.track);p.pitch=Math.atan2(nose-feet.height,T.hitch.x-.4);return;
 }
 const ball=at(t.car,{x:CAR.hitch.x,y:CAR.hitch.y,z:0}),a=axes(p.theta);ball.x+=t.ease.x;ball.y+=t.ease.y;
 let run=T.hitch.x;
 for(let i=0;i<3;i++){
  p.x=ball.x-run*a.fx;p.y=ball.y-run*a.fy;
  const feet=stand(p,wheels);
  p.heave=feet.height+t.lift;p.heel=Math.atan2(feet.lean,T.track);
  p.pitch=Math.asin(clamp((ball.z-p.heave-T.hitch.y*Math.cos(p.pitch))/T.hitch.x,-.6,.6));
  run=T.hitch.x*Math.cos(p.pitch)-T.hitch.y*Math.sin(p.pitch);
 }
 p.pitch+=t.ease.tip;
}
// Where the boat's origin is when she lies in her cradle, and how it moves. Just
// made fast, she is drawn the last hand's breadth into place.
function seat(t,s){
 const T=TRAILERS[t.id],p=t.trailer,q=turn(p,{x:T.seat.x,y:T.seat.y,z:0}),e=t.settle;
 Object.assign(s,{x:p.x+q.x,y:p.y+q.y,heave:p.heave+q.z,theta:p.theta,pitch:p.pitch,heel:p.heel,omega:p.omega,pitchRate:p.pitchRate,heelRate:p.heelRate,
  vx:p.vx-p.omega*q.y,vy:p.vy+p.omega*q.x,heaveVelocity:p.heaveVelocity+p.pitchRate*T.seat.x});
 if(e)for(const k in e)s[k]+=e[k];
}
// How far she is from her place in the cradle, and whether it is near enough
// for the lashings to reach.
function astray(t,s){
 const T=TRAILERS[t.id],b=into(t.trailer,{x:s.x,y:s.y,z:s.heave}),p=t.trailer;
 return {x:b.x-T.seat.x,y:b.y-T.seat.y,z:b.z,turn:wrap(s.theta-p.theta),pitch:s.pitch-p.pitch,heel:s.heel-p.heel};
}
const inPlace=q=>Math.abs(q.x)<.16&&Math.abs(q.y)<.22&&Math.abs(q.z)<.24&&Math.abs(q.turn)<9*D&&Math.abs(q.pitch)<9*D&&Math.abs(q.heel)<12*D;

// What may not be driven through: the walls beside the ramp, the edge of the
// quay, the beam at the foot of the ramp, the ends of the yard and its posts, and
// the trailer or the boat when they stand alone. Positive is how far the worst
// corner is on the wrong side.
const boxCar=c=>({p:c,from:-CAR.rear,to:CAR.wheelbase+CAR.front,half:CAR.width/2});
const boxesTrailer=(p,T)=>[{p,from:T.tail,to:T.hitch.x*.36,half:T.width/2},{p,from:T.hitch.x*.36,to:T.hitch.x-.15,half:.24}];
// How deep two boxes on the ground overlap, along the way that parts them soonest.
function overlap(a,b){
 const u=axes(a.p.theta),v=axes(b.p.theta),am=(a.from+a.to)/2,bm=(b.from+b.to)/2,al=(a.to-a.from)/2,bl=(b.to-b.from)/2;
 const dx=b.p.x+bm*v.fx-a.p.x-am*u.fx,dy=b.p.y+bm*v.fy-a.p.y-am*u.fy;let least=Infinity;
 for(const [x,y] of [[u.fx,u.fy],[u.rx,u.ry],[v.fx,v.fy],[v.rx,v.ry]]){
  const reach=al*Math.abs(x*u.fx+y*u.fy)+a.half*Math.abs(x*u.rx+y*u.ry)+bl*Math.abs(x*v.fx+y*v.fy)+b.half*Math.abs(x*v.rx+y*v.ry);
  least=Math.min(least,reach-Math.abs(dx*x+dy*y));
 }
 return least;
}
function bounds(box,ends,foot){
 const S=slip(),q=axes(box.p.theta),y=S.yard;let worst=-1;
 for(const [x,last] of ends)for(const z of [-box.half,box.half]){
  const wx=box.p.x+x*q.fx+z*q.rx,wy=box.p.y+x*q.fy+z*q.ry,{u,v}=S.local(wx,wy),side=Math.abs(v);
  // On the yard, on the ramp, or anywhere else on dry land in the town.
  let over=Math.min(Math.max(u-y.to,y.from-u,y.left-v,v-y.right),Math.max(side-S.half,last?u-foot:-1,-2-u));
  if(over>-1&&g.SailingTown)over=Math.min(over,g.SailingTown.shore(wx,wy));
  worst=Math.max(worst,over);
 }
 if(g.SailingTown)worst=Math.max(worst,g.SailingTown.hit(box,Math.max(box.half,box.load||0)));
 // A post against the side of the car or of the trailer.
 for(const [u,v,r] of S.posts){
  const w=S.world(u,v),dx=w.x-box.p.x,dy=w.y-box.p.y,x=dx*q.fx+dy*q.fy,z=dx*q.rx+dy*q.ry,ox=Math.max(box.from-x,x-box.to),oz=Math.abs(z)-box.half;
  worst=Math.max(worst,r-(ox>0&&oz>0?Math.hypot(ox,oz):Math.max(ox,oz)));
 }
 return worst;
}
function outside(t,which='both'){
 const S=slip(),T=TRAILERS[t.id],car=boxCar(t.car),[bed,bar]=boxesTrailer(t.trailer,T);let worst=-1;
 // A boat on the trailer is a little wider than its wheels.
 if(fast(t))bed.load=T.beam;
 if(which!=='trailer')worst=bounds(car,[[CAR.wheelbase+CAR.front,0],[1.6,0],[0,1],[-CAR.rear,0]],S.end-.3);
 if(which!=='car')worst=Math.max(worst,bounds(bed,[[T.axles.at(-1)-T.tyre,1],[T.axles[0]+T.tyre,0]],S.end-.3));
 if(!t.hitched)for(const box of [bed,bar])worst=Math.max(worst,overlap(car,box));
 // The boat, where she lies on the ground or in the water.
 if(t.hull)worst=Math.max(worst,overlap(car,t.hull));
 return worst;
}

// Easy starts in line with the ramp, Hard a little askew.
const START={easy:{u:-13.5,v:0,turn:0},hard:{u:-17,v:2.6,turn:-8*D}};
function create(id='rib',{difficulty='easy',place=START[difficulty]||START.easy}={}){
 // A place is given from the edge of the quay, or anywhere in the town.
 const S=slip(),T=TRAILERS[id],inTown=place.x!=null,theta=inTown?place.theta:S.heading+place.turn,run=T.hitch.x-CAR.hitch.x;
 const axle=inTown?{x:place.x-run*Math.cos(theta),y:place.y-run*Math.sin(theta)}:S.world(place.u,place.v);
 const t={id,car:{...still(),...g.SailingPickup.create()},trailer:{...still(),roll:[0,0],speed:0},
  // Made fast: the trailer on the ball, the lashings, the strap of the winch, the
  // bow line, and the engines tilted up. The helm: ashore in the car, or aboard.
  hitched:true,parted:false,lashed:true,strap:{on:true,length:0,pull:0,way:0,lash:false},line:{on:false,length:0,pull:0},tilted:!!T.tilts,aboard:false,started:false,
  // What is known about her: clear of the trailer, and on her way out or home.
  off:false,homeward:false,away:0,share:1,load:0,pull:0,depth:0,touching:0,deep:false,bristle:0,rollers:0,winch:0,
  skew:false,eased:false,floating:0,auto:false,folded:false,lift:0,rising:0,ease:{x:0,y:0,tip:0},settle:null,hull:null,shove:0,far:9,waited:0,spinning:0,since:0,
  look:0,room:99,knock:0,work:null,queue:null,notice:null,rescue:null,home:null,parked:false,asleep:false,sharp:false,blocked:null,gap:-1,closing:0,bendRate:0,time:0,bumps:0,straightened:0,lastWay:0};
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
 const car=t.car,p=t.trailer,T=TRAILERS[t.id],steer=clamp(ask.steer||0,-1,1);let want=steer*(g.SailingPickup.sliding(car)?CAR.steer:g.SailingPickup.lock(car.speed,t.hitched));
 if(ask.wheel!=null)want=ask.wheel;
 else if(easy&&t.hitched&&(car.speed<-.02||ask.drive<0&&car.speed<.3)){
  const S=slip(),bend=wrap(car.theta-p.theta),off=wrap(p.theta-S.heading),{u,v}=S.local(p.x,p.y);
  // Left alone in front of the ramp, the trailer is guided to the middle of it.
  // Elsewhere in the yard it is only kept straight behind the car.
  const lined=Math.abs(off)<50*D&&Math.abs(v)<9&&u>-32,aim=clamp(.20*v,-.5,.5),hold=steer?steer*1.2:lined?clamp(T.hitch.x*.34*(off-aim),-.55,.55):0;
  const c=-CAR.hitch.x,rate=(-Math.sin(bend)/T.hitch.x-.75*(bend-hold))/(1+c*Math.cos(bend)/T.hitch.x);
  want=clamp(Math.atan(CAR.wheelbase*rate),-CAR.steer,CAR.steer);
 }
 g.SailingPickup.steering(car,want,dt,t.hitched);
}
// What the car has behind it: the trailer's weight on the slope, the boat while
// she lies on it, and the water the trailer has to push away.
function drive(t,ask,dt){
 const car=t.car,T=TRAILERS[t.id],p=t.trailer,S=slip(),easy=ask.easy;
 // The driver decides the speed down the ramp, on Easy too: nothing slows her for the water.
 const order={drive:ask.drive,steer:ask.steer,easy};
 if(!t.hitched)return g.SailingPickup.drive(car,order,{mass:0,ball:0,brake:0,drag:0,force:0},dt);
 const boat=t.lashed?t.heavy*t.share:0,way=Math.cos(car.theta-p.theta),wet=clamp(-p.heave/.8,0,1),borne=smooth(0,.12,t.lift);
 const train={bend:wrap(car.theta-p.theta),mass:T.mass+(t.lashed?t.heavy/G:0),ball:(T.ball*(1-wet*.5)+.055*t.share*t.heavy)*(1-borne),brake:T.brakes*(1-borne),drag:700*wet,
  force:(-(T.mass*G*(1-.12*wet)*(1-borne)+boat)*Math.sin(p.pitch)+(t.lashed?0:t.pull))*way};
 return g.SailingPickup.drive(car,order,train,dt);
}
// How far the car can go on as it is steered before it meets something, up to
// the way it needs to stop. Looked at ten times a second.
function sight(t,reach){
 const car=t.car,k=car.speed>.5?-car.turn/car.speed:0,box=boxCar({x:0,y:0,theta:0}),S=slip();
 for(let d=1;d<=reach;d+=1.2){
  const a=car.theta+k*d/2,r=k?2*Math.sin(k*d/2)/k:d;box.p={x:car.x+r*Math.cos(a),y:car.y+r*Math.sin(a),theta:car.theta+k*d};
  if(bounds(box,[[CAR.wheelbase+CAR.front,0],[1.6,0]],S.end-.3)>0)return d-1.2;
 }
 return 99;
}
// On Easy the driver sees the wall as well, and brakes before it.
function careful(t,ask){
 const car=t.car,v=car.speed;t.look=(t.look+1)%6;
 if(!(v>1.8)||!(ask.drive>=0)&&ask.drive!=null){t.room=99;return ask;}
 if(!t.look||t.room===99&&v<2)t.room=sight(t,1.5+v*v/7);
 const most=Math.sqrt(2*3.4*Math.max(0,t.room-.5));
 return v>most?{...ask,drive:-clamp(.35+(v-most)*.6,0,1)}:ask;
}
// One step of the car, and of the trailer behind it, along their wheels.
function roll(t,dt){
 const car=t.car,p=t.trailer,T=TRAILERS[t.id],led=t.home||t.rescue&&!t.rescue.trailer;t.sharp=t.hitched&&Math.abs(wrap(car.theta-p.theta))>SHARP&&!led;
 if(!car.speed&&!car.side){t.closing=t.bendRate=car.turn=0;return true;}
 const a=axes(car.theta),bend=car.theta-p.theta,c=-CAR.hitch.x,bends=Math.abs(wrap(bend));
 // Close to folding, or to a wall, the driver creeps, so nothing meets at speed.
 const folding=t.hitched&&car.speed<0&&t.bendRate*Math.sign(wrap(bend))>0,near=t.gap>-.7&&t.closing>.02&&Math.abs(car.speed)<2.5;
 const slowly=Math.min(folding?.6+4*Math.max(0,LOCK-bends):9,near?.22+2*Math.max(0,-t.gap):9);
 if(!led&&Math.abs(car.speed)>slowly)car.speed=Math.sign(car.speed)*Math.max(slowly,Math.abs(car.speed)-5*dt);
 const turnRate=-car.turn;
 const swing=t.hitched?(car.speed*Math.sin(bend)-(c*turnRate+car.side)*Math.cos(bend))/T.hitch.x:0;
 const old=[car.x,car.y,car.theta,p.theta],before=outside(t);
 car.x+=(car.speed*a.fx+car.side*a.rx)*dt;car.y+=(car.speed*a.fy+car.side*a.ry)*dt;car.theta+=turnRate*dt;p.theta+=swing*dt;
 // Folded right up, the drawbar rests against the corner of the bumper and
 // pushes the trailer round, its tyres dragged sideways. The car goes on, and
 // the work of the dragging takes some of its way.
 const over=t.hitched?wrap(car.theta-p.theta):0,pushed=Math.abs(over)-LOCK;
 if(pushed>0){
  p.theta+=Math.sign(over)*pushed;const mass=CAR.mass+T.mass+(t.lashed?t.heavy/G:0),way=Math.abs(car.speed);
  // Never more than an engine that creeps in low gear can overcome.
  const lost=Math.min(DRAG*dt,SCRUB*(mass-CAR.mass)*G*pushed*T.hitch.x/(mass*Math.max(.8,way)));car.speed=Math.sign(car.speed)*Math.max(0,way-lost);
  if(!t.folded){t.folded=true;t.notice='jackknife';}
 }else if(pushed<-4*D)t.folded=false;
 poseCar(car);if(t.hitched)poseTrailer(t);
 const now=outside(t),bent=t.hitched?Math.abs(wrap(car.theta-p.theta)):0;
 if(!led&&now>0&&now>before+1e-7){
  [car.x,car.y,car.theta,p.theta]=old;poseCar(car);if(t.hitched)poseTrailer(t);
  const hard=Math.hypot(car.speed,car.side);if(hard>.12){t.bumps++;t.notice='bump';}
  // A real knock throws her back a little.
  t.knock=hard;car.speed=hard>1.5?-.12*car.speed:0;car.side=car.turn=0;t.blocked='bump';return false;
 }
 t.closing=(now-before)/dt;t.gap=now;t.bendRate=turnRate-swing;t.blocked=pushed>0?'jackknife':null;return true;
}
// Let go, the trailer rolls where the ground takes it. It stands on the flat,
// and on the ramp it runs down into the water.
function coast(t,dt){
 const T=TRAILERS[t.id],p=t.trailer,wet=clamp(-p.heave/.8,0,1),pulled=!!t.rescue?.trailer;if(p.held){p.speed=0;return;}const mass=T.mass+(t.lashed?t.heavy/G*t.share:0),pull=t.lashed?0:t.pull;
 const force=-mass*G*Math.sin(p.pitch)*(1-.12*wet)+pull,rub=(.045*mass*G*Math.cos(p.pitch))*dt/mass,free=p.speed+force/mass*dt;
 if(!pulled)p.speed=(Math.abs(free)<=rub?0:free-Math.sign(free)*rub)*(1-Math.min(1,.9*wet*dt));if(!p.speed)return;
 const a=axes(p.theta),old=[p.x,p.y],before=outside(t,'trailer');p.x+=p.speed*a.fx*dt;p.y+=p.speed*a.fy*dt;poseTrailer(t);
 const now=outside(t,'trailer');if(now>0&&now>before+1e-7){[p.x,p.y]=old;poseTrailer(t);if(Math.abs(p.speed)>.3){t.bumps++;t.notice='bump';}p.speed=0;}
}
// Lashed down in deep water she floats with the trailer hanging under her.
function raise(t,s,dt){
 const T=TRAILERS[t.id],lift=t.lashed?s.hydro?.buoyancy||0:0,mass=(t.lashed?t.heavy/G:0)+T.mass,weight=mass*G*.92;
 if(!t.lift&&lift<=weight){t.rising=0;return;}
 t.rising=clamp(t.rising+((lift-weight)/mass-4.5*t.rising)*dt,-1.2,1.2);t.lift+=t.rising*dt;
 if(t.lift<=0){t.lift=0;t.rising=0;}
}

// Where the driver leaves the car when it is asked out of the way: up the ramp,
// round, and into a bay.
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

// A trailer let go in the water, out of the reach of the car.
const lost=t=>!t.hitched&&slip().local(t.trailer.x,t.trailer.y).u>9&&coupling(t).gap>REACH.ball;
// What has gone too far out is pulled up by a rope from the quay: the car, or a
// trailer that stands alone. It is left on the ramp with a stone behind a wheel.
function pullUp(t,dt){
 if(t.rescue.trailer){
  const S=slip(),p=t.trailer,{u}=S.local(p.x,p.y),aim=S.world(u-9,0),off=wrap(Math.atan2(aim.y-p.y,aim.x-p.x)-p.theta),T=TRAILERS[t.id];
  // It stops short of the car, so that the coupling only has to be lifted on the ball.
  const b=into(p,at(t.car,{x:CAR.hitch.x,y:CAR.hitch.y,z:0})),room=Math.min(u-3,Math.abs(b.y)<1.6&&b.x>T.hitch.x-1?b.x-T.hitch.x-.45:99);
  p.speed=Math.min(p.speed+.7*dt,1.4,Math.sqrt(Math.max(0,room)*1.2));p.theta+=p.speed*Math.sin(clamp(off,-.6,.6))/T.hitch.x*dt;
  t.rescue.still=p.speed<.08?(t.rescue.still||0)+dt:0;
  if(t.rescue.still>(room<.4?.5:2.5)||t.hitched){t.rescue=null;p.speed=0;p.held=!t.hitched;}
  return;
 }
 const S=slip(),car=t.car,{u,v}=S.local(car.x,car.y);car.gas=0;car.gear=0;car.park=false;
 const aim=S.world(Math.max(-14,u-5),0),off=wrap(Math.atan2(aim.y-car.y,aim.x-car.x)-car.theta);
 g.SailingPickup.steering(car,clamp(-1.4*off,-CAR.steer,CAR.steer),dt);
 car.speed=move(car.speed,u<-1.5?0:1.7,dt*(u<-1.5?1.6:.8));g.SailingPickup.follow(car);t.pull*=.5;
 if(u<-1.5&&!car.speed){t.rescue=null;car.park=true;car.flood=Math.min(car.flood,.2);car.stalled=false;}
}

const winch=t=>{const T=TRAILERS[t.id];return at(t.trailer,{x:T.winch.x,y:T.winch.y,z:0});};
const eye=(t,s)=>at(s,{...TRAILERS[t.id].eye,z:0});
const span=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
const fast=t=>t.lashed||t.strap.on;
// The coupling of a trailer that stands alone, from the ball on the car.
function coupling(t){
 const T=TRAILERS[t.id],h=at(t.trailer,{x:T.hitch.x,y:T.hitch.y,z:0}),b=at(t.car,{x:CAR.hitch.x,y:CAR.hitch.y,z:0});
 return {gap:gap(h,b),x:h.x-b.x,y:h.y-b.y,bend:Math.abs(wrap(t.car.theta-t.trailer.theta))};
}
/* What he does unasked, when the panel says so (`ask.auto`). She stays lashed
 * until the winch lets out, and that it only does when she floats. With the car
 * moving and her not afloat, he winds her home and ties her. Afloat with the
 * winch let out, he unhooks the strap and takes her on the bow line. */
const unlash=t=>{t.lashed=false;loosen(t);};
// On the trailer and not borne by the water: what holds her may not all be let go.
// She must float before the lashings come off. Once they are off and the winch
// lets out, a little weight on the rollers does not stop it half way.
const aground=t=>!t.off&&(t.lashed?!t.deep:t.share>.6);
function helper(t,s,dt){
 const car=t.car,r=t.strap;
 if(aground(t)&&r.way<0)r.way=0;
 if(r.on&&!t.lashed&&!t.off&&!t.work&&(car.speed>.3||!t.deep&&car.speed<-.05)){
  r.length=Math.max(reach(t),Math.min(r.length,span(winch(t),eye(t,s))+.02));
  if(inPlace(astray(t,s)))tie(t,s);else{r.way=1;r.lash=true;}
 }
 if(r.way<0)t.eased=true;else if(r.way>0||!r.on)t.eased=false;
 // Slack, or gone off the rollers as fast as it was paid out: either way she floats free.
 const free=t.eased&&r.on&&!t.lashed&&t.deep&&t.depth>0&&(t.off||astray(t,s).x<-.8||r.pull<60&&r.length-span(winch(t),eye(t,s))>.1);
 t.floating=free?t.floating+dt:0;
 if(t.floating<.6)return;
 r.on=r.lash=t.eased=false;r.pull=r.way=t.floating=0;loosen(t);t.notice='floats';
 if(!t.aboard&&!t.line.on&&!ACTS.line.why(t,s))ACTS.line.done(t,s);
}
/* What hands can do. `time` is how long it takes. `why` says what stands in the
 * way, and that is only ever reach. `on` tells the state of what can be both. */
const ACTS={
 // Everything that holds her, and everything that makes her fast again.
 free:{time:.8,why:t=>fast(t)?null:'loose',done:t=>{t.lashed=t.strap.on=t.strap.lash=false;t.strap.pull=t.strap.way=0;loosen(t);}},
 fasten:{time:.7,why:(t,s)=>t.strap.on||t.lashed?null:hook(t,s),done:(t,s)=>{if(!t.strap.on&&!t.lashed)hang(t,s);t.strap.way=1;t.strap.lash=true;
  // The engines are stopped and tilted, so nothing drags on the ramp.
  if(t.aboard){t.started=false;t.tilted=!!TRAILERS[t.id].tilts;}}},
 lashings:{time:.7,why:(t,s)=>t.lashed||inPlace(astray(t,s))?null:'place',done:(t,s)=>{if(t.lashed){t.lashed=false;loosen(t);}else tie(t,s);}},
 strap:{time:.6,why:(t,s)=>t.strap.on?null:hook(t,s),done:(t,s)=>{if(t.strap.on){t.strap.on=t.strap.lash=false;t.strap.pull=t.strap.way=0;loosen(t);}else hang(t,s);}},
 line:{time:.5,why:(t,s)=>t.line.on||span(cleat(),eye(t,s))<REACH.line?null:'adrift',done:(t,s)=>{if(t.line.on){t.line.on=false;t.line.pull=0;}else{t.line.on=true;t.line.length=span(cleat(),eye(t,s));}}},
 hitch:{time:.7,why:t=>{if(t.hitched)return null;const q=coupling(t);return q.gap<REACH.ball&&q.bend<50*D?null:'ball';},done:t=>{
  if(t.hitched){t.hitched=t.parted=false;t.trailer.speed=t.car.speed*Math.cos(t.car.theta-t.trailer.theta);t.ease={x:0,y:0,tip:0};}
  else{const q=coupling(t);const tip=t.trailer.pitch;t.ease={x:q.x,y:q.y,tip:0};t.hitched=true;poseTrailer(t);t.ease.tip=tip-t.trailer.pitch;t.trailer.speed=0;t.trailer.held=false;t.car.speed*=.5;}}},
 // At once.
 engines:{why:t=>TRAILERS[t.id].tilts?null:'none',done:t=>{t.tilted=!t.tilted;if(t.tilted)t.started=false;}},
 start:{why:t=>t.aboard?null:'ashore',done:t=>{t.started=true;if(t.line.on){t.line.on=false;t.line.pull=0;t.notice='cast';}}},
 board:{why:(t,s)=>reachable(t,s)?null:'far',done:t=>{t.aboard=true;t.since=0;}},
 leave:{why:(t,s)=>reachable(t,s)?null:'far',done:t=>{t.aboard=t.started=false;t.home=null;t.since=0;if(fast(t))t.tilted=!!TRAILERS[t.id].tilts;}},
 rescue:{why:t=>!t.rescue&&(lost(t)||slip().local(t.car.x,t.car.y).u>=2)?null:'dry',done:t=>{t.rescue={trailer:!t.car.stalled&&lost(t)};t.home=null;}},
 park:{why:t=>t.home?'loose':t.car.stalled?'stalled':slip().local(t.car.x,t.car.y).u<-7?'dry':null,done:t=>{t.home={leg:0};t.parked=false;}}
};
const loosen=t=>{t.waited=0;t.far=9;t.shove=0;t.bristle=0;t.homeward=false;};
const hook=(t,s)=>span(winch(t),eye(t,s))<REACH.strap?null:'strap';
function hang(t,s){t.strap.on=true;t.strap.pull=0;t.strap.way=0;t.strap.length=Math.max(reach(t),span(winch(t),eye(t,s)));}
// She is lashed down where she lies, and settles the last bit into place.
function tie(t,s){
 const old={x:s.x,y:s.y,heave:s.heave,theta:s.theta,pitch:s.pitch,heel:s.heel};
 t.lashed=true;t.strap.lash=false;t.strap.way=0;t.strap.length=reach(t);t.settle=null;seat(t,s);
 t.settle=Object.fromEntries(Object.entries(old).map(([k,v])=>[k,k==='theta'?wrap(v-s.theta):v-s[k]]));t.lift=t.rising=0;
}
/* The nearest thing to do, for the one key. Ashore: the car out of the water,
 * her off or on the trailer, the way aboard, the trailer on the ball, or a line
 * out to her. Aboard: made fast to the trailer, or back to the car. */
function offer(s){
 const t=s.tow;if(!t)return null;const say=id=>({id,why:ACTS[id].why(t,s)}),can=id=>!ACTS[id].why(t,s);
 if(!t.aboard&&!t.rescue&&!t.hitched&&t.parted&&can('hitch'))return say('hitch');
 const near=!t.off&&t.homeward&&can('fasten')&&Math.abs(astray(t,s).turn)<40*D&&!fast(t);
 // Aboard, E sends him back to the car only close to it; from further off B does.
 const ashore=gap(t.car,s)<REACH.step;
 if(t.aboard)return near?say('fasten'):ashore&&!t.started&&t.homeward&&fast(t)?say('leave'):fast(t)?say('free'):ashore?say('leave'):null;
 if(t.rescue)return null;
 if(t.car.stalled||t.spinning>2.5||lost(t))return say('rescue');
 if(fast(t)&&(t.hitched||gap(t.car,t.trailer)<15))return say('free');
 const dry=t.share>.6&&t.waited>1.2;
 if(can('fasten')&&(near||dry||t.off&&s.ground?.contact&&t.depth<.3))return say('fasten');
 if((gap(t.car,s)<REACH.step||walkable(t,s))&&!t.lashed)return say('board');
 return !t.line.on&&!t.lashed?say('line'):null;
}
// With the panel's help, the last thing that holds her stays on until she floats.
const drops=(t,id)=>t.auto&&aground(t)&&(id==='free'||id==='strap'&&t.strap.on&&!t.lashed||id==='lashings'&&t.lashed&&!t.strap.on);
function begun(t,s,id){
 const a=ACTS[id];if(!a)return;const why=drops(t,id)?'shallow':a.why(t,s);
 if(why){t.notice=why;return;}
 if(a.time)t.work={id,left:a.time,whole:a.time};else a.done(t,s);
}
function work(s,t,ask,dt){
 t.auto=!!ask.auto;
 const wish=ask.act?offer(s)?.id:ask.do;
 if(wish){if(!t.work)begun(t,s,wish);else if(wish!==t.work.id)t.queue=wish;}
 if(ask.start&&t.aboard&&(!t.started||t.line.on))begun(t,s,'start');
 // The winch, by hand: in, out or neither.
 if(ask.wind!=null){
  // Letting out waits until she floats, and takes the lashings off first. Hauling
  // in, he leads her home and ties her.
  if(ask.auto&&ask.wind<0&&aground(t)){t.notice='shallow';t.strap.way=0;t.strap.lash=false;}
  else{
  if(ask.auto&&ask.wind<0&&t.lashed&&t.strap.on)unlash(t);
  if(ask.wind)t.notice=!t.strap.on?'loose':t.lashed?(ask.auto?null:'lashed'):ask.wind>0&&span(winch(t),eye(t,s))<=reach(t)+.03?'home':null;t.strap.way=ask.wind;t.strap.lash=!!ask.auto&&ask.wind>0;}}
 if(!t.work||(t.work.left-=dt)>0)return;
 const {id}=t.work,next=t.queue;t.work=t.queue=null;
 // It has moved out of reach meanwhile.
 const why=drops(t,id)?'shallow':ACTS[id].why(t,s);if(why&&why!=='loose')t.notice=why;else if(!why)ACTS[id].done(t,s);
 if(next)begun(t,s,next);
}

// Runs before the boat's own step.
function step(s,c,ask,env,dt){
 const t=s.tow;if(!t)return;ask=ask||{};t.notice=null;t.heavy=c.mass*G;t.since+=dt;work(s,t,ask,dt);
 const car=t.car,p=t.trailer,T=TRAILERS[t.id];
 if(ask.park!=null&&!t.home&&(!t.rescue||t.rescue.trailer))car.park=ask.park;
 if(asleep(t,s,ask))return;
 const was={car:[car.x,car.y,car.heave,car.theta,car.pitch,car.heel],trailer:[p.x,p.y,p.heave,p.theta,p.pitch,p.heel]};
 const easy=(ask.difficulty??env.difficulty)!=='hard',P=g.SailPhysics,place=slip().local(car.x,car.y);
 t.time+=dt;
 g.SailingPickup.float(car,place.u>8?P.waveHeightAt(car.x,car.y,s.time,env):0,dt);
 if(t.rescue)pullUp(t,dt);
 if(t.rescue&&!t.rescue.trailer);
 else if(t.home){
  const order=bringHome(t,dt);car.park=false;steering(t,order,dt,false);drive(t,order,dt);
  if(t.parked||car.stalled){car.park=t.parked;t.home=null;}
 }else{
  const own=t.aboard?{}:easy?careful(t,{...ask,easy}):{...ask,easy},held=car.held;if(own.drive)t.parked=false;
  steering(t,own,dt,easy);drive(t,own,dt);if(car.held&&!held)t.notice='held';
 }
 if(!t.hitched&&!t.parted&&coupling(t).gap>.6)t.parted=true;
 // Wheels that spin and get nowhere.
 t.spinning=!t.aboard&&place.u>6&&Math.abs(place.v)<slip().half&&ask.drive>.5&&!car.park&&car.speed<.12?t.spinning+dt:Math.max(0,t.spinning-3*dt);
 const way=Math.sign(Math.abs(car.speed)>.15?car.speed:0);if(way){if(way>0&&t.lastWay<0&&!t.aboard)t.straightened++;t.lastWay=way;}
 const slack=Math.exp(-dt/.22);t.ease.x*=slack;t.ease.y*=slack;t.ease.tip*=slack;if(t.settle){let left=0;for(const k in t.settle){t.settle[k]*=slack;left+=Math.abs(t.settle[k]);}if(left<1e-4)t.settle=null;}
 raise(t,s,dt);t.hull=!fast(t)&&(t.off||!t.hitched)&&gap(car,s)<13?{p:{x:s.x,y:s.y,theta:s.theta},from:-c.length*.44,to:c.length*.46,half:c.beam*.42}:null;
 const moves=car.speed||car.side||t.lift||t.ease.x||t.ease.y||t.ease.tip||car.lift[0]||car.lift[1]||car.wet[0];
 roll(t,dt);if(!t.hitched)coast(t,dt);if(moves){poseCar(car);poseTrailer(t);}
 // Rate of each pose, so what stands on it is carried along.
 for(const [q,o] of [[car,was.car],[p,was.trailer]]){
  q.vx=(q.x-o[0])/dt;q.vy=(q.y-o[1])/dt;q.heaveVelocity=(q.heave-o[2])/dt;q.omega=(q.theta-o[3])/dt;q.pitchRate=(q.pitch-o[4])/dt;q.heelRate=(q.heel-o[5])/dt;
 }
 for(let i=0;i<2;i++)p.roll[i]+=(p.vx*Math.cos(p.theta)+p.vy*Math.sin(p.theta)-(i?-1:1)*p.omega*T.track/2)*dt/T.tyre;
 reel(t,s,dt);if(ask.auto)helper(t,s,dt);
 t.pull=0;t.load=0;t.touching=0;
 const stern=at(p,{x:T.tail+.35,y:0,z:0});t.depth=(place.u>-20?0:-1)-ground(stern.x,stern.y);
 if(t.lashed)seat(t,s);
}
// Nothing happens ashore while she is out at sea: then nothing is worked out.
function asleep(t,s,ask){
 const car=t.car,p=t.trailer,rest=!t.home&&!t.rescue&&!t.work&&!t.line.on&&t.off&&!car.speed&&!p.speed&&(t.hitched||!p.speed)&&(car.park||car.stalled&&car.flood>=1)&&!car.nodRate.toFixed(3)*1;
 t.asleep=!!rest&&t.aboard&&gap(car,s)>45;return t.asleep;
}
// Too far aside, or across, to be wound up on the rollers.
function crooked(t,s){
 const q=astray(t,s),off=Math.max(Math.abs(q.z)/.30,Math.abs(q.turn)/(10*D)),near=t.skew||t.strap.length<reach(t)+3.8;
 return t.skew=near&&t.share<.6&&off>(t.skew?.35:1);
}
// The winch, by hand or on its way to make her fast.
function reel(t,s,dt){
 const r=t.strap;if(!r.on||!r.way){return;}
 const most=t.heavy*WINCH.pull;
 if(r.way<0)r.length=Math.min(WINCH.long,Math.max(r.length,Math.min(WINCH.long,span(winch(t),eye(t,s))))+WINCH.out*dt);
 // Come in crooked, she is eased back until she lies straight, and then wound in.
 else if(r.lash&&crooked(t,s))r.length=Math.min(r.length+WINCH.in*dt,reach(t)+4);
 else if(r.pull<most&&!t.lashed)r.length=Math.max(reach(t),Math.min(r.length,span(winch(t),eye(t,s))+.02)-WINCH.in*(1-.6*r.pull/most)*dt);
 if(!t.lashed)t.winch+=(r.way<0?-4:4*(1-.6*Math.min(1,r.pull/most)))*dt*(r.way>0&&r.length<=reach(t)?0:1);
 if(r.way>0&&!t.lashed&&r.lash&&inPlace(astray(t,s))&&(t.waited>.5||r.length<=reach(t)+.01)){tie(t,s);t.notice='fast';}
 else if(r.way>0&&!r.lash&&r.length<=reach(t)&&r.pull>=0&&astray(t,s).x>-.05)r.way=0;
 if(r.way<0&&r.length>=WINCH.long)r.way=0;
}
// The outermost cleat of the jetty takes the bow line.
const cleat=()=>{const S=slip(),j=S.jetty;return {...S.world(j.to-.35,j.at-j.half+.12),z:j.deck+.95};};
// Runs after the boat's own step. Lashed down, she goes where the trailer goes.
function settle(s,c,dt){
 const t=s.tow;if(!t||t.asleep)return;
 const lift=s.hydro?.buoyancy||0,T=TRAILERS[t.id];
 if(t.lashed){t.share=clamp(1-lift/t.heavy,0,1);t.deep=t.share<(t.deep?.42:.34);t.off=false;t.away=0;seat(t,s);return;}
 t.share+=(clamp(t.load/t.heavy,0,1.5)-t.share)*(1-Math.exp(-dt/.12));
 // So much of her floats that she slides off when she is let go.
 t.deep=t.share<(t.deep?.42:.34);
 const b=into(t.trailer,{x:s.x,y:s.y,z:s.heave});
 // How long since she last came a bit further off.
 if(Math.abs(b.x-t.far)>.2){t.far=b.x;t.waited=0;}else t.waited+=dt;
 t.off=!t.touching&&clear(s,t,T);t.away=t.off?t.away+dt:0;if(t.off&&Math.abs(b.x-T.seat.x)>2)t.homeward=true;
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
 const t=s.tow;if(!t||t.lashed||t.asleep)return;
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
  if(gap(s,p)<14){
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
   const pull=length>t.strap.length?clamp(c.mass*45*(length-t.strap.length)-c.mass*9*dot(motion(eye,w),n),0,weight*1.6):0;
   t.strap.pull=pull;push(eye,n.x*pull,n.y*pull,n.z*pull);t.pull-=pull*dot(n,X);
  }
 }
  // Winding her home he leads her in over the middle with the bow and stern lines.
 if(t.strap.on&&t.strap.lash&&!t.lashed)for(const b of [{...T.eye,z:0},{x:-T.bow*.7,y:T.eye.y,z:0}]){
  const w=into(p,at(s,b)),v=P.pointMotion(s,P.bodyOffset(s,b)),most=c.mass*(t.skew?1.1:.45),aside=clamp(-c.mass*2.4*w.z-c.mass*1.5*((v.x-p.vx)*Z.x+(v.y-p.vy)*Z.y),-most,most)*smooth(1.1,.6,t.share);
  // With the strap eased he backs her off the rollers.
  const back=t.skew?c.mass*clamp(.40+.8*((s.vx-p.vx)*X.x+(s.vy-p.vy)*X.y),0,.45):0;
  push(b,Z.x*aside-X.x*back,Z.y*aside-X.y*back,0);
 }
  if(gap(s,p)<40)flanks(s,t,T,c,push);
 // A hand on her side while she stands half on the trailer.
 if(!t.off&&t.touching){const most=c.mass*.9;out.roll-=clamp(c.mass*9*s.heel+c.mass*1.6*(s.heelRate||0),-most,most);}
  // Off the strap she slides by her own weight and the water under her. Only if
 // she floats and has stopped on the rollers does the helper lean on the stem.
 if(!t.aboard&&!fast(t)&&!t.off&&!t.homeward&&t.hitched&&!t.car.speed){
  // He walks her out straight, with a hand on each side of it.
  const speed=-(s.vx*X.x+s.vy*X.y),eye={...T.eye,z:0},e=into(p,at(s,eye)),v=P.pointMotion(s,P.bodyOffset(s,eye));t.shove=clamp(t.shove+(t.waited>1.6?.6:-.05)*dt,0,1);
  const lean=clamp(700*(1-speed/.7),0,700)*smooth(.9,.5,t.share)*t.shove,aside=clamp(-500*e.z-350*(v.x*Z.x+v.y*Z.y),-320,320)*t.shove*smooth(.5,.1,t.share);
  if(Math.abs(e.z)<1.6)push(eye,aside*Z.x-X.x*lean,aside*Z.y-X.y*lean,0);
 }
 hold(t,s,c,push);
}
// Lying over on dry land she rests on her side, on the tube or the rail.
function flanks(s,t,T,c,push){
 const P=g.SailPhysics,k=c.mass*G/4/.05,d=2*.8*Math.sqrt(k*c.mass/4);
 for(const x of T.flank.at)for(const z of [-T.flank.z,T.flank.z]){
  const b={x,y:T.flank.y,z},w=at(s,b),deep=ground(w.x,w.y)-w.z;if(deep<=0||deep>.6)continue;
  const v=P.pointMotion(s,P.bodyOffset(s,b)),force=clamp(k*deep-d*v.z,0,c.mass*G*2),way=Math.hypot(v.x,v.y),rub=Math.min(.55*force/Math.max(way,1e-6),c.mass*5);
  push(b,-v.x*rub,-v.y*rub,force);
 }
}
// The bow line to the outer end of the jetty. While she is over the trailer
// he only keeps the slack out of it. Then he hauls her in hand over hand.
function hold(t,s,c,push){
 if(!t.line.on)return;
 const to=cleat(),eye={...TRAILERS[t.id].eye,z:0},e=at(s,eye),q={x:to.x-e.x,y:to.y-e.y,z:to.z-e.z},length=Math.hypot(q.x,q.y,q.z);
 const P=g.SailPhysics,v=P.pointMotion(s,P.bodyOffset(s,eye)),closing=(v.x*q.x+v.y*q.y+v.z*q.z)/length;
 // He gains what he can by hand and keeps a turn round the cleat, so she is
 // held also when the wind has more pull than he has.
 const slack=!t.off?1.2:0;
 if(slack)t.line.length=Math.max(t.line.length,length+slack);
 const pull=clamp(1500*(length-t.line.length)-900*closing,0,4200);
 const most=Math.min(1150,c.mass*.7);
 if(!slack&&pull<most&&closing<.8)t.line.length=Math.max(1.5,Math.min(t.line.length,length+.05)-(length>14?1.9:length>4?.95:.5)*(1-pull/most)*P.CONFIG.fixedDt);
 // Close in he takes the way off her by hand, so a light craft does not run
 // into the jetty before the wind.
 const way=Math.hypot(s.vx,s.vy),fend=clamp(900*(way-.15),0,350)*smooth(3.6,2.6,length)/Math.max(way,.1);push(eye,-s.vx*fend,-s.vy*fend,0);
 t.line.pull=pull;push(eye,q.x/length*pull,q.y/length*pull,q.z/length*pull*.5);
}
g.SailingTow={CAR,TRAILERS,LOCK,SHARP,START,REACH,WINCH,ACTS,cleat,create,begin,step,settle,support,offer,coupling,astray,at,into,turn,ground,outside,fast,aground};
});
