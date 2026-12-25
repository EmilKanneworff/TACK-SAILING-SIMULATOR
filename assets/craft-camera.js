/* The cameras of the fast motor craft. At fifty knots a camera that trails the
   boat by a tenth of a second is three metres late, so each view is led by the
   speed. The two aboard move with her, less the hardest of the blows. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
  // Follow rates of the shared filter in index.html: eye and point looked at.
  const EYE=6.5,LOOK=9;
  const VIEWS={
    rib:{
      dip:.13,
      // Low and tipped down, so the engines and the wake stand clear of the panel.
      chase:{back:14.5,side:3.6,up:4.3,look:[7,-2.3],grow:.16},
      top:{up:32,grow:.45,back:19,look:-2.5},
      side:{out:14.5,up:1.75,ahead:1.6,look:.75,grow:.10},
      aboard:{eye:[-2.72,2.72,.50],look:[5.2,.62,-.10],fov:66}
    }
  };
  function frame(scene,s,dt,mode,fit){
    const view=VIEWS[scene.boatId];if(!view)return null;
    const speed=Math.hypot(s.vx||0,s.vy||0),fast=smooth(4,28,speed),V=(x,y,z)=>scene.V(x,y,z);
    const f=V(Math.cos(s.theta),0,-Math.sin(s.theta)),r=V(Math.sin(s.theta),0,Math.cos(s.theta)),base=V(s.x,0,-s.y);
    const at=(x,y,z)=>base.clone().addScaledVector(f,x).addScaledVector(r,z).add(V(0,y,0)),led=(point,rate)=>point.add(V(s.vx||0,0,-(s.vy||0)).multiplyScalar(1/(rate*(scene.cameraResponse||1))));
    // Her own pitch, roll and heave, without the sharpest of each blow.
    const e=scene.craft.eye??={y:s.heave||0,pitch:s.pitch||0,heel:s.heel||0,time:s.time},step=clamp(s.time-e.time,0,.2),jump=s.time<e.time||s.time-e.time>1;e.time=s.time;
    const ease=(now,to,tau)=>jump?to:now+(to-now)*(1-Math.exp(-step/tau));
    e.y=ease(e.y,s.heave||0,.09);e.pitch=ease(e.pitch,s.pitch||0,.16);e.heel=ease(e.heel,s.heel||0,.14);
    if(mode===2){
      const a=view.aboard,cp=Math.cos(e.pitch),sp=Math.sin(e.pitch),ch=Math.cos(e.heel),sh=Math.sin(e.heel);
      const put=([x,y,z])=>{const up=y*ch-z*sh,out=y*sh+z*ch;return at(x*cp-up*sp,e.y+x*sp+up*cp,out);};
      return {pos:put(a.eye),target:put(a.look),fov:a.fov,rigid:true};
    }
    if(mode===1){const h=view.top.up*fit*(1+view.top.grow*fast);return {pos:led(at(-view.top.back*fit,h,h*.04),EYE),target:led(at(view.top.look*(1+.4*fast),0,0),LOOK),fov:48};}
    // The world's horizon stays level, and only a little of her leap is followed.
    if(mode===3){const q=view.side,d=q.out*fit*(1+q.grow*fast);return {pos:led(at(q.ahead,q.up+.12*e.y,d),EYE),target:led(at(.2,q.look+.35*e.y,0),LOOK),fov:46};}
    const q=view.chase,d=q.back*fit*(1+q.grow*fast);
    return {pos:led(at(-d,q.up*fit*(1+.10*fast)+.15*e.y,q.side*fit),EYE),target:led(at(q.look[0]*(1+.8*fast),q.look[1],0),LOOK),fov:50+7*fast};
  }
  global.TackCraftCamera={frame,dip:scene=>VIEWS[scene.boatId]?.dip};
})(globalThis);
