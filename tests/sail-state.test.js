const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url');const path=require('node:path');
const {introOption,chooseSail,chooseReef}=require('../scripts/browser-setup.cjs');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});

test('the dock reef setting changes the reference geometry and sail loads on all boats',async({page})=>{
 test.setTimeout(90000);
 await page.clock.install();
 const expected={
  laser:[[7.06,0],[5.9304,0],[4.8008,0]],
  dinghy:[[42.6,23.6],[33.228,23.6],[23.856,23.6]],
  yacht:[[48,32],[37.44,32],[26.88,32]],
  ac75:[[165,65],[130.35,50.7],[95.7,36.4]],
  ac72:[[205,55],[205,42.9],[205,30.8]]
 };
 for(const [boat,areas] of Object.entries(expected)){
  await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);
  await (await introOption(page,'#introBoat')).selectOption(boat);
  await page.click('#startButton');
  // A busy machine needs more than a blink between the question and the pause.
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1500));
  await page.evaluate(()=>{
   const {state,env}=SAILING_GAME;
   Object.assign(env,{speed:0,gusts:0,waveHeight:0,chop:0,shelter:false});
   state.windClimate={speed:0,direction:0,gusts:0};
  });
  // Cloth that was hung as the game began needs a few seconds to settle in the calm.
  await page.clock.runFor(8000);
  let previous;
  for(const level of [0,1,2,0]){
   await chooseReef(page,level);
   await page.clock.runFor(4100);
   const row=await page.evaluate(()=>{
    const {scene,state,env}=SAILING_GAME,P=SailPhysics;
    const flat={...state,boom:0,boomRate:0,rig:{sideBlend:0},wing:{angle:0,flap:0,twist:0},
     sail:{main:{...state.sail.main,twist:0},jib:{...state.sail.jib,angle:0,twist:0}}};
    // Integrate flat chord widths over height without twist, camber or flutter.
    function planform(point){
     let area=0,lastWidth=0,lastY=0;
     for(let i=0;i<=1024;i++){
      const luff=point(0,i/1024),leech=point(1,i/1024);
      const width=Math.hypot(leech.x-luff.x,leech.z-luff.z);
      if(i>0)area+=(width+lastWidth)*.5*(luff.y-lastY);
      lastWidth=width;lastY=luff.y;
     }
     return area;
    }
    // The sails of the Laser and the Racer are cloth and never lie flat, so their own
    // area is measured panel by panel on the drawn mesh, however they hang.
    function clothArea(mesh){
     const a=mesh.geometry.attributes.position.array,{index}=mesh.geometry;let area=0;
     for(let i=0;i<index.count;i+=3){
      const [p,q,r]=[0,1,2].map(k=>index.getX(i+k)*3),[ux,uy,uz]=[0,1,2].map(k=>a[q+k]-a[p+k]),[vx,vy,vz]=[0,1,2].map(k=>a[r+k]-a[p+k]);
      area+=.5*Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
     }
     return area;
    }
    const mainPoint=scene.isCat?scene.wingPoint:scene.isYacht||scene.isFoiler?scene.mainFoilerPoint:scene.sailPoint;
    // The cruiser's cloth is only drawn, so there is no net in the physics to ask for.
    const net=!!SailingCloth.of(state)||!!scene.clothView?.(false);
    const main=net?clothArea(scene.sailMesh):planform((u,v)=>mainPoint.call(scene,u,v,flat));
    const jib=!state.sail.jib?0:net?clothArea(scene.jibMesh):planform((u,v)=>scene.jibFoilerPoint(u,v,flat));

    // Hold motion, immersion, wind and trim fixed to isolate the reef's loads.
    const model=P.configFor(state),sample=P.createState({boatId:state.boatId,x:0,y:-1500,theta:0,vx:0,vy:0,boom:.52},env);
    Object.assign(sample,{heave:0,cruiserRig:state.cruiserRig,rig:{side:1,sideBlend:1,reef:state.rig?.reef,camber:model.camber,twist:0,fill:1}});
    if(model.rigidWing)sample.wing={flap:-.12*(1-.78*(state.rig.reef??0)),jibAngle:.32,twist:0};
    const loads=P.aero(sample,env,{vx:0,vy:9,speed:9});
    return {net,main,jib,physics:[state.sail.main.area,state.sail.jib?.area??0],
     moment:Math.abs(loads.rollMoment),weight:state.hydro.weight,sheet:state.sheet,
     shown:parseFloat(document.querySelector('#gearDials [data-dial=reef] .dial-figure').textContent.replace(',','.')),
     name:document.querySelector('#gearDials [data-dial=reef] .dial-name').textContent};
   });
   expect(row.physics[0],boat).toBeCloseTo(areas[level][0],6);
   expect(row.physics[1],boat).toBeCloseTo(areas[level][1],6);
   // Slack cloth in a calm is a little gathered, and is drawn from flat panels.
   expect(row.net,boat).toBe(boat==='laser'||boat==='dinghy'||boat==='yacht');
   if(row.net)for(const [i,drawn] of [row.main,row.jib].entries())expect(Math.abs(drawn-row.physics[i]),boat+' '+drawn).toBeLessThanOrEqual(.03*row.physics[i]);
   else{expect(row.main,boat).toBeCloseTo(row.physics[0],3);expect(row.jib,boat).toBeCloseTo(row.physics[1],3);}
   expect(row.shown,boat).toBeCloseTo(row.physics[0]+row.physics[1],boat==='laser'?1:0);
   expect(row.name,boat).toBe('Sejl');
   if(previous){
    if(level>0)expect(row.moment,boat).toBeLessThan(previous.moment);
    expect(row.sheet,boat).toBe(previous.sheet);
    expect(row.weight,boat).toBeCloseTo(previous.weight,7);
   }
   previous=row;
  }
  await page.clock.resume();
 }
});

