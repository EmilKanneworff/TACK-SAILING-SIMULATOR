const {test,expect}=require('@playwright/test');const {pathToFileURL}=require('node:url');const path=require('node:path');test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
test('four explicit course variants and cardinal wind orientation',async({page})=>{await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>!!window.SAILING_GAME);const data=await page.evaluate(()=>{let a=[];for(const direction of [0,90,180,270])for(const type of ['gates','triangle'])for(const variant of ['short','long']){const course=new SailingCourse({...SAILING_GAME.env,direction,courseType:type,courseVariant:variant},'course',type),m=course.model,toLocal=p=>({x:(p.x-m.origin.x)*m.right.x+(p.y-m.origin.y)*m.right.y,y:(p.x-m.origin.x)*m.axis.x+(p.y-m.origin.y)*m.axis.y});a.push({direction,type,variant,axis:m.axis,marks:Object.fromEntries(m.buoys.filter(x=>['1','1a','2','2s','2b','3s','3b'].includes(x.label)).map(x=>[x.label,toLocal(x)])),route:m.route.map(x=>({kind:x.kind,label:x.label,sides:x.roundings.map(r=>r.side)})),start:toLocal(m.startLine.centre),finish:toLocal(m.finishLine.centre),normal:m.finishLine.normal})}return a});for(const x of data){const expected=x.type==='gates'?(x.variant==='short'?['1','1a','Gate 2','1','1a','Mål']:['1','1a','Gate 2','1','1a','Gate 2','1','1a','Mål']):(x.variant==='short'?['1','2','Gate 3','Mål']:['1','2','Gate 3','1','Gate 3','Mål']);expect(x.route.map(v=>v.label)).toEqual(expected);expect(x.start.y).toBeLessThan(0);expect(x.marks['1'].y).toBeGreaterThan(0);if(x.type==='gates'){expect(x.marks['1a'].x).toBeLessThan(0);expect(x.marks['1a'].y).toBeLessThan(x.marks['1'].y);expect(x.finish.y).toBeCloseTo(x.start.y,4)}else{expect(x.marks['2'].x).toBeLessThan(0);expect(x.finish.y).toBeGreaterThan(x.marks['1'].y)}expect(x.route.find(v=>v.kind==='gate').sides).toEqual(['starboard','port']);expect(x.axis.x).toBeCloseTo(Math.sin(x.direction*Math.PI/180),5);expect(x.axis.y).toBeCloseTo(Math.cos(x.direction*Math.PI/180),5)}});
test('geometry tracker accepts each correct gate choice and the required visits',async({page})=>{await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>!!window.SAILING_GAME);let results=await page.evaluate(()=>{
 const all=[];const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y}),mul=(a,k)=>({x:a.x*k,y:a.y*k});
 for(const direction of [0,90,180,270])for(const type of ['gates','triangle'])for(const variant of ['short','long'])for(const choice of [0,1]){
  const course=new SailingCourse({...SAILING_GAME.env,direction,courseVariant:variant},'course',type),axis=course.model.axis,line=course.model.startLine.centre;let pos={...add(line,mul(axis,-20)),theta:Math.atan2(axis.y,axis.x),heel:0,pitch:0},ms=100000;course.beginCountdown(0,pos);course.advanceClock(30000,pos);let events=[];
  function go(p){const next={...p,theta:pos.theta,heel:0,pitch:0};ms+=100;events.push(...course.update(pos,next,.1,{nowMs:ms}));pos=next;}
  go(add(line,mul(axis,20)));let log=[];
  for(let i=0;i<course.route.length-1;i++){
   const v=course.route[i],arc=v.roundings[v.kind==='gate'?choice:0],mark=course.model.buoys.find(b=>b.id===arc.buoyId),r=v.kind==='gate'?course.model.gateWidth*.2:course.model.roundingRadius,rad={x:Math.cos(arc.startAngle),y:Math.sin(arc.startAngle)};
   if(v.kind==='gate') {go(add(v,mul(v.incoming,-r*2)));go(add(v,mul(v.incoming,1)));}
   else {go(add(add(mark,mul(rad,r)),mul(v.incoming,-r)));go(add(add(mark,mul(rad,r)),mul(v.incoming,.01)));}
   for(let j=0;j<=64;j++){const angle=arc.startAngle+arc.rotation*(arc.sweep+.08)*j/64;go({x:mark.x+Math.cos(angle)*r,y:mark.y+Math.sin(angle)*r});}
   log.push({i,index:course.index,kind:v.kind,label:v.label,miss:events.filter(x=>x.type==='miss').at(-1)?.code});if(course.index!==i+1)break;
  }
  const f=course.model.finishLine;go(add(f.centre,mul(f.normal,-20)));go(add(f.centre,mul(f.normal,20)));all.push({direction,type,variant,choice,started:course.started,finished:course.finished,index:course.index,length:course.route.length,log,events:events.filter(x=>['mark','start','finish'].includes(x.type)).map(x=>x.type)});
 }return all;});for(const r of results){expect(r,JSON.stringify(r)).toMatchObject({started:true,finished:true,index:r.length})}});
