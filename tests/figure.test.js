'use strict';

// The figure and colour a sailor chooses before the shared game.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RoomSimulation,Sim,neutral,roomWeather } = require('../server/room');
require('../assets/character-view');
const View = globalThis.TackCharacterView;

test('the room passes on a known figure, and seats a sailor without one as before',()=>{
  let next=0;
  const identity={ protocol:'p',build:'test',world:'w',authority:'browser',capacity:8 };
  const live=require('../assets/live-rooms')({ Sim,RoomSimulation,neutral,roomWeather,identity,validCode:()=>true,
    newCode:()=>'123456',id:()=>String(++next),randomInt:low=>low,log:()=>{} });
  const got=[];
  const enter=(type,name,more)=>live.handle({ ip:name,readyState:1,bufferedAmount:0,send:text=>got.push(JSON.parse(text)),close(){},terminate(){} },
    { type,protocol:'p',world:'w',name,boat:'laser',code:'123456',...more });
  enter('create','new',{ who:'pige',tint:3 });
  enter('join','old',{});
  enter('join','odd',{ who:'hund',tint:1 });
  const players=got.filter(m=>m.type==='roster').at(-1).players;
  assert.deepEqual(players.map(p=>[p.name,View.look(p)]),[['new','pige:3'],['old',null],['odd',null]]);
});

test('a smaller figure keeps hands, feet and seat where the boat put them',()=>{
  const at=(x,y,z)=>({x,y,z}),pair=(y,z)=>[at(0,y,-z),at(0,y,z)];
  const body={pelvis:at(0,.5,0),chest:at(0,1,0),head:at(0,1.3,0),shoulders:pair(1,.2),hips:pair(.5,.15),elbows:pair(.8,.25),knees:pair(.5,.15),hands:pair(.7,.1),feet:pair(0,.1),side:1};
  const small=View.fit({build:{size:.66,head:.84,wide:.82,hips:1}},body);
  assert.equal(small.hands,body.hands);
  assert.equal(small.feet,body.feet);
  assert.equal(small.pelvis,body.pelvis);
  assert.ok(Math.abs(small.chest.y-.83)<1e-9);
  assert.ok(small.head.y<body.head.y&&small.shoulders[1].z<body.shoulders[1].z);
});
