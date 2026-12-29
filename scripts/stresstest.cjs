'use strict';
/* Plays the game as roughly as anyone could and writes down what happens.
 *
 *   node scripts/stresstest.cjs URL [minutes=60] [seed=1] [out=stress]
 *
 * Every action is written to OUT/actions.jsonl before it is done, so the last
 * lines tell what came just before a crash. OUT/result.json has the summary.
 * Env: TACK_CPU slows the processor down, TACK_ONLY picks actions by name,
 * TACK_LOSE=1 also takes the graphics card away now and then.
 */
const {chromium}=require('@playwright/test'),fs=require('node:fs'),path=require('node:path');
const url=process.argv[2]||'http://127.0.0.1:5173/',minutes=Number(process.argv[3]||60),out=path.resolve(process.argv[5]||'stress');
let seed=Number(process.argv[4]||1)>>>0;
const chrome=process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const random=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
const pick=list=>list[Math.floor(random()*list.length)],between=(a,b)=>a+(b-a)*random();
const BOATS=['laser','dinghy','yacht','ac75','ac72','ferry','rib','jetski','mahogni','windsurfer','skiff','29er','longship','gummi','minijet','speedboat','faaborg3'];
fs.mkdirSync(out,{recursive:true});for(const f of ['actions.jsonl','faults.jsonl','memory.jsonl'])fs.writeFileSync(path.join(out,f),'');
const write=(file,row)=>fs.appendFileSync(path.join(out,file),JSON.stringify(row)+'\n');
const begun=Date.now(),clock=()=>+((Date.now()-begun)/1000).toFixed(1);
const faults=[],recent=[],counts={},said={};let page,browser,cdp,boats=0,busy=false;
const fault=(kind,detail)=>{const row={t:clock(),kind,detail:String(detail).slice(0,1500),before:recent.slice(-12)};faults.push(row);write('faults.jsonl',row);console.log(row.t,'FAULT',kind,row.detail.slice(0,300));};
const act=(name,detail)=>{const row={t:clock(),name,...detail};recent.push(row);if(recent.length>30)recent.shift();write('actions.jsonl',row);counts[name]=(counts[name]||0)+1;};
const limit=(promise,ms,what)=>{let timer;return Promise.race([promise,new Promise((_,no)=>{timer=setTimeout(()=>no(new Error('no answer in '+ms/1000+' s: '+what)),ms);})]).finally(()=>clearTimeout(timer));};
const run=(f,arg)=>limit(page.evaluate(f,arg),20000,'evaluate');
async function open(){
 page=await browser.contexts()[0].newPage();cdp=await page.context().newCDPSession(page);
 page.on('pageerror',e=>fault('error',e.stack||e.message));
 page.on('crash',()=>fault('tab crashed','the page is gone'));
 // The browser repeats the same complaint for every picture. The first is written down, the rest are counted.
 page.on('console',m=>{const text=m.text();if(!['error','warning'].includes(m.type())||/GPU stall due to ReadPixels|build\/three.min.js|Slow network/.test(text))return;const key=text.slice(0,120);said[key]=(said[key]||0)+1;if(said[key]===1)fault('console '+m.type(),text);});
 if(process.env.TACK_CPU)await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.TACK_CPU)});
 await page.addInitScript(()=>{
  const w=window.STRESS={gaps:[],frames:0,last:0,lost:0};
  const tick=t=>{if(w.last&&!document.hidden){const d=t-w.last;w.frames++;if(d>100)w.gaps.push([Math.round(t),Math.round(d)]);}w.last=t;requestAnimationFrame(tick);};requestAnimationFrame(tick);
  document.addEventListener('visibilitychange',()=>{w.last=0;});
  document.addEventListener('webglcontextlost',()=>w.lost++,true);
 });
 await page.goto(url,{timeout:90000});await page.waitForFunction(()=>window.SAILING_GAME&&!document.getElementById('startButton').disabled,null,{timeout:90000});
 await page.click('#startButton',{force:true});await page.waitForFunction(()=>SAILING_GAME.state.time>.3,null,{timeout:60000});
}
// Whether the game is alive, and every number of the boat is a number.
const health=()=>run(()=>{
 const G=window.SAILING_GAME;if(!G)return {dead:'no game'};
 const s=G.state,bad=[],seen=new Set();
 const look=(o,at,deep)=>{if(!o||typeof o!=='object'||seen.has(o)||deep>5||bad.length>8)return;seen.add(o);for(const k of Object.keys(o)){const v=o[k];if(typeof v==='number'&&Number.isNaN(v))bad.push(at+k);else if(v&&typeof v==='object'&&!(v instanceof WeakMap))look(v,at+k+'.',deep+1);}};
 look(s,'',0);
 const i=G.scene.renderer.info,gl=G.scene.renderer.getContext();
 return {fatal:!document.getElementById('fatal').hidden&&document.getElementById('fatalMessage').textContent,bad,time:s.time,boat:s.boatId,at:[Math.round(s.x),Math.round(s.y)],way:+Math.hypot(s.vx,s.vy).toFixed(1),heel:+(s.heel||0).toFixed(2),heave:+(s.heave||0).toFixed(1),debt:+G.simulationDebt.toFixed(2),fps:Math.round(G.performanceBudget.fps||0),tier:G.performanceBudget.tier,
  geometries:i.memory.geometries,textures:i.memory.textures,programs:i.programs?.length,calls:i.render.calls,lost:gl.isContextLost(),hidden:document.hidden,sky:Math.max(Math.abs(s.x),Math.abs(s.y))>4e4||Math.hypot(s.vx,s.vy)>60||Math.abs(s.heave||0)>30};
});
async function memory(tag){
 await limit(cdp.send('HeapProfiler.collectGarbage'),30000,'garbage');await page.waitForTimeout(300);await cdp.send('HeapProfiler.collectGarbage');await cdp.send('Performance.enable');
 const m=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(q=>[q.name,q.value])),h=await health();
 const row={t:clock(),tag,boats,heapMB:+(m.JSHeapUsedSize/1e6).toFixed(1),listeners:m.JSEventListeners,nodes:m.Nodes,documents:m.Documents,geometries:h.geometries,textures:h.textures,programs:h.programs,boat:h.boat};
 try{const pid=(await browser._cdp.send('SystemInfo.getProcessInfo')).processInfo;const {execSync}=require('node:child_process');for(const p of pid.filter(q=>/renderer|GPU/i.test(q.type))){const kb=Number(execSync('ps -o rss= -p '+p.id).toString());row[/GPU/i.test(p.type)?'gpuMB':'tabMB']=Math.max(row[/GPU/i.test(p.type)?'gpuMB':'tabMB']||0,Math.round(kb/1e3));}}catch{}
 write('memory.jsonl',row);return row;
}
// Black or one single colour all over is no picture of the sea.
async function picture(){
 const buffer=await limit(page.screenshot({type:'png',timeout:20000}),25000,'screenshot');
 const spread=await run(async src=>{const i=new Image();i.src=src;await i.decode();const c=document.createElement('canvas');c.width=48;c.height=27;const x=c.getContext('2d');x.drawImage(i,0,0,48,27);const d=x.getImageData(0,0,48,18).data;let lo=255,hi=0;for(let k=0;k<d.length;k+=4){const v=(d[k]+d[k+1]+d[k+2])/3;lo=Math.min(lo,v);hi=Math.max(hi,v);}return {lo,hi};},'data:image/png;base64,'+buffer.toString('base64'));
 if(spread.hi<14||spread.hi-spread.lo<4){fault('blank picture',JSON.stringify(spread));fs.writeFileSync(path.join(out,`blank-${Math.round(clock())}.png`),buffer);}
}
const set=(id,value)=>run(([id,v])=>{const e=document.getElementById(id);if(!e||e.disabled)return false;if(e.type==='checkbox')e.checked=v;else e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;},[id,value]);
const press=async(key,ms=60)=>{await limit(page.keyboard.press(key,{delay:ms}),15000,'key '+key);};
const wait=ms=>page.waitForTimeout(ms);
const awake=()=>run(()=>{for(const id of ['settings','help','details','boatPicker','racePreview','courseEditor','startLocationPicker']){const e=document.getElementById(id);if(e&&!e.hidden)e.querySelector('[data-close]')?.click();}document.getElementById('sea').focus({preventScroll:true});});
async function boat(id=pick(BOATS)){act('boat',{id});await run(id=>{document.querySelector(`[data-boat="${id}"]`).click();},id);boats++;await wait(between(150,900));}
const fast=(speed,wave)=>run(([v,h])=>{const {env}=SAILING_GAME;Object.assign(env,{speed:v,waveHeight:h,chop:Math.min(1,h/1.4+.2),gusts:.4});},[speed,wave]);
const DEEP=[[0,-9000],[-1500,-1900],[4,-47],[600,-3000]];
const ACTIONS={
 boat:()=>boat(),
 async weather(){const v={windSpeed:between(0,22),windDirection:Math.round(between(0,359)),waveHeight:between(0,2),chop:between(0,1),gusts:between(0,.6),clouds:between(0,1),rain:random()<.3?between(0,1):0};act('weather',v);await run(v=>{Object.assign(SAILING_GAME.env,{speed:v.windSpeed,direction:v.windDirection,waveHeight:v.waveHeight,chop:v.chop,gusts:v.gusts,clouds:v.clouds,rain:v.rain});},v);for(const id of ['windSpeed','windDirection','waveHeight','clouds','rain'])if(id in v)await set(id,String(v[id]));},
 async camera(){const n=1+Math.floor(random()*6);act('camera',{n});for(let i=0;i<n;i++)await press('c',20);},
 async quality(){const q=Math.floor(random()*5);act('quality',{q});await set('quality',String(q));},
 async motor(){const n=2+Math.floor(random()*5);act('motor',{n});for(let i=0;i<n;i++){await press('m',20);await wait(between(20,250));}},
 async sails(){const keys=['f','1','f','2','f','4','f','6','f','7','f','8'];const n=2*Math.floor(between(2,6));act('sails',{n});for(let i=0;i<n;i++)await press(pick(keys),20);await press('Escape',20);await awake();},
 async pause(){const n=2*Math.floor(between(1,6));act('pause',{n});for(let i=0;i<n;i++){await press('Space',10);await wait(between(5,120));}await run(()=>{if(document.body.classList.contains('paused')){}});},
 async land(){const id=pick(['rib','jetski']),where=pick(['land','town']);act('land',{id,where});await boat(id);
  await run(where=>{const e=document.getElementById('introLaunch'),v=[...e.options].map(o=>o.value);e.value=v.includes(where)?where:v[v.length-1];e.dispatchEvent(new Event('change',{bubbles:true}));},where);await page.evaluate(()=>document.querySelector('#restartButton').click());await wait(400);
  for(let i=0;i<5;i++){await press(pick(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','s']),between(300,1500));if(random()<.7)await press(pick(['e','q','r','Tab']),30);}
  await run(()=>{const e=document.getElementById('introLaunch');e.value=e.options[0].value;e.dispatchEvent(new Event('change',{bubbles:true}));});},
 async topspeed(){const id=pick(['rib','jetski','mahogni','gummi','minijet','ac75','ac72','skiff','29er','windsurfer']);act('topspeed',{id});await boat(id);await fast(between(8,18),between(.6,2));
  await run(at=>{const s=SAILING_GAME.state;Object.assign(s,{x:at[0],y:at[1]});},pick(DEEP));await page.keyboard.down('ArrowUp');for(let i=0;i<4;i++){await wait(between(700,2200));await press(pick(['ArrowLeft','ArrowRight']),between(100,900));}await page.keyboard.up('ArrowUp');},
 async ram(){const v=between(4,22),turn=between(0,6.28);act('ram',{v:+v.toFixed(1),turn:+turn.toFixed(2)});
  await run(([v,a,which])=>{const G=SAILING_GAME,s=G.state,spots=[[-9,127],[-60,60],[20,190],[4,-47],[-1210,-1180],[-520,-2010]],[x,y]=spots[which%spots.length];Object.assign(s,{x:x-Math.cos(a)*25,y:y-Math.sin(a)*25,theta:a,vx:v*Math.cos(a),vy:v*Math.sin(a)});},[v,turn,Math.floor(random()*6)]);await wait(between(1500,5000));},
 async capsize(){const way=pick([1,-1]);act('capsize',{way});await run(w=>{const s=SAILING_GAME.state;s.heel=w*1.7;s.heelRate=w*3;},way);await wait(between(600,6000));},
 async pitchpole(){act('pitchpole');await run(()=>{const s=SAILING_GAME.state;s.pitch=-.8;s.pitchRate=-3;s.vx*=2;s.vy*=2;});await wait(between(500,3000));},
 async restart(){act('restart');await page.evaluate(()=>document.querySelector('#restartButton').click());await wait(between(50,700));},
 async course(){act('course');await run(()=>{document.getElementById('courseStart')?.click();});await wait(300);await awake();},
 async resize(){const n=2+Math.floor(random()*5),sizes=[];for(let i=0;i<n;i++)sizes.push([Math.round(between(340,1900)),Math.round(between(300,1050))]);act('resize',{sizes});for(const [width,height] of sizes){await limit(page.setViewportSize({width,height}),20000,'resize');await wait(between(30,400));}await page.setViewportSize({width:1366,height:768});},
 async tab(){const ms=between(300,7000);act('tab',{ms:Math.round(ms)});const other=await browser.contexts()[0].newPage();await other.bringToFront();await wait(ms);await page.bringToFront();await other.close();await wait(200);},
 async panels(){act('panels');for(const id of ['settingsButton','preferencesButton','boatMenuButton','helpButton','detailsButton']){await run(id=>document.getElementById(id)?.click(),id);await wait(120);await awake();}},
 async keys(){const all=['a','d','w','s','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','q','e','z','x','1','2','3','h','g','n','k','j','l','p','o','i','u','t','y','b','v','0','7','Escape','Enter'],list=[];for(let i=0;i<14;i++)list.push(pick(all));act('keys',{list:list.join(' ')});for(const k of list){await press(k,between(5,160));}await awake();},
 async stall(){const ms=between(400,5000);act('stall',{ms:Math.round(ms)});await run(ms=>{const t=performance.now();while(performance.now()-t<ms);},ms);},
 async sail(){act('sail');for(let i=0;i<3;i++){await press(pick(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']),between(300,1600));}await wait(between(500,4000));}
};
if(process.env.TACK_LOSE)ACTIONS.lose=async()=>{const ms=between(200,3000);act('lose',{ms:Math.round(ms)});await run(ms=>{const gl=SAILING_GAME.scene.renderer.getContext(),x=gl.getExtension('WEBGL_lose_context');if(!x||gl.isContextLost())return;x.loseContext();setTimeout(()=>x.restoreContext(),ms);},ms);await wait(ms+2500);};
const WEIGHT={boat:6,weather:5,camera:5,quality:5,motor:3,sails:3,pause:3,land:2,topspeed:3,ram:5,capsize:3,pitchpole:1,restart:2,course:1,resize:2,tab:2,panels:1,keys:4,stall:1,sail:3,lose:1};
(async()=>{
 browser=await chromium.launch({executablePath:chrome,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-precise-memory-info']});browser._cdp=await browser.newBrowserCDPSession();
 await browser.newContext({viewport:{width:1366,height:768}});await open();
 const only=process.env.TACK_ONLY?.split(','),bag=Object.keys(ACTIONS).filter(k=>!only||only.includes(k)).flatMap(k=>Array(WEIGHT[k]||1).fill(k)),first=await memory('start');console.log('start',JSON.stringify(first));
 let lastBoats=0,lastPicture=0,debt=0,done=0;
 while(Date.now()-begun<minutes*60000){
  const name=pick(bag);done++;
  try{
   await awake();await ACTIONS[name]();const h=await health();
   if(h.dead||h.fatal){fault('game over',h.dead||h.fatal);throw Object.assign(new Error('game over'),{over:true});}
   if(h.bad.length)fault('not a number',JSON.stringify(h));
   if(h.sky)fault('flung away',JSON.stringify(h));
   if(h.lost&&!process.env.TACK_LOSE)fault('graphics lost',JSON.stringify(h));
   if(h.debt>2&&++debt===5)fault('physics behind',JSON.stringify(h));if(h.debt<1)debt=0;
   if(boats-lastBoats>=10){lastBoats=boats;const m=await memory('boats');console.log(JSON.stringify(m));}
   if(clock()-lastPicture>60){lastPicture=clock();await picture();}
  }catch(e){
   if(!e.over)fault(/no answer/.test(e.message)?'frozen':'script',e.message);
   try{await limit(page.close({runBeforeUnload:false}),8000,'close');}catch{}
   try{await open();}catch(q){fault('cannot open',q.message);await browser.close().catch(()=>{});browser=await chromium.launch({executablePath:chrome,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-precise-memory-info']});browser._cdp=await browser.newBrowserCDPSession();await browser.newContext({viewport:{width:1366,height:768}});await open();}
  }
 }
 const last=await memory('end').catch(e=>({error:e.message})),pace=await run(()=>({frames:STRESS.frames,gaps:STRESS.gaps.length,worst:Math.max(0,...STRESS.gaps.map(g=>g[1]))})).catch(()=>null),kinds={};for(const f of faults)kinds[f.kind]=(kinds[f.kind]||0)+1;
 const result={url,minutes:+(clock()/60).toFixed(1),seed:process.argv[4]||1,actions:done,counts,boats,faults:kinds,said,first,last,pace};fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(result,null,1));console.log(JSON.stringify(result));
 await browser.close();process.exit(faults.length?1:0);
})().catch(e=>{fault('stopped',e.stack);process.exit(2);});
