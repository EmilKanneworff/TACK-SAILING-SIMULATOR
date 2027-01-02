'use strict';
// Changes that stood the picture still on a slow computer.
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

async function sail(page){
 await page.goto(game);
 await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:90000});
 await page.click('#startButton',{force:true});
 await page.waitForFunction(()=>SAILING_GAME.state.time>.5,null,{timeout:60000});
}

// The pickup was built in the one picture in which one started with her.
test('the pickup is made ready while one sails, in small steps, and is the one used',async({page})=>{
 test.setTimeout(240000);
 await sail(page);
 await page.waitForFunction(()=>TackLaunch.now.made?.done,null,{timeout:150000});
 expect(await page.evaluate(()=>{const making=TackTow.carMaking(SAILING_GAME.scene.T);let steps=0;while(!making.next().done)steps++;return steps;})).toBeGreaterThan(30);
 await page.evaluate(()=>{document.querySelector('[data-boat="rib"]').click();const l=document.getElementById('introLaunch');l.value='land';l.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#restartButton').click();});
 await page.waitForFunction(()=>!!SAILING_GAME.state.tow,null,{timeout:30000});
 await page.waitForFunction(()=>TackLaunch.now.models,null,{timeout:30000});
 expect(await page.evaluate(()=>TackLaunch.now.models.car===TackLaunch.now.made.car&&TackLaunch.now.made.car.group.parent===SAILING_GAME.scene.scene)).toBe(true);
});

// The trim picture asked for the wind of the new bearing before the map of it
// was made, and made it on the spot.
test('the trim picture is drawn in the wind the boat has now, also just after it is changed',async({page})=>{
 test.setTimeout(150000);
 await page.setViewportSize({width:1366,height:768});
 await sail(page);
 const seen=await page.evaluate(()=>new Promise(done=>{
  const proto=TackHelmView.prototype,update=proto.update,off=[];
  proto.update=function(state,env,more){if(state.windClimate)off.push(Math.abs(env.direction-state.windClimate.direction));return update.call(this,state,env,more);};
  SAILING_GAME.env.direction=(SAILING_GAME.env.direction+150)%360;
  setTimeout(()=>{proto.update=update;done(off);},3000);
 }));
 expect(seen.length).toBeGreaterThan(0);
 expect(Math.max(...seen)).toBeLessThan(.001);
});

// The trim picture no longer makes the wind map of a new bearing on the spot, so
// it is asked for in slices, and a fresh start soon after finds it made.
test('the wind map of a new bearing is asked for in slices, also with the game paused',async({page})=>{
 test.setTimeout(150000);
 await sail(page);
 await page.evaluate(()=>document.getElementById('sea').focus());
 await page.keyboard.press('Space');
 const from=await page.evaluate(()=>SAILING_GAME.state.time);
 await page.evaluate(()=>{const W=SailingWind,prepare=W.prepare;window.asked=[];W.prepare=d=>{asked.push(d);return prepare(d);};SAILING_GAME.env.direction=(SAILING_GAME.env.direction+150)%360;});
 await page.waitForFunction(()=>asked.includes(SAILING_GAME.env.direction),null,{timeout:30000});
 // The lee of the land for the new sea as well, also made in slices.
 await page.waitForFunction(()=>{const S=SailingShelter,sea=SailPhysics.waveProfileFor(SAILING_GAME.env);return [sea.angle,sea.windAngle].every(a=>S.prepare(S.waveDirection(a)));},null,{timeout:60000});
 expect(await page.evaluate(()=>SAILING_GAME.state.time),'paused').toBe(from);
});
