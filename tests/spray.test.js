const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');
const game=process.env.TACK_URL||pathToFileURL(path.resolve('index.html')).href;
const BOATS=['laser','dinghy','yacht','ac75','ac72','ferry'];
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
test.setTimeout(150000);
const open=async page=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  // The test turns the clock itself.
  await page.evaluate(()=>{
    window.requestAnimationFrame=()=>0;
    const {scene,env}=SAILING_GAME,P=SailPhysics;
    window.sail=(boat,{speed=0,heel=0,seconds=3,waves=0,change=()=>{},each=()=>{},wind=7,quality='high'}={})=>{
      scene.buildBoat(boat);scene.hullWater.forget(scene);scene.lastTime=-1;scene.spray.length=0;
      const live={...env,boatId:boat,waveHeight:waves,chop:waves?.35:0,waterCurrentSpeed:0,gusts:0,shelter:false,speed:wind};delete live.waves;
      const s=P.createState({boatId:boat,x:0,y:-13000,theta:0,vx:speed,heel},live);
      if(!waves)s.seaState=0;
      window.current=live;
      const draw=scene.render;scene.render=()=>{};
      try{for(let i=0;i<seconds*30;i++){
        s.time+=1/30;s.x+=s.vx/30;change(s,i/30);
        scene.update(s,live,{marks:[]},1/30,{quality,cameraMode:0,windArrows:false});each(s,i/30);
      }}finally{scene.render=draw;}
      return {s,live,fx:scene.hullWater.actors.get('local')};
    };
    // How much water leaves the sides now, and how fast.
    window.thrown=fx=>(fx.hullSpray||[]).flat().flatMap(side=>side.launch).reduce((sum,l)=>sum+(l?l.strength*Math.hypot(l.vx,l.vz,l.vh):0),0);
  });
};

test('water is thrown by the speed at which the planking meets it',async({page})=>{
  await open(page);
  const result=await page.evaluate(()=>{
    const {launch}=SailingSpraySheet,out={},side={x:.35,y:-.3,z:.89};
    out.away=launch(side,{x:-2,y:0,z:0});out.still=launch(side,{x:0,y:0,z:0});
    out.jets=[1,2,4,8].map(v=>launch(side,{x:v,y:0,z:0})?.strength||0);
    // The same speed straight down: the flatter the bottom, the faster the jet.
    out.flat=launch({x:0,y:-.97,z:.24},{x:4,y:-1.5,z:0}).jet;out.steep=launch({x:0,y:-.5,z:.87},{x:4,y:-1.5,z:0}).jet;
    for(const boat of ['laser','dinghy','yacht','ferry']){
      const hull=Math.sqrt(9.81*SailingBoats.get(boat).length),slow=thrown(sail(boat,{speed:hull*.12}).fx),fast=thrown(sail(boat,{speed:hull*.38}).fx);
      // The bows of all of them meet the sea about equally fast.
      let slam=0,quiet=Infinity;const nod=Math.max(1,8/SailingBoats.get(boat).length);
      sail(boat,{speed:hull*.38,change:(s,t)=>{s.pitch=.06*nod*Math.sin(t*3);s.pitchRate=.18*nod*Math.cos(t*3);},each:(s,t)=>{if(t<1)return;const now=thrown(SAILING_GAME.scene.hullWater.actors.get('local'));slam=Math.max(slam,now);quiet=Math.min(quiet,now);}});
      out[boat]={slow,fast,slam,quiet};
    }
    return out;
  });
  console.log(JSON.stringify(result));
  expect(result.away).toBeNull();expect(result.still).toBeNull();
  for(let i=1;i<4;i++)expect(result.jets[i]).toBeGreaterThanOrEqual(result.jets[i-1]);
  expect(result.flat).toBeGreaterThan(result.steep*1.3);
  for(const boat of ['laser','dinghy','yacht','ferry']){
    const r=result[boat],told=boat+JSON.stringify(r);
    expect(r.slow,told).toBeLessThan(.35);
    expect(r.fast,told).toBeGreaterThan(r.slow);
    expect(r.slam,told).toBeGreaterThan(r.fast*1.25+.1);
    expect(r.quiet,told).toBeLessThan(r.slam*.6);
  }
});

