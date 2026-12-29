'use strict';
const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']}});

// A Laser at five knots over flat water, sailed by hand.
const sail=()=>{
  const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,fine=scene.fineWater;
  scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
  const calm={...env,boatId:'laser',speed:0,waveHeight:0,chop:0,waterCurrentSpeed:0},s=P.createState({boatId:'laser',x:0,y:-13000,theta:0},calm);
  s.seaState=0;s.hydro=P.hydrostatics(s,calm,false);scene.lastTime=-1;sea.actors.clear();
  window.fineRun=(quality,seconds)=>{
    for(let i=0;i<seconds*30;i++){s.time+=1/30;s.vx=2.6;s.x+=2.6/30;scene.update(s,calm,{marks:[]},1/30,{quality,cameraMode:0});}
    return {size:fine.size,on:fine.uniforms.fineBox.value.w,passes:fine.passes};
  };
  // Heights in the drawn picture, metres, at places given from the boat.
  window.fineHeights=()=>{
    const n=fine.size,raw=new Uint16Array(n*n*4),box=fine.uniforms.fineBox.value,half=THREE.DataUtils.fromHalfFloat;
    scene.renderer.readRenderTargetPixels(fine.shown,0,0,n,n,raw);
    let near=[0,0],far=[0,0],broken=0;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const h=half(raw[(j*n+i)*4]),x=box.x+(i+.5)/(n*box.z)-s.x,y=box.y+(j+.5)/(n*box.z)-s.y,r=Math.hypot(x,y);
      if(!Number.isFinite(h))broken++;
      const out=r<4?near:x<-5&&r<16?far:null;
      if(out){out[0]=Math.min(out[0],h);out[1]=Math.max(out[1],h);}
    }
    return {near,far,broken};
  };
};

test('the fine water is off on low, on from mellem up, and released again',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(sail);
  const able=await page.evaluate(()=>SAILING_GAME.scene.fineWater.able);
  test.skip(!able,'no float render targets');
  const rows=await page.evaluate(()=>['low','balanced','high','ultra','low'].map(q=>{
    const before=SAILING_GAME.scene.fineWater.passes,r=fineRun(q,1);return {q,...r,passes:r.passes-before};
  }));
  expect(rows.map(r=>r.size)).toEqual([0,192,256,256,0]);
  expect(rows.map(r=>r.on)).toEqual([0,1,1,1,0]);
  expect(rows[0].passes).toBe(0);expect(rows[4].passes).toBe(0);
  for(const r of rows.slice(1,4))expect(r.passes).toBeGreaterThan(100);
});

test('a dinghy at five knots raises a wave close by and leaves a wake',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(sail);
  test.skip(!await page.evaluate(()=>SAILING_GAME.scene.fineWater.able),'no float render targets');
  const h=await page.evaluate(()=>{fineRun('high',10);return fineHeights();});
  console.log(JSON.stringify(h));
  expect(h.broken).toBe(0);
  expect(h.near[1]).toBeGreaterThan(.025);expect(h.near[0]).toBeLessThan(-.015);
  expect(h.far[1]).toBeGreaterThan(.008);expect(h.far[1]).toBeLessThan(.15);
});

test('a frame of fine water stays inside its budget',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(sail);
  const info=await page.evaluate(()=>{
    const gl=SAILING_GAME.scene.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
    return {able:SAILING_GAME.scene.fineWater.able,card:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):''};
  });
  test.skip(!info.able||/swiftshader|llvmpipe/i.test(info.card),'needs a real graphics card');
  const cost=await page.evaluate(()=>['balanced','high'].map(q=>{
    fineRun(q,2);
    const fine=SAILING_GAME.scene.fineWater,s=[...SAILING_GAME.scene.hullWater.actors.values()][0].state,renderer=SAILING_GAME.scene.renderer,gl=renderer.getContext(),px=new Uint16Array(4);
    const wait=()=>renderer.readRenderTargetPixels(fine.shown,0,0,1,1,px),times=[];
    for(let run=0;run<7;run++){
      wait();const from=performance.now();
      for(let i=0;i<30;i++){s.time+=1/30;s.x+=2.6/30;fine.update(s);}
      wait();times.push((performance.now()-from)/30);
    }
    times.sort((a,b)=>a-b);return {q,ms:times[3]};
  }));
  console.log(info.card,JSON.stringify(cost));
  // One step, the most a frame at 30 pictures a second takes.
  for(const {ms} of cost)expect(ms).toBeLessThan(6);
});