test('preview selects long triangle and map and 3D use the same marks',async({page})=>{let errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>!!window.SAILING_GAME);await page.click('#startButton');await page.click('#preferencesButton');await page.click('#raceSetup');await page.click('[data-racetype="triangle"]');await page.selectOption('#courseVariant','long');await expect(page.locator('#previewRoute')).toHaveText('Start → 1 → 2 → Gate 3 → 1 → Gate 3 → Mål');await page.click('#beginRace');await page.waitForFunction(()=>SAILING_GAME.scene.courseVisualAudit?.type==='triangle');const x=await page.evaluate(()=>({model:SAILING_GAME.course.model,scene:SAILING_GAME.scene.courseVisualAudit,map:SAILING_GAME.previewMap.lastFrame}));expect(x.model.variant).toBe('long');expect(x.scene.type).toBe('triangle');for(const b of x.model.buoys){expect(x.scene.buoys.find(v=>v.id===b.id)).toMatchObject({x:b.x,y:b.y,label:b.label});expect(x.map.buoys.find(v=>v.id===b.id)).toMatchObject({label:b.label})}expect(errors).toEqual([])});
test('early start can be corrected and wrong-direction or early finish does not count',async({page})=>{await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>!!window.SAILING_GAME);const r=await page.evaluate(()=>{const c=new SailingCourse({...SAILING_GAME.env,courseVariant:'short'},'course','triangle'),line=c.model.startLine.centre,n=c.model.axis,move=(p,d)=>({x:p.x+n.x*d,y:p.y+n.y*d,theta:Math.atan2(n.y,n.x),heel:0,pitch:0});let a=move(line,-20),b=move(line,20);c.beginCountdown(0,a);c.update(a,b,1,{nowMs:10000});c.advanceClock(30000,b);const early={started:c.started,ocs:c.ocs};c.update(b,a,1,{nowMs:31000});c.update(a,b,1,{nowMs:32000});const corrected=c.started;const f=c.model.finishLine,p=move(f.centre,-30),q=move(f.centre,30);c.update(p,q,1,{nowMs:33000});const earlyFinish=c.finished;c.index=c.route.length-1;c._routeState=null;c.update(q,p,1,{nowMs:34000});const wrong=c.finished;c.update(p,q,1,{nowMs:35000});return {early,corrected,earlyFinish,wrong,finished:c.finished};});expect(r.early).toEqual({started:false,ocs:true});expect(r.corrected).toBe(true);expect(r.earlyFinish).toBe(false);expect(r.wrong).toBe(false);expect(r.finished).toBe(true)});
test('missing offset, gate bypass and rescue jumps do not advance the route',async({page})=>{await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>!!window.SAILING_GAME);const r=await page.evaluate(()=>{const c=new SailingCourse({...SAILING_GAME.env,courseVariant:'short'},'course','gates'),n=c.model.axis,rt=c.model.right,g=c.route.find(v=>v.kind==='gate');let ms=50000;const pt=(p,f,r)=>({x:p.x+n.x*f+rt.x*r,y:p.y+n.y*f+rt.y*r,theta:Math.atan2(n.y,n.x),heel:0,pitch:0});c.beginCountdown(0,pt(c.model.startLine.centre,-20,0));c.advanceClock(30000,pt(c.model.startLine.centre,-20,0));c.started=true;c.phase='racing';c.index=1;const a=pt(g,40,0),b=pt(g,-40,0);c.update(a,b,.1,{nowMs:ms+=100});const skip=c.index;c.index=2;c._routeState=null;const w=c.model.gateWidth;const outsideA=pt(g,40,w),outsideB=pt(g,-40,w);c.update(outsideA,outsideB,.1,{nowMs:ms+=100});const outside=c.index;c._routeState=null;c.update(a,b,.1,{nowMs:ms+=100,discontinuity:true});return {skip,outside,afterRescue:c.index};});expect(r).toEqual({skip:1,outside:2,afterRescue:2})});
test('fast hull crossing is recorded once and an out-of-line crossing is rejected',async({page})=>{await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>!!window.SAILING_GAME);const r=await page.evaluate(()=>{const c=new SailingCourse({...SAILING_GAME.env,courseVariant:'short'},'course','gates'),l=c.model.startLine,n=c.model.axis,t=c.model.right,at=(along,across)=>({x:l.centre.x+n.x*along+t.x*across,y:l.centre.y+n.y*along+t.y*across,theta:Math.atan2(n.y,n.x),heel:0,pitch:0}),a=at(-100,0),b=at(100,0);c.beginCountdown(0,a);c.advanceClock(30000,a);let ev=c.update(a,b,1/60,{nowMs:31000});let again=c.update(b,at(120,0),1/60,{nowMs:31017});const d=new SailingCourse({...SAILING_GAME.env},'course','gates'),far=(Math.hypot(l.b.x-l.a.x,l.b.y-l.a.y)+30),x=at(-100,far),y=at(100,far);d.beginCountdown(0,x);d.advanceClock(30000,x);d.update(x,y,1/60,{nowMs:31000});return {started:c.started,starts:ev.filter(e=>e.type==='start').length,again:again.filter(e=>e.type==='start').length,outside:d.started}});expect(r).toEqual({started:true,starts:1,again:0,outside:false})});
test('wrong side of the top mark is rejected',async({page})=>{await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>!!window.SAILING_GAME);const r=await page.evaluate(()=>{const c=new SailingCourse({...SAILING_GAME.env},'course','gates'),v=c.route[0],n=v.incoming,rt={x:n.y,y:-n.x},m=c.model.buoys.find(x=>x.id===v.buoyIds[0]),d=c.model.roundingRadius*2,pt=(forward,right)=>({x:m.x+n.x*forward+rt.x*right,y:m.y+n.y*forward+rt.y*right,theta:0,heel:0,pitch:0});let a=pt(-d,-d),b=pt(d,-d);c.beginCountdown(0,a);c.advanceClock(30000,a);c.started=true;c.phase='racing';let events=c.update(a,b,1,{nowMs:32000});return {index:c.index,miss:events.map(e=>e.code)}});expect(r.index).toBe(0);expect(r.miss).toContain('round-side')});
test('wide rounding remains valid for marks and either side of each gate',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);
 const results=await page.evaluate(()=>{const out=[],add=(a,b)=>({x:a.x+b.x,y:a.y+b.y}),mul=(a,k)=>({x:a.x*k,y:a.y*k});for(const type of ['gates','triangle'])for(const gate of [false,true])for(const choice of gate?[0,1]:[0]){const c=new SailingCourse({...SAILING_GAME.env},'course',type),v=gate?c.route.find(v=>v.kind==='gate'):c.route[0],index=c.route.indexOf(v),arc=v.roundings[choice],mark=c.model.buoys.find(b=>b.id===arc.buoyId),radius=gate?c.model.gateWidth*.43:c.model.roundingRadius*3,rad={x:Math.cos(arc.startAngle),y:Math.sin(arc.startAngle)};let pos={...add(v,mul(v.incoming,-radius*2)),theta:Math.atan2(v.incoming.y,v.incoming.x),heel:0,pitch:0},ms=31000;c.beginCountdown(0,pos);c.advanceClock(30000,pos);c.started=true;c.phase='racing';c.index=index;function go(p){const q={...p,theta:pos.theta,heel:0,pitch:0};ms+=100;c.update(pos,q,.1,{nowMs:ms});pos=q}if(gate)go(add(v,mul(v.incoming,1)));else{go(add(add(mark,mul(rad,radius)),mul(v.incoming,-radius)));go(add(add(mark,mul(rad,radius)),mul(v.incoming,.01)))}for(let j=0;j<=128;j++){const a=arc.startAngle+arc.rotation*(arc.sweep+.08)*j/128;go({x:mark.x+Math.cos(a)*radius,y:mark.y+Math.sin(a)*radius})}out.push({type,gate,choice,index:c.index,expected:index+1})}return out});for(const r of results)expect(r.index,JSON.stringify(r)).toBe(r.expected);
});
test('all course previews, small map and 3D scene agree on marks and gate arrows',async({page})=>{
 test.setTimeout(60000);await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);await page.click('#startButton');for(const type of ['gates','triangle'])for(const variant of ['short','long']){await page.click('#preferencesButton');await page.click('#raceSetup');await page.click(`[data-racetype="${type}"]`);await page.selectOption('#courseVariant',variant);await page.click('#beginRace');await page.waitForFunction(([type,variant])=>SAILING_GAME.course.model.type===type&&SAILING_GAME.course.model.variant===variant&&SAILING_GAME.previewMap.lastFrame?.buoys?.length===SAILING_GAME.course.model.buoys.length&&SAILING_GAME.scene.courseVisualAudit?.type===type,[type,variant]);const r=await page.evaluate(()=>({model:SAILING_GAME.course.model,preview:SAILING_GAME.previewMap.lastFrame,small:SAILING_GAME.map.lastFrame,scene:SAILING_GAME.scene.courseVisualAudit}));expect(r.model.type).toBe(type);expect(r.model.variant).toBe(variant);for(const buoy of r.model.buoys){expect(r.preview.buoys.find(b=>b.id===buoy.id)).toMatchObject({label:buoy.label,position:{x:buoy.x,y:buoy.y}});expect(r.small.buoys.find(b=>b.id===buoy.id)).toMatchObject({label:buoy.label});expect(r.scene.buoys.find(b=>b.id===buoy.id)).toMatchObject({x:buoy.x,y:buoy.y,label:buoy.label})}const gate=r.model.route.find(v=>v.kind==='gate');expect(r.preview.roundings.filter(a=>a.visitId===gate.id).map(a=>a.side)).toEqual(['starboard','port']);expect(r.scene.roundings.filter(a=>a.visitId===gate.id).map(a=>a.side)).toEqual(['starboard','port']);}
});
test('finish requires the correct direction between line ends and is awarded only once',async({page})=>{
 await page.goto(pathToFileURL(path.resolve('index.html')).href);await page.waitForFunction(()=>window.SAILING_GAME);const results=await page.evaluate(()=>{const all=[];for(const type of ['gates','triangle']){const c=new SailingCourse({...SAILING_GAME.env,courseVariant:'short'},'course',type),f=c.model.finishLine,n=f.normal,along={x:f.b.x-f.a.x,y:f.b.y-f.a.y},width=Math.hypot(along.x,along.y),r={x:along.x/width,y:along.y/width},point=(d,offset=0)=>({x:f.centre.x+n.x*d+r.x*offset,y:f.centre.y+n.y*d+r.y*offset,theta:Math.atan2(n.y,n.x),heel:0,pitch:0});let ms=31000;c.beginCountdown(0,point(-30));c.advanceClock(30000,point(-30));c.started=true;c.phase='racing';c.index=c.route.length-1;c.update(point(30),point(-30),1,{nowMs:ms+=1000});const wrong=c.finished;c.update(point(-30,width),point(30,width),1,{nowMs:ms+=1000});const outside=c.finished;c.update(point(-30),point(30),1,{nowMs:ms+=1000});const accepted=c.finished;const duplicate=c.update(point(-30),point(30),1,{nowMs:ms+=1000});all.push({type,wrong,outside,accepted,extra:duplicate.filter(e=>e.type==='finish').length})}return all});for(const r of results)expect(r,JSON.stringify(r)).toMatchObject({wrong:false,outside:false,accepted:true,extra:0});
});

