'use strict';
const { introOption, sailDial, chooseBoat } = require('../scripts/browser-setup.cjs');
const {test,expect}=require('@playwright/test');const {spawn}=require('node:child_process');const {pathToFileURL}=require('node:url');const path=require('node:path');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
// A child in a pram moves less weight than a grown crew: the moment asked for is
// the smaller of 100 N·m and her weight moved 15 cm.
test('all three crew positions change actual centre of mass and roll moment without changing mass',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const results=await page.evaluate(()=>SailingBoats.LIST.map(c=>{const e={...SAILING_GAME.env,boatId:c.id,autoBalance:false},s=SailPhysics.createState({},e),positions=[];for(const side of [-1,1])for(const pose of [1,2,3]){s.crewPoseBlend=pose;s.crewSideBlend=side;SailPhysics.updateCrew(s,{crewPose:pose},e,0);const p=c.kind==='foiler'?FoilingPhysics.massProperties(s):SailPhysics.hydrostatics(s,e,false);positions.push({side,pose,mass:c.kind==='foiler'?p.mass:c.mass,cg:p.cg.z,gravityMoment:c.mass*c.gravity*p.cg.z})}return {boat:c.id,crewWeight:c.crewMass*c.gravity,positions}}));
 for(const boat of results){for(const side of [-1,1]){const positions=boat.positions.filter(p=>p.side===side);for(const p of positions)expect(p.mass).toBeCloseTo(positions[0].mass,6);for(let i=1;i<3;i++){expect((positions[i].cg-positions[i-1].cg)*side,boat.boat).toBeGreaterThan(.008);expect(Math.abs(positions[i].gravityMoment-positions[i-1].gravityMoment),boat.boat).toBeGreaterThan(Math.min(100,boat.crewWeight*.15))}}}
});
test('camera cycles during sailing and weather and preferences are separate',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);await page.click('#startButton');await page.keyboard.down('ArrowRight');await page.waitForFunction(()=>SAILING_GAME.state.steerIntent>.2);const before=await page.evaluate(()=>SAILING_GAME.state.time);for(const [mode,label] of [[1,'Overblik'],[2,'Cockpit'],[3,'Side'],[4,'Førsteperson'],[5,'Drone'],[0,'Følge']]){await page.click('#cameraButton');await expect(page.locator('#cameraButton')).toContainText(label);await page.waitForFunction(m=>SAILING_GAME.scene.cameraMode===m,mode)}await page.keyboard.up('ArrowRight');await page.keyboard.press('Digit0');await page.waitForTimeout(200);expect(await page.evaluate(()=>SAILING_GAME.state.time)).toBeGreaterThan(before);expect(await page.evaluate(()=>SAILING_GAME.state.steerIntent)).toBe(0);await page.keyboard.press('c');await page.waitForFunction(()=>SAILING_GAME.scene.cameraMode===1);
 await page.click('#settingsButton');await expect(page.locator('#weatherControls')).toBeVisible();await expect(page.locator('#personalControls')).toBeHidden();await page.click('[data-close="settings"]');await page.click('#preferencesButton');await expect(page.locator('#personalControls')).toBeVisible();await expect(page.locator('#weatherControls')).toBeHidden();await expect(page.locator('#soundSetting')).toBeVisible();await page.click('[data-close="settings"]');expect(errors).toEqual([]);
});
test('navigation, map and sailing controls fit without overlaps',async({page})=>{
 for(const [width,height] of [[320,600],[390,844],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.goto(pathToFileURL(path.resolve('index.html')).href);
  await page.waitForFunction(()=>window.SAILING_GAME);
  await chooseBoat(page, 'yacht');
  await page.click('#startButton');
  await page.waitForFunction(()=>SAILING_GAME.state.time>.15);
  const r=await page.evaluate(()=>{
   const rect=id=>document.getElementById(id).getBoundingClientRect().toJSON();
   return {map:rect('courseCard'),dock:rect('sailingDock'),coach:rect('coach'),
    buttons:['cameraButton','boatMenuButton','settingsButton','raceButton','preferencesButton'].map(rect),
    trim:rect('sheetControl'),pose:rect('gearDials')};
  });
  expect(r.map.right).toBeLessThanOrEqual(width);
  expect(r.map.top).toBeLessThan(20);
  // In a low window they stand in two columns.
  for(let i=1;i<r.buttons.length;i++)for(let j=0;j<i;j++){const a=r.buttons[i],b=r.buttons[j];expect(a.top>=b.bottom-1||b.top>=a.bottom-1||a.left>=b.right-1||b.left>=a.right-1,i+' and '+j).toBe(true);}
  expect(r.buttons[0].top).toBeGreaterThanOrEqual(r.map.bottom);
  expect(r.coach.bottom).toBeLessThanOrEqual(r.dock.top);
  expect(r.pose.right<=r.trim.left+1||r.trim.right<=r.pose.left+1||r.pose.bottom<=r.trim.top+1||r.trim.bottom<=r.pose.top+1).toBe(true);
  if(width<=850)expect(r.coach.right).toBeLessThanOrEqual(r.buttons[0].left);
  await page.click('#sailPlanToggle');
  await expect(sailDial(page,'gennaker')).toBeVisible();
  await sailDial(page,'sheet').click();
  const {ring,coach,dock}=await page.evaluate(()=>{const rect=e=>document.querySelector(e).getBoundingClientRect().toJSON();return {ring:rect('.menu-ring'),coach:rect('#coach'),dock:rect('#sailingDock')};});
  expect(ring.bottom).toBeLessThan(dock.top);
  expect(coach.width===0||coach.right<=ring.left||ring.right<=coach.left||coach.bottom<=ring.top||ring.bottom<=coach.top,'the tip lies clear of the ring at '+width).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu-ring')).toBeHidden();
  const camera=await page.evaluate(()=>SAILING_GAME.scene.cameraMode);
  await page.click('#cameraButton');
  await page.waitForFunction(value=>SAILING_GAME.scene.cameraMode===value,(camera+1)%5);
 }
});
test('hard steering no longer produces a rudder warning',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);await page.click('#startButton');await page.keyboard.down('ArrowRight');for(let i=0;i<8;i++){await page.waitForTimeout(250);const msg=await page.locator('#coach').innerText();expect(msg.toLowerCase()).not.toMatch(/rorudslag|roret bremser|mindre udslag/)}await page.keyboard.up('ArrowRight');
});
test('the cruiser sail buttons stay clear of sailing controls on a narrow screen',async({page})=>{
 await page.setViewportSize({width:320,height:844});await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);await chooseBoat(page, 'yacht');await page.click('#startButton');await page.click('#sailPlanToggle');await expect(sailDial(page,'gennaker')).toBeVisible();await sailDial(page,'sheet').click();await page.waitForTimeout(150);const rects=await page.evaluate(()=>{const a=document.querySelector('.menu-ring').getBoundingClientRect(),b=document.querySelector('#sailingDock').getBoundingClientRect();return {bottom:a.bottom,dockTop:b.top,left:a.left,right:a.right}});expect(rects.bottom).toBeLessThan(rects.dockTop);expect(rects.left).toBeGreaterThanOrEqual(0);expect(rects.right).toBeLessThanOrEqual(320);await sailDial(page,'gennaker').click();await expect(page.locator('.menu-ring')).toBeVisible();await expect(sailDial(page,'gennaker')).toHaveAttribute('aria-pressed','true');
});

