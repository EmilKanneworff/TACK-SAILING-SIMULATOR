const { introOption } = require('../scripts/browser-setup.cjs');
const {test,expect}=require('@playwright/test');const {spawn}=require('node:child_process');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
test('a late guest receives the active wave transition and host time',async({browser})=>{
 test.setTimeout(90000);const services=[spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'33118'},stdio:['ignore','pipe','inherit']}),spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:'34118'},stdio:['ignore','pipe','inherit']})];await Promise.all(services.map(p=>new Promise((r,j)=>{p.stdout.once('data',r);p.once('error',j)})));const contexts=[];
 try{for(let i=0;i<2;i++){const c=await browser.newContext();contexts.push(c);const p=await c.newPage();await p.addInitScript(()=>window.FRI_VIND_REALTIME_URL='ws://127.0.0.1:33118');await p.goto('http://127.0.0.1:34118');await p.waitForFunction(()=>window.SAILING_GAME);await (await introOption(p, '#introLobby')).click();await p.fill('#lobbyName',i?'Gæst':'Vært');if(i){await p.click('#lobbyTabJoin');await p.fill('#lobbyCodeInput',await contexts[0].pages()[0].locator('#lobbyCode').innerText());await p.click('#lobbyJoin')}else await p.click('#lobbyCreate');if(!i){await expect(p.locator('#lobbyRoom')).toBeVisible();await p.click('#lobbySail');await p.evaluate(()=>{window.SEAS=[];setInterval(()=>{const sea=SAILING_GAME.state?.waveProfile;if(!sea)return;const at=SEAS.findIndex(turn=>turn.start===sea.start);SEAS[at<0?SEAS.length:at]=structuredClone(sea);},15);});await p.click('#settingsButton');await p.locator('#windSpeed').press('End');await p.locator('#waveHeight').fill('0.85');await p.locator('#windDirection').fill('80');await p.waitForTimeout(500);}}
 const host=contexts[0].pages()[0],guest=contexts[1].pages()[0];await guest.waitForFunction(()=>FriVindLobby.fleet.synced&&FriVindLobby.fleet.boats.size===1);const received=await guest.evaluate(()=>{const own=SAILING_GAME.state,remote=[...FriVindLobby.fleet.boats.values()][0],e=SAILING_GAME.env,t=remote.time;return {wind:e.speed,choice:e.waveHeight,time:t,ownTime:own.time,sea:remote.seaState,profile:remote.waveProfile,boatCount:FriVindLobby.fleet.boats.size}});
 expect(received.boatCount).toBe(1);expect(received.wind).toBe(20);expect(received.choice).toBe(.85);expect(Math.abs(received.ownTime-received.time)).toBeLessThan(1);
 // SEAS holds the last word on each turn: the host's own guess is put right by the room.
 // The host has just turned the wind. The guest gets a turn of the sea the host has had, begun at the same moment and not yet over.
 const seconds=await host.evaluate(()=>SailPhysics.PROFILE_SECONDS),{from,to,start}=received.profile,turns=await host.evaluate(()=>SEAS),same=turns.find(turn=>Math.abs(turn.start-start)<1e-5);
 expect(same,JSON.stringify({start,turns:turns.map(turn=>turn.start)})).toBeTruthy();
 for(const [mine,theirs] of [[from,same.from],[to,same.to]])for(const key of Object.keys(theirs)){
  if(typeof theirs[key]==='number')expect(mine[key],key).toBeCloseTo(theirs[key],5);else expect(mine[key],key).toBe(theirs[key]);
 }
 expect(Math.hypot(to.angle-from.angle,to.period-from.period)).toBeGreaterThan(.1);
 expect(received.time-start).toBeGreaterThanOrEqual(0);expect(received.time-start).toBeLessThan(seconds+.2);
 await guest.click('#settingsButton');
 await expect(guest.locator('#waveHeight')).toHaveValue('0.85');
 await expect(guest.locator('#windLockNote')).toHaveText('Værten styrer vejret');

 }finally{await Promise.all(contexts.map(c=>c.close()));services.forEach(p=>p.kill());}
});
