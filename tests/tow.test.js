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
// Does what a player does, one thing after the other, and watches as it goes.
function launch(g,{stop,seconds=110,watch=()=>{},lashings=true}={}){
 const {s,t}=g;let backed=false;
 for(let i=0;i<seconds*60&&!t.parked;i++){
  const n=T.next(s),ask={drive:0,park:true};
  if(!t.aboard&&n&&!t.work){
   if(n.id==='lashings'&&lashings)ask.act=true;
   else if(n.id==='board')ask.act=true;
   else if(!backed){
    if(stop!=null?place(t).u>=stop:t.share<.3)backed=true;else{ask.drive=-1;ask.park=false;}
   }else if(n.id==='strap'){if(Math.abs(t.car.speed)>.1)ask.park=false;else if(n.ok)ask.act=true;}
  }
  g.step(ask);watch(i);
  assert.ok(Number.isFinite(s.x+s.heave+s.heel),'alle tal er rigtige tal');
 }
 return g;
}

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

test('a launch on Easy: lashings off, back down, brake, strap off, and she floats free',()=>{
 let low=9,fastest=0,jolt=0,was=null;const g=yard(),{s,t}=g;
 launch(g,{watch(){low=Math.min(low,clearance(s));fastest=Math.max(fastest,Math.hypot(s.vx,s.vy));
  if(was&&!t.lashed)jolt=Math.max(jolt,Math.hypot(s.vx-was[0],s.vy-was[1],s.heaveVelocity-was[2])/dt);was=[s.vx,s.vy,s.heaveVelocity];}});
 assert.ok(t.aboard&&t.parked,'ombord, og bilen er parkeret');assert.equal(t.bumps,0);
 assert.ok(low>0,`kølen er aldrig nede i rampen: ${low.toFixed(3)}`);
 assert.ok(fastest<2.2,`hun glider roligt: ${fastest.toFixed(2)} m/s`);
 assert.ok(jolt<9,`intet ryk: ${jolt.toFixed(1)} m/s2`);
 const b=S.local(s.x,s.y);assert.ok(b.u>21&&b.u<30&&Math.abs(b.v)<6,`hun ligger for enden af broen: ${b.u.toFixed(1)}, ${b.v.toFixed(1)}`);
});

test('up on the dry she stays on the rollers when the strap comes off',()=>{
 const g=yard();launch(g,{stop:7,seconds:45});
 assert.ok(!g.t.strap.on&&g.t.stage==='drive');assert.ok(g.t.share>.9);
 assert.equal(T.next(g.s).why,'shallow');
});

test('with the lashings forgotten she lies fast, however deep',()=>{
 const g=yard();launch(g,{stop:21,seconds:45,lashings:false});
 const R=T.TRAILERS.rib,on=T.into(g.t.trailer,{x:g.s.x,y:g.s.y,z:g.s.heave});
 assert.ok(g.t.lashed&&g.t.share<.3);assert.ok(Math.hypot(on.x-R.seat.x,on.y-R.seat.y,on.z)<1e-6);
});

test('the hands wait until the car stands still with the brake on',()=>{
 const g=yard(),{s,t}=g,run=(ask,seconds)=>{for(let i=0;i<seconds*60;i++)g.step(ask);};
 run({drive:-1,park:false},2);assert.equal(T.next(s).why,'moving');g.step({act:true,drive:-1});assert.equal(t.notice,'moving');
 run({drive:0},2);g.step({act:true});run({},3);assert.equal(t.lashed,false);
 assert.equal(T.next(s).why,'brake');g.step({act:true});assert.equal(t.strap.on,true);
 run({park:true},.2);assert.equal(T.next(s).ok,true);
});

// Sees five times a second, and has only the keys: hard over or nothing.
function backBy(g,seconds=60){
 const {s,t}=g;let steer=0;
 for(let i=0;i<seconds*60&&place(t).u<20;i++){
  if(t.lashed){g.step({park:true,act:!t.work});continue;}
  if(i%12===0){
   const bend=wrap(t.car.theta-t.trailer.theta),aim=Math.max(-.4,Math.min(.4,.15*place(t).v)),want=Math.max(-.45,Math.min(.45,2*(wrap(t.trailer.theta-S.heading)-aim)));
   const target=Math.atan(T.CAR.wheelbase*(-Math.sin(bend)/7.6-.5*(bend-want))/(1+1.28*Math.cos(bend)/7.6)),off=target-t.car.steer;
   steer=Math.abs(off)>.05?Math.sign(off):Math.abs(target)>.05&&i%24?Math.sign(target):0;
  }
  g.step({drive:-1,park:false,steer});
 }
 return place(t);
}
test('on Hard a practised driver backs a crooked trailer down in one go',()=>{
 const g=yard({difficulty:'hard'}),end=backBy(g);
 assert.ok(end.u>=20&&Math.abs(end.v)<.6,JSON.stringify(end));assert.equal(g.t.bumps,0);assert.ok(g.s.time<50);
});

test('on Hard the trailer folds if the wheel is held over, and the car stops there',()=>{
 const g=yard({difficulty:'hard'});let folded=0;
 for(let i=0;i<60*16;i++){g.step({drive:-1,park:false,steer:1});folded=Math.max(folded,Math.abs(wrap(g.t.car.theta-g.t.trailer.theta)));if(g.t.blocked)break;}
 assert.equal(g.t.blocked,'jackknife');assert.ok(folded<=T.LOCK+1e-3);
 for(let i=0;i<60*4;i++)g.step({drive:1,steer:0});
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
  let low=9,heel=0;const g=yard(field);launch(g,{seconds:80,watch(){low=Math.min(low,clearance(g.s));heel=Math.max(heel,Math.abs(g.s.heel));}});
  const b=S.local(g.s.x,g.s.y);assert.ok(g.t.aboard);assert.ok(low>-.02,`køl ${low.toFixed(3)}`);assert.ok(heel<12*D);
  assert.ok(Math.hypot(b.u-21.6,b.v-3.8)<9,`${b.u.toFixed(1)}, ${b.v.toFixed(1)}`);
 });

test('the engines are off and tilted on the trailer, and start when she is boarded',()=>{
 const g=yard();for(let i=0;i<120;i++)g.step({},{throttle:1});
 assert.ok(g.s.motor.engines.every(e=>e.rpm===0&&e.thrust===0));assert.ok(g.s.motor.trim>60*D);
 launch(g,{seconds:90});for(let i=0;i<60*12;i++)g.step({});
 assert.ok(g.s.motor.engines.every(e=>e.rpm>500));assert.ok(g.s.motor.trim<5*D);
});

test('once the line is cast off she sails away from the jetty',()=>{
 const g=yard({},{u:18,v:0,turn:0}),{s,t}=g;t.lashed=false;launch(g,{seconds:90});assert.ok(t.aboard&&t.line.on);
 for(let i=0;i<60*8;i++)g.step({},{throttle:-.5});
 assert.ok(S.local(s.x,s.y).u<32,'linen holder');
 g.step({act:true});assert.equal(t.line.on,false);
 for(let i=0;i<60*20;i++)g.step({},{throttle:-.5});
 assert.ok(S.local(s.x,s.y).u>45,'hun er væk fra broen: '+S.local(s.x,s.y).u);assert.equal(t.line.pull,0);
});

test('the same launch twice gives the same numbers',()=>{
 const run=()=>{const {s,t}=launch(yard({speed:9,waveHeight:.8}),{seconds:40});return [s.x,s.y,s.heave,s.theta,t.car.x,t.trailer.theta].join();};
 assert.equal(run(),run());
});