test('the first water of a slam ends in a ragged rim, not in a straight fold',async({page})=>{
  await open(page);
  const strength=await page.evaluate(()=>{
    const sheet=SAILING_GAME.scene.spraySheet,wet=(burst,i)=>Array.from({length:6},(_,k)=>({x:k*.4+i*.7,y:0,h:.1,vx:0,vy:burst?9:2,vh:burst?4:1,u:0,v:k,strength:burst?1:.3,burst,open:true}));
    sheet.clear();[0,0,0,1,.8,.6].forEach((burst,i)=>sheet.weave('slam',100+i*.04,wet(burst,i),{interval:.036,life:.62}));sheet.update(100.21);
    const w=sheet.mesh.geometry.attributes.weave;return [0,1,2,3,4,5].map(row=>+w.getZ(row*6+3).toFixed(2));
  });
  // Newest first: two rows of the slam, the row it began with, and the calm water before it.
  expect(strength[0]).toBeGreaterThan(.5);expect(strength[1]).toBeGreaterThan(.5);
  expect(strength[2]).toBe(0);expect(strength[3]).toBeGreaterThan(.05);
});

test('only the struts of a flying boat that cut the sea draw a white sheet',async({page})=>{
  await open(page);
  const result=await page.evaluate(()=>{
    const out={},scene=SAILING_GAME.scene;
    for(const boat of ['ac75','ac72'])out[boat]=[1.5,20].map(speed=>{
      sail(boat,{speed,change:s=>{s.heave=1.1;}});
      const g=scene.spraySheet.mesh.geometry,n=g.drawRange.count,p=g.attributes.position,w=g.attributes.weave;let top=0,long=0,white=0;
      for(const i of new Set(g.index.array.slice(0,n)))if(w.getZ(i)>.1){top=Math.max(top,p.getY(i));long=Math.max(long,scene.boatRoot.position.x-p.getX(i));white++;}
      return {white,top,long};
    });
    sail('laser',{speed:2});out.left=scene.spraySheet.mesh.geometry.drawRange.count;
    return out;
  });
  console.log(JSON.stringify(result));
  for(const boat of ['ac75','ac72']){
    const [slow,fast]=result[boat];
    expect(slow.white,boat).toBeLessThan(fast.white*.1);
    expect(fast.white,boat).toBeGreaterThan(40);
    // Long and low, as behind the real ones.
    expect(fast.long,boat).toBeGreaterThan(fast.top*3);
  }
  expect(result.left).toBe(0);
});

test('whitecaps cover the share of the sea that the wind gives',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('fri-vind.settings.v3',JSON.stringify({weather:{speed:10.3,direction:0,gusts:0,waveHeight:.9,chop:.35,clouds:.2},personal:{quality:'high',difficulty:'easy',windArrows:false,volume:0}})));
  await open(page);
  const result=await page.evaluate(()=>{
    const scene=SAILING_GAME.scene,cap=scene.waterUniforms.whitecap.value,laid=scene.waterUniforms.foamFrame.value,W=960,H=540,out={};
    const target=new THREE.WebGLRenderTarget(W,H),camera=new THREE.PerspectiveCamera(32,W/H,.1,400),pixels=()=>{
      const p=new Uint8Array(W*H*4),r=scene.renderer;r.setRenderTarget(target);r.render(scene.scene,camera);r.readRenderTargetPixels(target,0,0,W,H,p);r.setRenderTarget(null);return p;};
    for(const [knots,waves] of [[5,.10],[12,.40],[20,.9]]){
      let covered=0,shots=0;
      sail('laser',{wind:knots/1.94384,waves,seconds:16,each:(s,t)=>{
        if(t<2||Math.round(t*30)%60)return;
        // A look at the sea forty metres off to four sides, with and without its
        // whitecaps, both those that break now and the foam they left on the water.
        // One side alone holds too few crests for a steady share.
        for(const [ahead,aside] of [[42,0],[-42,0],[0,42],[0,-42]]){
          camera.up.set(1,0,0);camera.position.set(s.x+ahead,34,-s.y+aside);camera.lookAt(s.x+ahead,0,-s.y+aside);camera.updateMatrixWorld(true);
          const strength=cap.y,lies=laid.w,white=pixels();cap.y=laid.w=0;const bare=pixels();cap.y=strength;laid.w=lies;
          for(let i=0;i<white.length;i+=4)if(white[i]-bare[i]>10)covered++;
          shots++;
        }
      }});
      out[knots]=covered/shots/(W*H)*100;
    }
    return out;
  });
  console.log(JSON.stringify(result));
  // Callaghan et al. 2008 (doi 10.1029/2008GL036165): none below 3.7 m/s, 0.14 % and 1.3 %.
  expect(result[5]).toBeLessThan(.02);
  expect(result[12]).toBeGreaterThan(.05);expect(result[12]).toBeLessThan(1);
  expect(result[20]).toBeGreaterThan(.8);expect(result[20]).toBeLessThan(4.5);
});

