/* A towed tube: a deck tube of 1.93 x 1.55 m on a rope of 18 m behind a
 * motor boat, with one to three people lying on it. The rope only pulls; let
 * slack, it jerks when it comes tight again. The tube planes behind the boat,
 * swings out wide in her turns and is thrown up where it crosses a wake.
 * Each rider holds on with a grip that is worn down by side force, by jerks
 * of the rope and by hard landings, and comes back when the ride is calm. At
 * none they let go, float in their life jackets and swim back and climb on
 * when the tube lies still by them. SI units; the world's x and y are level,
 * z is up. The boat's own frame is x forward, y up, z to starboard.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const G=9.81,RHO=1025,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// The tube: an inflatable deck of 1.93 x 1.55 m that weighs 14 kg. The rope
// is tied to its front. Riders weigh 75 kg each.
const TUBE={length:1.93,width:1.55,mass:14,area:2.3,front:.85,rider:75,most:3};
// A floating rope of 18 m that stretches some 8 % at 3 kN, and how hard a
// sudden snap tight is felt.
const ROPE={length:18,stiff:2100,damp:420};
// Where the rope is made fast on each boat that can tow: a towing eye or a
// pylon on her transom, in her own frame.
const TOW={
 speedboat:{x:-2.98,y:.78,z:0},
 rib:{x:-4.25,y:1.00,z:0},
 jetski:{x:-1.80,y:.26,z:0},
 mahogni:{x:-4.20,y:.95,z:0}
};
// How much a rider can bear before the grip goes: side force in g, and what is
// worn off for each g past it; a snap of the rope and a sideways skid add to it. Riders differ a little, so they go one by one.
const GRIP={side:.75,wear:5,back:.06,calm:.6,surge:.6,yank:1.2,skid:.03,land:.45,strengths:[1,.86,1.14]};
// Drag of the tube on the water as a share of its weight: ploughing slowly,
// and on the plane a part that stays and one that grows with speed squared;
// across it on the plane a little more than ahead.
const DRAG={slow:.012,plane:.08,rise:.0012,side:1.2};
// Contact with her own hull: the tube is an air-filled ring of some 0.78 m
// from its middle to its side, and it gives a little before it springs back.
const KNOCK={reach:.78,bounce:.35,rub:.25,toss:2.4,shake:.35};
const SWIM={speed:.7,reach:12,climb:1.2,still:.7,time:2.2};
const can=c=>!!TOW[c.id];
// The water under a point: the wind sea, and on it the waves and wakes of
// every hull, from the water field the boats share (boat-water.js) where the
// game has one. The tube makes no wake model of its own, so that it hops in
// the same waves the boats feel.
function waterAt(s,env,x,y){
 const P=root.SailPhysics,sea=P.waveHeightAt?P.waveHeightAt(x,y,s.time||0,env):0,hulls=root.SailingWater?.at?.(x,y);
 return {h:sea+(hulls?.h||0),vz:hulls?.vz};
}
// Put the tube in the water behind her, the rope just slack.
function launch(s,c,riders){
 const P=root.SailPhysics,a=P.axes(s.theta),t=P.bodyPoint(s,TOW[c.id]),back=ROPE.length*.97+TUBE.front;
 const list=Array.from({length:clamp(riders|0,0,TUBE.most)},(_,i)=>({on:true,grip:1,strength:GRIP.strengths[i%3],x:0,y:0,vx:0,vy:0,away:0,climb:0}));
 return {x:t.x-a.fx*back,y:t.y-a.fy*back,z:0,vx:s.vx,vy:s.vy,vz:0,theta:s.theta,omega:0,tension:0,jerk:0,air:false,
  side:0,heave:0,riders:list,fallen:0,hold:false,last:null};
}
const aboard=t=>t.riders.filter(r=>r.on).length;
/* When she stops short or backs, the tube runs on into her. The hull is her
 * plan from the transom, where the towing eye is, to the stem, narrowing to the
 * bow. Inside it the tube is put back out beside her and loses the way it had
 * into her; she takes the same blow at that point. Returns how hard it struck,
 * as the speed it lost. */
