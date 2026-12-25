const { introOption, openSails, closeSails, sailDial, pressSail } = require('../scripts/browser-setup.cjs');
const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
test('cruiser spinnaker builds force smoothly and leaves the jib to the sailor',async({page})=>{
 test.setTimeout(90000);await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const result=await page.evaluate(()=>{const P=SailPhysics,env={...SAILING_GAME.env,boatId:'yacht',speed:7,direction:0,waves:0,gusts:0,crewPose:2,helmHold:true};
 function voyage(spinnaker,jibDown=false){const s=P.createState({boatId:'yacht',x:0,y:-13000,theta:-Math.PI/2,vx:0,vy:-2,sheet:.42},env),samples=[];for(let i=0;i<1200;i++){P.step(s,{steer:0,trim:0,crewPose:2,spinnaker,rig:{jibDown}},env,1/60);if(i%60===59)samples.push({t:s.time,jibArea:s.sail?.jib?.area,speed:Math.hypot(s.vx,s.vy),hoist:s.spinnaker?.hoist,fill:s.spinnaker?.fill,drive:s.sail?.spinnaker?.drive||0,jib:s.sail?.jib?.drive,heel:s.heel})}return samples}
 return {normal:voyage(false),spin:voyage(true),rolled:voyage(true,true),jibArea:SailingBoats.get('yacht').jibArea};});
 const end=result.spin.at(-1),baseline=result.normal.at(-1);console.log('SPIN',JSON.stringify({baseline:baseline.speed,withSpinnaker:end.speed,fill:end.fill,drive:end.drive,jib:end.jib}));expect(end.hoist).toBeGreaterThan(.95);expect(end.fill).toBeGreaterThan(.3);expect(end.drive).toBeGreaterThan(100);const rolled=result.rolled.at(-1);expect(end.jibArea).toBe(result.jibArea);expect(rolled.jibArea).toBe(0);expect(Math.abs(rolled.jib)).toBeLessThan(.01);expect(rolled.drive).toBeGreaterThan(end.drive);expect(end.speed).toBeGreaterThan(baseline.speed);expect(result.spin.every(x=>Number.isFinite(x.speed)&&Number.isFinite(x.heel))).toBe(true);
});
test('spinnaker dial animates the actual sail and retracts it',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);await (await introOption(page, '#introBoat')).selectOption('yacht');await page.click('#startButton');await openSails(page);await expect(sailDial(page,'spinnaker')).toHaveAttribute('aria-pressed','false');await closeSails(page);await pressSail(page,'spinnaker');await openSails(page);await expect(sailDial(page,'spinnaker')).toHaveAttribute('aria-pressed','true');await closeSails(page);await page.waitForFunction(()=>SAILING_GAME.state.spinnaker?.hoist>.2);expect(await page.evaluate(()=>SAILING_GAME.scene.spinnakerMesh.visible)).toBe(true);await pressSail(page,'spinnaker');await page.waitForFunction(()=>SAILING_GAME.state.spinnaker?.phase==='down',{timeout:15000});await openSails(page);await expect(sailDial(page,'spinnaker')).toHaveAttribute('aria-pressed','false');await closeSails(page);
});
test('catamaran uses one wing area and a separate jib',async({page})=>{await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);const r=await page.evaluate(()=>{const e={...SAILING_GAME.env,boatId:'ac72',speed:8},s=SailPhysics.createState({boatId:'ac72'},e),a=SailPhysics.aero(s,e);return{area:SailingBoats.get('ac72').sailArea,main:a.main?.area,jib:a.jib?.area,flap:s.wing?.flap}});expect(r.main+r.jib).toBe(r.area);expect(r.jib).toBeGreaterThan(0)});
test('both gybes move the spinnaker side gradually and assistance lowers it after sailing too high',async({page})=>{
 test.setTimeout(90000);await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const runs=await page.evaluate(()=>{
  const P=SailPhysics,env={...SAILING_GAME.env,boatId:'yacht',speed:7,direction:0,waves:0,gusts:0,difficulty:'easy'};
  return [-1,1].map(direction=>{
   const theta=-Math.PI/2+direction*.4;
   const state=P.createState({boatId:'yacht',x:0,y:-13000,theta,vx:2*Math.cos(theta),vy:2*Math.sin(theta),sheet:.42},env);
   const points=[];
   // Turning up far enough takes about 26 seconds. Allow the four-second
   // overload timer and subsequent lowering to finish on both tacks.
   for(let i=0;i<38*60;i++){
    P.step(state,{steer:i<8*60?0:direction,steerDigital:true,trim:0,crewPose:2,spinnaker:true},env,1/60);
    if(i%6===0){
     const {sideBlend:side,fill,phase,hoist,waitingFor}=state.spinnaker;
     points.push({t:state.time,side,fill,phase,hoist,waitingFor,drive:state.sail.spinnaker?.drive||0,capsized:state.capsized});
    }
   }
   return points;
  });
 });
 for(const points of runs){const before=points.find(x=>x.t>7.9),after=points.find(x=>x.t>14.9),refilled=Math.max(...points.filter(x=>x.t>12&&x.t<16&&x.side*before.side<0).map(x=>x.fill));expect(before.side*after.side).toBeLessThan(0);expect(after.phase).toBe('up');/* She keeps turning, so the sail fills on the new side and spills again; when depends on the wave she gybed on. */expect(refilled).toBeGreaterThan(.6);expect(points.filter(x=>x.t<15).every(x=>!x.capsized)).toBe(true);expect(Math.max(...points.slice(1).map((x,i)=>Math.abs(x.side-points[i].side)))).toBeLessThan(.2);expect(points.at(-1)).toMatchObject({phase:'waiting',hoist:0,waitingFor:'course'});expect(points.at(-1).drive).toBeLessThan(1);}
});

