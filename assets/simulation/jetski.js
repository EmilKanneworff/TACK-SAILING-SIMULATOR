/* The jetski: a pump under the seat, a nozzle that steers, and a rider whose
 * weight counts. SI units. The bottom is that of powerboat.js, strip by strip.
 * The pump draws water in at the speed she makes and throws it out faster. The
 * nozzle turns the whole jet, so she steers well with power on. Without it the
 * engine holds a little back for the turn. When the inlet leaves the water there is nothing to throw.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),move=(a,b,d)=>a+clamp(b-a,-d,d),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function create(){
 return {throttle:0,order:0,shaft:0,thrust:0,wash:0,trim:0,trimAuto:true,trimStop:0,trimHeld:0,hand:1,turning:1,ease:1,load:0,wetArea:2,bow:0,bowForce:0,ramp:0,rampOrder:0,moored:null,moorOrder:false,
  engines:[{order:0,gear:1,rpm:1600,thrust:0,wash:0,wet:1,load:0}],bottom:null,slam:0,air:0,aloft:0,bucket:0,prime:1,
  rider:{z:0,x:0,rise:0,on:true,away:0,shake:0,side:0,aim:0},
  passengers:0,car:false,waiting:{},exchange:0,delivered:0,trips:0,lights:false,searchlight:false,horn:0,lastPort:null,notice:null};
}
const BACK=4.6;
// Where she comes down beside the craft, forward and to the side.
const SPLASH=[[-.5,1.6],[-1.75,1.7]];
// Lever, bucket, trim and the rider's body.
function prepare(s,c,control,dt){
 const m=s.motor??=create(),p=c.propulsion,ask=control?.motor||{},r=m.rider,e=m.engines[0];
 if(Number.isFinite(ask.throttle))m.order=clamp(ask.throttle,-1,1);
 m.lights=!!ask.lights;m.horn=ask.horn?1:Math.max(0,m.horn-dt*3);m.notice=null;
 const easy=(control?.difficulty??s.crewDifficulty)!=='hard',cos=Math.cos(s.theta),sin=Math.sin(s.theta),vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),way=vx*cos+vy*sin;
 const steer=clamp(control?.steer||0,-1,1);
 m.aloft=m.bottom&&m.wetArea<.03?m.aloft+dt:0;
 // Thrown off, the rider has the engine cut by the cord on the wrist, swims
 // to the stern and climbs up over it.
 const over=s.capsized||s.recovering;
 if(r.on&&(over||r.struck)){r.struck=false;r.on=false;r.away=0;r.side=Math.sign(s.heel)||1;r.side=root.SailingContact?.overSide(s,r.side,SPLASH)??r.side;m.notice='thrown';}
 if(!r.on){r.away+=dt;if(over)r.away=Math.min(r.away,BACK*.72);if(r.away>=BACK){r.on=true;m.notice='aboard';}}
 m.off=!r.on||!!(s.tow&&!s.tow.started);
 root.TackIgnition.turn(m,root.TackIgnition.kindOf(c.id),ask.off,dt,[e.rpm]);
 if(m.off||m.key)m.order=0;
 m.throttle=m.order;
 // On Easy the rider lets go of some of the lever in the air and in a turn.
 const gas=easy?(m.aloft>.1?.35:1)*(1-.38*Math.abs(steer)*smooth(15,28,way)):1;
 m.turning=move(m.turning,gas,dt*(gas<m.turning?4:1.6));
 e.order=m.order*m.turning;
 // With the lever let go at speed and the bars over, the engine keeps some water
 // running through the nozzle, as it does on a modern craft. She slows and turns.
 m.assist=move(m.assist||0,m.off||m.order<-.04?0:p.assist*smooth(.25,.9,Math.abs(steer))*smooth(3,6,way),dt/.35);
 if(m.assist>.04&&e.order<m.assist)e.order=m.assist;
 const slip=way>4?Math.abs(Math.atan2(vx*sin-vy*cos,way))/D:0,b=c.bottom;
 // The rider feels the stern begin to go and gives with the bars, and does not
 // pull harder round than arms and knees can hold.
 const pull=Math.abs(s.omega||0)*Math.max(0,way)/9.81,q0=c.rider;
 // Arms give and take back smoothly, not from one moment to the next.
 const grip=(1-(easy?.95:.85)*smooth(b.slipFrom,b.slipTo,slip)*smooth(5,10,way))*(1-.8*smooth(...q0.holds,pull));
 m.ease=Number.isFinite(m.ease)?m.ease+(grip-m.ease)*(1-Math.exp(-dt/.12)):grip;
 // The bucket drops over the nozzle to stop and to go astern.
 m.bucket=move(m.bucket,e.order>.04?1:m.order<-.04?-1:0,dt/p.bucket);
 const wish=m.off?0:Math.abs(e.order)<.04?p.idle:mix(p.idle,p.limit*(m.order<0?.62:1),Math.abs(e.order));
 e.target=wish;e.gear=m.bucket<-.3?-1:1;
 root.SailingPowerboat.setTrim(m,p.trim,ask,way,Math.abs(steer),dt);
 // Weight in: the harder the turn, the more. Own lean with Q and E.
 const own=clamp(ask.bow||0,-1,1),fast=smooth(2.5,9,way),q=c.rider;m.bow=own;
 // A rider balances without thinking: in under the turn, back over her when she
 // rolls further than that, and hard out to level her when the bars are straight.
 const side=(steer*fast*.8+own*.6)*q.heel*D;r.aim=side;
 const feel=q.feel+q.level*(1-Math.abs(steer))*fast,lean=clamp(steer*fast*.45+own*.7+(side-s.heel)*feel-s.heelRate*q.quick,-1,1);
 r.z+=(lean*q.lean-r.z)*(1-Math.exp(-dt/.16));
 // 1, 2 and 3 move the rider forward, amidships or aft on the seat.
 if(ask.stance||m.shift)m.shift=move(m.shift||0,ask.stance||0,dt/.6);
 r.x+=((m.order>.5&&way<14?1:m.order<0?-.7:.25*smooth(.05,.2,s.pitch))*q.forward+(m.shift||0)*.18-r.x)*(1-Math.exp(-dt/.25));
 // The legs take the blows, and stand up a little in rough water.
 r.shake+=(Math.max(0,m.slam)-r.shake)*(1-Math.exp(-dt/(m.slam>r.shake?.05:1.2)));
 r.rise+=((m.aloft>.05?.16:.10*smooth(.2,1.2,r.shake))-r.rise)*(1-Math.exp(-dt/.12));
 return m;
}
function forces(s,c,a,wind,P,env,dt){
 const m=s.motor,p=c.propulsion,e=m.engines[0],out=root.SailingPowerboat.accumulator(s,P),angle=s.rudder||0,rho=c.waterDensity;
 const inlet=P.waterContact(s,p.inlet,env),f=inlet.relativeX*a.fx+inlet.relativeY*a.fy,ahead=Math.max(0,f);
 // Air in the pump lets go of the water at once, and takes a moment to clear.
 const wet=smooth(-.07,.0,inlet.depth)*(s.ground?.depth<c.length?smooth(.03,.2,inlet.depth+root.SailingContact.overBed(s,p.inlet)):1);m.prime=wet<m.prime?wet:move(m.prime,wet,dt/.28);e.wet=m.prime;
 // With air in the pump nothing holds the engine. Half the lever takes it to
 // its limiter. When the water comes back it is held down again at once.
 const free=m.off?0:1-m.prime,aim=mix(e.target,Math.max(e.target,Math.min(p.limit*1.02,mix(p.idle,p.limit,2.1*Math.abs(e.order)))),free);
 e.race=aim>e.target*1.03||!!e.race&&e.rpm>e.target*1.03;
 e.under=root.SailingPowerboat.dipped(inlet.depth,.07);e.exhaust=root.SailingPowerboat.dipped(inlet.depth+P.bodyOffset(s,p.inlet).up-P.bodyOffset(s,{x:p.exhaust.x,y:p.exhaust.y,z:0}).up,p.exhaust.r);e.cut=free>.3&&e.rpm>p.limit*.985;
 e.rpm+=(aim-e.rpm)*(1-Math.exp(-dt/(aim>e.rpm?mix(mix(.30,.07,Math.abs(e.order)),p.spool,m.prime):e.race?.10:p.slow)));if(m.off&&e.rpm<40)e.rpm=0;
 if(m.key)e.rpm=root.TackIgnition.revs(root.TackIgnition.kindOf(c.id),m.key,0,p.idle);
 e.shown=m.key?e.rpm:root.SailingPowerboat.counter(e.rpm,p.limit,s.time);
 const turns=e.rpm/p.limit,own=p.jet*root.SailingPowerboat.revsOf(c,ahead)*turns*(1-p.choke*(1-smooth(6,22,ahead))*smooth(.6,1,turns)),jet=Math.sqrt(own*own+p.ram*ahead*ahead)*(turns>.03?1:0);
 const flow=rho*p.area*root.SailingPowerboat.boostOf(c)*jet*m.prime,gross=flow*jet,drawn=flow*p.intake*ahead;
 // Half way down the bucket sends as much water forward as aft.
 const way=m.bucket>=0?m.bucket:m.bucket*p.reverse*(1+.5*smooth(3,12,ahead)),t=m.trim;
 const n=root.SailingPowerboat.hub(p,p.nozzle,t),axis={x:Math.cos(angle)*Math.cos(t),y:-Math.sin(t),z:-Math.sin(angle)*Math.cos(t)*(way<0?.6:1)},w=P.bodyOffset(s,axis),push=gross*way;
 out.add(n,push*w.f,push*w.r,push*w.up);
 const ram=P.bodyOffset(s,{x:1,y:0,z:0}),taken=drawn*Math.max(.25,Math.abs(way));out.add(p.inlet,-taken*ram.f,-taken*ram.r,-taken*ram.up);
 e.thrust=push-taken;m.thrust=e.thrust;e.wash=m.prime*Math.max(0,jet-ahead)*way;m.wash=e.wash*.5;m.jet=jet*m.prime;m.shaft=(way<0?-1:1)*Math.max(0,(e.rpm-p.idle)/(p.limit-p.idle));
 e.load=clamp(Math.abs(e.order)*m.prime,0,1);m.air=m.prime<.25?Math.min(1,m.air+dt/.06):m.air*Math.exp(-dt/.35);if(m.air<.01)m.air=0;
 // On her side she planes on the gunwale, and that throws her upright again.
 const T=c.topsides;
 for(const x of T.at)for(const side of [-1,1]){
  const at={x,y:T.y,z:side*T.z},hit=P.waterContact(s,at,env);if(hit.depth<=0)continue;
  const u=hit.relativeX*a.fx+hit.relativeY*a.fy,r=hit.relativeX*a.rx+hit.relativeY*a.ry,down=-hit.relativeZ,deep=Math.min(hit.depth,.30),area=deep*T.length;
  const lift=.5*rho*(T.lift*area*(u*u+(r*side>0?T.slide*r*r:0))+T.slam*Math.max(0,down)*Math.abs(down)*Math.max(area,.1))+(down<0?0:900*deep*down);
  out.add(at,-.5*rho*T.drag*area*u*Math.abs(u),-.5*rho*.6*area*r*Math.abs(r),lift);
 }
 // The bow flares out over the chine. Run into a wave it throws the water down
 // and aside, and that carries her up and over instead of through.
 const F=c.flare,cf=Math.cos(F.angle),sf=Math.sin(F.angle),nose=P.bodyOffset(s,{x:sf,y:-cf,z:0});
 for(const [x,y,z] of F.at)for(const side of [-1,1]){
  const at={x,y,z:side*z},hit=P.waterContact(s,at,env);if(hit.depth<=0)continue;
  const press=nose.f*(hit.relativeX*a.fx+hit.relativeY*a.fy)+nose.r*(hit.relativeX*a.rx+hit.relativeY*a.ry)+nose.up*hit.relativeZ;if(press<=0)continue;
  const load=Math.min(F.most*c.mass*c.gravity,.5*rho*F.press*F.length*Math.min(hit.depth,F.height)*press*press);
  out.add(at,-nose.f*load,-nose.r*load,-nose.up*load);
 }
 const g=c.grip,hold=P.waterContact(s,g,env),gf=hold.relativeX*a.fx+hold.relativeY*a.fy,gr=hold.relativeX*a.rx+hold.relativeY*a.ry,way2=gf*gf+gr*gr;
 m.bite=0;
 if(way2>.04){let bite=-.5*rho*g.area*g.slope*gr*Math.sqrt(way2)*smooth(-.05,.06,hold.depth);bite/=Math.sqrt(1+(bite/(g.limit*c.mass*c.gravity))**2);out.add(g,0,bite,0);m.bite=bite;}
 if(f<0)out.add({x:-1.76,y:-.12,z:0},.5*rho*1.1*c.transomArea*f*f,0,0);
 // The legs steady her against a quick roll. In the air the rider swings the
 // body one way and she turns the other, so she comes down the way she is meant
 // to lie. Two bodies of the same inertia: that is good for some fifteen degrees.
 if(m.rider.on){const q=c.rider,up=smooth(.35,.05,m.wetArea);
  out.roll+=clamp(-q.legs*s.heelRate,-q.push,q.push)*(1-up)+clamp(q.swing*((m.rider.aim||0)*.6-s.heel)-q.still*s.heelRate,-q.twist,q.twist)*up;}
 const wf=wind.awx*a.fx+wind.awy*a.fy,wr=wind.awx*a.rx+wind.awy*a.ry,q=.5*c.airDensity*Math.hypot(wf,wr),h=c.windage;
 out.add(h.point,q*h.front*wf*(m.rider.on?1:.5),q*h.side*wr,0);
 return out;
}
const hull=(...a)=>root.SailingPowerboat.hull(...a);
// The rider's body in the frame of the craft: joints and weights. Leaning, the
// hips slide off the seat and the shoulders go further. Thrown off, the body
// no longer weighs on the seat and floats beside her.
function body(s,c){
 const k=c.rider,r=s.motor?.rider||{x:0,z:0,rise:0,on:true},on=r.on,z=on?r.z:0,x=k.x+(on?r.x:0),y=on?k.hip+r.rise:.10;
 const pelvis={x,y,z:z*.70},chest={x:x+.10,y:y+(on?.40:.05),z:z*1.35},head={x:x+.16,y:y+(on?.72:.08),z:z*1.6},foot=k.x+.12;
 const hips=[-1,1].map(q=>({x:pelvis.x,y,z:pelvis.z+q*.12})),knees=[-1,1].map(q=>({x:k.x+.36,y:on?.56+r.rise*.6:.1,z:z*.45+q*.27})),feet=[-1,1].map(q=>({x:foot,y:.13,z:q*.30}));
 const shoulders=[-1,1].map(q=>({x:chest.x,y:chest.y+.08,z:chest.z+q*.19})),hands=[-1,1].map(q=>({x:.50,y:.88,z:q*.36})),elbows=shoulders.map((q,i)=>({x:(q.x+hands[i].x)/2-.06,y:(q.y+hands[i].y)/2-.10,z:(q.z+hands[i].z)/2+(i?.08:-.08)}));
 const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}),segments=[{mass:27,p:mid(pelvis,chest)},{mass:8,p:pelvis},{mass:6,p:head}];
 for(let i=0;i<2;i++)segments.push({mass:8,p:mid(hips[i],knees[i])},{mass:4,p:mid(knees[i],feet[i])},{mass:1,p:feet[i]},{mass:2,p:mid(shoulders[i],elbows[i])},{mass:1.5,p:mid(elbows[i],hands[i])},{mass:.5,p:hands[i]});
 const total=segments.reduce((n,v)=>n+v.mass,0),cg={x:0,y:0,z:0};for(const v of segments){v.mass*=c.crewMass/total;for(const q of ['x','y','z'])cg[q]+=v.p[q]*v.mass/c.crewMass;}
 return {pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands,cg,segments,lean:0,degree:1,side:Math.sign(z)||1};
}
// A hard stop throws the rider forward over the bars.
function fall(s){const r=s.motor?.rider;if(r?.on)r.struck=true;}
root.SailingJet={create,prepare,forces,hull,body,fall,BACK};
});