function knock(s,c,t,mass,dt,pull){
 const P=root.SailPhysics,a=P.axes(s.theta),eye=TOW[c.id],L=c.length||5,half=(c.beam||2)/2;
 const aft=eye.x,bow=aft+L,ox=t.x-s.x,oy=t.y-s.y,lx=ox*a.fx+oy*a.fy,ly=ox*a.rx+oy*a.ry;
 const width=x=>half*Math.sqrt(clamp((bow-x)/(.38*L),0,1));
 const cx=clamp(lx,aft,bow),cy=clamp(ly,-width(cx),width(cx));
 let nx=lx-cx,ny=ly-cy,gap=Math.hypot(nx,ny);
 if(gap>=KNOCK.reach)return 0;
 if(gap<1e-6){
  // Its middle is over her deck: out by the nearest way, aft or to a side.
  const back=lx-aft,side=width(lx)-Math.abs(ly);
  if(back<side){nx=-1;ny=0;gap=-back;}else{nx=0;ny=Math.sign(ly)||1;gap=-side;}
 }else{nx/=gap;ny/=gap;}
 const wx=nx*a.fx+ny*a.rx,wy=nx*a.fy+ny*a.ry,deep=KNOCK.reach-gap;
 t.x+=wx*deep;t.y+=wy*deep;
 // Her own speed at the point it touches, with her turning.
 const px=cx*a.fx+cy*a.rx,py=cx*a.fy+cy*a.ry,om=s.omega||0,bx=s.vx-om*py,by=s.vy+om*px;
 const rx=t.vx-bx,ry=t.vy-by,into=rx*wx+ry*wy;
 if(into>=0)return 0;
 const her=c.mass||1500,share=her/(her+mass),dv=-(1+KNOCK.bounce)*into*share;
 t.vx+=wx*dv;t.vy+=wy*dv;
 // It rubs along her side rather than sticking to it.
 const tx=-wy,ty=wx,slide=rx*tx+ry*ty,rub=Math.min(Math.abs(slide),KNOCK.rub*dv)*Math.sign(slide);
 t.vx-=tx*rub;t.vy-=ty*rub;
 if(dt>0)pull({x:cx,y:.35,z:cy},-(wx*dv-tx*rub)*mass/dt,-(wy*dv-ty*rub)*mass/dt,0);
 t.omega*=.7;
 return dv;
}
/* One step of the tube, its rope and its riders. `pull(point,x,y,z)` puts a
 * force on the boat at a point of her own frame, as gear.js does for the
 * anchor. `ask` is the order: tube true to have it out, tubeRiders, tubeHold
 * for riders who hang on twice as hard. */