test('local air, quadratic force, calm water and mirrored tacks',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const r=await page.evaluate(()=>{const P=SailPhysics,e={...SAILING_GAME.env,boatId:'laser',speed:0,gusts:0,waves:0,direction:0},s=P.createState({boatId:'laser',x:0,y:-5000,theta:0,vx:0,vy:0,boom:.5,boomRate:0,heel:0,pitch:0,omega:0,heelRate:0,pitchRate:0,heaveVelocity:0},e);
 const calm=P.aero(s,e);s.vx=3;const moving=P.aero(s,e);s.vx=0;const q=[3,6].map(v=>P.aero(s,e,{vx:0,vy:-v}));
 s.boom=.5;const one=P.aero(s,e,{vx:0,vy:-5});s.boom=-.5;const two=P.aero(s,e,{vx:0,vy:5});
 s.boom=0;s.omega=.5;const rotation=P.sailAirAt(s,e,{x:2,y:2,z:0},{vx:0,vy:0});s.omega=0;s.vy=-2;const following=P.windForState(s,{...e,speed:5});s.vy=0;const stopped=P.windForState(s,{...e,speed:5});
 return {calm:{drive:calm.drive,side:calm.sideForce},moving:{fx:moving.fx,fy:moving.fy,power:moving.fx*3},q:q.map(v=>({drive:v.drive,side:v.sideForce})),one:{drive:one.drive,side:one.sideForce},two:{drive:two.drive,side:two.sideForce},rotation,following:following.aws,stopped:stopped.aws};});
 expect(Math.hypot(r.calm.drive,r.calm.side)).toBeLessThan(1e-8);expect(r.moving.power).toBeLessThan(0);expect(r.q[1].drive/r.q[0].drive).toBeCloseTo(4,6);expect(r.q[1].side/r.q[0].side).toBeCloseTo(4,6);
 expect(r.one.drive).toBeCloseTo(r.two.drive,6);expect(r.one.side).toBeCloseTo(-r.two.side,6);expect(r.rotation.y).toBeCloseTo(-1,6);expect(r.following).toBeCloseTo(3,6);expect(r.stopped).toBeCloseTo(5,6);
});
test('rig shape feeds the calculated section forces and crew side is independent',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const r=await page.evaluate(()=>{const P=SailPhysics,e={...SAILING_GAME.env,boatId:'laser',speed:5,gusts:0,waves:0},s=P.createState({boatId:'laser',x:0,y:-5000,theta:0,vx:0,vy:0,boom:.5,boomRate:0,crewPose:3,crewSideBlend:-1},e),c=SailingBoats.get('laser');s.rig={side:1,camber:c.camber*.8,twist:.04,fill:1};const a=P.aero(s,e);s.rig.camber=c.camber*1.1;const b=P.aero(s,e);P.updateRig(s,c,1/60);return {a:a.main,b:b.main,crew:s.crewSideBlend,rigSide:s.rig.side,torques:[P.sheetTorque({boom:.1,boomRate:0},.5,c),P.sheetTorque({boom:.6,boomRate:.2},.5,c),P.sheetTorque({boom:-.6,boomRate:-.2},.5,c)]};});
 expect(r.a.sections).toHaveLength(3);expect(r.b.camber).toBeGreaterThan(r.a.camber);expect(Math.abs(r.b.drive-r.a.drive)+Math.abs(r.b.sideForce-r.a.sideForce)).toBeGreaterThan(.1);expect(r.crew).toBe(-1);expect(r.rigSide).toBe(1);expect(r.torques[0]).toBe(0);expect(r.torques[1]).toBeLessThan(0);expect(r.torques[2]).toBeGreaterThan(0);
});
test('pause freezes both the rig state and the sail mesh',async({page})=>{
 await page.clock.install();await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);await page.click('#startButton');await page.clock.runFor(1000);await page.locator('#sea').focus();await page.keyboard.press('Space');await page.clock.runFor(100);
 const before=await page.evaluate(()=>({time:SAILING_GAME.state.time,rig:SAILING_GAME.state.rig,vertices:Array.from(SAILING_GAME.scene.sailMesh.geometry.attributes.position.array.slice(0,24))}));await page.clock.runFor(2000);const after=await page.evaluate(()=>({time:SAILING_GAME.state.time,rig:SAILING_GAME.state.rig,vertices:Array.from(SAILING_GAME.scene.sailMesh.geometry.attributes.position.array.slice(0,24))}));expect(after).toEqual(before);
});
test('tack and gybe change rig side smoothly while crew remains on the old side',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const runs=await page.evaluate(()=>{
  const P=SailPhysics,D=P.DEG;
  return [{name:'tack',start:49,end:-49,sheet:.70},{name:'gybe',start:155,end:-145,sheet:.38}].map(scenario=>{
   const heading=(90-scenario.start)*D,target=(90-scenario.end)*D;
   const env={...P.DEFAULT_ENV,boatId:'laser',difficulty:'hard',speed:8,shelter:false,waves:0,gusts:0,autoBalance:false};
   const s=P.createState({x:0,y:-5000,theta:heading,sheet:scenario.sheet,vx:3.6*Math.cos(heading),vy:3.6*Math.sin(heading),
    crewPose:2,crewPoseBlend:2,crewSide:-1,crewSideBlend:-1},env);
   let previous=null,delta=0,min=2,max=-2;
   for(let i=0;i<480&&!s.capsized;i++){
    const err=P.wrap((i<120?heading:target)-s.theta);
    P.step(s,{steer:P.clamp(-2.1*err+1.12*s.omega,-.80,.80),steerDigital:false,trim:0,crewPose:2,crew:-1},env,1/60);
    const v=s.rig.sideBlend;
    min=Math.min(min,v);max=Math.max(max,v);
    if(previous!==null)delta=Math.max(delta,Math.abs(v-previous));
    previous=v;
   }
   return {name:scenario.name,tacks:s.tackCount,gybes:s.gybeCount,min,max,delta,crew:s.crewSideBlend,capsized:s.capsized};
  });
 });
 for(const r of runs){
  expect(r.min,r.name).toBeLessThan(-.9);
  expect(r.max,r.name).toBeGreaterThan(.9);
  expect(r.delta,r.name).toBeLessThan(.05);
  expect(r.crew,r.name).toBe(-1);
 }
 expect(runs[0].tacks).toBe(1);
 expect(runs[1].gybes).toBe(1);
});
test('gust loading updates the same cloth shape and foil rigs count each area once',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const r=await page.evaluate(()=>{const P=SailPhysics,e={...SAILING_GAME.env,boatId:'laser',speed:4,gusts:0,waves:0},s=P.createState({x:0,y:-5000,boatId:'laser',theta:0,vx:0,vy:0,boom:.5,boomRate:0},e),c=SailingBoats.get('laser');for(let i=0;i<120;i++){s.sail=P.aero(s,e);P.updateRig(s,c,1/60)}const before=P.aero(s,e);e.speed=9;for(let i=0;i<120;i++){s.sail=P.aero(s,e);P.updateRig(s,c,1/60)}const after=P.aero(s,e);return{before:{force:Math.hypot(before.drive,before.sideForce),camber:before.main.camber},after:{force:Math.hypot(after.drive,after.sideForce),camber:after.main.camber},foils:['ac75','ac72'].map(id=>{const env={...e,boatId:id},boat=P.createState({boatId:id,x:0,y:-5000},env),config=SailingBoats.get(id),a=P.aero(boat,env);return{id,rigid:!!config.rigidWing,main:a.main.area,jib:a.jib.area,configured:config.sailArea,labels:a.accumulator.items.map(x=>x.label)};})};});
 expect(r.after.force).toBeGreaterThan(r.before.force*2);expect(Math.abs(r.after.camber-r.before.camber)).toBeGreaterThan(.00001);for(const f of r.foils){expect(f.main+f.jib).toBeCloseTo(f.configured,6);expect(f.labels.filter(x=>x==='main')).toHaveLength(1);expect(f.labels.filter(x=>x==='jib')).toHaveLength(1);}expect(r.foils[0].rigid).toBe(false);expect(r.foils[1].rigid).toBe(true);
});
// The Laser's sail is a net of cloth that the physics moves, and these two tests
// look at the net as it is drawn. The sail no longer has a shape for each load.
test('cloth depth follows pressure across a fixed boom on both tacks',async({page})=>{
 await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);
 await page.waitForFunction(()=>window.SAILING_GAME?.scene?.sailMesh);
 const phases=await page.evaluate(()=>{
  const {scene}=SAILING_GAME,P=SailPhysics,K=SailingCloth,model=SailingBoats.get('laser');
  const env={...P.DEFAULT_ENV,boatId:'laser',speed:0,gusts:0,shelter:false,waves:0};
  const s=P.createState({boatId:'laser',x:0,y:-5000,theta:0,vx:0,vy:0,boom:0,boomRate:0,heel:0,pitch:0,omega:0,heelRate:0,pitchRate:0,heaveVelocity:0},env);
  const net=K.prepare(s,model),line={...K.ropes(s,model,env),swing:0}; // hands hold the boom amidships
  const row=()=>new Float64Array(K.ROWS),air={x:row(),y:row(),z:row(),scale:row().fill(1)};
  function advance(windZ,steps){
   air.z.fill(windZ);
   for(let i=0;i<steps;i++)K.step(net,air,line,1/60);
   const view=scene.sailView,mesh=scene.sailMesh;
   scene.fitSailGrid(mesh);view.read(s);view.fill(mesh);
   const v=mesh.geometry.attributes.position,onLuff=(scene.sailRows/2)*(scene.sailCols+1);
   const at=n=>({x:v.getX(n),y:v.getY(n),z:v.getZ(n)}),luff=at(onLuff),panel=at(onLuff+.4*scene.sailCols),leech=at(onLuff+scene.sailCols),clew=at(scene.sailCols);
   const ax=luff.x-leech.x,az=leech.z-luff.z,chord=Math.hypot(ax,az),mast=view.mastAt(luff.y);
   let push=0;for(let j=0;j<K.ROWS;j++)push+=net.row[j*K.FIELDS+K.FIELD.FZ];
   return {depth:((panel.z-luff.z)*ax-(luff.x-panel.x)*az)/chord,push,
    luffError:Math.hypot(luff.x-mast.x,luff.z-mast.z),
    boom:Math.hypot(model.mastX-clew.x,clew.y-model.boomY,clew.z)-net.net.clewReach,across:clew.z};
  }
  return [advance(0,480),advance(8,1),advance(8,180),advance(-8,1),advance(-8,180),advance(0,480)];
 });
 const [calm,gust,loaded,reversing,opposite,relaxed]=phases;
 console.log('Laser cloth, signed depth in metres:',phases.map(p=>+p.depth.toFixed(4)));
 // Cloth that hangs by itself is not flat: it sags a little in its cut.
 expect(Math.abs(calm.depth)).toBeLessThan(.06);
 expect(loaded.depth).toBeGreaterThan(.07);
 expect(Math.abs(gust.depth-calm.depth)).toBeLessThan(.5*Math.abs(loaded.depth-calm.depth));
 expect(reversing.push*loaded.push).toBeLessThan(0);
 expect(reversing.depth*loaded.depth).toBeGreaterThan(0);
 expect(opposite.depth*loaded.depth).toBeLessThan(0);
 for(const phase of [loaded,opposite])expect(phase.depth*phase.push).toBeGreaterThan(0);
 expect(Math.abs(relaxed.depth)).toBeLessThan(.06);
 for(const phase of phases){
  expect(phase.luffError).toBeLessThan(.00001);
  expect(Math.abs(phase.boom)).toBeLessThan(.00001);
  expect(Math.abs(phase.across)).toBeLessThan(.00001);
 }
});
test('the drawn cloth rests when it hangs or pulls, and beats in waves that run aft when it is let go',async({page})=>{
 await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);
 await page.waitForFunction(()=>window.SAILING_GAME?.scene?.sailMesh);
 const results=await page.evaluate(()=>{
  const {scene}=SAILING_GAME,P=SailPhysics,D=P.DEG;
  // The boat is held still 60 degrees from the wind, so that only the cloth moves.
  const run=(speed,trim)=>{
   const theta=30*D,env={...P.DEFAULT_ENV,boatId:'laser',difficulty:'hard',windReferenceHeight:2,speed,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false};
   const s=P.createState({boatId:'laser',x:0,y:-13000,theta,vx:2*Math.cos(theta),vy:2*Math.sin(theta),sheet:P.sheetFromTrim(trim,'laser'),crewPose:1},env);
   const {x,y,vx,vy,heave}=s,samples=[];let drift=0;
   for(let i=0;i<600;i++){
    P.step(s,{steer:0,trim:0,crewPose:1},env,1/60);
    Object.assign(s,{x,y,theta,vx,vy,heave,heel:0,pitch:0,omega:0,heelRate:0,pitchRate:0,heaveVelocity:0,capsized:false});
    if(i<240)continue;
    const view=scene.sailView;view.read(s);
    const at=(u,v)=>view.at(u,v,scene.V(0,0,0)),mast=at(0,.5),clew=at(1,0),luff=view.mastAt(mast.y),end=view.boomAt(view.reach);
    drift=Math.max(drift,Math.hypot(mast.x-luff.x,mast.z-luff.z),clew.distanceTo(end));
    const leech=at(1,.5),ax=mast.x-leech.x,az=leech.z-mast.z,l=Math.hypot(ax,az);
    const off=u=>{const p=at(u,.5);return ((p.z-mast.z)*ax-(mast.x-p.x)*az)/l;};
    samples.push([off(.25),off(.5),leech.z]);
   }
   const range=k=>{const values=samples.map(row=>row[k]);return Math.max(...values)-Math.min(...values);};
   const middle=k=>samples.reduce((sum,row)=>sum+row[k]/samples.length,0),[a,b]=[middle(0),middle(1)];
   // How much of a fold in front is found again half a chord back, some steps later.
   const alike=delay=>samples.slice(20,-20).reduce((sum,row,i)=>sum+(row[0]-a)*(samples[i+20+delay][1]-b),0);
   const delays=Array.from({length:21},(_,i)=>i-10);
   return {drift,front:range(0),edge:range(2),delay:delays.reduce((best,d)=>alike(d)>alike(best)?d:best,0)};
  };
  return {calm:run(0,0),breeze:run(5,0),loose:run(7,0),filled:run(7,.7)};
 });
 console.table(results);
 const {calm,breeze,loose,filled}=results;
 for(const r of Object.values(results))expect(r.drift).toBeLessThan(1e-3);
 expect(calm.edge).toBeLessThan(.02);
 expect(filled.edge).toBeLessThan(.03);
 expect(filled.front).toBeLessThan(.02);
 expect(breeze.front).toBeGreaterThan(.05);
 expect(loose.front).toBeGreaterThan(breeze.front);
 expect(loose.edge).toBeGreaterThan(.25);
 expect(loose.delay).toBeGreaterThan(0);
});