test('guest camera selection stays local and does not pause multiplayer',async({browser})=>{
 test.setTimeout(60000);const services=[spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'33122'},stdio:['ignore','pipe','inherit']}),spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:'34122'},stdio:['ignore','pipe','inherit']})];await Promise.all(services.map(p=>new Promise((resolve,reject)=>{p.stdout.once('data',resolve);p.once('error',reject)})));const contexts=[];
 try{for(let i=0;i<2;i++){const c=await browser.newContext({viewport:{width:900,height:600}});contexts.push(c);const p=await c.newPage();await p.addInitScript(()=>window.FRI_VIND_REALTIME_URL='ws://127.0.0.1:33122');await p.goto('http://127.0.0.1:34122');await p.waitForFunction(()=>window.SAILING_GAME);await (await introOption(p, '#introLobby')).click();await p.fill('#lobbyName',i?'Gæst':'Vært');if(i){await p.click('#lobbyTabJoin');await p.fill('#lobbyCodeInput',await contexts[0].pages()[0].locator('#lobbyCode').innerText());await p.click('#lobbyJoin')}else await p.click('#lobbyCreate');await expect(p.locator('#lobbyRoom')).toBeVisible()}const h=contexts[0].pages()[0],g=contexts[1].pages()[0];await h.click('#lobbySail');await g.waitForFunction(()=>FriVindLobby.fleet.synced);const before=await h.evaluate(()=>SAILING_GAME.state.time);for(let i=0;i<3;i++)await g.click('#cameraButton');await g.waitForFunction(()=>SAILING_GAME.scene.cameraMode===3);await h.waitForFunction(t=>SAILING_GAME.state.time>t+.3,before);expect(await h.evaluate(()=>SAILING_GAME.scene.cameraMode)).toBe(0);await g.keyboard.down('ArrowRight');await g.waitForFunction(()=>SAILING_GAME.state.steerIntent===1);await g.keyboard.up('ArrowRight');
 }finally{await Promise.all(contexts.map(c=>c.close()));services.forEach(s=>s.kill())}
});
