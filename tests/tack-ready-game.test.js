'use strict';
// When the helm goes down on a close-hauled cruiser the crew is told and makes
// ready, and the boat turns as she would without them.
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

for(const boatId of ['yacht','dinghy'])test(`${boatId}: ready about is said when the helm goes down`,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install();
 await page.goto(game);
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.state.time>0);
 await page.evaluate(id=>{document.querySelector('#boatPicker [data-boat="'+id+'"]').click();
  document.querySelector('#restartButton').click();},boatId);
 await page.waitForFunction(id=>SAILING_GAME.state.boatId===id&&SAILING_GAME.state.time>0,boatId);
 await page.clock.pauseAt(await page.evaluate(()=>Date.now()+5000));
 await page.evaluate(boatId=>{
  const P=SailPhysics,{env,state}=SAILING_GAME,theta=135*P.DEG;
  Object.assign(env,{speed:7,direction:0,waveHeight:.2,gusts:0,shelter:false});
  Object.assign(state,P.createState({boatId,x:0,y:-3000,theta,sheet:.95,vx:3*Math.cos(theta),vy:3*Math.sin(theta),crewPose:2,crewSide:-1,crewSideBlend:-1},env));
  SailingWeather.initialize(state,env);
  document.getElementById('sea').focus({preventScroll:true});
 },boatId);
 const call=page.locator('#toast:visible');
 await page.clock.runFor(1500);
 await expect(page.locator('#toast',{hasText:'Klar til at vende'})).toHaveCount(0);
 await page.evaluate(()=>{const shot=TackSoundBank.shot;window.ran=0;TackSoundBank.shot=(c,name,...rest)=>{if(name==='anker-tov')ran++;return shot(c,name,...rest);};});
 await page.keyboard.down('KeyD');await page.clock.runFor(1200);
 await expect(call).toHaveText('Klar til at vende');
 expect(await page.evaluate(()=>SAILING_GAME.state.rudder)).toBeGreaterThan(.22);
 // Held until she is full on the other tack, then let go.
 for(let i=0;i<60&&await page.evaluate(()=>SAILING_GAME.state.wind.twa>-.6);i++)await page.clock.runFor(250);
 await page.keyboard.up('KeyD');await page.clock.runFor(300);
 // The call is short, and is not made again while she comes round.
 await page.clock.runFor(2500);
 await expect(page.locator('#toast:visible',{hasText:'Klar til at vende'})).toHaveCount(0);
 // The cruiser goes about, and her old sheet is heard to run out once.
 if(boatId==='yacht')expect(await page.evaluate(()=>window.ran)).toBe(1);
 expect(errors).toEqual([]);
});
