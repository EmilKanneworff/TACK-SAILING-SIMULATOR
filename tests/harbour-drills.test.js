'use strict';
// The point rules of the harbour drills, and that their places lie in open water
// by a quay of Faaborg harbour.
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../assets/harbour-drills'),{createSimulation}=require('../assets/simulation/node');
const drill=id=>H.DRILLS.find(d=>d.id===id);
const facts=(more={})=>({time:0,speed:0,hands:true,moored:false,lines:0,x:0,y:0,bowAway:Infinity,hooked:false,take:false,touch:undefined,aground:false,...more});
const blow=(n,more)=>({n,last:{speed:.3,soft:false,against:'quay',...more}});
const KN=.514444;

test('the clock starts when she is touched, and a berth ends with her lines ashore in the field',()=>{
  const d=drill('berth'),run=H.fresh(),there={x:d.spot.x,y:d.spot.y};
  assert.equal(H.step(d,run,facts({time:5,hands:false,...there})),false);
  assert.equal(run.began,null);
  H.step(d,run,facts({time:10,...there}));
  assert.equal(H.step(d,run,facts({time:30,moored:true,lines:4,x:d.spot.x+40,y:d.spot.y})),false,'moored elsewhere');
  assert.equal(run.elsewhere,true);
  assert.equal(H.step(d,run,facts({time:82,moored:true,lines:4,...there})),true);
  assert.equal(run.time,72);assert.equal(run.lines,2);assert.equal(H.stars(d,run),3);
});

test('a scratch costs the third star, a hard touch the second; a fender is no scratch',()=>{
  const d=drill('berth'),go=(touch)=>{
    const run=H.fresh(),there={x:d.spot.x,y:d.spot.y};H.step(d,run,facts(there));
    touch.forEach((t,i)=>H.step(d,run,facts({time:i+1,touch:t,...there})));
    H.step(d,run,facts({time:9,moored:true,lines:4,touch:touch.at(-1),...there}));return run;
  };
  let run=go([blow(1,{soft:true,speed:.4})]);
  assert.equal(run.bumps,0);assert.equal(H.stars(d,run),3);
  run=go([blow(1,{speed:.4})]);
  assert.equal(run.bumps,1);assert.equal(H.stars(d,run),2);
  run=go([blow(1,{speed:1.4*KN})]);
  assert.equal(H.stars(d,run),1,'hard and scratched');
  run=go([blow(1,{speed:.05})]);
  assert.equal(run.bumps,0,'leaning on the quay is no blow');
  run=go([blow(1,{part:'boom',speed:1})]);
  assert.equal(run.bumps,0,'nor is a spar');
});

test('casting off tells whether another boat was touched, fender or not',()=>{
  const d=drill('castoff'),away={x:d.spot.x,y:d.spot.y};
  const go=(last)=>{
    const run=H.fresh();H.step(d,run,facts({moored:true}));
    if(last)H.step(d,run,facts({time:2,moored:false,touch:blow(1,last)}));
    assert.equal(H.step(d,run,facts({time:3,moored:true,...away,touch:last&&blow(1,last)})),false,'still made fast');
    assert.equal(H.step(d,run,facts({time:40,...away,touch:last&&blow(1,last)})),true);return run;
  };
  assert.equal(H.stars(d,go()),3);
  const soft=go({against:'moored',soft:true});
  assert.equal(soft.others,true);assert.equal(H.stars(d,soft),2);
  assert.equal(H.stars(d,go({against:'moored'})),1);
});

test('the buoy is taken near and slow, and each approach counts',()=>{
  const d=drill('buoy'),run=H.fresh(),at=(time,bowAway,speed,more={})=>H.step(d,run,facts({time,bowAway,speed,x:0,y:0,...more}));
  at(0,40,1);at(5,8,1.5);assert.equal(run.tries,1);
  assert.equal(at(6,3,2,{take:true}),false,'too fast');
  at(7,12,1);at(8,9,1);assert.equal(run.tries,1,'not yet well off again');
  at(9,20,1);at(12,9,1);assert.equal(run.tries,2);
  assert.equal(at(13,5,.4,{take:true}),false,'too far');
  assert.equal(at(14,3.5,.4,{take:true}),true);
  assert.equal(run.bowSpeed,.4);assert.equal(H.stars(d,run),2,'second try');
  const first=H.fresh();H.step(d,first,facts({bowAway:30}));
  assert.equal(H.step(d,first,facts({time:20,bowAway:3,speed:.3,hooked:true})),true,'the Bøje tool takes it too');
  assert.equal(H.stars(d,first),3);
});

test('the fastest time is kept, with whether it was clean',()=>{
  const kept={};
  H.best(kept,'a',{time:72,bumps:0});
  assert.deepEqual(H.best(kept,'a',{time:80,bumps:0}),{time:72,clean:true});
  assert.deepEqual(H.best(kept,'a',{time:64,bumps:2}),{time:64,clean:false});
  assert.equal(H.clock(64.9),'1:04');
});

test('the drills are for every boat that carries lines and moves under power',()=>{
  const S=createSimulation();
  const can=id=>H.eligible(S.profiles.get(id),S.gear.list(id));
  for(const id of ['yacht','dinghy','12metre','longship','ferry','rib','gummi','faaborg3','racerkat'])assert.equal(can(id),true,id);
  for(const id of ['laser','folkboat','skiff','windsurfer','ac75'])assert.equal(can(id),false,id);
});

test('the places lie in open water off a quay',()=>{
  const S=createSimulation(),W=S.terrain,Q=H.QUAY;
  const wet=(p,r)=>W.dockClear(p.x,p.y,r)&&W.heightAt(p.x,p.y)<-1.5;
  const off=(along,out)=>({x:Q.x+Q.along[0]*along+Q.out[0]*out,y:Q.y+Q.along[1]*along+Q.out[1]*out});
  for(let along=-20;along<=20;along+=5){
    assert.ok(wet(off(along,3),1.5),'water along the field at '+along);
    assert.ok(!W.dockClear(off(along,0).x,off(along,0).y,1),'quay behind it at '+along);
  }
  for(const d of H.DRILLS){
    assert.ok(wet(d.spot,3)||d.id==='berth',d.id+' goal');
    if(!d.start.alongside)assert.ok(wet(d.start,3),d.id+' start');
  }
  const buoy=S.gear.buoys.find(b=>b.id===drill('buoy').buoy);
  assert.deepEqual({x:buoy.x,y:buoy.y},drill('buoy').spot);
});
