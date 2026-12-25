/* The windsurfer: a sail on a loose foot, a board without a rudder, and a
 * sailor who weighs three times as much as the rest. SI units.
 * The sail pulls at its centre of pressure, and only the sailor's weight holds
 * against it, so the pull he can hold decides how much of the sail he can use.
 * He steers by tipping the rig fore and aft, which moves that centre ahead of
 * the fin or behind it, and at speed by leaning the board over with his feet.
 * The bottom is a flat plate that planes, and the foil a wing a metre below it.
 * `press` below is the whole sail. A better sail can be put in its place.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const PI=Math.PI,D=PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,move=(a,b,d)=>a+clamp(b-a,-d,d);
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);},wrap=a=>a-2*PI*Math.round(a/(2*PI)),ease=(a,b,dt,t)=>a+(b-a)*(1-Math.exp(-dt/t));
const V=(x,y,z)=>({x,y,z}),plus=(a,b,k=1)=>({x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k}),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,size=a=>Math.hypot(a.x,a.y,a.z);
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x}),unit=a=>{const l=size(a)||1;return {x:a.x/l,y:a.y/l,z:a.z/l};},between=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)});
// How far the sailor and the rig lean against the pull, and the angle at which
// the sail gives most for its drag.
const AFT=-1.30,LEAN=33*D,REACH=36*D,BEST=15*D,SHUT=5*D,OUT=88*D,FREE=.06,G=9.81;
// The lever on Svær for an angle of the boom. Below that he has let the sail go.
const leverFor=boom=>FREE+(1-FREE)*clamp((OUT-Math.abs(boom||0))/(OUT-SHUT),0,1);
// Seconds: falling, getting the rig to windward, being lifted up, or pulling
// the rig up by its rope when there is too little wind for that.
const FALL=.9,ROUND=1.5,READY=1.3,LIFT=1.7,CLIMB=1.5,HAUL=2.2,TACK=2.1,GYBE=1.5,WATERSTART=4.6;

function create(){
 return {throttle:0,order:.6,shaft:0,thrust:0,wash:0,trim:0,trimAuto:false,trimStop:0,trimHeld:0,hand:1,turning:1,ease:1,load:0,wetArea:1.2,bow:0,bowForce:0,ramp:0,rampOrder:0,moored:null,moorOrder:false,
  engines:[{order:0,gear:0,rpm:0,thrust:0,wash:0,wet:1,load:0}],bottom:null,slam:0,air:0,aloft:0,bite:0,
  passengers:0,car:false,waiting:{},exchange:0,delivered:0,trips:0,lights:false,searchlight:false,horn:0,lastPort:null,notice:null,
  // Which side the sail is on, what the sailor is doing, and for how long.
  lee:0,act:'sail',since:0,from:null,rider:{on:true,away:0,side:1},
  sail:8,foil:false,hold:0,lean:.1,leg:1.4,back:.17,shift:0,sway:0,step:0,near:0,loose:0,aft:-.1,strap:0,power:0,breath:1,pump:0,beat:0,over:0,spin:0,lift:0,
  rig:{tilt:0,rake:.05,sheet:.4,belly:0,open:0,luff:0,wet:0,hooked:0},pull:{n:0,x:0,y:0,z:0,drive:0,angle:0}};
}
// The rig in the board's axes: along the mast, along the boom, and square to
// the sail on its starboard side when it is sheeted in.
function frame(r){
 const s=Math.sin(r.rake),c=Math.cos(r.rake),up=V(-s,c*Math.cos(r.tilt),c*Math.sin(r.tilt)),base=unit(V(-1-s*up.x,-s*up.y,-s*up.z)),side=cross(up,base),q=Math.cos(r.sheet),w=Math.sin(r.sheet);
 return {up,chord:V(base.x*q+side.x*w,base.y*q+side.y*w,base.z*q+side.z*w),normal:V(side.x*q-base.x*w,side.y*q-base.y*w,side.z*q-base.z*w)};
}
const onRig=(c,f,high,aft,out=0)=>V(c.sail.foot.x+f.up.x*high+f.chord.x*aft+f.normal.x*out,c.sail.foot.y+f.up.y*high+f.chord.y*aft+f.normal.y*out,f.up.z*high+f.chord.z*aft+f.normal.z*out);
// Lift and drag of a race sail with full battens at an angle to the wind.
function section(angle){
 const a=Math.abs(angle),held=1.32*Math.tanh(3.7*(a+.05*smooth(0,.10,a))/1.32),torn=1.08*Math.sin(2*Math.min(a,PI-a)),gone=smooth(21*D,34*D,Math.min(a,PI-a)),lift=mix(held,torn,gone)*(a>PI/2?-1:1);
 return {lift,drag:.030+.080*held*held*(1-gone)+1.22*Math.sin(a)**2*mix(.25,1,gone),stall:gone};
}
// The pull of the sail in the board's axes, for the air that meets it.
// Later the cloth of the other boats can work this out instead.
function press(c,f,air,rho){
 const along=dot(air,f.up),flow=plus(air,f.up,-along),speed=size(flow);
 if(speed<.05)return {x:0,y:0,z:0,n:0,angle:0,stall:0,q:0};
 const e=unit(flow),angle=Math.atan2(dot(e,f.normal),dot(e,f.chord)),k=section(angle),q=.5*rho*speed*speed*c.sail.area,across=unit(plus(f.normal,e,-dot(f.normal,e))),way=Math.sign(angle)||1,lift=q*k.lift*way,drag=q*k.drag;
 return {x:across.x*lift+e.x*drag,y:across.y*lift+e.y*drag,z:across.z*lift+e.z*drag,n:Math.hypot(lift,drag),angle,stall:k.stall,q};
}
const kit=m=>m.sail===8&&!m.foil?undefined:(m.foil?'foil':'fin')+m.sail;
// What the sailor does: sheets in and out, leans, steps into the straps, goes
// about, falls, and gets going again.
function prepare(s,c,control,dt){
 const m=s.motor??=create(),ask=control?.motor||{},r=m.rig,w=s.wind||{},hard=(control?.difficulty??s.crewDifficulty)==='hard',S=c.sail;m.notice=null;
 if(m.off==null&&s.load)[m.foil,m.sail]=[s.load.startsWith('foil'),+s.load.slice(-1)];
 if(Number.isInteger(ask.sail)&&ask.sail>=4&&ask.sail<=9)m.sail=ask.sail;if(typeof ask.foil==='boolean')m.foil=ask.foil;
 s.load=kit(m);m.off=false;
 if(Number.isFinite(ask.throttle))m.order=clamp(ask.throttle,0,1);
 m.throttle=m.order;m.bow=clamp(ask.bow||0,-1,1);m.horn=0;
 const cos=Math.cos(s.theta),sin=Math.sin(s.theta),vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),way=vx*cos+vy*sin,twa=w.twa??0,awa=w.awa??0,aws=w.aws||0,from=Math.sign(twa)||1;
 if(!m.lee){m.lee=-from;r.sheet=m.lee*clamp(Math.abs(awa)-BEST,SHUT,OUT);}
 m.since+=dt;
 // Pumping is hard work. The arms last some fifteen seconds and then need rest.
 const pumping=!!ask.horn&&m.act==='sail'&&m.breath>.02;m.breath=clamp(m.breath+(pumping?-dt/15:dt/28),0,1);m.pump=move(m.pump,pumping?1:0,dt/.25);m.beat=pumping?m.beat+dt*1.25*2*PI:0;
 if(s.capsized||s.recovering)drop(s,m,'back');
 if(m.act==='sail'){
  // He goes round the mast as she swings up into the wind, not after it.
  if(-from===m.lee&&Math.abs(twa)<15*D&&-from*(s.omega||0)>.3&&m.since>.6)begin(m,'tack');
  else if(-from!==m.lee&&Math.abs(twa)>5*D&&Math.abs(twa)<175*D&&aws>.4)begin(m,Math.abs(twa)<PI/2?'tack':'gybe');
 }
 const beat=Math.sin(m.beat)*m.pump,rho=c.airDensity,open=.5*rho*aws*aws*S.area;
 // The leaning sail meets less wind than there is over the deck. He goes by what
 // he feels in his hands.
 m.felt=m.pull.q>1?ease(m.felt??m.pull.q,m.pull.q,dt,.10):open;const q=open>1?clamp(m.felt,open*.45,open*1.3):open;
 if(m.act==='sail'||m.act==='tack'||m.act==='gybe'){
  const turn=m.act!=='sail',span=m.act==='tack'?TACK:GYBE,u=turn?clamp(m.since/span,0,1):1;
  // Half way through he has the sail on its new side.
  if(turn&&u>.5&&!m.changed){m.lee=-m.lee;m.changed=true;}
  if(turn&&u>=1){m.act='sail';m.since=0;}
  const ws=-m.lee,a=wrap(awa)*ws;
  // How hard he can hold: weight at the end of his reach against the sail's height.
  const strength=grip(c),fin=c.fin,held=(.5*c.waterDensity*fin.area*fin.limit*.80*way*way*(c.foil?1:m.bitten??1)+150)/Math.max(.25,Math.cos(Math.min(Math.abs(r.sheet),PI/2))),
   // The drive tips her nose down. His weight aft holds against it, and with
   // the nose low he has less to give.
   ahead=clamp(m.pull.x/Math.max(40,m.pull.n*(m.power||1)),.05,1),nosed=c.foil?1:1-smooth(0,-4*D,(s.pitch||0)-(m.slope||0)*.5)*.85*smooth(3,6,way),level=c.mass*G*(-.62-AFT)/((centre(c,r.open)+S.foot.y+.05)*ahead)*nosed,
   need=q>1?Math.min(strength,held,way>4&&!hard?level:9e9)/q:9,cap=Math.max(0,Math.atanh(clamp(need*.96/1.32,0,.985))*1.32/3.7-.05),free=a;
  let angle;
  if(hard){
   // The lever is the boom itself. Too far in for the course, and the sail stalls.
   // Let out too far it only streams along the wind; he does not hold it aback.
   // When he luffs hard he takes the sail in with him, all the way over the deck.
   const luffing=smooth(.15,.45,-from*(s.omega||0))*smooth(45*D,30*D,free),set=mix(OUT,SHUT,clamp((m.order-FREE)/(1-FREE),0,1)),boom=Math.min(set,mix(OUT,Math.max(SHUT,free-9*D),luffing));angle=Math.max(free-boom,-2*D);
   // The arms give a little in a gust.
   if(!turn&&aws>.5)angle-=clamp(m.pull.angle*m.lee-cap,0,3*D);else if(angle>cap)angle=Math.max(cap,angle-3*D);
  }else angle=Math.min(BEST*m.order,cap);
  // Eased by the feel of the sail, which leans and moves with him.
  const now=m.pull.angle*m.lee,close=!turn&&!hard&&m.act==='sail'&&aws>.5;
  let sheet=clamp(close?r.sheet*m.lee+clamp(now-angle,-.25,.25):free-angle,SHUT,OUT);
  // Where the sail pulls best without lifting him off his feet, for the dock. It
  // goes by the wind the leaning sail feels, not the one over the deck.
  const felt=aws>.5&&!turn&&Math.abs(now)<PI/2?r.sheet*m.lee+now:free,good=m.lee*clamp(felt-Math.min(BEST,cap),SHUT,OUT);m.best=m.best==null?good:ease(m.best,good,dt,.25);
  m.over=ease(m.over,hard&&m.act==='sail'?Math.max(0,m.hold-1.08):0,dt,.18);
  m.power=turn?1-smooth(0,.22,u)+smooth(.72,1,u):move(m.power,1,dt/.6);
  // Let go, the sail blows out along the wind, over the nose if need be. He
  // only keeps his front hand on the boom.
  if(m.order<.03)sheet=clamp(free,SHUT,170*D);
  sheet+=beat*7*D;
  // Going about he lets the sail blow free. In a gybe the clew swings out over
  // the nose and round.
  let aim=m.lee*sheet;
  if(m.act==='tack')aim=mix(aim,wrap(awa)*(m.changed?1:-1)*-m.lee*.0+m.lee*12*D*(1-Math.sin(u*PI)),smooth(0,.2,u)*(1-smooth(.7,1,u)));
  if(m.act==='gybe'){const old=m.changed?-m.lee:m.lee,round=smooth(.18,.82,u);aim=round<.5?old*mix(sheet,PI,round*2):-old*mix(PI,sheet,round*2-1);}
  const rate=m.act==='gybe'?9:3.2,step=clamp(wrap(aim-r.sheet),-rate*dt,rate*dt);r.sheet=wrap(r.sheet+step);
  // Aft into the straps when she planes, and hooked into the harness.
  const fast=(m.foil?m.lift>.4:way>(m.strap>.5?5.2:6.4))&&!turn;m.strap=move(m.strap,fast?1:m.act==='gybe'&&way>5?.45:0,dt/.55);
  // He puts his weight where it answers the pull: out to windward, and aft. A
  // little more when she heels away from him. The rig follows, for it hangs in
  // his hands, and that is how far it leans.
  const weight=c.mass*G,arm=centre(c,r.open)+S.foot.y,heel=(s.heel||0)-(m.heelAim||0),half=turn?Math.abs(1-2*smooth(.15,.85,u)):1;
  const bend=clamp(-way*(s.omega||0)/G*1.25,-.7,.7)-Math.sin(s.heel||0),deep=c.foil?m.borne||0:0,out=clamp(-(m.pull.roll??0)/weight*half+bend*.8-heel*(.3+(c.foil?0:1.1)*Math.abs(m.heelAim||0)/(17*D)*smooth(5,9,way))-(s.heelRate||0)*.09+m.bow*.10-beat*.06*ws,-1,1),nose=(m.foil&&m.lift>.3?0:mix(1.2,5,smooth(2.6,4.6,way))-.6*smooth(6,11,way))*D,back=mix(-.06,-.56,m.strap)-Math.max(-60,m.pull.x)*(arm+.05+deep*.95)/weight*half-clamp((nose-(s.pitch||0)+(m.slope||0))*9,-.25,.42)+(m.act==='tack'?.25*Math.sin(u*PI):0);
  m.aft=ease(m.aft??back,back,dt,half<.9?.12:.32);const cg=s.crewCG||V(-.2,1,0),steer=(s.rudder||0)/c.rudderMax,tip=steer*from*(m.strap>.5?.10:.22);
  const o=stance(c,m).o,ex=Math.max(AFT,m.aft)-cg.x,ez=out-cg.z,along=ex*o.x+ez*o.z;
  m.leg=clamp((m.leg??80*D)-clamp(along*5.5,-3,3)*dt,14*D,97*D);m.shift=clamp((m.shift||0)+clamp((ex-along*o.x)*5,-2,2)*dt,mix(-.62,-.46,m.strap),mix(.36,.16,m.strap));
  // When he bears away hard his weight must to the inside, over by the rail the
  // sail is on. He takes his feet out of the straps and steps across.
  const inside=smooth(.10,.40,m.lee*out);m.step=move(m.step||0,m.lee*inside,dt/.28);
  const far=.38+.06*Math.abs(m.step);m.sway=clamp((m.sway||0)+clamp((ez-along*o.z)*5-(m.sway||0)*.6,-1.6,1.6)*dt,-far,far);
  m.lean=ease(m.lean,clamp(m.hold,0,1)*LEAN,dt,.13);
  const hang=rigFor(c,m);r.rake=clamp(r.rake+clamp((clamp(hang.rake+tip*.7,-14*D,26*D)-r.rake)*9,-2.6,2.6)*dt,-14*D,26*D);m.back=ease(m.back??hang.back,hang.back,dt,.06);r.tilt=clamp(r.tilt+clamp((clamp(hang.tilt*half,-REACH,REACH)-r.tilt)*14,-4.5,4.5)*dt,-REACH,REACH);if(r.hooked>0&&!turn)tie(c,m,dt);
  // Hooked in, his weight takes nearly all of the pull through the line, and the
  // arms only steer. Pumping he is out of the hook, and the arms take it all.
  // He can only hook in where the line reaches. Out of reach he lets it go, and
  // so he does before a sharp turn at speed, to lean freely.
  if(Math.abs(m.heelAim||0)>10*D)m.loose=Math.max(m.loose||0,.5);
  const wants=!turn&&m.lean>(r.hooked?.24:.30)&&m.pump<.1&&!(m.loose>0);m.near=move(m.near||0,wants?1:0,dt/.4);m.loose=Math.max(0,(m.loose||0)-dt);
  if(!wants)r.hooked=0;else if(!r.hooked&&m.near>=1){if(hook(m,c).distance<HANG.line*1.12)r.hooked=1;else if((m.tries=(m.tries||0)+dt)>.3)m.loose=1.5;}
  if(m.near<1)m.tries=0;
  m.line=ease(m.line||0,r.hooked*mix(.55,.90,smooth(.25,.75,m.hold)),dt,.15);
  const filled=clamp(m.pull.angle/(6*D),-1,1)*smooth(1,3,aws);
  r.belly=ease(r.belly,(turn?1-smooth(.1,.4,u)+smooth(.6,.95,u):1)*Math.abs(filled)*(Math.sign(m.pull.angle)||m.lee),dt,.10);
  r.luff=ease(r.luff,Math.max(turn?Math.sin(u*PI):0,1-smooth(-.5*D,(m.order<.03?14:2.5)*D,Math.abs(m.pull.angle)))*smooth(1,6,aws),dt,.12);
  r.open=ease(r.open,smooth(.35,1.05,m.pull.n/strength),dt,.25);r.wet=ease(r.wet,0,dt,.2);
  // What throws him in: a pull he cannot hold, or the nose under water at speed.
  if(m.act==='sail'&&hard){
   // Her nose has to be in the water, and stay there, before it stops her.
   m.dug=(s.pitch||0)-(m.slope||0)<-.20&&way>6&&m.wetArea>.05?(m.dug||0)+dt:0;
   m.lost=m.over>.08?(m.lost||0)+dt:Math.max(0,(m.lost||0)-dt*2);
   if(m.lost>.9)drop(s,m,'over');
   else if(m.dug>.12)drop(s,m,'over');
   else if(Math.abs(s.heel||0)>.75)drop(s,m,s.heel*m.lee>0?'over':'back');
  }else if(Math.abs(s.heel||0)>1)drop(s,m,s.heel*m.lee>0?'over':'back');
  // Standing on her tail, he slides off.
  if((s.pitch||0)>.70)drop(s,m,'back');
  m.rider.on=m.act!=='fall';
 }
 if(m.act==='fall'||m.act==='swim'||m.act==='climb')waterwork(s,c,m,dt,aws,awa);else legs(s,c,m,dt,way);
 m.heelAim=m.act==='sail'?clamp((s.rudder||0)/c.rudderMax,-1,1)*17*D*smooth(4,8,way)+m.bow*5*D:0;
 return m;
}
// The sideways pull he can stand against: his weight and the rig's, as far out
// as they get, over the height of the sail's centre above the fin.
const grip=c=>((c.crewMass-c.sail.rig)*1.02+c.sail.rig*.75)*G/(centre(c,1)+c.sail.foot.y-c.fin.y-.05);
const centre=(c,open=0)=>.10+(.385-.055*open)*c.sail.luff;
/* His legs are springs. The board weighs a quarter of him, and in a chop it goes
   up and down under him while his hips run nearly level. `bend` is how much
   shorter than straight his legs are, in metres: what suits the moment, and what
   the sea has pressed out of it. Moving his weight moves the board the other way,
   and that the integrator does itself. */
