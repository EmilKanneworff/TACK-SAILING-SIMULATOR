/* FRI VIND / shared hulls and human skeleton. SI metres/kilograms.
 * The Laser hull is a measured one, see its lines. All hydrodynamic coefficients,
 * mass distributions, medium dinghy, 40-foot yacht and AC75 are GAME values.
 * Dinghies use unballasted daggerboards. The yacht has a separate ballast
 * mass and displacement; the foiler has two moving foil assembly masses.
 * The conventional boats share an articulated sailor model with scaled mass.
 * AC75 has eight seated 90kg crew+gear stations. Physics and graphics share
 * the actual poses; no weight-shift torque is added on top of those masses.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
 'use strict';
 const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
 const COMMON={kind:'dinghy',crewMass:75,gravity:9.81,airDensity:1.225,waterDensity:1025,
  // Stall blends in before the attached curve reaches sailCLMax. Each soft rig's
  // value is set so the peak of the blended section equals the ORC VPP 2023
  // sail plan: 1.35 for the Laser, 1.46 for the Racer and 1.39 for the cruiser.
  // sailProfileCD carries the mast and rigging in the wake of a drawing sail.
  // A plate square to the wind has the ORC mainsail's 1.35 on a dead run.
  sailLiftSlope:5.25,sailCLMax:1.22,sailProfileCD:.038,sailInducedCD:.13,sailPlateCD:1.32,stallStart:18*D,stallEnd:33*D,
  foilLiftSlope:4.1,foilCLMax:1.10,foilInducedCD:.085,
  boomMin:7*D,boomMax:86*D,sheetRate:.27,rudderMax:28*D,rudderRate:1.7,
  // These are independently tunable game controls: target sensitivity,
  // held-key growth and mechanical actuator speed do not change inertia.
  helmInitialFraction:.18,helmGrowthSeconds:.50,helmSpeedReference:4.8,helmMinimumFraction:.55,rudderCenterRate:1.8,
  // Crew commands are immediate, but mass follows the articulated body's
  // bounded-speed, bounded-acceleration transfer. Units are pose units/s,
  // side-blend units/s and their squared-time derivatives, not force bonuses.
  crewPoseRate:.65,crewPoseAcceleration:1.50,crewPoseResponse:.23,
  crewPoseReturnRate:1.10,crewPoseReturnAcceleration:3.20,crewPoseReturnResponse:.16,
  crewSideRate:.80,crewSideAcceleration:1.80,crewSideResponse:.26,
  crewHikingInset:.055,crewHikingLean:1.12,
  capsizeAngle:74*D,
  vang:.55,cunningham:.35,outhaul:.65,baseTwist:7*D,camber:.095,
  fixedDt:1/60,seaTimeConstant:1.25,seaWindReference:5,seaBaseFraction:.2,seaWindFraction:.8,seaMaxScale:1.85,
  gybeHysteresis:12*D,gybeTorqueCoefficient:1.7,
  // Yaw inertia with the water in it and linear roll and yaw damping are game
  // approximations. In heave and pitch the hull's own shape decides; see
  // movedWater in physics.js. It follows each slice as a whole, so what a hull
  // gives as one side goes down and the other up belongs to rollDamping.
  rollRestoring:0,autoBalanceGain:0,rollDamping:95,
  hydroNx:18,hydroNz:10,hydroNy:5,mastFloatVolume:.0196,crewFloatVolume:.072,
  rigDragLinear:8,rigDragQuadratic:4,rigRollDamping:230,rigPitchDamping:200,rigYawDamping:150,
  hullWetRigDrag:8,hullWetRigLateralDrag:2,
  floodFillSeconds:.7,floodDrainSeconds:3.5,
  cockpitRadius:.12,planing:false,helmReverseThreshold:.20,helmForwardThreshold:.26,ironsSpeed:.72,ironsAngle:55*D,ironsYawAcceleration:.10,ironsMaxYawRate:8*D,ironsBackAngle:18*D};
 function addPointInertia(inertia,p,mass){
  inertia.roll+=mass*(p.y*p.y+p.z*p.z);
  inertia.pitch+=mass*(p.x*p.x+p.y*p.y);
  inertia.yaw+=mass*(p.x*p.x+p.z*p.z);
  inertia.xy-=mass*p.x*p.y;
  inertia.xz-=mass*p.x*p.z;
  inertia.yz-=mass*p.y*p.z;
 }
 // A batten through the stations: a monotone cubic, so the side is fair and
 // never bulges past the stations it was drawn from.
 function fairLine(points,count){
  const n=points.length,slope=[],tangent=[],out=[];
  for(let i=0;i<n-1;i++)slope.push((points[i+1][1]-points[i][1])/(points[i+1][0]-points[i][0]));
  for(let i=0;i<n;i++){
   if(i===0||i===n-1){tangent.push(slope[i?n-2:0]);continue;}
   const a=slope[i-1],b=slope[i],h0=points[i][0]-points[i-1][0],h1=points[i+1][0]-points[i][0],w0=2*h1+h0,w1=h1+2*h0;
   tangent.push(a*b<=0?0:(w0+w1)/(w0/a+w1/b));
  }
  const first=points[0][0],last=points[n-1][0];
  for(let k=0,i=0;k<=count;k++){
   const x=k===count?last:first+(last-first)*k/count;
   while(i<n-2&&x>points[i+1][0])i++;
   const h=points[i+1][0]-points[i][0],t=(x-points[i][0])/h,u=1-t;
   out.push([x,(1+2*t)*u*u*points[i][1]+t*u*u*h*tangent[i]+t*t*(3-2*t)*points[i+1][1]-t*t*u*h*tangent[i+1]]);
  }
  return out;
 }
 function make(id,name,description,v){
  const p={...COMMON,id,name,label:name,description,...v};p.hullRigMass=p.hullMass+p.rigMass+p.equipmentMass+(p.ballastMass||0)+2*(p.armMass||0);p.mass=p.hullRigMass+p.crewMass;
  // A lifted underside takes what sits in the shell with it: the weights, the
  // ballast and the keel keep their places against the bottom, so only her
  // height on the water changes and not her stability or her draught.
  if(p.hullLift)for(const key of ['hullCGY','rigCGY','ballastY','keelTopY','keelBottomY'])if(p[key]!=null)p[key]+=p.hullLift;
  if(v.lines){
   // Every column of the table is faired by itself, at the same places.
   const fair=[1,2,3,4,5].map(k=>fairLine(v.lines.map(row=>[row[0],row[k]]),80));
   p.lines=fair[0].map(([x],i)=>[x,...fair.map(line=>line[i][1])]);
   p.hullSections=p.lines.map(([x,w])=>[x,w]);
   p.gunwaleOverhang=(p.hullBeam??p.beam)/2-Math.max(...p.lines.map(row=>row[1]));
  }else p.hullSections=fairLine(v.shape,32).map(([x,w])=>[x*p.length,w*(p.hullBeam||p.beam)*.5]);
  delete p.shape;
  p.cockpit={minX:p.cockpitMinX,maxX:p.cockpitMaxX,x0:p.cockpitMinX,x1:p.cockpitMaxX,halfWidth:p.cockpitHalfWidth,floorY:p.cockpitFloorY,radius:p.cockpitRadius,noseX:p.cockpitNoseX??p.cockpitMaxX,shelfY:p.cockpitShelfY??p.cockpitFloorY};
  p.mastHeight=p.mastTop;p.sailFoot=p.boomLength-.06;
  // Flat reference areas in the sail plane, shared by the rig and its mesh.
  if(p.id==='laser')p.sailRoach=(p.sailArea/p.sailLuff-p.sailFoot*.5)*Math.PI*.5;
  if(p.jibArea)p.jibFoot=2*p.jibArea/(p.jibHeadY-p.jibTackY);
  p.crewX=p.crewX??(-.11*p.length);p.crewMax=p.beam*.5+.43;
  p.crewForeAftRange??=p.length*.065;
  p.massPoints=[...(p.hullOffsets||[0]).map(z=>({mass:p.hullMass/(p.hullOffsets?.length||1),x:p.hullCGX,y:p.hullCGY,z})),{mass:p.rigMass,x:p.mastX-.12,y:p.rigCGY,z:0},{mass:p.equipmentMass,x:p.equipmentCGX??-.25,y:p.deckY-.05,z:0}];
  if(p.ballastMass)p.massPoints.push({mass:p.ballastMass,x:p.ballastX,y:p.ballastY,z:0,ballast:true});
  if(p.kind!=='foiler'){
   p.intrinsicInertia={roll:p.rollInertia,pitch:p.pitchInertia,yaw:p.yawInertia};
   const inertia={...p.intrinsicInertia,xy:0,xz:0,yz:0};
   for(const m of p.massPoints)addPointInertia(inertia,m,m.mass);
   p.originInertia=inertia;
   p.rollInertia=inertia.roll;p.pitchInertia=inertia.pitch;p.yawInertia=inertia.yaw;
  }
  return p;
 }
 // RIB 600: 9.45 x 2.70 m with twin 300 hp outboards. Lines and weights are in
 // powerboat-lines.js; the forces are in powerboat.js.
 if(!root.PowerboatLines&&typeof require==='function')require('./powerboat-lines')(root);
 const powerboat=load=>make('rib','RIB 600','To motorer på 300 hk og en dyb V-bund.',root.PowerboatLines.rib(load));
 // Skiff 49: two on the wire and wings to stand on. Everything is in skiff.js.
 if(!root.SailingSkiff&&typeof require==='function')require('./skiff')(root);
 // Langskibet: one square sail and sixty oars. Everything is in longship.js.
 if(!root.SailingLongship&&typeof require==='function')require('./longship')(root);
 // Optimist: a pram for one child with a sprit sail. Everything is in optimist.js.
 if(!root.SailingOptimist&&typeof require==='function')require('./optimist')(root);
 // Minijet 22: a jet boat for one, seated. Lines and weights in minijet.js.
 if(!root.SailingMinijet&&typeof require==='function')require('./minijet')(root);
 // Daycruiser 21: a day cruiser with a cuddy and a sterndrive. Lines and weights in speedboat.js.
 if(!root.SailingSpeedboat&&typeof require==='function')require('./speedboat')(root);
 // Racerkat 40: an offshore racing catamaran. Lines and weights in racerkat.js.
 if(!root.SailingRacerkat&&typeof require==='function')require('./racerkat')(root);
 // Wakeboard 23: a tow boat with ballast, surf gates and a wedge. Lines and weights in wakeboard.js.
 if(!root.SailingWakeboard&&typeof require==='function')require('./wakeboard')(root);
 // Sportsfisker 54: a convertible sport fishing boat on two shafts. Lines and weights in sportsfisker.js.
 if(!root.SailingSportsfisker&&typeof require==='function')require('./sportsfisker')(root);
 // Nordisk Folkebåd: a clinker-built long-keeler. Everything is in folkboat.js.
 if(!root.SailingFolkboat&&typeof require==='function')require('./folkboat')(root);
 // Hobie 16: a beach catamaran with two on the wire. Everything is in hobie16.js.
 if(!root.SailingHobie16&&typeof require==='function')require('./hobie16')(root);
 // 12 Metre: a classic racing yacht with a crew of eleven. Everything is in tolvmeter.js.
 if(!root.SailingTolvMeter&&typeof require==='function')require('./tolvmeter')(root);
 // Windsurfer: one board, six sails, with a fin or a foil under her.
 const windsurfer=(area,foil)=>make('windsurfer','Windsurfer','Ét sejl, ingen ror. Du styrer med rig og fødder.',root.PowerboatLines.windsurfer(area,foil));
 // The ferry's pull, wheel and throttle, in one place. Before: power 1, steer 1,
 // 4 s to spin the shaft up and 3 s to run it down for the other way.
 const FERRY_HANDLING={power:1.5,steer:1.1,spoolSeconds:2.8,reverseSeconds:2.2};
 const CONFIGS={
  // Along the boat the shell's CG is the centre of the drawn shell and deck.
  // Its height is a GAME righting parameter. A weighed boat has it higher (Day 2017).
  laser:make('laser','Laserjolle','4,23 meter. Let skrog, stort sejl og aktiv balance.',{
   // The single-handers that sail as she does say so: see family in physics.js.
   family:'laser',
   // A flat run aft that the water leaves along the middle: see hull-water.js.
   flatRun:true,
   length:4.23,referenceWaterline:3.81,beam:1.37,hullDepth:.34,deckY:.245,planing:true,planingAreaFraction:.12,planingLiftSlope:1.2,planingMaxWeightFraction:.70,
   planingStrips:[[-.60,.28],[0,.44],[.60,.28]],
   pressureTwist:38*D,pressureFlattening:.4,pressureTwistFrom:49,pressureTwistFull:169,crewHikingInset:.08,crewHikingLean:1.27,crewForeAftRange:.70,crewRoll:26*D,planingTrim:[2.6,4.2],crewCrossRate:2.05,boomSwingRate:4.4,
   crewPoseRate:4.2,crewPoseAcceleration:30,crewPoseResponse:.10,
   crewPoseReturnRate:4.8,crewPoseReturnAcceleration:38.4,crewPoseReturnResponse:.095,
   crewSideRate:3.55,crewSideAcceleration:17,crewSideResponse:.09,
   // In a developed turn the blade trails the curved flow, so its travel sets
   // the tightest circle. A dinghy tiller swings past 45°, and keelboat gear
   // stops near 35°. The travel shrinks with speed, before the blade stalls.
   helmInitialFraction:.35,helmGrowthSeconds:.27,rudderMax:45*D,rudderRate:2.4,rudderCenterRate:2.5,helmSpeedReference:3.2,helmMinimumFraction:.35,
   // Twelve sections of a real hull, scanned by Day and drawn in his figure 1
   // (Ocean Engineering 2017) with the water at y=0 for 160 kg, and the raked
   // stem from photographs. Columns: x, half beam and height at the corner under
   // the gunwale, keel, fullness of the bilge, and rise of the bottom at the
   // keel. The section formula follows the drawing within 2 mm on average.
   lines:[[-1.967,.469,.180,0,7.55,.104],[-1.620,.539,.183,-.030,6.34,.081],[-1.274,.593,.187,-.056,6.38,.107],[-.927,.639,.190,-.077,6.96,.118],
    [-.581,.664,.195,-.090,7.28,.127],[-.235,.656,.203,-.093,6.32,.130],[.112,.623,.214,-.093,5.12,.125],[.458,.575,.227,-.093,4.27,.116],
    [.804,.510,.242,-.089,3.63,.116],[1.151,.423,.260,-.079,3.13,.176],[1.497,.313,.279,-.062,2.56,.315],[1.68,.246,.290,-.038,2.05,.30],
    [1.80,.200,.297,-.008,1.68,.28],[1.843,.184,.299,.011,1.58,.27],[1.93,.150,.304,.103,1.45,.30],[2.02,.108,.309,.206,1.35,.35],[2.118,.050,.315,.310,1.30,.40]],
   // The deck is one mould with a turned-down edge that goes round the boat.
   gunwale:.042,deckCrown:.106,stemHead:{x:1.85,y:.36},
   hullMass:56,rigMass:10,equipmentMass:2,hullCGX:-.21,hullCGY:.04,rigCGY:1.65,
   boomPush:150,sailCLMax:2.06,sailProfileCD:.040,sailInducedCD:.078,sailArea:7.06,mastX:1.02,mastTop:6.18,mastDragArea:.21,boomY:.98,boomLength:2.73,sailLuff:5.15,sailCPChord:1.04,sailCPHeight:2.66,
   daggerArea:.245,daggerDepth:.95,daggerChord:.30,daggerX:.20,keelDownwash:.5,rudderX:-2.05,rudderArea:.105,rudderChord:.205,rudderRake:.10,
   // Pitch: shell and deck as drawn 61, and the mast's length 30 kg m².
   yawInertia:182,rollInertia:57,pitchInertia:91,boomInertia:4.8,boomDamping:10,
   // Her sail is a net of masses: sail-cloth.js.
   cloth:true,sheetHelp:true,
   sheetCurve:.90,sheetReleaseRate:.85,sheetReleaseKeyRate:1.55,sheetRunFactor:5,
   // Wave and form resistance in thousandths of the weight, from Froude .125 in
   // steps of .025: towing-tank drag of a full-size Laser at 160 kg (Day 2017,
   // figure 2) less turbulent friction.
   residuary:[.26,.38,.55,.88,1.38,2.16,3.4,5.06,6.99,9.73,13.6,19,25.5,32.3,39,45.4,51.7,57.6,63,67.2,70,72.3,74.5,77.3,80.5,84],trimDrag:700,hullLateralLinear:22,hullCrossflowCD:.82,
   // Passive roll damping gives the sailor time to retract after a warning;
   // the righting curve and capsize angle remain physical, with no immunity.
   // Share of the ideal sway-water moment left after shedding at the transom
   // and centreboard. The full moment spun a heeled boat into the wind.
   attachedSwayFlow:.3,
   // Beyond this heel a sailor on the high side slides down into the sail.
   crewSlipAngle:60*D,
   yawLinearDamping:27,yawQuadraticDamping:22,rollDamping:322,
   // From the class's deck diagram: a square well, then a shelf that narrows
   // to a point in front of the daggerboard.
   cockpitMinX:-1.24,cockpitMaxX:-.19,cockpitNoseX:.38,cockpitShelfY:.20,cockpitHalfWidth:.287,cockpitFloorY:.04,cockpitRadius:.07,
   flotationVolume:.86,color:'#608b96'}),
  // Fictional 32-foot sport keelboat, inspired by the supplied open-cockpit
  // Melges reference. Dimensions and masses are game calibrations, not class data.
  // The stable 'dinghy' identity is retained for existing multiplayer rooms.
  dinghy:make('dinghy','Racer 32','Let kapsejladsbåd på 9,75 meter med fire sejlere i trapez.',{
   cloth:true,gybeHaul:3800,boomPush:400,
   shortName:'Racer 32',kind:'keelboat',racingYacht:true,courseScale:2.55,
   // One big asymmetric on a retractable sprit. Melges sells two sizes for the
   // Melges 32, 103.4 and 121 m2 (melges.com/melges-32). This is the smaller,
   // all-round one.
   extraSails:['gennaker'],gennakerArea:103.4,gennakerTackX:6.97,gennakerReach:2.9,extraHoistSeconds:3.2,
   // The drawn sail: hoisted to the masthead, tacked as far before the mast as
   // on the Melges 32 (J 3.29 m and 2.44 m of sprit). Luff 16.2, leech 14.3, foot
   // 8.8 and half width 8.7 m are within its class limits (G.5.3), and the cloth
   // is 103.4 m².
   // The rig as drawn and as it can be run into, to Melges 32 class rules 2014:
   // 13.43 m between the mainsail's limit marks (C.9.3), a jib luff of 12.5 m
   // (G.4.3). The physics keeps her lower rig (mastTop, sailLuff, jibHeadY) and
   // the same sail areas. `slim` narrows the drawn mainsail by that share at the
   // head, so that the longer luff adds no cloth.
   drawnRig:{mastTop:15.1,sailLuff:13.43,jibHeadY:12.81,slim:.25,jibSlim:.07},
   gennakerCut:{hoist:.99,foot:7.99,girth:[1,1.04,.92,.66,.05],angle:.50,belly:2.05,side:.88,lead:2.35,rise:3.04},
   helmInitialFraction:.35,helmGrowthSeconds:.24,helmSpeedReference:4.4,helmMinimumFraction:.42,
   crewPoseRate:2.75,crewPoseAcceleration:16,crewPoseResponse:.10,
   crewPoseReturnRate:2.3,crewPoseReturnAcceleration:9,crewPoseReturnResponse:.13,
   crewSideRate:1.60,crewSideAcceleration:5.5,crewSideResponse:.18,
   length:9.75,referenceWaterline:8.93,beam:3.10,hullDepth:1.05,hullLift:.140,deckY:.68,rocker:.18,chinePower:3.0,
   planing:true,planingAreaFraction:.13,planingLiftSlope:1.1,planingMaxWeightFraction:.52,
   planingStrips:[[-.65,.28],[0,.44],[.65,.28]],
   shape:[[-.48,.88],[-.36,.98],[-.17,1],[.04,.95],[.24,.77],[.4,.41],[.515,.012]],
   // Sail areas, draught, bulb depth and weight follow the Melges 32 (ORC 2024
   // certificate ITA177M32). Residuary resistance is the ORC VPP 2023 surface at
   // the hull's own length/volume and beam/draught ratios, 7.3 and 5.3.
   // The shell balances at the centroid of its own plan, and winches and
   // rudder gear sit in the cockpit. She then floats level with the crew aboard.
   hullMass:700,rigMass:130,equipmentMass:124,equipmentCGX:-.85,ballastMass:760,crewMass:320,hullCGX:-.55,hullCGY:.10,rigCGY:4.4,
   ballastX:.10,ballastY:-2.12,ballastVolume:.096,keelBottomY:-2.27,keelTopY:-.40,keelChord:.80,keelArea:1.35,
   sailFloggingCD:.04,boomSwingRate:2.8,mastDragArea:.54,railDragArea:.17,broachYaw:.0032,sailArea:66.2,mainArea:42.6,jibArea:23.6,mastX:1.20,mastTop:13.6,boomY:1.30,boomLength:4.72,sailLuff:12.1,
   sailCPChord:1.90,sailCPHeight:5.85,mainCPX:-.62,mainCPHeight:5.85,jibCPX:1.65,jibCPHeight:5.15,
   jibTackX:4.55,jibTackY:.77,jibHeadX:1.20,jibHeadY:12.5,jibLuff:12.20,
   daggerArea:1.35,daggerDepth:2.95,daggerCPY:-1.25,daggerChord:.80,daggerX:.55,keelDownwash:.5,rudderArea:.62,rudderDepth:2.00,rudderChord:.44,rudderX:-4.24,rudderOffsets:[-.90,.90],
   yawInertia:15200,rollInertia:1620,pitchInertia:15300,boomInertia:32,boomDamping:90,
   residuary:[.05,.10,.19,.36,.64,1.1,1.7,2.5,3.6,5.3,9.2,16.8,23.4,29.4,35.0,40.3,45.1,49.4,53.2,56.6,59.7,62.3,64.6,66.5],hullWaveHeelDrag:2.5,hullLateralLinear:160,hullCrossflowCD:.85,
   yawLinearDamping:1170,yawQuadraticDamping:1540,rollDamping:4150,
   // Full sail heels her 20° in an apparent wind of 6.4 m/s. From there the crew
   // bends the mast, flattest at the 12.5 m/s of a beat in 20 knots.
   boomMin:4*D,boomMax:83*D,sheetRate:.24,sheetCurve:.82,sheetReleaseRate:.43,sheetReleaseKeyRate:1.05,sheetRunFactor:3,rudderMax:35*D,rudderRate:1.64,camber:.135,baseTwist:5*D,pressureTwist:34*D,pressureFlattening:.4,pressureTwistFrom:41,pressureTwistFull:156,sailCLMax:2.59,sailProfileCD:.037,sailInducedCD:.138,foilProfileCD:.008,
   cockpitMinX:-4.24,cockpitMaxX:-.64,cockpitHalfWidth:1.00,cockpitFloorY:.37,cockpitRadius:.16,crewX:-3.25,crewFloatVolume:.288,
   // Three sit shoulder to shoulder where she is widest, the helmsman by the
   // tiller. On a run they all move onto the quarter. The steps to each end
   // average the range. Photographs of Melges 32s, upwind and down.
   crewOffsets:[0,1.34,1.92,2.50],crewForeAftRange:1,crewStepsAft:[.43,1.21,1.23,1.13],crewStepsFore:[.35,1.20,1.20,1.25],planingTrim:[4,6.5],
   // The sheet winches on each side, aft first, and which of them the jib sheet,
   // the handle and the man at it share.
   winchX:[-2.50,-.36],jibWinch:0,
   hydroNx:14,hydroNz:8,hydroNy:5,mastFloatVolume:.027,rigDragLinear:17,rigDragQuadratic:11,rigRollDamping:1700,rigPitchDamping:3300,rigYawDamping:1400,capsizeAngle:100*D,
   ironsSpeed:.8,ironsYawAcceleration:.045,ironsMaxYawRate:7*D,flotationVolume:15,color:'#163e66'}),
  yacht:make('yacht','Turbåd 43','Nem og stabil turbåd på 13,1 meter.',{
   // She is steered with a wheel, so going astern the rudder follows it.
   wheel:true,
   // Under engine at harbour speed the wheel goes hard over, to the stops.
   harbourRudderMax:40*D,
   // The immersed spade needs less travel once there is flow over the blade.
   helmInitialFraction:.28,helmGrowthSeconds:.39,helmSpeedReference:3.8,helmMinimumFraction:.34,
   crewPoseRate:1.95,crewPoseAcceleration:6.2,crewPoseResponse:.16,
   crewPoseReturnRate:1.95,crewPoseReturnAcceleration:6.2,crewPoseReturnResponse:.16,
   drawnCloth:true,
   boomPush:400,
   kind:'keelboat',length:13.1,referenceWaterline:12.5,beam:4.05,hullDepth:1.75,hullLift:.083,deckY:1.08,rocker:.32,chinePower:2.4,
   shape:[[-.48,.69],[-.37,.91],[-.18,1],[.04,.985],[.22,.86],[.38,.53],[.51,.014]],
   // Shell at the centroid of its plan, engine and tanks under the cockpit:
   // she floats on her lines.
   hullMass:5200,rigMass:400,equipmentMass:900,equipmentCGX:-2.3,ballastMass:2800,crewMass:300,hullCGX:-.52,hullCGY:.18,rigCGY:6.5,
   // Residuary resistance: ORC VPP 2023 at length/volume 5.9, beam/draught 3.0.
   ballastX:.25,ballastY:-1.88,ballastVolume:.265,keelBottomY:-2.15,keelTopY:-.50,keelChord:1.65,keelArea:2.90,
   sailFloggingCD:.04,boomSwingRate:1.9,mastDragArea:1.8,railDragArea:.34,broachYaw:.0052,sailArea:80,mainArea:48,jibArea:32,extraSails:['code0','gennaker','spinnaker'],code0Area:90,gennakerArea:130,spinnakerArea:145,mastX:1.5,mastTop:18.2,boomY:2.0,boomLength:5.7,sailLuff:16.0,
   // No class: an asymmetric of 130 m² as a 43-foot cruiser carries it, with
   // the leech .88 of the luff and the foot and half width .53 of it.
   gennakerCut:{hoist:.99,foot:9.02,girth:[1,1.041,.935,.66,.05],angle:.50,belly:2.09,side:.88,lead:2.39,rise:3.12},
   sailCPChord:2.3,runningPressureArm:.28,sailCPHeight:7.8,mainCPX:-.8,mainCPHeight:7.8,jibCPX:1.7,jibCPHeight:6.9,
   jibTackX:5.7,jibTackY:1.13,jibHeadX:1.5,jibHeadY:16.9,jibLuff:16.3,
   daggerArea:2.90,daggerDepth:3.15,daggerCPY:-1.325,daggerChord:1.65,daggerX:.80,keelDownwash:.5,rudderArea:.82,rudderChord:.62,rudderX:-5.25,
   yawInertia:76000,rollInertia:4200,pitchInertia:76000,boomInertia:110,boomDamping:280,
   residuary:[.04,.08,.16,.31,.58,1.0,1.7,2.6,3.9,6.1,12.3,25.6,38.1,49.3,58.8,66.8,73.4,78.7,82.9,86.4,89.6,92.5,95.1,97.5],hullWaveHeelDrag:2.5,hullLateralLinear:260,hullCrossflowCD:.85,
   yawLinearDamping:2800,yawQuadraticDamping:3600,rollDamping:12400,
   boomMin:5*D,boomMax:83*D,sheetRate:.20,sheetCurve:.78,sheetReleaseKeyRate:.95,sheetRunFactor:2,rudderMax:35*D,rudderRate:.9,camber:.135,baseTwist:6*D,
   sailProfileCD:.046,sailInducedCD:.10,sailCLMax:2.23,foilProfileCD:.009,
   // Bow, middle and stern, and how much higher than amidships the deck is there.
   cleats:[{x:5.35,rise:.14},{x:.95,rise:0},{x:-4.62,rise:0}],
   cockpitMinX:-4.85,cockpitMaxX:-1.25,cockpitHalfWidth:1.02,cockpitFloorY:.69,cockpitRadius:.20,crewX:-4.15,
   winchX:[-3.40,-1.60],jibWinch:0,
   // The sheets as seen: length of each jib sheet, the way from the winch over the
   // coaming to the floor as [out from the middle, height], and the rope covers as
   // [ground, fleck].
   sheetGear:{length:15,fall:[[1.085,1.235],[.60,1.066]],jib:['#c8342c','#f4f2ea'],main:['#e6e3d8','#2f66b0']},
   // The helmsman stays by the wheel, so the four move less than each of the others.
   crewOffsets:[0,.72,1.36,2.42],crewForeAftRange:.35,crewStepsAft:[0,.20,.32,.88],crewStepsFore:[0,.45,.55,.40],crewFloatVolume:.288,
   hydroNx:14,hydroNz:8,hydroNy:5,mastFloatVolume:.055,rigDragLinear:45,rigDragQuadratic:32,
   rigRollDamping:9000,rigPitchDamping:18000,rigYawDamping:6000,capsizeAngle:104*D,
   hullWetRigDrag:5,hullWetRigLateralDrag:2.2,

   ironsSpeed:.85,ironsYawAcceleration:.022,ironsMaxYawRate:5*D,courseScale:4,
   flotationVolume:23,color:'#244958'}),
  // 2024 AC75-inspired dimensions and mass, NOT a certified class model or
  // measured AC75 polar. All foil polars, drag and actuator gains are game
  // calibrations. The 1265kg assemblies are dynamic masses, not ballast added
  // a second time. Main+jib areas are projected area (twin skin counts once).
  ac75:make('ac75','Foilmonohull','20,7 meter. Automatisk foiltrim; styr kurs og sejl selv.',{
   kind:'foiler',courseScale:8,length:20.7,beam:5,deckY:1.30,hullDepth:2.10,rocker:.70,chinePower:2.2,
   crewForeAftRange:.55,
   shape:[[-.48,.55],[-.40,.77],[-.28,.94],[-.10,1],[.12,.95],[.30,.68],[.43,.32],[.52,.009]],
   hullMass:2890,rigMass:500,equipmentMass:260,armMass:1265,crewMass:720,waterDensity:1025,
   hullCGX:-.30,hullCGY:.52,rigCGY:9.0,
   sailArea:230,mainArea:165,jibArea:65,mastX:3,mastTop:26.5,boomY:1.35,boomDrawnY:1.76,boomLength:12.86,sailLuff:25,
   sailCPChord:4.85,sailCPHeight:10.0,mainCPX:-1.85,mainCPHeight:10.0,jibCPX:5.4,jibCPHeight:8.5,
   jibTackX:9.3,jibTackY:1.35,jibHeadX:3,jibHeadY:23,jibLuff:21.65,
   heavyAir:{main:.58,jib:.56},
   // Travel and speed of the leech when the crew spills the head of the main.
   headTwist:{hold:-.04,angle:15*D,open:1.1,close:.35,hardMost:1},sheetTrimmer:true,
   crewStations:[-3.1,-4.2,-5.3,-6.4].flatMap(x=>[-1,1].map(side=>({x,y:1.65,z:side*1.25,mass:90}))),
   boomMin:1.0*D,boomMax:82*D,sheetRate:.22,sheetCurve:.68,sheetReleaseKeyRate:.90,baseTwist:2.0*D,camber:.065,
   sailLiftSlope:7.2,sailCLMax:1.45,sailProfileCD:.012,sailInducedCD:.045,sailPlateCD:1.2,stallStart:17*D,stallEnd:30*D,
   boomInertia:820,boomDamping:3300,gybeTorqueCoefficient:.7,
   foilHingeX:.55,foilHingeY:.75,foilHingeZ:1.9,foilDrop:3.8,foilOutreach:2.7,foilCant:22*D,
   foilSpan:4.5,foilArea:2.0,foilDownAngle:0,foilUpAngle:1.30,foilArmRate:.70,foilArmAcceleration:1.2,
   foilFlapMin:-10*D,foilFlapMax:17*D,foilFlapRate:45*D,foilDifferentialMax:3*D,foilIncidence:0,
   foilLiftSlope:5.6,foilCLMax:1.10,foilAttachedLimit:.80,foilProfileCD:.0065,foilInducedCD:.030,foilPlateCD:1.20,
   foilStallStart:14*D,foilStallEnd:25*D,foilStrutArea:.95,foilStrutCD:.004,
   foilVentDepth:-.14,foilVentDrag:.022,foilVentLoss:.60,foilVentOnset:.45,foilVentRecovery:2.4,
   rudderX:-9,rudderY:-2.45,rudderSpan:2.8,rudderWingArea:.85,rudderArea:.82,rudderDepth:3.5,rudderChord:.26,
   // Large held turns get full travel, so the boat can tack through the wind on
   // its foils. Short corrections keep the fine range.
   rudderMax:28*D,helmFlightFineTravel:13*D,waterborneRudderMax:11.5*D,waterborneSlowRudderMax:28*D,easySlowRudderMax:28*D,rudderRate:105*D,rudderCenterRate:98*D,helmInitialFraction:.28,helmGrowthSeconds:.32,helmSpeedReference:8,helmMinimumFraction:.65,
   rudderFlapMin:-12*D,rudderFlapMax:15*D,rudderFlapRate:25*D,
   daggerArea:0,daggerDepth:0,daggerChord:0,daggerX:.55,
   // Intrinsic body inertia plus the point-mass contributions of rig, crew,
   // and moving arms are added by FoilingPhysics.massProperties.
   rollInertia:12500,pitchInertia:120000,yawInertia:105000,
   heaveDamping:27000,rollDamping:1800,pitchDamping:5000,
   hullLinearDrag:90,hullQuadraticDrag:110,hullWaveDrag:2.0,hullLateralLinear:800,hullLateralQuadratic:1700,
   yawLinearDamping:2500,yawQuadraticDamping:8000,
   hullAirArea:7,hullAirCD:.45,hullSlamCoefficient:2.1,hullSlamTangentialCD:.32,
   cockpitMinX:-7.1,cockpitMaxX:-2.1,cockpitHalfWidth:1.7,cockpitFloorY:1.02,cockpitRadius:.24,
   hydroNx:20,hydroNz:10,hydroNy:5,mastFloatVolume:.8,crewFloatVolume:.70,rigDragLinear:100,rigDragQuadratic:60,
   // v10: coordinated finite-actuator flight crew. The load observer trims
   // steady moments; faster attitude loops leave short disturbances intact.
   flightHeight:.68,flightPitch:1.5*D,pitchKp:3.3,pitchKd:2.6,rollKp:3.8,rollKd:2.8,
   foilTrimLoadTime:.12,flightHeightRateGain:1.2,flightVerticalRateGain:1.65,flightClimbRate:.95,flightDescentRate:.85,
   flightBankGain:.36,flightBankLimit:1.5*D,flightTurnHeightReduction:.30,flightClimbPitchGain:.012,flightRollAccelLimit:.95,flightPitchAccelLimit:.70,foilStrutVentCoupling:.70,
   helmFlightInitialFraction:.66,helmFlightGrowthSeconds:.14,
   // The windward foil comes up once it carries less than this share of the lift.
   // The flight computer has then already checked that the lee foil and rudder
   // can make all the loads alone. It goes down again at the higher keep share.
   foilOverlapSeconds:6,foilSideHysteresis:8*D,foilSingleLoadFraction:.28,foilKeepLoadFraction:.34,foilSingleConfirmSeconds:4,
   ironsSpeed:1.1,ironsYawAcceleration:.025,ironsMaxYawRate:5*D,
   capsizeAngle:72*D,

   flotationVolume:60,color:'#e5483f'}),
  // AC72-inspired GAME variant. 22x14m / 40m wing height / 260m² are scale
  // references from the AC72 rule. Mass distribution, polars, foil flaps,
  // automatic rake and enhanced stability are deliberately game parameters.
  // The 6,900kg total includes all eleven 90kg crew+gear stations.
  ac72:make('ac72','Foilkatamaran','To skrog, et stift vingesejl og fire bærende foilflader.',{
   kind:'foiler',hullType:'catamaran',rigidWing:true,courseScale:8,length:22,beam:14,hullBeam:1.70,hullOffsets:[-6.15,6.15],deckY:1.65,hullDepth:2.0,rocker:.46,chinePower:2.3,
   crewForeAftRange:.50,
   shape:[[-.49,.48],[-.40,.77],[-.23,.97],[0,1],[.22,.92],[.39,.63],[.51,.015]],
   hullMass:3260,rigMass:900,equipmentMass:1150,armMass:300,crewMass:990,waterDensity:1025,
   hullCGX:-.15,hullCGY:.58,rigCGY:13.0,
   sailArea:260,mainArea:205,jibArea:55,jibTackX:12.0,jibTackY:1.9,jibHeadX:2.2,jibHeadY:31.5,mastX:2.2,mastTop:40,boomY:1.8,boomLength:11.12,sailLuff:38.2,
   heavyAir:{jib:.56,wingFlap:.22,wingLift:.68},
   // The flap has its own twist control, so the head can be eased by itself.
   headTwist:{hold:.12,angle:9*D,open:1.1,close:.35},
   wingSections:[[0,11.12],[.18,10.55],[.43,8.2],[.68,5.4],[.88,2.6],[1,.9]],wingFlapFraction:.28,wingFlapMax:11*D,wingFlapRate:38*D,
   sailCPChord:3.30,sailCPHeight:15.0,mainCPX:-1.1,mainCPHeight:15.0,jibCPX:4,jibCPHeight:9,
   crewStations:[-2.2,-3.25,-4.3,-5.35,-6.4].flatMap(x=>[-1,1].map(side=>({x,y:1.94,z:side*5.88,mass:90}))).concat([{x:-6.62,y:2.51,z:0,mass:90}]),
   boomMin:.7*D,boomMax:84*D,sheetRate:.24,baseTwist:0,camber:.04,
   sailLiftSlope:7.2,sailCLMax:1.50,sailProfileCD:.012,sailInducedCD:.045,sailPlateCD:1.12,stallStart:19*D,stallEnd:33*D,
   boomInertia:1900,boomDamping:4700,gybeTorqueCoefficient:.55,
   foilHingeX:.8,foilHingeY:1.30,foilHingeZ:6.15,foilDrop:4.5,foilOutreach:0,foilCant:5*D,
   foilSpan:3.20,foilArea:2.4,foilDownAngle:0,foilUpAngle:1,foilRetraction:3.8,foilArmRate:.34,foilArmAcceleration:.44,
   foilFlapMin:-10*D,foilFlapMax:18*D,foilFlapRate:30*D,foilDifferentialMax:3.5*D,foilIncidence:0,
   foilLiftSlope:5.8,foilCLMax:1.50,foilAttachedLimit:1.12,foilProfileCD:.0105,foilInducedCD:.045,foilPlateCD:1.2,
   foilStallStart:15*D,foilStallEnd:27*D,foilStrutArea:1.9,foilStrutCD:.003,
   foilVentDepth:.17,foilVentLoss:.84,foilVentOnset:.5,foilVentRecovery:2.5,
   rudderX:-9.5,rudderY:-3.00,rudderSpan:1.75,rudderWingArea:.45,rudderArea:.50,rudderDepth:4.65,rudderChord:.24,
   // A full turn under foil needs more travel than a small course correction.
   rudderMax:28*D,helmFlightFineTravel:13*D,waterborneRudderMax:7*D,waterborneSlowRudderMax:22*D,easySlowRudderMax:22*D,
   rudderRate:100*D,rudderCenterRate:96*D,helmInitialFraction:.27,helmGrowthSeconds:.34,helmSpeedReference:8,helmMinimumFraction:.65,
   rudderFlapMin:-12*D,rudderFlapMax:17*D,rudderFlapRate:32*D,daggerArea:0,daggerDepth:0,daggerChord:0,daggerX:.8,
   rollInertia:24000,pitchInertia:160000,yawInertia:155000,
   heaveDamping:30000,rollDamping:2800,pitchDamping:7000,
   // Totals for BOTH hulls; applied separately at each local water contact.
   hullLinearDrag:100,hullQuadraticDrag:78,hullWaveDrag:.90,hullLateralLinear:850,hullLateralQuadratic:1800,
   // Air drag of two hulls (1.9), the beams (1.8) and eleven sailors (1.6 m² of
   // drag area) at the drag coefficient below. The wing has its own drag.
   yawLinearDamping:3200,yawQuadraticDamping:11000,hullAirArea:16.6,hullAirCD:.32,hullSlamCoefficient:2.0,hullSlamTangentialCD:.30,
   cockpitMinX:-7.5,cockpitMaxX:-1.7,cockpitHalfWidth:.60,cockpitFloorY:1.08,cockpitRadius:.15,
   hydroNx:20,hydroNz:8,hydroNy:5,mastFloatVolume:2.3,crewFloatVolume:.95,rigDragLinear:140,rigDragQuadratic:85,
   foilDownforceLimit:.40,rudderDownforceLimit:.70,
   flightHeight:.85,flightPitch:.8*D,pitchKp:3.0,pitchKd:3.2,rollKp:3.2,rollKd:3.4,
   rideControl:{waveFilter:.48,fastHeightReduction:.13,immersionHeightReduction:.36},
   foilTrimLoadTime:.30,flightHeightRateGain:1.2,flightVerticalRateGain:1.8,flightClimbRate:.95,flightDescentRate:.85,
   flightBankGain:.25,flightBankLimit:4*D,flightClimbPitchGain:.012,flightRollAccelLimit:.95,flightPitchAccelLimit:.70,foilStrutVentCoupling:.70,
   helmFlightInitialFraction:.68,helmFlightGrowthSeconds:.14,
   foilOverlapSeconds:5,foilSideHysteresis:8*D,foilSingleLoadFraction:.28,foilKeepLoadFraction:.34,foilSingleConfirmSeconds:4,ironsSpeed:1.1,ironsYawAcceleration:.025,ironsMaxYawRate:5*D,
   capsizeAngle:68*D,
   flotationVolume:43,color:'#c92331'}),
  // M/F Lillebjørn, built in Faaborg in 1994 for the route to Bjørnø. Length,
  // beam and draught are published. The rest is estimated; see ferry.js.
  ferry:make('ferry','M/F Lillebjørn','Bjørnøfærgen fra 1994 med motor, bovpropel og agterrampe.',{
   shortName:'Lillebjørn',kind:'motor',ignition:'ferry',length:12.5,referenceWaterline:11.5,beam:4.23,hullDepth:2.0,deckY:1.15,rocker:.26,chinePower:4.2,
   // The body in the water. The stem rakes forward .85 m from here to the fender.
   shape:[[-.5,.92],[-.42,.96],[-.25,1],[.04,1],[.16,.95],[.25,.83],[.33,.60],[.39,.33],[.42,.14],[.434,.02]],stemHead:{x:6.4,y:2.0},
   // The rubbing strake is the widest line, and what meets a quay.
   mooringPost:{x:-5.72,y:2.08,z:1.80},strake:[[-6.25,1.93],[-5,2.03],[-3,2.10],[-.5,2.115],[1.4,2.10],[2.6,2.02],[3.6,1.84],[4.4,1.56],[5.1,1.16],[5.6,.79],[5.95,.47],[6.18,.20],[6.29,.045]],
   hullMass:16600,rigMass:160,equipmentMass:2300,ballastMass:3400,crewMass:85,hullCGX:-1.09,hullCGY:-.60,rigCGY:3.6,
   ballastX:-.25,ballastY:-1.25,ballastVolume:.42,keelBottomY:-2.03,keelTopY:-.95,keelChord:5.6,keelArea:4.6,
   helmInitialFraction:.35,helmGrowthSeconds:.45,helmSpeedReference:7,helmMinimumFraction:.7,helmReverseThreshold:.25,helmForwardThreshold:.25,
   sailArea:2,mastX:-.4,mastTop:6.4,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:3.4,boomLength:.8,sailLuff:1.6,sailCPChord:.3,sailCPHeight:4.0,
   daggerArea:4.6,daggerDepth:3.18,daggerCPY:-1.5,daggerChord:5.6,daggerX:-1.1,keelDownwash:.45,rudderArea:1.25,rudderDepth:2.95,rudderChord:.85,rudderX:-5.75,
   foilLiftSlope:2.6,foilInducedCD:.20,foilProfileCD:.012,
   helmGain:.35,yawInertia:450000,rollInertia:62000,pitchInertia:330000,boomInertia:20,boomDamping:60,
   hullLinearDrag:60,hullQuadraticDrag:135,hullWaveDrag:17,hullWaveRelease:.5,hullWaveHeelDrag:0,hullLateralLinear:900,hullCrossflowCD:.9,
   yawLinearDamping:30000,yawQuadraticDamping:330000,rollDamping:380000,pitchDamping:700000,
   boomMin:0,boomMax:1*D,sheetRate:.3,rudderMax:35*D,rudderRate:18*D,rudderCenterRate:22*D,
   cockpitMinX:-6.0,cockpitMaxX:-1.55,cockpitHalfWidth:1.72,cockpitFloorY:.42,cockpitRadius:.15,crewX:.55,crewFloatVolume:.08,
   hydroNx:16,hydroNz:8,hydroNy:6,mastFloatVolume:.02,rigDragLinear:60,rigDragQuadratic:40,rigRollDamping:9000,rigPitchDamping:18000,rigYawDamping:6000,capsizeAngle:104*D,
   handling:FERRY_HANDLING,
   propulsion:{revs:8.4,diameter:.90,kt0:.48,kt1:.595,wake:.20,astern:.70,idle:.26,slipOrder:.25,slipShaft:.09,clutchSeconds:.9,spoolSeconds:FERRY_HANDLING.spoolSeconds,reverseSeconds:FERRY_HANDLING.reverseSeconds,walkAstern:.075,walkAhead:.018,idleDrag:130,sternDrag:620,
    position:{x:-5.05,y:-1.35,z:0},bowThrust:2800,bowPosition:{x:3.35,y:-.45,z:0}},
   windage:{front:15,side:30,point:{x:.2,y:1.55,z:0}},loadPoints:{passengers:{x:-3.4,y:1.4,z:0},car:{x:-3.6,y:1.0,z:0}},rampHinge:{x:-6.1,y:.42},
   ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:4,flotationVolume:40,color:'#f0683c'}),
  // M/F Faaborg III, the Lyø ferry, built 2012. Length, beam, draught, 11
  // knots, 147 passengers, 16-18 cars, two azimuth thrusters and two bow
  // thrusters are published. Displacement (450 t), engine size, thruster force
  // and the shape of the hull are estimates; see ferry-azimuth.js.
  faaborg3:make('faaborg3','Faaborg III','Lyøfærgen med bildæk, stor stævnport og to drejelige skruer.',{
   shortName:'Faaborg III',kind:'motor',ignition:'ferry',keyRocks:true,carFerry:true,azimuth:true,length:39.9,referenceWaterline:37,beam:11.5,hullDepth:3.31,deckY:1.5,rocker:.45,chinePower:5,
   // The bulb under her bow lengthens the waterline she makes waves with and
    // damps her pitching (the lower hullWaveDrag and higher pitchDamping
    // below), but drags when she creeps, and more so astern.
    bulb:{creep:90,astern:160,from:1.5,to:3.5,point:{x:18,y:-.9,z:0}},
    // Single-ended: a square stern, and a blunt bow under the port. The stem is
   // raked, so the hull in the water ends well aft of the tip on deck.
   shape:[[-.5,.92],[-.42,.97],[-.25,1],[.2,1],[.26,.82],[.316,.57],[.363,.43],[.394,.33],[.431,.16]],
   strake:[[-19.95,5.3],[-16,5.65],[-10,5.75],[8,5.7],[10,5.2],[12,4.4],[14,3.5],[16,2.6],[18.1,1.2]],
   mooringPost:{x:13,y:2.2,z:5.1},
   hullMass:300000,rigMass:8000,equipmentMass:62000,ballastMass:80000,crewMass:85,hullCGX:-3.4,hullCGY:-.3,rigCGY:7,
   ballastX:-.5,ballastY:-1.3,ballastVolume:.42,keelBottomY:-2.5,keelTopY:-1.6,keelChord:7,keelArea:6,
   helmInitialFraction:.35,helmGrowthSeconds:.45,helmSpeedReference:7,helmMinimumFraction:.9,helmReverseThreshold:.25,helmForwardThreshold:.25,
   sailArea:2,mastX:5,mastTop:13,mastDragArea:0,railDragArea:0,broachYaw:0,boomY:5,boomLength:.8,sailLuff:1.6,sailCPChord:.3,sailCPHeight:6,
   daggerArea:6,daggerDepth:2.5,daggerCPY:-1.9,daggerChord:7,daggerX:-6,keelDownwash:0,rudderArea:.01,rudderDepth:2,rudderChord:.1,rudderX:-17,
   foilLiftSlope:2.6,foilInducedCD:.20,foilProfileCD:.012,
   helmGain:.3,yawInertia:52000000,rollInertia:7500000,pitchInertia:50000000,boomInertia:20,boomDamping:60,
   hullLinearDrag:900,hullQuadraticDrag:380,hullWaveDrag:33,hullWaveRelease:.35,hullWaveHeelDrag:0,hullLateralLinear:16000,hullCrossflowCD:.6,
   // A 450 t ship: the water along her sides holds her in a turn and damps
   // her roll, so she turns sluggishly and does not answer small waves.
   yawLinearDamping:900000,yawQuadraticDamping:6000000,rollDamping:20000000,pitchDamping:72000000,
   boomMin:0,boomMax:1*D,sheetRate:.3,rudderMax:45*D,rudderRate:14*D,rudderCenterRate:18*D,
   cockpitMinX:-18,cockpitMaxX:14,cockpitHalfWidth:5.2,cockpitFloorY:1.5,cockpitRadius:.15,crewX:6,crewFloatVolume:.08,
   hydroNx:16,hydroNz:8,hydroNy:6,mastFloatVolume:.02,rigDragLinear:200,rigDragQuadratic:150,rigRollDamping:200000,rigPitchDamping:400000,rigYawDamping:150000,capsizeAngle:104*D,
   // position is where ferry.js puts the drag of standing screws; pods are the
   // two thrusters, bowPosition the middle of the two tunnels: two strong bow
   // thrusters of about 25 kN each, which turn her on the spot at the quay.
   propulsion:{revs:5.2,diameter:1.5,kt0:.45,kt1:.28,wake:.15,astern:1,idle:.25,slipOrder:.2,slipShaft:.1,clutchSeconds:2,spoolSeconds:8,reverseSeconds:6,walkAstern:0,walkAhead:0,idleDrag:700,sternDrag:0,
    position:{x:-16,y:-1.8,z:0},pods:[{x:-16,y:-1.8,z:-3},{x:-16,y:-1.8,z:3}],swing:14*D,bowThrust:50000,bowPosition:{x:13.5,y:-1.2,z:0},
    // Big tunnels: they take two seconds to spin up, are nearly gone at
    // service speed, and throw a boil up beside the bow.
    bowSpool:2,bowFade:.92,bowFadeSpeed:4.5,bowDiameter:1.3,bowRise:.35},
   windage:{front:85,side:240,point:{x:0,y:4.5,z:0}},loadPoints:{passengers:{x:-1,y:6.8,z:0},car:{x:-1,y:2.2,z:0}},rampHinge:{x:18,y:1.5},
   service:{passengers:147,cars:17,carSeconds:6,boardSeconds:.12},
   // She lies bow to the quay at the ramp Lillebjørn uses, only further out.
   // Avernakø and Lyø come into the route when the chart gets a berth there.
   berthPorts:['faaborg-havn','avernako-havn','lyo-havn'],berthReach:21.2,berthAside:1.2,berthBow:true,bridgeWings:true,
   // The tops of her two funnels, at the aft corners of the car deck.
   exhausts:[{x:-15.3,y:11.4,z:-4.2},{x:-15.3,y:11.4,z:4.2}],
   berthHold:{k:180000,d:320000,limit:500000,yawK:26000000,yawD:36000000,yawLimit:18000000},
   ironsSpeed:0,ironsYawAcceleration:0,ironsMaxYawRate:0,courseScale:5,flotationVolume:900,color:'#1f4fa0'}),
  rib:powerboat('light'),
  jetski:make('jetski','Jetski 320','320 hk, vandstråle og én fører. 3,66 meter.',root.PowerboatLines.jetski()),
  mahogni:make('mahogni','Mahogni V12','To V12-motorer, aksler og ror. 8,45 meter.',root.PowerboatLines.mahogni()),
  windsurfer:windsurfer(8),
  skiff:make('skiff','Skiff 49','To i trapez på 4,99 meter. Hurtig, let og uden ro.',{...root.SailingSkiff.config(),
   // Her own drawn gennaker, so that a boat built on her keeps the one in
   // skiff.js. The class does not publish its sail's measurements: the area is
   // the class's 38 m², the proportions are those of an asymmetric.
   gennakerCut:{hoist:.99,foot:5.46,girth:[1,1.037,.92,.66,.05],angle:.46,belly:1.10,side:.52,lead:1.57,rise:1.62}}),
  '29er':make('29er','29er','4,45 meter. Lille skiff: én i trapez og én hænger ud.',root.SailingSkiff.config29()),
  gummi:make('gummi','Gummibåd 380','Gummibåd på 3,76 meter med 20 hk og håndstyr.',root.PowerboatLines.gummi()),
  longship:make('longship','Langskibet','Vikingeskib på 29,3 meter med råsejl og 60 årer.',root.SailingLongship.config()),
  minijet:make('minijet','Minijet 22','Lille jetbåd i aluminium på 3,05 meter. 60 hk og vandstråle.',root.SailingMinijet.config()),
  speedboat:make('speedboat','Daycruiser 21','Daycruiser på 6,30 meter med kahyt, til syv. 220 hk V6 indenbords med hækaggregat.',root.SailingSpeedboat.config()),
  racerkat:make('racerkat','Racerkat 40','Offshore-katamaran på 13,4 meter med to påhængsmotorer på 500 hk. Over 90 knob.',root.SailingRacerkat.config()),
  sportsfisker:make('sportsfisker','Sportsfisker 54','Sportsfiskerbåd på 16,6 meter med flybridge og to dieselmotorer på 1550 hk.',root.SailingSportsfisker.config()),
  wakeboard:make('wakeboard','Wakeboard 23','Wakeboard- og surfbåd på 7,0 meter med tårn, ballasttanke og en V8 på 400 hk.',root.SailingWakeboard.config()),
  optimist:make('optimist','Optimistjolle','2,31 meter. Børnenes jolle med sprydsejl.',root.SailingOptimist.config()),
  '12metre':make('12metre','12 Metre','Klassisk kapsejler på 21 meter med elleve om bord.',root.SailingTolvMeter.config()),
  folkboat:make('folkboat','Folkebåd','Klinkbygget træbåd på 7,68 meter med lang køl og rorpind.',root.SailingFolkboat.config()),
  hobie16:make('hobie16','Hobie 16','Strandkatamaran på 5,05 meter med to i trapez og ingen sværd.',root.SailingHobie16.config())
 };
 // The same boat with fuel, gear and people for the published speed test.
 CONFIGS.rib.loads={full:powerboat('full')};
 CONFIGS.windsurfer.loads={};
// Air tubes, drawn on her likeness where she lies asleep (sleepers.js).
CONFIGS.rib.tubes=CONFIGS.gummi.tubes='#2b2f33';
 for(const [area] of root.PowerboatLines.SAILS)for(const foil of [false,true])if(area!==8||foil)CONFIGS.windsurfer.loads[(foil?'foil':'fin')+area]=windsurfer(area,foil);
 // Scale the explicit wing outline once to its stated projected area. Physics
 // and the two-element render mesh use this exact, inspectable table.
 {const p=CONFIGS.ac72,a=p.wingSections,raw=a.slice(1).reduce((sum,v,i)=>sum+(v[0]-a[i][0])*(v[1]+a[i][1])*.5,0)*p.sailLuff,factor=p.mainArea/raw;p.wingSections=a.map(([v,chord])=>[v,chord*factor]);p.boomLength=p.wingSections[0][1];p.sailFoot=p.boomLength;}
 // A boat with tanks, with them filled to `fill` of full: the water is so much
 // more mass where each tank lies, so that she floats deeper and trims by it.
 const filled=new WeakMap();
 function ballasted(c,fill){
  const steps=Math.round(clamp(fill||0,0,1)*50);if(!c.ballast||!steps)return c;
  let own=filled.get(c);if(!own)filled.set(c,own=[]);
  if(own[steps])return own[steps];
  const share=steps/50,add=c.ballast.tanks.map(t=>({mass:t.mass*share,x:t.x,y:t.y,z:t.z})),extra=add.reduce((sum,m)=>sum+m.mass,0),inertia={...c.originInertia};
  for(const m of add)addPointInertia(inertia,m,m.mass);
  return own[steps]={...c,water:extra,mass:c.mass+extra,hullRigMass:c.hullRigMass+extra,massPoints:[...c.massPoints,...add],originInertia:inertia,rollInertia:inertia.roll,pitchInertia:inertia.pitch,yawInertia:inertia.yaw};
 }
 // Dry weight in kg of a four-stroke outboard by its rated hp, only for how
 // weight grows with power. Makers' published figures (read 31 Dec 2026):
 // Mercury FourStroke 2.5-300 hp, pansar.com.my/our-products/marine-propulsion/mercury/outboards/fourstroke-2-5-300hp/
 // Yamaha 2.5-70 hp, global.yamaha-motor.com/business/outboards/products/4st/70-2/
 // Honda BF250, hondanews.com (278-288 kg); Mercury V12 600, about 575 kg.
 const OUTBOARD_KG=[[2.5,18],[6,27],[20,48],[30,68],[40,95],[60,114],[90,163],[150,215],[250,260],[300,270],[600,575]];
 function outboardKg(hp){
  const t=OUTBOARD_KG,last=t[t.length-1];
  // Nothing bigger is built. Beyond the table weight grows slower than power.
  if(hp>last[0])return last[1]*(hp/last[0])**.7;
  let i=1;while(i<t.length-1&&hp>t[i][0])i++;
  const [a,p]=t[i-1],[b,q]=t[i];return p*(q/p)**(Math.log(hp/a)/Math.log(b/a));
 }
 // The player's Motorkraft, times her standard, for a boat that has `engine` on
 // her card: {hp, kg} of each engine as she is drawn and weighed, and where the
 // weight sits (x, y), and optionally `carries`: the share of her own weight
 // that a bigger engine may add, if not the usual. The engines sit at her
 // propellers' z.
 const powerOf=c=>c.engine?root.SailingPowerboat?.powerOf(c)??1:1;
 const engineWeight=(c,k=powerOf(c))=>c.engine?c.engine.kg*outboardKg(c.engine.hp*k)/outboardKg(c.engine.hp):0;
 // How much larger it is drawn, along each side. Makers' widths follow the
 // weight to about this power: 285 mm at 2.5 hp, 365 at 20 and 625 at 250.
 // Nothing is drawn bigger than the biggest outboard that is built, the top of
 // the table; her weight and pull go on growing.
 const BIGGEST_HP=OUTBOARD_KG[OUTBOARD_KG.length-1][0];
 const engineSize=(c,k=powerOf(c))=>c.engine?(engineWeight(c,Math.min(k,Math.max(1,BIGGEST_HP/c.engine.hp)))/c.engine.kg)**.3:1;
 // The same boat with that engine: the difference in weight where it hangs, so
 // that she floats deeper and trims by it.
 const CARRIES=.2,engines=new WeakMap();
 function engined(c,k=powerOf(c)){
  const step=Math.round(k*100)/100;if(!c.engine||step===1||c.engined)return c;
  let own=engines.get(c);if(!own)engines.set(c,own=new Map());
  if(own.has(step))return own.get(step);
  // A hull takes only so much on her transom. Real weight up to some tenth of
  // her own, then less and less of it, never more than CARRIES: without this
  // the top of the slider flipped her over backwards.
  const n=c.propulsion.positions.length,more=n*(engineWeight(c,step)-c.engine.kg),most=(c.engine.carries??CARRIES)*c.mass,extra=more>0?most*Math.tanh(more/most):more;
  const add=c.propulsion.positions.map(p=>({mass:extra/n,x:c.engine.x,y:c.engine.y,z:p.z})),inertia={...c.originInertia};
  for(const m of add)addPointInertia(inertia,m,m.mass);
  const out={...c,engined:step,mass:c.mass+extra,hullRigMass:c.hullRigMass+extra,massPoints:[...c.massPoints,...add],originInertia:inertia,rollInertia:inertia.roll,pitchInertia:inertia.pitch,yawInertia:inertia.yaw};
  own.set(step,out);return out;
 }
 function get(id){let guests,state;if(id&&typeof id==='object'){if(id.hullSections)return id;state=id;guests=id.guests&&root.TackGuests.aboard(id);id=id.boatId||id.id;}const c=CONFIGS[id]||CONFIGS.laser,own=state?engined(c):c,laden=guests?root.TackGuests.load(own,guests):own;return state?.ashore?ashore(laden):laden;}
 // The boat without the one at the helm, who is walking about on land: never
 // quite nothing is left, so that sums over the crew still work.
 const lightened=new WeakMap();
 // The winch the jib sheet of one side is taken to.
 function jibWinch(model,side=1){const m=get(model);return {x:m.winchX?.[m.jibWinch],z:side*(m.cockpit.halfWidth+.16)};}
 function ashore(c){
  if(c.ashore)return c;
  let v=lightened.get(c);
  if(!v){const helm=Math.max(0,Math.min(80,c.crewMass-(c.sail?.rig||0)-.5));v={...c,ashore:true,crewMass:c.crewMass-helm,mass:c.mass-helm};lightened.set(c,v);}
  return v;
 }
 // One column of a measured hull at x, from the even rows of its fair table.
 function lineAt(p,x,column){
  const a=p.lines,last=a.length-1,at=clamp((x-a[0][0])/(a[last][0]-a[0][0]),0,1)*last,i=Math.min(last-1,Math.floor(at));
  return mix(a[i][column],a[i+1][column],at-i);
 }
 function halfBeamAt(model,x){const p=get(model),a=p.hullSections;if(x<a[0][0]||x>a[a.length-1][0])return 0;if(p.lines)return lineAt(p,x,1);for(let i=1;i<a.length;i++)if(x<=a[i][0])return mix(a[i-1][1],a[i][1],(x-a[i-1][0])/(a[i][0]-a[i-1][0]));return a[a.length-1][1];}
 // Half beam where the hull meets a quay: the strake, or else the waterline.
 function sideBeamAt(model,x){const p=get(model),a=p.strake;if(!a)return halfBeamAt(p,x);const i=Math.max(1,a.findIndex(q=>q[0]>=x));return x>a[a.length-1][0]?0:mix(a[i-1][1],a[i][1],clamp((x-a[i-1][0])/(a[i][0]-a[i-1][0]),0,1));}
 function hullBottom(model,x,z){const p=get(model),w=halfBeamAt(p,x);if(w<=0)return p.deckY;if(p.vee)return root.PowerboatLines.bottom(p,x,z);const r=clamp(Math.abs(z)/w,0,1);
  if(p.lines){const keel=lineAt(p,x,3),rise=lineAt(p,x,5);return keel+(lineAt(p,x,2)-keel)*((1-rise)*Math.pow(r,lineAt(p,x,4))+rise*r);}
  const u=x/(p.length*.52),depth=(p.hullDepth-p.rocker*u*u)*(.58+.42*Math.min(1,w/((p.hullBeam||p.beam)*.25)));// hullLift raises the underside to where she floats on her painted waterline.
  return Math.min(p.deckY,p.deckY-depth*(1-Math.pow(r,p.chinePower))+(p.hullLift||0));}
 // One section of the hull: hullBottom at x for as many z as are asked for, with
 // what only depends on x worked out once. For models that walk round a section.
 function hullSection(model,x){const p=get(model),w=halfBeamAt(p,x);if(w<=0||!p.lines||p.vee)return z=>hullBottom(p,x,z);
  const keel=lineAt(p,x,3),rise=lineAt(p,x,5),high=lineAt(p,x,2),power=lineAt(p,x,4);
  return z=>{const r=clamp(Math.abs(z)/w,0,1);return keel+(high-keel)*((1-rise)*Math.pow(r,power)+rise*r);};}
 // Top of the deck. A moulded deck has a sheer and is crowned to one radius;
 // the other decks are flat. Without z it is the edge outside the gunwale.
 function deckAt(model,x,z){
  const p=get(model);if(!p.lines)return p.deckY;
  const edge=lineAt(p,x,1)+p.gunwaleOverhang,out=z===undefined?edge:Math.min(edge,Math.abs(z));
  return lineAt(p,x,2)+p.gunwale+p.deckCrown*(edge*edge-out*out);
 }
 // Use the same span limits as the drawn blades and split twin-rudder area.
 for(const p of [CONFIGS.laser,CONFIGS.dinghy,CONFIGS.yacht,CONFIGS.ferry,CONFIGS.rib,CONFIGS.rib.loads.full,CONFIGS.jetski,CONFIGS.mahogni,CONFIGS.gummi,CONFIGS.windsurfer,...Object.values(CONFIGS.windsurfer.loads),CONFIGS.skiff,CONFIGS['29er'],CONFIGS.longship,CONFIGS.minijet,CONFIGS.optimist,CONFIGS.speedboat,CONFIGS.faaborg3,CONFIGS.folkboat,CONFIGS.hobie16,CONFIGS['12metre'],CONFIGS.sportsfisker,CONFIGS.racerkat,CONFIGS.wakeboard]){
  const taper=.82;
  let rudderRoot=p.rudderRootY??p.deckY-.10;
  if(p.family==='laser'){
   // The pintles stand off the transom, clear of the deck's edge. The submerged
   // blade begins below the rudder head, with its leading edge aft of the hinge.
   p.rudderOffset=p.rudderChord*.5;
   rudderRoot=hullBottom(p,p.hullSections[0][0],0);
  }
  if(p.id==='yacht'||p.id==='ferry')rudderRoot=hullBottom(p,p.rudderX,0);
  // A rudder hung from the hull's own bottom follows a lifted underside by
  // itself. Any other one is raised by as much, with its span as it was.
  if(p.hullLift&&!(p.family==='laser'||p.id==='yacht'||p.id==='ferry')){
   rudderRoot+=p.hullLift;p.rudderDepth-=p.hullLift;
   if(p.rudderRootY!=null)p.rudderRootY=rudderRoot;
   if(p.rudderY!=null)p.rudderY+=p.hullLift;
  }
  if(p.family==='laser'||p.id==='yacht'||p.id==='ferry')p.rudderDepth=p.deckY-rudderRoot+p.rudderArea/(p.rudderChord*(1+taper)*.5);
  p.waterBlades={
   board:{x:p.daggerX,root:p.keelTopY??hullBottom(p,p.daggerX,0),tip:p.keelBottomY??-p.daggerDepth,chord:p.daggerChord,area:p.daggerArea,taper:.78},
   rudder:{x:p.rudderX,root:rudderRoot,tip:p.deckY-p.rudderDepth,chord:p.rudderChord,area:p.rudderArea,taper,steering:true,
    offset:p.rudderOffset??0,rake:p.rudderRake??0}
  };
 }
 function rudderPoint(blade,fraction,angle=0){
  const arm=(blade.offset??0)+(blade.rake??0)*fraction;
  return {x:blade.x-arm*Math.cos(angle),y:mix(blade.root,blade.tip,fraction),z:(blade.z??0)+arm*Math.sin(angle)};
 }
 // Local mid-plane of the Laser's rounded blade, relative to its pivot in x.
 function laserRudderOutline(blade){
  const root=rudderPoint(blade,0).x-blade.x,tip=rudderPoint(blade,1).x-blade.x,c=blade.chord;
  const leading={x:tip+c*.45,y:blade.tip+.05},control={x:tip-c*.30,y:blade.tip-.04};
  const trailing={x:tip-c*.55,y:blade.tip+.08};
  const outline=[{x:root+c*.5,y:blade.root}];
  for(let i=0;i<=8;i++){
   const t=i/8,u=1-t;
   outline.push({x:u*u*leading.x+2*u*t*control.x+t*t*trailing.x,
    y:u*u*leading.y+2*u*t*control.y+t*t*trailing.y});
  }
  outline.push({x:root-c*.5,y:blade.root});
  if(blade.kick){
   // Tipped up about the bolt at the leading edge of the rudder head.
   const cos=Math.cos(blade.kick),sin=Math.sin(blade.kick);
   for(const q of outline){const x=q.x-(root+c*.5),y=q.y-blade.root;q.x=root+c*.5+x*cos+y*sin;q.y=blade.root-x*sin+y*cos;}
  }
  return outline;
 }
 // Floor of the well, and forward of it the shelf that rises to the deck.
 function cockpitFloorAt(model,x){
  const c=get(model).cockpit;
  return x<=c.maxX||c.noseX<=c.maxX?c.floorY:mix(c.shelfY,deckAt(model,c.noseX,0),clamp((x-c.maxX)/(c.noseX-c.maxX),0,1));
 }
 // Half the width of the cockpit opening. The corners are round, and the
 // recess over the shelf narrows to a small round nose.
 function cockpitHalfAt(model,x){
  const c=get(model).cockpit,nose=.03;
  if(x<c.minX||x>Math.max(c.maxX,c.noseX))return 0;
  if(x>c.maxX)return Math.min(mix(c.halfWidth,nose,(x-c.maxX)/(c.noseX-nose-c.maxX)),x>c.noseX-nose?Math.sqrt(Math.max(0,nose*nose-(x-c.noseX+nose)**2)):Infinity);
  // The well is square at the front where the shelf begins.
  const a=Math.max(c.minX+c.radius-x,c.noseX>c.maxX?0:x-(c.maxX-c.radius),0);
  return c.halfWidth-c.radius+Math.sqrt(Math.max(0,c.radius*c.radius-a*a));
 }
 const insideCockpit=(model,x,z)=>Math.abs(z)<=cockpitHalfAt(model,x)&&x>=get(model).cockpit.minX;
 function point(x,y,z){return {x,y,z};}
 function blendPoint(a,b,t){return point(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t));}
 function midpoint(a,b){return blendPoint(a,b,.5);}
 function jointBetween(a,b,L1,L2,bend={x:0,y:1,z:0}){
  const vx=b.x-a.x,vy=b.y-a.y,vz=b.z-a.z,raw=Math.hypot(vx,vy,vz),d=clamp(raw,1e-5,L1+L2-1e-5),ux=vx/(raw||1),uy=vy/(raw||1),uz=vz/(raw||1);
  const along=(L1*L1-L2*L2+d*d)/(2*d),height=Math.sqrt(Math.max(0,L1*L1-along*along)),dot=bend.x*ux+bend.y*uy+bend.z*uz;
  let nx=bend.x-dot*ux,ny=bend.y-dot*uy,nz=bend.z-dot*uz,nn=Math.hypot(nx,ny,nz);if(nn<1e-5){nx=1-ux*ux;ny=-ux*uy;nz=-ux*uz;nn=Math.hypot(nx,ny,nz)||1;}
  return point(a.x+ux*along+nx/nn*height,a.y+uy*along+ny/nn*height,a.z+uz*along+nz/nn*height);
 }
 function boomDistance(model,angle,p,horizontal=false){
  const fx=-Math.cos(angle),fz=Math.sin(angle),x=p.x-model.mastX;
  const along=clamp(x*fx+p.z*fz,0,model.boomLength);
  return Math.hypot(x-fx*along,p.z-fz*along,horizontal?0:p.y-model.boomY);
 }
 // The capsized Laser sailor. Poses are built level with the horizon and then
 // turned into the boat's own axes, so gravity and the sea stay upright while
 // the hull rolls. Falling to leeward the sailor ends on top of the high rail
 // and rolls over it onto the daggerboard. Falling to windward there is only
 // the water, and a swim around the stern. Stages from 1 are common: 1 at the
 // board, 2 standing on it, 3 leaning back, 4 belly over the rail, 5 aboard.
 const swimRoute=[[-1.10,1.02],[-2.35,.85],[-2.85,.05],[-2.20,-.95],[-.62,-1.12]];
 function overboardPose(p,s,stage){
  const heel=s.heel||0,ch=Math.cos(heel),sh=Math.sin(heel),L=s.crewFall||Math.sign(sh)||1,water=s.crewFloat??-(s.heave||0);
  const smooth=a=>{const q=clamp(a,0,1);return q*q*(3-2*q);};
  const body=(x,r,u)=>point(x,ch*u+sh*r,ch*r-sh*u),level=(x,y,z)=>({x,r:sh*y+ch*z,u:ch*y-sh*z});
  const add=(a,b,k)=>({x:a.x+b.x*k,r:a.r+b.r*k,u:a.u+b.u*k});
  const unit=v=>{const n=Math.hypot(v.x,v.r,v.u)||1;return {x:v.x/n,r:v.r/n,u:v.u/n};};
  const lerp=(a,b,k)=>({x:mix(a.x,b.x,k),r:mix(a.r,b.r,k),u:mix(a.u,b.u,k)});
  const reach=(from,to,length)=>{const d=Math.hypot(to.x-from.x,to.r-from.r,to.u-from.u);return d>length?lerp(from,to,length/d):to;};
  // hips[0] and feet[0] lie forward, shoulders[0] and hands[0] aft, as in the
  // seated pose. The sailor always comes back facing the boat.
  const skeleton=(pose,swap=1)=>{
   const spine=unit(pose.spine),f=pose.facing,across=unit({x:spine.r*f.u-spine.u*f.r,r:spine.u*f.x-spine.x*f.u,u:spine.x*f.r-spine.r*f.x});
   const chest=add(pose.pelvis,spine,.49),k=-L*swap;
   const hips=[add(pose.pelvis,across,.10*k),add(pose.pelvis,across,-.10*k)];
   const shoulders=[add(add(chest,across,-.18*k),spine,-.035),add(add(chest,across,.18*k),spine,-.035)];
   // Elbows point outwards and down the back. The arm of a swimmer turns at
   // right angles to this, so the elbow never flips over.
   const elbows=[-k,k].map(q=>unit(add(add(add({x:0,r:0,u:0},across,Math.sign(q)),spine,-.45),unit(f),-.2)));
   return {pelvis:pose.pelvis,chest,head:add(chest,unit(lerp(spine,unit(f),pose.nod||0)),.225),hips,shoulders,elbows,
    feet:pose.feet.map((q,i)=>reach(hips[i],q,.935)),hands:pose.hands.map((q,i)=>reach(shoulders[i],q,.625)),
    // Knees a little apart, which also keeps a leg from snapping over.
    knees:[k,-k].map(q=>unit(add(add(add(unit(f),spine,.5),pose.pole||{x:0,r:0,u:0},1.6),across,.45*Math.sign(q))))};
  };
  const between=(a,b,k)=>({pelvis:lerp(a.pelvis,b.pelvis,k),spine:lerp(unit(a.spine),unit(b.spine),k),facing:lerp(unit(a.facing),unit(b.facing),k),
   nod:mix(a.nod||0,b.nod||0,k),pole:lerp(a.pole||{x:0,r:0,u:0},b.pole||{x:0,r:0,u:0},k),feet:a.feet.map((q,i)=>lerp(q,b.feet[i],k)),hands:a.hands.map((q,i)=>lerp(q,b.hands[i],k))});
  const show=pose=>{
   const out={};for(const [key,v] of Object.entries(pose))out[key]=Array.isArray(v)?v.map(q=>body(q.x,q.r,q.u)):body(v.x,v.r,v.u);
   return out;
  };
  const railZ=-L*p.beam*.485,atRail=(x,d=.27)=>[level(x-d*.5,p.deckY+.03,railZ),level(x+d*.5,p.deckY+.03,railZ)];
  const boardX=p.daggerX-.05,seatX=p.crewX,time=s.time||0,legs=p.boardLegs;
  // Boots on the board close to the hull, hands on the rail above.
  const step=r=>[.12,-.12].map(d=>{const q=level(boardX+d,-r-(p.boardOut??0),-.02*L);return {...q,u:q.u+.045};});
  const poses={
   // Clinging to the high edge with the boots against the far cockpit side.
   perch:()=>{
    const seat=level(seatX,p.deckY+.13,-L*.47);
    return {pelvis:seat,spine:{x:.06,r:-L*.12,u:1},facing:{x:0,r:L,u:-.15},nod:.18,
     feet:[level(seatX+.24,p.cockpit.floorY+.13,L*.20),level(seatX-.20,p.cockpit.floorY+.13,L*.17)],hands:atRail(seatX+.02,.62)};
   },
   // Chest across the topsides, one leg following the other over the edge.
   roll:()=>{
    const top=level(seatX+.16,p.deckY-.14,railZ);
    return {pelvis:{x:top.x,r:top.r-L*.10,u:top.u+.15},spine:{x:.05,r:L*.92,u:.36},facing:{x:0,r:L*.30,u:-1},nod:-.35,pole:{x:0,r:-L*.5,u:1},
     feet:[{x:top.x+.20,r:top.r-L*.80,u:top.u+.10},{x:top.x-.22,r:top.r-L*.66,u:top.u+.36}],hands:[level(top.x-.24,p.deckY+.05,-L*.40),level(top.x+.24,p.deckY+.05,-L*.40)]};
   },
   crouch:()=>{
    const feet=step(.36),mid=lerp(feet[0],feet[1],.5);
    return {pelvis:{x:boardX,r:mid.r-L*.27,u:mid.u+.47},spine:{x:0,r:L*.42,u:1},facing:{x:0,r:L,u:-.35},nod:.10,feet,hands:atRail(boardX,.40)};
   },
   stand:()=>{
    const feet=step(.40),mid=lerp(feet[0],feet[1],.5);
    return {pelvis:{x:boardX,r:mid.r-L*.20,u:mid.u+(legs??.83)},spine:{x:0,r:L*.16,u:1},facing:{x:0,r:L,u:-.15},nod:.22,feet,hands:atRail(boardX,.34)};
   },
   // The weight goes out, arms straight on the sheet, small heaves as it bites.
   lean:()=>{
    const feet=step(.47),mid=lerp(feet[0],feet[1],.5),lean=.72+.05*Math.sin(time*4.4),rail=level(boardX,p.deckY+.03,railZ);
    const pelvis={x:boardX,r:mid.r-L*(legs??.80)*Math.sin(lean),u:mid.u+(legs??.80)*Math.cos(lean)},spine={x:0,r:-L*Math.sin(lean*.62),u:Math.cos(lean*.62)};
    const chest=add(pelvis,unit(spine),.45),grip=lerp(chest,rail,Math.min(1,.52/Math.max(.1,Math.hypot(rail.r-chest.r,rail.u-chest.u))));
    return {pelvis,spine,facing:{x:0,r:L,u:.35},nod:.12,feet,hands:[{...grip,x:grip.x-.05},{...grip,x:grip.x+.06}]};
   },
   // The rail comes down to meet the chest: slide in head first, legs kicking.
   belly:()=>{
    const top=level(seatX+.10,p.deckY+.02,railZ),kick=.10*Math.sin(time*9);
    return {pelvis:{x:top.x,r:top.r-L*.06,u:Math.max(top.u,water+.12)+.15},spine:{x:-.04,r:L,u:.10},facing:{x:0,r:L*.10,u:-1},nod:-.30,
     feet:[{x:top.x+.15,r:top.r-L*.88,u:top.u+.10+kick},{x:top.x-.17,r:top.r-L*.82,u:top.u+.22-kick}],hands:[level(top.x-.22,p.deckY+.03,L*.10),level(top.x+.26,p.deckY+.03,L*.14)]};
   },
   kneel:()=>({pelvis:level(seatX,p.deckY+.13,-L*.30),spine:{x:.05,r:L*.34,u:1},facing:{x:0,r:L,u:-.30},nod:.20,
    feet:[level(seatX+.16,p.cockpit.floorY+.11,L*.22),level(seatX-.16,p.cockpit.floorY+.11,L*.16)],hands:[level(seatX-.27,p.deckY+.05,L*.26),level(seatX+.27,p.deckY+.05,L*.28)]}),
   swim:t=>{
    const along=t=>{
     const route=p.swimRoute??swimRoute,f=clamp(t,0,1)*(route.length-1),i=Math.min(route.length-2,Math.floor(f)),u=f-i;
     const q=[-1,0,1,2].map(j=>route[clamp(i+j,0,route.length-1)]);
     return [0,1].map(k=>.5*(2*q[1][k]+(q[2][k]-q[0][k])*u+(2*q[0][k]-5*q[1][k]+4*q[2][k]-q[3][k])*u*u+(3*q[1][k]-q[0][k]-3*q[2][k]+q[3][k])*u*u*u));
    };
    const at=along(t),next=along(Math.min(1,t+.02)),before=along(Math.max(0,t-.02));
    // By a quay or a pile the swimmer goes round it, not through it.
    if(s.crewSwim>.5&&root.SailingContact){const c=Math.cos(s.theta),d=Math.sin(s.theta),q=L*at[1],to=root.SailingContact.wade(s.x+at[0]*c+q*d,s.y+at[0]*d-q*c,.4);if(to){const u=to.x-s.x,v=to.y-s.y;at[0]=u*c+v*d;at[1]=L*(u*d-v*c);}}
    const way=unit({x:next[0]-before[0],r:L*(next[1]-before[1]),u:0}),prone=smooth(t/.14)*(1-smooth((t-.86)/.14)),stroke=t*17;
    const pelvis={x:at[0],r:L*at[1],u:water-.52+.40*prone+.02*Math.sin(time*2.1)},spine=unit({x:way.x*prone,r:way.r*prone,u:1-.80*prone});
    // Before the swim the sailor faces the hull; afterwards the daggerboard.
    const facing=unit(lerp({x:t>.5?.5:0,r:t>.5?.86*L:-L,u:0},{x:way.x,r:way.r,u:-.9},prone)),side=t<.5?-1:1;
    const across=unit({x:spine.r*facing.u-spine.u*facing.r,r:spine.u*facing.x-spine.x*facing.u,u:spine.x*facing.r-spine.r*facing.x}),chest=add(pelvis,spine,.49),k=-L*side;
    return {pelvis,spine,facing,nod:-.25*prone,
     feet:[1,-1].map(sign=>add(add(add(pelvis,spine,-.80),across,sign*k*.13),{x:0,r:0,u:1},sign*side*.09*Math.sin(stroke*1.7+time*3))),
     hands:[-1,1].map(sign=>{
      const turn=stroke+(sign*side>0?0:Math.PI),out=add(add(chest,across,sign*k*.20),way,.46*Math.cos(turn)*prone+.30*(1-prone));
      return {...out,u:mix(water+.03,chest.u+.34*Math.sin(turn),prone)};
     })};
   }
  };
  if(!s.crewDry&&stage<=1)return show(skeleton(poses.swim(clamp(stage,0,1)),stage<.5?-1:1));
  const keys=s.crewDry?[[0,poses.perch],[.5,poses.roll],[1,poses.crouch]]:[[1,()=>poses.swim(1)],[1.5,poses.crouch]];
  keys.push([2,poses.stand],[3,poses.lean],[4,poses.belly],[5,poses.kneel]);
  let i=0;while(i<keys.length-2&&stage>=keys[i+1][0])i++;
  const u=smooth((stage-keys[i][0])/(keys[i+1][0]-keys[i][0]));
  return show(skeleton(between(keys[i][1](),keys[i+1][1](),u)));
 }
 // No two people aboard sit alike. For each place, from the helm forward: the
 // turn who is first out of the cockpit (out) and onto the wire (hang), and how
 // the body sits on the rail and beyond it. `turn` is towards the bow from
 // facing straight across, `lean` is back from upright, `step` half the
 // distance between the boots, and `rest` puts the legs up along the seat.
 const PLACES={
  dinghy:[
   {out:0,hang:3,inside:{turn:.95,step:.19},rail:{turn:.50,lean:.20,step:.21},wire:{lean:75*D,r:-.035,y:.045}},
   {out:2,hang:2,inside:{turn:.45,step:.17},rail:{turn:.15,lean:.36,step:.17,r:.05},wire:{lean:85*D,r:.015,y:-.02}},
   {out:1,hang:1,inside:{turn:.70,step:.16},rail:{turn:.75,lean:.10,step:.15,r:-.04},wire:{lean:79*D,r:-.005,y:.01}},
   {out:3,hang:0,inside:{turn:1.2,step:.18},rail:{turn:.35,lean:.27,step:.19},wire:{lean:87*D,r:.01,y:-.03}}
  ],
  yacht:[
   {out:0,hang:0,inside:{turn:1.45,step:.15},rail:{turn:.35,lean:.10,step:.22}},
   {out:1,hang:2,inside:{turn:.30,step:.18},rail:{turn:.80,lean:-.16,step:.17,foot:.40},wire:{turn:.50,lean:.12,step:.17,r:-.05}},
   {out:2,hang:0,inside:{turn:-.20,step:.20},rail:{turn:-.25,lean:.34,step:.24},wire:{turn:.95,lean:.20,step:.16,r:-.04}},
   {out:3,hang:1,inside:{turn:-.60,step:.16},rail:{turn:-1.45,lean:.30,step:.10,r:.02,rest:1},wire:{turn:-.10,lean:.36,step:.22,r:-.02}}
  ],
  // Eleven who do not sit like one: turned, leant and set each their own way.
  '12metre':[[1.45,.10],[.55,.30],[-.35,.06],[.15,-.12],[.80,.22],[-.60,.34],[.30,-.05],[-.15,.28],[.65,.02],[-.45,.18],[.05,.36]]
   .map(([turn,lean],i)=>({out:i%4,hang:0,inside:{turn:turn*.8,step:.15},rail:{turn,lean,step:.16+.02*(i%3),r:i%2?-.14:0}})),
  folkboat:[
   {out:0,hang:0,inside:{turn:1.35,step:.15},rail:{turn:.45,lean:.12,step:.20}},
   {out:1,hang:1,inside:{turn:.30,step:.17},rail:{turn:.55,lean:.04,step:.17}},
   {out:2,hang:0,inside:{turn:-.25,step:.18},rail:{turn:-.20,lean:.24,step:.20}}
  ]
 };
 // The crew leave their seats one by one. All have moved when the order has.
 const STAGGER=.22;
 function placeDegree(place,asked){
  const half=asked>2?1:0,rank=half?place.hang:place.out;
  return 1+half+clamp((asked-1-half)*(1+3*STAGGER)-STAGGER*rank,0,1);
 }
 // Take a body from its seat into the water, or up over the high side, in place.
 function goOverboard({pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands},p,motion,overboard){
  const u=overboard*overboard*(3-2*overboard),target=overboardPose(p,motion,motion.crewRight||0);
  // A fall to windward clears the gunwale. The other paths are staged.
  const over=motion.crewDry||(motion.crewRight||0)>1?0:.09*Math.sin(Math.PI*u);
  const move=(a,b)=>Object.assign(a,blendPoint(a,b,u),{y:mix(a.y,b.y,u)+over});
  const bent=(from,to,L1,L2,pole)=>to.map((q,i)=>jointBetween(from[i],q,L1,L2,pole[i]));
  const limbs=[[knees,hips,feet,.47,.47,bent(target.hips,target.feet,.47,.47,target.knees)],[elbows,shoulders,hands,.32,.31,bent(target.shoulders,target.hands,.32,.31,target.elbows)]];
  for(const [key,joint] of Object.entries({pelvis,chest,head}))move(joint,target[key]);
  for(const [key,joints] of Object.entries({hips,feet,shoulders,hands}))joints.forEach((joint,i)=>move(joint,target[key][i]));
  // Arms fly out in the fall and fold again in the water.
  if(!motion.crewDry&&(motion.crewRight||0)<1)hands.forEach((hand,i)=>{
   const a=shoulders[i],d=Math.hypot(hand.x-a.x,hand.y-a.y,hand.z-a.z)||1,longer=mix(1,Math.max(1,.625/d),Math.sin(Math.PI*u));
   Object.assign(hand,blendPoint(a,hand,longer));
  });
  // Knees and elbows travel between their two solved places, at full length.
  for(const [joints,from,to,L1,L2,place] of limbs)joints.forEach((joint,i)=>{
   move(joint,place[i]);const middle=midpoint(from[i],to[i]);
   Object.assign(joint,jointBetween(from[i],to[i],L1,L2,point(joint.x-middle.x,joint.y-middle.y,joint.z-middle.z)));
  });
 }
 function crewPose(model,degree,side,swim=0,offset=0,single=false,motion=null,advanceDuck){
  const p=get(model),asked=clamp(degree,1,3);
  if(p.wings)return root.SailingSkiff.pose(p,asked,side,swim,offset,single,motion);
  // In a tack the crew change sides one after the other, not as one block.
  // The order follows the boat's own side blend, so mass and picture agree.
  // One who is on the way is drawn at a place of their own.
  if(motion?.seatSide!==undefined)side=motion.seatSide;
  else if(single&&p.crewOffsets){
   const turn=p.crewOffsets.indexOf(offset)/(p.crewOffsets.length-1)*2-1,u=clamp((clamp(side,-1,1)*1.55+.55*turn+1)/2,0,1);side=2*u*u*(3-2*u)-1;
  }
  // On the cruiser the aftmost sailor steers and stays within reach of the wheel.
  const seatNumber=single&&p.crewOffsets?p.crewOffsets.indexOf(offset):-1,place=PLACES[p.id]?.[seatNumber];
  const helm=(p.wheel||p.id==='folkboat')&&seatNumber===0,requested=helm?Math.min(asked,2):place?motion?.seatDegree??placeDegree(place,asked):asked,sg=clamp(side,-1,1),overboard=p.crewSlipAngle&&motion?clamp(swim,0,1):0,k=overboard?0:clamp(swim,0,1);
  const smooth=a=>{const q=clamp(a,0,1);return q*q*(3-2*q);};
  // Cross the Laser cockpit from a low, inboard stance. The same joints
  // carry the body mass and drive the visible sailor during the transfer.
  const inboard=p.id==='laser'&&motion&&!motion.recovering&&!motion.capsized
   ?smooth((1-Math.abs(sg))/.57)*smooth((Math.abs(motion.crewSideVelocity??0)-.08)/.45):0;
  // They come in off the wire before anybody steps across.
  const settled=place?smooth(Math.abs(sg)):0;
  const d=place?mix(Math.min(requested,2),requested,settled):mix(requested,Math.min(requested,1.2),inboard);
  const lo=Math.min(1,Math.floor(d-1)),u=d-1-lo,t=u*u*u*(u*(u*6-15)+10);
  const along=helm?0:motion?.crewForeAft??0,steps=place&&(along<0?p.crewStepsAft:p.crewStepsFore);
  const seatX=p.crewX+offset+along*(steps?.[seatNumber]??p.crewForeAftRange);
  const cruiser=p.wheel||p.id==='folkboat';
  const edge=p.kind==='keelboat'?halfBeamAt(p,seatX):p.beam*.5;
  const trapezeFeet=p.racingYacht?[halfBeamAt(p,seatX+.15)-.04,halfBeamAt(p,seatX-.15)-.04]:null;
  // Fixed human segment lengths across all hulls and through the transfer.
  // A two-link solve locates each knee/elbow; feet remain under the strap.
  // The Laser's middle stance sits on the side deck, just outside the well, with a small lean. Position3
  // sits on the very edge on straight legs: weight .67 m out, near the lower end of what
  // Laser sailors have been measured at: .79 +/- .10 (Schütz et al., ISBS 2011). Their
  // distinct lever arms are computed from these joints, never a bonus.
  const sideSeat=p.cockpit.halfWidth+.04;
  const seat=trapezeFeet?[
   {r:.10,y:p.cockpit.floorY+.25,lean:.03,foot:.12},
   {r:Math.min(edge-.16,p.cockpit.halfWidth+.03),y:p.deckY+.02,lean:.27,foot:.31},
   // Limit the reach by the shorter foot station to keep both boots planted.
   {r:Math.min(...trapezeFeet)+.89,y:p.deckY-.11,lean:83*D,step:.15}
  ]:cruiser?[
   {r:.10,y:p.cockpit.floorY+.34,lean:.02,foot:.12},
   {r:p.cockpit.halfWidth-.16,y:p.deckY+.025,lean:.14,foot:.49},
   // Sit inside the lifelines with boots on the same side deck.
   {r:edge-.17,y:p.deckY+.19,lean:.26,foot:Math.min(halfBeamAt(p,seatX+.27),halfBeamAt(p,seatX-.27))-.49}
  ]:[{r:.03,y:p.deckY+.075,lean:.03},p.id==='laser'?{r:sideSeat,y:deckAt(p,p.crewX,sideSeat)+.015,lean:.17}:{r:p.cockpit.halfWidth-.065,y:p.deckY+.015,lean:.17},{r:edge-p.crewHikingInset,y:p.deckY+(p.id==='laser'?.075:.105),lean:p.crewHikingLean}];
  for(const [i,own] of [place?.inside,place?.rail,place?.wire].entries())if(own)Object.assign(seat[i],own,
   {r:seat[i].r+(own.r??0),y:seat[i].y+(own.y??0),...(own.foot==null?{}:{foot:seat[i].foot+own.foot})});
  // Quintic interpolation gives zero first/second pose derivatives at each
  // named stance. Passing position2 therefore cannot kick the physical CG
  // merely because its seat/torso interpolation changes segment.
  const A=seat[lo],B=seat[lo+1],r=mix(mix(A.r,B.r,t),edge+.08,k*.55),y=mix(mix(A.y,B.y,t),p.deckY+.18,k),lean=mix(mix(A.lean,B.lean,t),.28,k)*sg;
  const torso=.49,laserMotion=p.id==='laser'&&motion;
  let duck=laserMotion?clamp(motion.crewDuck??0,0,1):0;
  if(laserMotion&&advanceDuck){
   let target=0;
   if(!motion.capsized&&!motion.recovering){
    const headAtRest=point(seatX,y+Math.cos(lean)*.715,r*sg+Math.sin(lean)*.715);
    // A boom that beats comes back as fast as it goes: he reckons with both ways.
    const swing=Math.abs(motion.boomRate||0)*.19;
    // And he knows where the wind will take it, so he is down before it comes across.
    const wind=motion.wind,flies=wind?.aws>1.5&&Math.abs(wind.awa)<Math.PI/2?-wind.awa:motion.boom;
    const nearestAngle=clamp(Math.atan2(headAtRest.z,p.mastX-headAtRest.x),Math.min(motion.boom-swing,flies),Math.max(motion.boom+swing,flies));
    const near=boomDistance(p,nearestAngle,headAtRest,true);
    const clearance=(1-smooth((near-.13)/.40))*smooth((headAtRest.y-p.boomY+.25)/.16);
    target=Math.max(motion.crewTransfer?1:0,clearance);
   }
   duck=advanceDuck(target);
  }
  // Amidships everybody has a place of their own. The helmsman stands behind
  // the wheel, the others work on either side of the cockpit.
  const lane=([0,.46,-.46,0][seatNumber]??0)*(1-smooth(d-1));
  const z=r*sg+lane,middle=seatNumber>=0?1-smooth(Math.abs(z)/.5):0;
  const x=seatX-(helm?.42*middle:0),stand=middle*(helm?.50:Math.min(cruiser?.36:.26,Math.max(0,p.boomY-.10-(y+.715))));
  const fold=.64*duck,hipY=y+stand-.135*duck,vertical=Math.cos(lean)*Math.cos(fold),lateral=Math.sin(lean)*Math.cos(fold);
  // Turned about the vertical: `ahead` points out of the chest and `across`
  // along the shoulders. They step across the boat with the shoulders square to it.
  const turn=mix(A.turn??0,B.turn??0,t)*settled;
  const rest=mix(A.rest??0,B.rest??0,t)*settled*(1-clamp(along,0,1));
  const ahead=point(Math.sin(turn),0,-Math.cos(turn)*sg),across=point(Math.cos(turn),0,Math.sin(turn)*sg),back=lateral*Math.sign(sg||1)*ahead.x;
  const pelvis=point(x,hipY,z);
  const chest=point(x+Math.sin(fold)*torso-back*torso,hipY+vertical*torso,z+lateral*Math.cos(turn)*torso);
  const head=point(chest.x+Math.sin(fold)*.225-back*.225,chest.y+vertical*.225,chest.z+lateral*Math.cos(turn)*.225);
  let footY=p.cockpit.floorY+.11;
  if(trapezeFeet)footY=mix(footY,p.deckY+.025,smooth(d-2));
  if(cruiser&&lo===1)footY=mix(footY,p.deckY+.045,smooth(1.9*t))+.085*Math.sin(Math.PI*t);
  const hips=[1,-1].map(k=>point(x+k*.18*across.x,hipY,z+k*.18*across.z));
  const stepDirection=laserMotion?Math.sign(motion.crewSideVelocity||0):0;
  const transfer=(sg*stepDirection+1)*.5;
  const feet=hips.map((_,i)=>{
   const progress=clamp((transfer-(i===0?.08:.51))/.40,0,1);
   const swing=Math.sin(Math.PI*progress)**2*clamp(Math.abs(motion?.crewSideVelocity||0),0,1);
   const reach=laserMotion?.075*swing:0;
   const foot=p.kind==='keelboat'&&A.foot!=null?mix(A.foot,trapezeFeet&&lo===1?trapezeFeet[i]:B.foot,t):.045;
   // Step along the cockpit with the boots spaced fore and aft. Bringing
   // the aft boot under the crouched hip can flip a folded knee and jerk
   // the crew's physical centre of mass as the boat changes tack.
   const step=(i===0?1:-1)*((place?mix(.27,mix(A.step??.27,B.step??.27,t),settled):.27)+reach);
   const down=point(x+step*across.x+.36*ahead.x,footY+k*.12+reach,
    sg*(foot+k*.23)+lane+stepDirection*.115*swing+step*across.z);
   // Legs up along the seat, one knee higher than the other.
   return rest?blendPoint(down,point(x+(.80-.14*i)*ahead.x+step*across.x,hipY+.02,z+(.80-.14*i)*ahead.z+step*across.z),rest):down;
  });
  const stepping=laserMotion?smooth((Math.abs(motion.crewSideVelocity||0)-.1)/.8):0;
  const knees=hips.map((h,i)=>{
   const foot=feet[i];
   if(place)return jointBetween(h,foot,.47,.47,point(1-settled+ahead.x*settled,.8,ahead.z*settled));
   if(!stepping)return jointBetween(h,foot,.47,.47);
   // A planted or swinging foot can pass almost vertically beneath the hip.
   // Use a bend direction perpendicular to the leg in the fore/up plane.
   const dx=foot.x-h.x,dy=foot.y-h.y,length=Math.hypot(dx,dy)||1;
   const bend=point(-dy*Math.sign(dx)/length,Math.abs(dx)/length,0);
   return jointBetween(h,foot,.47,.47,blendPoint(point(0,1,0),bend,stepping));
  });
  const shoulders=[-1,1].map(k=>point(chest.x+k*.18*across.x,chest.y-.035,chest.z+k*.18*across.z));
  const hands=[[-.27,-.30,.23],[.27,-.29,.26]].map(([wide,up,out])=>point(x+wide*across.x+out*ahead.x,chest.y+up,chest.z+wide*across.z+out*ahead.z));
  if(laserMotion){
   hands[0]=blendPoint(hands[0],point(x-.32,p.deckY+.19,chest.z*.58-(motion.rudder||0)*.24),.53+.27*duck);
   const sheet=clamp(motion.sheet??.45,0,1);
   hands[1].x+=.10-.18*sheet;hands[1].y+=.06*duck+.045*sheet;hands[1].z-=sg*.045;
   const brace=inboard*duck*.76;
   hands[1]=blendPoint(hands[1],point(x+.35,p.deckY+.052,sg*(p.cockpit.halfWidth+.035)),brace);
  }
  const elbows=shoulders.map((shoulder,i)=>{
   const hand=hands[i];
   // A vertical arm makes the old downward pole degenerate. Keep each elbow
   // on its own side of the arm in the longitudinal plane as the hand crosses.
   const direction=i===0?-1:1;
   // Elbows hang behind and slightly out from the body.
   const bend=laserMotion?point(direction*.55*(shoulder.y-hand.y),direction*.55*(hand.x-shoulder.x)-.08,sg*.26):place?point(-.5*ahead.x*settled,-1,-.5*ahead.z*settled):point(0,-1,0);
   return jointBetween(shoulder,hand,.32,.31,bend);
  });
  if(overboard)goOverboard({pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands},p,motion,overboard);
  const segments=[{mass:27,p:midpoint(pelvis,chest)},{mass:8,p:pelvis},{mass:6,p:head}];
  for(let i=0;i<2;i++){segments.push({mass:8,p:midpoint(hips[i],knees[i])},{mass:4,p:midpoint(knees[i],feet[i])},{mass:1,p:feet[i]},{mass:2,p:midpoint(shoulders[i],elbows[i])},{mass:1.5,p:midpoint(elbows[i],hands[i])},{mass:.5,p:hands[i]});}
  let members;if(p.crewOffsets&&!single){members=p.crewOffsets.map(dx=>crewPose(p,helm?asked:d,sg,k,dx,true,motion));segments.splice(0,segments.length,...members.flatMap(member=>member.segments.map(v=>({mass:v.mass,p:{...v.p}}))));}
  const total=segments.reduce((n,v)=>n+v.mass,0),targetMass=p.crewOffsets&&single?p.crewMass/p.crewOffsets.length:p.crewMass,cg=point(0,0,0);for(const v of segments){cg.x+=v.p.x*v.mass/total;cg.y+=v.p.y*v.mass/total;cg.z+=v.p.z*v.mass/total;v.mass*=targetMass/total;}
  return {pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands,cg,segments,lean,degree:helm&&!single?asked:d,side:sg,
   ...(place?{turn,twist:-turn*sg,rest}:{}),
   ...(overboard?{overboard,sheetHold:overboard*smooth(((motion.crewRight||0)-1.9)/.5)*(1-smooth(((motion.crewRight||0)-3.2)/.6))}:{}),...(laserMotion?{sharedMotion:true,duck,lookDown:.05+.38*duck,lookYaw:Math.PI/2+clamp((motion.rudder||0)*.8+stepDirection*duck*.25,-.55,.55)}:{}),
   ...(members?{members}:{})};
 }
 // The one at the tiller of the inflatable sits on the tube by the engine, feet
 // on the floor, and leans in over the boat.
 function seated(p){
  const q=p.helmSeat,lean=q.wheel?0:1,pelvis={x:q.x,y:q.y,z:q.z},chest={x:q.x+.12,y:q.y+.46,z:q.z-.10*lean},head={x:q.x+.18,y:q.y+.72,z:q.z-.14*lean};
  // At a wheel the driver faces ahead, knees up and both hands on the rim.
  const w=q.wheel,hips=[-1,1].map(k=>({x:q.x,y:q.y,z:q.z+k*.11})),knees=[-1,1].map(k=>w?{x:q.x+.40,y:q.y+.20,z:q.z+k*.15}:{x:q.x+.42,y:q.y-.02,z:q.z-.16+k*.12}),feet=[-1,1].map(k=>w?{x:q.x+.78,y:p.cockpitFloorY+.06,z:q.z+k*.16}:{x:q.x+.40,y:p.cockpitFloorY+.06,z:q.z-.30+k*.12});
  const shoulders=[-1,1].map(k=>({x:chest.x,y:chest.y+.06,z:chest.z+k*.19})),hands=w?[-1,1].map(k=>({x:w.x,y:w.y,z:q.z+k*w.r})):[{x:q.x+.25,y:q.y+.05,z:q.z+.2},{x:q.x+.1,y:q.y+.1,z:q.z-.55}],elbows=shoulders.map((v,i)=>({x:(v.x+hands[i].x)/2,y:(v.y+hands[i].y)/2-.1,z:(v.z+hands[i].z)/2}));
  const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}),segments=[{mass:27,p:mid(pelvis,chest)},{mass:8,p:pelvis},{mass:6,p:head}];
  for(let i=0;i<2;i++)segments.push({mass:8,p:mid(hips[i],knees[i])},{mass:4,p:mid(knees[i],feet[i])},{mass:1,p:feet[i]},{mass:2,p:mid(shoulders[i],elbows[i])},{mass:1.5,p:mid(elbows[i],hands[i])},{mass:.5,p:hands[i]});
  const total=segments.reduce((n,v)=>n+v.mass,0),cg={x:0,y:0,z:0};for(const v of segments){v.mass*=p.crewMass/total;for(const k of ['x','y','z'])cg[k]+=v.p[k]*v.mass/p.crewMass;}
  return {pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands,cg,segments,lean:0,degree:1,side:1};
 }
 function crewPoseAt(s,advanceDuck){
  const pose=crewAboard(s,advanceDuck);if(!s.ashore)return pose;
  // Those left aboard weigh what they did; the helm's share is gone.
  const own=get(s.boatId),share=ashore(own).crewMass/own.crewMass;
  return {...pose,segments:pose.segments.map(v=>({mass:v.mass*share,p:v.p}))};
 }
 function crewAboard(s,advanceDuck){
  // A rider sits astride and has a body of its own.
  const p=get(s.boatId);if(p.helmSeat)return seated(p);if(p.rider&&root.SailingJet)return root.SailingJet.body(s,p);if(p.sailboard&&root.SailingBoard)return root.SailingBoard.body(s,p);
  return crewPose(s.boatId,s.crewPoseBlend??s.crewPose??1,s.crewSideBlend??s.crewSide??-1,s.crewSwim||0,0,false,s,advanceDuck);
 }

 // AC75 players select only a small seated crew redistribution. Pose2 is the
 // neutral baseline. The eight 90kg crew+gear stations remain protected inside
 // the hull; interpolation belongs to the simulation, never to rendering.
 function foilerCrewPositions(state){
  const p=get(state),degree=clamp(state.crewPoseBlend??2,1,3),side=clamp(state.crewSideBlend??-1,-1,1),smooth5=u=>u*u*u*(u*(u*6-15)+10),first=smooth5(clamp(degree-1,0,1)),second=smooth5(clamp(degree-2,0,1));
  const foreAft=(state.crewForeAft??0)*p.crewForeAftRange;
  // Small, bounded movements within the cockpits: middle, normal windward,
  // and the furthest usable windward position. All people retain their mass.
  return p.crewStations.map(q=>{const centre=q.z===0,shift=(centre?.12:.18)*first+(centre?.08:.18)*second;return {...q,x:q.x+foreAft,z:q.z+shift*side,y:q.y-.025*second};});
 }
 function softSailReefScale(model,reef=0){
  return 1-(model.id==='laser'?.16:.22)*reef;
 }
 function headsailScale(setting=0){return Math.sqrt(1-.42*setting);}
// Only one headsail flies at a time. The jib is rolled in as soon as a Code 0, a gennaker
// or a spinnaker goes up, and comes out again when that sail is down and no longer asked
// for. A sail that only waits for its wind leaves the jib where she is. `held` tells that
// the jib is in on the other sail's account, so a jib the sailor took down stays down.
function headsailRule(jib,hoist,ordered){
 if(hoist>.001)return jib.down?{down:true,held:jib.held,change:null}:{down:true,held:true,change:'in'};
 if(jib.held&&!ordered)return {down:false,held:false,change:'out'};
 return {down:jib.down,held:jib.held,change:null};
}
 // A lowered main lies flaked on the boom, and a dinghy sail is wound round
 // its mast. Both leave a small bundle in the wind; a furled jib does not.
 function sailSpread(model,name,s){
  const set=s?.sailSet?.[name]??1;
  return name==='jib'&&model.kind!=='foiler'?set:mix(name==='main'&&model.id==='laser'?.06:.03,1,set);
 }
 function foilerSailScale(model,name,reef=0){
  return Math.sqrt(mix(1,model.heavyAir?.[name]??1,reef));
 }
 // A free-flying sail settles downwind of the mast. The crew squares the pole
 // aft on a run, which brings the spinnaker out from behind the mainsail.
 function cruiserSailSwing(type,angle,lee){
  const open=Math.PI-Math.abs(angle);
  return lee*(type==='spinnaker'?clamp(.68*open-.30,-.30,.72):clamp(.30+.34*open,.30,.80));
 }
 function cruiserSailPoint(model,sp){
  const spinnaker=sp.type==='spinnaker',side=sp.sideBlend??-1;
  const swing=sp.swing??(spinnaker?-side*.25:side*.55),reach=spinnaker?2.7:model.gennakerReach??2.5;
  return {x:model.mastX+reach*Math.cos(swing),y:model.mastTop*(spinnaker?.58:.55),z:reach*Math.sin(swing)};
 }
 // Ease as the wind draws aft, and harden up as it comes forward.
 function cruiserSailSheet(type,angle,model){
  const profile=extraSailProfile(model,type);
  return clamp(profile.sheet+.32*(profile.trimAngle*D-Math.abs(angle)),.12,.88);
 }
 // Force coefficients of an asymmetric spinnaker by apparent wind angle, without
 // induced drag: ORC VPP 2023, asymmetric tacked on a pole. The mainsail's
 // shadow on a sail tacked on the centreline is taken off separately; shadow
 // and shadowLoss follow the ratio between the two ORC tables.
 const gennakerPolar=Object.freeze({angle:[0,28,41,50,60,67,75,100,115,130,150,170,180],
  drag:[0,.154,.235,.285,.335,.365,.40,.515,.59,.68,.702,.655,.635],
  lift:[0,.017,.698,.92,1.08,1.125,1.13,1.035,.95,.71,.391,.115,0]});
 function polarAt(polar,angle){
  const a=clamp(angle/D,0,180);let i=1;while(polar.angle[i]<a)i++;
  const t=(a-polar.angle[i-1])/(polar.angle[i]-polar.angle[i-1]);
  return {lift:mix(polar.lift[i-1],polar.lift[i],t),drag:mix(polar.drag[i-1],polar.drag[i],t)};
 }
 // Induced drag per lift coefficient squared, for the whole sail plan over the
 // rig's height above the water (ORC VPP 2023, equations 5.44 to 5.46).
 function extraSailInducedCD(model,profile){
  return .026+(model.mainArea+model[profile.area])/(Math.PI*model.mastTop**2);
 }
 const cruiserSails=Object.freeze({
  code0:{name:'Code 0',area:'code0Area',open:54,close:46,full:66,shadow:125,shadowLoss:.70,maxWind:14,sheet:.52,trimAngle:85,drag:.20,runDrag:.62,lift:1.05,hint:'Til skæring og halvvind i let vind'},
  gennaker:{name:'Gennaker',area:'gennakerArea',open:64,close:54,full:78,shadow:115,shadowLoss:.66,maxWind:16,sheet:.48,trimAngle:118,polar:gennakerPolar,hint:'Til slør'},
  spinnaker:{name:'Spiler',area:'spinnakerArea',open:78,close:64,full:90,shadow:151,shadowLoss:.16,maxWind:16,sheet:.42,trimAngle:148,drag:.46,runDrag:1.12,lift:.92,hint:'Til dybt slør og læns'}
 });
 // The light racer sails her gennaker higher and faster than the cruiser does,
 // and the crew takes it down when she is pressed over too far. She surfs so
 // fast that the apparent wind alone hides how hard it blows.
 const racerSails=Object.freeze({
  gennaker:{...cruiserSails.gennaker,open:62,close:52,full:71,maxWind:10,maxTrueWind:11,sheet:.50,trimAngle:104,maxHeel:32,hint:'Til slør og læns i skarpe vinkler'}
 });
 const ownSails=new WeakMap();
 function extraSailProfile(model,type){
  const own=model?.downwindSails?.[type];if(own)return ownSails.get(own)??(ownSails.set(own,{...cruiserSails[type],...own}),ownSails.get(own));
  return (model?.racingYacht&&racerSails[type])||cruiserSails[type]||cruiserSails.spinnaker;
 }
 // Course over ground from the wind that gives the best way to windward,
 // measured in this model at 4-10 m/s. Used for the chart's laylines.
 for(const [id,angle] of Object.entries({laser:42,dinghy:41,yacht:43,ac75:61,ac72:64,skiff:43,'29er':43,optimist:45,folkboat:42,'12metre':40}))CONFIGS[id].upwindCourse=angle;
 root.SailingBoats={ballasted,engined,engineSize,engineWeight,outboardKg,CONFIGS,cruiserSails,extraSailProfile,polarAt,extraSailInducedCD,cruiserSailPoint,cruiserSailSwing,cruiserSailSheet,fairLine,LIST:Object.values(CONFIGS).filter(c=>c.kind!=='motor'),ALL:Object.values(CONFIGS),get,halfBeamAt,sideBeamAt,hullBottom,hullSection,deckAt,cockpitFloorAt,cockpitHalfAt,rudderPoint,laserRudderOutline,insideCockpit,crewPose,crewPoseAt,goOverboard,boomDistance,foilerCrewPositions,softSailReefScale,headsailScale,sailSpread,foilerSailScale,jointBetween,addPointInertia,ashore,headsailRule,jibWinch};

});