test('rounding up keeps the sail flogging on hard and douses it on easy',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);
 const results=await page.evaluate(()=>{
  const P=SailPhysics,D=P.DEG,boatId='yacht';
  return ['code0','gennaker','spinnaker'].flatMap(type=>['hard','easy'].map(difficulty=>{
   const env={...P.DEFAULT_ENV,boatId,speed:8,direction:0,waves:0,gusts:0,shelter:false,ironsHelp:false,difficulty};
   const theta=(type==='code0'?0:type==='gennaker'?-35:-65)*D,sheet=SailingBoats.cruiserSails[type].sheet;
   const s=P.createState({boatId,x:0,y:-5000,theta,vx:2*Math.cos(theta),vy:2*Math.sin(theta),sheet},env);
   function steerTo(target,seconds){
    for(let i=0;i<seconds*60;i++){
     const steer=P.clamp(-2.5*P.wrap(target-s.theta)+1.2*s.omega,-1,1);
     P.step(s,{steer,steerDigital:false,crewPose:2,spinnaker:true,downwindType:type},env,1/60);
    }
    return {...s.spinnaker,speed:s.speed,drive:s.sail.spinnaker?.drive??0,capsized:s.capsized,awa:s.wind.awa/D};
   }
   const filled=steerTo(theta,11),windward=steerTo(46*D,26),filledAgain=steerTo(theta,32);
   return {type,difficulty,filled,windward,filledAgain};
  }));
 });
 for(const {type,difficulty,filled,windward,filledAgain} of results){
  const label=type+' '+difficulty;
  expect(filled,label).toMatchObject({hoist:1,capsized:false});
  expect(filled.drive,label).toBeGreaterThan(200);
  expect(filled.flutter,label).toBeLessThan(.06);
  expect(filledAgain,label).toMatchObject({type,hoist:1,capsized:false});
  expect(filledAgain.drive,label).toBeGreaterThan(200);
  expect(Math.abs(windward.awa),label).toBeLessThan(Math.abs(filled.awa)-5);
  if(difficulty==='hard'){
   expect(windward,label).toMatchObject({type,phase:'up',hoist:1,capsized:false});
   expect(windward.luff,label).toBeGreaterThan(Math.max(.6,filled.luff+.25));
   expect(windward.flutter,label).toBeGreaterThan(filled.flutter*2);
   expect(windward.fill,label).toBeLessThan(filled.fill*.4);
   expect(windward.drive,label).toBeLessThan(0);
   expect(windward.speed,label).toBeLessThan(filled.speed*.55);
  }else{
   expect(windward,label).toMatchObject({phase:'waiting',hoist:0,waitingFor:'course',capsized:false,flutter:0});
  }
 }
});

