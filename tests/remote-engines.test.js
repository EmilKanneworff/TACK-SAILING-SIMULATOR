'use strict';

// Another sailor's boat is drawn by the same code as your own. It must work
// with its own propeller race and lines, not with yours: an engine boat met by
// one with fewer engines threw an error in every picture until the game stopped.
const { test,expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']}});
const PORT=34137;
// Every boat that has a propulsion of her own, and the sailing boats with an inboard.
const sim=require('../assets/simulation/node').createSimulation();
const BOATS=sim.profiles.ALL.filter(c=>c.propulsion||sim.gear.ENGINE[c.id]).map(c=>c.id);
let frontend;
test.beforeAll(async()=>{frontend=spawn(process.execPath,['server/static.js'],{env:{...process.env,FRONTEND_PORT:String(PORT)}});await once(frontend.stdout,'data');});
test.afterAll(()=>frontend.kill());

test('every engine boat can meet every other one, both under way',async({page})=>{
  test.setTimeout(6000*BOATS.length**2);
  const errors=[];page.on('pageerror',error=>errors.push(error.stack));
  await page.addInitScript(()=>localStorage.setItem('fri-vind.settings.v3',JSON.stringify({weather:{speed:4.5,direction:250,waveHeight:.2,chop:.45,gusts:.1},
    personal:{quality:'low',difficulty:'easy',volume:0}})));
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.locator('#startButton:enabled').waitFor();
  await page.click('#startButton',{force:true});
  await page.waitForFunction(()=>SAILING_GAME.state.time>.2);
  await page.addScriptTag({url:'assets/simulation/live-room.js'});
  const failed=[];
  for(const own of BOATS){
    // One call to the page for each own boat: the game's own loop waits meanwhile.
    failed.push(...await page.evaluate(({own,others})=>{
      const {RoomSimulation,neutral,roomWeather}=TackLiveRoom,world=SAILING_GAME.scene,env=SAILING_GAME.env,failed=[];
      const finite=(value,seen=new Set())=>{
        if(typeof value==='number')return !Number.isNaN(value);
        if(!value||typeof value!=='object'||seen.has(value))return true;
        seen.add(value);return Object.values(value).every(part=>finite(part,seen));
      };
      const placed=root=>{let ok=true;root.traverse(n=>{ok&&=[n.position.x,n.position.y,n.position.z,n.quaternion.x,n.quaternion.w].every(Number.isFinite);});return ok;};
      for(const other of others){
        try{
          const room=new RoomSimulation(roomWeather({speed:4.5,direction:250,waveHeight:.2,chop:.45,gusts:.1}));
          const players=new Map([['me',own],['o',other]].map(([id,boat],slot)=>[id,{id,name:id,boat,slot,ws:true,control:neutral(),inputAt:0,lastSeq:-1}]));
          room.configure({mode:'free',courseType:'gates',courseVariant:'short'});room.start(players);
          let mine;
          const fleet=new FriVindFleet({scene:()=>world,env:()=>env,state:()=>mine},()=>{});
          Object.assign(fleet,{inWorld:true,session:'test',id:'me',players:[{id:'o',name:'o',boat:other}]});
          world.buildBoat(own);
          for(let step=0,now=0;step<150;step++){
            now+=1000/60;
            for(const p of players.values()){p.control={...neutral(),steer:.3,motor:{throttle:1},gear:{engine:1},difficulty:'easy'};p.inputAt=now;}
            room.step(players,now);
            const packet=JSON.parse(JSON.stringify(room.packet()));
            mine=packet.boats.me;const theirs=packet.boats.o;
            world.camera.position.set(theirs.x+12,6,-theirs.y);
            // The game draws your own boat a little behind the step the others are drawn at.
            // With the same time for both, a shared race would stand still and hide the fault.
            world.updateBoat({...mine,time:mine.time-1/120},env,1/60);
            fleet.boats.set('o',theirs);
            const actor=fleet.actors.get('o');if(actor)actor.lastDetailAt=0;
            fleet.render(1/60);
          }
          const actor=fleet.actors.get('o');
          if(!actor)failed.push(own+' meets '+other+': the other boat was never drawn');
          else{
            if(!finite(mine)||!finite(fleet.boats.get('o'))||!placed(actor.boatRoot)||!placed(world.boatRoot))failed.push(own+' meets '+other+': not a number');
            for(const part of ['race','sheetRope','tubeView'])if(actor[part]&&actor[part]===world[part])failed.push(own+' meets '+other+': shares '+part);
          }
          fleet.clear();
        }catch(error){failed.push(own+' meets '+other+': '+error.message);}
      }
      return failed;
    },{own,others:BOATS}));
  }
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});
