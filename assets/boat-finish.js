/* The player's own boat seen close to, on High and Ultra: non-skid grain on the
   deck, wetter gelcoat and varnish, bright metal, grain in rubber and a woven
   check in the sails. Only shaders: no new shapes and no new draw calls. */
(function(g){
'use strict';
// What a surface is made of, told by how it was painted.
function kindOf(scene,material){
  if(!material?.isMeshStandardMaterial)return null;
  if(material.userData.cloth)return 'cloth';
  if(material===scene.deckMaterial)return 'deck';
  const {r,g:green,b}=material.color,light=.21*r+.72*green+.07*b;
  if(material.metalness>=.3)return light>.18?'metal':'gloss';
  if(material.roughness<=.42)return 'gloss';
  if(material.roughness>=.55&&light<.05)return 'grain';
  return null;
}
// A height in metres turned into a tilt of the surface, as a bump map does it.
const TILT=`
vec3 finishTilt(vec3 n,vec3 at,float h){
  vec3 sx=dFdx(at),sy=dFdy(at),r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1);
  return normalize(abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));
}
// Detail finer than a few pixels is left out, so nothing shimmers.
float finishSeen(vec3 p,float perMetre){return 1.-smoothstep(.22,.55,length(fwidth(p))*perMetre);}
float finishHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float finishNoise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(finishHash(i),finishHash(i+vec3(1,0,0)),f.x),mix(finishHash(i+vec3(0,1,0)),finishHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(finishHash(i+vec3(0,0,1)),finishHash(i+vec3(1,0,1)),f.x),mix(finishHash(i+vec3(0,1,1)),finishHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`;
const KINDS={
  deck:{rough:'roughnessFactor=max(roughnessFactor,.66);',
    normal:`{vec2 cell=vFinishAt.xz*62.;vec2 d=abs(fract(cell)-.5);float seen=finishSeen(vFinishAt,62.),dot_=smoothstep(.55,.25,d.x+d.y);
      normal=finishTilt(normal,-vViewPosition,dot_*.0022*seen);diffuseColor.rgb*=1.-seen*.11*(1.-dot_);}`},
  gloss:{rough:'roughnessFactor*=.45;',mirror:3.},
  metal:{rough:'roughnessFactor*=.5;',mirror:3.},
  grain:{normal:`{float seen=finishSeen(vFinishAt,90.),n=finishNoise(vFinishAt*90.);
      normal=finishTilt(normal,-vViewPosition,n*.0030*seen);diffuseColor.rgb*=1.+seen*.30*(n-.5);}`,mirror:1.7,rough:'roughnessFactor*=.82;'},
  cloth:{uv:true,
    normal:`#ifdef USE_MAP
      {vec2 cell=vMapUv*finishSize*13.;vec2 w=fwidth(cell);float seen=1.-smoothstep(.12,.4,max(w.x,w.y));
      vec2 d=abs(fract(cell)-.5);float thread=max(smoothstep(.43,.49,d.x),smoothstep(.43,.49,d.y));
      diffuseColor.rgb*=1.-seen*.035*thread;normal=finishTilt(normal,-vViewPosition,thread*.0004*seen);}
      #endif`}
};
function patch(material,kind){
  const k=KINDS[kind],before=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.userData.finish={before,key};
  material.onBeforeCompile=(shader,renderer)=>{
    before.call(material,shader,renderer);
    shader.vertexShader='varying vec3 vFinishAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFinishAt=position;');
    let head='varying vec3 vFinishAt;\n'+TILT;
    if(k.uv){shader.uniforms.finishSize=material.userData.cloth.size;head+='uniform vec2 finishSize;\n';}
    let code=head+shader.fragmentShader;
    if(k.rough)code=code.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+k.rough);
    if(k.normal)code=code.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+k.normal);
    // Only what the surface mirrors of the sky is made stronger, not its colour.
    if(k.mirror)code=code.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
      #if defined(RE_IndirectSpecular)
      radiance*=${k.mirror.toFixed(2)};
      #endif`);
    shader.fragmentShader=code;
  };
  material.customProgramCacheKey=()=>key.call(material)+'|finish:'+kind+'|'+String(before);
  material.needsUpdate=true;
}
function restore(material){
  const was=material.userData.finish;if(!was)return;
  material.onBeforeCompile=was.before;material.customProgramCacheKey=was.key;delete material.userData.finish;material.needsUpdate=true;
}
class BoatFinish{
  constructor(scene){this.scene=scene;this.on=false;this.boat=null;this.done=new Set();}
  set(on){if(on!==this.on){this.on=on;this.boat=null;}}
  // Called each frame: acts only when the boat or the level has changed.
  update(){
    const {boatRoot}=this.scene;
    if(this.boat===boatRoot)return;
    this.boat=boatRoot;
    for(const material of this.done)restore(material);this.done.clear();
    if(!this.on||!boatRoot)return;
    boatRoot.traverse(object=>{
      if(!object.isMesh)return;
      for(const material of [].concat(object.material)){
        if(this.done.has(material))continue;
        const kind=kindOf(this.scene,material);
        if(kind){patch(material,kind);this.done.add(material);}
      }
    });
  }
}
g.SailingBoatFinish=BoatFinish;
})(globalThis);