const KNEES={hertz:1.7,firm:.55,most:.34},ANKLES={hertz:.55,firm:.8,most:14*D,board:18,share:.8};
function legs(s,c,m,dt,way){
 const beat=.5-.5*Math.cos(m.beat||0),seat=m.act==='tack'?.05:m.act==='gybe'?.11:m.pump>.1?mix(.05,.05+.13*beat,m.pump):m.rig.hooked?mix(m.foil?.09:.15,m.foil?.01:.015,smooth(.55,1,m.hold)):m.foil&&m.lift>.4?.05:.015+.035*smooth(2,5,way);
 m.seat=ease(m.seat??seat,seat,dt,.28);
 const own=c.hullMass+c.equipmentMass+c.sail.rig,him=c.crewMass-c.sail.rig,K=(2*PI*KNEES.hertz)**2,C=2*KNEES.firm*Math.sqrt(K),push=K*(m.give||0)+C*(m.giving||0);
 // What the water and the sail give the board beyond what bears them both.
 const net=clamp(s.forces?.world?.z||0,-3*c.mass*G,6*c.mass*G);
 m.giving=clamp((m.giving||0)+((net-him*push)/own-push)*dt,-3,3);m.give=(m.give||0)+m.giving*dt;
 const low=-m.seat+.004,high=KNEES.most-m.seat;if(m.give<low||m.give>high){m.give=clamp(m.give,low,high);if(m.giving*m.give>0)m.giving=0;}
 m.bend=m.seat+m.give;
 // His ankles are loose too. She tips over a crest under his feet, while he
 // stays as he stood and only slowly comes along.
 const whole=s.massMotion?.inertia?.pitch||80,light=ANKLES.board,body=Math.max(1,whole-light),rate=s.pitchRate||0,turned=(rate-(m.tipped??rate))*whole/dt+(m.nodding-(m.nodded??m.nodding??0)||0)*-body/dt;
 m.tipped=rate;m.nodded=m.nodding||0;
 const k=(2*PI*ANKLES.hertz)**2,d=2*ANKLES.firm*Math.sqrt(k),hold=k*(m.nod||0)+d*(m.nodding||0);
 m.nodding=clamp((m.nodding||0)+(clamp(turned,-900,900)/light*ANKLES.share-hold)*dt,-2.5,2.5);m.nod=(m.nod||0)+m.nodding*dt;
 if(Math.abs(m.nod)>ANKLES.most){m.nod=clamp(m.nod,-ANKLES.most,ANKLES.most);if(m.nodding*m.nod>0)m.nodding=0;}
}
function begin(m,act){m.act=act;m.since=0;m.changed=false;}
function drop(s,m,how){
 if(m.act==='fall'||m.act==='swim'||m.act==='climb')return;
 m.act='fall';m.since=0;m.lost=0;m.how=how;m.rider.on=false;m.rider.away=0;m.rider.side=how==='over'?m.lee:-m.lee;m.notice='thrown';m.first={tilt:m.rig.tilt,rake:m.rig.rake,sheet:m.rig.sheet};
}
// In the water. The rig lies flat, he swims it round to windward, lays his feet
// on the board, and the wind lifts him up.
function waterwork(s,c,m,dt,aws,awa){
 const r=m.rig,a=m.first;m.rider.away+=dt;m.power=0;m.lean=.1;m.strap=0;r.hooked=0;m.near=0;m.line=0;m.shift=0;m.sway=0;m.step=0;r.belly=ease(r.belly,0,dt,.2);r.luff=ease(r.luff,0,dt,.2);r.open=0;
 const down=m.how==='over'?m.lee:-m.lee,t=m.since;
 if(m.act==='fall'){
  const u=smooth(0,1,t/FALL);r.tilt=mix(a.tilt,down*86*D,u*u);r.rake=mix(a.rake,-8*D,u);r.sheet=mix(a.sheet,m.lee*10*D,u);r.wet=smooth(.7,1,u);
  if(t>=FALL){m.act='swim';m.since=0;m.start=aws>=WATERSTART;const was=m.lee,now=-(Math.sign(s.wind?.twa)||-m.lee);if(now!==was){m.lee=now;m.how=m.how==='over'?'back':'over';r.sheet=-r.sheet;}}
  return;
 }
 if(m.act==='swim'){
  const round=m.how==='over'&&m.start?ROUND:.35;
  if(t<round&&m.how==='over'&&m.start){
   // Over the nose with the mast, and the clew flipped on the way.
   const u=t/round,swing=u<.42?smooth(0,.42,u):u>.58?1-smooth(.58,1,u):1,flip=smooth(.40,.60,u),first=u<.5;
   r.tilt=(first?down:-down)*86*D;r.rake=mix(-8*D,-76*D,swing);r.sheet=first?m.lee*mix(10*D,PI/2,flip*2):-m.lee*mix(PI/2,10*D,flip*2-1)*-1;r.wet=1;return;
  }
  if(t>=round+(m.start?READY*.5:.2)){m.act='climb';m.since=0;}
  r.tilt=(m.start?-m.lee:down)*86*D;r.rake=ease(r.rake,m.start?2*D:-8*D,dt,.25);r.sheet=ease(r.sheet,m.lee*10*D,dt,.2);r.wet=1;
  // By now the board has drifted across the wind, whichever way she points.
  return;
 }
 const from=Math.sign(s.wind?.twa)||-m.lee,side=m.start?-m.lee:down;
 if(m.start){
  const u=clamp(t/(READY*.5+LIFT),0,1),up=smooth(.28,.95,u);r.tilt=side*mix(86*D,mix(58*D,16*D,up),smooth(0,.30,u));r.rake=mix(2*D,8*D,u);r.sheet=m.lee*mix(10*D,mix(30*D,40*D,up),smooth(0,.3,u));r.wet=1-smooth(0,.22,u);r.belly=m.lee*smooth(.15,.45,u);
  if(u>=1)aboard(m,from,c);
 }else{
  const u=clamp((t-CLIMB)/HAUL,0,1),up=smooth(0,1,u);r.tilt=side*mix(86*D,-3*D,up);r.rake=mix(-8*D,3*D,up);r.sheet=m.lee*mix(10*D,60*D,up);r.wet=1-smooth(0,.35,u);
  if(u>=1)aboard(m,from,c);
 }
}
function aboard(m,from,c){m.lee=-from;m.strap=0;const u=seat(c,m);m.leg=u.leg;m.back=u.back;m.act='sail';m.since=0;m.rider.on=true;m.notice='aboard';m.lean=Math.abs(m.rig.tilt);m.power=0;m.over=0;m.lost=0;}