test('the racer hoists, trims and douses her gennaker from the sail menu',async({page})=>{
 test.setTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 await (await introOption(page,'#introBoat')).selectOption('dinghy');await page.click('#startButton');
 await openSails(page);
 await expect(sailDial(page,'gennaker')).toBeVisible();
 for(const type of ['code0','spinnaker'])await expect(sailDial(page,type)).toHaveCount(0);
 await closeSails(page);
 await page.evaluate(()=>{
  const {state:s,env:e}=SAILING_GAME,D=SailPhysics.DEG;
  Object.assign(e,{speed:6,direction:0,gusts:0,shelter:false});
  Object.assign(s,SailPhysics.createState({boatId:'dinghy',x:0,y:-13000,theta:-50*D,vx:3*Math.cos(50*D),vy:-3*Math.sin(50*D),sheet:.3},e));
 });
 await pressSail(page,'gennaker');
 await openSails(page);await expect(sailDial(page,'gennaker')).toHaveAttribute('aria-pressed','true');
 await page.waitForFunction(()=>SAILING_GAME.state.spinnaker?.hoist>.9,null,{timeout:30000});
 await expect(sailDial(page,'gennaker')).toContainText('103m²');await closeSails(page);
 expect(await page.evaluate(()=>{const w=SAILING_GAME.scene,m=w.gennakerMesh;return {visible:m.visible,tip:w.racerSprit.position.x+w.racerSprit.scale.y/2,tack:w.model.gennakerTackX};}))
  .toMatchObject({visible:true,tip:expect.closeTo(6.75,2),tack:6.75});
 // The arrows stay with the mainsheet until the sailor picks the gennaker's.
 await page.locator('[data-sheet-sail=gennaker]').click();
 await page.keyboard.down('ArrowDown');
 await page.waitForFunction(()=>Number.isFinite(SAILING_GAME.state.cruiserRig?.extraSheet)&&SAILING_GAME.state.cruiserRig.extraSheet<SAILING_GAME.state.spinnaker.ideal,null,{timeout:15000});
 await page.keyboard.up('ArrowDown');
 await pressSail(page,'gennaker');
 await page.waitForFunction(()=>SAILING_GAME.state.spinnaker?.phase==='down',null,{timeout:30000});
 await openSails(page);await expect(sailDial(page,'gennaker')).toHaveAttribute('aria-pressed','false');await closeSails(page);
 expect(await page.evaluate(()=>SAILING_GAME.scene.gennakerMesh.visible)).toBe(false);
 expect(errors).toEqual([]);
});

