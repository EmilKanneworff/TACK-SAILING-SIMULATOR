/* The waves of the sea as the eye sees them, on square pieces laid edge to edge.
   Two pieces hold the trains of the physics, the very ones that lift the boats,
   so every wave shows its shape all the way out to where a pixel is wider than
   it is. The grid of the sea can only carry them near the boat.

   Two more hold the short waves of the wind sea, from two metres down to a
   hand's breadth, that lift no boat, as they really move. Every wave train runs at its own speed, so crests meet, grow
   and pass through each other, and the pattern never slides along as a sheet.

   Every piece is drawn anew for each picture. It holds whole waves only, so no
   seam shows.

   First pass: height and sideways motion, a sum of deep-water waves.
   Second pass: the water moved sideways towards the crests, which sharpens
   them and widens the troughs (Tessendorf, "Simulating Ocean Water").
   Channels out: slope east, slope south, crest folding, height. The short
   pieces have a root mean square of one, the trains of the physics are in
   metres and their folding is how far the water is squeezed together. */
(function(root){
  'use strict';
  const {SIDES}=root.SailingSea||(()=>{const scope={};require('./simulation/sea-spectrum.js')(scope);return scope.SailingSea;})();
  const G=9.81,TAU=2*Math.PI,TRAINS=56,CHOPPY=.48;
  // How far the water moves towards the crests follows from how steep the waves
  // really are, and that follows the wind. Short waves stand half as sharp again
  // as the sum of trains says. Pulled harder than that a light breeze turns into
  // cobblestones wherever the sun is mirrored.
  const SHARE=[2.3,3.4],pullFor=(piece,speed)=>Math.min(.52,1.5*.42*SHARE[piece]*Math.sqrt(.0001+.0022+.0050*Math.max(0,speed-.6)));
  // Metres along a side, and the shortest and longest waves in the piece.
  const PIECES=Object.freeze([Object.freeze({side:23.9,from:.62,to:1.9}),Object.freeze({side:8.3,from:.21,to:.66})]);
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // The same wave always has the same beat, whatever wind it was chosen for.
  const chance=(i,j,n)=>{let t=Math.imul(i*7919+j*104729+n*1299709|0,0x6D2B79F5);t=Math.imul(t^t>>>15,1|t);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};
  // The trains a wind along `bearing` raises. Equal slope for every octave, and
  // the shorter the wave the more its direction may stray from the wind. Across
  // the wind the sea slopes .7 to .9 as much, in variance, as along it: Cox and
  // Munk (1954) measured .003+.00192 U and .00316 U. Waves that all run with the
  // wind have crests like long scratches.
  function trainsFor(piece,bearing){
    const {side,from,to}=PIECES[piece],octaves=Math.log2(to/from),rings=8,lanes=TRAINS/rings,seen=new Set(),out=[];
    for(let r=0;r<rings;r++)for(let l=0;l<lanes;l++){
      const at=(r+.15+.7*chance(r,l,1+piece))/rings,length=to*Math.pow(2,-octaves*at),k=side/length;
      const wide=piece?1.18+.24*at:.88+.30*at,u=(l+.12+.76*chance(r,l,5+piece))/lanes*2-1,turn=wide*u;
      const i=Math.round(k*Math.cos(bearing+turn)),j=Math.round(k*Math.sin(bearing+turn)),key=i*4096+j;
      if(seen.has(key))continue;seen.add(key);
      const n=Math.hypot(i,j),edge=Math.min(1,.35+2.6*at)*Math.min(1,.45+2.2*(1-at));
      out.push({key,i,j,phase:TAU*chance(i,j,9+piece),number:TAU*n/side,slope:edge*(.55+.9*chance(i,j,11+piece))});
    }
    const sum=Math.sqrt(out.reduce((s,w)=>s+w.slope*w.slope/2,0));
    // Slope one in all, so amplitude is slope over wave number.
    for(const w of out)w.goal=w.slope/sum/w.number;
    return out;
  }
  class ShortSea{
    constructor(renderer,T){
      this.renderer=renderer;this.T=T;const gl=renderer;
      this.able=gl.capabilities.isWebGL2&&(gl.extensions.has('EXT_color_buffer_float')||gl.extensions.has('EXT_color_buffer_half_float'));
      this.uniforms={shortSea0:{value:null},shortSea1:{value:null},shortSeaDrawn:{value:this.able?1:0},seaReach:{value:.125},seaWaves0:{value:null},seaWaves1:{value:null},seaWavesDrawn:{value:0}};
      this.pieces=PIECES.map((p,i)=>({...p,index:i,trains:[]}));this.waves=SIDES.map((side,index)=>({side,index}));this.bearing=null;this.time=null;this.size=0;this.sharp=8;
    }
    // Two pieces of one size share a target, so both are drawn in one go.
    pair(size,mips){
      const T=this.T,t=new T.WebGLMultipleRenderTargets(size,size,2,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,generateMipmaps:mips,
        minFilter:mips?T.LinearMipmapLinearFilter:T.LinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping});
      if(mips)for(const texture of t.texture)texture.anisotropy=this.sharp;
      return t;
    }
    // `sharp` is how many times along a slanting pixel the pieces are read. Drawn by
    // a processor alone, eight of them cost a third of the whole sea.
    build(size,sharp){
      if(this.size===size&&this.sharp===sharp)return;
      const T=this.T;this.release();this.size=size;this.sharp=sharp;this.uniforms.seaReach.value=1/sharp;
      // The longest piece has to hold waves a fiftieth of its side.
      this.near={draft:this.pair(size,false),drawn:this.pair(size,true)};this.far={draft:this.pair(size*2,false),drawn:this.pair(size*2,true)};
      for(const n of [0,1]){this.uniforms['shortSea'+n].value=this.near.drawn.texture[n];this.uniforms['seaWaves'+n].value=this.far.drawn.texture[n];}
      if(!this.sum){
        const vertexShader='out vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',plain={glslVersion:T.GLSL3,depthTest:false,depthWrite:false,blending:T.NoBlending};
        const two=make=>({value:[make(),make()]}),number=()=>0,drawn='in vec2 at;layout(location=0) out highp vec4 first;layout(location=1) out highp vec4 second;';
        this.sum=new T.ShaderMaterial({...plain,uniforms:{counts:{value:[0,0]},train:{value:Array.from({length:2*TRAINS},()=>new T.Vector4())}},vertexShader,fragmentShader:`
          ${drawn}uniform int counts[2];uniform vec4 train[${2*TRAINS}];
          vec4 raised(int from,int to){
            float h=0.;vec2 d=vec2(0.);
            for(int n=from;n<to;n++){vec4 w=train[n];
              float q=6.28318530718*fract(dot(w.xy,at))+w.z;
              h+=w.w*sin(q);d+=w.w*cos(q)*w.xy/max(1.,length(w.xy));}
            // The water moves towards the crests: x = x0 + d.
            return vec4(d,h,1.);
          }
          void main(){first=raised(0,counts[0]);second=raised(${TRAINS},${TRAINS}+counts[1]);}`});
        // Side in metres, pull, lift and folds of each piece.
        this.fold=new T.ShaderMaterial({...plain,uniforms:{draft0:{value:null},draft1:{value:null},texel:{value:0},piece:two(()=>new T.Vector4())},vertexShader,fragmentShader:`
          ${drawn}uniform sampler2D draft0,draft1;uniform float texel;uniform vec4 piece[2];
          vec4 folded(sampler2D draft,float side,float pull,float lift,float folds){
            vec2 x=at;
            for(int i=0;i<4;i++)x+=.8*(at-pull*texture(draft,x).xy/side-x);
            vec3 e=texture(draft,x+vec2(texel,0.)).xyz,w=texture(draft,x-vec2(texel,0.)).xyz;
            vec3 s=texture(draft,x+vec2(0.,texel)).xyz,n=texture(draft,x-vec2(0.,texel)).xyz;
            float scale=.5/(texel*side);vec3 a=(e-w)*scale,b=(s-n)*scale;
            // How much the moved water is squeezed together here.
            float xx=1.+pull*a.x,yy=1.+pull*b.y,xy=pull*.5*(a.y+b.x),squeeze=max(.22,xx*yy-xy*xy);
            vec2 slope=vec2(yy*a.z-xy*b.z,xx*b.z-xy*a.z)/squeeze;
            return vec4(slope,(1.-xx*yy+xy*xy)*folds,texture(draft,x).z*lift);
          }
          void main(){
            first=folded(draft0,piece[0].x,piece[0].y,piece[0].z,piece[0].w);
            second=folded(draft1,piece[1].x,piece[1].y,piece[1].z,piece[1].w);
          }`});
        const cover=new T.BufferGeometry();cover.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));cover.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2));
        this.quad=new T.Mesh(cover,this.sum);this.quad.frustumCulled=false;this.camera=new T.Camera();
      }
      this.time=null;
    }
    // Both passes for two pieces, whose trains and shape stand in the uniforms.
    draw({draft,drawn}){
      const {renderer,quad,camera}=this,u=this.fold.uniforms;
      quad.material=this.sum;renderer.setRenderTarget(draft);renderer.render(quad,camera);
      u.draft0.value=draft.texture[0];u.draft1.value=draft.texture[1];u.texel.value=1/draft.width;
      quad.material=this.fold;renderer.setRenderTarget(drawn);renderer.render(quad,camera);
    }
    // New trains fade in where old ones have faded out, when the wind turns.
    choose(bearing,reset){
      if(this.bearing!=null&&!reset&&Math.abs(wrap(bearing-this.bearing))<.14)return;
      this.bearing=bearing;
      for(const p of this.pieces){
        if(reset)p.trains=[];
        const wanted=new Map(trainsFor(p.index,bearing).map(w=>[w.key,w]));
        for(const w of p.trains){const next=wanted.get(w.key);w.goal=next?next.goal:0;if(next)wanted.delete(w.key);}
        p.waiting=[...wanted.values()].map(w=>({...w,now:reset?w.goal:0}));
        if(reset){p.trains=p.waiting;p.waiting=[];}
      }
    }
    // The trains of the physics as they stand at this instant: for each piece a
    // list of whole waves east and south to a side, phase and height.
    raise(lists){
      const {counts,train}=this.sum.uniforms,any=!!(lists?.[0]?.length||lists?.[1]?.length);
      this.uniforms.seaWavesDrawn.value=lists?1:0;
      if(!any&&this.level)return;this.level=!any;
      for(const p of this.waves){
        const list=lists?.[p.index]??[],count=counts.value[p.index]=Math.min(TRAINS,list.length);
        for(let n=0;n<count;n++)train.value[p.index*TRAINS+n].set(...list[n]);
        this.fold.uniforms.piece.value[p.index].set(p.side,1,1,1);
      }
      this.draw(this.far);
    }
    // `bearing` is the way the wind blows, from east towards south, at `speed`.
    update(time,bearing,size,speed=8,sea=null,sharp=8){
      if(!this.able)return;
      this.build(size,sharp);
      const reset=this.time==null||Math.abs(time-this.time)>4;if(!reset&&time===this.time)return;
      this.choose(bearing,reset);
      const dt=reset?0:Math.max(0,time-this.time),ease=1-Math.exp(-dt/1.6);this.time=time;
      const {renderer}=this,before=renderer.getRenderTarget(),xr=renderer.xr.enabled,shadows=renderer.shadowMap.autoUpdate;
      renderer.xr.enabled=false;renderer.shadowMap.autoUpdate=false;
      this.raise(sea);
      const {counts,train}=this.sum.uniforms;
      for(const p of this.pieces){
        p.trains=p.trains.filter(w=>w.goal||w.now*w.number>.002);
        while(p.waiting.length&&p.trains.length<TRAINS)p.trains.push(p.waiting.pop());
        let height=0;const count=counts.value[p.index]=p.trains.length;
        for(let n=0;n<count;n++){
          const w=p.trains[n];
          w.now+=(w.goal-w.now)*ease;height+=w.now*w.now/2;
          train.value[p.index*TRAINS+n].set(w.i,w.j,(w.phase-Math.sqrt(G*w.number*(1+(w.number/363)**2))*time)%TAU,w.now);
        }
        const pull=pullFor(p.index,speed);
        this.fold.uniforms.piece.value[p.index].set(p.side,pull,1/Math.max(1e-4,Math.sqrt(height)),CHOPPY/pull);
      }
      this.draw(this.near);
      renderer.setRenderTarget(before);renderer.xr.enabled=xr;renderer.shadowMap.autoUpdate=shadows;
    }
    release(){for(const pieces of [this.near,this.far])if(pieces){pieces.draft.dispose();pieces.drawn.dispose();}this.near=this.far=null;this.level=false;this.size=0;}
    dispose(){this.release();this.sum?.dispose();this.fold?.dispose();this.quad?.geometry.dispose();}
  }
  const near=PIECES.map(p=>p.side.toFixed(1)),far=SIDES.map(side=>side.toFixed(1));
  const shader=`uniform sampler2D shortSea0,shortSea1,seaWaves0,seaWaves1;uniform float shortSeaDrawn,seaWavesDrawn;
    vec4 shortWaves0(vec2 p,float bias){return texture2D(shortSea0,p/${near[0]},bias);}
    vec4 shortWaves1(vec2 p,float bias){return texture2D(shortSea1,p/${near[1]},bias);}
    // The trains of the physics at a place, long and short: slope, folding, height.
    vec4 longTrains(vec2 p){return texture2D(seaWaves0,p/${far[0]});}
    vec4 shortTrains(vec2 p){return texture2D(seaWaves1,p/${far[1]});}
  `;
  const api={ShortSea,trainsFor,pullFor,PIECES,TRAINS,shader};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.TackShortSea=api;
})(globalThis);
