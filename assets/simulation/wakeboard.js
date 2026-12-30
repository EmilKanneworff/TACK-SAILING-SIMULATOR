/* Wakeboard 23: a wakeboard and wakesurf boat of 7.0 x 2.6 m, a deep high-sided
 * bowrider with a wake tower, one inboard V8 of some 400 hp through a V-drive
 * on a single shaft, a rudder behind the propeller, hard ballast tanks in the
 * hull, two surf gates on the transom and a trim wedge. She follows Malibu's
 * Wakesetter 23 LSV: 23 ft long, a beam of 8 ft 6, some 2300 kg dry, about
 * 1700 kg of ballast and some 35 knots are published or close to it. Deadrise,
 * propeller, gearing and the split of the weights are estimates. The forces are
 * in powerboat.js.
 *
 * FOR THE SHARED STERN-WAVE CODE (nothing here draws or makes a wave). Grow the
 * wave from these, read every step:
 *   configFor(s).mass            kg, with ballast and guests (configFor is
 *                                what the physics uses; SailingBoats.ballasted
 *                                gives the same for a config and a fill)
 *   configFor(s).length          7.0 m;  .beam 2.6 m;  .draught .40 m at rest,
 *                                empty; her real draught follows from s.heave
 *   configFor(s).ballast.max     1700 kg;  .tanks: where each tank lies (x aft
 *                                is negative, y up, z starboard)
 *   s.gear?.ballast              0..1, how full the tanks are now (0 if unset)
 *   s.gear?.surf                 -1 port gate, 0 off, +1 starboard gate: the
 *                                side the surf wave forms on
 *   s.gear?.wedge                0..1, how far the wedge is down
 *   configFor(s).wedge.angle     its angle when fully down, rad
 *   s.pitch                      stern trim, rad, bow up positive
 *   speed                        surf 4.5-5.4 m/s (10-12 mph), wakeboard
 *                                8.5-10.7 m/s (19-24 mph), top some 18 m/s
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
const {line}=root.PowerboatLines;
// A V that runs out to some 14 degrees at the transom, a hard chine, tall
// topsides and a high, full bow with room for people in it.
const LINES={
 transom:-3.25,stem:3.75,
 keel:line([[-3.25,-.46],[-1,-.50],[.8,-.50],[1.9,-.43],[2.8,-.22],[3.4,.12],[3.75,.72]]),
 chineY:line([[-3.25,-.16],[-1,-.17],[.8,-.13],[1.9,-.02],[2.8,.20],[3.4,.46],[3.75,.76]]),
 chineZ:line([[-3.25,1.14],[-1,1.17],[.8,1.14],[1.9,.98],[2.8,.66],[3.4,.34],[3.75,.02]]),
 side:{y:line([[-3.25,.48],[-1,.52],[1,.58],[2.4,.68],[3.3,.80],[3.75,.88]]),
  z:line([[-3.25,1.24],[-1.5,1.29],[0,1.30],[1.4,1.26],[2.4,1.06],[3.3,.62],[3.75,.03]])},
 sheer:{y:line([[-3.25,.94],[-1,.98],[.8,1.03],[2.2,1.09],[3.2,1.13],[3.75,1.15]]),
  z:line([[-3.25,1.19],[-1.5,1.25],[0,1.265],[1.4,1.22],[2.4,1.02],[3.3,.60],[3.75,.03]])}
};
root.PowerboatLines.LINES.wakeboard=LINES;
function config(){
 const length=7.0,beam=2.6,half=beam/2,stations=[-3.25,-2.4,-1.2,0,1.2,2.4,3.3,3.6,3.72];
 return {
  shortName:'Wakeboard 23',kind:'motor',ignition:'v8',keyRocks:true,vee:true,shafts:true,length,referenceWaterline:6.3,beam,hullDepth:1.5,deckY:.90,rocker:0,chinePower:1,draught:.40,
  shape:stations.map(x=>[x/length,Math.max(.02,LINES.side.z(x))/half]),
  // Some 2300 kg dry: hull, deck, tanks and fittings; the V8 with its V-drive
  // and fuel in the locker aft; the tower up high; and the driver.
  hullMass:1550,hullCGX:-.55,hullCGY:.12,equipmentMass:620,equipmentCGX:-2.05,rigMass:130,mastX:-.55,rigCGY:1.9,crewMass:85,
  // Filled by her pumps; the two aft lockers, one under the middle of the
  // floor and one bag in the bow. kg when full.
  ballast:{max:1700,tanks:[{mass:520,x:-2.35,y:.10,z:-.72},{mass:520,x:-2.35,y:.10,z:.72},{mass:400,x:-.45,y:-.20,z:0},{mass:260,x:1.95,y:-.05,z:0}]},
  // The wedge on the transom: its plate and how far down it goes.
  wedge:{angle:14*D,area:.20,lift:2.6,x:-3.28,y:-.40},
  helmInitialFraction:.45,helmGrowthSeconds:.42,helmSpeedReference:9,helmMinimumFraction:.03,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.75,
  sailArea:.1,mastTop:2.4,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:1.6,boomLength:.3,sailLuff:.5,sailCPChord:.1,sailCPHeight:1.8,
  // Two fins along the bottom, the tracking fins of a tow boat, and one rudder
  // behind the propeller.
  daggerArea:.11,daggerDepth:.78,daggerCPY:-.55,daggerChord:.9,daggerX:-.9,keelTopY:-.46,keelBottomY:-.60,keelDownwash:0,
  rudderArea:.095,rudderDepth:1.40,rudderRootY:-.38,rudderChord:.27,rudderX:-2.95,
  foilLiftSlope:2.3,foilInducedCD:.20,foilProfileCD:.013,
  rollInertia:1900,pitchInertia:6200,yawInertia:6600,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:34*D,rudderRate:36*D,rudderCenterRate:42*D,
  hand:[[0,34*D],[6,34*D],[11,22*D],[16,13*D],[20,10*D]],
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:900,yawQuadraticDamping:3000,heaveDamping:10000,rollDamping:2200,pitchDamping:8000,
  cockpitMinX:-2.0,cockpitMaxX:.9,cockpitHalfWidth:1.0,cockpitFloorY:.20,cockpitRadius:.16,crewX:-.10,crewFloatVolume:.08,
  hydroNx:18,hydroNz:12,hydroNy:5,mastFloatVolume:.01,rigDragLinear:14,rigDragQuadratic:10,rigRollDamping:450,rigPitchDamping:700,rigYawDamping:300,capsizeAngle:104*D,
  // A 6.2 litre V8 of some 400 hp, geared down about one and a half to one, on a
  // single shaft that slopes aft under her bottom.
  propulsion:{idle:650,limit:5600,astern:2800,gear:1.50,diameter:.41,pitch:.36,inertia:.95,
   kt:.50,advance:1.05,kq0:.080,kq1:.060,blade:.18,cavitation:.0725,reverse:.62,twist:{ahead:.20,astern:.46},
   torque:[[0,250],[650,390],[1500,490],[2500,540],[3500,565],[4400,545],[5200,500],[5600,450],[5800,0]],
   load:[[650,35],[1000,55],[1500,95],[2000,155],[2500,220],[3000,280],[3500,340],[4000,400],[4500,450],[5600,500]],droop:1.5,
   slope:9*D,gearcase:0,air:.5,bounce:0,airFrom:7,airTo:15,
   trim:{in:0,out:0,tilt:0,start:0,best:0,turn:0,rate:0,hand:[0,0,0],stop:9,pivot:{x:-2.35,y:-.55}},
   exhaust:{x:-3.28,y:.02,r:.20},
   positions:[{x:-2.45,y:-.56,z:0}]},
  bottom:{transom:.42,entry:.62,rail:.09,chineWet:.62,skin:1.25,hump:.06,slowWaves:.020,waves:.026,wavesPast:1.65,pitchDamping:3,rollDamping:4,slamLimit:2,flat:.2,
   strake:.35,tubeGrip:0,tubeRide:0,turnTrim:.6,turnDrag:.35,turnRoll:.40,turnLimit:.8,turnWet:.2,turnTime:.5,turnHold:.1,yawHold:800,plough:.012,slipFrom:6,slipTo:11,
   centre:{x:-.9,y:-.2,z:0},waterBeam:2.2,runOut:1.0,fullTo:1.6},
  windage:{front:3.6,side:8.0,point:{x:0,y:1.0,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:2.8,flotationVolume:8,color:'#2f7fb5'
 };
}
root.SailingWakeboard={LINES,config};
});
