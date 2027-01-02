/* Foam and churned water behind a boat, kept in a picture that lies on the sea.
   The picture drifts with the current. The hull and the propeller draw in it
   where they break the water, and it fades by itself. The sea reads it, so the
   foam is part of the surface and has its light, its waves and its shadows.
   Channels: fresh white water, old foam, churning, smoothed water. */
(function(root){
'use strict';
const G=9.81;
const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=limit((x-a)/(b-a));return t*t*(3-2*t);};
// Pixels along each side, and the metres they cover.
const LIGHT=new Set(['low','balanced']);
const SIZES={ultra:[1024,128],high:[512,112],balanced:[384,96],low:[256,72]};
// Seconds until a third is left. The last one is the smooth streak that lies
// behind a ship long after the foam has gone.
const FADE=[.85,13,7,40];
// Seconds the air that a foil drags down goes on coming up white.
const AIR_RISES=5;
// And the arms from the bow.
const ARMS_LAST=16;
// Seconds of a sailing hull's track that are drawn anew in every picture.
const TRAIL_LAID=1.6;
const STATIONS=16,MAX_CORNERS=2600;
// What a breaking crest leaves behind: how much of the water it covers, the
// share of the sea that must break before it is worth drawing, and how often.
const CAPS={left:.52,least:.0006,every:3,cells:44};
// A strong wind sets the water turning in long rolls along itself, and the foam
// gathers where they meet and sink. It begins at Beaufort 7, 14 m/s ten metres
// up, and the streaks are well marked at 8. The wind here is given lower down.
const rowsAt=speed=>smooth(10.5,15.5,speed);

/* One tile of torn water without any direction. Red and green are normally
   distributed, so the height that a given share of the sea exceeds is known:
   clumps for fresh foam and thin threads for old. Blue and alpha are the slope
   of the clumps. */
const SPAN=3.2;
function tile(n){
  const {random,inverse}=root.SailingWaterDetail,next=random(2611),gauss=()=>Math.sqrt(-2*Math.log(1-next()))*Math.cos(2*Math.PI*next());
  const total=n*n,wrap=n-1,re=new Float64Array(total),im=new Float64Array(total);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=Math.hypot(i<n/2?i:i-n,j<n/2?j:j-n);if(k<2.5||k>n*.42)continue;
    const a=Math.pow(k,-1.75)*(1-Math.exp(-((k/4)**4)));re[j*n+i]=a*gauss();im[j*n+i]=a*gauss();
  }
  inverse(re,im,n);
  const rms=f=>Math.sqrt(f.reduce((sum,x)=>sum+x*x,0)/total),ra=rms(re),rb=rms(im);
  const at=(f,x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=(j&wrap)*n,b=((j+1)&wrap)*n,l=i&wrap,r=(i+1)&wrap;
    return (f[a+l]*(1-u)+f[a+r]*u)*(1-v)+(f[b+l]*(1-u)+f[b+r]*u)*v;};
  const clump=new Float64Array(total),thread=new Float64Array(total),pull=n*.030;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    // The eddies stretch and fold what they carry.
    const x=i+pull*at(im,i+n*.31,j+n*.17)/rb,y=j+pull*at(re,i+n*.57,j+n*.71)/ra,f=at(re,x,y)/ra,g=at(im,x,y)/rb;
    clump[j*n+i]=f+.35*(1-Math.abs(g)*1.25);thread[j*n+i]=-Math.abs(g+.25*f)+.22*f;
  }
  // Sorted into a normal distribution.
  const level=u=>{const low=Math.min(u,1-u),t=Math.sqrt(-2*Math.log(low)),z=t-(2.30753+.27061*t)/(1+.99229*t+.04481*t*t);return u<.5?-z:z;};
  const even=f=>{const order=Uint32Array.from(f,(_,i)=>i).sort((a,b)=>f[a]-f[b]),out=new Float32Array(total);order.forEach((k,i)=>{out[k]=level((i+.5)/total);});return out;};
  const a=even(clump),b=even(thread),data=new Uint8Array(total*4),sx=new Float32Array(total),sy=new Float32Array(total);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;sx[k]=a[j*n+((i+1)&wrap)]-a[j*n+((i-1)&wrap)];sy[k]=a[((j+1)&wrap)*n+i]-a[((j-1)&wrap)*n+i];}
  const steep=Math.hypot(rms(sx),rms(sy)),byte=x=>Math.max(0,Math.min(255,Math.round(127.5+127.5*x/SPAN)));
  for(let k=0;k<total;k++){data[k*4]=byte(a[k]);data[k*4+1]=byte(b[k]);data[k*4+2]=byte(sx[k]/steep);data[k*4+3]=byte(sy[k]/steep);}
  return data;
}

class FoamMap{
  constructor(scene){
    this.scene=scene;const T=this.T=scene.T,gl=scene.renderer;
    this.able=gl.capabilities.isWebGL2&&(gl.extensions.has('EXT_color_buffer_float')||gl.extensions.has('EXT_color_buffer_half_float'));
    this.uniforms={foamMap:{value:null},foamTile:{value:null},foamFrame:{value:new T.Vector4()},foamReady:{value:0},foamRows:{value:0},foamDrift:{value:new T.Vector2()},raceMap:{value:null},raceFrame:{value:new T.Vector4()}};
    this.drift={x:0,z:0};this.min=null;this.time=null;this.trail=new Map();
    this.position=new Float32Array(MAX_CORNERS*2);this.amount=new Float32Array(MAX_CORNERS*4);this.across=new Float32Array(MAX_CORNERS*3);
    this.index=new Uint16Array(MAX_CORNERS*3);this.corners=this.indices=0;
  }

  get on(){return this.able&&!!SIZES[this.scene.graphicsProfile?.id]&&!this.scene.hullWater.layers.has('skumkort');}
  // The boats that draw here. The rest trail their foam as ribbons.
  draws(actor){return !!(actor.isMotor||actor.race?.live||actor.isFoiler||this.armed(actor)||this.rowed(actor)||this.trails(actor))&&this.on;}
  // A boat under oars leaves her eddies here, on every setting that has a picture.
  rowed(actor){const L=actor.model?.oars&&actor.longship;return !!L&&L.now-L.wetAt<ARMS_LAST;}
  // The player's own sailing hull leaves all her foam here. Hers alone, for the
  // others are seen from further off and their ribbons will do.
  trails(actor){return !actor.isMotor&&!actor.isFoiler&&!actor.isRemoteActor&&this.scene.graphicsProfile?.id!=='low'&&this.on;}
  // A sailing hull trails ribbons too, but what a hard driven bow throws aside
  // falls here, and lies here till it is gone.
  armed(actor){const roll=actor.bowRoller;return !!roll&&this.scene.graphicsProfile?.id!=='low'&&roll.time-roll.fell<ARMS_LAST;}
  // Whether the picture reaches this far. A boat outside it has a ribbon.
  holds(x,y,room=8){
    if(!this.min)return true;
    const u=x-this.drift.x-this.min.x,v=-y-this.drift.z-this.min.z;return Math.min(u,v)>room&&Math.max(u,v)<this.width-room;
  }
  // A foiling boat lays only the trails of her foils here. When she sails on
  // her hull, that still trails its foam as ribbons.
  covers(actor){return !!actor.isMotor&&this.draws(actor)&&(!actor.isRemoteActor||Math.abs(this.time-actor.foamTime)<.5);}

