/* The four aboard the cruiser. In a tack one stands bent over the old winch and
   casts off, one hauls in at the new, one ducks in the companionway, and the
   helmsman steers on their feet behind the wheel. In between they sit on the
   benches and out along the rail. */
(function (global) {
  'use strict';

  const C=global.TackDeckCrew,{clamp,mix,smooth,point,lerp,unit,gap,approach,near,inboard,port,step,elbow}=C.tools;
  const PACE={wire:1.15,deck:1.35,side:1.85,push:12,turn:5.2,spin:36};
  // One of the trimmers has the starboard winch, the other the port one.
  const LANE=[0,1,-1,0];
  const HABIT=[
    {rail:['thigh','wheel'],wire:['thigh','wheel']},
    {rail:['bench','sheet'],wire:['bench','sheet']},
    {rail:['knee','knee'],wire:['knee','thigh']},
    {rail:['bench','thigh'],wire:['thigh','bench']}
  ];
  const VIEWS=[
    [[0,.02],[.10,.34],[0,.02],[.62,.02],[-.35,.02]],
    [[-.35,.30],[.15,.02],[-.40,.42],[.55,.02]],
    [[.30,.02],[-.25,.02],[.75,0],[.05,-.18]],
    [[0,.05],[.55,.03],[0,.32],[-.50,.02]]
  ];
  const KITE=[[0,.30],[-.20,.42],[-.20,.42],[0,.42]];

  // Underfoot: the floor of the cockpit, the benches, the coaming and the deck.
  function ground(p){
    const a=Math.abs(p.z);
    if(p.x>-1.42)return a<.55?1.81:1.31;
    return a<.61?.69:a<1.09?1.05:a<1.27?1.22:1.09;
  }
  // Where a boot comes to rest that would otherwise be down in a bench: a low
  // one in front of it, a high one on top.
  function tread(p){
    const a=Math.abs(p.z),high=a>.54?smooth((p.y-.90)/.12):0,z=Math.sign(p.z)*(a>.54?mix(.54,a,high):a);
    return point(p.x,Math.max(p.y,mix(.78,ground({x:p.x,z:p.z})+.09,smooth(high*2))),z);
  }
  // Nobody stands on the edge of the coaming.
  const footing=floor=>(x,z)=>{
    const a=Math.abs(z),s=z<0?-1:1,at=a>.52&&a<.72?(a<.62?.50:.74):a>1.0&&a<1.38?(a<1.18?.98:1.38):Math.min(a,1.78);
    const px=clamp(x,-4.75,a>.55?-1.60:-1.56);
    return point(px,ground({x:px,z:at})-floor,s*at);
  };
  const over=(a,b)=>.09+.5*Math.abs(a.y-b.y)+(Math.max(Math.abs(a.z),Math.abs(b.z))>1.2&&Math.min(Math.abs(a.z),Math.abs(b.z))<1.1?.16:0);

  // The jib takes this long to get home, first by hand and then on the handle.
  const HAUL=4.6;

  // Time since the boom came over, and whether she is turning.
  function turning(scene,s){
    const crew=scene.deckCrew,t=s.time;
    if(crew.lee===undefined)Object.assign(crew,{lee:Math.sign(s.boom||0)||1,crossed:-99});
    const now=Math.abs(s.boom||0)>.03?Math.sign(s.boom):crew.lee;
    if(now!==crew.lee){crew.lee=now;crew.crossed=t;}
    // Bow or stern on its way through the wind.
    // With no sail forward the winches have nothing to do.
    const sail=(s.sailSet?.jib??1)*(1-(s.gear?.furl||0))>.3||(s.spinnaker?.hoist||0)>.5,twa=s.wind?.twa||0,off=Math.abs(twa),up=-(s.omega||0)*Math.sign(twa);
    return {lee:crew.lee,since:sail?t-crew.crossed:99,swinging:sail&&Math.abs(s.omega||0)>.07,through:sail&&(off<.66&&up>.07||off>2.7&&up<-.07)};
  }
  // The two at the winches leave their places when she turns through the wind.
  // The one casts off, the other hauls in, and then they go where the rest are.
  function errand(scene,s,q,index){
    const lane=LANE[index];if(!lane)return null;
    const turn=turning(scene,s),hauls=lane===turn.lee;
    return turn.through&&turn.since>HAUL||turn.since<(hauls?HAUL-.2:1.2)?{degree:Math.min(q.degree,1),side:lane}:null;
  }

  function mind(scene,s,body,own,index,dt){
    const d=body.degree,side=body.side<0?-1:1,lane=LANE[index],turn=turning(scene,s);
    const still=Math.abs(own.degreeRate)<.03&&Math.abs(own.sideRate)<.03,inside=d<1.35;
    const works=lane!==0&&inside&&(turn.swinging||turn.since<(lane===turn.lee?HAUL:2.4));
    own.wait=still&&inside&&!works?(own.wait||0)+dt:0;
    own.job=lane===turn.lee?'haul':'release';own.since=turn.since;
    if(own.work===undefined){own.work=works?1:0;own.wait=9;}
    approach(own,'work',works?1:0,3.4,16,dt);
    const settled=lane?own.wait>.7&&own.work<.2:d<1.5;
    approach(own,'kneel',settled?1:0,settled?1.7:3.0,9,dt);
    if(lane&&index===(turn.lee>0?1:2))scene.jibWork=works&&turn.since>1.6&&turn.since<HAUL-.3?1:0;
    const across=Math.PI/2-(body.turn||0);
    // Out towards the winch, in over the cockpit from the bench, or forward.
    const aim=!lane?(d<1.6?.06*side:inboard(body,across)):d<1.18?(works?-lane*1.25:lane*(index===1?1.25:1.42)):inboard(body,d<1.98?mix(across,1.2,1-own.kneel):across);
    approach(own,'face',aim,PACE.turn,PACE.spin,dt);
    const turned=smooth((.95-Math.abs(own.face-aim))/.6);
    // From the bench out to the rail they get up and step over the coaming.
    const climb=smooth((d-2.05)/.24)*(1-smooth((d-2.70)/.26));
    return Math.max(1-smooth((d-1.15)/.78),1-smooth((Math.abs(body.side)-.58)/.36),(1-turned)*(1-smooth((d-2.05)/.2)),climb);
  }

  // Two hands on the rim. They go with the wheel and take a new hold in turn.
  function rim(scene,s,own,h,home,dt){
    const wheel=scene.helmWheel;if(!wheel)return null;
    const p=wheel.position,R=wheel.userData.radius,turned=(s.rudder||0)*3.3,grips=own.grips||(own.grips={});
    const grip=grips[h]||(grips[h]={at:home-turned,rest:0});
    const angle=()=>grip.at+turned,off=()=>Math.abs(angle()-home),other=grips[-h];
    grip.rest+=dt;
    if(off()>.62&&grip.rest>.25&&(!other||other.rest>.22||off()>1)){grip.at=home-turned+Math.sign(home-angle())*.35;grip.rest=0;}
    const a=clamp(angle(),home-1.1,home+1.1);
    return {at:point(p.x-.02,p.y+Math.cos(a)*R,p.z+Math.sin(a)*R),axis:point(0,-Math.sin(a),Math.cos(a))};
  }

  function stoop(scene,s,body,own,index,dt){
    const m=scene.model,lane=LANE[index],helm=index===0,floor=m.cockpit.floorY;
    const j=lane?smooth(own.work):0,k=smooth(own.kneel)*(1-j),walk=1-k-j;
    const ahead=point(Math.cos(own.face),0,-Math.sin(own.face)),right=point(Math.sin(own.face),0,Math.cos(own.face));
    const pace=Math.hypot(own.vx,own.vz),hurry=smooth(pace/1.6);
    // Where each of them wants to be, once inside.
    const seat=helm?point(-4.44,0,0):!lane?point(-1.76,0,.06):index===1?point(-3.42,0,.86):point(-2.80,0,-.87);
    const post=index===1?point(-3.56,0,.50):point(-3.50,0,-.50),inside=1-smooth((body.degree-1.05)/.5);
    const base=point(body.cg.x,0,body.cg.z),middle=point(
      base.x+inside*(k*(seat.x-base.x)+j*(post.x-base.x)),0,base.z+inside*(k*(seat.z-base.z)+j*(post.z-base.z)));
    // Out over the bench the body rises with the ground.
    const level=floor+.37*smooth((Math.abs(base.z)-.52)/.34)*(1-k)*(1-j);
    // Two who meet on the way give each other room.
    const met=index===2?scene.deckCrew.people[1].breast:null,close=met&&own.breast?clamp(.52-Math.hypot(met.x-own.breast.x,met.z-own.breast.z),0,.34):0;
    if(own.room===undefined)own.room=0;
    approach(own,'room',close*1.6*walk,1.4,8,dt);middle.x+=own.room;
    // Whatever moves the place, nobody walks faster than this.
    if(own.up<.02||own.mx===undefined)Object.assign(own,{mx:middle.x,mz:middle.z,mxRate:0,mzRate:0});
    approach(own,'mx',middle.x,1.9,16,dt);approach(own,'mz',middle.z,2.5,20,dt);middle.x=own.mx;middle.z=own.mz;
    // The one who grinds rocks with the handle, out and in.
    const handle=scene.winchHandles?.find(q=>q.side===lane),drum=handle?handle.mesh.position:point(-3.4,1.42,1.18*(lane||1));
    if(own.rock===undefined)own.rock=0;
    approach(own,'rock',own.job==='haul'&&handle?-lane*.17*Math.sin(handle.mesh.rotation.y):0,1.6,26,dt);middle.z+=lane*own.rock*.8*j;
    const under=step(own,point(middle.x+ahead.x*.04,0,middle.z+ahead.z*.04),right,dt,hurry,footing(floor),over);
    const stride=own.feet[0].t<1?Math.sin(Math.PI*own.feet[0].t):own.feet[1].t<1?-Math.sin(Math.PI*own.feet[1].t):0;
    const sits=lane?k:0,up=level-floor,low=smooth(up/.3);
    const rest=helm?{hip:.90,bend:.10}:lane?{hip:.41,bend:index===1?.30:-.06}:{hip:.88,bend:.16};
    const bend=walk*mix(.62,.95,low)+k*rest.bend+j*(.94+own.rock),hip=level+walk*mix(.76,.52,low)+k*rest.hip+j*.84+.02*Math.abs(stride)*(1-k);
    const along=(p,a,u,r=0)=>point(p.x+ahead.x*a+right.x*r,p.y+u,p.z+ahead.z*a+right.z*r);
    const pelvis=point(middle.x,hip,middle.z),chest=along(pelvis,.49*Math.sin(bend),.49*Math.cos(bend)),neck=bend*mix(.62,.35,k),head=along(chest,.225*Math.sin(neck),.225*Math.cos(neck));
    const hips=[-1,1].map(h=>along(pelvis,0,0,.13*h)),shoulders=[-1,1].map(h=>along(chest,-.03+.05*stride*h*(1-k),-.03,.18*h));
    // Bent over the winch the aft foot is up on the bench, and the other hand turns.
    const fore=-lane;
    const feet=[-1,1].map((h,i)=>{
      const f=under[i],stands=point(f.x,floor+.09+f.y,f.z);
      const seated=along(pelvis,.40,.09-(pelvis.y-floor),.16*h),knee=h===fore?point(pelvis.x+.20,floor+.09,lane*.46):point(pelvis.x-.24,1.05+.09,lane*.80);
      return lerp(lerp(stands,seated,sits),knee,j);
    });
    const kneePole=[-1,1].map(h=>unit(point(ahead.x+right.x*.22*h,mix(.25,1.1,sits),ahead.z+right.z*.22*h)));
    const hands=[-1,1].map(h=>along(shoulders[h<0?0:1],.24-.10*stride*h,-.38,.05*h)),palms=[-1,1].map(h=>unit(point(-right.x*h*.6,-.5,-right.z*h*.6))),bars=[null,null];
    const put=(i,to,amount,palm,bar)=>{
      if(!to||amount<=.001)return;
      hands[i]=lerp(hands[i],to,amount);
      if(amount>.5){palms[i]=palm||palms[i];bars[i]=bar||null;}
    };
    // On the way a hand on the coaming, whenever it is within reach.
    [-1,1].forEach((h,i)=>{
      const at=shoulders[i],to=point(clamp(at.x+ahead.x*.14,-4.6,-1.7),1.27,(at.z<0?-1:1)*1.16);
      put(i,to,smooth((.62-gap(at,to))/.12)*walk,point(0,-1,0));
    });
    if(helm){
      [-1,1].forEach((h,i)=>{const hold=rim(scene,s,own,h,.98*h,dt);if(hold)put(i,hold.at,smooth((1.5-body.degree)/.3)*smooth((.72-gap(shoulders[i],hold.at))/.08),null,hold.axis);});
    }else if(!lane){
      // In the companionway, with the hands on the cabin top.
      [-1,1].forEach((h,i)=>put(i,point(-1.34,1.86,pelvis.z+right.z*.24*h),k,point(0,-1,0)));
    }else{
      if(k>0){
        // One leans on the knees, the other back with an arm along the coaming.
        [-1,1].forEach((h,i)=>{
          const thigh=along(pelvis,index===1?.36:.24,.12,.15*h),aft=h===fore;
          if(index===2&&aft)put(i,point(pelvis.x-.42,1.27,lane*1.17),k,point(0,-1,0));else put(i,thigh,k,point(0,-1,0));
        });
      }
      if(j>0){
        const t=own.since,chestward=point(chest.x+ahead.x*.20,chest.y-.16,chest.z+ahead.z*.20),off=point(drum.x+ahead.x*-.12,drum.y+.02,drum.z-lane*.14);
        const brace=point(drum.x-.44,1.27,lane*1.16),turns=own.job==='haul'&&t<1.6&&t>=0;
        [-1,1].forEach((h,i)=>{
          const front=h===fore;let to,bar=null,palm=point(0,-1,0);
          if(turns){
            // Hand over hand, before the sheet takes the load.
            const u=.5+.5*Math.sin(t*8.4+(front?0:Math.PI));
            to=lerp(off,chestward,u);to.z+=.05*(front?1:-1);bar=unit(point(drum.x-to.x,drum.y-to.y+.001,drum.z-to.z));
          }else if(own.job==='haul'&&t<9){
            const a=handle?handle.mesh.rotation.y:0;
            to=front?point(drum.x+.25*Math.cos(a),drum.y+.10,drum.z-.25*Math.sin(a)):brace;bar=front?point(0,1,0):null;
          }else{
            // Casting off: a couple of turns over the drum, the tail in the other hand.
            const a=(s.time||0)*7;
            to=front?point(drum.x+.09*Math.cos(a),drum.y+.12+.03*Math.sin(a*.5),drum.z+.09*Math.sin(a)):lerp(off,chestward,.45);bar=front?null:point(1,0,0);
          }
          put(i,to,j,palm,bar);
        });
      }
    }
    const q={pelvis,chest,head,hips,shoulders,feet,hands};
    q.elbows=[0,1].map(i=>elbow(q.shoulders[i],q.hands[i],ahead,right,i?1:-1));
    q.knees=[0,1].map(i=>global.SailingBoats.jointBetween(q.hips[i],q.feet[i],.47,.47,kneePole[i]));
    // On the way the weight stays where the physics has it.
    const cg=global.SailingCrewMotion.massCentre(q),dx=(middle.x-cg.x)*walk,dz=(middle.z-cg.z)*walk;
    for(const p of [pelvis,chest,head,...hips,...shoulders]){p.x+=dx;p.z+=dz;}
    own.breast={...chest};
    q.kneePole=kneePole;q.palms=palms;q.bars=bars;q.ahead=ahead;q.right=right;q.bend=bend;q.kneeDown=0;
    return q;
  }

  // Holds on the bench and out on the side deck.
  const places=({scene,out,s,own,side,belly})=>({
    bench:i=>{const z=out.pelvis.z,x=out.pelvis.x+(i?.30:-.30),outside=Math.abs(z)>1.2,at=point(x,0,Math.sign(z||side)*(outside?Math.min(1.86,Math.abs(z)+.05):.96));at.y=ground(at)+.04;return {at,palm:point(0,-1,0)};},
    sheet:()=>{const at=belly(.12,.28,.06),lead=point(scene.model.cockpit.x1-.35,1.34,(at.z<0?-1:1)*1.18);return {at,axis:unit(point(at.x-lead.x,at.y-lead.y,at.z-lead.z))};},
    wheel:()=>rim(scene,s,own,side,side*1.12,0)||{at:belly(.12,.28,.06)}
  });

  C.KINDS.yacht={pace:PACE,habit:HABIT,views:VIEWS,kite:KITE,glances:1,knees:.6,ground,tread,errand,mind,stoop,places};
})(globalThis);
