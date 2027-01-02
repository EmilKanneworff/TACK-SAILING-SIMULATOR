(function(root){
'use strict';
// The sharp V that every hull draws behind her. The grid of the sea is 0.75 m
// and cannot carry a crest that fine, so the two arms of Kelvin's pattern are
// slopes on its surface: one crisp ridge along each arm with its hollow inside,
// and the short slanting crests behind it that stand at the cusp, their wave
// direction 35.26 degrees off the track. The arms follow where the boat has
// been. Physics does not read this; the hulls' water does that.
// An arm is never one long ridge. It is a row of short crests, each set a
// little further out than the one before, with smooth water between them.
// Within a boat length it has broken up into them, and further off they widen,
// weaken and die.
const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=limit((x-a)/(b-a));return t*t*(3-2*t);},mix=(a,b,t)=>a+(b-a)*t;
// A very broad hull, a car ferry's, ploughs up a far heavier arm.
const broad=beam=>mix(1,1.8,smooth(5,11,beam));
const G=9.81,HULLS=6,POINTS=6,KELVIN=Math.tan(Math.asin(1/3));
// Shares of the wake's length at which her track is read, closest together near her.
const AT=[0,.07,.18,.36,.62,1];
// The arms stand at Kelvin's 19.47 degrees and close in on the plane, as the
// foam of the fast boats does (FastWater.wakeSlope). Twelve degrees is kept, so
// a fast boat still draws a V one can see.
const armSlope=(speed,waterline)=>Math.max(.21,root.TackFastWater?.wakeSlope(speed,waterline)??KELVIN);
// Metres from one crest of an arm to the next, from the length of her waves.
const apart=wave=>Math.max(1.6,1.5*wave);
// How steep her ridge stands: nothing at a crawl, full from a brisk pace, less
// on the plane, and as good as nothing when she flies clear of the water.
function steepness(speed,waterline,planing,wet,heaviness){
  const froude=speed/Math.sqrt(G*waterline);
  return .30*smooth(.4,1.4,speed)*smooth(.05,.24,froude)*(1-.22*planing)*smooth(.04,.6,wet)*mix(.9,1.12,smooth(4,12,heaviness));
}

class VWake{
  constructor(T){
    const list=n=>({value:Array.from({length:n},()=>new T.Vector4())});
    this.uniforms={vwBox:list(HULLS),vwShape:list(HULLS),vwMore:list(HULLS),vwPath:list(HULLS*POINTS),vwStern:list(HULLS),vwHulls:{value:0}};
  }
  update(s,water,profile){
    const u=this.uniforms,most=!profile||profile==='minimum'?0:profile==='low'?2:HULLS;
    const near=[...water.actors.values()]
      .filter(fx=>Math.abs(s.time-fx.time)<.5&&fx.path.length>1&&!fx.recovering&&!fx.state.capsized)
      .sort((a,b)=>Number(b.local)-Number(a.local)||Math.hypot(a.x-s.x,a.y-s.y)-Math.hypot(b.x-s.x,b.y-s.y));
    let n=0;
    for(const fx of near){
      if(n>=most)break;
      if(this.lay(n,s.time,fx,water))n++;
    }
    u.vwHulls.value=n;
  }
  lay(n,time,fx,water){
    const u=this.uniforms,{actor,path,state}=fx,m=actor.model,now=path[0];
    const length=m.length,waterline=m.referenceWaterline??length*.91,beam=m.hullBeam??m.beam;
    // Through the water as she goes now, so a stopped boat soon has none.
    const speed=Math.min(now.speed,Math.hypot(state.vx-(state.waterX||0),state.vy-(state.waterY||0))+.3);
    const froude=speed/Math.sqrt(G*waterline);
    let wet=actor.isFoiler?limit((state.foiling?.hullWetFraction??state.hydro?.hullWetFraction??1)*4.6):1;
    if(m.sailboard&&state.motor?.foil)wet*=1-limit((state.motor.lift||0)*1.4);
    // A dinghy the size of a Laser is small in the picture, so her arms are
    // drawn a little steeper and wider to read as well as a motor boat's.
    const dinghy=smooth(2.2,3.6,waterline)*(1-smooth(4.5,7,waterline));
    const strength=steepness(speed,waterline,now.planing||0,wet,fx.heaviness??0)*mix(.95,1.05,smooth(2,7,waterline))*(1+.22*dinghy)*broad(beam);
    if(strength<.012)return false;
    // Far back the arm has died, and the few points of the track are spent on
    // what is seen: in a turn long stretches between them were ruled lines.
    const reach=limit(Math.min(5.5*length+7*speed,Math.max(45,9*length)),12,150),stem=m.hullSections?.at(-1)?.[0]??length*.46;
    let back=0,x=0,z=0,left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
    const track=[];
    for(let i=0;i<POINTS;i++){
      const age=AT[i]*reach/Math.max(.4,speed),p=(i&&water.pathAt(path,time-age))||(i?path.at(-1):now);
      const px=p.x+stem*p.forwardX+(p.driftX||0)*(time-p.t),pz=-(p.y+stem*p.forwardY+(p.driftY||0)*(time-p.t));
      let at=i?Math.hypot(px-x,pz-z):0,qx=px,qz=pz;
      // A young track is carried on straight, at the strength it began with.
      if(i&&at<.02){qx=x-p.forwardX*.02;qz=z+p.forwardY*.02;at=.02;}
      back+=at;x=qx;z=qz;
      // She only leaves a wave where she has been going, and it dies with age.
      const laid=i?smooth(.3,1.2,p.speed)*Math.exp(-(time-p.t)/35):1;
      track.push({x,z,back,strength:strength*laid*(i===POINTS-1?0:1)});
      left=Math.min(left,x);right=Math.max(right,x);low=Math.min(low,z);high=Math.max(high,z);
    }
    // Sailing straight, one stretch from her stem to the end says it all, and
    // the water is spared four of the five.
    const a=track[0],b=track[POINTS-1],held=track[POINTS-2].strength,cx=b.x-a.x,cz=b.z-a.z,chord=Math.hypot(cx,cz)||1;
    const straight=track.every((p,i)=>i===POINTS-1||Math.abs((p.x-a.x)*cz-(p.z-a.z)*cx)/chord<.25&&
      Math.abs(p.strength-mix(a.strength,held,p.back/b.back))<.2*a.strength);
    if(straight){
      u.vwPath.value[n*POINTS].set(a.x,a.z,0,a.strength);
      u.vwPath.value[n*POINTS+1].set(cx/chord,cz/chord,chord,held);
    }else track.forEach((p,i)=>u.vwPath.value[n*POINTS+i].set(p.x,p.z,p.back,p.strength));
    const slope=armSlope(speed,waterline),wave=limit(2*Math.PI*speed*speed/G*2/3,.6,.7+.34*length),cell=apart(wave);
    const offset=actor.isCat?Math.max(...m.hullOffsets.map(Math.abs)):0;
    const spread=back*slope+offset+2*wave;
    u.vwBox.value[n].set((left+right)/2,(low+high)/2,Math.hypot(right-left,high-low)/2+spread,straight?0:1);
    u.vwShape.value[n].set(wave,limit(.11+.035*length,.16,.8)*broad(beam)+.05*dinghy,slope,offset+beam*.14);
    // White along the ridge: a trace at hull speed, a clear line on the plane.
    u.vwMore.value[n].set(length,froude,.07*smooth(.28,.45,froude)+.30*smooth(.5,1.1,froude),back);
    // Behind a motor boat's transom the water is broken: half her beam, how
    // much (nothing at rest) and how far behind her stem the transom stands.
    // Under engine the screw churns it too; under sail only a driven hull does.
    const churn=m.kind==='motor'?1:.6*smooth(.3,.7,froude);
    u.vwStern.value[n].set(beam/2,churn*smooth(.6,3,speed)*smooth(.04,.6,wet),stem-(m.hullSections?.[0]?.[0]??-length*.5),cell);
    return true;
  }
}
const shader=`
  uniform vec4 vwBox[${HULLS}],vwShape[${HULLS}],vwMore[${HULLS}],vwStern[${HULLS}],vwPath[${HULLS*POINTS}];uniform int vwHulls;
  // Slope of the water, and into shade: how high the ridge stands here (-1..1)
  // and how white it is.
  vec2 sharpV(vec2 p,float pixel,out vec2 shade){
    vec2 sum=vec2(0.);shade=vec2(0.);float broken=0.;
    for(int i=0;i<${HULLS};i++){
      if(i>=vwHulls)break;
      float back=0.,strength=0.,out_=0.;vec2 astern=vec2(0.),aside=vec2(0.);
      if(vwBox[i].w<.5){
        // Her track is one straight line: where she is and which way it runs.
        vec4 a=vwPath[i*${POINTS}],b=vwPath[i*${POINTS}+1];
        vec2 d=p-a.xy;back=dot(d,b.xy);
        if(back<=0.||back>=b.z)continue;
        astern=b.xy;aside=vec2(-b.y,b.x);float s=dot(d,aside);out_=abs(s);if(s<0.)aside=-aside;
        strength=mix(a.w,b.w,back/b.z);
      }else{
        vec2 from=p-vwBox[i].xy;
        if(dot(from,from)>vwBox[i].z*vwBox[i].z)continue;
        float nearest=1e9;
        for(int j=0;j<${POINTS-1};j++){
          vec4 a=vwPath[i*${POINTS}+j],b=vwPath[i*${POINTS}+j+1];
          vec2 run=b.xy-a.xy,d=p-a.xy;float long2=max(1e-6,dot(run,run));
          float t=clamp(dot(d,run)/long2,0.,1.);vec2 off=d-run*t;float far=dot(off,off);
          if(far<nearest){
            nearest=far;back=mix(a.z,b.z,t);strength=mix(a.w,b.w,t);astern=run/sqrt(long2);
            aside=vec2(-astern.y,astern.x);float s=dot(d,aside);out_=abs(s);if(s<0.)aside=-aside;
          }
        }
        if(back<=0.)continue;
      }
      if(strength<=0.)continue;
      vec4 shape=vwShape[i],more=vwMore[i];
      float wave=shape.x,slope=shape.z,cosine=inversesqrt(1.+slope*slope),sine=slope*cosine;
      // Across the arm, outward positive.
      float n=(out_-shape.w-slope*back)*cosine;
      // Close behind her the arm is one crisp ridge. Further back it loosens,
      // never a ruled line: it spreads, winds, breaks into short slanting
      // crests and dies. What winds it lies in the water, not on the boat.
      float young=max(5.,.8*more.x),old=smoothstep(young,max(16.,2.4*more.x),back),wind=0.,torn=0.;
      // Where along its own crest this place is, from 0 to 1.
      float cell=vwStern[i].w,row=back/cell+.17*sin(back/cell*2.3+float(i)),part=fract(row);
      float broke=smoothstep(.15*more.x,1.1*more.x,back);
      // Each crest stands a little further out towards its after end.
      n-=broke*(part-.5)*min(.34*cell,1.9);
      // The ridge spreads slowly, and is never drawn thinner than a pixel.
      float thin=shape.y*sqrt(1.+back/(3.5*more.x))*(1.+2.*old),w=max(thin,.9*pixel);
      if(old>0.&&n<2.8*w+2.*wave){
        wind=sin(dot(p,vec2(.53,.31))+2.*sin(dot(p,vec2(-.17,.23))));
        torn=sin(dot(p,vec2(-.37,.91))+1.7*sin(dot(p,vec2(.41,.13))));
        n+=old*(.55*wind+.3*torn)*min(wave,2.5);
      }
      // An arm far under a pixel wide shows nothing worth the sums.
      if(thin<.12*pixel)continue;
      if(n>2.8*w||n<-4.*wave-2.*w)continue;
      vec4 stern=vwStern[i];
      // Close astern of a motor boat the water is churned: short, steep lumps
      // from the transom out, and no broad, even faces that mirror the sky.
      float aft=back-stern.z,close=stern.y*(1.-smoothstep(.8*more.x,3.*more.x,aft));
      if(close>0.){
        float half_=stern.x*(1.+.3*max(0.,aft)/more.x);
        float core=close*smoothstep(-.7,-.2,aft)*(1.-smoothstep(half_,half_+.5+.25*max(0.,aft),out_))*(1.-smoothstep(.12,.45,pixel));
        broken=max(broken,core);
      }
      float S=strength*sqrt(thin/w)*pow(1.+back/(2.5*more.x),-.42)*exp(-max(0.,back-young)/max(16.,2.6*more.x))
        *smoothstep(0.,.3*more.x,back)*(1.-smoothstep(.65*more.w,more.w,back));
      // The ridge and its hollow are only reckoned where they reach.
      float one=n/w,two=(n+1.75*w)/w,ridge=0.,hollow=0.;
      if(n>-4.6*w){ridge=exp(-one*one);hollow=exp(-two*two);}
      // Drawn closer than the waves themselves, so several show on a short arm.
      float k=10.5/wave,phase=k*(back*.8165-out_*.5774)+2.2*old*torn,sn=sin(phase),cs=cos(phase);
      // Near a motor boat the arm is lower. It is not torn up: lumps of noise on
      // the ridge mirrored the sky as a row of grey ovals.
      S*=1.-.25*close;
      // The ridge is made up of the slanting crests that run off it, and far
      // back only those are left, some higher than others.
      float apart=mix(1.,(.35+.75*sin(.9*phase+2.5*wind))*(1.+.5*torn),old);
      // One crest tapers to nothing before the next has risen, and no two are
      // as high.
      float crest=smoothstep(.02,.34,part)*(1.-smoothstep(.52,.88,part))*(.85+.4*fract(sin(floor(row)*12.99+float(i)*4.1)*437.5));
      apart*=mix(1.,crest,broke);
      ridge*=apart;hollow*=apart;
      float across=S*1.17*(-2.*one*ridge+1.3*two*hollow);
      float fine=1.-smoothstep(.1,.23,pixel/wave);
      float inside=0.,feather=0.,athwart=0.;
      if(n<.3*w){
        inside=smoothstep(-.3*w,1.4*w,-n)*exp(min(0.,n)/(2.*wave))*smoothstep(-4.*wave-2.*w,-3.*wave,n)*fine;
        // The two arms' crests may not meet in a ruled line on the centre.
        if(stern.y>0.)inside*=(1.-.8*close)*smoothstep(0.,.7,out_);
        feather=-1.05*S*sn*inside*mix(1.,.35+.35*wind,old);
        // Athwart crests between the arms, seen only below hull speed.
        // A ship of thirty metres and more leaves a high wave astern of her too.
        float ship=smoothstep(18.,35.,more.x),deep=wave*(1.-.85*ship);
        if(more.y<.65&&n<-deep)athwart=(.2+.5*ship)*S*sin(4.1888/wave*back)*smoothstep(deep,2.*deep,-n)*exp(min(0.,n+deep)/(2.*wave))*(1.-smoothstep(.45,.65,more.y))*fine;
      }
      shade.x+=1.6*smoothstep(18.,35.,more.x)*athwart;
      float dBack=-sine*across+feather*.8165-athwart,dSide=cosine*across-feather*.5774;
      sum+=astern*dBack+aside*dSide;
      // Nor is it painted light and even there.
      float strong=clamp(S/.2,0.,1.)*(1.-.65*close);
      shade.x+=strong*(ridge-.7*hollow+.2*inside*cs);
      // The arm is read as height, lit and shaded. White only along the ridge:
      // painted crests read as a row of grey blobs.
      float white=.34*smoothstep(.3,.95,ridge)*(1.-.7*close);
      shade.y=max(shade.y,more.z*strong*white*exp(-back/(4.*more.x)));
    }
    // One read of the ripple picture for all hulls, outside the loop.
    if(broken>.001)sum+=wavelets2(p*2.7+vec2(time*1.3,-time*.9),-.2).xy*.26*broken;
    shade.x=clamp(shade.x,-1.,1.);
    return sum/max(1.,length(sum)/.45);
  }
`;
root.TackVWake={VWake,shader,armSlope,steepness,apart};
})(globalThis);
