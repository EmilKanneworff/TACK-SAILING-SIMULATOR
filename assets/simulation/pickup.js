/* The pickup: pedals, gears, brakes, steering, springs and the grip of each
 * wheel. SI units. The car's own frame has its origin on the ground under the
 * rear axle: x forward, y up, z to the right. What hangs on the ball is worked
 * out in tow.js, and comes in here as its mass and the forces it pulls with.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const D=Math.PI/180,G=9.81,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,move=(a,b,d)=>a+clamp(b-a,-d,d);
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// A double-cab pickup of the usual European size, with a diesel and low range.
const CAR={mass:2150,length:5.35,width:1.90,height:1.82,wheelbase:3.22,front:.92,rear:1.21,track:1.60,tyre:.385,steer:34*D,
 hitch:{x:-1.28,y:.48},cg:{x:1.55,y:.68},
 // Speed with the pedal down, ahead and astern. A yard is no road.
 ahead:7,alone:9,astern:3.4,ramp:1.7,pull:9500,brakes:15000,rolling:.014,
 // How hard she pulls away, and how the engine holds her back when the pedal is
 // let go: gently ahead, more in the low gear astern.
 eager:1.3,coast:{ahead:.8,astern:1.3},creep:.32,
 // Two hands on the wheel, and what the tyres give in a bend.
 winding:30*D,unwinding:44*D,bend:2.6,
 // The springs: how far she dips for each m/s2, and their beat and damping.
 dip:.0095,sway:.013,beat:67,damping:6.2,
 // In the water: where it begins to bear her, how deep she floats while the cab
 // is dry and when it is full, the sill the water runs in over, how fast, and
 // how deep the front may go before the engine drinks.
 clear:.28,draft:.86,sunk:3.3,sill:.50,leak:4.2,snorkel:.62};
// Rubber on concrete: dry, wet, and where the weed grows.
const GRIP=[.80,.45,.25],grip=z=>mix(mix(GRIP[0],GRIP[1],smooth(.5,.15,z)),GRIP[2],smooth(.12,-.05,z));
// A tyre that slides holds a little less than one that rolls.
const SLIDING=.86;
const ground=(x,y)=>{const S=g.SailingSlipway,h=S.height(x,y);return h>-Infinity?h:S.top;};
const lerpTo=(a,b,dt,time)=>a+(b-a)*(1-Math.exp(-dt/time));
const axes=t=>({fx:Math.cos(t),fy:Math.sin(t),rx:Math.sin(t),ry:-Math.cos(t)});
// How a set of wheels stands on the ground.
function stand(p,wheels){
 const a=axes(p.theta);let sum=0,left=0,right=0;
 for(const [x,z] of wheels){const h=ground(p.x+x*a.fx+z*a.rx,p.y+x*a.fy+z*a.ry);sum+=h;if(z<0)left+=h;else right+=h;}
 return {height:sum/wheels.length,lean:(left-right)/(wheels.length/2)};
}
function pose(car){
 const h=CAR.track/2,rear=stand(car,[[0,-h],[0,h]]),front=stand(car,[[CAR.wheelbase,-h],[CAR.wheelbase,h]]);
 const back=rear.height+car.lift[0],nose=front.height+car.lift[1];
 car.heave=back;car.pitch=Math.atan2(nose-back,CAR.wheelbase);car.heel=Math.atan2((rear.lean+front.lean)/2,CAR.track);
}
const create=()=>({speed:0,steer:0,turning:0,park:true,gear:0,shift:0,gas:0,foot:0,held:false,rpm:750,load:0,four:false,easy4:0,
 // Front left, front right, rear left, rear right.
 spin:[0,0,0,0],slip:[0,0,0,0],weight:[0,0,0,0],slide:0,
 // Sliding out sideways over the rear wheels, turning clockwise, and in the
 // water: how far each axle is lifted, how much it is borne, and the water in the cab.
 side:0,turn:0,lift:[0,0],wet:[0,0],flood:0,brake:false,stalled:false,ax:0,ay:0,nod:0,nodRate:0,sway:0,swayRate:0});
const curve=steer=>Math.tan(steer)/CAR.wheelbase;
// The wheels turn less the faster she goes, so a bend never throws her.
const lock=speed=>Math.min(CAR.steer,Math.atan(CAR.wheelbase*CAR.bend/Math.max(.01,speed*speed)));
// The hand brake at speed locks the rear wheels.
const sliding=car=>car.park&&Math.hypot(car.speed,car.side)>1.6;
function steering(car,want,dt){
 const most=Math.min(CAR.steer,lock(car.speed)*(sliding(car)?3:1));want=clamp(want,-most,most);
 const back=Math.abs(want)<Math.abs(car.steer)&&want*car.steer>=0,most2=back?CAR.unwinding:CAR.winding*(sliding(car)?2.6:1);
 car.turning=move(car.turning,clamp((want-car.steer)*9,-most2,most2),dt*240*D);
 car.steer=clamp(car.steer+car.turning*dt,-CAR.steer,CAR.steer);
}
// What rests on each wheel: the car, the ball of the trailer, the slope, and
// what is thrown forward or aside when she brakes and turns.
function weigh(car,train){
 const L=CAR.wheelbase,m=CAR.mass,h=CAR.hitch,back=train.force-train.mass*car.ax;
 const lift=m*(G*Math.sin(car.pitch)+car.ax)*CAR.cg.y/L-back*h.y/L,front=m*G*CAR.cg.x/L+train.ball*h.x/L-lift,rear=m*G-m*G*CAR.cg.x/L+train.ball*(1-h.x/L)+lift;
 const over=m*car.ay*CAR.cg.y/CAR.track/2;
 return [front/2+over,front/2-over,rear/2+over,rear/2-over].map((n,i)=>Math.max(0,n)*(1-car.wet[i<2?1:0]));
}
// Spreads a force over the wheels that give it. One that lets go spins, and the
// others take what it could not.
function hold(car,force,which,holds){
 const most=which.reduce((n,i)=>n+holds[i],0),share=Math.min(1,Math.abs(force)/Math.max(1,most));let left=Math.abs(force),given=0;
 const weight=which.reduce((n,i)=>n+car.weight[i],0)||1,loose=[0,0,0,0];
 for(const i of which)if(Math.abs(force)*car.weight[i]/weight>holds[i])loose[i]=1;
 for(const i of which)if(loose[i]){given+=holds[i]*SLIDING;left-=holds[i]*SLIDING;}
 const firm=which.filter(i=>!loose[i]),rest=firm.reduce((n,i)=>n+holds[i],0),took=Math.min(left,rest);
 return {force:Math.sign(force)*(given+took),loose,share};
}
const ALL=[0,1,2,3],REAR=[2,3];
/* One step of the pedals and the wheels.
 * ask: drive -1 to 1, stop to stand on the brake. train: mass, force and drag of
 * what is towed, along the car; ball, its weight on the hook; brake, what its own
 * brake gives when it is pushed from behind. */