test('only a sail with a net draws its narrow folds from the net',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|program/i.test(m.text()))errors.push(m.text());});
 await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);
 await page.waitForFunction(()=>window.SAILING_GAME?.scene?.sailMesh);
 for(const boat of ['laser','dinghy','yacht']){
  await page.evaluate(id=>{const picker=document.getElementById('introBoat');picker.value=id;picker.onchange();},boat);
  await page.waitForFunction(id=>SAILING_GAME.scene.model.id===id,boat);
  const drawn=await page.evaluate(()=>{const {scene}=SAILING_GAME;scene.render();
   return ['sailMesh','jibMesh'].map(key=>scene[key]?.material).filter(m=>m?.userData.cloth).map(m=>'CLOTH_NET' in (m.defines||{}));});
  expect(drawn.length).toBeGreaterThan(0);
  expect(new Set(drawn)).toEqual(new Set([boat!=='yacht']));
 }
 expect(errors).toEqual([]);
});
test('rig evolution is independent of rendering frame rate',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const runs=await page.evaluate(()=>[30,60,120].map(fps=>{const e={...SAILING_GAME.env,boatId:'laser',speed:6,direction:0,gusts:.2,waves:.12},s=SailPhysics.createState({x:0,y:-5000,boatId:'laser'},e);let acc=0;for(let frame=0;frame<fps*8;frame++){acc+=1/fps;while(acc+1e-12>=1/60){SailPhysics.step(s,{steer:s.time<2?.2:0,trim:s.time<2?.3:0,crewPose:2},e,1/60);acc-=1/60}}return{x:s.x,y:s.y,boom:s.boom,camber:s.rig.camber,twist:s.rig.twist,fill:s.rig.fill,side:s.rig.sideBlend};}));for(const r of runs.slice(1))for(const key of Object.keys(r))expect(r[key]).toBeCloseTo(runs[0][key],8);
});

