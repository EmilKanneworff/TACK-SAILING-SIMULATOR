'use strict';
// The sheet a new boat starts with comes from her card, or from her ballast
// keel: never from a list of boats in the game.
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

test('keelboats and the Optimist start with the sheet 45 % home, the Hobie with 30 %',async({page})=>{
 await page.goto(game);
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.state.time>0);
 const want={dinghy:'45',yacht:'45',folkboat:'45','12metre':'45',longship:'45',optimist:'45',hobie16:'30',laser:null,skiff:null,'29er':null};
 for(const [boatId,share] of Object.entries(want)){
  await page.evaluate(id=>{document.querySelector('#boatPicker [data-boat="'+id+'"]').click();
   document.querySelector('#restartButton').click();},boatId);
  await page.waitForFunction(id=>SAILING_GAME.state.boatId===id,boatId);
  const dial=Number(await page.locator('#sheetControl').inputValue());
  if(share)expect(dial,boatId).toBeCloseTo(Number(share),0);
  else expect(dial,boatId).toBeLessThan(10);
 }
});
