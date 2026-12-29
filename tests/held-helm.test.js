const {test,expect}=require('@playwright/test');
const path=require('path'),{pathToFileURL}=require('url');
const {createSimulation}=require('../assets/simulation/node.js');
const HeldHelm=require('../assets/held-helm.js'),Look=require('../assets/look-around.js');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=pathToFileURL(path.resolve('index.html')).href,DEG=Math.PI/180,DT=1/60;

for(const boatId of ['laser','dinghy','yacht','ac75','ac72','ferry','rib','jetski','mahogni','skiff','29er','longship','gummi','minijet','optimist','speedboat'])test(boatId+' keeps the rudder angle the player leaves',()=>{
  const sim=createSimulation(),P=sim.physics,helm=new HeldHelm(P);
  const env={...P.DEFAULT_ENV,boatId,difficulty:'hard',speed:6,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false,helmHold:true};
  const s=sim.createBoat(boatId,{x:0,y:-13000,theta:90*DEG,vx:0,vy:4,sheet:.5},env);
  const run=(seconds,push)=>{
    for(let i=0;i<seconds*60;i++){
      helm.step(push,s,env,DT);
      sim.stepBoat(s,{steer:helm.steer(s,env),steerDigital:false,trim:0,crewPose:2,helmHold:true,difficulty:'hard',
        ...(boatId==='ferry'&&{motor:{throttle:.5}})},env,DT);
    }
  };
  run(.25,1);const set=helm.angle;
  expect(set).toBeGreaterThan(1*DEG);
  run(boatId==='ferry'?2:.6,0);
  const before=s.rudder;expect(Math.abs(before-set)).toBeLessThan(.35*DEG);
  // She turns, speeds up and slows down; the blade stays where it was put.
  for(let i=0;i<8;i++){run(.5,0);if(s.capsized||s.recovering||P.helmLimit(s,env)<set)break;expect(Math.abs(s.rudder-set)).toBeLessThan(.6*DEG);}
  expect(helm.angle).toBe(set);
});

test('the opposite key brings the rudder back and stops amidships',()=>{
  const sim=createSimulation(),P=sim.physics,helm=new HeldHelm(P),env={...P.DEFAULT_ENV,boatId:'yacht'};
  const s=sim.createBoat('yacht',{x:0,y:-13000,vx:3},env);
  for(let i=0;i<30;i++)helm.step(1,s,env,DT);
  helm.step(0,s,env,DT);expect(helm.angle).toBeGreaterThan(5*DEG);
  let steps=0;while(helm.angle!==0&&steps++<120)helm.step(-1,s,env,DT);
  expect(helm.angle).toBe(0);
  for(let i=0;i<5;i++)helm.step(-1,s,env,DT);expect(helm.angle).toBe(0);
  for(let i=0;i<20;i++)helm.step(-1,s,env,DT);expect(helm.angle).toBeLessThan(-1*DEG);
  // Going astern the same key still takes the bow the same way.
  helm.centre();s.helmFlowSign=-1;for(let i=0;i<10;i++)helm.step(1,s,env,DT);
  expect(helm.angle).toBeLessThan(0);expect(helm.steer(s,env)).toBeGreaterThan(0);
  helm.set(.03,s,env);expect(helm.angle).toBe(0);
  helm.set(-.5,s,env);expect(helm.share(s,env)).toBeCloseTo(-.5,6);
});

test('looking around returns to the course when it is let go',()=>{
  const look=new Look();
  look.move({pointerId:1,clientX:300,clientY:0});expect(look.active).toBe(false);
  look.press({pointerId:1,clientX:0,clientY:0});look.move({pointerId:2,clientX:400,clientY:0});expect(look.yaw).toBe(0);
  // The mouse pulls the picture along: a pull to the right shows what lies to the left.
  look.move({pointerId:1,clientX:200,clientY:30});expect(look.yaw).toBeLessThan(-.9);expect(look.pitch).toBeLessThan(0);
  look.settle(1);expect(look.yaw).toBeLessThan(-.9);
  look.lift({pointerId:1});for(let i=0;i<90;i++)look.settle(DT);expect(look.active).toBe(false);
  // A finger pulls the picture along: a pull to the right shows what lies to the left.
  look.press({pointerId:4,pointerType:'touch',clientX:0,clientY:0});look.move({pointerId:4,clientX:200,clientY:30});expect(look.yaw).toBeLessThan(-.9);expect(look.pitch).toBeLessThan(0);
  look.lift({pointerId:4});for(let i=0;i<90;i++)look.settle(DT);expect(look.active).toBe(false);
  look.hold(true);look.move({pointerId:9,clientX:50,clientY:0});look.move({pointerId:9,clientX:150,clientY:0});expect(look.yaw).toBeGreaterThan(.4);
  look.release();expect(look.held).toBe(false);
});

