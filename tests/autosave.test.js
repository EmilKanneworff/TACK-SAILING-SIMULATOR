'use strict';
const {test,expect}=require('@playwright/test');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

test.use({launchOptions:{executablePath:process.env.CHROME_PATH||
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=process.env.TACK_URL||pathToFileURL(resolve('index.html')).href;

async function ready(page,url=game){
 await page.goto(url);
 await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:90000});
}
async function sailRib(page){
 await ready(page);
 await page.click('#startButton',{force:true});
 await page.waitForFunction(()=>SAILING_GAME.state.time>.5,null,{timeout:60000});
 await page.evaluate(()=>document.querySelector('[data-boat="rib"]').click());
 // The game saves every ten seconds.
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('tack.resume.v1')||'null')?.boat==='rib',null,{timeout:20000});
 return page.evaluate(()=>JSON.parse(localStorage.getItem('tack.resume.v1')).state);
}
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

test('after a crash the start page offers to sail on from where she was',async({browser})=>{
 test.setTimeout(180000);
 const first=await browser.newContext(),page=await first.newPage();
 const saved=await sailRib(page);
 // The tab dies without saying goodbye, as when the browser runs out of
 // memory: what it had saved is all that is left, and no pagehide ever came.
 const left=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('tack.')).map(k=>[k,localStorage.getItem(k)])));
 expect(JSON.parse(left['tack.resume.v1']).clean).toBe(false);
 // A minute later, when the player opens the game again.
 for(const k of Object.keys(left))if(k.startsWith('tack.crashlog.live.')){const p=JSON.parse(left[k]);p.at-=60000;left[k]=JSON.stringify(p);}
 const second=await browser.newContext();
 await second.addInitScript(left=>{if(!sessionStorage.getItem('copied')){for(const [k,v] of Object.entries(left))localStorage.setItem(k,v);sessionStorage.setItem('copied','1');}},left);
 const again=await second.newPage();
 await ready(again);
 const button=again.locator('#continueVoyage');
 await expect(button).toBeVisible();
 await expect(button).toContainText(/RIB/i);
 await button.click();
 await again.waitForFunction(t=>SAILING_GAME.state.time>t+.5,saved.time,{timeout:30000});
 const now=await again.evaluate(()=>{const s=SAILING_GAME.state;return {boat:s.boatId,x:s.x,y:s.y,time:s.time,whole:[s.x,s.y,s.vx,s.vy,s.heel].every(Number.isFinite),tow:!!s.tow};});
 expect(now.boat).toBe('rib');
 expect(now.whole).toBe(true);
 expect(now.tow).toBe(false);
 expect(near(now,saved)).toBeLessThan(30);
 expect(await again.evaluate(()=>window.TackCrashLog.entries().some(e=>e.kind==='exit'))).toBe(true);
 await first.close();await second.close();
});

test('after an ordinary close the start page starts afresh',async({page})=>{
 test.setTimeout(180000);
 await sailRib(page);
 await page.reload();
 await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:90000});
 await expect(page.locator('#continueVoyage')).toBeHidden();
 // The place is kept, only marked as a goodbye.
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('tack.resume.v1')).clean)).toBe(true);
});

test('when the graphics card does not come back the page reloads and sails on',async({page})=>{
 test.setTimeout(180000);
 const saved=await sailRib(page);
 await page.evaluate(()=>{window.__lost=document.getElementById('sea').getContext('webgl2').getExtension('WEBGL_lose_context');window.__lost.loseContext();});
 await expect(page.locator('#graphicsStatus')).toBeVisible();
 // Never restored: within some seconds the page is loaded again.
 await page.waitForURL(/fortsaet/,{timeout:20000}).catch(()=>{});
 await page.waitForFunction(()=>window.SAILING_GAME&&SAILING_GAME.state.boatId==='rib'&&document.getElementById('intro').hidden&&SAILING_GAME.state.time>0,null,{timeout:90000});
 const now=await page.evaluate(()=>({x:SAILING_GAME.state.x,y:SAILING_GAME.state.y,url:location.search,lost:document.getElementById('graphicsStatus').hidden}));
 expect(near(now,saved)).toBeLessThan(60);
 expect(now.url).not.toContain('fortsaet');
 expect(now.lost).toBe(true);
});
