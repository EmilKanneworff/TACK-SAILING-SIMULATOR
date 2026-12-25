'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node.js');
const sim=createSimulation(),S=sim.slipway,T=sim.tow,D=Math.PI/180,dt=sim.fixedDt;
const {bottom}=(()=>{const g={};require('../assets/simulation/powerboat-lines')(g);return g.PowerboatLines;})();
const rib=sim.profiles.get('rib');
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const CALM={direction:250,speed:5,gusts:.3,waveHeight:.35,boatId:'rib',seed:5};

function yard(field={},place){
 const env={...CALM,difficulty:'easy',...field},s=sim.createBoat('rib',{x:S.x,y:S.y},env);
 T.begin(s,'rib',{difficulty:env.difficulty,place});
 return {s,env,t:s.tow,step(tow={},motor={}){sim.stepBoat(s,{steer:0,difficulty:env.difficulty,motor:{throttle:0,trimAuto:true,...motor},tow},env,dt);}};
}
// The lowest gap between her keel and the ground under it.
const clearance=s=>Math.min(...[-3.9,-3,-2,-1,0,1,2,3].map(x=>{const w=T.at(s,{x,y:bottom(rib,x,0),z:0});return w.z-sim.terrain.heightAt(w.x,w.y);}));
const place=t=>S.local(t.trailer.x,t.trailer.y);
// Plays the launch with one key for each step, and the arrow down between them.
// `till` stops before that step. A player on Hard steers with his own eyes.
function launch(g,{till,seconds=130,watch=()=>{},steer=()=>0}={}){
 const {s,t}=g,seen=[];
 for(let i=0;i<seconds*60&&!t.parked;i++){
  const n=T.next(s),ask={};
  if(n&&n.id!==seen.at(-1))seen.push(n.id);
  if(n&&n.id===till)break;
  if(n?.ok&&!t.work&&!t.halt)ask.act=true;
  else if(n&&(n.id==='drive'||n.id==='back')){ask.drive=place(t).u>6?-.7:-1;ask.steer=steer(g,i);}
  g.step(ask);watch(i);
  assert.ok(Number.isFinite(s.x+s.heave+s.heel),'alle tal er rigtige tal');
 }
 g.seen=seen;return g;
}
const run=(g,ask,seconds,motor)=>{for(let i=0;i<seconds*60;i++)g.step(typeof ask==='function'?ask(i):ask,motor);};
const STEPS=['drive','stop','lashings','back','brake','strap','slide','board','lower','start','cast'];

test('the ramp runs from the quay into the water, and the quay is open where it begins',()=>{
 const at=(u,v)=>{const p=S.world(u,v);return sim.terrain.heightAt(p.x,p.y);};
 assert.equal(at(0,0),1.5);assert.ok(Math.abs(at(S.waterline,0))<1e-9);assert.ok(Math.abs(at(20,2.5)+1.1)<1e-9);
 assert.equal(at(6,3.2),1.5);assert.ok(at(15,3.2)<0);
 for(const u of [-40,-20,-5])for(const v of [-20,0,20])assert.ok(Math.abs(at(u,v)-1.5)<.05,'pladsen er plan');
 const E=sim.terrain.docksNear(S.x,S.y);
 const crosses=e=>{const a=S.local(e.x,e.y),b=S.local(e.x+e.dx,e.y+e.dy);return Math.min(a.v,b.v)<-1&&Math.max(a.v,b.v)>1&&Math.abs(a.u)<2;};
 assert.ok(!E.some(crosses),'ingen kajkant tværs over rampen');
});

test('she rests on the rollers with her weight ahead of the axles',()=>{
 const R=T.TRAILERS.rib;
 for(const x of R.keel.slice(0,4)){const gap=R.seat.y+bottom(rib,x-R.seat.x,0)-R.roller;assert.ok(Math.abs(gap)<.012,`rulle ved ${x}: ${gap}`);}
 const {s}=yard(),weight=R.seat.x+s.hydro.cg.x;
 assert.ok(weight>.1&&weight<.8,`tyngdepunkt ${weight.toFixed(2)} m foran akslerne`);
});

