/* The graphics card builds a drawing program the first time it is needed, and
   the picture stands still meanwhile. Here they are asked for ahead, a few in
   each picture, and whatever needs them waits until they are there. Without the
   browser's help (KHR_parallel_shader_compile) nothing waits, as before. */
(function(g){
'use strict';
const SLICE=12,LONGEST=8000;    // ms of the processor per picture; ms of waiting at most
let job=null,empty=null,tiny=null;
const depths={};
const able=world=>!!world.renderer.extensions?.has('KHR_parallel_shader_compile');
// What the passes for the shadows draw them with: one plain material in the
// still map's picture, and a depth material in the maps themselves. A few kinds
// of mesh are enough, so each kind is asked for once in a preparation.
function shadowed(world,list,seen){
  const T=world.T,unseen=world.sunShade.unseen,found=[];
  const add=(mesh,material)=>{
    const key=[material.uuid,!!mesh.isSkinnedMesh,!!mesh.isInstancedMesh,!!mesh.instanceColor,!!mesh.isPoints,!!mesh.isLine,!!mesh.isSprite].join();
    if(seen.has(key))return;
    seen.add(key);found.push([mesh,material]);
  };
  for(const mesh of list){
    add(mesh,unseen);
    if(!mesh.castShadow)continue;
    // three.js hands the side and the picture of the material on to the one it
    // draws the shadow with, and either may make a program of its own.
    const own=[mesh.material].flat()[0],side=own.shadowSide??[T.BackSide,T.FrontSide,T.DoubleSide][own.side];
    if(own.alphaTest>0&&(own.map||own.alphaMap))continue;
    const name=side+(own.map?'map':'');
    add(mesh,depths[name]??=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side,map:own.map||null}));
  }
  return found;
}
// Compile the meshes as the main picture and its mirror image in the water will
// ask for them, and as the shadows will.
function compile(world,meshes,seen=new Set()){
  const {renderer,scene,camera,film,hullWater}=world,T=world.T;
  empty??=new T.Scene();tiny??=new T.WebGLRenderTarget(4,4);
  const target=renderer.getRenderTarget(),clipping=renderer.clippingPlanes,shadows=renderer.shadowMap.enabled,background=scene.background;
  const changed=new Set();
  const ask=(list,eye,picture)=>{
    // compile() keeps the clipping of the last picture drawn. An empty picture
    // out of sight sets it.
    renderer.setRenderTarget(tiny);renderer.render(empty,eye);
    renderer.setRenderTarget(picture);
    const before=[];
    for(const mesh of list)for(const material of [mesh.material].flat())before.push([material,renderer.properties.get(material).currentProgram]);
    renderer.compile({traverse:visit=>list.forEach(visit),traverseVisible(){}},eye,scene);
    // What the compile left on a material is not what the old picture draws
    // with: make three.js look it up again.
    for(const [material,had] of before)if(had&&renderer.properties.get(material).currentProgram!==had)changed.add(material);
  };
  try{
    if(film)film.fit();
    ask(meshes,camera,film?film.picture:null);
    const mirrored=hullWater&&world.graphicsProfile.reflectionSize>0?meshes.filter(m=>m.layers.test(hullWater.mirror.layers)):[];
    if(mirrored.length){
      scene.background=null;renderer.shadowMap.enabled=false;renderer.clippingPlanes=hullWater.mirrorClip;
      ask(mirrored,hullWater.mirror,hullWater.target);
    }
    if(world.sunShade?.on&&world.coast){
      scene.background=background;renderer.shadowMap.enabled=shadows;renderer.clippingPlanes=clipping;
      renderer.setRenderTarget(tiny);renderer.render(empty,camera);
      for(const [mesh,material] of shadowed(world,meshes,seen)){
        // The shadow maps are drawn without the haze.
        const own=mesh.material,haze=scene.fog;mesh.material=material;if(material!==world.sunShade.unseen)scene.fog=null;
        try{renderer.compile({traverse:visit=>visit(mesh),traverseVisible(){}},camera,scene);}
        finally{mesh.material=own;scene.fog=haze;}
      }
    }
  }finally{
    scene.background=background;renderer.shadowMap.enabled=shadows;renderer.clippingPlanes=clipping;
    renderer.setRenderTarget(target);
    for(const material of changed)material.needsUpdate=true;
  }
}
function meshes(root){
  const found=[];
  root.traverse(node=>{
    if(!node.material)return;
    found.push(node);
    // Other materials the mesh will be given later.
    for(const material of node.userData.also||[])if(material!==node.material)found.push(new node.constructor(node.geometry,material));
  });
  return found;
}
// True when all the programs that have come since `job.had` are built and have
// been asked what they hold. three.js asks that at the first use of a program,
// and the answer then waits for everything already drawn. A few in each picture.
function built(world,job){
  const fresh=(world.renderer.info.programs||[]).filter(p=>!job.had.has(p));
  if(performance.now()-job.from>LONGEST)return true;
  if(fresh.some(p=>!p.isReady()))return false;
  const until=performance.now()+SLICE;
  for(const program of fresh){
    if(performance.now()>until)return false;
    program.getUniforms();program.getAttributes();job.had.add(program);
  }
  return true;
}
// One boat's worth, a few meshes in each picture. True when she can be drawn.
function ready(world,job){
  job.had??=new Set(world.renderer.info.programs);
  job.from??=performance.now();job.list??=meshes(job.root);
  if(job.list.length){
    const until=performance.now()+SLICE;
    do compile(world,job.list.splice(0,4),job.seen??=new Set());while(job.list.length&&performance.now()<until);
    return false;
  }
  return built(world,job);
}
// The sharper sky of the new level, a photograph to a picture.
function uploaded(world,job){
  if(!job.sky||performance.now()-job.from>LONGEST)return true;
  const sky=world.sharpSky.maps.get(job.sky);
  if(!sky)return false;
  job.photos??=Object.values(sky).filter(map=>map?.isTexture);
  const map=job.photos.pop();
  if(map)world.renderer.initTexture(map);
  return !job.photos.length;
}
// Run `work` with the scene set up as `id` would have it, without showing it.
function dressed(world,id,work){
  const was=world.graphicsProfile.id,film=world.film,scale=world.renderScale;
  const dress=level=>{
    world.setGraphicsProfile(level,scale);
    world.finish.update();world.close.update();world.crewClose.update();
  };
  // The size of the picture is left alone, and a film once made is kept.
  const kept=[],keep=made=>{if(made){made.dispose=()=>{};kept.push(made);}};
  world.updatePixelBudget=()=>{};
  keep(film);
  world.film=film||job.film;keep(job.film);
  try{
    dress(id);
    if(world.film&&!film&&!job.film){job.film=world.film;keep(job.film);}
    work();
  }finally{
    if(id!=='ultra')world.film=film;
    dress(was);
    world.film=film;
    for(const made of kept)delete made.dispose;
    delete world.updatePixelBudget;
  }
}
// The level to draw now, when `id` is asked for.
function level(world,id){
  const now=world.graphicsProfile?.id;
  if(!now||id===now||!able(world)||g.TackLoader?.busy){job=null;return id;}
  if(job?.id!==id||job.world!==world||job.boat!==world.boatRoot)
    job={id,world,boat:world.boatRoot,had:new Set(world.renderer.info.programs),from:performance.now(),list:null,film:job?.world===world?job.film:null};
  try{
    if(!job.list||job.list.length){
      dressed(world,id,()=>{
        if(!job.list){job.list=meshes(world.scene);job.sky=world.sharpSky?.wanted[0];return;}
        const until=performance.now()+SLICE;
        do compile(world,job.list.splice(0,4),job.seen??=new Set());while(job.list.length&&performance.now()<until);
        // The film's own programs, one kind to a pass.
        if(!job.list.length&&world.film){
          const film=world.film,before=world.renderer.getRenderTarget();
          film.fit();
          for(const [material,picture] of [[film.corners,film.cornerA],[film.smoothCorners,film.cornerB],[film.bright,film.down[0]],[film.shrink,film.down[1]],[film.widen,film.up[0]],[film.develop,null]]){
            film.sheet.material=material;world.renderer.setRenderTarget(picture);
            world.renderer.compile(film.stage,film.eye);
          }
          world.renderer.setRenderTarget(before);
        }
      });
      return now;
    }
    if(!built(world,job)||!uploaded(world,job))return now;
  }catch(error){g.TackCrashLog?.record('contained',error,{part:'forvarmning'});}
  // Kept in the job until the change has been made, so that the film is used.
  if(job.film&&id==='ultra')world.film=job.film;
  job=null;return id;
}
g.TackShaderAhead={able,compile,meshes,ready,level,get waiting(){return !!job;}};
})(globalThis);
