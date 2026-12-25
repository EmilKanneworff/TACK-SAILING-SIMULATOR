/* Lines and weights of the powerboats. SI units, x forward, y up from the
 * waterline at rest, z to starboard.
 * RIB 600: length 9.45 m, beam 2.70 m, twin 300 hp outboards and about 2300 kg
 * under way are published for the boat she is modelled on. Deadrise, tube
 * size, centre of gravity and the split of the weights are estimates.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// A fair line through a few drawn points: a monotone cubic, read by position.
function line(points){
 const n=points.length,slope=[],tangent=[];
 for(let i=0;i<n-1;i++)slope.push((points[i+1][1]-points[i][1])/(points[i+1][0]-points[i][0]));
 for(let i=0;i<n;i++){
  const a=slope[i-1],b=slope[i];
  tangent.push(a==null?b:b==null?a:a*b<=0?0:2*a*b/(a+b));
 }
 return x=>{
  const q=clamp(x,points[0][0],points[n-1][0]);
  let i=1;while(i<n-1&&q>points[i][0])i++;
  const [x0,y0]=points[i-1],[x1,y1]=points[i],w=x1-x0,t=(q-x0)/w,u=t*t,v=u*t;
  return (2*v-3*u+1)*y0+(v-2*u+t)*w*tangent[i-1]+(3*u-2*v)*y1+(v-u)*w*tangent[i];
 };
}
const RIB={
 transom:-4.20,stem:4.45,
 // The V-bottom: keel, chine height and chine half-beam. 24 degrees aft.
 keel:line([[-4.2,-.50],[0,-.50],[1.6,-.47],[2.8,-.33],[3.6,-.08],[4.15,.28],[4.45,.58]]),
 chineY:line([[-4.2,-.075],[-1,-.065],[1,-.03],[2.4,.07],[3.4,.22],[4.1,.42],[4.45,.58]]),
 chineZ:line([[-4.2,.96],[-1,.98],[1,.94],[2.4,.78],[3.4,.50],[4.1,.20],[4.45,.02]]),
 // The tubes run past the transom and end in cones.
 tube:{aft:-4.72,bow:4.45,
  y:line([[-4.72,.30],[0,.32],[2,.40],[3.4,.54],[4.45,.68]]),
  z:line([[-4.72,1.08],[1,1.08],[2.4,.94],[3.4,.68],[4.1,.36],[4.45,0]]),
  radius:line([[-4.72,.05],[-4.45,.17],[-4.1,.27],[2.4,.27],[4.45,.26]])}
};
const LINES={rib:RIB};
// Height of the underside at a point on the plan: bottom, side, then tube.
function bottom(p,x,z){
 const v=LINES[p.id],r=Math.abs(z),keel=v.keel(x),chine=v.chineZ(x);
 if(r<=chine)return Math.min(p.deckY,keel+(v.chineY(x)-keel)*r/Math.max(.02,chine));
 const t=v.tube,R=t.radius(x),off=clamp(r-t.z(x),-R,R);
 return Math.min(p.deckY,Math.max(v.chineY(x),t.y(x)-Math.sqrt(R*R-off*off)));
}
function rib(load){
 const full=load==='full',length=9.45,beam=2.70,half=beam/2,stations=[-4.2,-2,0,1,1.8,2.4,3,3.4,3.8,4.1,4.4,4.6,4.72];
 return {
  shortName:'RIB 600',kind:'motor',vee:true,length,referenceWaterline:7.9,beam,hullDepth:1.08,deckY:.58,rocker:0,chinePower:1,
  shape:stations.map(x=>[x/length,x>4.45?Math.max(.02,Math.sqrt(Math.max(0,.0729-(x-4.45)**2)))/half:Math.min(half,RIB.tube.z(x)+RIB.tube.radius(x))/half]),
  // Two engines of about 270 kg hang on the transom. Full load is three
  // people, their gear and a filled tank.
  hullMass:1105+(full?325:0),hullCGX:-.50,hullCGY:full?.06:-.02,equipmentMass:560,equipmentCGX:-4.62,rigMass:225,mastX:-1.25,rigCGY:.95,crewMass:85,
  helmInitialFraction:.45,helmGrowthSeconds:.40,helmSpeedReference:9,helmMinimumFraction:.03,helmReverseThreshold:.25,helmForwardThreshold:.25,helmGain:.8,
  sailArea:.2,mastTop:2.3,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:1.6,boomLength:.3,sailLuff:.6,sailCPChord:.1,sailCPHeight:1.8,
  // A short keel strip, and the lower units as the steering blades.
  daggerArea:.012,daggerDepth:.60,daggerCPY:-.55,daggerChord:.5,daggerX:-3.2,keelTopY:-.48,keelBottomY:-.54,keelDownwash:0,
  rudderArea:.22,rudderDepth:1.53,rudderRootY:-.50,rudderChord:.27,rudderX:-4.78,rudderOffsets:[-.38,.38],
  foilLiftSlope:2.4,foilInducedCD:.20,foilProfileCD:.021,
  rollInertia:1750,pitchInertia:5600,yawInertia:5900,boomInertia:1,boomDamping:2,boomMin:0,boomMax:1*D,sheetRate:.3,
  rudderMax:32*D,rudderRate:36*D,rudderCenterRate:45*D,
  // How far a hand turns the engines at each speed in metres a second.
  hand:[[0,32*D],[6,32*D],[14.4,20*D],[20.6,13*D],[28,10*D]],
  // powerboat.js works out the resistance of the bottom, strip by strip.
  hullLinearDrag:0,hullQuadraticDrag:0,hullWaveDrag:0,hullWaveHeelDrag:0,hullLateralLinear:0,hullCrossflowCD:0,
  yawLinearDamping:900,yawQuadraticDamping:2500,heaveDamping:9500,rollDamping:1700,pitchDamping:7000,
  cockpitMinX:-3.9,cockpitMaxX:2.5,cockpitHalfWidth:.80,cockpitFloorY:.14,cockpitRadius:.15,crewX:-1.0,crewFloatVolume:.08,
  hydroNx:18,hydroNz:12,hydroNy:5,mastFloatVolume:.01,rigDragLinear:12,rigDragQuadratic:8,rigRollDamping:400,rigPitchDamping:700,rigYawDamping:300,capsizeAngle:104*D,
  propulsion:{idle:650,limit:6300,astern:3400,gear:1.75,diameter:.387,pitch:.4826,inertia:.55,
   kt:.45,advance:1.38,kq0:.1165,kq1:.0778,blade:.0765,cavitation:.0725,reverse:.55,twist:{ahead:.18,astern:.50},
   torque:[[0,150],[650,220],[2000,330],[3000,372],[4000,392],[5000,378],[6000,342],[6200,318],[6400,0]],
   // Torque with the throttle set for these revs, and what the governor adds
   // when the revs are pulled down.
   load:[[650,25],[1000,32],[1500,72],[2000,120],[3000,140],[4000,205],[5000,285],[6000,360],[6300,380]],droop:1.5,
   // Side of the gearcases that meets the water, and what too much trim costs.
   gearcase:.16,air:.5,bounce:.95,airFrom:7,airTo:15,
   // Degrees: fully in, end of the trim range, tilted up, and where a good hand
   // sets them to start, to run and to turn. Degrees a second by themselves, and
   // by hand: a tap, held, and tilting. The bracket they swing about.
   trim:{in:-6,out:14,tilt:62,start:-2,best:5,turn:4,rate:6,hand:[6,18,45],stop:.5,pivot:{x:-4.30,y:.42}},
   positions:[{x:-4.88,y:-.72,z:-.38},{x:-4.88,y:-.72,z:.38}]},
  // Share of the ideal wedge entry, drag of the bottom with wet chines, skin
  // friction with spray, and the wave she makes below planing speed.
  bottom:{entry:.80,rail:.12,chineWet:.62,skin:1.13,hump:.11,slowWaves:.024,waves:.034,wavesPast:1.65,pitchDamping:3,rollDamping:4,slamLimit:2,flat:.2,
   // In a turn: grip of the spray rails and the tubes, how far she leans in and
   // lifts her bow, and the slide in degrees where a skipper eases the wheel.
   strake:.45,tubeGrip:.45,tubeRide:.8,turnTrim:.9,turnDrag:.3,turnRoll:.7,turnWet:.2,turnTime:.5,turnHold:.1,yawHold:750,plough:.009,slipFrom:6,slipTo:10},
  windage:{front:3.4,side:7.5,point:{x:-.6,y:.75,z:0}},
  ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:3,flotationVolume:9,color:'#20262b'
 };
}
root.PowerboatLines={LINES,line,bottom,rib};
});