function step(s,c,g,ask,a,dt,pull,env){
 if(!can(c))return;
 if(!ask.tube){if(g.tube&&Math.hypot(s.vx,s.vy)<2.5)delete g.tube;else if(g.tube)g.tube.home=true;return;}
 if(!g.tube||g.tube.home&&Math.hypot(s.vx,s.vy)<2.5)g.tube=launch(s,c,ask.tubeRiders??2);
 const t=g.tube,P=root.SailPhysics;t.home=false;t.hold=!!ask.tubeHold;
 if(dt<=0)return;
 // Riders in the order: more get on at the tube, fewer step off it.
 const want=clamp(ask.tubeRiders??t.riders.length,0,TUBE.most);
 while(t.riders.length<want&&Math.hypot(t.vx,t.vy)<1)t.riders.push({on:true,grip:1,strength:GRIP.strengths[t.riders.length%3],x:0,y:0,vx:0,vy:0,away:0,climb:0});
 while(t.riders.length>want)t.riders.pop();
 const mass=TUBE.mass+aboard(t)*TUBE.rider,weight=mass*G;
 const h={x:Math.cos(t.theta),y:Math.sin(t.theta)},n={x:Math.sin(t.theta),y:-Math.cos(t.theta)};
 // The rope, from the towing eye to the front of the tube.
 const eye=P.bodyPoint(s,TOW[c.id]),fx=t.x+h.x*TUBE.front,fy=t.y+h.y*TUBE.front,fz=t.z+.15;
 const dx=eye.x-fx,dy=eye.y-fy,dz=eye.z-fz,d=Math.hypot(dx,dy,dz)||1,ux=dx/d,uy=dy/d,uz=dz/d;
 const ev=t.last?{x:(eye.x-t.last.x)/dt,y:(eye.y-t.last.y)/dt,z:(eye.z-t.last.z)/dt}:{x:s.vx,y:s.vy,z:0};t.last={x:eye.x,y:eye.y,z:eye.z};
 const fvx=t.vx-t.omega*h.y*TUBE.front,fvy=t.vy+t.omega*h.x*TUBE.front,rate=(ev.x-fvx)*ux+(ev.y-fvy)*uy+(ev.z-t.vz)*uz;
 const stretch=d-ROPE.length,tension=stretch>0?Math.max(0,ROPE.stiff*stretch+ROPE.damp*rate):0;
 t.jerk=Math.max(0,(tension-t.tension)/dt);t.tension=tension;
 // The boat feels the same pull, aft and a little down.
 if(tension>0)pull(TOW[c.id],-tension*ux,-tension*uy,-tension*uz);
 // The water under it, its own waves and the boat's wake, and how fast it rises.
 // The tube is 1.93 m long and 1.55 m wide: it lies on the mean of the water
 // under it, so short chop lifts it less than a long wave or a wake does.
 const spots=[[0,0],[.8,0],[-.8,0],[0,.6],[0,-.6]];let water=0,lift=0,lifts=0;
 for(const [a,b] of spots){const q=waterAt(s,env,t.x+h.x*a+n.x*b,t.y+h.y*a+n.y*b);water+=q.h/spots.length;if(q.vz!=null){lift+=q.vz;lifts++;}}
 const rise=lifts?lift/lifts:t.water==null?0:(water-t.water)/dt;t.water=water;
 const depth=water-t.z,wet=depth>-.02;t.air=!wet;
 // On the water: a round, flat tube that planes skids almost as freely sideways
 // as ahead, so its drag on the plane goes with its whole speed, a little more
 // across. Slow, it ploughs and is held much harder across. That is what lets
 // it swing out on the rope like a pendulum and whip round faster than the boat.
 const u=t.vx*h.x+t.vy*h.y,w=t.vx*n.x+t.vy*n.y,v=Math.hypot(u,w),speed=Math.abs(u),plane=smooth(2,6,v);
 const planing=weight*(DRAG.plane+DRAG.rise*v*v)/(v||1);
 const along=wet?mix(weight*DRAG.slow*v*Math.abs(u),planing*Math.abs(u),plane):.5*1.2*.6*u*u;
 const across=wet?mix(.5*RHO*(.10+.05*aboard(t))*w*w+25*Math.abs(w),DRAG.side*planing*Math.abs(w),plane):.5*1.2*.8*w*w;
 let ax=tension*ux/mass,ay=tension*uy/mass;
 // Drag never turns the tube round: it takes at most what way there is.
 const du=Math.min(speed,along/mass*dt)*Math.sign(u),dw=Math.min(Math.abs(w),across/mass*dt)*Math.sign(w);
 const before={x:t.vx,y:t.vy};
 t.vx+=ax*dt-du*h.x-dw*n.x;t.vy+=ay*dt-du*h.y-dw*n.y;
 t.x+=t.vx*dt;t.y+=t.vy*dt;
 const hit=knock(s,c,t,mass,dt,pull);t.hit=hit;if(hit>0)t.knocks=(t.knocks||0)+1;
 // Heave: floats on its air, follows a rising face and is thrown up by it.
 const k=RHO*G*TUBE.area,cv=1500;
 let vz=t.vz+(-G+(wet?k*Math.min(depth+.02,.4)/mass:-tension*uz/mass*0))*dt;
 if(wet){vz=(vz+cv/mass*dt*rise)/(1+cv/mass*dt);if(rise>0&&speed>3)vz=Math.max(vz,rise*.9);}
 const az=(vz-t.vz)/dt;t.vz=vz;t.z+=vz*dt;
 // It turns to the rope like a weather vane, and the water damps the swing.
 const inertia=mass*(TUBE.length**2+TUBE.width**2)/12;
 const torque=TUBE.front*(h.x*tension*uy-h.y*tension*ux)-(wet?(70+35*Math.hypot(t.vx,t.vy))*t.omega:2*t.omega);
 t.omega+=torque/inertia*dt;t.omega=clamp(t.omega,-6,6);t.theta+=t.omega*dt;
 // What the riders feel: the push across the tube, the snap of the rope and a hard landing.
 // Its change of velocity in the world is what their bodies feel: across the
 // tube a sideways push, along it the surge of the rope and the drag. (That
 // change already holds the turn of its path; its spin about itself is not felt.)
 const lean=((t.vx-before.x)*n.x+(t.vy-before.y)*n.y)/dt/G,sideG=Math.abs(lean),surge=((t.vx-before.x)*h.x+(t.vy-before.y)*h.y)/dt/G;
 // A body feels the push smoothed over a fifth of a second, not one step's spike.
 const feel=1-Math.exp(-dt/.2);t.feel=(t.feel??0)+(sideG-(t.feel??0))*feel;t.lean=(t.lean??0)+(lean-(t.lean??0))*feel;
 t.side=t.feel;t.surge=(t.surge??0)+(surge-(t.surge??0))*feel;t.bump=(t.bump??0)+(az/G-(t.bump??0))*feel;t.heave=t.bump;
  // A rope that snaps tight yanks them along it; lying on the tube with both
 // hands on the grips they take far more that way than across.
 const yank=GRIP.surge*Math.max(0,Math.abs(t.surge)-GRIP.yank);
 const strain=t.feel+yank+GRIP.skid*Math.abs(w)+GRIP.land*Math.max(0,t.bump-1.2);t.strain=strain;t.skid=GRIP.skid*Math.abs(w);t.snap=yank;
 for(const r of t.riders){
  if(r.on){
   const bear=GRIP.side*r.strength*(t.hold?1.6:1);
   if(strain>bear)r.grip-=(strain-bear)*GRIP.wear*dt;
   // A hard knock against her hull shakes them off at once.
   if(hit>KNOCK.toss*r.strength)r.grip-=(hit-KNOCK.toss*r.strength)*KNOCK.shake;else if(strain<bear*GRIP.calm)r.grip=Math.min(1,r.grip+GRIP.back*dt);
   if(r.grip<=0){
    // Off: thrown out across the tube with some of its way, then the water stops them.
    const side=Math.sign(w)||1;r.on=false;r.grip=0;r.away=0;r.climb=0;t.fallen++;
    r.x=t.x+n.x*side*.9;r.y=t.y+n.y*side*.9;r.vx=t.vx*.55+n.x*side*1.2;r.vy=t.vy*.55+n.y*side*1.2;
   }
   continue;
  }
  r.away+=dt;
  const ox=t.x-r.x,oy=t.y-r.y,gap=Math.hypot(ox,oy),slow=Math.hypot(t.vx,t.vy);
  r.vx*=Math.exp(-dt/.5);r.vy*=Math.exp(-dt/.5);
  // When the tube lies still close by, swim to it and climb on.
  if(gap<SWIM.reach&&slow<SWIM.still*1.4&&r.away>1.5){const sp=Math.min(SWIM.speed,gap/1.5);r.vx+=ox/gap*sp*(1-Math.exp(-dt/.5));r.vy+=oy/gap*sp*(1-Math.exp(-dt/.5));}
  r.x+=r.vx*dt;r.y+=r.vy*dt;
  if(gap<SWIM.climb&&slow<SWIM.still){r.climb+=dt;if(r.climb>SWIM.time){r.on=true;r.grip=1;r.away=0;}}else r.climb=0;
 }
}
// What the view and the bar need to know.
function read(s){
 const t=s.gear?.tube;if(!t)return null;
 return {x:t.x,y:t.y,z:t.z,vx:t.vx,vy:t.vy,theta:t.theta,lean:t.lean||0,tension:t.tension,air:t.air,riders:t.riders.map(r=>({on:r.on,grip:r.grip,x:r.x,y:r.y,climb:r.climb})),fallen:t.fallen,hold:t.hold};
}
root.SailingTube={TUBE,ROPE,TOW,GRIP,DRAG,KNOCK,knock,can,step,read,launch,waterAt};
});