test('a launch on Easy: every step in order with one key, and she slides off without a jerk',()=>{
 let low=9,fastest=0,jolt=0,was=null;const g=yard(),{s,t}=g;
 launch(g,{till:'cast',watch(){low=Math.min(low,clearance(s));if(!t.lashed&&!t.aboard)fastest=Math.max(fastest,Math.hypot(s.vx,s.vy));
  if(was&&!t.lashed)jolt=Math.max(jolt,Math.hypot(s.vx-was[0],s.vy-was[1],s.heaveVelocity-was[2])/dt);was=[s.vx,s.vy,s.heaveVelocity];}});
 assert.deepEqual(g.seen,STEPS);assert.ok(t.aboard&&t.line.on);assert.equal(t.bumps,0);
 assert.ok(low>0,`kølen er aldrig nede i rampen: ${low.toFixed(3)}`);
 assert.ok(fastest<2.2,`hun glider roligt: ${fastest.toFixed(2)} m/s`);
 assert.ok(jolt<9,`intet ryk: ${jolt.toFixed(1)} m/s2`);assert.ok(t.shove<.05,'hun glider af sig selv');
 const b=S.local(s.x,s.y);assert.ok(b.u>21&&b.u<30&&Math.abs(b.v)<6,`hun ligger for enden af broen: ${b.u.toFixed(1)}, ${b.v.toFixed(1)}`);
 launch(g);assert.ok(t.parked&&!t.line.on,'linen er af, og bilen er kørt væk');
});

test('the strap stays on until she floats enough to slide',()=>{
 const g=yard({},{u:7,v:0,turn:0}),{s,t}=g;t.lashed=false;t.car.park=true;run(g,{},1);
 assert.equal(T.next(s).id,'back');g.step({act:true});assert.equal(t.car.park,false,'E slipper bremsen, så der kan bakkes');
 g.step({act:true});assert.equal(t.notice,'shallow');run(g,{},3);assert.equal(t.strap.on,true);assert.ok(t.share>.9);
});

test('with the lashings forgotten she lies fast, however deep, and they can still come off',()=>{
 const g=yard(),{s,t}=g;run(g,()=>place(t).u<21?{drive:-1,park:false}:{park:true},45);
 const R=T.TRAILERS.rib,on=T.into(t.trailer,{x:s.x,y:s.y,z:s.heave});
 assert.ok(t.lashed&&t.share<.3);assert.ok(Math.hypot(on.x-R.seat.x,on.y-R.seat.y,on.z)<1e-6);
 assert.equal(T.next(s).id,'lashings');launch(g,{till:'board'});assert.equal(t.stage,'afloat');
});

test('the hands wait until the car stands still, and one key stops it',()=>{
 const g=yard(),{s,t}=g;
 run(g,{drive:-1,park:false},5.5);assert.equal(T.next(s).id,'stop');g.step({act:true,drive:-1});run(g,{drive:-1},2.5);assert.equal(t.car.speed,0,'han står på bremsen, også med pilen nede');
 run(g,{},.2);g.step({act:true});assert.equal(t.work.id,'lashings');
 // Driving off under his hands stops the work.
 t.work.left=9;t.car.speed=-.5;run(g,{},.1);assert.equal(t.work,null);assert.equal(t.lashed,true);
});

test('a key hit many times in a row does no harm',()=>{
 for(const difficulty of ['easy','hard']){
  const g=yard({difficulty}),{s,t}=g,seen=new Set();
  for(let i=0;i<60*150&&!t.parked;i++){const n=T.next(s);if(n)seen.add(n.id);g.step({act:i%5===0,drive:n&&!t.work&&(n.id==='drive'||n.id==='back')?-1:0,steer:helm(g,i)});}
  assert.ok(t.parked,difficulty+' '+JSON.stringify(T.next(s)));assert.deepEqual([...seen],STEPS);
 }
});

/* ---- The hand brake ---- */
test('the hand brake holds car, trailer and boat dead still on the wet ramp',()=>{
 for(const u of [4,12,18]){
  const g=yard({},{u,v:0,turn:0}),{t}=g;run(g,{park:true},.5);const at=[t.car.x,t.car.y,t.trailer.x,t.trailer.y];run(g,{},20);
  assert.deepEqual([t.car.x,t.car.y,t.trailer.x,t.trailer.y],at);
 }
});
test('with the hand brake on gas does nothing but say so',()=>{
 const g=yard(),{t}=g;let said=0;run(g,()=>{said+=t.notice==='held'?1:0;return {drive:-1};},2);
 assert.equal(t.car.speed,0);assert.equal(said,1);assert.ok(t.car.held);
});
test('with the hand brake off on the ramp she rolls slowly down, and the brake stops her at once',()=>{
 const g=yard({},{u:6,v:0,turn:0}),{t}=g;run(g,{park:false},4);
 assert.ok(t.car.speed<-.2&&t.car.speed>-.45,`ruller ${t.car.speed.toFixed(2)} m/s`);run(g,{park:true},.6);assert.equal(t.car.speed,0);
});
test('pulled at speed it locks the rear wheels and brings her to a stop',()=>{
 const g=yard({difficulty:'hard'},{u:-14,v:0,turn:0}),{t}=g;run(g,{park:false,drive:1},4.5);const v=t.car.speed,spin=[...t.car.spin];assert.ok(v>3);
 g.step({park:true});run(g,{},.3);assert.ok(t.car.slide>=1);assert.ok(t.car.spin[0]-spin[0]>.5&&t.car.spin[2]-spin[2]<.1,'baghjulene står');run(g,{},5);assert.equal(t.car.speed,0);
});

