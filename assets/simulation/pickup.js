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
 hitch:{x:-1.38,y:.48},cg:{x:1.55,y:.68},
 // The speed a driver holds on part throttle, with the trailer and without; the
 // most she does with the pedal down (with the trailer the legal 80); astern.
 ahead:11.5,alone:14,flat:{towing:22.2,alone:30.5},astern:3.4,ramp:1.7,pull:10200,brakes:21000,rolling:.012,drag:1.15,
 // A two-litre diesel and a six-speed box with a converter. Tested pickups of
 // this weight reach 100 km/h in 11 to 12 seconds and stop from it in 42 m.
 gears:[3.60,2.09,1.49,1,.69,.58],back:3.40,final:3.73,yield:.87,idle:760,
 // What she does astern, and when the pedal is let go at a crawl.
 eager:1.3,coast:{ahead:.8,astern:1.3},creep:.32,
 // Two hands on the wheel, and how hard a driver takes a bend with and without the trailer.
 winding:58*D,unwinding:80*D,bend:{towing:3.2,alone:5.4},cornering:3.2,
 // What the tyres of an axle give for each radian they run askew, and how
 // unwilling she is to turn.
 askew:{front:80000,rear:125000},inertia:5300,
 // The springs: how far she dips and leans for each m/s2, their beat and damping.
 dip:.0052,sway:.0098,beat:67,damping:6.2,
 // In the water: where it begins to bear her, how deep she floats while the cab
 // is dry and when it is full, the sill the water runs in over, how fast, and
 // how deep the front may go before the engine drinks.
 clear:.28,draft:.86,sunk:3.3,sill:.50,leak:4.2,snorkel:.62};
// Rubber on concrete: dry, wet, and where the weed grows.
const GRIP=[.92,.45,.25],grip=z=>mix(mix(GRIP[0],GRIP[1],smooth(.5,.15,z)),GRIP[2],smooth(.12,-.05,z));
// A tyre that slides holds a little less than one that rolls.
const SLIDING=.86;
const ground=(x,y)=>{const S=g.SailingSlipway,h=S.height(x,y);return h>-Infinity?h:g.SailingTown?g.SailingTown.height(x,y):S.top;};
// What the ground there gives a tyre: less on gravel and grass.
const footing=(x,y)=>grip(ground(x,y))*(g.SailingTown?.hold(x,y)??1);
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
 side:0,turn:0,lift:[0,0],wet:[0,0],flood:0,brake:false,stalled:false,ax:0,ay:0,nod:0,nodRate:0,sway:0,swayRate:0,bounce:0,bounceRate:0,
 // The gear she is in, how much is left of a change, and how far the turbo has spun up.
 cog:1,change:0,held4:0,boost:0,tug:0,extra:0,rates:[0,0,0]});