test('no boat has the sea inside her, upright, heeled 25 degrees or in waves',async({page})=>{
  await open(page);
  const result=await page.evaluate(boats=>{
    const {scene}=SAILING_GAME,out=[],W=480,H=270,D=Math.PI/180,target=new THREE.WebGLRenderTarget(W,H),r=scene.renderer;
    const camera=new THREE.PerspectiveCamera(40,W/H,.1,400);
    const shot=()=>{const p=new Uint8Array(W*H*4);r.setRenderTarget(target);r.render(scene.scene,camera);r.readRenderTargetPixels(target,0,0,W,H,p);r.setRenderTarget(null);return p;};
    for(const boat of boats)for(const [name,heel,waves] of [['upright',0,0],['heeled',25,0],['waves',12,.8]]){
      const {s}=sail(boat,{speed:3,heel:heel*D,waves,seconds:2.5,wind:9,change:s=>{s.heel=heel*D;}});
      const m=scene.model,offsets=m.hullOffsets||[0];scene.hull.updateMatrixWorld(true);
      const at=(x,y,z)=>scene.hull.localToWorld(new THREE.Vector3(x,y,z));
      let wet=0,seen=0;const where=[];
      for(const offset of offsets){
        // Straight down on the deck, along the mast side of the boat.
        camera.up.copy(at(1,0,0).sub(at(0,0,0)));camera.position.copy(at(0,m.length*1.5,offset));camera.lookAt(at(0,0,offset));camera.updateMatrixWorld(true);camera.updateProjectionMatrix();
        const wetThings=[scene.water,scene.wakeMesh,scene.contactFoam,scene.foilWakeMesh,scene.breakingFoam].filter(Boolean),visible=wetThings.map(o=>o.visible);
        scene.foamPoints.visible=scene.spraySheet.mesh.visible=false;
        const with_=shot();wetThings.forEach(o=>o.visible=false);const dry=shot();wetThings.forEach((o,i)=>o.visible=visible[i]);
        for(let x=-.40;x<=.36;x+=.02)for(let u=-.7;u<=.71;u+=.1){
          const w=at(x*m.length,m.deckY,offset+u*scene.halfBeamAt(x*m.length)).project(camera),i=Math.round((w.x*.5+.5)*(W-1)),j=Math.round((w.y*.5+.5)*(H-1));
          if(i<0||j<0||i>=W||j>=H)continue;
          const k=(j*W+i)*4;seen++;
          if(Math.abs(with_[k]-dry[k])+Math.abs(with_[k+1]-dry[k+1])+Math.abs(with_[k+2]-dry[k+2])>24){wet++;where.push([x.toFixed(2),u.toFixed(1),offset]);}
        }
      }
      out.push({boat,name,wet,seen,where});
    }
    target.dispose();return out;
  },BOATS);
  console.log(result.map(r=>`${r.boat} ${r.name} ${r.wet}/${r.seen} ${r.where.slice(0,6).join(' | ')}`).join('\n'));
  for(const r of result){expect(r.seen,r.boat).toBeGreaterThan(200);expect(r.wet,`${r.boat} ${r.name} ${r.where.join(' | ')}`).toBe(0);}
});

