'use strict';
// The night: lanterns by the rules of the road from each boat's data, light
// characters and sectors, and one night for everybody in a room.
const test=require('node:test'),assert=require('node:assert/strict');
const N=require('../assets/night-lights.js');
const sim=require('../assets/simulation/node').createSimulation();
const boats=sim.profiles.ALL;
const show=(boat,state)=>N.lanterns(boat,state).map(l=>l.arc+' '+l.colour).sort();

test('every boat has lanterns that can be seen from all round, and none when made fast',()=>{
  assert.ok(boats.length>=17);
  for(const boat of boats)for(const motor of [false,true])for(const anchored of [false,true]){
    const lamps=N.lanterns(boat,{motor,anchored});
    assert.ok(lamps.length,boat.id);
    for(const l of lamps)assert.ok([l.x,l.y,l.z].every(Number.isFinite),boat.id);
    for(let bearing=-180;bearing<=180;bearing+=2.5)assert.ok(lamps.some(l=>N.seen(l.arc,bearing)),boat.id+' dark from '+bearing);
    assert.deepEqual(N.lanterns(boat,{motor,anchored,madeFast:true}),[]);
  }
});

test('port is red on the left, starboard green on the right, on every boat that has them',()=>{
  for(const boat of boats){
    const lamps=N.lanterns(boat,{motor:true});
    for(const l of lamps){
      if(l.arc==='port'){assert.equal(l.colour,'red');assert.ok(l.z<0,boat.id);}
      if(l.arc==='starboard'){assert.equal(l.colour,'green');assert.ok(l.z>0,boat.id);}
    }
  }
  assert.ok(N.seen('starboard',45)&&!N.seen('starboard',-45)&&!N.seen('starboard',150));
  assert.ok(N.seen('port',-45)&&!N.seen('port',45));
  assert.ok(N.seen('stern',180)&&!N.seen('stern',90)&&N.seen('masthead',90)&&!N.seen('masthead',180));
});

test('which lanterns follows length, sail or engine and anchor',()=>{
  const sail={kind:'keelboat',length:11,deckY:.8,mastTop:16},ship={kind:'motor',length:60,deckY:2},dinghy={kind:'dinghy',length:4.2};
  assert.deepEqual(show(sail),['port red','starboard green','stern white']);
  assert.deepEqual(show(sail,{motor:true}),['all white','port red','starboard green']);
  assert.deepEqual(show({...sail,length:14},{motor:true}),['masthead white','port red','starboard green','stern white']);
  assert.deepEqual(show(ship),['masthead white','masthead white','port red','starboard green','stern white']);
  assert.deepEqual(show(dinghy),['all white']);
  assert.deepEqual(show(sail,{anchored:true}),['all white']);
  assert.deepEqual(show({kind:'motor',length:9}),['all white','port red','starboard green']);
});

test('light characters flash in their own rhythm',()=>{
  const on=(character,group,period)=>{
    const out=[];let was=false;
    for(let t=0;t<period-.001;t+=.05){const now=N.lit(['w',character,group,period],t+.001);if(now&&!was)out.push(+t.toFixed(1));was=now;}
    return out;
  };
  assert.equal(on('Fl','',3).length,1);
  assert.equal(on('Fl','2',5).length,2);
  assert.equal(on('Fl','2+1',10).length,3);
  assert.equal(on('Q','9',15).length,9);
  assert.ok(N.lit(['w','F','',0],123.4));
  assert.ok(N.lit(['w','Iso','',4],1.9)&&!N.lit(['w','Iso','',4],2.1));
  assert.ok(!N.lit(['w','Oc','',6],.2)&&N.lit(['w','Oc','',6],3));
});

test('a sector shows only from its own bearings, also across north',()=>{
  assert.ok(N.inSector(40,52,45)&&!N.inSector(40,52,60));
  assert.ok(N.inSector(310,110,0)&&!N.inSector(310,110,200));
  assert.ok(N.inSector(undefined,undefined,200));
});

test('the charted lights are whole and near Faaborg',()=>{
  require('../assets/night-lights-data.js');
  const marks=globalThis.TackNightLightsData;
  assert.ok(marks.length>=15);
  for(const [,x,y,lamps] of marks){assert.ok(Number.isFinite(x)&&Number.isFinite(y));for(const l of lamps)assert.ok('wrgyb'.includes(l[0])&&l[4]>0&&l[5]>0,JSON.stringify(l));}
});

test('one night for everybody: the shared weather carries it',()=>{
  const {RoomSimulation,roomWeather}=require('../server/room');
  const env=roomWeather({night:.8},{...roomWeather({}),windSeed:7});
  assert.equal(env.night,.8);
  assert.equal(roomWeather({night:7},env).night,1);
  assert.equal(roomWeather({speed:4},env).night,.8);
});