function drive(car,ask,train,dt){
 const S=g.SailingSlipway,push=clamp(ask.drive||0,-1,1),amount=Math.abs(push),want=amount>.05&&!car.stalled?Math.sign(push):0,mass=CAR.mass+train.mass;
 const slope=-CAR.mass*G*Math.sin(car.pitch)*(1-(car.wet[0]+car.wet[1])/2)+train.force,was=car.speed,a=axes(car.theta);
 const wade=clamp(-ground(car.x,car.y),0,1),borne=(car.wet[0]+car.wet[1])/2,drag=-Math.tanh(car.speed*20)*CAR.rolling*mass*G*(1-borne)-(500*wade+900*borne+train.drag)*car.speed*Math.abs(car.speed)-1100*borne*car.speed;
 // Pedals and gear lever. Astern waits until she stands still, and the box
 // takes a moment from one way to the other.
 let foot=0;car.held=false;
 if(ask.stop&&!car.park){foot=1;car.gas=0;}
 else if(car.park){car.gear=0;car.shift=0;car.gas=move(car.gas,want?.35*amount:0,dt*2.5);car.held=!!want;}
 else if(want&&car.speed*want<-.06){foot=amount;car.gas=0;}
 else if(want&&car.gear!==want){foot=.5;car.gas=0;car.shift+=dt;if(car.shift>.28){car.gear=want;car.shift=0;}}
 else{car.shift=0;if(want)car.gas=Math.max(car.gas,.12*amount);car.gas=move(car.gas,want?amount:0,dt*(want&&car.gas<amount?(want>0?.9:.5):4));}
 car.foot=move(car.foot,foot,dt*(foot>car.foot?4:8));
 car.weight=weigh(car,train);
 const corners=[[CAR.wheelbase,-CAR.track/2],[CAR.wheelbase,CAR.track/2],[0,-CAR.track/2],[0,CAR.track/2]];
 const holds=corners.map(([x,z],i)=>car.weight[i]*grip(ground(car.x+x*a.fx+z*a.rx,car.y+x*a.fy+z*a.ry))),total=holds.reduce((n,v)=>n+v,0);
 let loose=[0,0,0,0],engine=0,braking=false;const locked=sliding(car);
 const brake=(most)=>{const free=car.speed+(slope+drag)/mass*dt,limit=most*dt/mass;car.speed=Math.abs(free)<=limit?0:free-Math.sign(free)*limit;};
 if(car.park){
  // Rolling, the hand brake locks the rear wheels only. Standing, the box is in
  // park as well, and with the drive to all four she stays where she is.
  // At a walking pace the driver has a foot on the brake too.
  if(locked){loose=[0,0,1,1];brake((holds[2]+holds[3])*SLIDING*Math.abs(car.speed)/Math.hypot(car.speed,car.side));}else brake(total);
 }else if(car.foot>.02&&(foot||Math.abs(car.speed)<.3)){
  brake(Math.min(car.foot*CAR.brakes,total)+(car.speed>0?car.foot*train.brake:0));braking=true;
 }else{
  const top=car.gear<0?mix(CAR.astern,CAR.ramp,ask.slow||0):train.mass?CAR.ahead:CAR.alone,slack=car.gear<0?CAR.coast.astern:CAR.coast.ahead;
  // With no pedal she comes to rest by the engine. On a slope it lets her down
  // slowly instead of holding her.
  const aim=car.gas>.01&&car.gear?car.gear*top*car.gas**(car.gear<0?1.8:1.15):CAR.creep*clamp(slope/mass/.6,-1,1);
  const force=mass*clamp((car.gas>.01?2.2:1.5)*(aim-car.speed),-Math.max(slack,.8),CAR.eager)-slope-drag,pulls=car.gear&&force*car.gear>0;
  if(pulls&&car.gas>.01){
   const got=hold(car,clamp(force,-CAR.pull,CAR.pull),car.four?ALL:REAR,holds);loose=got.loose;engine=got.force;car.speed+=(engine+slope+drag)/mass*dt;
  }else{
   const got=clamp(force,-total,total);car.speed+=(got+slope+drag)/mass*dt;braking=Math.abs(slope)>.03*mass*G;
   if(car.gas<=.01&&Math.abs(car.speed)<.012&&Math.abs(slope)<.02*mass*G)car.speed=0;
  }
 }
 // Drive to all four on the ramp, and where the rear wheels have begun to spin.
 car.easy4=S.local(car.x,car.y).u>-4.5||loose[2]+loose[3]&&engine?3:Math.max(0,car.easy4-dt);car.four=car.easy4>0;
 car.brake=!car.park&&(car.foot>.05||braking);
 // The front wheels lead her round. Locked rear wheels do not hold her on the
 // way round, so the tail comes out, and it comes in again when they roll.
 car.turn=(car.speed*Math.tan(car.steer)-car.side)/CAR.wheelbase;
 if(locked||car.side){
  const hold=(holds[2]+holds[3])/Math.max(1,car.weight[2]+car.weight[3])*G,ay=locked?-hold*SLIDING*car.side/Math.max(.3,Math.hypot(car.speed,car.side)):clamp(car.turn*car.speed-6*car.side,-hold,hold);
  car.side+=(ay-car.turn*car.speed)*dt;car.speed+=car.turn*car.side*dt;
  if(!locked&&Math.abs(car.side)<.03)car.side=0;
 }
 // Each wheel turns with the ground under it, spins if it has let go, and
 // stands still when it is locked.
 const k=curve(car.steer);
 corners.forEach(([x,z],i)=>{
  car.slip[i]=move(car.slip[i],loose[i]&&engine?Math.sign(engine)*2.4:0,dt*9);
  const way=car.speed*(i<2?Math.hypot(1-k*z,k*x):1-k*z);if(!(locked&&i>1))car.spin[i]+=(way+car.slip[i])*dt/CAR.tyre;
 });
 car.slide=Math.max(...car.slip.map(Math.abs),locked?1:0);
 const v=Math.abs(car.speed)+(engine?car.slide:0),box=car.gear<0?620:v<2.4?620:v<4.6?400:285;
 car.load=car.park?car.gas*.5:Math.abs(engine)/CAR.pull;
 car.rpm+=((car.stalled?0:760+v*box+950*Math.max(car.load,car.park?car.gas*1.6:0))-car.rpm)*(1-Math.exp(-dt/.2));
 // The body on its springs: nose down when she brakes, out in a bend.
 const settle=1-Math.exp(-dt/.05);car.ax+=((car.speed-was)/dt-car.ax)*settle;car.ay=car.speed*car.turn;
 const spring=(x,rate,aim)=>{rate+=(CAR.beat*(aim-x)-CAR.damping*rate)*dt;return [x+rate*dt,rate];};
 [car.nod,car.nodRate]=spring(car.nod,car.nodRate,CAR.dip*clamp(car.ax,-6,6)+train.ball*6e-6);
 [car.sway,car.swayRate]=spring(car.sway,car.swayRate,-CAR.sway*car.ay);
 return {holds:total,mass,slope};
}
// The water around her. She floats for a while, takes it in over the sills, and
// comes to rest on the ground again. Dry, the water runs out.
function float(car,water,dt){
 const a=axes(car.theta),draft=mix(CAR.draft,CAR.sunk,smooth(.45,1,car.flood));let deep=0;
 [0,CAR.wheelbase].forEach((x,i)=>{
  const depth=water-ground(car.x+x*a.fx,car.y+x*a.fy);
  car.lift[i]=lerpTo(car.lift[i],Math.max(0,depth-draft),dt,.3);if(car.lift[i]<1e-4)car.lift[i]=0;
  car.wet[i]=clamp((depth-CAR.clear)/(draft-CAR.clear),0,1)**1.5;deep=Math.max(deep,depth-car.lift[i]);
 });
 const over=deep-CAR.sill,x=CAR.wheelbase+CAR.front,nose=water-ground(car.x+x*a.fx,car.y+x*a.fy)-car.lift[1];
 car.flood=clamp(car.flood+(over>0?over/CAR.leak:-.22)*dt,0,1);
 if(nose>CAR.snorkel||car.flood>.55)car.stalled=true;else if(nose<.30&&car.flood<.04)car.stalled=false;
}
g.SailingPickup={float,sliding,CAR,GRIP,grip,ground,axes,stand,pose,create,curve,lock,steering,weigh,drive};
});
