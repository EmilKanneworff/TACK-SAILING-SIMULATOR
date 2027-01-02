'use strict';
// The sheets with a body are on the boat one is sailing, also after changing boats,
// and the plain lines under them are hidden.
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

test('the sheets are drawn with turns and tails after changing boats',async({page})=>{
 test.setTimeout(240000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(game);
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.state.time>0,null,{timeout:60000});
 for(const id of ['yacht','laser','yacht']){
  await page.evaluate(id=>{document.querySelector('#boatPicker [data-boat="'+id+'"]').click();document.querySelector('#restartButton').click();},id);
  await page.waitForFunction(id=>SAILING_GAME.state.boatId===id&&SAILING_GAME.state.time>.5,id,{timeout:60000});
  if(id!=='yacht')continue;
  await page.waitForFunction(()=>SAILING_GAME.scene.sheetGear?.on,null,{timeout:60000});
  expect(await page.evaluate(()=>{const {sheetGear:g,hull,jibSheets,mainSheet}=SAILING_GAME.scene;
   return [g.mesh.parent===hull,g.mesh.visible,...[mainSheet,...jibSheets].map(l=>l.userData.dressed),g.jib.every(p=>p.turns>0&&p.tail>1)];})).toEqual([true,true,true,true,true,true]);
 }
 expect(errors).toEqual([]);
});