/* ---- The car ---- */
test('she pulls away gently, is held back by the engine, and dips on her springs',()=>{
 const g=yard({difficulty:'hard'},{u:-14,v:0,turn:0}),{t}=g,car=t.car;let dive=0;run(g,{park:false,drive:1},1);assert.ok(car.speed>.3&&car.speed<1.2,`efter 1 s ${car.speed.toFixed(2)}`);assert.ok(car.nod>.5*D,'agterenden trykkes ned');
 run(g,{drive:1},3);const v=car.speed;run(g,{},1);assert.ok(v-car.speed>.4&&v-car.speed<1.1,`motorbremse ${(v-car.speed).toFixed(2)} m/s2`);
 run(g,()=>{dive=Math.min(dive,car.nod);return {drive:-1};},1);assert.ok(dive<-1.2*D,`dykker ${(dive/D).toFixed(1)}°`);assert.ok(Math.abs(dive)<4*D);
});
test('the wheel turns less at speed, straightens by itself, and the body leans out of the bend',()=>{
 const P=sim.pickup;assert.ok(P.lock(1)>33*D);assert.ok(P.lock(7)<12*D);
 const g=yard({difficulty:'hard'},{u:-14,v:0,turn:0}),{t}=g;run(g,{park:false,drive:1},2.5);run(g,{drive:1,steer:1},.8);
 assert.ok(t.car.steer>10*D&&t.car.sway<-.2*D,`${(t.car.steer/D).toFixed(1)}° ${(t.car.sway/D).toFixed(2)}°`);run(g,{drive:.5},1);assert.ok(Math.abs(t.car.steer)<.5*D);
});
test('astern she can be moved a hand at a time',()=>{
 const g=yard({},{u:-10,v:0,turn:0}),{t}=g,from=place(t).u;run(g,{park:false},.1);run(g,{drive:-1},.45);run(g,{},2);const moved=place(t).u-from;
 assert.ok(moved>.005&&moved<.25,`${(moved*100).toFixed(0)} cm`);assert.equal(t.car.speed,0);
});
test('with boat and trailer behind her she needs a longer way to stop, and bears down on the rear wheels',()=>{
 const P=sim.pickup,stop=(mass,brake)=>{const car=P.create();Object.assign(car,{park:false,gear:1,speed:6});const p=S.world(-20,0);Object.assign(car,{x:p.x,y:p.y,theta:S.heading,heave:1.5,pitch:0,heel:0});let way=0;for(let i=0;i<600&&car.speed;i++){P.drive(car,{drive:-1},{mass,force:0,drag:0,ball:mass*.4,brake},dt);way+=car.speed*dt;}return [way,car.weight[2]+car.weight[3]];};
 const [alone]=stop(0,0),[loaded,rear]=stop(2000,6000);assert.ok(loaded>alone*1.15,`${alone.toFixed(1)} m og ${loaded.toFixed(1)} m`);
 const g=yard();run(g,{park:true},1);const w=g.t.car.weight;assert.ok(w[2]+w[3]>w[0]+w[1],'mest på baghjulene');assert.ok(rear>0);
});
test('each wheel has its own grip, and drive to all four takes the train up the wet ramp',()=>{
 const P=sim.pickup;assert.ok(P.grip(1)>.75&&P.grip(.05)<.5&&P.grip(-.3)<.3);
 const g=yard({},{u:19,v:0,turn:0}),{t}=g;run(g,{park:true},.5);run(g,{park:false,drive:1},2);assert.ok(t.car.four);const from=place(t).u;run(g,{drive:1},14);
 assert.ok(place(t).u<from-14,`oppe ved ${place(t).u.toFixed(1)}`);
});

