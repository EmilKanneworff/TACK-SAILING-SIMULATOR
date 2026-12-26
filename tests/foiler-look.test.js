const {test,expect}=require('@playwright/test');
const path=require('path');
const {pathToFileURL}=require('url');
const game=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});

test('the drawn topsides are never slimmer than the hull the sea is cut out for',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>['ac72','ac75'].map(id=>{
    const m=SailingBoats.get(id),shape=TackFoiler.shapeOf(m),x0=m.hullSections[0][0],x1=m.hullSections.at(-1)[0];let inside=0,moved=0;
    // Rest waterlines: 0.08 m above and 0.37 m below the boats' own zero.
    const rest=id==='ac72'?.08:-.37;
    for(let i=1;i<200;i++){
      const x=x0+(x1-x0)*i/200,w=SailingBoats.halfBeamAt(m,x);
      for(let k=0;k<=20;k++){
        const z=w*k/20,y=SailingBoats.hullBottom(m,x,z);if(y>=m.deckY)continue;
        inside=Math.max(inside,z-shape.half(x,y));
        if(y<=rest&&x<shape.knee)moved=Math.max(moved,Math.abs(z-shape.half(x,y)));
      }
    }
    return {id,inside,moved};
  }));
  console.log(JSON.stringify(result));
  for(const r of result){expect(r.inside,r.id).toBeLessThan(.02);expect(r.moved,r.id).toBeLessThan(.02);}
});

test('the boom that strikes a quay is the boom one sees',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const [drawn,solid]=await page.evaluate(()=>[TackFoiler.BOOM,SailingBoats.get('ac75').boomDrawnY]);expect(solid).toBe(drawn);
});

test('the foiling crews stay in their cockpits with both hands on the gear',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>['ac72','ac75'].map(boatId=>{
    const {scene,env}=SAILING_GAME,m=SailingBoats.get(boatId),D=Math.PI/180,theta=50*D;
    const e={...env,boatId,speed:8,direction:0,gusts:.1,waveHeight:.4,chop:.3,shelter:false,difficulty:'easy'};
    const s=SailPhysics.createState({boatId,x:0,y:-13000,theta,vx:12*Math.cos(theta),vy:12*Math.sin(theta),sheet:.6,crewPose:2},e),actor=scene.createBoatActor(boatId);
    let miss=0,jump=0,out=0,work=0,head=-9,before;
    for(let i=0;i<60*14;i++){
      const t=i/60;SailPhysics.step(s,{crewPose:2,sheetTarget:t>9?.95:.6},e,1/60);actor.updateBoat(s,e,1/60);
      const effort=actor.fittings.effort;work=Math.max(work,effort);
      const now=actor.foilingCrew.flatMap(c=>c.person.feet.map(f=>f.position.clone()));
      for(const c of actor.foilingCrew){
        c.person.hands.forEach((hand,k)=>{miss=Math.max(miss,hand.position.distanceTo(new THREE.Vector3().copy(c.grips[k])));});
        const {x,z}=c.body.pelvis,offset=(m.hullOffsets||[-1.2,1.2]).reduce((a,b)=>Math.abs(a-z)<Math.abs(b-z)?a:b);
        out=Math.max(out,Math.abs(z-offset),m.cockpitMinX-x,x-m.cockpitMaxX);head=Math.max(head,c.person.head.position.y-m.deckY);
      }
      if(before&&t>1)now.forEach((p,k)=>{jump=Math.max(jump,p.distanceTo(before[k]));});before=now;
    }
    const calm=TackFoiler.demand({vx:1,vy:0,omega:0},0);actor.disposeBoat();return {boatId,miss,jump,out,work,calm,head};
  }));
  console.log(JSON.stringify(result));
  for(const r of result){
    expect(r.miss,r.boatId).toBeLessThan(.05);expect(r.jump,r.boatId).toBeLessThan(.02);expect(r.out,r.boatId).toBeLessThan(.4);
    expect(r.work,r.boatId).toBeGreaterThan(.6);expect(r.calm,r.boatId).toBe(0);
  }
  // Little more than helmets and shoulders show above the deck of the AC75.
  expect(result[1].head).toBeLessThan(.5);
});

