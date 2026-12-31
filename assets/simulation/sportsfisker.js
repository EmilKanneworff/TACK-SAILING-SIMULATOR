/* Sportsfisker 54: a convertible sport fishing boat with a flybridge, two big
 * diesels on shafts and a rudder behind each propeller. Length 16.6 m, beam
 * 5.38 m, draught 1.50 m, some 34 t dry and 41 knots with twin V12s of
 * 1550 hp are published for boats of her kind. Her deadrise, propellers,
 * gears, rudders and the split of the weights are estimates. The forces are
 * in powerboat.js.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
const {line}=root.PowerboatLines;
// A deep V that is fine and hollow forward and runs out to 15 degrees at the
// transom, a hard chine, and topsides that flare wide at the bow. The sheer
// falls from a high bow to a low cockpit.
const LINES={
 transom:-7.9,stem:8.6,
 keel:line([[-7.9,-1.37],[-3,-1.23],[1,-1.02],[3.6,-.90],[5.6,-.55],[7.0,.05],[8.0,.85],[8.6,1.75]]),
 chineY:line([[-7.9,-.30],[-3,-.08],[1,.27],[3.6,.30],[5.6,.55],[7.0,1.05],[8.0,1.50],[8.6,1.80]]),
 chineZ:line([[-7.9,1.71],[-3,1.80],[1,1.76],[3.6,2.28],[5.6,1.82],[7.0,1.22],[8.0,.55],[8.6,.04]]),
 // The widest line of the topsides, at the rubbing strake, and the deck edge.
 side:{y:line([[-7.9,.75],[-3,.85],[1,1.25],[3.6,1.60],[5.6,1.90],[7.0,2.10],[8.6,2.30]]),
  z:line([[-7.9,2.50],[-5,2.62],[-1,2.69],[2,2.60],[4,2.30],[5.6,1.85],[7.0,1.25],[8.0,.60],[8.6,.05]])},
 sheer:{y:line([[-7.9,1.15],[-4,1.20],[-2.4,1.55],[0,1.80],[2,2.05],[4,2.30],[6,2.50],[8.6,2.70]]),
  z:line([[-7.9,2.38],[-5,2.50],[-1,2.56],[2,2.48],[4,2.22],[5.6,1.84],[7.0,1.30],[8.0,.68],[8.6,.06]])}
};
root.PowerboatLines.LINES.sportsfisker=LINES;
function config(){
 const length=16.6,beam=5.38,half=beam/2,stations=[-7.9,-5,-2,1,3.6,5.6,7,8,8.55];
 return {
  shortName:'Sportsfisker 54',kind:'motor',ignition:'ferry',vee:true,shafts:true,length,referenceWaterline:14.6,beam,hullDepth:2.6,deckY:1.45,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,Math.max(.02,LINES.side.z(x))/half]),
  // Hull, deck and superstructure; two V12s of 2.6 t with their gears under
  // the salon floor and aft of the middle, fuel and water; the flybridge, the
  // tower and the outriggers up high.
  hullMass:23500,hullCGX:-1.4,hullCGY:.15,equipmentMass:11000,equipmentCGX:-3.5,rigMass:2000,mastX:-.4,rigCGY:3.4,crewMass:85,
  helmInitialFraction:.4,helmGrowthSeconds:.7,helmSpeedReference:9,helmMinimumFraction:.03,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.7,
  sailArea:.4,mastTop:9.7,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:4.0,boomLength:.3,sailLuff:.8,sailCPChord:.2,sailCPHeight:3.0,
  // The shaft struts and keel aft, and two big rudders behind the propellers.
  // Sea trials of sport fishers give a half turn in 2 to 5 lengths; hard over
  // at 27 knots she takes about 3 (owner, 31 Dec).
  daggerArea:1.4,daggerDepth:1.25,daggerCPY:-1.05,daggerChord:3.5,daggerX:-3.0,keelTopY:-.98,keelBottomY:-1.15,keelDownwash:0,
  rudderArea:.50,rudderDepth:2.75,rudderRootY:-.65,rudderChord:.50,rudderX:-7.25,rudderOffsets:[-1.15,1.15],
  foilLiftSlope:2.3,foilInducedCD:.20,foilProfileCD:.013,
  rollInertia:95000,pitchInertia:520000,yawInertia:560000,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:34*D,rudderRate:26*D,rudderCenterRate:30*D,
  hand:[[0,34*D],[3,32*D],[6,30*D],[10,26*D],[15,21*D],[22,12*D]],
  // Power steering: a held key lays the wheel hard over in about 1.3 s.
  heldHelm:{slow:.25,fast:1.4,growth:.4},
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:20000,yawQuadraticDamping:200000,heaveDamping:130000,rollDamping:60000,pitchDamping:260000,
  cockpitMinX:-7.3,cockpitMaxX:-3.3,cockpitHalfWidth:2.0,cockpitFloorY:.55,cockpitRadius:.25,crewX:-1.0,crewFloatVolume:.08,
  hydroNx:22,hydroNz:12,hydroNy:6,mastFloatVolume:.01,rigDragLinear:60,rigDragQuadratic:40,rigRollDamping:4000,rigPitchDamping:7000,rigYawDamping:3000,capsizeAngle:104*D,
  // Two V12 diesels of 1550 hp at 2300 revs, geared down two to one.
  propulsion:{idle:600,limit:2300,astern:1500,gear:2.0,diameter:.84,pitch:1.05,inertia:34,
   kt:.40,advance:1.75,kq0:.110,kq1:.039,blade:1.3,cavitation:.0725,reverse:.62,twist:{ahead:.20,astern:.46},
   torque:[[0,1800],[600,3000],[1000,4400],[1300,5200],[1800,5400],[2100,5100],[2300,4750],[2400,0]],
   load:[[600,330],[900,700],[1200,1300],[1500,2100],[1800,3100],[2100,4300],[2300,5000]],droop:1.5,
   slope:10*D,gearcase:0,air:.5,bounce:0,airFrom:7,airTo:15,
   trim:{in:0,out:0,tilt:0,start:0,best:0,turn:0,rate:0,hand:[0,0,0],stop:9,pivot:{x:-5.8,y:-1.0}},
   exhaust:{x:-7.95,y:.36,r:.40},
   positions:[{x:-6.45,y:-.90,z:-1.15},{x:-6.45,y:-.90,z:1.15}]},
  bottom:{transom:.42,entry:.60,rail:.08,chineWet:.62,skin:1.25,hump:.10,slowWaves:.022,waves:.034,wavesPast:1.65,pitchDamping:3,rollDamping:4,slamLimit:2,flat:.2,
   strake:.55,tubeGrip:0,tubeRide:0,turnTrim:.6,turnDrag:.5,turnRoll:0,turnLimit:.8,turnWet:.2,turnTime:.8,turnHold:.1,yawHold:4000,plough:.012,slipFrom:6,slipTo:11,
   centre:{x:-2.3,y:-.55,z:0},waterBeam:4.4,runOut:2.2,fullTo:3.2},
  // Her flybridge and tower, for what she runs into under a bridge.
  bars:[['flybridge',-2.6,3.6,0,.6,3.6,0,1.6],['tower',-1.1,5.2,0,-1.5,9.7,0,.6]],
  windage:{front:14,side:44,point:{x:-.2,y:2.3,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:4,flotationVolume:60,color:'#f2f3f0'
 };
}
root.SailingSportsfisker={LINES,config};
});
