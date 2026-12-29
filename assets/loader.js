/* The loading screen. It stays until the picture is really ready: the shaders are
 * compiled, the textures lie on the graphics card, the boat has been drawn and the
 * frames come evenly. The game asks `watch` at the start of every frame, and it
 * covers again when the play opens, the boat is changed or she is put on land.
 * Nothing here waits for longer than LIMIT. */
(function(global){
'use strict';
const LIMIT=10000,SETTLE=2000,STEADY=5,document=global.document,cover=document.getElementById('loader');
const bar=cover.querySelector('progress'),steps=[...cover.querySelectorAll('li')];
let key=null,land=false,job=null,whenReady=[],safety=0;
function show(step){
  bar.value=step+.5;
  steps.forEach((item,i)=>item.className=i<step?'done':i===step?'now':'');
}
function begin(){
  job={from:performance.now(),wait:2,phase:'graphics',last:0,gaps:[]};
  clearTimeout(safety);safety=setTimeout(done,LIMIT);
  cover.hidden=false;show(1);
}
function done(){
  clearTimeout(safety);job=null;cover.hidden=true;
  for(const call of whenReady.splice(0))call();
}
// Every texture that a material in the scene holds.
function textures(scene){
  const found=new Set();
  const add=value=>{if(value?.isTexture&&!value.isRenderTargetTexture)found.add(value);};
  scene.traverse(node=>{
    for(const material of [node.material].flat()){
      if(!material)continue;
      Object.values(material).forEach(add);
      if(material.uniforms)for(const uniform of Object.values(material.uniforms))add(uniform?.value);
    }
  });
  add(scene.background);add(scene.environment);
  return [...found];
}
const arrived=texture=>{const image=texture.image;return !!image&&image.complete!==false&&(!!image.width||!!image.data||Array.isArray(image));};
// One picture with nothing left out for being out of sight, so that every shape
// and its shadow is on the card before the player turns round.
function everything(world){
  const culled=[];
  world.scene.traverseVisible(node=>{if(node.frustumCulled){culled.push(node);node.frustumCulled=false;}});
  try{world.render();}finally{for(const node of culled)node.frustumCulled=true;}
}
global.TackLoader={
  get busy(){return !!job;},
  // Also for a graphics card that is gone: there is nothing to wait for.
  done(){if(!cover.hidden)done();},
  ready(call){whenReady.push(call);},
  // 'hold': let the screen be painted first. 'draw': draw a picture out of sight.
  watch(now,onLand){
    if(now!==key||onLand&&!land)begin();
    key=now;land=onLand;
    if(!job)return false;
    return job.wait>0&&job.wait--?'hold':'draw';
  },
  // Called after each picture drawn while loading.
  drawn(world){
    if(!job)return;
    const now=performance.now(),renderer=world.renderer,mine=job;
    if(mine.phase==='graphics'){
      mine.phase='compiling';
      const compiled=()=>{if(mine.phase==='compiling')mine.phase='upload';};
      try{renderer.compileAsync(world.scene,world.camera).then(compiled,compiled);}catch{compiled();}
    }else if(mine.phase==='upload'){
      const all=textures(world.scene);
      for(const texture of all.filter(arrived))renderer.initTexture(texture);
      // Pictures still on their way over the net get half of the time.
      if(all.every(arrived)||now-mine.from>LIMIT/2){mine.phase='boat';show(2);}
    }else if(mine.phase==='boat'){
      everything(world);mine.phase='settle';mine.settling=performance.now();
    }else if(mine.phase==='settle'){
      if(mine.last)mine.gaps.push(now-mine.last);
      mine.last=now;
      const gaps=mine.gaps.slice(-STEADY);
      // Even frames, whatever pace this machine keeps. A machine that never
      // gets them even is not held back for long.
      if(gaps.length===STEADY&&Math.max(...gaps)<Math.max(25,1.5*Math.min(...gaps))||now-mine.settling>SETTLE)done();
    }
  }
};
// The size comparison and the wind chart never start the game's own loop.
const query=new URLSearchParams(global.location.search);
if(query.get('vis')==='baade'||query.has('vinddata'))cover.hidden=true;
else safety=setTimeout(done,3*LIMIT);
})(globalThis);
