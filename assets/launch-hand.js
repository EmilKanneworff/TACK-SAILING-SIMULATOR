/* The one who helps with the launch. She is the figure that later stands at the
   helm. She goes where there is something to do: the lashings, the winch, the
   coupling or the line, and aboard when the helm changes hands. Only drawn:
   what the hand does is counted in simulation/tow.js. */
(function(global){
  'use strict';
  const {body,clamp,mix,smooth}=global.TackCraftKit,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // Beside the rig, in the frame of the trailer, and on the jetty, in u and v.
  // The jetty lies to port of a trailer that is backed down.
  const WAIT={u:1.4,v:4.55},HEAD={u:-.55,v:4.5},LANE=2.55,STEPS=.62;
  // What stands under a foot: the jetty with its steps, and otherwise the ground.
  function floor(x,y){
    const S=global.SailingSlipway,j=S.jetty,{u,v}=S.local(x,y);
    if(Math.abs(v-j.at)<=j.half+.05&&u>0&&u<=j.to)return u>STEPS?j.deck:S.top-(S.top-j.deck)/3*(1+Math.floor(u/STEPS*2));
    return global.SailingTow.ground(x,y);
  }
  const zone=({u,v})=>u<=0?'quay':v>global.SailingSlipway.wall.at?'jetty':'ramp';
  // The way on foot: up and round by the head of the jetty, never through the wall.
  function way(from,to){
    const a=zone(from),b=zone(to);if(a===b)return to;
    if(a==='jetty')return from.u>.1&&Math.abs(from.v-HEAD.v)>.25&&from.u<1?{u:from.u,v:HEAD.v}:HEAD;
    if(a==='ramp')return b==='quay'&&from.u<1.5?to:from.v<LANE-.12&&from.v>0&&from.u>.6?{u:from.u-.5,v:LANE}:{u:-.3,v:Math.max(LANE,from.v)};
    if(b==='jetty')return Math.abs(from.v-HEAD.v)>.35?HEAD:to;
    return from.v>LANE+.1&&from.u>-.9&&to.u>1.5?{u:-.2,v:LANE}:to.u>1.5?{u:.1,v:LANE}:to;
  }
  class Hand{
    constructor(){this.at=null;}
    // Where she ought to be, which way she looks and what she does there.
    task(s){
      const t=s.tow,S=global.SailingSlipway,W=global.SailingTow,R=W.TRAILERS[t.id],p=t.trailer,small=t.id!=='rib',job=t.work?.id,far=Math.hypot(s.x-p.x,s.y-p.y)>14;
      const beside=(x,z)=>{const q=W.at(p,{x,y:0,z});return S.local(q.x,q.y);};
      if(t.line.on){
        const c=S.world(S.jetty.to-.35,S.jetty.at-S.jetty.half+.12),e=W.at(s,{...R.eye,z:0}),q=S.local(e.x,e.y),l=S.local(c.x,c.y),d=Math.hypot(q.u-l.u,q.v-l.v)||1;
        // She stays on the planks, whichever way the boat lies.
        return {to:{u:clamp(l.u-(q.u-l.u)/d*.42,S.jetty.to-1.2,S.jetty.to-.35),v:clamp(l.v-(q.v-l.v)/d*.42,l.v+.22,l.v+.50)},see:e,act:'line'};
      }
      // Inside the walls of the ramp, she keeps between them and the trailer.
      const within=q=>{if(q.u>-.4&&q.u<S.wall.to)q.v=Math.min(q.v,S.half-.32);return q;},wet=q=>q.u>S.waterline+4.5;
      if(job==='hitch')return {to:within(beside(R.hitch.x-.25,-.72)),see:W.at(p,{x:R.hitch.x,y:0,z:0}),act:'lash'};
      const straps=R.straps||{x:0,y:.3,z:.5},x=R.seat.x+straps.x,winding=t.strap.on&&!t.lashed&&t.strap.way&&t.strap.length>.05||job==='strap'||job==='fasten'||job==='free'&&!t.lashed;
      if(winding){const q=within(beside(R.winch.x+.16,-.74));if(!wet(q))return {to:q,see:W.at(p,{x:R.winch.x,y:0,z:0}),act:'winch'};}
      if(job==='lashings'||job==='free'){const q=within(beside(x-.05,-(small?1.28:1.66)));if(!wet(q))return {to:q,see:W.at(p,{x:x-.05,y:0,z:0}),act:'lash'};}
      // Beside the rig while there is something to do there, else at the head of the jetty.
      if(!t.lashed&&!t.off&&!t.car.speed){const q=within(beside(R.winch.x-.9,-2.05));if(q.v<30&&q.v>-30&&q.u>-34&&!wet(q))return {to:q,see:W.at(p,{x:R.winch.x,y:0,z:-.3}),act:'stand'};}
      return {to:WAIT,see:t.off&&!far?s:t.off&&far?t.car:p,act:t.hitched&&t.car.speed<-.15&&S.local(p.x,p.y).u<16?'beckon':'stand'};
    }
    update(scene,s){
      const person=scene.craft?.person,group=scene.sailor,t=s?.tow;this.grip=null;if(!person||!group)return;
      if(!t||t.aboard){
        if(this.at&&t&&this.climb(scene,s,person,group))return;
        if(this.at){this.at=null;this.climbing=null;group.position.set(0,0,0);group.quaternion.identity();group.visible=true;}
        return;
      }
      const S=global.SailingSlipway,T=scene.T,job=this.task(s),dt=this.time!=null&&s.time>=this.time&&s.time-this.time<.5?s.time-this.time:0,fresh=!this.at||s.time<this.time||this.id!==t.id;this.time=s.time;this.id=t.id;
      this.climbing=null;if(fresh){this.at={...(t.line.on?job.to:WAIT)};this.turn=null;this.pace=this.walked=0;this.pose=0;this.length=t.line.length;}
      // On foot. She hurries when the hand is needed at once.
      const at=this.at,next=way(at,job.to),far=Math.hypot(next.u-at.u,next.v-at.v),last=next===job.to,left=last?far:9,quick=t.work||left>6?2.5:1.9,pace=left<.05?0:Math.min(quick,.25+left*2.6);
      this.pace+=clamp(pace-this.pace,-6*dt,4*dt);if(left<.03)this.pace=0;
      const run=Math.min(far,this.pace*dt);if(far>1e-6){at.u+=(next.u-at.u)/far*run;at.v+=(next.v-at.v)/far*run;}this.walked+=run;
      // What swings round towards her she steps aside for.
      const here=S.world(at.u,at.v),free=global.SailingContact.aside(s,here.x,here.y);
      if(free){const q=S.local(free.x,free.y),step=Math.hypot(q.u-at.u,q.v-at.v);at.u=q.u;at.v=q.v;this.walked+=step;if(dt)this.pace=Math.max(this.pace,Math.min(3,step/dt));}
      const w=S.world(at.u,at.v),aim=S.world(next.u,next.v),there=last&&far<.22,going=this.pace>.35&&!there;
      const want=going?Math.atan2(aim.y-w.y,aim.x-w.x):Math.atan2(job.see.y-w.y,job.see.x-w.x);
      this.turn=this.turn==null?want:this.turn+clamp(wrap(want-this.turn),-7*dt,7*dt);
      let x=w.x,y=w.y,h=floor(x,y);this.high=this.high==null||fresh||Math.abs(h-this.high)>1.2?h:this.high+(h-this.high)*(1-Math.exp(-dt/.09));h=this.high;
      this.from={x,y,h};const act=there?job.act:'stand',shape=this.shape(act,s,dt,going?this.pace:0,this.walked,{x,y,h},t);
      const world=this.put(scene,group,person,{x,y,h},shape);
      if(act==='line'){const a=shape.hands[0],b=shape.hands[1],p=scene.V((a.x+b.x)/2+.05,(a.y+b.y)/2,(a.z+b.z)/2).applyMatrix4(world);this.grip=[p.x,p.y,p.z];}
    }
    // The helm has changed hands at once. She follows over the side, if she stands near.
    climb(scene,s,person,group){
      const t=s.tow,W=global.SailingTow,q=W.at(s,{x:(global.TackRib?.HELM?.x??-.9)*(t.id==='rib'?1:0),y:t.id==='rib'?.12:.25,z:0}),f=this.from;if(!f)return false;
      const c=this.climbing??={at:s.time,near:Math.hypot(q.x-f.x,q.y-f.y)<7},k=(s.time-c.at)/1.1;if(!c.near||k>=1||k<0)return false;
      const b=smooth(0,1,k),x=mix(f.x,q.x,b),y=mix(f.y,q.y,b),h=mix(f.h,q.z,b)+.35*Math.sin(Math.PI*b);this.turn=Math.atan2(q.y-f.y,q.x-f.x);
      this.put(scene,group,person,{x,y,h},this.shape('stand',s,.016,1.5,b*2.2,{x,y,h},t));return true;
    }
    // The figure hangs in the hull, so her place ashore is told in its axes.
    put(scene,group,person,{x,y,h},shape){
      const T=scene.T,m=this.matrix??=new T.Matrix4(),q=this.quaternion??=new T.Quaternion(),up=this.up??=new T.Vector3(0,1,0);
      m.compose(scene.V(x,h,-y),q.setFromAxisAngle(up,this.turn),scene.V(1,1,1));scene.hull.updateWorldMatrix(true,false);
      const world=(this.world??=new T.Matrix4()).copy(m);m.premultiply((this.inverse??=new T.Matrix4()).copy(scene.hull.matrixWorld).invert());m.decompose(group.position,group.quaternion,group.scale);group.scale.set(1,1,1);group.visible=true;
      for(const part of ['head','cap','brim'])if(person[part])person[part].visible=true;
      scene.posePerson(person,shape);return world;
    }
    // Joints for what she does. Her own x is forward and z to the right.
    shape(act,s,dt,pace,walked,{x,y,h},t){
      const c=Math.cos(this.turn),q=Math.sin(this.turn),under=(a,b)=>clamp((this.floor||floor)(x+a*c+b*q,y+a*q-b*c)-h,-.22,.22);
      const breath=.004*Math.sin(s.time*1.7),up={x:0,y:1,z:0},spot=(a,b,lift=0)=>({x:a,y:.06+under(a,b)+lift,z:b});
      let pelvis={x:0,y:.995+breath,z:0},feet=[spot(.05,.13),spot(-.04,-.13)],hands=[{x:.06,y:.84,z:.26},{x:.04,y:.84,z:-.26}],bow=.02,look=0,down=.05;
      if(pace>.2){
        // One stride is two steps. A foot stands for three fifths of it, and the hips
        // are highest when it is right under them.
        const stride=clamp(.75+.25*pace,.8,1.28),p=walked/stride,reach=stride*.29,step=[0,.5].map(o=>{const f=(p+o)%1;return f<.6?[mix(reach,-reach,f/.6),0]:[mix(-reach,reach,smooth(.6,1,f)),.10*Math.sin(Math.PI*(f-.6)/.4)];});
        feet=step.map(([a,lift],i)=>spot(a,i?-.10:.10,lift));pelvis={x:0,y:.974+.024*Math.cos((p-.3)*4*Math.PI),z:0};bow=.05+.02*pace;
        const swing=.24*Math.cos(p*2*Math.PI);hands=[{x:.05-swing,y:.85+.25*Math.abs(swing),z:.25},{x:.05+swing,y:.85+.25*Math.abs(swing),z:-.25}];
      }else if(act==='lash'){
        // Down to the buckle, and pulling it open in short tugs.
        const tug=.05*Math.max(0,Math.sin(s.time*9));pelvis={x:-.16,y:.80,z:0};bow=.62;feet=[spot(.10,.20),spot(-.22,-.16)];hands=[{x:.50-tug,y:.82+tug,z:.10},{x:.52,y:.70,z:-.08}];down=.45;
      }else if(act==='winch'){
        // One hand goes round with the crank, the other rests on the post.
        const a=t.winch,R=global.SailingTow.TRAILERS[t.id],k=global.SailingTow.at(t.trailer,{x:R.winch.x+.195*Math.cos(a),y:R.winch.y-.195*Math.sin(a),z:-.16}),post=global.SailingTow.at(t.trailer,{x:R.winch.x+.13,y:R.winch.y+.10,z:-.05});
        const own=p=>{const dx=p.x-x,dy=p.y-y;return {x:dx*c+dy*q,y:p.z-h,z:dx*q-dy*c};};hands=[own(post),own(k)];pelvis={x:-.05,y:.96,z:0};bow=.24;feet=[spot(.12,.19),spot(-.16,-.17)];down=.35;
        if(hands[1].z>hands[0].z)hands.reverse();
      }else if(act==='line'){
        // Hand over hand while the line comes in, and else a quiet hold.
        const pull=clamp((this.length??t.line.length)-t.line.length,-.2,.2);this.length=t.line.length;this.pose+=Math.max(0,pull)*3.4;this.haul=mix(this.haul??0,pull>1e-4?1:0,1-Math.exp(-(dt||.016)/.25));
        const a=[0,Math.PI].map(o=>Math.sin(this.pose+o));hands=[0,1].map(i=>({x:.40+.13*a[i]*this.haul+(i?-.07:.05)*(1-this.haul),y:1.10+.05*a[i]*this.haul,z:i?-.055:.055}));pelvis={x:-.07-.03*this.haul,y:.955,z:0};bow=.06-.05*this.haul;feet=[spot(.20,.15),spot(-.20,-.15)];down=.15;
      }else if(act==='beckon'){
        const a=Math.sin(s.time*5.2);hands=[{x:.30-.10*a,y:1.47+.16*a,z:.24},{x:.04,y:.84,z:-.26}];
      }
      this.length=t.line.length;
      const pose=body({pelvis,up,feet,hands,bow,lookDown:down,lookYaw:look,elbow:act==='beckon'?{x:-.1,y:-.9,z:0}:{x:-.55,y:-.7,z:0},spread:.28});pose.side=0;pose.bootPitch=[0,0];return pose;
    }
  }
  global.TackLaunchHand=Hand;
})(globalThis);
