const {test,expect}=require('@playwright/test'),path=require('node:path'),{pathToFileURL}=require('node:url');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']},viewport:{width:900,height:600}});

test('a boat at two knots leaves Kelvin ripples, and one that lies still or runs fast does not',async({page})=>{
  test.setTimeout(90000);
  await page.goto(pathToFileURL(path.resolve('index.html')).href);
  await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const scene=SAILING_GAME.scene,P=SailPhysics,wake=scene.slowWake,u=wake.uniforms,out={};
    const run=(V,seconds,extra={})=>{
      for(let i=0;i<seconds*30;i++){
        const t=(wake.time??0)+1/30;wake.update({x:0,y:0,theta:0,vx:V,vy:0,heel:0,omega:0,time:t,...extra},scene);
      }
      return {hulls:u.slowWakeHulls.value,strength:wake.strength,run:u.slowWakeRun.value.toArray()};
    };
    out.still=run(0,12);out.slow=run(1.03,6);out.turning=run(1.03,1,{omega:.05});out.gliding=run(.1,1);out.stopped=run(0,14);out.fast=run(5,14);out.over=run(1.03,8,{heel:1.4});
    // The pattern itself, drawn on a plane: crests one wavelength apart astern.
    const T=THREE,target=new T.WebGLRenderTarget(512,64,{type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter}),r=scene.renderer;
    run(1.03,6);u.slowWakeAt.value[0].set(0,0,1,0);
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,vertexShader:'varying vec2 p;void main(){p=vec2(-9.-3.*uv.x,(uv.y-.5)*.4);gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:TackSlowWake.shader+'varying vec2 p;void main(){gl_FragColor=vec4(slowWake(p,vec2(0.)),0.,1.);}'})),stage=new T.Scene();quad.frustumCulled=false;stage.add(quad);
    const line=new Float32Array(512*4);r.setRenderTarget(target);r.render(stage,new T.Camera());r.readRenderTargetPixels(target,0,32,512,1,line);r.setRenderTarget(null);
    // In a turn the same crests lie along the arc she has followed.
    const arc=new Float32Array(512*4),bend=.12;u.slowWakeRun.value.w=bend;
    quad.material.fragmentShader=TackSlowWake.shader+`varying vec2 p;void main(){float round_=-p.x*${bend};vec2 at=vec2(-sin(round_),1.-cos(round_))/${bend}+vec2(sin(round_),cos(round_))*p.y;gl_FragColor=vec4(slowWake(at,vec2(0.)),0.,1.);}`;quad.material.needsUpdate=true;
    r.setRenderTarget(target);r.render(stage,new T.Camera());r.readRenderTargetPixels(target,0,32,512,1,arc);r.setRenderTarget(null);
    // The sun is spread by how steep the waves are round about. That must not
    // fall to nothing between a crest and a trough, or each would flash as a stripe.
    u.slowWakeRun.value.w=0;
    quad.material.fragmentShader=TackSlowWake.shader+'varying vec2 p;void main(){vec2 slope=slowWake(p,vec2(0.));gl_FragColor=vec4(slowWakeSteep,length(slope),0.,1.);}';quad.material.needsUpdate=true;
    const steep=new Float32Array(512*4);r.setRenderTarget(target);r.render(stage,new T.Camera());r.readRenderTargetPixels(target,0,32,512,1,steep);r.setRenderTarget(null);
    const spread=Array.from({length:512},(_,i)=>steep[i*4]);out.leastSpread=Math.min(...spread);out.mostSpread=Math.max(...spread);
    u.slowWakeRun.value.w=bend;
    out.bentApart=Math.max(...Array.from({length:512},(_,i)=>Math.abs(Math.hypot(line[i*4],line[i*4+1])-Math.hypot(arc[i*4],arc[i*4+1]))));
    const up=[];for(let i=1;i<512;i++)if(line[i*4-4]<=0&&line[i*4]>0)up.push(i/512*3);
    out.spacing=(up.at(-1)-up[0])/(up.length-1);out.steepest=Math.max(...Array.from({length:512},(_,i)=>Math.hypot(line[i*4],line[i*4+1])));
    return out;
  });
  expect(result.still.hulls).toBe(0);
  expect(result.slow.hulls).toBe(1);expect(result.slow.strength).toBeGreaterThan(.5);
  expect(Math.abs(result.turning.run[3])).toBeGreaterThan(.03);
  // They run out over some seconds when she stops, and are gone after.
  expect(result.gliding.hulls).toBe(1);expect(result.stopped.hulls).toBe(0);
  expect(result.fast.hulls).toBe(0);expect(result.over.hulls).toBe(0);
  // 2 pi V^2/g at 1.03 m/s is 0.68 metres.
  expect(result.spacing).toBeGreaterThan(.62);expect(result.spacing).toBeLessThan(.74);
  expect(result.leastSpread).toBeGreaterThan(result.mostSpread*.3);
  expect(result.mostSpread).toBeGreaterThan(.02);
  expect(result.bentApart).toBeLessThan(result.steepest*.12);
  expect(result.steepest).toBeGreaterThan(.02);expect(result.steepest).toBeLessThan(.30);
});