test('a wind shift across the stern moves the boom and loads the sheet on hard',async({page})=>{
 await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);
 const results=await page.evaluate(()=>{
  const P=SailPhysics,D=P.DEG;
  function run(boatId,difficulty,trim=.15,crewPose=boatId==='laser'?1:2,steps=198){
   const env={...P.DEFAULT_ENV,boatId,difficulty,direction:5,speed:10,waves:0,gusts:0,shelter:false,ironsHelp:false,autoBalance:false};
   const s=P.createState({boatId,theta:-Math.PI/2,x:0,y:-5000,vx:0,vy:-1.8,boom:P.boomLimit(trim,boatId),sheet:trim,crewPose,crewSide:-1},env);
   const step=()=>P.step(s,{steer:0,trim:0,crewPose},env,1/60);
   for(let i=0;i<42;i++)step();
   const before=s.boom,was=s.gybeCount;
   env.direction=344;env.speed=12;
   let shock=0,flutter=0,jibFlutter=0,peakRoll=0,reaction=0,peakYaw=0,across=0;
   for(let i=0;i<steps;i++){
    step();
    across=Math.min(across,s.boom);
    shock=Math.max(shock,s.rig.gybeImpact);
    flutter=Math.max(flutter,s.rig.flutter);
    jibFlutter=Math.max(jibFlutter,s.rig.jibFlutter??0);
    peakRoll=Math.max(peakRoll,Math.abs(s.heelRate)/D);
    peakYaw=Math.max(peakYaw,Math.abs(s.omega)/D);
    reaction=Math.max(reaction,Math.abs(s.forces.boomReaction));
   }
   return {before,across,shock,flutter,jibFlutter,peakRoll,peakYaw,reaction,gybes:s.gybeCount-was,capsized:s.capsized};
  }
  // Cloth goes on pulling while the wind comes in over the leech, so a Laser runs
  // by the lee for about three seconds before the boom comes over. A sailor who
  // then still sits on the old side is tipped in some seconds later. On the Racer
  // the crew hauls the boom over against the same pull, which takes four seconds.
  const steps={laser:330,dinghy:330};
  return {soft:['laser','dinghy','yacht','ac75'].map(boat=>({boat,easy:run(boat,'easy',.15,boat==='laser'?1:2,steps[boat]),hard:run(boat,'hard',.15,boat==='laser'?1:2,steps[boat])})),
   sheeted:run('yacht','hard',.92),wing:run('ac72','hard'),laserOnEdge:run('laser','hard',.15,2,900)};
 });
 for(const {boat,easy,hard} of results.soft){
  expect(easy.shock,boat).toBe(0);
  expect(hard.capsized,boat).toBe(false);
  expect(hard.gybes,boat).toBeGreaterThan(0);
  expect(hard.before,boat).toBeGreaterThan(.9);
  expect(hard.across,boat).toBeLessThan(-.9);
  expect(hard.flutter,boat).toBeGreaterThan(.05);
  expect(hard.shock,boat).toBeGreaterThan(.35);
  expect(hard.reaction,boat).toBeGreaterThan(50);
  expect(hard.peakRoll,boat).toBeGreaterThan(5);
  expect(hard.peakYaw,boat).toBeGreaterThan(1);
 }
 expect(results.laserOnEdge).toMatchObject({capsized:true});
 expect(results.laserOnEdge.gybes).toBeGreaterThan(0);
 expect(results.sheeted.shock).toBe(0);
 expect(results.wing).toMatchObject({shock:0,capsized:false,flutter:0});
 expect(results.wing.reaction).toBeGreaterThan(0); // The rotating rigid wing carries angular momentum.
 expect(results.wing.jibFlutter).toBeGreaterThan(0);
});

