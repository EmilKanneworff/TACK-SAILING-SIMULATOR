/* Spray torn off the crests that break, carried by the wind.
 *
 * The sea round the camera is cut in cells four metres square. Each picture
 * the graphics chip asks, for one place in each resting cell, the very
 * question the whitecaps ask (SailingFoamMap.caps): does this crest break now,
 * and how hard? Where it does, the cell throws one short puff and then rests a
 * while, so the spray comes in gusts and never as a steady stream. The answer
 * is kept in a small picture, one pixel a cell: how long since the puff, where
 * in the cell it left, and how hard the crest broke.
 *
 * Every drop then flies on its own path from that moment: thrown a little
 * upward, taken by the local wind, down again and gone within about a second.
 * Nothing is counted on the main processor.
 *
 * How much follows the wind as at sea. The whitecaps give the share of crests
 * that break; spray is only torn loose from them in a strong breeze. Spume
 * drops are first seen at about 9 m/s and are common in a near gale (Monahan
 * 1986; Andreas 1998, "A new sea spray generation function"), so none at 3 or
 * 6 m/s, a little at 11 and plain at 15. */
(function(root){
  'use strict';
  const CELL=4,PUFF=7;
  // Cells along each side of the square round the camera, by graphics level.
  const CELLS={ultra:64,high:48,balanced:36,low:24,minimum:0};
  // How often a resting cell looks for a breaking crest, per second.
  const LOOKS=30;
  const n=v=>Number(v).toFixed(4);
  // The sea as the water itself reads it where the trains are drawn into
  // pictures: slope east and south, folding and height. Far cheaper than
  // summing every train again, and the same numbers the whitecaps are made of.
  const seaHere=`
    vec4 seaHere(vec2 at,float d){
      if(seaWavesDrawn<.5){vec4 w=waveAtDepth(at,vec2(1.,0.),vec2(.3),waveShelterEnabled>.5?d:40.);return vec4(w.yz,w.w,w.x);}
      vec2 gain=seaGain(at,d);vec4 heavy=longTrains(at),chop=shortTrains(at-heavy.xy/waveLeads.z);
      return vec4(heavy.xy*gain.x+chop.xy*gain.y,(heavy.z*gain.x+chop.z*gain.y)*whitecap.w,heavy.w*gain.x+chop.w*gain.y);
    }`;

  class CrestSpray{
    constructor(scene){
      this.scene=scene;this.T=scene.T;this.on=true;this.cells=0;this.last=null;this.origin=new scene.T.Vector2();
      this.uniforms={sprayState:{value:null},sprayOrigin:{value:this.origin},sprayCells:{value:1},sprayDt:{value:0},sprayOn:{value:1},sprayLook:{value:0}};
    }
    // The square follows what the camera looks at, a cell at a time.
    build(cells){
      const T=this.T;this.release();this.cells=cells;
      if(!cells)return;
      const target=()=>new T.WebGLRenderTarget(cells,cells,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,
        minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false});
      this.targets=[target(),target()];this.flip=0;this.fresh=true;
      this.uniforms.sprayCells.value=cells;
      if(!this.stage)this.makeStage();
      if(!this.points)this.makePoints();
      const count=cells*cells*PUFF,slot=new Float32Array(count*4);
      for(let j=0,v=0;j<cells;j++)for(let i=0;i<cells;i++)for(let k=0;k<PUFF;k++,v++){
        slot[4*v]=i;slot[4*v+1]=j;slot[4*v+2]=k;slot[4*v+3]=fract(Math.sin(v*12.9898+k*78.233)*43758.5453);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
      g.setAttribute('slot',new T.BufferAttribute(slot,4));
      this.points.geometry.dispose();this.points.geometry=g;
    }
    makeStage(){
      const T=this.T,scene=this.scene,F=root.SailingFoamMap;
      const material=new T.ShaderMaterial({uniforms:{...scene.waterUniforms,...this.uniforms},depthTest:false,depthWrite:false,
        vertexShader:`void main(){gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader:`uniform float time,sea,windSpeed,windDirection,gustStrength;
          uniform sampler2D sprayState;uniform vec2 sprayOrigin;uniform float sprayCells,sprayDt,sprayOn,sprayLook;
          ${root.SailingWind.shader}
          ${scene.waveShader}
          ${root.TackShortSea.shader}
          uniform sampler2D rippleNormals,foamTile;uniform vec2 detailAxis,foamDrift;uniform float foamRows;uniform vec4 windChopDrift;uniform vec4 whitecap;
          uniform float detailShare;
          ${F.caps}
          ${seaHere}
          // The gust as it reaches the water, fingers and all, as the sea reads it.
          float onWater(vec2 p,float speed){
            vec2 fan=vec2(dot(p,vec2(-detailAxis.y,detailAxis.x))*.021,dot(p,detailAxis)*.0213-3.*windChopDrift.w);
            return speed*max(.3,1.+(texture2D(rippleNormals,fan,1.5).w*2.-1.)*detailShare*(.09+.50*gustStrength));
          }
          // Integer noise: the sine trick repeats itself on many chips at numbers this large.
          uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
          vec3 noise3(vec2 cell,float k){return vec3(pcg(uvec3(ivec3(int(cell.x),int(cell.y),int(k)))))/4294967295.;}
          void main(){
            vec2 texel=floor(gl_FragCoord.xy),cell=sprayOrigin+mod(texel-sprayOrigin,sprayCells);
            vec4 s=texture2D(sprayState,(texel+.5)/sprayCells);
            float age=min(s.x+sprayDt,60.);
            vec4 next=vec4(age,s.yzw);
            // A cell rests a while after a puff, each time anew, so no crest throws twice at once.
            float rest=.7+1.8*noise3(cell,floor(s.y*65521.+s.z*251.)).x;
            vec3 air=localWind((cell+.5)*${n(CELL)});air.z=onWater((cell+.5)*${n(CELL)},air.z);
            float share=capShare(air.z),gate=smoothstep(8.5,16.,air.z);
            if(sprayOn>.5&&sprayLook>0.&&age>rest&&share>.0001&&gate>0.){
              // Eight places in the cell, as a crest is narrower than the cell.
              for(int i=0;i<8;i++){
                vec2 r=noise3(cell,sprayLook*8.+float(i)).xy;
                vec2 at=(cell+r)*${n(CELL)};
                float d=seaDepth(at);
                if(d<.6)continue;
                vec4 sea=seaHere(at,d);
                vec2 carried=at-sea.xy/waveLeads.z;
                // The same crest that the sea paints white, by the same rule and from the same numbers:
                // white where the sea's foam on a crest is at least a fifth on, which covers
                // about the share of the sea that whitecaps cover, and only on the face that
                // goes over, not on the back where the foam it left lies.
                float breaking=capBreaking(at,share,sea.z,sea.w,vec2(shortWaves0(carried,-.5).w,shortWaves1(carried,-.7).w),0.);
                float back=smoothstep(-.02,.07,-dot(sea.xy,detailAxis));
                float strength=smoothstep(-.65,.45,breaking)*(1.-back);
                // A stronger wind tears spray from more of the crests that break.
                if(strength>.08&&noise3(cell,sprayLook*8.+float(i)+101.).z<gate&&strength>next.w*step(next.x,0.)){next=vec4(0.,r,strength);}
              }
            }
            gl_FragColor=next;
          }`});
      this.quad=new T.Mesh(new T.PlaneGeometry(2,2),material);this.quad.frustumCulled=false;
      this.stage=new T.Scene();this.stage.add(this.quad);this.stageCamera=new T.Camera();
    }
    makePoints(){
      const T=this.T,scene=this.scene,pointScale=scene.foamPoints.material.uniforms.pointScale;
      const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
        uniforms:{...scene.waterUniforms,...this.uniforms,pointScale,foamPattern:{value:scene.hullWater.texture},sprayFar:{value:100}},
        vertexShader:`uniform float time,sea,windSpeed,windDirection,gustStrength,pointScale,sprayFar;
          uniform sampler2D sprayState;uniform vec2 sprayOrigin;uniform float sprayCells;
          attribute vec4 slot;varying float vA,vGrain,vSeed;varying vec2 vOver;uniform vec4 whitecap;
          ${root.SailingWind.shader}
          ${scene.waveShader}
          ${root.TackShortSea.shader.split('\n').filter(line=>!/shortWaves[01]\(/.test(line)).join('\n')}
          ${seaHere}
          void main(){
            vec4 s=texture2D(sprayState,(slot.xy+.5)/sprayCells);
            // The first three of a puff are the veil torn off the crest, the rest
            // handfuls of drops. They leave one after another, not all at once.
            float k=slot.z,seed=slot.w,veil=step(k,2.5),life=mix(.75+.45*fract(seed*7.13),.6+.35*fract(seed*7.13),veil);
            float t=s.x-k*.04;
            if(s.w<=0.||t<0.||t>life){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vA=0.;return;}
            vec2 cell=sprayOrigin+mod(slot.xy-sprayOrigin,sprayCells);
            vec2 from=(cell+s.yz)*${n(CELL)}+(vec2(fract(seed*13.7),fract(seed*29.3))-.5)*.7;
            vec3 air=localWind(from);vec2 down=normalize(air.xy+1e-6);
            // Thrown up off the crest and forward with it, then the wind takes it.
            float up=mix(1.4+2.2*fract(seed*3.31),1.3+1.4*fract(seed*3.31),veil)*(.8+.2*s.w),tau=.30,carry=.62*air.z,start=.16*air.z;
            float along=carry*t-(carry-start)*tau*(1.-exp(-t/tau));
            vec2 p=from+down*along+vec2(-down.y,down.x)*(fract(seed*5.97)-.5)*mix(1.1,1.8,veil)*t;
            // Drops this small soon fall no faster than the air lets them, under a metre a second.
            float fall=.75,slow=.26,rise=(up+fall)*slow*(1.-exp(-t/slow))-fall*t;
            vec3 world=vec3(p.x,seaHere(p,seaDepth(p)).w+max(rise,-.15)+.04,p.y);
            vec4 mv=viewMatrix*vec4(world,1.);
            float away=-mv.z;
            // The veil is dense at the crest and grows thin and wide downwind.
            float size=mix(.22+.14*fract(seed*11.3+.3),(.42+.34*s.w*fract(seed*11.3+.3))*(1.+1.6*t),veil);
            vA=mix(1.,1.-.65*smoothstep(0.,.6,t),veil)*(.75+.25*s.w)*(.75+.25*fract(seed*17.1))*smoothstep(0.,.06,t)*(1.-smoothstep(.40*life,life,t))*smoothstep(-.12,.03,rise)
              *(1.-smoothstep(.62*sprayFar,sprayFar,length(world.xz-cameraPosition.xz)))*smoothstep(1.2,2.6,away);
            vGrain=size;vSeed=veil>.5?seed*40.+1.:-(seed*40.+1.);
            gl_PointSize=clamp(size*pointScale/max(.35,away),1.,150.);
            // A puff smaller than a few pixels is shown as less, not as a hard dot.
            vA*=smoothstep(.8,3.,gl_PointSize);
            vOver=vec2((rise+.04)*pointScale/(gl_PointSize*max(.35,away)),viewMatrix[1][1]);
            gl_Position=projectionMatrix*mv;
          }`,
        // Soft at the edge however near, as the spray off a bow is drawn.
        fragmentShader:`uniform float sunStrength;uniform sampler2D foamPattern;varying float vA,vGrain,vSeed;varying vec2 vOver;
          void main(){
            if(vA<.004)discard;
            vec2 uv=gl_PointCoord-.5;
            float radius=length(uv)*2.;
            float cluster=step(vSeed,0.),seed=abs(vSeed);
            vec2 at=gl_PointCoord*min(vGrain,.55)*2.7+vec2(seed*.713,seed*.291);
            vec3 broad=texture2D(foamPattern,at).rgb,fine=texture2D(foamPattern,at*2.7+.37).rgb;
            float grain=broad.r*.42+broad.g*.22+fine.r*.16+fine.g*.20;
            // A handful of drops with mist between them, never a ball with an edge.
            float drops=smoothstep(.0,.35,1.-radius+(grain-.6)*1.9)*smoothstep(1.,.70,radius)*(.25+.85*smoothstep(.36,.64,grain));
            float mist=pow(max(0.,1.-radius),1.05)*(.50+.75*smoothstep(.30,.70,grain));
            float shape=mix(mist,drops,cluster);
            // A handful of drops flying together breaks up into single dots at its edge.
            if(cluster>.5)shape*=1.3*smoothstep(.42,.62,.5*texture2D(foamPattern,at*5.3+.11).r+.5*texture2D(foamPattern,at*9.1+.63).g);
            shape*=smoothstep(-.02,.30,vOver.x-uv.y*vOver.y);
            if(shape*vA<.005)discard;
            float lit=clamp(.68-uv.y*.55+(grain-.5)*1.6,0.,1.);
            gl_FragColor=vec4(mix(vec3(.76,.85,.88),vec3(1.,1.,.985),lit)*clamp(.74+sunStrength*.26,.70,1.),min(1.,1.1*shape*vA));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`});
      this.points=new T.Points(new T.BufferGeometry(),material);
      this.points.name='Spray off breaking crests';this.points.frustumCulled=false;this.points.renderOrder=4;
      scene.scene.add(this.points);
    }
    update(s,env,options={}){
      const scene=this.scene,cells=this.on?CELLS[scene.graphicsProfile?.id]??0:0;
      if(cells!==this.cells)this.build(cells);
      if(!cells||!this.targets){if(this.points)this.points.visible=false;this.last=null;return;}
      const time=s.time,dt=this.last==null||time<this.last||time-this.last>.5?0:time-this.last;
      const reset=this.last==null||time<this.last;this.last=time;
      // The square lies round the point the camera looks at, ahead of the boat.
      const cam=scene.camera.position,lookX=(cam.x+s.x)/2,lookZ=(cam.z-s.y)/2;
      this.origin.set(Math.floor(lookX/CELL)-cells/2,Math.floor(lookZ/CELL)-cells/2);
      const u=this.uniforms;
      u.sprayDt.value=dt;u.sprayOn.value=1;
      // A resting cell looks at most LOOKS times a second, so the puffs do not follow the frame rate.
      const look=Math.floor(time*LOOKS);u.sprayLook.value=dt>0&&look!==this.lastLook?look%9973+1:0;this.lastLook=look;
      const renderer=scene.renderer,before=renderer.getRenderTarget(),read=this.targets[this.flip],write=this.targets[1-this.flip];
      if(reset||this.fresh){
        // A new sea starts with every cell resting, the way a calm one would be.
        renderer.setRenderTarget(read);renderer.setClearColor(0x000000,0);renderer.clearColor();
        renderer.setRenderTarget(write);renderer.clearColor();this.fresh=false;
      }
      u.sprayState.value=read.texture;
      renderer.setRenderTarget(write);renderer.render(this.stage,this.stageCamera);renderer.setRenderTarget(before);
      this.flip=1-this.flip;u.sprayState.value=write.texture;
      this.points.material.uniforms.sprayFar.value=cells*CELL*.5;
      this.points.visible=true;
    }
    release(){this.targets?.forEach(t=>t.dispose());this.targets=null;}
    dispose(){this.release();this.quad?.geometry.dispose();this.quad?.material.dispose();
      if(this.points){this.points.geometry.dispose();this.points.material.dispose();this.scene.scene.remove(this.points);}}
  }
  function fract(x){return x-Math.floor(x);}
  root.TackCrestSpray={CrestSpray,CELL,CELLS,PUFF};
})(globalThis);
