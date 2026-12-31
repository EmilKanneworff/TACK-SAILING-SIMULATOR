'use strict';

// One who flies in a shared game tells the host where the craft is. A bad word
// is left out and the host sails on; a good one keeps the boat where she was.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RoomSimulation,Sim,neutral,roomWeather } = require('../server/room');

const live = require('../assets/live-rooms')({ Sim,RoomSimulation,neutral,roomWeather,
  identity:{ protocol:'p',build:'test',world:'w',authority:'browser',capacity:8 },validCode:()=>true,newCode:()=>'123456',id:()=>'1',randomInt:low=>low,log:()=>{} });
const base = { seq:1,steer:0,trim:0,crewPose:2 };
const good = { id:'terne',p:[120.5,-300.25,42,1,0,0,0,2480] };

test('a word on the craft is taken only whole and in reason; anything else is left out', () => {
  assert.deepEqual(live.readControl({ ...base,air:good },'rib').air, good);
  const bad = [
    null, 'terne', [1,2,3], {}, { id:'terne' }, { p:good.p }, { id:'terne',p:good.p.slice(0,7) },
    { id:'terne',p:[NaN,...good.p.slice(1)] }, { id:'terne',p:[...good.p.slice(0,7),Infinity] }, { id:'terne',p:[1e9,...good.p.slice(1)] },
    { id:'terne',p:[0,0,0,0,0,0,0,100] }, { id:'terne',p:[...good.p.slice(0,7),-5] }, { id:'Terne!',p:good.p }, { id:7,p:good.p },
    { id:'terne',p:good.p.map(String) }, { id:'terne',p:{ length:8 } }
  ];
  for (const air of bad) {
    const control = live.readControl({ ...base,air },'rib');
    assert.ok(control, 'the input still stands: ' + JSON.stringify(air));
    assert.equal(control.air, undefined, JSON.stringify(air));
  }
});

test('while one flies her boat waits where she was, out of the way of the others, and sails again after', () => {
  const room = new RoomSimulation(roomWeather({ speed:5 }));
  assert.ok(room.configure({ mode:'free',courseType:'gates',courseVariant:'short' }));
  const players = new Map(['p0','p1'].map((id,slot) => [id,{ id,name:id,boat:slot?'rib':'laser',slot,ws:{},inputAt:0,lastSeq:0,control:{ steer:0,trim:0,crewPose:2 } }]));
  room.start(players);
  const p1 = players.get('p1'), boat = room.boats.get('p1');
  p1.control = { ...live.readControl({ ...base,air:good,motor:{ throttle:1 } },'rib') };
  const at = { x:boat.x,y:boat.y,theta:boat.theta }, time = boat.time;
  for (let i = 0; i < 120; i++) { for (const p of players.values()) p.inputAt = i * 1000 / 60; room.step(players,i * 1000 / 60); }
  assert.deepEqual({ x:boat.x,y:boat.y,theta:boat.theta }, at, 'she waits');
  assert.ok(boat.time > time + 1.9, 'her clock runs on');
  assert.deepEqual(room.packet().boats.p1.air, good, 'the others are told where the craft is');
  for (const s of room.boats.values()) for (const k of ['x','y','theta','vx','vy','heave','heel']) assert.ok(Number.isFinite(s[k]), k);
  // Back aboard: nothing more is said of the craft, and she answers her helm.
  p1.control = { ...live.readControl({ ...base,motor:{ throttle:1 } },'rib') };
  for (let i = 120; i < 600; i++) { for (const p of players.values()) p.inputAt = i * 1000 / 60; room.step(players,i * 1000 / 60); }
  assert.equal(room.packet().boats.p1.air, undefined);
  assert.ok(Math.hypot(boat.x - at.x,boat.y - at.y) > 3, 'she sails again');
});
