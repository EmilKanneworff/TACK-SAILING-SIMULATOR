/* The Laser sailor in a tack and a gybe. Where the weight is comes from the
   physics (boats.js); this file only decides how he moves there.

   Seen on film from the stern of a Laser: he bends in under the boom with his
   face to the bow, and the hand on the tiller leads, down on the other side
   deck. He goes across bent over it, the after foot first, and sits down with
   that hand behind him. The sheet is hauled in with the other hand alone, up
   to the forehead, and only then do the hands change.
   Hands and feet are kept as right and left, so a hand never turns into the
   other one half way. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
  const point=(x,y,z)=>({x,y,z}),lerp=(a,b,t)=>point(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t)),away=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const plus=(a,b,k=1)=>point(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const unit=a=>{const l=Math.hypot(a.x,a.y,a.z)||1;return point(a.x/l,a.y/l,a.z/l);},cross=(a,b)=>point(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
  const R=0,L=1,SWAP=.75,PULL=.62,PURCHASE=3,TORSO=.49,NECK=.225,ARM=.622;
  // On the port side the right hand is aft, on the starboard side the left one.
  const aft=side=>side<0?R:L;
  // Turn about the back, as posePerson counts it, that has the front towards `t`.
  const axes=u=>{const k=1/(1+Math.max(-.98,u.y));return [point(1-u.x*u.x*k,-u.x,-u.x*u.z*k),point(-u.x*u.z*k,-u.z,1-u.z*u.z*k)];};
  const turned=(u,t)=>{const [x,z]=axes(u);return Math.atan2(dot(t,x),dot(t,z));},faces=(u,a)=>{const [x,z]=axes(u);return plus(plus(point(0,0,0),x,Math.sin(a)),z,Math.cos(a));};

  // One stroke on the sheet: the hand goes with the rope up to the chest, and
  // back down for a new hold while the other hand and the cleat keep it.
  function sheeting(own,scene,s,dt){
    const limit=Math.abs(s.sheetLoad?.limit??0),rope=PURCHASE*(scene.rig?.foot||2.7)*limit,was=own.rope;own.rope=rope;
    const speed=dt&&was!==undefined?clamp((was-rope)/dt,-6,6):0;own.hauls=dt?own.hauls+(speed-own.hauls)*(1-Math.exp(-dt*9)):0;
    const busy=smooth((Math.abs(own.hauls)-.12)/.5);own.busy=dt?own.busy+clamp(busy-own.busy,-2.4*dt,5*dt):0;
    own.stroke=(own.stroke+Math.abs(own.hauls)*dt/PULL)%1;
    // Three quarters of the stroke pull, one quarter goes back.
    const u=own.stroke,at=u<.72?u/.72:1-smooth((u-.72)/.28);return own.hauls<0?1-at:at;
  }
  // How far the boom is from a point, seen from above.
  function boomGap(scene,s,p){
    const angle=s.boom||0,x=p.x-scene.mastX,along=clamp(-x*Math.cos(angle)+p.z*Math.sin(angle),0,scene.rig.boomLength);
    return Math.hypot(x+along*Math.cos(angle),p.z-along*Math.sin(angle));
  }
  const follow=(own,key,to,dt,rate)=>own[key]=dt&&own[key]!==undefined?own[key]+(to-own[key])*(1-Math.exp(-dt*rate)):to;
  // How long since the last picture; nothing after a jump in time.
  function clock(own,s){const dt=own.time!==undefined&&s.time>own.time&&s.time-own.time<.25?s.time-own.time:0;own.time=s.time;return dt;}
  // The same moment once more, as in a pause: the physics may hand out a new copy.
  const again=(own,body,s,way)=>!!own.out&&own.way===way&&own.time===s?.time&&(own.body===body||['pelvis','chest','head'].every(k=>away(own.body[k],body[k])<1e-9));
  // From one way of moving to another, on board and in the water, he glides.
  const JOINTS=['hips','feet','shoulders','hands'],GLIDE=.40;
  function glide(own,out,way,dt){
    const put=(q,f)=>{for(const k of ['pelvis','chest','head'])f(q,k,k);for(const k of JOINTS)for(const i of [R,L])f(q[k],i,k+i);};
    if(!dt)own.fade=0;else if(own.way!==way&&own.shown){own.fade=1;own.off={};put(out,(q,i,key)=>{own.off[key]=plus(own.shown[key],q[i],-1);});own.offTwist=wrap(own.shown.twist-out.twist);}
    own.way=way;own.fade=Math.max(0,(own.fade||0)-dt/GLIDE);
    if(own.fade){
      const w=smooth(own.fade),bend=[R,L].map(k=>[plus(out.knees[k],lerp(out.hips[k],out.feet[k],.5),-1),plus(out.elbows[k],lerp(out.shoulders[k],out.hands[k],.5),-1)]);
      put(out,(q,i,key)=>{q[i]=plus(q[i],own.off[key],w);});out.twist+=own.offTwist*w;out.lookYaw+=own.offTwist*w;
      for(const k of [R,L]){out.knees[k]=global.SailingBoats.jointBetween(out.hips[k],out.feet[k],.47,.47,bend[k][0]);out.elbows[k]=global.SailingBoats.jointBetween(out.shoulders[k],out.hands[k],.32,.31,bend[k][1]);}
    }
    own.shown={twist:out.twist};put(out,(q,i,key)=>{own.shown[key]=q[i];});own.hands=out.hands.map(h=>({...h}));return own.out=out;
  }
  const state=scene=>scene.laserCrew??={hands:null,hauls:0,busy:0,stroke:0,helm:null,swap:1,sat:9};
  // In the water, on the daggerboard and on the way there the physics has him.
  // Which hand and foot is which is read off the way he is turned.
  function adrift(scene,body,s){
    const own=state(scene);if(again(own,body,s,'adrift'))return own.out;
    const dt=clock(own,s),u=unit(plus(body.chest,body.pelvis,-1)),along=unit(plus(body.shoulders[1],body.shoulders[0],-1)),mean=q=>lerp(q[0],q[1],.5);own.body=body;
    const reach=plus(plus(plus(mean(body.hands),mean(body.shoulders),-1),mean(body.knees)),body.pelvis,-1),fore=dot(cross(u,along),reach);
    if(!dt||own.fore===undefined||own.way!=='adrift')own.fore=fore>=0?1:0;else if(fore*(own.fore?1:-1)<-.12){own.fore=1-own.fore;own.way='turned';}
    const right=own.fore?along:point(-along.x,-along.y,-along.z),face=cross(u,right),leg=dot(plus(body.hips[0],body.hips[1],-1),right)>=0?0:1,out={...body};
    for(const k of ['pelvis','chest','head'])out[k]={...body[k]};
    for(const k of ['shoulders','elbows','hands'])out[k]=[body[k][own.fore],body[k][1-own.fore]].map(q=>({...q}));
    for(const k of ['hips','knees','feet'])out[k]=[body[k][leg],body[k][1-leg]].map(q=>({...q}));
    out.twist=turned(u,face);out.lookYaw=out.twist+clamp(wrap((body.lookYaw??Math.PI/2)-out.twist),-1.1,1.1);out.roles=own.fore?[1,0]:[0,1];out.adrift=true;
    out.bootYaw=[R,L].map(()=>Math.PI/2-out.twist);
    own.helm=own.to=null;own.swap=1;own.sat=9;return glide(own,out,'adrift',dt);
  }
  function refine(scene,out,body,s){
    const own=state(scene);if(again(own,body,s,'aboard'))return own.out;
    const dt=clock(own,s);own.body=body;
    const deckY=scene.model.deckY,sg=clamp(s.crewSideBlend??body.side??-1,-1,1),side=sg<0?-1:1,speed=s.crewSideVelocity||0,duck=follow(own,'duck',smooth(body.duck||0),dt,9);
    const middle=1-smooth((Math.abs(sg)-.12)/.80),lap=out.pelvis;
    // Sitting in the middle in light air he has his feet against the lee side,
    // and the knees up between.
    const light=1-smooth(((s.crewPoseBlend??2)-1)/.8),slots={knees:out.knees,feet:out.feet.map(q=>point(mix(q.x,lap.x+Math.sign(q.x-lap.x)*.17,light),q.y,q.z-sg*.25*light))};
    // Where he is going: over to the other side until he has got there.
    if(!dt||!own.to)own.to=-side;else if(Math.abs(speed)>.15)own.to=Math.sign(speed);else if((body.duck||0)<.05&&Math.abs(sg)>.9)own.to=-side;
    const to=own.to,landed=smooth((sg*to+.05)/.97),bent=duck*(1-landed);

    // Hips. He does not slide over on the seat: he gets up on his feet, bent
    // over, as soon as the boom has gone past.
    const room=follow(own,'room',smooth((boomGap(scene,s,out.pelvis)-.20)/.28),dt,8);
    out.pelvis=point(lap.x,lap.y+.135*(body.duck||0)*(1-.35*landed)+.25*middle*duck*room,lap.z+bent*(.13*side*(1-middle)-.06*to*middle));
    const up=unit(plus(out.chest,lap,-1)),sits=unit(point(up.x*(1-landed*duck),Math.cos(body.lean||0),Math.sin(body.lean||0)));
    // Bent over towards the bow and the new side, flatter as he gets up.
    const low=unit(point(mix(.66,.56,middle),mix(.46,.26,middle*room),to*mix(.50,.72,middle)));
    let u=unit(lerp(up,sits,landed*duck));u=unit(lerp(u,low,bent));
    // The chest faces inboard at rest, forward on the way.
    const yaw=-Math.PI/2*Math.sin(Math.PI/2*sg)*(1-.45*bent*(1-middle)),fx=Math.cos(yaw),fz=Math.sin(yaw);
    // Up on the side deck the chest is turned a little towards the bow.
    const top=yaw*(1-.27*(1-middle)*(1-bent)*(1-.5*smooth((s.crewPoseBlend??2)-2)));
    const front=point(Math.cos(top),0,Math.sin(top)),aimed=turned(u,front),twist=dt&&own.turn!==undefined?own.turn+wrap(aimed-own.turn)*(1-Math.exp(-dt*11)):aimed,face=faces(u,twist),right=unit(cross(face,u));
    own.turn=twist;
    const chest=lerp(plus(out.pelvis,u,away(out.chest,lap)),plus(out.pelvis,u,TORSO),Math.max(bent,landed*duck));
    // Eyes on the bow and the new side, as far as a neck goes.
    const gaze=unit(point(.90,-.16,to*.32)),flat=plus(gaze,u,-dot(gaze,u)),nod=clamp(-Math.asin(clamp(dot(gaze,u),-1,1)),-.95,.4);
    const seen=clamp(wrap((out.lookYaw??Math.PI/2)-twist),-1.25,1.25),aim=clamp(wrap(turned(u,flat)-twist),-1.1,1.1),down=mix(out.lookDown||0,nod,Math.max(bent,landed*duck*.6));
    out.lookYaw=twist+mix(seen,aim,bent);out.lookDown=down;
    const neck=unit(plus(point(u.x*Math.cos(down),u.y*Math.cos(down),u.z*Math.cos(down)),unit(flat),Math.sin(down)));
    const head=lerp(plus(chest,plus(out.head,out.chest,-1)),plus(plus(chest,u,.075),neck,NECK-.075),Math.max(bent,landed*duck));
    // Under the boom with the cap as well.
    const under=(1-smooth((boomGap(scene,s,head)-.115)/.16))*Math.max(0,head.y-scene.rig.boomY+.135)*duck;head.y-=under;chest.y-=.69*under;
    out.chest=chest;out.head=head;

    // Legs. In the physics the fore one is first; on the port side that is the left.
    const gone=(sg+1)/2,feet=[],hips=[],knees=[],w=smooth(middle*1.6);
    if(Math.abs(speed)>.15||!own.going)own.going=Math.sign(speed)||1;
    for(const k of [R,L]){
      // The after foot goes first, whichever way he goes.
      const m=k===R?1:-1,starts=own.going>0?k===R:k===L,way=own.going>0?gone:1-gone,p=smooth((way-(starts?.06:.50))/.42),share=own.going>0?p:1-p;
      // share: 0 where the foot stands on the port side, 1 on the starboard side.
      const port=k===R?1:0,here=lerp(slots.feet[port],slots.feet[1-port],share),lift=Math.sin(Math.PI*p);
      feet[k]=point(here.x,here.y+.09*lift*lift,here.z+m*.11*w);
      hips[k]=point(out.pelvis.x-fz*m*mix(.18,.12,middle),out.pelvis.y,out.pelvis.z+fx*m*mix(.18,.12,middle));
      // Bent low on the side deck the knees come up in front of him, on the way
      // across they point forward.
      const seat=slots.knees[sg<0?port:1-port],bend=global.SailingBoats.jointBetween(hips[k],feet[k],.47,.47,point(.95*fx,mix(.75,.30,middle),.95*fz)),free=Math.max(smooth(middle*2.2),duck*(1-landed)),stand=lerp(hips[k],feet[k],.5);
      const rest=lerp(plus(seat,stand,-1),point(.16*fx+.05*m*fz,.42,.24*fz),Math.max(light,smooth(Math.abs(speed)*1.6)));
      knees[k]=global.SailingBoats.jointBetween(hips[k],feet[k],.47,.47,lerp(rest,plus(bend,stand,-1),free));
    }
    const shoulders=[R,L].map(k=>plus(plus(chest,right,(k===R?1:-1)*.18),u,-.035));

    // Hands. Two jobs: the tiller extension aft, the sheet in front.
    const tiller=out.hands[0],sheet=out.hands[1];
    if(own.helm===null||own.helm===undefined||!dt){own.helm=aft(side);own.swap=1;own.sat=9;}
    const seated=Math.abs(sg)>.94&&duck<.35&&own.helm!==aft(side);own.sat=seated?Math.min(9,own.sat+dt):own.swap<1?own.sat:0;
    // He sheets in first, and has a moment to spare for it.
    if(own.swap>=1&&seated&&(own.sat>.7&&own.busy<.3||own.sat>1.6))own.swap=0;
    if(own.swap<1){own.swap=Math.min(1,own.swap+dt/SWAP);if(own.swap>=1)own.helm=aft(side);}
    const old=own.helm,next=1-old,v=own.swap<1?own.swap:0,crossed=old===aft(side)?0:1;
    // The hand on the tiller goes over first, down on the other side deck, and
    // stays there until it is behind him.
    const over=point(lap.x-.12,deckY+.10,to*mix(.32,.60,middle)),behind=point(lap.x-.16,Math.max(deckY+.07,lap.y+.02),clamp(lap.z+.15*side,-.60,.60));
    const steers=lerp(lerp(tiller,over,Math.max(bent,crossed*middle)),behind,crossed*(1-middle)),goal=[];
    const stroke=sheeting(own,scene,s,dt),lead=scene.sheetLead.position,from=lerp(sheet,lead,.46/Math.max(.46,away(sheet,lead)));
    // Alone on the sheet the hand goes all the way up to the forehead.
    const alone=crossed*(1-middle)*(1-smooth(v*3)),chin=plus(plus(sheet,point(-.05,.10,0)),plus(plus(head,front,.20),plus(sheet,point(-.05,.10,0)),-1),alone*.9);
    const hauled=lerp(sheet,lerp(from,chin,stroke),Math.max(own.busy,alone*.35)*(1-middle)*(1-bent)*.9);
    const knee=point(lap.x+.30,deckY+.13,lap.z*.6+to*.10);
    // First the sheet hand takes the extension as well, then the other one lets
    // go, comes round in front and gets the sheet.
    const meets=lerp(plus(behind,point(.10,.10,-.12*side)),tiller,smooth((v-.52)/.36)),round=point(lap.x+.05,lap.y+.30,lap.z-.30*side);
    goal[next]=v?lerp(hauled,meets,smooth(v/.42)):lerp(hauled,knee,Math.max(bent,middle*duck));
    goal[old]=v<.5?steers:lerp(lerp(behind,round,smooth((v-.5)/.28)),hauled,smooth((v-.70)/.30));
    own.hold=v<.46?old:next;own.mains=v<.86?next:old;
    // The rope and the extension go from hand to hand, they do not jump.
    const reach=[],elbows=[],hands=[];
    for(const k of [R,L]){
      const o=shoulders[k],l=away(o,goal[k])||1;let h=lerp(o,goal[k],Math.min(1,ARM/l));
      if(own.hands&&dt){const d=away(own.hands[k],h),most=4.5*dt;if(d>most)h=lerp(own.hands[k],h,most/d);const q=away(o,h);if(q>ARM)h=lerp(o,h,ARM/q);}
      const m=k===R?1:-1,rear=k===old?crossed*(1-middle)*(1-smooth((v-.45)/.35)):0,hang=clamp((o.y-h.y)/(away(o,h)||1),0,1),out2=lerp(plus(point(right.x*m*.55,-.95*(1-hang)-.05,right.z*m*.55),face,-.10-.60*hang),point(-1,-.1,.25*side),k===old?Math.max(rear,bent*(1-crossed*(1-middle))):0);
      hands[k]=h;reach[k]=Math.max(0,l-ARM);
      // Elbows hang down and a little out, and point aft when the hand is behind.
      elbows[k]=global.SailingBoats.jointBetween(o,h,.32,.31,out2);
    }
    out.feet=feet;out.hips=hips;out.knees=knees;out.shoulders=shoulders;out.hands=hands;out.elbows=elbows;
    out.twist=twist;out.roles=[own.hold,own.mains];out.reach=reach;out.helmRelease=0;
    // Boots point where the knees go.
    out.bootYaw=[R,L].map(k=>-yaw*.55+(k===R?-.07:.07));
    return glide(own,out,'aboard',dt);
  }
  // The hands close round what they hold: the extension first, then the sheet.
  function grasp(scene,body,ends){
    if(body.adrift)return null;
    const clasp=global.SailingCrewMotion.clasp;body.knuckles=[];
    return ends.map((from,i)=>{
      const k=body.roles[i],to=body.hands[k],along=scene.V(to.x,to.y,to.z).sub(from).normalize();
      const q=clasp(to,body.elbows[k],along,(k===R?-1:1)*(i?-1:1));if(!i||!body.knuckles[k])body.knuckles[k]=q.knuckles;
      return scene.V(q.bar.x,q.bar.y,q.bar.z).addScaledVector(along,i?0:.09);
    });
  }
  global.TackLaserCrew={refine,adrift,grasp,SWAP};
})(globalThis);
