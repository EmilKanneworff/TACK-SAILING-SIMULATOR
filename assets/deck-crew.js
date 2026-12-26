/* How the crew of a keelboat move about the boat. The physics says where
   their weight is; here each of them gets there at a human pace, stooped under
   the boom, with feet that step and hands that hold something. What belongs to
   one boat is in KINDS: the open racer here, the cruiser in cruiser-crew.js. */
(function (global) {
  'use strict';

  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
  const point=(x,y,z)=>({x,y,z}),lerp=(a,b,t)=>point(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t));
  const cross=(a,b)=>point(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
  const unit=p=>{const n=Math.hypot(p.x,p.y,p.z)||1;return point(p.x/n,p.y/n,p.z/n);};
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

  // Places a second. Between the wire and the rail lie 1.3 m and between the
  // rail and the middle .9 m, so nobody goes faster than about 2.7 m/s.
  const RACER={wire:1.1,deck:1.55,side:2.6,push:14,turn:6.5,spin:42};
  // Who does what when there is time to sit: which knee is down in the middle,
  // and where the two hands are on the rail.
  const HABIT=[
    {knee:-1,rail:['helm','thigh'],wire:[null,'thigh']},
    {knee:1,rail:['deck','sheet'],wire:['belly','sheet']},
    {knee:-1,rail:['knee','knee'],wire:['grip','thigh']},
    {knee:1,rail:['thigh','deck'],wire:['thigh','hook']}
  ];
  // What each looks at in turn: across the boat (to windward positive) and up.
  const VIEWS=[
    [[.05,.02],[-.10,.30],[.05,.02],[.55,.02],[-.30,-.05]],
    [[-.25,.32],[.10,.02],[-.25,.40],[-.45,-.12]],
    [[-.30,.22],[.05,0],[.50,.03],[-.40,-.10]],
    [[.10,.02],[.62,.04],[.10,.02],[-.20,.30],[.80,0]]
  ];
  const KITE=[[-.30,.42],[-.30,.42],[.05,.05],[-.34,.48]];

  const KINDS={};

  function approach(o,key,target,most,push,dt){
    const rate=key+'Rate',left=target-o[key];
    // Slow down in time to stop there.
    const want=Math.sign(left)*Math.min(most,Math.sqrt(2*push*.55*Math.abs(left)),Math.abs(left)/Math.max(dt,1e-4));
    o[rate]=clamp(want,(o[rate]||0)-push*dt,(o[rate]||0)+push*dt);
    if(Math.abs(o[rate]*dt)>=Math.abs(left)&&Math.sign(o[rate])===Math.sign(left)){o[key]=target;o[rate]=0;}
    else o[key]+=o[rate]*dt;
  }
  // The same way to face, as the angle closest to another.
  const near=(a,b)=>b+Math.atan2(Math.sin(a-b),Math.cos(a-b));
  // Facing in over the boat: 0 is the bow, positive to port. On the way across
  // they all turn by the bow, so no two heads meet.
  const inboard=(q,angle=Math.PI/2-(q.turn||0))=>q.side<0?-angle:angle;
  const port=own=>Math.sin(own.face)>=0;

  // The state with a few numbers of one's own. It may be a frozen picture.
  const besides=(s,values)=>Object.create(s,Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value,enumerable:true}])));

  // The four as they are seen: on their way to where the physics has them.
  function follow(scene,s,body){
    const kind=KINDS[scene.model.id];if(!kind)return body;
    const all=body.members,crew=scene.deckCrew,PACE=kind.pace;
    // A pause stands still, and a small correction from the net moves nobody.
    const gone=crew?s.time-crew.time:NaN,dt=Math.max(0,gone);
    if(!(Math.abs(gone)<=.5)||crew.people.length!==all.length||s.capsized||s.recovering){
      scene.deckCrew={time:s.time,people:all.map(q=>({degree:q.degree,degreeRate:0,side:q.side,sideRate:0,face:inboard(q),faceRate:0,kneel:q.degree<1.05?1:0,feet:null}))};
      return body;
    }
    crew.time=s.time;
    let there=true;
    const members=all.map((q,i)=>{
      const own=crew.people[i];
      // Whoever has a job in hand finishes it first.
      const to=kind.errand?.(scene,s,q,i)||q;
      approach(own,'degree',to.degree,own.degree>2?PACE.wire:PACE.deck,PACE.push,dt);
      approach(own,'side',to.side,PACE.side,PACE.push*1.6,dt);
      // Turned round on the way out: nobody goes past the last place there is.
      for(const [key,low,high] of [['degree',1,3],['side',-1,1]]){
        const at=clamp(own[key],Math.min(low,q[key]),Math.max(high,q[key]));
        if(at!==own[key]){own[key]=at;own[key+'Rate']=0;}
      }
      const still=own.degree===q.degree&&own.side===q.side;
      if(still)return q;
      there=false;
      return global.SailingBoats.crewPose(s.boatId,own.degree,own.side,0,scene.model.crewOffsets[i],true,besides(s,{seatDegree:own.degree,seatSide:own.side}));
    });
    // Steps, turns and knees go by the same clock.
    crew.dt=dt;
    return there?body:{...body,members};
  }
  // The state each of them is animated from: their own place and pace.
  function own(scene,s,index){
    const o=scene.deckCrew?.people[index];
    if(!o||s.capsized||s.recovering)return s;
    return besides(s,{crewPoseBlend:o.degree,crewPoseVelocity:o.degreeRate,crewSideBlend:o.side,crewSideVelocity:0});
  }

  const roomy=room=>(x,z)=>point(clamp(x,room.minX+.12,room.maxX-.14),0,clamp(z,.10-room.halfWidth,room.halfWidth-.10));
  // inside: where a foot may stand, and how high it is there above the floor.
  function step(own,home,right,dt,hurry,inside,over=()=>.10){
    // home: where the feet belong under the body. One foot at a time.
    const ideal=[-1,1].map(h=>inside(home.x+right.x*.15*h,home.z+right.z*.15*h));
    if(!own.feet)own.feet=ideal.map(p=>({at:{...p},from:p,to:p,t:1}));
    own.feet.forEach((foot,i)=>{
      const other=own.feet[1-i],off=Math.hypot(foot.to.x-ideal[i].x,foot.to.z-ideal[i].z);
      if(foot.t>=1&&other.t>=.55&&off>.16&&off>=Math.hypot(other.to.x-ideal[1-i].x,other.to.z-ideal[1-i].z)-.05){foot.from={...foot.at};foot.t=0;}
      if(foot.t<1){
        // Swing to a little beyond where the body is now, for it moves on.
        // Once well on its way it does not change its mind about the ground.
        const to=inside(ideal[i].x+own.vx*.10,ideal[i].z+own.vz*.10);
        if(foot.t<.12||gap(to,foot.to)<.10)foot.to=to;
        foot.t=Math.min(1,foot.t+dt/mix(.32,.20,hurry)/clamp(gap(foot.from,foot.to)/.5,1,1.9));
        const u=smooth(foot.t);foot.at=point(mix(foot.from.x,foot.to.x,u),mix(foot.from.y,foot.to.y,u)+over(foot.from,foot.to)*Math.sin(Math.PI*foot.t),mix(foot.from.z,foot.to.z,u));
      }
    });
    return own.feet.map(f=>f.at);
  }

  // Bent under the boom, or down on one knee: the whole body from where it
  // stands, which way it faces and how far it is bent.
  function stoop(scene,s,body,own,index,dt){
    const m=scene.model,floor=m.cockpit.floorY,k=smooth(own.kneel),habit=HABIT[index];
    const ahead=point(Math.cos(own.face),0,-Math.sin(own.face)),right=point(Math.sin(own.face),0,Math.cos(own.face));
    const pace=Math.hypot(own.vx,own.vz),hurry=smooth(pace/1.6);
    // The helmsman passes in front of the tiller, not through it.
    const middle=point(body.cg.x+(index?0:.36),0,body.cg.z);
    const feetNow=step(own,middle,right,dt,hurry,roomy(m.cockpit));
    const stride=own.feet[0].t<1?Math.sin(Math.PI*own.feet[0].t):own.feet[1].t<1?-Math.sin(Math.PI*own.feet[1].t):0;
    const bend=mix(1.18,.30,k),hip=floor+mix(.52,.29,k)+.018*Math.abs(stride)*(1-k);
    const along=(p,a,u,r=0)=>point(p.x+ahead.x*a+right.x*r,p.y+u,p.z+ahead.z*a+right.z*r);
    const pelvis=point(middle.x,hip,middle.z),chest=along(pelvis,.49*Math.sin(bend),.49*Math.cos(bend)),neck=bend*mix(.62,.7,k),head=along(chest,.225*Math.sin(neck),.225*Math.cos(neck));
    const hips=[-1,1].map(h=>along(pelvis,0,0,.13*h)),shoulders=[-1,1].map(h=>along(chest,-.03+.05*stride*h*(1-k),-.03,.18*h));
    // Knees: the one goes to the floor, the other stays up in front.
    const down=habit.knee*(port(own)?1:-1);
    const feet=[-1,1].map((h,i)=>{
      const f=feetNow[i],walk=point(f.x,floor+.09+f.y,f.z),rest=h===down?along(pelvis,-.09,.135-(pelvis.y-floor),.13*h):along(pelvis,.40,.09-(pelvis.y-floor),.17*h);
      return lerp(walk,rest,k);
    });
    const kneePole=[-1,1].map(h=>{const v=unit(point(ahead.x+right.x*.22*h,mix(.35,h===down?-.34:1.1,k),ahead.z+right.z*.22*h));return v;});
    // Arms hang in front and swing against the legs.
    const hands=[-1,1].map(h=>lerp(along(shoulders[h<0?0:1],.24-.10*stride*h,-.40,.05*h),along(shoulders[h<0?0:1],.33,-.33,-.03*h),k));
    const palms=[-1,1].map(h=>unit(point(-right.x*h*.6,-.5,-right.z*h*.6)));
    const c=m.cockpit;
    hands.forEach((hand,i)=>{
      // A hand on the side of the cockpit whenever it is within reach.
      const at=shoulders[i],z=Math.sign(at.z||1)*(c.halfWidth+.045),to=point(clamp(at.x+ahead.x*.12,c.minX,c.maxX),m.deckY+.035,z);
      const take=smooth((.60-gap(at,to))/.14)*(1-k);
      hands[i]=lerp(hand,to,take);palms[i]=unit(lerp(palms[i],point(0,-1,0),take));
    });
    if(index===0){
      // Both hands on the extension as it changes hands behind the turn.
      const tip=scene.racerTillerTip,turning=1-smooth((Math.abs(own.face)-.35)/.6);
      if(tip)[-1,1].forEach((h,i)=>{
        const steers=(port(own)?-1:1)===h,front=along(chest,.22,-.30),hold=lerp(front,tip,clamp(.34/(gap(front,tip)||1),0,.5));
        const to=point(hold.x+right.x*.05*h,hold.y+.02,hold.z+right.z*.05*h);
        hands[i]=lerp(hands[i],to,steers?1:turning);
      });
    }
    // On all fours the knee rests on the deck and the hand on the thigh.
    if(k>0&&index)[-1,1].forEach((h,i)=>{
      const knee=along(pelvis,.36,h===down?-.02:.17,.15*h);
      if(h!==down){hands[i]=lerp(hands[i],along(knee,-.05,.10),k);palms[i]=unit(lerp(palms[i],point(0,-1,0),k));}
    });
    const q={pelvis,chest,head,hips,shoulders,feet,hands};
    q.knees=[0,1].map(i=>global.SailingBoats.jointBetween(q.hips[i],q.feet[i],.47,.47,kneePole[i]));
    q.elbows=[0,1].map(i=>elbow(q.shoulders[i],q.hands[i],ahead,right,i?1:-1));
    // The weight stays where the physics has it.
    const cg=global.SailingCrewMotion.massCentre(q),dx=middle.x-cg.x,dz=middle.z-cg.z;
    for(const p of [pelvis,chest,head,...hips,...shoulders]){p.x+=dx;p.z+=dz;}
    q.kneePole=kneePole;q.palms=palms;q.ahead=ahead;q.right=right;q.bend=bend;q.kneeDown=down;
    return q;
  }
  // With the hand close to the shoulder the elbow hangs straight down.
  const elbow=(a,b,ahead,right,h)=>{
    const out=smooth((gap(a,b)-.12)/.22);
    return global.SailingBoats.jointBetween(a,b,.32,.31,point((-ahead.x*.55+right.x*.45*h)*out,-.7,(-ahead.z*.55+right.z*.45*h)*out));
  };

  // Keep a hand or a foot at the length of the limb.
  const within=(root,end,most)=>{const d=gap(root,end);return d>most?lerp(root,end,most/d):end;};

  // And a hand in front of its shoulder, never on it.
  function clear(root,end,ahead,least){
    const v=point(end.x-root.x,end.y-root.y,end.z-root.z),n=v.x*v.x+v.y*v.y+v.z*v.z;
    if(n>=least*least)return end;
    const b=v.x*ahead.x+v.y*ahead.y+v.z*ahead.z,k=-b+Math.sqrt(b*b+least*least-n);
    return point(end.x+ahead.x*k,end.y+ahead.y*k,end.z+ahead.z*k);
  }
  // An elbow swings round the arm; it does not jump from one side to the other.
  function swing(last,want,arm,dt,pace=9){
    const flat=v=>{const n=v.x*arm.x+v.y*arm.y+v.z*arm.z;return point(v.x-arm.x*n,v.y-arm.y*n,v.z-arm.z*n);};
    const a=flat(last),b=flat(want);
    if(Math.hypot(a.x,a.y,a.z)<.05||Math.hypot(b.x,b.y,b.z)<1e-5)return last;
    const u=unit(a),v=unit(b),n=cross(u,v),angle=Math.atan2(n.x*arm.x+n.y*arm.y+n.z*arm.z,u.x*v.x+u.y*v.y+u.z*v.z);
    const turn=clamp(angle*(1-Math.exp(-dt*pace*1.6)),-pace*dt,pace*dt),w=cross(arm,u),co=Math.cos(turn),si=Math.sin(turn);
    return point(u.x*co+w.x*si,u.y*co+w.y*si,u.z*co+w.z*si);
  }

  // In a tack nobody waits on the rail for the boom: they come in a second
  // before the bow is through the wind, and do not go back out on the old side.
  function errand(scene,s,q,index){
    const crew=scene.deckCrew,own=crew.people[index],twa=s.wind?.twa||0,up=-(s.omega||0)*Math.sign(twa);
    if(up>.07&&Math.abs(twa)<up*1.25)crew.came=s.time;
    // Out again once well over on the other side.
    const lee=q.side*twa<0,over=own.side*q.side<.5;
    return q.degree>1.1&&(crew.came===s.time||(lee||over)&&s.time-crew.came<(over?5:2.5))?{degree:1.1,side:q.side}:null;
  }

  // What a racing sailor is about: down on one knee when it is quiet, on their
  // feet inside, and seated out by the rail once they have turned round.
  function mind(scene,s,body,own,index,dt){
    const d=body.degree,side=body.side<0?-1:1;
    const still=Math.abs(own.degreeRate)<.03&&Math.abs(own.sideRate)<.03&&d<1.12&&Math.abs(body.side)>.97;
    own.wait=still?(own.wait||0)+dt:0;
    approach(own,'kneel',own.wait>.9?1:0,own.wait>.9?1.5:3.2,9,dt);
    const transit=1-own.kneel,stance=index===3?1.6:Math.PI/2-(body.turn||0);
    // The foremost has the wall of the cockpit in front, and kneels sideways.
    const aim=inboard(body,d<1.98?mix(stance,1.2,transit):Math.PI/2-(body.turn||0));
    approach(own,'face',aim,RACER.turn,RACER.spin,dt);
    // Inside they are on their feet; out by the rail they sit. Nobody sits
    // down before he has turned round.
    const turned=smooth((Math.sin(own.face)*side-.35)/.45);
    const stand=Math.max(1-smooth((d-1.15)/.78),1-smooth((Math.abs(body.side)-.58)/.36),(1-turned)*(1-smooth((d-2.05)/.2)));
    return stand;
  }

  function refine(scene,out,body,s,index){
    const crew=scene.deckCrew,own=crew?.people[index],kind=KINDS[scene.model.id];
    if(!own||!kind)return out;
    const dt=crew.dt||0,side=body.side<0?-1:1,d=body.degree;
    const cg=body.cg;
    if(own.cx===undefined)own.vx=own.vz=0;
    else if(dt){own.vx=mix(own.vx,(cg.x-own.cx)/dt,1-Math.exp(-dt*12));own.vz=mix(own.vz,(cg.z-own.cz)/dt,1-Math.exp(-dt*12));}
    own.cx=cg.x;own.cz=cg.z;
    const stand=kind.mind(scene,s,body,own,index,dt);
    if(own.up===undefined)own.up=stand;else approach(own,'up',stand,4.6,46,dt);
    const up=own.up;
    if(up>0){
      const q=kind.stoop(scene,s,body,own,index,dt),leg=port(own)?[1,0]:[0,1],arm=port(own)?[0,1]:[1,0];
      for(const key of ['pelvis','chest','head'])out[key]=lerp(out[key],q[key],up);
      for(const [key,which] of [['hips',leg],['feet',leg],['shoulders',arm],['hands',arm]])out[key]=out[key].map((p,l)=>lerp(p,q[key][which[l]],up));
      out.feet=out.feet.map((p,l)=>within(out.hips[l],p,.935));out.hands=out.hands.map((p,l)=>within(out.shoulders[l],p,.625));
      const pole=(from,joint,to)=>{const a=lerp(from,to,.5);return point(joint.x-a.x,joint.y-a.y,joint.z-a.z);};
      out.knees=out.hips.map((p,l)=>global.SailingBoats.jointBetween(p,out.feet[l],.47,.47,lerp(unit(pole(body.hips[l],body.knees[l],body.feet[l])),q.kneePole[leg[l]],up)));
      out.elbows=out.shoulders.map((p,l)=>elbow(p,out.hands[l],q.ahead,q.right,arm[l]?1:-1));
      out.twist=mix(body.twist||0,near(own.face-body.side*Math.PI/2,body.twist||0),up);
      const kneel=smooth(own.kneel);
      out.bootYaw=out.bootYaw.map((v,l)=>mix(v,near(own.face,v)+(leg[l]?-.12:.12),up));
      out.bootPitch=out.bootPitch.map((v,l)=>{const h=leg[l]?1:-1,foot=own.feet[leg[l]];return mix(v,mix(foot.t<1?-.35*Math.sin(Math.PI*2*foot.t):0,h===q.kneeDown?-1.2:0,kneel),up);});
      // On the way the eyes go before the feet, and forward when there is time.
      const eyes=near(own.face,0);
      out.lookYaw=mix(out.lookYaw,near(Math.PI/2+eyes-Math.sign(eyes)*Math.min(1.1,Math.abs(eyes)*mix(.25,.5,kneel)),out.lookYaw),up);
      out.lookDown=mix(out.lookDown,-.62*q.bend+.18*(1-kneel),up);
      out.horizonRoll=(out.horizonRoll||0)*(1-.6*up);
      own.palms=arm.map(h=>q.palms[h]);own.bars=q.bars?arm.map(h=>q.bars[h]):null;
    }else own.feet=own.bars=null;
    settle(scene,out,body,s,index,own,up,side,dt,kind);
    return out;
  }

  // On the rail and on the wire: a hand rests on something or holds it.
  function settle(scene,out,body,s,index,own,up,side,dt,kind){
    const m=scene.model,c=m.cockpit,habit=kind.habit[index],d=body.degree;
    const wire=smooth((d-2.05)/.6),rail=(1-up)*(1-wire);
    const climbing=smooth(Math.abs(own.degreeRate||0)*1.8-.25)*smooth((d-2.02)/.25);
    const palms=[own.palms?.[0],own.palms?.[1]].map(p=>p&&up>0?p:null),axis=[0,1].map(i=>up>.5&&own.bars?.[i]||null);
    const thigh=(i,far)=>{
      // The hand lies on the thigh of its own side: the aft one has the aft leg.
      const l=1-i,hip=out.hips[l],knee=out.knees[l],along=unit(point(knee.x-hip.x,knee.y-hip.y,knee.z-hip.z));
      const up=unit(cross(cross(along,point(0,1,0)),along)),at=lerp(hip,knee,far);
      return {at:point(at.x+up.x*.105,at.y+up.y*.105,at.z+up.z*.105),palm:point(-up.x,-up.y,-up.z)};
    };
    const back=unit(point(out.chest.x-out.pelvis.x,out.chest.y-out.pelvis.y,out.chest.z-out.pelvis.z));
    const front=unit(cross(cross(back,point(0,1,0)),back)),belly=(a,o,x)=>point(out.pelvis.x+back.x*a+front.x*o+x,out.pelvis.y+back.y*a+front.y*o,out.pelvis.z+back.z*a+front.z*o);
    const lead=point(c.maxX-.40,m.deckY+.06,scene.travellerZ||0);
    const places={
      thigh:i=>thigh(i,.50),knee:i=>thigh(i,.80),
      deck:i=>({at:point(out.pelvis.x+(i?.30:-.30),m.deckY+.035,side*Math.min(c.halfWidth+.10,Math.abs(out.pelvis.z)+.06)),palm:point(0,-1,0)}),
      sheet:()=>{const at=d>2.3?belly(.20,.20,.05):belly(.14,.27,.10);return {at,axis:unit(point(at.x-lead.x,at.y-lead.y,at.z-lead.z))};},
      belly:()=>({at:belly(.30,.21,-.04),palm:point(-front.x,-front.y,-front.z)}),
      hook:()=>({at:belly(.05,.17,.05),palm:point(-front.x,-front.y,-front.z)}),
      ...kind.places?.({scene,out,s,own,index,side,belly}),
      grip:()=>{const x=scene.mastX-out.pelvis.x,y=scene.rig.mastTop*.67-out.pelvis.y,z=-out.pelvis.z,n=Math.hypot(x,y,z),r=.44/n;return {at:point(out.pelvis.x+x*r,out.pelvis.y+y*r,out.pelvis.z+z*r),axis:point(x/n,y/n,z/n)};}
    };
    const put=(i,what,amount)=>{
      if(!what||what==='helm'||amount<=.001)return;
      const {at,palm,axis:bar}=places[what](i),reach=within(out.shoulders[i],at,.625);
      out.hands[i]=lerp(out.hands[i],reach,amount);
      if(amount>.5){palms[i]=palm||null;axis[i]=bar||null;}
    };
    const busy=scene.winchWork?.haul||0,raising=s.spinnaker?.hoist||0,hauled=smooth(10*raising*(1-raising));
    for(let i=0;i<2;i++){
      const works=(index===1&&i===1?smooth(busy*1.5):0),free=(1-works)*(index?1-hauled:1);
      put(i,habit.rail[i],rail*free);
      put(i,habit.wire[i],wire*(1-climbing));
      if(kind.climbs&&!(index===0&&i===0))put(i,'grip',climbing*(index||i?1:0)*(index===0||i===0||climbing>.5?1:0));
    }
    // Feet go over the edge of the cockpit one after the other, not through it.
    const u=d-2;
    if(kind.climbs&&u>0&&u<1)out.feet.forEach((p,l)=>{p.y+=.24*Math.sin(Math.PI*clamp(u*1.35-(l?0:.35),0,1));});
    const pole=(l,a,b,e)=>{const n=lerp(a,e,.5);return point(b.x-n.x,b.y-n.y,b.z-n.z);};
    duck(scene,out,s,own,dt);
    // The cockpit ends in a wall, and no foot goes through it.
    for(const p of out.feet)p.x-=Math.max(0,p.x-c.maxX+.13)*smooth((m.deckY+.05-p.y)/.16)*smooth((c.halfWidth+.05-Math.abs(p.z))/.2);
    // Nor a hand through the deck round it.
    out.hands.forEach(p=>{
      if(kind.ground){p.y=Math.max(p.y,kind.ground(p)+.045);return;}
      const deck=Math.max(smooth((p.x-c.maxX+.06)/.12),smooth((Math.abs(p.z)-c.halfWidth+.04)/.10))*(1-smooth((Math.abs(p.z)-m.beam*.5+.02)/.1));
      p.y+=Math.max(0,m.deckY+.05-p.y)*deck;
    });
    carry(own,out,side,dt);
    if(kind.tread){
      const set=own.set||=[{y:0,z:0,new:true},{y:0,z:0,new:true}],take=1-Math.exp(-dt*18);
      out.feet.forEach((p,l)=>{
        const to=kind.tread(p),o=set[l],k=o.new?1:take;o.new=false;
        o.y=mix(o.y,to.y-p.y,k);o.z=mix(o.z,to.z-p.z,k);p.y+=o.y;p.z+=o.z;
      });
    }
    out.feet=out.feet.map((p,l)=>within(out.hips[l],p,.935));
    out.knees=out.hips.map((p,l)=>{
      const to=out.feet[l],bend=v=>global.SailingBoats.jointBetween(p,to,.47,.47,v),sat=pole(l,p,out.knees[l],to);
      // Seated, the knees point the way of the body and do not fall apart.
      const want=kind.knees?lerp(unit(sat),point(Math.cos(own.face)*.8,.6,-Math.sin(own.face)*.8),kind.knees*(1-up)*smooth((d-1.9)/.3)):sat,at=bend(want);
      // A knee on its way over the side deck comes up over it.
      const over=kind.ground?smooth((kind.ground(at)+.10-at.y)/.10):Math.max(smooth((at.x-c.maxX+.10)/.12),smooth((Math.abs(at.z)-c.halfWidth+.08)/.10))*smooth((m.deckY+.12-at.y)/.12);
      const leg=(own.legs||=[{over:0},{over:0}])[l];
      leg.over=leg.bend?mix(leg.over,over,1-Math.exp(-dt*10)):over;
      const way=lerp(unit(want),point(0,1.2,0),leg.over),knee=bend(leg.bend?swing(leg.bend,way,unit(point(to.x-p.x,to.y-p.y,to.z-p.z)),dt,14):way);
      leg.bend=unit(pole(l,p,knee,to));
      return knee;
    });
    {
      const ahead=point(Math.cos(own.face),0,-Math.sin(own.face)),right=point(Math.sin(own.face),0,Math.cos(own.face));
      // Elbows hang beside the ribs, behind the hand.
      const arm=port(own)?[-1,1]:[1,-1];
      out.elbows=out.shoulders.map((p,l)=>{
        const h=own.hands[l],e=elbow(p,out.hands[l],ahead,right,arm[l]),from=p=>point(p.x-(out.shoulders[l].x+out.hands[l].x)/2,p.y-(out.shoulders[l].y+out.hands[l].y)/2,p.z-(out.shoulders[l].z+out.hands[l].z)/2);
        const want=from(e),at=h.bend?global.SailingBoats.jointBetween(p,out.hands[l],.32,.31,swing(h.bend,want,unit(point(out.hands[l].x-p.x,out.hands[l].y-p.y,out.hands[l].z-p.z)),dt)):e;
        h.bend=unit(from(at));return at;
      });
    }
    out.knuckles=out.hands.map((p,i)=>{
      const e=out.elbows[i],f=unit(point(p.x-e.x,p.y-e.y,p.z-e.z));
      const want=axis[i]?global.SailingCrewMotion.clasp(p,e,axis[i],side<0?-1:1).knuckles:unit(cross(f,palms[i]||point(0,-1,0)));
      const h=own.hands[i],last=h.knuckles;
      return h.knuckles=last?unit(lerp(last,want,1-Math.exp(-dt*11))):want;
    });
    look(out,s,index,up,side,own,body,kind);
  }
  // Heads go down where the boom is, or will be in a moment.
  function duck(scene,out,s,own,dt){
    const m=scene.model,rate=s.boomRate||0,vx=own.vx||0,vz=own.vz||0,looks=clamp(Math.ceil(Math.abs(rate)*22+Math.hypot(vx,vz)*3),4,48);
    // Look along the whole way it sweeps in the next .7 s, and where they go.
    let near=Infinity;
    for(let i=0;i<=looks;i++){
      const t=.7*i/looks,ahead=Math.min(t,.32);
      near=Math.min(near,global.SailingBoats.boomDistance(m,(s.boom||0)+rate*t,point(out.head.x+vx*ahead,out.head.y,out.head.z+vz*ahead),true));
    }
    // How far to fold for the head to come under, from where it leans now.
    const hip=out.pelvis,fx=Math.cos(own.face),fz=-Math.sin(own.face),lean=(out.head.x-hip.x)*fx+(out.head.z-hip.z)*fz,tall=out.head.y-hip.y;
    const fits=clamp((m.boomY-.29-hip.y)/(Math.hypot(lean,tall)||1),.12,1);
    const want=clamp(Math.acos(fits)-Math.atan2(lean,tall),0,1.35)*(1-smooth((near-.24)/.50));
    if(own.bow===undefined)own.bow=want;else approach(own,'bow',want,want>own.bow?4.6:3,want>own.bow?52:26,dt);
    if(own.bow<.001)return;
    // The back folds at the hips, the way they face.
    const co=Math.cos(own.bow),si=Math.sin(own.bow);
    for(const p of [out.chest,out.head,...out.shoulders]){
      const x=p.x-hip.x,y=p.y-hip.y,z=p.z-hip.z,a=x*fx+z*fz,b=a*co+y*si-a;
      p.y=hip.y+y*co-a*si;p.x+=fx*b;p.z+=fz*b;
    }
    out.lookDown-=.7*own.bow;
  }
  // A hand takes the time an arm needs to get from one hold to the next.
  function carry(own,out,side,dt){
    const now=port(own),seat=out.chest;
    const ahead=point(Math.cos(own.face),0,-Math.sin(own.face));
    if(own.hands&&own.faced!==now){own.hands.reverse();own.legs?.reverse();own.set?.reverse();}
    out.hands=out.hands.map((p,i)=>clear(out.shoulders[i],p,ahead,.24));
    own.faced=now;
    if(!own.hands)own.hands=out.hands.map(p=>({at:p,from:seat}));
    else own.hands=own.hands.map((h,i)=>{
      const p=out.hands[i],carried=point(h.at.x+seat.x-h.from.x,h.at.y+seat.y-h.from.y,h.at.z+seat.z-h.from.z);
      const left=gap(carried,p),most=Math.max(3.2*dt,left*(1-Math.exp(-dt*14)));
      return {at:left>most?lerp(carried,p,Math.min(most,4.2*dt)/left):p,from:seat,knuckles:h.knuckles,bend:h.bend,past:h.past,reach:h.reach};
    });
    own.hands.forEach(h=>{h.from={...seat};});
    // On its way from behind to in front a hand passes beside the shoulder, on
    // the side it came from, and no faster than an arm can swing.
    out.hands=own.hands.map((h,i)=>{
      const root=out.shoulders[i],side=unit(point(root.x-seat.x,root.y-seat.y,root.z-seat.z));
      let end=within(root,h.at,.625);
      if(gap(root,end)>=.20)h.past=0;
      else{
        h.past||=(end.x-root.x)*side.x+(end.y-root.y)*side.y+(end.z-root.z)*side.z<0?-1:1;
        end=clear(root,end,point(side.x*h.past,side.y*h.past,side.z*h.past),.20);
      }
      if(h.reach){
        const from=point(root.x+h.reach.x,root.y+h.reach.y,root.z+h.reach.z),left=gap(from,end);
        if(left>6*dt)end=lerp(from,end,6*dt/left);
      }
      h.reach=point(end.x-root.x,end.y-root.y,end.z-root.z);
      return end;
    });
    own.hands.forEach((h,i)=>{h.at=out.hands[i];});
  }
  function look(out,s,index,up,side,own,body,kind){
    // Each has things to keep an eye on, and looks from one to the next.
    const list=kind.views[index],kite=(s.spinnaker?.fill||0)>.3?.7:0,length=2.3+.55*index,u=(s.time||0)/length+index*.37,n=Math.floor(u);
    const pick=k=>{const r=Math.abs(Math.sin((k+1)*12.9898+index*78.233)*43758.5453)%1;return r<kite?kind.kite[index]:list[Math.floor(r*997)%list.length];};
    const a=pick(n-1),b=pick(n),t=smooth((u-n)*length/.38),across=mix(a[0],b[0],t),rise=mix(a[1],b[1],t);
    const seated=1-up,w=kind.glances?Math.max(seated,smooth(own.kneel)):seated,rest=side*(Math.PI/2-(body.turn||0)),face=mix(near(own.face,rest),rest,seated),want=-side*across;
    const yaw=clamp(want-face,-1.25,1.25)+face;
    out.lookYaw=mix(out.lookYaw,Math.PI/2+yaw,w);
    out.lookDown=mix(out.lookDown,out.lookDown-rise,w);
  }

  KINDS.dinghy={pace:RACER,habit:HABIT,views:VIEWS,kite:KITE,climbs:true,errand,mind,stoop};

  global.TackDeckCrew={follow,own,refine,KINDS,PACE:RACER,
    tools:{clamp,mix,smooth,point,lerp,cross,unit,gap,approach,near,inboard,port,step,elbow,within}};
})(globalThis);