function forces(s,c,a,wind,P,env,dt){
 const m=s.motor,r=m.rig,out=root.SailingPowerboat.accumulator(s,P),rho=c.waterDensity,F=c.fin,sailing=m.act==='sail'||m.act==='tack'||m.act==='gybe';
 const vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),way=vx*a.fx+vy*a.fy,f=frame(r),side=m.lee,ch=Math.cos(s.heel||0),sh=Math.sin(s.heel||0);
 // The wind over the sail, in the board's axes. Hands and knees take most of
 // her jerks out of the rig.
 const ce=onRig(c,f,centre(c,r.open),c.sail.boom*(.30+.10*smooth(20*D,60*D,Math.abs(m.pull.angle)))),at=P.bodyOffset(s,ce),spin=P.pointMotion(s,at,a),k=.35;
 const wx=wind.awx+s.vx-mix(s.vx,spin.x,k),wy=wind.awy+s.vy-mix(s.vy,spin.y,k),air0={f:wx*a.fx+wy*a.fy,r:wx*a.rx+wy*a.ry};
 const air=V(air0.f,-sh*air0.r,ch*air0.r),strong=grip(c);
 const pull=press(c,f,air,c.airDensity),share=sailing?m.power:m.act==='climb'&&m.start?.35*smooth(.4,1,m.since/(READY*.5+LIFT)):0,beat=1+1.05*m.pump*Math.max(0,Math.sin(m.beat+.6));
 const fx=pull.x*share*beat,fy=pull.y*share*beat,fz=pull.z*share*beat,wf={f:fx,r:sh*fy+ch*fz,up:ch*fy-sh*fz};
 out.add(ce,wf.f,wf.r,wf.up);
 m.pull={n:Math.hypot(pull.x,pull.y,pull.z),x:fx,y:fy,z:fz,drive:fx,angle:pull.angle,stall:pull.stall,q:pull.q,
  // What tips her over: the pull square to the mast, and the fin that holds against it.
  roll:0};
 m.hold=m.pull.n*share*beat/strong;m.thrust=fx;
 // Fin, or the strut of the foil.
 const hit=P.waterContact(s,F,env),hf=hit.relativeX*a.fx+hit.relativeY*a.fy,hr=hit.relativeX*a.rx+hit.relativeY*a.ry,flow=Math.hypot(hf,hr),deep=c.foil?clamp((hit.depth-F.y-.08)/c.foil.mast,0,1):smooth(-.20,.10,hit.depth);
 const angle=flow>.05?Math.atan2(hr,Math.abs(hf)):0,qf=.5*rho*F.area*flow*flow*deep;
 // Too much sideways at speed and it draws air. Then it lets go for a moment.
 // In the air there is nothing to hold against but his own weight.
 m.bitten=ease(m.bitten??1,deep,dt,.06);m.pull.roll=fz*(ce.y-mix(s.hydro?.cg?.y??1,F.y+.03,c.foil?1:m.bitten))-fy*ce.z;
 const slip=Math.abs(angle);if(slip>13*D&&flow>6&&s.motor.act==='sail')m.spin=Math.min(1,m.spin+dt/.15);else if(slip<6*D)m.spin=Math.max(0,m.spin-dt/.5);
 let cl=F.limit*Math.tanh(F.slope*angle/F.limit)*(1-.55*m.spin);if(slip>PI/3)cl=Math.sign(angle)*1.1;
 // At speed so stiff a fin on so light a board swings her back within one step of
 // the clock, so it takes its new load a little at a time.
 const firm=qf*F.slope/Math.max(1,flow)*dt*(1/c.mass+F.x*F.x/9),bite=mix(-qf*cl,m.bite||0,firm/(1+firm)),back=-qf*(F.drag+F.induced*cl*cl+1.1*Math.sin(angle)**2*smooth(20*D,50*D,slip))*Math.sign(hf||1);
 out.add(F,back,bite,0);m.bite=bite;m.slip=angle;
 if(c.foil)hydrofoil(s,c,a,P,env,out,m,way,wf.up,dt);
 if(sailing){
  // Feet: weight from rail to rail and from toe to heel. Quick, but no more
  // than his weight times half a foot. In the air he has the whole of himself
  // to swing against so light a board.
  const weight=c.mass*G,legs=weight*mix(.14,.36,smooth(3,7,way))*(1+(c.foil?0:1.8)*(1-m.bitten)),want=m.heelAim-(s.heel||0);
  // In a turn at speed the whole of him goes over the inner rail.
  const carve=c.foil?0:Math.abs(m.heelAim)/(17*D)*smooth(5,9,way);
  out.roll+=clamp((850+carve*2600)*want-(170+carve*130)*(s.heelRate||0),-legs,legs);
  const trimmed=(m.foil&&m.lift>.3?0:mix(1.2,5,smooth(2.6,4.6,way))-.6*smooth(6,11,way))*D;
  // Thrown up by the nose, he steps on it with all he has.
  const nosed=weight*(.32+(c.foil?0:.5)*smooth(8*D,20*D,Math.abs((s.pitch||0)-(m.slope||0))));
  out.pitch+=clamp(900*(trimmed-(s.pitch||0)+(m.slope||0))-120*(s.pitchRate||0),-nosed,nosed);
  if(c.foil&&m.borne>.15){
   // On the foil he stands over the wing. He shifts his weight and steers the
   // wing in under himself until sail, wing and strut balance, as far as he can
   // reach. The tail wing damps what is left.
   const cg=s.hydro?.cg||V(-.3,.9,0),even=P.forceMoment(s,cg,out.forward,out.side,out.vertical),far=weight*.55,k=smooth(.15,.6,m.borne),low=s.heave<c.foil.height*.5?1.5*D:0;
   out.pitch+=k*(clamp(1500*(trimmed+low-(s.pitch||0))-(260+22*Math.max(0,way))*(s.pitchRate||0),-weight*.4,weight*.4)-clamp(out.pitch-even.pitch,-far,far));
   out.roll+=k*(clamp(700*want-190*(s.heelRate||0),-weight*.3,weight*.3)-clamp(out.roll-even.roll,-far,far));
  }
  // Turning: rig fore and aft, a push on the sail when she lies still, and the
  // rail when she planes. The bend is no sharper than the fin and rail hold.
  const steer=clamp((s.rudder||0)/c.rudderMax,-1,1),speed=Math.max(0,way),radius=(m.foil&&m.lift>.4?9:5.5)+.082*speed*speed;
  const aim=-steer*(speed/radius+.55*(1-smooth(1,4,speed))),most=(m.act==='tack'?52:38)+Math.hypot(fx,fz)*.42+5.5*speed*speed*Math.min(1,m.wetArea+(m.lift||0)),off=aim-s.omega;m.keep=clamp((m.keep||0)*Math.exp(-dt/(Math.abs(steer)>.05?.4:6))+off*dt,-.35,.35);const given=clamp(c.yaw.feel*off+c.yaw.keep*m.keep,-most,most);
  // The sailor moves the sail's centre until pull and fin balance about their
  // common weight, so on a steady course they do not turn her. What he adds to
  // turn her is the rest.
  out.yaw=P.forceMoment(s,s.hydro?.cg||V(-.3,.9,0),out.forward,out.side,out.vertical).yaw+given;m.tip=given;
 }else{
  // In the water the sea carries him. Little by little, as he is lifted up or
  // climbs, his weight comes on the board, and his feet steady her.
  const u=m.since,on=m.act!=='climb'?0:m.start?smooth(.5,.95,u/(READY*.5+LIFT)):smooth(.35,.9,u/CLIMB),float=(s.hydro?.crewWet||0)*c.crewFloatVolume*rho*G,held=(1-on)*(c.crewMass*G-float);
  if(s.crewCG)out.add(s.crewCG,0,0,held);
  out.vertical-=clamp(420*(s.heaveVelocity||0),-500,900)*(1-on);
  // Sail, legs and arms in the water hold her back, and she swings across the wind.
  const q=Math.hypot(vx,vy),drag=Math.min(.5*rho*.42*(1-on*.7),c.mass*7/Math.max(.1,q*q)),across=wrap(-m.lee*100*D-(s.wind?.twa||0)),reach=mix(130,260,on);
  out.add({x:.0,y:-.05,z:0},-drag*q*way,-drag*1.6*q*(vx*a.rx+vy*a.ry),0);
  out.yaw=P.forceMoment(s,s.hydro?.cg||V(-.1,0,0),out.forward,out.side,out.vertical).yaw+clamp(80*across,-60,60)*smooth(.3,1.2,m.rider.away)-34*s.omega;
  out.roll+=clamp(-mix(320,850,on)*(s.heel||0)-mix(45,170,on)*(s.heelRate||0),-reach,reach);out.pitch+=clamp(-mix(200,700,on)*(s.pitch||0)-mix(30,110,on)*(s.pitchRate||0),-reach,reach);
  // Alone on her foil at speed she would dive nose first. The tail wing keeps
  // her level until the wing has let go of her.
  if(c.foil&&m.borne>.05){const even=P.forceMoment(s,s.hydro?.cg||V(-.1,0,0),out.forward,out.side,out.vertical);out.pitch=even.pitch+clamp(-1100*(s.pitch||0)-320*(s.pitchRate||0),-700,700);out.roll=even.roll+clamp(-900*(s.heel||0)-220*(s.heelRate||0),-500,500);}
 }
 // The wind on the sailor.
 const h=c.windage,q=.5*c.airDensity*Math.hypot(air0.f,air0.r),seen=m.rider.on?1-.35*m.strap:.25;out.add({x:h.point.x,y:h.point.y,z:(s.crewCG?.z||0)},q*h.front*air0.f*seen,q*h.side*air0.r*seen,0);
 m.aloft=m.bottom&&m.wetArea<.02&&m.lift<.3?m.aloft+dt:0;
 m.shaft=0;m.wash=0;m.load+=(clamp(m.hold,0,1.4)-m.load)*(1-Math.exp(-dt/.15));
 return out;
}
// The foil: one wing a metre down. His feet hold her at the height he wants.
function hydrofoil(s,c,a,P,env,out,m,way,sailUp,dt){
 const W=c.foil,hit=P.waterContact(s,W,env),f=hit.relativeX*a.fx+hit.relativeY*a.fy,down=-hit.relativeZ,wet=smooth(.02,.16,hit.depth),q=.5*c.waterDensity*W.area*f*f*wet,high=(s.heave||0)-(hit.height||0)*.6;
 const want=W.height*smooth(3.4,4.8,way)*(m.rider.on?1:0),weight=c.mass*G-sailUp,push=weight+c.mass*(9*(want-high)-5.2*(s.heaveVelocity||0));
 const aim=q>20?clamp(push/q,-.25,W.limit*smooth(2.4,3.6,way)):0;m.wing=ease(m.wing||0,aim,dt,.05);
 const lift=q*(m.wing+W.slope*Math.atan2(down,Math.max(2,Math.abs(f)))*.25),cl=m.wing;
 out.add(W,-q*(W.drag+W.induced*cl*cl)-.5*c.waterDensity*W.strut*f*Math.abs(f),0,lift);
 m.lift=smooth(.12,.38,high)*smooth(3,5,way);m.borne=clamp(lift/(c.mass*G),0,1);
}
/* The bottom. A windsurfer's is so flat and so short that the pressure sits in
   one patch near the front of what is wet, so it is not cut into strips. Each
   half is a flat plate with Savitsky's planing lift (1964): the longer it is
   wet and the more it is trimmed, the more it carries. */
