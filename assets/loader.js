/* The loading screen, behind the start menu. It stays until the picture is really ready: the shaders are
 * compiled, the textures lie on the graphics card, the boat has been drawn and the
 * frames come evenly. The game asks `watch` at the start of every frame, and it
 * covers again when the play opens, the boat is changed or she is put on land.
 * Nothing here waits for longer than LIMIT.
 * A start button pressed too early is remembered and pressed again when ready. */
(function(global){
'use strict';
const LIMIT=10000,SETTLE=2000,STEADY=5,document=global.document,cover=document.getElementById('loader');
const STEPS=['Loader spillet','Loader spillets grafik','Loader båden'],text=document.getElementById('loaderText');
let key=null,land=false,job=null,whenReady=[],safety=0,wanted=null,first=true;
function show(step){text.textContent=STEPS[step];}
// Before the game is ready its buttons only say which way the player wants.
function want(button){
  wanted?.classList.remove('waiting');wanted?.removeAttribute('aria-busy');
  wanted=button;
  button?.classList.add('waiting');button?.setAttribute('aria-busy','true');
}
document.addEventListener('click',event=>{
  const button=event.target.closest?.('#startButton,#introCourse,#introLobby,#beginRace');
  if(button?.getAttribute('aria-disabled')!=='true')return;
  event.preventDefault();event.stopPropagation();want(button);
},true);
function begin(){
  job={from:performance.now(),wait:2,phase:'graphics',last:0,gaps:[]};
  clearTimeout(safety);safety=setTimeout(done,LIMIT);
  cover.hidden=false;show(1);
}
// The shaders are asked for before the first picture, all at once. A picture
// drawn first waits for them one by one with the page standing still.
function compile(world){
  const renderer=world.renderer,film=world.film;
  world.close?.update();world.crewClose?.update();world.sunShade?.before();
  if(film){film.fit();renderer.setRenderTarget(film.picture);}
  // compile() keeps the clipping of the last picture drawn, which is the mirror
  // in the water. An empty picture puts it right.
  renderer.render(new world.T.Scene(),world.camera);
  try{return [...renderer.compile(world.scene,world.camera)];}
  finally{if(film)renderer.setRenderTarget(null);world.sunShade?.after();}
}
function done(){
  clearTimeout(safety);job=null;
  for(const call of whenReady.splice(0))call();
  const button=wanted;
  if(!button||button.getAttribute('aria-disabled')==='true'){cover.hidden=true;return;}
  want(null);
  // The screen stays up over the press: opening the play covers it again, and
  // nothing shows in between. The press waits for this frame to be over.
  requestAnimationFrame(()=>{
    button.click();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!job)cover.hidden=true;}));
  });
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
    // No picture while the shaders are on their way: it would wait for them.
    return job.wait>0&&job.wait--||job.materials&&job.phase==='compiling'?'hold':'draw';
  },
  // Called before each picture while loading. The very first one only asks for
  // the shaders, once the scene has been brought up to date. Later loads have
  // most of them already, and are drawn as before.
  before(world){
    const mine=job;
    if(!first||mine?.phase!=='graphics')return;
    first=false;
    world.render=()=>{delete world.render;mine.materials=compile(world);};
  },
  // Called after each picture drawn while loading.
  drawn(world){
    if(!job)return;
    const now=performance.now(),renderer=world.renderer,mine=job;
    if(mine.phase==='graphics'){
      mine.phase='compiling';
      // Not compileAsync: in r160 it throws when a material is thrown away
      // while it waits, as when a sailor joins or leaves.
      // Then the textures that are here, a few at a time.
      const compiled=()=>{
        const here=textures(world.scene).filter(arrived);
        const some=()=>{
          if(job!==mine)return;
          const until=performance.now()+30;
          while(here.length&&performance.now()<until)renderer.initTexture(here.pop());
          if(here.length)setTimeout(some);else mine.phase='upload';
        };
        // Without a first round of shaders the picture already holds them.
        if(mine.materials)some();else if(mine.phase==='compiling')mine.phase='upload';
      };
      try{
        const materials=mine.materials||compile(world);
        const wait=()=>{
          const waiting=materials.some(m=>renderer.properties.get(m).currentProgram?.isReady()===false);
          if(waiting&&job===mine)setTimeout(wait,10);else compiled();
        };
        setTimeout(wait,10);
      }catch{compiled();}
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