/* ---- Aboard ---- */
test('the engines start only when they are down and the propellers are under water',()=>{
 const g=yard({},{u:16,v:0,turn:0}),{s,t}=g;t.lashed=false;launch(g,{till:'board'});launch(g,{till:'lower'});
 assert.ok(t.aboard);run(g,{},2,{throttle:1});assert.ok(s.motor.engines.every(e=>e.rpm===0&&e.thrust===0));assert.ok(s.motor.trim>60*D);
 g.step({act:true});run(g,{},.5);assert.equal(T.next(s).why,'lowering');g.step({act:true});assert.equal(t.notice,'lowering');
 launch(g,{till:'cast'});assert.ok(s.motor.trim<15*D);run(g,{},3,{throttle:1});assert.ok(s.motor.engines.every(e=>e.rpm>400&&e.rpm<900),'i tomgang, så længe linen holder');
 // On the dry they stay off.
 const dry=yard({},{u:4,v:0,turn:0});Object.assign(dry.t,{lashed:false,aboard:true,lowered:true});dry.t.line.on=true;run(dry,{},8);assert.equal(T.next(dry.s).why,'dry');dry.step({act:true});assert.equal(dry.t.work,null);
});
test('from the boat back to the car and aboard again, as often as one likes',()=>{
 const g=yard({},{u:16,v:0,turn:0}),{s,t}=g;t.lashed=false;launch(g,{till:'cast'});
 for(let i=0;i<4;i++){
  const at=[s.x,s.y,s.theta];g.step({back:true});assert.equal(t.aboard,false);assert.ok(Math.hypot(s.x-at[0],s.y-at[1])<.02&&Math.abs(s.theta-at[2])<.01,'båden bliver, hvor hun er');
  run(g,{},2);assert.ok(s.motor.engines.every(e=>e.rpm<5&&Math.abs(e.thrust)<1));assert.equal(T.next(s).id,'board');launch(g,{till:'cast'});assert.ok(t.aboard);
 }
 // The car may be driven up while she lies there. Then nobody drives it again.
 g.step({back:true});run(g,{park:false},.1);run(g,{drive:1},24);run(g,{park:true},1);assert.ok(place(t).u<-3);launch(g);assert.ok(t.parked&&!t.line.on);
});
test('taking over the helm changes neither place, speed nor heading',()=>{
 const g=yard({},{u:16,v:0,turn:0}),{s,t}=g;t.lashed=false;launch(g,{till:'board'});let was;
 for(let i=0;i<60*20&&!t.aboard;i++){was=[s.x,s.y,s.theta,s.vx,s.vy];g.step({act:T.next(s).ok&&!t.work});}
 assert.ok(t.aboard);assert.ok(Math.hypot(s.x-was[0],s.y-was[1])<.03);assert.ok(Math.abs(s.theta-was[2])<.01);assert.ok(Math.hypot(s.vx-was[3],s.vy-was[4])<.05);
});

// Sees five times a second, and has only the keys: hard over or nothing.
function backBy(g,seconds=60){
 const {t}=g;
 for(let i=0;i<seconds*60&&place(t).u<20;i++){
  t.lashed=false;
  g.step({drive:-1,park:false,steer:helm(g,i)});
 }
 return place(t);
}
function helm({t},i){
 if(i%12===0){
   const bend=wrap(t.car.theta-t.trailer.theta),aim=Math.max(-.4,Math.min(.4,.15*place(t).v)),want=Math.max(-.45,Math.min(.45,2*(wrap(t.trailer.theta-S.heading)-aim)));
   const target=Math.atan(T.CAR.wheelbase*(-Math.sin(bend)/7.6-.5*(bend-want))/(1+1.28*Math.cos(bend)/7.6)),off=target-t.car.steer;
   t.hand=Math.abs(off)>.05?Math.sign(off):Math.abs(target)>.05&&i%24?Math.sign(target):0;
 }
 return t.hand||0;
}
test('on Hard a practised driver backs a crooked trailer down in one go',()=>{
 const g=yard({difficulty:'hard'}),end=backBy(g);
 assert.ok(end.u>=20&&Math.abs(end.v)<.6,JSON.stringify(end));assert.equal(g.t.bumps,0);assert.ok(g.s.time<50);
});

