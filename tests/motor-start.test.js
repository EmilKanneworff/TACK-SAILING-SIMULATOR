// The key in the browser: I, or the Nøglen dial, on the motor boats and M on
// the sailing boats' M group. She cranks and shakes, settles to idle, and stops into
// silence and stillness.
const {test,expect}=require('@playwright/test');
const {spawn}=require('node:child_process');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']}});

// The loudest the motor group gets, and how far the hull is from where it rests, over a while.
const watch=(page,ms)=>page.evaluate(async ms=>{
 if(!window.TAP||window.TAP.context!==SAILING_GAME.audio.ctx){window.TAP=SAILING_GAME.audio.ctx.createAnalyser();TAP.fftSize=2048;SAILING_GAME.audio.group.motor.connect(TAP);}
 const x=new Float32Array(2048);let loud=0,low=1e9,high=-1e9,rpm=0;
 for(const end=performance.now()+ms;performance.now()<end;){
  await new Promise(requestAnimationFrame);TAP.getFloatTimeDomainData(x);for(const v of x)loud=Math.max(loud,Math.abs(v));
  const y=SAILING_GAME.scene.hull.position.y;low=Math.min(low,y);high=Math.max(high,y);
  const m=SAILING_GAME.state.motor,e=m?.engines?.[0]||m?.diesels?.[0]||SAILING_GAME.state.gear?.engine;rpm=Math.max(rpm,e?.rpm||0);
 }
 return {loud,shake:high-low,rpm};
},ms);

test('the key starts and stops her, heard and seen',async({page})=>{
 test.setTimeout(240000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const service=spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:'34193'},stdio:['ignore','pipe','inherit']});
 await new Promise((resolve,reject)=>{service.stdout.once('data',resolve);service.once('error',reject);});
 try{
  await page.goto('http://127.0.0.1:34193');await page.waitForFunction(()=>window.SAILING_GAME&&window.TackStartAudio);
  const loaded=()=>page.waitForFunction(()=>!window.TackLoader.busy,null,{timeout:60000});
  await page.evaluate(()=>TackLoader.done());
  await page.locator('#quality').evaluate(select=>{select.value='1';select.dispatchEvent(new Event('change',{bubbles:true}));});
  for(const id of ['mahogni','rib','ferry','faaborg3']){
   await page.evaluate(id=>{document.querySelector(`[data-boat="${id}"]`).click();document.querySelector('#restartButton').click();},id);
   await page.waitForFunction(id=>SAILING_GAME.state.boatId===id&&SAILING_GAME.state.motor,id,{timeout:20000});
   await loaded();
   await page.evaluate(()=>SAILING_GAME.audio.start());await page.waitForTimeout(2500);
   const idle=await watch(page,1000);expect(idle.loud).toBeGreaterThan(.005);
   await page.keyboard.press('i');
   await page.waitForFunction(()=>SAILING_GAME.state.motor.key?.off&&SAILING_GAME.state.motor.key.t>4,null,{timeout:30000});
   await page.waitForTimeout(500);
   const still=await watch(page,1000);
   expect(still.rpm).toBe(0);expect(still.loud).toBeLessThan(idle.loud*.1);expect(still.shake).toBeLessThan(1e-4);
   // Started again from the dial.
   const started=watch(page,4000);await page.locator('#gearDials [data-dial=off]').click();
   const starting=await started;
   expect(starting.loud).toBeGreaterThan(still.loud*5+.005);expect(starting.shake).toBeGreaterThan(.001);
   await page.waitForFunction(()=>!SAILING_GAME.state.motor.key,null,{timeout:30000});
  }
  // The sailing boats have had the key all along: M, then 4.
  await page.evaluate(()=>{document.querySelector('[data-boat="yacht"]').click();document.querySelector('#restartButton').click();});
  await page.waitForFunction(()=>SAILING_GAME.state.boatId==='yacht');
  await loaded();
  await page.keyboard.press('m');await page.keyboard.press('4');
  await page.waitForFunction(()=>SAILING_GAME.state.gear?.engine?.rpm>800&&!SAILING_GAME.state.gear.engine.key,null,{timeout:40000});
  await page.keyboard.press('4');
  await page.waitForFunction(()=>!SAILING_GAME.state.gear?.engine,null,{timeout:30000});
  // The Folkboat has no engine, so there is no key to turn.
  await page.evaluate(()=>{document.querySelector('[data-boat="folkboat"]').click();document.querySelector('#restartButton').click();});
  await page.waitForFunction(()=>SAILING_GAME.state.boatId==='folkboat');
  await loaded();
  await page.keyboard.press('i');await page.keyboard.press('m');await page.waitForTimeout(1500);
  expect(await page.evaluate(()=>[SailingGear.list('folkboat').includes('engine'),!!SAILING_GAME.state.gear?.engine,!!document.querySelector('#gearDials [data-dial=off]')])).toEqual([false,false,false]);
  await expect(page.locator('#fatal')).toBeHidden();
  expect(errors).toEqual([]);
 }finally{service.kill();}
});
