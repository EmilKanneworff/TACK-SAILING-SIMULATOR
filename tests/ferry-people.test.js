// The skipper and the passengers of the ferry, as they are drawn.
const {test,expect}=require('@playwright/test');
const path=require('path');
const {pathToFileURL}=require('url');
const game=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});

// A ferry alongside at one of her berths, and steps for her and her picture.
const alongside=()=>{
  window.visit=(id,load={})=>{
    const {scene}=SAILING_GAME,b=SailingFerry.berths().find(b=>b.id===id),env={...SAILING_GAME.env,boatId:'ferry',speed:4,direction:0,gusts:0,waveHeight:.05,chop:.1,shelter:false,difficulty:'easy',helmHold:true};delete env.waves;
    const s=TackSimulation.createBoat('ferry',{x:b.x,y:b.y,theta:b.heading,vx:0,vy:0},env),actor=scene.createBoatActor('ferry');let first=true;
    const step=(ask={})=>{
      TackSimulation.stepBoat(s,{steer:ask.steer||0,steerDigital:false,trim:0,crewPose:2,difficulty:'easy',motor:{throttle:0,order:0,bow:0,moor:true,ramp:true,...ask}},env,1/60);
      if(first){first=false;Object.assign(s.motor,load);}actor.updateBoat(s,env,1/60);
    };
    return {s,b,actor,step,f:actor.ferry,folk:()=>actor.ferry.people.folk,done:()=>actor.disposeBoat()};
  };
};

test('the skipper keeps both hands on the wheel, and one on the lever when it moves',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>{
    const {scene,env:base}=SAILING_GAME,env={...base,boatId:'ferry',speed:6,direction:0,gusts:0,waveHeight:.3,chop:.3,shelter:false,difficulty:'easy',helmHold:true};delete env.waves;
    const s=TackSimulation.createBoat('ferry',{x:0,y:-13000,theta:.6,vx:2,vy:1},env),actor=scene.createBoatActor('ferry'),own=actor.ferry.skipper,P=TackFerryPeople;
    let short=0,off=0,feet=0,jump=0,both=0,lever=0,before;
    for(let i=0;i<60*22;i++){
      const t=i/60,steer=t<4?0:t<7?.8:t<11?-.9:0,order=t<9?.5:t<14?.1:t<18?-.4:0;
      TackSimulation.stepBoat(s,{steer,steerDigital:false,trim:0,crewPose:2,difficulty:'easy',motor:{throttle:order,order,bow:0,moor:false,ramp:false}},env,1/60);actor.updateBoat(s,env,1/60);
      if(t<1)continue;
      short=Math.max(short,...own.reach);
      // The left hand never leaves the rim but to take a new hold.
      const g=own.grips[1],r=Math.hypot((g.y-P.WHEEL.y)/Math.cos(P.WHEEL.tilt),g.z);if(own.hands[1].u>=1)off=Math.max(off,Math.abs(r-P.WHEEL.rim));
      if(own.hands[0].u<1&&own.hands[1].u<1)both++;if(own.lever>.98)lever++;
      const now=own.person.feet.map(f=>f.position.clone());if(before)now.forEach((p,k)=>{feet=Math.max(feet,p.distanceTo(before[k]));});before=now;
      const h=own.person.hands.map(h=>h.position.clone());if(own.last)h.forEach((p,k)=>{jump=Math.max(jump,p.distanceTo(own.last[k]));});own.last=h;
    }
    actor.disposeBoat();return {short,off,feet,jump,both,lever};
  });
  console.log(JSON.stringify(result));
  expect(result.short).toBeLessThan(.03);expect(result.off).toBeLessThan(.005);expect(result.feet).toBeLessThan(.001);
  expect(result.jump).toBeLessThan(.06);expect(result.both).toBe(0);expect(result.lever).toBeGreaterThan(60);
});