test('the boom swings over the fairings, the gear and the heads of the AC75',async({page})=>{
  test.setTimeout(240000);
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const result=await page.evaluate(()=>['ac75','ac72'].flatMap(boatId=>[[8,55],[13,55],[20,48],[12,140],[20,140]].map(([knots,from])=>{
    const {scene,env}=SAILING_GAME,m=SailingBoats.get(boatId),D=Math.PI/180,B=TackFoiler,mono=boatId==='ac75';let twa=from;
    const course=()=>(90+twa)*D,turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
    const e={...env,boatId,speed:knots*.5144,direction:0,gusts:0,waveHeight:.3,chop:.3,shelter:false,difficulty:'easy'};delete e.waves;
    const s=SailPhysics.createState({boatId,x:0,y:-13000,theta:course(),vx:9*Math.cos(course()),vy:9*Math.sin(course()),sheet:SailPhysics.sheetFromTrim(from>90?.3:.8,boatId),crewPose:2},e),actor=scene.createBoatActor(boatId);
    // Everything under the boom: from its axis to the middle of a head, a hand
    // or the highest point of the gear, wherever the boom happens to be.
    const over=p=>Math.hypot(SailingBoats.boomDistance(m,s.boom,p,true),p.y-actor.rig.boomY);
    let head=9,hand=9,gear=9,fast=0,apart=9,crossed=false,miss=0,last;const side=Math.sign(s.boom);
    for(let i=0;i<60*24;i++){
      if(i===600)twa=-from;const off=turn(course()-s.theta);
      SailPhysics.step(s,{steer:Math.max(-1,Math.min(1,-3.2*off+1.3*s.omega)),trim:0,crewPose:2},e,1/60);if(i%2)continue;
      actor.updateBoat(s,e,1/30);if(i<120)continue;
      crossed||=Math.sign(s.boom)===-side;
      const heads=actor.foilingCrew.map(c=>c.person.head.position.clone());
      for(const c of actor.foilingCrew){
        c.person.hands.forEach((q,k)=>{miss=Math.max(miss,q.position.distanceTo(new THREE.Vector3().copy(c.grips[k])));});
        if(!mono)continue;
        head=Math.min(head,over(c.person.head.position));for(const q of c.person.hands)hand=Math.min(hand,over(q.position));
        const at=c.wheel?c.helm.mount.position:c.crank;
        gear=Math.min(gear,actor.rig.boomY-B.BOOM_RADIUS-(at.y+(c.wheel?.22:c.crank.radius+.021)));
      }
      heads.forEach((p,k)=>{if(last)fast=Math.max(fast,p.distanceTo(last[k])*30);for(let j=0;j<k;j++)apart=Math.min(apart,p.distanceTo(heads[j]));});last=heads;
    }
    // Deck, fairings and all the rest that is fixed to the hull.
    const fixed=actor.hull.children.filter(o=>o.isMesh&&o.name==='foiler-structure');let clear=9;
    actor.hull.updateWorldMatrix(true,true);const inv=actor.hull.matrixWorld.clone().invert();
    if(mono)for(const mesh of fixed){const p=mesh.geometry.attributes.position,v=new THREE.Vector3(),M=inv.clone().multiply(mesh.matrixWorld);for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(M);if(v.x<m.mastX-.3)clear=Math.min(clear,actor.rig.boomY-B.BOOM_RADIUS-v.y);}}
    actor.disposeBoat();return {boatId,knots,from,crossed,head,hand,gear,clear,fast,apart,miss,fixed:fixed.length};
  })));
  for(const r of result)console.log(JSON.stringify(r,(k,v)=>typeof v==='number'?+v.toFixed(3):v));
  for(const r of result){
    const name=r.boatId+' '+r.knots+' kn '+r.from;
    expect(r.crossed,name).toBe(true);expect(r.miss,name).toBeLessThan(.05);expect(r.fast,name).toBeLessThan(3);
    // Two helmets side by side.
    expect(r.apart,name).toBeGreaterThan(.25);
    if(r.boatId!=='ac75')continue;
    // The boom is .11 thick from its axis, a helmet .13 from its middle.
    expect(r.head,name).toBeGreaterThan(.28);expect(r.hand,name).toBeGreaterThan(.15);
    expect(r.gear,name).toBeGreaterThan(0);expect(r.fixed).toBe(1);expect(r.clear,name).toBeGreaterThan(.02);
  }
});
