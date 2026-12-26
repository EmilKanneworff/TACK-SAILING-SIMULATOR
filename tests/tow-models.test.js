'use strict';
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

// Each change between the RIB and the jet ski on land used to put one more
// pickup, trailer and two ropes in the harbour, never taken away.
test('changing between boats on trailers keeps one pickup and one trailer',async({page})=>{
 test.setTimeout(150000);
 await page.goto(game);
 await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:90000});
 await page.click('#startButton',{force:true});
 await page.waitForFunction(()=>SAILING_GAME.state.time>.5,null,{timeout:60000});
 const count=()=>page.evaluate(()=>{const n={pickup:0,trailer:0,line:0};SAILING_GAME.scene.scene.traverse(o=>{if(o.name==='pickup')n.pickup++;if(o.name==='trailer')n.trailer++;if(o.name==='mooring-line'&&o.parent===SAILING_GAME.scene.scene)n.line++;});return {...n,geometries:SAILING_GAME.scene.renderer.info.memory.geometries,textures:SAILING_GAME.scene.renderer.info.memory.textures};});
 let first=null;
 for(let i=0;i<6;i++){
  await page.evaluate(boat=>{document.querySelector(`[data-boat="${boat}"]`).click();const l=document.getElementById('introLaunch');l.value='land';l.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('sea').dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR',key:'r',bubbles:true}));},i%2?'jetski':'rib');
  await page.waitForFunction(()=>!!SAILING_GAME.state.tow,null,{timeout:20000});
  await page.waitForTimeout(600);
  if(i===1)first=await count();
 }
 const last=await count();
 expect(last.pickup).toBe(1);
 expect(last.trailer).toBe(1);
 expect(last.line).toBe(2);
 expect(last.geometries).toBeLessThan(first.geometries+40);
 expect(last.textures).toBeLessThan(first.textures+4);
});
