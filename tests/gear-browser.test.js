// The gear orders reach the model on the page, alone and through the live server.
const { introOption } = require('../scripts/browser-setup.cjs');
const {test,expect}=require('@playwright/test');
const {spawn}=require('node:child_process');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const read=page=>page.evaluate(()=>SailingGear.read(SAILING_GAME.state,SAILING_GAME.env));
test('the gear follows orders alone and online, and starts clean with a new boat',async({page})=>{
 test.setTimeout(120000);
 // Without FRI_VIND_SERVER the test runs this folder's own live server.
 const server=process.env.FRI_VIND_SERVER||'server/index.js',errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const services=[spawn(process.execPath,[server],{env:{...process.env,PORT:'33171'},stdio:['ignore','pipe','inherit']}),spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:'34171'},stdio:['ignore','pipe','inherit']})];
 await Promise.all(services.map(p=>new Promise((resolve,reject)=>{p.stdout.once('data',resolve);p.once('error',reject);})));
 try{
  await page.addInitScript(()=>{window.FRI_VIND_REALTIME_URL='ws://127.0.0.1:33171';});
  await page.goto('http://127.0.0.1:34171');await page.waitForFunction(()=>window.SAILING_GAME&&window.TackGear);
  await page.locator('#quality').evaluate(select=>{select.value='1';select.dispatchEvent(new Event('change',{bubbles:true}));});
  // Alone, every boat, changed while the gear is moving.
  await page.evaluate(()=>document.querySelector('#restartButton').click());
  for(const id of ['laser','dinghy','yacht','ac75','ac72','ferry','rib','jetski','mahogni','windsurfer','skiff','laser']){
   await page.evaluate(id=>document.querySelector(`[data-boat="${id}"]`).click(),id);
   await page.waitForFunction(id=>SAILING_GAME.state.boatId===id,id);
   expect(await page.evaluate(()=>[Object.keys(TackGear.command),SAILING_GAME.state.gear??null])).toEqual([[],null]);
   await page.evaluate(()=>document.querySelector('#restartButton').click());
   await page.evaluate(()=>{for(const [k,v] of Object.entries({board:0,rudderUp:true,vang:0,traveller:1,engine:1,furl:1,fenders:true,anchor:true}))TackGear.order(k,v);});
   await page.waitForFunction(()=>SAILING_GAME.state.gear,null,{timeout:10000});
   if(id==='laser')await page.waitForFunction(()=>SailingGear.read(SAILING_GAME.state,SAILING_GAME.env).board<.8,null,{timeout:15000});
   if(id==='yacht')await page.waitForFunction(()=>SailingGear.read(SAILING_GAME.state,SAILING_GAME.env).engine.rpm>500,null,{timeout:15000});
   expect(Object.values(await read(page)).some(v=>typeof v==='number'&&!Number.isFinite(v))).toBe(false);
  }
  await page.evaluate(()=>document.querySelector('#restartButton').click());
  expect(await page.evaluate(()=>[Object.keys(TackGear.command),SAILING_GAME.state.gear??null])).toEqual([[],null]);
  await expect(page.locator('#fatal')).toBeHidden();
  // Online, where the server steps the boat.
  await page.goto('http://127.0.0.1:34171');await page.waitForFunction(()=>window.SAILING_GAME&&window.TackGear);
  await page.locator('#quality').evaluate(select=>{select.value='1';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await (await introOption(page,'#introLobby')).click();await page.fill('#lobbyName','Vært');await page.click('#lobbyCreate');
  await expect(page.locator('#lobbyRoom')).toBeVisible();
  await page.click('#lobbySail');await page.waitForFunction(()=>FriVindLobby.fleet.synced);
  await page.evaluate(()=>TackGear.order('vang',.1));
  if(process.env.FRI_VIND_SERVER){
   // A server from before the gear ignores the orders and keeps her sailing.
   const from=await page.evaluate(()=>SAILING_GAME.state.time);
   await page.waitForFunction(t=>SAILING_GAME.state.time>t+3,from,{timeout:20000});
   expect(await page.evaluate(()=>FriVindLobby.fleet.synced)).toBe(true);
  }else await page.waitForFunction(()=>{const s=SAILING_GAME.state;return Math.abs(SailingGear.read(s,SAILING_GAME.env).vang-.1)<.02;},null,{timeout:20000});
  if(!process.env.FRI_VIND_SERVER){
   // An order given in the same instant as a restart is meant for the new boat.
   for(const vang of [.5,.7]){
    const serial=await page.evaluate(vang=>{const was=FriVindLobby.fleet.serial;document.querySelector('#restartButton').click();TackGear.order('vang',vang);return was;},vang);
    await page.waitForFunction(was=>FriVindLobby.fleet.serial!==was&&FriVindLobby.fleet.synced,serial,{timeout:15000});
    await page.waitForFunction(v=>Math.abs(SailingGear.read(SAILING_GAME.state,SAILING_GAME.env).vang-v)<.02,vang,{timeout:15000});
    expect(await page.evaluate(()=>TackGear.command.vang)).toBe(vang);
   }
  }
  await expect(page.locator('#fatal')).toBeHidden();
  expect(errors).toEqual([]);
 }finally{for(const p of services)p.kill();}
});