  // The foam a breaking crest leaves stays where it fell while the wave runs on.
  capsBreak(s,env){return this.scene.graphicsProfile?.id!=='low'&&this.scene.waterUniforms.whitecap.value.y*capShare(env?.speed??0)>CAPS.least;}

  // The torn water itself. The crests of the sea wear it too.
  weave(){
    if(this.uniforms.foamReady.value)return;
    const T=this.T,n=this.scene.graphicsProfile.id==='low'?128:256,torn=new T.DataTexture(tile(n),n,n,T.RGBAFormat);
    torn.wrapS=torn.wrapT=T.RepeatWrapping;torn.magFilter=T.LinearFilter;torn.minFilter=T.LinearMipmapLinearFilter;torn.generateMipmaps=true;torn.anisotropy=4;torn.needsUpdate=true;
    this.uniforms.foamTile.value=torn;this.uniforms.foamReady.value=1;
  }
  build(){
    const T=this.T,[size,span]=SIZES[this.scene.graphicsProfile.id];
    // A boat on foils runs five times as fast and needs a longer picture.
    const width=span*(this.scene.isFoiler?1.8:1);
    if(this.target?.width===size&&this.width===width)return;
    this.release();this.size=size;this.width=width;this.min=null;
    this.target=this.sheet();
    this.uniforms.foamMap.value=this.target.texture;
    if(this.stage)return;
    this.stage=new T.Scene();this.eye=new T.Camera();
    const noise=this.uniforms.foamTile,shared=this.shared={noise,width:{value:width},from:{value:new T.Vector2()},before:{value:new T.Vector2()},
      base:{value:new T.Vector2()},whole:{value:new T.Vector2()},foamTile:noise,foamRows:this.uniforms.foamRows,detailAxis:this.scene.waterUniforms.detailAxis,fade:{value:new T.Vector4()},hullAt:{value:new T.Vector4()},hullSize:{value:new T.Vector2()},hull:{value:Array.from({length:STATIONS},()=>new T.Vector2())}};
    // Multiplies what lies there: it fades, and it is wiped where the picture
    // reaches new water and where the hull now is.
    this.wipe=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:shared,depthTest:false,depthWrite:false,
      blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.SrcAlphaFactor,
      vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`varying vec2 at;uniform sampler2D noise,foamTile;uniform float width,foamRows;uniform vec2 from,before,base,whole,hullSize,detailAxis;uniform vec4 fade,hullAt;uniform vec2 hull[${STATIONS}];
        ${rows}
        void main(){
          vec2 q=at*width;q+=step(q,from-.0001)*width;
          vec2 was=q-before;if(min(was.x,was.y)<0.||max(was.x,was.y)>width){gl_FragColor=vec4(0.);return;}
          vec2 d=q-hullAt.xy,p=vec2(dot(d,hullAt.zw),dot(d,vec2(-hullAt.w,hullAt.z)));
          if(p.x>hullSize.x&&p.x<hullSize.y)for(int i=0;i<${STATIONS-1};i++){vec2 a=hull[i],b=hull[i+1];
            if(p.x>=a.x&&p.x<b.x&&abs(p.y)<mix(a.y,b.y,(p.x-a.x)/max(.001,b.x-a.x))-.10){gl_FragColor=vec4(0.,0.,0.,1.);return;}}
          // It thins out in patches, so holes open in it.
          float uneven=1.+.34*(texture2D(noise,(q+base)/11.3,1.).x*2.-1.)*3.2;
          vec4 speed=vec4(clamp(uneven,.45,1.9));
          if(foamRows>0.)speed.y/=foamHeld(q+whole);
          gl_FragColor=pow(fade,speed);
        }`}));
    // Where a propeller drives the water its foam goes with it: swept off the
    // domes that well up and gathered in the seams where they meet. The picture
    // is then drawn anew from the one before, each point from where its water was.
    this.race=new root.TackPropRace.Picture(this.scene,this.uniforms);
    this.runs={...shared,before_:{value:null},raceMap:this.uniforms.raceMap,raceFrame:this.uniforms.raceFrame,toRace:{value:new T.Vector2()},dt:{value:0},cells:{value:0}};
    this.carry=new T.Mesh(this.wipe.geometry,new T.ShaderMaterial({uniforms:this.runs,defines:{TACK_RACE:1},depthTest:false,depthWrite:false,blending:T.NoBlending,
      vertexShader:this.wipe.material.vertexShader,
      fragmentShader:this.wipe.material.fragmentShader
        .replace('void main(){',`uniform sampler2D before_;uniform vec2 toRace;uniform float dt,cells;${root.TackPropRace.shader}
        // Read between the points with a sharp curve, or the foam would blur away.
        vec4 lies(vec2 p){
          vec2 at=p*cells/width-.5,i=floor(at),f=at-i;
          vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),m=b+c;
          vec2 lo=(i-.5)/cells,mid=(i+.5+c/m)/cells,hi=(i+2.5)/cells;
          vec4 sum=textureLod(before_,mid,0.)*m.x*m.y+textureLod(before_,vec2(lo.x,mid.y),0.)*a.x*m.y+textureLod(before_,vec2(hi.x,mid.y),0.)*d.x*m.y+textureLod(before_,vec2(mid.x,lo.y),0.)*m.x*a.y+textureLod(before_,vec2(mid.x,hi.y),0.)*m.x*d.y;
          return max(vec4(0.),sum/(m.x*m.y+(a.x+d.x)*m.y+m.x*(a.y+d.y)));
        }
        void main(){`)
        .replace('gl_FragColor=pow(fade,speed);',`vec2 place=q+toRace;vec4 here=raceAt(place),old;
          if(dot(here.xy,here.xy)<1e-5)old=textureLod(before_,at,0.);
          else{
            vec2 v=raceAt(place-.5*dt*here.xy).xy;float e=.30;
            float opens=(raceAt(place+vec2(e,0.)).x-raceAt(place-vec2(e,0.)).x+raceAt(place+vec2(0.,e)).y-raceAt(place-vec2(0.,e)).y)/(2.*e);
            old=lies(q-v*dt);old.xy*=opens>0.?max(.62,1.-3.2*opens*dt):min(1.1,1.-.5*opens*dt);
          }
          gl_FragColor=min(old,vec4(1.2))*pow(fade,speed);`)}));
    this.carry.frustumCulled=false;this.carry.visible=false;
    const g=new T.InstancedBufferGeometry();g.instanceCount=4;
    const attribute=(name,array,n)=>{const a=new T.BufferAttribute(array,n).setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a;};
    g.setAttribute('cell',new T.InstancedBufferAttribute(new Float32Array([0,0,1,0,0,1,1,1]),2));
    this.attributes=[attribute('place',this.position,2),attribute('amount',this.amount,4),attribute('across',this.across,3)];
    g.setIndex(new T.BufferAttribute(this.index,1).setUsage(T.DynamicDrawUsage));
    this.lay=new T.Mesh(g,new T.ShaderMaterial({uniforms:shared,depthTest:false,depthWrite:false,side:T.DoubleSide,
      blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.MaxEquation,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,
      vertexShader:'attribute vec2 place,cell;attribute vec4 amount;attribute vec3 across;varying vec4 value;varying vec3 edge;varying vec2 q;uniform vec2 base;uniform float width;void main(){value=amount;edge=across;q=place+base;gl_Position=vec4((place/width-cell)*2.-1.,0.,1.);}',
      fragmentShader:`varying vec4 value;varying vec3 edge;varying vec2 q;uniform sampler2D noise;
        void main(){
          // Edges are torn, never ruled.
          float torn=(texture2D(noise,q/9.3,1.5).x*2.-1.)*3.2;
          float inside=1.-length(edge.xy),white=smoothstep(0.,.38,inside+edge.z*.24*torn*step(.02,inside));
          float patchy=clamp(1.+edge.z*.38*torn,.12,1.2);
          gl_FragColor=value*vec4(white*patchy,white*patchy,smoothstep(0.,.45,inside),smoothstep(0.,.45,inside));
        }`}));
    this.wipe.frustumCulled=this.lay.frustumCulled=false;this.lay.renderOrder=1;
    this.stage.add(this.wipe,this.carry,this.lay,...(this.rims=this.race.rims(shared.width,this.raceBase={value:new T.Vector2()})));
    if(this.scene.graphicsProfile.id!=='low')this.stage.add(this.caps=this.breakers(shared));
  }
  sheet(){
    const T=this.T;return new T.WebGLRenderTarget(this.size,this.size,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,
      wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,magFilter:T.LinearFilter,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  }
  // The same crests as the sea shows, seen straight from above. The picture is
  // cut in four where its edges meet, and each part has its own net.
  breakers(shared){
    const T=this.T,n=CAPS.cells,g=new T.InstancedBufferGeometry(),at=[],index=[];g.instanceCount=4;
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)at.push(i/n,j/n,0);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i;index.push(a,a+1,a+n+2,a,a+n+2,a+n+1);}
    g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('cell',new T.InstancedBufferAttribute(new Float32Array([0,0,1,0,0,1,1,1]),2));g.setIndex(index);
    this.capsAt={value:new T.Vector2()};this.seenFrom={value:new T.Vector2()};this.seen=null;
    const mesh=new T.Mesh(g,new T.ShaderMaterial({uniforms:{...this.scene.waterUniforms,width:shared.width,from:shared.from,capsAt:this.capsAt,seenFrom:this.seenFrom},depthTest:false,depthWrite:false,side:T.DoubleSide,
      blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.MaxEquation,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,
      vertexShader:`uniform float time,sea,windSpeed,windDirection,gustStrength,width;uniform vec2 from,capsAt,seenFrom;attribute vec2 cell;
        varying vec2 at,tilt,within;varying vec3 crest;
        ${root.SailingWind.shader}
        ${this.scene.waveShader}
        void main(){
          vec2 low=mix(from,vec2(width),cell),high=mix(vec2(width),from+width,cell),q=mix(low,high,position.xy);
          at=q+capsAt;float d=seaDepth(at);
          vec4 w=waveAtDepth(at,vec2(1.,0.),vec2(width/${n}.*.6),waveShelterEnabled>.5?d:40.);
          tilt=w.yz;crest=vec3(w.w,w.x,localWind(at).z);within=q-seenFrom;
          gl_Position=vec4((q/width-cell)*2.-1.,0.,1.);
        }`,
      fragmentShader:`uniform float time;varying vec2 at,tilt,within;varying vec3 crest;${root.TackShortSea.shader}uniform sampler2D rippleNormals,foamTile;uniform vec2 detailAxis,foamDrift;uniform float width,foamRows;uniform vec4 windChopDrift;uniform vec4 whitecap;
        ${caps}
        ${rows}
        void main(){
          float share=capShare(crest.z);if(share<.0001)discard;
          vec2 carried=at-.55*tilt;
          float fallen=smoothstep(.32,1.05,capBreaking(at,share,crest.x,crest.y,vec2(shortWaves0(carried,-.5).w,shortWaves1(carried,-.7).w),0.));
          fallen*=${CAPS.left};
          // Water that has just come into the picture has been broken over before.
          if(min(within.x,within.y)<0.||max(within.x,within.y)>width)fallen=max(fallen,foamSettled(at-foamDrift,share));
          if(fallen<.005)discard;
          gl_FragColor=vec4(0.,fallen,0.,0.);
        }`}));
    mesh.frustumCulled=false;mesh.renderOrder=2;return mesh;
  }

  release(){this.target?.dispose();this.spare?.dispose();this.target=this.spare=null;this.uniforms.foamFrame.value.w=0;}
  dispose(){this.release();this.race?.dispose();this.uniforms.foamTile.value?.dispose();if(this.stage)for(const mesh of this.stage.children){mesh.geometry.dispose();mesh.material.dispose();}}

  // ---- Drawing ------------------------------------------------------------
  corner(x,z,amount,u,v,torn){
    const n=this.corners++;
    this.position[n*2]=x-this.base.x;this.position[n*2+1]=z-this.base.z;
    this.amount.set(amount,n*4);this.across[n*3]=u;this.across[n*3+1]=v;this.across[n*3+2]=torn;
    return n;
  }
  // The picture meets itself at its edges, so what lies outside it must be left
  // out, or it turns up on the water at the opposite side.
  inside(x,z,room=.3){const u=x-this.min.x,v=z-this.min.z;return Math.min(u,v)>room&&Math.max(u,v)<this.width-room;}
  // A band through pairs of points. `inner` is how far in from its first edge
  // the band is already at full strength, so foam can lie hard against a hull.
  band(rows,torn=1,inner=-1){
    if(this.corners+rows.length*2>MAX_CORNERS)return;
    let last=null;
    for(const {a,b,amount} of rows){
      if(!this.inside(a.x,a.z)||!this.inside(b.x,b.z)){last=null;continue;}
      const i=this.corner(a.x,a.z,amount,inner,0,torn),j=this.corner(b.x,b.z,amount,1,0,torn);
      if(last!=null){this.index.set([last,last+1,i,last+1,j,i],this.indices);this.indices+=6;}
      last=i;
    }
  }
  disc(x,z,size,amount,turn=0,torn=1){
    if(this.corners+4>MAX_CORNERS||!this.inside(x,z,size*1.5))return;
    const c=Math.cos(turn)*size,s=Math.sin(turn)*size,n=this.corners;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])this.corner(x+c*u-s*v,z+s*u+c*v,amount,u,v,torn);
    this.index.set([n,n+1,n+2,n,n+2,n+3],this.indices);this.indices+=6;
  }

  update(s,boats,env){
    if(this.on)this.weave();
    const caps=this.on&&this.capsBreak(s,env);
    if(!this.on||!boats.length&&!caps){this.uniforms.raceFrame.value.w=0;this.uniforms.foamFrame.value.w=0;this.min=null;this.time=null;this.scene.chooseSea?.(false);return;}
    this.build();
    const gap=this.time==null?Infinity:s.time-this.time,dt=limit(gap,0,.1),fresh=!(gap>=0&&gap<1.5);this.time=s.time;
    if(gap===0&&this.min)return;
    if(fresh){this.min=null;this.trail.clear();this.drift={x:0,z:0};}
    this.drift.x+=(s.waterX||0)*dt;this.drift.z-=(s.waterY||0)*dt;
    // Most of the picture lies astern, where the foam is.
    const W=this.width,vx=s.vx-(s.waterX||0),vz=-(s.vy-(s.waterY||0)),v=Math.hypot(vx,vz),lead=.30*W*smooth(.5,3,v)/Math.max(.01,v);
    const aim={x:s.x-this.drift.x-vx*lead,z:-s.y-this.drift.z-vz*lead};
    if(!this.centre||fresh||Math.hypot(aim.x-this.centre.x,aim.z-this.centre.z)>W*.75)this.centre=aim;
    else{const k=1-Math.exp(-dt/1.2);this.centre.x+=(aim.x-this.centre.x)*k+vx*dt*(1-k);this.centre.z+=(aim.z-this.centre.z)*k+vz*dt*(1-k);}
    const step=W/this.size,min={x:Math.round((this.centre.x-W/2)/step)*step,z:Math.round((this.centre.z-W/2)/step)*step};
    const before=this.min||{x:1e9,z:1e9};this.min=min;
    // Whole pictures from the origin, so numbers stay small far out at sea.
    this.base={x:Math.floor(min.x/W)*W,z:Math.floor(min.z/W)*W};
    this.corners=this.indices=0;
    if(dt>0)for(const {actor,s:state,fx} of boats){this.draw(actor,state,fx,dt);if(actor.race?.live)this.stream(actor.race);}
    // The water of a race moves little from one frame to the next, so the lighter
    // settings move it every other time, twice as far.
    this.owed=(this.owed||0)+dt;const rest=this.race.on&&LIGHT.has(this.scene.graphicsProfile.id)&&!fresh&&(this.rested=!this.rested);
    const racing=!rest&&this.race.draw(boats.map(b=>b.actor.race).filter(q=>q?.live),s),owed=Math.min(.12,this.owed);if(!rest)this.owed=0;this.scene.chooseSea?.(this.race.on);

    const u=this.shared,own=boats.find(b=>b.fx.local)||boats[0];
    u.width.value=W;u.from.value.set(min.x-this.base.x,min.z-this.base.z);u.before.value.set(before.x-this.base.x,before.z-this.base.z);
    this.uniforms.foamRows.value=rowsAt(env?.speed??0)*(this.scene.waterUniforms.detailShare?.value??1);
    u.whole.value.set(this.base.x,this.base.z);u.base.value.set(this.base.x%4096,this.base.z%4096);u.fade.value.set(...FADE.map(t=>Math.exp(-dt/t)));
    // A hull in the air wipes nothing off the water below it.
    u.hullSize.value.set(0,0);
    if(own&&!own.actor.isFoiler&&!own.s.airborne){
      const a=this.scene.P.axes(own.s.theta),q=own.actor.model.hullSections,x0=q[0][0],x1=q.at(-1)[0];
      u.hullAt.value.set(own.s.x-this.drift.x-this.base.x,-own.s.y-this.drift.z-this.base.z,a.fx,-a.fy);u.hullSize.value.set(x0,x1);
      for(let i=0;i<STATIONS;i++){const x=mix(x0,x1,i/(STATIONS-1));u.hull.value[i].set(x,own.actor.halfBeamAt(x));}
    }
    if(this.caps){this.turn=((this.turn||0)+1)%CAPS.every;this.caps.visible=caps&&(!this.turn||fresh);this.capsAt.value.set(this.base.x+this.drift.x,this.base.z+this.drift.z);
      if(this.caps.visible){const seen=!fresh&&this.seen||{x:1e9,z:1e9};this.seenFrom.value.set(seen.x-this.base.x,seen.z-this.base.z);this.seen={...min};}}
    for(const attribute of this.attributes){attribute.clearUpdateRanges?.();attribute.addUpdateRange?.(0,this.corners*attribute.itemSize);attribute.needsUpdate=true;}
    const geometry=this.lay.geometry;geometry.index.clearUpdateRanges?.();geometry.index.addUpdateRange?.(0,this.indices);geometry.index.needsUpdate=true;geometry.setDrawRange(0,this.indices);
    this.lay.visible=this.indices>0;

    this.wipe.visible=!racing;this.carry.visible=racing;for(const mesh of this.rims)mesh.visible=racing&&this.race.m>0;
    if(racing){
      const on=this.target;this.target=this.spare||this.sheet();this.spare=on;
      const w=this.runs;w.before_.value=on.texture;w.toRace.value.set(this.base.x+this.drift.x,this.base.z+this.drift.z);w.dt.value=owed;w.cells.value=this.size;
      this.raceBase.value.copy(w.toRace.value);this.uniforms.foamMap.value=this.target.texture;
    }
    const r=this.scene.renderer,was=r.getRenderTarget(),clear=r.autoClear;
    r.autoClear=false;r.setRenderTarget(this.target);r.render(this.stage,this.eye);r.setRenderTarget(was);r.autoClear=clear;
    this.uniforms.foamDrift.value.set(this.drift.x,this.drift.z);
    this.uniforms.foamFrame.value.set(min.x+this.drift.x,min.z+this.drift.z,1/W,1);
  }

  // ---- What a boat does to the water --------------------------------------
  // Where the arm of a foil cuts the surface it drags air down with it. The air
  // rises again for some seconds, so a thin white line lies on the water for
  // several lengths behind the boat, and tears into threads further back.
  foilTrails(s,fx){
    const D=this.drift;
    for(const [key,track] of Object.entries(fx.tracks)){
      if(key[0]!=='f'||track.length<2)continue;
      let rows=[],segment=track[0].segment,far=0;
      const lay=()=>{if(rows.length>1)this.band(rows,.8);rows=[];};
      for(let i=0;i<track.length;i++){
        const p=track[i],age=s.time-p.t;
        if(age>AIR_RISES*1.6||far>this.width)break;
        if(p.segment!==segment){lay();segment=p.segment;}
        if(i)far+=Math.hypot(p.x-track[i-1].x,p.y-track[i-1].y);
        // Well astern every third sample carries the same curve.
        if(i>12&&i%3&&track[i+1]?.segment===p.segment)continue;
        const half=p.width*(.34+.30*-Math.expm1(-age*.9)),x=p.x+(p.driftX||0)*age-D.x,z=-(p.y+(p.driftY||0)*age)-D.z,sin=p.dirY??0,cos=p.dirX??1;
        const air=limit(p.strength*1.6)*Math.exp(-((age/AIR_RISES)**2))*(.82+.18*Math.sin(p.t*7.3)*Math.sin(p.t*2.9));
        // It wells up as a low ridge and settles: the fourth channel holds it flat.
        rows.push({a:{x:x+sin*half,z:z+cos*half},b:{x:x-sin*half,z:z-cos*half},amount:[air,limit(p.strength*1.1),.10*air,mix(.13,.45,smooth(.8,4,age))*limit(p.strength*1.3)]});
      }
      lay();
    }
  }
  // Where a blade has gone in or come out: a round slick of smoothed water with a
  // broken rim, and two small eddies that the edges of the blade spin off. Each is
  // drawn once; the picture then holds it where it is while she draws away.
  puddles(L){
    const D=this.drift,q=L.puddles;
    for(let i=0;i<L.puddleCount;i++){
      const x=q[i*3]-D.x,z=q[i*3+1]-D.z,catching=q[i*3+2],turn=(q[i*3]*12.9898+q[i*3+1]*78.233)%6.283;
      if(catching){this.disc(x,z,.42,this.eddy(.34,.10,.40,.65),turn,1.8);continue;}
      this.disc(x,z,.75,this.eddy(.04,.10,.42,1),turn,1.4);
      const dx=Math.cos(turn)*.36,dz=Math.sin(turn)*.36;
      this.disc(x+dx,z+dz,.27,this.eddy(.22,.30,.75,0),turn+1,2.2);
      this.disc(x-dx,z-dz,.23,this.eddy(.16,.26,.70,0),turn+3,2.2);
    }
  }
  eddy(white,old,churn,smoothed){const a=this.laid||=[0,0,0,0];a[0]=white;a[1]=old;a[2]=churn;a[3]=smoothed;return a;}
  // What a hard driven bow has thrown aside comes down beside her as drops. Each
  // of them beats a little air into the sea: a broken white rim where most of them
  // land, and specks between it and her side. A small boat throws a thin sheet, so
  // there is more water than foam in her rim. She runs on and leaves two torn lines.
  bowArms(actor,s){
    const D=this.drift,t=s.time,thick=smooth(.8,4,actor.model.beam),rim=mix(.30,.85,thick),specks=mix(.10,.30,thick);
    for(const rows of actor.bowRoller.fallen||[])if(rows.length>1){
      const lay=(from,to,share,torn)=>this.band(rows.map(q=>{
        const beat=.72+.28*Math.sin(t*6.7+q.x*1.3+q.z),on=o=>({x:q.x+q.ox*o-D.x,z:q.z+q.oz*o-D.z});
        return {a:on(from(q)),b:on(to(q,beat)),amount:[share*q.white*beat,.62*share*q.white*beat,.7*share*q.white,0]};
      }),torn);
      lay(q=>.72*q.reach-.10,(q,beat)=>q.reach*(.95+.12*beat)+.16,rim,2.2);
      lay(()=>.05,q=>.85*q.reach,specks,2.6);
    }
  }
  // What a sailing hull lets go at her transom and along her sides. A light touch
  // leaves the water smooth and nothing white. A cruiser at hull speed leaves a thin
  // line, as films of a HR 34 and an Oceanis 45 show, and only a hull that begins to
  // climb over her bow wave whips the water up from side to side. Only the
  // newest seconds are laid: from then on the picture remembers and fades it.
  hullTrail(actor,s){
    const g=actor.wakeGeometry,{capacity:n,rails,ages,counts}=g.userData,D=this.drift;if(!counts)return;
    const froude=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0))/Math.sqrt(G*(actor.model.referenceWaterline??actor.model.length*.91)),whipped=mix(.30,1,smooth(.36,.60,froude)),planes=actor.model.flatRun?0:smooth(.52,.74,froude);
    // A small light hull stirs only the top hand's breadth of the sea. Her bubbles are
    // up and gone in a few seconds, and what is left is a thin net.
    const lasts=mix(.34,.54,smooth(1.5,3,actor.model.beam));
    const at=g.attributes.position.array,alpha=g.attributes.alpha.array,churn=g.attributes.fresh.array,last=rails-1,mid=rails>>1;
    counts.forEach((count,side)=>{
      const rows=[];
      for(let i=0;i<count;i++){
        const age=ages[side*n+i];if(age>TRAIL_LAID)break;
        const k=(side*n+i)*rails,a=k*3,b=(k+last)*3,full=alpha[k+mid],white=whipped*smooth(.10,.80,full),wild=churn[k+mid];
        // On the plane the water leaves her flat run smooth and dark. All that is
        // white there is a narrow streak from each quarter, as behind a J/99.
        const from=.5-.5*mix(1,.30,planes),A=mix(at[a],at[b],from)-D.x,B=mix(at[a+2],at[b+2],from)-D.z,C=mix(at[b],at[a],from)-D.x,E=mix(at[b+2],at[a+2],from)-D.z;
        rows.push({a:{x:A,z:B},b:{x:C,z:E},
          amount:[white*(.26+.55*limit(wild-.7)*(1-.6*planes))*Math.exp(-age*.5),lasts*white*(1-.25*planes),.9*limit(wild)*Math.min(1,full*1.8),.2*Math.min(1,full*3)]});
      }
      if(rows.length>1)this.band(rows,1);
    });
  }
  // Even a hull that only ghosts along leaves the water smooth astern: a stripe
  // about as wide as she is, that the picture holds for long. Only the newest
  // stretch is laid.
  slickAstern(actor,s){
    const m=actor.model,a=this.scene.P.axes(s.theta),D=this.drift,trail=this.trail.get(actor)||{};this.trail.set(actor,trail);
    const V=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,power=smooth(.25,1,V)*smooth(.9,.4,Math.abs(s.heel||0));
    const x=m.hullSections[0][0]+.2,now={x:s.x+x*a.fx-D.x,z:-(s.y+x*a.fy)-D.z,rx:a.rx,rz:-a.ry},from=trail.slick;
    trail.slick=power>.02?now:null;
    if(!from||!trail.slick||Math.hypot(now.x-from.x,now.z-from.z)>3)return;
    const half=.55*(m.hullBeam??m.beam)+.35,offsets=actor.isCat?m.hullOffsets:[0];
    for(const o of offsets)this.band([from,now].map(c=>({a:{x:c.x+c.rx*(o-half),z:c.z+c.rz*(o-half)},b:{x:c.x+c.rx*(o+half),z:c.z+c.rz*(o+half)},amount:[0,0,0,.92*power]})),.9,0);
  }
  // A sailing hull that goes fast shows it: white water rolls from her stem out
  // along both sides, and a broad trail of foam lies behind her transom. Only
  // her speed and her hull's own measures decide how much.
  rush(actor,s){
    const R=root.SailingBowRoller,m=actor.model;if(!R?.drive)return;
    const P=this.scene.P,a=P.axes(s.theta),D=this.drift,t=s.time;
    const V=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,upright=smooth(1.1,.6,Math.abs(s.heel||0));
    const fast=R.drive(V,m)*upright;if(fast<.02||s.airborne||s.capsized||s.recovering)return;
    const at=(x,z)=>({x:s.x+x*a.fx+z*a.rx-D.x,z:-(s.y+x*a.fy+z*a.ry)-D.z});
    const q=m.hullSections,bow=q.at(-1)[0],stern=q[0][0],w=x=>actor.halfBeamAt(limit(x,stern,bow));
    const offsets=actor.isCat?m.hullOffsets:[0],beam=m.hullBeam??m.beam,line=m.referenceWaterline??m.length*.91;
    const entry=limit(actor.bowRoller?.entry??stern+line,stern+.6*line,bow);
    const run=.6*line;
    for(const offset of offsets){
      for(const side of [-1,1]){
        const rows=[];
        for(let i=0;i<=10;i++){
          const u=i/10,back=u*run,x=entry+.15-back,beat=.8+.2*Math.sin(t*6.3+side*1.7+9*u)+.12*Math.sin(t*11.7+17*u);
          const wave=R.stemWave(back,fast,m),from=Math.max(0,w(x)-.12),to=w(x)+.10+(wave.out+.22)*beat;
          const power=Math.min(1,wave.white*beat);
          rows.push({a:at(x,offset+side*from),b:at(x,offset+side*to),amount:[power,.45*power,.7*power,0]});
        }
        this.band(rows,1,-.35);
      }
      // Astern the water from both sides meets and boils, and spreads as it is
      // left behind. Only the newest length is drawn: the picture keeps it.
      const rows=[],half=Math.max(w(stern+.2),.22*beam),length=Math.max(1.2,V*.35);
      for(let i=0;i<=6;i++){
        const u=i/6,back=u*length,then=t-back/Math.max(1,V),lump=.5+.25*(Math.sin(5.3*then)+Math.sin(9.1*then+1.9));
        const wide=half*(.75+.55*u)*(.85+.3*lump),sway=.15*half*Math.sin(3.1*then),power=fast*(.55+.45*lump)*(1-.35*u);
        rows.push({a:at(stern+.15-back,offset+sway-wide),b:at(stern+.15-back,offset+sway+wide),amount:[.85*power,.6*power,.8*fast,.5*fast]});
      }
      this.band(rows,1.5);
    }
  }
  draw(actor,s,fx,dt){
    if(actor.isFoiler)return;
    // A craft that planes lays its own track.
    if(actor.craft?.effects?.lay){const laid=actor.craft.effects.lay(this,actor,s,fx,dt);this.turnWater(actor,s,fx);return laid;}
    if(actor.model.oars&&actor.longship)this.puddles(actor.longship);
    if(!actor.isMotor){if(this.trails(actor)){this.hullTrail(actor,s);this.rush(actor,s);this.slickAstern(actor,s);}if(actor.bowRoller)this.bowArms(actor,s);return;}
    const m=actor.model,P=this.scene.P,a=P.axes(s.theta),D=this.drift;
    const at=(x,z)=>({x:s.x+x*a.fx+z*a.rx-D.x,z:-(s.y+x*a.fy+z*a.ry)-D.z});
    const ahead=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,V=Math.max(0,ahead);
    const q=m.hullSections,stem=q.at(-1)[0],stern=q[0][0],w=x=>actor.halfBeamAt(limit(x,stern,stem));
    const upright=smooth(.9,.4,Math.abs(s.heel||0)),t=s.time;
    const trail=this.trail.get(actor)||{};this.trail.set(actor,trail);
    if(V>.25&&upright>0){
      // The bow parts the water and stops it against the side. It rises by the
      // speed head of the part that meets the side square on, and a wave that
      // stands higher than a hand's breadth falls over and turns white.
      const rise=x=>{const slope=(w(x-.35)-w(x+.05))/.40;return V*V/(2*G)*slope*slope/(1+slope*slope);};
      const wave=2*Math.PI*V*V/G,run=limit(.24*wave,m.length*.05,m.length*.27),plunge=limit((fx.contacts.find(c=>c.kind==='bow')?.impact)||0);
      const crest=Math.max(...[.15,.5,.9].map(d=>rise(stem-d))),white=limit(smooth(.05,.34,crest)+.6*plunge)*upright;
      if(white>.02)for(const side of [-1,1]){
        const rows=[];let out=0;
        for(let i=0;i<=9;i++){
          const u=i/9,d=u*(run+.75),x=stem+.75-d,beat=1+.16*Math.sin(t*5.3+side+7*u)+.10*Math.sin(t*9.7+4*u);
          // The crest leaves the side at a slant and is left behind.
          out=Math.max(out,(x<stem?w(x):0)+(.50+.95*Math.pow(u,.8))*(.45+.55*white)*Math.min(1,m.beam/4)*beat);
          const power=white*(1-u*u*u)*(.75+.25*beat);
          rows.push({a:at(x,side*(x<stem?Math.max(0,w(x)-.12):-.05)),b:at(x-.10*d,side*out),amount:[power,.42*power,.85*power,0]});
        }
        this.band(rows,.9,-.35);
      }
      // A heavy hull driven near her hull speed throws her bow wave over in a
      // broad band, which follows the crest aslant out from her side.
      const near=smooth(.32,.42,V/Math.sqrt(G*(m.referenceWaterline??m.length*.91)))*smooth(7,11,m.length)*upright;
      if(near>.02)for(const side of [-1,1]){
        const rows=[],outer=[];
        for(let i=0;i<=12;i++){
          const u=i/12,d=1+u*m.length,x=stem-d,clear=w(Math.max(stern,stem-.3*m.length));
          const tumble=1+.22*Math.sin(t*4.1+side*2+11*u)+.14*Math.sin(t*7.9+23*u);
          const middle=Math.min(x>stern?w(x):clear,clear*u*4)+.22*d,half=(.25+1.1*Math.sin(Math.PI*Math.min(1,.12+u)))*tumble,power=near*(1-u*u)*(.5+.2*tumble);
          // Its outer rim is ragged where it lies on the water, and thins out
          // into open sea: no ruled line along the wake.
          const spot=at(x,side*middle),along=spot.x*a.fx-spot.z*a.fy;
          const ragged=Math.max(.35,1+.35*Math.sin(.8*along+side)+.3*Math.sin(2.3*along+1.7*side));
          const inner=Math.max(x>stern?w(x)-.12:0,middle-half*.8);
          rows.push({a:at(x,side*inner),b:at(x-.6,side*(middle+half*.6*ragged)),amount:[power,.35*power,.6*power,0]});
          outer.push({a:at(x,side*inner),b:at(x-.6,side*(middle+half*Math.min(1,.3+.5*ragged))),amount:[.32*power,.12*power,.25*power,0]});
        }
        this.band(rows,2.2);this.band(outer,3);
      }
      // Along the side runs a thin broken line of foam.
      const rub=smooth(1.4,4.4,V)*upright;
      if(rub>.03)for(const side of [-1,1]){
        const rows=[];
        for(let i=0;i<=8;i++){const x=mix(stem-run*.8,stern,i/8);rows.push({a:at(x,side*(w(x)-.12)),b:at(x,side*(w(x)+.30+.10*Math.sin(t*3+i*1.7))),amount:[.40*rub,.30*rub,.55*rub,.4*rub]});}
        this.band(rows,1.3,-.35);
      }
      // The water from both sides lets go at the corners of the stern and
      // tumbles into the dead water behind it, and the whole breadth churns on.
      // At a walking pace slow eddies and a smooth streak are all she leaves.
      const half=w(stern+.2),tear=smooth(2.0,4.6,V)*upright,now=at(stern,0),churn=Math.max(smooth(.5,3.6,V),.24*smooth(.3,.9,V))*upright,dead=Math.max(churn,.8*smooth(.25,1.1,V)*upright);
      const from=trail.stern&&Math.hypot(now.x-trail.stern.x,now.z-trail.stern.z)<3?trail.stern:now,turn={x:a.rx,z:-a.ry},dir=trail.dir||turn;
      this.band([[from,dir],[now,turn],[at(stern+.4,0),turn]].map(([c,d])=>({a:{x:c.x-d.x*(half+.35),z:c.z-d.z*(half+.35)},b:{x:c.x+d.x*(half+.35),z:c.z+d.z*(half+.35)},amount:[0,0,.75*churn,dead]})),0);
      // The white water goes on being made for a second behind her. It lets go in
      // rollers, now from one side and now from the other, at the beat of the wake
      // behind any blunt body: a fifth of the speed over the breadth. Between two
      // rollers there is little but open water and thin threads.
      const beat=2*Math.PI*.2*V/(2*half);
      if(tear>.02)for(const side of [-1,1]){
        const rows=[];
        for(let i=0;i<=7;i++){
          const back=i*V*.17,then=t-back/V,turned=beat*then+(side>0?Math.PI:0)+.8*Math.sin(.41*beat*then),roll=.5+.5*Math.sin(turned),lump=.5+.25*(Math.sin(4.7*beat*then+side*1.9)+Math.sin(7.9*beat*then-side*2.3+1.4*roll));
          const gust=.14+.78*smooth(.25,.88,.42*roll+.58*lump),power=tear*gust*(1-(i/7)**2),z=half-.45*Math.min(1,back/2)+.13*half*Math.cos(turned)+.12*Math.sin(then*4.3+side);
          rows.push({a:at(stern+.2-back,side*(z-.30-.55*gust)),b:at(stern+.2-back,side*(z+.16+.46*gust)),amount:[power,power*(.25+.55*gust),tear*(1-i/9)*(.55+.45*gust),0]});
        }
        this.band(rows,1);
      }
      // Nearest the stern the water boils white over her whole breadth. It opens
      // into a net within a few seconds and thins out. The harder a hull is
      // driven and the heavier she is, the thicker it lies.
      const boil=smooth(2.5,7,V)*upright*(.7+.3*smooth(.4,3,m.length/4));
      if(boil>.02)for(const [from_,to,white,lace,torn] of [[0,.9,1,.6,.8],[.7,3,.45,1,2.4]]){
        const rows=[];
        for(let i=0;i<=8;i++){
          const u=i/8,age=mix(from_,to,u),then=t-age,back=age*V,lump=.5+.25*(Math.sin(6.1*then)+Math.sin(10.7*then+2.1));
          const power=boil*(1-.75*(age/to)**2)*(.7+.45*lump),wide=half*(1.05+.35*age)*(.85+.3*lump),sway=.18*half*Math.sin(3.3*then);
          rows.push({a:at(stern-.1-back,sway-wide),b:at(stern-.1-back,sway+wide),amount:[Math.min(1,white*power),Math.min(1,lace*power),boil,0]});
        }
        this.band(rows,torn);
      }
      trail.stern=now;trail.dir=turn;
    }else trail.stern=null;
    this.turnWater(actor,s,fx);
  }
  // In a hard turn the side that slides toward the water shoves it up and tears
  // it white, the stern most, for it swings out fastest. Only the part of the
  // side that is shoved hard enough to heap the water up breaks it. Behind a
  // heavy stern the water closing in can stand so steep that its crest tumbles.
  turnWater(actor,s,fx){
    const m=actor.model,a=this.scene.P.axes(s.theta),D=this.drift,t=s.time;
    const at=(x,z)=>({x:s.x+x*a.fx+z*a.rx-D.x,z:-(s.y+x*a.fy+z*a.ry)-D.z});
    const q=m.hullSections,stem=q.at(-1)[0],stern=q[0][0],w=x=>actor.halfBeamAt(limit(x,stern,stem));
    const upright=smooth(.9,.4,Math.abs(s.heel||0));
    for(const side of [-1,1]){
      const shove=(fx.strengths?.['shove0'+side]||0)*upright;if(shove<.04)continue;
      const rows=[],out=Math.min(m.beam*.9,.6+.45*m.beam*shove);
      for(let i=0;i<=8;i++){
        const u=i/8,x=mix(stern,stern+.6*(stem-stern),u),fade=(1-u)**1.4,beat=.78+.22*Math.sin(t*4.1+i*1.9+side*2.3);
        rows.push({a:at(x,side*(w(x)-.10)),b:at(x,side*(w(x)+.15+out*fade*beat)),amount:[.85*shove*fade*beat,.55*shove*fade,.75*shove*fade,.25*shove*fade]});
      }
      this.band(rows,1.1,-.35);
    }
    const heap=fx.sternHeap,white=(heap?.white||0)*upright;
    if(white>.03){
      // The crest lies across her track; it breaks hardest on the centreline.
      const half=heap.width*.5,depth=heap.long*.14,cx=heap.x-D.x,cz=-heap.y-D.z,fx_=heap.dirX,fz=-heap.dirY,sx=-fz,sz=fx_,rows=[];
      for(let i=0;i<=6;i++){
        const u=i/6-.5,beat=.75+.25*Math.sin(t*6.1+i*2.2),power=.6*white*(1-4*u*u*.8)*beat,o=u*2*half;
        rows.push({a:{x:cx+sx*o+fx_*depth,z:cz+sz*o+fz*depth},b:{x:cx+sx*o-fx_*depth*(.6+.5*beat),z:cz+sz*o-fz*depth*(.6+.5*beat)},amount:[power,.6*power,.8*power,0]});
      }
      this.band(rows,1.2);
    }
  }
  // Where a race runs along the surface it lies smooth and churned, and the air
  // that comes up with it turns white where it runs hard.
  stream(race){
    const D=this.drift;
    for(const q of race.lengths.items){
      if(!(q.life>0)||q.up<.08||q.v<.12)continue;
      const wild=q.up*smooth(.25,2.2,q.v),air=limit(q.air/(q.b*(q.v+q.V))/.20),white=q.up*smooth(.35,2.6,q.v)*air;
      const k=race.boil;this.disc(q.x-D.x,-q.y-D.z,.80*q.b*k.wide,[Math.min(1,.10*white*k.air),Math.min(1,.20*white*k.air),.75*wild,.8*q.up*smooth(.12,.8,q.v)],q.seed*6.283,1.5);
    }
  }
}

