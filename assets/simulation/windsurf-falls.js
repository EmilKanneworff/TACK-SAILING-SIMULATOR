/* How the sailor on the board loses it, and what the fall looks like.
 * What goes wrong decides how he falls: a gust in the harness slings him over
 * the nose with the rig, a lull lets him down on his back to windward, a nose
 * that digs in stops the board but not him, a fin that lets go swings the board
 * away from under him, and a foil that draws air drops them both.
 * Each has its sign first, and on Svær there is a moment to save it. On Let he
 * shows the same signs and saves himself.
 * The times are read off film; see kilder.md with the reference pictures.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const PI=Math.PI,D=PI/180,G=9.81,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,wrap=a=>a-2*PI*Math.round(a/(2*PI));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);},ease=(a,b,dt,t)=>a+(b-a)*(1-Math.exp(-dt/t));
const V=(x,y,z)=>({x,y,z}),plus=(a,b,k=1)=>V(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
/* One line for each way to fall. `to`: which way he goes, ahead and to the side
   the sail is on. `along` and `up`: the speed he gets, over `push` seconds.
   `brake`: how much of the board's own braking he carries on through. `rig`: how
   far over the mast is at each moment, and which way from the nose it falls.
   `body`: at each moment how far his back leans the way he faces, how far his
   legs do, how long they are, how much of the boom his hands have let go of,
   and how far apart his feet are. */
const KINDS={
 gust:{span:1.15,how:'over',to:[.80,.60],along:2.6,up:2.1,push:.20,brake:.26,rig:{way:44,lean:[[.10,.05],[.25,.22],[.42,.55],[.60,.88],[.80,.998]]},
  body:[[.20,-4,-6,.88,0,.16],[.42,48,-50,.86,0,.22],[.62,90,-88,.82,.1,.30],[.80,116,-112,.74,.7,.32],[1.0,82,-74,.66,1,.28],[1.3,26,-20,.70,1,.20]]},
 nose:{span:1.40,how:'over',to:[.98,-.18],along:1.5,up:1.2,push:.22,brake:.32,rig:{way:30,lean:[[.35,.02],[.60,.18],[.85,.55],[1.05,.88],[1.25,.998]]},
  body:[[.22,6,10,.86,0,.16],[.46,18,34,.74,.4,.20],[.70,-8,68,.72,1,.25],[.95,-28,74,.74,1,.25],[1.40,0,14,.75,1,.20]]},
 vent:{span:1.30,how:'over',to:[.92,.39],along:1.9,up:.5,push:.18,brake:.25,rig:{way:30,lean:[[.18,.04],[.42,.30],[.65,.68],[.90,.95],[1.05,.998]]},
  body:[[.16,12,20,.64,0,.20],[.40,44,-14,.72,.2,.24],[.64,74,-54,.78,1,.28],[.92,56,-46,.72,1,.26],[1.30,8,0,.75,1,.20]]},
 over:{span:1.00,how:'over',to:[.35,.94],along:2.1,up:1.2,push:.20,brake:.10,
  body:[[.22,14,-6,.88,0,.16],[.45,52,-42,.85,.2,.22],[.70,82,-74,.78,1,.28],[1.0,24,-18,.75,1,.20]]},
 calm:{span:.95,how:'back',to:[-.06,-1],along:.9,up:0,push:.18,brake:.05,
  body:[[.22,-52,56,.80,0,.14],[.46,-74,74,.70,0,.16],[.72,-62,58,.70,.8,.20],[.95,-16,18,.75,1,.20]]},
 spin:{span:1.05,how:'back',to:[-.45,-.89],along:1.5,up:.5,push:.20,brake:.20,
  body:[[.20,-24,24,.86,0,.20],[.45,-50,54,.80,.3,.25],[.70,-60,70,.74,1,.30],[1.05,-10,14,.75,1,.20]]},
 back:{span:.95,how:'back',to:[-.55,-.84],along:1.1,up:.2,push:.20,brake:.10,
  body:[[.22,-40,44,.82,0,.16],[.46,-66,68,.72,.4,.20],[.72,-54,54,.72,1,.22],[.95,-14,16,.75,1,.20]]}
};
const SIGNS=['gust','nose','calm','spin','vent'];
// Seconds the warning of a gust stands, and seconds from too hard a pull until
// the sail has him over.
const WARN=1.2,GUST=1.0,HOLDS=1.6;
// A straight walk through the keys, with a soft step at each.
function at(keys,t,start){
 const all=start?[[0,...start],...keys]:keys;if(t<=all[0][0])return all[0].slice(1);
 for(let i=1;i<all.length;i++)if(t<all[i][0]){const a=all[i-1],b=all[i],u=(t-a[0])/(b[0]-a[0]),k=mix(u,u*u*(3-2*u),.5);return b.slice(1).map((x,j)=>mix(a[j+1],x,k));}
 return all.at(-1).slice(1);
}
/* The signs, from 0 to 1. At 1 he is thrown, on Svær. `might` is the pull the
   sail could give in the wind there is now. */
