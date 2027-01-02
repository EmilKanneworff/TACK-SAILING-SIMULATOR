'use strict';
// The jib sheet, the winch handle and the man at it are on the same winch, on every
// boat that has winches. The winches are the boat's own data, not her name.
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

test('the jib sheet ends at the winch with the handle on every boat with winches',async({page})=>{
 test.setTimeout(900000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(game);
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.state.time>0,null,{timeout:60000});
 // Every sailing boat is built, also those with no winches of this kind.
 const ids=await page.evaluate(()=>SailingBoats.LIST.map(c=>c.id));
 let winched=0;
 for(const id of ids){
  await page.evaluate(id=>{document.querySelector('#boatPicker [data-boat="'+id+'"]').click();
   document.querySelector('#restartButton').click();},id);
  await page.waitForFunction(id=>SAILING_GAME.state.boatId===id&&SAILING_GAME.state.time>.5,id,{timeout:60000});
  expect(errors,id).toEqual([]);
  if(!await page.evaluate(id=>Boolean(SailingBoats.get(id).winchX),id))continue;
  await page.waitForFunction(()=>SAILING_GAME.scene.winchHandles?.length,null,{timeout:60000});
  winched++;
  const found=await page.evaluate(()=>{const scene=SAILING_GAME.scene;return scene.winchHandles.map(handle=>{
   const line=scene.jibSheets[handle.side<0?0:1],at=line.geometry.attributes.position,i=at.count-1;
   return {shown:line.visible,side:handle.side,gap:Math.hypot(at.getX(i)-handle.mesh.position.x,at.getZ(i)-handle.mesh.position.z)};});});
  expect(found.map(f=>f.side).sort((a,b)=>a-b),id).toEqual([-1,1]);
  for(const f of found){expect(f.shown,id).toBe(true);expect(f.gap,id+' '+f.side).toBeLessThan(.02);}
 }
 expect(winched).toBeGreaterThan(1);
});