test('boat selection previews real distances and changes the boat only at race start',async({page})=>{
  test.setTimeout(60000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.text().includes('Shader Error'))errors.push(message.text());});
  await page.goto(pathToFileURL(path.resolve('index.html')).href);
  await page.click('#startButton');
  await page.click('#preferencesButton');
  await page.click('#raceSetup');
  await page.click('[data-racetype="triangle"]');
  for(const id of ['laser','dinghy','yacht','ac75','ac72']){
    await page.selectOption('#raceBoat',id);
    const data=await page.evaluate(()=>{
      const {state,previewMap}=SAILING_GAME,m=previewMap.course.model;
      const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
      const points=[m.startLine.centre,...m.route];
      const total=m.route.reduce((sum,p,i)=>sum+distance(p,points[i]),0);
      return {id:m.meta.scaleBoatId,active:state.boatId,first:distance(points[0],points[1]),
        line:distance(m.startLine.a,m.startLine.b),gate:m.gateWidth,
        total:total<1000?Math.round(total)+' m':(total/1000).toFixed(2).replace('.',',')+' km'};
    });
    expect(data).toMatchObject({id,active:'laser'});
    await expect(page.locator('#previewLeg')).toHaveText(Math.round(data.first)+' m');
    await expect(page.locator('#previewStart')).toHaveText(Math.round(data.line)+' m');
    await expect(page.locator('#previewWidth')).toHaveText(data.gate+' m');
    await expect(page.locator('#previewDistance')).toHaveText(data.total);
  }
  await page.click('#beginRace');
  await page.waitForFunction(()=>SAILING_GAME.scene.markModel===SAILING_GAME.course.model);
  const result=await page.evaluate(()=>{
    const {state,course,scene,previewMap,map}=SAILING_GAME;
    const ribbon=scene.raceLines[0].water;
    return {boat:state.boatId,scale:course.model.meta.scaleBoatId,
      shared:course.model===previewMap.model&&map.model===course.model,
      waveTime:ribbon.material.uniforms.time===scene.waterUniforms.time,
      version:ribbon.geometry.attributes.position.version,
      top:Math.min(...map.lastFrame.buoys.map(b=>b.screen.y))};
  });
  expect(result).toMatchObject({boat:'ac72',scale:'ac72',shared:true,waveTime:true,version:0});
  expect(result.top).toBeGreaterThan(35);
  expect(errors).toEqual([]);
});

