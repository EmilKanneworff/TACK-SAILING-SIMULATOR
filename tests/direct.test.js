'use strict';

// Multiplayer without a live service: the host's window keeps the room, and the
// guests come to it directly. The static server only has the meeting place.
const { test,expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']}});
const PORT=34127;
let frontend;
test.beforeAll(async()=>{frontend=spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:String(PORT)}});await once(frontend.stdout,'data');});
test.afterAll(()=>frontend.kill());

function crew(browser){
  const contexts=[],errors=[];
  return {contexts,errors,async sailor(name,boat='laser',before=()=>{}){
    const context=await browser.newContext({viewport:{width:760,height:480}});contexts.push(context);
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(name+': '+error.stack));
    await page.addInitScript(()=>{
      if(!localStorage.getItem('fri-vind.settings.v3'))localStorage.setItem('fri-vind.settings.v3',JSON.stringify({weather:{speed:7,direction:270,waveHeight:.4,chop:.5,gusts:.1},
        personal:{quality:'low',difficulty:'easy',volume:0}}));
      // No live service to fall back on.
      const Native=window.WebSocket;window.sockets=0;
      window.WebSocket=class extends Native{constructor(...args){super(...args);window.sockets++;}};
    });
    await page.addInitScript(before);
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.locator('#startButton:enabled').waitFor();
    await page.evaluate(boat=>{const select=document.querySelector('#introBoat');select.value=boat;select.dispatchEvent(new Event('change',{bubbles:true}));},boat);
    await page.click('#introLobby');await page.fill('#lobbyName',name);
    return page;
  }};
}
const create=async host=>{await host.click('#lobbyCreate');await expect(host.locator('#lobbyRoom')).toBeVisible({timeout:20000});return host.locator('#lobbyCode').textContent();};
const join=async(page,code)=>{await page.fill('#lobbyCodeInput',code);await page.click('#lobbyJoin');};

test('four sailors share one race from browser to browser, and a fifth is turned away',async({browser})=>{
  test.setTimeout(180000);
  const {contexts,errors,sailor}=crew(browser);
  try{
    const host=await sailor('Vært'),code=await create(host);
    expect(code).toMatch(/^\d{6}$/);
    await expect(host.locator('#lobbyCount')).toHaveText('1 / 4 spillere');
    const guests=await Promise.all([['Anna','dinghy'],['Bo','yacht'],['Carla','ac75']].map(async args=>{
      const page=await sailor(...args);await join(page,code);
      await expect(page.locator('#lobbyRoom')).toBeVisible({timeout:30000});return page;
    }));
    const everyone=[host,...guests];
    for(const page of everyone)await expect(page.locator('#lobbyCount')).toHaveText('4 / 4 spillere');
    const fifth=await sailor('Femte');await join(fifth,code);
    await expect(fifth.locator('#lobbyMessage')).toHaveText('Lobbyen er fuld.',{timeout:30000});
    await contexts.pop().close();

    await host.selectOption('#lobbyMode','course');
    for(const guest of guests)await guest.click('#lobbyReady');
    await host.click('#lobbySail');
    for(const page of everyone)await page.waitForFunction(()=>FriVindLobby.fleet.synced&&FriVindLobby.fleet.boats.size===3);
    // Every helm reaches the host's simulation and returns to all the others.
    for(const guest of guests){
      const id=await guest.evaluate(()=>FriVindLobby.fleet.id);
      await guest.locator('#sea').focus();await guest.keyboard.down('ArrowRight');
      try{for(const page of everyone)if(page!==guest)await page.waitForFunction(id=>FriVindLobby.fleet.boats.get(id)?.steerIntent===1,id);}
      finally{await guest.keyboard.up('ArrowRight');}
      await guest.keyboard.press('Digit0');
    }
    const look=()=>Promise.all(everyone.map(page=>page.evaluate(()=>({time:FriVindLobby.fleet.serverTime,at:performance.now(),phase:FriVindLobby.fleet.phase,sockets}))));
    const before=await look();await host.waitForTimeout(6000);const after=await look();
    after.forEach((view,i)=>{
      const pace=(view.time-before[i].time)*1000/(view.at-before[i].at);
      console.log('DIRECT',JSON.stringify({pace:+pace.toFixed(2),phase:view.phase,sockets:view.sockets}));
      expect(pace).toBeGreaterThan(.8);expect(view.sockets).toBe(0);expect(['countdown','race']).toContain(view.phase);
    });
    expect(Math.max(...after.map(v=>v.time))-Math.min(...after.map(v=>v.time))).toBeLessThan(1);
    await guests[2].close();
    const time=await host.evaluate(()=>FriVindLobby.fleet.serverTime);
    for(const page of [host,guests[0],guests[1]])await page.waitForFunction(time=>FriVindLobby.fleet.serverTime>time+1,time);
    // The host's window is the room: with it the game is over, and everyone is told.
    await host.close();
    for(const page of guests.slice(0,2))await expect(page.locator('#lobbyMessage')).toHaveText(/Værten har lukket|Lobbyen findes ikke|Sessionen er afsluttet/,{timeout:45000});
    expect(errors).toEqual([]);
  }finally{await Promise.all(contexts.map(context=>context.close()));}
});

test('a guest who loses the line gets his seat back, and a host who leaves closes the game',async({browser})=>{
  test.setTimeout(120000);
  const {contexts,errors,sailor}=crew(browser);
  try{
    const keep=()=>{const Native=window.RTCPeerConnection;window.lines=[];window.RTCPeerConnection=class extends Native{constructor(...args){super(...args);window.lines.push(this);}};};
    const host=await sailor('Vært','ferry'),code=await create(host),guest=await sailor('Anna','laser',keep);
    await join(guest,code);await expect(guest.locator('#lobbyRoom')).toBeVisible({timeout:30000});
    await host.click('#lobbySail');
    for(const page of [host,guest])await page.waitForFunction(()=>FriVindLobby.fleet.synced&&FriVindLobby.fleet.boats.size===1);
    const id=await guest.evaluate(()=>FriVindLobby.fleet.id);
    await guest.evaluate(()=>lines.at(-1).close());
    await guest.waitForFunction(()=>lines.length>1&&FriVindLobby.fleet.synced,null,{timeout:40000});
    expect(await guest.evaluate(()=>FriVindLobby.fleet.id)).toBe(id);
    await expect(host.locator('#lobbyCount')).toHaveText('2 / 4 spillere');
    await host.evaluate(()=>document.getElementById('lobbyLeave').click());
    await expect(guest.locator('#lobbyMessage')).toHaveText('Værten har lukket spillet.',{timeout:20000});
    await expect(guest.locator('#lobbyConnect')).toBeVisible();
    const late=await sailor('Sen');await join(late,code);
    await expect(late.locator('#lobbyMessage')).toHaveText('Lobbyen findes ikke.',{timeout:20000});
    expect(errors).toEqual([]);
  }finally{await Promise.all(contexts.map(context=>context.close()));}
});
