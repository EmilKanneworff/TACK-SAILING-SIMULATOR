/* Racerkat 40: an offshore racing catamaran of about 12 x 3.4 m, two narrow
 * sponsons with a tunnel under the wing deck between them and two petrol
 * racing engines of 1100 hp on surface-piercing drives. The hull is drawn after
 * photographs of Mystic's 40-foot catamaran, whose length (43'10" over all) and
 * beam (11') are published; her engines, weight, propellers and the split of
 * the weights are estimates for a heavy race boat, not that maker's figures.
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
 transom:-6.10,stem:6.10,
 keel:line([[-6.10,-.46],[0,-.47],[2.6,-.43],[4.2,-.28],[5.3,.04],[5.85,.36],[6.10,.66]]),
 chineY:line([[-6.10,-.24],[0,-.24],[2.6,-.19],[4.2,-.04],[5.3,.24],[5.85,.50],[6.10,.69]]),
 chineZ:line([[-6.10,.49],[0,.50],[2.6,.47],[4.2,.36],[5.3,.21],[5.85,.10],[6.10,.02]]),
 side:{y:line([[-6.10,.45],[0,.48],[4.2,.58],[6.10,.74]]),
  z:line([[-6.10,.525],[0,.525],[2.6,.50],[4.2,.39],[5.3,.23],[5.85,.11],[6.10,.03]])},
 // The deck edge of one sponson.
 sheer:{y:line([[-6.10,.76],[0,.78],[4.2,.79],[6.10,.80]]),
  z:line([[-6.10,.50],[0,.51],[2.6,.48],[4.2,.37],[5.3,.22],[5.85,.11],[6.10,.03]])}
};
root.PowerboatLines.LINES.racerkat=LINES;
// The sponsons' middles lie this far either side of hers, and the wing deck's
// underside, the roof of the tunnel, this far above the water at rest.
const HULLS=1.18,HULL_BEAM=1.05,DECK=.78,TUNNEL_ROOF=.34;
function config(){
 const length=12.2,beam=2*HULLS+HULL_BEAM,stations=[-6.1,-4,-2,0,1.4,2.6,3.4,4.2,4.8,5.3,5.85,6.05];
 return {
  shortName:'Racerkat 40',kind:'motor',hullType:'catamaran',ignition:'v8',vee:true,length,referenceWaterline:10.6,beam,hullBeam:HULL_BEAM,hullOffsets:[-HULLS,HULLS],hullDepth:1.25,deckY:DECK,tunnelRoof:TUNNEL_ROOF,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,Math.max(.02,LINES.side.z(x))/(HULL_BEAM/2)]),
  // Hull, deck and fuel; two engines of some 600 kg with their drives aft.
  hullMass:3500,hullCGX:-.90,hullCGY:.12,equipmentMass:1500,equipmentCGX:-4.3,rigMass:100,mastX:-1.0,rigCGY:.9,crewMass:85,
  helmInitialFraction:.3,helmGrowthSeconds:.45,helmSpeedReference:14,helmMinimumFraction:.02,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.7,
  sailArea:.1,mastTop:1.4,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:1.2,boomLength:.3,sailLuff:.4,sailCPChord:.1,sailCPHeight:1.2,
  // A short skeg under each sponson, and the two drives as steering blades.
  boardOffsets:[-HULLS,HULLS],daggerArea:.14,daggerDepth:.66,daggerCPY:-.50,daggerChord:1.4,daggerX:-4.4,keelTopY:-.45,keelBottomY:-.56,keelDownwash:0,
  rudderArea:.10,rudderDepth:1.62,rudderRootY:-.40,rudderChord:.22,rudderX:-6.45,rudderOffsets:[-HULLS,HULLS],
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.012,
  rollInertia:5000,pitchInertia:42000,yawInertia:46000,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:28*D,rudderRate:26*D,rudderCenterRate:40*D,
  // Small movements of the wheel at speed: at 90 knots two degrees turn her.
  hand:[[0,28*D],[6,26*D],[12,16*D],[20,8*D],[30,5.5*D],[40,4*D],[52,3*D]],
  // On Easy the skipper takes some of the gas off in a fast turn, and gives it back soon.
  handling:{gasCut:.45,gasBack:2},
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:4000,yawQuadraticDamping:12000,heaveDamping:22000,rollDamping:18000,pitchDamping:30000,
  cockpitMinX:-4.6,cockpitMaxX:-2.1,cockpitHalfWidth:.95,cockpitFloorY:.40,cockpitRadius:.2,crewX:-3.1,crewFloatVolume:.08,
  hydroNx:18,hydroNz:8,hydroNy:5,mastFloatVolume:.01,rigDragLinear:14,rigDragQuadratic:10,rigRollDamping:900,rigPitchDamping:2500,rigYawDamping:900,capsizeAngle:104*D,
  // Two supercharged V8s of 1100 hp, geared to surface-piercing propellers.
  propulsion:{idle:750,limit:6000,astern:2600,gear:1.25,diameter:.42,pitch:.80,inertia:.9,
   kt:.22,advance:1.93,kq0:.110,kq1:.060,blade:.55,cavitation:.0725,reverse:.55,twist:{ahead:.18,astern:.45},
   torque:[[0,700],[750,900],[2000,1200],[3000,1420],[4500,1500],[5500,1440],[6000,1340],[6200,0]],
   load:[[750,150],[1500,320],[2500,600],[3500,900],[4500,1200],[5500,1400],[6000,1470]],droop:1.5,
   gearcase:.14,air:.3,bounce:.6,airFrom:8,airTo:16,
   trim:{in:-4,out:8,tilt:30,start:-1,best:2,turn:1,rate:3,hand:[3,8,20],stop:.5,pivot:{x:-6.10,y:-.20}},
   exhaust:{x:-6.12,y:.10,r:.14},
   positions:[{x:-6.60,y:-.52,z:-HULLS},{x:-6.60,y:-.52,z:HULLS}]},
  bottom:{transom:.42,entry:.60,rail:.08,chineWet:.55,skin:.84,hump:.05,slowWaves:.018,waves:.026,wavesPast:1.65,pitchDamping:4,rollDamping:4,slamLimit:2,flat:.2,
   strake:.55,tubeGrip:0,tubeRide:0,turnTrim:.25,turnDrag:.25,turnRoll:.08,turnLimit:.7,turnWet:.2,turnTime:.6,turnHold:.1,yawHold:2600,plough:.004,slipFrom:6,slipTo:11,
   centre:{x:-1.6,y:-.2,z:0},waterBeam:1.7,runOut:1.2,fullTo:2},
  // Air under the wing deck: its area, where its lift acts, how much it lifts
  // flat and for each radian of bow up, its most, and the most of her weight.
  tunnel:{area:2*(HULLS-HULL_BEAM/2)*9,x:-2.0,y:TUNNEL_ROOF,lift:.16,slope:1.6,most:.42,share:.30},
  windage:{front:2.2,side:8,point:{x:-1.0,y:.55,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:4,flotationVolume:12,color:'#c3121b'
 };
}
root.SailingRacerkat={LINES,HULLS,HULL_BEAM,DECK,TUNNEL_ROOF,config};
});
