const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
test('foam is near nothing at low speed, grows with speed and ends softly',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,sea=scene.hullWater,P=SailPhysics,out={};
    for(const [boat,speeds] of [['laser',[1,2.3,5.1]],['dinghy',[1.3,3,6.2]],['yacht',[1.5,2.7,4.2]],['ferry',[1.3,2.6,4.4]]]){
      scene.buildBoat(boat);out[boat]=speeds.map(speed=>{
        const calm={...env,boatId:boat,waveHeight:0,chop:0,waterCurrentSpeed:0},s=P.createState({boatId:boat,x:0,y:-13000,theta:0},calm);
        s.seaState=0;s.vx=speed;s.vy=0;scene.updateBoat(s,calm,0);sea.forget(scene);
        let fx;for(let i=0;i<1500;i++){s.time+=1/30;s.x+=speed/30;fx=sea.sample('local',scene,s,calm,{local:true});}
        const paths=sea.foamPaths(fx);
        scene.writeFoamRibbon(scene.wakeGeometry,paths.map(p=>p.track),s,calm,false,paths.map(p=>p.head));
        const g=scene.wakeGeometry,{position,alpha}=g.attributes;let white=0,far=0,end=0;
        const seen=[...new Set(g.index.array.slice(0,g.drawRange.count))];
        for(const i of seen)far=Math.max(far,s.x-position.getX(i));
        for(const i of seen){white=Math.max(white,alpha.getX(i));if(s.x-position.getX(i)>far*.985)end=Math.max(end,alpha.getX(i));}
        return {white,end};
      });
    }
    return out;
  });
  for(const [boat,[slow,middle,fast]] of Object.entries(result)){
    const measured=boat+JSON.stringify(result[boat]);
    expect(slow.white,measured).toBeLessThan(.12);
    expect(middle.white,measured).toBeGreaterThan(slow.white);
    expect(fast.white,measured).toBeGreaterThan(middle.white);
    expect(fast.white,measured).toBeGreaterThan(.45);
    expect(fast.end,measured).toBeLessThan(.12);
  }
  console.log(JSON.stringify(result));
});

test('the graphics card and the hull contact read the same water height',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,water=scene.hullWater,P=SailPhysics,T=THREE,out={};
    const {renderer}=scene,target=new T.WebGLRenderTarget(64,32),probe=new T.Scene(),camera=new T.Camera();
    const area={value:new T.Vector4()},pixels=new Uint8Array(64*32*4);
    const material=new T.ShaderMaterial({uniforms:{...water.uniforms,area},vertexShader:'varying vec2 at;uniform vec4 area;void main(){at=area.xy+position.xy*area.zw;gl_Position=vec4(position,1.);}',
      fragmentShader:`varying vec2 at;${SailingHullWater.waveShader}
        void main(){float h=clamp(contactWave(at).x+.5,0.,1.)*255.;gl_FragColor=vec4(floor(h)/255.,fract(h),0.,1.);}`});
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);mesh.frustumCulled=false;probe.add(mesh);
    for(const [boat,speed] of [['yacht',4],['ac72',4.1]]){
      scene.buildBoat(boat);
      const calm={...env,boatId:boat,waveHeight:0,chop:0,waterCurrentSpeed:0},s=P.createState({boatId:boat,x:0,y:-13000,theta:0},calm);
      s.seaState=0;s.vx=speed;scene.updateBoat(s,calm,0);water.forget(scene);
      const field=new SailingBoatWater.BoatWater();
      for(let i=0;i<900;i++){s.time+=1/30;s.x+=speed/30;field.advance(s,[]);water.sample('local',scene,s,calm,{local:true});}
      const view=new T.PerspectiveCamera();view.position.set(s.x,62,-s.y);water.publish(s,view);
      area.value.set(s.x-15,-s.y,30,14);
      renderer.setRenderTarget(target);renderer.render(probe,camera);renderer.readRenderTargetPixels(target,0,0,64,32,pixels);renderer.setRenderTarget(null);
      let worst=0,top=0;
      for(let j=0;j<32;j++)for(let i=0;i<64;i++){
        const x=s.x-15+((i+.5)/32-1)*30,z=-s.y+((j+.5)/16-1)*14,k=(j*64+i)*4;
        const drawn=(pixels[k]+pixels[k+1]/255)/255-.5,read=water.contactHeight(x,-z);
        worst=Math.max(worst,Math.abs(drawn-read));top=Math.max(top,Math.abs(read));
      }
      out[boat]={worst,top,waves:water.uniforms.contactWaveCount.value,field:water.uniforms.hullFieldBox.value.w};
    }
    target.dispose();material.dispose();mesh.geometry.dispose();
    return out;
  });
  console.log(JSON.stringify(result));
  for(const boat of ['yacht','ac72']){
    expect(result[boat].top).toBeGreaterThan(.05);
    expect(result[boat].worst).toBeLessThan(.006);
  }
});
