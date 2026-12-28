// The new islands are drawn, and the scene stays within its budget of draw
// calls and triangles, in harbour, in open water and off a new island.
const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url');const path=require('node:path');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});

test('the outer islands are drawn within the frame budget',async({page})=>{
 test.setTimeout(400000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('index.html')).href);
 await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:200000});
 await page.click('#startButton');await page.waitForFunction(()=>SAILING_GAME.state.time>.2,null,{timeout:60000});
 const drawn=await page.evaluate(()=>{const s=SAILING_GAME.scene;return{
  lands:['drejoe','skaroe','aeroe','hjortoe'].filter(id=>s.coastTerrain.some(m=>m.userData.islandId===id)).length,
  lighthouse:!!s.coast.getObjectByName('Skjoldnæs Fyr')};});
 expect(drawn).toEqual({lands:4,lighthouse:true});
 for(const [name,x,y,theta,calls,triangles] of [['Faaborg',4,-150,1.5,130,360000],['open water',1500,-2300,-.68,110,140000],['Drejø',3300,-3640,2.58,110,160000]]){
  await page.evaluate(([x,y,theta])=>{SAILING_GAME.scene.setGraphicsProfile('low');SAILING_GAME.scene.setGraphicsProfile=()=>{};Object.assign(SAILING_GAME.state,{x,y,theta,vx:0,vy:0});},[x,y,theta]);
  await page.waitForTimeout(4000);
  const info=await page.evaluate(()=>{const s=SAILING_GAME.scene;s.renderer.info.autoReset=true;s.renderer.render(s.scene,s.camera);const {calls,triangles}=s.renderer.info.render;return{calls,triangles};});
  expect(info.calls,name+' draw calls '+info.calls).toBeLessThan(calls);
  expect(info.triangles,name+' triangles '+info.triangles).toBeLessThan(triangles);
 }
 expect(errors).toEqual([]);
});