test('the drawn hull and sea stand where the physics has them',async({page})=>{
  await open(page);
  const result=await page.evaluate(boats=>boats.map(boat=>{
    const {scene}=SAILING_GAME,P=SailPhysics,sea=scene.hullWater;let hull=0,water=0;
    sail(boat,{speed:4,waves:.8,wind:9,seconds:3,change:(s,t)=>{s.heel=.3*Math.sin(t*2);s.pitch=.04*Math.sin(t*3);},each:(s,t)=>{
      if(t<1)return;
      scene.hull.updateMatrixWorld(true);const m=scene.model;
      for(const x of [-.4,0,.4])for(const z of [-.4,.4]){
        const body={x:x*m.length,y:0,z:z*m.beam},p=P.bodyPoint(s,body),q=scene.hull.localToWorld(new THREE.Vector3(body.x,body.y,body.z));
        hull=Math.max(hull,Math.hypot(q.x-p.x,q.y-p.z,q.z+p.y));
        const env={...current,waveCurrent:s.seaState,waveProfile:s.waveProfile},drawn=sea.surfaceHeight(scene,p.x,p.y);
        if(drawn!=null)water=Math.max(water,Math.abs(drawn-P.waveHeightAt(p.x,p.y,s.time,env)-sea.contactHeight(p.x,p.y)));
      }
    }});
    return {boat,hull,water};
  }),BOATS);
  console.log(JSON.stringify(result));
  for(const r of result){expect(r.hull,r.boat).toBeLessThan(.01);
    // The sampled sea is coarser under the wide catamaran.
    expect(r.water,r.boat).toBeLessThan(r.boat==='ac72'?.1:.06);}
});

test('the planking stays wet where a wave reached and dries from the top',async({page})=>{
  await open(page);
  const result=await page.evaluate(()=>{
    const line=()=>SAILING_GAME.scene.hullWater.actors.get('local').wetLine[4],seen={};
    // Pressed forty centimetres down for a second, then lifted out again.
    sail('yacht',{speed:0,seconds:22,change:(s,t)=>{s.heave=(t>4&&t<5)?-.4:0;},each:(s,t)=>{for(const at of [3.9,4.9,5.5,8,21.9])if(Math.abs(t-at)<.017)seen[at]??=line();}});
    const heeled=sail('yacht',{speed:0,heel:.3,seconds:2,change:s=>{s.heel=.3;}}).fx.wetLine;
    return {seen,port:heeled[4],starboard:heeled[12]};
  });
  console.log(JSON.stringify(result));
  const at=t=>result.seen[t];
  expect(at(4.9)-at(3.9)).toBeGreaterThan(.3);
  expect(at(5.5)-at(3.9)).toBeGreaterThan(.25);
  expect(at(8)).toBeLessThan(at(5.5)-.08);
  expect(at(21.9)-at(3.9)).toBeLessThan(.04);
  expect(Math.abs(result.starboard-result.port)).toBeGreaterThan(.5);
});

test('foil spray stands higher the faster she flies, and fine water hangs in the air',async({page})=>{
  await open(page);
  const result=await page.evaluate(()=>{
    const {scene}=SAILING_GAME,out={};
    for(const boat of ['ac75','ac72'])out[boat]=[6,12,20].map(speed=>{
      sail(boat,{speed,wind:9,change:s=>{s.heave=1.1;}});
      const g=scene.foamPoints.geometry,n=g.drawRange.count,p=g.attributes.position,heights=[];
      for(let i=0;i<n;i++)heights.push(p.getY(i));
      return {n,top:heights.sort((a,b)=>a-b)[Math.floor(n*.98)]||0,wild:heights.some(h=>!Number.isFinite(h))};
    });
    // One heavy drop and one of mist, thrown up equally hard.
    const drop=fall=>{const {s,live}=sail('laser',{seconds:.2,wind:9}),q={x:s.x+30,y:s.y,h:.2,vx:0,vy:0,vh:4,ax:0,ay:0,t:s.time,size:.1,alpha:1,landing:null};scene.flight(q,fall,{vx:10,vy:0},3);
      let up=0,air=0;for(let i=0;i<60;i++){s.time+=1/30;scene.spray=scene.spray.filter(p=>p===q);if(!i)scene.spray=[q];scene.updateSprayGeometry(s,live);if(!scene.spray.includes(q))break;up=Math.max(up,scene.foamPoints.geometry.attributes.position.getY(0));air=i/30;}
      return {up,air};};
    out.stone=drop(0);out.mist=drop(2);return out;
  });
  console.log(JSON.stringify(result));
  for(const boat of ['ac75','ac72']){
    const [slow,mid,fast]=result[boat];
    expect(fast.wild).toBe(false);
    expect(mid.top,boat).toBeGreaterThan(slow.top);expect(fast.top,boat).toBeGreaterThan(mid.top*1.3);
    // About deck height at forty knots, and never a wall over the boat.
    expect(fast.top,boat).toBeGreaterThan(1.1);expect(fast.top,boat).toBeLessThan(4);
  }
  // The air stops mist sooner, and then holds it up.
  expect(result.mist.up).toBeLessThan(result.stone.up);
  expect(result.mist.air).toBeGreaterThan(result.stone.air*.75);
});

