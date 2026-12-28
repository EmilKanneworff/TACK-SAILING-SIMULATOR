'use strict';

// The host's window keeps eight seats. Seven guests in real browsers are too
// much for a test, so the same rooms are asked directly.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RoomSimulation,Sim,neutral,roomWeather } = require('../server/room');

test('a room for eight seats eight with a colour each, and turns away a ninth',()=>{
  let next=0;
  const identity={ protocol:'p',build:'test',world:'w',authority:'browser',capacity:8 };
  const live=require('../assets/live-rooms')({ Sim,RoomSimulation,neutral,roomWeather,identity,validCode:()=>true,
    newCode:()=>'123456',id:()=>String(++next),randomInt:low=>low,log:()=>{} });
  const sailor=ip=>({ ip,readyState:1,bufferedAmount:0,got:[],send(text){this.got.push(JSON.parse(text));},close(){},terminate(){} });
  const enter=(ws,type)=>live.handle(ws,{ type,protocol:'p',world:'w',name:ws.ip,boat:'laser',code:'123456' });
  const sailors=Array.from({ length:9 },(_,n)=>sailor('s'+n));
  sailors.forEach((ws,n)=>enter(ws,n?'join':'create'));
  const room=live.rooms.get('123456');
  assert.equal(room.players.size,8);
  assert.equal(new Set([...room.players.values()].map(p=>p.color)).size,8);
  assert.ok([...room.players.values()].every(p=>p.color));
  assert.equal(sailors[8].got.at(-1).code,'full');
});
