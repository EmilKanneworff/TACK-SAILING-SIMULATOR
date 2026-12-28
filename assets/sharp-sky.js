/* The sky overhead, as sharp as the setting asks for. The plain panorama is there
   from the start and lights the scene. The sharper ones are fetched afterwards,
   so nobody waits for them, and never on the two lowest settings. */
(function(g){
'use strict';
const HIGH={file:'high-sky.js',data:'TACK_HIGH_SKY',width:4096},ULTRA={file:'ultra-sky.js',data:'TACK_ULTRA_SKY',width:8192};
const WANTED={balanced:[HIGH],high:[HIGH],ultra:[ULTRA,HIGH]};
// The evening has a photograph of its own, for High and Ultra only, and it is
// fetched the first time the light turns that way. The water mirrors it too.
const DUSK={file:'evening-sky.js',data:'TACK_EVENING_SKY',width:4096,dusk:true},DUSK_ULTRA={file:'evening-ultra-sky.js',data:'TACK_EVENING_ULTRA_SKY',width:8192,dusk:true};
const EVENING={high:[DUSK],ultra:[DUSK_ULTRA,DUSK]};
const base=(document.querySelector('script[src*="sharp-sky.js"]')?.getAttribute('src')||'assets/sharp-sky.js').replace(/sharp-sky\.js.*$/,'');
function fetchFile(sky){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=base+sky.file;
    script.onload=()=>{const data=g[sky.data];delete g[sky.data];script.remove();resolve(data);};
    script.onerror=()=>{script.remove();reject(Error('Den skarpe himmel kunne ikke hentes.'));};
    document.head.append(script);
  });
}
class SharpSky{
  constructor(scene){this.scene=scene;this.maps=new Map();this.pending=new Map();this.wanted=[];this.dusk=[];this.near=false;this.evening=false;}
  set(id){
    const most=this.scene.renderer.capabilities.maxTextureSize;
    this.wanted=(WANTED[id]||[]).filter(sky=>sky.width<=most);
    this.dusk=(EVENING[id]||[]).filter(sky=>sky.width<=most);
    if(this.wanted.length)this.load(this.wanted[0]);
    if(this.near&&this.dusk.length)this.load(this.dusk[0]);
    this.apply();
  }
  // How much of the photograph shows at this warmth of the light. The day's
  // picture leaves before the evening's comes, so the change is never a jump.
  light(warmth,clear){
    const near=warmth>.2,evening=warmth>.5,step=(a,b)=>{const t=Math.max(0,Math.min(1,(warmth-a)/(b-a)));return t*t*(3-2*t);};
    if(near&&!this.near&&this.dusk.length)this.load(this.dusk[0]);
    this.near=near;
    const ready=this.dusk.some(sky=>this.maps.has(sky));
    if(evening!==this.evening){this.evening=evening;this.apply();}
    if(!ready)return clear-warmth*.70;
    return evening?clear*step(.5,.75):(clear-warmth*.70)*(1-step(.3,.5));
  }
  load(sky){
    if(this.pending.has(sky))return;
    // Unpacked away from the main thread. The browser would otherwise do it while the
    // picture is handed to the graphics chip, and the game would stand still for it.
    const T=this.scene.T,picture=async source=>{
      const [head,data]=source.split(','),bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const image=await createImageBitmap(new Blob([bytes],{type:head.slice(5,head.indexOf(';'))}),{imageOrientation:'flipY',premultiplyAlpha:'none'});
      const map=new T.Texture(image);map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.anisotropy=4;map.needsUpdate=true;
      return map;
    };
    this.pending.set(sky,fetchFile(sky).then(async data=>{
      if(sky.dusk){
        const plain=await picture(data.plain);plain.mapping=T.EquirectangularReflectionMapping;
        this.maps.set(sky,{floor:data.floor,plain,daylight:await picture(data.sharp)});
      }else this.maps.set(sky,{floor:data.floor,daylight:await picture(data.daylight),overcast:await picture(data.overcast)});
      this.apply();
    }).catch(error=>{this.pending.delete(sky);console.warn(error.message);}));
  }
  apply(){
    const uniforms=this.scene.sky.material.uniforms,sharp=this.maps.get(this.wanted.find(sky=>this.maps.has(sky))),{daylight,overcast,floor=0}=sharp||this.scene.surfaceAssets.maps;
    const dusk=this.evening&&this.maps.get(this.dusk.find(sky=>this.maps.has(sky))),water=this.scene.waterUniforms;
    uniforms.skyPhoto.value=dusk?dusk.daylight:daylight;uniforms.skyOvercast.value=overcast;uniforms.skyFloor.value=floor;
    uniforms.skyDusk.value=dusk?1:0;uniforms.duskFloor.value=dusk?dusk.floor:0;
    this.eveningSky=dusk?dusk.plain:null;
    if(water){water.skyPhoto.value=dusk?dusk.plain:this.scene.surfaceAssets.maps.daylight;water.skyDusk.value=dusk?1:0;}
  }
}
g.SailingSharpSky=SharpSky;
})(globalThis);