for(const id of ['faaborg-havn','dyreborg-havn','bjorno-havn'])test('passengers walk ashore and on board over the gate at '+id,async({page})=>{
  test.setTimeout(180000);await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(alongside);
  const result=await page.evaluate(id=>{
    const {s,b,actor,step,f,folk,done}=visit(id,{passengers:7,lastPort:'another'}),G=TackFerryPeople.GATE,p=new THREE.Vector3(),last=new Map(),out={jump:0,sunk:0,wet:0,most:0,lost:0,left:0};
    const inland=(x,y)=>SailingWorld.heightAt(x,y)>.9;
    for(let i=0;i<60*75;i++){
      const t=i/60;step({ramp:t<55});if(t<.1)continue;
      const local=actor.hull.matrixWorld.clone().invert();out.most=Math.max(out.most,f.people.mesh.count);
      if(folk().filter(q=>q.state==='there'||q.state==='in'||q.state==='settle').length!==s.motor.passengers)out.lost++;
      for(const q of folk()){
        const was=last.get(q.n);if(was)out.jump=Math.max(out.jump,was.distanceTo(q.at));last.set(q.n,q.at.clone());
        // Feet on the deck, on the gate or on the quay, and never over the water.
        p.copy(q.at).applyMatrix4(local);const aboard=p.x>G.x&&Math.abs(p.z)<2.1,dry=inland(q.at.x,-q.at.z);
        if(aboard)out.sunk=Math.max(out.sunk,.42-p.y);
        else if(p.x>G.x-2.1&&Math.abs(p.z)<1.2){if((s.motor.ramp||0)<.5)out.left++;}
        else if(dry)out.sunk=Math.max(out.sunk,TackFerryPeople.ground(q.at.x,q.at.z)-q.at.y);else out.wet++;
      }
    }
    done();return {...out,aboard:s.motor.passengers};
  },id);
  console.log(id,JSON.stringify(result));
  expect(result.aboard).toBeGreaterThan(2);expect(result.most).toBeGreaterThan(result.aboard);expect(result.lost).toBe(0);
  expect(result.jump).toBeLessThan(.06);expect(result.sunk).toBeLessThan(.06);expect(result.wet).toBe(0);expect(result.left).toBe(0);
});

for(const id of ['faaborg-havn','bjorno-havn'])test('nobody walks out over the water after her when she leaves in the middle of boarding at '+id,async({page})=>{
  test.setTimeout(180000);await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(alongside);
  const result=await page.evaluate(id=>{
    const {s,actor,step,folk,done}=visit(id,{passengers:0,trips:0,lastPort:'another'}),G=TackFerryPeople.GATE,p=new THREE.Vector3(),out={wet:0,walking:0,behind:0,aboard:0,stuck:0,left:0};
    const inland=(x,y)=>SailingWorld.heightAt(x,y)>.9;let off=null;
    for(let i=0;i<60*60;i++){
      const t=i/60;
      // She casts off while three or more are still on their way.
      if(off==null&&s.motor?.passengers>=3&&folk().filter(q=>q.state==='in').length>=3){off=t;out.walking=folk().filter(q=>q.state==='in').length;}
      if(off==null)step();else step({moor:false,ramp:false,throttle:.5,order:.5});
      if(off==null||t<off+.02)continue;
      actor.hull.updateMatrixWorld(true);const local=actor.hull.matrixWorld.clone().invert();
      for(const q of folk()){
        p.copy(q.at).applyMatrix4(local);const aboard=p.x>G.x-.1&&Math.abs(p.z)<2.1,onGate=p.x>G.x-2.1&&Math.abs(p.z)<1.2&&p.y>.2;
        if(!aboard&&!onGate&&!inland(q.at.x,-q.at.z))out.wet++;
      }
      if(t>off+20&&folk().some(q=>q.state==='in'))out.stuck++;
    }
    out.behind=folk().filter(q=>q.state==='behind').length;out.aboard=folk().filter(q=>q.state==='there').length;out.left=s.motor.passengers;
    done();return {...out,off};
  },id);
  console.log(id,JSON.stringify(result));
  expect(result.off).not.toBeNull();expect(result.walking).toBeGreaterThanOrEqual(3);
  expect(result.wet).toBe(0);expect(result.stuck).toBe(0);
  expect(result.behind+result.aboard).toBe(result.left);
});

