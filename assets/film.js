/* The last step from light to picture, used by the Ultra setting only.

   Other settings write straight to the screen, where anything brighter than
   white is cut off, so a glint of sun becomes a beige patch. Here the picture
   is first kept in real light levels. Then corners that see little sky are
   darkened, the brightest light spreads a little as it does in an eye or a
   lens, and only at last is it all brought down to what a screen can show. */
(function(g){
'use strict';
const LEVELS=5;
class SailingFilm{
  static available(renderer){
    return renderer.capabilities.isWebGL2&&!!(renderer.extensions.get('EXT_color_buffer_float')||renderer.extensions.get('EXT_color_buffer_half_float'));
  }
  constructor(T,renderer){
    this.T=T;this.renderer=renderer;this.size=new T.Vector2();
    this.stage=new T.Scene();this.eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
    const triangle=new T.BufferGeometry();
    triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    this.sheet=new T.Mesh(triangle);this.sheet.frustumCulled=false;this.stage.add(this.sheet);
    const pass=(uniforms,fragmentShader,toneMapped=false)=>new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped,
      vertexShader:'varying vec2 at;void main(){at=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 at;\n'+fragmentShader});
    const picture=()=>({value:null});
    // How much of the sky each point can see, from the depth picture alone.
    this.corners=pass({depth:picture(),unproject:{value:new T.Matrix4()},project:{value:new T.Matrix4()},pixel:{value:new T.Vector2()}},`
      uniform highp sampler2D depth;uniform mat4 unproject,project;uniform vec2 pixel;
      vec3 seen(vec2 p){vec4 v=unproject*vec4(vec3(p,textureLod(depth,p,0.).x)*2.-1.,1.);return v.xyz/v.w;}
      void main(){
        vec3 here=seen(at);float away=-here.z;
        if(away>120.){gl_FragColor=vec4(1.);return;}
        // The nearer neighbour on each side, so an edge does not bend the normal.
        vec3 l=here-seen(at-vec2(pixel.x,0.)),r=seen(at+vec2(pixel.x,0.))-here,d=here-seen(at-vec2(0.,pixel.y)),u=seen(at+vec2(0.,pixel.y))-here;
        vec3 normal=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(d.z)<abs(u.z)?d:u));
        float turn=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        // Half a metre on a dinghy's deck, and more on things further off.
        float reach=clamp(away*.045,.35,1.4),hidden=0.;
        for(int i=0;i<12;i++){
          float k=(float(i)+.5)/12.,a=float(i)*2.3999632+turn;
          vec3 ray=vec3(cos(a)*sqrt(1.-k*k),sin(a)*sqrt(1.-k*k),k),side=normalize(cross(normal,abs(normal.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
          // Every other look reaches three times as far: the shade where two boats
          // lie side by side or a jetty stands over the water, not only in a seam.
          float wide=i%2==0?reach:min(reach*3.,3.5);
          vec3 probe=here+normal*away*.0015+(side*ray.x+cross(normal,side)*ray.y+normal*ray.z)*wide*mix(.12,1.,k*k);
          vec4 q=project*vec4(probe,1.);vec2 p=q.xy/q.w*.5+.5;
          if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)continue;
          float front=seen(p).z-probe.z;
          hidden+=step(.012+away*.0008,front)*smoothstep(1.,0.,front/(wide*1.6));
        }
        // Deeper where much is hidden, and next to nothing along a bare edge.
        gl_FragColor=vec4(vec3(mix(pow(max(0.,1.-hidden/12.*1.45),2.4),1.,smoothstep(70.,120.,away))),1.);
      }`);
    this.smoothCorners=pass({source:picture(),depth:picture(),near:{value:.1},far:{value:1000},step:{value:new T.Vector2()}},`
      uniform sampler2D source;uniform highp sampler2D depth;uniform float near,far;uniform vec2 step;
      float away(vec2 p){float d=textureLod(depth,p,0.).x;return near*far/(far-d*(far-near));}
      void main(){float here=away(at),sum=0.,weight=0.;
        for(int i=-3;i<=3;i++){vec2 p=at+step*float(i);float w=exp(-float(i*i)*.16)*max(0.,1.-abs(away(p)-here)/(here*.02+.06));sum+=textureLod(source,p,0.).x*w;weight+=w;}
        gl_FragColor=vec4(vec3(weight>0.?sum/weight:1.),1.);}`);
    // Only light well above a white sail spreads. The weights hold back single
    // very bright pixels, which would otherwise flash.
    this.bright=pass({source:picture(),pixel:{value:new T.Vector2()},exposure:{value:1}},`
      uniform sampler2D source;uniform vec2 pixel;uniform float exposure;
      void main(){vec3 sum=vec3(0.);float weight=0.;
        for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);vec3 c=min(textureLod(source,at+o*pixel,0.).rgb*exposure,vec3(40.));
          float top=max(c.r,max(c.g,c.b)),w=1./(1.+top);sum+=c*smoothstep(1.7,4.5,top)*w;weight+=w;}
        gl_FragColor=vec4(sum/weight,1.);}`);
    this.shrink=pass({source:picture(),pixel:{value:new T.Vector2()}},`
      uniform sampler2D source;uniform vec2 pixel;
      void main(){vec3 c=textureLod(source,at,0.).rgb*4.;
        for(int i=0;i<4;i++)c+=textureLod(source,at+vec2(i%2==0?-1.:1.,i<2?-1.:1.)*pixel,0.).rgb;gl_FragColor=vec4(c/8.,1.);}`);
    this.widen=pass({source:picture(),finer:picture(),pixel:{value:new T.Vector2()}},`
      uniform sampler2D source,finer;uniform vec2 pixel;
      void main(){vec3 c=vec3(0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=textureLod(source,at+vec2(x,y)*pixel,0.).rgb*(x==0?2.:1.)*(y==0?2.:1.);
        gl_FragColor=vec4(textureLod(finer,at,0.).rgb+c/16.*.85,1.);}`);
    this.ahead=new T.Vector3();this.develop=pass({source:picture(),corner:picture(),glow:picture(),exposure:{value:1},cornerShare:{value:1},view:{value:0},
      depth:picture(),unproject:{value:new T.Matrix4()},project:{value:new T.Matrix4()},travel:{value:new T.Vector3()},centre:{value:new T.Vector3()},up:{value:new T.Vector3()},eyeHeight:{value:1},clearOf:{value:4}},`
      uniform sampler2D source,corner,glow;uniform float exposure,cornerShare;uniform int view;
      uniform highp sampler2D depth;uniform mat4 unproject,project;uniform vec3 travel,centre,up;uniform float eyeHeight,clearOf;
      vec3 seen(vec2 p){vec4 v=unproject*vec4(vec3(p,textureLod(depth,p,0.).x)*2.-1.,1.);return v.xyz/v.w;}
      // The near sea and what flies over it, never the boat or the far view.
      float streaks(vec3 p){return step(eyeHeight+dot(up,p),.7)*smoothstep(clearOf*.8,clearOf*1.2,length(p-centre))*(1.-smoothstep(25.,55.,-p.z));}
      // A short shutter: the sea near the eye runs past while it is open.
      vec3 exposed(){
        vec3 c=textureLod(source,at,0.).rgb;if(dot(travel,travel)==0.)return c;
        vec3 here=seen(at);float share=streaks(here);if(share<=0.)return c;
        vec4 q=project*vec4(here+travel,1.);vec2 run=(q.xy/q.w*.5+.5-at)*share;
        run*=min(1.,.011/max(length(run),1e-5));
        float weight=1.;
        for(int i=0;i<8;i++){vec2 p=at+run*((float(i)+.5)/8.-.5);float w=streaks(seen(p));c+=textureLod(source,p,0.).rgb*w;weight+=w;}
        return c/weight;
      }
      void main(){
        vec3 c=exposed();float open=mix(1.,textureLod(corner,at,0.).x,cornerShare);
        // The sun reaches corners that the sky does not, so bright places keep more.
        float lit=dot(c,vec3(.2126,.7152,.0722));open=mix(open,1.,smoothstep(.5,1.6,lit)*.6);
        gl_FragColor=vec4(c*open+textureLod(glow,at,0.).rgb*.16/exposure,1.);
        if(view==1)gl_FragColor=vec4(vec3(textureLod(corner,at,0.).x),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // A northern grade on the finished picture: cool shade and water, warm
        // sunlight, land that is not neon, whites with room left in them and
        // no shadow entirely black.
        if(view==0){
          vec3 g=gl_FragColor.rgb;float light=dot(g,vec3(.2126,.7152,.0722));
          g*=mix(vec3(.955,1.,1.045),vec3(1.035,1.005,.958),smoothstep(.22,.72,light));
          float green=max(0.,g.g-max(g.r,g.b));g.g-=green*.22;g.r+=green*.06;
          g=mix(g,.88+(g-.88)*.62,step(.88,g));
          gl_FragColor.rgb=g*.978+vec3(.014,.017,.022);
        }
      }`,true);
  }
  fit(){
    const {T,renderer,size}=this;renderer.getDrawingBufferSize(size);
    if(this.picture&&this.picture.width===size.x&&this.picture.height===size.y)return;
    this.drop();
    const make=(w,h,more={})=>new T.WebGLRenderTarget(Math.max(1,Math.ceil(w)),Math.max(1,Math.ceil(h)),{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,...more});
    this.picture=make(size.x,size.y,{depthBuffer:true,samples:4});
    this.picture.depthTexture=new T.DepthTexture(size.x,size.y,T.UnsignedIntType);
    this.cornerA=make(size.x/2,size.y/2,{type:T.UnsignedByteType});this.cornerB=make(size.x/2,size.y/2,{type:T.UnsignedByteType});
    this.down=[];this.up=[];
    for(let i=0;i<LEVELS;i++){this.down.push(make(size.x>>i+1,size.y>>i+1));if(i<LEVELS-1)this.up.push(make(size.x>>i+1,size.y>>i+1));}
  }
  drop(){
    for(const t of [this.picture,this.cornerA,this.cornerB,...(this.down||[]),...(this.up||[])]){t?.depthTexture?.dispose();t?.dispose();}
    this.picture=null;
  }
  pass(material,target,values){
    for(const [name,value] of Object.entries(values)){
      const u=material.uniforms[name];
      if(Array.isArray(value))u.value.set(...value);else if(u.value?.isMatrix4)u.value.copy(value);else u.value=value;
    }
    this.sheet.material=material;this.renderer.setRenderTarget(target);this.renderer.render(this.stage,this.eye);
  }
  // travel: how the boat moves over the shutter time, and where it is.
  render(scene,camera,motion){
    this.fit();
    const {renderer,picture,down,up}=this,exposure=renderer.toneMappingExposure,shadows=renderer.shadowMap.autoUpdate,clear=renderer.autoClear,reset=renderer.info.autoReset;
    // Keep one count of draws for the whole picture.
    if(reset){renderer.info.reset();renderer.info.autoReset=false;}
    try{
      renderer.setRenderTarget(picture);renderer.render(scene,camera);
      renderer.shadowMap.autoUpdate=false;
      const half=[1/this.cornerA.width,1/this.cornerA.height],lens={depth:picture.depthTexture,near:camera.near,far:camera.far};
      this.pass(this.corners,this.cornerA,{depth:picture.depthTexture,unproject:camera.projectionMatrixInverse,project:camera.projectionMatrix,pixel:half});
      this.pass(this.smoothCorners,this.cornerB,{...lens,source:this.cornerA.texture,step:[half[0],0]});
      this.pass(this.smoothCorners,this.cornerA,{...lens,source:this.cornerB.texture,step:[0,half[1]]});
      this.pass(this.bright,down[0],{source:picture.texture,pixel:[1/picture.width,1/picture.height],exposure});
      for(let i=1;i<LEVELS;i++)this.pass(this.shrink,down[i],{source:down[i-1].texture,pixel:[1/down[i-1].width,1/down[i-1].height]});
      for(let i=LEVELS-2;i>=0;i--){const from=i===LEVELS-2?down[i+1]:up[i+1];this.pass(this.widen,up[i],{source:from.texture,finer:down[i].texture,pixel:[1/from.width,1/from.height]});}
      const look=this.develop.uniforms;look.travel.value.set(0,0,0);
      if(motion){
        look.travel.value.copy(motion.travel).transformDirection(camera.matrixWorldInverse).multiplyScalar(motion.travel.length());
        look.centre.value.copy(motion.boat).applyMatrix4(camera.matrixWorldInverse);
        look.up.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
        look.eyeHeight.value=camera.getWorldPosition(this.ahead).y;look.clearOf.value=motion.radius;
      }
      this.pass(this.develop,null,{source:picture.texture,corner:this.cornerA.texture,glow:up[0].texture,exposure,depth:picture.depthTexture,unproject:camera.projectionMatrixInverse,project:camera.projectionMatrix});
    }finally{renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=shadows;renderer.autoClear=clear;renderer.info.autoReset=reset;}
  }
  dispose(){
    this.drop();this.sheet.geometry.dispose();
    for(const m of [this.corners,this.smoothCorners,this.bright,this.shrink,this.widen,this.develop])m.dispose();
  }
}
g.SailingFilm=SailingFilm;
})(globalThis);
