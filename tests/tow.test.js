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
 // The game copies the state in every picture, so it must never point back to itself.
 let n=0;
 return {s,env,t:s.tow,step(tow={},motor={}){if(!(n++%20))JSON.stringify(s.tow);sim.stepBoat(s,{steer:0,difficulty:env.difficulty,motor:{throttle:0,trimAuto:true,...motor},tow},env,dt);}};
}
// The lowest gap between her keel and the ground under it.
const clearance=s=>Math.min(...[-3.9,-3,-2,-1,0,1,2,3].map(x=>{const w=T.at(s,{x,y:bottom(rib,x,0),z:0});return w.z-sim.terrain.heightAt(w.x,w.y);}));
const place=t=>S.local(t.trailer.x,t.trailer.y);
// The quick way: back down, let her go with the one key, go aboard and sail.
function quick(g,{steer=()=>0,deep=g=>g.t.deep,watch=()=>{},seconds=90}={}){
 const {s,t}=g;let i=0;const go=(until,ask,motor)=>{for(;i<seconds*60&&!until();i++){g.step(typeof ask==='function'?ask(i):ask,motor);watch(i);assert.ok(Number.isFinite(s.x+s.heave+s.heel),'alle tal er rigtige tal');}};
 go(()=>deep(g),i=>({drive:place(t).u>6||t.car.speed<-1.9&&t.car.speed>-9?-.6:-1,park:false,steer:steer(g,i)}));
 g.step({park:true});go(()=>!t.car.speed,{});g.step({act:true});go(()=>!t.lashed&&!t.strap.on&&!t.work,{});
 g.step({do:'board'});
 // Starting leaves the engines where they are: they are lowered by hand first.
 run(g,{},2,{trim:-1});go(()=>S.local(s.x,s.y).u>45,{start:true},{throttle:-.5});return g;
}
const run=(g,ask,seconds,motor)=>{for(let i=0;i<seconds*60;i++)g.step(typeof ask==='function'?ask(i):ask,motor);};
const until=(g,done,ask,seconds,motor)=>{for(let i=0;i<seconds*60;i++){if(done())return true;g.step(typeof ask==='function'?ask(i):ask,motor);}return done();};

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

test('the quick way on Easy: back down, one key, and she slides off without a jerk',()=>{
 let low=9,jolt=0,was=null;const g=yard(),{s,t}=g;
 quick(g,{watch(){low=Math.min(low,clearance(s));if(was&&!t.lashed&&!t.aboard)jolt=Math.max(jolt,Math.hypot(s.vx-was[0],s.vy-was[1],s.heaveVelocity-was[2])/dt);was=[s.vx,s.vy,s.heaveVelocity];}});
 assert.ok(t.aboard&&t.started&&!t.lashed&&!t.strap.on);assert.ok(S.local(s.x,s.y).u>=45,'hun sejler');assert.equal(t.bumps,0);
 assert.ok(low>-.02,`kølen er aldrig nede i rampen: ${low.toFixed(3)}`);assert.ok(jolt<12,`intet ryk: ${jolt.toFixed(1)} m/s2`);
 assert.ok(s.motor.trim<15*D,'motorerne er sænket');
});

test('the tilted engines take the trim with the engine stopped, and starting does not lower them',()=>{
 const g=yard(),{s,t}=g;g.step({do:'free'});run(g,{},2);g.step({do:'board'});run(g,{},3);
 assert.ok(t.tilted&&s.motor.trim>70*D);g.step({start:true},{throttle:.5});run(g,{},3,{throttle:.5});assert.ok(t.started&&t.tilted&&s.motor.trim>70*D,'de bliver oppe');
 t.started=false;run(g,{},3,{trim:-1});assert.ok(!t.tilted&&s.motor.trim<0,'ned med slukket motor');
 run(g,{},3,{trim:1});assert.ok(t.tilted&&s.motor.trim>70*D,'og op igen');
});

