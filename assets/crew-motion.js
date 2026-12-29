/* Visual movement around the shared physics stance. Positions are boat-local. */
(function (global) {
  'use strict';

  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
  const advance=(p,x,y,z)=>{p.x+=x;p.y+=y;p.z+=z;};
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const blendPoint=(p,target,weight)=>advance(p,(target.x-p.x)*weight,(target.y-p.y)*weight,(target.z-p.z)*weight);
  // Chest offset and line of sight from cockpit, coaming and full hiking.
  // The physical pelvis, feet and the two control grips anchor every pose.
  const laserStances=[
    {reach:.048,rise:-.032,out:.012,look:.12},
    {reach:.013,rise:.006,out:.010,look:.025},
    {reach:-.035,rise:-.028,out:.034,look:.085}
  ];
  const laserTransfer=[
    {at:0,reach:0,rise:0,look:0},
    {at:.23,reach:.048,rise:-.037,look:.13},
    {at:.50,reach:.084,rise:-.074,look:.27},
    {at:.76,reach:.048,rise:-.041,look:.17},
    {at:1,reach:0,rise:0,look:0}
  ];

  function interpolatePose(a,b,t){
    const mix=(x,y)=>x+(y-x)*smooth(t);
    return {reach:mix(a.reach,b.reach),rise:mix(a.rise,b.rise),
      out:mix(a.out??0,b.out??0),look:mix(a.look,b.look)};
  }
  // How hard the sail asks for weight outboard: 0 light, about 1 in steady full
  // hiking and up to 2 in a gust, when the boat heels before the sail is eased.
  function hikeDemand(s){
    const heel=(s.heel||0)*Math.sign(s.boom||-(s.crewSide||-1));
    return clamp(Math.abs(s.sail?.rollMoment??430)/430,0,1.5)*.93+smooth((heel-.16)/.18)*.55;
  }
  // Torso angle from vertical. Films of a Laser close-hauled in 10-14 knots show the back
  // 50 to 60 degrees up from the horizontal on straight legs, and down to 20 in a gust.
  const hikeLean=demand=>.50+.12*smooth((demand-.35)/.65)+.46*smooth((demand-1.16)/.44);
  // The hands work in front of the chest: the aft one with the tiller extension, the
  // forward one with the sheet. Along the back from the hips, out from it, and forward.
  const hikeHands=[[.23,.26,-.09],[.17,.30,.13]];
  // The weight stays where the physics has it. A raised torso moves the seat out
  // over the gunwale and down; a flat one brings it in again.
  function hikePosture(out,body,s,demand,amount,rail){
    if(amount<=0)return;
    const side=Math.sign(body.side)||1,start=Math.abs(body.lean),change=(hikeLean(demand)-start)*amount*side;
    const cos=Math.cos(change),sin=Math.sin(change),hip=body.pelvis;
    const turn=(p,from)=>{
      const y=from.y-hip.y,z=from.z-hip.z;
      p.y=hip.y+y*cos-z*sin;p.z=hip.z+z*cos+y*sin;
    };
    turn(out.chest,body.chest);
    out.shoulders.forEach((p,i)=>turn(p,body.shoulders[i]));
    const lean=start+Math.abs(change)*Math.sign(change*side),up=Math.cos(lean),over=Math.sin(lean)*side;
    // The neck bends so the eyes stay on the bow and the waves.
    const nod=.5*lean*amount;
    out.head={x:out.chest.x,y:out.chest.y+.225*Math.cos(lean-nod),z:out.chest.z+.225*Math.sin(lean-nod)*side};
    out.horizonRoll=(out.horizonRoll||0)-nod*side;
    const pull=.07*(clamp(s.sheet??.45,0,1)-.5);
    hikeHands.forEach(([along,off,fore],i)=>{
      const reach=off-(i?pull:0);
      blendPoint(out.hands[i],{x:hip.x+fore,y:hip.y+along*up+reach*Math.abs(over),z:hip.z+along*over-reach*up*side},amount);
    });
    // Shins under the strap rather than heels: the legs straighten.
    for(const p of out.feet)advance(p,0,.02*amount,-.185*side*amount);
    const upper=[out.pelvis,...out.hips,out.chest,out.head,...out.shoulders,...out.hands];
    const bend=()=>{for(let i=0;i<2;i++){
      out.knees[i]=solve(out.hips[i],out.feet[i],body.hips[i],body.knees[i],body.feet[i],true);
      out.elbows[i]=solve(out.shoulders[i],out.hands[i],body.shoulders[i],
        {x:mix(body.elbows[i].x,(body.shoulders[i].x+body.hands[i].x)/2+(i?.09:-.09),amount),y:body.elbows[i].y-.3*amount,z:body.elbows[i].z},body.hands[i]);
    }};
    for(let pass=0;pass<4;pass++){
      bend();
      const now=massCentre(out);
      // Seat, torso and half of the legs move together: about .88 of the mass.
      // The thighs rest on the rail, so the seat is neither lifted off it nor sunk into it.
      const dy=clamp((body.cg.y-now.y)/.88,(rail-out.pelvis.y)*amount,hip.y+.02-out.pelvis.y),dz=(body.cg.z-now.z)/.88;
      for(const p of upper)advance(p,0,dy,dz);
    }
    bend();
  }
  // A hand closed round a bar at p that runs along d: its palm lies against the bar, and
  // the knuckles follow it. `face` is +1 or -1 for which way round the hand is.
  function clasp(p,elbow,d,face){
    const f={x:p.x-elbow.x,y:p.y-elbow.y,z:p.z-elbow.z},length=Math.hypot(f.x,f.y,f.z)||1;
    f.x/=length;f.y/=length;f.z/=length;
    const dot=d.x*f.x+d.y*f.y+d.z*f.z,a={x:(d.x-dot*f.x)*face,y:(d.y-dot*f.y)*face,z:(d.z-dot*f.z)*face},wide=Math.hypot(a.x,a.y,a.z)||1;
    a.x/=wide;a.y/=wide;a.z/=wide;
    const n={x:a.y*f.z-a.z*f.y,y:a.z*f.x-a.x*f.z,z:a.x*f.y-a.y*f.x};
    return {knuckles:a,palm:n,bar:{x:p.x+.034*n.x+.018*f.x,y:p.y+.034*n.y+.018*f.y,z:p.z+.034*n.z+.018*f.z}};
  }
  // What the hands do out on the wire, from the helm forward. `aft` and `fore`
  // are places over the body: along the back from the hips, up from it, and
  // forward in the boat. 'grip' is the trapeze handle, 'thigh' the near thigh.
  const wireHands=[
    {aft:[.26,.26,-.05],fore:'thigh'},
    {aft:[.36,.27,-.03],fore:[.17,.24,.08]},
    {aft:'grip',fore:'thigh'},
    {aft:'thigh',fore:[.60,.13,.10]}
  ];
  function wireReach(what,out,i,grip,amount){
    if(what==='grip')return blendPoint(out.hands[i],grip,amount);
    if(what==='thigh'){
      const hip=out.hips[1-i],knee=out.knees[1-i];
      return blendPoint(out.hands[i],{x:mix(hip.x,knee.x,.45),y:mix(hip.y,knee.y,.45)+.10,z:mix(hip.z,knee.z,.45)},amount);
    }
    const {pelvis,chest}=out,x=chest.x-pelvis.x,y=chest.y-pelvis.y,z=chest.z-pelvis.z,length=Math.hypot(x,y,z),flat=Math.hypot(x,z)||1;
    const [a,u,f]=what,rise=-u*y/(flat*length);
    blendPoint(out.hands[i],{x:pelvis.x+x/length*a+x*rise+f,y:pelvis.y+y/length*a+u*flat/length,z:pelvis.z+z/length*a+z*rise},amount);
  }
  // Same segment masses as the shared physics stance in boats.js.
  function massCentre(q){
    const c={x:0,y:0,z:0};
    const add=(mass,...points)=>{for(const p of points)advance(c,p.x*mass/75/points.length,p.y*mass/75/points.length,p.z*mass/75/points.length);};
    add(27,q.pelvis,q.chest);add(8,q.pelvis);add(6,q.head);
    for(let i=0;i<2;i++){
      add(8,q.hips[i],q.knees[i]);add(4,q.knees[i],q.feet[i]);add(1,q.feet[i]);
      add(2,q.shoulders[i],q.elbows[i]);add(1.5,q.elbows[i],q.hands[i]);add(.5,q.hands[i]);
    }
    return c;
  }
  function laserPose(scene,out,body,s,balance,transfer,crossing,side,direction,poseBlend){
    const index=clamp(Math.floor(poseBlend)-1,0,1);
    const stance=interpolatePose(laserStances[index],laserStances[index+1],poseBlend-index-1);
    const upper=laserTransfer.findIndex(frame=>frame.at>=transfer&&frame.at>0);
    const from=laserTransfer[upper-1],to=laserTransfer[upper];
    const move=interpolatePose(from,to,(transfer-from.at)/(to.at-from.at));
    const duck=body.duck||0,free=1-.80*duck;
    // On Svær the sailor holds the posture the player asked for.
    hikePosture(out,body,s,s.crewDifficulty==='hard'?1:balance.hike??1,smooth(poseBlend-2)*(1-duck)*smooth((Math.abs(side)-.55)/.4),scene.model.deckY+.055);
    const breathing=Math.sin(s.time*1.63)*.009;
    const rise=(stance.rise+balance.compression+breathing-balance.brace*.111)*free+move.rise*crossing;
    const fore=(stance.reach+balance.fore+.049*balance.brace)*free+move.reach*crossing;
    const lean=(stance.out*side+balance.side)*free;
    advance(out.chest,fore,rise,lean);
    advance(out.head,fore*1.17,rise+clamp((s.pitchRate||0)*.018,-.022,.022),lean*.80);

    // Leave space for the cap while the actual boom sweeps by. The cap
    // centre is about 7 cm above the physical head reference after rigging.
    const angle=s.boom||0;
    const x=out.head.x-scene.mastX,z=out.head.z;
    const along=clamp(-x*Math.cos(angle)+z*Math.sin(angle),0,scene.rig.boomLength);
    const offset=Math.hypot(x+along*Math.cos(angle),z-along*Math.sin(angle));
    const clearance=(1-smooth((offset-.115)/.16))*smooth((out.head.y-scene.rig.boomY+.27)/.18);
    const sink=Math.max(0,out.head.y-scene.rig.boomY+.135)*clearance;
    advance(out.head,0,-sink,0);
    advance(out.chest,0,-.69*sink,0);
    for(let i=0;i<2;i++){
      advance(out.shoulders[i],fore,rise-.69*sink,lean);
      out.elbows[i]=solve(out.shoulders[i],out.hands[i],body.shoulders[i],body.elbows[i],body.hands[i],true);
    }
    // Seated in light air the knees point across the cockpit, a hand apart,
    // over boots that stay where the physics has them. Straight hiking legs keep their line.
    const seated=(1-smooth((poseBlend-1.75)/.9))*(1-crossing);
    if(seated>0)for(let i=0;i<2;i++){
      const knee=global.SailingBoats.jointBetween(out.hips[i],out.feet[i],.47,.47,{x:0,y:1,z:-(Math.sign(body.side||side)||1)*.50});
      blendPoint(out.knees[i],knee,seated);
    }
    const turn=clamp((s.omega||0)*.34-(s.rudder||0)*.56,-.35,.35);
    out.lookYaw=Math.PI/2+turn*free+direction*move.look*crossing+.20*balance.trim*side;
    out.lookDown=(body.lookDown??.05)+stance.look*free+move.look*.4*crossing+
      .13*balance.brace+.17*balance.trim*free-clamp((s.pitchRate||0)*.21,-.13,.13);
    out.bootYaw=out.feet.map((_,i)=>side*(.26+.66*smooth((poseBlend-1)/2))+(i===0?.07:-.07));
    out.bootPitch=out.feet.map((_,i)=>{
      const swing=clamp((transfer-(i===0?.08:.51))/.40,0,1);
      return .22*Math.sin(Math.PI*2*swing)*crossing;
    });
    return global.TackLaserCrew?.refine(scene,out,body,s)??out;
  }

  function balance(previous,s,_dt,bow,station){
    if(previous&&s.time===previous.time&&previous.x===s.x&&previous.y===s.y)return previous;
    // Differentiate the velocity at this seat in world axes first. Turning
    // at constant speed still produces a lateral acceleration.
    const P=global.SailPhysics;
    const v=station?P.pointMotion(s,P.bodyOffset(s,station)):{x:s.vx,y:s.vy,z:s.heaveVelocity||0};
    const vx=v.x,vy=v.y,rise=v.z;
    if(!previous||s.time<previous.time||s.time-previous.time>.5||distance(previous,{x:s.x,y:s.y,z:0})>30){
      return {x:s.x,y:s.y,z:0,time:s.time,vx,vy,rise,sheet:s.sheet??0,hike:hikeDemand(s),fore:0,side:0,horizonRoll:0,compression:0,brace:0,trim:0};
    }
    if(s.time===previous.time)return previous;
    const step=s.time-previous.time,mix=1-Math.exp(-step*7);
    const ax=(vx-previous.vx)/step,ay=(vy-previous.vy)/step;
    const cos=Math.cos(s.theta),sin=Math.sin(s.theta);
    const lateral=clamp(ax*sin-ay*cos,-6,6);
    const forward=clamp(ax*cos+ay*sin,-5,5),vertical=clamp((rise-previous.rise)/step,-7,7);
    const fore=clamp(-.018*forward+.10*(s.pitchRate||0)+.05*Math.sin(s.pitch||0),-.095,.095);
    const side=clamp(-.11*(s.heelRate||0)-.049*Math.sin(s.heel||0)-.010*lateral,-.10,.10);
    const horizonRoll=clamp(-.56*(s.heel||0),-.36,.36);
    const compression=clamp(-.009*vertical,-.070,.025);
    const bowImpact=bow?smooth((bow.closing-.34)/1.35)*(1-smooth((Math.abs(bow.depth)-.08)/.29)):0;
    // The crew also feel the load through the deck when the stern or a foil
    // takes the initial impact before the bow touches.
    const brace=Math.max(bowImpact,smooth((vertical-1.8)/4.7)*smooth((-previous.rise-.12)/.75));
    const sheet=s.sheet??0,trim=smooth(Math.abs(sheet-previous.sheet)/(step*.44));
    return {x:s.x,y:s.y,z:0,time:s.time,vx,vy,rise,sheet,
      hike:previous.hike+(hikeDemand(s)-previous.hike)*(1-Math.exp(-step*2.6)),
      fore:previous.fore+(fore-previous.fore)*mix,side:previous.side+(side-previous.side)*mix,
      horizonRoll:previous.horizonRoll+(horizonRoll-previous.horizonRoll)*mix,
      compression:previous.compression+(compression-previous.compression)*mix,
      brace:previous.brace+(brace-previous.brace)*(1-Math.exp(-step*(brace>previous.brace?13:5))),
      trim:previous.trim+(trim-previous.trim)*(1-Math.exp(-step*(trim>previous.trim?8:2.4)))};
  }

  const solve=(root,end,restRoot,restJoint,restEnd,keepEnd=false)=>{
    const upper=distance(restRoot,restJoint),lower=distance(restJoint,restEnd);
    const length=distance(root,end);
    const desired=clamp(length,Math.abs(upper-lower)+.003,upper+lower-.003);
    if(length>1e-6&&desired!==length){
      if(keepEnd)blendPoint(root,end,1-desired/length);
      else blendPoint(end,root,1-desired/length);
    }
    const bend={x:restJoint.x-restRoot.x,y:restJoint.y-restRoot.y,z:restJoint.z-restRoot.z};
    return global.SailingBoats.jointBetween(root,end,upper,lower,bend);
  };

  function pose(scene,body,s,index,localBalance){
    if(!body||!s||s.capsized||s.recovering||body.overboard)return body?.sharedMotion&&s&&scene.laserDetailed&&global.TackLaserCrew?global.TackLaserCrew.adrift(scene,body,s):body;
    const out={...body};
    for(const key of ['pelvis','chest','head'])out[key]={...body[key]};
    for(const key of ['hips','knees','feet','shoulders','elbows','hands'])out[key]=body[key].map(point=>({...point}));

    const side=s.crewSideBlend??body.side??-1,sideRate=s.crewSideVelocity||0;
    const poseBlend=s.crewPoseBlend??body.degree??2,poseRate=s.crewPoseVelocity||0;
    const moving=clamp(Math.abs(sideRate)*1.6+Math.abs(poseRate)*.7,0,1);
    // The foiling crews stay in their own cockpits when the weight changes side.
    const crossing=body.facing===undefined?clamp(Math.abs(sideRate)*2.2,0,1):0;
    const duck=crossing*Math.pow(clamp(1-Math.abs(side),0,1),1.25);
    const direction=Math.sign(sideRate)||1,transfer=clamp((side*direction+1)*.5,0,1);
    const balance=localBalance||scene.crewBalance||{fore:0,side:clamp(-.11*(s.heelRate||0),-.08,.08),compression:0,brace:0,trim:0};
    out.horizonRoll=(balance.horizonRoll||0)*(1-.72*(body.duck||duck));
    if(body.sharedMotion&&scene.laserDetailed)return laserPose(scene,out,body,s,balance,transfer,crossing,side,direction,poseBlend);
    const professional=scene.isFoiler?.50:scene.isYacht?.68:1;
    const breath=Math.sin((s.time||0)*(1.77+index*.023)+index*1.37)*.007;
    const toward=clamp((s.crewPose??poseBlend)-poseBlend,-1,1);
    const anticipation=body.facing!==undefined?0:(crossing*.045*direction+toward*side*.035)*(1-duck*.7);
    const lean=balance.side*professional+anticipation;
    const reach=balance.fore*professional+.13*duck+balance.brace*.036;
    const settle=balance.compression*professional+breath+.034*moving*(1-duck)-.17*duck-balance.brace*.042*professional;
    if(body.sharedMotion){
      // Feet, seat and control hands stay with the physical stance. Shoulders
      // and elbows absorb the movement as the sailor watches the bow.
      const free=1-.76*(body.duck||0),rise=(balance.compression+breath-balance.brace*.084)*free;
      const lean=balance.side*free,fore=(balance.fore+.042*balance.brace)*free;
      advance(out.chest,fore,rise,lean);
      advance(out.head,fore*.93,rise+clamp((s.pitchRate||0)*.016,-.02,.02),lean*.65);
      for(let i=0;i<2;i++){
        advance(out.shoulders[i],fore,rise,lean);
        out.elbows[i]=solve(out.shoulders[i],out.hands[i],body.shoulders[i],body.elbows[i],body.hands[i],true);
      }
      const duck=body.duck||0;
      // The helm looks into the ongoing turn and checks the sheet when
      // hauling. During a transfer the head stays aligned with the crouch.
      const turn=clamp((s.omega||0)*.34-(s.rudder||0)*.56,-.35,.35);
      const transferLook=(body.lookYaw??Math.PI/2)-Math.PI/2;
      out.lookYaw=Math.PI/2+turn*free+transferLook*duck+.16*balance.trim*side;
      out.lookDown=(body.lookDown??.05)+.13*balance.brace+.17*balance.trim*free-clamp((s.pitchRate||0)*.21,-.13,.13);
      return out;
    }
    advance(out.chest,reach,settle,lean);
    advance(out.head,reach*1.3,settle-.07*duck,lean*1.22);

    const cockpit=scene.cockpitFor?.(),raised=s.spinnaker?.hoist||0;
    const hauled=index&&scene.model.racingYacht?smooth(10*raised*(1-raised)):0;
    for(let i=0;i<2;i++){
      advance(out.shoulders[i],reach,settle,lean);
      // Alternate plants during a cross-deck transfer. A hiked jolle keeps
      // both feet under the strap on the way out and back on the same side.
      const footProgress=clamp((transfer-(i===0?.08:.48)-.020*(index%3))/.40,0,1);
      const swing=Math.sin(Math.PI*footProgress)**2*crossing;
      const step=scene.isFoiler?.025:scene.isYacht?.095:.12;
      advance(out.feet[i],.036*swing,step*swing,direction*.12*swing);
      advance(out.hands[i],.10*duck,-.06*duck+balance.compression*.40,lean*.34);
    }

    const hold=(i,point,weight)=>{
      const shoulder=out.shoulders[i];
      const armLength=distance(body.shoulders[i],body.elbows[i])+distance(body.elbows[i],body.hands[i]);
      const reachable=1-smooth((distance(shoulder,point)-armLength+.025)/.12);
      blendPoint(out.hands[i],point,weight*reachable);
    };

    if(!scene.isYacht&&!scene.isFoiler){
      out.helmRelease=smooth(duck*1.28);
      const trim=clamp(s.sheet??.45,0,1);
      advance(out.hands[1],.085-.145*trim,trim*.033,-side*.035);
      if(cockpit&&out.helmRelease>0){
        hold(0,{x:out.pelvis.x-.27,y:scene.model.deckY+.075,z:side*(cockpit.halfWidth+.04)},out.helmRelease);
      }
      if(Math.abs(side)<.82&&scene.rig.boomY){
        const boom=s.boom||0,fore=-Math.cos(boom),cross=Math.sin(boom);
        const x=out.head.x-scene.mastX,z=out.head.z,along=clamp(x*fore+z*cross,0,scene.rig.boomLength);
        const clearance=Math.max(0,out.head.y-scene.rig.boomY+.17)*(1-smooth((Math.hypot(x-fore*along,z-cross*along)-.09)/.27));
        advance(out.head,0,-clearance,0);
        advance(out.chest,0,-clearance*.73,0);
        for(const shoulder of out.shoulders)advance(shoulder,0,-clearance*.73,0);
      }
    }else if(scene.isYacht&&index===0&&scene.helmWheel){
      const wheel=scene.helmWheel.position;
      const angle=side*1.12,radius=scene.helmWheel.userData.radius;
      hold(1,{x:wheel.x,y:wheel.y+Math.cos(angle)*radius,z:wheel.z+Math.sin(angle)*radius},1-duck);
    }else if(scene.model.id==='folkboat'&&index===0&&scene.racerTillerTip){
      // The Folkboat's helm has a hand on the end of the tiller.
      hold(1,scene.racerTillerTip,1-duck);
      if(cockpit)hold(0,{x:out.pelvis.x-.22,y:scene.model.deckY+.16,z:side*(cockpit.halfWidth+.04)},.6);
    }else if(scene.isYacht){
      const hoist=s.spinnaker?.hoist||0;
      const sail=index===1?s.sail?.jib:index===2&&hoist>0?s.sail?.spinnaker:s.sail?.main;
      const trim=clamp(sail?.trim??s.sheet??.45,0,1);
      const loading=4*hoist*(1-hoist),hoisting=hauled,work=index===1?.16:index===2?.095:.034;
      advance(out.hands[1],work*(1-trim*1.7)+loading*.14,loading*(index===1?.12:.045)-.045,-side*.07);
      if(cockpit)hold(0,{x:out.pelvis.x-.22,y:scene.model.deckY+.16,z:side*(cockpit.halfWidth+.04)},.6+loading*.28);
      const hauling=scene.winchWork,handle=index===1&&scene.winchHandles?.find(h=>h.side===Math.sign(side));
      if(handle&&hauling.haul>.02){
        // The trimmer leans over the winch and follows the handle round.
        const at=handle.mesh.position,turn=handle.mesh.rotation.y;
        hold(1,{x:at.x+.25*Math.cos(turn),y:at.y+.10,z:at.z-.25*Math.sin(turn)},smooth(hauling.haul*1.5));
      }
      if(hoisting>0){
        // Racer: one tails the halyard hand over hand, the other gathers cloth
        // and sheet. Both work close to the chest, whatever seat they have.
        const pull=(s.time||0)*8.5+index*1.3;
        for(let i=0;i<2;i++){
          const at=Math.sin(pull+i*Math.PI);
          hold(i,{x:out.chest.x+.30+.06*at,y:out.chest.y-.06+.20*at,z:out.chest.z-side*(.12+.05*at)+(i?.05:-.05)},hoisting);
        }
      }
    }else if(scene.isFoiler){
      // Wheel, crank or winch: both hands stay on what they hold.
      const grips=scene.foilingCrew?.[index]?.grips;
      if(grips){
        for(let i=0;i<2;i++)hold(i,grips[i],1);
      }else{
        // One hand braces at the thigh, the other works inboard as the rig
        // loads. The feet remain supported during steady flight.
        const knee=out.knees[0];
        hold(0,{x:knee.x-.04,y:knee.y+.07,z:knee.z},.52+.44*balance.brace);
        advance(out.hands[1],-.11*balance.trim,.04*balance.trim,-side*.045*balance.brace);
      }
    }

    const wire=scene.model.racingYacht||scene.model.wings?(1-hauled)*smooth(((body.degree??poseBlend)-2.05)/.6)*smooth((Math.abs(side)-.4)/.5):0;
    if(wire>0){
      // Going out and in, each has a hand on the trapeze handle, half an arm up the
      // wire from the hook: the helm the forward one, for the aft one steers.
      // Hanging still, they have their own work.
      const x=scene.mastX-out.pelvis.x,y=scene.rig.mastTop*.67-out.pelvis.y,z=-out.pelvis.z,reach=.44/Math.hypot(x,y,z);
      const grip={x:out.pelvis.x+x*reach,y:out.pelvis.y+y*reach,z:out.pelvis.z+z*reach},hands=scene.model.wireHands?.[index]||wireHands[index]||wireHands[2];
      const climbing=Math.max(smooth(Math.abs(poseRate)*1.4-.15),smooth(Math.abs(sideRate)*1.4-.15));
      wireReach(hands.aft,out,0,grip,wire);
      wireReach(hands.fore,out,1,grip,wire);
      wireReach('grip',out,index?0:1,grip,wire*climbing);
    }
    for(let i=0;i<2;i++){
      out.knees[i]=solve(out.hips[i],out.feet[i],body.hips[i],body.knees[i],body.feet[i]);
      out.elbows[i]=solve(out.shoulders[i],out.hands[i],body.shoulders[i],body.elbows[i],body.hands[i]);
    }
    const helm=scene.foilingCrew?.[index]?.wheel||(scene.isYacht&&index===0);
    const sight=helm?clamp((s.omega||0)*.34-(s.rudder||0)*.66,-.45,.45):
      (index%3-1)*.14+balance.trim*.24*side;
    out.lookYaw=Math.PI/2+(body.facing??0)+clamp(sight+sideRate*.30,-.65,.65);
    if(body.twist!==undefined){
      // Seated and turned, the head follows as far as a neck goes. The one with
      // the legs up looks along them. Boots point the way the body faces, and
      // stand with the toes up against the gunwale out on the wire.
      const faces=Math.PI/2+body.side*(Math.PI/2-body.turn);
      const eyes=mix(out.lookYaw,faces,body.rest||0);
      out.lookYaw=faces+clamp(eyes-faces,-1.2,1.2);
      out.bootYaw=[0,1].map(i=>(faces-Math.PI/2)*(1-crossing*.6)+(i?-.10:.10));
      out.bootPitch=[0,1].map(()=>1.15*Math.max(wire,body.rest||0)*(1-crossing));
    }
    out.lookDown=(body.lookLift??.05+(index%3)*.10)+.32*duck+.15*balance.brace+.12*balance.trim*Number(index%3===1)
      -clamp((s.pitchRate||0)*.25,-.13,.13);
    return scene.isYacht&&global.TackDeckCrew?global.TackDeckCrew.refine(scene,out,body,s,index):out;
  }

  global.SailingCrewMotion={pose,balance,hikeDemand,massCentre,clasp};
})(globalThis);
