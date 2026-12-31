/* Shared physics for craft that fly: a rigid body in six degrees of freedom,
 * lifting surfaces, a propeller, and contact with water and ground at points.
 * It does not use the boats' physics. It reads the world through a small
 * object (`world`) with the sea surface, the land and the wind, so the same
 * sea, waves and wind act on a seaplane, a helicopter and the boats.
 *
 * Frames. World: x east, y north (the boats' plane), z up, metres.
 * Body: x forward, y to the left, z up. Heading theta is the boats' heading:
 * the nose points along (cos theta, sin theta). The scene's pitch is nose up
 * positive and its roll right wing down positive.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const D=Math.PI/180,G=9.81,RHO_AIR=1.225,RHO_WATER=1025;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const finite=v=>Number.isFinite(v);

// Small vector helpers on plain arrays [x,y,z].
const V={
 add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
 sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
 scale:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],
 dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 len:a=>Math.hypot(a[0],a[1],a[2]),
 norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];}
};
// Quaternions [w,x,y,z] turning body vectors into world vectors.
const Q={
 mul:(a,b)=>[a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]],
 norm:q=>{const l=Math.hypot(q[0],q[1],q[2],q[3])||1;return [q[0]/l,q[1]/l,q[2]/l,q[3]/l];},
 rotate:(q,v)=>{const [w,x,y,z]=q,ix=w*v[0]+y*v[2]-z*v[1],iy=w*v[1]+z*v[0]-x*v[2],iz=w*v[2]+x*v[1]-y*v[0],iw=-x*v[0]-y*v[1]-z*v[2];
  return [ix*w+iw*-x+iy*-z-iz*-y,iy*w+iw*-y+iz*-x-ix*-z,iz*w+iw*-z+ix*-y-iy*-x];},
 inverse:q=>[q[0],-q[1],-q[2],-q[3]],
 // Heading about z, then pitch nose up, then roll right wing down.
 fromEuler:(theta,pitch,roll)=>{
  const yaw=[Math.cos(theta/2),0,0,Math.sin(theta/2)],nose=[Math.cos(-pitch/2),0,Math.sin(-pitch/2),0],bank=[Math.cos(roll/2),Math.sin(roll/2),0,0];
  return Q.norm(Q.mul(Q.mul(yaw,nose),bank));}
};
// The scene's angles from the attitude: heading, pitch nose up, roll right down.
function angles(q){
 const f=Q.rotate(q,[1,0,0]),l=Q.rotate(q,[0,1,0]),u=Q.rotate(q,[0,0,1]);
 const theta=Math.atan2(f[1],f[0]),pitch=Math.asin(clamp(f[2],-1,1));
 // Roll: how far the left wing has risen, as the last of the three turns.
 const roll=Math.atan2(l[2],u[2]);
 return {theta,pitch,roll,up:u,forward:f,left:l};
}

function createBody(card,{x=0,y=0,z=0,theta=0,pitch=0,roll=0,vx=0,vy=0,vz=0}={}){
 return {x,y,z,vx,vy,vz,q:Q.fromEuler(theta,pitch,roll),w:[0,0,0],time:0,
  crashed:null,events:[],contacts:[],card};
}
// Velocity of a body point (body offset r) in world, without wind.
function pointVelocity(s,r){
 const wr=V.cross(s.w,r),world=Q.rotate(s.q,wr);
 return [s.vx+world[0],s.vy+world[1],s.vz+world[2]];
}
function pointWorld(s,r){const p=Q.rotate(s.q,r);return [s.x+p[0],s.y+p[1],s.z+p[2]];}

// Collects forces (world) and moments (body) for one step.
function accumulator(s){
 const F=[0,0,0],M=[0,0,0],qi=Q.inverse(s.q);
 return {F,M,
  // A world force at a body point.
  at(force,r){F[0]+=force[0];F[1]+=force[1];F[2]+=force[2];const fb=Q.rotate(qi,force),m=V.cross(r,fb);M[0]+=m[0];M[1]+=m[1];M[2]+=m[2];},
  // A body force at a body point.
  body(force,r){const fw=Q.rotate(s.q,force);F[0]+=fw[0];F[1]+=fw[1];F[2]+=fw[2];const m=V.cross(r,force);M[0]+=m[0];M[1]+=m[1];M[2]+=m[2];},
  moment(m){M[0]+=m[0];M[1]+=m[1];M[2]+=m[2];},
  toBody:v=>Q.rotate(qi,v),toWorld:v=>Q.rotate(s.q,v)};
}
// Semi-implicit Euler with a diagonal inertia [Ixx,Iyy,Izz] about the centre of mass.
function integrate(s,acc,mass,inertia,dt){
 s.vx+=acc.F[0]/mass*dt;s.vy+=acc.F[1]/mass*dt;s.vz+=(acc.F[2]/mass-G)*dt;
 const [I1,I2,I3]=inertia,w=s.w;
 // Euler's equations: I dw/dt = M - w x (I w).
 const gyro=V.cross(w,[I1*w[0],I2*w[1],I3*w[2]]);
 w[0]+=(acc.M[0]-gyro[0])/I1*dt;w[1]+=(acc.M[1]-gyro[1])/I2*dt;w[2]+=(acc.M[2]-gyro[2])/I3*dt;
 for(let i=0;i<3;i++)w[i]=clamp(w[i],-12,12);
 s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;
 const dq=Q.mul(s.q,[0,w[0]*dt/2,w[1]*dt/2,w[2]*dt/2]);
 s.q=Q.norm([s.q[0]+dq[0],s.q[1]+dq[1],s.q[2]+dq[2],s.q[3]+dq[3]]);
}

// A lift curve that rises with the slope, rounds over at the stall and falls
// to a flat plate's after it. alpha in radians. Returns [cl,cd extra].
// The stall angle is the wing's own angle (a flap lowers it), and zero is the
// angle of no lift (a flap makes it negative).
function liftCurve(alpha,{slope=5.0,stall=15*D,clMax=1.5,after=.75,zero=0}={}){
 const sign=alpha-zero<0?-1:1,edge=sign>0?stall:stall-2*zero,m=Math.abs(alpha-(sign>0?0:2*zero)),lin=a=>slope*(a-zero);
 const top=Math.min(clMax,Math.abs(lin(sign*edge))),knee=edge-3*D;
 if(sign>0?alpha<knee:alpha>-knee+2*zero)return [lin(alpha),0];
 // A rounded top over the last three degrees before the stall.
 if(m<edge){const t=(m-knee)/(3*D),from=Math.abs(lin(sign*knee));return [sign*mix(from,Math.max(from,top),Math.sin(t*Math.PI/2)),0];}
 // Past it the lift drops over five degrees, then follows a flat plate.
 const plate=1.1*Math.abs(Math.sin(2*m)),drop=smooth(edge,edge+5*D,m);
 return [sign*mix(top,Math.max(top*after,Math.min(top,plate)),drop),drop*1.2*Math.sin(m)**2];
}

// A lifting surface: area, chord axis and its normal in body axes, a point,
// a lift curve, a control flap that adds lift. Air velocity is relative (wind removed).
// `wash` is extra air speed along the chord, from the propeller's slipstream.
function surface(acc,s,air,surf,deflect=0,wash=0,ground=1){
 const r=surf.at,vWorld=V.sub(pointVelocity(s,r),air.at(pointWorld(s,r))),v=acc.toBody(vWorld);
 const chord=surf.chord||[1,0,0],normal=surf.normal||[0,0,1];
 // u: speed of the surface through the air along its chord; wn: air coming from
 // below the surface. Their angle is the angle of attack.
 const u=V.dot(v,chord)+wash,wn=-V.dot(v,normal),speed2=u*u+wn*wn;
 if(speed2<1e-4)return {alpha:0,q:0,cl:0,cd:0};
 const q=.5*RHO_AIR*speed2,len=Math.sqrt(speed2),alpha=Math.atan2(wn,Math.abs(u));
 const c=surf.curve||{},flap=surf.flap||{};
 const [cl0,cdStall]=liftCurve(alpha,{...c,stall:(c.stall??15*D)-(flap.stall||0)*Math.abs(deflect),clMax:(c.clMax??1.5)+(flap.lift||0)*deflect,zero:(c.zero||0)-(flap.alpha||0)*deflect});
 // Going backwards a surface is only a plate in the stream.
 const cl=u<0?0:cl0*(ground<1?mix(1,1.08,1-ground):1);
 const cd=u<0?1.2*Math.abs(Math.sin(alpha))+.05:(surf.cd0??.02)+(flap.drag||0)*Math.abs(deflect)+cdStall+(surf.induced?cl*cl*surf.induced*ground:0);
 // Drag along the air's own motion past the surface, lift square to it.
 const dragDir=[(-u*chord[0]+wn*normal[0])/len,(-u*chord[1]+wn*normal[1])/len,(-u*chord[2]+wn*normal[2])/len];
 const liftDir=[(wn*chord[0]+u*normal[0])/len,(wn*chord[1]+u*normal[1])/len,(wn*chord[2]+u*normal[2])/len];
 const k=q*surf.area;
 acc.body([liftDir[0]*k*cl+dragDir[0]*k*cd,liftDir[1]*k*cl+dragDir[1]*k*cd,liftDir[2]*k*cl+dragDir[2]*k*cd],r);
 return {alpha,q,cl,cd,u};
}
// Ground effect on induced drag (Wieselsberger): 1 from about a span up, less
// near the surface: 23.5 % less at a quarter span and 47.6 % at a tenth, as the
// FAA handbooks give it. h is the wing's height above the surface, b the span.
function groundFactor(h,b){const r=Math.max(.02,h)/b;return 1-Math.max(0,(1-1.32*r)/(1.05+7.4*r));}

// A propeller giving thrust along the body x axis: from its power and the
// airspeed, capped by the static thrust. Returns thrust in newtons.
function propThrust(power,airspeed,{statik,eta=.8}={}){
 const v=Math.max(0,airspeed),vs=eta*power/Math.max(1,statik);
 return eta*power/Math.sqrt(v*v+vs*vs);
}

// Wind at a world point, including the craft's height above the water: a
// boundary layer that grows to the reference wind at 10 m.
function airOf(world,t){
 return {at:p=>{const w=world.wind?.(p[0],p[1],t)||[0,0];const h=Math.max(.2,p[2]-(world.water?.(p[0],p[1],t)??0)),k=clamp(Math.log(h/.0002)/Math.log(10/.0002),.3,1.3);return [w[0]*k,w[1]*k,0];}};
}

// Contact with ground and water at a body point: a stiff, damped spring with
// friction against the ground; buoyancy is the caller's (floats).
function groundContact(acc,s,world,r,{k=60000,c=6000,mu=.6}={}){
 const p=pointWorld(s,r),g=world.ground?.(p[0],p[1]);if(g==null||!finite(g))return null;
 const depth=g-p[2];if(depth<=0)return null;
 const v=pointVelocity(s,r),n=Math.max(0,k*depth-c*v[2]);
 const slide=[v[0],v[1]],sl=Math.hypot(slide[0],slide[1]),f=Math.min(mu*n,sl*c);
 acc.at([sl>1e-3?-slide[0]/sl*f:0,sl>1e-3?-slide[1]/sl*f:0,n],r);
 return {p,depth,n,v};
}

// The world as the flying craft see it. Plain functions so that tests can
// make a flat calm sea or a hill.
// water(x,y,t): the sea's height in metres. sea(x,y,t): the same point in full,
// {height, slopeX, slopeY, vx, vy, vz} as SailingPhysics.waveAt gives it, for
// floats that feel the slope and the water's own motion. ground(x,y): dry land,
// quay or roof height, or null over water. wind(x,y,t): [vx,vy], the way the air
// moves, at 10 m. obstacles(x,y,z,r): a reason string when the craft hits a
// house, bridge or mast, else null. solid(x,y,z): what stands at that very point
// (a house, a mast, a quay, a tree), as words after "ramte", else null; a rotor's
// blade tips are tried against it. edge(x,y): {nx,ny} pointing back in, near
// the map's edge.
//
// Input to a craft's step, all optional: pitch, roll, yaw -1..1 (stick and
// pedals: pitch +1 is the stick forward, roll +1 right, yaw +1 right pedal);
// climb -1..1 (W/S held: Easy climbs or sinks, Hard moves the collective or
// throttle lever, which stays where it is left); engine 'start' or 'stop'.
// A craft's own taps (flaps, water rudder) come through its tap() in air-mode.js.
function world({water=()=>0,sea=null,ground=()=>null,wind=()=>[0,0],obstacles=()=>null,solid=null,edge=null,ceiling=1500}={}){
 return {water,sea:sea||((x,y,t)=>({height:water(x,y,t),slopeX:0,slopeY:0,vx:0,vy:0,vz:0})),ground,wind,obstacles,solid,edge,ceiling};
}
// Checks the craft against the map's edge and the height limit, and pushes it back.
// At the edge of the map the craft is turned back in: her way and her nose are
// swung round together, as in a turn, faster the deeper she is in the edge zone
// (edge(x, y) gives the way in, nx and ny, and may give depth and zone in metres), so the air still meets her from ahead. At the very edge
// whatever way still goes out is taken off.
function limits(s,w,dt=1/60){
 if(w.edge){const e=w.edge(s.x,s.y);if(e){const out=s.vx*e.nx+s.vy*e.ny;
  if(out<0){const deep=clamp((e.depth??30)/(e.zone??60),0,1),side=s.vx*e.ny-s.vy*e.nx>=0?1:-1,a=side*(.35+1.2*deep)*dt,c=Math.cos(a),sn=Math.sin(a);
   const vx=s.vx*c-s.vy*sn,vy=s.vx*sn+s.vy*c;s.vx=vx;s.vy=vy;s.q=Q.norm(Q.mul([Math.cos(a/2),0,0,Math.sin(a/2)],s.q));
   if(deep>=1){const o=Math.min(0,s.vx*e.nx+s.vy*e.ny);s.vx-=e.nx*o;s.vy-=e.ny*o;}}
  s.events.push('kant');}}
 // Above the ceiling the climb is taken off, all of it within twenty metres.
 if(s.z>w.ceiling&&s.vz>0){s.vz=Math.min(s.vz*.9,Math.max(0,(w.ceiling+20-s.z)*.5));if(!s.events.includes('loft'))s.events.push('loft');}
}

root.TackAir={D,G,RHO_AIR,RHO_WATER,clamp,mix,smooth,finite,V,Q,angles,createBody,pointVelocity,pointWorld,accumulator,integrate,liftCurve,surface,groundFactor,propThrust,airOf,groundContact,world,limits};
});