function watch(s,c,m,dt,hard,way,might){
 const P=m.peril??={why:null,level:0,gust:0,nose:0,calm:0,spin:0,vent:0,usual:might,held:0},grow=(k,on,up,down)=>{P[k]=clamp(P[k]+(on?dt/up:-dt/down),0,1);return P[k]>=1;};
 P.usual=ease(P.usual,might,dt,might<P.usual?2.2:.8);P.held=ease(P.held,m.hold||0,dt,.9);
 // Told before it is too late: more wind over the deck than a moment ago, the
 // sail loading up quicker than he has had it, or already too hard for him. In
 // a chop the pull jumps of itself, so each is taken over a third of a second.
 const aws=s.wind?.aws||0;P.quick=ease(P.quick??(m.hold||0),m.hold||0,dt,.3);P.breeze=ease(P.breeze??aws,aws,dt,2.5);P.now=ease(P.now??aws,aws,dt,.25);
 const told=hard&&m.act==='sail'&&m.rider.on&&(m.over>.14||P.quick-P.held>.17&&P.quick>.95||P.now>1.12*P.breeze&&P.quick>.9);
 P.warn=told?WARN:Math.max(0,(P.warn||0)-dt);
 const weight=c.mass*G,out=-(m.lee||1)*(s.crewCG?.z||0)-Math.abs(m.pull.roll||0)/weight,lull=might<.60*P.usual&&P.usual>.30*c.crewMass*G;
 // The line is still tight when the wind goes, and he cannot get out of it at once.
 P.fading=might<.86*P.usual&&P.usual>.30*c.crewMass*G&&Math.abs(s.omega||0)<.35;
 const dip=(s.pitch||0)-(m.slope||0);
 const gust=grow('gust',hard&&m.over>.08,GUST,HOLDS),inward=(m.bow||0)*(m.lee||1)>.2,calm=grow('calm',lull&&m.rig.hooked>0&&out>(P.calm>0?.08:.14),(hard?.70:1.60)*(inward?2.2:1),.35),spin=grow('spin',m.spin>.6,1.3,.5);
 // Her nose has to be in the water, and stay there, before it stops her.
 m.dug=dip<-.20&&way>6&&m.wetArea>.05?(m.dug||0)+dt:0;P.nose=way>5&&m.wetArea>.05?smooth(.09,.20,-dip):0;
 // How he shows it: drawn up and towards the sail by a gust, down on his heels
 // by a lull, and up off the edge when the fin lets go.
 const jerk=Math.max(P.gust,smooth(.25,.60,(m.hold||0)-P.held)*.6),sag=Math.max(P.calm,lull&&out>.05?.35:0);
 m.teeter=ease(m.teeter||0,jerk-(sag>.02?sag:0),dt,.10);
 if(P.spin>.15)m.loose=Math.max(m.loose||0,.5);
 let why=null,level=.12;for(const k of SIGNS)if(P[k]>level){level=P[k];why=k;}P.why=why;P.level=why?level:0;
 const side=()=>s.heel*m.lee>0?'over':'back';
 if(!hard)return Math.abs(s.heel||0)>1?side():(s.pitch||0)>.70?'back':null;
 // Let down on the water from the foil's height, she stops dead.
 if(m.fallen>0&&m.wetArea>.04){const blow=.25*Math.max(0,-(s.heaveVelocity||0))+.08*way;if(blow>.92)return 'vent';}
 return gust?(m.rig.hooked>0||m.strap>.5&&way>5?'gust':'over'):m.dug>.12?'nose':calm?'calm':spin?'spin':Math.abs(s.heel||0)>.75?side():(s.pitch||0)>.70?'back':null;
}
// How fast he can bring his weight in again when the pull is gone. Hanging in the
// line on Svær it takes him a moment to feel it, unless he is told to lean in.
const rising=(m,hard)=>!hard||!(m.rig.hooked>0)?3:(m.bow||0)*(m.lee||1)>.2?2.8:mix(.30,.95,smooth(.3,.9,m.peril?.calm||0));
/* Off he goes. From here he is a body of his own: thrown, falling, stopped by
   the water, and floating. The place is counted from the board, along the axes
   of the map, and the height from the still sea. */
