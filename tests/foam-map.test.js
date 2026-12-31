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
test('the white water at her stern lets go in rollers, now from one side and now from the other',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(drive);
  const sides=await page.evaluate(()=>ferryRun(4.3,{then:({step,read,box})=>{
    const seen=[];for(let i=0;i<48;i++){step(15);read();seen.push([box(-10,-8,-3,-.9),box(-10,-8,.9,3)].map(side=>side[1]));}return seen;}}));
  const of=k=>sides.map(v=>v[k]),mean=v=>v.reduce((a,b)=>a+b)/v.length,[port,starboard]=[of(0),of(1)],a=mean(port),b=mean(starboard);
  const together=mean(sides.map(([x,y])=>(x-a)*(y-b)))/Math.sqrt(mean(port.map(x=>(x-a)**2))*mean(starboard.map(y=>(y-b)**2)));
  console.log(JSON.stringify({a,b,together,port:[Math.min(...port),Math.max(...port)],starboard:[Math.min(...starboard),Math.max(...starboard)]}));
  for(const side of [port,starboard]){expect(Math.max(...side)).toBeGreaterThan(.35);expect(Math.min(...side)).toBeLessThan(.5*Math.max(...side));}
  // Over a while neither side has more, and one is not the picture of the other.
  expect(Math.abs(a-b)).toBeLessThan(.3*Math.max(a,b));expect(together).toBeLessThan(.4);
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
test('the foils of a flying boat leave a narrow white line that lasts for several lengths',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,map=scene.foamMap;
    scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
    const calm={...env,boatId:'ac75',speed:9,direction:270,waveHeight:0,chop:0,gusts:0,waterCurrentSpeed:0,shelter:false};
    const beam=(90-270+110)*Math.PI/180,s=P.createState({boatId:'ac75',x:0,y:-13000,theta:beam,vx:14*Math.cos(beam),vy:14*Math.sin(beam),sheet:.6},calm);
    scene.lastTime=-1;sea.actors.clear();
    const show=()=>scene.update(s,calm,{marks:[]},1/30,{quality:'high',cameraMode:0});
    for(let i=0;i<30*9;i++){P.step(s,calm,1/60);P.step(s,calm,1/60);show();}
    const fx=[...sea.actors.values()].find(f=>f.local),raw=new Uint16Array(map.size*map.size*4),half=THREE.DataUtils.fromHalfFloat;
    scene.renderer.readRenderTargetPixels(map.target,0,0,map.size,map.size,raw);
    const at=(x,y)=>{const qx=x-map.drift.x,qz=-y-map.drift.z,i=Math.floor((qx/map.width-Math.floor(qx/map.width))*map.size),j=Math.floor((qz/map.width-Math.floor(qz/map.width))*map.size),out=[0,0,0,0];
      for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(let c=0;c<4;c++)out[c]=Math.max(out[c],half(raw[(((j+a+map.size)%map.size)*map.size+(i+b+map.size)%map.size)*4+c]));return out;};
    // The line is drawn on its own ribbon: read its whiteness and width near the foils and far astern.
    const G=scene.foilWakeMesh.geometry,{capacity:n,rails,counts}=G.userData,pa=G.attributes.position.array,aa=G.attributes.alpha.array,L=scene.model.length;
    let near=0,far=0,widest=0;
    for(let side=0;side<counts.length;side++)for(let i=0;i<counts[side];i++){
      const a=(side*n+i)*rails,b=a+rails-1,m=a+(rails>>1),d=Math.hypot(pa[m*3]-s.x,-pa[m*3+2]-s.y);
      if(d<L){near=Math.max(near,aa[m]);widest=Math.max(widest,Math.hypot(pa[a*3]-pa[b*3],pa[a*3+2]-pa[b*3+2]));}
      if(d>3*L)far=Math.max(far,aa[m]);
    }
    return {speed:Math.hypot(s.vx,s.vy),heave:s.heave,near,far,widest,
      under:at(s.x+.3*L*Math.cos(s.theta),s.y+.3*L*Math.sin(s.theta)),ribbon:scene.foilWakeMesh.visible,hull:scene.wakeMesh.visible};
  });
  console.log(JSON.stringify(result));
  expect(result.speed).toBeGreaterThan(6);
  expect(result.near,'white where the arm cuts the water').toBeGreaterThan(.4);expect(result.far,'still there three lengths astern').toBeGreaterThan(.05);
  expect(result.widest,'narrow like the foil arm near the boat, not the width of a hull wake').toBeLessThan(.8);
  expect(result.under[0],'ahead of the foils the water is untouched').toBe(0);
  expect(result.ribbon).toBe(true);
});
test('a racing boat driven hard leaves the water from her bow as two white arms, and none when she only sails along',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,map=scene.foamMap;
    scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
    const run=(speed,quality='high')=>{
      const calm={...env,boatId:'dinghy',speed:0,waveHeight:0,chop:0,gusts:0,waterCurrentSpeed:0},s=P.createState({boatId:'dinghy',x:0,y:-13000,theta:0},calm);
      s.seaState=0;s.waterX=s.waterY=0;s.vx=speed;s.vy=0;scene.lastTime=-1;sea.actors.clear();scene.bowRoller.clear();map.min=null;
      // The water the hull sails in, which the simulation steps in the game.
      const field=new SailingBoatWater.BoatWater();
      for(let i=0;i<30*5;i++){s.time+=1/30;s.x+=speed/30;field.advance(s,[]);scene.update(s,calm,{marks:[]},1/30,{quality,cameraMode:0});}
      if(!scene.waterUniforms.foamFrame.value.w)return {drawn:false,ribbon:scene.wakeMesh.visible};
      const raw=new Uint16Array(map.size*map.size*4),half=THREE.DataUtils.fromHalfFloat,d=map.width/map.size;
      scene.renderer.readRenderTargetPixels(map.target,0,0,map.size,map.size,raw);
      const box=(x0,x1,z0,z1)=>{let top=0;for(let x=x0;x<=x1;x+=d)for(let z=z0;z<=z1;z+=d){const qx=s.x+x-map.drift.x,qz=-s.y+z-map.drift.z,i=Math.floor((qx/map.width-Math.floor(qx/map.width))*map.size),j=Math.floor((qz/map.width-Math.floor(qz/map.width))*map.size);top=Math.max(top,half(raw[(j*map.size+i)*4]));}return top;};
      return {drawn:true,ribbon:scene.wakeMesh.visible,port:box(-6,-1,-3.4,-1.8),starboard:box(-6,-1,1.8,3.4),ahead:box(5.5,8,-3,3),beyond:box(-6,4,6,9)};
    };
    return {hard:run(7.5),easy:run(2.4),low:run(7.5,'low')};
  });
  console.log(JSON.stringify(result));
  expect(result.hard.drawn).toBe(true);
  for(const side of ['port','starboard'])expect(result.hard[side],side).toBeGreaterThan(.3);
  expect(Math.abs(result.hard.port-result.hard.starboard)).toBeLessThan(.25);
  expect(result.hard.ahead).toBe(0);expect(result.hard.beyond).toBeLessThan(.01);
  // The foam astern lies in the same picture, so the ribbon is put away; the lowest settings keep it.
  expect(result.hard.ribbon).toBe(false);expect(result.easy.ribbon).toBe(false);
  for(const side of ['port','starboard'])expect(result.easy[side],`easy ${side}`).toBeLessThan(.01);
  expect(result.easy.ahead).toBe(0);expect(result.easy.beyond).toBe(0);
  expect(result.low).toEqual({drawn:false,ribbon:true});
});
test('a Laser at speed leaves a flat, narrow trail and no white hills',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,map=scene.foamMap;
    scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
    const calm={...env,boatId:'laser',speed:0,waveHeight:0,chop:0,gusts:0,waterCurrentSpeed:0},s=P.createState({boatId:'laser',x:0,y:-13000,theta:0},calm);
    s.seaState=0;s.waterX=s.waterY=0;s.vx=4.2;s.vy=0;scene.lastTime=-1;sea.actors.clear();map.min=null;let roll=0;
    for(let i=0;i<30*6;i++){s.time+=1/30;s.x+=4.2/30;scene.update(s,calm,{marks:[]},1/30,{quality:'high',cameraMode:0});
      const g=scene.bowRoller.mesh.geometry;if(g.drawRange.count)for(let k=0;k<g.drawRange.count;k++)roll=Math.max(roll,g.attributes.position.getY(g.index.getX(k)));}
    const raw=new Uint16Array(map.size*map.size*4),d=map.width/map.size;scene.renderer.readRenderTargetPixels(map.target,0,0,map.size,map.size,raw);
    // How wide the white lies four metres behind her: the trail itself, and with
    // it the two thin lines where the drops from her sides came down.
    let wide=0,white=0,most=0;for(let z=-6;z<=6;z+=d){let here=0;for(let x=-7;x<=-5;x+=d){const qx=s.x+x-map.drift.x,qz=-s.y+z-map.drift.z,i=Math.floor((qx/map.width-Math.floor(qx/map.width))*map.size),j=Math.floor((qz/map.width-Math.floor(qz/map.width))*map.size),k=(j*map.size+i)*4;here=Math.max(here,THREE.DataUtils.fromHalfFloat(raw[k]),THREE.DataUtils.fromHalfFloat(raw[k+1]));}if(here>.08)wide+=d;if(here>.25)white+=d;most=Math.max(most,here);}
    return {wide,white,most,roll,beam:scene.model.beam};
  });
  console.log(JSON.stringify(result));
  expect(result.most).toBeGreaterThan(.1);
  expect(result.white).toBeLessThan(2*result.beam);expect(result.white).toBeGreaterThan(.4*result.beam);
  expect(result.wide).toBeLessThan(3.2*result.beam);
  expect(result.roll,'the roll beside her is lower than her freeboard').toBeLessThan(.25);
});
test('the foam of a breaking wave stays where it fell while the wave runs on',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,map=scene.foamMap;
    scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
    const run=(speed,quality='high')=>{
      const windy={...env,boatId:'laser',speed,direction:270,waveHeight:.6,chop:.6,gusts:0,waterCurrentSpeed:0,shelter:false},s=P.createState({boatId:'laser',x:0,y:-13000,theta:0,time:500},windy);
      SailingWeather.initialize(s,windy);scene.lastTime=-1;sea.actors.clear();map.min=null;
      const sail=seconds=>{for(let i=0;i<30*seconds;i++){s.time+=1/30;scene.update(s,windy,{marks:[]},1/30,{quality,cameraMode:0});}};
      const old=()=>{const n=map.size,raw=new Uint16Array(n*n*4);scene.renderer.readRenderTargetPixels(map.target,0,0,n,n,raw);return Float32Array.from({length:n*n},(_,i)=>THREE.DataUtils.fromHalfFloat(raw[i*4+1]));};
      sail(12);if(!scene.waterUniforms.foamFrame.value.w)return {drawn:false};
      const a=old();sail(1);const b=old();let white=0,stays=0;
      a.forEach((x,i)=>{if(x>.15){white++;if(b[i]>.6*x)stays++;}});
      return {drawn:true,share:white/a.length,stays:stays/Math.max(1,white)};
    };
    return {fresh:run(9.5),light:run(4),low:run(9.5,'low')};
  });
  console.log(JSON.stringify(result));
  expect(result.fresh.drawn).toBe(true);
  expect(result.fresh.share).toBeGreaterThan(.01);expect(result.fresh.share).toBeLessThan(.25);
  expect(result.fresh.stays).toBeGreaterThan(.9);
  expect(result.light).toEqual({drawn:true,share:0,stays:0});expect(result.low).toEqual({drawn:false});
});
test('a trail that runs out of the picture does not turn up ahead of the boat',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,sea=scene.hullWater,map=scene.foamMap;
    scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
    const calm={...env,boatId:'rib',speed:0,waveHeight:0,chop:0,gusts:0,waterCurrentSpeed:0},s=TackSimulation.createBoat('rib',{x:0,y:-13000,theta:0,vx:22,vy:0},calm);
    s.seaState=0;s.waterX=s.waterY=0;s.motor={...s.motor,throttle:1};scene.lastTime=-1;sea.actors.clear();map.min=null;
    for(let i=0;i<30*12;i++){s.time+=1/30;s.x+=22/30;scene.update(s,calm,{marks:[]},1/30,{quality:'high',cameraMode:0});}
    const n=map.size,raw=new Uint16Array(n*n*4),half=THREE.DataUtils.fromHalfFloat,d=map.width/n;scene.renderer.readRenderTargetPixels(map.target,0,0,n,n,raw);
    const box=(x0,x1)=>{let top=0;for(let x=x0;x<=x1;x+=d)for(let z=-6;z<=6;z+=d){const qx=s.x+x-map.drift.x,qz=-s.y+z-map.drift.z,i=Math.floor((qx/map.width-Math.floor(qx/map.width))*n),j=Math.floor((qz/map.width-Math.floor(qz/map.width))*n);for(let c=0;c<4;c++)top=Math.max(top,half(raw[(j*n+i)*4+c]));}return top;};
    return {astern:box(-30,-8),ahead:box(8,map.width*.19)};
  });
  console.log(JSON.stringify(result));
  expect(result.astern).toBeGreaterThan(.2);expect(result.ahead).toBe(0);
});
test('a gale gathers the old foam in streaks along the wind, a fresh breeze does not',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,map=scene.foamMap;
    scene.render=()=>{};sea.reflect=()=>{};window.requestAnimationFrame=()=>0;
    return [9.5,17].map(speed=>{
      // The wind blows from west to east, along the rows of the picture.
      const windy={...env,boatId:'laser',speed,direction:270,waveHeight:1,chop:.6,gusts:0,waterCurrentSpeed:0,shelter:false},s=P.createState({boatId:'laser',x:0,y:-13000,theta:0,time:500},windy);
      SailingWeather.initialize(s,windy);scene.lastTime=-1;sea.actors.clear();map.min=null;
      const n=map.size||512,frame=()=>{s.time+=1/30;scene.update(s,windy,{marks:[]},1/30,{quality:'high',cameraMode:0});};
      const read=()=>{const n=map.size,raw=new Uint16Array(n*n*4);scene.renderer.readRenderTargetPixels(map.target,0,0,n,n,raw);return Float32Array.from({length:n*n},(_,i)=>THREE.DataUtils.fromHalfFloat(raw[i*4+1]));};
      frame();frame();const first=read();for(let i=0;i<30*20;i++)frame();
      const y=read(),mean=y.reduce((a,b)=>a+b,0)/y.length,lag=m=>Math.round(m/(map.width/n));
      const alike=(di,dj)=>{let sum=0,all=0;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=y[j*n+i]-mean,b=y[(j+dj)%n*n+(i+di)%n]-mean;sum+=a*b;all+=a*a;}return sum/all;};
      return {speed,along:alike(lag(4),0),across:alike(0,lag(1.3)),atOnce:first.filter(x=>x>.1).length/first.length,later:y.filter(x=>x>.1).length/y.length,rows:map.uniforms.foamRows.value};
    });
  });
  console.log(JSON.stringify(result));
  const [breeze,gale]=result;
  expect(breeze.rows).toBe(0);expect(gale.rows).toBe(1);
  // Four metres along the wind the foam is more alike than a good metre across it.
  expect(gale.along/gale.across).toBeGreaterThan(2*breeze.along/breeze.across);
  // New water has foam on it from the first moment, about as much as later on.
  expect(gale.atOnce).toBeGreaterThan(.4*gale.later);expect(gale.atOnce).toBeLessThan(2.5*gale.later);
});
test('a hull in the air wipes no foam off the water below her',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(drive);
  const run=await page.evaluate(()=>ferryRun(4.3,{then:({s,step,read,map})=>{
    const hull=map.uniforms&&map.shared.hullSize.value;step(2);const down=[hull.x,hull.y];
    s.airborne=true;step(2);return {down,up:[hull.x,hull.y]};}}));
  expect(run.down[1]).toBeGreaterThan(run.down[0]);
  expect(run.up).toEqual([0,0]);
});