/* ---- Everything has a state of its own ---- */
test('lashings, strap, line, engines and trailer can be used in any order, and each only changes itself',()=>{
 const now=t=>({lashings:t.lashed,strap:t.strap.on,line:t.line.on,engines:t.tilted,hitch:t.hitched,brake:t.car.park});
 const start={lashings:true,strap:true,line:false,engines:true,hitch:true,brake:true},keys=['lashings','strap','line','engines','hitch'];
 for(let shift=0;shift<keys.length;shift++){
  const g=yard(),{t}=g;let want={...start};
  for(let k=0;k<keys.length;k++){const id=keys[(k*2+shift)%5];g.step({do:id});run(g,{},1);want={...want,[id]:!want[id]};assert.deepEqual(now(t),want,id);}
  for(let k=0;k<keys.length;k++){const id=keys[(k*3+shift)%5];g.step({do:id});run(g,{},1);}
  assert.deepEqual(now(t),start,'og tilbage igen');
 }
});
test('keys hit many times in a row, in the middle of everything, never leave anyone stuck',()=>{
 let seed=11;const any=n=>(seed=(Math.imul(seed,1103515245)+12345)>>>0)%n;
 for(const difficulty of ['easy','hard'])for(const id of ['rib','jetski']){
  const env={...CALM,difficulty,boatId:id},s=sim.createBoat(id,{x:S.x,y:S.y},env);T.begin(s,id,{difficulty});const t=s.tow,all=Object.keys(T.ACTS);let drive=0,steer=0;
  for(let i=0;i<60*150;i++){
   if(i%50===0){drive=[-1,-1,0,1][any(4)];steer=[-1,0,0,1][any(4)];}
   const ask={drive,steer};if(i%7===0)ask.act=true;if(i%23===0)ask.do=all[any(all.length)];if(i%61===0)ask.park=!!any(2);if(i%97===0)ask.wind=any(3)-1;if(i%31===0)ask.start=true;
   sim.stepBoat(s,{steer,difficulty,motor:{throttle:t.aboard?drive:0,trimAuto:true},tow:ask},env,dt);
   assert.ok(Number.isFinite(s.x+s.y+s.heave+s.heel+t.car.x+t.trailer.x+t.car.speed),`${id} ${difficulty} ${i}`);
  }
  // Whatever the state is, the car can be driven or pulled up again.
  const step=ask=>sim.stepBoat(s,{steer:0,difficulty,motor:{throttle:0,trimAuto:true},tow:ask},env,dt);if(t.aboard)t.aboard=false;
  for(let i=0;i<60*70&&S.local(t.car.x,t.car.y).u>1;i++)step(t.rescue||t.home?{}:t.car.stalled?{do:'rescue'}:{drive:1,park:false,...(i%60===0&&t.spinning>2?{do:'rescue'}:{})});
  assert.ok(S.local(t.car.x,t.car.y).u<=1,`${id} ${difficulty}: bilen er oppe`);
 }
});
test('the one key takes what is nearest',()=>{
 const g=yard(),{s,t}=g,E=()=>T.offer(s)?.id??null;assert.equal(E(),'free');
 g.step({do:'hitch'});run(g,{},1);assert.equal(E(),'free');g.step({park:false});run(g,{drive:1},2);g.step({park:true});assert.ok(until(g,()=>!t.car.speed,{},4));
 g.step({park:false});assert.ok(until(g,()=>E()==='hitch',{drive:-.6},20),'krogen er henne ved traileren');g.step({park:true});run(g,{},1);g.step({act:true});run(g,{},1);assert.equal(t.hitched,true);
 g.step({park:false});until(g,()=>t.deep,{drive:-1},40);g.step({park:true});run(g,{},1);g.step({act:true});run(g,{},1.5);assert.equal(E(),'board');g.step({act:true});run(g,{},.1);assert.equal(t.aboard,true);assert.equal(E(),'leave');
 // Out of the way with the car she can be hauled in by a line.
 const far=yard(),b=S.world(60,0);far.t.lashed=far.t.strap.on=false;Object.assign(far.s,{x:b.x,y:b.y,heave:.2});run(far,{},1);assert.equal(T.offer(far.s).id,'line');far.step({do:'board'});run(far,{},.1);assert.equal(far.t.aboard,true,'en gåtur væk kan man stadig om bord');
 far.step({do:'leave'});run(far,{},.1);assert.equal(far.t.aboard,false);const out=S.world(170,0);Object.assign(far.s,{x:out.x,y:out.y});run(far,{},.1);far.step({do:'board'});assert.equal(far.t.notice,'far');assert.equal(far.t.aboard,false);
});