const AT=[-1.10,-.80,-.50,-.20,.10,.40,.66,.92],TIP=1.08;
// The stretches of the bottom that touch the water. In a chop she runs from
// crest to crest, and then it is often the middle that is wet and not the tail.
function patches(hits){
 const all=[];let from=null,deep=0;
 for(let i=0;i<hits.length;i++){
  const d=hits[i].depth,was=i?hits[i-1].depth:0,cross=i&&(d>0)!==(was>0)?mix(AT[i-1],AT[i],was/(was-d)):AT[i];
  if(d>0){if(from==null)from=cross;deep=Math.max(deep,d);}
  else if(from!=null){all.push({from,to:cross,deep});from=null;deep=0;}
 }
 if(from!=null)all.push({from,to:TIP,deep});return all;
}
// From here on the nose curves up. Pressed into a wave it lifts her out again,
// until the water comes in over the deck.
const SCOOP=.40,part=q=>q.from<SCOOP-.05&&q.to>SCOOP+.05?[{...q,to:SCOOP,cut:true},{...q,from:SCOOP}]:[q];
function hull(s,c,a,env,dt,hydro){
 const P=root.SailPhysics,k=c.bottom,rho=c.waterDensity,out=root.SailingPowerboat.accumulator(s,P),L=root.PowerboatLines.LINES[c.id],weight=c.mass*G,m=s.motor??=create();
 const up=P.bodyOffset(s,V(0,1,0)),across=P.bodyOffset(s,V(0,0,1)),along=P.bodyOffset(s,V(1,0,0)),vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),speed=vx*a.fx+vy*a.fy,fn=Math.abs(speed)/Math.sqrt(G*c.referenceWaterline);
 let area=0,friction=0,length=0,stiff=0,lean=0,wetted=0;const cf=.075/(Math.log10(Math.max(1e5,Math.abs(speed)*1.2/1.19e-6))-2)**2+.0004;
 for(const side of [-1,1]){
  // How deep the bottom lies along a line in the middle of this half.
  const hits=AT.map(x=>P.waterContact(s,V(x,mix(L.keel(x),L.chineY(x),.5),side*Math.min(.24,L.chineZ(x)*.5)),env));
  for(const q of patches(hits).flatMap(part)){
   // The water heaps up in front of the plate and wets a little more of it.
   const nose=q.from>=SCOOP,broad=nose?L.chineZ((q.from+q.to)/2)*2/c.beam:1,span=c.beam*.5*.94*broad,wide=c.beam*.92*broad,wet=q.to-q.from,run=Math.min((q.cut?q.to:TIP+.03)-q.from,wet+.14*wide*smooth(1.5,5,Math.abs(speed))*smooth(0,.04,wet)),ratio=run/wide,centre=V(q.from+run*mix(.52,.72,smooth(2,6,Math.abs(speed))),-.045,side*.235),hit=P.waterContact(s,centre,env);
   const f=hit.relativeX*a.fx+hit.relativeY*a.fy,r=hit.relativeX*a.rx+hit.relativeY*a.ry,normal=hit.relativeX*(up.f*a.fx+up.r*a.rx)+hit.relativeY*(up.f*a.fy+up.r*a.ry)+hit.relativeZ*up.up,pace=Math.hypot(f,r);
   // The angle at which the bottom meets the water that is there, wave and all.
   const slope=hit.dx*a.fx+hit.dy*a.fy,scoop=nose?.35*(L.keel(q.to)-L.keel(q.from))/Math.max(.05,q.to-q.from):0,trim=clamp((k.set+scoop)*Math.sign(f||1)-normal/Math.max(1.2,pace)+slope*Math.sign(f||1),-.18,.24),q0=.5*rho*pace*pace,shown=run*span*smooth(-.03,.02,q.deep);
   const per=trim>0?k.plate*Math.pow(trim/D,1.1)*Math.sqrt(ratio):-.10*k.plate*Math.pow(-trim/D,1.1)*Math.sqrt(ratio),lift=.5*q0*wide*wide*per*(shown?1:0);
   stiff+=Math.abs(lift)*1.1/Math.max(.02,Math.abs(trim))/Math.max(1.2,pace);lean+=slope*.5*run;wetted+=run;
   const rub=.5*rho*cf*k.skin*shown*pace;area+=shown;friction+=rub*f;length=Math.max(length,run);
   out.add(centre,(up.f-k.set*along.f)*lift-rub*f*along.f,up.r*lift-rub*r,up.up*lift);
   // The rail that is under water holds against sliding, and costs some way.
   const rail=Math.max(0,q.deep-.02)*run*.5,slide=across.f*f+across.r*r+across.up*hit.relativeZ;
   out.add(V(centre.x,-.03,side*.42),0,-.5*rho*k.rail*rail*slide*Math.abs(slide),0);
  }
 }
 lean=wetted?lean*2/wetted:0;
 // Below planing speed she climbs her own wave.
 const waves=weight*(k.slowWaves*smooth(.12,.34,fn)+k.waves*smooth(.30,.55,fn))*(1-smooth(.80,k.wavesPast,fn)),carried=clamp(hydro.buoyancy/weight,0,1.2);
 out.add(k.centre,-Math.sign(speed)*waves*carried-hydro.buoyancy*Math.max(0,Math.sin(s.pitch))*smooth(.34,.60,fn)*Math.sign(speed),0,0);
 // So wide a board gets air under her above some 27 knots. She chatters, throws
 // her spray forward, and he has to hold her down. The numbers are estimates.
 const wild=Math.max(0,Math.abs(speed)-k.wild);if(area>.01)out.add(k.centre,-Math.sign(speed)*weight*k.wildDrag*wild*wild,0,0);
 const covered=clamp(area/1.7,0,1);
 out.pitch-=k.pitchDamping*rho*.36*Math.abs(speed)*covered*s.pitchRate;out.roll-=k.rollDamping*rho*.040*Math.abs(speed)*covered*s.heelRate;out.yaw-=k.yawHold*Math.abs(speed)*covered*s.omega;
 const now=[out.forward,out.side,out.vertical,out.roll,out.pitch,out.yaw],before=m.bottom||now,light=m.act==='fall'||m.act==='swim'||m.act==='climb'?c.mass:c.hullMass+c.equipmentMass+c.sail.rig,gain=1/(1+1.4*stiff*dt/light);
 m.bottom=now.map((v,i)=>before[i]+(v-before[i])*gain);
 const cap=Math.pow(1+(Math.hypot(m.bottom[0],m.bottom[1],m.bottom[2])/(k.slamLimit*weight))**4,-.25),[forward,side,lift,roll,pitch,yaw]=m.bottom.map(v=>v*cap);
 m.slope=ease(m.slope||0,clamp(lean,-.3,.3),dt,.06);m.slam=Math.max(0,lift/weight-1.25);m.wetArea=area;m.wetLength=length;m.friction=friction;
 return {lift,drag:-forward,surge:forward,side,rise:s.heaveVelocity||0,power:0,moment:{roll,pitch,yaw}};
}

