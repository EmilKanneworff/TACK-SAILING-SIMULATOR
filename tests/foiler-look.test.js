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
