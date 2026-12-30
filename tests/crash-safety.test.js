'use strict';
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
const later=(page,ms)=>page.evaluate(ms=>new Promise(r=>setTimeout(r,ms)),ms);

test('a fault in one part is written down and the game sails on',async({page})=>{
 test.setTimeout(120000);
 page.on('pageerror',()=>{});
 await sail(page);
 await page.keyboard.press('ArrowLeft');
 const before=await page.evaluate(()=>{window.TackCrashLog?.clear();return SAILING_GAME.state.time;});
 // A sound or an effect that breaks once, in a timer and in a promise.
 await page.evaluate(()=>{setTimeout(()=>{throw new Error('en effekt gik i stykker');},0);Promise.reject(new Error('en lyd kunne ikke spille'));});
 await later(page,1200);
 const after=await page.evaluate(()=>({time:SAILING_GAME.state.time,fatal:!document.getElementById('fatal').hidden,log:window.TackCrashLog?.entries()||[]}));
 expect(after.fatal).toBe(false);
 expect(after.time).toBeGreaterThan(before+.5);
 const kinds=after.log.map(e=>e.kind);
 expect(kinds).toContain('error');
 expect(kinds).toContain('promise');
 const e=after.log.find(e=>e.kind==='error');
 expect(e.message).toBe('en effekt gik i stykker');
 for(const k of ['boat','place','wind','quality','fps'])expect(e.game[k],k).toBeDefined();
 expect(e.time).toMatch(/^\d{4}-\d\d-\d\dT/);
 expect(e.actions.some(a=>a.name==='tast'&&a.detail==='ArrowLeft')).toBe(true);
 // The fault is shown, not hidden.
 await expect(page.locator('#crashLogNotice')).toBeVisible();
});

test('a number that is no number puts the boat back where she was whole',async({page})=>{
 test.setTimeout(120000);
 await sail(page);
 await later(page,1500);
 const at=await page.evaluate(()=>{window.TackCrashLog?.clear();const s=SAILING_GAME.state;return {x:s.x,y:s.y};});
 await page.evaluate(()=>{const s=SAILING_GAME.state;s.vx=NaN;s.heel=Infinity;});
 await later(page,600);
 const now=await page.evaluate(()=>{const s=SAILING_GAME.state;return {x:s.x,y:s.y,vx:s.vx,heel:s.heel,log:window.TackCrashLog?.entries()||[]};});
 expect(Number.isFinite(now.vx)).toBe(true);
 expect(Number.isFinite(now.heel)).toBe(true);
 expect(Math.hypot(now.x-at.x,now.y-at.y)).toBeLessThan(25);
 expect(now.log.map(e=>e.kind)).toContain('not-a-number');
});

test('the log lives through a crash and finds a game that never said goodbye',async({page})=>{
 test.setTimeout(120000);
 await sail(page);
 await page.evaluate(()=>{
  TackCrashLog.clear();TackCrashLog.record('error',new Error('før genstart'));
  // What a tab killed by the browser leaves behind: a pulse, and no goodbye.
  localStorage.setItem('tack.crashlog.live.gammel',JSON.stringify({session:'gammel',at:Date.now()-60000,started:Date.now()-900000,game:{boat:'rib',place:'1, 2 m'},actions:[{t:1,name:'tast',detail:'KeyM'}]}));
 });
 await page.reload();
 await page.waitForFunction(()=>window.TackCrashLog);
 const log=await page.evaluate(()=>TackCrashLog.entries());
 expect(log.some(e=>e.message==='før genstart')).toBe(true);
 const exit=log.find(e=>e.kind==='exit');
 expect(exit?.game?.boat).toBe('rib');
 expect(exit.actions[0].detail).toBe('KeyM');
 // And it can be read in the game.
 await page.evaluate(()=>TackCrashLog.show());
 await expect(page.locator('#crashLog')).toBeVisible();
 // Newest first: on a busy machine a freeze while loading may lie above it.
 await expect(page.locator('#crashLog summary',{hasText:'Spillet sluttede uventet'})).toBeVisible();
});

test('a freeze over a second is written down with what was going on',async({page})=>{
 test.setTimeout(240000);
 await sail(page);
 await later(page,1500);
 // Stand still as a heavy picture would, twice, the same length.
 const stall=()=>page.evaluate(()=>new Promise(r=>setTimeout(()=>{const end=performance.now()+1300;while(performance.now()<end);setTimeout(r,800);},0)));
 await page.evaluate(()=>{TackCrashLog.clear();TackCrashLog.action('prøve','før frys');});
 await stall();await stall();
 const log=await page.evaluate(()=>TackCrashLog.entries().filter(e=>e.kind==='freeze'));
 expect(log.length).toBeGreaterThanOrEqual(2);
 const e=log.at(-1);
 expect(e.seconds).toBeGreaterThan(1);
 expect(e.time).toMatch(/^\d{4}-\d\d-\d\dT/);
 expect(e.players).toBe(1);
 expect(e.game.boat).toBeDefined();
 expect(e.game.quality).toBeDefined();
 expect(e.during.shaders[1]).toBeGreaterThan(0);
 expect(e.actions.some(a=>a.name==='prøve')).toBe(true);
 await page.evaluate(()=>TackCrashLog.show());
 const item=page.locator('#crashLog details',{hasText:'Spillet frøs'}).first();
 await item.locator('summary').click();
 await expect(item.locator('pre')).toContainText('Under fryset: oversatte shadere');
 await expect(item.locator('pre')).toContainText('Spillere: 1');
});
