/* The boats' gear: board, rudder, anchor, lines, fenders, engine and pilot.
 * SI units. Orders arrive in controls.gear; what the boat really does is kept
 * in state.gear, which is plain data and exists only once gear has been used.
 * Every load is a force at a point on the boat and goes through the ordinary
 * force model. The agreed names are in docs/udstyr-aftale.md, and the physics
 * and sources in docs/udstyr.md.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const PI=Math.PI,DEG=PI/180,KNOT=.514444,G=9.81;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),move=(a,b,d)=>a+clamp(b-a,-d,d),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),finite=Number.isFinite;
const config=s=>root.SailingBoats.get(typeof s==='string'?s:s.boatId);

const GEAR=root.SailingBoatCards.table('gear');
const VANG=.55;
// Anchor mass, chain and rope lengths, chain mass per metre and the pull of the
// windlass or the crew. The stretch of the rope is its stiffness EA in newtons.
// windlass: what hauls it in, a 'big' or a 'small' electric one, or 'hands'.
// The AC boats carry none in a race: theirs is what a cruising boat of their
// length and windage would carry, handled from the chase boat.
const ANCHOR=root.SailingBoatCards.table('anchor');
// How fast the line runs, in m/s. It runs out as fast as the anchor falls, so
// that there is time to say stop. By the owner's choice hauling is a game's pace:
// a yacht's windlass really makes .3 to .5 m/s, so hauling is seven to ten
// times too quick. The pull is not, so the boat's weight on the line still slows it.
// The fall is close to the real one for an anchor with its chain.
const LINE_SPEED={fall:2.4,pay:2.4,haul:3.4,start:2.5};
// How much harder a dragged anchor bites per m/s the boat pulls away, and at most.
const GRIP_SPEED=.15,GRIP_MOST=25,STRETCH_MOST=1.12;
// Holding power as a multiple of the anchor's weight, on a level pull, and how
// deep the flukes can dig.
const BOTTOM={
 sand:{name:'sand',hold:52,dig:1},mud:{name:'mudder',hold:26,dig:1},
 weed:{name:'ålegræs',hold:10,dig:.55},stone:{name:'sten',hold:14,dig:.5}
};
// Mooring lines: stiffness EA and the pull of the crew that takes them in.
const LINE=root.SailingBoatCards.table('line');
// Weight of a mooring line per metre, for each newton of its stiffness EA: a
// 14 mm polyester rope of 1.2e5 N weighs some .15 kg a metre. An estimate.
const LINE_WEIGHT=1.2e-5;
// Air-filled fenders, in metres: how thick and how long they are, and where they
// hang on each side, as a share of her length from the middle. The sizes follow
// the usual rule, an inch of thickness for every four or five feet of boat and
// one fender for every ten feet.
const FENDER=root.SailingBoatCards.table('fender');
// How far she can stir from the quay before her lines hold, as a share of her
// length: a hand's breadth for ten metres.
const PLAY=.01;
// How long the crew hauls before they say what is wrong.
const BERTH_SECONDS=25;
// Where each line leaves the boat and how far along the quay it leads, as shares
// of her length: bow line, stern line and the two springs.
const LINE_ORDER=[[.42,.28],[-.42,-.28],[.20,-.32],[-.20,.32]];
// Auxiliary diesels on a saildrive. The yacht has 37.5 kW and a three-blade
// folding propeller. The Racer has about 10 kW and a small two-blade one, for
// the harbour only: a boat like the J/99 carries such an engine, while a Melges
// 32 hangs a 10 hp outboard on the stern. Propeller figures are estimates, set
// so that full power gives each boat close to her hull speed.
const DIESEL={wake:.08,idle:.28,spoolSeconds:2.2,reverseSeconds:1.3,clutchSeconds:.6,race:.42,idleRpm:850,startRate:620};
// Both have an electric bow thruster for the harbour. The cruiser's sits in a
// tunnel: 90 kg of thrust through 185 mm is what the makers list for her length.
// The Racer is too shallow forward for a tunnel. Hers is small and folds down
// below the hull while the engine runs, and leaves no drag when she sails.
const ENGINE={
 yacht:{...DIESEL,revs:19.6,diameter:.46,kt0:.300,kt1:.360,astern:.45,idleDrag:7,sternDrag:110,walkAstern:.045,walkAhead:.008,position:{x:-2.3,y:-1.02,z:0},maxRpm:3000,rudderRace:1.6,
  bow:{thrust:880,diameter:.185,position:{x:4.7,y:-.30,z:0}}},
 // The 12 Metre: a classic racer that today carries an auxiliary diesel of about
 // 55 kW with a folding three-blade propeller of about half a metre behind the keel, for the harbour
 // and for calm days (owner, 31 Dec). 26 tonnes: a big, slow propeller.
 '12metre':{...DIESEL,revs:17,diameter:.52,kt0:.300,kt1:.360,astern:.45,spoolSeconds:2.8,idleDrag:9,sternDrag:180,walkAstern:.03,walkAhead:.005,position:{x:-3.4,y:-1.45,z:0},maxRpm:2800},
 dinghy:{...DIESEL,revs:20,diameter:.38,kt0:.225,kt1:.300,astern:.45,spoolSeconds:1.6,idleDrag:3,sternDrag:80,walkAstern:.035,walkAhead:.006,position:{x:-1.75,y:-.80,z:0},maxRpm:3200,
  bow:{thrust:390,diameter:.14,folds:true,position:{x:3.35,y:-.42,z:0}}}
};
// Where the cooling water is spat out, at the port quarter just above the waterline.
const EXHAUST={yacht:{x:-6.1,y:.16,z:-1.0},dinghy:{x:-4.6,y:.16,z:-.6},'12metre':{x:-9.4,y:.25,z:-1.0}};
// Buoys lie just outside the harbours, with room to swing, in 13-14 m of water
// and at least 85 m from the routes and marks on the chart.
const buoys=[['faaborg-1','Faaborg 1',133,-140],['faaborg-2','Faaborg 2',313,-110],['dyreborg-1','Dyreborg 1',-286,-611],
 ['dyreborg-2','Dyreborg 2',-426,-701],['bjorno-1','Bjørnø 1',94,-671],['bjorno-2','Bjørnø 2',54,-621]].map(([id,name,x,y])=>({id,name,x,y})).filter(()=>!root.TackRegion?.world);
const LIMIT={anchorSpeed:2*KNOT,mooringSpeed:1.5*KNOT,mooringReach:4,berthSpeed:1.5*KNOT,berthReach:3.5};

const list=boatId=>(GEAR[config(boatId).id]||[]).slice();
const has=(c,name)=>GEAR[c.id]?.includes(name);
const world=()=>root.SailingWorld;
const bedAt=(x,y)=>world()?.heightAt(x,y)??-80;

// There is no survey of the bottom in the chart. Assume what is usual in the
// archipelago: sand and eelgrass on the shelves, mud in the deep, and a few
// patches of stone. The patches are fixed in the world.
function noise(x,y){
 const cell=(i,j)=>{const n=Math.sin(i*127.1+j*311.7)*43758.5453;return n-Math.floor(n);};
 const i=Math.floor(x),j=Math.floor(y),u=smooth(0,1,x-i),v=smooth(0,1,y-j);
 return mix(mix(cell(i,j),cell(i+1,j),u),mix(cell(i,j+1),cell(i+1,j+1),u),v);
}
function bottomAt(x,y,depth=-bedAt(x,y)){
 if(noise(x/45+31,y/45-17)>.84)return 'stone';
 if(depth<8)return noise(x/38,y/38)>.60?'weed':'sand';
 return noise(x/90-9,y/90+4)+(depth-14)*.05>.55?'mud':'sand';
}

// ---- Orders ---------------------------------------------------------------
const RANGE={board:[0,1],rode:[0,200],vang:[0,1],traveller:[-1,1],engine:[-1,1],bow:[-1,1],furl:[0,1],tubeRiders:[0,3],ballast:[0,1],surf:[-1,1],wedge:[0,1]};
const SWITCH=['rudderUp','anchor','release','heaveTo','preventer','mooring','berth','fenders','balance','tube','tubeHold'];
// A clean copy of an order from outside, or null if any field is wrong.
function sanitize(order){
 if(order===undefined)return undefined;
 if(!order||typeof order!=='object'||Array.isArray(order))return null;
 const out={};
 for(const [key,[low,high]] of Object.entries(RANGE)){
  const v=order[key];if(v==null)continue;
  if(!finite(v)||v<low||v>high)return null;
  out[key]=v;
 }
 for(const key of SWITCH){const v=order[key];if(v==null)continue;if(typeof v!=='boolean')return null;out[key]=v;}
 if(order.pilot!=null){
  const p=order.pilot;
  if(typeof p!=='object'||!['off','course','wind'].includes(p.mode)||(p.value!=null&&(!finite(p.value)||Math.abs(p.value)>1e4)))return null;
  out.pilot={mode:p.mode,value:p.value==null?undefined:wrap(p.value)};
 }
 return out;
}
const unusual=o=>o.board!=null&&o.board<1||o.rudderUp||o.anchor||o.release||o.heaveTo||o.vang!=null&&o.vang!==VANG||
 !!o.traveller||o.preventer||o.pilot&&o.pilot.mode!=='off'||o.mooring||o.engine!=null||!!o.furl||o.berth||o.fenders||o.balance===true||!!o.tube||!!o.ballast||!!o.surf||!!o.wedge;
// The order that keeps the boat as she is, for a player who comes back.
function orders(s){
 const out={...(s?.gear?.ask||{})};
 if(s?.gear?.pilot?.dropped||out.pilot?.mode==='off')delete out.pilot;
 return out;
}

// ---- What can be done now -------------------------------------------------
const speedOf=s=>Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0));
// Lying to the bottom or a quay is a matter of how she moves over the ground:
// in waves and in a current the water about her moves while she lies still.
const overGround=s=>Math.hypot(s.vx,s.vy);
const bowPoint=c=>({x:c.stemHead?.x??c.hullSections.at(-1)[0],y:c.stemHead?.y??c.deckY+.05,z:0});
const depthAt=(s,c)=>{const p=root.SailPhysics.bodyPoint(s,bowPoint(c));return -bedAt(p.x,p.y);};
// Main sheet and how far the jib is hauled to windward, in degrees.
const HOVE=root.SailingBoatCards.table('hove');
const no=reason=>({ok:false,reason}),yes=()=>({ok:true,reason:''});
const deadWind=s=>!((s.wind?.tws??0)>1.5);
function available(s,env,name){
 const c=config(s),g=s.gear;
 if(!has(c,name))return no('Findes ikke på denne båd');
 if(s.capsized||s.recovering)return no('Båden er kæntret');
 const speed=name==='anchor'||name==='berth'||name==='mooring'?overGround(s):speedOf(s);
 switch(name){
  case 'anchor':{
   if(g?.anchor)return yes();
   if(speed>LIMIT.anchorSpeed)return no('For høj fart til at ankre');
   if(s.motor?.moored||g?.berth||g?.mooring)return no('Båden er fortøjet');
   const depth=depthAt(s,c);
   if(depth>ANCHOR[c.id].maxDepth)return no('For dybt til ankeret ('+Math.round(depth)+' m)');
   if(depth<.5)return no('For lavt vand til at ankre');
   return yes();
  }
  case 'heaveTo':
   if(g?.hove?.on)return yes();
   if(deadWind(s))return no('For lidt vind til at lægge bi');
   if((s.sailSet?.jib??1)*(1-(g?.furl??0))<.4)return no('Forsejlet er rullet ind');
   if((s.spinnaker?.hoist??0)>.05)return no('Tag det store forsejl ned først');
   if(Math.abs(s.wind.twa??PI)>110*DEG)return no('Luf op, før du lægger bi');
   return yes();
  case 'preventer':
   return g?.preventer||Math.abs(s.boom)>20*DEG?yes():no('Bommen skal være ude');
  case 'pilot':
   if(g?.pilot&&!g.pilot.dropped)return yes();
   if(s.motor?.moored||g?.anchor||g?.berth||g?.mooring)return no('Båden ligger fast');
   return speed<.6?no('For lidt fart til at styre'):yes();
  case 'mooring':{
   if(g?.mooring)return yes();
   if(g?.anchor||g?.berth)return no('Båden ligger allerede fast');
   const near=nearestBuoy(s,c);
   if(!near||near.distance>LIMIT.mooringReach)return no('For langt fra bøjen');
   return speed>LIMIT.mooringSpeed?no('For høj fart til at fange bøjen'):yes();
  }
  case 'berth':{
   if(g?.berth||s.motor?.moored)return yes();
   if(g?.anchor||g?.mooring)return no('Båden ligger allerede fast');
   if(c.kind==='motor'&&root.SailingFerry.canMoor(s))return yes();
   if(speed>LIMIT.berthSpeed)return no('For høj fart til at fortøje');
   const dock=nearestDock(s,c);
   return dock&&dock.distance<=LIMIT.berthReach?yes():no('For langt fra broen');
  }
 }
 return yes();
}

// ---- Before the forces: gear follows the orders at its own pace -----------
function prepare(s,c,env,dt,ctrl,order,rescue){
 const o=order&&typeof order==='object'?order:{};
 let g=s.gear;
 if(!g){if(!unusual(o))return ctrl;g=s.gear={};}
 // Under a capsize nobody works the gear. Only the board is pushed out again.
 const down=rescue||s.capsized;
 if(!down){g.ask=Object.fromEntries(Object.entries(o).filter(([,v])=>v!=null).map(([k,v])=>[k,k==='pilot'?{...v}:v]));}
 const ask=g.ask||{},out={...ctrl};
 const follow=(key,target,normal,rate)=>{
  if(g[key]==null&&target===normal)return;
  g[key]=move(g[key]??normal,target,rate*dt);
  if(g[key]===normal&&target===normal)delete g[key];
 };
 if(has(c,'board'))follow('board',down?1:clamp(finite(ask.board)?ask.board:1,0,1),1,down?1.1:.7);
 if(has(c,'rudder'))follow('rudderDown',ask.rudderUp&&!down?0:1,1,1);
 if(has(c,'vang'))follow('vang',clamp(finite(ask.vang)?ask.vang:VANG,0,1),VANG,.4);
 // An unstayed mast has no shrouds, so the boom can blow ahead of the beam.
 if(c.id==='laser')follow('loose',ask.release&&!down?1:0,0,.6);
 if(c.id==='ac75')follow('jibLoose',ask.release&&!down?1:0,0,1);
 if(has(c,'traveller'))follow('traveller',clamp(ask.traveller||0,-1,1),0,.6);
 if(has(c,'furl'))follow('furl',clamp(ask.furl||0,0,1),0,.10);
 if(has(c,'fenders')){
  // With the hull hard against the quay there is no room to get them down.
  // The crew leans on them until she comes off a little.
  const jammed=ask.fenders&&g.fenders>.8&&g.fenders<1&&s.ground?.fenders?.press.some(x=>x>.5);
  follow('fenders',ask.fenders?jammed?.98:1:0,0,.28);
 }
 // A tow boat's pumps fill and empty the tanks, some quarter of a minute for all of
 // it; the gates and the wedge swing over in a couple of seconds.
 if(has(c,'ballast'))follow('ballast',clamp(ask.ballast||0,0,1),0,1/15);
 if(has(c,'surf'))follow('surf',clamp(ask.surf||0,-1,1),0,.7);
 if(has(c,'wedge'))follow('wedge',clamp(ask.wedge||0,0,1),0,.5);
 // What the water round her is made from, by the names the wake code reads.
 if(has(c,'ballast'))s.wakeBallast=(g.ballast||0)*c.ballast.max;
 if(has(c,'wedge'))s.sternTrim=g.wedge||0;
 if(has(c,'surf'))s.surfSide=Math.round(g.surf||0);
 if(has(c,'engine'))(c.oars?oarOrder:engineOrder)(g,ENGINE[c.id],down?0:ask.engine,down?0:ask.bow,dt);
 if(c.kind!=='motor')sheets(s,c,g,ask,out,down,dt);
 if(has(c,'preventer'))preventer(s,c,g,ask.preventer&&!down);
 if(has(c,'pilot'))autopilot(s,c,g,ask.pilot,out,env,down,dt);
 if(c.kind==='motor'&&ask.berth&&(s.motor?.moored||!g.berth&&root.SailingFerry.canMoor(s)))out.motor={...out.motor,moor:true};
 else if(!down)berthOrder(s,c,g,env,!!ask.berth,dt);
 if(has(c,'mooring')&&!down){
  if(!ask.mooring)delete g.mooring;
  else if(!g.mooring&&available(s,env,'mooring').ok){const near=nearestBuoy(s,c);g.mooring={buoy:near.id,rest:near.distance+.3,tension:0};}
 }
 if(!down)anchorOrder(s,c,g,ask,env,dt);
 else if(g.anchor)g.anchor.run=0;
 const lying=g.anchor&&g.anchor.phase!=='dropping'||g.mooring||g.berth||g.engine;
 if(lying||g.lying)g.lying=move(g.lying??0,lying?1:0,dt/3);
 return out;
}
// Null is a stopped engine and 0 one that idles in neutral. The starter turns
// it for a good second before it runs, and only a running engine takes a gear.
// The bow thruster has power while the engine is on.
function engineOrder(g,p,order,bow,dt){
 if(order==null&&!g.engine)return;
 const fresh=!g.engine,I=root.TackIgnition,e=g.engine??={order:0,shaft:0,thrust:0,wash:0,rpm:0};
 // A fresh engine is started with the key, and the key stops it again.
 if(fresh)e.key={off:false,t:0};else I.turn(e,'aux',order==null,dt,[e.rpm]);
 e.order=clamp(finite(order)?order:0,-1,1);
 const asked=Math.abs(e.order),runs=!e.key&&e.rpm>=p.idleRpm*.95,target=asked<.04||!runs?0:Math.sign(e.order)*mix(p.idle,1,(asked-.04)/.96),against=target*e.shaft<0;
 const pace=against?p.reverseSeconds:target&&Math.abs(e.shaft)<p.idle?p.clutchSeconds/p.idle:p.spoolSeconds;
 e.shaft=move(e.shaft,against?0:target,dt/pace);
 // The box takes hold where the clunk is heard: at a tenth of full turns.
 const J=root.SailingPowerboat,was=e.clutch||0,now=Math.abs(e.shaft)>=.10?Math.sign(e.shaft):0;
 J?.age(e,dt);if(now!==was){e.clutch=now;J?.kick(e,was,now,e.rpm,p.idleRpm,1);}
 const wanted=order==null&&!e.shaft?0:p.idleRpm+(p.maxRpm-p.idleRpm)*clamp((Math.abs(e.shaft)-p.idle)/(1-p.idle),0,1);
 e.rpm=e.key?I.revs('aux',e.key,0,p.idleRpm):move(e.rpm,wanted,1400*dt);
 e.bow=p?.bow?move(e.bow||0,order==null?0:clamp(finite(bow)?bow:0,-1,1),dt/.35):0;
 if(order==null&&!e.shaft&&I.still('aux',e.key))delete g.engine;
}
// The oars answer the engine's orders: out, a stroke rate ahead or astern, and
// one side backing to turn her. What they do with it is in longship.js.
function oarOrder(g,p,order,bow,dt){
 if(order==null){delete g.oars;return;}
 const o=g.oars??={order:0,turn:0};
 o.order=clamp(finite(order)?order:0,-1,1);o.turn=move(o.turn,clamp(finite(bow)?bow:0,-1,1),dt/.8);
}
// Letting go and heaving to both borrow the sheets. The trim the sailor had is
// kept, and is hauled in again afterwards unless he asks for something else.
function sheets(s,c,g,ask,out,down,dt){
 const rig=c.kind==='foiler'?s.rig:s.cruiserRig;
 const hoveTo=has(c,'heaveTo')&&!!ask.heaveTo&&!down;
 if(hoveTo&&!g.hove&&!deadWind(s)&&Math.abs(s.wind.twa??PI)<110*DEG)g.hove={on:true,tack:Math.sign(s.wind.awa)||1,back:0,time:0,settled:false};
 if(g.hove){
  const h=g.hove;h.on=hoveTo;h.time=hoveTo?h.time+dt:0;
  h.back=move(h.back,hoveTo?1:0,dt/3);
  if(!hoveTo&&!h.back)delete g.hove;
 }
 const busy=!down&&(ask.release||g.hove?.on);
 if(busy&&!g.trim)g.trim={sheet:s.sheet,jib:rig?.jibSheet??null,extra:s.cruiserRig?.extraSheet??null,seconds:0};
 if(busy){
  const line=(jib,extra)=>{out.rig={...out.rig,...(rig?.jibSheet!=null?{jibSheet:jib}:{}),...((s.spinnaker?.hoist??0)>0?{extraSheet:extra}:{})};};
  g.trim.seconds=0;
  out.trimFast=true;
  if(ask.release){Object.assign(out,{sheetTarget:0,trim:-1,trimKey:-1});line(0,0);}
  else{
   // The helmsman first lets her lose her way close to the wind. Then the
   // helm is lashed to turn her up, whichever way she drifts, and the main
   // balances the backed jib. From there on she lies by herself.
   const h=g.hove,flow=s.helmFlowSign??1,H=HOVE[c.id];
   if(!h.lashed&&speedOf(s)<1.3)h.lashed=true;
   const luff=clamp(1.8*wrap((s.wind?.twa??0)-h.tack*38*DEG)+2*s.omega,-1,1);
   h.helm=move(h.helm??0,h.lashed?h.tack:luff,.8*dt);
   Object.assign(out,{sheetTarget:H.sheet,trim:0,trimKey:0,steer:h.helm*flow,steerDigital:false});
  }
  const slow=speedOf(s)<1.6&&Math.abs(s.wind?.twa??PI)>25*DEG&&Math.abs(s.wind?.twa??PI)<80*DEG;
  if(g.hove)g.hove.settled=g.hove.time>12&&slow;
 }else if(g.trim){
  const t=g.trim;t.seconds+=dt;
  // The free-flying sail gets its automatic sheet back, if it had it before.
  if(t.extra==null&&out.rig?.extraSheet==null&&s.cruiserRig)s.cruiserRig.extraSheet=null;
  if(!down&&!finite(out.sheetTarget)&&!out.trim)out.sheetTarget=t.sheet;
  if(!down&&rig?.jibSheet!=null&&t.jib!=null&&out.rig?.jibSheet==null)out.rig={...out.rig,jibSheet:t.jib};
  if(down||out.trim||Math.abs(s.sheet-(out.sheetTarget??t.sheet))<.004&&t.seconds>3||t.seconds>12)delete g.trim;
 }
}
function preventer(s,c,g,order){
 if(!order){delete g.preventer;return;}
 const out=Math.abs(s.boom);
 if(!g.preventer){if(out<20*DEG)return;g.preventer={side:Math.sign(s.boom),angle:out,load:0};s.gybeTarget=0;}
 // It is taken in as the boom goes out, and eased when the sheet is hauled.
 const p=g.preventer;p.angle=Math.min(Math.max(p.angle,p.side*s.boom),root.SailPhysics.boomLimit(s.sheet,c));
}
function autopilot(s,c,g,order,out,env,down,dt){
 const wants=order&&order.mode!=='off'&&(order.mode==='course'||order.mode==='wind');
 if(!wants){delete g.pilot;return;}
 const P=root.SailPhysics,steer=out.steer||0;
 let p=g.pilot;
 const same=p&&p.asked.mode===order.mode&&p.asked.value===(order.value??null);
 if(!same){
  if(down||!available(s,env,'pilot').ok&&!(p&&!p.dropped))return;
  const twa=s.wind?.twa??0;
  p=g.pilot={mode:order.mode,asked:{mode:order.mode,value:order.value??null},value:finite(order.value)?wrap(order.value):order.mode==='wind'?twa:s.theta,
   hand:p&&!p.dropped?p.hand:steer,steer:p?.steer??0,trim:p?.trim??0,twa,slow:0,dropped:null};
 }
 if(p.dropped)return;
 const forward=s.steering?.meanForward??0;
 p.slow=forward<.3?p.slow+dt:0;
 if(down)p.dropped='capsize';
 else if(Math.abs(steer-p.hand)>.08)p.dropped='hand';
 else if(p.slow>6)p.dropped='slow';
 if(p.dropped){p.mode='off';p.steer=0;return;}
 // The wind vane is damped, so that she does not chase every gust.
 if(finite(s.wind?.twa))p.twa=wrap(p.twa+wrap(s.wind.twa-p.twa)*-Math.expm1(-dt/2.5));
 const error=p.mode==='course'?wrap(s.theta-p.value):wrap(p.twa-p.value);
 // Turn towards the course at a bounded rate, then hold it with the rudder.
 const rate=clamp(-.45*error,-6*DEG,6*DEG),gain=c.helmGain??1,authority=2.2/clamp(forward/3,.5,2);
 const slip=s.omega-rate;
 if(Math.abs(error)<12*DEG)p.trim=clamp(p.trim+.35*gain*error*dt,-.6,.6);
 p.steer=move(p.steer,clamp(authority*(slip*1.6+.35*error)+p.trim,-1,1),1.1*dt);
 out.steer=Math.sign(p.steer)*Math.pow(Math.min(1,Math.abs(p.steer)/clamp(env.controlSensitivity??1,.35,1.8)),.8);
 out.steerDigital=false;
}

// ---- Blades ---------------------------------------------------------------
// The board slides up through its case. What is left below the hull is shorter,
// so it also lifts worse for its area and drags more for its lift.
const slope=ratio=>2*PI*ratio/(2+Math.sqrt(4+ratio*ratio));
function boardModel(s,c){
 const down=s.gear?.board;
 if(down==null||!has(c,'board'))return c;
 const blade=c.waterBlades.board,span=blade.root-blade.tip,left=Math.max(.02,down);
 const full=2*span/blade.chord,now=full*left,model=Object.create(c);
 model.foilLiftSlope=c.foilLiftSlope*slope(now)/slope(full);
 model.foilCLMax=c.foilCLMax*mix(.72,1,left);
 model.foilInducedCD=c.foilInducedCD/left;
 // The tapered lower end is what comes out first.
 const share=left*(2-(1-blade.taper)*left)/(1+blade.taper);
 model.waterBlades={...c.waterBlades,board:{...blade,tip:blade.root-span*left,area:blade.area*(down?share:.02)}};
 return model;
}
const kickAngle=down=>(1-down)*84*DEG;
let kicked=new Map();
function rudderModel(s,c){
 const g=s.gear;
 if(g?.board==null&&g?.rudderDown==null)return c;
 const model=Object.create(c);
 if(g.board!=null)model.keelDownwash=(c.keelDownwash||0)*g.board;
 if(g.rudderDown!=null){
  // Whole hundredths of a radian, so the wetted outline can be reused.
  const kick=Math.round(kickAngle(g.rudderDown)*100)/100,whole=c.waterBlades.rudder;
  let blade=kicked.get(kick);
  if(!blade){
   // A blade swept back along the flow keeps only its crosswise share.
   blade={...whole,whole,kick,area:whole.area*Math.max(.02,Math.cos(kick)**2)};
   kicked.set(kick,blade);
  }
  model.waterBlades={...c.waterBlades,rudder:kick?blade:whole};
 }
 return model;
}
// How far the lowest point of a blade has been lifted, for the seabed.
function lifted(s,c,p){
 const g=s.gear;
 if(p.kind==='daggerboard'&&g.board!=null){const b=c.waterBlades.board;return {...p,y:mix(b.root,b.tip,g.board)};}
 if(p.kind==='rudder'&&g.rudderDown!=null){
  const b=c.waterBlades.rudder,k=kickAngle(g.rudderDown),span=b.root-b.tip;
  return {...p,x:b.x-span*Math.sin(k),y:b.root-span*Math.cos(k),lifted:true};
 }
 return p;
}
// Without the board there is nothing to stand on when she lies on her side.
const rightingGrip=s=>s.gear?.board==null?1:smooth(.1,.8,s.gear.board);

// ---- Sail controls --------------------------------------------------------
// The kicker holds the boom down. Slack, the boom rises and the head falls off;
// hard down it closes the leech and bends the mast. At the usual setting it
// changes nothing.
function leech(s,c,camber,twist){
 const v=s.gear.vang;if(v==null)return {camber,twist};
 if(v>VANG){const t=(v-VANG)/(1-VANG);return {camber:camber*(1-.13*t),twist:twist*(1-.62*t)};}
 const t=1-v/VANG,load=.35+.65*smooth(2,11,s.sail?.wind?.aws??0);
 return {camber:camber*(1+.05*t),twist:twist+t*load*(1-.72*s.sheet)*24*DEG};
}
// The traveller moves the sheeting point across the boat: 0.9 m each way on a
// boom that is sheeted about 4.5 m aft of the mast.
const boomStop=(s,c)=>c.boomMax+(s.gear?.loose??0)*50*DEG;
function boomLimit(s,c,limit){
 const t=s.gear.traveller;limit+=(s.gear.loose??0)*50*DEG;
 return t==null?limit:Math.max(.6*DEG,limit+(Math.sign(s.boom)||1)*t*Math.atan(.9/(c.boomLength*.85)));
}
function boomTorque(s,c){
 const p=s.gear.preventer;if(!p)return 0;
 const inward=p.angle-p.side*s.boom,rate=-p.side*(s.boomRate||0);
 const torque=inward>0?c.boomInertia*Math.max(0,120*inward+15*rate):0;
 p.load=torque/c.boomLength;
 return p.side*torque;
}
// The backed jib is held to windward by its windward sheet.
function jibAngle(s,base){
 const h=s.gear.hove;
 return h?mix(base,h.tack*HOVE[s.boatId].jib*DEG,smooth(0,1,h.back)):base;
}
// A part-rolled headsail stands on a thick, uneven roll. Its centre moves
// towards the stay, and it is fuller and draggier than a sail cut that size.
function furledPoint(c,p,furl){
 const luff=c.jibTackX+(c.jibHeadX-c.jibTackX)*(p.y-c.jibTackY)/(c.jibHeadY-c.jibTackY);
 p.x=mix(p.x,luff,furl);return p;
}
const furledBag=furl=>4*furl*(1-furl)*.55+.45*furl;
function furledShape(co,furl){
 const bag=furledBag(furl);
 co.cl*=1-.20*bag;co.cd+=.05*bag+.10*bag*co.cl*co.cl;return co;
}

// ---- Anchor ---------------------------------------------------------------
const angleHold=a=>{
 // Royal Navy trials: 40% lost at 10° and 60% at 15° between line and bottom.
 const table=[[0,1],[5.7,.85],[10,.60],[15,.40],[26,.17],[45,.07],[90,.04]],d=clamp(a/DEG,0,90);
 let i=1;while(d>table[i][0])i++;
 const [x0,y0]=table[i-1],[x1,y1]=table[i];return mix(y0,y1,(d-x0)/(x1-x0));
};
// Shape of a line of chain and rope with horizontal pull H. q below 1 is the
// share that has left the bottom, above 1 the lift angle at the anchor.
function hang(k,rode,H,q,points){
 const chain=Math.min(k.chain,rode),parts=[[chain,k.chainMass*G*.87,1e8],[rode-chain,.3,k.EA]];
 let grounded=q<1?(1-q)*rode:0,V=q<1?0:H*Math.tan((q-1)*89.5*DEG),span=grounded,rise=0;
 for(const [length,w,EA] of parts){
  const rests=Math.min(length,grounded);grounded-=rests;
  const l=length-rests;if(l<=0)continue;
  const end=V+w*l,stretch=1+Math.hypot(H,(V+end)/2)/EA;
  if(points)for(let i=1;i<=6;i++){
   const v=V+w*l*i/6;
   points.push([span+stretch*H/w*(Math.asinh(v/H)-Math.asinh(V/H)),rise+stretch*(Math.hypot(H,v)-Math.hypot(H,V))/w]);
  }
  span+=stretch*H/w*(Math.asinh(end/H)-Math.asinh(V/H));rise+=stretch*(Math.hypot(H,end)-Math.hypot(H,V))/w;V=end;
 }
 return {span,rise,V};
}
function settle(k,rode,height,H){
 let low=0,high=2;
 for(let i=0;i<24;i++){const q=(low+high)/2;if(hang(k,rode,H,q).rise<height)low=q;else high=q;}
 const q=(low+high)/2;return {q,...hang(k,rode,H,q)};
}
// Pull of a line whose ends are X apart along the bottom and height above it.
function catenary(k,rode,height,X){
 const w=Math.min(height,rode)*k.chainMass*G*.87*(rode-height<k.chain?1:.1);
 if(X<=rode-height)return {H:0,V:w,uplift:0,q:0};
 let low=Math.log(.5),high=Math.log(4e5);
 for(let i=0;i<24;i++){const m=(low+high)/2;if(settle(k,rode,height,Math.exp(m)).span<X)low=m;else high=m;}
 const H=Math.exp((low+high)/2),r=settle(k,rode,height,H);
 return {H,V:r.V,uplift:r.q>1?(r.q-1)*89.5*DEG:0,q:r.q};
}
// With less line than this times the depth the pull is steep, 26 degrees, and
// the anchor can be broken out. That takes a moment: the flukes have to let go.
const SHORT=2.3,BREAK_SECONDS=1.3;
function anchorOrder(s,c,g,ask,env,dt){
 const k=ANCHOR[c.id],wants=!!ask.anchor,P=root.SailPhysics;let a=g.anchor;
 if(!a){
  if(!wants||!available(s,env,'anchor').ok)return;
  a=g.anchor={phase:'dropping',x:s.x,y:s.y,bed:0,fall:0,rode:0,wanted:null,run:0,set:0,slide:0,load:0,tension:0,uplift:0,capacity:0,tight:0,back:0,held:false,bottom:'sand',dragging:false};
 }
 const bow=P.bodyPoint(s,bowPoint(c)),full=k.chain+k.rope,off=()=>Math.hypot(a.x-bow.x,a.y-bow.y);
 // The line gathers speed and slows down again; it never jumps.
 const run=(speed,left)=>a.run=move(a.run??0,Math.sign(speed)*Math.min(Math.abs(speed),Math.sqrt(2*LINE_SPEED.start*Math.max(0,left))+.1),LINE_SPEED.start*dt);
 if(a.fall!=null){
  // Free of the bottom: on its way down, or broken out and on its way home.
  if(wants&&a.phase==='weighing')a.run=0;
  a.phase=wants?'dropping':'weighing';
  if(wants){
   a.run=move(a.run??0,LINE_SPEED.fall,6*dt);a.fall+=a.run*dt;
   // It follows the bow until it is in the water. From there it goes straight
   // down while the boat drifts on.
   if(a.fall<bow.z){a.x=bow.x;a.y=bow.y;}
   a.bed=bedAt(a.x,a.y);a.rode=Math.hypot(a.fall,off());
   const height=bow.z-a.bed;
   if(a.fall>=height){Object.assign(a,{phase:'down',rode:Math.hypot(height,off())*1.05,set:0,slide:0,tight:0,back:0,held:false,bottom:bottomAt(a.x,a.y,-a.bed),scopeHeight:height});delete a.fall;}
   return;
  }
  a.fall=Math.max(0,a.fall+run(-LINE_SPEED.haul,a.fall+.05)*dt);a.rode=a.fall;
  if(!a.fall){delete g.anchor;return;}
  // The line is taut. The anchor slides in along the bottom until the line is
  // nearly as short as the depth, and then lifts and swings in under the bow.
  a.bed=bedAt(a.x,a.y);
  const height=bow.z-a.bed,away=off(),near=a.fall>height?Math.min(away,Math.sqrt(a.fall*a.fall-height*height)):Math.min(away*Math.exp(-dt/.7),a.fall*.8);
  const reach=Math.min(a.fall,Math.max(near,away-LINE_SPEED.haul*1.5*dt));
  if(away>1e-6){a.x=bow.x+(a.x-bow.x)*reach/away;a.y=bow.y+(a.y-bow.y)*reach/away;}
  return;
 }
 a.phase=wants?'down':'weighing';
 const height=bow.z-a.bed;
 // Five times the depth unless the sailor asks for another length.
 a.wanted=wants?clamp(finite(ask.rode)&&ask.rode>0?ask.rode:5*a.scopeHeight,a.scopeHeight*1.05,full):0;
 // The windlass, or the crew, slows down under load and stops when the line
 // pulls as hard as they do.
 // While the boat is pulled up to the anchor they haul with little more
 // than half their strength, unless it can stand more. Close to it they stop for a moment
 // and then use it all, to break it out.
 if(wants||a.rode>SHORT*height)delete a.heave;else a.heave=(a.heave??0)+dt/BREAK_SECONDS;
 const left=Math.abs(a.wanted-a.rode),force=a.heave>1?k.pull:a.heave?Math.min(k.pull,.8*a.capacity+1):clamp(.95*a.capacity,.55*k.pull,k.pull);
 if(a.rode<a.wanted)a.rode=Math.min(a.wanted,a.rode+Math.max(0,run(LINE_SPEED.pay,left))*dt);
 else if(a.rode>a.wanted)a.rode=Math.max(a.wanted,a.rode+Math.min(0,run(-LINE_SPEED.haul*clamp((1-a.tension/force)/.7,0,1),left))*dt);
 else a.run=0;
 // Straight up and down nothing keeps it in the ground.
 if(!wants&&(a.loose||a.rode<height*1.06)){
  a.fall=a.rode;a.load=a.tension=a.capacity=a.uplift=a.set=a.tight=0;a.dragging=a.held=false;delete a.loose;delete a.heave;delete a.speed;
 }
}
function anchorLoad(s,c,g,frame,dt,pull){
 const a=g.anchor;if(!a||a.fall!=null)return;
 const P=root.SailPhysics,k=ANCHOR[c.id],point=bowPoint(c),bow=P.bodyPoint(s,point);
 const dx=a.x-bow.x,dy=a.y-bow.y,X=Math.hypot(dx,dy);
 // The boat was lifted to safe water by the rescue. The anchor came along.
 if(X>a.rode*1.3+8){delete g.anchor;return;}
 const below=bow.z-bedAt(bow.x,bow.y);
 if(Math.max(bow.z-a.bed,below)>=a.rode*.995&&below>=a.rode*.995){
  // Dragged off into deep water. It hangs free until the bottom comes up again.
  Object.assign(a,{x:bow.x,y:bow.y,bed:bow.z-below,set:0,load:0,tension:0,capacity:0,uplift:0,speed:0,tight:0,held:false,dragging:true});return;
 }
 const line=catenary(k,a.rode,clamp(bow.z-a.bed,.2,a.rode*.995),X),nx=X?dx/X:0,ny=X?dy/X:0;
 const v=P.pointMotion(s,P.bodyOffset(s,point),frame),away=-(v.x*nx+v.y*ny);
 // It holds until the pull is greater than the bottom can take. Then it
 // ploughs. A slow pull digs it in, and so does a level one while she lies to
 // it, also under full gas; a fast, steep drag tears it loose.
 const kind=BOTTOM[a.bottom],most=k.mass*G*kind.hold*angleHold(line.uplift);
 a.capacity=most*(.18+.82*a.set);
 // Hauled home at a steep angle it is not dragged but broken out.
 if(a.heave>1&&line.uplift>0&&line.H>a.capacity)a.loose=true;
 // Towed faster through the ground it bites harder: the boat's own pull away
 // from it is what the flukes and chain dig against, so lying to it under gas
 // she makes little way. Hauled home it is not held back.
 const level=clamp(1-line.uplift/(25*DEG),0,1),grip=a.phase==='down'?1+level*Math.min(GRIP_MOST,Math.max(0,away)/GRIP_SPEED):1;
 const resist=1.4*a.capacity+40,ploughs=(a.capacity+1.2*resist)*grip;let speed=line.H>a.capacity?Math.min(1.2,(line.H-a.capacity)/(resist*grip)):0;
 // A taut chain hardly stretches, so a wave can ask for any pull. The boat
 // never feels more than the anchor gives while it ploughs through the bottom.
 // Hauled in or towed faster than that it comes along: the line gets no longer.
 // A rope stretches at most an eighth before it is the anchor that must give,
 // so a boat that runs out to the end of it at speed tears the anchor along
 // and is held back by all the ground can give.
 const reach=Math.sqrt(Math.max(0,a.rode**2-(bow.z-a.bed)**2)),stretched=X>reach*STRETCH_MOST;
 if(line.H>ploughs||stretched)speed+=Math.max(0,X-reach*Math.min(STRETCH_MOST,1+ploughs/k.EA))/dt;
 const share=line.H>a.capacity?Math.min(1,ploughs/line.H):1,HL=stretched?Math.max(line.H*share,ploughs):line.H*share,V=line.V*share;
 const drag=HL?clamp(.25*c.mass*away*HL/(HL+.01*c.mass*G),-HL,HL):0,H=HL+drag;
 pull(point,H*nx,H*ny,-V);
 a.load=H;a.tension=Math.hypot(H,V);a.uplift=line.uplift;
 if(speed){
  a.x-=nx*speed*dt;a.y-=ny*speed*dt;a.bed=bedAt(a.x,a.y);a.bottom=bottomAt(a.x,a.y,-a.bed);
  const digs=speed<.35||a.phase==='down'&&line.uplift<13*DEG&&speed<=1.2;
  a.set=clamp(a.set+(digs?1/1.2:-1/1.5)*speed*dt,0,BOTTOM[a.bottom].dig);
  a.slide+=speed*dt;
 }else a.slide*=Math.exp(-dt/8);
 a.speed=speed;
 a.dragging=a.dragging?a.slide>.6:a.slide>2.2&&speed>.02;
 // How much of the line has left the bottom, and whether the boat has come to
 // rest on it. Smoothed, so that a wave does not change the word on the screen.
 a.tight=(a.tight??0)+(Math.min(1,line.q)-(a.tight??0))*-Math.expm1(-dt/.8);
 a.back=(a.back??0)+(away-(a.back??0))*-Math.expm1(-dt/1.5);
 a.held=a.held?a.tight>.01&&!a.dragging:a.tight>.05&&a.back<.08&&speed<.02;
}
// Where the anchor is in its work, for everything that shows or says it.
function anchorStage(a){
 if(!a)return 'stowed';
 if(a.fall!=null)return a.phase==='dropping'?'falling':'lifting';
 if(a.phase==='weighing')return a.heave?'breaking':'hauling';
 if(a.dragging)return 'dragging';
 if(a.wanted==null||a.wanted-a.rode>1)return 'paying';
 if(a.rode-a.wanted>1)return 'shortening';
 if(a.speed>.02)return 'digging';
 return a.held?'holding':a.tight>.03?'tightening':'slack';
}

// ---- Lines to a buoy or a quay -------------------------------------------
// A line only pulls. Its damping is the give in the rope, never a push.
function tether(s,c,frame,point,target,rest,pull){
 const P=root.SailPhysics,[EA]=LINE[c.id],p=P.bodyPoint(s,point);
 const dx=target.x-p.x,dy=target.y-p.y,dz=target.height-p.z,d=Math.hypot(dx,dy,dz)||1e-6;
 const stretch=d-rest;if(stretch<=0)return 0;
 const k=EA/Math.max(1.5,rest),v=P.pointMotion(s,P.bodyOffset(s,point),frame);
 const rate=-(v.x*dx+v.y*dy+v.z*dz)/d,damp=.35*Math.sqrt(k*c.mass/4)*smooth(0,.03,stretch);
 const T=Math.max(0,k*stretch+damp*rate);
 pull(point,T*dx/d,T*dy/d,T*dz/d);
 return T;
}
const gapTo=(s,point,target)=>{const p=root.SailPhysics.bodyPoint(s,point);return Math.hypot(target.x-p.x,target.y-p.y,target.height-p.z);};
function nearestBuoy(s,c){
 const p=root.SailPhysics.bodyPoint(s,bowPoint(c));let best=null;
 for(const b of buoys){const distance=Math.hypot(b.x-p.x,b.y-p.y);if(!best||distance<best.distance)best={...b,distance};}
 return best;
}
function mooringLoad(s,c,g,frame,dt,pull){
 const m=g.mooring;if(!m)return;
 const b=buoys.find(b=>b.id===m.buoy),point=bowPoint(c);
 if(!b||gapTo(s,point,{...b,height:.3})>30){delete g.mooring;return;}
 const target={x:b.x,y:b.y,height:.3},distance=gapTo(s,point,target);
 m.tension=tether(s,c,frame,point,target,m.rest,pull);
 if(m.tension<LINE[c.id][1])m.rest=Math.max(2.6,Math.min(m.rest,distance+.05)-.3*dt);
}
// Nearest quay, jetty or pontoon to the hull. Moored boats do not count.
function nearestDock(s,c){
 const edges=world()?.docksNear?.(s.x,s.y);if(!edges)return null;
 const P=root.SailPhysics,a=P.axes(s.theta),half=(c.hullOffsets?.at(-1)??0);let best=null;
 for(const fraction of [-.45,-.22,0,.22,.48]){
  const x=fraction*c.length,p={x:s.x+x*a.fx,y:s.y+x*a.fy},beam=half+root.SailingBoats.sideBeamAt(c,x);
  for(const e of edges){
   const q=onEdge(e,p.x,p.y),distance=q.distance-e.half-beam;
   if(!best||distance<best.distance)best={id:e.id,x:q.x,y:q.y,distance,side:Math.sign((q.x-p.x)*a.rx+(q.y-p.y)*a.ry)||1,edge:e};
  }
 }
 if(best){
  // How far the bow is turned out from the edge, as a sine. A pile has no edge.
  const {dx,dy,len2,half:rim,what}=best.edge,run=(Math.sign(dx*a.fx+dy*a.fy)||1)/Math.sqrt(len2);delete best.edge;
  best.distance=Math.max(0,best.distance);
  best.bowOut=what==='pile'?0:run*(dx*a.rx+dy*a.ry)*best.side;
  // Which way the edge runs, seen from her stern, and how thick it is.
  if(what!=='pile')best.edge={x:dx*run,y:dy*run,half:rim};
 }
 return best;
}
function onEdge(e,x,y){
 const t=clamp(((x-e.x)*e.dx+(y-e.y)*e.dy)/e.len2,0,1),px=e.x+t*e.dx,py=e.y+t*e.dy;
 return {x:px,y:py,distance:Math.hypot(x-px,y-py)};
}
// The bollard or pile that suits a line leading this way along the boat, and
// failing that the edge of the quay itself.
function fixtureFor(s,p,lead,length,reach){
 const a=root.SailPhysics.axes(s.theta),x=p.x+lead*length*a.fx,y=p.y+lead*length*a.fy,w=world();let best=null;
 for(const q of w.mooringsNear?.(x,y)||[]){
  if(((q.x-p.x)*a.fx+(q.y-p.y)*a.fy)*Math.sign(lead)<.06*length||Math.hypot(q.x-p.x,q.y-p.y)>reach-1)continue;
  const distance=Math.hypot(q.x-x,q.y-y);if(!best||distance<best.distance)best={x:q.x,y:q.y,height:q.height,distance};
 }
 if(best)return best;
 for(const e of w.docksNear(s.x,s.y)||[]){const q=onEdge(e,x,y);if(!best||q.distance<best.distance)best=q;}
 return best&&{x:best.x,y:best.y,height:portAt(best.x,best.y)?.deck??1.3};
}
// How far a line hangs below the straight one between its ends. Its length is
// the distance and what the bow takes, 8 s^2 / 3 d, and it stretches under the
// pull w d^2 / 8 s of its own weight. That gives a cubic with one positive root.
function lineSag(c,rest,distance){
 const d=Math.max(.05,distance),slack=3*d*(rest-d)/8,q=3*LINE_WEIGHT*d**4/64;
 let s=Math.sqrt(Math.max(0,slack))+Math.cbrt(q);
 for(let i=0;i<12;i++)s-=(s*s*s-slack*s-q)/Math.max(1e-9,3*s*s-slack);
 return clamp(s,0,rest/2);
}
const portNames={'faaborg-havn':'Faaborg','bjorno-havn':'Bjørnø','dyreborg-havn':'Dyreborg','avernako-havn':'Avernakø','korshavn-bro':'Korshavn','fjellebroen-havn':'Fjellebroen','lyo-havn':'Lyø'};
function portAt(x,y){
 let best=null;
 for(const p of root.SeaChart?.ports||[]){const distance=Math.hypot((p.cx??p.x)-x,(p.cy??p.y)-y);if(!best||distance<best.distance)best={port:p,distance};}
 return best?.port;
}
const portName=(x,y)=>{const p=portAt(x,y);return portNames[p?.id]||p?.name||'Broen';};
function berthOrder(s,c,g,env,order,dt){
 let b=g.berth;
 if(!b){
  if(!order||!available(s,env,'berth').ok)return;
  const dock=nearestDock(s,c);if(!dock||dock.distance>LIMIT.berthReach)return;
  b=g.berth={phase:'taking',name:portName(dock.x,dock.y),side:dock.side,time:0,lines:[]};
 }
 if(!order){
  // Let go one line at a time.
  b.off=(b.off??0)+dt;b.phase='taking';
  if(b.off>.9){b.off=0;b.lines.pop();}
  if(!b.lines.length)delete g.berth;
  return;
 }
 b.time+=dt;delete b.off;
 const next=b.made??0;
 if(next<LINE_ORDER.length&&b.time>1.5+2.5*next){
  b.made=next+1;
  const [share,lead]=LINE_ORDER[next],cleat=c.cleats?.[[0,2,1,1][next]],x=cleat?.x??share*c.length,reach=6+c.length*.7;
  // Over the edge of the deck, and from there to the cleat where one is drawn.
  const rail=(c.hullOffsets?.at(-1)??0)+root.SailingBoats.sideBeamAt(c,x),point={x,y:c.deckY+(cleat?.rise??0)+.04,z:b.side*rail};
  const target=fixtureFor(s,root.SailPhysics.bodyPoint(s,point),lead,c.length,reach);
  if(target&&gapTo(s,point,target)<reach)b.lines.push({from:point,...(cleat?{cleat:{x,y:c.deckY+cleat.rise+.05,z:b.side*(rail-.17)}}:{}),to:{x:target.x,y:target.y,height:target.height},rest:gapTo(s,point,target),breast:next<2,tension:0});
 }
}
// A boat that someone else made fast, taken over as she lies (walk.js): a line
// from each corner, to the quay or jetty where one is at hand, else to the water,
// where her piles or chain are. The crew leaves her where she is until cast off.
// False for a boat that carries no lines: she just lies there.
function holdFast(s){
 const c=config(s),P=root.SailPhysics,lines=[];let side=1;
 if(!has(c,'berth'))return false;
 for(const [k,[end,out]] of [[0,[.42,1]],[1,[-.42,-1]],[2,[.42,-1]],[3,[-.42,1]]]){
  const cleat=c.cleats?.[k%2],x=cleat?.x??end*c.length,rail=(c.hullOffsets?.at(-1)??0)+root.SailingBoats.sideBeamAt(c,x);
  const from={x,y:c.deckY+(cleat?.rise??0)+.04,z:out*rail},p=P.bodyPoint(s,from),q=P.bodyPoint(s,{x:x+Math.sign(end)*1.4,y:from.y,z:out*(rail+1.4)});
  let to={x:q.x,y:q.y,height:.1},near=2;
  for(const e of world().docksNear?.(q.x,q.y)||[]){
   const t=clamp(((q.x-e.x)*e.dx+(q.y-e.y)*e.dy)/e.len2,0,1),u=e.x+e.dx*t,v=e.y+e.dy*t,d=Math.hypot(u-q.x,v-q.y)-e.half;
   if(d<near&&(u-p.x)*(q.x-p.x)+(v-p.y)*(q.y-p.y)>0){near=d;to={x:u,y:v,height:e.what==='mole'?1.35:1.05};side=out;}
  }
  lines.push({from,...(cleat?{cleat:{x,y:c.deckY+cleat.rise+.05,z:out*(rail-.17)}}:{}),to,rest:gapTo(s,from,to)+PLAY*c.length,tension:0});
 }
 (s.gear||={}).berth={phase:'fast',held:true,name:portName(s.x,s.y),side,time:BERTH_SECONDS,made:LINE_ORDER.length,lines};
 return true;
}
// How far from her middle the quay is when she lies along it: against fenders
// that give a little, or against the hull itself.
function berthOff(c,g){
 const hull=(c.hullOffsets?.at(-1)??0)+Math.max(world().dockRadius(c),...[-.42,-.22,0,.22,.42].map(f=>root.SailingBoats.sideBeamAt(c,f*c.length)));
 return g.fenders>.8&&FENDER[c.id]?Math.max(hull,...fenderPlaces(c).map(p=>p.beam+.9*FENDER[c.id].across)):hull;
}
// The place the crew wants her in: alongside, where she came in. In a corner it
// stays along the quay the first line went to.
function berthPlace(s,c,g,dock,last){
 const {x,y,half}=dock.edge,off=(half+berthOff(c,g))*dock.side;
 if(last&&x*Math.cos(last.theta)+y*Math.sin(last.theta)<.9)return last;
 // The nearest point of the edge, moved along it until it is abeam of her.
 const along=(s.x-dock.x)*x+(s.y-dock.y)*y;
 return {x:dock.x+along*x-y*off,y:dock.y+along*y+x*off,theta:Math.atan2(y,x)};
}
// Why the lines cannot bring her in.
function hindrance(s,env,dock,lines,touch){
 const w=s.wind||{},dx=dock.x-s.x,dy=dock.y-s.y,d=Math.hypot(dx,dy)||1;
 if(touch)return touch==='dock'?'Båden rører noget, før den når broen':'For lavt vand helt inde ved broen';
 // The current that screws drive, not the swing of the water in the waves. Her
 // own race is left out. A fifth of a m/s pushes a hull as hard as a breeze.
 const c=env?.hullWater?.water?.currentAt(s.x,s.y,true),cx=(s.waterX||0)+(c?.x||0),cy=(s.waterY||0)+(c?.y||0);
 // Toward where her lines go ashore: pushed far off, another jetty may be nearer.
 const ex=lines.reduce((sum,l)=>sum+l.to.x,0)/lines.length-s.x,ey=lines.reduce((sum,l)=>sum+l.to.y,0)/lines.length-s.y;
 if((cx*ex+cy*ey)/(Math.hypot(ex,ey)||1)<-.2)return 'Strømmen holder båden fra broen';
 return (w.vx*dx+w.vy*dy)/d<-3?'Vinden holder båden fra broen':'Linerne kan ikke trække båden helt ind';
}
function berthLoad(s,c,g,env,frame,dt,pull){
 const b=g.berth;if(!b)return;
 const dock=b.off==null?nearestDock(s,c):null;
 if(b.lines.some(l=>gapTo(s,l.from,l.to)>l.rest+c.length+15)){delete g.berth;return;}
 // Lines that were made fast for her are left as they are.
 if(b.held){for(const l of b.lines)l.tension=tether(s,c,frame,l.from,l.to,l.rest,pull);return;}
 // Where along the quay she stops is settled with the last line.
 if(b.phase==='taking'&&dock?.edge&&!(b.place&&b.made===LINE_ORDER.length))b.place=berthPlace(s,c,g,dock,b.place);
 // Alongside is a hand from the place where the quay or the fenders keep her, or
 // where she touches.
 const q=b.place,off=q?Math.abs((q.x-s.x)*Math.sin(q.theta)-(q.y-s.y)*Math.cos(q.theta)):dock?.distance;
 const lying=dock&&(off<.15||s.ground?.dockId===dock.id&&dock.distance<.6);
 const late=b.time>BERTH_SECONDS,square=lying&&(Math.abs(q?Math.sin(s.theta-q.theta):dock.bowOut)<.015&&Math.abs(s.omega||0)<.006||late);
 // How long a line is with her lying alongside.
 const fitOf=l=>b.place?Math.max(.6,gapTo({...s,...b.place},l.from,l.to)):gapTo(s,l.from,l.to);
 for(const l of b.lines){
  l.tension=tether(s,c,frame,l.from,l.to,l.rest,pull);
  if(b.phase!=='taking'||b.off!=null)continue;
  // The crew hauls in or eases every line until it is as long as it is with her
  // lying alongside, stretch and all: they lead along the quay more than across
  // it, so a hand too much lets her swing out three. Springs only hand-tight.
  const now=gapTo(s,l.from,l.to),fit=fitOf(l);
  if(now<=fit)l.rest=move(l.rest,Math.min(fit,now+.02)-Math.max(0,now-l.rest),.25*dt);
  else if(l.tension<LINE[c.id][1]*(l.breast?1:.1))l.rest=Math.max(.6,Math.min(l.rest,now+.02)-.25*dt);
 }
 if(b.phase==='fast'){
  // Blown or pushed off again, she is no longer made fast alongside.
  if(dock&&dock.distance<1.2)return;
  b.phase='taking';b.time=0;delete b.place;
 }
 // Keels and foil arms knock on a bank rather than rest on it.
 if(s.ground?.contact)b.touch={on:s.ground.dockId?'dock':'bed',left:10};
 else if(b.touch&&(b.touch.left-=dt)<=0)delete b.touch;
 b.reason=late&&dock&&!lying?hindrance(s,env,dock,b.lines,b.touch?.on):null;
 if(dock&&b.made===LINE_ORDER.length&&b.lines.length&&(square||late&&dock.distance<.6)&&overGround(s)<.12){
  b.phase='fast';b.reason=null;
  // The last slack is taken up, and she is belayed with a little play to stir
  // out from the quay: less slack the more a line leads along it.
  const a=root.SailPhysics.axes(s.theta);
  for(const l of b.lines){
   const p=root.SailPhysics.bodyPoint(s,l.from),now=gapTo(s,l.from,l.to);
   l.rest=Math.min(l.rest,Math.max(now,fitOf(l)))+PLAY*c.length*Math.abs((l.to.x-p.x)*a.rx+(l.to.y-p.y)*a.ry)/Math.max(.6,now);
  }
  delete b.place;
 }
}

// ---- Fenders --------------------------------------------------------------
// A fender is a bag of air in a skin of vinyl. Squeezed by the share s of its
// thickness it lies flat over a width of pi/2 * D * s, and the air behind that
// patch has 1-s^2 of its room left, so the pressure climbs like p*V^1.4. With a
// skin that does not stretch this gives the force and energy in the catalogues
// of large pneumatic fenders within a tenth. A vinyl skin does stretch, and
// only STRETCH of the rise is left. With two thirds of its thickness gone it
// bulges out to the sides and pushes no harder. The stretch, the LOSS in the
// skin and that limit, FLAT, are estimates.
const AIR=101325,FILL=15000,STRETCH=.4,LOSS=.4,FLAT=.68;
// The skin gives back less on the way out than it took on the way in, so a
// fender eases a boat off the quay instead of throwing her back.
const RETURN_LOSS=.6;
// What the crew can push with to get a fender down in a narrow gap, in newtons.
const SHOVE=700;
function fenderForce(f,squeeze,closing){
 const s=clamp(squeeze,0,FLAT);
 if(!s)return 0;
 const pressure=FILL+STRETCH*(AIR+FILL)*((1-s*s)**-1.4-1);
 return pressure*Math.PI/2*f.across*(f.length-f.across/3)*s*(1+(closing>0?LOSS:RETURN_LOSS)*clamp(closing/.1,-1,1));
}
// Where they hang: the skin of the hull behind each fender, port side first.
// A fender is hung for its height over the water, so on a hull that lies lower
// on her lifted underside it is made fast that much higher.
const hung=new Map();
function fenderPlaces(c){
 if(!hung.has(c.id)){
  const f=FENDER[c.id],y=c.kind==='motor'&&!c.vee?c.hullCGY:c.deckY*.4+(c.hullLift||0);
  hung.set(c.id,f?[-1,1].flatMap(side=>f.at.map(at=>({x:at*c.length,y,side,beam:root.SailingBoats.sideBeamAt(c,at*c.length)}))):[]);
 }
 return hung.get(c.id);
}
// Presses the fenders against whatever `nearest` finds: a quay, a pile or
// another hull. A fender only works where it hangs. `apply` gets its push.
function fend(s,c,nearest,apply){
 const out=s.gear?.fenders,f=FENDER[c.id];
 if(!f||!(out>.8))return null;
 const P=root.SailPhysics,axis=P.axes(s.theta),r=f.across/2,press=[];let load=0,slide=0,side=0,most=0;
 fenderPlaces(c).forEach((place,i)=>{
  press.push(0);
  // A circle of the fender's own thickness, as far in as the flat fender goes.
  const p={x:place.x,y:place.y,z:place.side*(place.beam-r)},at=P.bodyPoint(s,p),hit=nearest(at,r+f.across);
  if(!hit)return;
  const facing=-place.side*(hit.nx*axis.rx+hit.ny*axis.ry);
  if(facing<.3)return;
  const squeeze=1+(hit.penetration-f.across)/(f.across*facing);
  if(squeeze<=0)return;
  const v=P.pointMotion(s,P.bodyOffset(s,p),axis),vx=v.x-(hit.vx||0),vy=v.y-(hit.vy||0),closing=-(vx*hit.nx+vy*hit.ny);
  let force=fenderForce(f,squeeze,closing);
  if(out<1)force=Math.min(force,SHOVE*(out-.8)/.2);
  press[i]=clamp(squeeze,0,1);load+=force;
  if(force>most){most=force;side=place.side;slide=vx*axis.fx+vy*axis.fy;}
  apply({p,at,place,hit,force,closing});
 });
 return load?{load,side,slide,press}:null;
}
// Another boat's side as a line of short edges, in her own axes.
const outlines=new Map();
function outline(c){
 if(!outlines.has(c.id)){
  const ring=[],at=[-.5,-.42,-.3,-.15,0,.15,.3,.42,.5];
  for(const f of at)ring.push([f*c.length,root.SailingBoats.sideBeamAt(c,f*.98*c.length)]);
  outlines.set(c.id,[...ring,...ring.map(([x,z])=>[x,-z]).reverse()]);
 }
 return outlines.get(c.id);
}
function nearestSide(b,c,at,reach){
 const P=root.SailPhysics,axis=P.axes(b.theta),dx=at.x-b.x,dy=at.y-b.y,x=dx*axis.fx+dy*axis.fy,right=dx*axis.rx+dy*axis.ry,ring=outline(c);let best=null;
 for(const offset of c.hullOffsets||[0]){
  const z=right-offset;let near=Infinity,px=0,pz=0;
  for(let i=0;i<ring.length;i++){
   const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length],ex=bx-ax,ez=bz-az,t=clamp(((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez||1),0,1),d=Math.hypot(x-ax-t*ex,z-az-t*ez);
   if(d<near){near=d;px=ax+t*ex;pz=az+t*ez;}
  }
  const inside=Math.abs(x)<c.length/2&&Math.abs(z)<root.SailingBoats.sideBeamAt(c,x),away=inside?-near:near;
  if(away>=reach||best&&best.away<=away)continue;
  const k=(inside?-1:1)/(near||1),f=near?(x-px)*k:0,r=near?(z-pz)*k:Math.sign(z)||1;
  best={away,f,r,x:px,z:pz+offset,offset};
 }
 if(!best)return null;
 const v=P.pointMotion(b,{f:best.x,r:best.z,up:0},axis);
 return {nx:best.f*axis.fx+best.r*axis.rx,ny:best.f*axis.fy+best.r*axis.ry,penetration:reach-best.away,vx:v.x,vy:v.y,x:best.x,z:best.z,offset:best.offset};
}
// Two boats side by side: the fenders of each push both of them apart. Only
// the speeds change, by equal and opposite pushes at the same spot.
function fendOff(a,ca,b,cb,dt){
 for(const [s,c,o,co] of [[a,ca,b,cb],[b,cb,a,ca]]){
  if(!(s.gear?.fenders>.8)||!FENDER[c.id])continue;
  const P=root.SailPhysics;let total=0,most=null;
  const give=(boat,model,at,fx,fy)=>{
   const mass=model.mass*(boat.massScale||1);boat.vx+=fx*dt/mass;boat.vy+=fy*dt/mass;
   boat.omega+=((at.x-boat.x)*fy-(at.y-boat.y)*fx)*dt/model.yawInertia;
  };
  const found=fend(s,c,(at,reach)=>nearestSide(o,co,at,reach),({at,place,hit,force,closing})=>{
   total+=force;if(!most||force>most.force)most={force,closing,place,hit};
   give(s,c,at,force*hit.nx,force*hit.ny);give(o,co,at,-force*hit.nx,-force*hit.ny);
  });
  if(!found)continue;
  s.ground={...s.ground,fenders:found};
  const {place,hit,closing}=most,own=P.axes(s.theta),his=P.axes(o.theta);
  const mark=(boat,model,x,side,nx,ny,axis)=>knock(boat,model,{against:'boat',hull:false,work:0,force:total,closing,x,z:0,side,nx,ny,across:nx*axis.rx+ny*axis.ry,slide:found.slide},dt);
  mark(s,c,place.x,place.side,hit.nx,hit.ny,own);mark(o,co,hit.x,Math.sign(hit.z)||1,-hit.nx,-hit.ny,his);
 }
}

// ---- Knocks and scratches --------------------------------------------------
// The energy in joules that leaves a mark in the side: the light laminate of
// the dinghies takes least, and the ferry's strake is made for it. These are
// estimates. Drop tests on thin glass laminate mark it from some ten joules,
// with a much smaller thing than a quay. The RIB has none: her tubes give.
const MARK=root.SailingBoatCards.table('mark'),MOST_MARKS=10,APART=.6;
// Writes down that she touched something. `hit` tells what, where along the
// hull, how fast it closed, the force and the work done on the hull itself.
// It costs nothing until she touches, and it stays with the boat.
function knock(s,c,hit,dt){
 const now=s.time,soft=!hit.work&&!hit.hull,mass=c.mass*(s.massScale||1);
 const t=s.touch??={n:0,at:-9,hull:-9,energy:0,load:0,slide:0,last:null,marks:[]};
 const since=now-(soft?t.at:t.hull);
 if(!t.last||since>APART||since<0){
  // The part of her weight that is behind a blow this far from the middle.
  const arm=hit.x*Math.abs(hit.across),behind=1/(1/mass+arm*arm/c.yawInertia);
  t.n++;t.energy=0;t.last={soft,against:hit.against,side:hit.side,x:hit.x,speed:Math.max(0,hit.closing),energy:.5*behind*hit.closing**2,mass,force:0,kick:0,nx:hit.nx,ny:hit.ny,marked:false};
 }
 const l=t.last;
 // For the sound and the spray: which part of her, what it is made of, and where.
 if(hit.part&&hit.force>=l.force){l.part=hit.part;l.material=hit.material;l.at=hit.at;}
 t.energy=t.energy*Math.exp(-(now-t.at)/.5)+hit.work;
 t.load=hit.force/mass;t.slide=Math.abs(hit.slide);
 l.kick+=hit.force/mass*dt;l.force=Math.max(l.force,hit.force);
 t.at=now;if(soft)return t;
 t.hull=now;
 // A pile is narrower than a quay, and bites with half the energy.
 const thin=hit.thin??hit.against==='pile',need=MARK[c.id]*(thin?.5:1),z=hit.z||0,near=t.marks.find(m=>m.side===hit.side&&m.z===z&&Math.abs(hit.x-m.x)<m.length/2+.25);
 if(t.energy>need&&(!hit.part||hit.part==='hull')){
  const deep=clamp(Math.sqrt(t.energy/need)/6,.15,1),length=(thin?.1+.2*deep:.2+.7*deep)*Math.sqrt(c.length/10);
  if(!near){
   if(t.marks.length>=MOST_MARKS)t.marks.splice(t.marks.reduce((least,m,i,all)=>m.deep<all[least].deep?i:least,0),1);
   t.marks.push({x:hit.x,z,side:hit.side,length,deep});
  }else if(deep>near.deep){near.deep=deep;stretch(near,hit.x,length);}
  l.marked=true;
 }
 // Pressed hard and sliding along, she draws the scratch out.
 if(near&&hit.force>.04*mass*9.81&&t.slide>.03){stretch(near,hit.x,near.length*.5);}
 return t;
}
function stretch(mark,x,length){
 const from=Math.min(mark.x-mark.length/2,x-length/2),to=Math.max(mark.x+mark.length/2,x+length/2);
 mark.x=(from+to)/2;mark.length=to-from;
}

// ---- Loads on the boat ----------------------------------------------------
function load(s,c,a,env,dt,other){
 const g=s.gear;if(!g)return other;
 const P=root.SailPhysics,out=other?{...other}:{forward:0,side:0,vertical:0,roll:0,pitch:0,yaw:0};
 const add=(point,forward,side,up=0)=>{
  const m=P.forceMoment(s,point,forward,side,up);
  out.forward+=forward;out.side+=side;out.vertical+=up;out.roll+=m.roll;out.pitch+=m.pitch;out.yaw+=m.yaw;
 };
 const pull=(point,x,y,z)=>add(point,x*a.fx+y*a.fy,x*a.rx+y*a.ry,z);
 anchorLoad(s,c,g,a,dt,pull);mooringLoad(s,c,g,a,dt,pull);berthLoad(s,c,g,env,a,dt,pull);
 // A tube on a rope astern: its own state and forces are in tube.js.
 if(has(c,'tube')&&(g.ask?.tube||g.tube))root.SailingTube?.step(s,c,g,g.ask||{},a,dt,pull,env);
 if(g.engine){
  const e=g.engine,p=ENGINE[c.id],u=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy;
  root.SailingPowerboat?.jolt(e,c,out,dt);
  const screw=root.SailingFerry.propeller(p,c.waterDensity,e.shaft*(root.SailingPowerboat?.revsOf(c)??1),u);
  // Ventilated or out of the water it only spins.
  const depth=P.waterContact(s,p.position,env).depth,wet=smooth(.02,.3,depth),J=root.SailingPowerboat;
  if(J){
   e.under=J.dipped(depth,p.diameter/2);e.exhaust=J.dipped(depth+P.bodyOffset(s,p.position).up-P.bodyOffset(s,EXHAUST[c.id]).up,.06);
   e.shown=J.counter(e.rpm*(1+.06*(1-e.under)*smooth(.1,.4,Math.abs(e.shaft))),p.maxRpm*1.06,s.time);
  }
  e.thrust=screw.thrust*wet;e.wash=screw.wash*p.race*wet;
  const still=1-smooth(.05,.3,Math.abs(e.shaft));
  // The tunnel sucks less the faster the water runs past it, and nothing in air.
  // A boat without a bow thruster (the 12 Metre) has none to push.
  const b=p.bow,push=b?(e.bow||0)*b.thrust:0;
  e.bowForce=push?push*(1-.6*smooth(0,2.6,Math.abs(u)))*smooth(0,.16,-P.bodyPoint(s,b.position).z):0;
  if(e.bowForce)add(b.position,0,e.bowForce);
  add(p.position,e.thrust-(p.idleDrag*still+(u<0?p.sternDrag:0))*u*Math.abs(u),-(e.shaft<0?p.walkAstern:p.walkAhead)*Math.abs(e.thrust));
 }
 // The topsides catch the wind on every boat (hullWindage). Lying still or
 // motoring, the cruiser's deckhouse and sprayhood count as well; while sailing
 // that drag is already part of the tuned sail balance.
 if(g.lying&&c.id==='yacht'){
  const w=s.wind||{},wx=(w.vx||0)-s.vx,wy=(w.vy||0)-s.vy,f=wx*a.fx+wy*a.fy,r=wx*a.rx+wy*a.ry;
  add({x:-.02*c.length,y:c.deckY*1.3,z:0},.5*c.airDensity*Math.hypot(f,r)*g.lying*2.5*f,0);
 }
 return out;
}
// How much of the race the rudder meets. The panel and the foam keep the wash
// itself, so this is the blade's share alone. The cruiser's deep spade stands
// in the whole jet: about half its speed reaches the blade, so a short burst
// with the wheel over throws her stern before she gathers way.
const race=s=>(s.gear?.engine?.wash||0)*(ENGINE[s.boatId]?.rudderRace??1);

// ---- Reading --------------------------------------------------------------
function anchorLine(s,c,a){
 const P=root.SailPhysics,bow=P.bodyPoint(s,bowPoint(c)),top={x:bow.x,y:bow.y,height:bow.z};
 if(a.fall!=null){
  const down=a.phase==='dropping'?a.fall:Math.sqrt(Math.max(0,a.fall*a.fall-(a.x-bow.x)**2-(a.y-bow.y)**2));
  return [{x:a.x,y:a.y,height:Math.max(a.bed,bow.z-down)},top];
 }
 const k=ANCHOR[c.id],X=Math.hypot(bow.x-a.x,bow.y-a.y),height=bow.z-a.bed,r=catenary(k,a.rode,height,X);
 const at=(d,h)=>({x:a.x+(X?(bow.x-a.x)/X:0)*d,y:a.y+(X?(bow.y-a.y)/X:0)*d,height:a.bed+h});
 const points=[at(0,0)];
 if(!r.H){points.push(at(Math.max(0,X-.4),0));for(let i=1;i<5;i++)points.push(at(Math.max(0,X-.4)+Math.min(X,.4)*i/5,height*i/5));}
 else{
  const raw=[];hang(k,a.rode,r.H,r.q,raw);
  if(r.q<1)points.push(at((1-r.q)*a.rode,0));
  for(const [d,h] of raw)points.push(at(d,h));
  points.pop();
 }
 points.push(top);return points;
}
// The ferry's two lines ashore. The berth itself holds her in the physics, so
// this is what they look like: made up with a little slack for the load she has
// on board, they lift as she drifts off and hang as she comes back.
function sternLines(s,c,id){
 const b=root.SailingFerry.berths(c.id).find(b=>b.id===id);if(!b)return [];
 const lying={...s,x:b.x,y:b.y,theta:b.heading},lines=[];
 for(const q of world()?.mooringsNear?.(b.x,b.y)||[]){
  const side=(c.carFerry&&q.carFerry)||q.ferry;if(!side||Math.hypot(q.x-b.x,q.y-b.y)>=c.length)continue;
  const from={...c.mooringPost,z:side*c.mooringPost.z};
  lines.push({from,to:{x:q.x,y:q.y,height:q.height},tension:0,sag:lineSag(c,gapTo(lying,from,q)+.05,gapTo(s,from,q))});
 }
 return lines;
}
function read(s,env){
 const P=root.SailPhysics,c=config(s),g=s.gear||{},a=g.anchor,near=has(c,'mooring')?nearestBuoy(s,c):null;
 const m=g.mooring,b=g.berth,moored=s.motor?.moored,dock=b||!has(c,'berth')?null:nearestDock(s,c);
 const kind=a&&a.fall==null?BOTTOM[a.bottom]:null,p=g.pilot,e=g.engine;
 return {
  board:g.board??1,rudderDown:g.rudderDown??1,
  anchor:a?{phase:a.phase,stage:anchorStage(a),tight:a.fall==null?a.tight??0:1,run:a.run??0,uplift:a.uplift??0,x:a.x,y:a.y,depth:-a.bed,rode:a.rode,wanted:a.wanted??0,
   // Rode to the depth counted from the bow roller, as a sailor reckons it.
   scope:a.fall==null?a.rode/Math.max(.2,P.bodyPoint(s,bowPoint(c)).z-a.bed):0,holding:a.phase==='down'&&!a.dragging&&!(a.speed>.02),
   dragging:a.dragging,load:a.load,capacity:a.capacity,bottom:a.bottom,bottomName:kind?.name??'',set:a.set,line:anchorLine(s,c,a)}
   :{phase:'stowed',stage:'stowed',tight:0,run:0,uplift:0,x:s.x,y:s.y,depth:s.ground?.depth??-bedAt(s.x,s.y),rode:0,wanted:0,holding:false,dragging:false,load:0,capacity:0,bottom:'',bottomName:'',set:0,line:[]},
  release:!!g.ask?.release&&has(c,'release'),balance:g.ask?.balance===true,
  heaveTo:{on:!!g.hove?.on,settled:!!g.hove?.on&&g.hove.settled,back:g.hove?.back??0},
  vang:g.vang??VANG,traveller:g.traveller??0,
  preventer:{on:!!g.preventer,load:g.preventer?.load??0},
  pilot:{mode:p&&!p.dropped?p.mode:'off',value:p?.value??0,steer:p?.steer??0,dropped:p?.dropped??null},
  mooring:{phase:m?'fast':'free',buoy:m?.buoy??near?.id??null,distance:near?.distance??Infinity,load:m?.tension??0},
  engine:{order:e?.order??0,rpm:e?.rpm??0,shown:e?.shown??e?.rpm??0,under:e?.under??1,exhaust:e?.exhaust??0,thrust:e?.thrust??0,wash:e?.wash??0,shaft:e?.shaft??0,bow:e?.bow??0,bowForce:e?.bowForce??0},
  furl:g.furl??0,
  berth:b?{phase:b.phase,name:b.name,distance:b.phase==='fast'?0:nearestDock(s,c)?.distance??Infinity,reason:b.reason??'',lines:b.lines.map(l=>({from:{...l.from},to:{...l.to},cleat:l.cleat&&{...l.cleat},tension:l.tension,sag:lineSag(c,l.rest,gapTo(s,l.from,l.to))}))}
   :{phase:moored?'fast':'free',name:moored?root.SailingFerry.nameOf(moored):dock?portName(dock.x,dock.y):'',distance:moored?0:dock?.distance??Infinity,reason:'',lines:moored?sternLines(s,c,moored):[]},
  fenders:{out:g.fenders??0,load:s.ground?.fenders?.load??0,side:s.ground?.fenders?.side??0,jammed:!!g.ask?.fenders&&g.fenders>=.97&&g.fenders<1,slide:s.ground?.fenders?.slide??0,press:s.ground?.fenders?.press??[]},
  tube:root.SailingTube?.read(s)??null,
  ballast:g.ballast??0,surf:g.surf??0,wedge:g.wedge??0
 };
}
root.SailingGear={holdFast,list,has:(id,name)=>has(config(id),name),available,read,buoys,sanitize,orders,prepare,load,race,boardModel,rudderModel,lifted,rightingGrip,leech,
 boomLimit,boomStop,boomTorque,jibAngle,furledPoint,furledBag,furledShape,fend,fendOff,fenderForce,fenderPlaces,knock,FENDER,MARK,bottomAt,catenary,angleHold,nearestDock,bowPoint,ANCHOR,LINE_SPEED,BOTTOM,ENGINE,LIMIT,VANG};
});
