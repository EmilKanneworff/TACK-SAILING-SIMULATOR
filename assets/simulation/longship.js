/* Langskibet: a Viking longship with one square sail and sixty oars. SI metres
 * and kilograms. Length, beam, draught, displacement, sail area and the number
 * of oars are the published ones of the reconstruction she is modelled on, the
 * Skuldelev 2 warship rebuilt at Roskilde: 29.3 x 3.8 m, 0.95 m, 25 t, 112 m2
 * and 60 oars (vikingeskibsmuseet.dk). Under sail she makes 6 to 8 knots and
 * about 17 at most in a hard wind; under oars 2.5 knots, 4.2 at a sprint.
 * Lines, weights and drag are estimates set so that she makes those speeds.
 *
 * This file holds what is only hers: the numbers, the square sail on its yard,
 * which cannot be braced in as close as a fore-and-aft sail, and the oars. All
 * other forces are the common ones in physics.js.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

// The oars: thirty a side along the open hull, from just behind the bow to
// just before the steering oar, with one rower to each.
const OARS={each:30,from:-11.6,to:11.9,length:5.4,loom:1.35,port:.38};
// The stroke: strokes a minute the cox can call, how far the blade travels in
// the water, and the pull of one rower on his oar handle in newtons.
const STROKE={slow:14,cruise:22,sprint:32,pull:190,catch:.18,blade:.11,blade0:.69,sprintPull:2.4,sprintBlade:.12};

// Water over the rail, in cubic metres. The rail runs `reach` metres fore and
// aft of amidships. The sea laps in, over it and through the oar ports, when
// the still surface is within `lip` metres of it, from about 26 degrees of
// heel; each metre then lets in `weir` * depth^1.5 a second. The crew bail `bail` a second, and
// with `capacity` aboard she is full. Gameplay figures, set so that she must
// be eased or she fills in about half a minute.
const SWAMP={reach:10,stations:5,lip:.23,weir:.2,bail:.2,capacity:20};
function flood(s,c,env,dt){
 const k=c.swamp,P=root.SailPhysics;let water=s.bilge||0;
 if(s.recovering){s.bilge=water<.05?0:water*Math.exp(-dt/.8);s.shipping=0;return s.bilge;}
 // Lost under them, she stays full until she is put right.
 if(s.swamped&&s.capsized){s.shipping=0;return water;}
 const lee=Math.sign(P.wrap(s.heel))||1,piece=2*k.reach/k.stations;let inflow=0;
 for(let i=0;i<k.stations;i++){
  const x=-k.reach+piece*(i+.5),depth=P.waterContact(s,{x,y:c.deckY,z:lee*root.SailingBoats.halfBeamAt(c,x)},env).depth+k.lip;
  if(depth>0)inflow+=k.weir*piece*Math.pow(depth,1.5);
 }
 s.shipping=inflow;
 return s.bilge=clamp(water+(inflow-k.bail)*dt,0,k.capacity);
}

const config=()=>({
 kind:'keelboat',shortName:'Langskibet',length:29.3,referenceWaterline:28.0,beam:3.8,hullDepth:1.65,hullLift:.121,deckY:.95,rocker:.55,chinePower:3.2,courseScale:6,
 // Long and lean, full only for a third of her length, with high fine ends.
 shape:[[-.50,.03],[-.46,.30],[-.38,.62],[-.24,.90],[-.08,1],[.08,1],[.24,.90],[.38,.62],[.46,.30],[.50,.03]],
 // Shell 8.5 t of oak, 6 t of stone ballast low down, oars, chests and gear,
 // mast, yard and sail, and sixty-five people aboard: 25 t in all. Most of
 // them sit at the oars on both sides and count as fixed weight; the dozen
 // who can move up to windward are the crew mass that shifts.
 hullMass:8500,rigMass:1100,equipmentMass:7100,equipmentCGX:0,equipmentCGY:.75,ballastMass:6000,crewMass:1000,hullCGX:0,hullCGY:.05,rigCGY:6.0,
 ballastX:0,ballastY:-.55,ballastVolume:2.2,keelBottomY:-.95,keelTopY:-.62,keelChord:20,keelArea:5.6,
 // One square sail of 112 m2, 11 m on the yard and 10.2 m deep, hoisted on a
 // mast amidships. It draws well from abeam to dead downwind, and poorly close
 // to the wind: the yard cannot be braced in further than about 30 degrees.
 sailArea:112,mainArea:112,squareSail:true,mastX:.6,mastTop:13.0,boomY:1.7,boomLength:11.0,sailLuff:10.2,
 sailCPChord:1.0,sailCPHeight:6.9,mainCPX:.6,mainCPHeight:6.9,
 sailLiftSlope:3.6,sailCLMax:1.30,sailProfileCD:.085,sailInducedCD:.30,sailPlateCD:1.35,stallStart:20*D,stallEnd:38*D,camber:.12,baseTwist:4*D,
 pressureTwist:18*D,pressureFlattening:.2,pressureTwistFrom:60,pressureTwistFull:200,sailFloggingCD:.05,
 boomMin:30*D,boomMax:88*D,boomInertia:900,boomDamping:2600,boomSwingRate:.8,
 sheetRate:.11,sheetCurve:.8,sheetReleaseRate:.25,sheetReleaseKeyRate:.55,sheetRunFactor:2,
 mastDragArea:2.0,railDragArea:1.4,broachYaw:.004,
 // A long, shallow keel and the hull itself hold her against the wind; she
 // makes plain leeway on a beat.
 daggerArea:5.6,daggerDepth:.45,daggerCPY:-.70,daggerChord:20,daggerX:0,keelDownwash:.35,
 // The steering oar hangs over the starboard quarter.
 rudderArea:1.4,rudderDepth:2.1,rudderRootY:.1,rudderChord:.42,rudderX:-12.9,rudderOffsets:[1.62],sideRudder:true,
 helmInitialFraction:.30,helmGrowthSeconds:.55,helmSpeedReference:2.6,helmMinimumFraction:.70,rudderMax:32*D,rudderRate:.7,rudderCenterRate:.6,
 yawInertia:1.35e6,rollInertia:3.4e4,pitchInertia:1.4e6,
 // Wave resistance in thousandths of the weight, from Froude .125 in steps of
 // .025. A slender hull of length/volume 10 makes little wave below hull speed.
 residuary:[.02,.04,.08,.15,.27,.46,.75,1.15,1.7,2.5,3.8,6.3,10.5,15.8,21.0,25.7,29.6,32.8,35.4,37.6,39.4,41.0,42.4,43.6],hullWaveHeelDrag:2.0,
 hullLateralLinear:900,hullCrossflowCD:.9,yawLinearDamping:2e4,yawQuadraticDamping:4e4,rollDamping:6.5e4,
 cockpitMinX:-12,cockpitMaxX:12,cockpitHalfWidth:.9,cockpitFloorY:.25,cockpitRadius:.3,crewX:0,crewOffsets:[-5,5],crewStepsAft:[0,.2],crewStepsFore:[0,.2],crewForeAftRange:.2,crewHikingInset:.2,crewHikingLean:.12,crewFloatVolume:5,
 hydroNx:20,hydroNz:8,hydroNy:5,mastFloatVolume:.2,rigDragLinear:200,rigDragQuadratic:140,rigRollDamping:2.0e4,rigPitchDamping:6e4,rigYawDamping:2.5e4,capsizeAngle:60*D,
 // Going about takes her about a minute and costs most of her way, and in light
 // air she hangs long in the wind. The replicas tack, though in hard weather
 // their crews often wore them round instead. The steering oar's area and the
 // small damping in yaw (the hull's own strips resist the turn) give that.
 ironsSpeed:1.1,ironsYawAcceleration:.006,ironsMaxYawRate:2.5*D,
 oars:OARS,stroke:STROKE,
 // She is open: with the lee rail under, the sea comes aboard. See `flood`.
 swamp:SWAMP,
 flotationVolume:60,color:'#6b4a2b'
});

/* Rowing. The cox calls a stroke rate; the rowers pull together. Each stroke
 * is a catch, a drive through the water and a recovery in the air, and only
 * the drive gives way. The faster the rate and the faster she already goes,
 * the less each stroke adds. The crew tire at a sprint and recover slowly at a
 * steady pace. Returns the push along the keel in newtons. */
