/* 12 Metre: a classic racing yacht of the International Rule, after Vim (US-15,
 * Olin Stephens, 1939). The 12 Metre class association gives for her 21.18 m
 * over all, 13.71 m on the waterline, 3.66 m beam, 2.67 m draught, 179 m² of
 * sail and 27.44 t, double-planked in wood (12mrclass.com/vim). The lines, the
 * split of the weights, the split of the sail area, the spinnaker and every
 * hydrodynamic coefficient and inertia are estimates.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
function config(){
 return {
  shortName:'12 Metre',
  // Her hull, deck and rig are drawn by tolvmeter-model.js.
  drawnBy:'TackTolvMeter',
  kind:'keelboat',length:21.2,referenceWaterline:14.0,beam:3.66,hullDepth:2.3,deckY:.95,rocker:.3,chinePower:2.4,
  // She is steered with a wheel.
  wheel:true,
  // Eleven figures are many: they are drawn as the far figure, without a face.
  plainCrew:true,
  // Her genoa is taken down while the spinnaker stands.
  jibDownUnderExtra:true,
  // The hull above the keel. Columns: x, half beam and height at the sheer, the
  // bottom at the middle, fullness of the section and the rise of the bottom.
  // Long overhangs: the waterline is about 13.7 m.
  lines:[[-10.6,.62,1.04,.62,2.6,.18],[-9.2,1.00,.99,.37,2.5,.22],[-7.6,1.34,.95,.17,2.6,.25],[-6.0,1.58,.92,-.36,2.8,.26],
   [-3.5,1.77,.91,-1.12,3.1,.26],[-.8,1.81,.93,-1.55,3.3,.26],[2.0,1.70,.99,-1.52,3.0,.28],[4.6,1.31,1.09,-1.05,2.5,.30],
   [6.6,.83,1.20,-.24,2.0,.33],[8.6,.40,1.31,.34,1.8,.34],[10.6,.015,1.45,1.35,1.6,.30]],
  gunwale:.05,deckCrown:.08,stemHead:{x:10.6,y:1.47},
  // About 27.6 t afloat with eleven aboard; 15 t of it is lead low in the keel.
  hullMass:8900,rigMass:1200,equipmentMass:1600,equipmentCGX:-1.6,ballastMass:15000,crewMass:880,hullCGX:-.4,hullCGY:.1,rigCGY:10.0,
  ballastX:.35,ballastY:-2.30,ballastVolume:1.32,keelBottomY:-2.70,keelTopY:-1.05,keelChord:6.0,keelArea:8.0,
  sailArea:180,mainArea:102,jibArea:78,extraSails:['spinnaker'],spinnakerArea:215,
  boomPush:1200,mastX:1.6,mastTop:27,boomY:2.40,boomLength:9.4,sailLuff:22.4,
  sailCPChord:3.2,runningPressureArm:.28,sailCPHeight:10.2,mainCPX:-1.4,mainCPHeight:10.4,jibCPX:3.6,jibCPHeight:8.4,
  jibTackX:8.6,jibTackY:1.40,jibHeadX:1.62,jibHeadY:22.0,jibLuff:21.7,
  daggerArea:8.0,daggerDepth:2.75,daggerCPY:-1.6,daggerChord:5.0,daggerX:.35,keelDownwash:.5,
  // The rudder hangs behind the long keel.
  rudderArea:2.0,rudderChord:.95,rudderX:-4.9,rudderRootY:-.35,rudderDepth:3.35,rudderRake:-.8,
  yawInertia:520000,rollInertia:24000,pitchInertia:520000,boomInertia:650,boomDamping:1500,
  // Residuary resistance: a heavy boat of fine ends (estimate, tuned to 8-9 kn
  // to windward and 9-10 kn off the wind).
  residuary:[.04,.08,.15,.28,.48,.82,1.35,2.0,2.9,4.2,7.2,13.5,23,35,49,58,66,73,79,83,87,90,93,96],
  hullWaveHeelDrag:2.5,hullLateralLinear:520,hullCrossflowCD:.85,
  yawLinearDamping:17000,yawQuadraticDamping:26000,rollDamping:52000,
  helmInitialFraction:.28,helmGrowthSeconds:.45,helmSpeedReference:3.6,helmMinimumFraction:.34,
  crewPoseRate:1.7,crewPoseAcceleration:5,crewPoseResponse:.18,crewPoseReturnRate:1.7,crewPoseReturnAcceleration:5,crewPoseReturnResponse:.18,
  boomMin:5*D,boomMax:82*D,boomSwingRate:1.2,sheetRate:.16,sheetCurve:.78,sheetReleaseKeyRate:.8,sheetRunFactor:2,rudderMax:35*D,rudderRate:.75,camber:.13,baseTwist:6*D,
  sailProfileCD:.046,sailInducedCD:.10,sailCLMax:2.32,sailFloggingCD:.04,foilProfileCD:.009,mastDragArea:3.2,railDragArea:.55,broachYaw:.0016,
  pressureTwist:36*D,pressureFlattening:.62,pressureTwistFrom:35,pressureTwistFull:130,
  drawnCloth:true,
  // The cloth of the cruiser's sails.
  cut:'yacht',
  // Class, country and number on her mainsail.
  sailMark:['12','D','12'],
  cleats:[{x:8.4,rise:.35},{x:.6,rise:0},{x:-9.0,rise:.06}],
  // A long, shallow working deck from the wheel to abaft the mast.
  cockpitMinX:-8.0,cockpitMaxX:-.4,cockpitHalfWidth:.95,cockpitFloorY:.42,cockpitRadius:.18,crewX:-7.3,
  // Eleven: the helmsman at the wheel and ten along the working deck.
  crewOffsets:[0,1.5,2.05,2.6,3.15,3.7,4.25,4.8,5.35,5.9,6.45],crewForeAftRange:.25,
  crewStepsAft:[0,.1,.15,.2,.25,.25,.25,.25,.25,.25,.25],crewStepsFore:[0,.2,.25,.3,.35,.35,.35,.35,.35,.35,.35],crewFloatVolume:.9,
  hydroNx:18,hydroNz:8,hydroNy:5,mastFloatVolume:.12,rigDragLinear:90,rigDragQuadratic:65,
  rigRollDamping:30000,rigPitchDamping:70000,rigYawDamping:22000,capsizeAngle:115*D,
  hullWetRigDrag:6,hullWetRigLateralDrag:2.6,
  ironsSpeed:.8,ironsYawAcceleration:.018,ironsMaxYawRate:4*D,courseScale:4.5,
  flotationVolume:55,color:'#1c2e4a'
 };
}
root.SailingTolvMeter={config};
});
