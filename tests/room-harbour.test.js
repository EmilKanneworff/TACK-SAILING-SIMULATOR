'use strict';

// Ashore in multiplayer one may step into a boat asleep in a harbour (walk.js).
// The room decides: the first to ask has her, and the boat he came in lies
// asleep in her place. Two can never take the same boat.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RoomSimulation,Sim,neutral,roomWeather } = require('../server/room');

test('two ask for one sleeping boat: the first has her, the second is told she is taken',()=>{
  let next=0;
  const identity={ protocol:'p',build:'test',world:'w',authority:'server',capacity:8 };
  const live=require('../assets/live-rooms')({ Sim,RoomSimulation,neutral,roomWeather,identity,validCode:()=>true,
    newCode:()=>'123456',id:()=>String(++next),randomInt:low=>low,log:()=>{} });
  const sailor=ip=>({ ip,readyState:1,bufferedAmount:0,got:[],send(text){this.got.push(JSON.parse(text));},close(){},terminate(){} });
  const [a,b]=[sailor('a'),sailor('b')];
  live.handle(a,{ type:'create',protocol:'p',world:'w',name:'a',boat:'laser',code:'123456' });
  live.handle(b,{ type:'join',protocol:'p',world:'w',name:'b',boat:'laser',code:'123456' });
  const room=live.rooms.get('123456'),session=room.id,[pa,pb]=[...room.players.values()];
  live.handle(a,{ type:'start',session });
  assert.equal(room.sim.phase,'free');
  const ask=(ws,boat,n,spot={ x:-40,y:120,theta:1 })=>live.handle(ws,{ type:'boat',session,boat,at:{ port:'faaborg-havn',i:3,n,...spot } });
  // Both have walked ashore: each stands by the boat he wants (walk.js tells where).
  const ashore=(p,x,y)=>Object.assign(room.sim.boats.get(p.id),{ ashore:true,foot:[x,y,1,0,0,0] });
  const laserA={ ...room.sim.boats.get(pa.id) };
  ask(a,'rib',0);
  assert.equal(a.got.at(-1).type,'error','not from the helm far out');
  assert.equal(pa.boat,'laser');
  ashore(pa,-38,118);
  ashore(pb,-42,121);

  ask(a,'rib',0);
  assert.equal(pa.boat,'rib');
  const rib=room.sim.boats.get(pa.id);
  assert.equal(rib.boatId,'rib');
  assert.ok(Math.hypot(rib.x+40,rib.y-120)<.01,'she is his where she lay');
  assert.deepEqual(room.harbour[0].left,{ id:'laser',x:laserA.x,y:laserA.y,theta:laserA.theta });
  const roster=b.got.filter(m=>m.type==='roster').at(-1);
  assert.equal(roster.harbour.length,1,'every window hears of it');

  // The same boat again, as b saw her before: too late.
  ask(b,'rib',0);
  assert.equal(b.got.at(-1).code,'taken');
  assert.equal(pb.boat,'laser');
  assert.equal(room.harbour.length,1);

  // In her place lies a's Laser now, where a left her. b may take that one, once by her.
  ask(b,'laser',1,{ x:0,y:0,theta:0 });
  assert.equal(room.harbour.length,1);
  ashore(pb,laserA.x+3,laserA.y);
  ask(b,'laser',1,{ x:0,y:0,theta:0 });
  assert.equal(room.harbour.length,2);
  const taken=room.sim.boats.get(pb.id);
  assert.ok(Math.hypot(taken.x-laserA.x,taken.y-laserA.y)<.01,'the boat left there, where she was left');

  // A wrong count, or a wrong kind, is turned away.
  ashore(pa,laserA.x,laserA.y);
  ask(a,'rib',1);
  assert.equal(a.got.at(-1).code,'taken');
  ask(a,'laser',9);
  assert.equal(a.got.at(-1).code,'taken');
});

test('a boat can only be taken in free sailing, and a bad request is refused',()=>{
  let next=0;
  const identity={ protocol:'p',build:'test',world:'w',authority:'server',capacity:8 };
  const live=require('../assets/live-rooms')({ Sim,RoomSimulation,neutral,roomWeather,identity,validCode:()=>true,
    newCode:()=>'123456',id:()=>String(++next),randomInt:low=>low,log:()=>{} });
  const a={ readyState:1,bufferedAmount:0,got:[],send(text){this.got.push(JSON.parse(text));},close(){},terminate(){} };
  live.handle(a,{ type:'create',protocol:'p',world:'w',name:'a',boat:'laser',code:'123456' });
  const room=live.rooms.get('123456'),session=room.id;
  live.handle(a,{ type:'boat',session,boat:'rib',at:{ port:'faaborg-havn',i:3,n:0,x:0,y:0,theta:0 } });
  assert.equal(a.got.at(-1).type,'error');
  assert.equal([...room.players.values()][0].boat,'laser');
  live.handle(a,{ type:'start',session });
  live.handle(a,{ type:'boat',session,boat:'rib',at:{ port:'faaborg-havn',i:-1,n:0,x:0,y:0,theta:0 } });
  assert.equal(a.got.at(-1).type,'error');
  live.handle(a,{ type:'boat',session,boat:'rib',at:{ port:'faaborg-havn',i:1,n:0,x:NaN,y:0,theta:0 } });
  assert.equal(a.got.at(-1).type,'error');
  assert.equal(room.harbour,undefined);
});