/* ---- What comes of it ---- */
test('let go on the ramp and braked hard, she runs off with the way she had',()=>{
 const g=yard({difficulty:'hard'},{u:-6,v:0,turn:0}),{s,t}=g;g.step({park:false});until(g,()=>place(t).u>4,{drive:-1},20);g.step({do:'free'});until(g,()=>place(t).u>12,{drive:-1},20);
 const v=-t.car.speed;g.step({park:true});run(g,{},1.5);assert.equal(t.car.speed,0);assert.ok(v>2.5&&Math.hypot(s.vx,s.vy)>1.5,`bilen ${v.toFixed(1)}, båden ${Math.hypot(s.vx,s.vy).toFixed(1)} m/s`);
 run(g,{},7);assert.ok(t.off&&s.hydro.buoyancy>t.heavy*.8,'hun flyder frit '+JSON.stringify([t.off,s.hydro.buoyancy/t.heavy,S.local(s.x,s.y),place(t).u,t.touching,t.share]));
});
test('let go on land she slides off, stays there on her side or keel, and comes up again by the winch',()=>{
 for(const id of ['rib','jetski']){
  const env={...CALM,difficulty:'easy',boatId:id},s=sim.createBoat(id,{x:S.x,y:S.y},env);T.begin(s,id,{difficulty:'easy'});const t=s.tow,g={s,t,step:(tow={})=>sim.stepBoat(s,{steer:0,difficulty:'easy',motor:{throttle:0,trimAuto:true},tow},env,dt)};
  g.step({act:true});run(g,{},1.5);g.step({park:false});assert.ok(until(g,()=>t.off,{drive:1},12),id+' er af');g.step({park:true});run(g,{},4);
  const lies=[s.x,s.y];run(g,{},5);assert.ok(Math.hypot(s.x-lies[0],s.y-lies[1])<.05,'hun bliver liggende');assert.ok(Math.abs(s.heel)<35*D,`${id} hælder ${(s.heel/D).toFixed(0)}°`);
  // Back to her stem, and wind her up.
  g.step({park:false});const T0=T.TRAILERS[id];assert.ok(until(g,()=>T.into(t.trailer,T.at(s,{...T0.eye,z:0})).x>T0.tail-.6,{drive:-.35},40));g.step({park:true});run(g,{},.6);
  assert.equal(T.offer(s).id,'fasten',id+' '+JSON.stringify([t.off,t.homeward,t.waited,t.share,T.ACTS.fasten.why(t,s),T.astray(t,s)]));g.step({act:true});assert.ok(until(g,()=>t.lashed,{},60),`${id}: spillet fik hende op`);assert.equal(t.strap.on,true);
 }
});
test('with the hand brake forgotten the car rolls slowly out, floats a while, fills and stalls, and is pulled up again',()=>{
 const g=yard({},{u:9,v:0,turn:0}),{t}=g;let lifted=0;g.step({do:'free'});run(g,{},1);g.step({do:'board',park:false});run(g,{},1);assert.ok(t.aboard&&t.car.speed<-.15&&t.car.speed>-.6,'den ruller, også når ingen sidder i den');
 assert.ok(until(g,()=>{lifted=Math.max(lifted,...t.car.lift);return t.car.stalled;},{},90),'den går i stå');until(g,()=>{lifted=Math.max(lifted,...t.car.lift);return t.car.flood>=1;},{},20);
 g.step({do:'rescue'});assert.ok(t.rescue);assert.ok(until(g,()=>!t.rescue,{},60));assert.ok(!t.car.stalled&&t.car.park&&S.local(t.car.x,t.car.y).u<0);
 const fast=yard({difficulty:'hard'},{u:14,v:0,turn:0});fast.step({park:false});lifted=0;until(fast,()=>{lifted=Math.max(lifted,...fast.t.car.lift);return fast.t.car.stalled;},{drive:-1},60);assert.ok(lifted>.05,`bilen flød ${lifted.toFixed(2)} m over bunden`);
});
test('lashed down in deep water boat and trailer float together, and touch down again on the way up',()=>{
 // A careful driver backs into deep water on part of the pedal; at full pedal
 // she would run on out until the water reaches the engine.
 const g=yard({},{u:14,v:0,turn:0}),{s,t}=g;g.step({park:false});assert.ok(until(g,()=>t.lift>.3,{drive:-.7},60),'de løfter sig');assert.equal(t.lashed,true);assert.ok(s.hydro.buoyancy>0);
 if(t.car.stalled){g.step({do:'rescue'});until(g,()=>!t.rescue,{},60);}else until(g,()=>place(t).u<6,{drive:1},40);assert.equal(t.lift,0);assert.equal(t.lashed,true);
});
test('left alone she drives away with the wind, and can be hauled in with a line',()=>{
 const g=yard({speed:7,direction:310},{u:14,v:0,turn:0}),{s,t}=g;g.step({park:false});until(g,()=>t.deep,{drive:-1},30);g.step({park:true});run(g,{},.5);g.step({do:'free'});run(g,{},45);
 const out=S.local(s.x,s.y).u;assert.ok(out>28,`drevet ud på ${out.toFixed(0)} m`);g.step({do:'line'});assert.ok(until(g,()=>Math.hypot(s.x-t.trailer.x,s.y-t.trailer.y)<out*.4,{},90),'hun er halet ind');
});
test('she sails up on the trailer again and is driven up the ramp, in wind from every side',()=>{
 for(const direction of [250,30,140,320]){
  const g=yard({direction,speed:7},{u:13,v:0,turn:0}),{s,t}=g;g.step({park:false});until(g,()=>t.deep,{drive:-.7},30);g.step({park:true});run(g,{},.5);g.step({do:'free'});run(g,{},1);g.step({do:'board'});run(g,{},2,{trim:-1});
  assert.ok(until(g,()=>S.local(s.x,s.y).u>32,{start:true},40,{throttle:-.35}));
  const steer=()=>{const b=S.local(s.x,s.y),want=S.heading-Math.max(-.6,Math.min(.6,.14*(b.v-place(t).v))),e=wrap(want-s.theta),way=s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta);return [Math.max(-1,Math.min(1,-e*2)),{throttle:way<1.4?.16:0,bow:Math.max(-1,Math.min(1,-e*3+s.omega*-2))}];};
  for(let i=0;i<60*80&&T.offer(s)?.id!=='fasten';i++){const [rudder,motor]=steer();sim.stepBoat(s,{steer:rudder,difficulty:'easy',motor:{trimAuto:true,...motor},tow:{start:true}},g.env,dt);}
  assert.equal(T.offer(s).id,'fasten');g.step({act:true});assert.ok(until(g,()=>t.lashed,{},50),`vind ${direction}: fast`);
  g.step({do:'leave'});g.step({park:false});assert.ok(until(g,()=>place(t).u<-3,{drive:1},40));assert.equal(t.lashed,true);assert.ok(Math.abs(s.heel)<3*D);
 }
});
test('a trailer let go on the ramp rolls into the water with her, and a rope brings it back to the hook',()=>{
 const g=yard({},{u:4,v:0,turn:0}),{s,t}=g;run(g,{park:true},.5);g.step({do:'hitch'});run(g,{},14);assert.ok(place(t).u>18,'den er rullet ud');assert.equal(T.offer(s).id,'rescue');
 g.step({act:true});assert.ok(until(g,()=>!t.rescue,{},60));assert.equal(T.offer(s).id,'hitch');const at=[t.trailer.x,t.trailer.y];run(g,{},3);assert.deepEqual([t.trailer.x,t.trailer.y],at,'den står');
 g.step({act:true});run(g,{},1.5);assert.equal(t.hitched,true);g.step({park:false});assert.ok(until(g,()=>place(t).u<-1,{drive:1},20));
});
test('left on the ramp, the car can be asked out of the way, and it drives up and parks by itself',()=>{
 for(const id of ['rib','jetski']){
  const env={...CALM,difficulty:'easy',boatId:id},s=sim.createBoat(id,{x:S.x,y:S.y},env);T.begin(s,id,{difficulty:'easy',place:{u:16,v:0,turn:0}});const t=s.tow,g={s,t,step:(tow={})=>sim.stepBoat(s,{steer:0,difficulty:'easy',motor:{throttle:0,trimAuto:true},tow},env,dt)};
  run(g,{},.5);g.step({do:'free'});run(g,{},6);g.step({do:'board'});g.step({do:'park'});assert.ok(until(g,()=>t.parked,{},70),id);const c=S.local(t.car.x,t.car.y);assert.ok(c.u<-12&&c.v>10,JSON.stringify(c));assert.equal(t.bumps,0);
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
test('pulled in a bend it lets the tail slide a little out',()=>{
 const slide=hand=>{const g=yard({difficulty:'hard'},{u:-13.5,v:0,turn:0}),{t}=g,car=t.car;g.step({do:'hitch'});run(g,{},1);g.step({park:false});assert.ok(until(g,()=>car.speed>5,{drive:1},4));const from=car.theta;run(g,{steer:1},.3);let out=0;for(let i=0;i<60;i++){g.step(hand?{park:true,steer:1}:{drive:-1,steer:1});out=Math.max(out,Math.abs(car.side));}return [out,Math.abs(wrap(car.theta-from))/D];};
 const [hand]=slide(true),[foot]=slide(false);assert.ok(hand>.3&&hand<3,`${hand.toFixed(2)} m/s`);assert.ok(foot<hand*.4,`fodbremsen gør det ikke: ${foot.toFixed(2)} m/s`);
});
test('pulled at speed it locks the rear wheels and brings her to a stop',()=>{
 const g=yard({difficulty:'hard'},{u:-14,v:0,turn:0}),{t}=g;run(g,{park:false,drive:1},4.5);const v=t.car.speed,spin=[...t.car.spin];assert.ok(v>3);
 g.step({park:true});run(g,{},.3);assert.ok(t.car.slide>=1);assert.ok(t.car.spin[0]-spin[0]>.5&&t.car.spin[2]-spin[2]<.1,'baghjulene står');run(g,{},5);assert.equal(t.car.speed,0);
});

/* ---- The car ---- */
test('she pulls away gently, is held back by the engine, and dips on her springs',()=>{
 const g=yard({difficulty:'hard'},{u:-14,v:0,turn:0}),{t}=g,car=t.car;let dive=0;run(g,{park:false,drive:1},1);assert.ok(car.speed>.3&&car.speed<1.5,`efter 1 s ${car.speed.toFixed(2)}`);assert.ok(car.nod>.5*D,'agterenden trykkes ned');
 run(g,{drive:1},2);const v=car.speed;run(g,{},1);assert.ok(v-car.speed>.3&&v-car.speed<1.1,`motorbremse ${(v-car.speed).toFixed(2)} m/s2`);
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
test('any use of the engine starts it: the line is let go, and a tilted engine stays up until it is lowered',()=>{
 const g=yard({},{u:16,v:0,turn:0}),{s,t}=g;run(g,{},.5);g.step({do:'free'});run(g,{},6);g.step({do:'line'});run(g,{},1);g.step({do:'board'});run(g,{},2,{throttle:-.4});
 assert.ok(s.motor.engines.every(e=>e.rpm===0&&e.thrust===0),'slukket, indtil den bruges');assert.ok(s.motor.trim>60*D&&t.line.on);
 g.step({start:true},{throttle:-.4});assert.equal(t.notice,'cast');run(g,{},4,{throttle:-.4});assert.ok(t.started&&!t.line.on&&s.motor.trim>60*D);
 run(g,{},2,{trim:-1});run(g,{},3,{throttle:-.4});assert.ok(s.motor.trim<15*D);assert.ok(s.motor.engines.every(e=>e.thrust<-100));
});
test('with the propeller in the air the engine races and does not push her',()=>{
 const g=yard({},{u:4,v:0,turn:0}),{s,t}=g;run(g,{},.5);g.step({do:'free'});run(g,{},.9);g.step({do:'fasten'});run(g,{},2);g.step({do:'board'});const at=[s.x,s.y];run(g,{start:true},5,{throttle:-1});
 assert.ok(s.motor.engines.every(e=>e.rpm>2000),`omdrejninger ${s.motor.engines.map(e=>Math.round(e.rpm))}`);assert.ok(s.motor.engines.every(e=>Math.abs(e.thrust)<30));assert.ok(Math.hypot(s.x-at[0],s.y-at[1])<.3);assert.equal(t.aboard,true);
});
test('changing over in the middle of the slide changes neither place, speed nor heading, and only one of them listens',()=>{
 const g=yard({difficulty:'hard'},{u:-4,v:0,turn:0}),{s,t}=g;g.step({park:false});until(g,()=>place(t).u>6,{drive:-1},20);g.step({do:'free'});until(g,()=>place(t).u>13,{drive:-1},20);g.step({park:true});run(g,{},.7);assert.ok(Math.hypot(s.vx,s.vy)>1.5);
 for(let i=0;i<10;i++){const was=[s.x,s.y,s.theta,s.vx,s.vy];g.step({do:t.aboard?'leave':'board'});assert.ok(Math.hypot(s.x-was[0],s.y-was[1])<.08&&Math.abs(s.theta-was[2])<.01&&Math.hypot(s.vx-was[3],s.vy-was[4])<.2);}
 g.step({do:'board',park:false});const steer=t.car.steer;run(g,{drive:1,steer:1},1.5);assert.ok(t.car.speed<=0&&Math.abs(t.car.steer)<=Math.abs(steer)+.001,'bilen hører ikke efter, når man er om bord');
});

// Sees five times a second, and has only the keys: hard over or nothing.
function backBy(g,seconds=60){
 const {t}=g;
 for(let i=0;i<seconds*60&&place(t).u<20;i++){
  t.lashed=false;
  g.step({drive:t.car.speed<-1.9?0:-.8,park:false,steer:helm(g,i)});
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

test('on Hard the trailer folds if the wheel is held over, up to the bumper and no further, and nothing stops the car',()=>{
 const g=yard({difficulty:'hard'}),bend=()=>Math.abs(wrap(g.t.car.theta-g.t.trailer.theta));let folded=0,warned=0;
 for(let i=0;i<60*26&&!g.t.blocked;i++){g.step({drive:-1,park:false,steer:1});folded=Math.max(folded,bend());if(g.t.sharp)warned+=dt;}
 assert.equal(g.t.blocked,'jackknife');assert.ok(T.LOCK>=88*D&&T.LOCK<=92*D);assert.ok(g.t.sharp&&warned>.3,`advaret ${warned.toFixed(1)} s før`);
 const from=[g.t.car.x,g.t.car.y];for(let i=0;i<60*3;i++){g.step({drive:-1,park:false,steer:1});folded=Math.max(folded,bend());}
 assert.ok(folded<=T.LOCK+1e-3,`${(folded/D).toFixed(1)}°`);assert.ok(Math.hypot(g.t.car.x-from[0],g.t.car.y-from[1])>.4,'bilen kan stadig skubbe');assert.equal(g.t.bumps,0);
 for(let i=0;i<60*6;i++)g.step({drive:1,steer:0});
 assert.ok(bend()<folded-.2,'frem igen, og den retter sig ud');
});
test('driven round in a tight circle the trailer rests on the bumper and is dragged along',()=>{
 const g=yard({difficulty:'hard'},{u:-22,v:-4,turn:180*D}),{t}=g;let most=0,far=0,px=t.car.x,py=t.car.y;
 run(g,{park:false},.1);for(let i=0;i<60*9;i++){g.step({drive:1,steer:1});most=Math.max(most,Math.abs(wrap(t.car.theta-t.trailer.theta)));far+=Math.hypot(t.car.x-px,t.car.y-py);px=t.car.x;py=t.car.y;}
 assert.ok(most>80*D&&most<=T.LOCK+1e-3,`${(most/D).toFixed(0)}°`);assert.ok(far>20,`${far.toFixed(1)} m`);assert.equal(t.bumps,0);
});

for(const id of ['rib','jetski'])test(`${id}: come in crooked she is eased back, led straight and made fast`,()=>{
 for(const deep of [17,18.2])for(const [side,turn] of [[-.5,0],[0,-25],[0,25],[.5,25]]){
  const env={...CALM,boatId:id,difficulty:'easy'},s=sim.createBoat(id,{x:S.x,y:S.y},env);T.begin(s,id,{difficulty:'easy',place:{u:deep,v:0,turn:0}});
  const t=s.tow,w=S.world(deep+4.2,side),step=(tow={})=>sim.stepBoat(s,{steer:0,difficulty:'easy',motor:{throttle:0,trimAuto:true},tow},env,dt);
  t.lashed=t.strap.on=t.tilted=false;t.homeward=t.aboard=t.started=t.off=true;Object.assign(s,{x:w.x,y:w.y,heave:.05,pitch:0,theta:S.heading+turn*D});s.vx=Math.cos(s.theta);s.vy=Math.sin(s.theta);
  let i=0;for(;i<20*60&&T.offer(s)?.id!=='fasten';i++)step();if(T.offer(s)?.id!=='fasten')continue;
  step({act:true});let most=0;for(i=0;i<30*60&&!t.lashed;i++){step();most=Math.max(most,Math.hypot(s.vx,s.vy));}
  assert.ok(t.lashed,`${deep} m, ${side} m til siden, ${turn} grader: spændt fast`);assert.ok(most<2.5,'uden ryk');
 }
});
test('neither car nor trailer goes through the walls or over the edge',()=>{
 for(const steer of [-1,-.4,.4,1]){
  const g=yard({difficulty:'hard'},{u:-6,v:1,turn:.1});let worst=-1;
  for(let i=0;i<60*22;i++){g.step({drive:i%900<700?-1:1,park:false,steer:i%200<120?steer:0});worst=Math.max(worst,T.outside(g.t));}
  assert.ok(worst<.12,`styr ${steer}: ${worst.toFixed(3)}`);
 }
 const g=yard({},{u:14,v:0,turn:0});for(let i=0;i<60*40;i++)g.step({drive:-1,park:false});
 assert.ok(place(g.t).u<S.end,'bjælken for enden holder traileren');
});

test('a lamp post on the yard stops the car',()=>{
 const g=yard({},{u:-14,v:11.1,turn:0});let near=9;
 for(let i=0;i<60*16;i++){g.step({drive:-1,park:false,steer:0,difficulty:'hard'});const p=S.world(-3.1,11.1),q=T.into(g.t.trailer,{x:p.x,y:p.y,z:g.t.trailer.heave});near=Math.min(near,T.TRAILERS.rib.tail-q.x);}
 assert.ok(near>0,`stolpen er ${near.toFixed(2)} m bag traileren`);assert.equal(g.t.blocked,'bump');
});

for(const [name,field] of Object.entries({'wind off the land':{speed:12,direction:310,waveHeight:.9},'wind on the ramp':{speed:12,direction:140,waveHeight:.9},'wind along the quay':{speed:10,direction:50,waveHeight:.6}}))
 test(`the line holds her at the jetty in ${name}`,()=>{
  let low=9,heel=0;const g=yard(field,{u:17,v:0,turn:0}),{s,t}=g;run(g,{},.5);g.step({do:'line'});run(g,{},.6);g.step({do:'free'});
  for(let i=0;i<60*45;i++){g.step({});low=Math.min(low,clearance(s));heel=Math.max(heel,Math.abs(s.heel));}
  const b=S.local(s.x,s.y);assert.ok(low>-.05,`køl ${low.toFixed(3)}`);assert.ok(heel<18*D,`hælder ${(heel/D).toFixed(0)}°`);assert.ok(Math.hypot(b.u-21.6,b.v-3.8)<10,`${b.u.toFixed(1)}, ${b.v.toFixed(1)}`);
 });

test('ten launches on Easy and on Hard, in wind and sea of its own each time, and by different ways',()=>{
 const ways=[g=>g.t.deep,g=>place(g.t).u>8,g=>place(g.t).u>13,g=>place(g.t).u>23,g=>g.t.deep];
 for(let i=0;i<10;i++){
  const hard=i%2===1,g=yard({difficulty:hard?'hard':'easy',seed:20+i,speed:3+i,direction:36*i,waveHeight:.2+.05*i});quick(g,{deep:ways[i%5],steer:hard?helm:()=>0});
  assert.ok(S.local(g.s.x,g.s.y).u>=45,`gang ${i+1}: ${JSON.stringify([S.local(g.s.x,g.s.y),place(g.t),T.offer(g.s)])}`);assert.equal(g.t.bumps,0,`gang ${i+1}`);
 }
});

test('the same launch twice gives the same numbers',()=>{
 const run=()=>{const {s,t}=quick(yard({speed:9,waveHeight:.8}),{seconds:40});return [s.x,s.y,s.heave,s.theta,t.car.x,t.trailer.theta].join();};
 assert.equal(run(),run());
});
test('on Easy nothing slows the car on the way down to the water: the driver decides',()=>{
 const fastest=difficulty=>{const g=yard({difficulty},{u:-20,v:0,turn:0}),{t}=g;g.step({park:false});let top=0;
  until(g,()=>{const u=S.local(t.car.x,t.car.y).u;if(u>-6)top=Math.max(top,-t.car.speed);return u>4||t.deep;},{drive:-1},30);return top;};
 const easy=fastest('easy'),hard=fastest('hard');
 assert.ok(easy>3,`${easy.toFixed(2)} m/s down the ramp on Easy`);assert.ok(Math.abs(easy-hard)<.15,`Easy ${easy.toFixed(2)}, Hard ${hard.toFixed(2)}`);
});

/* ---- The panel's way: the winch, and he does the rest ---- */
function easily(id,place){
 const env={...CALM,difficulty:'easy',boatId:id},s=sim.createBoat(id,{x:S.x,y:S.y},env);T.begin(s,id,{difficulty:'easy',place});const t=s.tow;
 // The winch is sent as the panel sends it: only when it is to change.
 return {s,t,env,step:(tow={})=>sim.stepBoat(s,{steer:0,difficulty:'easy',motor:{throttle:0,trimAuto:true},tow:{auto:true,...tow}},env,dt)};
}
for(const id of ['rib','jetski'])test(`${id}: back in, slacken the winch, and she floats off; winch in and drive up, and she is on again`,()=>{
 const g=easily(id),{s,t}=g;
 assert.ok(until(g,()=>t.deep,{drive:-.8,park:false},60),'der er dybt nok');assert.equal(t.lashed,true,'surret hele vejen ned');assert.equal(t.strap.on,true);assert.ok(Math.hypot(...[T.astray(t,s).x,T.astray(t,s).y])<.6,'linen holder hende på traileren');
 g.step({park:true});run(g,{},1.5);g.step({wind:-1});assert.equal(t.lashed,false,'at slække tager surringerne');assert.ok(until(g,()=>!t.strap.on,{},15),'krogen går selv af');g.step({wind:0});assert.equal(t.line.on,true,'han holder hende med linen');
 assert.ok(until(g,()=>t.off,{},40),'hun flyder fri '+JSON.stringify([t.share,t.waited,t.shove]));assert.equal(t.bumps,0);
});
test('winched in she is led home and tied, and driven up the ramp she stays there',()=>{
 const g=easily('rib',{u:19,v:0,turn:0}),{s,t}=g;g.step({park:true});run(g,{},1);assert.ok(t.deep);g.step({wind:-1});assert.equal(t.lashed,false,'at slække tager surringerne');run(g,{},1.5);
 g.step({wind:0,do:'strap'});run(g,{},1);if(t.strap.on===false){g.step({do:'strap'});run(g,{},1);}
 g.step({wind:1});assert.ok(until(g,()=>t.lashed,{},40),'spændt fast '+JSON.stringify(T.astray(t,s)));
 g.step({wind:0,park:false});assert.ok(until(g,()=>place(t).u<-3,{drive:1},40));assert.equal(t.lashed,true);assert.ok(Math.abs(s.heel)<3*D);
});
test('in a wind that takes her as fast as the winch pays out, the hook still comes off',()=>{
 for(const direction of [250,30,140,320]){
  const g=easily('rib',{u:19.8,v:0,turn:0}),{t}=g;Object.assign(g.env,{speed:8,direction});g.step({park:true});run(g,{},1);assert.ok(t.deep,`vind ${direction}: hun flyder `+t.share);g.step({wind:-1});run(g,{},3);g.step({wind:0});
  assert.ok(until(g,()=>!t.strap.on,{},15),`vind ${direction}: krogen går af `+JSON.stringify([t.share,t.strap.pull,T.astray(t,g.s).x]));
 }
});

/* ---- She does not fall off ---- */
// How far she ever gets from her place in the cradle while the car is driven so.
function worst(g,plan){
 let most=0;for(const [ask,seconds,until_] of plan)for(let i=0;i<seconds*60&&!until_?.();i++){g.step(typeof ask==='function'?ask(i):ask);const q=T.astray(g.t,g.s);most=Math.max(most,Math.hypot(q.x,q.y,q.z));}
 return most;
}
for(const id of ['rib','jetski']){
 test(`${id}: hard gas, hard brake and a sharp turn, on the road and on the slipway, and she stays seated`,()=>{
  // On the yard: full gas, the brake, the hand brake, full lock both ways, and astern.
  const yard_=easily(id,{u:-22,v:-4,turn:180*D}),town=easily(id,sim.town.start());
  for(const [where,g] of [['pladsen',yard_],['vejen',town]]){
   let top=0;const most=worst(g,[[i=>{top=Math.max(top,g.t.car.speed);return {drive:1,park:false};},4],[{drive:-1},2],[{drive:1},3],[{park:true},2],[{drive:1,park:false,steer:1},3],[{drive:1,steer:-1},2],[{drive:-1,steer:1},4]]);
   assert.ok(top>3,`${where}: der blev kørt til, ${top.toFixed(1)} m/s`);assert.ok(most<.05,`${where}: ${(most*100).toFixed(1)} cm`);assert.equal(g.t.lashed,true);
  }
 });
 test(`${id}: down the slipway with wet wheels but not afloat, then hard gas and brake, and she stays seated`,()=>{
  const g=easily(id,{u:-6,v:0,turn:0}),{t}=g,R=T.TRAILERS[id];
  const wet=()=>{const q=T.at(t.trailer,{x:R.axles[0],y:0,z:0});return q.z<-.02;};
  let most=worst(g,[[{drive:-.5,park:false},40,wet],[{park:true},3]]);assert.ok(wet(),'hjulene er våde');assert.equal(t.deep,false,'hun flyder ikke endnu');
  most=Math.max(most,worst(g,[[{drive:1,park:false},1.5],[{drive:-1},1],[{park:true},1.5],[{drive:1,park:false,steer:1},1.2],[{drive:-.5,steer:-1},1],[{park:true},2]]));
  assert.ok(most<.05,`${(most*100).toFixed(1)} cm`);assert.equal(t.lashed,true);assert.equal(t.strap.on,true);
 });
 test(`${id}: the winch does not let out before she floats, and nothing else drops her on land`,()=>{
  for(const u of [-13.5,9]){
   const g=easily(id,{u,v:0,turn:0}),{t}=g;g.step({park:true});run(g,{},1);const length=t.strap.length;let said=0;
   let most=worst(g,[[i=>{said+=t.notice==='shallow'?1:0;return {wind:-1};},5],[{wind:0},1]]);
   assert.equal(t.deep,false);assert.ok(said>0,'der siges hvorfor');assert.equal(t.strap.length,length,'linen er ikke givet ud');assert.equal(t.lashed,true);
   g.step({do:'free'});assert.equal(t.notice,'shallow');g.step({act:true});run(g,{},1);assert.ok(t.lashed&&t.strap.on,'E slipper hende ikke');
   // Lashings off by hand: then the strap is the last that holds her, and it stays.
   g.step({do:'lashings'});run(g,{},1);assert.equal(t.lashed,false);g.step({do:'strap'});run(g,{},1);assert.equal(t.strap.on,true);
   // Driving so, he winds her home and ties her.
   most=Math.max(most,worst(g,[[{drive:1,park:false},1.5],[{drive:-1},1],[{park:true},4]]));
   assert.ok(most<.08,`${u}: ${(most*100).toFixed(1)} cm`);assert.equal(t.lashed,true);
  }
 });
 test(`${id}: driven off just as the winch was let out, she is still with the trailer`,()=>{
  const g=easily(id),{s,t}=g;assert.ok(until(g,()=>t.deep,{drive:-.8,park:false},60));g.step({park:true});run(g,{},1.5);g.step({wind:-1});run(g,{},.3);g.step({wind:0,park:false});
  assert.ok(until(g,()=>place(t).u<-3,{drive:1},40));run(g,{park:true},4);
  if(t.strap.on){assert.equal(t.lashed,true);const q=T.astray(t,s);assert.ok(Math.hypot(q.x,q.y)<.1);}
  else assert.ok(slipU(s)>8,'hun blev i vandet');
 });
}
test('near the depth where she floats, the winch does not stop half way',()=>{
 for(const [id,u] of [['rib',19],['jetski',17.5]]){
  const g=easily(id,{u,v:0,turn:0}),{t}=g;g.step({park:true});run(g,{},.5);assert.ok(t.deep,id);g.step({wind:-1});assert.ok(until(g,()=>!t.strap.on,{},20),id+' '+JSON.stringify([t.share,t.strap.length,t.strap.way]));
 }
});
const slipU=s=>S.local(s.x,s.y).u;
