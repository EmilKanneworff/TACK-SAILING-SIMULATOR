/* Racerkat 40: an offshore racing catamaran, two narrow sponsons with a tunnel
 * under the wing deck between them and two V8 racing outboards. She follows
 * Mystic's 40-foot catamaran: 43'10" (13.4 m) over all with the engines, a beam
 * of 11' (3.35 m), about 3.1 t dry and two outboards of 450 to 500 hp are
 * published, and over 100 mph. With fuel and two people she weighs some 3.9 t.
 * Her deadrise, propellers, gearing and the split of the weights are estimates.
 * The forces are in powerboat.js; `tunnel` is the air under her wing deck.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180;
const {line}=root.PowerboatLines;
// One sponson, measured from its own middle: a sharp V of 24 degrees, hard
// chines, nearly upright sides and a stem that rakes up to the deck.
const LINES={
 transom:-6.40,stem:6.40,
 keel:line([[-6.40,-.46],[0,-.47],[2.72,-.43],[4.40,-.28],[5.56,.04],[6.14,.36],[6.40,.66]]),
 chineY:line([[-6.40,-.24],[0,-.24],[2.72,-.19],[4.40,-.04],[5.56,.24],[6.14,.50],[6.40,.69]]),
 chineZ:line([[-6.40,.49],[0,.50],[2.72,.47],[4.40,.36],[5.56,.21],[6.14,.10],[6.40,.02]]),
 side:{y:line([[-6.40,.45],[0,.48],[4.40,.58],[6.40,.74]]),
  z:line([[-6.40,.525],[0,.525],[2.72,.50],[4.40,.39],[5.56,.23],[6.14,.11],[6.40,.03]])},
 // The deck edge of one sponson.
 sheer:{y:line([[-6.40,.76],[0,.78],[4.40,.79],[6.40,.80]]),
  z:line([[-6.40,.50],[0,.51],[2.72,.48],[4.40,.37],[5.56,.22],[6.14,.11],[6.40,.03]])}
};
root.PowerboatLines.LINES.racerkat=LINES;
// The sponsons' middles lie this far either side of hers, and the wing deck's
// underside, the roof of the tunnel, this far above the water at rest.
const HULLS=1.15,HULL_BEAM=1.05,DECK=.78,TUNNEL_ROOF=.34;
function config(){
 const length=13.4,beam=2*HULLS+HULL_BEAM,stations=[-6.4,-4.2,-2.1,0,1.45,2.72,3.55,4.4,5.0,5.56,6.14,6.35];
 return {
  shortName:'Racerkat 40',kind:'motor',hullType:'catamaran',ignition:'outboard',keyRocks:true,vee:true,length,referenceWaterline:11.2,beam,hullBeam:HULL_BEAM,hullOffsets:[-HULLS,HULLS],hullDepth:1.25,deckY:DECK,tunnelRoof:TUNNEL_ROOF,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,Math.max(.02,LINES.side.z(x))/(HULL_BEAM/2)]),
  // Hull, deck and a filled tank; two outboards of some 320 kg on the transoms.
  // She carries less extra than most. Far above her design speed she
  // porpoises, and with a fifth more weight aft she rolled to 33 degrees.
  engine:{hp:500,kg:320,x:-6.75,y:.60,carries:.05},
  hullMass:2900,hullCGX:-.90,hullCGY:.12,equipmentMass:680,equipmentCGX:-6.3,rigMass:100,mastX:-1.0,rigCGY:.9,crewMass:85,
  helmInitialFraction:.3,helmGrowthSeconds:.45,helmSpeedReference:14,helmMinimumFraction:.02,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.7,
  sailArea:.1,mastTop:1.4,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:1.2,boomLength:.3,sailLuff:.4,sailCPChord:.1,sailCPHeight:1.2,
  // A short skeg under each sponson, and the two drives as steering blades.
  boardOffsets:[-HULLS,HULLS],daggerArea:.14,daggerDepth:.66,daggerCPY:-.50,daggerChord:1.4,daggerX:-4.6,keelTopY:-.45,keelBottomY:-.56,keelDownwash:0,
  rudderArea:.10,rudderDepth:1.62,rudderRootY:-.40,rudderChord:.22,rudderX:-6.95,rudderOffsets:[-HULLS,HULLS],
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.012,
  rollInertia:3500,pitchInertia:32000,yawInertia:35000,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:28*D,rudderRate:26*D,rudderCenterRate:40*D,
  // Small movements of the wheel at speed, a little more lock than at first
  // (owner, 30 Dec): full wheel at 99 knots turns her on some 500 m.
  hand:[[0,34*D],[6,32*D],[12,24*D],[20,13*D],[30,8.5*D],[40,6*D],[52,4.5*D]],
  // She does not lean out in a turn, so on Easy the skipper barely lifts.
  handling:{gasCut:.1,gasBack:2},
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:4000,yawQuadraticDamping:12000,heaveDamping:22000,rollDamping:18000,pitchDamping:30000,
  cockpitMinX:-4.6,cockpitMaxX:-2.1,cockpitHalfWidth:.95,cockpitFloorY:.40,cockpitRadius:.2,crewX:-3.1,crewFloatVolume:.08,
  hydroNx:18,hydroNz:8,hydroNy:5,mastFloatVolume:.01,rigDragLinear:14,rigDragQuadratic:10,rigRollDamping:900,rigPitchDamping:2500,rigYawDamping:900,capsizeAngle:104*D,
  // Two supercharged V8 outboards of 500 hp, their low gearcases running high
  // so that the propellers only just stay under.
  propulsion:{idle:650,limit:6400,astern:3000,gear:1.60,diameter:.40,pitch:.81,inertia:.55,
   kt:.24,advance:2.38,kq0:.100,kq1:.046,blade:.55,cavitation:.0725,reverse:.55,twist:{ahead:.18,astern:.50},
   torque:[[0,300],[650,400],[2000,560],[3000,620],[4000,660],[5000,660],[6000,620],[6400,560],[6600,0]],
   load:[[650,60],[1500,140],[2500,260],[3500,400],[4500,520],[5500,610],[6400,650]],droop:1.5,
   gearcase:.12,air:.3,bounce:.6,airFrom:8,airTo:16,
   trim:{in:-5,out:12,tilt:70,start:-1,best:8,high:[[60,12],[96,6.4],[125,3.5]],turn:4,rate:4,hand:[5,12,30],stop:.5,pivot:{x:-6.45,y:.60}},
   positions:[{x:-7.05,y:-.52,z:-HULLS},{x:-7.05,y:-.52,z:HULLS}]},
  bottom:{transom:.42,entry:.60,rail:.08,chineWet:.55,skin:.42,hump:.05,slowWaves:.018,waves:.026,wavesPast:1.65,pitchDamping:4,rollDamping:4,slamLimit:2,flat:.2,
   strake:.55,tubeGrip:0,tubeRide:0,turnTrim:.25,turnDrag:.25,turnRoll:.08,turnLimit:.7,turnWet:.2,turnTime:.6,turnHold:.1,yawHold:2600,plough:.004,slipFrom:6,slipTo:11,
   centre:{x:-1.6,y:-.2,z:0},waterBeam:1.7,runOut:1.2,fullTo:2},
  // Air under the wing deck: its area, where its lift acts, how much it lifts
  // flat and for each radian of bow up, its most, and the most of her weight.
  tunnel:{area:2*(HULLS-HULL_BEAM/2)*9,x:-2.0,y:TUNNEL_ROOF,lift:.22,slope:1.6,most:.48,share:.38},
  windage:{front:1.6,side:8,point:{x:-1.0,y:.55,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:4,flotationVolume:12,color:'#c3121b'
 };
}
root.SailingRacerkat={LINES,HULLS,HULL_BEAM,DECK,TUNNEL_ROOF,config};
});