function row(s,c,ask,dt,way){
 const r=s.oars??={rate:0,phase:0,out:0,fresh:1,stroke:0,blade:0,order:0,back:0};
 // Astern they back water: the same stroke the other way, and weaker.
 // With no way ordered, Q and E still turn her on the spot: one side pulls
 // and the other backs, at an easy stroke.
 const order=clamp(Number.isFinite(ask?.rate)?ask.rate:0,-1,1),turn=clamp(Number.isFinite(ask?.turn)?ask.turn:0,-1,1);
 const spin=Math.abs(order)<.03&&Math.abs(turn)>.05,want=spin?.35*Math.abs(turn):Math.abs(order),out=ask?.out??want>0;
 r.order=order;r.spin=spin;if(Math.abs(order)>=.03)r.back=order<0?1:0;
 // Oars go out, or in, over three seconds, and only pull once they are out.
 r.out=clamp(r.out+(out?1:-1)*dt/3,0,1);
 const k=c.stroke,spm=want>.03?mix(k.slow,k.sprint,want):0;
 r.rate=r.rate+(spm-r.rate)*(1-Math.exp(-dt/2.5));
 r.phase=(r.phase+dt*r.rate/60)%1;
 // The drive is the first 40 per cent of the stroke.
 const drive=r.phase<.4?Math.sin(Math.PI*r.phase/.4):0;r.blade=drive*r.out;
 // Tiredness: hard work above a cruising rate, rest below it.
 const work=smooth(k.cruise,k.sprint,r.rate);r.fresh=clamp(r.fresh+dt*(work>0?-work/240:(1-r.rate/k.cruise)/300+.0008),.25,1);
 // The blade can only hold water while it moves aft faster than she moves
 // ahead. A faster stroke draws it through faster; tired arms draw it slower.
 // Near that speed nearly all of the stroke is slip, and the push fades.
 const ahead=r.back&&!spin?-1:1,blade=Math.max(.3,k.blade*r.rate-k.blade0+k.sprintBlade*Math.max(0,r.rate-k.cruise))*mix(.75,1,r.fresh),slip=Math.max(0,1-Math.max(0,way*ahead)/(spin?blade*3:ahead<0?blade*.5:blade));
 const n=OARS.each*2,push=n*k.pull*(OARS.loom/(OARS.length-OARS.loom))*drive*r.out*r.fresh*slip*mix(.85,k.sprintPull,smooth(k.cruise-4,k.sprint,r.rate));
 r.stroke=push*(ahead<0?-.6:1);return r.stroke;
}