test('the rudder and the view answer keys, mouse and pause in the game',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.click('#startButton');
  const rudder=()=>page.evaluate(()=>SAILING_GAME.state.rudder);
  await page.keyboard.down('ArrowRight');await page.waitForTimeout(250);await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(500);const held=await rudder();expect(held).toBeGreaterThan(.03);
  await page.waitForTimeout(700);expect(Math.abs(await rudder()-held)).toBeLessThan(.02);
  await expect(page.locator('#helmIntent')).toHaveText('Holdt · styrbord');
  await page.keyboard.press('Space');await page.keyboard.press('Space');await page.waitForTimeout(300);
  await expect(page.locator('#helmIntent')).toHaveText('Holdt · styrbord');
  await page.keyboard.press('Digit0');await expect(page.locator('#helmIntent')).toHaveText(/^(Ror · neutral|Holder kursen)$/);
  const heading=()=>page.evaluate(()=>{const v=SAILING_GAME.scene.camera.getWorldDirection(new THREE.Vector3());return Math.atan2(-v.z,v.x)-SAILING_GAME.state.theta;});
  const turned=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  const size=page.viewportSize(),x=size.width/2,y=size.height*.4;
  for(let camera=0;camera<5;camera++){
    await page.waitForTimeout(500);const start=await heading();
    await page.mouse.move(x,y);await page.mouse.down({button:camera%2?'right':'left'});await page.mouse.move(x+220,y,{steps:4});await page.waitForTimeout(150);
    if(camera!==1)expect(turned(await heading(),start)).toBeGreaterThan(.6);
    await page.mouse.up({button:camera%2?'right':'left'});await page.waitForTimeout(1100);
    if(camera!==1)expect(turned(await heading(),start)).toBeLessThan(.35);
    await page.keyboard.press('KeyC');
  }
  await page.waitForTimeout(400);const start=await heading();
  await page.keyboard.down('KeyG');await page.mouse.move(x,y);await page.mouse.move(x+220,y,{steps:4});await page.waitForTimeout(150);
  expect(turned(await heading(),start)).toBeGreaterThan(.6);await page.keyboard.up('KeyG');
  await page.evaluate(()=>{const box=document.getElementById('helmLock');box.checked=false;box.dispatchEvent(new Event('change'));SAILING_GAME.env.helmHold=false;});
  await page.keyboard.down('ArrowRight');await page.waitForTimeout(250);await page.keyboard.up('ArrowRight');await page.waitForTimeout(600);
  expect(Math.abs(await rudder())).toBeLessThan(.01);
  expect(errors).toEqual([]);
});

test('every wheel turns the way the bow goes, and the ferry wheel leads her rudder',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env}=SAILING_GAME,P=SailPhysics,out={};
    // Seen by the helmsman, how far the top of the wheel has moved to starboard.
    const top=(wheel,s)=>{scene.boatRoot.updateMatrixWorld(true);const at=y=>wheel.localToWorld(new THREE.Vector3(0,y,0));
      return at(.2).sub(at(0)).applyAxisAngle(new THREE.Vector3(0,1,0),-s.theta).z;};
    for(const boatId of ['yacht','ac75','ac72','ferry']){
      const e={...env,boatId,waveHeight:0,chop:0},s=TackSimulation.createBoat(boatId,{x:0,y:-13000,theta:.6,vx:3,vy:2},e);
      scene.buildBoat(boatId);out[boatId]=[];
      const wheel=boatId==='ferry'?scene.ferry.wheel:boatId==='yacht'?scene.helmWheel:scene.acHelmWheels[0];
      if(!wheel){out[boatId]=null;continue;}
      for(const side of [1,-1]){
        s.rudder=s.helmTarget=side*.15;s.heel=s.pitch=0;
        for(let i=0;i<90;i++){s.time+=1/60;scene.updateBoat(s,e,1/60);}
        out[boatId].push(top(wheel,s));
      }
      if(boatId==='ferry'){
        const angle=()=>wheel.rotation.x;s.rudder=0;s.helmTarget=0;for(let i=0;i<120;i++){s.time+=1/60;scene.updateBoat(s,e,1/60);}
        out.rest=angle();s.helmTarget=.4;for(let i=0;i<20;i++){s.time+=1/60;scene.updateBoat(s,e,1/60);}out.lead=angle();
      }
    }
    return out;
  });
  for(const boat of ['yacht','ac75','ferry']){expect(result[boat][0],boat).toBeGreaterThan(.03);expect(result[boat][1],boat).toBeLessThan(-.03);}
  expect(Math.abs(result.rest)).toBeLessThan(.01);expect(result.lead).toBeGreaterThan(.5);
});

// Two short taps in a tack leave about 4 degrees of rudder, and she hangs in the
// wind. The coach says what is missing while she still has way on.
test('the cruiser asks for more rudder when a tack is begun with two taps',async({page})=>{
  await page.clock.install();
  await page.goto(game);
  await page.selectOption('#introDifficulty','hard');
  await page.evaluate(()=>{const b=document.getElementById('introBoat');b.value='yacht';b.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('startButton').click();});
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+500));
  await page.evaluate(()=>{
    const P=SailPhysics,{env,state}=SAILING_GAME;
    Object.assign(env,{speed:8,direction:0,waveHeight:0,chop:0,gusts:0,shelter:false});
    const theta=135*P.DEG;
    Object.assign(state,P.createState({boatId:'yacht',x:0,y:-5000,theta,vx:3.6*Math.cos(theta),vy:3.6*Math.sin(theta),sheet:.85},env));
    SailingWeather.initialize(state,env);
    document.getElementById('sea').focus({preventScroll:true});
  });
  await page.clock.runFor(1000);
  for(let i=0;i<2;i++){await page.keyboard.down('ArrowRight');await page.clock.runFor(250);await page.keyboard.up('ArrowRight');await page.clock.runFor(750);}
  await expect(async()=>{await page.clock.runFor(500);expect(await page.locator('#coachText').textContent()).toBe('Mere ror til vendingen');}).toPass({timeout:120000,intervals:[10]});
  await expect(page.locator('#coachSub')).toContainText('→');
});
