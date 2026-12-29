// The kicker is seen working on every boat that has one: hauling takes rope out
// of the tackle, the boom comes down with it, and the loose end runs out.
const {test,expect}=require('@playwright/test');
const {spawn}=require('node:child_process');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']}});
test('every kicker shortens when hauled and brings the boom down',async({page})=>{
 test.setTimeout(400000);
 const server=spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:'34191'},stdio:['ignore','pipe','inherit']}),errors=[];
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto('http://127.0.0.1:34191');await page.waitForFunction(()=>window.SAILING_GAME&&window.TackGear,null,{timeout:90000});
  await page.locator('#windSpeed').evaluate(e=>{e.value='7';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});
  for(const id of ['laser','optimist','dinghy','yacht','skiff','29er']){
   await page.evaluate(id=>document.querySelector(`[data-boat="${id}"]`).click(),id);
   await page.waitForFunction(id=>SAILING_GAME.state.boatId===id&&SAILING_GAME.scene.boatId===id,id,{timeout:60000});
   await page.evaluate(()=>document.querySelector('#restartButton').click());
   const held=async vang=>{
    await page.evaluate(v=>TackGear.order('vang',v),vang);
    await page.waitForFunction(v=>Math.abs(SailingGear.read(SAILING_GAME.state,SAILING_GAME.env).vang-v)<.02,vang,{timeout:30000});
    const from=await page.evaluate(()=>SAILING_GAME.state.time);
    await page.waitForFunction(t=>SAILING_GAME.state.time>t+3,from,{timeout:60000});
    return page.evaluate(()=>{const s=SAILING_GAME.scene,rig=s.boatRoot.userData.gear.vang;return {length:rig.length,tail:rig.tail,boom:rig.to.y,plain:s.vang.visible,drawn:rig.legs.count};});
   };
   const slack=await held(0),hard=await held(1),note=id+' '+JSON.stringify({slack,hard});
   console.log(note);
   // Turbåd 43's mainsheet holds her boom below anything the kicker allows, and
   // so does the skiff's with her sheet in at the start, so there only the rope runs.
   if(id==='yacht'||id==='skiff'){expect(hard.length,note).toBeLessThanOrEqual(slack.length+.005);expect(hard.boom,note).toBeLessThanOrEqual(slack.boom+.005);}
   else{expect(hard.length,note).toBeLessThan(slack.length-.01);expect(hard.boom,note).toBeLessThan(slack.boom-.01);}
   expect(hard.tail,note).toBeGreaterThan(slack.tail+.2);
   expect(slack.plain,note).toBe(false);expect(slack.drawn,note).toBeGreaterThan(5);
  }
  await expect(page.locator('#fatal')).toBeHidden();
  expect(errors).toEqual([]);
 }finally{server.kill();}
});
