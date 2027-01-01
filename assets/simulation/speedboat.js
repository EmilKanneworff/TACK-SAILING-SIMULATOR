/* Daycruiser 21: a Scandinavian day cruiser of 6.30 x 2.45 m for up to seven,
 * with a cuddy in the bow and one petrol V6 of 220 hp inboard driving a
 * sterndrive. Length, beam, seven people and some 1950 kg with this engine
 * and drive are published for boats of her kind, and so is a top speed of
 * about 37 to 40 knots. Her deadrise, propeller, gearing and the split of the
 * weights are estimates. The engine's torque is the Mahogni's V8 of the same
 * power; the leg trims and tilts like an outboard, about the gimbal ring low
 * on the transom.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
const {line}=root.PowerboatLines;
// A V of 20 degrees aft that sharpens to a fine, slightly raked bow, a chine
// with a lip, and topsides that flare out to a rubbing strake, then in a
// little to the deck edge. The sheer falls aft.
const LINES={
 transom:-2.95,stem:3.35,
 keel:line([[-2.95,-.40],[-1,-.42],[.6,-.41],[1.6,-.34],[2.4,-.16],[3.0,.12],[3.35,.70]]),
 chineY:line([[-2.95,-.04],[-1,-.03],[.6,0],[1.6,.08],[2.4,.24],[3.0,.44],[3.35,.72]]),
 chineZ:line([[-2.95,.98],[-1,1.0],[.6,.96],[1.6,.80],[2.4,.52],[3.0,.24],[3.35,.02]]),
 side:{y:line([[-2.95,.40],[-1,.44],[1,.52],[2.2,.62],[3.0,.72],[3.35,.80]]),
  z:line([[-2.95,1.16],[-1.5,1.22],[0,1.225],[1.2,1.16],[2.2,.92],[3.0,.50],[3.35,.03]])},
 sheer:{y:line([[-2.95,.80],[-1,.84],[.8,.90],[2.0,.97],[3.0,1.02],[3.35,1.04]]),
  z:line([[-2.95,1.14],[-1.5,1.21],[0,1.215],[1.2,1.15],[2.2,.91],[3.0,.49],[3.35,.03]])}
};
root.PowerboatLines.LINES.speedboat=LINES;
function config(){
 const length=6.30,beam=2.45,half=beam/2,stations=[-2.95,-2.2,-1.2,0,1.2,2.2,3.0,3.25,3.35];
 return {
  shortName:'Daycruiser 21',kind:'motor',ignition:'v8',keyRocks:true,vee:true,length,referenceWaterline:5.6,beam,hullDepth:1.1,deckY:.80,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,Math.max(.02,LINES.side.z(x))/half]),
  // Hull, deck, cuddy and fuel; the V6 and its drive in the box under the aft
  // sofa; the screen, pods and upholstery; and the driver.
  // An inboard V6 with its leg: her engine's weight follows the outboards'
  // table too, as the closest figures there are.
  engine:{hp:220,kg:390,x:-2.60,y:.10},
  hullMass:1150,hullCGX:-.10,hullCGY:.05,equipmentMass:440,equipmentCGX:-2.30,rigMass:130,mastX:.20,rigCGY:.90,crewMass:85,
  helmInitialFraction:.45,helmGrowthSeconds:.38,helmSpeedReference:9,helmMinimumFraction:.03,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.8,
  sailArea:.15,mastTop:1.8,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:1.4,boomLength:.3,sailLuff:.5,sailCPChord:.1,sailCPHeight:1.5,
  // A short keel strip, and the leg of the drive as the steering blade.
  daggerArea:.010,daggerDepth:.50,daggerCPY:-.46,daggerChord:.4,daggerX:-2.0,keelTopY:-.40,keelBottomY:-.45,keelDownwash:0,
  rudderArea:.085,rudderDepth:1.20,rudderRootY:-.30,rudderChord:.24,rudderX:-3.50,
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.018,
  rollInertia:1300,pitchInertia:3000,yawInertia:3200,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:30*D,rudderRate:38*D,rudderCenterRate:46*D,
  hand:[[0,30*D],[6,30*D],[14,21*D],[20,14*D],[24,11*D]],
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:520,yawQuadraticDamping:1450,heaveDamping:6400,rollDamping:1600,pitchDamping:4000,
  cockpitMinX:-2.45,cockpitMaxX:.55,cockpitHalfWidth:.95,cockpitFloorY:.26,cockpitRadius:.15,crewX:.10,crewFloatVolume:.08,
  hydroNx:18,hydroNz:12,hydroNy:5,mastFloatVolume:.01,rigDragLinear:10,rigDragQuadratic:6,rigRollDamping:300,rigPitchDamping:500,rigYawDamping:220,capsizeAngle:104*D,
  propulsion:{idle:650,limit:4800,astern:2800,gear:1.50,diameter:.36,pitch:.52,inertia:.75,
   // A duoprop: two propellers turning against each other on one leg, as the
   // sterndrives of Scandinavian day cruisers have. Together they carry some
   // 1.6 times the blade of one outboard propeller, so she lifts onto the
   // plane in about five seconds, as a bowrider of her size does on film,
   // instead of standing on her tail with the propeller blown out. Their
   // pitch sets where the thrust runs out: some 39 knots at full revs.
   kt:.45,advance:1.35,kq0:.1165,kq1:.0778,blade:.12,cavitation:.0725,reverse:.55,twist:{ahead:.18,astern:.50},
   torque:[[0,190],[650,290],[1500,375],[2500,408],[3200,405],[4000,372],[4600,335],[4800,305],[5000,0]],
   load:[[650,30],[1000,45],[1500,80],[2000,125],[2500,170],[3000,215],[3500,255],[4000,295],[4500,330],[4800,345]],droop:1.5,
   gearcase:.14,air:.5,bounce:.955,airFrom:6,airTo:13,
   // A sterndrive trims less than an outboard and tilts up to some fifty
   // degrees, for the trailer and for shallow water.
   trim:{in:-5,out:10,tilt:50,start:-3,best:4,turn:2,rate:5,hand:[5,15,30],stop:.5,pivot:{x:-3.02,y:.02}},
   positions:[{x:-3.52,y:-.50,z:0}]},
  bottom:{transom:.42,entry:.70,rail:.10,chineWet:.62,skin:1.18,hump:.07,suck:1.28,dig:1,suckTo:.72,slowWaves:.022,waves:.032,wavesPast:1.65,pitchDamping:3,rollDamping:4,slamLimit:2,flat:.2,
   strake:.45,tubeGrip:0,tubeRide:0,turnTrim:.65,turnDrag:.33,turnRoll:.25,turnLimit:.8,turnWet:.2,turnTime:.48,turnHold:.1,yawHold:620,plough:.011,slipFrom:6,slipTo:10,
   centre:{x:-.8,y:-.2,z:0},waterBeam:1.85,runOut:.85,fullTo:1.5},
  windage:{front:3.0,side:6.0,point:{x:.1,y:.85,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:2.6,flotationVolume:6.5,color:'#eef0ec'
 };
}
root.SailingSpeedboat={LINES,config};
});
