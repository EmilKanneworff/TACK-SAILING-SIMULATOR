const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const game=pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});

test('woods, fields and hedges stand where the map has them',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME?.scene.landscape);
 const r=await page.evaluate(()=>{
  const {scene}=SAILING_GAME,{landscape}=scene,cover=SailingLandCover,W=SailingWorld,{BOX}=cover;
  // Known places in the real archipelago, from their latitude and longitude.
  const at=(lat,lon)=>{const p=ArchipelagoData.fromLatLon(lat,lon);return cover.kindAt(p.x,p.y);};
  const canvas=landscape.paint.value.image,c=canvas.getContext('2d'),pixel=(x,y)=>[...c.getImageData(Math.round((x-BOX.x0)/(BOX.x1-BOX.x0)*canvas.width),Math.round((BOX.y1-y)/(BOX.y1-BOX.y0)*canvas.height),1,1).data].slice(0,3);
  // The middle of the largest wood and field that lie on dry land inside the game.
  const centre=kind=>{for(const {rings} of cover.areas()[kind]){const xs=rings[0].map(p=>p[0]),ys=rings[0].map(p=>p[1]),x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;
   if(cover.kindAt(x,y)===kind&&landscape.groundAt(x,y)>2)return [x,y];}};
  const wood=centre('wood'),field=centre('field');
  let floating=0,buried=0,corners=0,tallest=0;
  for(const sector of landscape.sectors){
   const g=landscape.roof(sector,3.2,false);if(!g)continue;const p=g.attributes.position;
   for(let i=0;i<p.count;i++){
    const ground=landscape.groundAt(p.getX(i),-p.getZ(i)),over=p.getY(i)-Math.max(0,ground);corners++;tallest=Math.max(tallest,over);
    // A wood reaches at most one step out over the water, and there it comes down to it.
    if(ground<0&&p.getY(i)>14)floating++;if(over<-3)buried++;
   }
  }
  const trees=landscape.trees(),houses=W.LANDMARKS.filter(p=>p.kind==='house');
  return {wood:pixel(...wood),field:pixel(...field),floating,buried,corners,tallest,trees:trees.length,
   wet:trees.filter(t=>landscape.groundAt(t.x,t.y)<1).length,indoors:trees.filter(t=>houses.some(h=>Math.hypot(h.x-t.x,h.y-t.y)<5)).length,
   inHarbour:trees.filter(t=>ArchipelagoData.harbours.some(p=>Math.hypot(p.x-t.x,p.y-t.y)<p.radius)).length,
   places:[at(55.0755,10.2205),at(55.035,10.145),at(55.0975,10.2425)],hedges:cover.areas().hedges.length,
   drawn:scene.coast.getObjectByName('Skov og hegn')?.material===landscape.wood};
 });
 expect(errors).toEqual([]);
 expect(r.hedges).toBeGreaterThan(1500);expect(r.drawn).toBe(true);
 expect(r.places).toEqual(['wood','field','town']); // Dyreborg Skov, the west of Lyø and Faaborg.
 // Woods are painted dark, fields light.
 expect(r.wood.reduce((a,b)=>a+b)).toBeLessThan(170);expect(r.field.reduce((a,b)=>a+b)).toBeGreaterThan(190);
 expect(r.corners).toBeGreaterThan(50000);expect(r.floating).toBe(0);expect(r.buried).toBe(0);
 expect(r.tallest).toBeGreaterThan(8);expect(r.tallest).toBeLessThan(16);
 expect(r.trees).toBeGreaterThan(5000);expect(r.wet).toBe(0);expect(r.indoors).toBe(0);expect(r.inHarbour).toBe(0);
});

