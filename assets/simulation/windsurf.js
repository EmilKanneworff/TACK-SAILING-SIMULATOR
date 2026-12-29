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
// How much more he holds hung out with all his weight.
const BRACE=.12;
// Told in time, he holds on to this much of what he can stand, and keeps the
// stance at least so long after a tap on the key.
const SPARE=.90,TAP=1.2;
// The pump: strokes a second, the sheet's swing, the sail's extra pull at the
// top of a stroke, and the push of his legs into the board and down the fin or
// foil at the end of it, in newtons.
const PUMP={rate:1,swing:10*D,sail:1.7,legs:700};
const AFT=-1.30,LEAN=33*D,REACH=36*D,BEST=15*D,SHUT=5*D,OUT=88*D,FREE=.06,G=9.81;
// The lever on Svær for an angle of the boom. Below that he has let the sail go.
const leverFor=boom=>FREE+(1-FREE)*clamp((OUT-Math.abs(boom||0))/(OUT-SHUT),0,1);
// Seconds, taken from film: falling, swimming the rig round to windward, getting
// hold of it, being lifted up by the wind, climbing on the board and pulling the
// rig up by its rope, and going about. On Let he is quicker at all of it but
// the going about, and does the same things.
// Lifted by the wind it takes him LIFT seconds in a breeze that is only just
// enough, and BLOWN seconds from some 15 knots, when the sail tears him up.
const BLOWN=1.8,HARDLY=8,FALL=.9,ROUND=2.3,READY=.6,LIFT=3.4,CLIMB=3.6,HAUL=11.4,TACK=3.4,GYBE=3.6,WATERSTART=4.6,QUICK=.62;

