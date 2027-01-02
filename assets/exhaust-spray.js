/* Exhaust and cooling water of the boats with engines. Every boat in a scene
   shares one cloud of round dots, so it costs one draw call in all, and none
   when no engine runs. A dot is written once when it is born; the graphics card
   moves it, so there is nothing to do for it afterwards.
   Water falls under gravity and spreads when it meets the sea. Smoke rises a
   little and drifts off with the wind. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,SIZE=2400;
  // The jet ski shows hers more clearly than the others.
  const WATER={rate:1.5,life:1.25,size:1.4,grow:1.3,alpha:1.1,speed:1.25};
  class Cloud{
    constructor(T,parent){
      const g=this.geometry=new T.BufferGeometry(),make=(name,n)=>{const a=new T.BufferAttribute(new Float32Array(SIZE*n),n).setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a;};
      this.position=make('position',3);this.velocity=make('velocity',3);this.born=make('born',4);this.look=make('look',4);this.path=make('path',3);
      this.material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{now:{value:0},pixels:{value:700},wind:{value:new T.Vector3()}},
        vertexShader:`attribute vec3 velocity,path;attribute vec4 born,look;uniform float now,pixels;uniform vec3 wind;varying vec3 v;varying vec4 w;
          void main(){float age=now-born.x,t=age/born.y;
            if(!(age>=0.&&t<1.)){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;v=vec3(0.);w=vec4(0.);return;}
            float water=step(.5,look.z),far=.55*(1.-exp(-age/.55)),size=born.z+born.w*t,alpha=look.x*min(1.,age*14.)*pow(1.-t,mix(1.5,.6,water));
            vec3 p=water>.5?position+velocity*age-vec3(0.,.5*look.z*age*age,0.):position+wind*age+(velocity-wind)*far+vec3(0.,velocity.y*(age-far),0.);
            float landed=water>.5&&p.y<look.w?1.:0.,code=floor(look.y*.5),spray=step(.5,code),thread=step(1.5,code);
            if(landed>.5&&thread>.5){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;v=vec3(0.);w=vec4(0.);return;}
            if(landed>.5){p.y=look.w;size*=1.+.5*t;alpha*=.45;}
            vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;
            float px=size*pixels*projectionMatrix[1][1]/max(.5,-q.z);w=vec4(0.);
            // Spray is drawn out along the way it flies, or lies, as it shows on screen.
            if(spray>.5){vec3 way=thread>.5?path:velocity;way.y=landed>.5?0.:way.y-look.z*age;
              vec4 n=projectionMatrix*modelViewMatrix*vec4(p+way*.07,1.);
              vec2 d=(n.xy/max(.1,n.w)-gl_Position.xy/gl_Position.w)*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.)*pixels;
              float l=length(d),stretch=clamp(1.8+l/max(px,1.),1.8,4.5);
              w=vec4(l>.01?d/l:vec2(0.,1.),stretch,1.+landed);px*=stretch*.9;}
            gl_PointSize=clamp(px,1.5,192.);v=vec3(alpha,look.y-2.*code,water);}`,
        fragmentShader:`varying vec3 v;varying vec4 w;
          float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
          float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
          void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;
          if(w.w>.5){
            // A torn, see-through streak; on the water a flat patch of foam.
            vec2 up=vec2(q.x,-q.y),s=vec2(dot(up,w.xy),dot(up,vec2(-w.y,w.x))*w.z);r=dot(s,s);
            if(w.w>1.5)r=max(r,q.x*q.x+q.y*q.y*9.);
            if(r>=1.)discard;
            vec2 at=vec2(s.x*2.2,s.y*2.6)+hash(w.xy)*37.;
            float torn=smoothstep(.2,.74,.65*noise(at)+.35*noise(at*2.7)),a=(1.-r)*(1.-r)*torn;
            gl_FragColor=vec4(v.y*vec3(.93,.98,1.02),min(1.,v.x*a*2.1));return;}float a=1.-r;a=mix(a*a,min(1.,a*1.8),v.z);
          gl_FragColor=vec4(v.y*mix(vec3(.90,.97,1.10),vec3(.95,1.,1.02),v.z),v.x*a);}`});
      this.mesh=new T.Points(g,this.material);this.mesh.frustumCulled=false;this.mesh.renderOrder=4;this.mesh.name='exhaust-spray';this.mesh.visible=false;
      parent.add(this.mesh);
      // Left behind by a boat that is gone, the dots would hang still in the air.
      this.mesh.onBeforeRender=()=>{if(performance.now()-this.seen>1000){this.geometry.setDrawRange(0,0);this.mesh.visible=false;}};
      this.seen=0;this.next=0;this.last=0;this.end=0;this.from=SIZE;this.to=0;
    }
    // Every boat calls this once for each picture, before it adds its own.
    tick(time,wind,renderer){
      if(time<this.last-1){this.born.array.fill(0);this.born.needsUpdate=true;this.end=0;}
      this.last=time;this.seen=performance.now();this.geometry.setDrawRange(0,SIZE);this.material.uniforms.now.value=time;this.mesh.visible=time<this.end;
      if(wind)this.material.uniforms.wind.value.set(wind.vx||0,0,-(wind.vy||0));
      if(renderer)this.material.uniforms.pixels.value=renderer.domElement.height*.5;
    }
    // Sim coordinates: x east, y north, h height.
    add(x,y,h,vx,vy,vh,born,life,size,grow,alpha,shade,gravity,floor,px=0,py=0){
      const i=this.next;this.next=(i+1)%SIZE;
      this.position.setXYZ(i,x,h,-y);this.velocity.setXYZ(i,vx,vh,-vy);this.born.setXYZW(i,born,life,size,grow);this.look.setXYZW(i,alpha,shade,gravity,floor);this.path.setXYZ(i,px,vh,-py);
      this.position.needsUpdate=this.velocity.needsUpdate=this.born.needsUpdate=this.look.needsUpdate=this.path.needsUpdate=true;
      this.end=Math.max(this.end,born+life);this.mesh.visible=true;
    }
  }
  const clouds=new WeakMap();
  function cloudOf(scene){let c=clouds.get(scene.scene);if(!c)clouds.set(scene.scene,c=new Cloud(scene.T,scene.scene));return c;}

  // The engine may have stopped with dots still in the air: keep their time going.
  function tick(scene,s){clouds.get(scene.scene)?.tick(s.time,s.wind,scene.renderer);}

  // One boat's frame: where her parts are in the world, and how many dots each
  // stream has coming. Points and directions are in the hull's own measure.
  function frame(scene,s,dt,env){
    const cloud=cloudOf(scene);cloud.tick(s.time,s.wind,scene.renderer);
    const P=scene.P,a=P.axes(s.theta),due=scene.exhaustDue||={},share=(scene.isRemoteActor?.35:1)*(scene.graphicsProfile?.reflectionSize===0?.6:1);
    return {
      // `aft` and `port` are speeds away from her, `up` upwards. `carry` is how
      // much of her own speed the dot keeps.
      stream(key,rate,at,{aft=0,port=0,up=0,spread=0,carry=1,life=.6,size=.06,grow=0,alpha=.8,shade=.96,gravity=9.8,spray=false,thread=false,strong=false}){
        if(strong){const much=WATER;rate*=much.rate;life*=much.life;size*=much.size;grow*=much.grow;alpha=Math.min(1,alpha*much.alpha);aft*=much.speed;port*=much.speed;up*=much.speed;}
        due[key]=Math.min((due[key]||0)+dt*rate*share,strong?200:60);if(due[key]<1)return;
        const p=P.bodyPoint(s,at),floor=P.waveHeightAt(p.x,p.y,s.time,env)+.025;
        while(due[key]>=1){
          due[key]--;
          // Born at some moment since the last picture, or the stream comes in lumps.
          const lag=Math.random()*dt,r=()=>(Math.random()-.5)*spread,back=aft+r(),side=port+r(),k=.8+.4*Math.random(),px=-a.fx*back-a.rx*side,py=-a.fy*back-a.ry*side;
          cloud.add(p.x-s.vx*lag,p.y-s.vy*lag,gravity?p.z:Math.max(p.z,floor+.14),s.vx*carry+px,s.vy*carry+py,up+r(),s.time-lag,life*k,size*(spray?.45+1.5*Math.random()**2:k),grow,alpha,shade+(thread?4:spray?2:0),gravity,floor,px,py);
        }
      }
    };
  }

  // One rule for the running smoke of every engine, new boats' too: grey
  // and spreading. The boat gives only her engine's figures.
  // The power of one engine, kW: from her torque curve, her water jet, or the
  // thrust of her screw at a standstill. No engine, no power and no smoke.
  function power(c){
    const p=c.propulsion||global.SailingGear?.ENGINE?.[c.id];
    if(p?.torque)return Math.max(...p.torque.map(([rpm,nm])=>rpm*nm))*Math.PI/30000;
    if(p?.jet)return .5*1.025*p.area*p.jet**3;
    if(p?.revs){const thrust=p.kt0*1025*p.revs**2*p.diameter**4;return thrust**1.5/Math.sqrt(2*1025*Math.PI/4*p.diameter**2)/600;}
    return 0;
  }
  const petrol=c=>!!c.ignition&&c.ignition!=='ferry';
  // How thick the smoke is: 0 a thin grey haze, 1 a thick, dark plume. Thick as
  // gas is given or a gear goes in or out, and in a few seconds back down to
  // STEADY at even revs. One rule for every engine, from what it is doing.
  const STEADY=.25,work=new WeakMap();
  function thick(scene,s){
    const e=s.motor||s.gear?.engine;if(!e)return STEADY;
    const all=e.engines||e.diesels,rpm=all?all.reduce((n,x)=>n+Math.abs(x.rpm||0),0)/all.length:Math.abs(e.rpm||0),gas=Math.abs(e.throttle??e.order??0);
    let w=work.get(scene);
    // Not seen for a while: start from what she is doing now.
    if(!w||Math.abs(s.time-w.time)>.5){work.set(scene,{time:s.time,gas,rpm,level:0});return STEADY;}
    const dt=s.time-w.time;
    if(dt>0){
      // Gas and revs are held up against what they were about a second ago.
      // Revs count only while the lever is still ahead of them: revs that rise at a
      // steady lever, as she gets onto the plane, are an engine that is let off.
      const given=clamp((gas-w.gas)/.05,0,1),
        push=Math.max(clamp((gas-w.gas-.03)/.1,0,1),given*clamp(((rpm-w.rpm)/Math.max(600,w.rpm)-.05)/.1,0,1),e.kick?.age<.4?1:0),
        lag=1-Math.exp(-dt/.8);
      w.level=push>w.level?w.level+(push-w.level)*(1-Math.exp(-dt/.15)):Math.max(push,w.level*Math.exp(-dt/1.1));
      w.gas+=(gas-w.gas)*lag;w.rpm+=(rpm-w.rpm)*lag;w.time=s.time;
    }
    return STEADY+(1-STEADY)*w.level;
  }
  // gas: 0 at tickover to 1 flat out. strain: asked for more than she can give.
  // rate: dots a second. size: across as it leaves, m, and grow: how much wider
  // it gets. A bigger engine breathes more; more gas, more smoke.
  // A petrol engine's, cooled with sea water, is paler and much thinner than a
  // diesel's.
  function haze(kw,gas=0,strain=0,petrol=false,much=STEADY){
    const big=Math.cbrt(Math.max(0,kw)),g=clamp(gas,0,1),k=clamp(strain,0,1),size=.07*big*(.6+.4*g);
    const t=clamp(much,0,1);
    return {rate:big?(12+3*big)*(.45+.55*g)*(1+k)*(1+.5*t):0,size,grow:8*size,alpha:Math.min(1,(.24+.18*g+.14*k)*(petrol?.35:1)*(1+.75*t)),shade:((petrol?.68:.47)-.12*k)*(1-(petrol?.35:.75)*t),life:2+.3*big};
  }

  // The puff as an engine catches, one entry for every boat with an engine. at:
  // her outlets in the hull's measure (none here: her config names them). Outboards
  // and drive legs blow out through the hub, so theirs breaks the surface astern.
  // size: a dot as it leaves, m. aft and up: how fast it is blown out, m/s.
  const START={
    rib:{at:[{x:-5.35,y:.1,z:-.38},{x:-5.35,y:.1,z:.38}],size:.42,aft:1.4,up:.45},
    gummi:{at:[{x:-2.3,y:.1,z:0}],size:.3,aft:1,up:.4},
    speedboat:{at:[{x:-3.95,y:.1,z:0}],size:.48,aft:1.4,up:.45},
    mahogni:{at:[{x:-4.27,y:.225,z:-.44},{x:-4.27,y:.225,z:.44}],size:.42,aft:2,up:.4},
    jetski:{at:[{x:-1.86,y:.12,z:-.455},{x:-1.86,y:.12,z:.455}],size:.26,aft:1.2,up:.45},
    minijet:{at:[{x:-1.62,y:.1,z:0}],size:.3,aft:1.2,up:.45},
    yacht:{at:[{x:-6.2,y:.28,z:-1}],size:.55,aft:1.3,up:.45},
    dinghy:{at:[{x:-4.7,y:.28,z:-.6}],size:.45,aft:1.2,up:.45},
    '12metre':{at:[{x:-9.5,y:.33,z:-1}],size:.6,aft:1.3,up:.45},
    ferry:{at:[{x:-2.22,y:4.56,z:-1.42}],size:.8,aft:1.2,up:1.8},
    faaborg3:{size:1.2,aft:1.6,up:2.2}
  };
  // Thick and dark as she catches, thinner and paler as she settles. The dots
  // already out drift off down the wind for a few seconds.
  function start(scene,s,dt,env){
    const look=START[scene.model.id],key=s.motor?.key||s.gear?.engine?.key;
    if(!look||!key||key.off||!(dt>0))return;
    const I=global.TackIgnition,kind=I.kindOf(scene.model.id),engines=s.motor?.engines?.length||s.motor?.diesels?.length||1,
      outlets=look.at||scene.model.exhausts;
    let f;
    // Two engines may share a funnel, and one engine may have two pipes.
    for(let i=0;i<Math.max(engines,outlets.length);i++){
      const puff=I.smoke(kind,key,i%engines);if(puff<.03)continue;
      f||=frame(scene,s,dt,env);
      // Coughed out unevenly, so it rolls up in billows and not as one smooth ball.
      const o=outlets[i%outlets.length],jolt=()=>(Math.random()-.5)*look.size;
      f.stream('start'+i,120*puff,{x:o.x+jolt(),y:o.y+.5*jolt(),z:o.z+jolt()},{aft:look.aft*(.4+1.2*Math.random()),up:look.up*(.3+1.4*Math.random()),spread:2.6,carry:.6,
        life:3.8,size:look.size*(.6+1.1*Math.random()),grow:look.size*3.6,alpha:.45+.35*puff,shade:mix(.45,.16,puff),gravity:0});
    }
  }

  // The sailing boats' small diesel: cooling water in beats out of the port side
  // just above the water, and a little grey smoke at the quarter.
  function sail(scene,s,dt,env,engine){
    if(!(dt>0)||!engine.running)return;
    const f=frame(scene,s,dt,env),power=Math.abs(engine.shaft),stern=scene.model.hullSections[0][0],x=stern+1.8,half=scene.halfBeamAt(x);
    const beat=Math.pow(.5+.5*Math.sin(s.time*Math.PI*2*(1.7+2.6*power)),2),push=.35+.65*beat;
    f.stream('water',(130+200*power)*(.3+.7*beat),{x,y:.30,z:-half-.02},{port:(.9+1.1*power)*(.6+.4*push),up:.35+.45*power*push,aft:.15,spread:.14,life:.55,size:.06+.025*power,grow:.04,alpha:.92});
    const {rate,...look}=haze(global.TackExhaust.power(scene.model),Math.abs(engine.shaft),Math.abs((engine.order||0)-engine.shaft),false,thick(scene,s));
    f.stream('smoke',rate,{x:stern-.05,y:.28,z:-scene.halfBeamAt(stern)*.55},{aft:.9,up:.22,spread:.5,...look,gravity:0});
  }
  // Two big petrol engines that blow out through the transom: water that splutters
  // and boils at idle, and is thrown far astern under power.
  function inboard(scene,s,dt,env,pipes){
    tick(scene,s);
    if(!(dt>0))return;
    const engines=s.motor?.engines||[];if(!engines.some(e=>Math.abs(e?.rpm||0)>200))return;
    const f=frame(scene,s,dt,env),V=Math.hypot(s.vx,s.vy),fast=clamp(V/14,0,1),much=thick(scene,s);
    for(const [i,pipe] of pipes.entries()){
      const rpm=Math.abs(engines[i]?.rpm||0);if(rpm<=200)continue;
      const power=clamp((rpm-700)/3300,0,1),
        // The uneven cough of a V8 at tickover evens out as she revs.
        cough=clamp(.55+.6*Math.sin(s.time*(13+i*2.3))*Math.sin(s.time*(5.3+i))+power,.08,1.3),carry=mix(1,.55,fast);
      // At speed the pipes are clear of the water and what leaves them is lost in
      // the wake: flung on at her pace it lay there as long blurred streaks.
      const seen=1-.8*fast;
      f.stream('splash'+i,(80+420*power)*cough*seen,pipe,{aft:1.1+3.6*power,up:.25+1.2*power,spread:.6+2.2*power,carry,spray:true,life:(.5+.55*power)*(1-.45*fast),size:.045+.01*power,grow:.03+.07*power,alpha:.8*(1-.35*fast)});
      // The mist torn off it.
      f.stream('mist'+i,30*power,pipe,{spray:true,aft:1.5+3*power,up:.5+power,spread:1.2,carry,life:1,size:.14,grow:.55,alpha:.18,shade:.95,gravity:1.5});
      // Foam and bubbles that stay on the water behind her.
      f.stream('foam'+i,(14+40*power)*seen,{x:pipe.x-.25-.3*Math.random(),y:pipe.y-.06,z:pipe.z},{spray:true,aft:.7+2*power,spread:.7,carry:mix(1,.15,fast),life:1+.6*power,size:.07,grow:.12+.5*power,alpha:.55,gravity:2});
      const {rate,...look}=haze(global.TackExhaust.power(scene.model),power,0,petrol(scene.model),much);
      f.stream('smoke'+i,rate*cough,pipe,{aft:.9+1.6*power,up:.2,spread:.5,carry:mix(1,.3,fast),...look,gravity:0});
    }
  }
  // The water jet's two pipes under the corner boxes, and the thin stream from
  // her side that shows the cooling water goes round.
  function jetski(scene,s,dt,env,{pipes,tell}){
    tick(scene,s);
    const rpm=Math.abs(s.motor?.engines?.[0]?.rpm||0);if(!(dt>0)||rpm<=200)return;
    const f=frame(scene,s,dt,env),power=clamp((rpm-1600)/6000,0,1),fast=clamp(Math.hypot(s.vx,s.vy)/14,0,1),splutter=.6+.4*Math.sin(s.time*21)*Math.sin(s.time*8.3),much=thick(scene,s);
    for(const [i,pipe] of pipes.entries()){
      f.stream('splash'+i,(55+70*power)*splutter,pipe,{strong:true,spray:true,aft:.8+2.6*power,up:.15+.5*power,spread:.35+.8*power,carry:mix(1,.6,fast),life:.5,size:.045+.015*power,grow:.08*power,alpha:.85});
      const {rate,...look}=haze(global.TackExhaust.power(scene.model),power,0,petrol(scene.model),much);
      f.stream('steam'+i,rate,pipe,{aft:.6+1.4*power,up:.3,spread:.5,carry:mix(1,.35,fast),...look,gravity:0});
    }
    f.stream('tell',80+70*power,tell,{strong:true,thread:true,port:1.3+.9*power,up:.75+.3*power,aft:.3+1.2*fast,spread:.07,life:.22,size:.032,grow:.02,alpha:.9});
  }
  // Outboards: drops off the end of each tell-tale, and a little blue-grey smoke
  // while she ticks over. The exhaust leaves through the hub under water, so it
  // is first seen where its bubbles break the surface, astern of the propeller.
  const tip=new WeakMap();
  // Spray off a small inflatable: ragged bursts from both sides that break into
  // drops and fall. No two are alike, or they would draw two straight lines.
  function torn(f,scene,s){
    const m=scene.model,speed=Math.hypot(s.vx,s.vy),fly=clamp((speed-3.5)/4,0,1),half=m.beam/2,boil=clamp((speed-1.2)/3,0,1);
    if(boil>0)f.stream('boil',(70+110*fly)*boil,{x:-.47*m.length-.55-.9*Math.random(),y:.02,z:(Math.random()-.5)*.55},
      {aft:.3,up:.35+.9*Math.random()*boil,spread:1,carry:.12,life:.7,size:.07,grow:.22,alpha:.7,spray:true});
    if(fly<=0)return;
    for(const side of [-1,1]){
      // Bursts come and go on each side on their own.
      const beat=Math.max(0,Math.sin(s.time*(6.1+side*.9))+.7*Math.sin(s.time*(14.3-side*1.7)+2));
      const at=m.length*(.08-.45*Math.random()),out=1+1.7*Math.random();
      const from={x:at,y:.10,z:side*(half+.02)},way={port:-side*out,up:.5+1.5*Math.random(),aft:.4,carry:.45};
      f.stream('fly'+side,fly*(20+150*beat*beat),from,{...way,spread:1.5,life:.6,size:.024,grow:.02,alpha:.8,spray:true});
      // Most of it tears into small drops, drawn out the way they fly.
      for(const [part,size] of [['drop',.012],['bead',.022]])
        f.stream(part+side,fly*(45+230*beat*beat)*(part==='drop'?1:.45),from,{...way,spread:2.2,life:.7,size,grow:.01,alpha:.95,spray:true});
    }
  }
  function outboard(scene,s,dt,env,engines,leg){
    tick(scene,s);
    if(!(dt>0))return;
    let f=null;const much=thick(scene,s);
    // A narrow hull throws it off her sides.
    if(scene.model.beam<2&&engines.some((e,i)=>Math.abs(s.motor?.engines?.[i]?.rpm||0)>200))torn(f=frame(scene,s,dt,env),scene,s);
    for(const [i,e] of engines.entries()){
      const rpm=Math.abs(s.motor?.engines?.[i]?.rpm||0);if(rpm<=200)continue;
      f||=frame(scene,s,dt,env);
      // The mouth of the tell-tale in the hull's measure, through tilt and turn.
      let at=tip.get(e.jet);if(!at)tip.set(e.jet,at=new scene.T.Vector3());
      at.set(0,0,0);
      for(let o=e.jet;o&&o!==scene.hull;o=o.parent){o.updateMatrix();at.applyMatrix4(o.matrix);}
      const power=clamp((rpm-900)/3500,0,1);
      f.stream('tell'+i,45+55*power,{x:at.x,y:at.y,z:at.z},{thread:true,port:e.side?-e.side*.55:-.5,aft:.8+.8*power,up:-.3,spread:.2,life:.55,size:.022,grow:.03,alpha:.65});
      const idle=1-clamp((rpm-1100)/1200,0,1);
      if(idle>0&&!(scene.model.id==='gummi'&&Math.hypot(s.vx,s.vy)<1.5)){
        const {rate,...look}=haze(global.TackExhaust.power(scene.model),power,0,petrol(scene.model),much);
        f.stream('smoke'+i,rate*idle,{x:at.x-leg-.45,y:-.1,z:e.steer.parent.position.z},{aft:.6,up:.05,spread:.5,...look,gravity:0});
      }
    }
  }
  global.TackExhaust={cloud:cloudOf,tick,power,haze,thick,STEADY,start,START,sail,inboard,jetski,outboard};
})(globalThis);
