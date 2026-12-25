/* The sky overhead, as sharp as the setting asks for. The plain panorama is there
   from the start and lights the scene. The sharper ones are fetched afterwards,
   so nobody waits for them, and never on the two lowest settings. */
(function(g){
'use strict';
const HIGH={file:'high-sky.js',data:'TACK_HIGH_SKY',width:4096},ULTRA={file:'ultra-sky.js',data:'TACK_ULTRA_SKY',width:8192};
const WANTED={balanced:[HIGH],high:[HIGH],ultra:[ULTRA,HIGH]};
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
  constructor(scene){this.scene=scene;this.maps=new Map();this.pending=new Map();this.wanted=[];}
  set(id){
    const most=this.scene.renderer.capabilities.maxTextureSize;
    this.wanted=(WANTED[id]||[]).filter(sky=>sky.width<=most);
    if(this.wanted.length)this.load(this.wanted[0]);
    this.apply();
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
      this.maps.set(sky,{floor:data.floor,daylight:await picture(data.daylight),overcast:await picture(data.overcast)});
      this.apply();
    }).catch(error=>{this.pending.delete(sky);console.warn(error.message);}));
  }
  apply(){
    const uniforms=this.scene.sky.material.uniforms,sharp=this.maps.get(this.wanted.find(sky=>this.maps.has(sky))),{daylight,overcast,floor=0}=sharp||this.scene.surfaceAssets.maps;
    uniforms.skyPhoto.value=daylight;uniforms.skyOvercast.value=overcast;uniforms.skyFloor.value=floor;
  }
}
g.SailingSharpSky=SharpSky;
})(globalThis);
