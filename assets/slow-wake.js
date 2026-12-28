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
const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=limit((x-a)/(b-a));return t*t*(3-2*t);};
const G=9.81,HULLS=2;

class SlowWake{
  constructor(T){
    this.uniforms={slowWakeAt:{value:Array.from({length:HULLS},()=>new T.Vector4())},slowWakeRun:{value:new T.Vector4()},slowWakeHulls:{value:0}};
    this.strength=0;this.time=null;
  }
  update(s,actor){
    const m=actor.model,P=actor.sceneView?.P||root.SailPhysics,a=P.axes(s.theta),vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0);
    const V=vx*a.fx+vy*a.fy,dt=this.time==null?Infinity:s.time-this.time;this.time=s.time;
    const beam=m.hullBeam??m.beam,upright=smooth(.8,.35,Math.abs(s.heel||0))*smooth(.1,.6,s.foiling?.hullWetFraction??1);
    // The hull drives them. When she stops they run out within seconds.
    const wanted=smooth(.22,.55,V)*smooth(4.2,2.4,V)*upright*limit(.7+.3*beam,0,2);
    this.strength+=(wanted-this.strength)*(dt>=0&&dt<1.5?1-Math.exp(-dt/(wanted>this.strength?1.2:2.6)):1);
    const u=this.uniforms;
    if(this.strength<.04||s.capsized){u.slowWakeHulls.value=0;return;}
    const offsets=actor.isCat?m.hullOffsets:[0],stem=m.hullSections?.at(-1)?.[0]??m.length*.46;
    offsets.slice(0,HULLS).forEach((z,i)=>u.slowWakeAt.value[i].set(s.x+stem*a.fx+z*a.rx,-(s.y+stem*a.fy+z*a.ry),a.fx,-a.fy));
    // One over the radius of the turn she is in.
    u.slowWakeRun.value.set(Math.max(.4,V),m.length,this.strength,limit(-(s.omega||0)/Math.max(.4,V),-.12,.12));
    u.slowWakeHulls.value=Math.min(HULLS,offsets.length);
  }
}
const shader=`
  uniform vec4 slowWakeAt[${HULLS}];uniform vec4 slowWakeRun;uniform int slowWakeHulls;
  // How steep the waves are round about, crests and troughs alike. The sun is
  // spread by it (index.html), so it must not swing with the phase of a wave.
  float slowWakeSteep=0.;
  // Slope (d/dback, d/dside) of the waves from one point, at its own distance,
  // and their steepness.
  vec3 kelvin(float back,float side,float k0,vec4 px,float stray){
    float r=length(vec2(back,side)),T=side/max(.001,back);
    if(back<.05||T>.3535)return vec3(0.);
    float root=sqrt(max(0.,1.-8.*T*T)),near=max(T,.001);
    // Both trains are highest where they meet, along the arms.
    float reach=.32/sqrt(1.+.03*k0*r)*min(1.9,inversesqrt(sqrt(max(.06,root))))*(1.-smoothstep(.33,.3535,T));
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
      float height=reach*fine*shown*exp(-k/26.)*(1.-smoothstep(38.,70.,k));
      sum+=vec3(vec2(1.,-t)/s*sin(phase),1.)*height;
    }
    return sum;
  }
  // lift: how high the other short waves stand here, one on average.
  vec2 slowWake(vec2 p,vec2 lift){
    vec2 sum=vec2(0.),dx=dFdx(p),dy=dFdy(p);
    for(int i=0;i<${HULLS};i++){
      if(i>=slowWakeHulls)break;
      vec2 d=p-slowWakeAt[i].xy,f=slowWakeAt[i].zw,r=vec2(-f.y,f.x);
      float back=-dot(d,f),side=dot(d,r),k0=9.81/(slowWakeRun.x*slowWakeRun.x);
      // In a turn she has come along an arc. The pattern lies along it: how far
      // back is counted round the arc, and the side is out from it.
      float bend=slowWakeRun.w;
      if(abs(bend)>.002){
        float wide=1./abs(bend),toward=sign(bend);vec2 spoke=vec2(back,wide-toward*side);
        float round_=atan(spoke.x,spoke.y);
        side=toward*(wide-length(spoke));back=wide*round_;
        float c=cos(round_),s=toward*sin(round_);vec2 ahead=f;f=ahead*c-r*s;r=r*c+ahead*s;
      }
      if(back<0.||back>16.+slowWakeRun.x*22.||abs(side)>.36*back)continue;
      // Even in still water the crests are never ruled lines: a little drift and
      // the eddies she left behind bend them, slowly and differently along each arm.
      float eddy=sin(.23*p.x+.17*p.y+.05*slowWakeAt[i].x)+sin(-.13*p.x+.29*p.y+1.7)+.6*sin(.41*p.x-.33*p.y+4.1);
      float stray=.9*lift.x+.55*eddy;
      float port=sign(side);vec4 px=vec4(-dot(dx,f),port*dot(dx,r),-dot(dy,f),port*dot(dy,r));
      // The stem starts one pattern and the stern another, with the trough first.
      vec3 own=kelvin(back,abs(side),k0,px,stray)*exp(-back/(8.+slowWakeRun.x*14.));
      float astern=back-slowWakeRun.y*.94;
      vec3 aft=.7*kelvin(astern,abs(side),k0,px,stray)*exp(-max(0.,astern)/(8.+slowWakeRun.x*14.));
      own=vec3(own.xy-aft.xy,own.z+aft.z);
      // With no other waves about the ripples are low and fade in patches; in an
      // ordinary sea, lift near one, they keep their old height.
      float patchy=.75+.25*sin(.19*p.x-.11*p.y+2.3)*sin(.07*p.x+.15*p.y);
      float kept=clamp(.45+.72*lift.x+.38*lift.y,.12,1.25)*mix(patchy,1.,clamp(lift.x,0.,1.));
      sum+=(-f*own.x+r*own.y*port)*kept;slowWakeSteep+=own.z*kept*slowWakeRun.z;
    }
    // No ripple stands steeper than about thirteen degrees.
    sum*=slowWakeRun.z;return sum/(1.+2.2*length(sum));
  }
`;
root.TackSlowWake={SlowWake,shader};
})(globalThis);
