const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
// The sea's own V-wake code is run on a strip along one arm of a boat running
// straight east, and how high the ridge stands there is read back.
test('a wake arm is a row of short crests that fade, not one long ridge',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const arms=await page.evaluate(()=>{
    const {scene}=SAILING_GAME,T=THREE,{VWake,shader}=TackVWake;window.requestAnimationFrame=()=>0;
    return ['rib','mahogni','sportsfisker','ferry','laser'].map(id=>{
      const model=SailPhysics.configFor(SailPhysics.createState({boatId:id,x:0,y:0,theta:0},SAILING_GAME.env)),V=id==='laser'?4:12;
      const wake=new VWake(T),at=t=>({x:-V*(100-t),y:0,forwardX:1,forwardY:0,speed:V,t,planing:0,driftX:0,driftY:0});
      const path=[];for(let t=100;t>=0;t-=.25)path.push(at(t));
      wake.lay(0,100,{actor:{model},path,state:{vx:V,vy:0},heaviness:2},{pathAt:(p,t)=>at(t)});wake.uniforms.vwHulls.value=1;
      const slope=wake.uniforms.vwShape.value[0].z,off=wake.uniforms.vwShape.value[0].w,stem=model.hullSections.at(-1)[0];
      // Each texel is a place astern, on the arm and a little either side of it.
      const N=400,M=41,from=2*model.length,to=Math.min(wake.uniforms.vwMore.value[0].w*.8,6*model.length);
      const target=new T.WebGLRenderTarget(N,M,{type:T.FloatType}),camera=new T.OrthographicCamera(-1,1,1,-1,0,1),stage=new T.Scene();
      stage.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{...wake.uniforms,time:{value:0},span:{value:new T.Vector4(from,to,off,slope)},stem:{value:stem}},
        vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`uniform float time,stem;uniform vec4 span;varying vec2 q;vec4 wavelets2(vec2 a,float b){return vec4(0.);}${shader}
          void main(){float back=mix(span.x,span.y,q.x),out_=span.z+span.w*back+(q.y-.5)*4.;vec2 shade;vec2 tilt=sharpV(vec2(stem-back,out_),.02,shade);gl_FragColor=vec4(length(tilt),0.,0.,1.);}`})));
      scene.renderer.setRenderTarget(target);scene.renderer.render(stage,camera);
      const data=new Float32Array(N*M*4);scene.renderer.readRenderTargetPixels(target,0,0,N,M,data);scene.renderer.setRenderTarget(null);target.dispose();
      const high=Array.from({length:N},(_,i)=>Math.max(...Array.from({length:M},(_,j)=>data[(j*N+i)*4])));
      const third=Math.floor(N/3),mean=a=>a.reduce((x,y)=>x+y,0)/a.length,most=Math.max(...high);
      return {id,most,quiet:high.filter(h=>h<.3*most).length/N,near:mean(high.slice(0,third)),far:mean(high.slice(-third))};
    });
  });
  console.log(JSON.stringify(arms));
  for(const arm of arms){
    expect(arm.most,arm.id).toBeGreaterThan(.05);
    // Smooth water between the crests, and lower the further off.
    expect(arm.quiet,arm.id+' gaps').toBeGreaterThan(.65);
    expect(arm.far,arm.id+' fades').toBeLessThan(.75*arm.near);
  }
});
