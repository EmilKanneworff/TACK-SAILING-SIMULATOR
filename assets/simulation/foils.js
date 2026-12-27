/* FRI VIND / AC75- and AC72-inspired, force-driven foil model.
 * SI, seconds, radians. World x=east,y=north,z=UP; body x=forward,y=UP,z=starboard.
 * This is an openly calibrated game model, not AC75 design/performance data.
 * Main+jib projected areas count once. Moving 1265kg foil assemblies are
 * counted once in mass/CG/inertia. Automatic controls command only actuators;
 * every displacement, acceleration, roll and pitch follows integrated forces.
 * Ventilation models entrained surface air. Cavitation adds section drag once
 * the suction peak passes the vapour pressure, which caps the top speed.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const B=root.SailingBoats;
const P=root.SailPhysics;
const PI=Math.PI,D=PI/180,clamp=P.clamp,wrap=P.wrap;
const C=()=>B.get('ac75'),cfg=s=>B.get(s),envFor=P.environment;
// The settings together with the sea this boat is in. A step prepares them once
// for all its loads. Anything else that asks still gets its own.
let ready=null;
function seaFor(s,inputEnv){
 const rate=s.seaStateRate||0;
 if(inputEnv&&inputEnv===ready&&ready.waveCurrent===s.seaState&&ready.waveCurrentRate===rate&&ready.waveProfile===s.waveProfile)return ready;
 return {...envFor(inputEnv),waveCurrent:s.seaState,waveCurrentRate:rate,waveProfile:s.waveProfile};
}
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const move=(a,b,d)=>a+clamp(b-a,-d,d),mix=(a,b,t)=>a+(b-a)*t;
const V=(x=0,y=0,z=0)=>({x,y,z}),add=(a,b)=>V(a.x+b.x,a.y+b.y,a.z+b.z),sub=(a,b)=>V(a.x-b.x,a.y-b.y,a.z-b.z),mul=(a,k)=>V(a.x*k,a.y*k,a.z*k),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,cross=(a,b)=>V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x),len=a=>Math.hypot(a.x,a.y,a.z),unit=a=>mul(a,1/(len(a)||1));
const isCat=c=>c.hullType==='catamaran';
function foilKeys(s){return isCat(cfg(s))?['port','starboard','rudderPort','rudderStarboard']:['port','starboard','rudder'];}
function bodyVector(s,p){const q=P.bodyOffset(s,p),a=P.axes(s.theta);return V(q.f*a.fx+q.r*a.rx,q.f*a.fy+q.r*a.ry,q.up);}
function bodyPoint(s,p){return P.bodyPoint(s,p);}
function angularVelocity(s){const a=P.axes(s.theta),{cp,sp}=P.attitudeOf(s);return V(s.heelRate*cp*a.fx+s.pitchRate*a.rx,s.heelRate*cp*a.fy+s.pitchRate*a.ry,s.omega+s.heelRate*sp);}
// State translation is stored at hull reference O. This is exactly the
// CG-point formula: V(CG)=V(O)+omega x r(CG), then V(p)=V(CG)+
// omega x (r(p)-r(CG)). Keeping O avoids inventing motion when a heavy arm
// moves the CG. The moving-joint contribution is added separately.
function pointVelocity(s,p,jointVelocity){const vel=add(V(s.vx,s.vy,s.heaveVelocity),cross(angularVelocity(s),bodyVector(s,p)));return jointVelocity?add(vel,bodyVector(s,jointVelocity)):vel;}
function rotateX(p,a){return V(p.x,Math.cos(a)*p.y-Math.sin(a)*p.z,Math.sin(a)*p.y+Math.cos(a)*p.z);}
function foilPose(s,side){
 const c=cfg(s),rudder=side===0||String(side).startsWith('rudder');
 if(rudder){
  const key=side===0?'rudder':side,f=s.foils?.[key]||{},z=isCat(c)?(side==='rudderPort'?-1:1)*c.foilHingeZ:0;
  const centre=V(c.rudderX,c.rudderY,z),angle=s.rudder||0,cos=Math.cos(angle),sin=Math.sin(angle);
  return {key,side:0,rudder:true,hinge:V(c.rudderX,c.deckY,z),elbow:V(c.rudderX,c.rudderY+.22,z),
   wingCentre:centre,wingNormal:V(0,1,0),spanDirection:V(sin,0,cos),chordDirection:V(cos,0,-sin),
   span:c.rudderSpan,chord:c.rudderWingArea/c.rudderSpan,area:c.rudderWingArea,arm:0,flap:f.flap||0,
   armCG:centre,jointVelocity:V(),jointAcceleration:V()};
 }
 if(isCat(c)){const sg=side==='port'?-1:side==='starboard'?1:Math.sign(side)||1,key=sg<0?'port':'starboard',f=s.foils?.[key]||{},arm=f.arm||0,hinge=V(c.foilHingeX,c.foilHingeY,sg*c.foilHingeZ),offset=V(0,-c.foilDrop+arm*c.foilRetraction,0),centre=add(hinge,offset),normal=V(0,Math.cos(c.foilCant),-sg*Math.sin(c.foilCant));return{key,side:sg,rudder:false,retracting:true,hinge,elbow:V(centre.x,centre.y+.35,centre.z),wingCentre:centre,wingNormal:normal,spanDirection:unit(cross(V(1,0,0),normal)),chordDirection:V(1,0,0),span:c.foilSpan,chord:c.foilArea/c.foilSpan,area:c.foilArea,arm,flap:f.flap||0,armCG:add(hinge,mul(offset,.63)),jointVelocity:V(0,(f.armRate||0)*c.foilRetraction,0),jointAcceleration:V(0,(f.armAcceleration||0)*c.foilRetraction,0)};}
 const sg=side==='port'?-1:side==='starboard'?1:Math.sign(side)||1,f=s.foils?.[sg<0?'port':'starboard']||{},arm=f.arm||0,hinge=V(c.foilHingeX,c.foilHingeY,sg*c.foilHingeZ),offset=rotateX(V(0,-c.foilDrop,sg*c.foilOutreach),-sg*arm),centre=add(hinge,offset),normal=rotateX(V(0,Math.cos(c.foilCant),-sg*Math.sin(c.foilCant)),-sg*arm);
 const rate=f.armRate||0,accel=f.armAcceleration||0,jv=V(0,sg*offset.z*rate,-sg*offset.y*rate),ja=V(0,sg*offset.z*accel-offset.y*rate*rate,-sg*offset.y*accel-offset.z*rate*rate);
 return{side:sg,hinge,elbow:add(hinge,rotateX(V(0,-2.45,sg*1.70),-sg*arm)),wingCentre:centre,wingNormal:normal,spanDirection:unit(cross(V(1,0,0),normal)),chordDirection:V(1,0,0),span:c.foilSpan,chord:c.foilArea/c.foilSpan,area:c.foilArea,arm,flap:f.flap||0,armCG:add(hinge,mul(offset,.63)),jointVelocity:jv,jointAcceleration:ja};
}
function foilWingDrop(span,fraction){return -.045*span*Math.abs(fraction)**3;}
function groundingPoints(s,key){
 const pose=foilPose(s,key),{hinge,wingCentre,spanDirection,wingNormal,span}=pose;
 const points=[wingCentre,pose.elbow,...[-1,1].map(side=>add(add(wingCentre,mul(spanDirection,side*span*.5)),mul(wingNormal,foilWingDrop(span,side))))];
 const rate=s.foils[key]?.armRate||0;
 return points.map(point=>{
  let velocity;
  if(rate){
   if(pose.retracting)velocity=pose.jointVelocity;
   else {const offset=sub(point,hinge);velocity=V(0,pose.side*offset.z*rate,-pose.side*offset.y*rate);}
  }
  return {...point,kind:point===pose.elbow?(pose.rudder?key+' blade':key+' strut'):key+' foil',jointVelocity:velocity};
 });
}
function movingMassPoints(s){
 const c=cfg(s),scale=s.massScale||1,points=B.foilerCrewPositions(s).map(p=>({...p,mass:p.mass*scale,kind:'crew'}));
 for(const side of [-1,1]){
  const p=foilPose(s,side);
  points.push({...p.armCG,mass:c.armMass*scale,kind:'arm',side,jointVelocity:mul(p.jointVelocity,.63),jointAcceleration:mul(p.jointAcceleration,.63)});
 }
 return points;
}
function massProperties(s){
 const c=cfg(s),scale=s.massScale||1,moving=movingMassPoints(s);
 const points=c.massPoints.map(p=>({...p,mass:p.mass*scale,kind:'fixed'})).concat(moving);
 const inertia={roll:c.rollInertia*scale,pitch:c.pitchInertia*scale,yaw:c.yawInertia*scale,xy:0,xz:0,yz:0};
 let mass=0,cg=V();
 for(const p of points){mass+=p.mass;cg=add(cg,mul(p,p.mass));B.addPointInertia(inertia,p,p.mass);}
 cg=mul(cg,1/mass);
 return{mass,cg,points,moving,inertia,inertiaRoll:inertia.roll,inertiaPitch:inertia.pitch,inertiaYaw:inertia.yaw,armMass:2*c.armMass*scale,crewMass:c.crewMass*scale};
}
function foilCoefficients(alpha,flap=0,c=C()){
 const a=alpha+flap,fold=.5*Math.atan2(Math.sin(2*a),Math.cos(2*a)),stall=smooth(c.foilStallStart,c.foilStallEnd,Math.abs(fold));
 const attached=c.foilCLMax*Math.tanh(c.foilLiftSlope*fold/c.foilCLMax),cl=mix(attached,.82*Math.sin(2*a),stall),cd=c.foilProfileCD+c.foilInducedCD*cl*cl+c.foilPlateCD*Math.sin(a)**2*stall;
 return{cl,cd,alpha:fold,stall};
}
// The flow over a section follows from the motion and the water alone. What
// air it has drawn down comes afterwards, so one flow serves both load passes.
function sectionFlow(o){
 const c=o.config||C(),velocity=o.velocity||V(),normal=unit(o.normal||V(0,1,0)),chord=unit(o.chord||V(1,0,0));
 const wet=clamp(o.wet??1,0,1);
 const axial=dot(velocity,chord),across=dot(velocity,normal),speed=Math.hypot(axial,across);
 const u=speed>1e-8?axial/speed:0,v=speed>1e-8?across/speed:0;
 const stream=add(mul(chord,u),mul(normal,v)),liftDirection=add(mul(chord,-v),mul(normal,u));
 // The section polar models only the chord/normal plane. A pure spanwise
 // stream is outside this model; it supplies neither profile lift nor drag.
 const fade=clamp(Math.abs(u)/.03,0,1),efficiency=fade*(1.5-.5*fade*fade);
 const flowAngle=Math.atan2(across,axial),incidence=o.incidence||0;
 const q=.5*(o.rho||c.waterDensity)*speed*speed*Math.max(0,o.area||0)*wet;
 return {c,speed,stream,liftDirection,flowAngle,incidence,q,wet,efficiency};
}
function aerated({c,speed,stream,liftDirection,flowAngle,incidence,q,wet,efficiency},air){
 const ventilation=clamp(air||0,0,1);
 return {c,speed,stream,liftDirection,flowAngle,incidence,q,wet,ventilation,
  liftScale:(1-c.foilVentLoss*ventilation)*efficiency,extraDrag:(c.foilVentDrag??.035)*ventilation};
}
function foilSection(o){return aerated(sectionFlow(o),o.ventilation);}
// Cavitation number against an estimate of the section's suction peak: a
// thickness share plus one that grows with lift. Foils near one metre deep.
const FREE_PRESSURE=101325+1025*9.81-1700;
function cavitationDrag(speed,cl){
 if(speed<14)return 0;
 const number=FREE_PRESSURE/(.5*1025*speed*speed),peak=.24+.72*Math.abs(cl);
 return .075*smooth(0,.38,peak-number);
}
const polarOf=(sec,flap)=>foilCoefficients(sec.incidence-sec.flowAngle,flap,sec.c);
function foilElement(o){const sec=foilSection(o);return elementLoad(sec,polarOf(sec,o.flap||0),o.coefficients);}
function elementLoad(sec,polar,given){
 const {q,wet,speed,stream,liftDirection,flowAngle,ventilation,liftScale,extraDrag}=sec;
 const cl=given?.cl??polar.cl,cd=given?.cd??polar.cd+cavitationDrag(speed,cl);
 const lift=q*cl*liftScale,drag=q*(cd+extraDrag);
 const liftForce=mul(liftDirection,lift),dragForce=mul(stream,-drag),force=add(liftForce,dragForce);
 return {force,liftForce,dragForce,liftDirection,lift,drag,alpha:polar.alpha,cl,cd,stall:polar.stall,
  speed,power:-drag*speed,wet,ventilation,flowAngle,q,section:sec};
}
// The vertical force of foilElement alone. The flap search asks for it hundreds
// of times in every step, so it makes no objects.
function sectionVertical(sec,flap){
 const c=sec.c,a=sec.incidence-sec.flowAngle+flap,double=Math.sin(2*a),fold=.5*Math.atan2(double,Math.cos(2*a)),stall=smooth(c.foilStallStart,c.foilStallEnd,Math.abs(fold));
 const cl=mix(c.foilCLMax*Math.tanh(c.foilLiftSlope*fold/c.foilCLMax),.82*double,stall),cd=c.foilProfileCD+c.foilInducedCD*cl*cl+(stall?c.foilPlateCD*Math.sin(a)**2*stall:0);
 return sec.q*(cl*sec.liftScale*sec.liftDirection.z-(cd+cavitationDrag(sec.speed,cl)+sec.extraDrag)*sec.stream.z);
}

// The force over the whole travel of a flap: even samples, the present angle and
// any extrema between them. The pilot asks one section first what it can carry
// at most, then for its share, and both answers lie on the same curve.
const flapCurves=new WeakMap();
function flapCurve(vertical,minimum,maximum,current){
 const samples=[];
 for(let i=0;i<9;i++){const angle=mix(minimum,maximum,i/8);samples.push({angle,force:vertical(angle)});}
 const points=[...samples,{angle:current,force:vertical(current)}];
 for(let i=1;i<samples.length-1;i++){
  const left=samples[i-1],mid=samples[i],right=samples[i+1];
  const rise=mid.force-left.force,fall=right.force-mid.force;
  if(rise*fall>=0)continue;
  let lo=left.angle,hi=right.angle;
  const sign=Math.sign(rise);
  for(let k=0;k<12;k++){
   const a=mix(lo,hi,1/3),b=mix(lo,hi,2/3);
   if(sign*vertical(a)<sign*vertical(b))lo=a;
   else hi=b;
  }
  const angle=(lo+hi)*.5;
  points.push({angle,force:vertical(angle)});
 }
 points.sort((a,b)=>a.angle-b.angle);
 return points;
}
// Invert the same bounded, possibly non-monotone vertical force as foilElement.
// Sample the travel and refine any extrema. Bracket each root and choose the
// one nearest the actuator. When saturated, choose the closest possible force.
function solveFlap(vertical,requested,minimum,maximum,current,section){
 current=clamp(current,minimum,maximum);
 if(maximum-minimum<1e-10){
  const force=vertical(current);
  return {flap:current,force,minimumForce:force,maximumForce:force,saturated:Math.abs(force-requested)>.1};
 }
 const known=section&&flapCurves.get(section);
 const points=known&&known.minimum===minimum&&known.maximum===maximum&&known.current===current?known.points:flapCurve(vertical,minimum,maximum,current);
 if(section&&points!==known?.points)flapCurves.set(section,{minimum,maximum,current,points});
 let best=points[0],minimumForce=best.force,maximumForce=best.force;
 const compare=(angle,force)=>{
  if(!Number.isFinite(requested)){
   if(Math.sign(requested)*(force-best.force)>0)best={angle,force};
   return;
  }
  const error=Math.abs(force-requested),bestError=Math.abs(best.force-requested);
  if(error<bestError-.05||error<=bestError+.05&&Math.abs(angle-current)<Math.abs(best.angle-current))best={angle,force};
 };
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[i+1];
  minimumForce=Math.min(minimumForce,a.force);
  maximumForce=Math.max(maximumForce,a.force);
  compare(a.angle,a.force);
  if(!b||(a.force-requested)*(b.force-requested)>=0)continue;
  let lo=a,hi=b;
  for(let k=0;k<12;k++){
   const angle=mix(lo.angle,hi.angle,clamp((requested-lo.force)/(hi.force-lo.force),.1,.9)),force=vertical(angle);
   if(Math.abs(force-requested)<.005){lo=hi={angle,force};break;}
   if((force-requested)*(lo.force-requested)>0)lo={angle,force};
   else hi={angle,force};
  }
  compare(lo.angle,lo.force);compare(hi.angle,hi.force);
 }
 return {flap:best.angle,force:best.force,minimumForce,maximumForce,
  saturated:requested<minimumForce-.1||requested>maximumForce+.1};
}
function foilFlapTarget(o,requested,minimum,maximum,current=0){
 const section=o.section||foilSection(o),{q,c,flowAngle,incidence,stream,liftDirection,liftScale,extraDrag}=section;
 if(!q)return {flap:clamp(current,minimum,maximum),force:0,minimumForce:0,maximumForce:0,saturated:Math.abs(requested)>.1};
 const base=incidence-flowAngle,folded=.5*Math.atan2(Math.sin(2*base),Math.cos(2*base));
 const lo=folded+minimum,hi=folded+maximum;
 // The entire attached branch is an exact quadratic in CL, with CL a
 // monotone tanh of flap. Use its inverse on routine loads; keep the full
 // polar search for stalled or non-monotone travel.
 if(lo>=-c.foilStallStart&&hi<=c.foilStallStart){
  const clAt=alpha=>c.foilCLMax*Math.tanh(c.foilLiftSlope*alpha/c.foilCLMax);
  const clLow=clAt(lo),clHigh=clAt(hi),b=-q*stream.z*c.foilInducedCD,a=q*liftDirection.z*liftScale;
  const lowSlope=a+2*b*clLow,highSlope=a+2*b*clHigh;
  if(lowSlope*highSlope>0){
   const intercept=-q*stream.z*(c.foilProfileCD+extraDrag);
   const lowForce=intercept+a*clLow+b*clLow*clLow,highForce=intercept+a*clHigh+b*clHigh*clHigh;
   const minimumForce=Math.min(lowForce,highForce),maximumForce=Math.max(lowForce,highForce);
   const force=clamp(requested,minimumForce,maximumForce),offset=force-lowForce;
   const delta=2*offset/(lowSlope+Math.sign(lowSlope)*Math.sqrt(Math.max(0,lowSlope*lowSlope+4*b*offset)));
   const cl=clamp(clLow+delta,clLow,clHigh);
   const flap=clamp(c.foilCLMax/c.foilLiftSlope*Math.atanh(cl/c.foilCLMax)-folded,minimum,maximum);
   return {flap,force,minimumForce,maximumForce,saturated:Math.abs(force-requested)>.1};
  }
 }
 return solveFlap(flap=>sectionVertical(section,flap),requested,minimum,maximum,current,section);
}
function accumulator(){return{force:V(),roll:0,pitch:0,yaw:0,items:[]};}
function addForce(a,s,p,force,label){
 a.force=add(a.force,force);const q=P.bodyOffset(s,p),ax=P.axes(s.theta),ff=force.x*ax.fx+force.y*ax.fy,rr=force.x*ax.rx+force.y*ax.ry,up=force.z,{ch,sh,cp,sp}=P.attitudeOf(s),uy=ch*p.y-sh*p.z;
 const roll=ff*sp*q.r+rr*uy-up*cp*q.r,pitch=-ff*q.up+up*q.f,yaw=ff*q.r-rr*q.f;a.roll+=roll;a.pitch+=pitch;a.yaw+=yaw;
 if(label)a.items.push({label,point:{...p},force:{...force},roll,pitch,yaw});return{roll,pitch,yaw};
}
function combine(a,b){a.force=add(a.force,b.force);a.roll+=b.roll;a.pitch+=b.pitch;a.yaw+=b.yaw;return a;}
function sailPolar(alpha,c,camber=c.camber){const shape=clamp(camber/c.camber,.7,1.2),folded=.5*Math.atan2(Math.sin(2*alpha),Math.cos(2*alpha)),aa=Math.abs(folded),stall=smooth(c.stallStart,c.stallEnd,aa),cl=mix(c.sailCLMax*Math.tanh(c.sailLiftSlope*folded/c.sailCLMax),.92*Math.sin(2*alpha),stall)*shape,cd=c.sailProfileCD+c.sailInducedCD*cl*cl+c.sailPlateCD*Math.sin(alpha)**2*stall;return{cl,cd,folded,luff:1-smooth(1*D,4*D,aa),stall};}
function updateReef(s,c,requested,dt){
 if(!c.heavyAir||c.rigidWing&&!s.rig&&requested===undefined)return;
 if(!s.rig)P.updateRig(s,c,0);
 if([0,1,2].includes(requested))s.rig.reefTarget=requested*.5;
 s.rig.reef=move(s.rig.reef??0,s.rig.reefTarget??0,.28*dt);
}
// With more pressure than the lee foil can carry, the crew eases the leech and
// lets the head of the main twist open. The top gives up its lift first, so
// the heeling moment falls much faster than the drive.
const HEAD_SHARE=.42,HEAD_ARM=1.47,FOOT_ARM=.66;
// Too slow to fly, the monohull is laid on her side by a sheet that is right in
// the air. On the easy setting the crew keeps the main open until she is away.
function pressedDown(s,c){
 if(c.rigidWing||s.capsized||s.recovering)return 0;
 return smooth(7,16,s.heel*(s.foiling?.leewardSide||1)/D)*(1-smooth(7,11,s.speed||0));
}
function headTrim(s,c,easy){
 const eased=c.headTwist?clamp(s.rig?.headEase??0,0,1):0,top=HEAD_SHARE*(1-1.12*eased),lift=1-HEAD_SHARE+top;
 // With the head fully eased and the windward foils still dragged upwards, the
 // crew on the easy setting lets the whole wing out until she nearly balances
 // on the lee foil alone. That is faster than dragging the other one along.
 const held=easy?Math.max(0,s.foiling?.windwardPull??0)/((s.hydro?.weight??0)||Infinity):0;
 const out=1-.75*eased*Math.max(smooth(.02,.20,held),easy?pressedDown(s,c):0);
 return {eased,lift:lift*out,height:((1-HEAD_SHARE)*FOOT_ARM+top*HEAD_ARM)/lift};
}
function updateHeadTwist(s,c,easy,dt){
 if(!c.headTwist||!s.rig)return;
 const f=s.foiling,weight=(s.hydro?.weight??0)||1,lean=s.heel*(f.leewardSide||1);
 // How much of the boat's weight the windward foil would have to pull down.
 const held=Math.max(0,f.windwardPull??0)/weight;
 const lee=clamp(lean/D,0,30)+1.3*clamp(s.heelRate*(f.leewardSide||1)/D,-12,12);
 // The wing trimmers work the twist on both settings. On the harder one
 // they keep some of the head drawing: the rest is the player's sheet. The
 // AC75 goes further, or she never comes to fly on her lee foil alone.
 const flying=smooth(5,9,s.speed)*(s.capsized||s.recovering?0:1);
 const wanted=Math.max(flying*clamp(4.2*(held-c.headTwist.hold)+.075*(lee-3.5),0,easy?1:c.headTwist.hardMost??.7),easy?pressedDown(s,c):0);
 const old=s.rig.headEase??0;
 s.rig.headEase=move(old,wanted,(wanted>old?c.headTwist.open:c.headTwist.close)*dt);
}
function wingRelease(sheet){return 1-smooth(0,.32,sheet);}
function aero(s,inputEnv,overrideWind,knownWind){
 const c=cfg(s),env=seaFor(s,inputEnv),wind=knownWind??P.windForState(s,env,overrideWind),a=P.axes(s.theta),aws=wind.aws;
 const side=s.rig?.side??(Math.abs(s.boom)>.005?Math.sign(s.boom):-1),twist=c.rigidWing?(s.wing?.twist||0):(s.rig?.twist??c.baseTwist*(1.2-.6*s.sheet)),acc=accumulator();
 const jibSheet=s.rig?.jibSheet??s.sheet;
 // In a gale her main is right out while the jib keeps its trim, so the jib
 // only goes when the crew lets the sheets go.
 const coupled=P.coupledJib(s.boom,s.gear?.jibLoose??0,Math.abs(wind.awa??0));
 const jibAngle=c.rigidWing?(s.wing?.jibAngle??s.boom*.78)
  :s.rig?.jibSheet==null?coupled:manualJibAngle(s,c,wind.awa,jibSheet);
 const scaleMain=B.foilerSailScale(c,'main',s.rig?.reef),scaleJib=B.foilerSailScale(c,'jib',s.rig?.reef);
 const spreadMain=B.sailSpread(c,'main',s),spreadJib=B.sailSpread(c,'jib',s);
 const areaMain=c.mainArea*scaleMain**2*spreadMain,areaJib=c.jibArea*scaleJib**2*spreadJib,activeArea=areaMain+areaJib;
 const result={wind,fx:0,fy:0,drive:0,sideForce:0,rollMoment:0,pitchMoment:0,yawMoment:0,alpha:0,cl:0,cd:0,lift:0,drag:0,luff:0,stall:0,exposure:0,qArea:0,twist:twist+(c.headTwist?.angle??0)*clamp(s.rig?.headEase??0,0,1),camber:c.camber,side};
 const crest=P.crestAt(P.waterForInstant(s.time,env),s,env);
 const flutter=P.sailFlutter(s.rig,.58),head=headTrim(s,c,env.difficulty==='easy');
 const along=bodyVector(s,V(1,0,0)),across=bodyVector(s,V(0,0,1));
 const aft=c.rigidWing?0:P.aftSailLoading(wind.avx*a.fx+wind.avy*a.fy,aws),chordArm=P.loadedChordArm(c,aft);
 for(const [name,area,scale,beta,px,py]of [['main',areaMain,scaleMain,s.boom+(s.rig?.sideBlend??side)*twist*.35+(c.rigidWing?0:flutter*.48),c.mainCPX,c.mainCPHeight],['jib',areaJib,scaleJib,jibAngle+P.sailFlutter(s.rig,.58,true)*.36,c.jibCPX,c.jibCPHeight]]){
  if(!area)continue;
  const foot=name==='main'?c.boomY:c.jibTackY;
  const jibShape=c.rigidWing&&name==='jib'?1-.8*wingRelease(jibSheet):1;
  const clothCamber=jibShape*(s.rig?.camber??c.camber)*(.55+.45*(s.rig?.fill??1));
  const camber=c.rigidWing?c.camber*jibShape:clothCamber*Math.abs(s.rig?.sideBlend??1);
  const point=V(name==='main'?c.mastX-chordArm*scale*Math.cos(beta):mix(c.jibTackX,px,scale),mix(foot,name==='main'?foot+(py-foot)*head.height:py,scale*(name==='main'?spreadMain:1)),(name==='main'?chordArm:1.8)*scale*Math.sin(beta)),wp=bodyPoint(s,point),exposure=wp.z-.5-1e-6>=crest?1:smooth(-.1,.5,wp.z-P.waveHeightAt(wp.x,wp.y,s.time,env));
  const span=bodyVector(s,V(0,1,0)),chord=bodyVector(s,V(-Math.cos(beta),0,Math.sin(beta))),localAir=P.sailAirAt(s,env,point,overrideWind,name==='main'?s.boomRate||0:0),air=V(localAir.x,localAir.y,localAir.z),sectionFlow=sub(air,mul(span,dot(air,span))),sectionSpeed=len(sectionFlow),angle=sectionSpeed>1e-8?Math.atan2(dot(cross(sectionFlow,chord),span),dot(sectionFlow,chord)):0,co=sailPolar(angle+(c.rigidWing&&name==='main'?(s.wing?.flap||0)*.28:0),c,camber);
  // Model flap depowering while retaining the fixed wing area and profile drag.
  const liftScale=name!=='main'?1:head.lift*(c.rigidWing?mix(1,c.heavyAir?.wingLift??1,s.rig?.reef??0):1);
  const cl=co.cl*liftScale,cd=head.eased&&name==='main'?co.cd:co.cd-c.sailInducedCD*(co.cl*co.cl-cl*cl);
  const q=.5*c.airDensity*sectionSpeed*sectionSpeed*area*exposure*clamp(s.recoveryAeroScale??1,0,1),L=q*cl,drag=q*cd,force=add(mul(unit(cross(sectionFlow,span)),L),mul(unit(air),drag)),ff=force.x*a.fx+force.y*a.fy,rr=force.x*a.rx+force.y*a.ry,m=addForce(acc,s,point,force,name),weight=area/activeArea;
  const pressurePa=(dot(force,along)*Math.sin(beta)+dot(force,across)*Math.cos(beta))/area;
  const sail={area,pressurePa,cutCamber:c.camber*jibShape,luffScale:name==='main'?scale*spreadMain:scale,chordScale:name==='jib'?scale*spreadJib:scale,trim:name==='main'?s.sheet:jibSheet,angle:beta,alpha:co.folded,cl,cd,lift:L,drag,drive:ff,sideForce:rr,rollMoment:m.roll,load:clamp(Math.hypot(ff,rr)/(area*170),0,1),luff:co.luff,stall:co.stall,exposure,side,point,force,twist:name==='main'?result.twist:twist,camber:clothCamber,fill:s.rig?.fill??0,localAirSpeed:sectionSpeed,localAwa:Math.atan2(-dot(air,across),-dot(air,along))};result[name]=sail;
  result.alpha+=co.folded*weight;result.cl+=cl*weight;result.cd+=cd*weight;result.luff+=co.luff*weight;result.stall+=co.stall*weight;result.exposure+=exposure*weight;result.lift+=L;result.drag+=drag;result.qArea+=q;result.drive+=ff;result.sideForce+=rr;
 }
 const unloaded=c.rigidWing
  ? [result.main,result.jib].every(sail=>!sail||sail.luff>.55)
  : result.luff>.55;
 result.fx=acc.force.x;result.fy=acc.force.y;result.fz=acc.force.z;result.rollMoment=acc.roll;result.pitchMoment=acc.pitch;result.yawMoment=acc.yaw;result.load=clamp(Math.hypot(result.drive,result.sideForce)/39000,0,1);result.flow=aws<.15||unloaded?'luff':Math.abs(wind.awa||0)>125*D&&result.drag>Math.abs(result.lift)*.5&&result.drive>0?'running':result.stall>.55?'stalled':'attached';result.cpX=(c.mainCPX*c.mainArea+c.jibCPX*c.jibArea)/c.sailArea;result.cpR=chordArm*Math.sin(s.boom);result.accumulator=acc;return result;
}
const surfaceCache=new Map();
function hullPatches(c){if(surfaceCache.has(c.id))return surfaceCache.get(c.id);const out=[],nx=18,nz=8,x0=c.hullSections[0][0],x1=c.hullSections.at(-1)[0],dx=(x1-x0)/nx;for(let i=0;i<nx;i++){const x=x0+(i+.5)*dx,w=B.halfBeamAt(c,x),dz=w*2/nz;for(let k=0;k<nz;k++){const z=-w+(k+.5)*dz,y=B.hullBottom(c,x,z),eps=.025,bx=(B.hullBottom(c,x+eps,z)-B.hullBottom(c,x-eps,z))/(2*eps),bz=(B.hullBottom(c,x,z+eps)-B.hullBottom(c,x,z-eps))/(2*eps);out.push({x,y,z,area:dx*dz,normal:unit(V(-bx,1,-bz))});}}surfaceCache.set(c.id,out);return out;}
// The cells and skin patches of each hull lie in plain rows of numbers, slice
// by slice along the hull. Every slice knows the box that holds it.
const CELL=8,SKIN=7,displacedCache=new Map();
function slicesOf(items,size,key){
 const slices=[];let open=null;
 items.forEach((p,i)=>{
  if(open?.key!==key(p))slices.push(open={key:key(p),from:i*size,x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,z0:Infinity,z1:-Infinity,dx:0,dy:0,dz:0});
  open.end=(i+1)*size;
  for(const axis of ['x','y','z']){
   open[axis+'0']=Math.min(open[axis+'0'],p[axis]);open[axis+'1']=Math.max(open[axis+'1'],p[axis]);
   open['d'+axis]=Math.max(open['d'+axis],p['d'+axis]||0);
  }
 });
 return slices;
}
function displacedGroups(c){
 if(displacedCache.has(c.id))return displacedCache.get(c.id);
 const data=P.hullSamples(c),patches=hullPatches(c);let area=0;
 const groups=(c.hullOffsets||[0]).map(offset=>{
  const move=p=>offset?{...p,z:p.z+offset}:p,cells=data.points.map(move),skin=patches.map(move);let own=0;
  for(const p of skin){area+=p.area;own+=p.area;}
  return {offset,area:own,
   cells:Float64Array.from(cells.flatMap(p=>[p.x,p.y,p.z,p.dx,p.dy,p.dz,p.volume,p.dryAir?1:0])),cellSlices:slicesOf(cells,CELL,p=>p.strip),
   skin:Float64Array.from(skin.flatMap(p=>[p.x,p.y,p.z,p.area,p.normal.x,p.normal.y,p.normal.z])),skinSlices:slicesOf(skin,SKIN,p=>p.x)};
 });
 const out={data,groups,area};displacedCache.set(c.id,out);return out;
}
// The lowest point a slice can reach, as a height above the hull reference.
const lowest=(a,k,b)=>k<0?k*b:k*a;
function hullLoads(s,inputEnv,properties,withDamping=true,searchWater){
 const c=cfg(s),env=seaFor(s,inputEnv),acc=accumulator(),prepared=displacedGroups(c),data=prepared.data,m=properties||massProperties(s),{ch,sh,cp,sp}=P.attitudeOf(s),offsets=c.hullOffsets||[0],damping=clamp(env.motionDamping??1,.35,2),ax=P.axes(s.theta),hulls=[];
 const water=searchWater??P.waterForInstant(s.time,env),buoyancyOnly=water?.buoyancyOnly;
 const sampleWater=water?.sample??P.waveAt,surfaceHeight=water?.height??P.waveHeightAt,sampleCell=water?.cell??sampleWater,crest=P.crestAt(water,s,env);
 const dry=water?.dry??((x,y,t,field,z)=>surfaceHeight(x,y,t,field)<=z);
 const {x:sx,y:sy,heave,heelRate,pitchRate,heaveVelocity,time}=s,{fx:afx,fy:afy,rx:arx,ry:ary}=ax,{waterDensity,gravity}=c;
 // Up in the hull as a sum over body x, y and z, and the height of a cell.
 const upY=cp*ch,upZ=-cp*sh,spanX=Math.abs(sp),spanY=Math.abs(cp*ch),spanZ=Math.abs(cp*sh);
 // A slice wholly above the highest crest needs no look at its single points.
 const clear=(box,reach)=>heave+lowest(box.x0,sp,box.x1)+lowest(box.y0,upY,box.y1)+lowest(box.z0,upZ,box.z1)
   -reach-.5*Math.max(.025,spanX*box.dx+spanY*box.dy+spanZ*box.dz)-1e-6>=crest;
 const damper=-c.heaveDamping*damping,floats=m.mass/waterDensity,dryShare=1-(s.cockpitWet||0),spin=angularVelocity(s),skinHeave=heave||0;
 let buoyancy=0,submergedVolume=0,wetArea=0,slamForce=0,slamPeak=0,rigWet=0,buoyancyRoll=0,buoyancyPitch=0,rollCrew=0,pitchCrew=0,hullF=0,hullR=0,coamingClearance=Infinity,clearance=Infinity,clearanceRate=0;
 // Each catamaran hull has its own displacement integral, local entry
 // pressure and drag application point. There is no buoyant bridge volume.
 for(const group of prepared.groups){const {offset,cells,skin,area:hArea}=group;let hBuoyancy=0,hWetArea=0,hSlam=0;
  for(const slice of group.cellSlices){
   if(clear(slice,0))continue;
   for(let i=slice.from;i<slice.end;i+=CELL){
    const px=cells[i],py=cells[i+1],pz=cells[i+2];
    const uy=ch*py-sh*pz,up=sp*px+cp*uy,z=heave+up;
    const span=Math.max(.025,spanX*cells[i+3]+spanY*cells[i+4]+spanZ*cells[i+5]);
    const threshold=z-span*.5-1e-9;
    if(threshold>=crest)continue;
    const r=sh*py+ch*pz,forward=cp*px-sp*uy;
    const x=sx+forward*afx+r*arx,y=sy+forward*afy+r*ary;
    if(threshold>0&&dry(x,y,time,env,threshold))continue;
    const w=sampleCell(x,y,time,env,Math.max(0,-heave-up));
    const fraction=clamp(.5+(w.height-heave-up)/span,0,1)*(cells[i+7]?dryShare:1);
    if(fraction<=0)continue;
    const volume=cells[i+6]*fraction,fb=waterDensity*gravity*volume;
    if(buoyancyOnly){buoyancy+=fb;continue;}
    const vel=heaveVelocity-heelRate*cp*r+pitchRate*forward-w.waterVz;
    const fd=withDamping?clamp(damper*volume/floats*vel,-.85*fb,fb*3):0,fz=fb+fd;
    acc.force.z+=fz;acc.roll-=cp*r*fz;acc.pitch+=forward*fz;
    // Same force and moment as addForce, without allocating a diagnostic
    // object and transforming the position a second time for each cell.
    const fx=waterDensity*volume*w.waterAx,fy=waterDensity*volume*w.waterAy;
    const ff=fx*afx+fy*afy,rr=fx*arx+fy*ary;
    acc.force.x+=fx;acc.force.y+=fy;
    acc.roll+=ff*sp*r+rr*uy;acc.pitch-=ff*up;acc.yaw+=ff*r-rr*forward;
    buoyancy+=fb;hBuoyancy+=fb;submergedVolume+=volume;buoyancyRoll-=cp*r*fb;buoyancyPitch+=forward*fb;
   }
  }
  if(buoyancyOnly)continue;
  for(const slice of group.skinSlices){
   if(clear(slice,.015))continue;
   for(let i=slice.from;i<slice.end;i+=SKIN){
    const px=skin[i],py=skin[i+1],pz=skin[i+2],patchArea=skin[i+3];
    const uy=ch*py-sh*pz,up=sp*px+cp*uy,z=skinHeave+up,threshold=z-.015-1e-9;
    if(threshold>=crest)continue;
    const r=sh*py+ch*pz,forward=cp*px-sp*uy,x=sx+forward*afx+r*arx,y=sy+forward*afy+r*ary;
    if(threshold>0&&dry(x,y,time,env,threshold))continue;
    const w=sampleWater(x,y,time,env,Math.max(0,-z)),depth=w.height-z,contact=smooth(-.015,.08,depth);
    wetArea+=contact*patchArea;hWetArea+=contact*patchArea;
    if(!withDamping||contact===0)continue;
    // Only skin that enters the water, near the surface, can slam.
    const entry=contact*(1-smooth(.10,.55,depth)),nx=skin[i+4],ny=skin[i+5],nz=skin[i+6],nUy=ch*ny-sh*nz,nUp=sp*nx+cp*nUy;
    if(!(entry>0&&nUp>0))continue;
    // The arm from the hull reference, and the speed of the skin there.
    const armX=forward*afx+r*arx,armY=forward*afy+r*ary;
    const velX=s.vx+(spin.y*up-spin.z*armY),velY=s.vy+(spin.z*armX-spin.x*up),velZ=heaveVelocity+(spin.x*armY-spin.y*armX);
    const down=Math.max(0,w.velocity+w.dx*velX+w.dy*velY-velZ);
    if(!down)continue;
    const nForward=cp*nx-sp*nUy,nr=sh*ny+ch*nz,n=V(nForward*afx+nr*arx,nForward*afy+nr*ary,nUp);
    const pressure=.5*waterDensity*c.hullSlamCoefficient*patchArea*down*down*entry*Math.max(0,n.z)
      *smooth(0,.3,-dot(n,sub(V(velX,velY,velZ),P.waterVelocity(s,w))));
    if(pressure>0){const force=mul(n,pressure);addForce(acc,s,V(px,py,pz),force);slamForce+=Math.max(0,force.z);hSlam+=Math.max(0,force.z);slamPeak=Math.max(slamPeak,down);}
   }
  }
  const wetFraction=clamp(hWetArea/(hArea||1),0,1),wetDrag=Math.pow(wetFraction,.80),badHeel=1+1.5*Math.sin(s.heel)**2,dragPoint=V(0,c.deckY-c.hullDepth*.64,offset),local=pointVelocity(s,dragPoint),dragWorld=bodyPoint(s,dragPoint),orbital=sampleWater(dragWorld.x,dragWorld.y,s.time,env,Math.max(0,-dragWorld.z)),flow=P.waterVelocity(s,orbital),u=(local.x-flow.x)*ax.fx+(local.y-flow.y)*ax.fy,v=(local.x-flow.x)*ax.rx+(local.y-flow.y)*ax.ry,ff=-(c.hullLinearDrag*u+c.hullQuadraticDrag*u*Math.abs(u)+c.hullWaveDrag*u*Math.abs(u)**3)*wetDrag*badHeel/offsets.length,rr=-(c.hullLateralLinear*v+c.hullLateralQuadratic*v*Math.abs(v))*wetDrag*badHeel/offsets.length;
  addForce(acc,s,dragPoint,V(ff*ax.fx+rr*ax.rx,ff*ax.fy+rr*ax.ry,0),'hull');hullF+=ff;hullR+=rr;
  for(const x of [c.cockpit.minX,c.cockpit.maxX])for(const z of [-c.cockpit.halfWidth,c.cockpit.halfWidth]){const p=bodyPoint(s,V(x,c.deckY,z+offset));coamingClearance=Math.min(coamingClearance,p.z-surfaceHeight(p.x,p.y,s.time,env));}
  const refLocal=V(0,B.hullBottom(c,0,0),offset),ref=bodyPoint(s,refLocal),water=sampleWater(ref.x,ref.y,s.time,env),hc=ref.z-water.height;
  const velocity=pointVelocity(s,refLocal);
  // A foil crossing a sloped front sees the surface pass vertically even
  // when the water elevation at a fixed horizontal point is steady.
  const rate=velocity.z-water.velocity-water.dx*velocity.x-water.dy*velocity.y;
  if(hc<clearance){clearance=hc;clearanceRate=rate;}
  hulls.push({offset,wetFraction,buoyancy:hBuoyancy,clearance:hc,clearanceRate:rate,slam:hSlam,dragForward:ff,dragSide:rr});
 }
 const weight=m.mass*c.gravity;
 const {roll:gravityRoll,pitch:gravityPitch}=addForce(acc,s,m.cg,V(0,0,-weight));
 // Sealed mast/wing and crew volume retain flotation after a capsize.
 for(let i=0;i<9;i++){
  const p=V(c.mastX,c.boomY+(i+.5)/9*(c.mastTop-c.boomY),0),wp=bodyPoint(s,p);
  if(wp.z-.05-1e-6>=crest)continue;
  const w=sampleWater(wp.x,wp.y,s.time,env,Math.max(0,-wp.z)),wet=smooth(-.05,.4,w.height-wp.z);
  rigWet+=wet/9;if(!wet)continue;
  const fb=wet*c.mastFloatVolume/9*c.waterDensity*c.gravity;
  buoyancy+=fb;
  if(buoyancyOnly)continue;
  const relative=sub(pointVelocity(s,p),P.waterVelocity(s,w));
  const drag=withDamping?mul(relative,-wet*(c.rigDragLinear+c.rigDragQuadratic*len(relative))):V();
  addForce(acc,s,p,add(V(0,0,fb),drag));
 }
 const crew=B.foilerCrewPositions(s);
 for(const p of crew){
  const wp=bodyPoint(s,p);
  if(wp.z-.03-1e-6<crest){
   const wet=smooth(-.03,.4,surfaceHeight(wp.x,wp.y,s.time,env)-wp.z),fb=wet*c.crewFloatVolume/crew.length*c.waterDensity*c.gravity;
   buoyancy+=fb;
   if(!buoyancyOnly)addForce(acc,s,p,V(0,0,fb));
  }
  if(buoyancyOnly)continue;
  const point=P.bodyOffset(s,p),g=-p.mass*c.gravity*(s.massScale||1);
  rollCrew+=point.dHeel*g;pitchCrew+=point.dPitch*g;
 }
 if(buoyancyOnly)return {buoyancy,weight};
 const wetFraction=clamp(wetArea/(prepared.area||1),0,1),wetDrag=Math.pow(wetFraction,.80);
 const rotationalDamping={roll:-c.rollDamping*s.heelRate*wetDrag*damping,pitch:-c.pitchDamping*s.pitchRate*wetDrag*damping,yaw:-(c.yawLinearDamping*s.omega+c.yawQuadraticDamping*s.omega*Math.abs(s.omega))*wetDrag*damping};acc.roll+=rotationalDamping.roll;acc.pitch+=rotationalDamping.pitch;acc.yaw+=rotationalDamping.yaw;
 return{...acc,hulls,rotationalDamping,waterContactDampingFraction:wetDrag,controlClearance:hulls.reduce((n,h)=>n+h.clearance/hulls.length,0),controlClearanceRate:hulls.reduce((n,h)=>n+h.clearanceRate/hulls.length,0),buoyancy,weight,vertical:acc.force.z,submergedVolume,totalDisplacedVolume:buoyancy/(c.waterDensity*c.gravity),totalVolume:data.volume*offsets.length,hullWetFraction:wetFraction,clearance,clearanceRate,slamForce,slamSeverity:clamp(slamForce/weight,0,4),slamPeak,rigWet,coamingClearance,cockpitWet:s.cockpitWet||0,hullF,hullR,rollBuoyancy:buoyancyRoll,pitchBuoyancy:buoyancyPitch,rollGravity:gravityRoll,pitchGravity:gravityPitch,rollCrew,pitchCrew,cg:m.cg};
}
function wingImmersion(s,centre,{spanDirection,chord},span,env,heightAt){let wet=0,depth=0,minimum=Infinity;for(let i=0;i<5;i++){const offset=(i-2)/4*span*.92,p=add(centre,mul(spanDirection,offset)),wp=bodyPoint(s,p),d=heightAt(wp.x,wp.y,s.time,env)-wp.z;depth+=d/5;minimum=Math.min(minimum,d);wet+=smooth(-chord*.30,chord*.45,d)/5;}return{wet,depth,minimum};}
const strutConfigCache=new WeakMap();
function strutConfig(c){let cached=strutConfigCache.get(c);if(!cached||cached.cd!==c.foilStrutCD){cached={cd:c.foilStrutCD,config:{...c,foilProfileCD:c.foilStrutCD}};strutConfigCache.set(c,cached);}return cached.config;}
// Where one foil and its blade stand in the water, and the flow they meet.
function foilStation(s,key,env,sampleWater,heightAt,crest){
 const c=cfg(s),f=s.foils[key],pose=foilPose(s,key),side=pose.side,rudder=key.startsWith('rudder'),imm=wingImmersion(s,pose.wingCentre,pose,pose.span,env,heightAt),normal=bodyVector(s,pose.wingNormal),chord=bodyVector(s,pose.chordDirection);
 const sections=(rudder?[['whole',0,pose.area]]:[['inner',-side*pose.span/4,pose.area/2],['outer',side*pose.span/4,pose.area/2]]).map(([name,offset,area])=>{
  const localPoint=add(pose.wingCentre,mul(pose.spanDirection,offset)),fromHinge=sub(localPoint,pose.hinge),jointVelocity=pose.retracting?pose.jointVelocity:side?V(0,side*fromHinge.z*f.armRate,-side*fromHinge.y*f.armRate):V(),wp=bodyPoint(s,localPoint),wave=sampleWater(wp.x,wp.y,s.time,env,Math.max(0,-wp.z)),velocity=sub(pointVelocity(s,localPoint,jointVelocity),P.waterVelocity(s,wave)),depth=side?wingImmersion(s,localPoint,pose,pose.span/2,env,heightAt):imm;
  return {name,area,localPoint,jointVelocity,velocity,depth,flow:sectionFlow({velocity,normal,chord,area,incidence:side===0?0:c.foilIncidence,wet:depth.wet,config:c})};
 });
 const rudderAngle=rudder?s.rudder:0,cn=bodyVector(s,V(Math.cos(rudderAngle),0,-Math.sin(rudderAngle))),nn=bodyVector(s,V(Math.sin(rudderAngle),0,Math.cos(rudderAngle))),blades=[];
 for(let j=0;j<5;j++){
  const t=(j+.5)/5,point=add(pose.hinge,mul(sub(pose.wingCentre,pose.hinge),t)),world=bodyPoint(s,point);
  // A piece of blade above the highest crest is dry, and carries nothing.
  if(!env.forceDiagnostics&&world.z-.05-1e-6>=crest)continue;
  const water=sampleWater(world.x,world.y,s.time,env,Math.max(0,-world.z)),depth=water.height-world.z,wet=smooth(-.05,.18,depth);
  if(!env.forceDiagnostics&&wet===0)continue;
  const velocity=sub(pointVelocity(s,point,side?mul(pose.jointVelocity,t):null),P.waterVelocity(s,water));
  const flow=sectionFlow({velocity,normal:nn,chord:cn,area:(rudder?c.rudderArea:c.foilStrutArea)/5,wet,config:strutConfig(c)});
  blades.push({point,world,depth,wet,velocity,flow,polar:polarOf(flow,0)});
 }
 return {arm:f.arm,armRate:f.armRate,armAcceleration:f.armAcceleration,pose,rudder,imm,normal,chord,sections,rudderAngle,cn,nn,blades};
}
// The two load passes of one step have the same sea and body pose. Flaps and
// drawn air change the force. Only a foil whose arm has moved is placed anew.
function foilLoads(s,inputEnv,dt=0,preparedWater,stations={}){
 const c=cfg(s),env=seaFor(s,inputEnv),acc=accumulator(),individual={};let vertical=0,foilDrag=0;
 const water=preparedWater??P.waterForInstant(s.time,env);
 const sampleWater=water?.sample??P.waveAt,heightAt=water?.height??P.waveHeightAt,crest=P.crestAt(water,s,env);
 for(const key of foilKeys(s)){
  const f=s.foils[key],known=stations[key],same=known&&known.arm===f.arm&&known.armRate===f.armRate&&known.armAcceleration===f.armAcceleration;
  const station=same?known:stations[key]=foilStation(s,key,env,sampleWater,heightAt,crest),{rudder,imm,normal,sections}=station;
  const pose=same?{...station.pose,flap:f.flap||0}:station.pose,parts=[],wingAcc=accumulator(),liftAcc=accumulator(),count=sections.length;
  let lift=0,drag=0,alpha=0,cl=0,cd=0,speed=0,flowAngle=0,liftDirection=V();
  for(const {name,area,localPoint,jointVelocity,velocity,depth,flow}of sections){
   const flap=rudder?f.flap:name==='inner'?f.flapInner??f.flap:f.flapOuter??f.flap,section=aerated(flow,f.ventilation);
   const foil=elementLoad(section,polarOf(section,flap||0)),moment=addForce(wingAcc,s,localPoint,foil.force,name),lm=addForce(liftAcc,s,localPoint,foil.liftForce);
   lift+=foil.lift;drag+=foil.drag;alpha+=foil.alpha/count;cl+=foil.cl/count;cd+=foil.cd/count;speed+=foil.speed/count;flowAngle+=(foil.flowAngle||0)/count;liftDirection=add(liftDirection,mul(foil.liftDirection,1/count));
   // The allocator converts its desired finite lift into flap using this
   // real local flow. Removing the flow term would leave enormous passive
   // damping at high q and make height/roll control sluggish. Transient loads
   // are preserved by flightCommands' bounded disturbance observer, not by
   // delaying this actuator effectiveness calculation or the player's input.
   parts.push({name,localPoint,jointVelocity,area,flap,force:foil.force,lift:foil.lift,drag:foil.drag,alpha:foil.alpha,cl:foil.cl,cd:foil.cd,flowAngle:foil.flowAngle||0,section:foil.section,normal,liftDirection:foil.liftDirection,velocity,speed:foil.speed,wet:depth.wet,submergence:depth.depth,minimumSubmergence:depth.minimum,moment,liftMoment:lm});
  }
  const shallow=1-smooth(-.02,c.foilVentDepth+.34,imm.minimum),loaded=smooth(.06,.7,Math.abs(cl)),cant=1-Math.abs(normal.z),target=clamp(shallow*(.18+.82*loaded)*(.7+.3*cant),0,1);
  if(dt>0)f.ventilation+=(target-f.ventilation)*(1-Math.exp(-dt/(target>f.ventilation?c.foilVentOnset:c.foilVentRecovery)));
  combine(acc,wingAcc);vertical+=wingAcc.force.z;foilDrag+=drag;
  Object.assign(f,{localPoint:pose.wingCentre,force:wingAcc.force,alpha,cl,cd,submergence:imm.depth,minimumSubmergence:imm.minimum,wet:imm.wet,lift,drag,localVelocity:parts[0].velocity,normal,flowAngle,speed,vertical:wingAcc.force.z,moment:{roll:wingAcc.roll,pitch:wingAcc.pitch,yaw:wingAcc.yaw},liftMoment:{roll:liftAcc.roll,pitch:liftAcc.pitch,yaw:liftAcc.yaw},liftDirection:unit(liftDirection),parts});individual[key]={...f,...imm,pose};
  const bladeMoment={roll:0,pitch:0,yaw:0},bladeSections=rudder&&env.forceDiagnostics?[]:null,{rudderAngle,cn,nn}=station;
  let bladeForce=V(),bladeWet=0,bladeAlpha=0,bladeForward=0,bladeSide=0,bladeStall=0;
  // The same entrained-air state can weaken the adjacent submerged blade.
  // Dry area has already been removed by its wet share; this is ventilation
  // loss, not a second immersion factor or a flight-mode bonus/penalty.
  const strutVentilation=f.ventilation*(c.foilStrutVentCoupling??.70);
  for(const {point,world,depth,wet,velocity,flow,polar}of station.blades){
   const load=elementLoad(aerated(flow,strutVentilation),polar);
   const moment=addForce(acc,s,point,load.force,key+' blade');
   bladeForce=add(bladeForce,load.force);bladeWet+=wet/5;foilDrag+=load.drag;
   if(bladeSections){
    bladeSections.push({point,worldPoint:world,depth,velocity,
     wetArea:wet*c.rudderArea/5,angle:load.alpha,stall:load.stall,ventilation:strutVentilation,
     force:load.force,moment});
    for(const axis of ['roll','pitch','yaw'])bladeMoment[axis]+=moment[axis];
    bladeAlpha+=wet*load.alpha/5;bladeStall+=wet*load.stall/5;
    bladeForward+=wet*dot(velocity,cn)/5;bladeSide+=wet*dot(velocity,nn)/5;
   }
  }f.strutForce=bladeForce;f.strutWet=bladeWet;f.strutEffectiveWet=bladeWet*(1-c.foilVentLoss*f.ventilation*(c.foilStrutVentCoupling??.70));
  if(rudder&&env.forceDiagnostics)f.rudderBlade={sections:bladeSections,angle:rudderAngle,wetArea:bladeWet*c.rudderArea,alpha:bladeAlpha/(bladeWet||1),flowAlong:bladeForward/(bladeWet||1),flowAcross:bladeSide/(bladeWet||1),force:bladeForce,moment:bladeMoment,stall:bladeStall/(bladeWet||1),ventilation:f.ventilation*(c.foilStrutVentCoupling??.70)};
 }
 const rudderYaw=acc.items.filter(item=>item.label?.startsWith('rudder')).reduce((n,item)=>n+item.yaw,0)+foilKeys(s).filter(key=>key.startsWith('rudder')).reduce((n,key)=>n+(s.foils[key].moment?.yaw||0),0);
 return{...acc,vertical,foilDrag,individual,rudderYaw};
}
function airHullLoads(s,env,w=P.windForState(s,env)){const c=cfg(s),v=V(w.avx,w.avy,0),speed=len(v),force=mul(v,.5*c.airDensity*c.hullAirArea*c.hullAirCD*speed),acc=accumulator();addForce(acc,s,V(0,c.deckY+.5,0),force);return acc;}
function solve3(A,b){const q=A.map((row,i)=>[...row,b[i]]);for(let i=0;i<3;i++){let p=i;for(let j=i+1;j<3;j++)if(Math.abs(q[j][i])>Math.abs(q[p][i]))p=j;if(Math.abs(q[p][i])<1e-8)return null;[q[i],q[p]]=[q[p],q[i]];const div=q[i][i];for(let k=i;k<4;k++)q[i][k]/=div;for(let j=0;j<3;j++)if(j!==i){const f=q[j][i];for(let k=i;k<4;k++)q[j][k]-=f*q[i][k];}}return q.map(row=>row[3]);}
function allocateParts(s,parts,vertical,roll,pitch){const lr=[],lp=[];for(const part of parts){const direction=part.liftDirection,nz=Math.abs(direction.z)>.12?direction.z:Math.sign(direction.z||1)*.12,probe=accumulator();addForce(probe,s,part.localPoint,mul(direction,1/nz));lr.push(probe.roll);lp.push(probe.pitch);}return solve3([[1,1,1],lr,lp],[vertical,roll,pitch]);}
function catFlightReference(s,c,hull,ctrl,forwardSpeed,dt){
 const fast=smooth(8,21,forwardSpeed),tuning=c.rideControl;
 // Smooth the water reference at speed, keeping the boat's heave velocity
 // in the height feedback. Otherwise the flaps chase individual crests.
 const waterHeight=s.heave-hull.controlClearance;
 const tau=.12+tuning.waveFilter*fast;
 const old=ctrl.waterReference??waterHeight;
 const waterRate=(waterHeight-old)/tau;
 ctrl.waterReference=mix(old,waterHeight,1-Math.exp(-dt/tau));
 const minimum=Math.min(...foilKeys(s).map(key=>s.foils[key].minimumSubmergence??2));
 const reserve=fast*(1-smooth(.18,.85,minimum));
 const lowerHeight=c.flightHeight-fast*tuning.fastHeightReduction-reserve*tuning.immersionHeightReduction;
 const previous=ctrl.rideReference??c.flightHeight;
 ctrl.rideReference=mix(previous,lowerHeight,1-Math.exp(-dt/(lowerHeight<previous?.24:1.10)));
 return {clearance:s.heave-ctrl.waterReference,rate:s.heaveVelocity-waterRate,height:ctrl.rideReference,fast};
}
// v10 coordinated flight control. These are calibrated game-control values,
// not measured AC75/AC72 polars. The common reference O is the hull origin;
// physical forces remain integrated once at their actual application points.
// A slowly learned trim load balances steady rig/CG loads. It does NOT cancel
// the current gust, wave, rotation or contact moment. Fast bounded attitude
// feedback and slower height control are allocated through real foil flaps.
// No integrator is used, so travel/rate saturation cannot wind up hidden trim.
// The crew flies lower through a tack or gybe, so the foil on the outside of
// the turn stays well under the surface and does not draw air.
function flightHeightFor(s,c){return c.flightHeight-(c.flightTurnHeightReduction??0)*smooth(.09,.26,Math.abs(s.omega));}
function flightCommands(s,env,dt,m,hull,sail,water){
 const c=cfg(s),cat=isCat(c),f=s.foiling,weight=m.mass*c.gravity,damping=clamp(env.motionDamping??1,.35,2),keys=foilKeys(s);
 const ctrl=f.controller||(f.controller={trimRoll:0,trimPitch:0,trimAeroVertical:0,initialized:false});
 // The flaps are asked for lift alone. The drag of the wings, deep under the
 // boat, therefore belongs with the loads they have to hold.
 let wingRoll=0,wingPitch=0;for(const key of keys){wingRoll+=s.foils[key].liftMoment?.roll||0;wingPitch+=s.foils[key].liftMoment?.pitch||0;}
 const externalRoll=hull.roll+sail.rollMoment+water.roll-wingRoll,externalPitch=hull.pitch+sail.pitchMoment+water.pitch-wingPitch;
 const trimTime=c.foilTrimLoadTime??(cat?.30:.45),blend=1-Math.exp(-dt/trimTime);
 if(!ctrl.initialized){
  ctrl.trimRoll=externalRoll;ctrl.trimPitch=externalPitch;ctrl.trimAeroVertical=sail.fz;ctrl.initialized=true;
  if(c.rideControl){ctrl.waterReference=s.heave-hull.controlClearance;ctrl.rideReference=c.flightHeight;}
 }
 else{ctrl.trimRoll+=(externalRoll-ctrl.trimRoll)*blend;ctrl.trimPitch+=(externalPitch-ctrl.trimPitch)*blend;ctrl.trimAeroVertical+=(sail.fz-ctrl.trimAeroVertical)*blend;}
 const axes=P.axes(s.theta),flow=P.waterVelocity(s),forwardSpeed=(s.vx-flow.x)*axes.fx+(s.vy-flow.y)*axes.fy;
 const ride=c.rideControl?catFlightReference(s,c,hull,ctrl,forwardSpeed,dt):null;
 const clearance=ride?.clearance??hull.clearance,clearanceRate=ride?.rate??hull.clearanceRate,targetHeight=ride?.height??flightHeightFor(s,c);
 const targetVerticalVelocity=clamp((c.flightHeightRateGain??1.20)*(targetHeight-clearance),-(c.flightDescentRate??.85),c.flightClimbRate??.95);
 const verticalAcceleration=clamp((c.flightVerticalRateGain??(cat?1.8:1.65))*(targetVerticalVelocity-clearanceRate),-2.6,2.6);
 const release=(1-smooth(.015,.35,hull.hullWetFraction))*smooth(-.1,.30,clearance),bankMax=c.flightBankLimit??(cat?4*D:7*D),bankGain=c.flightBankGain??(cat?.25:.36),targetHeel=clamp(-Math.atan2(forwardSpeed*s.omega,c.gravity)*bankGain,-bankMax,bankMax)*release;
 // Keep the crew's longitudinal weight shift perceptible after the controller
 // learns the steady loads. Convert its gravity moment into the equivalent
 // attitude change at the controller's pitch stiffness. Only the reference
 // changes: gravity is still integrated once at each crew mass point.
 const crewShift=(s.crewForeAft??0)*c.crewForeAftRange;
 const crewPitchMoment=-m.crewMass*c.gravity*crewShift*Math.cos(s.pitch);
 const crewPitchTrim=clamp(crewPitchMoment/(m.inertiaPitch*c.pitchKp),-.85*D,.85*D);
 const climbPitch=clamp(targetVerticalVelocity*(c.flightClimbPitchGain??.012),-.8*D,.8*D);
 const targetPitch=c.flightPitch+(climbPitch+crewPitchTrim)*release;
 const rollAccel=clamp(c.rollKp*(targetHeel-s.heel)-c.rollKd*damping*s.heelRate,-(c.flightRollAccelLimit??.95),c.flightRollAccelLimit??.95),pitchAccel=clamp(c.pitchKp*(targetPitch-s.pitch)-c.pitchKd*damping*s.pitchRate,-(c.flightPitchAccelLimit??.70),c.flightPitchAccelLimit??.70);
 const aeroVertical=ride?mix(ctrl.trimAeroVertical,sail.fz,ride.fast*.65):ctrl.trimAeroVertical;
 const vertical=weight+m.mass*verticalAcceleration-hull.buoyancy-aeroVertical,roll=-ctrl.trimRoll+m.inertiaRoll*rollAccel,pitch=-ctrl.trimPitch+m.inertiaPitch*pitchAccel;
 Object.assign(ctrl,{externalRoll,externalPitch,transientRoll:externalRoll-ctrl.trimRoll,transientPitch:externalPitch-ctrl.trimPitch,targetVerticalVelocity,verticalAcceleration,targetHeel,targetPitch,rollAcceleration:rollAccel,pitchAcceleration:pitchAccel,release,trimTime,forceRequest:vertical,rollRequest:roll,pitchRequest:pitch});
 f.targetHeight=targetHeight;f.targetHeel=targetHeel;f.targetPitch=targetPitch;
 if(s.capsized||s.recovering)ctrl.initialized=false;
 return{vertical,roll,pitch};
}
// Which side the wind presses from. Both foils go down for a tack or gybe. An
// ordinary turn on the same side of the wind is sailed on the lee foil alone.
function trackFoilSides(s,w,dt){
 const c=cfg(s),f=s.foiling,awa=w.awa;
 if(awa!=null&&w.aws>.4&&Math.abs(awa)>c.foilSideHysteresis&&Math.abs(awa)<150*D){const side=-Math.sign(awa);if(side!==f.leewardSide){f.overlap=c.foilOverlapSeconds;f.leewardSide=side;}}
 f.windwardSide=-f.leewardSide;
 const ahead=s.theta+s.omega*3.6,off=heading=>Math.cos(heading)*w.vy-Math.sin(heading)*w.vx;
 if(Math.abs(s.omega)>.03&&off(s.theta)*off(ahead)<0)f.overlap=c.foilOverlapSeconds;else f.overlap=Math.max(0,(f.overlap||0)-dt);
}
// Raises the windward foil when the boat can fly on the lee one, and lowers it
// again in time. A foil that supplies necessary downward roll load stays down.
function chooseFoils(s,hull,dt,{weight,targetHeight,windwardShare,targetLoad,feasible}){
 const c=cfg(s),f=s.foiling,lee=s.foils[f.leewardSide<0?'port':'starboard'];
 const capacity=lee.parts.reduce((sum,part)=>sum+foilFlapTarget(part,Infinity,c.foilFlapMin,c.foilFlapMax,part.flap).maximumForce,0);
 f.windwardPull=-windwardShare;
 // Judge the lasting load. Single waves pass faster than the arm can move.
 f.windwardLoad=(f.windwardLoad??windwardShare)+(windwardShare-(f.windwardLoad??windwardShare))*(1-Math.exp(-dt/.9));
 const demand=Math.abs(f.windwardLoad);
 const possible=capacity>targetLoad*1.18&&demand<c.foilSingleLoadFraction*Math.max(targetLoad,weight*.2)&&Math.abs(s.heel)<9*D&&f.overlap<=0&&hull.hullWetFraction<.015&&hull.clearance>.30&&!s.capsized;
 f.singleFeasible=possible&&feasible();
 // Qualify a settled flight window before the heavy arm starts to travel.
 const settled=f.singleFeasible&&Math.abs(s.heelRate)<.05&&Math.abs(hull.clearance-targetHeight)<.30;
 f.singleReadySeconds=settled?(f.singleReadySeconds||0)+dt:Math.max(0,(f.singleReadySeconds||0)-2*dt);
 if(!f.raisedSide&&f.singleReadySeconds>c.foilSingleConfirmSeconds)f.raisedSide=f.windwardSide;
 if(f.raisedSide&&(f.raisedSide!==f.windwardSide||f.overlap>0||capacity<targetLoad*.92||demand>c.foilKeepLoadFraction*Math.max(targetLoad,weight)||s.heel*f.leewardSide< -13*D||s.heel*f.leewardSide>20*D||hull.hullWetFraction>.06||hull.clearance<.05||s.capsized)){f.raisedSide=0;f.overlap=Math.max(f.overlap,3);}
 f.singleFoilCapacity=capacity;f.windwardDemand=demand;
}
// The AC72 game crew uses all four real foil supports. Minimum-norm load
// allocation solves the requested vertical force, roll and pitch moments;
// limited flap actuators realise them. It never writes helm, sheet or motion.
function catAutoFoils(s,controls,env,dt,m,hull,sail,water){
 const c=cfg(s),f=s.foiling,keys=foilKeys(s);
 f.autopilot=true;trackFoilSides(s,sail.wind,dt);f.targetHeight=c.flightHeight;
 const {vertical,roll,pitch}=flightCommands(s,env,dt,m,hull,sail,water);
 const columns=[],weights=[];for(const key of keys){const a=s.foils[key],p=foilPose(s,key),n=a.liftDirection||bodyVector(s,p.wingNormal),nz=Math.abs(n.z)>.12?n.z:Math.sign(n.z||1)*.12,probe=accumulator();addForce(probe,s,p.wingCentre,mul(n,1/nz));columns.push([1,probe.roll,probe.pitch]);weights.push(p.area*a.wet*(1-c.foilVentLoss*a.ventilation));}
 const share=weights=>{
  const gram=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>columns.reduce((sum,col,k)=>sum+col[i]*col[j]*weights[k],0))),dual=solve3(gram,[vertical,roll,pitch]);
  const totalWeight=weights.reduce((sum,w)=>sum+w,0);
  return keys.map((_,k)=>dual?weights[k]*columns[k].reduce((sum,a,i)=>sum+a*dual[i],0):vertical*weights[k]/(totalWeight||1));
 };
 const allocation=share(weights);
 // Ask what the windward board carries, or would carry if it were down, and
 // what the lee board is left with alone.
 const lee=keys.indexOf(f.leewardSide<0?'port':'starboard'),windward=keys.indexOf(f.leewardSide>0?'port':'starboard');
 const down=share(weights.map((w,k)=>k===windward?mix(w,weights[lee],smooth(.01,.10,s.foils[keys[windward]].arm)):w))[windward];
 const alone=share(weights.map((w,k)=>k===windward?0:w));
 chooseFoils(s,hull,dt,{weight:m.mass*c.gravity,targetHeight:f.targetHeight,windwardShare:down,targetLoad:Math.max(1,alone[lee]),
  feasible:()=>alone.every((load,k)=>k===windward||Math.abs(load)<=weights[k]*.5*c.waterDensity*s.speed**2*c.foilAttachedLimit*.90)});
 f.windwardPull=-keys.reduce((sum,key,k)=>sum+(foilPose(s,key).wingCentre.z*f.windwardSide>0?allocation[k]:0),0);
 // The windward foils can only pull down so hard. Beyond that the hull lifts
 // and the crew has to ease the wing, or the boat goes over. The lee foils then
 // give up the same lift: they carry the boat at her height, and more would
 // throw her out of the water.
 const loads=keys.map((key,k)=>Math.max(allocation[k],-(key.startsWith('rudder')?c.rudderDownforceLimit:c.foilDownforceLimit)*m.mass*c.gravity));
 const excess=loads.reduce((sum,load,k)=>sum+load-allocation[k],0),lifting=loads.reduce((sum,load)=>sum+Math.max(0,load),0);
 if(excess>0&&lifting>0){const share=1-Math.min(1,excess/lifting);for(let k=0;k<loads.length;k++)if(loads[k]>0)loads[k]*=share;}
 for(let k=0;k<keys.length;k++){
  const key=keys[k],a=s.foils[key],rudder=key.startsWith('rudder'),low=rudder?c.rudderFlapMin:c.foilFlapMin,high=rudder?c.rudderFlapMax:c.foilFlapMax;
  // The boards are independent physical assemblies; no side or lift is
  // switched instantly. Both are down through a tack or gybe.
  if(!rudder){a.targetArm=!s.recovering&&f.raisedSide===(key==='port'?-1:1)?c.foilUpAngle:0;const targetRate=clamp((a.targetArm-a.arm)*1.8,-c.foilArmRate,c.foilArmRate),oldRate=a.armRate;a.armRate=move(oldRate,targetRate,c.foilArmAcceleration*dt);a.armAcceleration=(a.armRate-oldRate)/(dt||1);a.arm=clamp(a.arm+a.armRate*dt,0,c.foilUpAngle);a.deployment=1-a.arm/c.foilUpAngle;}
  let flap=0,flapRate=0,targetMean=0;const targets=[];
  const wetParts=a.parts.reduce((total,p)=>total+p.wet,0);
  const load=loads[k];
  let saturated=false;
  for(let i=0;i<a.parts.length;i++){
   const part=a.parts[i],requested=load*part.wet/(wetParts||1);
   const field=rudder?'flap':i===0?'flapInner':'flapOuter',old=a[field]??a.flap;
   const solution=foilFlapTarget(part,requested,low,high,old),target=solution.flap;
   saturated||=solution.saturated;
   a[field]=move(old,s.capsized||s.recovering?0:target,(rudder?c.rudderFlapRate:c.foilFlapRate)*dt);flap+=a[field]/a.parts.length;flapRate+=(a[field]-old)/(dt||1)/a.parts.length;targetMean+=target/a.parts.length;targets.push(target);part.requestedVertical=requested;part.targetFlap=target;}
  a.flap=flap;a.flapRate=flapRate;a.targetFlap=targetMean;a.targetFlapInner=targets[0];a.targetFlapOuter=targets[1]??targets[0];a.requestedVertical=load;a.saturated=saturated||load!==allocation[k];
 }
 f.commandedFoil=f.raisedSide?keys[lee]:'both';f.heightError=f.targetHeight-hull.controlClearance;f.requestedVertical=vertical;f.requestedRoll=roll;f.requestedPitch=pitch;f.controllerSaturated=keys.some(k=>s.foils[k].saturated||Math.abs(s.foils[k].targetFlap-s.foils[k].flap)>.02);
}
function autoFoils(s,controls,env,dt,m,hull,sail,water){
 if(isCat(cfg(s)))return catAutoFoils(s,controls,env,dt,m,hull,sail,water);
 const c=cfg(s),f=s.foiling,w=sail.wind;f.autopilot=true;
 trackFoilSides(s,w,dt);
 const targetHeight=flightHeightFor(s,c);f.targetHeight=targetHeight;
 const command=flightCommands(s,env,dt,m,hull,sail,water),desiredVertical=command.vertical,desiredRoll=command.roll,desiredPitch=command.pitch;
 const desired=[];const leverRoll=[],leverPitch=[];
 for(const side of [-1,1,0]){const pose=foilPose(s,side),normal=s.foils[side===0?'rudder':side<0?'port':'starboard'].liftDirection||bodyVector(s,pose.wingNormal),nz=Math.abs(normal.z)>.16?normal.z:Math.sign(normal.z||1)*.16,acc=accumulator();addForce(acc,s,pose.wingCentre,mul(normal,1/nz));leverRoll.push(acc.roll);leverPitch.push(acc.pitch);}
 const allocation=solve3([[1,1,1],leverRoll,leverPitch],[desiredVertical,desiredRoll,desiredPitch])||[desiredVertical*.5,desiredVertical*.5,0];
 const leeKey=f.leewardSide<0?'port':'starboard',windwardKey=f.leewardSide>0?'port':'starboard',single=s.foils[leeKey];
 const windwardIndex=f.leewardSide>0?0:1,leeIndex=1-windwardIndex;
 // A raised foil has no useful lever. Ask what it would carry if it were down,
 // as the mirror image of the lee foil.
 const mirrored=(desiredVertical-allocation[2]-desiredRoll/(leverRoll[leeIndex]||1))/2;
 const windwardShare=mix(allocation[windwardIndex],mirrored,smooth(.01,.10,s.foils[windwardKey].arm));
 chooseFoils(s,hull,dt,{weight:m.mass*c.gravity,targetHeight,windwardShare,targetLoad:Math.max(1,desiredVertical),feasible(){
  const parts=single.parts.concat(s.foils.rudder.parts),trial=allocateParts(s,parts,desiredVertical,desiredRoll,desiredPitch),angles=[],cls=[];
  let feasible=!!trial;
  if(trial)for(let i=0;i<3;i++){
   const p=parts[i],low=i===2?c.rudderFlapMin:c.foilFlapMin,high=i===2?c.rudderFlapMax:c.foilFlapMax;
   const solution=foilFlapTarget(p,trial[i],low+.5*D,high-.5*D,p.flap);
   const cl=foilCoefficients(p.section.incidence-p.flowAngle,solution.flap,c).cl;
   angles.push(solution.flap);cls.push(cl);
   if(solution.saturated||p.wet<.90||Math.abs(cl)>c.foilAttachedLimit*.90)feasible=false;
  }
  if(trial&&Math.abs(angles[1]-angles[0])>2*c.foilDifferentialMax*.90)feasible=false;
  f.singlePredictedCL=cls;f.singlePredictedDifferential=trial?(angles[1]-angles[0])/2:0;
  return feasible;
 }});
 const canSingle=!!f.raisedSide;
 // Once a foil leaves the water it cannot be used as a virtual lift actuator.
 // Fade its requested load during withdrawal; the two real spanwise flap
 // sections and elevator then solve the three requested force/moment loads.
 const withdrawing=s.foils[windwardKey].arm;
 const wingRequests={port:[allocation[0]/2,allocation[0]/2],starboard:[allocation[1]/2,allocation[1]/2],rudder:[allocation[2]]};
 if(withdrawing>.02){
  const support=(1-smooth(.02,.35,withdrawing))*Math.max(0,allocation[windwardIndex]);wingRequests[windwardKey]=[support/2,support/2];
  const actual=s.foils[leeKey].parts.concat(s.foils.rudder.parts);
  // Two real spanwise flap sections and the elevator are the three force
  // actuators. Differential lift changes its actual centre of pressure, not
  // an invented roll torque. Total projected wing area is unchanged.
  const singleAllocation=allocateParts(s,actual,desiredVertical-support,desiredRoll-leverRoll[windwardIndex]*support,desiredPitch-leverPitch[windwardIndex]*support);
  if(singleAllocation){wingRequests[leeKey]=singleAllocation.slice(0,2);wingRequests.rudder=[singleAllocation[2]];}
 }
 const armTargets={port:f.raisedSide===-1?c.foilUpAngle:0,starboard:f.raisedSide===1?c.foilUpAngle:0};
 for(const side of [-1,1]){const key=side<0?'port':'starboard',a=s.foils[key];a.targetArm=s.recovering?0:armTargets[key];const desiredRate=clamp((a.targetArm-a.arm)*1.6,-c.foilArmRate,c.foilArmRate),oldRate=a.armRate;a.armRate=move(a.armRate,desiredRate,c.foilArmAcceleration*dt);a.armAcceleration=(a.armRate-oldRate)/(dt||1);a.arm+=a.armRate*dt;if(a.arm<0||a.arm>c.foilUpAngle){a.arm=clamp(a.arm,0,c.foilUpAngle);a.armRate=0;}a.deployment=1-a.arm/c.foilUpAngle;}
 {
  // Height before roll: what the windward foil cannot pull down, the lee foil
  // and rudder stop lifting (same rule as the catamaran's).
  let excess=0,lifting=0;
  for(const key of ['port','starboard','rudder']){const rudder=key==='rudder',low=rudder?c.rudderFlapMin:c.foilFlapMin,high=rudder?c.rudderFlapMax:c.foilFlapMax;
   s.foils[key].parts.forEach((part,i)=>{const want=wingRequests[key][i];excess+=foilFlapTarget(part,want,low,high,part.flap).force-want;lifting+=Math.max(0,want);});}
  if(excess>0&&lifting>0){const share=1-Math.min(1,excess/lifting);for(const key in wingRequests)wingRequests[key]=wingRequests[key].map(load=>load>0?load*share:load);}
 }
 for(const key of ['port','starboard','rudder']){
  const a=s.foils[key],rudder=key==='rudder',low=rudder?c.rudderFlapMin:c.foilFlapMin,high=rudder?c.rudderFlapMax:c.foilFlapMax;
  const oldInner=a.flapInner??a.flap,oldOuter=a.flapOuter??a.flap,budget=(rudder?c.rudderFlapRate:c.foilFlapRate)*dt;
  const unloading=s.capsized||s.recovering;
  const requested=wingRequests[key],sumRequested=requested.reduce((sum,value)=>sum+value,0);
  const solutions=a.parts.map((part,i)=>foilFlapTarget(part,requested[i],low,high,part.flap));
  const targets=solutions.map(sol=>unloading?0:sol.flap);
  let saturated=solutions.some(sol=>sol.saturated),previous;
  if(rudder){
   previous=a.flap;
   a.flap=move(a.flap,targets[0],budget);
  }else{
   previous=(oldInner+oldOuter)*.5;
   const oldDifference=(oldOuter-oldInner)*.5,rawDifference=(targets[1]-targets[0])*.5;
   if(Math.abs(rawDifference)>c.foilDifferentialMax){
    const difference=clamp(rawDifference,-c.foilDifferentialMax,c.foilDifferentialMax),amount=Math.abs(difference);
    const vertical=mean=>sectionVertical(a.parts[0].section,mean-difference)+sectionVertical(a.parts[1].section,mean+difference);
    const meanTarget=solveFlap(vertical,sumRequested,low+amount,high-amount,previous).flap;
    const mean=move(previous,clamp(meanTarget,low+Math.abs(oldDifference),high-Math.abs(oldDifference)),budget);
    const remaining=Math.max(0,budget-Math.abs(mean-previous)),available=Math.min(mean-low,high-mean);
    const actualDifference=move(oldDifference,clamp(difference,-available,available),remaining);
    a.flapInner=mean-actualDifference;a.flapOuter=mean+actualDifference;
    targets[0]=meanTarget-difference;targets[1]=meanTarget+difference;
    saturated=true;
   }else{
    a.flapInner=move(oldInner,targets[0],budget);a.flapOuter=move(oldOuter,targets[1],budget);
   }
   a.flap=(a.flapInner+a.flapOuter)*.5;
  }
  a.flapRate=(a.flap-previous)/(dt||1);
  a.targetFlap=targets.reduce((sum,value)=>sum+value,0)/targets.length;
  a.targetFlapInner=targets[0];a.targetFlapOuter=targets[1]??targets[0];
  a.saturated=saturated;a.requestedVertical=sumRequested;
 }
 f.commandedFoil=f.overlap>0?'both':canSingle?(f.leewardSide<0?'port':'starboard'):'both';f.heightError=targetHeight-hull.clearance;f.requestedVertical=desiredVertical;f.requestedRoll=desiredRoll;f.requestedPitch=desiredPitch;f.controllerSaturated=['port','starboard','rudder'].some(k=>s.foils[k].saturated||Math.abs(s.foils[k].targetFlap-s.foils[k].flap)>.02);
}
function equilibrium(s,env,measure){
 const before=s.heave,water=P.waterForHeaveSearch(measure,true);
 const properties=water?massProperties(s):null;
 let lo=-4,hi=5;
 try{
  for(let i=0;i<40;i++){
   s.heave=(lo+hi)/2;
   const h=hullLoads(s,env,properties||massProperties(s),false,water);
   if(h.buoyancy>h.weight)lo=s.heave;
   else hi=s.heave;
  }
  return (lo+hi)/2;
 }finally{s.heave=before;}
}
function newFoil(){return{arm:0,armRate:0,armAcceleration:0,targetArm:0,deployment:1,flap:0,flapInner:0,flapOuter:0,flapRate:0,targetFlap:0,submergence:0,ventilation:0,wet:0,force:V(),localPoint:V(),alpha:0,speed:0};}
// Read-only presentation of the same force balance used by the integrator.
// Lift-off transfers support from displaced hull volume to dynamic foil lift;
// it does NOT reduce mass or move the centre of gravity by a phase switch.
// Fractions are force / weight (they need not sum to one while accelerating).
// Only the status WORD is held briefly to avoid flicker; modeBlend and all
// measurements remain continuous readings, never inputs to a force/control.
function supportTelemetry(s,hull,lift){
 const f=s.foiling,c=cfg(s),old=f.support,weight=hull.weight||c.mass*(s.massScale||1)*c.gravity,hullN=(hull.hulls||[]).reduce((n,h)=>n+h.buoyancy,0),aeroN=s.forces.aeroVertical??s.sail?.fz??0,raw=f.status,now=s.time||0;
 let phase=old?.phase||raw,pending=old?.pendingPhase||raw,since=old?.pendingSince??now;
 if(raw==='capsized'||raw==='recovering'||raw==='touchdown'){phase=raw;pending=raw;since=now;}
 else if(raw===phase){pending=raw;since=now;}
 else{if(raw!==pending){pending=raw;since=now;}if(now-since>=(raw==='lowLift'?.65:raw==='foiling'?.65:raw==='takeoff'?.8:.5)){phase=raw;since=now;}}
 const hullFraction=hullN/weight,foilFraction=lift/weight,release=(1-smooth(.015,.30,hull.hullWetFraction))*smooth(-.10,.28,hull.clearance),modeBlend=release*smooth(.20,.90,Math.max(0,foilFraction));
 f.support={phase,rawPhase:raw,pendingPhase:pending,pendingSince:since,hullFraction,foilFraction,aeroFraction:aeroN/weight,clearance:hull.clearance,hullWetFraction:hull.hullWetFraction,hullDragN:Math.abs(hull.hullF),foilDragN:s.forces.foilDrag??foilKeys(s).reduce((n,key)=>n+(s.foils[key].drag||0),0),modeBlend,netVerticalN:s.forces.vertical??hull.vertical+lift+aeroN,weightN:weight};
 return f.support;
}
function createState(overrides,inputEnv){
 const env=envFor(inputEnv),o=overrides||{},c=B.get(o.boatId||inputEnv?.boatId||'ac75'),theta=(90-env.direction)*D-90*D,a=P.axes(theta),sheet=.06,boom=P.boomLimit(sheet,c);
 const s={boatId:c.id,massScale:1,x:0,y:0,vx:0,vy:0,theta,omega:0,heel:0,heelRate:0,pitch:0,pitchRate:0,heave:0,heaveVelocity:0,rudder:0,sheet,boom,boomRate:0,crewPose:env.crewPose??2,crewPoseBlend:env.crewPose??2,crewSide:-1,crewSideBlend:-1,crewSwim:0,crew:0,crewCG:V(-4.75,1.65,0),crewJoints:null,time:0,capsized:false,recovering:false,recovery:0,cockpitWet:0,seaState:P.seaTarget(env),gybeTarget:0,gybeCount:0,tackCount:0,lastTackSide:0,waterX:0,waterY:0,forces:{},foils:Object.fromEntries((isCat(c)?['port','starboard','rudderPort','rudderStarboard']:['port','starboard','rudder']).map(k=>[k,newFoil()])),wing:{angle:boom,flap:0,load:0,stall:0},foiling:{status:'displacement',clearance:0,hullWetFraction:1,liftFraction:0,targetHeight:c.flightHeight,activeFoil:'both',leewardSide:1,windwardSide:-1,autopilot:true,overlap:c.foilOverlapSeconds,slamSeverity:0},...o};
 const wind=P.windForState(s,env);
 if(env.difficulty==='easy'&&o.crewSide==null)s.crewSide=P.windwardCrewSide(wind)||s.crewSide;
 if(o.crewSideBlend==null)s.crewSideBlend=s.crewSide;
 P.advanceWaveProfile(s,env);P.updateCrew(s,{crewPose:s.crewPose},{...env,autoBalance:false},0,{wind});
 if(o.heave==null)s.heave=equilibrium(s,env);
 if(o.boom==null){
  const angle=wind.awa;
  const side=angle!=null&&Math.abs(Math.sin(angle))>.08?-Math.sign(angle):1;
  s.boom=side*P.boomLimit(s.sheet,c);
 }
 updateReef(s,c,undefined,0);refresh(s,env);s.hydro=hullLoads(s,env,massProperties(s),false);s.massMotion=null;foilLoads(s,env);updateStatus(s,s.hydro);return s;
}
function updateStatus(s,hull){
 const f=s.foiling,c=cfg(s),lift=foilKeys(s).reduce((sum,key)=>sum+s.foils[key].force.z,0),weight=c.mass*(s.massScale||1)*c.gravity,oldStatus=f.status;
 f.hulls=hull.hulls;f.clearance=hull.clearance;f.hullWetFraction=hull.hullWetFraction;f.liftFraction=lift/weight;f.slamSeverity=hull.slamSeverity||0;
 const supported=hull.hullWetFraction<.015&&hull.clearance>.08&&f.liftFraction>.55,lowLift=hull.clearance>.08&&hull.hullWetFraction<.12&&(f.liftFraction<.65||s.heaveVelocity<-.5),accelerating=(s.forces.forward||0)>c.mass*.035;
 f.status=s.recovering?'recovering':s.capsized?'capsized':hull.slamSeverity>.20?'touchdown':lowLift?'lowLift':supported?'foiling':f.liftFraction>.30&&hull.hullWetFraction<.70?'takeoff':accelerating?'accelerating':'waterborne';
 const loaded=['port','starboard'].filter(k=>s.foils[k].wet>.10&&s.foils[k].vertical>weight*.10);f.activeFoil=loaded.length===2?'both':loaded[0]||'none';f.swapping=['port','starboard'].some(k=>{const a=s.foils[k];return a.arm>.07&&a.arm<c.foilUpAngle-.07&&Math.abs(a.armRate)>.02;});f.jibAngle=s.sail?.jib?.angle||0;
 supportTelemetry(s,hull,lift);
}
function refresh(s,env){s.sail=aero(s,env);s.wind=s.sail.wind;s.speed=Math.hypot(s.vx,s.vy);if(cfg(s).rigidWing){s.wing=s.wing||{flap:0};s.wing.angle=s.boom;s.wing.load=s.sail.load;s.wing.stall=s.sail.stall;}return s;}
function loads(s,env){const m=massProperties(s),hull=hullLoads(s,env,m),sail=aero(s,env),water=foilLoads(s,env),air=airHullLoads(s,env),total=accumulator();combine(total,hull);combine(total,sail.accumulator);combine(total,water);combine(total,air);return{...total,mass:m,hull,sail,foils:water,air};}
function manualJibAngle(s,c,awa,sheet){
 const reach=Math.abs(awa??0),stop=Math.min(c.boomMax,(76-69*sheet)*D);
 const side=reach<150*D&&reach>5*D?-Math.sign(awa):Math.sign(s.boom)||-1;
 return side*Math.min(reach,stop);
}
function updateRigidWing(s,c,dt,rescuing){
 const wing=s.wing||(s.wing={angle:s.boom,flap:0});
 const side=Math.sign(s.boom||s.foiling.leewardSide);
 const release=rescuing?1:wingRelease(s.sheet);
 const target=-side*c.wingFlapMax*(.25+.75*s.sheet)*(1-release)*mix(1,c.heavyAir?.wingFlap??1,s.rig?.reef??0);
 wing.flap=move(wing.flap,target,c.wingFlapRate*dt);
 // Under tension the jib tracks the wing trim. A loose jib streams in the
 // apparent wind at its own height and position, within the rig's travel.
 const coupled=s.boom*.78+1.2*D*Math.tanh(s.boom/(2*D));
 const jib=s.sail?.jib,feather=jib?.localAirSpeed>.1?clamp(-jib.localAwa,-c.boomMax,c.boomMax):coupled;
 const jibTarget=s.rig?.jibSheet==null||rescuing?mix(coupled,feather,release)
  :manualJibAngle(s,c,jib?.localAwa??s.wind?.awa,s.rig.jibSheet);
 wing.jibAngle=move(wing.jibAngle??coupled,jibTarget,30*D*dt);
 const twist=(1-release)*(1-s.sheet)*5*D;
 wing.twist=move(wing.twist??0,twist,5*D*dt);
}
function advance(s,controls,env,h){
 const c=cfg(s),rescueActive=!!root.SailingRecovery?.active(s);let ctrl=rescueActive?{steer:0,trim:0,crewPose:1,crew:0}:controls||{};
 if(s.gear||controls?.gear)ctrl=root.SailingGear.prepare(s,c,env,h,ctrl,controls?.gear,rescueActive);
 s.time+=h;P.advanceSea(s,env,h);const sea=ready=seaFor(s,env);// Foil boats use the same keyboard response; the rig retains its own dynamics.
 P.updateSheet(s,c,s.capsizeMotion&&env.autoRecovery!==false?{sheetTarget:0,trimFast:true}:ctrl,env,h);
 if(rescueActive){s.rudder=move(s.rudder,0,h*c.rudderCenterRate);s.helmTarget=0;}else P.updateHelm(s,ctrl,env,h);
 const before=movingMassPoints(s),oldBoomRate=s.boomRate;
 P.updateCrew(s,ctrl,env,h);
 P.updateSailSet(s,c,ctrl.rig,h);
 updateReef(s,c,ctrl.rig?.reef,h);
 if(Number.isFinite(ctrl.rig?.jibSheet)){
  s.rig.jibSheet=P.advanceTrimLine(s.rig.jibSheet??s.sheet,ctrl.rig.jibSheet,c,env,h);
 }
 if(c.rigidWing)updateRigidWing(s,c,h,rescueActive);
 const easy=(ctrl.difficulty??env.difficulty)==='easy',lively=!easy&&!rescueActive&&!s.capsized;
 P.updateRig(s,c,h,lively);
 updateHeadTwist(s,c,easy,h);
 let sail=aero(s,sea);
 const boom=P.updateBoom(s,c,sail,env,h,lively);
 // The boom has moved in the same wind.
 sail=aero(s,sea,undefined,sail.wind);
 const waterAt=P.waterForInstant(s.time,sea);
 const stations={};
 let m=massProperties(s),hull=hullLoads(s,sea,m,true,waterAt),water=foilLoads(s,sea,h,waterAt,stations);
 autoFoils(s,ctrl,env,h,m,hull,sail,water);
 // Of all the masses the pilot moves only the arms of the foils.
 if(['port','starboard'].some(key=>{const f=s.foils[key],old=stations[key];return f.arm!==old.arm||f.armRate!==old.armRate||f.armAcceleration!==old.armAcceleration;}))m=massProperties(s);
 water=foilLoads(s,sea,0,waterAt,stations);
 const cloth=P.immersedMain(s,c,sea,sail.main,h);
 if(cloth){
  const axes=P.axes(s.theta);
  hull.force.x+=cloth.forward*axes.fx+cloth.side*axes.rx;
  hull.force.y+=cloth.forward*axes.fy+cloth.side*axes.ry;
  hull.force.z+=cloth.vertical;hull.vertical=hull.force.z;
  hull.roll+=cloth.roll;hull.pitch+=cloth.pitch;hull.yaw+=cloth.yaw;hull.immersedMain=cloth;
 }
 const gravityAtCg=P.bodyOffset(s,m.cg),gravityRoll=-hull.weight*gravityAtCg.dHeel,gravityPitch=-hull.weight*gravityAtCg.dPitch;
 hull.roll+=gravityRoll-hull.rollGravity;hull.pitch+=gravityPitch-hull.pitchGravity;
 hull.rollGravity=gravityRoll;hull.pitchGravity=gravityPitch;
 const air=airHullLoads(s,sea,sail.wind),total=accumulator();combine(total,hull);combine(total,sail.accumulator);combine(total,water);combine(total,air);
 const ground=root.SailingWorld?.contact(s,c,env)||{fx:0,fy:0,fz:0,yaw:0,roll:0,pitch:0,contact:false,depth:80,distance:Infinity};s.ground=ground;total.force.x+=ground.fx;total.force.y+=ground.fy;total.force.z+=ground.fz;total.roll+=ground.roll;total.pitch+=ground.pitch;total.yaw+=ground.yaw;
 if(s.gear){const ax=P.axes(s.theta),g=root.SailingGear.load(s,c,ax,env,h,null);combine(total,{...g,force:V(g.forward*ax.fx+g.side*ax.rx,g.forward*ax.fy+g.side*ax.ry,g.vertical)});}
 // The arm actuator is internal. Its mass transfer is in integrateMass.
 const reaction=accumulator();
 const physicalYaw=total.yaw,rollPhysical=total.roll,pitchPhysical=total.pitch;
 const rescue=root.SailingRecovery?.forces(s,env,{roll:m.inertiaRoll,pitch:m.inertiaPitch,yaw:m.inertiaYaw,mass:m.mass,physicalRoll:rollPhysical,physicalPitch:pitchPhysical,physicalYaw,physicalFz:total.force.z})||{roll:0,pitch:0,yaw:0,fx:0,fy:0,fz:0},recoveryRoll=rescue.roll,recoveryPitch=rescue.pitch;
 total.roll+=rescue.roll;total.pitch+=rescue.pitch;total.yaw+=rescue.yaw;total.force.x+=rescue.fx;total.force.y+=rescue.fy;total.force.z+=rescue.fz;
 const rollRate=s.heelRate,pitchRate=s.pitchRate,balance=env.forceDiagnostics?{}:null;
 let forceLedger,steering;
 if(env.forceDiagnostics){
  const report=(a,weight=0)=>({force:{...a.force,z:a.force.z+weight},moment:{roll:a.roll-(weight?hull.rollGravity:0),pitch:a.pitch-(weight?hull.pitchGravity:0),yaw:a.yaw}});
  forceLedger={sail:report(sail.accumulator),hull:report(hull,hull.weight),foils:report(water),airDrag:report(air),
   gravity:{force:V(0,0,-hull.weight),moment:{roll:hull.rollGravity,pitch:hull.pitchGravity,yaw:0}},
   ground:{force:V(ground.fx,ground.fy,ground.fz),moment:{roll:ground.roll,pitch:ground.pitch,yaw:ground.yaw}},
   assist:{force:V(rescue.fx,rescue.fy,rescue.fz),moment:{roll:rescue.roll,pitch:rescue.pitch,yaw:rescue.yaw}}};
  const blades=foilKeys(s).filter(key=>key.startsWith('rudder')).map(key=>{
   const foil=s.foils[key],blade=foil.rudderBlade;
   return {key,...blade,flap:foil.flap,wingLift:foil.vertical,
    force:add(blade.force,foil.force),moment:{roll:blade.moment.roll+foil.moment.roll,
     pitch:blade.moment.pitch+foil.moment.pitch,yaw:blade.moment.yaw+foil.moment.yaw}};
  });
  const rudders=blades.reduce((sum,blade)=>({
   force:add(sum.force,blade.force),moment:{roll:sum.moment.roll+blade.moment.roll,
    pitch:sum.moment.pitch+blade.moment.pitch,yaw:sum.moment.yaw+blade.moment.yaw}
  }),{force:V(),moment:{roll:0,pitch:0,yaw:0}});
  forceLedger.rudder=rudders;
  forceLedger.foils.force=sub(forceLedger.foils.force,rudders.force);
  for(const axis of ['roll','pitch','yaw'])forceLedger.foils.moment[axis]-=rudders.moment[axis];
  steering=P.steeringDiagnostic(s,m.cg,ctrl,env,h,blades,forceLedger,controls?.steer||0);
 }
 P.integrateMass(s,h,m.mass,m.cg,m.inertia,total.force,total,null,balance,
  {before:before.map(p=>({p})),points:m.moving.map(p=>({p,mass:p.mass})),oldBoomRate,boomInertia:c.boomInertia});
 root.SailingContact?.move(s,c,h);
 if(s.foiling.controller)Object.assign(s.foiling.controller,{actualFoilVertical:water.vertical,actualFoilRoll:water.roll,actualFoilPitch:water.pitch,actualRollAcceleration:(s.heelRate-rollRate)/h,actualPitchAcceleration:(s.pitchRate-pitchRate)/h,actualVerticalAcceleration:total.force.z/m.mass,hullDamping:{...hull.rotationalDamping},hullContactFraction:hull.hullWetFraction});
 s.cockpitWet+=(smooth(.03,-.10,hull.coamingClearance)-s.cockpitWet)*(1-Math.exp(-h/(hull.coamingClearance<0?c.floodFillSeconds:c.floodDrainSeconds)));
 root.SailingRecovery.observe(s,c,hull);
 const ax=P.axes(s.theta);s.hydro={...hull,weight:m.mass*c.gravity,cg:m.cg};s.forces={forward:total.force.x*ax.fx+total.force.y*ax.fy,side:total.force.x*ax.rx+total.force.y*ax.ry,world:total.force,vertical:total.force.z,aeroVertical:sail.fz,roll:total.roll,pitch:total.pitch,yaw:total.yaw,yawAssist:0,yawPhysical:physicalYaw,yawRecovery:rescue.yaw,rollPhysical,pitchPhysical,recoveryVertical:rescue.fz,recoveryDrag:{x:rescue.fx,y:rescue.fy},yawRudder:water.rudderYaw,ground,rollSail:sail.rollMoment,rollHull:hull.roll,rollHydro:water.roll,rollCrew:hull.rollCrew,rollDamping:hull.rotationalDamping?.roll||0,pitchDamping:hull.rotationalDamping?.pitch||0,yawDamping:hull.rotationalDamping?.yaw||0,buoyancy:hull.buoyancy,weight:m.mass*c.gravity,hullF:hull.hullF,hullR:hull.hullR,foilVertical:water.vertical,foilDrag:water.foilDrag,inertiaRoll:m.inertiaRoll,inertiaPitch:m.inertiaPitch,inertiaYaw:m.inertiaYaw,armReaction:reaction.force,armReactionRoll:reaction.roll,recoveryRoll,recoveryPitch,boomTorque:boom.torque,boomReaction:boom.reaction,mass:m.mass,board:{forward:0,side:0},rudder:s.foils.rudder||s.foils.rudderPort};
 if(env.forceDiagnostics){
  s.forces.balance=balance;s.forces.ledger=forceLedger;
  P.finishSteeringDiagnostic(s,steering,balance);
 }
 root.SailingRecovery?.postStep(s,env);if(root.SailingRecovery?.active(s)&&s.recoveryState.fallback){hull=hullLoads(s,env,massProperties(s),false);s.hydro=hull;foilLoads(s,env);if(steering)steering.omegaAfterRecovery=s.omega;}updateStatus(s,hull);refresh(s,sea);
}
function step(s,controls,inputEnv,dt){const env=envFor(inputEnv),h=dt==null?1/60:clamp(dt,0,.05);if(!h)return s;const count=Math.ceil(h/(1/240)-1e-9),sub=h/count;for(let i=0;i<count;i++)advance(s,controls||{},env,sub);return s;}
function recover(s,env,nowMs){const R=root.SailingRecovery;if(!R)throw Error('Opretningsmodellen er ikke indlæst.');R.start(s,env,nowMs);return s;}
root.FoilingPhysics={foilKeys,foilCoefficients,foilElement,foilFlapTarget,foilPose,foilWingDrop,groundingPoints,massProperties,bodyVector,bodyPoint,pointVelocity,angularVelocity,aero,hullLoads,foilLoads,loads,createState,step,refresh,recover,updateStatus,supportTelemetry,equilibrium,flightCommands};

});