/* The body, in the board's axes: joints and weights. The rig decides where the
   hands are, the arms where the chest is, and the feet stand on the board. */
const ARM=.62;
const STANCE={side:[[.02,.10,.06],[-.36,.10,.11]],strap:[[-.45,.105,.33],[-.83,.105,.32]],free:[[-.26,.10,.17],[-.34,.10,-.17]]};
// Lengths in metres: a straight leg, from the hips up and forward to the hook
// and up to the shoulders, the harness line, and shoulder to
// hand on arms that are almost straight. The lines sit where the sail pulls,
// about a third of the way aft.
const HANG={leg:.925,line:.36,up:.085,ahead:.150,arm:.600,shoulder:.455,aft:.355};
// Where the middle of the hands is on the boom, and which way he leans away
// from the pull: across the board, and more aft the further the sail is out.
// With the sail let go, out over the nose, he keeps hold up by the mast.
const grab=m=>HANG.aft*(1-.72*smooth(95*D,125*D,Math.abs(m.rig.sheet))),hold=(c,m,f)=>{const aft=grab(m)*c.sail.boom;return onRig(c,f,c.sail.grip-.11*aft,aft,-(m.lee||1)*.21*aft);};
function stance(c,m){
 const ws=-(m.lee||1),sheet=Math.abs(m.rig.sheet),open=smooth(50*D,85*D,sheet),step=m.step||0,k=(m.strap||0)*(1-Math.abs(step)),o=unit(V(-Math.sin(Math.min(sheet,PI/2))*(1-.5*k),0,ws*(.05+Math.max(0,Math.cos(sheet)))));
 // Fore foot first. Running, he faces forward and stands across the board.
 const feet=[0,1].map(i=>{const q=STANCE.side[i],p=STANCE.strap[i],n=STANCE.free[i];return V(mix(mix(q[0],n[0],open)+(m.shift||0),p[0],k),mix(q[1],p[1],k),mix(ws*mix(mix(q[2],n[2],open),p[2],k),Math.sign(step)*(i?.24:.10),Math.abs(step)));});
 return {o,feet,length:HANG.leg-(m.bend||0),base:between(feet[0],feet[1],.5),ws,fore:(m.shift||0)*k,sway:m.sway||0,nod:m.nod||0};
}
const tip=(v,a)=>a?V(v.x*Math.cos(a)+v.y*Math.sin(a),v.y*Math.cos(a)-v.x*Math.sin(a),v.z):v;
// Hips and a point on the body for an angle of the legs over the board and of
// the back from upright, both straight away from the sail.
// In the straps the feet stay, and he moves his weight fore and aft with the
// hips. From side to side he shifts it from foot to foot. The foot that is
// furthest away has the straight leg.
function hips(at,leg){
 const side=Math.sqrt(Math.max(.1,at.length**2-at.fore**2-at.sway**2)),d=unit(V(at.fore+at.o.x*side*Math.cos(leg),side*Math.sin(leg),at.sway+at.o.z*side*Math.cos(leg)));
 const across=V(Math.abs(at.o.z)*.105,0,-at.o.x*at.ws*.105),far=at.feet.map((q,i)=>{const e=plus(plus(plus(q,at.base,-1),across,i?1:-1),V(0,.02,0)),k=dot(d,e);return k+Math.sqrt(Math.max(.2,k*k-dot(e,e)+at.length**2));});
 return plus(at.base,tip(d,at.nod),Math.min(...far));
}
const onBody=(at,p,back,up,ahead=0)=>{const s=Math.sin(back),n=Math.cos(back),out=up*s-ahead*n;return plus(p,tip(V(at.o.x*out,up*n+ahead*s,at.o.z*out),at.nod));};
// The lean of the rig that puts the boom a given distance from that point. The
// rig swings about the foot, so this is one triangle.
function leanTo(c,m,q,length){
 const f=frame({...m.rig,tilt:0}),h=hold(c,m,f),F=c.sail.foot,y=h.y-F.y,qy=q.y-F.y,R=Math.hypot(y,h.z),Q=Math.hypot(qy,q.z),ws=-(m.lee||1),x=q.x-h.x;
 return wrap(Math.atan2(q.z,qy)-Math.atan2(h.z,y)-ws*Math.acos(clamp((R*R+Q*Q+x*x-length*length)/(2*R*Q||1),-1,1)));
}
/* His weight comes first and the rig after. The legs say how far out he is.
   Free of the lines he is straight from heel to neck, and the arms hold the
   boom. Hooked in, he sits back with a straight back until the line is taut:
   his weight hangs in the line, the line draws the boom, and the boom the sail. */