function create(){
 return {throttle:0,order:.6,shaft:0,thrust:0,wash:0,trim:0,trimAuto:false,trimStop:0,trimHeld:0,hand:1,turning:1,ease:1,load:0,wetArea:1.2,bow:0,bowForce:0,ramp:0,rampOrder:0,moored:null,moorOrder:false,
  engines:[{order:0,gear:0,rpm:0,thrust:0,wash:0,wet:1,load:0}],bottom:null,slam:0,air:0,aloft:0,bite:0,
  passengers:0,car:false,waiting:{},exchange:0,delivered:0,trips:0,lights:false,searchlight:false,horn:0,lastPort:null,notice:null,
  // Which side the sail is on, what the sailor is doing, and for how long.
  lee:0,act:'sail',since:0,from:null,rider:{on:true,away:0,side:1},
  sail:8,foil:false,hold:0,lean:.1,leg:1.4,back:.17,shift:0,sway:0,step:0,near:0,loose:0,aft:-.1,strap:0,power:0,breath:1,pump:0,beat:0,over:0,spin:0,lift:0,ride:.48,rise:0,vent:0,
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
 // Q or E held away from the sail: he stands against it, hung low and far out.
 // When a gust has been told, either of them does it, and a tap lasts a moment.
 const asks=m.act==='sail'&&Math.abs(m.bow)>.2&&(m.bow*m.lee<0||hard&&(m.peril?.warn>0||m.saved>0));
 m.saved=m.act!=='sail'?0:asks&&(m.peril?.warn>0)?TAP:Math.max(0,(m.saved||0)-dt);
 m.brace=move(m.brace||0,asks||m.saved>0?1:0,dt/.25);
 // Which way his weight goes: out to windward when he stands against it.
 const toward=m.saved>0?-m.lee*m.brace:m.bow;
 // On Svær he holds the height of the foil himself, with the weight on his feet.
 m.rise=hard&&m.foil&&m.act==='sail'?clamp(ask.trim||0,-1,1):0;m.ride=hard?clamp((m.ride??.48)+m.rise*dt*.42,0,1):.48;
 const cos=Math.cos(s.theta),sin=Math.sin(s.theta),vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),way=vx*cos+vy*sin,twa=w.twa??0,awa=w.awa??0,aws=w.aws||0,from=Math.sign(twa)||1;
 if(!m.lee){m.lee=-from;r.sheet=m.lee*clamp(Math.abs(awa)-BEST,SHUT,OUT);}
 m.since+=dt;
 // Pumping is hard work. The arms last some fifteen seconds and then need rest.
 // He pumps as long as the key is held, and does not tire: about one big stroke
 // a second, quicker as she comes up to speed, as film of racers shows it.
 const pumping=!!ask.horn&&m.act==='sail';m.breath=1;m.pump=move(m.pump,pumping?1:0,dt/.2);m.beat=pumping?m.beat+dt*PUMP.rate*mix(1,1.3,smooth(4,7,Math.abs(s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta))))*2*PI:0;
 if(s.capsized||s.recovering)drop(s,m,'back');
 if(m.act==='sail'){
  // He goes round the mast as she swings up into the wind, not after it.
  if(-from===m.lee&&Math.abs(twa)<15*D&&-from*(s.omega||0)>.3&&m.since>.6)begin(s,m,'tack');
  else if(-from!==m.lee&&Math.abs(twa)>5*D&&Math.abs(twa)<175*D&&aws>.4)begin(s,m,Math.abs(twa)<PI/2?'tack':'gybe');
 }
 const beat=Math.sin(m.beat)*m.pump,rho=c.airDensity,open=.5*rho*aws*aws*S.area;
 // The leaning sail meets less wind than there is over the deck. He goes by what
 // he feels in his hands.
 m.felt=m.pull.q>1?ease(m.felt??m.pull.q,m.pull.q,dt,.10):open;const q=open>1?clamp(m.felt,open*.45,open*1.3):open;
 if(m.act==='sail'||m.act==='tack'||m.act==='gybe'){
  const turn=m.act!=='sail',u=turn?clamp(m.since/m.span,0,1):1;
  // Half way through he has the sail on its new side, and stands on the other
  // foot. From then on he works his way back to his usual place.
  if(turn&&u>.57&&!m.changed){m.lee=-m.lee;m.changed=true;m.leg=78*D;m.back=.1;m.strap=m.step=m.shift=m.sway=0;m.lean=.1;}
  if(turn&&u>=1){m.act='sail';m.since=0;}
  const ws=-m.lee,a=wrap(awa)*ws;
  // How hard he can hold: weight at the end of his reach against the sail's height.
  const strength=grip(c)*(1+BRACE*m.brace),fin=c.fin,holds=(.5*c.waterDensity*fin.area*fin.limit*.80*way*way*(m.bitten??1)+150)/Math.max(.25,Math.cos(Math.min(Math.abs(r.sheet),PI/2))),
   // Once it has let go, it takes hold again only when most of the load is off.
   held=holds*(1-.72*(m.spin||0)),
   // The drive tips her nose down. His weight aft holds against it, and with
   // the nose low he has less to give.
   ahead=clamp(m.pull.x/Math.max(40,m.pull.n*(m.power||1)),.05,1),nosed=c.foil?1:1-smooth(0,-4*D,(s.pitch||0)-(m.slope||0)*.5)*.85*smooth(3,6,way),level=c.mass*G*(-.62-AFT)/((centre(c,r.open)+S.foot.y+.05)*ahead)*nosed,
   most=pull=>Math.max(0,Math.atanh(clamp((q>1?pull/q:9)*.96/1.32,0,.985))*1.32/3.7-.05),cap=most(Math.min(strength,held,way>4&&!hard?level:9e9)),free=a,
   // On Svær he can also haul harder than the fin can stand.
   loose=hard?most(Math.min(strength,holds*1.12)):cap;
  let angle;
  if(hard){
   // The lever is the boom itself. Too far in for the course, and the sail stalls.
   // Let out too far it only streams along the wind; he does not hold it aback.
   // When he luffs hard he takes the sail in with him, all the way over the deck.
   const luffing=smooth(.15,.45,-from*(s.omega||0))*smooth(45*D,30*D,free),set=mix(OUT,SHUT,clamp((m.order-FREE)/(1-FREE),0,1)),boom=Math.min(set,mix(OUT,Math.max(SHUT,free-(c.foil?5:8)*D),luffing));angle=Math.max(free-boom,-2*D);
   // The arms give a little in a gust. Hauled in harder than he can stand for
   // long, the boom is dragged out of his back hand until
   // the pull is one he can hold. It takes a moment, so a sudden gust on a
   // sheet that was just right still throws him.
   const hauled=!turn&&aws>.5&&m.order>leverFor(m.best??0)+.03,want=hauled?Math.max(0,angle-loose):0;
   m.spill=ease(m.spill||0,want,dt,want>(m.spill||0)?2:1.2);
   if(!turn&&aws>.5)angle=Math.max(Math.min(angle,0),angle-Math.max(m.spill,clamp(m.pull.angle*m.lee-loose,0,3*D)));else if(angle>loose)angle=Math.max(loose,angle-3*D);
   // Braced he sheets for the wind there is, in or out: to what he can hold,
   // with a little to spare, whatever the lever says.
   if(!turn&&aws>.5&&m.brace>0)angle=mix(angle,Math.min(BEST,most(Math.min(strength*SPARE,held))),m.brace);
  }else angle=Math.min(BEST*m.order,cap);
  // Eased by the feel of the sail, which leans and moves with him.
  const now=m.pull.angle*m.lee,close=!turn&&!hard&&m.act==='sail'&&aws>.5;
  let sheet=clamp(close?r.sheet*m.lee+clamp(now-angle,-.25,.25):free-angle,SHUT,OUT);
  // Where the sail pulls best without lifting him off his feet, for the dock. It
  // goes by the wind the leaning sail feels, not the one over the deck.
  const felt=aws>.5&&!turn&&Math.abs(now)<PI/2?r.sheet*m.lee+now:free,good=m.lee*clamp(felt-Math.min(BEST,cap),SHUT,OUT);m.best=m.best==null?good:ease(m.best,good,dt,.25);
  // Let out further than the wind takes it, the sail only streams along the wind
  // it feels. It does not come aback on him.
  if(hard&&!turn&&m.act==='sail'&&aws>.5&&Math.abs(now)<PI/3)sheet=Math.min(sheet,Math.max(SHUT,felt));
  m.over=ease(m.over,hard&&m.act==='sail'?Math.max(0,m.hold-1.08):0,dt,.18);
  m.power=m.act==='tack'?1-smooth(0,.12,u)+smooth(.72,.96,u):turn?1-.6*smooth(0,.2,u)-.4*smooth(.36,.46,u)+smooth(.72,.97,u):move(m.power,1,dt/.6);
  // Going about he lets go of what he could not stand against.
  if(turn)m.power*=clamp(LEANT*c.mass*G/Math.max(1,Math.abs(m.pull.roll||0)/Math.max(.05,m.used||0)),0,1);
  // Let go, the sail blows out along the wind, over the nose if need be. He
  // only keeps his front hand on the boom.
  if(m.order<.03)sheet=clamp(free<-PI/2?free+2*PI:free,SHUT,190*D);
  sheet+=beat*PUMP.swing;
  // Going about he holds the sail in over the tail until the bow is through.
  // In a gybe he sails a moment with the clew first, and then it swings out over
  // the nose and round.
  let aim=m.lee*sheet;
  if(m.act==='tack')aim=m.lee*(m.changed?mix(6*D,sheet,smooth(.64,.88,u)):mix(sheet,6*D,smooth(0,.16,u)));
  if(m.act==='gybe'){const wide=clamp(88*D+(PI-Math.abs(twa))*.4,88*D,108*D),v=smooth(.44,.70,u);aim=m.changed?m.lee*mix(PI,sheet,clamp(v*2-1,0,1)):m.lee*mix(wide,PI,Math.min(1,v*2));}
  const rate=m.act==='gybe'&&u>.42?9:3.2,step=clamp(wrap(aim-r.sheet),-rate*dt,rate*dt);r.sheet=wrap(r.sheet+step);
  // Aft into the straps when she planes, and hooked into the harness.
  const fast=(m.foil?m.lift>.4:way>(m.strap>.5?5.2:6.4))&&!turn;if(!turn)m.strap=move(m.strap,fast?1:0,dt/.55);
  // He puts his weight where it answers the pull: out to windward, and aft. A
  // little more when she heels away from him. The rig follows, for it hangs in
  // his hands, and that is how far it leans.
  const weight=c.mass*G,arm=centre(c,r.open)+S.foot.y,heel=(s.heel||0)-(m.heelAim||0);
  const bend=clamp(-way*(s.omega||0)/G*1.25,-.7,.7)-Math.sin(s.heel||0),deep=c.foil?m.borne||0:0,out=clamp(-(m.pull.roll??0)/weight+bend*.8-heel*(.3+(c.foil?0:1.1)*Math.abs(m.heelAim||0)/(17*D)*smooth(5,9,way))-(s.heelRate||0)*.09+toward*(.10+.15*(m.brace||0)+(toward*m.lee>0?.30*Math.min(1,3*(m.peril?.calm||0)):0))-beat*.06*ws,-1,1),nose=(m.foil&&m.lift>.3?2.5*m.rise:mix(1.2,5,smooth(2.6,4.6,way))-.6*smooth(6,11,way))*D,back=mix(-.06,-.56,m.strap)-.14*m.brace-Math.max(-60,m.pull.x)*(arm+.05+deep*.95)/weight-clamp((nose-(s.pitch||0)+(m.slope||0))*9,-.25,.42)
  m.aft=ease(m.aft??back,back,dt,.32);const cg=s.crewCG||V(-.2,1,0),steer=(s.rudder||0)/c.rudderMax,tip=steer*from*(m.strap>.5?.10:.22);
  // He is on the move: rig and body go from step to step, see below.
  if(turn){if(m.act!=='sail')pass(s,c,m,u,dt);}
  else{
  const o=stance(c,m).o,ex=Math.max(AFT,m.aft)-cg.x,ez=out-cg.z,along=ex*o.x+ez*o.z;
  m.leg=clamp((m.leg??80*D)-clamp(along*5.5,-Falls().rising(m,hard),3)*dt,14*D,97*D);m.shift=clamp((m.shift||0)+clamp((ex-along*o.x)*5,-2,2)*dt,mix(-.62,-.46,m.strap),mix(.36,.16,m.strap));
  // When he bears away hard his weight must to the inside, over by the rail the
  // sail is on. He takes his feet out of the straps and steps across.
  const inside=smooth(.10,.40,m.lee*out);m.step=move(m.step||0,m.lee*inside,dt/.28);
  const far=.38+.06*Math.abs(m.step);m.sway=clamp((m.sway||0)+clamp((ez-along*o.z)*5-(m.sway||0)*.6,-1.6,1.6)*dt,-far,far);
  m.lean=ease(m.lean,mix(clamp(m.hold,0,1),1,m.brace)*LEAN,dt,.13);
  const hang=rigFor(c,m);
  // Going into a tack he unhooks and draws the rig aft, over the tail.
  const luff=smooth(.15,.45,-from*(s.omega||0))*smooth(48*D,28*D,Math.abs(twa));m.luffing=ease(m.luffing||0,luff,dt,.18);if(m.luffing>.3)m.loose=Math.max(m.loose||0,.5);
  const most=mix(26,33,m.luffing)*D;r.rake=clamp(r.rake+clamp((clamp(hang.rake+tip*.7+m.luffing*18*D,-14*D,most)-r.rake)*9,-2.6,2.6)*dt,-14*D,Math.max(most,r.rake));m.back=ease(m.back??hang.back,hang.back,dt,.06);r.tilt=clamp(r.tilt+clamp((clamp(hang.tilt,-REACH,REACH)-r.tilt)*14,-4.5,4.5)*dt,-REACH,REACH);if(r.hooked>0)tie(c,m,dt);
  }
  // Hooked in, his weight takes nearly all of the pull through the line, and the
  // arms only steer. Pumping he is out of the hook, and the arms take it all.
  // He can only hook in where the line reaches. Out of reach he lets it go, and
  // so he does before a sharp turn at speed, to lean freely.
  if(Math.abs(m.heelAim||0)>10*D)m.loose=Math.max(m.loose||0,.5);
  const wants=!turn&&(m.lean>(r.hooked?.24:.30)||r.hooked>0&&(m.peril?.calm>0||hard&&m.peril?.fading))&&m.pump<.1&&!(m.loose>0);m.near=move(m.near||0,wants?1:0,dt/.4);m.loose=Math.max(0,(m.loose||0)-dt);
  if(!wants)r.hooked=0;else if(!r.hooked&&m.near>=1){if(hook(m,c).distance<HANG.line*1.12)r.hooked=1;else if((m.tries=(m.tries||0)+dt)>.3)m.loose=1.5;}
  if(m.near<1)m.tries=0;
  m.line=ease(m.line||0,r.hooked*mix(.55,.90,smooth(.25,.75,m.hold)),dt,.15);
  const filled=clamp(m.pull.angle/(6*D),-1,1)*smooth(1,3,aws);
  r.belly=ease(r.belly,(turn?1-smooth(.1,.4,u)+smooth(.6,.95,u):1)*Math.abs(filled)*(Math.sign(m.pull.angle)||m.lee),dt,.10);
  r.luff=ease(r.luff,Math.max(turn?Math.sin(u*PI):0,1-smooth(-.5*D,(m.order<.03?14:2.5)*D,Math.abs(m.pull.angle)))*smooth(1,6,aws),dt,.12);
  r.open=ease(r.open,smooth(.35,1.05,m.pull.n/strength),dt,.25);r.wet=ease(r.wet,0,dt,.2);
  // What throws him in, and the signs before it. The pull there is to be had
  // in this wind tells a lull from a sheet he let go himself.
  const might=open*1.32*Math.tanh(3.7*clamp(Math.abs(a)-SHUT,0,BEST)/1.32);
  if(m.act==='sail'){const why=Falls().watch(s,c,m,dt,hard,way,might);if(why)drop(s,m,why);}
  else{m.teeter=ease(m.teeter||0,0,dt,.1);if(m.peril)Object.assign(m.peril,{why:null,level:0,usual:might,calm:0,gust:0});if(Math.abs(s.heel||0)>1||(s.pitch||0)>.70)drop(s,m,(s.pitch||0)<=.70&&s.heel*m.lee>0?'over':'back');}
  m.rider.on=m.act!=='fall';
 }
 if(m.act==='fall'||m.act==='swim'||m.act==='climb')waterwork(s,c,m,dt,aws,hard);else legs(s,c,m,dt,way);
 if(m.asideX||m.asideY||s.crewJoints?.wants)giveWay(s,m,dt);
 m.heelAim=m.act==='sail'?clamp((s.rudder||0)/c.rudderMax,-1,1)*17*D*smooth(4,8,way)+(m.saved>0?0:m.bow)*5*D:0;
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
 const beat=.5-.5*Math.cos(m.beat||0),seat=m.act==='tack'?.05:m.act==='gybe'?.11:m.pump>.1?mix(.05,.05+.21*beat,m.pump):m.rig.hooked?mix(m.foil?.09:.15,m.foil?.01:.015,smooth(.55,1,m.hold)):m.foil&&m.lift>.4?.05:.015+.035*smooth(2,5,way);
 // Braced he drops into his knees, and gets down fast.
 const low0=m.act==='sail'?m.brace||0:0;m.seat=ease(m.seat??seat,mix(seat,.26,low0),dt,mix(.28,.14,low0));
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
function begin(s,m,act){m.act=act;m.since=0;m.changed=false;m.poise=0;m.first={tilt:m.rig.tilt,rake:m.rig.rake,sheet:m.rig.sheet};deal(s,m);m.span=(act==='tack'?TACK:GYBE)*(m.foil?.88:1)*(1+.06*own(m,0));}
// No two are quite alike: a number drawn from where and when it was begun.
function deal(s,m){const q=Math.sin((s.time||0)*12.9898+(s.x||0)*.7823+(s.y||0)*.4367)*43758.5453;m.dealt=q-Math.floor(q);}
const own=(m,i)=>{const q=Math.sin((m.dealt||.5)*127.1+i*311.7)*43758.5453;return 2*(q-Math.floor(q))-1;};
function drop(s,m,why){
 if(m.act==='fall'||m.act==='swim'||m.act==='climb')return;
 const c=root.SailingBoats?.get?.(s.boatId),how=Falls().KINDS[why].how;m.first={tilt:m.rig.tilt,rake:m.rig.rake,sheet:m.rig.sheet};m.stood={};for(const k of STOOD)m.stood[k]=m[k]||0;if(c)Falls().launch(s,c,m,why);
 deal(s,m);m.act='fall';m.since=0;m.span=Falls().KINDS[why].span;m.teeter=0;m.fallen=0;m.dug=0;if(m.peril)Object.assign(m.peril,{why:null,level:0,gust:0,nose:0,calm:0,spin:0,vent:0});m.how=how;m.rider.on=false;m.rider.away=0;m.rider.side=how==='over'?m.lee:-m.lee;m.fore=how==='over';m.notice='thrown';
}
const Falls=()=>root.WindsurfFalls;
// How he stood when it went wrong.
const STOOD=['leg','back','strap','shift','sway','step','near','lean','bend','nod','pump','beat','teeter'],stood=m=>({...m,...m.stood,rig:{...m.rig,...m.first}});
// In the water. The rig lies flat, he swims it round to windward, lays his feet
// on the board, and the wind lifts him up.
function waterwork(s,c,m,dt,aws,hard){
 inWater(s,c,m,dt,aws,hard);
 // It floats on the sea. The board may roll under it, for its foot is loose.
 const r=m.rig,lies=smooth(.3,1,r.wet)*(m.act==='climb'?smooth(.25,0,m.since/m.span):1),ahead=Math.sin(r.rake);
 r.tilt-=clamp((s.heel||0)*lies*Math.abs(Math.sin(r.tilt))*Math.cos(r.rake),-50*D,50*D);if(ahead<-.3)r.rake+=clamp((s.pitch||0)*lies*ahead,-25*D,25*D);
}
function inWater(s,c,m,dt,aws,hard){
 const r=m.rig,a=m.first;m.rider.away+=dt;m.power=0;m.lean=.1;m.strap=0;r.hooked=0;m.near=0;m.line=0;m.shift=0;m.sway=0;m.step=0;r.belly=ease(r.belly,0,dt,.2);r.luff=ease(r.luff,0,dt,.2);r.open=0;
 const down=m.how==='over'?m.lee:-m.lee;let t=m.since;Falls().step(s,m,dt);
 if(m.act==='fall'){
  const span=m.span||FALL,u=smooth(0,1,t/span),own=Falls().rig(m);
  if(own)Object.assign(r,own);else{r.tilt=mix(a.tilt,down*(m.fore?86:79)*D,u*u);r.rake=mix(a.rake,-8*D,u);r.sheet=mix(a.sheet,m.lee*10*D,u);r.wet=smooth(.7,1,u);}
  if(t>=span){
   // First he swims back to the board, if he came off far from it.
   if(m.fly){const p=Falls().place(s,m);m.fly.home=clamp((Math.hypot(p.x-(m.fore?.36:-.30),p.z-.84*m.rider.side)-.25)/1.9,0,1.1);}
   m.laid={tilt:r.tilt,rake:r.rake};m.lying=r.tilt;m.act='swim';m.since=0;m.start=aws>=WATERSTART;m.pace=hard?1:QUICK;const was=m.lee,now=-(Math.sign(s.wind?.twa)||-m.lee);if(now!==was){m.lee=now;m.how=m.how==='over'?'back':'over';r.sheet=-r.sheet;}
   // To be lifted by the wind he needs the rig to windward, and to haul it up by
   // hand he needs it to leeward. He himself is to windward either way.
   m.turned=(m.how==='over')===m.start;const blow=smooth(WATERSTART,HARDLY,aws);m.round=(m.turned||m.how==='over'?ROUND*(m.start?mix(1,.65,blow):1):.35)*mix(1,m.pace,.7);if(m.fly&&m.round>1)m.round=Math.max(1.1,m.round-.7*m.fly.home);m.span=m.round+READY*m.pace+(m.fly?.home||0);
  }
  return;
 }
 if(m.act==='swim'){
  // The mast drifts round to lie across the board while he swims.
  const first=smooth(.7,0,t);t=Math.max(0,t-(m.fly?.home||0));const settle=()=>{if(first>0&&m.laid&&Math.sign(m.laid.tilt)===Math.sign(r.tilt)){r.tilt=mix(r.tilt,m.laid.tilt,first);r.rake=mix(r.rake,m.laid.rake,first);}};
  if(t<m.round&&m.turned){
   // Round the nose with the mast, held a little up from the water, and then the
   // clew thrown over, so that it points aft again.
   const u=t/m.round,over=1-2*smooth(.28,.60,u),lie=mix(mix(m.fore?86:79,78,smooth(0,.2,u)),m.start?78:86,smooth(.8,1,u))*D,home=m.lee*10*D;
   r.tilt=down*lie*over;r.rake=mix(-8*D,-80*D,smooth(0,.36,u)-smooth(.52,.82,u));r.wet=1;
   r.sheet=mix(home+down*lie*(1-over),home,smooth(.62,1,u));m.lying=r.tilt;settle();return;
  }
  if(m.since>=m.span){m.fly=null;m.act='climb';m.since=0;m.span=(m.start?mix(LIFT,BLOWN,smooth(WATERSTART,HARDLY,aws))*mix(1,m.pace,.55):(CLIMB+HAUL)*m.pace)*(1+.06*own(m,0));}
  r.tilt=m.lying=ease(m.lying??r.tilt,(m.start?-m.lee*78:m.lee*87)*D,dt,.25);r.rake=ease(r.rake,m.start?2*D:-8*D,dt,.25);r.sheet=ease(r.sheet,m.lee*10*D,dt,.2);r.wet=1;
  settle();
  // By now the board has drifted across the wind, whichever way she points.
  return;
 }
 const from=Math.sign(s.wind?.twa)||-m.lee,side=m.start?-m.lee:m.lee,u=clamp(t/m.span,0,1),h=m.start?u:Math.max(0,(u-UP)/(1-UP)),q=glide(m.start?LIFTED:HAULED,h);
 // The wet cloth is heavy. It comes up a little with each pull, and sinks back a
 // little between them.
 const pull=m.start?0:1.3*Math.sin(h*46+own(m,1)*3)*smooth(.02,.10,h)*smooth(.78,.60,h);
 r.tilt=side*(q[0]+pull)*D;r.rake=q[1]*D;r.sheet=m.lee*q[2]*D;r.wet=m.start?1-smooth(.04,.26,u):smooth(38,70,q[0]);
 if(m.start)r.belly=m.lee*smooth(.30,.62,u);
 if(u>=1)aboard(m,from,c);
}
function aboard(m,from,c){m.lee=-from;m.strap=0;const u=seat(c,m);m.leg=u.leg;m.back=u.back;m.act='sail';m.since=0;m.rider.on=true;m.notice='aboard';m.lean=Math.abs(m.rig.tilt);m.power=0;m.over=0;m.spill=0;m.fly=null;}

