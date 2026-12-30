/* Fine waves round the hulls, on the graphics card. Metres; x east, y north.
 *
 * The shared field (simulation/boat-water.js) has cells of .75 m and loses the
 * waves of a metre or three that a dinghy makes. This is the same linear water
 * (Tessendorf's iWave, the same two kernels) on cells of .25 m round the
 * sailor, stamped with the pressure of every hull near her. It only adds to the
 * drawn sea: the physics never reads it and nothing is read back.
 *
 * On top of the free waves the flow close round a hull is drawn directly, for
 * no pressure patch shows it: the wave thrown out from the stem, the crest
 * behind the transom and the furrow along the lee side of a heeled hull.
 */
(function(root){
'use strict';
const G=9.81,CELL=.25,STEP=1/30,BLOCK=4,HULLS=8,RIM=20;
// Cells to a side. Low and Lowest go without.
const SIZES={ultra:256,high:256,balanced:192};
// The share of its displacement a hull presses with. A dinghy presses harder
// than linear theory, so that her waves read against the wind's ripples; a
// short pram stands higher for her length already and keeps the shared .75.
// The drawn flow is raised by the same. Tuned to pictures.
const SHARE=.75,DINGHY=1.2;
// What the shared field and the drawn packets already show of a motor boat and
// of the ferry is not raised a second time.
const MOTOR=.5,FERRY=.25;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

// The drawn water's side: height and slope (scene x, scene z) at a place.
const shader=`
uniform sampler2D fineMap;uniform vec4 fineBox;
vec3 fineWave(vec2 p){
  if(fineBox.w<.5)return vec3(0.);
  vec2 uv=(vec2(p.x,-p.y)-fineBox.xy)*fineBox.z;
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec3(0.);
  return textureLod(fineMap,uv,0.).xyz;
}
`;

const VERTEX='void main(){gl_Position=vec4(position.xy,0.,1.);}';

// The footprints: red the pressure as metres of water, green the drawn flow.
const PRESS=`
uniform vec2 origin;uniform float cell;uniform int count;
// Centre and heading; half length, half beam, pressure, trim; the bow wave,
// the furrow (signed to the lee side), the stern crest, the roundness aft.
uniform vec4 at[${HULLS}],form[${HULLS}],flow[${HULLS}];
float hill(float x){return exp(-x*x);}
void main(){
  vec2 w=origin+floor(gl_FragCoord.xy)*cell;
  float press=0.,lift=0.;
  for(int i=0;i<${HULLS};i++){
    if(i>=count)break;
    vec2 d=w-at[i].xy;float L=form[i].x,B=form[i].y;
    if(dot(d,d)>(L+4.)*(L+4.))continue;
    float px=dot(d,at[i].zw),py=dot(d,vec2(at[i].w,-at[i].z));
    float f=px/L,half_=B*sqrt(max(0.,1.-f*f*(f>0.?1.:flow[i].w))),g=py/max(half_,.5*cell);
    press+=form[i].z*(1.-f*f*(f>0.?1.:.15+.45*step(.3,flow[i].w)))*(1.-.8*min(1.,g*g))*(1.+form[i].w*f)
      *(1.-smoothstep(.75,1.25,abs(g)))*(1.-smoothstep(.9,1.08,abs(f)));
    float back=L-px,side=abs(py),lee=flow[i].y>=0.?py:-py,deep=abs(flow[i].y);
    // The wave the stem throws to both sides, with its trough inside it.
    float ridge=B*.3+max(0.,back)*.42;
    float along=smoothstep(-.35,.15,back)*exp(-max(0.,back)/(.7+.45*L));
    float heavier=1.+(lee>0.?1.:-1.)*min(.6,deep*9.);
    lift+=flow[i].x*along*heavier*(hill((side-ridge)/.22)-.45*hill((side-ridge+.5)/.25)*smoothstep(.4,1.,back));
    // Behind the transom the water closes and stands up.
    lift+=flow[i].z*(hill((px+L+.55)/.35)-.6*hill((px+L+.05)/.3))*hill(py/(B*.9+.15));
    // The furrow along the lee side, and the water it throws out.
    float run=smoothstep(-L-1.2,-L*.6,px)*(1.-smoothstep(L*.1,L*.7,px));
    lift+=deep*run*(.55*hill((lee-B-.55)/.26)-hill((lee-B-.08)/.24));
  }
  gl_FragColor=vec4(press,lift,0.,1.);
}`;

// The last step carried along to the new window: red the surface with the
// pressure on it, green and blue the two last heights.
const TOTAL=`
uniform sampler2D state,pressMap;uniform ivec2 shift;uniform int side;uniform float keep;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),q=p+shift;
  vec2 was=any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,ivec2(side)))?vec2(0.):texelFetch(state,q,0).xy*keep;
  gl_FragColor=vec4(was.x+texelFetch(pressMap,p,0).x,was,1.);
}`;

const MEAN=`
uniform sampler2D total;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*${BLOCK};float sum=0.;
  for(int j=0;j<${BLOCK};j++)for(int i=0;i<${BLOCK};i++)sum+=texelFetch(total,p+ivec2(i,j),0).x;
  gl_FragColor=vec4(sum/${BLOCK*BLOCK}.,0.,0.,1.);
}`;

// The convolution written out, one line to a ring of equal weights.
function taps(arms,mirrored){
  return arms.map(([i,j],n)=>'sum+=w['+n+']*('+mirrored(i,j).map(([a,b])=>'T('+a+','+b+')').join('+')+');').join('\n');
}
const far=(n,body)=>`
uniform sampler2D mean;uniform float w[${n}];uniform int side;
float at_(ivec2 q){return any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,ivec2(side)))?0.:texelFetch(mean,q,0).x;}
#define T(a,b) at_(p+ivec2(a,b))
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);float sum=0.;
  ${body}
  gl_FragColor=vec4(sum,0.,0.,1.);
}`;
const step=(n,body)=>`
uniform sampler2D total,farMap;uniform float w[${n}],dt,cell;uniform int side;
#define T(a,b) texelFetch(total,p+ivec2(a,b),0).x
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int edge=min(min(p.x,p.y),min(side-1-p.x,side-1-p.y));
  // The outermost cells stand still.
  if(edge<6){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  float sum=0.;
  ${body}
  // The long waves' share, read between the four blocks round the cell.
  vec2 b=(vec2(p)+.5)/${BLOCK}.-.5,f=fract(b);ivec2 c=ivec2(floor(b));
  sum+=mix(mix(texelFetch(farMap,c,0).x,texelFetch(farMap,c+ivec2(1,0),0).x,f.x),
           mix(texelFetch(farMap,c+ivec2(0,1),0).x,texelFetch(farMap,c+ivec2(1,1),0).x,f.x),f.y);
  float rim=max(0.,float(${RIM}+6-edge)/${RIM}.);
  float damp=(.16+6.*rim*rim)*dt*.5;
  vec4 here=texelFetch(total,p,0);
  float h=(2.*here.y-(1.-damp)*here.z-${G}*dt*dt*sum)/(1.+damp);
  // Nothing stands higher than a small breaking wave.
  float wave=clamp(h+(here.x-here.y),-.4,.4);
  gl_FragColor=vec4(wave-(here.x-here.y),here.y,0.,1.);
}`;

// What is drawn: the height, and its slope east and south.
const SHOW=`
uniform sampler2D state,pressMap;uniform float cell;uniform int side;
float height(ivec2 p){
  p=clamp(p,ivec2(0),ivec2(side-1));
  vec2 r=texelFetch(pressMap,p,0).xy;
  return texelFetch(state,p,0).x+r.x+r.y;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float edge=float(min(min(p.x,p.y),min(side-1-p.x,side-1-p.y)));
  float fade=smoothstep(4.,${RIM+8}.,edge);
  float c=height(p),e=height(p+ivec2(1,0)),o=height(p-ivec2(1,0)),n=height(p+ivec2(0,1)),s=height(p-ivec2(0,1));
  // A light smoothing takes the chequer of the cells away.
  float h=.5*c+.125*(e+o+n+s);
  gl_FragColor=vec4(clamp(h,-.35,.35),(e-o)/(2.*cell),(s-n)/(2.*cell),0.)*fade;
}`;

class FineWater{
  constructor(scene){
    this.scene=scene;const T=this.T=scene.T,gl=scene.renderer;
    // Heights in whole floats; a card that cannot draw them goes without.
    this.able=!!(gl?.capabilities?.isWebGL2&&gl.extensions.has('EXT_color_buffer_float'));
    this.uniforms={fineMap:{value:null},fineBox:{value:new T.Vector4()}};
    this.size=0;this.passes=0;this.steps=0;this.time=null;this.hulls=new Map();
  }

  // Cells to a side for the chosen quality; nought is off.
  get wanted(){
    return this.able&&!this.scene.hullWater.layers.has('fint')?SIZES[this.scene.graphicsProfile?.id]??0:0;
  }

  build(size){
    this.release();
    const T=this.T,sheet=(n,type,filter=T.NearestFilter)=>new T.WebGLRenderTarget(n,n,{type,format:T.RGBAFormat,depthBuffer:false,
      magFilter:filter,minFilter:filter,generateMipmaps:false});
    this.size=size;
    this.states=[sheet(size,T.FloatType),sheet(size,T.FloatType)];
    this.press=sheet(size,T.HalfFloatType);this.total=sheet(size,T.FloatType);
    this.mean=sheet(size/BLOCK,T.FloatType);this.far=sheet(size/BLOCK,T.FloatType);
    this.shown=sheet(size,T.HalfFloatType,T.LinearFilter);
    this.uniforms.fineMap.value=this.shown.texture;
    const Water=root.SailingBoatWater;
    // Deep water scales with the cell: the shared field's kernels for .75 m,
    // made stronger, are those of a cell of .25 m.
    const [near,long]=Water.fitKernel(.75,60).map(w=>Array.from(w,x=>x*.75/CELL));
    const body=taps(Water.ARMS,Water.mirrored),n=Water.ARMS.length;
    const vectors=()=>Array.from({length:HULLS},()=>new T.Vector4());
    const pass=(fragmentShader,uniforms)=>new T.ShaderMaterial({vertexShader:VERTEX,fragmentShader,uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending});
    const value=v=>({value:v});
    this.materials={
      press:pass(PRESS,{origin:value(new T.Vector2()),cell:value(CELL),count:value(0),at:value(vectors()),form:value(vectors()),flow:value(vectors())}),
      total:pass(TOTAL,{state:value(null),pressMap:value(this.press.texture),shift:value(new T.Vector2()),side:value(size),keep:value(1)}),
      mean:pass(MEAN,{total:value(this.total.texture)}),
      far:pass(far(n,body),{mean:value(this.mean.texture),w:value(long),side:value(size/BLOCK)}),
      step:pass(step(n,body),{total:value(this.total.texture),farMap:value(this.far.texture),w:value(near),dt:value(STEP),cell:value(CELL),side:value(size)}),
      show:pass(SHOW,{state:value(null),pressMap:value(this.press.texture),cell:value(CELL),side:value(size)})
    };
    this.stage=new T.Scene();this.eye=new T.Camera();
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.materials.press);this.quad.frustumCulled=false;this.stage.add(this.quad);
    this.i0=null;this.time=null;
  }

  release(){
    if(!this.size)return;
    for(const target of [...this.states,this.press,this.total,this.mean,this.far,this.shown])target.dispose();
    for(const material of Object.values(this.materials))material.dispose();
    this.quad.geometry.dispose();this.size=0;this.uniforms.fineMap.value=null;this.uniforms.fineBox.value.w=0;
  }
  dispose(){this.release();}

  draw(material,target){
    this.quad.material=material;this.scene.renderer.setRenderTarget(target);this.scene.renderer.render(this.stage,this.eye);this.passes++;
  }

  // The footprints of the hulls near the window, the sailor's own first.
  footprints(s,time){
    const hullOf=root.SailingBoatWater.BoatWater.hull,P=this.scene.P,span=this.size*CELL,found=[];
    const near=[...this.scene.hullWater.actors.values()].filter(fx=>fx.state&&Math.abs(s.time-fx.time)<.5&&Math.hypot(fx.x-s.x,fx.y-s.y)<span*.6)
      .sort((a,b)=>Number(b.local)-Number(a.local)||Math.hypot(a.x-s.x,a.y-s.y)-Math.hypot(b.x-s.x,b.y-s.y));
    let moving=false;
    for(const fx of near){
      const state=fx.state,hull=hullOf(state);
      if(!hull)continue;
      const model=P.configFor(state),way=Math.hypot(hull.vx,hull.vy);
      // A hull that has just appeared settles in over a second, and the heave
      // of the waves does not ring like a dropped stone.
      let kept=this.hulls.get(fx.actor);
      if(!kept||Math.abs(time-kept.time)>1)this.hulls.set(fx.actor,kept={time,volume:hull.volume,ramp:0,heel:state.heel||0});
      const dt=clamp(time-kept.time,0,.2),k=1-Math.exp(-dt/.35);
      kept.time=time;kept.ramp=Math.min(1,kept.ramp+dt);kept.volume+=(hull.volume-kept.volume)*k;kept.heel+=((state.heel||0)-kept.heel)*k;
      if(way>.3)moving=true;
      const offsets=hull.offsets?.length>1?hull.offsets:[0],cat=offsets.length>1;
      const sin=Math.sin(kept.heel),halfL=Math.max(.6,hull.length/2);
      // Heeled, she presses a narrower patch out to leeward.
      const halfB=Math.max(CELL*1.2,hull.beam/(cat?3:1)/2*(cat?1:1-.3*Math.abs(sin)));
      const share=model.carFerry?1.6:model.kind==='motor'&&!model.vee?FERRY:model.kind==='motor'?MOTOR:1+(DINGHY/SHARE-1)*smooth(2.2,3.6,hull.length)*(1-smooth(5,9,hull.length));
      const round=hull.transom?0:.45,lean=clamp(hull.trim*5,-.8,.8);
      let area=0;
      for(let a=0;a<20;a++){const f=(a+.5)/10-1;area+=(1-f*f*(f>0?1:hull.transom?.15:.6))*(1+lean*f)*halfB*Math.sqrt(Math.max(0,1-f*f*(f>0?1:round)))*.1*halfL;}
      const volume=kept.volume/offsets.length,pressure=share*SHARE*volume/(area*1.4667)*kept.ramp;
      const draught=clamp(volume/(hull.length*halfB),.05,1.2),entrance=Math.atan(halfB/(halfL*1.1));
      const planing=clamp((state.forces?.planingLift||0)/(model.mass*G),0,1);
      // Noblesse's bow wave, as in hull-water.js, no steeper than waves stand.
      const bow=Math.min(way*way/G*2.2/(1+way/Math.sqrt(G*draught))*Math.tan(entrance)/Math.cos(entrance),.045*2*Math.PI*way*way/G,.22)
        *smooth(.3,1.1,way)*(1-.5*planing)*(model.kind==='motor'&&!model.vee&&!model.carFerry?0:share)*kept.ramp;
      const froude=way/Math.sqrt(G*hull.length);
      const stern=.65*bow*smooth(.2,.45,froude)*(1-smooth(.75,1.15,froude));
      const furrow=cat?0:Math.sign(sin)*Math.min(.08,.3*way*way/(2*G)*Math.abs(sin)+.03*Math.abs(sin)*smooth(.4,1.2,way))*share*kept.ramp;
      const c=Math.cos(hull.theta),n=Math.sin(hull.theta),behind=time-fx.time;
      for(const offset of offsets){
        if(found.length===HULLS)break;
        const aside=offset+(cat?0:sin*hull.beam*.16);
        found.push({x:hull.x+(state.vx||0)*behind+aside*n,y:hull.y+(state.vy||0)*behind-aside*c,c,n,halfL,halfB,pressure,lean,bow,furrow,stern,round});
      }
    }
    return {found,moving};
  }

  // Move the window with the sailor, who sails a little ahead of its middle.
  place(s){
    const half=this.size/2,speed=Math.hypot(s.vx,s.vy),lead=this.size*CELL*.18*smooth(.3,2,speed)/Math.max(.1,speed);
    const i=Math.round((s.x-s.vx*lead)/CELL)-half,j=Math.round((s.y-s.vy*lead)/CELL)-half;
    if(this.i0===null||Math.abs(i-this.i0)>half||Math.abs(j-this.j0)>half){this.i0=i;this.j0=j;return {x:0,y:0,keep:0};}
    // In whole blocks, so the long waves move with the short ones.
    const move=d=>Math.abs(d)<8?0:Math.trunc(d/BLOCK)*BLOCK,x=move(i-this.i0),y=move(j-this.j0);
    this.i0+=x;this.j0+=y;return {x,y,keep:1};
  }

  // One step of the water, `time` being the new moment.
  step(s,time){
    const shift=this.place(s),{found,moving}=this.footprints(s,time),m=this.materials,u=m.press.uniforms;
    if(moving)this.moved=time;
    u.origin.value.set(this.i0*CELL,this.j0*CELL);u.count.value=found.length;
    found.forEach((h,k)=>{
      u.at.value[k].set(h.x,h.y,h.c,h.n);u.form.value[k].set(h.halfL,h.halfB,h.pressure,h.lean);u.flow.value[k].set(h.bow,h.furrow,h.stern,h.round);
    });
    this.draw(m.press,this.press);
    m.total.uniforms.state.value=this.states[0].texture;m.total.uniforms.shift.value.set(shift.x,shift.y);m.total.uniforms.keep.value=shift.keep;
    this.draw(m.total,this.total);this.draw(m.mean,this.mean);this.draw(m.far,this.far);this.draw(m.step,this.states[1]);
    this.states.reverse();this.steps++;
  }

  update(s){
    const size=this.wanted,box=this.uniforms.fineBox.value;
    if(!size){this.release();return;}
    // From high up the cells are far under a pixel.
    if(this.scene.camera.position.y>=60){box.w=0;this.time=null;return;}
    if(size!==this.size)this.build(size);
    const time=s.time;
    if(this.time===null||time<this.time-.1||time>this.time+1){this.i0=null;this.time=time-STEP;this.moved=-Infinity;this.hulls.clear();box.w=0;}
    // With every hull lying still the waves die, and the card is left in peace.
    const still=time-this.moved>12&&Math.hypot(s.vx,s.vy)<.3&&![...this.scene.hullWater.actors.values()].some(fx=>Math.hypot(fx.state?.vx??0,fx.state?.vy??0)>.3);
    if(still){box.w=0;this.i0=null;this.time=time;return;}
    const renderer=this.scene.renderer,was=renderer.getRenderTarget();
    let count=0;
    while(this.time+STEP<=time+1e-9&&count<3){this.time+=STEP;this.step(s,this.time);count++;}
    if(count===3)this.time=time;
    if(count){
      const m=this.materials.show;m.uniforms.state.value=this.states[0].texture;this.draw(m,this.shown);
      renderer.setRenderTarget(was);
    }
    if(this.i0===null)return;
    // The picture stands at its last step while she has sailed on.
    const late=clamp(time-this.time,0,STEP);
    box.set((this.i0-.5)*CELL+(s.vx||0)*late,(this.j0-.5)*CELL+(s.vy||0)*late,1/(this.size*CELL),1);
  }
}

root.SailingFineWater={FineWater,shader,SIZES,CELL,STEP};
})(typeof window!=='undefined'?window:globalThis);
