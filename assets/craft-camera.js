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
    },
    gummi:{
      dip:.22,
      chase:{back:7.6,side:2.0,up:2.5,look:[5,-1.0],grow:.20},
      top:{up:19,grow:.55,back:11,look:-1.2},
      side:{out:7.6,up:1.0,ahead:.6,look:.45,grow:.15},
      // From the tube by the tiller, over the floor and the bow.
      aboard:{eye:[-.84,1.12,.30],look:[6,.10,-.05],fov:72}
    },
    jetski:{
      dip:.26,
      chase:{back:6.9,side:1.7,up:2.15,look:[5,-1.0],grow:.22},
      top:{up:19,grow:.6,back:11,look:-1.5},
      side:{out:7.2,up:1.05,ahead:.7,look:.45,grow:.16},
      // The rider's eyes, which lean with the rider.
      aboard:{eye:[.02,1.47,0],look:[6,.55,0],fov:70,lean:1.5,adrift:[-4.2,1.5,2.2]}
    },
    speedboat:{
      dip:.15,
      chase:{back:12.5,side:3.2,up:3.8,look:[7,-2.0],grow:.17},
      top:{up:28,grow:.48,back:17,look:-2.2},
      side:{out:12.5,up:1.5,ahead:1.2,look:.65,grow:.11},
      // Behind the wheel, over the screen.
      aboard:{eye:[-.55,2.05,-.12],look:[6,.9,-.05],fov:66}
    },
    wakeboard:{
      dip:.10,
      chase:{back:13,side:4,up:3.8,look:[6,-1.6],grow:.16},
      top:{up:30,grow:.45,back:18,look:-2},
      side:{out:14,up:1.7,ahead:1,look:.8,grow:.11},
      // At the wheel on the starboard side, over the screen.
      aboard:{eye:[-.75,1.85,.55],look:[7,1.0,.20],fov:68}
    },
    racerkat:{
      dip:.10,
      chase:{back:18,side:5,up:4.6,look:[9,-2.2],grow:.15},
      top:{up:40,grow:.45,back:24,look:-2.5},
      side:{out:19,up:1.8,ahead:1.5,look:.7,grow:.11},
      // Behind the screen, over the long deck.
      aboard:{eye:[-3.25,1.52,.46],look:[8,.75,.20],fov:68}
    },
    minijet:{
      dip:.28,
      chase:{back:8.6,side:2.2,up:2.6,look:[5.5,-1.2],grow:.22},
      top:{up:20,grow:.55,back:12,look:-1.6},
      side:{out:8.6,up:1.1,ahead:.8,look:.50,grow:.14},
      // The driver's eyes, low over the cowl and the wheel.
      aboard:{eye:[-.28,1.02,.24],look:[6,.55,.24],fov:70,adrift:[-4.0,1.4,2.2]}
    },
    mahogni:{
      dip:.11,
      chase:{back:13.6,side:3.8,up:3.7,look:[6.5,-1.7],grow:.17},
      top:{up:30,grow:.45,back:18,look:-2.2},
      side:{out:13.6,up:1.45,ahead:1.2,look:.70,grow:.12},
      // Behind the wheel, over the curved screen and the long deck.
      aboard:{eye:[.02,1.27,-.46],look:[6,.80,-.10],fov:66}
    },
    sportsfisker:{
      dip:.07,
      chase:{back:28,side:8,up:8.5,look:[8,-2.2],grow:.15},
      top:{up:55,grow:.40,back:30,look:-3},
      side:{out:28,up:3.6,ahead:2,look:1.9,grow:.10},
      // At the skipper's eyes on the flybridge, over the screen and the bow.
      aboard:{eye:[-.95,4.95,.35],look:[10,2.4,0],fov:68}
    },
    windsurfer:{
      dip:.20,
      // Far enough back that the whole mast is in the picture.
      chase:{back:9.2,side:3.4,up:2.7,look:[4,1.0],grow:.14},
      top:{up:21,grow:.5,back:12,look:-1.5},
      side:{out:9.6,up:1.6,ahead:.6,look:1.75,grow:.12},
      // The sailor's own eyes, which go where the sailor goes.
      aboard:{eye:[-.9,1.7,0],look:[7,.9,0],fov:72,head:true,adrift:[-5.2,1.7,3.0]}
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
    // Looking aft from the helm, at the wake and whatever she tows. The eye
    // turns towards the tube as it swings out, so it stays in the picture.
    if(scene.lookBack&&view.aboard&&!view.aboard.head){
      const a=view.aboard,cp=Math.cos(e.pitch),sp=Math.sin(e.pitch),ch=Math.cos(e.heel),sh=Math.sin(e.heel);
      const put=([x,y,z])=>{const up=y*ch-z*sh,out=y*sh+z*ch;return at(x*cp-up*sp,e.y+x*sp+up*cp,out);};
      const pos=put([a.eye[0]+.15,a.eye[1]+.45,a.eye[2]]),aft=put([-24,-3.4,0]),tube=global.SailingTube?.read(s);
      if(tube){const t=V(tube.x,tube.z-2.6,-tube.y);e.tube=e.tube?e.tube.lerp(t,1-Math.exp(-step/.25)):t;aft.lerp(e.tube,.75);}else e.tube=null;
      return {pos,target:aft,fov:a.fov+4,rigid:true};
    }
    if(mode===2){
      const a=view.aboard,cp=Math.cos(e.pitch),sp=Math.sin(e.pitch),ch=Math.cos(e.heel),sh=Math.sin(e.heel);
      const lean=(a.lean||0)*(e.lean=ease(e.lean||0,s.motor?.rider?.z||0,.12)),put=([x,y,z])=>{const up=y*ch-z*sh,out=y*sh+z*ch;return at(x*cp-up*sp,e.y+x*sp+up*cp,out);};
      const pos=put([a.eye[0],a.eye[1]-.35*Math.abs(lean),a.eye[2]+lean]),target=put(a.look);
      // Eyes that move about the board: a little inside the sail's leech, and
      // looking forward under the boom.
      const head=a.head&&s.crewJoints?.head;
      if(head){const h=e.head??={x:head.x,y:head.y,z:head.z};for(const k of ['x','y','z'])h[k]=ease(h[k],head[k],.10);pos.copy(put([h.x+.06,h.y+.05,h.z*1.04]));target.copy(put([h.x+7,h.y-1.0,h.z*.45]));}
      // With the rider in the water she rolls over by herself. Then the view is
      // a level one from beside the swimmer.
      e.adrift=ease(e.adrift||0,a.adrift&&s.motor?.rider?.on===false?1:0,.30);
      if(e.adrift>.002){const [x,y,z]=a.adrift;pos.lerp(at(x,y+.3*e.y,z*(s.motor.rider?.side||1)),e.adrift);target.lerp(at(0,.3,0),e.adrift);}
      return {pos,target,fov:a.fov,rigid:true};
    }
    if(mode===1){const h=view.top.up*fit*(1+view.top.grow*fast);return {pos:led(at(-view.top.back*fit,h,h*.04),EYE),target:led(at(view.top.look*(1+.4*fast),0,0),LOOK),fov:48};}
    // The world's horizon stays level, and only a little of her leap is followed.
    if(mode===3){const q=view.side,d=q.out*fit*(1+q.grow*fast);return {pos:led(at(q.ahead,q.up+.12*e.y,d),EYE),target:led(at(.2,q.look+.35*e.y,0),LOOK),fov:46};}
    const q=view.chase,d=q.back*fit*(1+q.grow*fast);
    return {pos:led(at(-d,q.up*fit*(1+.10*fast)+.15*e.y,q.side*fit),EYE),target:led(at(q.look[0]*(1+.8*fast),q.look[1],0),LOOK),fov:50+7*fast};
  }
  // How much of her roll the eyes share. In the water: none.
  function tilt(scene,s){
    if(!scene.craft)return .36;
    const e=scene.craft.gaze??={level:1,time:s.time},step=clamp(s.time-e.time,0,.2);e.time=s.time;
    e.level+=((s.motor?.rider?.on===false?0:1)-e.level)*(1-Math.exp(-step/.15));return .36*e.level;
  }
  global.TackCraftCamera={frame,tilt,canLookBack:scene=>!!(VIEWS[scene.boatId]?.aboard&&!VIEWS[scene.boatId].aboard.head),dip:scene=>VIEWS[scene.boatId]?.dip};
})(globalThis);