test('on Hard the trailer folds if the wheel is held over, and the car stops there',()=>{
 const g=yard({difficulty:'hard'});let folded=0,warned=0;
 for(let i=0;i<60*26;i++){g.step({drive:-1,park:false,steer:1});folded=Math.max(folded,Math.abs(wrap(g.t.car.theta-g.t.trailer.theta)));if(g.t.sharp)warned+=dt;if(g.t.blocked)break;}
 assert.equal(g.t.blocked,'jackknife');assert.ok(folded<=T.LOCK+1e-3);assert.ok(g.t.sharp&&warned>1,`advaret ${warned.toFixed(1)} s før`);
 for(let i=0;i<60*6;i++)g.step({drive:1,steer:0});
 assert.ok(Math.abs(wrap(g.t.car.theta-g.t.trailer.theta))<folded-.2,'frem igen, og den retter sig ud');
});

test('neither car nor trailer goes through the walls or over the edge',()=>{
 for(const steer of [-1,-.4,.4,1]){
  const g=yard({difficulty:'hard'},{u:-6,v:1,turn:.1});let worst=-1;
  for(let i=0;i<60*22;i++){g.step({drive:i%900<700?-1:1,park:false,steer:i%200<120?steer:0});worst=Math.max(worst,T.outside(g.t));}
  assert.ok(worst<.12,`styr ${steer}: ${worst.toFixed(3)}`);
 }
 const g=yard({},{u:14,v:0,turn:0});for(let i=0;i<60*14;i++)g.step({drive:-1,park:false});
 assert.ok(place(g.t).u<S.end,'bjælken for enden holder traileren');
});

test('a lamp post on the yard stops the car',()=>{
 const g=yard({},{u:-14,v:11.1,turn:0});let near=9;
 for(let i=0;i<60*16;i++){g.step({drive:-1,park:false,steer:0,difficulty:'hard'});const p=S.world(-3.1,11.1),q=T.into(g.t.trailer,{x:p.x,y:p.y,z:g.t.trailer.heave});near=Math.min(near,T.TRAILERS.rib.tail-q.x);}
 assert.ok(near>0,`stolpen er ${near.toFixed(2)} m bag traileren`);assert.equal(g.t.blocked,'bump');
});

for(const [name,field] of Object.entries({'wind off the land':{speed:12,direction:310,waveHeight:.9},'wind on the ramp':{speed:12,direction:140,waveHeight:.9},'wind along the quay':{speed:10,direction:50,waveHeight:.6}}))
 test(`the line holds her at the jetty in ${name}`,()=>{
  let low=9,heel=0;const g=yard(field);launch(g,{till:'cast',watch(){low=Math.min(low,clearance(g.s));heel=Math.max(heel,Math.abs(g.s.heel));}});
  const b=S.local(g.s.x,g.s.y);assert.ok(g.t.aboard,JSON.stringify(T.next(g.s)));assert.ok(low>-.02,`køl ${low.toFixed(3)}`);assert.ok(heel<12*D);
  assert.ok(Math.hypot(b.u-21.6,b.v-3.8)<9,`${b.u.toFixed(1)}, ${b.v.toFixed(1)}`);
 });

test('once the line is cast off she sails away from the jetty',()=>{
 const g=yard({},{u:18,v:0,turn:0}),{s,t}=g;t.lashed=false;launch(g,{till:'cast'});assert.ok(t.aboard&&t.line.on);
 run(g,{},8);
 assert.ok(S.local(s.x,s.y).u<32,'linen holder');
 g.step({act:true});run(g,{},1);assert.equal(t.line.on,false);
 run(g,{},20,{throttle:-.5});
 assert.ok(S.local(s.x,s.y).u>45,'hun er væk fra broen: '+S.local(s.x,s.y).u);assert.equal(t.line.pull,0);
});

test('the whole launch on Easy and on Hard, in wind and sea of its own each time',()=>{
 for(let i=0;i<6;i++){
  const g=yard({difficulty:i%2?'hard':'easy',seed:20+i,speed:3+i*1.6,direction:60*i,waveHeight:.2+.1*i});launch(g,{steer:i%2?helm:()=>0});
  assert.ok(g.t.parked&&!g.t.line.on,`gang ${i+1}: ${JSON.stringify(T.next(g.s))}`);assert.deepEqual(g.seen,STEPS);assert.equal(g.t.bumps,0);
 }
});

test('the same launch twice gives the same numbers',()=>{
 const run=()=>{const {s,t}=launch(yard({speed:9,waveHeight:.8}),{seconds:40});return [s.x,s.y,s.heave,s.theta,t.car.x,t.trailer.theta].join();};
 assert.equal(run(),run());
});