/* The oars as a load on the hull, in the form physics.js adds up. `turn` backs
 * the oars on one side and pulls harder on the other, to turn her on the spot. */
function load(s,c,a,ask,dt,other,env){
 const P=root.SailPhysics,out=other?{...other}:{forward:0,side:0,vertical:0,roll:0,pitch:0,yaw:0};
 // Without an order of its own it takes the one given at the lever.
 const g=s.gear?.oars;ask??=g?{out:true,rate:g.order,turn:g.turn}:{out:false,rate:0,turn:0};
 const way=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,push=row(s,c,ask,dt,way),r=s.oars;
 const turn=clamp(Number.isFinite(ask?.turn)?ask.turn:r.turn||0,-1,1);r.turn=turn;
 // Out in the water the blades also hold her: a drag on each loom in the water.
 const held=r.out*(1-r.blade)*OARS.each*2*1.2*way*Math.abs(way)*.6;
 const add=(point,forward,side,up=0)=>{const m=P.forceMoment(s,point,forward,side,up);out.forward+=forward;out.side+=side;out.vertical+=up;out.roll+=m.roll;out.pitch+=m.pitch;out.yaw+=m.yaw;};
 for(const side of [-1,1]){
  // Q turns her bow to starboard, as the bow thruster does on the others.
  const share=r.spin?-side*Math.sign(turn):.5*(1-side*turn*2.6);
  add({x:0,y:.4,z:side*(c.beam/2+1.6)},push*share-held/2,0);
 }
 // The water aboard is dead weight low in the hull, and it runs to the low side.
 const water=flood(s,c,env,dt);
 if(water>0){
  const level=water/(c.cockpit.maxX-c.cockpit.minX)/(2*c.cockpit.halfWidth);
  add({x:0,y:c.cockpit.floorY+level/2,z:.6*c.cockpit.halfWidth*clamp(P.wrap(s.heel)/(20*D),-1,1)},0,0,-water*c.waterDensity*c.gravity);
 }
 return out;
}

root.SailingLongship={config,OARS,SWAMP,STROKE,row,load,flood};
});
