const { introOption } = require('../scripts/browser-setup.cjs');
const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');const fs=require('node:fs');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
// The clock stands still between the steps, so a busy computer cannot give the
// boat extra sailing time. `start` picks which part of the wave train it meets.
async function voyage(browser,{waves,theta,boat='laser',seconds=50,wind=6,start=20}){
 const context=await browser.newContext({viewport:{width:900,height:600},recordVideo:{dir:'/tmp/frivind-sailing-video',size:{width:900,height:600}}});const page=await context.newPage();await page.clock.install();await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const now=await page.evaluate(()=>Date.now());await page.clock.pauseAt(now+1500);
 if(boat==='ac75'){await (await introOption(page, '#introBoat')).selectOption('ac75');}
 await (await introOption(page, '#introWeatherEdit')).click();await page.locator('#windSpeed').fill(String(wind));await page.locator('#windDirection').fill('225');await page.locator('#waveHeight').fill(waves?'0.85':'0');await page.click('[data-close="settings"]');await page.click('#startButton');await page.clock.runFor(500);
 // Only the initial heading/velocity are set; the subsequent path is integrated.
 await page.evaluate(({theta,start})=>{const s=SAILING_GAME.state;s.time=start;s.x=0;s.y=-5000;SAILING_GAME.scene.lastTime=-1;s.theta=theta;s.vx=0;s.vy=0;SailPhysics.refresh(s,SAILING_GAME.env)}, {theta,start});
 await page.keyboard.down(theta<2?'ArrowDown':'ArrowUp');await page.clock.runFor(700);await page.keyboard.up(theta<2?'ArrowDown':'ArrowUp');let samples=[];
 // A foiler passes a crest in well under a second.
 const looks=boat==='ac75'?4:1;
 for(let i=0;i<seconds;i++){for(let look=0;look<looks;look++){await page.clock.runFor(1000/looks);samples.push(await page.evaluate(()=>{const s=SAILING_GAME.state;return {t:s.time,speed:Math.hypot(s.vx,s.vy),pitch:s.pitch,heel:s.heel,force:(s.hydro?.waveFx||0)*Math.cos(s.theta)+(s.hydro?.waveFy||0)*Math.sin(s.theta),cap:s.capsized,lift:s.foiling?.liftFraction??null,wet:s.foils?.port?.wet??null,depth:s.foils?.port?.submergence??null,depthStarboard:s.foils?.starboard?.submergence??null}}));}if(waves&&boat==='laser'&&theta<2&&[30,40,45].includes(i))await page.screenshot({path:`gennemgang/medso-${i}.png`});if(waves&&boat==='laser'&&theta>2&&i===40)await page.screenshot({path:'gennemgang/modso.png'});if(boat==='ac75'&&i===40)await page.screenshot({path:'gennemgang/foiler-so.png'});}
 const video=page.video();await context.close();const name=boat==='ac75'?'foiler':waves===0?'fladt-vand':theta<2?'medso':'modso';await video.saveAs(`gennemgang/${name}.webm`);await video.delete();return samples;
}
test('physically integrated browser voyages respond to head and following seas',async({browser})=>{test.setTimeout(300000);const flat=await voyage(browser,{waves:0,theta:3}),head=await voyage(browser,{waves:.85,theta:3}),runs=[];
// Groups of high and low waves pass in turn. Meet several of them.
for(const start of [20,60,100,140])runs.push(await voyage(browser,{waves:.85,theta:.95,seconds:55,start}));
const following=runs[0],swing=runs.map(run=>{const v=run.slice(20).map(x=>x.speed);return Math.max(...v)-Math.min(...v);});
const foil=await voyage(browser,{waves:.85,theta:.95,boat:'ac75',wind:12});const avg=a=>a.slice(30).reduce((x,y)=>x+y.speed,0)/a.slice(30).length;const peak=a=>Math.max(...a.map(x=>x.speed)),low=a=>Math.min(...a.map(x=>x.speed));const increments=following.slice(20,-3).map((s,i)=>({t:s.t,gain:following[i+23].speed-s.speed,pressure:(s.force+following[i+21].force+following[i+22].force)/3}));const best=increments.filter(x=>x.pressure>0).sort((a,b)=>b.gain-a.gain)[0];const details={followingSwing:swing,flat:avg(flat),head:avg(head),headRange:[low(head),peak(head)],followingRange:[low(following.slice(20)),peak(following.slice(20))],followingAcceleration:best,foilDepth:['depth','depthStarboard'].map(k=>Math.max(...foil.map(x=>x[k]))-Math.min(...foil.map(x=>x[k]))),foilMaxLift:Math.max(...foil.map(x=>x.lift))};fs.writeFileSync('gennemgang/bolge-malinger.json',JSON.stringify(details,null,2));// A finite sampled wave train can accelerate as well as slow the boat;
// compare the actual pitch response against the same inputs on flat water.
expect(Math.max(...head.map((x,i)=>Math.abs(x.pitch-flat[i].pitch)))).toBeGreaterThan(.01);// A single stretch of wind and waves can cancel out, so judge them together.
expect(swing.reduce((a,b)=>a+b,0)/swing.length).toBeGreaterThan(.5);expect(details.followingAcceleration.gain).toBeGreaterThan(.1);expect(details.followingAcceleration.pressure).toBeGreaterThan(0);// The foils stay under water. The passing waves show in how deep they run;
// on flat water the same run swings about a quarter of a metre.
expect(Math.max(...details.foilDepth)).toBeGreaterThan(.35);expect(details.foilMaxLift).toBeGreaterThan(.4);expect(foil.every(x=>Number.isFinite(x.speed)&&Number.isFinite(x.wet))).toBe(true)});
