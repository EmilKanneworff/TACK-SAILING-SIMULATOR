'use strict';
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

// On a slow processor each physics step may take longer than the time it
// covers. The game must then sail a little slower, not fall ever further
// behind and race to catch up when the machine is free again.
test('a processor too slow for the physics never leaves more than a second to catch up',async({page})=>{
 test.setTimeout(150000);
 await page.goto(game);
 await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:90000});
 await page.click('#startButton',{force:true});
 await page.waitForFunction(()=>SAILING_GAME.state.time>1,null,{timeout:60000});
 const worst=await page.evaluate(()=>new Promise(done=>{
  const Sim=globalThis.TackSimulation,step=Sim.stepBoat;let worst=0;
  Sim.stepBoat=function(...a){const until=performance.now()+20;while(performance.now()<until);return step.apply(this,a);};
  const watch=setInterval(()=>{worst=Math.max(worst,SAILING_GAME.simulationDebt);},50);
  setTimeout(()=>{Sim.stepBoat=step;clearInterval(watch);done(worst);},8000);
 }));
 expect(worst).toBeGreaterThan(.1);
 expect(worst).toBeLessThanOrEqual(1.05);
 await page.waitForTimeout(1500);
 expect(await page.evaluate(()=>SAILING_GAME.simulationDebt)).toBeLessThan(.2);
 expect(await page.evaluate(()=>[SAILING_GAME.state.x,SAILING_GAME.state.vx].every(Number.isFinite))).toBe(true);
});
