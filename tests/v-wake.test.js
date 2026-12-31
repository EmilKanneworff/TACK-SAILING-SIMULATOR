const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});

// The arm of the V, drawn alone for boats of four lengths: across the picture
// metres astern, up and down metres from where a ruled arm would lie. Far back
// it must wind and break, never run as one straight, even line.
test('far behind her the arm of the V is no ruled line',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.TackVWake&&window.THREE);
  const arms=await page.evaluate(()=>{
    const T=THREE,W=256,H=128,renderer=new T.WebGLRenderer(),target=new T.WebGLRenderTarget(W,H,{type:T.FloatType});
    return [4.2,7.6,12.5,40].map(length=>{
      const thin=Math.min(.8,.11+.035*length),slope=.21,wave=Math.min(3,.7+.34*length),reach=Math.max(45,9*length),from=Math.max(22,3*length),to=from+40;
      const u=new TackVWake.VWake(T).uniforms;u.vwHulls.value=1;
      u.vwBox.value[0].set(0,0,1e4,0);u.vwPath.value[0].set(0,0,0,.3);u.vwPath.value[1].set(1,0,reach*3,.3);
      u.vwShape.value[0].set(wave,thin,slope,0);u.vwMore.value[0].set(length,.9,.3,reach*3);
      const material=new T.ShaderMaterial({uniforms:{...u,time:{value:0}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`uniform float time;vec4 wavelets2(vec2 p,float s){return vec4(0.);}${TackVWake.shader}
          void main(){float back=mix(${from.toFixed(1)},${to.toFixed(1)},gl_FragCoord.x/${W}.),off=(gl_FragCoord.y/${H}.-.5)*8.;
            vec2 shade;sharpV(vec2(back,${slope}*back+off),.05,shade);gl_FragColor=vec4(max(shade.x,0.),0.,0.,1.);}`});
      const scene=new T.Scene();scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
      renderer.setRenderTarget(target);renderer.render(scene,new T.Camera());
      const px=new Float32Array(W*H*4);renderer.readRenderTargetPixels(target,0,0,W,H,px);
      const crest=[],at=[];
      for(let x=0;x<W;x++){let best=0,y0=0;for(let y=0;y<H;y++)if(px[(y*W+x)*4]>best){best=px[(y*W+x)*4];y0=y;}crest.push(best);if(best>.02)at.push((y0/H-.5)*8);}
      const mean=a=>a.reduce((s,v)=>s+v,0)/a.length,spread=a=>Math.sqrt(mean(a.map(v=>(v-mean(a))**2)));
      return {length,height:mean(crest),uneven:spread(crest)/mean(crest),winds:spread(at)};
    });
  });
  console.log(JSON.stringify(arms,(k,v)=>typeof v==='number'?+v.toFixed(3):v));
  for(const arm of arms){
    expect(arm.height,`${arm.length} m: still there`).toBeGreaterThan(.01);
    expect(arm.uneven,`${arm.length} m: broken`).toBeGreaterThan(.25);
    expect(arm.winds,`${arm.length} m: winding`).toBeGreaterThan(.25);
  }
});
