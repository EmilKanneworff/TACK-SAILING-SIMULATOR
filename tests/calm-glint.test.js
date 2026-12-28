const {test,expect}=require('@playwright/test'),path=require('node:path'),{pathToFileURL}=require('node:url');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']},viewport:{width:640,height:420}});

// The owner saw a strange sheen on the harbour water by the ferry: in dead calm
// the sun's one bright patch was creased all over by wavelets that are not there.
test('in still air the sun mirrors as one smooth patch, and a breeze still breaks it up',async({page})=>{
  test.setTimeout(240000);
  await page.addInitScript(()=>localStorage.setItem('fri-vind.settings.v3',JSON.stringify({personal:{quality:'high'}})));
  await page.goto(game);
  await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:120000});
  await page.evaluate(()=>{const s=document.getElementById('introBoat');s.value='ferry';s.onchange();});
  await page.click('#startButton',{force:true});
  await page.waitForFunction(()=>SAILING_GAME.state.time>1,null,{timeout:90000});
  const creases=async wind=>{
    await page.evaluate(speed=>Object.assign(SAILING_GAME.env,{speed,gusts:0,waveHeight:0,chop:0,clouds:.3,rain:0,fog:0,daylight:0}),wind);
    await page.waitForTimeout(3000);
    return page.evaluate(()=>{
      const sc=SAILING_GAME.scene,r=sc.renderer,u=sc.waterUniforms,s=SAILING_GAME.state,T=THREE;
      // The glint alone, without the ferry's shadow across it.
      for(const material of sc.seas)if(!material.glintOnly){
        material.glintOnly=true;material.fragmentShader=material.fragmentShader.replace('if(waterView==1){','if(true){color=glint/brightest;}else if(waterView==1){');material.needsUpdate=true;
      }
      const shade=sc.water.onBeforeRender;sc.water.onBeforeRender=()=>{};u.boatShadeOn.value=0;
      // Stand so that the sun is mirrored in open water in the middle of the picture.
      const d=u.sunDir.value,flat=Math.hypot(d.x,d.z),ux=d.x/flat,uz=d.z/flat,up=8,back=up*flat/d.y;
      const x=s.x-6*ux,z=-s.y-6*uz,camera=sc.camera.clone();
      camera.position.set(x-ux*back,up,z-uz*back);camera.lookAt(x,0,z);camera.updateMatrixWorld();
      const w=256,h=256,target=new T.WebGLRenderTarget(w,h),pixels=new Uint8Array(w*h*4),hidden=sc.scene.children.filter(o=>o.visible&&o!==sc.water);
      camera.aspect=1;camera.updateProjectionMatrix();hidden.forEach(o=>o.visible=false);
      const sky=sc.scene.background,clear=r.getClearColor(new T.Color()),alpha=r.getClearAlpha();sc.scene.background=null;r.setClearColor(0,1);
      r.setRenderTarget(target);r.clear();r.render(sc.scene,camera);r.readRenderTargetPixels(target,0,0,w,h,pixels);r.setRenderTarget(null);
      hidden.forEach(o=>o.visible=true);target.dispose();sc.scene.background=sky;r.setClearColor(clear,alpha);sc.water.onBeforeRender=shade;
      // How much each pixel of the patch's flank stands out from its neighbours.
      let sum=0,count=0,bright=0;
      for(let y=1;y<h-1;y++)for(let i=1;i<w-1;i++){
        const at=(a,b)=>pixels[((y+b)*w+i+a)*4],here=at(0,0);
        if(here>200)bright++;
        if(here<25||here>230)continue;
        sum+=Math.abs(4*here-at(1,0)-at(-1,0)-at(0,1)-at(0,-1))/4;count++;
      }
      return {creases:sum/Math.max(1,count),count,bright};
    });
  };
  const still=await creases(0),breeze=await creases(8);
  console.log('glint',JSON.stringify({still,breeze}));
  expect(still.bright).toBeGreaterThan(40);
  expect(still.count).toBeGreaterThan(200);
  expect(still.creases).toBeLessThan(8);
  expect(breeze.creases).toBeGreaterThan(15);
});
