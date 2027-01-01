/* Minijet 22: a two-seat jet boat of welded aluminium, 3.05 m long and 1.42 m
 * wide, after the ten-foot Scout the owner chose over the 1.8 m she was first
 * built to. From her plans: the length, beam, side of .71 m, a V of 12 degrees,
 * some 150 kg of hull and fittings, and the engine and pump of a water scooter
 * of 60 hp, which the owner chose over an electric pump. The weights' places,
 * the pump's size and the lines are estimates. The pump, nozzle, bucket and
 * thrown driver are those of jetski.js; this file holds her lines and weights
 * and the body of a seated driver.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
if(!root.PowerboatLines&&typeof require==='function')require('./powerboat-lines')(root);
const {line}=root.PowerboatLines;
// A V of 12 degrees aft with hard chines and a lifted, rounded bow.
const LINES={
 transom:-1.469,stem:1.581,
 keel:line([[-1.469,-.17],[-.415,-.172],[.347,-.16],[.832,-.112],[1.178,-.032],[1.415,.07],[1.581,.20]]),
 chineY:line([[-1.469,-.046],[-.415,-.044],[.347,-.03],[.832,.015],[1.178,.075],[1.415,.14],[1.581,.22]]),
 chineZ:line([[-1.469,.546],[-.554,.587],[.278,.574],[.832,.478],[1.178,.342],[1.415,.178],[1.581,.027]])
};
root.PowerboatLines.LINES.minijet=LINES;
function config(){
 const length=3.05,beam=1.42;
 return {
  shortName:'Minijet 22',kind:'motor',ignition:'jet',vee:true,jet:true,length,referenceWaterline:2.7,beam,hullDepth:.71,deckY:.50,rocker:0,chinePower:1,
  shape:[[-1.469,.86],[-.554,1],[.278,.98],[.832,.84],[1.178,.62],[1.415,.36],[1.581,.04]].map(([x,w])=>[x/length,w]),
  // 150 kg of aluminium hull, decks and fittings, and 75 kg of engine, pump
  // and fuel under the hatch aft. One driver of 85 kg.
  hullMass:150,hullCGX:-.25,hullCGY:.10,equipmentMass:75,equipmentCGX:-1.0,rigMass:3,mastX:.42,rigCGY:.65,crewMass:85,
  // The driver sits low in the well with the feet forward and the wheel
  // before the chest. The seat is the point the body is built from. He is
  // drawn to starboard; his weight stays amidships, for the boat to sit level.
  helmSeat:{x:-.30,y:.06,z:0,wheel:{x:.12,y:.60,r:.16}},
  helmInitialFraction:.5,helmGrowthSeconds:.28,helmSpeedReference:7,helmMinimumFraction:.05,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.8,
  sailArea:.03,mastTop:.9,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:.7,boomLength:.15,sailLuff:.2,sailCPChord:.04,sailCPHeight:.8,
  // A short keel strip under the pump. The nozzle steers; the blade is token.
  daggerArea:.017,daggerDepth:.27,daggerCPY:-.21,daggerChord:.34,daggerX:-.76,keelTopY:-.16,keelBottomY:-.25,keelDownwash:0,
  rudderArea:.0057,rudderDepth:.5,rudderRootY:-.16,rudderChord:.08,rudderX:-1.52,
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.012,
  rollInertia:55,pitchInertia:168,yawInertia:186,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:30*D,rudderRate:150*D,rudderCenterRate:120*D,heldHelm:{slow:.9,fast:2.4,growth:.25},
  hand:[[0,30*D],[5,30*D],[9,26*D],[12,22*D],[15,18*D]],
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:132,yawQuadraticDamping:143,heaveDamping:1550,rollDamping:120,pitchDamping:825,
  cockpitMinX:-.70,cockpitMaxX:.42,cockpitHalfWidth:.44,cockpitFloorY:.05,cockpitRadius:.16,crewX:-.30,crewFloatVolume:.08,
  hydroNx:14,hydroNz:10,hydroNy:5,mastFloatVolume:.002,rigDragLinear:2,rigDragQuadratic:1,rigRollDamping:30,rigPitchDamping:60,rigYawDamping:30,capsizeAngle:88*D,
  // A four-stroke of 45 kW from a water scooter and its pump, on the jetski's
  // model. It idles with the bucket half down, and keeps some water running
  // through the nozzle when the bars are over.
  propulsion:{idle:1700,limit:7000,spool:.25,slow:.26,area:.005,jet:21.5,ram:.436,intake:.959,choke:0,assist:.35,bucket:.30,reverse:.52,
   positions:[{x:-1.552,y:-.12,z:0}],nozzle:{x:-1.525,y:-.12,z:0},exhaust:{x:-1.50,y:.05,r:.05},inlet:{x:-.86,y:-.17,z:0},bounce:.8,
   trim:{in:0,out:0,tilt:0,start:0,best:0,turn:0,rate:6,hand:[1,1,1],stop:.5,pivot:{x:-1.469,y:-.12}}},
  bottom:{transom:.14,entry:.556,rail:.034,chineWet:.352,skin:1.32,hump:.07,suck:1.1,slowWaves:.024,waves:.015,wavesPast:1.65,pitchDamping:4.19,rollDamping:6.01,slamLimit:2.6,flat:.1,
   strake:.7,tubeGrip:0,tubeRide:0,turnTrim:.463,turnDrag:.6,turnRoll:.9,turnPath:true,turnLimit:1.3,turnHeel:.45,turnWet:.2,turnTime:.08,turnHold:.1,yawHold:2,plough:.004,slipFrom:6,slipTo:11,
   centre:{x:-.415,y:-.09,z:0},waterBeam:1.09,runOut:.58,fullTo:.85},
  // The ride plate under the pump and the chines aft. They bite until they draw air.
  grip:{x:-.45,y:-.18,z:0,area:.13,slope:2.3,limit:2.6},
  flare:{at:[[.623,.07,.274],[.971,.11,.204],[1.276,.17,.123],[1.469,.25,.068]],angle:35*D,length:.33,height:.5,press:2,most:1},
  topsides:{at:[-1.04,-.208,.623],y:.12,z:.655,length:.86,lift:.05,slide:6,slam:1.87,drag:.10},transomArea:.167,
  // Sitting, the driver leans much less than one who stands.
  rider:{holds:[1.0,1.6],lean:.12,hip:.18,x:-.30,forward:.03,heel:20,feel:2.01,level:2.98,quick:.2,legs:14,push:50,swing:300,still:14,twist:80},
  windage:{front:.77,side:1.45,point:{x:-.35,y:.50,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:2.2,flotationVolume:.8,color:'#c5cacd'
 };
}
root.SailingMinijet={LINES,config};
});