function launch(s,c,m,why){
 const K=KINDS[why],B=root.SailingBoard,P=root.SailPhysics;m.why=why;m.fly=null;if(!K||!B||!P)return;
 const p=B.body(s,c),q=P.bodyOffset(s,p.pelvis),a=P.axes(s.theta),e=K.to,f=e[0],r=e[1]*m.lee,l=Math.hypot(f,r)||1,ex=(a.fx*f+a.rx*r)/l,ey=(a.fy*f+a.ry*r)/l;
 const face=worldFace(s,p.facing,a),legs=between(p.feet[0],p.feet[1]);
 // How he stood, in the same terms as the table.
 const H=[Math.cos(face)*a.fx+Math.sin(face)*a.fy,Math.cos(face)*a.rx+Math.sin(face)*a.ry],tilt=(x,y)=>{const o=P.bodyOffset(s,plus(y,x,-1));return Math.atan2(o.f*H[0]+o.r*H[1],o.up);};
 const back=tilt(p.pelvis,p.chest),leg=tilt(legs,p.pelvis);
 m.fly={why,t:0,x:q.f*a.fx+q.r*a.rx,y:q.f*a.fy+q.r*a.ry,z:(s.heave||0)+q.up,vx:0,vy:0,vz:0,ex,ey,face,turn:K.how==='over'?wrap(Math.atan2(ey,ex)-face):0,wet:0,hit:0,home:0,way:Math.hypot(s.vx,s.vy),bx:s.vx,by:s.vy,back:back/D,legs:-leg/D,long:clamp(Math.hypot(p.pelvis.x-legs.x,p.pelvis.y-legs.y,p.pelvis.z-legs.z),.6,.93)};
}
const between=(a,b)=>V((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
// The way a figure faces, from the board's own angle to the map's.
const worldFace=(s,facing,a)=>{const f=Math.cos(facing),r=-Math.sin(facing);return Math.atan2(f*a.fy+r*a.ry,f*a.fx+r*a.rx);};
function step(s,m,dt){
 const F=m.fly;if(!F)return;const K=KINDS[F.why],sea=m.sea||0;F.t+=dt;
 const ax=clamp((s.vx-F.bx)/dt,-14,14),ay=clamp((s.vy-F.by)/dt,-14,14);F.bx=s.vx;F.by=s.vy;
 if(!F.wet){
  if(F.t<=K.push){F.vx+=F.ex*K.along*dt/K.push;F.vy+=F.ey*K.along*dt/K.push;F.vz+=(K.up/K.push-(K.up?0:G*.6))*dt;}else F.vz-=G*dt;
  F.vx-=ax*K.brake*dt;F.vy-=ay*K.brake*dt;F.x+=F.vx*dt;F.y+=F.vy*dt;F.z+=F.vz*dt;
  if(F.z<sea+.06&&F.vz<0){F.wet=F.t;F.hit=Math.hypot(F.vz,(s.vx||0)*.35+F.vx,(s.vy||0)*.35+F.vy);}
  return;
 }
 // Under for a moment, and then up again to his shoulders.
 const slow=Math.exp(-dt*3.2);F.vx*=slow;F.vy*=slow;F.vz+=(26*(sea-.50-F.z)-6.6*F.vz)*dt;F.x+=F.vx*dt;F.y+=F.vy*dt;F.z+=F.vz*dt;
}
// The mast in the fall: over to one side from where it stood. `null` when the
// fall has no way of its own for it.
function rig(m){
 const F=m.fly,R=F&&KINDS[F.why].rig;if(!R)return null;const a=m.first,x0=-Math.sin(a.rake),z0=Math.cos(a.rake)*Math.sin(a.tilt),k=at(R.lean,F.t,[0])[0],sway=smooth(0,.25,F.t);
 const x=mix(x0*(1-sway*.6),Math.cos(R.way*D),k),z=mix(z0*(1-sway*.6),m.lee*Math.sin(R.way*D),k),y=Math.sqrt(Math.max(.0008,1-x*x-z*z));
 return {tilt:Math.atan2(z,y),rake:Math.asin(clamp(-x,-1,1)),sheet:mix(a.sheet,m.lee*10*D,smooth(0,.8,F.t)),wet:smooth(.94,1,k)};
}
// From level axes over the board to the board's own.
function into(P,s,f,r,up){
 const h=s.heel||0,p=s.pitch||0,ch=Math.cos(h),sh=Math.sin(h),cp=Math.cos(p),sp=Math.sin(p),uy=cp*up-sp*f;return V(cp*f+sp*up,ch*uy+sh*r,ch*r-sh*uy);
}
// Where his hips are now, in the board's axes.
function place(s,m){const F=m.fly,P=root.SailPhysics,a=P.axes(s.theta);return into(P,s,F.x*a.fx+F.y*a.fy,F.x*a.rx+F.y*a.ry,F.z-(s.heave||0));}
function pose(s,c,m,hands){
 const F=m.fly,K=KINDS[F.why],P=root.SailPhysics,B=root.SailingBoard,a=P.axes(s.theta),t=F.t,[back,legs,long,free,wide]=at(K.body,t,[F.back,F.legs,F.long,0,.15]);
 const face=F.face+F.turn*smooth(0,.38,t),f=Math.cos(face)*a.fx+Math.sin(face)*a.fy,r=Math.cos(face)*a.rx+Math.sin(face)*a.ry,H=into(P,s,f,r,0),U=into(P,s,0,0,1),R=into(P,s,-r,f,0);
 const pelvis=place(s,m),chest=plus(plus(pelvis,U,.5*Math.cos(back*D)),H,.5*Math.sin(back*D)),front=[Math.cos(back*D),-Math.sin(back*D)];
 // His legs kick a little on the way, never quite together.
 const kick=.10*Math.sin(t*9)*smooth(.2,.5,t),feet=[1,-1].map(k=>plus(plus(plus(pelvis,U,-long*Math.cos(legs*D+k*kick)),H,long*Math.sin(legs*D+k*kick)),R,k*wide));
 const loose=[1,-1].map(k=>plus(plus(plus(chest,H,.36*front[0]+.18*Math.sin(back*D)),U,.36*front[1]+.18*Math.cos(back*D)),R,k*.34)),held=hands.map((h,i)=>V(mix(h.x,loose[i].x,free),mix(h.y,loose[i].y,free),mix(h.z,loose[i].z,free)));
 const p=B.finish({chest,pelvis,feet,hands:held,facing:Math.atan2(-H.z,H.x),own:true,kneel:smooth(25,80,back)});p.lookYaw=PI/2+p.facing;p.lookDown=clamp(-back*D*.25,-.3,.2);return p;
}
// Between two moments, for the picture.
function between2(a,b,t){if(!a||!b||a.why!==b.why||b.t<a.t)return b;const F={...b};for(const k of ['t','x','y','z','home'])F[k]=mix(a[k],b[k],t);return F;}
root.WindsurfFalls={KINDS,watch,rising,launch,step,rig,place,pose,between:between2};
});
