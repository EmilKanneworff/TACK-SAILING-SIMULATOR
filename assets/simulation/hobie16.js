/* Hobie 16: a beach catamaran of 5.05 x 2.42 m with 4.64 m on the waterline,
 * a sailing platform of 145 kg, 13.77 m² of fully battened mainsail and a jib of
 * 5.12 m² on an 8 m rotating mast, two on the wire. Those figures are the
 * published ones. The hulls, weight distribution, inertias, drag, the lift of
 * the two asymmetric hulls and the speeds are estimates: no measured polar of
 * the class was found.
 *
 * She has no daggerboards. Each hull carries a long shallow blade that stands
 * for the lift of its flat outer side (boardOffsets), and a rudder of its own.
 * The crew, their trapezes and their help with the balance are the skiff's, see
 * skiff.js; `wings.seats` puts them on a cat.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
// Hull centres, and the deck of a hull above the still water.
const APART=1.03,HULL=.36,DECK=.34;
// The edge the two stand on: the outer gunwale of either hull. No panels of its
// own, so nothing floats or is drawn for it (`hull`).
const EDGE={r:APART+HULL/2,y:DECK+.04};
// Inside, on the windward hull, and out on the wire. Pelvis r and y, lean, boot r and y.
const seats=crew=>[
 {r:crew?.30:.55,y:.62,lean:-.08,foot:crew?.50:.75,sole:.44,turn:crew?.80:.55,step:.17},
 {r:1.12,y:.66,lean:.18,foot:.78,sole:.44,turn:.35,step:.18},
 {r:EDGE.r+.91,y:EDGE.y+.14,lean:80*D,foot:EDGE.r,sole:EDGE.y,turn:.06,step:.15}
];
// Wave and form resistance in thousandths of the weight, by Froude number from
// .125 in steps of .025. Two slender hulls have no hump to climb: the curve
// rises steadily. Set so that she sails about the speeds estimated for her.
const curve=points=>{
 const out=[];
 for(let froude=.125;froude<=1.7001;froude+=.025){
  let i=1;while(i<points.length-1&&froude>points[i][0])i++;
  const [a,u]=points[i-1],[b,v]=points[i];
  out.push(u+(v-u)*(froude-a)/(b-a));
 }
 return out;
};
function config(){
 return {
  shortName:'Hobie 16',kind:'dinghy',hullType:'catamaran',hullOffsets:[-APART,APART],boardOffsets:[-APART,APART],
  length:5.05,referenceWaterline:4.64,beam:2.42,hullBeam:HULL,hullDepth:.50,deckY:DECK,rocker:.20,chinePower:2.2,courseScale:1.4,
  // Fine bows, a full run and a narrow transom. Shares of length and hull beam.
  shape:[[-.49,.52],[-.38,.76],[-.20,.96],[.02,1],[.20,.96],[.36,.82],[.46,.55],[.51,.06]],
  wings:{hull:true,seats:[seats(false),seats(true)],from:-1.75,to:.20,inner:APART-HULL/2,outer:EDGE.r,low:DECK,rise:.02,thick:0,strips:5,rides:13*D},
  hullMass:105,rigMass:30,equipmentMass:10,crewMass:150,hullCGX:-.18,hullCGY:.26,rigCGY:3.6,equipmentCGX:-.60,
  rollInertia:45,pitchInertia:330,yawInertia:360,
  sailArea:18.89,mainArea:13.77,jibArea:5.12,
  // Light, on two hulls and with little to turn, her jib alone blows her bow
  // round from head to wind at .13 rad/s, which is no tack.
  boomPush:200,jibBlownTurn:.2,mastX:.55,mastTop:8.55,boomY:1.12,boomLength:2.45,sailLuff:7.25,headWidth:.26,sailStrips:[[.44,.16],[.34,.49],[.22,.81]],
  drawnCloth:true,oneRig:true,
  // Drawn with the 29er's film; her jib has its own foot and sheets to the front beam's track.
  cut:'29er',jibCloth:{footLength:1.65,lead:{aft:0,y:.50,near:.35,far:.60,fore:.90,hard:.15}},sailCPChord:.95,sailCPHeight:3.85,mainCPX:-.35,mainCPHeight:3.95,jibCPX:1.05,jibCPHeight:2.75,
  jibTackX:2.20,jibTackY:.52,jibHeadX:.55,jibHeadY:6.55,jibLuff:6.25,
  sailCLMax:2.20,sailProfileCD:.050,sailInducedCD:.125,sailFloggingCD:.05,mastDragArea:.30,
  boomMin:6*D,boomMax:80*D,boomInertia:8,boomDamping:20,boomSwingRate:3.4,camber:.11,baseTwist:8*D,pressureTwist:46*D,pressureFlattening:.8,pressureTwistFrom:40,pressureTwistFull:150,
  sheetRate:.34,sheetCurve:.86,sheetReleaseRate:.95,sheetReleaseKeyRate:1.65,sheetRunFactor:5,
  // The lift of the two hulls: shallow and long, so it needs way on to hold her.
  daggerArea:.46,daggerDepth:.42,daggerChord:1.50,daggerX:-.05,keelTopY:-.12,keelBottomY:-.42,foilProfileCD:.010,foilLiftSlope:2.4,keelDownwash:.3,
  // Two kick-up rudders on a tiller bar.
  rudderX:-2.52,rudderArea:.15,rudderDepth:.94,rudderChord:.17,rudderOffsets:[-APART,APART],
  helmInitialFraction:.34,helmGrowthSeconds:.28,rudderMax:38*D,rudderRate:2.0,rudderCenterRate:2.3,helmSpeedReference:3.6,helmMinimumFraction:.12,
  residuary:curve([[.125,.1],[.25,.7],[.35,2.2],[.45,6],[.55,11],[.70,17],[.90,24],[1.10,31],[1.30,41],[1.50,55],[1.70,72]]),
  trimDrag:420,hullLateralLinear:34,hullCrossflowCD:.55,attachedSwayFlow:.3,
  yawLinearDamping:170,yawQuadraticDamping:300,rollDamping:260,
  // A buried lee bow trips her over it.
  capsizeAngle:82*D,crewSlipAngle:60*D,pitchpole:34*D,
  crewPoseRate:1.9,crewPoseAcceleration:9,crewPoseResponse:.13,crewPoseReturnRate:2.6,crewPoseReturnAcceleration:14,crewPoseReturnResponse:.11,
  crewSideRate:1.7,crewSideAcceleration:6,crewSideResponse:.16,crewCrossRate:1.7,crewForeAftRange:1.0,planingTrim:[3,6],
  stepParts:2,crewX:-.72,crewOffsets:[-.45,.35],crewFloatVolume:.150,shiftReach:.75,poseNames:['Inde','På skroget','Trapez'],
  wireHands:[{aft:[.28,.17,-.14],fore:'thigh'},{aft:[.12,.16,.0],fore:[.0,.19,.13]}],
  // There is no well: the trampoline lets everything through.
  cockpitMinX:-1.85,cockpitMaxX:.35,cockpitHalfWidth:.02,cockpitFloorY:DECK,cockpitRadius:.01,
  hydroNx:20,hydroNz:6,hydroNy:6,mastFloatVolume:.060,rigDragLinear:12,rigDragQuadratic:7,rigRollDamping:330,rigPitchDamping:300,rigYawDamping:230,
  color:'#e8e4d8'
 };
}
root.SailingHobie16={config,APART,HULL,DECK};
});
