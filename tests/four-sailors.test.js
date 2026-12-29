'use strict';

// The public setup: the relay carries messages and the host's browser sails
// every boat in a worker. Four people, four boats, one of them on a slow link.
const { test,expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']}});

test('four sailors share one race through the public relay and a fifth is turned away',async({ browser })=>{
  test.setTimeout(180000);
  const live=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'33119',TACK_LIVE_AUTHORITY:'browser'}});
  const frontend=spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:'34119'}});
  const contexts=[],errors=[];
  try {
    await Promise.all([live,frontend].map(p=>once(p.stdout,'data')));
    const url='http://127.0.0.1:34119/';
    async function sailor(name,boat,delay=0) {
      const context=await browser.newContext({viewport:{width:760,height:480}});
      contexts.push(context);
      const page=await context.newPage();
      page.on('pageerror',error=>errors.push(name+': '+error.stack));
      await page.addInitScript(delay=>{
        window.FRI_VIND_REALTIME_URL='ws://127.0.0.1:33119';
        localStorage.setItem('fri-vind.settings.v3',JSON.stringify({weather:{speed:7,direction:270,waveHeight:.4,chop:.5,gusts:.1},
          personal:{quality:'low',difficulty:'easy',volume:0}}));
        const Native=window.WebSocket;
        window.frames={largest:0,count:0};
        window.WebSocket=class extends Native{
          constructor(...args){
            super(...args);
            this.addEventListener('message',({data})=>{if(data.includes('"type":"snapshot"')){frames.count++;frames.largest=Math.max(frames.largest,data.length);}});
          }
          send(data){ if(!delay)super.send(data);else setTimeout(()=>{if(this.readyState===Native.OPEN)super.send(data);},delay); }
        };
      },delay);
      await page.goto(url);
      await page.locator('#startButton:enabled').waitFor();
      await page.evaluate(boat=>{const select=document.querySelector('#introBoat');select.value=boat;select.dispatchEvent(new Event('change',{bubbles:true}));},boat);
      await page.click('#introLobby');
      await page.fill('#lobbyName',name);
      return page;
    }
    const host=await sailor('Vært','laser');
    await host.click('#lobbyCreate');
    await expect(host.locator('#lobbyRoom')).toBeVisible();
    await expect(host.locator('#lobbyCount')).toHaveText('1 / 4 spillere');
    const code=await host.locator('#lobbyCode').textContent();
    const guests=await Promise.all([['Anna','dinghy',0],['Bo','yacht',90],['Carla','ac75',0]].map(async args=>{
      const page=await sailor(...args);
      await page.click('#lobbyTabJoin');await page.fill('#lobbyCodeInput',code);
      await page.click('#lobbyJoin');
      await expect(page.locator('#lobbyRoom')).toBeVisible();
      return page;
    }));
    const everyone=[host,...guests];
    for(const page of everyone)await expect(page.locator('#lobbyCount')).toHaveText('4 / 4 spillere');

    const fifth=await sailor('Femte','laser');
    await fifth.click('#lobbyTabJoin');await fifth.fill('#lobbyCodeInput',code);
    await fifth.click('#lobbyJoin');
    await expect(fifth.locator('#lobbyMessage')).toHaveText('Lobbyen er fuld.');
    await contexts.pop().close();

    await host.selectOption('#lobbyMode','course');
    for(const guest of guests)await guest.click('#lobbyReady');
    await host.click('#lobbySail');
    for(const page of everyone)await page.waitForFunction(()=>FriVindLobby.fleet.synced&&FriVindLobby.fleet.boats.size===3);

    // Every helm reaches the host's simulation and returns to all the others.
    for(const guest of guests){
      const id=await guest.evaluate(()=>FriVindLobby.fleet.id);
      await guest.locator('#sea').focus();
      await guest.keyboard.down('ArrowRight');
      try{
        for(const page of everyone)if(page!==guest)
          await page.waitForFunction(id=>FriVindLobby.fleet.boats.get(id)?.steerIntent===1,id);
      }finally{await guest.keyboard.up('ArrowRight');}
      await guest.keyboard.press('Digit0');
    }
    const before=await Promise.all(everyone.map(page=>page.evaluate(()=>({time:FriVindLobby.fleet.serverTime,at:performance.now()}))));
    await host.waitForTimeout(6000);
    const after=await Promise.all(everyone.map(page=>page.evaluate(()=>({
      time:FriVindLobby.fleet.serverTime,at:performance.now(),phase:FriVindLobby.fleet.phase,frames:window.frames,
      boats:[...FriVindLobby.fleet.boats].map(([id,s])=>[id,s.boatId,Math.round(s.x),Math.round(s.y)])}))));
    // Once under way every sailor sees all four in the same list.
    for(const page of everyone)await page.waitForFunction(()=>{
      const fleet=FriVindLobby.fleet;
      return SAILING_GAME.standings().length===4&&(SAILING_GAME.course.phase!=='racing'||document.querySelectorAll('#raceStandings li').length===4)&&fleet.races[fleet.id];
    });
    after.forEach((view,i)=>{
      const pace=(view.time-before[i].time)*1000/(view.at-before[i].at);
      console.log('SAILOR',JSON.stringify({pace:+pace.toFixed(2),frames:view.frames,phase:view.phase}));
      expect(pace).toBeGreaterThan(.8);
      expect(view.frames.largest).toBeLessThan(128*1024);
      expect(new Set(view.boats.map(boat=>boat[1])).size).toBe(3);
      expect(['countdown','race']).toContain(view.phase);
    });
    expect(Math.max(...after.map(v=>v.time))-Math.min(...after.map(v=>v.time))).toBeLessThan(1);

    // One guest leaves mid-race. The other three keep sailing.
    await guests[2].close();
    const time=await host.evaluate(()=>FriVindLobby.fleet.serverTime);
    for(const page of [host,guests[0],guests[1]])await page.waitForFunction(time=>FriVindLobby.fleet.serverTime>time+1,time);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(contexts.map(context=>context.close()));
    live.kill();frontend.kill();
  }
});
