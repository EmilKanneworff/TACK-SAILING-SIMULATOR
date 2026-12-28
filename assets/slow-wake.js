(function(root){
'use strict';
// The ripples of a boat that hardly moves. A ship at two knots makes waves of
// two thirds of a metre, and near the track a hand's breadth. That is finer
// than the grid of the sea can carry, so here they are slopes on its surface.
//
// The pattern is Kelvin's: every wave keeps up with the ship along its own
// bearing, k = g/V^2 (1 + t^2) with t the tangent of the bearing, and at a
// point `back` astern and `side` out two of them stand still in phase:
// t = (1 -+ sqrt(1 - 8 T^2)) / 4T, where T = side/back.
//
// The waves stay where she made them. The pattern lies along her track, each
// place with the speed she passed it at, and a wave is only there if she was
// already making waves when its energy set out: it travels at its group speed,
// half as fast as its crests, so the front of the pattern does too. When she
// stops or turns, what is on the water runs on as before.
//
// A long hull running faster carries her own waves on the grid, but not the
// short ones that leave her track at a slant and make the V inside her arms.
// Those are drawn here too, from the same track.
const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=limit((x-a)/(b-a));return t*t*(3-2*t);};
const G=9.81,HULLS=2,POINTS=16,SPANS=24,SPAN=2;

class SlowWake{
  constructor(T){
    const list=(n,make)=>Array.from({length:n},make);
    this.uniforms={slowWakeAt:{value:list(HULLS,()=>new T.Vector4())},slowWakeRun:{value:new T.Vector4()},slowWakeHulls:{value:0},
      slowWakeTrack:{value:list(POINTS,()=>new T.Vector4())},slowWakeCount:{value:0},slowWakeThen:{value:list(SPANS/4,()=>new T.Vector4())},slowWakeBox:{value:new T.Vector4()}};
    this.clear();
  }
  clear(){this.strength=0;this.time=null;this.track=[];this.log=[];this.way=null;}
  // How strongly she made waves `ago` seconds ago.
  made(ago){
    const at=this.time-ago,log=this.log;
    for(let i=0;i<log.length;i++)if(log[i].t<=at){
      const older=log[i],newer=log[i-1]??older;
      return newer===older?older.strength:older.strength+(newer.strength-older.strength)*(at-older.t)/(newer.t-older.t);
    }
    return 0;
  }
  update(s,actor){
    const m=actor.model,P=actor.sceneView?.P||root.SailPhysics,a=P.axes(s.theta),vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0);
    const V=vx*a.fx+vy*a.fy,stem=m.hullSections?.at(-1)?.[0]??m.length*.46;
    const x=s.x+stem*a.fx,y=s.y+stem*a.fy,dt=this.time==null?0:s.time-this.time;
    if(dt<0||dt>1.5||this.way&&Math.hypot(x-this.way.at.x,y-this.way.at.y)>20)this.clear();
    this.time=s.time;
    const beam=m.hullBeam??m.beam,upright=smooth(.8,.35,Math.abs(s.heel||0))*smooth(.1,.6,s.foiling?.hullWetFraction??1);
    // The hull drives them. She makes none lying still or running fast.
    const wanted=s.capsized?0:smooth(.22,.55,V)*smooth(4.2,2.4,V)*upright*limit(.7+.3*beam,0,2);
    this.strength+=(wanted-this.strength)*(dt>0&&dt<1.5?1-Math.exp(-dt/1.2):1);
    if(!this.log.length||s.time-this.log[0].t>=.5){this.log.unshift({t:s.time,strength:this.strength});this.log.length=Math.min(this.log.length,(SPANS+1)*SPAN*2);}
    // The source of the pattern: her stem, and once she has lost her way, a
    // place that runs on as she last did, for what is still on the water.
    if(V>.3||!this.way)this.way={at:{x,y},from:{x,y},since:s.time,V:limit(V,.4,6),fx:a.fx,fy:a.fy};
    else{const on=this.way,run=on.V*(s.time-on.since);on.at={x:on.from.x+on.fx*run,y:on.from.y+on.fy*run};}
    const front={x:this.way.at.x,y:this.way.at.y,t:s.time,V:this.way.V},track=this.track,last=track[0];
    const bent=track[1]&&Math.abs(Math.atan2((front.x-last.x)*(last.y-track[1].y)-(front.y-last.y)*(last.x-track[1].x),(front.x-last.x)*(last.x-track[1].x)+(front.y-last.y)*(last.y-track[1].y)))>.14;
    const gone=last?Math.hypot(front.x-last.x,front.y-last.y):Infinity;
    if(!last||gone>3||gone>1&&bent){track.unshift(front);track.length=Math.min(track.length,POINTS-1);}
    const u=this.uniforms,now=this.made(0);
    let any=now>.04||m.length>7&&track.some(p=>p.V>2.8);
    u.slowWakeThen.value.forEach((v,i)=>{const four=[0,1,2,3].map(j=>this.made((i*4+j)*SPAN));v.set(...four);any||=four.some(h=>h>.04);});
    const points=Math.hypot(front.x-track[0].x,front.y-track[0].y)>.05?[front,...track]:track;
    if(!any||points.length<2){u.slowWakeHulls.value=0;return;}
    const offsets=actor.isCat?m.hullOffsets:[0],far=2.2*m.length+40;
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    points.forEach((p,i)=>{
      u.slowWakeTrack.value[i].set(p.x,-p.y,s.time-p.t,p.V);
      x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,-p.y);z1=Math.max(z1,-p.y);
    });
    u.slowWakeCount.value=points.length;
    const wide=Math.min(far,(x1-x0+z1-z0)*.36+4);u.slowWakeBox.value.set(x0-wide,z0-wide,x1+wide,z1+wide);
    offsets.slice(0,HULLS).forEach((z,i)=>u.slowWakeAt.value[i].set(z,0,0,0));
    u.slowWakeRun.value.set(this.way.V,m.length,1,0);
    u.slowWakeHulls.value=Math.min(HULLS,offsets.length);
  }
}
const shader=`
  uniform vec4 slowWakeAt[${HULLS}];uniform vec4 slowWakeRun;uniform int slowWakeHulls;
  // Her track, newest first: place, seconds since she was there, speed there.
  uniform vec4 slowWakeTrack[${POINTS}];uniform int slowWakeCount;uniform vec4 slowWakeThen[${SPANS/4}];uniform vec4 slowWakeBox;
  // How steep the waves are round about, crests and troughs alike. The sun is
  // spread by it (index.html), so it must not swing with the phase of a wave.
  float slowWakeSteep=0.;
  // How strongly she made waves \`ago\` seconds ago.
  float slowWakeMade(float ago){
    float at=max(0.,ago)/${SPAN}.;
    if(at>=${SPANS-1}.)return 0.;
    int i=int(at);
    return mix(slowWakeThen[i/4][i-i/4*4],slowWakeThen[(i+1)/4][i+1-(i+1)/4*4],fract(at));
  }
  // Slope (d/dback, d/dside) of the waves from one point, at its own distance,
  // and their steepness.
  vec3 kelvin(float back,float side,float k0,vec4 px,float stray,float passed){
    float r=length(vec2(back,side)),T=side/max(.001,back);
    if(back<.05||T>.3535)return vec3(0.);
    float root=sqrt(max(0.,1.-8.*T*T)),near=max(T,.001);
    // Both trains are highest where they meet, along the arms.
    // A long hull's arms are kept from standing out as ruled lines.
    float big=smoothstep(7.,11.,slowWakeRun.y);
    float reach=.32/sqrt(1.+.03*k0*r)*min(mix(1.9,1.35,big),inversesqrt(sqrt(max(.06,root))))*(1.-smoothstep(mix(.33,.29,big),.3535,T));
    vec3 sum=vec3(0.);
    for(int i=0;i<2;i++){
      float t=(1.+(i==0?-root:root))/(4.*near),s=sqrt(1.+t*t),k=k0*s*s;
      if(k>70.)continue;
      // The other waves in the sea push each crest a little to and fro, so no two
      // of them lie quite alike.
      float phase=k0*s*(back-side*t)+stray*min(3.4,.16*k);
      // Waves the grid of the sea carries itself are drawn there.
      float fine=smoothstep(.10,.26,.33*k/6.2832);
      // Faded out where a pixel is wider than the wave.
      vec2 run=k0*s*vec2(1.,-t);float shown=1.-smoothstep(1.1,2.8,abs(dot(run,px.xy))+abs(dot(run,px.zw)));
      // Its energy set out at the group speed, longer ago than she passed here.
      float height=reach*fine*shown*exp(-k/26.)*(1.-smoothstep(38.,70.,k))*slowWakeMade(passed/(1.-.5/(s*s)));
      sum+=vec3(vec2(1.,-t)/s*sin(phase),1.)*height;
    }
    return sum;
  }
  // The short slanting waves of a long hull running fast: one train from a
  // source, t being the steeper of the two bearings that stand still here.
  vec2 slant(float back,float side,float k0,vec4 px,float stray){
    float T=side/max(.001,back);
    if(back<.5||T>.35||T<.05)return vec2(0.);
    float root=sqrt(max(0.,1.-8.*T*T)),t=(1.+root)/(4.*T),s=sqrt(1.+t*t),k=k0*s*s,wide=6.2832/k;
    // Longer ones the grid draws; shorter ones are lost in the broken water.
    float share=smoothstep(.7,1.4,wide)*(1.-smoothstep(3.5,6.,wide));
    vec2 run=k0*s*vec2(1.,-t);share*=1.-smoothstep(1.1,2.8,abs(dot(run,px.xy))+abs(dot(run,px.zw)));
    float height=.24*share*smoothstep(.05,.12,T)*inversesqrt(1.+.06*length(vec2(back,side)));
    return vec2(1.,-t)/s*sin(k0*s*(back-side*t)+.35*stray)*height;
  }
  // lift: how high the other short waves stand here, one on average.
  vec2 slowWake(vec2 p,vec2 lift){
    vec2 sum=vec2(0.),dx=dFdx(p),dy=dFdy(p);
    if(slowWakeHulls<1||any(lessThan(p,slowWakeBox.xy))||any(greaterThan(p,slowWakeBox.zw)))return sum;
    // The place on her track abeam of here.
    float best=1e9,passed=0.,speed=1.;vec2 foot=vec2(0.),f=vec2(1.,0.);bool ahead=false;
    for(int i=0;i<${POINTS-1};i++){
      if(i>=slowWakeCount-1)break;
      vec4 newer=slowWakeTrack[i],older=slowWakeTrack[i+1];vec2 leg=newer.xy-older.xy;
      float along=dot(p-older.xy,leg)/max(1e-4,dot(leg,leg)),held=clamp(along,0.,1.);
      vec2 q=older.xy+leg*held,off=p-q;float away=dot(off,off);
      if(away<best){best=away;foot=q;f=normalize(leg);passed=mix(older.z,newer.z,held);speed=mix(older.w,newer.w,held);ahead=i==0&&along>1.;}
    }
    if(ahead)return sum;
    vec2 r=vec2(-f.y,f.x);
    for(int i=0;i<${HULLS};i++){
      if(i>=slowWakeHulls)break;
      float back=passed*speed,side=dot(p-foot,r)-slowWakeAt[i].x,k0=9.81/(speed*speed);
      // A long hull's slow ripples are spent within a couple of her lengths.
      float big=smoothstep(7.,11.,slowWakeRun.y),far=mix(16.+speed*22.,2.2*slowWakeRun.y+4.,big),run_=mix(8.+speed*14.,4.+.5*slowWakeRun.y+speed*4.,big);
      float quick=big*smoothstep(2.8,3.8,speed);
      if(back<0.||back>mix(far,4.*slowWakeRun.y,quick)||abs(side)>.36*back)continue;
      float ending=1.-smoothstep(.6*far,far,back);
      // Even in still water the crests are never ruled lines: a little drift and
      // the eddies she left behind bend them, slowly and differently along each arm.
      float eddy=sin(.23*p.x+.17*p.y+3.*slowWakeAt[i].x)+sin(-.13*p.x+.29*p.y+1.7)+.6*sin(.41*p.x-.33*p.y+4.1);
      float stray=.9*lift.x+.55*eddy;
      float port=sign(side);vec4 px=vec4(-dot(dx,f),port*dot(dx,r),-dot(dy,f),port*dot(dy,r));
      if(quick>0.){
        vec2 v=slant(back,abs(side),k0,px,stray)-.7*slant(back-slowWakeRun.y*.94,abs(side),k0,px,stray);
        v*=quick*exp(-back/(2.*slowWakeRun.y));
        sum+=-f*v.x+r*v.y*port;slowWakeSteep+=.5*length(v);
      }
      if(back>far)continue;
      // The stem starts one pattern and the stern another, with the trough first.
      vec3 own=kelvin(back,abs(side),k0,px,stray,passed)*exp(-back/run_);
      float astern=back-slowWakeRun.y*.94;
      vec3 aft=.7*kelvin(astern,abs(side),k0,px,stray,astern/speed)*exp(-max(0.,astern)/run_);
      own=vec3(own.xy-aft.xy,own.z+aft.z);
      // With no other waves about the ripples are low and fade in patches; in an
      // ordinary sea, lift near one, they keep their old height.
      float patchy=.75+.25*sin(.19*p.x-.11*p.y+2.3)*sin(.07*p.x+.15*p.y);
      // On still harbour water a heavy hull's ripples only rock the mirror.
      float kept=clamp(mix(.45,.24,big)+mix(.72,.93,big)*lift.x+.38*lift.y,.12,1.25)*mix(patchy,1.,clamp(lift.x,0.,1.))*ending;
      sum+=(-f*own.x+r*own.y*port)*kept;slowWakeSteep+=own.z*kept;
    }
    // No ripple stands steeper than about thirteen degrees.
    return sum/(1.+2.2*length(sum));
  }
`;
root.TackSlowWake={SlowWake,shader};
})(globalThis);
