const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
// A sea that does not link draws nothing and stops the game where it stands.
test('every sea links: plain, with a race, with a flying craft\'s wash, and both',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const bad=await page.evaluate(()=>{
    const {scene}=SAILING_GAME,r=scene.renderer,gl=r.getContext();scene.seaTried=true;
    for(const rotor of [false,true])for(const race of [false,true]){scene.seaWithRotor(rotor);scene.chooseSea(race);r.compile(scene.scene,scene.camera);r.render(scene.scene,scene.camera);}
    return r.info.programs.filter(p=>!gl.getProgramParameter(p.program,gl.LINK_STATUS)).map(p=>(gl.getAttachedShaders(p.program)||[]).map(x=>gl.getShaderInfoLog(x)).join(' ').slice(0,400));
  });
  expect(bad).toEqual([]);
});
