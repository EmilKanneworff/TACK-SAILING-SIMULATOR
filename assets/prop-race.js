/* The water a propeller drives. It leaves the blades at their own depth as a
   round jet, grows wider and slower astern and comes up to the surface, where
   its eddies push the water up in round, uneven domes that spread, run together
   and die. The jet is counted in lengths of water with the thrust that the
   simulation gives, so revs, blade size, depth, speed and rudder all show in it.
   From the lengths and the domes a small picture is drawn from above: how fast
   the surface runs, how high it stands and how much air there is under it. The
   sea lifts itself by it, and the foam map lets its foam run with it. */
(function(root){
'use strict';
const G=9.81,RHO=1025;
const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=limit((x-a)/(b-a));return t*t*(3-2*t);};
// Lengths of water and domes that one boat can have in the sea at a time.
const LENGTHS=240,DOMES=300,EVERY=.1;
// A round jet widens by a fifth of the way it runs. With the thrust kept, its
// speed then falls as Fuehrer and Roemisch measured behind ships' propellers:
// 2.8 diameters over the distance.
const WIDENS=.2;
// Seconds until a third of the air is left. The large bubbles go first.
const AIR_STAYS=8;
// Pixels along each side of the picture.
const SIZES={ultra:384,high:320,balanced:256,low:160};

const pool=n=>({items:Array.from({length:n},()=>({life:0})),next:0,
  add(values){const q=this.items[this.next];this.next=(this.next+1)%this.items.length;return Object.assign(q,values,{age:0});}});

// Every stream of water the machinery of a boat drives: where it starts, seen
// from the boat, its width there, the force behind it and which way it leaves.
// `air` is the share of it that is torn white from the start.
function streams(actor,s){
  const m=actor.model,motor=s.motor||{},p=m.propulsion,out=[];
  if(m.id==='ferry'){
    const T=motor.thrust||0,ahead=motor.shaft>0,bend=ahead?.75*(s.rudder||0):0;
    if(Math.abs(motor.shaft||0)>.03)out.push({...p.position,D:p.diameter,T:Math.abs(T),x1:ahead?-Math.cos(bend):1,z1:ahead?Math.sin(bend):0,rise:ahead?.20:.90,air:.30+.70*smooth(.15,.85,Math.abs(motor.shaft)),astern:!ahead});
    const force=Math.abs(motor.bowForce||0),side=-Math.sign(motor.bow||0);
    if(force>60)out.push({x:p.bowPosition.x,y:p.bowPosition.y,z:side*actor.halfBeamAt(p.bowPosition.x),D:.45,T:force,x1:0,z1:side,rise:.10,air:.9});
    return out;
  }
  if(p?.positions&&motor.engines&&!m.sailboard){
    const drive=root.SailingPowerboat;
    motor.engines.forEach((e,i)=>{
      // A pump throws its water out in a thin, hard jet just under the surface.
      // The bucket turns it forward under her.
      if(m.jet){
        const way=Math.sign(e.wash||0),angle=s.rudder||0,at=drive.hub(p,p.nozzle,motor.trim||0);
        if(way)out.push({...at,D:Math.sqrt(4*p.area/Math.PI)*1.414,T:RHO*p.area*Math.abs((motor.jet||0)*e.wash),x1:-way*Math.cos(angle),z1:way*Math.sin(angle)*(way<0?-.6:1),rise:way>0?.10+Math.max(0,motor.trim||0):.30,air:1,astern:way<0});
        return;
      }
      const way=Math.sign(e.gear||0),T=(e.thrust||0)*way;if(!way||!(T>8))return;
      // An outboard turns with the wheel. Behind a shaft the rudder bends the race.
      const angle=m.shafts?(way>0?.75*(s.rudder||0):0):s.rudder||0,trim=motor.trim||0,at=drive.hub(p,p.positions[i],trim),hard=smooth(.05,.6,Math.abs(e.order||0));
      if(!m.shafts){at.x-=(Math.cos(angle)-1)*.25;at.z+=Math.sin(angle)*.25;}
      // The exhaust of an outboard leaves through the hub, so its race is white even at low revs.
      out.push({...at,D:p.diameter,T,x1:-way*Math.cos(angle),z1:way*Math.sin(angle),rise:way>0?(m.shafts?.16:.20+Math.max(0,trim)*.5):.50,air:m.shafts?.24+.60*hard:.55+.45*hard,astern:way<0});
    });
    return out;
  }
  const e=s.gear?.engine,screw=root.SailingGear?.ENGINE?.[m.id];
  if(e&&screw&&Math.abs(e.shaft||0)>.03){
    const ahead=e.shaft>0,bend=ahead?.8*(s.rudder||0):0;
    out.push({...screw.position,D:screw.diameter,T:Math.abs(e.thrust||0),x1:ahead?-Math.cos(bend):1,z1:ahead?Math.sin(bend):0,rise:ahead?.16:.80,air:.12+.36*smooth(.2,.9,Math.abs(e.shaft)),astern:!ahead});
  }
  return out;
}

class Race{
  constructor(actor){this.actor=actor;this.lengths=pool(LENGTHS);this.domes=pool(DOMES);this.due=[];this.last=[];this.time=null;this.live=0;this.shore=null;this.turn=0;}
  random(){return Math.random();}
  // Speed of a length: its thrust drives all the water that has joined it, at
  // the rate at which new water passes. V is how fast the propeller runs away.
  static speed(q){return (Math.sqrt(q.V*q.V+4*q.K/(q.b*q.b))-q.V)/2;}
  update(s,given){
    const dt=this.time==null?0:s.time-this.time;this.time=s.time;
    if(!(dt>0)){if(dt<0)this.clear();return;}
    if(dt>1.5){this.clear();return;}
    const list=given||streams(this.actor,s),P=this.actor.P,a=P.axes(s.theta),step=Math.min(dt,.1);
    if(!list.length&&!this.live)return;
    const wx=s.waterX||0,wy=s.waterY||0,vx=s.vx-wx,vy=s.vy-wy;
    list.forEach((e,i)=>{
      const K=e.T/(RHO*Math.PI);if(K<.004){this.due[i]=0;return;}
      this.due[i]=(this.due[i]||0)+step;
      while(this.due[i]>=EVERY){this.due[i]-=EVERY;this.launch(s,a,e,K,vx,vy,this.due[i]);}
    });
    this.run(s,a,step,wx,wy);
  }
  launch(s,a,e,K,vx,vy,late){
    const P=this.actor.P,part=e.astern?(this.turn=-(this.turn||1)):0,at=P.bodyPoint(s,{x:e.x,y:e.y,z:e.z-part*.55*this.actor.halfBeamAt(e.x)}),ux=e.x1*a.fx+e.z1*a.rx,uy=e.x1*a.fy+e.z1*a.ry,V=Math.max(0,-(vx*ux+vy*uy));
    const b=e.D*.3536,w=(Math.sqrt(V*V+4*K/(b*b))-V)/2,level=P.waveHeightAt(at.x,at.y,s.time);
    // Astern the hull stands in the way: the race is thrown up and out against
    // her stern, boils there and runs forward along both sides.
    const fan=(this.random()-.5)*.14+this.sway(s.time)*(1-.6*limit(V/4))+part*(.38+.80*this.random()),c=Math.cos(fan),d=Math.sin(fan);
    this.lengths.add({x:at.x-vx*late,y:at.y-vy*late,z:Math.max(.05,level-at.z),ux:ux*c-uy*d,uy:uy*c+ux*d,K,V,b,b0:b,v:w,rise:e.rise,wx:0,wy:0,
      // The air it holds, as thick as it looks from above: the same all the way
      // along a jet from a standstill, thinner the faster she runs away from it.
      air:(e.astern?1.4:1)*e.air*b*b*(w+V),up:0,lift:e.astern?.80:.21,follow:e.astern?.12*this.actor.model.length:.36*this.actor.model.length,life:60,seed:this.random(),under:!!e.astern,wild:e.astern?1.8:1});
  }
  // The race does not point one way for long: it swings slowly from side to side,
  // never twice alike, so its edges bulge and draw back.
  sway(t){return .08*Math.sin(t*1.93+4*Math.sin(t*.31))+.07*Math.sin(t*3.37+3*Math.sin(t*.53+1));}
  run(s,a,dt,wx,wy){
    const P=this.actor.P,world=root.SailingWorld,actor=this.actor;let live=0,count=0;
    if(world&&(this.shore==null||Math.floor(s.time*2)!==this.asked)){this.asked=Math.floor(s.time*2);this.shore=world.sample(s.x,s.y).distance;}
    const room=smooth(DOMES*.95,DOMES*.70,this.count||0),walls=world&&this.shore<60;this.tick=((this.tick||0)+1)%3;
    this.lengths.items.forEach((q,n)=>{
      if(!(q.life>0))return;q.age+=dt;
      q.v=Race.speed(q);q.b+=(WIDENS*q.v+.012)*dt;
      if(q.v<.05||q.age>q.life){q.life=0;return;}
      live++;
      // The eddies push it to and fro on the way.
      const kick=Math.sqrt(dt)*.32*q.v;q.wx+=(this.random()-.5)*kick;q.wy+=(this.random()-.5)*kick;const calm=Math.exp(-dt*q.v/q.b*.5);q.wx*=calm;q.wy*=calm;
      q.x+=(q.ux*q.v+q.wx+wx)*dt;q.y+=(q.uy*q.v+q.wy+wy)*dt;
      // It climbs, and the air in it lifts it, until it runs along the surface.
      // Behind a hull under way the water closes upwards along the run of her stern.
      const passed=Math.min(q.follow,q.V*dt);q.follow-=passed;
      q.z=Math.max(.42*q.b,q.z-(q.rise*q.v+.10)*dt-q.lift*passed);
      const over=(q.b-q.z)/q.b;q.up=smooth(-.10,.42,over);
      if(q.under||q.age<4){
        // Under the hull nothing can come up. Astern it is led out to the side,
        // ahead it runs on until it is clear of her stern.
        const dx=q.x-s.x,dy=q.y-s.y,X=dx*a.fx+dy*a.fy,Z=dx*a.rx+dy*a.ry,M=actor.model.hullSections;
        if(X>M[0][0]&&X<M.at(-1)[0]){
          const half=actor.halfBeamAt(X),in_=half+.25*q.b-Math.abs(Z);
          if(in_>0){const side=Math.sign(Z)||1,push=q.under?Math.min(in_,q.v*1.1*dt):0;q.x+=a.rx*side*push;q.y+=a.ry*side*push;q.up*=smooth(half*.9,half+.2,Math.abs(Z));}
        }
      }
      // A quay turns the race aside. It runs along the wall and heaps up there.
      if(walls&&(n+this.tick)%3===0){
        const d=world.sample(q.x,q.y).distance;
        if(d<.55*q.b+.25){
          const e=.35,gx=world.sample(q.x+e,q.y).distance-world.sample(q.x-e,q.y).distance,gy=world.sample(q.x,q.y+e).distance-world.sample(q.x,q.y-e).distance,l=Math.hypot(gx,gy)||1,nx=gx/l,ny=gy/l,into=-(q.ux*nx+q.uy*ny);
          if(into>.05){
            let tx=q.ux+nx*into,ty=q.uy+ny*into;const along=Math.hypot(tx,ty);
            if(along<.25){const side=this.random()<.5?-1:1;tx=tx*.5-ny*side*.4;ty=ty*.5+nx*side*.4;}
            // Some of it is thrown back along the surface.
            tx+=nx*.18*into;ty+=ny*.18*into;const t=Math.hypot(tx,ty)||1;
            if(q.up>.15&&this.random()<.8)this.dome(q,q.v*into*(.7+.5*this.random()),q.b*(.35+.35*this.random()),0,0,1);
            q.ux=tx/t;q.uy=ty/t;q.K*=(1-.55*into)**2;q.z=Math.min(q.z,.45*q.b);
          }
          if(d<.12){q.x+=nx*(.15-d);q.y+=ny*(.15-d);}
        }
      }
      // An eddy as wide as the race turns over once while it runs its own
      // width. Those that turn upwards at the surface make a dome.
      if(q.up>.05){
        const each=room*q.wild*6*q.v*(q.v+q.V)*EVERY/(q.b*q.b)*q.up;
        if(this.random()<each*dt){
          const u=this.random(),w=q.v*(.34+.80*u*u);
          this.dome(q,w,q.b*(.20+.62*Math.pow(this.random(),1.8)),(this.random()+this.random()-1)*1.25*q.b,(this.random()-.5)*q.b);
        }
      }
    });
    for(const d of this.domes.items){
      if(!(d.life>0))continue;d.age+=dt;if(d.age>=d.life){d.life=0;continue;}
      live++;count++;const slow=Math.exp(-dt*.55/d.last);d.vx*=slow;d.vy*=slow;d.x+=(d.vx+wx)*dt;d.y+=(d.vy+wy)*dt;
    }
    this.live=live;this.count=count;
  }
  // Water that comes up at w metres a second stands w²/2g above the sea.
  dome(q,w,size,across,along,splash=0){
    const last=limit(1.7*size/Math.max(.2,w),.45,3.2),R=Math.max(.12,size);
    const d=this.domes.add({x:q.x-q.uy*across+q.ux*along,y:q.y+q.ux*across+q.uy*along,vx:(q.ux*q.v+q.wx)*.62,vy:(q.uy*q.v+q.wy)*.62,w,R,last,life:last*2.6,
      seed:this.random(),spin:(this.random()-.5)*1.5,high:Math.min(.36*R,1.7*w*w/(2*G)),white:limit(smooth(.06,1.,w*w/(G*R*.5))*(.35+.65*limit(q.air/(q.b*(q.v+q.V))/.22))+.35*splash)});
    this.born?.(d);
  }
  clear(){for(const q of [...this.lengths.items,...this.domes.items])q.life=0;this.live=0;}
  // How fast the water of the race runs at a place, for what floats there.
  flowAt(x,y){
    let fx=0,fy=0,sum=0;
    for(const q of this.lengths.items){if(!(q.life>0)||q.up<.05)continue;const dx=x-q.x,dy=y-q.y,k=Math.exp(-(dx*dx+dy*dy)/(1.1*q.b*q.b));if(k<.02)continue;const w=k*q.up;fx+=w*q.ux*q.v;fy+=w*q.uy*q.v;sum+=w;}
    return sum>0?{x:fx/Math.max(1,sum),y:fy/Math.max(1,sum)}:null;
  }
  // The box that holds all of it, for the picture.
  bounds(box){
    for(const q of this.lengths.items)if(q.life>0){const r=1.6*q.b;box.x0=Math.min(box.x0,q.x-r);box.x1=Math.max(box.x1,q.x+r);box.z0=Math.min(box.z0,-q.y-r);box.z1=Math.max(box.z1,-q.y+r);}
    return box;
  }
}

/* The picture of the surface, seen from above. Red and green: how fast it runs
   east and south. Blue: metres above the sea. Alpha: air under the surface. */
const reach=d=>d.R*(.42+.78*-Math.expm1(-1.5*d.age/d.last)),stands=d=>smooth(0,.34,d.age/d.last)*Math.exp(-Math.pow(Math.max(0,d.age/d.last-.30),1.4)*1.7);
const outline=`
  // No two domes are alike: the edge bulges in and out, each in its own way.
  float rounded(vec2 d,float seed){
    vec2 at=d*.30+seed*vec2(37.,71.);float bulge=texture2D(noise,at,1.).x*2.-1.,fine=texture2D(noise,at*2.7+.4,1.).y*2.-1.;
    return length(d)*(1.+.95*bulge+.35*fine);
  }`;
class Picture{
  constructor(scene,uniforms){
    const T=this.T=scene.T;this.scene=scene;this.uniforms=uniforms;const noise=uniforms.foamTile;
    this.n=0;this.m=0;const N=LENGTHS*2,M=DOMES*2;
    const quad=(count,names)=>{const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
      const out={g};for(const name of names){out[name]=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage);g.setAttribute(name,out[name]);}g.instanceCount=0;return out;};
    this.flow=quad(N,['place','runs']);this.lift=quad(M,['place','runs']);
    const add={depthTest:false,depthWrite:false,side:T.DoubleSide,transparent:true,blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor};
    this.shared={frame:this.uniforms.raceFrame,noise};
    const stage=this.stage=new T.Scene();this.eye=new T.Camera();
    // place: where, half width, half length. runs: speed, air, seed.
    const lengths=new T.Mesh(this.flow.g,new T.ShaderMaterial({...add,uniforms:this.shared,
      vertexShader:`attribute vec4 place,runs;uniform vec4 frame;varying vec2 at,by;varying vec4 q;void main(){
        vec2 u=length(runs.xy)>.0001?normalize(runs.xy):vec2(1.,0.);at=position.xy*2.5;by=position.x*u*place.w*2.5+position.y*vec2(-u.y,u.x)*place.z*2.5;q=runs;
        gl_Position=vec4((place.xy+by-frame.xy)*frame.z*2.-1.,0.,1.);}`,
      fragmentShader:`varying vec2 at,by;varying vec4 q;uniform sampler2D noise;void main(){
        // The sides of a race are torn by its own eddies.
        float torn=(texture2D(noise,by*.16+q.w*vec2(41.,17.),1.5).x*2.-1.)*3.2;
        float r=dot(at,at)*(1.+.22*torn),k=max(0.,exp(-.5*r)-.03);
        gl_FragColor=vec4(q.xy*k,0.,q.z*k);}`}));
    // place: where, radius, seed. runs: height, speed out, swirl, white.
    const domes=new T.Mesh(this.lift.g,new T.ShaderMaterial({...add,uniforms:this.shared,
      vertexShader:`attribute vec4 place,runs;uniform vec4 frame;varying vec2 at;varying vec3 q;varying vec2 id;void main(){
        at=position.xy*2.3*place.z;q=runs.xyz;id=place.zw;gl_Position=vec4((place.xy+at-frame.xy)*frame.z*2.-1.,0.,1.);}`,
      fragmentShader:`varying vec2 at,id;varying vec3 q;uniform sampler2D noise;${outline}
        void main(){
          float r=rounded(at/id.x,id.y),out_=length(at)/id.x;if(out_>2.3)discard;
          float edge=1.-smoothstep(1.7,2.3,out_);
          // Flat on top, steep at the side and a shallow trough all round it.
          float h=q.x*(exp(-pow(r*1.02,4.2))-.22*exp(-pow((r-1.38)*3.2,2.)));
          vec2 away=at/max(.02,length(at));float u=q.y*r*exp(.5-.5*r*r);
          gl_FragColor=vec4(away*u+vec2(-away.y,away.x)*u*q.z,h,0.)*edge;}`}));
    lengths.frustumCulled=domes.frustumCulled=false;domes.renderOrder=1;stage.add(lengths,domes);this.meshes=[lengths,domes];
  }
  get on(){return this.uniforms.raceFrame.value.w>0;}
  off(){this.uniforms.raceFrame.value.w=0;this.n=this.m=0;}
  // `races` are the boats whose race lies near enough to be seen.
  draw(races,s){
    const size=SIZES[this.scene.graphicsProfile?.id];let live=0;for(const r of races)live+=r.live;
    if(!size||!live){if(this.on)this.off();return false;}
    if(this.target?.width!==size){const T=this.T;this.target?.dispose();this.target=new T.WebGLRenderTarget(size,size,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,magFilter:T.LinearFilter,minFilter:T.LinearFilter});this.uniforms.raceMap.value=this.target.texture;}
    // Just as large as it has to be, so a race at the quay is drawn finely.
    const box={x0:1e9,x1:-1e9,z0:1e9,z1:-1e9};for(const r of races)r.bounds(box);
    const far=mix(70,38,smooth(5,13,Math.hypot(s.vx||0,s.vy||0))),x0=Math.max(box.x0,s.x-far),x1=Math.min(box.x1,s.x+far),z0=Math.max(box.z0,-s.y-far),z1=Math.min(box.z1,-s.y+far);
    if(!(x1>x0)||!(z1>z0)){this.off();return false;}
    const need=Math.max(x1-x0,z1-z0,14)+2;if(!this.width||need>this.width||need<this.width*.72)this.width=Math.ceil(need*1.14/4)*4;
    const W=this.width,cell=W/size,X=Math.round(((x0+x1)/2-W/2)/cell)*cell,Z=Math.round(((z0+z1)/2-W/2)/cell)*cell;
    // The last number is the width of a cell, and nought when nothing is drawn.
    this.uniforms.raceFrame.value.set(X,Z,1/W,cell);
    let n=0,m=0;const {place,runs}=this.flow,p=place.array,u=runs.array,lp=this.lift.place.array,lu=this.lift.runs.array;
    for(const r of races){
      for(const q of r.lengths.items){
        if(!(q.life>0)||n*4>=p.length)continue;
        // Neighbours overlap. Each gives its share, so the sum is the speed.
        const gap=(q.v+q.V)*EVERY,wide=.62*q.b,long=Math.max(.62*q.b,.75*gap),share=gap/(long*2.5066),k=q.up*share*.92,seen=Math.exp(-1.1*Math.max(0,q.z-.5*q.b));
        const col=q.air/(q.b*(q.v+q.V))*Math.exp(-q.age/AIR_STAYS)*Math.min(1,q.age*4);
        p.set([q.x,-q.y,wide,long],n*4);u.set([(q.ux*q.v+q.wx)*k,-(q.uy*q.v+q.wy)*k,col*share*seen*11,q.seed],n*4);
        if(!u[n*4]&&!u[n*4+1]){u[n*4]=q.ux*1e-3;u[n*4+1]=-q.uy*1e-3;}
        n++;
      }
      for(const d of r.domes.items){
        if(!(d.life>0)||m*4>=lp.length)continue;
        const R=reach(d),up=stands(d);lp.set([d.x,-d.y,R,d.seed],m*4);lu.set([d.high*up,.40*d.w*Math.exp(-1.6*d.age/d.last)*Math.min(1,d.age/d.last*5),d.spin,d.white*smooth(.18,.45,d.age/d.last)*(1-smooth(.75,1.7,d.age/d.last))],m*4);m++;
      }
    }
    this.n=n;this.m=m;
    for(const [set,k] of [[this.flow,n],[this.lift,m]]){set.g.instanceCount=k;for(const a of [set.place,set.runs]){a.clearUpdateRanges?.();a.addUpdateRange?.(0,k*4);a.needsUpdate=true;}}
    this.meshes[0].visible=n>0;this.meshes[1].visible=m>0;
    const r=this.scene.renderer,was=r.getRenderTarget(),color=this.clearing||=new this.T.Color(),alpha=r.getClearAlpha(),clear=r.autoClear;r.getClearColor(color);
    r.setRenderTarget(this.target);r.setClearColor(0,0);r.autoClear=false;r.clear(true,false,false);r.render(this.stage,this.eye);
    r.setRenderTarget(was);r.setClearColor(color,alpha);r.autoClear=clear;
    return true;
  }
  // The same domes, for the foam they throw to their edges. The foam map meets
  // itself at its edges, so it takes one of these for each of its four parts.
  rims(width,base){
    const T=this.T,shared={...this.shared,width,base};
    return [[0,0],[1,0],[0,1],[1,1]].map(([x,z])=>{
      const mesh=new T.Mesh(this.lift.g,new T.ShaderMaterial({uniforms:{...shared,cell:{value:new T.Vector2(x,z)}},depthTest:false,depthWrite:false,side:T.DoubleSide,
        blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.MaxEquation,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,
        vertexShader:`attribute vec4 place,runs;uniform float width;uniform vec2 base,cell;varying vec2 at,id;varying float white;void main(){
          at=position.xy*1.7*place.z;id=place.zw;white=runs.w;gl_Position=vec4(((place.xy+at-base)/width-cell)*2.-1.,0.,1.);}`,
        fragmentShader:`varying vec2 at,id;varying float white;uniform sampler2D noise;${outline}
          void main(){
            if(white<.02)discard;
            float r=rounded(at/id.x,id.y),torn=(texture2D(noise,at/2.3+id.y*vec2(13.,29.),1.).x*2.-1.)*3.2;
            float rim=(r-1.02)/(r<1.02?.16:.30),ring=exp(-rim*rim)*clamp(.86+.40*torn,0.,1.25);
            gl_FragColor=vec4(ring,ring*.92,exp(-pow(r*.8,4.))*.8,.5*exp(-pow(r*.9,4.)))*white;}`}));
      mesh.frustumCulled=false;mesh.renderOrder=3;return mesh;
    });
  }
  dispose(){this.target?.dispose();for(const mesh of this.meshes){mesh.geometry.dispose();mesh.material.dispose();}}
}
// Read by the sea, by its vertices and its pixels alike.
const shader=`
  uniform sampler2D raceMap;uniform vec4 raceFrame;
  vec4 raceAt(vec2 p){
    vec2 at=(p-raceFrame.xy)*raceFrame.z;float inside=min(min(at.x,at.y),1.-max(at.x,at.y));
    if(inside<=0.)return vec4(0.);
    vec4 race=textureLod(raceMap,at,0.)*smoothstep(0.,.04,inside);
    // Domes that meet run into one. They do not climb on top of each other.
    race.z/=1.+1.5*abs(race.z);return race;
  }
`;
root.TackPropRace={Race,Picture,shader,streams,SIZES,EVERY};
})(globalThis);
