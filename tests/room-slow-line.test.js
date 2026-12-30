'use strict';

// On a slow line old pictures must not pile up ahead of the newest one.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RoomSimulation,Sim,neutral,roomWeather } = require('../server/room');

test('a full line skips pictures but still gets everything that cannot be replaced',()=>{
  let next=0;
  const identity={ protocol:'p',build:'test',world:'w',capacity:8 };
  const live=require('../assets/live-rooms')({ Sim,RoomSimulation,neutral,roomWeather,identity,validCode:()=>true,
    newCode:()=>'123456',id:()=>String(++next),randomInt:low=>low,log:()=>{} });
  const sailor=ip=>({ ip,readyState:1,bufferedAmount:0,got:[],send(text){this.got.push(JSON.parse(text).type);},close(){},terminate(){} });
  const host=sailor('host'),guest=sailor('guest');
  const say=(ws,type,more)=>live.handle(ws,{ type,protocol:'p',world:'w',name:ws.ip,boat:'laser',code:'123456',session:ws.room?.id,...more });
  say(host,'create');say(guest,'join');say(host,'start');
  const room=live.rooms.get('123456');
  const picturesWith=waiting=>{ guest.bufferedAmount=waiting;guest.got.length=0;live.snapshot(room);return guest.got.length; };
  assert.equal(picturesWith(0),1);
  assert.equal(picturesWith(30*1024),0);
  say(host,'lobby');
  assert.ok(guest.got.includes('roster'));
  guest.got.length=0;say(guest,'sync');
  assert.equal(guest.bufferedAmount,30*1024);
});