function rigFor(c,m){
 const at=stance(c,m),p=hips(at,m.leg),q=smooth(0,1,m.near||0),arm=HANG.arm-.10*(m.pump||0)*(.5+.5*Math.sin(m.beat||0)),free=PI/2-m.leg;
 let back=free,tilt=leanTo(c,m,onBody(at,p,free,HANG.shoulder),arm);
 if(q>0){
  const taut=b=>leanTo(c,m,onBody(at,p,b,HANG.up,HANG.ahead),HANG.line),far=b=>{const h=hold(c,m,frame({...m.rig,tilt:taut(b)})),t=onBody(at,p,b,HANG.shoulder);return Math.hypot(t.x-h.x,t.y-h.y,t.z-h.z);};
  // He leans back until his arms are long, the more the harder she pulls.
  let b=mix(22,50,smooth(.10,.34,m.lean))*D;if(far(b)>HANG.arm){let low=-10*D,high=b;for(let i=0;i<8;i++){b=(low+high)/2;if(far(b)>HANG.arm)high=b;else low=b;}}
  back=mix(free,b,q);tilt=mix(tilt,taut(b),q);
 }
 // Fore and aft the boom hangs in front of him.
 const b=onBody(at,p,back,.30),h=hold(c,m,frame({...m.rig,tilt,rake:0}));
 return {back,tilt,rake:Math.asin(clamp((h.x-b.x-.22)/(c.sail.grip-.11*HANG.aft*c.sail.boom),-.4,.5))};
}
function standing(c,m){
 const at=stance(c,m),f=frame(m.rig),B=c.sail.boom,reach=Math.min(.25,B*.14),pelvis=hips(at,m.leg??80*D),chest=onBody(at,pelvis,m.back??.1,.5);
 const hands=[-reach,reach].map(x=>{const d=Math.max(.08,grab(m)*B+x);return onRig(c,f,c.sail.grip-.11*d,d,-(m.lee||1)*Math.min(.075*B,.21*d));});
 return finish({chest,pelvis,feet:at.feet,hands,face:V(-at.o.x,0,-at.o.z),mast:f.up,chord:f.chord});
}
/* The line is as long as a forearm and does not stretch: with the elbow in the
   loop the hand just reaches the boom. So hook and boom can never be further
   apart. The rig leans in until the line is taut. Where it cannot lean or rake
   any further, it is he who is held back. */
