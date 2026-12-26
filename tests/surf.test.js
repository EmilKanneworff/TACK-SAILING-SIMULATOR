const {test,expect}=require('@playwright/test');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});

test('a dinghy accelerates on a swell face and slows after leaving it',async({page})=>{
 await page.goto(game);
 await page.waitForFunction(()=>window.SAILING_GAME);
 const result=await page.evaluate(()=>{
  const P=SailPhysics,component=0;
  const env={speed:5.5,direction:225,boatId:'laser',waveHeight:.42,chop:0,gusts:0,waveComponent:component,shelter:false};
  const w=P.WAVE_COMPONENTS[component],profile=P.waveProfileFor(env);
  const cos=Math.cos(profile.angle),sin=Math.sin(profile.angle),stretch=profile.period*w.managedPeriod;
  const kx=(w.kx*cos-w.ky*sin)/stretch**2,ky=(w.kx*sin+w.ky*cos)/stretch**2;
  const k=Math.hypot(kx,ky),phase=ky*-5000+w.phase,target=3.95;
  const distance=(target+Math.round((phase-target)/(2*Math.PI))*2*Math.PI-phase)/k;
  // Start on the face of one regular wave. After this point the usual force
  // integration moves the hull, with no correction to its speed or position.
  const theta=Math.atan2(ky,kx)+.24,v=2.1;
  const state=P.createState({x:distance*kx/k,y:-5000+distance*ky/k,theta,vx:v*Math.cos(theta),vy:v*Math.sin(theta),sheet:.10},env);
  const samples=[];
  for(let step=1;step<=300;step++){
   P.step(state,{steer:0,trim:0,crewPose:2},env,1/60);
   if(step%6)continue;
   const force=(state.hydro.waveFx*kx+state.hydro.waveFy*ky)/k;
   samples.push({time:state.time,speed:state.speed,force,capsized:state.capsized});
  }
  const leave=samples.findIndex(s=>s.force<=0);
  const first=samples[0],last=samples[leave-1],after=samples.slice(leave,leave+14);
  return {first,last,leave,slowest:Math.min(...after.map(s=>s.speed)),opposing:after.some(s=>s.force<0),
   capsized:samples.some(s=>s.capsized)};
 });
 expect(result.leave).toBeGreaterThan(5);
 expect(result.last.speed-result.first.speed).toBeGreaterThan(.15);
 expect(result.last.speed-result.slowest).toBeGreaterThan(.04);
 expect(result.opposing).toBe(true);
 expect(result.capsized).toBe(false);
 console.log('Overgang fra bølgeforside',JSON.stringify(result));
});

test('a following wave accelerates the dinghy on its face and brakes it on its back',async({page})=>{
 await page.goto(game);
 await page.waitForFunction(()=>window.SAILING_GAME);
 const result=await page.evaluate(()=>{
  const P=SailPhysics,theta=15*P.DEG;
  const initialSpeed=4.25,waveComponent=0,w=P.WAVE_COMPONENTS[waveComponent];
  const env={...SAILING_GAME.env,boatId:'laser',speed:14,direction:270,waveHeight:2.5,chop:0,wavePeriod:3.85,
   gusts:0,waveComponent,shelter:false,autoBalance:false,ironsHelp:false,difficulty:'hard',forceDiagnostics:true};
  // The main train alone is .65 m high; the full spectrum around it is 2.5 m.
  const stretch=P.waveProfileFor(env).period*w.managedPeriod,k=w.k/stretch**2;
  function run(phase,waveHeight,ticks=120){
   const sea={...env,waveHeight};
   // In 14 m/s from astern, with the sheet right out, the top of a sail of cloth opens past
   // square and lifts to windward: she rolls 35 degrees that way, and the push of the wave
   // would be read on her side. With the sheet at .35 the sail holds the sailor up.
   const s=P.createState({boatId:'laser',x:(phase-w.phase)/k,y:-13000,theta,
    vx:initialSpeed*Math.cos(theta),vy:initialSpeed*Math.sin(theta),sheet:.35,crewPose:2,crewPoseBlend:2},sea);
   const moments=[],weight=P.configFor(s).mass*P.configFor(s).gravity;let push=0,slope=0;
   for(let i=0;i<ticks;i++){
    const steer=P.clamp(P.wrap(s.theta-theta)*2+s.omega*.9,-1,1);
    P.step(s,{steer,steerDigital:false,crewPose:2},sea,1/60);
    if(i<ticks/2)continue;
    moments.push(s.hydro.waveFx);
    // Everything the wave does to the hull, but for the drag of planing, and
    // the tilt of the water under her.
    const {wave,movedWater,planing}=s.forces.ledger,now={...sea,waveCurrent:s.seaState,waveCurrentRate:s.seaStateRate,waveProfile:s.waveProfile};
    push+=wave.force.x+movedWater.force.x+planing.force.x+s.forces.planingDrag*Math.cos(s.theta);
    for(let j=-4;j<=4;j++)slope+=P.waveAt(s.x+j*.42*Math.cos(s.theta),s.y+j*.42*Math.sin(s.theta),s.time,now,0).dx/9;
   }
   const instruments=P.instruments(s,null,sea);
   return {along:s.vx,log:instruments.logKnots,ground:instruments.knots,
    pressure:moments.reduce((sum,v)=>sum+v,0)/moments.length,push:push/moments.length,downhill:-weight*slope/moments.length,capsized:s.capsized};
  }
  // Sample the steeper face during its actual push. At two seconds the
  // accumulated sail and resistance changes can already offset that gain.
  return {face:run(3.4,2.5,45),shortFlat:run(3.4,0,45),
   lateFace:run(4.4,2.5),back:run(.7,2.5),flat:run(4.4,0)};
 });
 expect(result.face.along).toBeGreaterThan(result.shortFlat.along+.15);
 // This asked for .65 while the water that sinks behind a crest dragged her
 // down with it: 173 N held her back and she lost .82 m/s, but her weight along
 // the slope is 118 N. Now 121 N hold her back and she loses .43. The next
 // lines ask for that weight itself, on the face as on the back.
 expect(result.back.along,JSON.stringify(result)).toBeLessThan(result.flat.along-.35);
 for(const run of [result.face,result.lateFace,result.back])
  expect(Math.abs(run.push/run.downhill-1),JSON.stringify(run)).toBeLessThan(.1);
 expect(result.face.pressure).toBeGreaterThan(30);
 expect(result.lateFace.pressure).toBeGreaterThan(30);
 expect(result.back.pressure).toBeLessThan(-30);
 expect(result.flat.pressure).toBe(0);
 expect(result.face.log).toBeCloseTo(result.face.ground,8);
 expect(result.face.capsized).toBe(false);
 console.log('Følgende bølge',JSON.stringify(result));
});