test('a planing hull leaves white water across her wake, and a slow one does not',async({page})=>{
  await open(page);
  const result=await page.evaluate(()=>['laser','yacht'].map(boat=>[.25,.8].map(froude=>{
    const {fx}=sail(boat,{speed:froude*Math.sqrt(9.81*SailingBoats.get(boat).length),waves:.6,seconds:4,wind:9});
    return Math.max(0,...(fx.tracks.sternPort||[]).map(p=>p.boil||0));
  })));
  console.log(JSON.stringify(result));
  for(const [slow,fast] of result){expect(slow).toBe(0);expect(fast).toBeGreaterThan(.4);}
});
test('the pattern in the spray follows the way sailed, also in a turn far from the middle of the map',async({page})=>{
  await open(page);
  const result=await page.evaluate(()=>Object.fromEntries([['rib',16],['ac75',18]].map(([boat,speed])=>{
    const {scene}=SAILING_GAME;let worst=0,pairs=0;
    // Drops born in one frame, by how long before it they left the hull.
    const born=[];const shed=scene.shedDrops;scene.shedDrops=function(s,...rest){const n=this.spray.length;shed.call(this,s,...rest);for(const p of this.spray.slice(n))born.push(s.time-p.t);};
    try{sail(boat,{speed,seconds:4,waves:.5,change:(s,t)=>{s.theta=.5*t;s.vx=speed*Math.cos(s.theta);s.vy=speed*Math.sin(s.theta);if(boat==='ac75')s.foiling={ride:.8};},each:s=>{
      for(const {rows} of scene.spraySheet.sheets.values())for(let i=1;i<rows.length;i++)rows[i].threads.forEach((p,k)=>{
        const q=rows[i-1].threads[k];if(!p||!q||s.time-rows[i].t>.5)return;
        pairs++;worst=Math.max(worst,Math.abs(q.u-p.u)/(speed*(rows[i-1].t-rows[i].t)+.05));
      });
    }});}finally{delete scene.shedDrops;}
    const gap=Math.max(0,...born),late=born.filter(v=>v>gap*.8).length/Math.max(1,born.length);
    return [boat,{worst,pairs,gap,late,drops:born.length}];
  })));
  console.log('SPRAY PATTERN',JSON.stringify(result));
  for(const [boat,r] of Object.entries(result)){
    expect(r.pairs,boat).toBeGreaterThan(100);
    // One metre sailed is one metre of pattern. It was up to 350.
    expect(r.worst,boat).toBeLessThan(3);
  }
  // Thirty pictures a second: a burst comes every .067 s and has to cover all of it.
  expect(result.rib.gap).toBeGreaterThan(.06);expect(result.rib.late).toBeGreaterThan(.1);
});

// A wake dashing on a quay (breaking-foam.js) is thrown by the wave, not by the
// boat being sailed: from a Laser it was single specks, from a RIB half-swollen.
test('a wave thrown up a quay looks the same whichever boat is sailed',async({page})=>{
  await open(page);
  const look=await page.evaluate(()=>{
    const {scene}=SAILING_GAME,out={};
    for(const boat of ['laser','rib','ferry']){
      const {s}=sail(boat,{seconds:1});
      scene.spray.length=0;
      scene.shedDrops({...s,theta:0,vx:0,vy:0},{x:s.x,y:s.y,h:0,vx:0,vy:-1.9,vh:3.1,ax:0,ay:0,strength:.8,drops:false,puffs:.7,heft:1.1,fall:2.5,life:1.2},2000,1.6,.1);
      const sizes=scene.spray.map(p=>p.size),puffs=sizes.filter(x=>x>.04);
      out[boat]={share:puffs.length/sizes.length,size:puffs.reduce((a,b)=>a+b,0)/puffs.length};
      scene.spray.length=0;
    }
    return out;
  });
  for(const boat of ['laser','rib','ferry']){
    expect(look[boat].share,boat).toBeGreaterThan(.6);
    expect(look[boat].size/look.ferry.size,boat).toBeGreaterThan(.85);
    expect(look[boat].size/look.ferry.size,boat).toBeLessThan(1.18);
  }
});