function tie(c,m,dt){
 const r=m.rig,length=HANG.line,step=2.6*dt;
 // How near the boom can come to the hook, whichever way the rig leans.
 const gap=rake=>{const {at,boom}=hook({...m,rig:{...r,rake}},c),F=c.sail.foot;return Math.hypot(at.x-boom.x,Math.hypot(at.y-F.y,at.z)-Math.hypot(boom.y-F.y,boom.z));};
 let best=r.rake,least=gap(best);
 for(let i=1;i<=28&&least>length*.82;i++)for(const way of [1,-1]){const rake=r.rake+way*i*1.5*D,g=rake>26*D||rake<-14*D?9:gap(rake);if(g<least-.002){least=g;best=rake;}}
 r.rake+=clamp(best-r.rake,-step,step);
 // Then his hips move along the board towards it.
 if(gap(r.rake)>length*.82){const {at,boom}=hook(m,c);m.shift=clamp(m.shift+clamp((boom.x-at.x)*.5,-1.6*dt,1.6*dt),-.62,.36);}
 const lean=()=>{const at=stance(c,m);return leanTo(c,m,onBody(at,hips(at,m.leg),m.back,HANG.up,HANG.ahead),length);};
 let tilt=lean();
 if(Math.abs(tilt)>REACH){let low=m.leg,high=95*D;const from=m.leg;for(let i=0;i<9;i++){m.leg=(low+high)/2;if(Math.abs(lean())>REACH)low=m.leg;else high=m.leg;}m.leg=Math.max(from,high);tilt=lean();}
 r.tilt=clamp(tilt,-REACH,REACH);
 if(hook(m,c).distance>length*1.03){r.hooked=0;m.near=0;m.loose=1.2;}
}
// The hook on his belt and the boom where the lines hang, as he stands now.
function hook(m,c){
 const at=stance(c,m),p=onBody(at,hips(at,m.leg),m.back,HANG.up,HANG.ahead),h=hold(c,m,frame(m.rig));
 return {at:p,boom:h,distance:Math.hypot(p.x-h.x,p.y-h.y,p.z-h.z)};
}
// Lifted up under the rig, it is the boom that says where he is.
function seat(c,m){
 const at=stance(c,m),h=hold(c,m,frame(m.rig)),far=leg=>{const t=onBody(at,hips(at,leg),PI/2-leg,HANG.shoulder);return Math.hypot(t.x-h.x,t.y-h.y,t.z-h.z);};
 let leg=96*D;while(leg>20*D&&far(leg-2*D)<HANG.arm)leg-=2*D;
 let low=leg-2*D,high=leg;for(let i=0;i<8;i++){leg=(low+high)/2;if(far(leg)<HANG.arm)high=leg;else low=leg;}
 return {...m,leg,back:PI/2-leg};
}
// Fills in the joints between. The right hand and foot come first, as in the
// figure; which of them is the fore one depends on the way he faces.
function finish({chest,pelvis,feet,hands,face,chord,head,bend=.1}){
 const J=root.SailingBoats.jointBetween,right=V(-face.z,0,face.x),order=right.x>0?[0,1]:[1,0],F=order.map(i=>feet[i]),H=order.map(i=>hands[i]),spine=unit(plus(chest,pelvis,-1));
 const limb=(from,to,most)=>{const d=plus(to,from,-1),l=size(d);return l<=most?to:plus(from,d,most/l);};
 const hips=[1,-1].map(k=>plus(plus(pelvis,right,.105*k),V(0,-1,0),.02)),shoulders=[1,-1].map(k=>plus(plus(chest,right,.19*k),spine,-.045)),grips=H.map((p,i)=>limb(shoulders[i],p,ARM+.005)),soles=F.map((p,i)=>limb(hips[i],p,.935));
 const facing=Math.atan2(-face.z,face.x);
 return {pelvis,chest,head:head||plus(chest,unit(plus(spine,V(0,1,0),.9)),.245),hips,shoulders,hands:grips,feet:soles,
  knees:hips.map((p,i)=>J(p,soles[i],.47,.47,V(face.x,.25,face.z))),elbows:shoulders.map((p,i)=>J(p,grips[i],.32,.31,V(right.x*(i?-.5:.5)-.0,-.9,right.z*(i?-.5:.5)))),
  facing,lookYaw:PI/2+facing*.35,lookDown:.04,knuckles:chord?[chord,chord]:undefined};
}
// In the water: on his back under the rig, upright beside the mast, or climbing.
function floating(c,m){
 const r=m.rig,f=frame(r),side=m.act==='fall'?m.rider.side:m.start?-m.lee:(m.how==='over'?m.lee:-m.lee),lee=V(0,0,-side),t=m.since;
 const swim=k=>{const x=mix(-.15,.10,k),z=side*.78,y=-.02+.03*Math.sin(m.rider.away*3);return finish({chest:V(x,y-.12,z),pelvis:V(x-.10,y-.60,z+side*.08),feet:[V(x-.15,y-1.35,z+side*.25),V(x-.35,y-1.30,z+side*.10)],hands:[V(x+.32,y+.02,side*.42),V(x-.25,y+.02,side*.44)],face:lee,head:V(x+.02,y+.16,z-side*.03)});};
 if(m.act!=='climb')return swim(m.act==='fall'?0:1);
 const B=c.sail.boom,grips=[.17*B,.17*B+Math.min(.50,B*.28)].map(x=>onRig(c,f,c.sail.grip,x,-side*-.10*-1));
 if(m.start){
  const total=READY*.5+LIFT,u=clamp(t/total,0,1),mid=between(grips[0],grips[1],.5),chest=V(mix(-.10,mid.x,.7),mix(-.10,.12,u),side*1.22);
  const under=finish({chest,pelvis:V(-.18,-.20,side*.92),feet:[V(-.10,.10,side*.20),V(-.46,.10,side*.24)],hands:grips,face:lee,chord:f.chord,head:V(chest.x+.02,chest.y+.23,side*1.28)}),up=smooth(.30,.98,u);
  return up>0?blend(blend(swim(1),under,smooth(0,.25,u)),standing(c,seat(c,{...m,strap:0,lee:-side})),up):blend(swim(1),under,smooth(0,.25,u));
 }
 const knees=finish({chest:V(-.05,.62,side*.10),pelvis:V(-.30,.38,side*.12),feet:[V(-.62,.12,side*.02),V(-.66,.12,side*.24)],hands:[V(.12,.16,0),V(.10,.16,side*.26)],face:unit(V(.6,0,-side*.8))});
 const rope=onRig(c,f,.75,.02),h=clamp((t-CLIMB)/HAUL,0,1),back=side*mix(.42,.06,smooth(0,1,h));
 const pull=finish({chest:V(.0,1.18,-back*1.1),pelvis:V(-.05,.86,-back*.8),feet:[V(.40,.10,-side*.04),V(-.10,.10,-side*.04)],hands:[rope,plus(rope,f.up,.18)],face:V(0,0,side)});
 const u=t/CLIMB;return u<1?blend(blend(swim(1),knees,smooth(0,.55,u)),pull,smooth(.6,1,u)):h>.72?blend(pull,standing(c,seat(c,{...m,strap:0})),smooth(.72,1,h)):pull;
}
const POINTS=['pelvis','chest','head'],PAIRS=['hips','knees','feet','shoulders','elbows','hands'];
function blend(a,b,t){
 if(t<=0)return a;if(t>=1)return b;const o={...b,facing:a.facing+wrap(b.facing-a.facing)*t,lookYaw:a.lookYaw+wrap(b.lookYaw-a.lookYaw)*t,lookDown:mix(a.lookDown,b.lookDown,t)};
 for(const k of POINTS)o[k]=between(a[k],b[k],t);for(const k of PAIRS)o[k]=a[k].map((p,i)=>between(p,b[k][i],t));if(!a.knuckles)o.knuckles=t>.6?b.knuckles:undefined;return o;
}
function body(s,c){
 const m=s.motor??create();
 let p;
 if(m.act==='sail')p=standing(c,m);
 else if(m.act==='tack'||m.act==='gybe'){
  // Round the mast on his feet, or across the board behind it.
  const u=clamp(m.since/(m.act==='tack'?TACK:GYBE),0,1),old=m.changed?-m.lee:m.lee,A=standing(c,{...m,lee:old}),B=standing(c,{...m,lee:-old}),k=smooth(.22,.78,u);p=blend(A,B,k);
  const q=Math.sin(k*PI),ahead=m.act==='tack'?.62:-.10;for(const n of POINTS)p[n]=plus(p[n],V(ahead,m.act==='tack'?.02:0,0),q);for(const n of ['hips','knees','feet','shoulders'])p[n]=p[n].map(v=>plus(v,V(ahead,0,0),q));
  const f=frame(m.rig),hold=[.72,1.0].map(h=>onRig(c,f,h+.35,.04));p=finish({...p,feet:p.feet,hands:p.hands.map((v,i)=>between(v,hold[i],smooth(.2,.9,q))),face:V(Math.cos(p.facing),0,-Math.sin(p.facing)),head:null});
 }else if(m.act==='fall')p=blend(standing(c,{...m,rig:{...m.first},lean:.2}),floating(c,m),smooth(.1,1,m.since/FALL));
 else p=floating(c,m);
 const r=m.rig,f=frame(r),mid=(a,b)=>between(a,b,.5),{pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands}=p,person=c.crewMass-c.sail.rig,segments=[{mass:27,p:mid(pelvis,chest)},{mass:8,p:pelvis},{mass:6,p:head}];
 for(let i=0;i<2;i++)segments.push({mass:8,p:mid(hips[i],knees[i])},{mass:4,p:mid(knees[i],feet[i])},{mass:1,p:feet[i]},{mass:2,p:mid(shoulders[i],elbows[i])},{mass:1.5,p:mid(elbows[i],hands[i])},{mass:.5,p:hands[i]});
 for(const v of segments)v.mass*=person/78;
 // In the water the rig floats, and its loose foot gives the board none of it.
 const dry=1-r.wet,foot=V(c.sail.foot.x,.06,0),L=c.sail.luff,B=c.sail.boom;
 for(const [share,high,aft] of [[.33,.42*L,0],[.27,c.sail.grip,.5*B],[.40,.40*L,.34*B]])segments.push({mass:c.sail.rig*share,p:between(foot,onRig(c,f,high,aft),dry)});
 const cg=V(0,0,0);for(const v of segments)for(const q of ['x','y','z'])cg[q]+=v.p[q]*v.mass/c.crewMass;
 return {...p,cg,segments,lean:0,degree:1,side:-m.lee};
}
// Between two moments of the same craft, for the picture. The sail goes the way
// it went, also when it swings round over the nose.
function tween(a,b,t){
 if(!a?.rig||!b?.rig||a.act!==b.act)return b;
 const rig={...b.rig};for(const k in rig)rig[k]=k==='sheet'?wrap(a.rig[k]+wrap(b.rig[k]-a.rig[k])*t):mix(a.rig[k],b.rig[k],t);
 const m={...b,rig};for(const k of ['since','lean','leg','bend','nod','back','shift','sway','step','strap','near','lift','pump','breath'])if(Number.isFinite(a[k])&&(k!=='since'||b[k]>=a[k]))m[k]=mix(a[k],b[k],t);
 return m;
}
root.SailingBoard={create,between:tween,prepare,forces,hull,body,frame,press,section,onRig,centre,grip,leverFor,hook,STANCE,HANG,FALL,TIMES:{TACK,GYBE,FALL,ROUND,READY,LIFT,CLIMB,HAUL}};
});