// Which crests break. Both the sea and the picture of its foam ask here.
// Whitecaps cover the share of the sea that the local wind gives: up to 10 m/s
// 3.18e-5 (U10-3.70)^3, and from 10 m/s 4.82e-6 (U10+1.98)^3 (Callaghan et al.
// 2008, doi 10.1029/2008GL036165). None at all below 3.7 m/s, one part in seven
// hundred in 12 knots and one in seventy-five in 20.
// How a whitecap lives: one cycle of `cycle` seconds per patch, patches of
// about `across` by `along` metres, and how far a live one lifts its crest
// over the level where it breaks, in standard deviations (estimates, after
// filmed whitecaps that break for 0.5-1.5 s).
const BREAK={cycle:'2.6',across:'7.',along:'11.',spread:'2.5',lift:'1.1',mean:'.72'};
const capShare=speed=>Math.min(3.18e-5*Math.max(0,1.17*speed-3.70)**3,4.82e-6*(1.17*speed+1.98)**3);
const caps=`
  float capShare(float speed){return whitecap.y*min(3.18e-5*pow(max(0.,1.17*speed-3.70),3.),4.82e-6*pow(1.17*speed+1.98,3.));}
  // How many standard deviations a place is above the level where it breaks.
  float capBreaking(vec2 p,float share,float curvature,float height,vec2 shortLift,float lost){
    vec2 onWind=vec2(dot(p,detailAxis),dot(p,vec2(-detailAxis.y,detailAxis.x)));
    // The highest crests are the ones that break. Beyond the fine part of the
    // grid the short waves are missing, so a drawn sea of the same length and
    // speed stands in for them.
    vec4 drawn=texture2D(rippleNormals,onWind/vec2(26.,37.)-vec2(windChopDrift.y,0.),-1.6)*2.-1.;
    vec4 group=texture2D(rippleNormals,onWind.yx/vec2(173.,131.)-vec2(0.,windChopDrift.w),-1.)*2.-1.;
    // What breaks is a short crest that rides on top of a long one, so a
    // whitecap is as narrow as the short sea and never a white hilltop.
    float crestOf=.42*curvature*whitecap.x+.42*height*whitecap.z+.62*shortLift.x+.30*shortLift.y+(.2+2.4*lost)*drawn.w+.5*group.w;
    float t=sqrt(-2.*log(share)),level=t-(2.30753+.27061*t)/(1.+.99229*t+.04481*t*t);
    // A crest does not stay broken. It starts at once, tumbles for about a second
    // and is spent. Each patch of sea has its own moment in a cycle of BREAK
    // seconds, and the moments ride along with the short sea that breaks.
    vec2 carried=onWind-vec2(26.*windChopDrift.y,0.);
    float moment=(texture2D(rippleNormals,carried/vec2(${BREAK.across},${BREAK.along})+.31,-1.).x*2.-1.)*${BREAK.spread};
    float age=fract(time/${BREAK.cycle}+moment),life=smoothstep(0.,.10,age)*(1.-smoothstep(.28,.80,age));
    return crestOf-(level*.75-.34-.06*lost)+${BREAK.lift}*(life-${BREAK.mean});
  }
`;
// Where the foam gathers in a strong wind, and what lies on water that has been
// broken over for a long time. The place is counted with the drifting water.
const rows=`
  // How many times longer foam lives here than on an even sea: in the streaks
  // it is held together, and between them it is swept away.
  float foamHeld(vec2 p){
    // Each repeat across the wind lies further along it, so none looks like the last.
    vec2 q=vec2(dot(p,vec2(-detailAxis.y,detailAxis.x)),dot(p,detailAxis));
    float row=(texture2D(foamTile,vec2(q.x/19.,(q.y+4.63*q.x)/230.)).x*2.-1.)*3.2;
    return clamp(exp(foamRows*(2.3*row-1.2)),.08,5.);
  }
  // A crest breaks over any one place at random, about once in 2/share
  // seconds, so the time since the last one follows an exponential law.
  float foamSettled(vec2 p,float share){
    float chance=(texture2D(foamTile,p/27.+.37).x*2.-1.)*3.2,u=1./(1.+exp(-1.7*chance));
    return ${CAPS.left}*pow(max(u,.0001),2./(max(share,.0001)*${FADE[1]}.*foamHeld(p)));
  }
`;
// Read by the sea. `laid` is what the picture holds at this point.
const shader=`
  uniform sampler2D foamMap,foamTile;uniform vec4 foamFrame;uniform vec2 foamDrift;uniform float foamReady;
  vec4 foamLaid(vec2 p,float distanceToEye){
    if(foamFrame.w<.5||distanceToEye>190.)return vec4(0.);
    vec2 at=(p-foamFrame.xy)*foamFrame.z;float inside=min(min(at.x,at.y),1.-max(at.x,at.y));
    if(inside<=0.)return vec4(0.);
    return texture2D(foamMap,(p-foamDrift)*foamFrame.z)*smoothstep(0.,.07,inside)*(1.-smoothstep(130.,190.,distanceToEye));
  }
  // Whether the picture keeps the foam of this place.
  float foamKept(vec2 p){
    vec2 at=(p-foamFrame.xy)*foamFrame.z;return foamFrame.w*smoothstep(0.,.07,min(min(at.x,at.y),1.-max(at.x,at.y)));
  }
  // Clumps, threads and slope of the torn water, in standard deviations.
  vec4 tornWater(vec2 q,float size,float bias){return (texture2D(foamTile,q/size,bias)*2.-1.)*3.2;}
  // The height that a given share of a normally distributed surface exceeds.
  float foamLevel(float share){
    float low=min(share,1.-share),t=sqrt(-2.*log(max(low,.0005))),z=t-(2.30753+.27061*t)/(1.+.99229*t+.04481*t*t);
    return share<.5?z:-z;
  }
`;
// For the vertices of the sea.
const lift=`
  uniform sampler2D foamMap,foamTile;uniform vec4 foamFrame;uniform vec2 foamDrift;
  // Foam is a layer of bubbles a few fingers thick on top of the sea. What heaves
  // the water itself is the waves of the hull and the domes of a propeller.
  float foamRise(vec2 p){
    vec4 laid=textureLod(foamMap,(p-foamDrift)*foamFrame.z,1.);
    return laid.x*mix(.045,.06,smoothstep(.04,.35,laid.w));
  }
  vec3 foamHeap(vec2 p,float away){
    if(foamFrame.w<.5||away>70.)return vec3(0.);
    vec2 at=(p-foamFrame.xy)*foamFrame.z;if(min(at.x,at.y)<.02||max(at.x,at.y)>.98)return vec3(0.);
    float h=foamRise(p),e=.22;
    return vec3(h,(foamRise(p+vec2(e,0.))-h)/e,(foamRise(p+vec2(0.,e))-h)/e)*(1.-smoothstep(45.,70.,away));
  }
`;
root.SailingFoamMap={FoamMap,shader:shader+root.TackPropRace.shader,caps,rows,lift:lift+root.TackPropRace.shader,SIZES,rowsAt};
})(globalThis);
