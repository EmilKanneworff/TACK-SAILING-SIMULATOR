/* What the eye sees of an engine: it rocks on its mounts when the gear bites,
 * and trembles with the revs. Only the drawing moves. Nothing here touches the
 * boat's state. */
(function(global){
'use strict';
const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// shift: sideways travel, m. roll: rocking, rad. kick: lean on the mount when a
// gear bites, rad. order: visible shakes a turn. A screen shows 60 pictures a
// second, so nothing faster than 23 a second is asked for.
const LOOK={
 gummi:{shift:.0045,roll:.017,kick:.13,order:1,idle:900,fast:3200},
 // Her own shake is 15 % less than the rest: the owner liked it so (29 Dec).
 rib:{shift:.0028*.85,roll:.009*.85,kick:.095,order:1,idle:650,fast:3000},
 jetski:{shift:.0012,roll:.009,kick:0,order:.8,idle:1600,fast:4500},
 mahogni:{shift:.0012,roll:.0032,kick:.012,order:.5,idle:650,fast:2500,lumpy:.6},
 speedboat:{shift:.0024,roll:.007,kick:.085,order:1,idle:650,fast:3000},
 wakeboard:{shift:.0014,roll:.0034,kick:.012,order:.5,idle:650,fast:3000,lumpy:.5},
 racerkat:{shift:.0020,roll:.0026,kick:.012,order:.5,idle:650,fast:3000,lumpy:.6},
 minijet:{shift:.0012,roll:.009,kick:0,order:.8,idle:1600,fast:4500},
 ferry:{shift:.0035,roll:.0012,kick:.007,order:.75,idle:650,fast:1800}
};
// The owner asked for 15 % less than first shown (28 Dec).
const SHAKE=.85;
const now={x:0,y:0,z:0,roll:0,pitch:0};
// The clunk seen in the hull: a short nod along her length, rad at its most.
// Every boat with a gearbox has a line here.
const NOD={rib:.007,gummi:.008,mahogni:.010,speedboat:.008,racerkat:.007,wakeboard:.009,ferry:.0025,faaborg3:.0025,yacht:.006,dinghy:.008,'12metre':.004};
// A boat card may bring her own (boat-cards.js).
Object.assign(LOOK,global.SailingBoatCards?.table('shake'));Object.assign(NOD,global.SailingBoatCards?.table('nod'));
// The tremble at these revs. It is strongest at idle and a third as much under way.
function buzz(look,time,rpm,i=0,key,kind){
 const level=rpm>200?1-.65*smooth(look.idle*1.3,look.fast,rpm):0,f=clamp(rpm/60*look.order,4,23)*TAU,p=time*f*(i?1.031:1)+i*2.1;
 // An uneven idle: every other beat a little weaker, as a big V8 rocks.
 const uneven=1+(look.lumpy||0)*Math.sin(p*.5+1.3*Math.sin(time*2.3+i));
 const a=SHAKE*level*uneven,s=Math.sin(p),c=Math.sin(p*1.37+1.1);
 now.x=a*look.shift*.5*c;now.y=a*look.shift*s;now.z=a*look.shift*.7*Math.sin(p*.93+2.4);
 now.roll=a*look.roll*s;now.pitch=a*look.roll*.45*c;
 // The key at work: the jerks come from the same timeline as the sound.
 const j=key?SHAKE*global.TackIgnition.jerk(kind,key,i):0;
 if(j){now.x+=1.6*look.shift*j;now.y+=3*look.shift*j;now.z+=1.2*look.shift*j;now.roll+=2.4*look.roll*j;now.pitch+=1.4*look.roll*j;}
 return now;
}
// 0 to about ±1: the swing after a gear has bitten, dead within a second.
function swing(kick){
 if(!kick||kick.age>1)return 0;
 return .85*clamp(kick.way,-1.8,1.8)*Math.exp(-kick.age/.17)*Math.sin(TAU*4.2*kick.age)/.72;
}
// An outboard or a drive leg: `engine` has a `tilt` group on its hinge and a
// `steer` group below it. Ahead, the propeller pulls the leg forward.
function outboard(id,s,engine,i,trim,rpm){
 const look=LOOK[id]||LOOK.rib,home=engine.home??=engine.steer.position.clone(),b=buzz(look,s.time,rpm,i,s.motor?.key,global.TackIgnition?.kindOf(id));
 const w=swing(s.motor?.kick);
 engine.tilt.rotation.z=-trim+look.kick*w;
 // The whole engine also jerks on its clamps.
 engine.steer.position.set(home.x+b.x+.012*w,home.y+b.y,home.z+b.z);
 engine.steer.rotation.x=b.roll;engine.steer.rotation.z=b.pitch;
}
// The hull of a boat with the engine inside. Seen through the skipper's own
// eyes the view hangs on the hull, so it is not rolled then.
function hull(id,scene,s,rpm){
 const look=LOOK[id]||LOOK.jetski,b=buzz(look,s.time,rpm,0,s.motor?.key,global.TackIgnition?.kindOf(id)),own=scene.cameraMode===global.SailingSettings?.FIRST_PERSON_CAMERA;
 scene.hull.position.y=b.y;
 if(!own)scene.hull.rotation.x+=b.roll+look.kick*swing(s.motor?.kick);
 return b;
}
// Drawn on top of the jolt the physics gives her. Ahead her bow lifts first.
// The skipper's own eyes hang on the hull, so their view is left alone.
function nod(scene,s){
 const size=NOD[s.boatId],w=size?swing(s.motor?.kick??s.gear?.engine?.kick):0;
 if(w&&scene.cameraMode!==global.SailingSettings?.FIRST_PERSON_CAMERA)scene.hull.rotation.z+=size*w;
}
// A lever thrown into gear: it jumps a notch as the box takes hold.
const notch=(order,gear)=>.8*order+.2*Math.sign(gear);
// A sailing boat's small diesel, felt through her hull as it starts and stops.
function aux(scene,s){
 nod(scene,s);
 const key=s.gear?.engine?.key,node=scene.hull,home=node.userData.restY??=node.position.y,j=key?global.TackIgnition.jerk('aux',key,0):0;
 node.position.y=home+.006*j;if(j)node.rotation.x+=.007*j;
}
// With the engines on the transom the hull only answers while the key is at work.
function rock(scene,s){
 nod(scene,s);
 const kind=global.TackIgnition.kindOf(s.boatId);
 if(!global.SailingBoats.get(s.boatId).keyRocks)return;
 const node=scene.hull,home=node.userData.restY??=node.position.y,j=s.motor?.key?global.TackIgnition.jerk(kind,s.motor.key,0):0;
 node.position.y=home+.005*j;if(j&&scene.cameraMode!==global.SailingSettings?.FIRST_PERSON_CAMERA)node.rotation.x+=.006*j;
}
global.TackShake={LOOK,NOD,buzz,swing,outboard,hull,nod,notch,aux,rock};
})(globalThis);
