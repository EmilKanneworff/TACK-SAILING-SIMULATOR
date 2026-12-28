const {test,expect}=require('@playwright/test'),path=require('node:path'),{pathToFileURL}=require('node:url');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']},viewport:{width:900,height:600}});

test('a boat at two knots leaves Kelvin ripples, and one that lies still or runs fast does not',async({page})=>{
  test.setTimeout(90000);
  await page.goto(pathToFileURL(path.resolve('index.html')).href);
  await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const scene=SAILING_GAME.scene,P=SailPhysics,wake=scene.slowWake,u=wake.uniforms,out={};
    let at=0;
    const run=(V,seconds,extra={})=>{
      for(let i=0;i<seconds*30;i++){
        const t=(wake.time??0)+1/30;at+=V/30;wake.update({x:at,y:0,theta:0,vx:V,vy:0,heel:0,omega:0,time:t,...extra},scene);
      }
      return {hulls:u.slowWakeHulls.value,strength:wake.strength};
    };
    out.still=run(0,12);out.slow=run(1.03,6);out.gliding=run(.1,1);out.stopped=run(0,60);out.fast=run(5,60);out.over=run(1.03,8,{heel:1.4});
    // The pattern itself, along a line on the water.
    const T=THREE,target=new T.WebGLRenderTarget(1024,4,{type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter}),r=scene.renderer;
    const material=new T.ShaderMaterial({uniforms:{...u,span:{value:new T.Vector3()}},vertexShader:'uniform vec3 span;varying vec2 p;void main(){p=vec2(mix(span.x,span.y,uv.x),span.z+(uv.y-.5)*.02);gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:TackSlowWake.shader+'varying vec2 p;void main(){vec2 slope=slowWake(p,vec2(0.));gl_FragColor=vec4(slope,slowWakeSteep,1.);}'});
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),material),stage=new T.Scene();quad.frustumCulled=false;stage.add(quad);
    const draw=(from,to,z=0)=>{material.uniforms.span.value.set(from,to,z);const line=new Float32Array(1024*4);r.setRenderTarget(target);r.render(stage,new T.Camera());r.readRenderTargetPixels(target,0,2,1024,1,line);r.setRenderTarget(null);return line;};
    const stem=scene.model.hullSections?.at(-1)?.[0]??scene.model.length*.46,V=1.03;
    // She starts from rest at nought. Where the front of the pattern stands on
    // the water: where it has half the height it would have had, had she
    // always been under way.
    const front=seconds=>{
      wake.clear();at=0;run(0,1);run(V,seconds);
      const length=V*seconds+stem+scene.model.length+2,from=-scene.model.length-2,made=draw(from,from+length);
      const then=u.slowWakeThen.value.map(v=>v.clone());u.slowWakeThen.value.forEach(v=>v.set(1,1,1,1));
      const track=u.slowWakeTrack.value,count=u.slowWakeCount.value,last=track[count-1].clone(),first=track[count-1];
      // The same track, made longer astern.
      first.set(first.x-60,first.y,first.z+60/first.w,first.w);u.slowWakeBox.value.x-=60;
      const steady=draw(from,from+length);first.copy(last);u.slowWakeThen.value.forEach((v,i)=>v.copy(then[i]));
      for(let i=0;i<1024;i++){const x=from+(i+.5)/1024*length,ago=V*seconds+stem-x;
        if(ago<V*seconds&&steady[i*4+2]>1e-4&&made[i*4+2]>.5*steady[i*4+2])return x;}
      return null;
    };
    const early=front(10),late=front(24);out.front=(late-early)/14;out.group=V/2;
    // Just after she starts nothing stands far from her.
    wake.clear();at=0;run(0,1);run(V,4);
    out.far=Math.max(...[1.5,3,5].map(z=>{const line=draw(-30,30,z);return Math.max(...Array.from({length:1024},(_,i)=>{const x=-30+(i+.5)/1024*60;return Math.hypot(x-stem,z)>V*4+1.5&&x>-scene.model.length?line[i*4+2]:0;}));}));
    // The pattern of a steady run.
    wake.clear();at=0;run(V,30);
    const nose=at+stem,line=draw(nose-12,nose-9),up=[];for(let i=1;i<1024;i++)if(line[i*4-4]<=0&&line[i*4]>0)up.push(i/1024*3);
    out.spacing=(up.at(-1)-up[0])/(up.length-1);out.steepest=Math.max(...Array.from({length:1024},(_,i)=>Math.hypot(line[i*4],line[i*4+1])));
    const spread=Array.from({length:1024},(_,i)=>line[i*4+2]);out.leastSpread=Math.min(...spread);out.mostSpread=Math.max(...spread);
    return out;
  });
  expect(result.still.hulls).toBe(0);
  expect(result.slow.hulls).toBe(1);expect(result.slow.strength).toBeGreaterThan(.5);
  // They run out over some seconds when she stops, and are gone after.
  expect(result.gliding.hulls).toBe(1);expect(result.stopped.hulls).toBe(0);
  expect(result.fast.hulls).toBe(0);expect(result.over.hulls).toBe(0);
  // 2 pi V^2/g at 1.03 m/s is 0.68 metres.
  expect(result.spacing).toBeGreaterThan(.62);expect(result.spacing).toBeLessThan(.74);
  expect(result.leastSpread).toBeGreaterThan(result.mostSpread*.3);
  expect(result.mostSpread).toBeGreaterThan(.02);
  // The front of the pattern travels at the group speed of its waves, and
  // nothing stands far from a boat that has only just got under way.
  expect(result.front).toBeGreaterThan(result.group*.8);expect(result.front).toBeLessThan(result.group*1.2);
  expect(result.far).toBeLessThan(.005);
  expect(result.steepest).toBeGreaterThan(.02);expect(result.steepest).toBeLessThan(.30);
});
