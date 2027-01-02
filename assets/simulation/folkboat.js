/* Nordisk Folkebåd: Tord Sundén's clinker-built long-keeler of 1941.
 * Sizes and weights from the class rules (NFIA 2025-2028): 7.68 x 2.20 m, 6.00 m
 * on the waterline, 1.20 m draught, 1930 kg with a cast iron keel of 1000 kg,
 * 24 m² of mainsail and jib and no spinnaker, two or three aboard. The lines,
 * the mast and the sail plan are read off Sundén's drawings of 1941 (Swedish
 * National Maritime Museum). All hydrodynamic coefficients, inertias and the
 * split of the light weights are estimates, tuned until her speeds lie close to
 * the few that are published for the class.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
function config(){
 return {
  // Short for the lists that are tight for room.
  shortName:'Folkebåd',
  drawnBy:'TackFolkboat',
  kind:'keelboat',length:7.68,referenceWaterline:6.0,beam:2.20,hullDepth:1.05,deckY:.62,rocker:.2,chinePower:2.4,
  // The hull above the keel, read off the lines plan. Columns: x, half beam and
  // height at the sheer, the bottom at the middle, fullness of the section and
  // the rise of the bottom. Water at 0 with the class weight and three aboard.
  // She has a raked transom that leans aft, so the aftermost row is high.
  lines:[[-3.81,.56,.70,.55,2.4,.20],[-3.37,.75,.645,.04,2.3,.24],[-2.83,.90,.61,-.20,2.4,.26],[-1.83,1.05,.575,-.40,2.7,.25],
   [-.34,1.10,.565,-.49,3.0,.24],[.64,1.00,.595,-.47,2.8,.25],[1.65,.73,.66,-.35,2.4,.28],[2.64,.40,.76,-.12,2.0,.30],[3.15,.22,.81,.10,1.8,.30],[3.84,.012,.88,.80,1.6,.30]],
  gunwale:.035,deckCrown:.05,stemHead:{x:3.84,y:.90},
  // 1000 kg of iron low in the keel; 600 kg of hull and deck, the class minimum in glass fibre.
  hullMass:640,rigMass:70,equipmentMass:220,equipmentCGX:-.6,ballastMass:1000,crewMass:225,hullCGX:-.18,hullCGY:.10,rigCGY:3.9,
  ballastX:-.25,ballastY:-1.02,ballastVolume:.135,keelBottomY:-1.20,keelTopY:-.42,keelChord:3.0,keelArea:2.30,
  boomPush:300,sailArea:24,mainArea:16.8,jibArea:7.2,mastX:1.02,mastTop:10.30,boomY:1.58,boomLength:3.40,sailLuff:8.55,
  sailCPChord:1.35,runningPressureArm:.28,sailCPHeight:4.4,mainCPX:-.35,mainCPHeight:4.5,jibCPX:2.0,jibCPHeight:3.4,
  jibTackX:3.10,jibTackY:.76,jibHeadX:1.05,jibHeadY:6.90,jibLuff:6.47,
  daggerArea:2.30,daggerDepth:1.20,daggerCPY:-.70,daggerChord:2.6,daggerX:-.15,keelDownwash:.5,
  // The rudder hangs on the raked sternpost at the after end of the keel.
  rudderArea:.55,rudderChord:.42,rudderX:-3.42,rudderRootY:.10,rudderDepth:1.67,rudderRake:-1.0,
  // Yaw takes in the water the long keel drags sideways with it (estimate).
  yawInertia:9000,rollInertia:900,pitchInertia:6500,boomInertia:28,boomDamping:70,
  // Residuary resistance: the cruiser's table (ORC VPP 2023) scaled for a heavier
  // displacement and then tuned to the published speeds (estimate).
  residuary:[.04,.08,.16,.32,.58,1,1.7,2.6,3.9,6.2,12.3,25.6,38.1,49.3,58.8,66.8,73.4,78.7,82.9,86.4,89.6,92.5,95.1,97.5],
  hullWaveHeelDrag:2.0,hullLateralLinear:90,hullCrossflowCD:.85,
  yawLinearDamping:650,yawQuadraticDamping:900,rollDamping:2000,
  helmInitialFraction:.26,helmGrowthSeconds:.36,helmSpeedReference:2.6,helmMinimumFraction:.34,
  crewPoseRate:2.4,crewPoseAcceleration:8,crewPoseResponse:.14,crewPoseReturnRate:2.4,crewPoseReturnAcceleration:8,crewPoseReturnResponse:.14,
  boomMin:5*D,boomMax:82*D,boomSwingRate:2.2,sheetRate:.22,sheetCurve:.80,sheetReleaseKeyRate:1.0,sheetRunFactor:2,rudderMax:38*D,rudderRate:1.2,camber:.13,baseTwist:6*D,
  sailProfileCD:.046,sailInducedCD:.11,sailCLMax:2.2,foilProfileCD:.010,
  // The bending mast with its jumper struts opens the upper leech in a blow (estimate).
  pressureTwist:42*D,pressureFlattening:.45,pressureTwistFrom:25,pressureTwistFull:120,
  drawnCloth:true,
  cleats:[{x:3.35,rise:.2},{x:.1,rise:0},{x:-3.55,rise:.08}],
  cockpitMinX:-2.95,cockpitMaxX:-1.10,cockpitHalfWidth:.78,cockpitFloorY:.16,cockpitRadius:.10,crewX:-2.40,
  crewOffsets:[0,.68,1.20],crewForeAftRange:.25,crewStepsAft:[0,.12,.18],crewStepsFore:[0,.30,.30],crewFloatVolume:.216,
  hydroNx:14,hydroNz:8,hydroNy:5,mastFloatVolume:.035,rigDragLinear:14,rigDragQuadratic:10,
  rigRollDamping:1400,rigPitchDamping:2600,rigYawDamping:900,capsizeAngle:115*D,
  hullWetRigDrag:4,hullWetRigLateralDrag:1.6,
  ironsSpeed:.6,ironsYawAcceleration:.035,ironsMaxYawRate:7*D,courseScale:2.4,
  flotationVolume:5,color:'#8a4a24'
 };
}
root.SailingFolkboat={config};
});
