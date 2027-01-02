/* Optimist: the pram dinghy children learn in. One sailor, one sprit sail.
 * From the class rules (IODA 2024): hull 2.31 x 1.13 m, at least 35 kg, a
 * sprit sail of 3.3 m² with a luff of 1.73 m, a head of 1.24 m and a leech of
 * 2.80 m. The sprit runs from low on the mast to the peak. Mast, boom and
 * daggerboard positions are read off the class drawings. Weights of the rig,
 * the sailor and all hydrodynamic coefficients are estimates; where none is
 * known the Laser's are scaled, for she sails the same way.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
// Corners of the sail in its own plane: x aft from the mast along the boom, y
// up from the boom. The peak is where the head of 1.24 m from the throat meets
// the leech of 2.80 m from the clew. The sprit meets the mast .47 m up.
function sail(luff,head,leech,foot,snotter){
 // On the circle round the throat, the point a leech away from the clew.
 let lo=0,hi=Math.PI/2;
 for(let i=0;i<60;i++){const t=(lo+hi)/2,px=head*Math.sin(t),py=luff+head*Math.cos(t);(Math.hypot(foot-px,py)>leech?lo=t:hi=t);}
 const t=(lo+hi)/2,peak={x:head*Math.sin(t),y:luff+head*Math.cos(t)};
 const area=.5*(foot*peak.y+luff*peak.x),sprit=Math.hypot(peak.x,peak.y-snotter);
 return {peak,area,sprit,snotter};
}
function config(){
 const length=2.31,S=sail(1.73,1.24,2.80,1.94,.47);
 return {
  family:'laser',sprit:S,
  length,referenceWaterline:1.95,beam:1.13,hullDepth:.40,deckY:.30,planing:true,planingAreaFraction:.10,planingLiftSlope:1.0,planingMaxWeightFraction:.45,
  planingStrips:[[-.45,.30],[0,.44],[.45,.30]],
  crewMass:42,crewScale:.82,
  pressureTwist:30*D,pressureFlattening:.4,pressureTwistFrom:30,pressureTwistFull:110,crewHikingInset:.10,crewHikingLean:1.05,crewForeAftRange:.25,crewRoll:20*D,planingTrim:[2.0,3.6],crewCrossRate:2.2,boomSwingRate:4.8,
  crewPoseRate:4.2,crewPoseAcceleration:30,crewPoseResponse:.10,
  crewPoseReturnRate:4.8,crewPoseReturnAcceleration:38.4,crewPoseReturnResponse:.095,
  crewSideRate:3.8,crewSideAcceleration:18,crewSideResponse:.09,
  helmInitialFraction:.35,helmGrowthSeconds:.27,rudderMax:45*D,rudderRate:2.6,rudderCenterRate:2.6,helmSpeedReference:2.4,helmMinimumFraction:.35,
  // A box: flat panels, hard chines, flared sides and a bow transom that stands clear of the
  // water. Columns as the Laser's: x, half beam and height of the sheer, keel,
  // fullness of the section and the rise of the bottom. Water at 0 for 85 kg.
  lines:[[-1.155,.455,.285,-.020,11,.03],[-.90,.505,.290,-.055,13,.03],[-.55,.545,.295,-.072,14,.03],[-.20,.560,.300,-.078,14,.03],
   [.15,.555,.310,-.074,14,.03],[.45,.525,.330,-.052,13,.03],[.72,.470,.360,-.008,12,.03],[.95,.400,.400,.060,11,.03],[1.155,.325,.445,.160,9,.03]],
  gunwale:.018,deckCrown:0,stemHead:{x:1.155,y:.46},bowTransom:true,
  hullMass:35,rigMass:5,equipmentMass:4,hullCGX:-.08,hullCGY:.05,rigCGY:1.15,
  boomPush:60,sailCLMax:1.9,sailProfileCD:.045,sailInducedCD:.085,sailArea:+S.area.toFixed(2),mastX:.875,mastTop:.55+1.73+.12,mastDragArea:.06,boomY:.55,boomLength:2.0,sailLuff:1.73,sailCPChord:.95,sailCPHeight:1.35,
  daggerArea:.165,daggerDepth:.62,daggerChord:.30,daggerX:.10,keelDownwash:.5,rudderX:-1.19,rudderArea:.070,rudderChord:.21,rudderRake:.06,
  yawInertia:34,rollInertia:16,pitchInertia:22,boomInertia:1.4,boomDamping:4,
  cloth:true,sheetHelp:true,
  sheetCurve:.90,sheetReleaseRate:.85,sheetReleaseKeyRate:1.55,sheetRunFactor:4,
  // A short, full box makes a quarter more wave than the Laser at the same Froude number (estimate).
  residuary:[.33,.48,.69,1.10,1.73,2.70,4.25,6.3,8.7,12.2,17.0,23.8,31.9,40.4,48.8,56.8,64.6,72,78.8,84,87.5,90.4,93.1,96.6,100.6,105],trimDrag:600,hullLateralLinear:14,hullCrossflowCD:.9,
  attachedSwayFlow:.3,crewSlipAngle:60*D,
  yawLinearDamping:9,yawQuadraticDamping:8,rollDamping:110,
  // The whole boat inside the gunwale is open, from the transom to the bow tank.
  cockpitMinX:-1.08,cockpitMaxX:.78,cockpitNoseX:.78,cockpitShelfY:-.02,cockpitHalfWidth:.47,cockpitFloorY:-.02,cockpitRadius:.10,crewX:-.30,
  capsizeAngle:62*D,flotationVolume:.26,color:'#f2f2ee'
 };
}
root.SailingOptimist={config,sail};
});
