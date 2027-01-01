/* Lines and weights of the powerboats. SI units, x forward, y up from the
 * waterline at rest, z to starboard.
 * RIB 600: length 9.45 m, beam 2.70 m, twin 300 hp outboards and about 2300 kg
 * under way are published for the boat she is modelled on. Deadrise, tube
 * size, centre of gravity and the split of the weights are estimates.
 * Jetski 320: length 3.66 m, beam 1.19 m, 367 kg dry and 320 hp are published
 * for the craft she is modelled on. Lines, pump and centre of gravity are
 * estimates.
 * Mahogni V12: length 8.45 m, beam 2.60 m, draught 0.60 m, about 2800 kg, twin
 * 220 hp V8 engines on shafts, 40 knots and a cruise of 32 are published for
 * the boat she is modelled on. Deadrise, propellers, gears, rudders and the
 * split of the weights are estimates.
 * Gummibåd 380: length 3.76 m, beam 1.70 m, tubes of 0.44 m, an inner floor of
 * 2.62 x 0.80 m, 48 kg and 20 hp at most are published for the boat she is
 * modelled on (Honda's leaflet). Her aluminium floor, the keel, the engine of
 * 45 kg with its tiller and the split of the weights are estimates.
 * Windsurfer: board 2.20 x 0.95 m, 196 litres, 11.25 kg, an 8 m² sail and a mast
 * of about 4.9 m are published for the class she is modelled on. Lines, fin and
 * the other sails are estimates.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// A fair line through a few drawn points: a monotone cubic, read by position.
function line(points){
 const n=points.length,slope=[],tangent=[];
 for(let i=0;i<n-1;i++)slope.push((points[i+1][1]-points[i][1])/(points[i+1][0]-points[i][0]));
 for(let i=0;i<n;i++){
  const a=slope[i-1],b=slope[i];
  tangent.push(a==null?b:b==null?a:a*b<=0?0:2*a*b/(a+b));
 }
 return x=>{
  const q=clamp(x,points[0][0],points[n-1][0]);
  let i=1;while(i<n-1&&q>points[i][0])i++;
  const [x0,y0]=points[i-1],[x1,y1]=points[i],w=x1-x0,t=(q-x0)/w,u=t*t,v=u*t;
  return (2*v-3*u+1)*y0+(v-2*u+t)*w*tangent[i-1]+(3*u-2*v)*y1+(v-u)*w*tangent[i];
 };
}
const RIB={
 transom:-4.20,stem:4.45,
 // The V-bottom: keel, chine height and chine half-beam. 24 degrees aft.
 keel:line([[-4.2,-.50],[0,-.50],[1.6,-.47],[2.8,-.33],[3.6,-.08],[4.15,.28],[4.45,.58]]),
 chineY:line([[-4.2,-.075],[-1,-.065],[1,-.03],[2.4,.07],[3.4,.22],[4.1,.42],[4.45,.58]]),
 chineZ:line([[-4.2,.96],[-1,.98],[1,.94],[2.4,.78],[3.4,.50],[4.1,.20],[4.45,.02]]),
 // The tubes run past the transom and end in cones.
 tube:{aft:-4.72,bow:4.45,
  y:line([[-4.72,.30],[0,.32],[2,.40],[3.4,.54],[4.45,.68]]),
  z:line([[-4.72,1.08],[1,1.08],[2.4,.94],[3.4,.68],[4.1,.36],[4.45,0]]),
  radius:line([[-4.72,.05],[-4.45,.17],[-4.1,.27],[2.4,.27],[4.45,.26]])}
};
const JET={
 transom:-1.76,stem:1.86,
 // A V-bottom of 23 degrees that runs flat aft, with a hard chine.
 keel:line([[-1.76,-.27],[0,-.27],[.6,-.26],[1.1,-.20],[1.5,-.07],[1.72,.07],[1.86,.20]]),
 chineY:line([[-1.76,-.055],[-.5,-.05],[.4,-.03],[1,.03],[1.45,.11],[1.86,.21]]),
 chineZ:line([[-1.76,.49],[-.5,.51],[.4,.48],[1,.36],[1.45,.19],[1.86,.02]])
};
const MAHOGANY={
 transom:-4.15,stem:4.30,
 // A sharp forefoot that runs out to a shallow V of 12 degrees at the transom.
 keel:line([[-4.15,-.335],[-2,-.375],[0,-.405],[1.3,-.41],[2.3,-.35],[3.1,-.18],[3.7,.12],[4.08,.50],[4.30,.90]]),
 chineY:line([[-4.15,-.12],[-2,-.105],[0,-.06],[1.2,.01],[2.2,.14],[3.0,.31],[3.7,.55],[4.30,.92]]),
 chineZ:line([[-4.15,1.01],[-2,1.09],[0,1.11],[1.2,1.03],[2.2,.83],[3.0,.57],[3.7,.27],[4.30,.02]]),
 // The widest line of the topsides: rolled in aft, flared forward.
 side:{y:line([[-4.15,.30],[-2,.44],[0,.56],[2,.72],[3.3,.86],[4.30,.99]]),
  z:line([[-4.15,1.06],[-2.6,1.21],[-.8,1.30],[.8,1.28],[2,1.10],[3,.76],[3.8,.36],[4.30,.03]])},
 // The deck edge.
 sheer:{y:line([[-4.15,.52],[-2,.60],[0,.70],[2,.82],[3.3,.92],[4.30,1.01]]),
  z:line([[-4.15,.90],[-2.6,1.08],[-.8,1.21],[.8,1.24],[2,1.09],[3,.76],[3.8,.36],[4.30,.03]])}
};
// The small inflatable: tubes that meet in a point and lift at the bow, round a
// shallow V of an aluminium floor on an air keel.
const GUMMI={
 transom:-1.42,stem:1.80,
 keel:line([[-1.42,-.135],[-.6,-.14],[.4,-.135],[.9,-.11],[1.3,-.04],[1.6,.07],[1.80,.20]]),
 chineY:line([[-1.42,-.075],[-.6,-.075],[.4,-.065],[.9,-.04],[1.3,.03],[1.6,.13],[1.80,.22]]),
 chineZ:line([[-1.42,.42],[-.6,.43],[.4,.40],[.9,.33],[1.3,.22],[1.6,.11],[1.80,.02]]),
 // The tubes run 0.46 m past the transom and end in round cones.
 // Between the tubes behind the transom there is only water.
 tube:{aft:-1.88,bow:1.90,stations:[-1.45,-.55,.35,1.2],step:.88,openAft:true,
  y:line([[-1.88,.13],[-.5,.135],[.4,.155],[1.0,.21],[1.45,.33],[1.72,.48],[1.90,.60]]),
  z:line([[-1.88,.63],[0,.63],[.6,.61],[1.1,.53],[1.45,.41],[1.7,.25],[1.84,.10],[1.90,0]]),
  radius:line([[-1.88,.05],[-1.80,.15],[-1.68,.21],[-1.55,.22],[1.2,.22],[1.90,.20]])}
};
// A flat board with thin rails, a little V and a lifted nose.
const BOARD={
 transom:-1.10,stem:1.10,
 keel:line([[-1.10,-.054],[-.6,-.060],[0,-.060],[.4,-.054],[.7,-.036],[.95,.002],[1.10,.040]]),
 chineY:line([[-1.10,-.040],[-.6,-.040],[0,-.036],[.4,-.026],[.7,-.006],[.95,.028],[1.10,.052]]),
 chineZ:line([[-1.10,.31],[-.9,.40],[-.5,.460],[-.2,.472],[.25,.445],[.65,.345],[.92,.205],[1.10,.03]])
};
// Sail size, luff, boom, weight of the whole rig and area of the fin that goes with it.
const SAILS=[[4,3.78,1.52,6.6,.0290],[5,4.12,1.66,7.4,.0340],[6,4.42,1.80,8.2,.0385],[7,4.70,1.95,9.0,.0430],[8,4.95,2.10,9.8,.0476],[9,5.18,2.25,10.7,.0520]];
const LINES={rib:RIB,jetski:JET,mahogni:MAHOGANY,windsurfer:BOARD,gummi:GUMMI};
// Height of the underside at a point on the plan: bottom, side, then tube.
// Open water at a point of the plan inside the outline, as between the tubes
// behind an inflatable's transom. Only the drawing of the water asks this.
function openAt(p,x,z){
 const v=LINES[p.id];return !!(v?.tube?.openAft&&x<v.transom-.1&&Math.abs(z)<v.tube.z(x)-v.tube.radius(x));
}
function bottom(p,x,z){
 const v=LINES[p.id],r=Math.abs(z),keel=v.keel(x),chine=v.chineZ(x);
 if(r<=chine)return Math.min(p.deckY,keel+(v.chineY(x)-keel)*r/Math.max(.02,chine));
 if(v.side){const wide=v.side.z(x)-chine;return Math.min(p.deckY,v.chineY(x)+(wide>.02?(r-chine)/wide*(v.side.y(x)-v.chineY(x)):r>chine+.02?9:0));}
 if(!v.tube)return Math.min(p.deckY,v.chineY(x)+(r-chine)*2.2);
 const t=v.tube,R=t.radius(x),off=clamp(r-t.z(x),-R,R);
 return Math.min(p.deckY,Math.max(v.chineY(x),t.y(x)-Math.sqrt(R*R-off*off)));
}
// RIB 600: all the numbers for turning, grip and pulling away, in one place.
// "was" is the value before 29 December 2026. The sliders under Detaljer in the
// game multiply the pull and the steering on top of these. The owner chose the
// wilder of the two tries: pull 1.5 became 1.8, and the steering 1.15.
const RIB_HANDLING={
 // Pull. The thrust and the engines' torque at these times the real twin 300
 // hp, and how fast she may rev astern (rpm), which is how hard she brakes.
 power:1.8,      // was 1
 // Steering: the lock and the quickness of the wheel below half speed, times
 // the figures here.
 steer:1.15,     // was 1
 astern:4500,    // was 3400
 // The wheel. How much of the lock a key gives at once and how soon the rest
 // comes (s), and how fast the engines swing over and back (degrees a second).
 helmInitialFraction:.75, // was .45
 helmGrowthSeconds:.18,   // was .40
 rudderRate:70*D,         // was 36
 rudderCenterRate:130*D,  // was 45
 rudderMax:40*D,          // was 32
 // Lock at each speed in metres a second: less the faster she goes. Above some
 // 11 degrees at 55 knots the hull skids off the water and stops turning, so
 // the last figure stays.
 hand:[[0,40*D],[6,38*D],[14.4,24*D],[20.6,15*D],[28,10*D]], // was 32, 32, 20, 13, 10
 // Grip in a turn: spray rails, tubes, how hard the hull resists turning at
 // speed (yawHold) and the way the turn takes off her (turnDrag).
 strake:.7,      // was .45
 tubeGrip:.45,   // was .45
 yawHold:600,    // was 750
 turnDrag:.4,    // was .3
 // Lean into the turn.
 turnRoll:.7,    // was .7
 // With the wheel amidships the hull stops the turn (N m s a radian).
 stopGrip:45000, // was 0
 // On Easy the skipper eases the gas in a fast turn, by up to this share.
 gasCut:.4,      // was .75
 // How fast he gives the gas back when the wheel is straightened, a second.
 gasBack:4       // was .7
};
function rib(load){
 const H=RIB_HANDLING;
 const full=load==='full',length=9.45,beam=2.70,half=beam/2,stations=[-4.2,-2,0,1,1.8,2.4,3,3.4,3.8,4.1,4.4,4.6,4.72];
 return {
  shortName:'RIB 600',kind:'motor',ignition:'outboard',keyRocks:true,vee:true,length,referenceWaterline:7.9,beam,hullDepth:1.08,deckY:.58,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,x>4.45?Math.max(.02,Math.sqrt(Math.max(0,.0729-(x-4.45)**2)))/half:Math.min(half,RIB.tube.z(x)+RIB.tube.radius(x))/half]),
  // Two engines of about 270 kg hang on the transom. Full load is three
  // people, their gear and a filled tank.
  engine:{hp:300,kg:270,x:-4.70,y:.42},
  hullMass:1105+(full?325:0),hullCGX:-.50,hullCGY:full?.06:-.02,equipmentMass:560,equipmentCGX:-4.62,rigMass:225,mastX:-1.25,rigCGY:.95,crewMass:85,
  helmInitialFraction:H.helmInitialFraction,helmGrowthSeconds:H.helmGrowthSeconds,helmSpeedReference:9,helmMinimumFraction:.03,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.8,
  sailArea:.2,mastTop:2.3,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:1.6,boomLength:.3,sailLuff:.6,sailCPChord:.1,sailCPHeight:1.8,
  // A short keel strip, and the lower units as the steering blades.
  daggerArea:.012,daggerDepth:.60,daggerCPY:-.55,daggerChord:.5,daggerX:-3.2,keelTopY:-.48,keelBottomY:-.54,keelDownwash:0,
  rudderArea:.22,rudderDepth:1.53,rudderRootY:-.50,rudderChord:.27,rudderX:-4.78,rudderOffsets:[-.38,.38],
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.021,
  rollInertia:1750,pitchInertia:5600,yawInertia:5900,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:H.rudderMax,rudderRate:H.rudderRate,rudderCenterRate:H.rudderCenterRate,
  // How far a hand turns the engines at each speed in metres a second.
  hand:H.hand,
  handling:H,
  // powerboat.js works out the resistance of the bottom, strip by strip.
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:900,yawQuadraticDamping:2500,heaveDamping:9500,rollDamping:1700,pitchDamping:7000,
  cockpitMinX:-3.9,cockpitMaxX:2.5,cockpitHalfWidth:.80,cockpitFloorY:.14,cockpitRadius:.15,crewX:-1.0,crewFloatVolume:.08,
  hydroNx:18,hydroNz:12,hydroNy:5,mastFloatVolume:.01,rigDragLinear:12,rigDragQuadratic:8,rigRollDamping:400,rigPitchDamping:700,rigYawDamping:300,capsizeAngle:104*D,
  propulsion:{idle:650,limit:6300,astern:H.astern,gear:1.75,diameter:.387,pitch:.4826,inertia:.55,
   kt:.45,advance:1.38,kq0:.1165,kq1:.0778,blade:.0765,cavitation:.0725,reverse:.55,twist:{ahead:.18,astern:.50},
   torque:[[0,150],[650,220],[2000,330],[3000,372],[4000,392],[5000,378],[6000,342],[6200,318],[6400,0]],
   // Torque with the throttle set for these revs, and what the governor adds
   // when the revs are pulled down.
   load:[[650,25],[1000,32],[1500,72],[2000,120],[3000,140],[4000,205],[5000,285],[6000,360],[6300,380]],droop:1.5,
   // Side of the gearcases that meets the water, and what too much trim costs.
   gearcase:.16,air:.5,bounce:.955,airFrom:7,airTo:15,
   // Degrees: fully in, end of the trim range, tilted up, and where a good hand
   // sets them to start, to run and to turn. Degrees a second by themselves, and
   // by hand: a tap, held, and tilting. The bracket they swing about.
   trim:{in:-6,out:14,tilt:72,start:-2,best:5,turn:4,rate:6,hand:[6,18,45],stop:.5,pivot:{x:-4.30,y:.42}},
   positions:[{x:-4.88,y:-.72,z:-.38},{x:-4.88,y:-.72,z:.38}]},
  // Share of the ideal wedge entry, drag of the bottom with wet chines, skin
  // friction with spray, and the wave she makes below planing speed.
  bottom:{transom:.42,entry:.80,rail:.12,chineWet:.62,skin:1.13,hump:.11,suck:full?.88:1.75,dig:1,suckTo:1,slowWaves:.024,waves:.034,wavesPast:1.65,pitchDamping:3,rollDamping:4,slamLimit:2,flat:.2,
   // In a turn: grip of the spray rails and the tubes, how far she leans in and
   // lifts her bow, and the slide in degrees where a skipper eases the wheel.
   strake:H.strake,tubeGrip:H.tubeGrip,tubeRide:.8,turnTrim:.9,turnDrag:H.turnDrag,turnRoll:H.turnRoll,turnLimit:.8,turnWet:.2,turnTime:.5,turnHold:.1,yawHold:H.yawHold,plough:.009,slipFrom:6,slipTo:10,
   // Where wave drag acts, the mean width at the waterline, how far ahead of
   // the transom the pressure has built up, and where the bottom starts to rise.
   centre:{x:-1.2,y:-.2,z:0},waterBeam:1.9,runOut:1.1,fullTo:2},
  windage:{front:3.4,side:7.5,point:{x:-.6,y:.75,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:3,flotationVolume:9,color:'#20262b'
 };
}
function jetski(){
 const length=3.66,beam=1.19,half=beam/2;
 return {
  shortName:'Jetski 320',kind:'motor',ignition:'jet',vee:true,jet:true,length,referenceWaterline:3.1,beam,hullDepth:.62,deckY:.35,rocker:0,chinePower:1,
  shape:[[-1.76,.90],[-1,1],[.2,1],[.7,.90],[1.15,.66],[1.55,.34],[1.83,.05]].map(([x,w])=>[x/length,w]),
  // 367 kg dry, 45 kg of fuel, and one rider. The engine sits under the seat.
  hullMass:246,hullCGX:-.10,hullCGY:.12,equipmentMass:158,equipmentCGX:-.75,rigMass:8,mastX:.45,rigCGY:.75,crewMass:85,
  helmInitialFraction:.5,helmGrowthSeconds:.28,helmSpeedReference:9,helmMinimumFraction:.05,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.8,
  sailArea:.05,mastTop:1.2,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:.9,boomLength:.2,sailLuff:.3,sailCPChord:.05,sailCPHeight:1.0,
  // The blade under the pump grate. See grip for what holds her in a turn.
  daggerArea:.012,daggerDepth:.36,daggerCPY:-.28,daggerChord:.30,daggerX:-.901,keelTopY:-.20,keelBottomY:-.34,keelDownwash:0,
  rudderArea:.004,rudderDepth:.66,rudderRootY:-.24,rudderChord:.08,rudderX:-1.80,
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.012,
  rollInertia:58,pitchInertia:300,yawInertia:310,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:32*D,rudderRate:150*D,rudderCenterRate:120*D,heldHelm:{slow:.9,fast:2.4,growth:.25},
  hand:[[0,32*D],[6,32*D],[12,29*D],[18,25*D],[24,21*D],[33,16*D]],
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:60,yawQuadraticDamping:70,heaveDamping:1800,rollDamping:89.9,pitchDamping:477,
  cockpitMinX:-1.3,cockpitMaxX:.3,cockpitHalfWidth:.28,cockpitFloorY:.05,cockpitRadius:.10,crewX:-.08,crewFloatVolume:.08,
  hydroNx:16,hydroNz:12,hydroNy:5,mastFloatVolume:.004,rigDragLinear:3,rigDragQuadratic:2,rigRollDamping:25,rigPitchDamping:40,rigYawDamping:20,capsizeAngle:88*D,
  propulsion:{idle:1600,limit:8000,spool:.25,slow:.26,area:.0064,jet:36,ram:.436,intake:.959,choke:0,assist:.42,bucket:.30,reverse:.52,
   positions:[{x:-1.90,y:-.13,z:0}],nozzle:{x:-1.82,y:-.13,z:0},exhaust:{x:-1.82,y:.02,r:.10},inlet:{x:-1.05,y:-.26,z:0},bounce:.8,
   trim:{in:-6,out:12,tilt:12,start:-3,best:3,turn:-2,rate:12,hand:[8,22,22],stop:.5,pivot:{x:-1.74,y:-.13}}},
  bottom:{transom:.14,entry:.556,rail:.023,chineWet:.352,skin:1.32,hump:.118,suck:.29,suckTo:1.6,slowWaves:.024,waves:.015,wavesPast:1.65,pitchDamping:4.19,rollDamping:6.01,slamLimit:2.6,flat:.1,
   strake:.7,tubeGrip:0,tubeRide:0,turnTrim:.463,turnDrag:.6,turnRoll:1.24,turnPath:true,turnLimit:1.64,turnHeel:.59,turnWet:.2,turnTime:.08,turnHold:.1,yawHold:5,plough:.004,slipFrom:7,slipTo:13,
   centre:{x:-.5,y:-.12,z:0},waterBeam:.98,runOut:.55,fullTo:.8},
  // The topsides, which hold her up when she lies on her side, and the flat
  // transom, which stops her going fast astern.
  // The ride plate and the two sponsons aft. They bite until they draw air.
  grip:{x:-.48,y:-.288,z:0,area:.189,slope:2.3,limit:3.11},
  // The flare of the bow: place, height and half beam, and how it leans.
  flare:{at:[[.75,.08,.24],[1.10,.12,.18],[1.42,.18,.11],[1.65,.28,.06]],angle:35*D,length:.36,height:.7,press:2,most:1},
  topsides:{at:[-1.2,-.2,.8],y:.10,z:.58,length:.95,lift:.05,slide:6,slam:1.87,drag:.10},transomArea:.24,
  // The rider leans in, and is thrown when she rolls over or stops too hard.
  rider:{holds:[1.2,1.8],lean:.378,hip:.72,x:-.08,forward:.1,heel:26,feel:2.01,level:2.98,quick:.2,legs:32,push:130,swing:1.08e+03,still:40,twist:250},
  windage:{front:.62,side:1.5,point:{x:-.3,y:.65,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:2.4,flotationVolume:1.6,color:'#1b1e22'
 };
}
function mahogni(){
 const length=8.45,beam=2.60,half=beam/2,stations=[-4.15,-3.4,-2.6,-.8,.8,2,3,3.8,4.1,4.29];
 return {
  shortName:'Mahogni V12',kind:'motor',ignition:'v8',vee:true,shafts:true,length,referenceWaterline:7.1,beam,hullDepth:1.05,deckY:.72,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,Math.max(.02,MAHOGANY.side.z(x))/half]),
  // Two cast V8 engines of about 390 kg with their gears lie side by side
  // behind the sun bed, over the point she balances on.
  hullMass:1760,hullCGX:-1.25,hullCGY:.10,equipmentMass:900,equipmentCGX:-1.75,rigMass:60,mastX:.55,rigCGY:.95,crewMass:85,
  helmInitialFraction:.4,helmGrowthSeconds:.45,helmSpeedReference:9,helmMinimumFraction:.03,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.7,
  sailArea:.1,mastTop:1.7,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:1.4,boomLength:.3,sailLuff:.4,sailCPChord:.1,sailCPHeight:1.4,
  // A low skeg along the after bottom, and two rudders behind the propellers.
  daggerArea:.19,daggerDepth:1.13,daggerCPY:-.42,daggerChord:1.8,daggerX:-1.6,keelTopY:-.36,keelBottomY:-.43,keelDownwash:0,
  rudderArea:.15,rudderDepth:1.31,rudderRootY:-.30,rudderChord:.24,rudderX:-3.86,rudderOffsets:[-.46,.46],
  foilLiftSlope:2.3,foilInducedCD:.20,foilProfileCD:.013,
  rollInertia:1500,pitchInertia:8200,yawInertia:8700,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:35*D,rudderRate:52*D,rudderCenterRate:60*D,
  hand:[[0,35*D],[6,35*D],[12,30*D],[18,22*D],[22,18*D]],
  // A held key lays the wheel over in under a second.
  heldHelm:{slow:.25,fast:1.6,growth:.35},
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:1100,yawQuadraticDamping:3600,heaveDamping:11000,rollDamping:1900,pitchDamping:9000,
  cockpitMinX:-1.2,cockpitMaxX:1.05,cockpitHalfWidth:.92,cockpitFloorY:-.06,cockpitRadius:.16,crewX:.25,crewFloatVolume:.08,
  hydroNx:18,hydroNz:12,hydroNy:5,mastFloatVolume:.01,rigDragLinear:12,rigDragQuadratic:8,rigRollDamping:400,rigPitchDamping:700,rigYawDamping:300,capsizeAngle:104*D,
  propulsion:{idle:650,limit:4800,astern:2600,gear:1.40,diameter:.38,pitch:.405,inertia:.95,
   kt:.42,advance:1.14,kq0:.080,kq1:.062,blade:.0745,cavitation:.0725,reverse:.62,twist:{ahead:.20,astern:.46},
   torque:[[0,190],[650,290],[1500,375],[2500,408],[3200,405],[4000,372],[4600,335],[4800,305],[5000,0]],
   load:[[650,30],[1000,45],[1500,80],[2000,125],[2500,170],[3000,215],[3500,255],[4000,295],[4500,330],[4800,345]],droop:1.5,
   // The shafts slope down aft, so the thrust also lifts the stern a little.
   slope:9*D,gearcase:0,air:.5,bounce:0,airFrom:7,airTo:15,
   trim:{in:0,out:0,tilt:0,start:0,best:0,turn:0,rate:0,hand:[0,0,0],stop:9,pivot:{x:-3.25,y:-.48}},
   // Two pipes out through the transom, over the stripe. The gas blows a hollow
   // in the water behind them, so they gurgle well before they go under.
   exhaust:{x:-4.18,y:.225,r:.28},
   positions:[{x:-3.28,y:-.48,z:-.46},{x:-3.28,y:-.48,z:.46}]},
  bottom:{transom:.42,entry:.55,rail:.08,chineWet:.62,skin:1.36,hump:.16,suck:1.28,suckTo:1,dig:1,slowWaves:.026,waves:.040,wavesPast:1.65,pitchDamping:3,rollDamping:4,slamLimit:2,flat:.2,
   strake:.30,tubeGrip:0,tubeRide:0,turnTrim:.6,turnDrag:.45,turnRoll:.55,turnLimit:.8,turnWet:.2,turnTime:.5,turnHold:.1,yawHold:550,plough:.012,slipFrom:6,slipTo:11,
   centre:{x:-1.2,y:-.2,z:0},waterBeam:2.0,runOut:1.1,fullTo:1.6},
  windage:{front:2.6,side:6.2,point:{x:.2,y:.62,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:3,flotationVolume:7,color:'#7a2f16'
 };
}
function gummi(){
 const length=3.76,beam=1.70,half=beam/2,stations=[-1.88,-1.8,-1.68,-1.42,0,.6,1.1,1.5,1.75,1.88];
 return {
  shortName:'Gummibåd 380',kind:'motor',ignition:'outboard',keyRocks:true,vee:true,tiller:true,length,referenceWaterline:3.1,beam,hullDepth:.58,deckY:.36,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,Math.max(.02,Math.min(half,GUMMI.tube.z(x)+GUMMI.tube.radius(x)))/half]),
  // 48 kg of boat and 22 kg of aluminium floor, a 45 kg engine with 12 kg of
  // fuel on the transom, and the one at the tiller.
  engine:{hp:20,kg:45,x:-1.65,y:.30},
  hullMass:70,hullCGX:-.15,hullCGY:.04,equipmentMass:57,equipmentCGX:-1.55,rigMass:3,mastX:0,rigCGY:.3,crewMass:85,
  helmInitialFraction:.5,helmGrowthSeconds:.30,helmSpeedReference:6,helmMinimumFraction:.08,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.8,
  sailArea:.05,mastTop:1.1,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:.8,boomLength:.2,sailLuff:.3,sailCPChord:.05,sailCPHeight:.9,
  // The air keel, and the engine's lower unit as the steering blade.
  daggerArea:.010,daggerDepth:.20,daggerCPY:-.14,daggerChord:.8,daggerX:-.4,keelTopY:-.12,keelBottomY:-.15,keelDownwash:0,
  rudderArea:.035,rudderDepth:.62,rudderRootY:-.14,rudderChord:.16,rudderX:-1.66,
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.015,
  rollInertia:26,pitchInertia:95,yawInertia:105,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  // A hand on the tiller swings the engine fast and far.
  rudderMax:32*D,rudderRate:120*D,rudderCenterRate:110*D,heldHelm:{slow:.9,fast:2.2,growth:.25},
  hand:[[0,32*D],[6,30*D],[10,24*D],[14,18*D]],
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:55,yawQuadraticDamping:250,heaveDamping:1400,rollDamping:85,pitchDamping:330,
  cockpitMinX:-1.35,cockpitMaxX:1.0,cockpitHalfWidth:.40,cockpitFloorY:-.04,cockpitRadius:.10,crewX:-1.15,crewFloatVolume:.08,// He sits on the inner side of the tube and keeps his weight over the middle
  // line: half a degree of heel already pulls a light planing hull off course.
  helmSeat:{x:-1.05,y:.41,z:.10},
  // Leaning forward (F): how far the weight of the one at the tiller and of
  // each guest moves towards the bow, in metres.
  lean:{helm:.35,others:.55},
  hydroNx:16,hydroNz:12,hydroNy:4,mastFloatVolume:.004,rigDragLinear:3,rigDragQuadratic:2,rigRollDamping:25,rigPitchDamping:40,rigYawDamping:20,capsizeAngle:104*D,
  // A two-cylinder four-stroke of 20 hp on a short shaft: 24 Nm at 5800 revs,
  // 2.08:1 down to a three-blade propeller of 9.25 x 10 inches.
  // Her cupped blades hold the water longer than the bigger engines' figure:
  // at .0725 the propeller lost two thirds of its pull below planing speed. On
  // film of 3.8 m inflatables with 20 hp she planes in about four seconds and is
  // at full speed in eight to ten.
  propulsion:{idle:900,limit:6000,astern:3300,gear:2.08,diameter:.235,pitch:.254,inertia:.035,
   kt:.45,advance:1.30,kq0:.1165,kq1:.0778,blade:.0168,cavitation:.105,reverse:.55,twist:{ahead:0,astern:0},
   torque:[[0,10],[900,16],[2000,21],[3000,24],[4000,26],[5000,25.6],[5800,24],[6100,20],[6300,0]],
   load:[[900,1.8],[1300,2.4],[1800,4.6],[2500,7.2],[3200,9.4],[4000,13.4],[5000,18.6],[5800,23],[6000,24]],droop:1.5,
   gearcase:.04,air:.5,bounce:.955,airFrom:5,airTo:10,
   // No power trim: a pin in the bracket, and the engine tips up by hand.
   trim:{in:0,out:0,tilt:70,manual:true,start:0,best:0,turn:0,rate:0,hand:[45,45,45],stop:0,pivot:{x:-1.46,y:.30}},
   positions:[{x:-1.85,y:-.40,z:0}]},
  // Heavy aft with engine and helmsman: two seconds after full throttle her bow
  // stands fourteen degrees up in the hollow of her own wave. Between seven and
  // ten knots it falls in under two seconds and she runs free, as on film of
  // 3.8 m inflatables with 20 hp: 15 knots after some five seconds.
  // Her bow swing is damped more than that fit: at 3 she was thrown over
  // backwards in a short 8 m/s sea when the bow struck a wave under power.
  bottom:{transom:.42,entry:.70,rail:.06,chineWet:.62,skin:1.20,hump:2.2,humpTo:.75,bowFade:2.5,bowLag:.25,squat:.3,squatX:-1.2,climb:.42,slowWaves:.01,waves:.012,wavesPast:1.65,pitchDamping:5,rollDamping:4,slamLimit:2,flat:.2,
   strake:.30,tubeGrip:.50,tubeRide:.8,turnTrim:.7,turnDrag:.35,turnRoll:.6,turnLimit:.9,turnWet:.2,turnTime:.3,turnHold:.1,yawHold:40,plough:.006,slipFrom:6,slipTo:10,
   centre:{x:-.5,y:-.08,z:0},waterBeam:.85,runOut:.45,fullTo:.8},
  windage:{front:.9,side:1.7,point:{x:-.3,y:.55,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:2.4,flotationVolume:1.0,color:'#d6dad8'
 };
}
function windsurfer(area=8,foil=false){
 const length=2.20,beam=.95,half=beam/2,[,luff,boom,rig,fin]=SAILS.find(q=>q[0]===area);
 return {
  shortName:'Windsurfer',kind:'motor',vee:true,sailboard:true,length,referenceWaterline:2.0,beam,hullDepth:.135,deckY:.075,rocker:0,chinePower:1,
  shape:[-1.10,-.9,-.5,-.2,.25,.65,.92,1.10].map(x=>[x/length,(BOARD.chineZ(x)+.003)/half]),
  // Sailor and rig move about, so both are weighed where they are. The sailor
  // is 80 kg with harness, vest and helmet.
  hullMass:foil?13.6:12.4,hullCGX:foil?-.16:-.08,hullCGY:foil?-.10:.005,equipmentMass:.6,equipmentCGX:.1,rigMass:.1,mastX:.17,rigCGY:.10,crewMass:80+rig,
  helmInitialFraction:.35,helmGrowthSeconds:.35,helmSpeedReference:9,helmMinimumFraction:.05,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.8,
  sailArea:.02,mastTop:.35,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:.12,boomLength:.1,sailLuff:.2,sailCPChord:.05,sailCPHeight:.3,
  // See `fin` for what holds her. These two only touch the seabed first.
  daggerArea:.0004,daggerDepth:foil?1.0:.60,daggerCPY:-.3,daggerChord:.02,daggerX:-.95,keelTopY:-.055,keelBottomY:foil?-1.0:-.60,keelDownwash:0,
  rudderArea:.0004,rudderDepth:.30,rudderRootY:-.055,rudderChord:.02,rudderX:-1.0,
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.012,
  rollInertia:1.1,pitchInertia:4.6,yawInertia:5.4,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  // There is no rudder. The angle the game steers by is how hard rig and feet turn her.
  rudderMax:30*D,rudderRate:85*D,rudderCenterRate:110*D,hand:[[0,30*D],[30,30*D]],
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:16,yawQuadraticDamping:14,heaveDamping:900,rollDamping:34,pitchDamping:95,
  cockpitMinX:-.4,cockpitMaxX:.1,cockpitHalfWidth:.1,cockpitFloorY:.074,cockpitRadius:.03,crewX:-.2,crewFloatVolume:.085,
  hydroNx:14,hydroNz:10,hydroNy:3,mastFloatVolume:.0001,rigDragLinear:.1,rigDragQuadratic:.1,rigRollDamping:1,rigPitchDamping:1,rigYawDamping:1,capsizeAngle:75*D,
  propulsion:{trim:{in:0,out:0,tilt:0,start:0,best:0,turn:0,rate:0,hand:[0,0,0],stop:9,pivot:{x:-.95,y:-.05}},bounce:0,positions:[{x:-.95,y:-.05,z:0}]},
  // Lift of the flat bottom (Savitsky's constant), its skin with spray, and the
  // wave she makes below planing speed. `set` is how much steeper the flat
  // aft meets the water than the deck shows.
  bottom:{transom:0,plate:.0120,set:.5*D,skin:1.08,rail:1.1,slowWaves:.018,waves:.040,wavesPast:1.65,pitchDamping:1,rollDamping:1,yawHold:6,slamLimit:2.2,wild:13.8,wildDrag:.012,slipFrom:9,slipTo:15,
   entry:.5,chineWet:.35,runOut:.30,fullTo:.5,centre:{x:-.35,y:-.05,z:0}},
  sail:{area,luff,boom,rig,foot:{x:.17,y:.085},grip:1.42},
  // How firmly rig and feet hold her course: moment for each radian a second.
  yaw:{feel:190,keep:420},
  fin:{x:-.95,y:foil?-.45:-.27,z:0,area:foil?.105:fin,slope:foil?3.6:5.0,limit:1.02,drag:foil?.0085:.0100,induced:.055},
  ...(foil?{foil:{x:-.48,y:-1.0,z:0,area:.090,slope:4.2,limit:1.05,drag:.0092,induced:.045,strut:.0006,height:.55,mast:.95}}:{}),
  windage:{front:.42,side:.42,point:{x:-.4,y:1.1,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:1.6,flotationVolume:.196,color:'#0f4a55'
 };
}
root.PowerboatLines={LINES,SAILS,line,bottom,openAt,rib,jetski,mahogni,windsurfer,gummi};
});
