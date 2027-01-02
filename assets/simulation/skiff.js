/* Skiff 49: a two-man trapeze skiff with wings. SI metres and kilograms.
 * Length, beam, weights and sail areas are the published ones of the Olympic
 * two-man skiff she is modelled on: 4.99 x 2.90 m, hull 94 kg, 125 kg ready to
 * sail, 21.2 m2 upwind and a 38 m2 gennaker. Lines, weight distribution and
 * drag are estimates, set so that she makes the speeds measured with GPS on
 * the real boats (doi.org/10.1017/S0373463325101355).
 *
 * This file holds what is only hers: the numbers, the two people, the wings and
 * the foredeck in the water, and the help with the balance. All other forces are
 * the common ones in physics.js.
 *
 * The 29er is built on the same: 4.45 x 1.77 m, hull 72 kg, 12.5 m2 upwind and
 * a gennaker of 16.83 m2. She has no wings but a flared hull, and only her crew
 * goes out on the wire; the helm hikes. All but those five figures are estimates.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const boats=()=>root.SailingBoats,P=()=>root.SailPhysics;

// The wings: from the gunwale out to the rail the crew stand on, over most of the
// after body. They are hollow, so they float her when she lies on her side.
const WINGS={from:-2.12,to:.30,inner:.84,outer:1.45,low:.375,rise:.13,thick:.06,strips:5};
// Lift and drag of her gennaker by apparent wind angle: the asymmetric in ORC VPP
// 2023 with a little more lift, for a flat sail built to be sailed at 50 to 90 degrees.
const POLAR=Object.freeze({angle:[0,28,38,46,55,63,75,100,115,130,150,170,180],drag:[0,.15,.215,.265,.315,.355,.41,.52,.595,.685,.71,.665,.645],lift:[0,.03,.76,1.03,1.19,1.24,1.24,1.12,1.01,.75,.41,.12,0]});
const config=()=>({
 kind:'dinghy',shortName:'Skiff 49',wings:WINGS,length:4.99,referenceWaterline:4.72,beam:2.90,hullBeam:1.752,hullDepth:.49,deckY:.375,courseScale:1.35,
 // A flat run aft and a fine bow with a plumb stem. Columns as for the Laser: x,
 // half beam and height at the gunwale, keel, fullness of the bilge, rise.
 lines:[[-2.45,.700,.355,-.030,7.2,.05],[-1.95,.770,.360,-.055,7.0,.05],[-1.35,.830,.366,-.082,6.6,.06],[-.75,.866,.372,-.103,6.0,.07],
  [-.15,.870,.378,-.118,5.0,.09],[.45,.815,.386,-.124,4.0,.12],[1.0,.690,.396,-.120,3.2,.17],[1.5,.515,.408,-.108,2.5,.26],
  [1.95,.325,.420,-.084,1.9,.35],[2.22,.195,.428,-.052,1.55,.40],[2.42,.085,.434,.000,1.35,.45],[2.54,.030,.438,.150,1.25,.50]],
 gunwale:.020,deckCrown:.045,stemHead:{x:2.5,y:.46},
 planing:true,planingAreaFraction:.15,planingLiftSlope:1.75,planingDry:.75,planingMaxWeightFraction:.80,planingStrips:[[-.62,.30],[0,.40],[.62,.30]],
 hullMass:94,rigMass:21,equipmentMass:10,hullCGX:-.32,hullCGY:.16,rigCGY:3.7,equipmentCGX:-.10,crewMass:160,
 rollInertia:140,pitchInertia:265,yawInertia:300,
 // Main and self-tacking jib together 21.2 m2. The main has a wide head, so more
 // of its pressure sits high up than in the pin-headed sails of the other boats.
 boomPush:200,sailArea:21.2,mainArea:15.0,jibArea:6.2,mastX:.50,mastTop:8.75,boomY:1.02,boomLength:2.86,sailLuff:7.55,headWidth:.36,sailStrips:[[.44,.16],[.34,.49],[.22,.81]],
 // Her mainsail and jib are drawn as cloth, see sail-cloth.js. The physics sails her by the table.
 drawnCloth:true,oneRig:true,sailCPChord:1.10,sailCPHeight:4.05,mainCPX:-.55,mainCPHeight:4.05,jibCPX:1.30,jibCPHeight:2.95,selfTacking:true,
 jibTackX:2.38,jibTackY:.56,jibHeadX:.50,jibHeadY:7.05,jibLuff:6.75,
 sailCLMax:2.45,sailProfileCD:.046,sailInducedCD:.128,sailFloggingCD:.04,mastDragArea:.24,
 boomMin:4*D,boomMax:80*D,boomInertia:9,boomDamping:22,boomSwingRate:3.8,camber:.115,baseTwist:6*D,pressureTwist:50*D,pressureFlattening:.9,pressureTwistFrom:34,pressureTwistFull:125,
 sheetRate:.36,sheetCurve:.86,sheetReleaseRate:.95,sheetReleaseKeyRate:1.65,sheetRunFactor:5,
 extraSails:['gennaker'],gennakerArea:38,gennakerTackX:4.10,gennakerTackY:.74,gennakerCut:{girth:[1,1.04,1.0,.74,.05],angle:.46,belly:1.15,side:.52,lead:.30,rise:1.30},gennakerReach:2.35,extraHoistSeconds:2.6,
 // She sails her gennaker high and fast. The apparent wind draws forward as she
 // speeds up, so it sets closer to it than on the heavier boats.
 downwindSails:{gennaker:{open:56,close:44,full:62,shadow:118,shadowLoss:.66,maxWind:13,maxTrueWind:14,sheet:.50,trimAngle:92,maxHeel:36,spill:.34,spillFrom:5,spillTo:18,polar:POLAR,hint:'Til slør og læns i skarpe vinkler'}},
 daggerArea:.44,daggerDepth:1.52,daggerChord:.32,daggerX:.02,foilProfileCD:.0075,keelDownwash:.5,rudderX:-2.52,rudderArea:.165,rudderDepth:1.27,rudderChord:.215,
 helmInitialFraction:.32,helmGrowthSeconds:.26,rudderMax:38*D,rudderRate:2.3,rudderCenterRate:2.5,helmSpeedReference:3.6,helmMinimumFraction:.08,
 // Wave and form resistance in thousandths of the weight, by Froude number from
 // .125 in steps of .025. A light skiff has no hump to climb: the curve bends over
 // before hull speed and stays nearly level from there.
 residuary:[.1,.17,.28,.46,.78,1.25,1.95,2.9,4.1,5.5,6.9,8.2,9.4,10.4,11.3,12.1,12.9,13.7,14.6,15.6,16.8,18.2,19.8,21.6,23.4,25.1],
 trimDrag:620,hullLateralLinear:26,hullCrossflowCD:.82,attachedSwayFlow:.3,
 yawLinearDamping:52,yawQuadraticDamping:46,rollDamping:430,
 capsizeAngle:72*D,crewSlipAngle:58*D,pitchpole:50*D,
 crewPoseRate:1.9,crewPoseAcceleration:9,crewPoseResponse:.13,crewPoseReturnRate:2.6,crewPoseReturnAcceleration:14,crewPoseReturnResponse:.11,
 crewSideRate:1.9,crewSideAcceleration:7,crewSideResponse:.15,crewCrossRate:1.9,crewForeAftRange:.80,planingTrim:[3.4,7.5],
 stepParts:2,
 crewX:-.95,crewOffsets:[-.42,.42],crewFloatVolume:.150,poseNames:['Inde','En ude','Trapez'],
 // Hands out on the wire, for the drawing: along the trunk, off it, and forward.
 wireHands:[{aft:[.28,.17,-.14],fore:'thigh'},{aft:[.12,.16,.0],fore:[.0,.19,.13]}],
 cockpitMinX:-2.38,cockpitMaxX:.20,cockpitHalfWidth:.60,cockpitFloorY:.115,cockpitRadius:.10,
 hydroNx:20,hydroNz:12,hydroNy:5,mastFloatVolume:.030,rigDragLinear:12,rigDragQuadratic:7,rigRollDamping:330,rigPitchDamping:300,rigYawDamping:230,
 flotationVolume:1.6,color:'#d9dee0'
});

// The 29er. Her "wings" are the gunwale of the flared hull: the edge the crew
// stands on. The flare is in her lines, so it floats her with the rest of the hull.
const FLARE={from:-1.90,to:.25,inner:.66,outer:.885,low:.335,rise:.015,thick:0,strips:5,hull:true};
const config29=()=>({...config(),
 shortName:'29er',wings:FLARE,
 // Under the gennaker she is light for her sail. More of her weight goes on to the
 // plane than on the 49er, less of her skin is then wet, the wave drag stops
 // growing at Froude .70, above what she makes to windward, and the gennaker
 // lifts a quarter more. Set for some 13, 16, 17.5 and 20 knots at 140 degrees
 // in 6, 7, 8 and 10 m/s of wind. All estimates.
 planingDry:.95,planingLiftSlope:2.6,
 residuary:[...config().residuary.slice(0,24),21.6,21.6],
 downwindSails:{gennaker:{...config().downwindSails.gennaker,polar:{...POLAR,lift:POLAR.lift.map(x=>x*1.25)}}},length:4.45,referenceWaterline:4.20,beam:1.77,hullBeam:1.77,hullDepth:.44,deckY:.33,courseScale:1.2,
 lines:[[-2.18,.700,.320,-.026,6.4,.22],[-1.74,.765,.323,-.049,6.2,.25],[-1.20,.825,.328,-.073,6.0,.29],[-.67,.858,.334,-.092,5.6,.32],
  [-.13,.865,.340,-.106,4.6,.34],[.40,.800,.347,-.112,3.7,.34],[.89,.660,.356,-.108,3.0,.34],[1.34,.475,.367,-.097,2.4,.38],
  [1.74,.290,.378,-.076,1.9,.42],[1.98,.170,.385,-.047,1.55,.45],[2.16,.074,.391,.000,1.35,.48],[2.27,.026,.394,.135,1.25,.50]],
 gunwale:.018,deckCrown:.040,stemHead:{x:2.23,y:.42},
 planingStrips:[[-.44,.30],[0,.40],[.44,.30]],
 hullMass:72,rigMass:13,equipmentMass:5,hullCGX:-.28,hullCGY:.14,rigCGY:2.8,equipmentCGX:-.09,crewMass:135,
 rollInertia:45,pitchInertia:160,yawInertia:180,
 boomPush:170,sailArea:12.5,mainArea:8.8,jibArea:3.7,mastX:.45,mastTop:6.85,boomY:.92,boomLength:2.25,sailLuff:5.75,headWidth:.34,
 sailCPHeight:3.15,mainCPX:-.45,mainCPHeight:3.15,jibCPX:1.15,jibCPHeight:2.35,sailCPChord:.86,
 jibTackX:2.12,jibTackY:.50,jibHeadX:.45,jibHeadY:5.40,jibLuff:5.17,
 mastDragArea:.17,boomInertia:5,boomDamping:14,
 gennakerArea:16.83,gennakerTackX:3.35,gennakerTackY:.66,gennakerReach:1.75,
 daggerArea:.30,daggerDepth:1.20,daggerChord:.27,daggerX:.02,rudderX:-2.25,rudderArea:.115,rudderDepth:1.02,rudderChord:.175,
 trimDrag:440,hullLateralLinear:21,yawLinearDamping:36,yawQuadraticDamping:30,rollDamping:230,
 // She is lighter against her crew than the 49er: with its step inside the hull
 // she rocked from rail to rail when aground.
 shiftReach:.75,
 crewX:-.82,crewOffsets:[-.36,.36],crewForeAftRange:.70,poseNames:['Inde','På kanten','Trapez'],
 cockpitMinX:-2.12,cockpitMaxX:.18,cockpitHalfWidth:.50,cockpitFloorY:.105,
 rigDragLinear:8,rigDragQuadratic:5,rigRollDamping:170,rigPitchDamping:160,rigYawDamping:120,mastFloatVolume:.022,
 flotationVolume:1.1,color:'#3a3f45',
 // How she is drawn, see skiff-model.js.
 look:{name:'29er',number:'29',hull:'#3a3f45',dark:'#272d31',letters:'#f3f4f0',chain:[-.12,.80],tiller:.88}
});

// Extra cells of hull for the buoyancy sum: the two wings.
function floats(c,points,x0,dx){
 if(c.wings.hull)return 0;
 const w=c.wings,nx=8,nz=3,step=(w.to-w.from)/nx,across=(w.outer-w.inner)/nz;let volume=0;
 for(const side of [-1,1])for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
  const x=w.from+(i+.5)*step,z=w.inner+(j+.5)*across,y=w.low+w.rise*(j+.5)/nz-w.thick/2,v=step*across*w.thick*.8;
  points.push({x,y,z:side*z,dx:step,dy:w.thick,dz:across,volume:v,dryAir:false,strip:clamp(Math.floor((x-x0)/dx),0,c.hydroNx-1)});volume+=v;
 }
 return volume;
}

// The lift of the forebody, as a share of the water's pressure on its plan area.
// An estimate, set so that a boat off the wind rides up over the sea ahead.
const FOREFOOT_LIFT=.25;
// What the water does to a wing that is dragged through it, to the forebody that
// runs into a sea and to a foredeck that has gone under. A wing is a plank on
// edge; the deck is a scoop, and the water running over it holds the bow down.
// She stops short, and the crew's weight and the rig go on. The areas and
// coefficients are estimates.
function inWater(s,c,a,env){
 const total={forward:0,side:0,vertical:0,roll:0,pitch:0,yaw:0,buried:0,wing:0},w=c.wings,phys=P(),q=.5*c.waterDensity;
 const add=(p,forward,side,up)=>{const m=phys.forceMoment(s,p,forward,side,up);total.forward+=forward;total.side+=side;total.vertical+=up;total.roll+=m.roll;total.pitch+=m.pitch;total.yaw+=m.yaw;};
 for(const side of [-1,1])for(const x of [w.from+.35,(w.from+w.to)/2,w.to-.25]){
  const p={x,y:w.low+w.rise,z:side*w.outer},at=phys.waterContact(s,p,env);if(at.depth<=-.02)continue;
  const u=at.relativeX*a.fx+at.relativeY*a.fy,wet=smooth(-.02,.22,at.depth);
  // A blunt edge at a small angle: it drags, and it also planes a little.
  const f=-q*u*Math.abs(u)*.020*wet;add(p,f,0,Math.max(0,q*u*Math.abs(u)*.012*wet*Math.cos(s.heel)));total.wing=Math.max(total.wing,wet);
 }
 const B=boats(),bow=c.hullSections.at(-1)[0];
 for(const offset of c.hullOffsets||[0])for(const [x,length] of [[bow-.22,.4],[bow-.70,.55],[bow-1.30,.65]]){
  const width=2*B.halfBeamAt(c,x),ahead=at=>Math.max(0,at.relativeX*a.fx+at.relativeY*a.fy);
  // Water half way up her topsides forward: she is running into a sea, and the
  // flare and the forefoot throw it down. That lifts the bow before the deck is
  // reached. On a flat sea the point stays dry.
  const low={x,y:B.deckAt(c,x,0)-c.hullDepth/2,z:offset},chine=phys.waterContact(s,low,env);
  if(chine.depth>0){
   const up=q*ahead(chine)**2*width*length*FOREFOOT_LIFT*smooth(0,.30,chine.depth)*Math.max(0,Math.cos(s.heel));
   add(low,-.12*up,0,up);
  }
  const p={x,y:B.deckAt(c,x,0),z:offset},at=phys.waterContact(s,p,env);if(at.depth<=0)continue;
  const u=ahead(at),wet=smooth(0,.20,at.depth),dive=Math.max(0,Math.sin(-(s.pitch||0)));
  const pressure=q*u*u*width*wet;
  // Drag of the water piled on the deck, and its lift downwards, which grows as
  // the deck points down. It cannot push harder than the deck is long.
  add(p,-pressure*length*(.055+.60*dive),0,-pressure*length*Math.min(.45,.05+.9*dive)*Math.max(0,Math.cos(s.heel)));
  total.buried=Math.max(total.buried,wet);
 }
 return total.forward||total.vertical?total:null;
}

// ---- The two people -------------------------------------------------------
// Places for each, from inside the hull over the wing to the wire. The helm sits
// aft. The order 1 to 3 takes the crew out first and the helm after: on 2 the crew
// is on the wire and the helm sits on the wing. Pelvis r and y, lean, boot r and y.
// The boots stand against the edge of the wing, soles outwards of it.
const RAIL={r:1.485,y:WINGS.low+WINGS.rise+.045};
const HELM=[{r:.36,y:.56,lean:-.10,foot:.05,sole:.20,turn:.55,step:.17},{r:1.20,y:.625,lean:.16,foot:.70,sole:.23,turn:.35,step:.19},{r:RAIL.r+.89,y:.66,lean:69*D,foot:RAIL.r,sole:RAIL.y,turn:.10,step:.17}];
const CREW=[{r:-.30,y:.55,lean:-.14,foot:.06,sole:.20,turn:.80,step:.18},{r:1.16,y:.63,lean:.10,foot:.66,sole:.23,turn:.55,step:.16},{r:RAIL.r+.915,y:.56,lean:80*D,foot:RAIL.r,sole:RAIL.y,turn:.04,step:.14}];
// On the 29er the helm never leaves the boat: from the middle out on to the side,
// and then hiking with the feet under the strap. The crew goes by the gunwale
// out on the wire.
const EDGE={r:FLARE.outer+.02,y:FLARE.low+FLARE.rise+.04};
const HIKER=[{r:.22,y:.50,lean:-.08,foot:.04,sole:.19,turn:.55,step:.17},{r:.74,y:.52,lean:.18,foot:.24,sole:.17,turn:.30,step:.19},{r:.93,y:.50,lean:50*D,foot:.30,sole:.19,turn:.12,step:.18}];
const WIRE=[{r:-.20,y:.49,lean:-.12,foot:.05,sole:.19,turn:.80,step:.18},{r:.76,y:.53,lean:.12,foot:.34,sole:.18,turn:.50,step:.16},{r:EDGE.r+.915,y:EDGE.y+.08,lean:80*D,foot:EDGE.r,sole:EDGE.y,turn:.04,step:.14}];
// How far out each is at a stance of 1 to 3: 0 inside, 1 on the wing, 2 on the wire.
const placeOf=(crew,degree)=>crew?clamp((degree-1)*2,0,2):clamp(degree-1,0,1)+clamp((degree-2)*1,0,1);
const point=(x,y,z)=>({x,y,z});
// They go from place to place in one movement, without a stop on the wing.
const ease=u=>mix(u,u*u*(3-2*u),.6);
// From the wing inwards both are on the move over most of the way, and the order
// runs slower there: it is a good second from the wire to the middle of the hull.
const pace=(degree,inward)=>mix(PACE[0],PACE[1],smooth(1.9,2.3,degree))*(inward?1:.9);
const PACE=[1.3,2.6];
// Nobody goes across the boat while he still hangs over the edge of it.
const free=degree=>1-.9*smooth(1.1,1.9,degree);
// The knee comes up between hip and boot. Where a leg would hang straight below the
// way it bends, the knee has no side to go to, and it goes forward.
function bend(hip,boot,way){
 const x=boot.x-hip.x,y=boot.y-hip.y,z=boot.z-hip.z,under=-(x*way.x+y*way.y+z*way.z)/((Math.hypot(x,y,z)||1)*Math.hypot(way.x,way.y,way.z));
 return boats().jointBetween(hip,boot,.47,.47,point(way.x+1.5*smooth(.5,.95,under),way.y,way.z));
}
// The boots leave the cockpit floor for the rail by way of the wing.
function member(p,index,degree,side,motion){
 // A boat may bring places of her own, one set for the helm and one for the crew.
 const B=boats(),crew=index===1,own=p.wings.seats,hiker=!own&&p.wings.hull&&!crew,seats=own?own[index]:p.wings.hull?(crew?WIRE:HIKER):crew?CREW:HELM,sg=clamp(side,-1,1),off=1-Math.abs(sg);
 // They come in off the wing and duck under the boom before they cross.
 const inward=smooth(.10,.62,off),q=placeOf(crew,clamp(degree,1,3))*(1-inward),lo=q>=1?1:0,t=ease(clamp(q-lo,0,1)),A=seats[lo],Z=seats[lo+1];
 const crossing=smooth(.35,.95,off),inside=1-smooth(0,.8,q),trim=clamp(motion?.crewTrim??0,-1,1);
 const along=clamp(motion?.crewForeAft??0,-1,1)*p.crewForeAftRange*(crew?1:.9),x=p.crewX+p.crewOffsets[index]+along-(crew?0:.10*crossing);
 // Planing off the wind they stand well aft and more upright, as on the films.
 const stand=hiker?0:lo*t*smooth(.45,1,-(motion?.crewForeAft??0));
 const lane=mix(A.r,Z.r,t)-.06*stand,z=lane*sg+inside*(1-crossing)*trim*.50,y=mix(A.y,Z.y,t)+.27*stand,hop=Math.sin(Math.PI*t);
 const lean=mix(A.lean,Z.lean,t)*(1-.45*stand)*(1-crossing)*(sg<0?-1:1),fold=.30*inside+.72*crossing,hip=y+(lo&&!hiker?.10*hop:.02*hop)-.05*crossing;
 // Amidships they look straight ahead. Any other angle would turn their trunks over
 // from one side to the other in no time, and throw the hull the opposite way.
 const turn=mix(mix(A.turn,Z.turn,t),Math.PI/2,crossing),out=sg<0?-1:1,ahead=point(Math.sin(turn),0,-Math.cos(turn)*out),across=point(Math.cos(turn),0,Math.sin(turn)*out);
 const up=Math.cos(lean)*Math.cos(fold),aside=Math.sin(lean)*Math.cos(fold),bow=Math.sin(fold);
 const spine=(from,length)=>point(from.x+bow*ahead.x*length,from.y+up*length,from.z+(aside+bow*ahead.z)*length);
 const pelvis=point(x,hip,z),chest=spine(pelvis,.49),head=spine(chest,.225);
 const hips=[1,-1].map(k=>point(x+k*.17*across.x,hip,z+k*.17*across.z));
 const stepLength=mix(A.step,Z.step,t),footR=mix(A.foot,Z.foot,t),sole=mix(A.sole,Z.sole,t)+(lo&&!hiker?.10:0)*hop;
 // Halfway across the boots stand side by side: the one in front on this side is
 // the one behind on the other, and there they change over.
 const feet=[1,-1].map(k=>point(x+k*stepLength*(1-crossing),sole,footR*sg+inside*(1-crossing)*trim*.30+k*.14*across.z*crossing));
 const knees=hips.map((h,i)=>bend(h,feet[i],point(.25*ahead.x,.9,.5*ahead.z)));
 const shoulders=[-1,1].map(k=>point(chest.x+k*.18*across.x,chest.y-.035,chest.z+k*.18*across.z));
 // Out on the wire the arms are long: the helm to the tiller extension, the crew
 // to the sheet. Inside they rest in front of the chest.
 const wire=hiker?0:clamp(q-1,0,1),reach=mix(.25,.50,wire),lift=mix(-.20,.10,wire);
 const hands=[[mix(-.20,-.18,crossing),.02*(1-crossing)],[mix(.16,.18,crossing),0]].map(([wide,high])=>point(chest.x+wide*across.x+reach*ahead.x*(1-wire)-(wire?.12*wire*(wide<0?1:-1)*.5:0),chest.y+lift+high,chest.z+wide*across.z+reach*(wire?-out*wire:0)+reach*ahead.z*(1-wire)));
 const elbows=shoulders.map((q0,i)=>B.jointBetween(q0,hands[i],.32,.31,point(-.3*ahead.x,-1,-.3*ahead.z)));
 return {pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands,lean,side:sg,turn,twist:-turn*out,rest:0,degree:q+1,wire,index};
}
const SEGMENTS=[27,8,6,8,4,1,2,1.5,.5];
function weigh(b,mass){
 const mid=(a,c)=>point((a.x+c.x)/2,(a.y+c.y)/2,(a.z+c.z)/2),[trunk,pelvis,head,thigh,shin,foot,arm,fore,hand]=SEGMENTS;
 const segments=[{mass:trunk,p:mid(b.pelvis,b.chest)},{mass:pelvis,p:b.pelvis},{mass:head,p:b.head}];
 for(let i=0;i<2;i++)segments.push({mass:thigh,p:mid(b.hips[i],b.knees[i])},{mass:shin,p:mid(b.knees[i],b.feet[i])},{mass:foot,p:b.feet[i]},{mass:arm,p:mid(b.shoulders[i],b.elbows[i])},{mass:fore,p:mid(b.elbows[i],b.hands[i])},{mass:hand,p:b.hands[i]});
 const total=segments.reduce((n,v)=>n+v.mass,0),cg=point(0,0,0);
 for(const v of segments){const k=v.mass/total;cg.x+=v.p.x*k;cg.y+=v.p.y*k;cg.z+=v.p.z*k;v.mass*=mass/total;v.p={...v.p};}
 return {...b,segments,cg};
}
// Overboard each of them follows the Laser sailor's way back, fitted to this
// boat: round the stern outside the wings, and both up on the daggerboard.
const overboard=new WeakMap();
function swimmer(p,index){
 let own=overboard.get(p);
 if(!own)overboard.set(p,own=[0,1].map(i=>({...p,crewX:p.crewX+(i?.45:-.45),daggerX:p.daggerX+(i?.20:-.16),boardOut:i?-.16:.16,boardLegs:.90,
  swimRoute:i?[[-.55,1.75],[-2.15,1.80],[-3.25,.55],[-2.55,-1.30],[-.45,-1.35]]:[[-1.55,1.75],[-2.65,1.45],[-3.30,.10],[-2.65,-1.35],[-.85,-1.40]]})));
 return own[index];
}
function pose(p,degree,side,swim=0,offset=0,single=false,motion=null){
 const B=boats(),share=p.crewMass/2,own=motion?clamp(swim,0,1):0;
 const one=i=>{const b=member(p,i,degree,side,motion);if(own)B.goOverboard(b,swimmer(p,i),motion,own);return weigh(b,share);};
 if(single)return one(Math.max(0,p.crewOffsets.indexOf(offset)));
 const members=[0,1].map(one),[a,b]=members,cg=point((a.cg.x+b.cg.x)/2,(a.cg.y+b.cg.y)/2,(a.cg.z+b.cg.z)/2);
 return {...a,members,segments:[...a.segments,...b.segments],cg,degree:clamp(degree,1,3),side:clamp(side,-1,1)};
}

// ---- Help with the balance ------------------------------------------------
// She cannot stand up by herself. With the help on, the two shift inside the hull
// and come in from the wing as soon as the wind eases. They never go further out
// than the sailor has ordered, nor to the other side. Without it nobody moves
// before the order comes.
// On Let the two find their own place. On Svær they go where they are sent,
// unless the help is switched on.
const helped=(s,c)=>!!c.wings&&!s.capsized&&!s.recovering&&(s.crewDifficulty==='easy'||s.gear?.ask?.balance===true);
// They start in this many seconds before the wind is dead astern.
const GYBE=1.4;
// On Svær they give a little inside the stance they were sent to, as one does on
// the wire by bending at the hips, never a whole stance and never further out.
const GIVE=.7;
const reach=new WeakMap();
function leverAt(c,degree){
 let z=reach.get(c);
 if(!z)reach.set(c,z=Array.from({length:41},(_,i)=>pose(c,1+i/20,1).cg.z));
 const at=clamp((degree-1)*20,0,40),i=Math.min(39,Math.floor(at));return mix(z[i],z[i+1],at-i);
}
function degreeFor(c,lever){
 if(lever<=leverAt(c,1))return 1;let lo=1,hi=3;
 for(let i=0;i<12;i++){const m=(lo+hi)/2;if(leverAt(c,m)<lever)lo=m;else hi=m;}
 return (lo+hi)/2;
}
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
// The step to one side or the other inside the hull. Two people of 80 kg cannot
// turn round in no time, and in a hull of 94 kg she would jump each time they did.
const SHIFT={speed:3.2,push:16,lag:.10};
function shift(s,to,speed,dt){
 const x=s.crewTrim??0,v=s.crewTrimVelocity??0;if(!(dt>0)){s.crewTrim=x;s.crewTrimVelocity=v;return;}
 const push=clamp((to-x)/SHIFT.lag**2-2*v/SHIFT.lag,-SHIFT.push,SHIFT.push);
 s.crewTrimVelocity=clamp(v+push*dt,-speed,speed);s.crewTrim=x+s.crewTrimVelocity*dt;
}
// The weight's lever to `side` that would stand her up again, in metres. They
// feel the lasting pull of the sails, not each swing of the rig: a sail that is
// rolled to windward pulls harder, and leaning out against that feeds the roll.
function wanted(s,c,sail,side,dt){
 // Once she rolls in over them, the pull they lean against is not to be trusted.
 const pull=(sail?.rollMoment||0)/(c.crewMass*c.gravity),felt=Number.isFinite(s.crewFeel)?s.crewFeel:pull;
 // They see her coming in over them before she is there.
 const falls=smooth(6*D,14*D,-Math.sign(pull)*(wrap(s.heel)+.35*(s.heelRate||0)));
 // A pull that eases is felt sooner than one that grows: as she bears away the
 // wind goes out of the sails, and they come in before she rolls in over them.
 const eases=Math.abs(pull)<Math.abs(felt)||pull*felt<0;
 s.crewFeel=dt>0?felt+(pull*(1-falls)-felt)*-Math.expm1(-dt/mix(eases?.3:.9,.2,falls)):pull;
 // Inside the hull they answer gently. Two who weigh more than the boat would
 // otherwise set her rocking with every step.
 const inside=1-smooth(1.05,1.5,s.crewPoseBlend??1);
 // A cat is sailed with her windward hull just clear of the water: they let
 // her lie at that angle once the sails pull hard enough (`wings.rides`).
 const rides=c.wings.rides?Math.sign(s.crewFeel)*c.wings.rides*smooth(.08,.30,Math.abs(s.crewFeel)):0;
 return -side*(1.2*s.crewFeel+mix(2,1.4,inside)*(wrap(s.heel)-rides)+mix(1,.6,inside)*(s.heelRate||0));
}
function balance(s,c,sail,ordered,automatic,dt){
 // On Let they are free to use the whole way out.
 if(automatic&&helped(s,c))ordered=3;
 // Whoever is to go across comes in first, and crosses low under the boom.
 if(Math.abs((s.crewSideBlend??s.crewSide??-1)-(s.crewSide??-1))>.5)ordered=Math.min(ordered,1);
 if(!helped(s,c)){
  // They stay where they are sent. Only the small step inside the hull is their
  // own, as anybody's feet would make it: without it she lies over on her side
  // as soon as she stops.
  s.crewSpill=0;
  if(s.capsized||s.recovering){shift(s,0,1.6,dt);return ordered;}
  const side=(s.crewSideBlend??-1)<0?-1:1,lever=wanted(s,c,sail,side,dt),degree=clamp(degreeFor(c,lever),ordered-GIVE,ordered),rest=lever-leverAt(c,degree);
  shift(s,clamp(rest/(c.shiftReach??.42),-1,1)*side*(1-smooth(1,1.8,degree)),SHIFT.speed,dt);
  return degree;
 }
 // The pull goes out of the sails as she bears away into a gybe. They come in off
 // the wire before the boom does, or their weight would roll her in over them.
 const angle=sail?.wind?.twa??s.wind?.twa??0,left=(Math.PI-Math.abs(angle))/Math.max(1e-3,s.omega*Math.sign(angle));
 if(Math.abs(angle)>105*D&&left>0&&left<GYBE)ordered=Math.min(ordered,1);
 const side=(s.crewSideBlend??-1)<0?-1:1,lever=wanted(s,c,sail,side,dt),degree=Math.min(ordered,degreeFor(c,lever)),rest=lever-leverAt(c,degree);
 // The last bit is made inside: a step to one side or the other, .5 m at most.
 shift(s,clamp(rest/(c.shiftReach??.42),-1,1)*side*(1-smooth(1,1.8,degree)),SHIFT.speed,dt);
 // On Let the crew also plays the mainsheet, as on the real boat: with both out and
 // still too little weight, the head of the main opens and the pressure goes.
 const over=automatic?clamp((lever-leverAt(c,3))/.9,0,1.6):0;
 s.crewSpill=(s.crewSpill??0)+(over-(s.crewSpill??0))*-Math.expm1(-dt/(over>(s.crewSpill??0)?.25:1.4));
 return degree;
}
root.SailingSkiff={config,config29,WINGS,RAIL,floats,inWater,pose,balance,helped,leverAt,degreeFor,pace,free};
});
