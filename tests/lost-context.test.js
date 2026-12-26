'use strict';
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

// The browser tells of a lost graphics card a little later than it happens.
// A picture drawn in between asked the dead card for shaders, and three.js
// stumbled on the empty answer (seen twice in the 60-minute stress test,
// right after a change of graphics level).
test('no picture is drawn on a graphics card that is gone, even before the browser says so',async({page})=>{
 test.setTimeout(150000);
 await page.goto(game);
 await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:90000});
 await page.click('#startButton',{force:true});
 await page.waitForFunction(()=>SAILING_GAME.state.time>1,null,{timeout:60000});
 const log=await page.evaluate(()=>new Promise(done=>{
  TackCrashLog.clear();
  // Hold the news back, as the browser does for a moment.
  const hold=e=>e.stopImmediatePropagation();
  document.getElementById('sea').addEventListener('webglcontextlost',hold,true);
  const lose=SAILING_GAME.scene.renderer.getContext().getExtension('WEBGL_lose_context');
  lose.loseContext();
  const q=document.getElementById('quality');q.value=q.value==='4'?'3':'4';q.dispatchEvent(new Event('change',{bubbles:true}));
  setTimeout(()=>{
   const seen=TackCrashLog.entries().filter(e=>e.kind==='error'||e.kind==='contained').map(e=>e.message);
   document.getElementById('sea').removeEventListener('webglcontextlost',hold,true);
   lose.restoreContext();done(seen);
  },1500);
 }));
 expect(log).toEqual([]);
 // And when the card is back, the game draws and sails again.
 await page.waitForFunction(t=>SAILING_GAME.state.time>t+1,await page.evaluate(()=>SAILING_GAME.state.time),{timeout:30000});
});