test('loaded sail cloth stays quiet and only the luffing sail develops larger edge movement',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);
 const rows=await page.evaluate(()=>{
  const {scene}=SAILING_GAME,P=SailPhysics;
  // The Laser's cloth is moved by the physics and is looked at above. The
  // longship's square sail is not drawn from these points at all.
  return SailingBoats.LIST.filter(model=>!model.cloth&&!model.squareSail).map(model=>{
   scene.buildBoat(model.id);
   // A boat that is only drawn as cloth is looked at here as the table draws her,
   // which is what the cheap picture shows. Her cloth has its own tests.
   scene.cpuDetail=model.drawnCloth?1:0;
   const main={load:.70,luff:.22,stall:.32},jib={load:.65,luff:.16,stall:.24};
   const s={boatId:model.id,boom:.52,sheet:.58,sail:{wind:{aws:8},main,...(model.jibArea?{jib}:{})}};
   const settle=()=>{for(let i=0;i<120;i++)P.updateRig(s,model,1/60,true);};
   const movement=(isJib,u)=>{
    const point=()=>isJib?scene.jibFoilerPoint(u,.53,s):scene.mainFoilerPoint(u,.53,s);
    s.rig.flutterPhase=.53*9-(isJib?1.9:0)+Math.PI/2;
    const from=point();
    s.rig.flutterPhase+=Math.PI;
    return from.distanceTo(point());
   };
   settle();
   const steady={main:s.rig.flutter,jib:s.rig.jibFlutter,edge:movement(model.rigidWing,.92)};
   main.luff=.99;
   settle();
   const mainLoose={main:s.rig.flutter,jib:s.rig.jibFlutter,edge:movement(false,.92),mid:movement(false,.45)};
   jib.luff=.99;
   settle();
   return {id:model.id,wing:!!model.rigidWing,steady,mainLoose,jibLoose:s.rig.jibFlutter};
  });
 });
 for(const row of rows){
  const label=JSON.stringify(row);
  expect(row.steady.edge,label).toBeLessThan(.025);
  if(row.wing)expect(row.mainLoose.main,label).toBe(0);
  else {
   expect(row.mainLoose.edge,label).toBeGreaterThan(.04);
   expect(row.mainLoose.edge,label).toBeLessThan(.23);
   expect(row.mainLoose.mid,label).toBeLessThan(row.mainLoose.edge*.35);
  }
  if(row.steady.jib!==undefined){
   expect(row.mainLoose.jib,label).toBeCloseTo(row.steady.jib,5);
   expect(row.jibLoose,label).toBeGreaterThan(row.steady.jib*8);
  }
 }
});

