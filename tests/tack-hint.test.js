'use strict';
// A boat that is coming through the wind with the helm held is not told to bear
// away: following that advice would break the tack. At rest head to wind with
// nobody steering, the advice still comes.
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

// Close-hauled at speed in 8 m/s, on the tack the key turns her out of.
async function closeHauled(page,boatId,side){
 await page.clock.install();
 await page.goto(game);
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.state.time>0);
 await page.evaluate(id=>{document.querySelector('#boatPicker [data-boat="'+id+'"]').click();
  document.querySelector('#restartButton').click();},boatId);
 await page.waitForFunction(id=>SAILING_GAME.state.boatId===id&&SAILING_GAME.state.time>0,boatId);
 await page.clock.pauseAt(await page.evaluate(()=>Date.now()+5000));
 await page.evaluate(({boatId,side})=>{
  const P=SailPhysics,{env,state}=SAILING_GAME,theta=(90+45*side)*P.DEG;
  Object.assign(env,{speed:8,direction:0,waveHeight:.35,gusts:0,shelter:false});
  Object.assign(state,P.createState({boatId,x:0,y:-3000,theta,sheet:.85,vx:7*Math.cos(theta),vy:7*Math.sin(theta),
   crewPose:boatId==='dinghy'?3:2,crewSide:side,crewSideBlend:side},env));
  SailingWeather.initialize(state,env);
  document.getElementById('sea').focus({preventScroll:true});
 },{boatId,side});
 await page.clock.runFor(500);
 // The trim where the dial reads close to "Rigtigt".
 await page.evaluate(value=>{const sheet=document.getElementById('sheetControl');
  sheet.value=String(value);sheet.dispatchEvent(new Event('input',{bubbles:true}));},
  {yacht:85,folkboat:95,dinghy:69}[boatId]);
 await page.clock.runFor(2500);
}
const read=page=>page.evaluate(()=>({title:document.getElementById('coachText').textContent,
 twa:SAILING_GAME.state.wind.twa/SailPhysics.DEG}));

for(const boatId of ['yacht','folkboat','dinghy'])for(const [key,side] of [['a',-1],['d',1]]){
 test(`${boatId} is not told to bear away while ${key.toUpperCase()} carries her through the wind`,async({page})=>{
  await closeHauled(page,boatId,side);
  const from=Math.sign((await read(page)).twa),seen=[];
  await page.keyboard.down(key);
  let now;
  for(let i=0;i<40;i++){
   await page.clock.runFor(250);
   now=await read(page);seen.push(now.title);
   // Nothing is asked of her then, so the hint stays off the screen.
   if(now.title==='Båden drejer')await expect(page.locator('#coach')).toHaveClass(/quiet/);
   if(now.twa*from<-35)break;
  }
  await page.keyboard.up(key);
  expect(now.twa*from,JSON.stringify(seen)).toBeLessThan(-35);
  expect(seen).toContain('Båden drejer');
  expect(seen).not.toContain('For tæt på vinden');
 });
}

for(const boatId of ['yacht','folkboat','dinghy']){
 test(`${boatId} lying head to wind with nobody steering is still told to bear away`,async({page})=>{
  await closeHauled(page,boatId,-1);
  await page.evaluate(()=>Object.assign(SAILING_GAME.state,{theta:90*SailPhysics.DEG,vx:0,vy:0,omega:0}));
  await page.clock.runFor(1500);
  await expect(page.locator('#coachText')).toHaveText('For tæt på vinden');
 });
}

// A new boat under sail starts with the sheet 45 % home; engines and boards do not.
test('a new sailing boat starts with the sheet 45 % home',async({page})=>{
 await page.goto(game);
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.state.time>0);
 for(const boatId of ['laser','optimist','dinghy','yacht','folkboat','skiff','29er','hobie16','longship','windsurfer','rib']){
  await page.evaluate(id=>{document.querySelector('#boatPicker [data-boat="'+id+'"]').click();
   document.querySelector('#restartButton').click();},boatId);
  await page.waitForFunction(id=>SAILING_GAME.state.boatId===id,boatId);
  const dial=await page.locator('#sheetControl').inputValue();
  if(boatId==='windsurfer'||boatId==='rib')expect(dial,boatId).not.toBe('45');
  else expect(dial,boatId).toBe('45');
 }
});
