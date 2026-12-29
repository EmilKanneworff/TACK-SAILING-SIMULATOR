'use strict';
const {introOption}=require('../scripts/browser-setup.cjs');
const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
// The game itself builds a barer boat than the simulation tests do. A value
// that is missing in the very first step can turn into NaN and stop the game.
for(const boat of ['laser','dinghy','yacht','ac75','ac72','ferry','rib','jetski','mahogni','windsurfer','skiff','29er','longship','gummi','minijet','optimist','speedboat','folkboat'])test(`${boat} sails on from the menu with sound numbers`,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const difficulty of ['easy','hard']){
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  await page.evaluate(d=>{const s=JSON.parse(localStorage.getItem('fri-vind.settings.v3')||'{}');s.personal={...s.personal,difficulty:d,quality:'minimum',volume:0};localStorage.setItem('fri-vind.settings.v3',JSON.stringify(s));},difficulty);
  await page.reload();await page.waitForFunction(()=>window.SAILING_GAME);
  await (await introOption(page,'#introBoat')).selectOption(boat);
  await page.click('#startButton');
  await page.waitForFunction(()=>SAILING_GAME.state.time>.5);
  const bad=await page.evaluate(()=>{
   const out=[],walk=(o,name,depth)=>{for(const key in o){const v=o[key];if(typeof v==='number'){if(Number.isNaN(v))out.push(name+key);}else if(v&&typeof v==='object'&&depth<3&&!ArrayBuffer.isView(v))walk(v,name+key+'.',depth+1);}};
   walk(SAILING_GAME.state,'',0);return out;
  });
  expect(bad,difficulty).toEqual([]);
 }
 expect(errors).toEqual([]);
});