for(const boat of ['dinghy','ac75','ac72']){
 test(boat+' has an independent working jib trim in the sail plan',async({page})=>{
  await page.clock.install();
  await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);
  await (await introOption(page,'#introBoat')).selectOption(boat);
  await page.click('#startButton');
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+100));
  await page.evaluate(()=>{
   const {state,env}=SAILING_GAME;
   Object.assign(env,{waveHeight:0,chop:0,gusts:0,shelter:false});
   state.windClimate={speed:7,direction:220,gusts:0};
   env.speed=7;env.direction=220;
  });
  await page.clock.runFor(180);
  const initial=await page.evaluate(()=>SAILING_GAME.state.sheet);
  await chooseSail(page,'jib');
  expect(await page.evaluate(()=>{
   const {state}=SAILING_GAME;
   return state.rig?.jibSheet??state.cruiserRig?.jibSheet??null;
  })).toBeNull();
  const adjust=async value=>{
   await page.locator('#sheetControl').evaluate((slider,v)=>{
    slider.value=v;slider.dispatchEvent(new Event('input',{bubbles:true}));
   },value);
   await page.clock.runFor(4500);
   return page.evaluate(()=>{
    const {state:s}=SAILING_GAME;
    return {jib:s.sail.jib.trim,main:s.sheet,angle:s.sail.jib.angle,area:s.sail.jib.area,drive:s.sail.jib.drive,
      foil:s.rig?.jibSheet,soft:s.cruiserRig?.jibSheet};
   });
  };
  const hauled=await adjust(100),eased=await adjust(0);
  expect(hauled.jib).toBeCloseTo(1,4);
  expect(eased.jib).toBeCloseTo(0,4);
  expect(eased.main).toBeCloseTo(initial,4);
  expect(eased.area).toBe(hauled.area);
  expect(Math.abs(eased.angle-hauled.angle)).toBeGreaterThan(.2);
  await expect(page.locator('#sheetValue')).toHaveText('0,0 %');
 });
}
test('the mainsheet runs through the hand, and what goes out is taken from the tail in the cockpit',async({page})=>{
 test.setTimeout(60000);
 await page.goto(process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href);
 await (await introOption(page,'#introBoat')).selectOption('laser');
 await page.click('#startButton');
 const rows=await page.evaluate(()=>{
  const {scene,env}=SAILING_GAME,P=SailPhysics,Sim=TackSimulation,D=P.DEG,B=SailingBoats,m=P.configFor('laser'),out=[];
  const calm={...env,boatId:'laser',difficulty:'easy',speed:5,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false};
  const s=Sim.createBoat('laser',{x:0,y:-13000,theta:0,vx:2.5,vy:0,sheet:.8,crewPose:2},calm);
  const look=()=>{
   scene.update(s,calm,{marks:[]},1/60,{quality:'low',cameraMode:0});
   const rope=scene.sheetRope,a=rope.mesh.geometry.attributes.position.array,v=rope.mesh.geometry.attributes.uv.array,hand=scene.person.hands[1].position;
   let under=0,far=Infinity;
   for(let i=0;i<a.length;i+=3){
    far=Math.min(far,Math.hypot(a[i]-hand.x,a[i+1]-hand.y,a[i+2]-hand.z));
    const over=Math.abs(a[i+2])-B.cockpitHalfAt(m,a[i]);
    if(a[i]<.2&&a[i]>-1.1&&over>0&&over<.3)under=Math.max(under,B.deckAt(m,a[i],a[i+2])-a[i+1]);
   }
   return {sheet:s.sheet,rest:rope.rest,mark:v[36*4*2+1],whole:a.every(Number.isFinite),far,under,limit:s.sheetLoad.limit};
  };
  for(const target of [.8,.3,0,.8]){
   for(let i=0;i<240;i++)Sim.stepBoat(s,{steer:P.clamp(-3*P.wrap(-s.theta)+1.3*s.omega,-1,1),trim:0,sheetTarget:target,trimFast:true,crewPose:2,difficulty:'easy'},calm,1/60);
   out.push(look());
  }
  return out;
 });
 for(const row of rows){
  expect(row.whole).toBe(true);
  // The fist closes 3.4 cm out from the palm and 1.8 cm along the fingers: clasp() in crew-motion.js.
  expect(row.far,'the rope goes through the closed hand').toBeLessThan(.045);
  expect(row.under,'and lies on the side deck, not in it').toBeLessThan(.01);
  expect(row.rest).toBeGreaterThan(0);
 }
 const [close,open,free,home]=rows;
 expect(close.rest-open.rest).toBeGreaterThan(1);
 expect(open.rest-free.rest).toBeGreaterThan(.4);
 // As far in as before, but for the hand, which is never in quite the same place.
 expect(Math.abs(home.rest-close.rest)).toBeLessThan(.2);
 // The marks in the hand are other marks: metres of rope have gone by.
 expect(open.mark-close.mark).toBeGreaterThan(2);
});