// Power on the lever while she is still held (the owner's 1 Jan find: ten
// passengers walked out over the water after her). The lines hold her, and no
// one who walks is ever over water without a deck, a gate, a bridge or land under them.
for(const id of ['faaborg-havn','bjorno-havn'])test('full power at the quay with the ramp down drags her nowhere and nobody walks on the water at '+id,async({page})=>{
  test.setTimeout(180000);await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(alongside);
  const result=await page.evaluate(id=>SailingFerry.berths('ferry').filter(b=>b.id===id).flatMap(()=>[{throttle:1,order:1},{throttle:1,order:1,steer:1,bow:1},{throttle:1,order:1,steer:-1},{throttle:-1,order:-1,steer:1,bow:-1}].map(ask=>{
    const {s,b,actor,step,folk,done}=visit(id,{passengers:0,trips:0,lastPort:'another'}),G=TackFerryPeople.GATE,p=new THREE.Vector3(),out={wet:0,far:0,swing:0,walked:0};
    const dry=(x,y)=>SailingWorld.heightAt(x,y)>.9||!!SailingWorld.dockClear?.(x,y,0);
    for(let i=0;i<60*30;i++){
      const t=i/60;step(t<3?{}:{...ask});
      out.far=Math.max(out.far,Math.hypot(s.x-b.x,s.y-b.y));out.swing=Math.max(out.swing,Math.abs(Math.atan2(Math.sin(s.theta-b.heading),Math.cos(s.theta-b.heading))));
      actor.hull.updateMatrixWorld(true);const local=actor.hull.matrixWorld.clone().invert();
      for(const q of folk()){
        if(q.state==='in'||q.state==='out')out.walked++;
        p.copy(q.at).applyMatrix4(local);const aboard=p.x>G.x-.1&&Math.abs(p.z)<2.1,onGate=p.x>G.x-2.1&&Math.abs(p.z)<1.2&&p.y>.2;
        if(!aboard&&!onGate&&!dry(q.at.x,-q.at.z))out.wet++;
      }
    }
    done();return {...out,ask:JSON.stringify(ask)};
  })),id);
  console.log(id,JSON.stringify(result));
  expect(result.length).toBe(4);
  for(const r of result){expect(r.wet,r.ask).toBe(0);expect(r.far,r.ask).toBeLessThan(1);expect(r.swing,r.ask).toBeLessThan(.1);expect(r.walked,r.ask).toBeGreaterThan(0);}
});