const curve=steer=>Math.tan(steer)/CAR.wheelbase;
// The wheels turn less the faster she goes, so a bend never throws her.
const lock=(speed,towing=true)=>Math.min(CAR.steer,Math.atan(CAR.wheelbase*(towing?CAR.bend.towing:CAR.bend.alone)/Math.max(.01,speed*speed)));
// The hand brake at speed locks the rear wheels.
const sliding=car=>car.park&&Math.hypot(car.speed,car.side)>1.6;
function steering(car,want,dt,towing=true){
 const most=Math.min(CAR.steer,lock(car.speed,towing)*(sliding(car)?3:1));want=clamp(want,-most,most);
 const back=Math.abs(want)<Math.abs(car.steer)&&want*car.steer>=0,most2=back?CAR.unwinding:CAR.winding*(sliding(car)?2.6:1);
 // Quick from lock to lock when she creeps, calmer at speed.
 const calm=sliding(car)?1:mix(1,.6,smooth(3,14,Math.abs(car.speed)));
 car.turning=move(car.turning,clamp((want-car.steer)*11,-most2*calm,most2*calm),dt*600*D);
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
// What the engine gives at full pedal, Nm for each speed of it.
const TORQUE=[[600,150],[1000,260],[1500,430],[1750,450],[2600,450],[3600,372],[4100,250],[4500,0]];
const torque=rpm=>{for(let i=1;i<TORQUE.length;i++)if(rpm<TORQUE[i][0]){const [a,p]=TORQUE[i-1],[b,q]=TORQUE[i];return mix(p,q,clamp((rpm-a)/(b-a),0,1));}return 0;};
const TURN=60/(2*Math.PI);
/* Engine, converter and box. At a standstill the converter slips: the engine
 * runs up to where it pulls, and the wheels get more than it gives. The box goes
 * up early on a light foot and late on a heavy one, and lets go for a moment. */
function engine(car,dt){
 const back=car.gear<0,ratio=(back?CAR.back:CAR.gears[car.cog-1])*CAR.final,wheels=Math.abs(car.speed)/CAR.tyre*TURN*ratio,run=CAR.idle+1250*car.gas;
 const rpm=Math.max(wheels,Math.min(run,CAR.idle+car.gas*1250)),slip=clamp(1-wheels/Math.max(1,rpm),0,1);
 car.boost+=((car.gas*smooth(1000,1700,rpm))-car.boost)*(1-Math.exp(-dt/(car.gas>car.boost?.3:.2)));
 car.change=Math.max(0,car.change-dt);car.held4=Math.max(0,car.held4-dt);
 if(!back&&!car.held4){
  const up=1750+1750*car.gas,down=1080+520*car.gas;
  if(wheels>up&&car.cog<CAR.gears.length&&car.gas>.02){car.cog++;car.change=.32;car.held4=.9;}
  else if(wheels<down&&car.cog>1){car.cog--;car.change=car.gas>.4?.26:.18;car.held4=.45;}
 }
 const push=torque(rpm)*car.gas**1.5*mix(.55,1,car.boost)*mix(1,1.85,smooth(.1,.9,slip))*ratio*CAR.yield/CAR.tyre*(car.change?.3:1);
 return {push:Math.min(push,CAR.pull),rpm,wheels,drag:(38+wheels*.012)*ratio/CAR.tyre*smooth(700,1300,wheels)};
}
/* One step of the pedals and the wheels.
 * ask: drive -1 to 1, stop to stand on the brake, easy for a car that helps.
 * train: mass, force and drag of what is towed, along the car; ball, its weight
 * on the hook; brake, what its own brake gives when it is pushed from behind;
 * bend, how far it stands askew. */
function drive(car,ask,train,dt){
 const S=g.SailingSlipway,push=clamp(ask.drive||0,-1,1),amount=Math.abs(push),want=amount>.05&&!car.stalled?Math.sign(push):0,mass=CAR.mass+train.mass;
 const slope=-CAR.mass*G*Math.sin(car.pitch)*(1-(car.wet[0]+car.wet[1])/2)+train.force,was=car.speed,a=axes(car.theta);
 const wade=clamp(-ground(car.x,car.y),0,1),borne=(car.wet[0]+car.wet[1])/2,drag=-Math.tanh(car.speed*20)*CAR.rolling*mass*G*(1-borne)-(CAR.drag*(train.mass?1.5:1)+500*wade+900*borne+train.drag)*car.speed*Math.abs(car.speed)-1100*borne*car.speed;
 // Pedals and gear lever. Astern waits until she stands still, and the box
 // takes a moment from one way to the other.
 // A tap on the wheel is a correction: only a turn held for a moment slows her.
 const way=Math.abs(ask.steer||0)>.5?Math.sign(ask.steer):0;car.turnHeld=way&&way===car.turnWay?(car.turnHeld||0)+dt:0;car.turnWay=way;
 let foot=0;car.held=false;
 if(ask.stop&&!car.park){foot=1;car.gas=0;}
 else if(car.park){car.gear=0;car.shift=0;car.gas=move(car.gas,want?.35*amount:0,dt*2.5);car.held=!!want;}
 else if(want&&car.speed*want<(car.gear===want?-.6:-.06)){foot=amount;car.gas=0;}
 else if(want&&car.gear!==want){foot=.5;car.gas=move(car.gas,.24*amount,dt*1.2);car.shift+=dt;if(car.shift>.18){car.gear=want;car.cog=1;car.shift=0;}}
 else{
  // Uphill the driver gives more gas until the engine carries her weight, and
  // the brakes hold her for so long.
  const need=want?-slope*want:0,climbs=need>.02*mass*G,short=climbs&&car.tug<need*1.2+.12*mass;
  car.extra=climbs?clamp(car.extra+dt*(short?.7:-.25),0,1-amount):move(car.extra,0,dt*2);
  const goal=want?amount+car.extra:0;
  car.shift=0;if(want)car.gas=Math.max(car.gas,.12*amount);car.gas=move(car.gas,goal,dt*(want&&car.gas<goal?(want>0?1.5:.7):4));
  if(climbs&&car.speed*want<.08&&car.tug<need*1.08)foot=.6;
 }
 // The foot lands softly and presses on the longer it is held.
 car.foot=move(car.foot,foot,dt*(foot>car.foot?car.foot<.42?8:4.5:8));
 car.weight=weigh(car,train);
 const corners=[[CAR.wheelbase,-CAR.track/2],[CAR.wheelbase,CAR.track/2],[0,-CAR.track/2],[0,CAR.track/2]];
 const holds=corners.map(([x,z],i)=>car.weight[i]*footing(car.x+x*a.fx+z*a.rx,car.y+x*a.fy+z*a.ry)),total=holds.reduce((n,v)=>n+v,0);
 let loose=[0,0,0,0],given=0,braking=false,used=[0,0];const locked=sliding(car),low=S.local(car.x,car.y).u>-4.5,E=engine(car,dt);car.tug=E.push;
 const brake=(most)=>{const free=car.speed+(slope+drag)/mass*dt,limit=most*dt/mass;car.speed=Math.abs(free)<=limit?0:free-Math.sign(free)*limit;};
 if(car.park){
  // Rolling, the hand brake locks the rear wheels only. Standing, the box is in
  // park as well, and with the drive to all four she stays where she is.
  // At a walking pace the driver has a foot on the brake too.
  if(locked){loose=[0,0,1,1];brake((holds[2]+holds[3])*SLIDING*Math.abs(car.speed)/Math.hypot(car.speed,car.side));}else brake(total);
 }else if(car.foot>.02&&(foot||Math.abs(car.speed)<.3)){
  const most=Math.min(car.foot*CAR.brakes,total*.97);brake(most+(car.speed>0?car.foot*train.brake:0));braking=true;used=[most*.64,most*.36];
 }else{
  // With the wheel turned hard a driver slows down until the wheels may go all
  // the way round, and brakes for it, as anyone does into a sharp corner.
  // At road speed a held turn is only a bend, and the driver does not brake.
  const sharp=car.gear>0?smooth(.4,1.2,car.turnHeld||0)*(1-smooth(12,16,car.speed)):0,corner=Math.sqrt(CAR.wheelbase*(train.mass?CAR.bend.towing:CAR.bend.alone)/Math.tan(CAR.steer))*1.1;
  const road=mix(train.mass?CAR.ahead:CAR.alone,train.mass?CAR.flat.towing:CAR.flat.alone,smooth(.85,1,Math.min(car.gas,amount||1)));
  const top=car.gear<0?mix(CAR.astern,CAR.ramp,ask.slow||0):mix(road,Math.min(road,corner),sharp),slack=Math.max(car.gear<0?CAR.coast.astern:CAR.coast.ahead,CAR.cornering*sharp),pressed=car.gas>.01&&car.gear;
  // With no pedal at a crawl she comes to rest. On a slope the engine lets her
  // down slowly instead of holding her.
  const aim=pressed?car.gear*top*Math.min(car.gas,amount||1)**(car.gear<0?1.8:1.15):CAR.creep*clamp(slope/mass/.6,-1,1);
  let force=mass*clamp((pressed?2.2:1.5)*(aim-car.speed),-Math.max(slack,.8),car.gear<0?CAR.eager:9)-slope-drag;const pulls=car.gear&&force*car.gear>0;
  if(pulls&&pressed){
   const most=E.push,got=hold(car,clamp(force,-most,most),car.four?ALL:REAR,holds);loose=got.loose;given=got.force;car.speed+=(given+slope+drag)/mass*dt;used=car.four?[Math.abs(given)/2,Math.abs(given)/2]:[0,Math.abs(given)];
  }else{
   // With way on she rolls, held back by the engine alone. On Easy the car keeps
   // her from running away down a hill.
   const free=Math.abs(car.speed),rolls=smooth(1.6,3,free)*(low||pressed?0:1),hold=E.drag+300+(ask.easy?Math.max(0,slope*Math.sign(car.speed)-E.drag)+.35*mass:0);
   force=mix(force,-Math.sign(car.speed)*hold,rolls);
   const got=clamp(force,-total,total);car.speed+=(got+slope+drag)/mass*dt;braking=Math.abs(slope)>.03*mass*G&&(rolls<.5||ask.easy);
   if(car.gas<=.01&&Math.abs(car.speed)<.012&&Math.abs(slope)<.02*mass*G)car.speed=0;
  }
 }
 // Drive to all four on the ramp, and where the rear wheels have begun to spin.
 car.easy4=low||loose[2]+loose[3]&&given&&ground(car.x,car.y)<S.top-.05?3:Math.max(0,car.easy4-dt);car.four=car.easy4>0;
 car.brake=!car.park&&(car.foot>.05||braking);
 corner(car,holds,used,train,locked,dt);
 // Each wheel turns with the ground under it, spins if it has let go, and
 // stands still when it is locked.
 const k=curve(car.steer);
 corners.forEach(([x,z],i)=>{
  car.slip[i]=move(car.slip[i],loose[i]&&given?Math.sign(given)*2.4:0,dt*9);
  const way=car.speed*(i<2?Math.hypot(1-k*z,k*x):1-k*z);if(!(locked&&i>1))car.spin[i]+=(way+car.slip[i])*dt/CAR.tyre;
 });
 // How much rubber slides: the wheels that spin, and an axle that runs far askew.
 car.slide=Math.max(...car.slip.map(Math.abs),locked?1:0,2*smooth(.09,.2,car.askew||0));
 car.load=car.park?car.gas*.5:clamp(Math.abs(given)/CAR.pull,0,1);
 const rpm=car.stalled?0:car.park?CAR.idle+1500*car.gas:car.gas>.01?E.rpm+(car.slide*E.rpm*.12):Math.max(CAR.idle,E.wheels);
 car.rpm+=(rpm-car.rpm)*(1-Math.exp(-dt/(car.change?.09:.16)));
 const settle=1-Math.exp(-dt/.05);car.ax+=((car.speed-was)/dt-car.ax)*settle;car.ay=car.speed*car.turn;
 ride(car,train,dt);
 return {holds:total,mass,slope};
}
/* The way round. Each axle holds her sideways by running a little askew, up to
 * what its grip has left when it also pulls or brakes. With too much way on she
 * runs wide; with the rear wheels locked or spinning the tail comes out, and it
 * comes in again when they roll. Worked out so it is steady at any speed. */
function corner(car,holds,used,train,locked,dt){
 const L=CAR.wheelbase,m=CAR.mass,b=CAR.cg.x,f=L-b,I=CAR.inertia,s=Math.sin(car.steer),c=Math.cos(car.steer),N=4,h=dt/N;
 if(!locked&&Math.abs(car.speed)<.5&&Math.abs(car.side)<.05){follow(car);car.askew=0;return;}
 const left=(most,use)=>Math.sqrt(Math.max((.25*most)**2,most*most-use*use)),front=left(holds[0]+holds[1],used[0]),rear=left(holds[2]+holds[3],used[1]);
 // What the trailer pushes or pulls with, across the car when it stands askew.
 const shove=(train.force-train.mass*car.ax-(car.foot>.05&&car.speed>0?car.foot*train.brake:0))*Math.sin(train.bend||0),arm=CAR.hitch.x-b;
 const bite=(stiff,slip,most)=>slip<1e-6?stiff:most*Math.tanh(stiff*slip/Math.max(1,most))/slip;let askew=0;
 for(let i=0;i<N;i++){
  const u=car.speed,U=Math.abs(u)+.15,vf=(car.side+L*car.turn)*c-u*s,kf=bite(CAR.askew.front,Math.abs(vf)/U,front)/U,kr=locked?(holds[2]+holds[3])*SLIDING/Math.max(.2,Math.hypot(u,car.side)):bite(CAR.askew.rear,Math.abs(car.side)/U,rear)/U;
  const A=m/h+kf*c*c+kr,B=m*b/h+m*u+kf*c*c*L,P=m*car.side/h+m*b*car.turn/h+kf*c*u*s+shove,C=f*kf*c*c-b*kr,E=I/h+f*kf*c*c*L,Q=I*car.turn/h+f*kf*c*u*s+shove*arm,det=A*E-B*C;
  const w=(P*E-B*Q)/det,r=(A*Q-C*P)/det,out=(w+L*r)*c-u*s,lost=(kf*out*out+(locked?0:kr*w*w))/m/Math.max(.5,Math.abs(u))*h;
  car.side=w;car.turn=r;car.speed=u+r*w*h-Math.sign(u)*Math.min(Math.abs(u),lost);askew=Math.max(Math.abs(out),Math.abs(w))/U;
 }
 car.askew=askew;
}
// Round the way the front wheels point, with no sliding.
function follow(car){car.side=0;car.turn=car.speed*Math.tan(car.steer)/CAR.wheelbase;}
// How the ground differs from flat, a few millimetres, for the springs to work on.
const uneven=(x,y)=>.0042*Math.sin(x*.71+y*1.13)+.0034*Math.sin(x*1.83-y*.94+1.7)+.0022*Math.sin(x*2.9+y*3.3+.6);
/* The body on its springs: nose down when she brakes, out in a bend, down at the
 * tail under the trailer, and after the wheels over a crest or a rough road. */
function ride(car,train,dt){
 const a=axes(car.theta),L=CAR.wheelbase,h=CAR.track/2,rough=(g.SailingTown?.rough(car.x,car.y)??1)*smooth(.1,1.5,Math.abs(car.speed)),at=(x,z)=>uneven(car.x+x*a.fx+z*a.rx,car.y+x*a.fy+z*a.ry)*rough;
 const fl=at(L,-h),fr=at(L,h),rl=at(0,-h),rr=at(0,h),rates=[car.heaveVelocity||0,car.pitchRate||0,car.heelRate||0],kick=rates.map((r,i)=>clamp(r-car.rates[i],-.6,.6));car.rates=rates;
 const spring=(x,rate,aim)=>{rate+=(CAR.beat*(aim-x)-CAR.damping*rate)*dt;return [x+rate*dt,rate];};
 // Where the slope changes, the wheels go first and the body follows.
 car.nodRate-=.75*kick[1];car.swayRate-=.75*kick[2];car.bounceRate-=.75*(kick[0]+kick[1]*CAR.cg.x);
 [car.nod,car.nodRate]=spring(car.nod,car.nodRate,CAR.dip*clamp(car.ax,-9,6)+train.ball*6e-6+(fl+fr-rl-rr)/2/L);
 [car.sway,car.swayRate]=spring(car.sway,car.swayRate,-CAR.sway*car.ay+(fl+rl-fr-rr)/2/CAR.track);
 [car.bounce,car.bounceRate]=spring(car.bounce,car.bounceRate,(fl+fr+rl+rr)/4-train.ball*4e-6);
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
g.SailingPickup={float,sliding,CAR,GRIP,grip,ground,axes,stand,pose,create,curve,lock,steering,weigh,drive,follow,ride};
});