test('the woods near the boat are built a piece at a time and then rest',async({page})=>{
 await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME?.scene.landscape);
 await page.click('#startButton');
 await page.evaluate(()=>{const {state,scene}=SAILING_GAME;Object.assign(state,{x:-78,y:-387,vx:0,vy:0});scene.cameraReady=false;});
 await page.waitForFunction(()=>{const {landscape}=SAILING_GAME.scene;return landscape.sectors.some(s=>s.close&&s.fine)&&!landscape.queue.length;},null,{timeout:45000});
 const r=await page.evaluate(()=>{
  const {sectors}=SAILING_GAME.scene.landscape;
  return {fine:sectors.filter(s=>s.fine).length,all:sectors.length,mismatch:sectors.filter(s=>s.mesh.visible&&![s.close&&s.fine,s.middle,s.coarse].includes(s.mesh.geometry)).length};
 });
 expect(r.fine).toBeGreaterThan(2);expect(r.fine).toBeLessThan(r.all/2);expect(r.mismatch).toBe(0);
});

test('the view climbs over a quay behind the ferry and comes down again at sea',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME?.scene.landscape);
 await page.evaluate(()=>{const k=document.getElementById('introBoat');k.value='ferry';k.onchange();});
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.scene.boatId==='ferry'&&SAILING_GAME.scene.navigationFraming);
 const r=await page.evaluate(()=>{
  const {scene,state}=SAILING_GAME,ndc=()=>scene.boatRoot.position.clone().project(scene.camera);
  scene.camera.updateMatrixWorld();
  const moored={up:scene.camera.position.y/scene.navigationFraming.eyeHeight,at:ndc(),climb:scene.climb};
  // The same view a mile from any shore, and the way down to it.
  const sea={...state,x:0,y:-5000},steps=[];
  for(let i=0;i<240;i++)steps.push(scene.overLand(scene.navigationFrame(sea),sea,1/60,false).pos.y/scene.navigationFraming.eyeHeight);
  return {moored,start:steps[0],end:steps.at(-1),jump:Math.max(...steps.slice(1).map((y,i)=>Math.abs(y-steps[i])))};
 });
 expect(errors).toEqual([]);
 expect(r.moored.climb).toBeGreaterThan(.95);expect(r.moored.up).toBeGreaterThan(1.5);
 expect(Math.abs(r.moored.at.x)).toBeLessThan(.6);expect(Math.abs(r.moored.at.y)).toBeLessThan(.6);
 expect(r.end).toBeLessThan(1.1);expect(r.jump).toBeLessThan(.01);
});

test('the view draws back while the ferry is under power, so the water behind her is in sight',async({page})=>{
 await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME?.scene.landscape);
 await page.evaluate(()=>{const k=document.getElementById('introBoat');k.value='ferry';k.onchange();});
 await page.click('#startButton');
 await page.waitForFunction(()=>SAILING_GAME.scene.boatId==='ferry'&&SAILING_GAME.scene.navigationFraming);
 const r=await page.evaluate(()=>{
  const {scene,state}=SAILING_GAME,own=scene.drawBack,sea={...state,x:0,y:-5000,heel:0,motor:{...state.motor,shaft:0}},away=[];
  const run=(shaft,n)=>{sea.motor.shaft=shaft;for(let i=0;i<n;i++){scene.followEngine(sea,1/60,false);scene.navigationFrame(sea);away.push(scene.navigationFraming.distance);}return away.at(-1);};
  // How far down the screen a place astern of the middle of the boat stands, from 0 to 1.
  const down=metres=>{const f=scene.navigationFraming;return f.horizonFraction+f.eyeHeight/(f.distance-metres)/(2*Math.tan(25*Math.PI/180));};
  scene.drawBack=0;const still=run(0,1),stern=scene.model.length/2,before=down(stern+4),ahead=run(1,600),after=down(stern+4),again=run(0,1500);scene.drawBack=own;
  return {still,ahead,again,before,after,jump:Math.max(...away.slice(1).map((d,i)=>Math.abs(d-away[i])))};
 });
 expect(r.ahead/r.still).toBeGreaterThan(1.25);expect(r.ahead/r.still).toBeLessThan(1.4);
 expect(r.before).toBeGreaterThan(.80);expect(r.after).toBeLessThan(.76);
 expect(r.again/r.still).toBeLessThan(1.02);expect(r.jump).toBeLessThan(.12);
});