test('the gate rests on the quay, and one car leaves before the next backs on board',async({page})=>{
  test.setTimeout(240000);await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(alongside);
  const result=await page.evaluate(()=>SailingFerry.berths().map(({id})=>{
    const {s,b,actor,step,f,done}=visit(id,{passengers:0,car:true,trips:1,lastPort:'another'}),G=TackFerryPeople.GATE,inland=(x,y)=>SailingWorld.heightAt(x,y)>.5,end=new THREE.Vector3(),out={id,rest:0,close:99,jump:0,sunk:0,wet:0,seen:0};let was={};
    // The room between two cars, from the corners and sides of one to the other.
    const reach=(a,b)=>{const inv=b.matrixWorld.clone().invert();let least=9;for(let k=0;k<=8;k++)for(const z of [-.81,.81])for(const [x,w] of [[-1.72+3.44*k/8,z],[z>0?1.72:-1.72,-.81+1.62*k/8]]){const p=new THREE.Vector3(x,0,w).applyMatrix4(a.matrixWorld).applyMatrix4(inv),u=Math.abs(p.x)-1.72,v=Math.abs(p.z)-.81;least=Math.min(least,u>0&&v>0?Math.hypot(u,v):Math.max(u,v));}return least;};
    const gap=(a,b)=>{a.updateMatrixWorld(true);b.updateMatrixWorld(true);return Math.min(reach(a,b),reach(b,a));};
    for(let i=0;i<60*45;i++){
      const t=i/60;step();if(t<9.5)continue;
      actor.hull.updateMatrixWorld(true);end.set(0,G.flap,0).applyMatrix4(f.flap.matrixWorld);out.rest=Math.max(out.rest,Math.abs(end.y-TackFerryPeople.ground(end.x,end.z)));
      const shown=[f.shoreCar,f.leftCar].filter(c=>c.visible);if(f.leftCar.visible)out.seen++;
      if(shown.length===2)out.close=Math.min(out.close,gap(...shown));
      for(const c of shown){
        const w=was[c.uuid];if(w&&i-w.i===1)out.jump=Math.max(out.jump,w.p.distanceTo(c.position));was[c.uuid]={i,p:c.position.clone()};
        // Both pairs of wheels are on the ground, also over the top of the ramp.
        c.updateMatrixWorld(true);for(const u of [-1.08,1.08]){const p=c.localToWorld(new THREE.Vector3(u,0,0)),h=TackFerryPeople.ground(p.x,p.z);if(p.clone().applyMatrix4(actor.hull.matrixWorld.clone().invert()).x<G.x-2.2){if(!inland(p.x,-p.z))out.wet++;else out.sunk=Math.max(out.sunk,h-p.y);}}
      }
    }
    out.aboard=s.motor.car&&f.car.visible&&!f.shoreCar.visible;done();return out;
  }));
  console.log(JSON.stringify(result));
  for(const r of result){
    expect(r.rest,r.id).toBeLessThan(.10);expect(r.close,r.id).toBeGreaterThan(.4);expect(r.jump,r.id).toBeLessThan(.12);expect(r.sunk,r.id).toBeLessThan(.06);
    expect(r.wet,r.id).toBe(0);expect(r.seen,r.id).toBeGreaterThan(200);expect(r.aboard,r.id).toBe(true);
  }
});

test('the ramp in the quay is drawn where people and cars walk, in one line with the gate',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);await page.evaluate(alongside);
  const result=await page.evaluate(()=>SailingFerry.berths().map(({id})=>{
    const port=SeaChart.ports.find(p=>p.id===id),{s,b,actor,step,f,done}=visit(id,{passengers:5,lastPort:id}),group=new THREE.Group(),built=TackHarbourModel.build(THREE,port,1),ray=new THREE.Raycaster();
    for(const m of [...built.parts,built.middle(),built.small(),built.streets?.()].flat())if(m?.isObject3D)group.add(m);group.updateMatrixWorld(true);
    const drawn=(x,z)=>{ray.set(new THREE.Vector3(x,5,z),new THREE.Vector3(0,-1,0));return ray.intersectObject(group,true).find(h=>h.point.y<1.7)?.point.y??-9;};
    let off=0,through=9;for(let back=.13;back<5;back+=.1)for(const z of [-.83,.03,.87]){const p=TackFerryPeople.ashore(b,back,z);if(SailingWorld.heightAt(p.x,-p.z)>.9)off=Math.max(off,Math.abs(drawn(p.x,p.z)-p.y));}
    // The close detail of High and Ultra lays no coping or timber across it.
    const close=new THREE.Group();TackHarbourClose.plan(built.close()).show(close,b.x,b.y,true);close.updateMatrixWorld(true);
    let across=0;for(let back=-.3;back<2;back+=.1)for(let z=-.9;z<.95;z+=.15){const p=TackFerryPeople.ashore(b,back,z);ray.set(new THREE.Vector3(p.x,3,p.z),new THREE.Vector3(0,-1,0));across+=ray.intersectObject(close,true).some(h=>h.point.y>p.y+.05);}
    for(let i=0;i<60*11;i++)step();actor.hull.updateMatrixWorld(true);
    // All the way from the hinge the gate lies over the edge and the ramp.
    const q=new THREE.Vector3();for(const z of [-1,0,1]){for(let y=.6;y<1.5;y+=.05){q.set(0,y,z).applyMatrix4(f.ramp.matrixWorld);const h=drawn(q.x,q.z);if(h>0)through=Math.min(through,q.y-h);}for(let y=0;y<.5;y+=.05){q.set(0,y,z).applyMatrix4(f.flap.matrixWorld);through=Math.min(through,q.y-drawn(q.x,q.z));}}
    const turn=(Math.PI/2-f.ramp.rotation.z)*180/Math.PI;done();return {id,off,through,turn,across};
  }));
  console.log(JSON.stringify(result));
  for(const r of result){expect(r.off,r.id).toBeLessThan(.12);expect(r.through,r.id).toBeGreaterThan(-.03);expect(r.turn,r.id).toBeLessThan(27);expect(r.across,r.id).toBe(0);}
});