test('sail numbers read from left to right on both sides of every sail',async({page})=>{
 test.setTimeout(90000);await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const results=await page.evaluate(()=>{
  const T=THREE,scene=SAILING_GAME.scene,renderer=scene.renderer,target=new T.WebGLRenderTarget(200,120),out=[];
  const camera=new T.OrthographicCamera(-1,1,.6,-.6,.1,10),stage=new T.Scene();stage.add(new T.AmbientLight('#fff',3));
  // A flat test cloth whose only marking is a box with one dark end.
  const canvas=document.createElement('canvas');canvas.width=200;canvas.height=120;const q=canvas.getContext('2d');
  q.fillStyle='#fff';q.fillRect(0,0,200,120);q.fillStyle='#000';q.fillRect(40,40,30,40);canvas.sailMarks=[[40,40,160,80]];
  const map=new T.CanvasTexture(canvas),material=new T.MeshStandardMaterial({map,side:T.DoubleSide});
  material.onBeforeCompile=scene.readableMarks(material);stage.add(new T.Mesh(new T.PlaneGeometry(2,1.2),material));
  for(const side of [1,-1]){
   camera.position.set(0,0,3*side);camera.lookAt(0,0,0);renderer.setRenderTarget(target);renderer.render(stage,camera);
   const p=new Uint8Array(200*120*4);renderer.readRenderTargetPixels(target,0,0,200,120,p);renderer.setRenderTarget(null);
   const at=x=>p[(60*200+x)*4];out.push({side,left:at(55),right:at(145)});
  }
  const marks=['laser','dinghy','yacht','ac75','ac72'].map(id=>{
   const actor=scene.createBoatActor(id),sails=[actor.sailMesh,actor.sailSkinMesh,actor.wingFlap].filter(Boolean);
   return {id,count:Math.min(...sails.map(m=>m.material.map.image.sailMarks?.length??0)),compiled:sails.every(m=>{const s={uniforms:{},vertexShader:'',fragmentShader:'#include <map_fragment>\n#include <normal_fragment_maps>'};m.material.onBeforeCompile(s);return s.fragmentShader.includes('textureGrad(map,at');})};
  });
  return {out,marks};
 });
 for(const {side,left,right} of results.out){expect(left,'side '+side).toBeLessThan(60);expect(right,'side '+side).toBeGreaterThan(120);}
 for(const {id,count,compiled} of results.marks){expect(count,id).toBeGreaterThanOrEqual(2);expect(compiled,id).toBe(true);}
});

test('sunlight comes through a sail, less than falls on it, and shows the number on the far side turned round',async({page})=>{
 test.setTimeout(90000);await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const seen=await page.evaluate(()=>{
  const T=THREE,scene=SAILING_GAME.scene,renderer=scene.renderer,W=200,H=200,target=new T.WebGLRenderTarget(W,H);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10),stage=new T.Scene(),sun=new T.DirectionalLight('#fff',2);stage.add(sun);
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const q=canvas.getContext('2d');
  // A box with one dark end, sewn on again 80 px lower on the other side.
  q.fillStyle='#f3f4f4';q.fillRect(0,0,W,H);q.fillStyle='#000';q.fillRect(40,20,30,40);canvas.sailMarks=[[40,20,160,60,80]];
  const material=new T.MeshPhysicalMaterial({map:new T.CanvasTexture(canvas),side:T.DoubleSide});scene.sailCloth(material);
  stage.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  const look=(eye,light)=>{
   camera.position.set(0,0,3*eye);camera.lookAt(0,0,0);sun.position.set(0,0,3*light);
   renderer.setRenderTarget(target);renderer.render(stage,camera);
   const p=new Uint8Array(W*H*4);renderer.readRenderTargetPixels(target,0,0,W,H,p);renderer.setRenderTarget(null);
   const at=(x,y)=>p[((H-1-y)*W+x)*4];return {own:[at(55,40),at(145,40)],lower:[at(55,120),at(145,120)],cloth:at(100,180)};
  };
  return {front:look(1,1),frontAgainst:look(1,-1),back:look(-1,-1),backAgainst:look(-1,1)};
 });
 const {front,frontAgainst,back,backAgainst}=seen,told=JSON.stringify(seen);
 expect(frontAgainst.cloth,told).toBeGreaterThan(.2*front.cloth);expect(frontAgainst.cloth,told).toBeLessThan(.7*front.cloth);
 // Its own number reads the right way, on each side at its own height.
 expect(front.own[0],told).toBeLessThan(.4*front.own[1]);expect(back.lower[0],told).toBeLessThan(.4*back.lower[1]);
 // Against the sun the other number shows as well, mirrored.
 expect(frontAgainst.lower[1],told).toBeLessThan(.5*frontAgainst.lower[0]);expect(backAgainst.own[1],told).toBeLessThan(.5*backAgainst.own[0]);
 // With the sun on this side it is only a faint shadow.
 expect(front.lower[1],told).toBeGreaterThan(.7*front.lower[0]);
});