function forces(s,c,a,wind,P,env,dt){
 const m=s.motor,r=m.rig,out=root.SailingPowerboat.accumulator(s,P),rho=c.waterDensity,F=c.fin,sailing=m.act==='sail'||m.act==='tack'||m.act==='gybe';
 const vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),way=vx*a.fx+vy*a.fy,f=frame(r),side=m.lee,ch=Math.cos(s.heel||0),sh=Math.sin(s.heel||0);
 // The wind over the sail, in the board's axes. Hands and knees take most of
 // her jerks out of the rig.
 const ce=onRig(c,f,centre(c,r.open),c.sail.boom*(.30+.10*smooth(20*D,60*D,Math.abs(m.pull.angle)))),at=P.bodyOffset(s,ce),spin=P.pointMotion(s,at,a),k=.35;
 const wx=wind.awx+s.vx-mix(s.vx,spin.x,k),wy=wind.awy+s.vy-mix(s.vy,spin.y,k),air0={f:wx*a.fx+wy*a.fy,r:wx*a.rx+wy*a.ry};
 const air=V(air0.f,-sh*air0.r,ch*air0.r),strong=grip(c)*(1+BRACE*(m.brace||0));
 const pull=press(c,f,air,c.airDensity),share=sailing?m.power:m.act==='climb'&&m.start?.35*smooth(.45,1,m.since/m.span):0,beat=1+PUMP.sail*m.pump*Math.max(0,Math.sin(m.beat+.6));
 const fx=pull.x*share*beat,fy=pull.y*share*beat,fz=pull.z*share*beat,wf={f:fx,r:sh*fy+ch*fz,up:ch*fy-sh*fz};
 out.add(ce,wf.f,wf.r,wf.up);
 m.pull={n:Math.hypot(pull.x,pull.y,pull.z),x:fx,y:fy,z:fz,drive:fx,angle:pull.angle,stall:pull.stall,q:pull.q,
  // What tips her over: the pull square to the mast, and the fin that holds against it.
  roll:0};
 // His own strokes he is braced for: only the wind's pull can tear him off.
 m.used=share;m.hold=m.pull.n*share/strong;m.thrust=fx;
 // Fin, or the strut of the foil.
 const hit=P.waterContact(s,F,env);m.sea=hit.height||0;const hf=hit.relativeX*a.fx+hit.relativeY*a.fy,hr=hit.relativeX*a.rx+hit.relativeY*a.ry,flow=Math.hypot(hf,hr),deep=c.foil?clamp((hit.depth-F.y-.08)/c.foil.mast,0,1):smooth(-.20,.10,hit.depth);
 const angle=flow>.05?Math.atan2(hr,Math.abs(hf)):0,qf=.5*rho*F.area*flow*flow*deep;
 // Too much sideways at speed and it draws air. Then it lets go for a moment.
 // In the air there is nothing to hold against but his own weight.
 m.bitten=ease(m.bitten??1,deep,dt,.06);m.pull.roll=fz*(ce.y-mix(s.hydro?.cg?.y??1,F.y+.03,c.foil?1:m.bitten))-fy*ce.z;
 // The faster, the sooner: a fin near the surface sucks air down along itself.
 const slip=Math.abs(angle);if(slip>(c.foil?13:mix(13,8.5,smooth(6.5,10,flow)))*D&&flow>6&&s.motor.act==='sail')m.spin=Math.min(1,m.spin+dt/.15);else if(slip<6*D)m.spin=Math.max(0,m.spin-dt/.5);
 let cl=F.limit*Math.tanh(F.slope*angle/F.limit)*(1-.55*m.spin);if(slip>PI/3)cl=Math.sign(angle)*1.1;
 // At speed so stiff a fin on so light a board swings her back within one step of
 // the clock, so it takes its new load a little at a time.
 const firm=qf*F.slope/Math.max(1,flow)*dt*(1/c.mass+F.x*F.x/9),bite=mix(-qf*cl,m.bite||0,firm/(1+firm)),back=-qf*(F.drag+F.induced*cl*cl+1.1*Math.sin(angle)**2*smooth(20*D,50*D,slip))*Math.sign(hf||1);
 out.add(F,back,bite,0);m.bite=bite;m.slip=angle;
 // At the end of each stroke his legs press the board forward and down; the fin
 // or the foil in the water turns that into way. Out of the water it does nothing.
 const stroke=m.pump*Math.max(0,Math.sin(m.beat+.3))**2,legs=PUMP.legs*stroke*deep*(c.foil?1.15:1)*(1-smooth(4.5,7.5,Math.abs(hf)));
 m.stroke=stroke;if(legs>0)out.add(F,legs,0,-.35*legs);
 if(c.foil)hydrofoil(s,c,a,P,env,out,m,way,wf.up,dt);
 if(sailing){
  // Feet: weight from rail to rail and from toe to heel. Quick, but no more
  // than his weight times half a foot. In the air he has the whole of himself
  // to swing against so light a board.
  // Going about, his feet are free to stand where they do most, and on Let he
  // is a master of it.
  const weight=c.mass*G,master=s.crewDifficulty!=='hard',busy=m.act!=='sail'?master?2:1.35:master?1+smooth(.2,.8,Math.abs(s.rudder||0)/c.rudderMax):1,legs=weight*mix(.14,.36,smooth(3,7,way))*busy*(1+(c.foil?0:1.8)*(1-m.bitten)),want=m.heelAim-(s.heel||0);
  // In a turn at speed the whole of him goes over the inner rail.
  const carve=c.foil?0:Math.abs(m.heelAim)/(17*D)*smooth(5,9,way);
  out.roll+=clamp((850+carve*2600)*busy*want-(170+carve*130)*busy*(s.heelRate||0),-legs,legs);
  const trimmed=(m.foil&&m.lift>.3?2.5*m.rise:mix(1.2,5,smooth(2.6,4.6,way))-.6*smooth(6,11,way))*D;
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
  // Once begun he takes the bow through the wind, and off on the other side.
  const past=m.act==='tack'?wrap(s.wind?.twa||0)*(m.changed?m.lee:-m.lee):0,through=m.act==='tack'&&past>-46*D&&Math.abs(steer)<.5?(m.changed?-m.lee:m.lee)*.55*smooth(-46*D,-34*D,past):0;
  // With his feet on the move he takes no sharper bend than he can lean against.
  const turned=-steer*(speed/radius+.55*(1-smooth(1,4,speed))),bend=2.6/Math.max(2,speed),aim=through||(m.act==='gybe'?clamp(turned,-bend,bend):turned),most=(m.act==='tack'?52:38)+Math.hypot(fx,fz)*.42+5.5*speed*speed*Math.min(1,m.wetArea+(m.lift||0)),off=aim-s.omega;m.keep=clamp((m.keep||0)*Math.exp(-dt/(Math.abs(steer)>.05?.4:6))+off*dt,-.35,.35);const given=clamp(c.yaw.feel*off+c.yaw.keep*m.keep,-most,most);
  // The sailor moves the sail's centre until pull and fin balance about their
  // common weight, so on a steady course they do not turn her. What he adds to
  // turn her is the rest.
  out.yaw=P.forceMoment(s,s.hydro?.cg||V(-.3,.9,0),out.forward,out.side,out.vertical).yaw+given;m.tip=given;
 }else{
  // In the water the sea carries him. Little by little, as he is lifted up or
  // climbs, his weight comes on the board, and his feet steady her.
  const u=m.since/(m.span||1),on=m.act!=='climb'?0:m.start?smooth(.55,.95,u):smooth(.35*UP,.9*UP,u),float=(s.hydro?.crewWet||0)*c.crewFloatVolume*rho*G,held=(1-on)*(c.crewMass*G-float);
  if(s.crewCG)out.add(s.crewCG,0,0,held);
  out.vertical-=clamp(420*(s.heaveVelocity||0),-500,900)*(1-on);
  // It is the sea he pushes against when he swims, not the board.
  const g=s.crewCG,was=m.swum,now=g&&m.act==='swim'?{x:g.x,z:g.z,vx:was?(g.x-was.x)/dt:0,vz:was?(g.z-was.z)/dt:0}:null;
  if(now&&was)out.add({x:g.x,y:s.hydro?.cg?.y||0,z:g.z},clamp(c.crewMass*(now.vx-was.vx)/dt,-900,900),clamp(c.crewMass*(now.vz-was.vz)/dt,-900,900),0);
  m.swum=now;
  // Sail, legs and arms in the water hold her back, and she swings across the wind.
  const q=Math.hypot(vx,vy),dug=m.act==='fall'&&(m.why==='nose'||m.why==='vent')?smooth(1.1,.5,m.since):0,drag=Math.min(.5*rho*(.42+1.1*dug)*(1-on*.7),c.mass*(7+9*dug)/Math.max(.1,q*q)),across=wrap(-m.lee*100*D-(s.wind?.twa||0)),reach=mix(130,260,on);
  out.add({x:.0,y:-.05,z:0},-drag*q*way,-drag*1.6*q*(vx*a.rx+vy*a.ry),0);
  out.yaw=P.forceMoment(s,s.hydro?.cg||V(-.1,0,0),out.forward,out.side,out.vertical).yaw+clamp(80*across,-60,60)*smooth(.3,1.2,m.rider.away)-34*s.omega;
  out.roll+=clamp(-mix(320,850,on)*(s.heel||0)-mix(80,170,on)*(s.heelRate||0),-reach,reach);out.pitch+=clamp(-mix(200,700,on)*(s.pitch||0)-mix(30,110,on)*(s.pitchRate||0),-reach,reach);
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
 const W=c.foil,hit=P.waterContact(s,W,env),f=hit.relativeX*a.fx+hit.relativeY*a.fy,down=-hit.relativeZ,wet=smooth(.02,.16,hit.depth),q=.5*c.waterDensity*W.area*f*f*wet*(1-(m.torn||0))*(1-.93*(m.vent||0)),high=(s.heave||0)-(hit.height||0)*.6;
 // Struck against something it lets go of the water, and takes hold again.
 if(m.torn)m.torn=m.torn<.02?0:m.torn*Math.exp(-dt/.6);
 // Too near the surface the wing sucks air down along its low-pressure side and
 // lets go. It takes hold again when it is well under.
 const Hard=s.crewDifficulty==='hard'&&m.act==='sail';m.airy=Hard&&way>4&&hit.depth<.13?(m.airy||0)+dt:0;m.fallen=Math.max(0,(m.fallen||0)-dt);
 if(m.airy>.10&&m.vent<.5){m.vent=1;m.fallen=1.2;}else if(m.act==='fall')m.vent=Math.max(m.vent||0,smooth(.10,.40,m.since));else if(hit.depth>.42&&m.fallen<.75||!Hard)m.vent=(m.vent||0)*Math.exp(-dt/.5);if(m.vent<.02)m.vent=0;
 m.high=high;if(m.peril)m.peril.vent=Hard&&way>4?Math.max(m.vent,smooth(.36,.13,hit.depth)):0;
 const want=(Hard?mix(.12,.90,m.ride):W.height)*smooth(3.4,4.8,way)*(m.rider.on?1:0),weight=c.mass*G-sailUp,push=weight+c.mass*(9*(want-high)-5.2*(s.heaveVelocity||0));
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
  let b=mix(mix(22,50,smooth(.10,.34,m.lean)),62,m.brace||0)*D;if(far(b)>HANG.arm){let low=-10*D,high=b;for(let i=0;i<8;i++){b=(low+high)/2;if(far(b)>HANG.arm)high=b;else low=b;}}
  back=mix(free,b,q);tilt=mix(tilt,taut(b),q);
 }
 // Fore and aft the boom hangs in front of him.
 const b=onBody(at,p,back,.30),h=hold(c,m,frame({...m.rig,tilt,rake:0}));
 return {back,tilt,rake:Math.asin(clamp((h.x-b.x-.22)/(c.sail.grip-.11*HANG.aft*c.sail.boom),-.4,.5))};
}
// Out of balance: drawn up towards the sail by a gust, or down on his heels by a
// lull. See windsurf-falls.js.
const unsteady=(at,m,p,reach,sink)=>{const t=m.teeter||0;return t?plus(plus(p,at.o,-reach*Math.max(-.5,t)),V(0,1,0),t>0?.05*t:sink*t):p;};
function standing(c,m,near=0){
 const at=stance(c,m),f=frame(m.rig),B=c.sail.boom,reach=Math.min(.25,B*.14),pelvis=unsteady(at,m,hips(at,m.leg??80*D),.10,.17),chest=duck(pelvis,unsteady(at,m,onBody(at,hips(at,m.leg??80*D),m.back??.1,.5),.17,.13),p=>clear(c,f,p,.17*near,-(m.lee||1)));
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
function finish({chest,pelvis,feet,hands,face,chord,head,facing,own,kneel=0}){
 if(facing!=null)face=V(Math.cos(facing),0,-Math.sin(facing));
 const J=root.SailingBoats.jointBetween,right=V(-face.z,0,face.x),order=own||right.x>0?[0,1]:[1,0],F=order.map(i=>feet[i]),H=order.map(i=>hands[i]),spine=unit(plus(chest,pelvis,-1));
 const limb=(from,to,most)=>{const d=plus(to,from,-1),l=size(d);return l<=most?to:plus(from,d,most/l);};
 const hips=[1,-1].map(k=>plus(plus(pelvis,right,.105*k),V(0,-1,0),.02)),shoulders=[1,-1].map(k=>plus(plus(chest,right,.19*k),spine,-.045)),grips=H.map((p,i)=>limb(shoulders[i],p,ARM+.005)),soles=F.map((p,i)=>limb(hips[i],p,.935));
 facing??=Math.atan2(-face.z,face.x);
 return {pelvis,chest,head:head||HEAD(pelvis,chest),hips,shoulders,hands:grips,feet:soles,
  knees:hips.map((p,i)=>J(p,soles[i],.47,.47,V(face.x,mix(.25,-1.2,kneel),face.z))),elbows:shoulders.map((p,i)=>J(p,grips[i],.32,.31,V(right.x*(i?-.5:.5)-.0,-.9,right.z*(i?-.5:.5)))),
  facing,lookYaw:PI/2+wrap(facing)*.35,lookDown:.04,knuckles:chord?[chord,chord]:undefined};
}
/* ---- Going about, and getting up again, step by step ------------------------
   Each is a table read off film: at what share of the whole he is where. `u` is
   that share. Numbers across the board count from the middle towards the side he
   stood on when he began (going about), or towards his own side (in the water).
   Hips, chest, rig and the way he faces glide from key to key. A foot stands
   still on the board until it is lifted, and is then set down in its new place,
   and a hand holds what it holds until it lets go and takes the next. */
const UP=CLIMB/(CLIMB+HAUL),NEW='new',OLD='old';
const MOVES={
 // The fore foot goes in front of the mast, and he pulls the rig aft until she
 // points into the wind. The aft foot takes the place of the fore one, that one
 // goes back on the other side, and so do the hands. Then he throws the rig
 // forward and sits down under it.
 tack:{
  //     u    hips x,y,z       chest x,y,z      faces
  body:[[.14,-.10,.93,.24,-.13,1.41,.27,-106],[.30,.06,.94,.24,.07,1.42,.24,-130],[.39,.23,.95,.18,.19,1.43,.18,-155],[.48,.38,.94,.00,.33,1.41,.00,-184],[.57,.33,.93,-.22,.29,1.41,-.25,-209],[.67,.13,.91,-.35,.12,1.39,-.39,-234],[.78,-.12,.85,-.40,-.06,1.31,-.50,-253],[.89,-.24,.83,-.40,-.18,1.28,-.52,-265]],
  // Degrees the rig is tipped aft, and over to the side he came from.
  rig:[[.12,24,2],[.28,26,2],[.41,23,2],[.50,19,2],[.60,13,1],[.70,4,-2],[.80,-3,-7],[.90,-3,-12]],
  // From, to, where along and across the board, and which way the toes point.
  feet:[[[.05,.15,.34,.05,-150],[.50,.60,-.42,-.11,-250]],[[.33,.46,.35,-.05,-205],[.66,.75,.07,-.09,-250]]],
  home:[[.84,.92],[.77,.84]],
  // From, to, and what it takes: the mast at a height, or the boom so far aft.
  hands:[[[.09,.16,'mast',1.28],[.50,.58,NEW,.42]],[[.04,.14,OLD,.20],[.31,.39,'mast',1.10],[.54,.62,NEW,.14]]],ready:[[.88,.95],[.86,.94]]},
 // Clew first with bent knees. The fore foot comes back beside the aft one, that
 // one steps forward, one hand takes the mast, the sail swings round over the
 // nose, and he sits down under it on the new side.
 gybe:{
  body:[[.12,-.66,.83,.03,-.56,1.31,.00,-55],[.30,-.64,.81,-.02,-.51,1.29,-.07,-28],[.44,-.58,.82,-.07,-.46,1.30,-.12,-4],[.57,-.50,.81,-.14,-.38,1.29,-.18,24],[.70,-.44,.77,-.28,-.33,1.24,-.33,56],[.84,-.44,.74,-.42,-.35,1.18,-.54,80]],
  rig:[[.12,8,2],[.30,12,0],[.44,10,-2],[.57,6,-7],[.70,2,-13],[.86,-3,-19]],
  feet:[[[.16,.26,-.86,-.02,-5],[.42,.50,-.82,-.17,55]],[[.29,.39,-.26,-.12,20],[.54,.62,-.14,-.15,65]]],
  home:[[.87,.94],[.79,.86]],
  hands:[[[.02,.10,OLD,.24],[.47,.54,'mast',1.08],[.62,.70,NEW,.70]],[[.03,.13,OLD,.74],[.38,.46,'mast',1.27],[.58,.66,NEW,.26]]],ready:[[.90,.97],[.88,.95]]}
};
// The rig while the wind lifts him: degrees from upright, tipped aft, sheet.
const LIFTED=[[0,78,2,10],[.14,77,2,14],[.26,74,2,18],[.42,68,3,24],[.58,58,4,30],[.72,40,5,36],[.84,22,6,40],[.93,14,7,40],[1,12,7,40]];
// And hauled up by the rope: slow while the cloth is full of water, then quick.
const HAULED=[[0,88,-8,8],[.15,87,-8,8],[.29,82,-7,10],[.39,75,-6,12],[.48,69,-4,14],[.56,59,-3,16],[.64,49,-1,18],[.72,33,0,20],[.80,17,1,22],[.88,6,2,28],[.94,2,2,40],[1,-3,3,60]];
// A smooth way through the keys, without stopping at any of them.
function glide(keys,u){
 const n=keys.length;if(u<=keys[0][0])return keys[0].slice(1);if(u>=keys[n-1][0])return keys[n-1].slice(1);
 let i=0;while(u>keys[i+1][0])i++;const [a,b]=[keys[i],keys[i+1]],w=b[0]-a[0],x=(u-a[0])/w,p=keys[i-1],q=keys[i+2],out=[];
 for(let k=1;k<a.length;k++){
  const slope=(b[k]-a[k])/w,m0=p?(b[k]-p[k])/(b[0]-p[0]):0,m1=q?(q[k]-a[k])/(q[0]-a[0]):0,x2=x*x,x3=x2*x;
  // Never past the next key: that would send a hip through the board.
  const lim=v=>slope===0?0:Math.sign(slope)*clamp(v*Math.sign(slope),0,3*Math.abs(slope));
  out.push((2*x3-3*x2+1)*a[k]+(x3-2*x2+x)*w*lim(m0)+(3*x2-2*x3)*b[k]+(x3-x2)*w*lim(m1));
 }
 return out;
}
// The hand of the clock is not quite even, and no two times alike.
const pace=(m,u)=>clamp(u+.022*own(m,2)*Math.sin(2*PI*u)+.010*own(m,3)*Math.sin(4*PI*u),0,1);
// The rig while he goes about: from where it hung, by the table, to where it
// hangs from his hands on the other side.
const LEANT=.42;
function pass(s,c,m,u,dt){
 const r=m.rig,side=m.changed?m.lee:-m.lee,a=m.first,v=pace(m,u),end=rigFor(c,{...m,lee:side,near:0,lean:.1,rig:{...r,sheet:Math.sign(m.lee)*Math.min(Math.abs(r.sheet),60*D)}});
 const last=[1,clamp(end.rake/D,-14,26),clamp((m.changed?end.tilt:-end.tilt)/D*side,-30,30)],q=glide([[0,a.rake/D,a.tilt/D*side],...MOVES[m.act].rig,last],v);
 r.rake=q[0]*D;r.tilt=q[1]*D*side;m.back=ease(m.back??.1,end.back,.017,.3);
 // He keeps her level with his hips: they go to where his weight meets the pull,
 // and into the bend. Round the mast there is no room for much.
 const far=m.act==='tack'?mix(.12,.38,smooth(.60,.72,v)):.42,way=(s.vx-(s.waterX||0))*Math.cos(s.theta)+(s.vy-(s.waterY||0))*Math.sin(s.theta),bend=clamp(-way*(s.omega||0)/G*1.1,-.5,.5),want=clamp(-(m.pull.roll||0)/(c.mass*G)+bend-(s.heel||0)*.9-(s.heelRate||0)*.20,-LEANT-.1,LEANT+.1);
 // Round the mast he has only the room there is between it and the rail.
 const past=m.changed?-m.lee:m.lee,near=m.act==='tack'?mix(.12,.38,smooth(.72,.86,v)):far;
 m.poise=clamp((m.poise||0)+clamp((want-(s.crewCG?.z||0))*7,-1.7,1.7)*dt,past>0?-near:-far,past>0?far:near);
}
// His head keeps clear of the cloth too: he bends his back out of the way.
const HEAD=(pelvis,chest)=>plus(chest,unit(plus(unit(plus(chest,pelvis,-1)),V(0,1,0),.9)),.245);
function duck(pelvis,chest,free){
 for(let n=0;n<3;n++){const head=HEAD(pelvis,chest),d=plus(free(head),head,-1),l=size(d);if(l<.001)break;chest=plus(pelvis,unit(plus(plus(chest,d,.8*Math.min(1,.10/l)),pelvis,-1)),.5);}
 return chest;
}
// Where a hand holds. On the boom it lies on his own side of the sail.
const mastAt=(c,f,high)=>onRig(c,f,high,-.03),boomAt=(c,f,d,lee)=>onRig(c,f,c.sail.grip-.11*d,d,-lee*Math.min(.075*c.sail.boom,.21*d));
// Mast and sail stand where they stand. A point of his body that would be nearer
// than `room` is moved out: round the mast ahead of it, and off the cloth abaft.
function clear(c,f,p,room,side){
 const r=V(p.x-c.sail.foot.x,p.y-c.sail.foot.y,p.z),a=dot(r,f.chord),n=dot(r,f.normal),h=dot(r,f.up);if(h<0||h>c.sail.luff||a>c.sail.boom)return p;
 if(a>0)return n*side<room?plus(p,f.normal,side*room-n):p;
 const d=Math.hypot(a,n)||1;return d<room?plus(plus(p,f.chord,a*(room/d-1)),f.normal,n*(room/d-1)):p;
}
// A limb that is moved: from its old place to the new in a low arc.
const swing=(a,b,k,arc)=>plus(between(a,b,k),arc,Math.sin(PI*k));
function going(s,c,m){
 const u=clamp(m.since/(m.span||1),0,1),v=pace(m,u),M=MOVES[m.act],old=m.changed?-m.lee:m.lee,W=-old,f=frame(m.rig),A=standing(c,{...m,lee:old,rig:{...m.rig,...m.first}},1),held=standing(c,{...m,lee:old}).hands,B=standing(c,{...m,lee:-old,near:0},smooth(.85,1,v)),fly=m.foil?(m.lift||0):0;
 const flat=(q,face)=>[q.pelvis.x,q.pelvis.y,q.pelvis.z*W,q.chest.x,q.chest.y,q.chest.z*W,face],turned=m.act==='tack'?-270:90,face=(q,near)=>{const a=-q.facing*W/D;return a+360*Math.round((near-a)/360);};
 // Small differences from one time to the next. On the foil he stands taller.
 const keys=M.body.map(k=>k.map((x,i)=>i<1||i>6?x:x+.022*own(m,10+i)+(i%3===2?.07*fly*(1.0-x/(i===2?.95:1.45))+.02*fly:0)));
 const q=glide([[0,...flat(A,face(A,-90))],...keys,[1,...flat(B,face(B,turned))]],v),facing=-W*q[6]*D;
 const order=W>0?[0,1]:[1,0],of=x=>[x[order[0]],x[order[1]]];
 const feet=[0,1].map(i=>{
  // The old fore foot ends as the aft one.
  let at=of(A.feet)[i],toe=A.facing,last=0;const end=of(B.feet)[i],steps=[...M.feet[i].map(k=>[k[0],k[1],V(k[2]+.02*own(m,20+i),.10,k[3]*W),-W*k[4]*D]),[...M.home[i],end,B.facing]];
  for(const [from,to,p,turn] of steps){if(v<=from)break;const k=smooth(from,to,v);at=swing(at,p,k,V(0,.10,0));toe+=wrap(turn-toe)*k;last=k;}
  return {at,toe,down:Math.abs(2*last-1)};
 });
 const along=[f.chord,f.chord],hands=[0,1].map(i=>{
  let at=of(held)[i];const end=of(B.hands)[i];
  for(const [from,to,what,where] of [...M.hands[i],[...M.ready[i],'live']]){if(v<=from)break;const k=smooth(from,to,v),p=what==='mast'?mastAt(c,f,where):what===NEW?boomAt(c,f,where,-old):what===OLD?boomAt(c,f,Math.min(where,c.sail.boom*.8),old):end;at=swing(at,p,k,V(0,-.05,W*(v<.5?.05:-.05)));if(k>.5)along[i]=what==='mast'?f.up:f.chord;}
  return at;
 });
 const leave=smooth(1,.90,v),under=smooth(0,.05,v)*leave,even=(m.poise||0)*under;
 return figure(s,m,{pelvis:V(q[0],q[1]-(m.give||0)*.8,q[2]*W+even),chest:V(q[3],q[4]-(m.give||0)*.6,q[5]*W+even*1.2),facing,right:W>0,clear:(p,room,head)=>clear(c,f,p,room*(head?leave:under),v>(m.act==='tack'?.49:.57)?-W:W),feet:feet.map(x=>x.at),toes:feet.map(x=>x.toe),down:feet.map(x=>x.down),hands,along,
  // His eyes stay ahead as long as his neck allows it.
  look:m.act==='tack'?-W*clamp((q[6]+180)*.66,-60,60)*D:-facing*.66,lookDown:.10,keep:m.act==='gybe'?.35:.7});
}
/* A body from hips, chest, hands and feet, each pair with the fore one first.
   `right`: whether that is his right. He leans the way the ground is, not the way
   the board is, and moves in until hands and feet can reach. */
function figure(s,m,q){
 let {pelvis,chest}=q;const face=V(Math.cos(q.facing),0,-Math.sin(q.facing)),right=V(-face.z,0,face.x),mine=p=>q.right?p:[p[1],p[0]],feet=mine(q.feet),hands=mine(q.hands),down=mine(q.down||[1,1]),tied=1-(q.free||0);
 if(q.keep){const lean=p=>{const h=p.y-.1;return V(p.x+h*Math.sin(s.pitch||0)*q.keep,p.y,p.z-h*Math.sin(s.heel||0)*q.keep);};pelvis=lean(pelvis);chest=lean(chest);}
 for(let n=0;n<4;n++){
  const spine=unit(plus(chest,pelvis,-1));
  for(let i=0;i<2;i++){
   const k=i?-1:1,arm=plus(hands[i],plus(plus(chest,right,.19*k),spine,-.045),-1),far=size(arm)-.60;
   if(far>0&&tied>0){chest=plus(chest,arm,.62*tied*far/size(arm));pelvis=plus(pelvis,arm,.28*tied*far/size(arm));}
   const leg=plus(feet[i],plus(pelvis,right,.105*k),-1),off=size(leg)-.92;
   if(off>0&&down[i]>0){pelvis=plus(pelvis,leg,down[i]*off/size(leg));chest=plus(chest,leg,.7*down[i]*off/size(leg));}
  }
  // The back is as long as it is.
  if(q.clear){pelvis=q.clear(pelvis,.17);chest=q.clear(chest,.21);}
  chest=plus(pelvis,unit(plus(chest,pelvis,-1)),.5);if(q.clear)chest=duck(pelvis,chest,p=>q.clear(p,.17,true));
 }
 const p=finish({chest,pelvis,feet,hands,facing:q.facing,own:true,kneel:q.kneel,head:q.head});
 p.lookYaw=PI/2+q.facing+(q.look||0);p.lookDown=q.lookDown??.04;p.footYaw=mine(q.toes||[q.facing,q.facing]);if(q.along)p.knuckles=mine(q.along);if(q.haul)p.haul=q.haul;return p;
}
/* In the water he lies on his back under the rig, with the board at his feet.
   The numbers count from the board out to where he is. */
const SWIM=[-.20,-.50,1.02,-.12,-.17,1.10,-90];
const RISE={
 // Low down and far out until the rig is nearly upright. Then it is the pull in
 // his long arms that brings him over his feet.
 body:[[0,...SWIM],[.14,-.26,-.38,.86,-.18,-.08,1.18,-90],[.26,-.34,-.33,.82,-.26,-.02,1.17,-90],[.42,-.42,-.24,.75,-.32,.12,1.09,-90],[.58,-.44,-.08,.66,-.34,.33,.96,-90],[.72,-.42,.14,.58,-.32,.56,.85,-90],[.84,-.36,.40,.50,-.28,.84,.70,-90],[.93,-.29,.70,.40,-.22,1.17,.55,-88]],
 // The heel of the aft foot first, and then the fore foot beside the mast.
 feet:[[[.52,.62,-.08,.16,-95]],[[.34,.45,-.64,.20,-80]]]};
// Out of the water, on his knees, on his feet, and then with his back and legs.
const CRAWL={
 body:[[0,...SWIM],[.16,-.36,-.42,.70,-.10,.05,.62,-80],[.32,-.42,-.06,.42,-.06,.34,.22,-60],[.48,-.44,.30,.22,-.02,.50,.02,-40],[.64,-.38,.48,.06,.02,.74,-.02,-42],[.82,-.14,.62,.12,.10,.92,-.08,-72],[1,.12,.70,.30,.14,1.02,-.07,-90]],
 // His legs are nearly straight before the sail is half way: it is his back and
 // his weight that pull.
 haul:[[.12,.12,.74,.35,.13,1.10,.01,-90],[.26,.12,.86,.35,.13,1.26,.05,-90],[.42,.12,.94,.31,.13,1.42,.17,-90],[.62,.12,.95,.26,.13,1.43,.36,-90],[.76,.08,.95,.18,.10,1.44,.27,-90],[.86,-.02,.94,.15,.00,1.43,.20,-92]],
 // Astride the foot of the mast, and at last behind it.
 feet:[[[.66,.76,.41,.03,-90],[.86,.90,'home']],[[.78,.90,-.13,.03,-90],[.91,.95,'home']]]};
// He swims the crawl along `way`, with the middle of him at `mid`.
function crawl(s,m,mid,way,busy){
 const side=V(-way.z,0,way.x),beat=m.rider.away*6.2,pelvis=plus(plus(mid,way,-.22),V(0,-.36,0)),chest=plus(plus(mid,way,.22),V(0,-.13,0));
 const arm=i=>{const a=beat+i*PI,w=i?-1:1;return plus(plus(plus(chest,side,.22*w),way,.24+.30*Math.cos(a)),V(0,1,0),.02-.17*Math.sin(a));},leg=i=>plus(plus(plus(pelvis,way,-.74),side,i?-.11:.11),V(0,1,0),-.06+.13*Math.sin(m.rider.away*9+i*PI));
 const hands=[arm(0),arm(1)];busy?.(hands);
 return figure(s,m,{pelvis,chest,facing:Math.atan2(-way.z,way.x),right:true,look:0,lookDown:-.45,feet:[leg(0),leg(1)],down:[0,0],free:1,hands});
}
/* The fall itself, and the way back to the board. `still` is how he would lie
   beside her. The picture is drawn from where he really is; the board feels
   his weight as before. */
function flying(s,c,m,still){
 const F=m.fly,W=Falls(),d=plus(W.place(s,m),still.pelvis,-1),fell=m.act==='fall',left=fell?1:1-smooth(0,1,m.since/Math.max(.35,F.home)),e=V(d.x*left,d.y*left,d.z*left),far=Math.hypot(e.x,e.z);
 let p=left>0?moved(still,e):still;
 if(!fell&&far>.05){const way=unit(V(-e.x,0,-e.z));p=blend(p,crawl(s,m,plus(plus(still.pelvis,e),V(0,.45,0)),way),smooth(.25,.8,far)*smooth(0,.30,m.since));}
 const afloat=F.wet?smooth(.12,.75,F.t-F.wet):0;if(afloat>=1)return p;
 // Until he is afloat he turns over in the air the way the fall sends him.
 const f=frame(m.rig),fore=boomAt(c,f,Math.min(.34,c.sail.boom*.2),m.lee),aft=boomAt(c,f,Math.min(.92,c.sail.boom*.5),m.lee);
 return blend(blend(standing(c,stood(m),1),W.pose(s,c,m,m.lee<0?[fore,aft]:[aft,fore]),smooth(0,.14,F.t)),p,afloat);
}
// By a quay or a pile he lies in the water next to it, not inside it. The pose
// tells where he ought to be, and he is taken there at the pace of a swimmer.
function besideWall(s,m,p){
 const C=m.act==='climb'?{wade:()=>null}:root.SailingContact;if(!C)return p;const a=root.SailPhysics.axes(s.theta),x=(p.pelvis.x+p.chest.x)/2,z=(p.pelvis.z+p.chest.z)/2,at={x:s.x+x*a.fx+z*a.rx,y:s.y+x*a.fy+z*a.ry},to=C.wade(at.x,at.y,.45),u=m.asideX||0,v=m.asideY||0;
 return {...u||v?moved(p,V(u*a.fx+v*a.fy,0,u*a.rx+v*a.ry)):p,wants:to?{x:to.x-at.x,y:to.y-at.y}:null};
}
function giveWay(s,m,dt){
 const to=m.act!=='climb'&&s.crewJoints?.wants,x=(to?.x||0)-(m.asideX||0),y=(to?.y||0)-(m.asideY||0),far=Math.hypot(x,y);if(!far)return;
 const k=Math.min(1,2.2*dt/far);m.asideX=(m.asideX||0)+x*k;m.asideY=(m.asideY||0)+y*k;
}
function moved(p,d){const o={...p};for(const k of POINTS)o[k]=plus(p[k],d);for(const k of PAIRS)o[k]=p[k].map(q=>plus(q,d));return o;}
function floating(s,c,m){
 const r=m.rig,f=frame(r),W=m.act==='fall'?m.rider.side:-m.lee,B=c.sail.boom;let t=m.since;
 const at=(q,o={},w=W)=>figure(s,m,{clear:m.act==='climb'&&!o.bare?(p,room)=>clear(c,f,p,room*o.off,W):null,pelvis:V(q[0],q[1],q[2]*w),chest:V(q[3],q[4],q[5]*w),facing:-w*q[6]*D,right:w>0,look:0,...o});
 // The swell carries him, and his legs tread the water.
 const wave=V(0,.035*Math.sin(m.rider.away*2.3+own(m,4)),0),kick=i=>V(.10*Math.sin(m.rider.away*4.2+i*PI),.07*Math.cos(m.rider.away*4.2+i*PI),0),treads=w=>[plus(V(-.02,-.62,.56*w),kick(0)),plus(V(-.42,-.60,.62*w),kick(1))],loose=treads(W);
 if(m.act!=='climb'){
  const stroke=m.rider.away*4.2,paddle=(i,w)=>V((i?-.34:.34)+.16*Math.cos(stroke+i*PI),-.10+.10*Math.sin(stroke+i*PI),w*(.62+.12*Math.sin(stroke+i*PI)));
  // Beside the board, and little by little with a hand on what he needs next.
  const x=m.fore?.36:-.30,low=m.fore?0:-.08,beside=(w,near,from=x)=>{
   const q=[from,-.62,.84,from+.12,-.14+low,.90].map((v,i)=>mix(v,SWIM[i],near)+(i%3===1?wave.y:0)),reach=m.start?near:0,ahead=(from+.30)*(1-near);
   return at([...q,-90],{feet:treads(w).map(p=>plus(p,V(1,0,0),ahead)),down:[0,0],free:1,hands:[0,1].map(i=>between(plus(paddle(i,w),V(1,0,0),ahead),i?boomAt(c,f,.62,m.lee):mastAt(c,f,1.70),reach)),lookDown:-.25},w);
  };
  if(m.act==='fall')return beside(W,0);
  t=Math.max(0,t-(m.fly?.home||0));
  if(t>=m.round)return beside(W,smooth(0,1,(t-m.round)/Math.max(.1,m.span-m.round-(m.fly?.home||0))),m.rider.side===W?x:-.30);
  const from=m.rider.side,u=t/m.round;if(from===W)return beside(W,0);
  // Round the nose to the other side, swimming, with the mast in one hand if it
  // is to come along.
  const k=PI*mix(u,smooth(0,1,u),.6),way=unit(V(-.21+1.42*Math.cos(k),0,-from*.86*Math.sin(k))),mid=V(mix(x,-.30,k/PI)+1.42*Math.sin(k),wave.y,from*.86*Math.cos(k));
  const holds=m.turned?smooth(.12,.24,u)*(1-smooth(.70,.84,u)):0,grip=mastAt(c,f,1.70),near=from>0?1:0;
  const swims=crawl(s,m,mid,way,hands=>{hands[near]=between(hands[near],grip,holds);});
  return blend(blend(beside(from,0),swims,smooth(0,.18,u)),beside(W,0,-.30),smooth(.82,1,u));
 }
 const u=pace(m,clamp(t/(m.span||1),0,1));
 if(m.start){
  const end=standing(c,seat(c,{...m,strap:0,lee:-W})),order=W>0?[0,1]:[1,0],of=x=>[x[order[0]],x[order[1]]],keys=RISE.body.map(k=>k.map((x,i)=>i<1||i>6||!k[0]?x:x+.022*own(m,10+i)));
  const wet=1-smooth(.45,.65,u),q=glide([...keys,[1,end.pelvis.x,end.pelvis.y,end.pelvis.z*W,end.chest.x,end.chest.y,end.chest.z*W,-end.facing*W/D]],u);q[1]+=wave.y*wet;q[4]+=wave.y*wet;
  const feet=[0,1].map(i=>{let a=loose[i],d=0;for(const [from,to,x,z] of RISE.feet[i])if(u>from){d=smooth(from,to,u);a=swing(a,V(x,.11,z*W),d,V(0,.14,W*.06));}const e=smooth(.90,.99,u);return {at:swing(a,of(end.feet)[i],e,V(0,.05,0)),down:Math.max(0,2*d-1)};});
  const high=mastAt(c,f,1.82),fore=boomAt(c,f,.30,-W),aft=boomAt(c,f,.30+Math.min(.52,B*.27),-W),e=smooth(.86,.98,u),k=smooth(.17,.27,u);
  const lifted=bare=>at(q,{bare,off:smooth(.45,.7,u),free:1-smooth(0,.12,u),along:[k>.5?f.chord:f.up,f.chord],feet:feet.map(x=>x.at),down:feet.map(x=>x.down),hands:[between(swing(high,fore,k,V(0,.05,0)),of(end.hands)[0],e),between(aft,of(end.hands)[1],e)],lookDown:-.22*(1-smooth(.6,.9,u))});
  // The cloth takes its room from him little by little, not the moment it lifts.
  const k2=smooth(0,.25,u);return k2<1?blend(lifted(true),lifted(false),k2):lifted(false);
 }
 // Up on the board, and then the rope.
 const h=Math.max(0,(u-UP)/(1-UP)),k=clamp(u/UP,0,1),end=standing(c,seat(c,{...m,strap:0})),flip=end.pelvis.z*W<0,order=(flip?W<0:W>0)?[0,1]:[1,0],of=x=>[x[order[0]],x[order[1]]];
 const last=[1,end.pelvis.x,end.pelvis.y,end.pelvis.z*W,end.chest.x,end.chest.y,end.chest.z*W,-end.facing*W/D],spring=CRAWL.body.at(-1).slice(1);
 let q=k<1?glide(CRAWL.body,k):glide([[0,...spring],...CRAWL.haul,last],h);
 // He gives a pull with his whole back, and sinks a little between them.
 const tug=h>0?Math.sin(h*46+own(m,1)*3)*smooth(.02,.10,h)*smooth(.72,.55,h):0;q=[q[0],q[1]+.022*tug,q[2]+.030*tug,q[3],q[4]+.030*tug,q[5]+.055*tug,q[6]];
 if(k<.4){q[1]+=wave.y*(1-k*2.5);q[4]+=wave.y*(1-k*2.5);}
 // Trailing behind him, then under him on the deck, then one after the other.
 const behind=[V(-.86,mix(-.55,.05,smooth(.1,.4,k)),W*mix(.62,.16,smooth(.1,.5,k))),V(-.92,mix(-.60,.02,smooth(.1,.45,k)),W*mix(.66,.02,smooth(.1,.5,k)))],knees=[V(-.72,.14,W*.14),V(-.78,.14,-W*.06)];
 const feet=[0,1].map(i=>{let a=between(between(loose[i],behind[i],smooth(.05,.35,k)),knees[i],smooth(.42,.60,k)),d=smooth(.42,.60,k),toe=-W*q[6]*D;for(const [from,to,x,z] of CRAWL.feet[i]){const go=x==='home'?h:k;if(go>from){d=smooth(from,to,go);a=swing(a,x==='home'?of(end.feet)[i]:V(x,.10,z*W),d,V(0,.12,0));}}return {at:a,down:Math.max(0,2*d-1),toe};});
 // The rope runs from the front of the boom to his hands, one after the other.
 const ring=onRig(c,f,1.34,-.05),held=V(.14,mix(.56,1.06,smooth(.06,.42,h)),W*mix(-.30,-.12,smooth(.12,.6,h))),line=plus(ring,held,-1),long=size(line)||1,s0=smooth(.27,.34,h)*smooth(.76,.66,h),climb=clamp((h-.27)/.46,0,1)*3.5;
 const onRope=i=>{const x=(climb+i*.5)%1,pull=x<.62?1-x/.62:(x-.62)/.38,far=mix(i?.02:.16,mix(.02,.36,pull),s0),off=x>=.62?Math.sin(PI*(x-.62)/.38)*.07*s0:0;return plus(plus(held,line,Math.min(far,long*.9)/long),V(0,off,W*off*.6));};
 const deck=[V(.10,.13,-W*.02),V(-.22,.13,W*.04)],grab=[smooth(.74,.88,k),smooth(.84,.97,k)],up=[smooth(.76,.82,h),smooth(.80,.86,h)],boom=[smooth(.90,.95,h),smooth(.93,.985,h)];
 const hands=[0,1].map(i=>{const swim=V((i?-.40:.20),-.05,W*.55);let a=between(swim,deck[i],smooth(.06+i*.05,.20+i*.05,k));a=swing(a,onRope(i),grab[i],V(0,.04,0));a=swing(a,mastAt(c,f,i?1.02:1.24),up[i],V(0,.04,W*.06));return swing(a,of(end.hands)[i],boom[i],V(0,.03,0));});
 return at(q,{off:smooth(.5,.7,h),along:[0,1].map(i=>boom[i]>.5?f.chord:up[i]>.5?f.up:grab[i]>.5?unit(line):null),feet:feet.map(x=>x.at),down:feet.map(x=>x.down),toes:feet.map(x=>x.toe),hands,free:smooth(.85,.6,k),kneel:smooth(.30,.45,k)*(1-smooth(.62,.78,k)),lookDown:mix(.10,.34,smooth(.3,.7,k))*(1-smooth(.5,.8,h))+.05,keep:.5*smooth(.5,.8,k),haul:grab[0]>.9&&up[0]<.5?held:null});
}
const POINTS=['pelvis','chest','head'],PAIRS=['hips','knees','feet','shoulders','elbows','hands'];
function blend(a,b,t){
 if(t<=0)return a;if(t>=1)return b;const o={...b,facing:a.facing+wrap(b.facing-a.facing)*t,lookYaw:a.lookYaw+wrap(b.lookYaw-a.lookYaw)*t,lookDown:mix(a.lookDown,b.lookDown,t)};
 for(const k of POINTS)o[k]=between(a[k],b[k],t);for(const k of PAIRS)o[k]=a[k].map((p,i)=>between(p,b[k][i],t));if(!a.knuckles)o.knuckles=t>.6?b.knuckles:undefined;return o;
}
function body(s,c){
 const m=s.motor??create();
 let p;
 if(m.act==='sail')p=standing(c,m,1);
 else if(m.act==='tack'||m.act==='gybe'){
  p=going(s,c,m);
 }else if(m.act==='fall')p=blend(standing(c,stood(m),1),floating(s,c,m),smooth(.1,1,m.since/FALL));
 else p=floating(s,c,m);
 let seen=m.fly&&(m.act==='fall'||m.act==='swim')?flying(s,c,m,m.act==='fall'?floating(s,c,m):p):p;
 if(m.act==='fall'||m.act==='swim'||m.act==='climb'&&(m.asideX||m.asideY))seen=besideWall(s,m,seen);
 const r=m.rig,f=frame(r),mid=(a,b)=>between(a,b,.5),{pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands}=p,person=c.crewMass-c.sail.rig,segments=[{mass:27,p:mid(pelvis,chest)},{mass:8,p:pelvis},{mass:6,p:head}];
 for(let i=0;i<2;i++)segments.push({mass:8,p:mid(hips[i],knees[i])},{mass:4,p:mid(knees[i],feet[i])},{mass:1,p:feet[i]},{mass:2,p:mid(shoulders[i],elbows[i])},{mass:1.5,p:mid(elbows[i],hands[i])},{mass:.5,p:hands[i]});
 for(const v of segments)v.mass*=person/78;
 // In the water the rig floats, and its loose foot gives the board none of it.
 const dry=1-r.wet,foot=V(c.sail.foot.x,.06,0),L=c.sail.luff,B=c.sail.boom;
 for(const [share,high,aft] of [[.33,.42*L,0],[.27,c.sail.grip,.5*B],[.40,.40*L,.34*B]])segments.push({mass:c.sail.rig*share,p:between(foot,onRig(c,f,high,aft),dry)});
 const cg=V(0,0,0);for(const v of segments)for(const q of ['x','y','z'])cg[q]+=v.p[q]*v.mass/c.crewMass;
 return {...seen,cg,segments,lean:0,degree:1,side:-m.lee};
}
// Between two moments of the same craft, for the picture. The sail goes the way
// it went, also when it swings round over the nose.
function tween(a,b,t){
 if(!a?.rig||!b?.rig||a.act!==b.act)return b;
 const rig={...b.rig};for(const k in rig)rig[k]=k==='sheet'?wrap(a.rig[k]+wrap(b.rig[k]-a.rig[k])*t):mix(a.rig[k],b.rig[k],t);
 const m={...b,rig,fly:Falls().between(a.fly,b.fly,t)};for(const k of ['teeter','since','lean','leg','bend','nod','back','shift','sway','step','poise','strap','near','lift','pump','breath','asideX','asideY'])if(Number.isFinite(a[k])&&(k!=='since'||b[k]>=a[k]))m[k]=mix(a[k],b[k],t);
 return m;
}
root.SailingBoard={create,finish,between:tween,drop,prepare,forces,hull,body,frame,press,section,onRig,centre,grip,leverFor,hook,STANCE,HANG,FALL,TIMES:{TACK,GYBE,FALL,ROUND,READY,LIFT,CLIMB,HAUL,QUICK},MOVES};
});