test('the ways on the quays keep clear of houses, lamps and edges',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>Object.entries(TackFerryPeople.QUAYS).map(([id,ways])=>{
    const port=SeaChart.ports.find(p=>p.id===id),b={id,...port.ferryBerth},boxes=[],M=TackHarbourModel;
    M.record(port);const built=M.build(THREE,port,1);built.middle();built.small();for(const [x,y,a,l,w] of M.recorded())boxes.push([x+port.cx,y+port.cy,a,l,w]);
    for(const m of SailingWorld.mooringsOf(id))if(m.what==='bollard')boxes.push([m.x,m.y,m.angle,.25,.25]);
    for(const [,,,,a,...rest] of [...port.buildings,...port.town])for(let n=0;n+3<rest.length;n+=4)boxes.push([rest[n]+port.cx,rest[n+1]+port.cy,a,rest[n+2]/2,rest[n+3]/2]);
    const land=SailingWorld.ISLANDS.find(i=>i.id===SailingWorld.sample(port.cx,port.cy).island).points;
    const free=(x,y)=>{
      let best=1e9,inside=false;
      land.forEach((p,i)=>{const q=land[(i+1)%land.length],dx=q.x-p.x,dy=q.y-p.y,t=Math.max(0,Math.min(1,((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(x-p.x-dx*t,y-p.y-dy*t));if((p.y>y)!==(q.y>y)&&x<dx*(y-p.y)/dy+p.x)inside=!inside;});
      if(!inside)return -best;
      for(const [u,v,a,l,w] of boxes){const c=Math.cos(a),n=Math.sin(a),p=Math.abs((x-u)*c+(y-v)*n)-l,q=Math.abs((y-v)*c-(x-u)*n)-w;best=Math.min(best,p>0&&q>0?Math.hypot(p,q):Math.max(p,q));}return best;
    };
    const along=way=>{let least=9;const pts=[[1.7,0],...way];for(let i=1;i<pts.length;i++)for(let t=0;t<1;t+=.02){const p=TackFerryPeople.ashore(b,...pts[i-1].map((v,k)=>v+(pts[i][k]-v)*t));least=Math.min(least,free(p.x,-p.z));}return least;};
    const queue=Math.min(...Array.from({length:15},(_,i)=>{const p=TackFerryPeople.queuePlace(b,i);return free(p.x,-p.z);}));
    return {id,walk:along(ways.walk),road:along(ways.road),wait:along(ways.wait),queue};
  }));
  console.log(JSON.stringify(result));
  // Half a person is .25 m wide, half a car .86 m with its wheels.
  for(const r of result){expect(r.walk,r.id).toBeGreaterThan(.6);expect(r.road,r.id).toBeGreaterThan(1);expect(r.wait,r.id).toBeGreaterThan(1);expect(r.queue,r.id).toBeGreaterThan(.25);}
});
