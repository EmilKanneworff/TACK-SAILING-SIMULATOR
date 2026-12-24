const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
// Drives the ferry over flat water and reads the picture of foam behind her.
const drive=()=>{
  const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,map=scene.foamMap;
  scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
  window.ferryRun=(speed,{seconds=12,current=0,quality='high',then}={})=>{
    const calm={...env,boatId:'ferry',speed:0,waveHeight:0,chop:0,waterCurrentSpeed:0},s=P.createState({boatId:'ferry',x:0,y:-13000,theta:0},calm);
    s.seaState=0;s.waterX=0;s.waterY=current;s.vx=speed;s.vy=current;scene.lastTime=-1;sea.actors.clear();
    const step=(n,go=speed)=>{for(let i=0;i<n;i++){s.time+=1/30;s.vx=go;s.x+=go/30;s.y+=current/30;scene.update(s,calm,{marks:[]},1/30,{quality,cameraMode:0});}};
    step(Math.round(seconds*30));
    const raw=new Uint16Array(map.size*map.size*4),half=THREE.DataUtils.fromHalfFloat;
    const read=()=>map.on&&map.target&&scene.renderer.readRenderTargetPixels(map.target,0,0,map.size,map.size,raw);
    // The highest of each channel within a box given in metres from the ship.
    const box=(x0,x1,z0,z1,from=s)=>{const out=[0,0,0,0],d=map.width/map.size;
      for(let x=x0;x<=x1;x+=d)for(let z=z0;z<=z1;z+=d){const qx=from.x+x-map.drift.x,qz=-from.y+z-map.drift.z,i=Math.floor((qx/map.width-Math.floor(qx/map.width))*map.size),j=Math.floor((qz/map.width-Math.floor(qz/map.width))*map.size);
        for(let c=0;c<4;c++)out[c]=Math.max(out[c],half(raw[(j*map.size+i)*4+c]));}return out;};
    read();return then?then({s,step,read,box,map,scene}):{bow:box(4.4,6.2,-1.6,1.6),side:box(-1,1,1.9,2.6),stern:box(-9,-6.6,-2.2,2.2),far:box(-34,-28,-2.6,2.6),inside:box(-5,3,-1.2,1.2),beside:box(-20,0,7,12)};
  };
};
test('the ferry leaves foam at stem, side and stern, more the faster she goes',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(drive);
  const [slow,middle,fast]=await page.evaluate(()=>[1.2,2.6,4.3].map(v=>ferryRun(v)));
  console.log(JSON.stringify({slow,middle,fast},(k,v)=>typeof v==='number'?+v.toFixed(2):v));
  for(const place of ['bow','stern']){
    expect(slow[place][0],place).toBeLessThan(.12);
    expect(fast[place][0],place).toBeGreaterThan(middle[place][0]);
    expect(fast[place][0],place).toBeGreaterThan(.6);
  }
  expect(fast.side[1]).toBeGreaterThan(.08);
  // Behind her the white has gone and the threads and the churned water remain.
  expect(fast.far[0]).toBeLessThan(.1);expect(fast.far[1]).toBeGreaterThan(.15);expect(fast.far[1]).toBeLessThan(fast.stern[1]);expect(fast.far[2]).toBeGreaterThan(.1);
  for(const run of [slow,middle,fast]){
    for(const c of [0,1,2])expect(run.inside[c],'under the hull').toBe(0);
    expect(run.beside,'clear water beside her').toEqual([0,0,0,0]);
  }
});
test('foam stays in the water where it was made, drifts with the current and fades',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(drive);
  const result=await page.evaluate(()=>ferryRun(4,{current:.5,then:({s,step,read,box,map})=>{
    const mark={x:s.x,y:s.y},was=box(-10,-7,-2.2,2.2,mark);
    // Two seconds on she is eight metres further, and the water has moved one.
    step(60);read();const moved={x:mark.x,y:mark.y+.5*2},now=box(-10,-7,-2.2,2.2,moved);
    // She stops. In the time it takes the foam to fade nothing new is made.
    step(30*25,0);read();const later=box(-10,-7,-2.2,2.2,{x:mark.x,y:mark.y+.5*27});
    return {was,now,later,drift:map.drift,time:s.time};
  }}));
  console.log(JSON.stringify(result));
  expect(result.now[1]).toBeGreaterThan(.6*result.was[1]);expect(result.now[1]).toBeLessThanOrEqual(result.was[1]*1.01);
  expect(result.later[1]).toBeLessThan(.35*result.was[1]);expect(result.later[0]).toBeLessThan(.02);
  expect(-result.drift.z).toBeCloseTo(.5*(result.time-0),0);
});
test('the picture follows the quality setting, and without it the old foam is back',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(drive);
  const result=await page.evaluate(()=>['low','balanced','high','ultra','minimum'].map(quality=>ferryRun(4,{quality,seconds:6,then:({box,map,scene})=>
    ({quality,size:map.on?map.size:0,stern:map.on?box(-9,-6.6,-2.2,2.2)[0]:null,ribbon:scene.wakeMesh.visible,contact:scene.contactFoam.material.visible,frame:scene.waterUniforms.foamFrame.value.w})})));
  console.log(JSON.stringify(result));
  expect(result.map(r=>r.size)).toEqual([256,384,512,1024,0]);
  for(const r of result.slice(0,4)){expect(r.stern,r.quality).toBeGreaterThan(.5);expect([r.ribbon,r.contact,r.frame]).toEqual([false,false,1]);}
  expect([result[4].ribbon,result[4].contact,result[4].frame]).toEqual([true,true,0]);
});