test('an open shared preview resizes when the largest entrant changes boat',async({page})=>{
  await page.goto(pathToFileURL(path.resolve('index.html')).href);
  await page.waitForFunction(()=>window.SAILING_GAME);
  await page.evaluate(()=>{
    const fleet=FriVindLobby.fleet;
    fleet.session='test';
    fleet.id='host';
    fleet.roster([{id:'host',boat:'laser',host:true},{id:'guest',boat:'yacht'}],'lobby');
  });
  // Banevalg sits in the menu; before the start there is no button for it.
  await page.evaluate(()=>document.getElementById('raceSetup').click());
  const selector=page.locator('#raceBoat');
  await expect(selector).toBeDisabled();
  await expect(selector).toHaveValue('yacht');
  await expect(page.locator('#previewLeg')).toHaveText('248 m');
  for(const [boat,leg] of [['ac72','546 m'],['laser','112 m']]){
    await page.evaluate(boat=>FriVindLobby.fleet.roster([
      {id:'host',boat:'laser',host:true},{id:'guest',boat}
    ],'lobby'),boat);
    await expect(selector).toHaveValue(boat);
    await expect(page.locator('#previewLeg')).toHaveText(leg);
    expect(await page.evaluate(()=>SAILING_GAME.state.boatId)).toBe('laser');
  }
});
