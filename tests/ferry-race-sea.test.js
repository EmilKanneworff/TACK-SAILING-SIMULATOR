'use strict';
const {test,expect}=require('@playwright/test'),{pathToFileURL}=require('node:url'),path=require('node:path');
test.use({viewport:{width:1280,height:720},launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
// A ferry on her way past Faaborg at the start: what her screws ask of the sea.
test('the screws of a ferry met in the game ask for the sea that is drawn',async({page})=>{
 await page.addInitScript(()=>{const real=Date.now.bind(Date),shift=(3600*500000+2400+150)*1000-real();Date.now=()=>real()+shift;});
 await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
 await page.waitForFunction(()=>window.SAILING_GAME);
 await page.evaluate(()=>{const R=TackPropRace.Race.prototype,launch=R.launch;window.launches={all:0,blind:0};
  R.launch=function(...args){if(this.actor.boatId==='ferry'){launches.all++;if(!args[7])launches.blind++;}return launch.apply(this,args);};});
 await page.click('#startButton');
 await page.waitForFunction(()=>launches.all>10,null,{timeout:60000});
 expect(await page.evaluate(()=>launches.blind)).toBe(0);
});
