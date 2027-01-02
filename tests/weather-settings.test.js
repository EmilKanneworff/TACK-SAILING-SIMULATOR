'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Settings=require('../assets/settings');

test('weather migration preserves anchor values and existing numeric selections',()=>{
 const data=new Map([['fri-vind.settings.v2',JSON.stringify({
  weather:{speed:6.2,direction:360,sea:'large',gusts:.23,clouds:.37,rain:0,fog:0,daylight:'evening'},
  personal:{windArrows:false}
 })]]);
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 const expected={speed:6.2,direction:0,waveHeight:.85,chop:.35,gusts:.23,clouds:.37,rain:0,fog:0,daylight:1,night:0};
 const saved=Settings.load(storage);
 assert.deepEqual(saved.weather,expected);
 assert.equal(saved.personal.windArrows,false);
 data.delete('fri-vind.settings.v2');
 assert.deepEqual(Settings.load(storage).weather,expected);
 assert.equal(Settings.migrate({sea:'calm'}).waveHeight,0);
 assert.equal(Settings.migrate({sea:'calm'}).chop,0);
 assert.equal(Settings.migrate({sea:'small'}).waveHeight,.35);
 assert.equal(Settings.migrate({sea:'small',waveHeight:.36}).waveHeight,.36);
 assert.equal(Settings.migrate({sea:'small',waveHeight:2.5}).waveHeight,2.5);
});

test('weather edits preserve independent values and wind takes the short path around north',()=>{
 const weather=Settings.normalize({waveHeight:.45,chop:.72,gusts:.24,clouds:.37});
 assert.deepEqual(Settings.normalize({rain:.23,daylight:.4},weather),{...weather,rain:.23,daylight:.4});
 assert.equal(Settings.normalize({waveHeight:0},weather).chop,.72);
 assert.equal(Settings.normalize({chop:1},weather).waveHeight,.45);
 const state={windClimate:{speed:5,direction:359,gusts:.23}};
 const actual=Settings.advanceWind(state,{...weather,direction:1},.5);
 assert.ok(actual.direction>359&&actual.direction<360);
 assert.ok(actual.gusts>.23&&actual.gusts<.24);
});

test('map dimensions persist and legacy map sizes migrate to new dimensions',()=>{
 const data=new Map([[Settings.key,JSON.stringify({personal:{mapSize:1}})]]);
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 const saved=Settings.load(storage);
 assert.deepEqual(saved.personal.mapDimensions,{width:470,height:330});
 saved.personal.mapDimensions={width:451,height:367};
 Settings.save(storage,saved);
 assert.deepEqual(Settings.load(storage).personal.mapDimensions,{width:451,height:367});
});

test('a saved modern height and chop replace a conflicting legacy wave value',()=>{
 const data=new Map([[Settings.key,JSON.stringify({weather:{waveHeight:0,chop:.8,waves:.85}})]]);
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 assert.equal(Settings.load(storage).weather.waveHeight,0);
 assert.equal(Settings.load(storage).weather.chop,.8);
 assert.equal(Object.hasOwn(JSON.parse(data.get(Settings.key)).weather,'waves'),false);
});

test('a boat stays in the gust she is in while the wind is changed an hour into the trip',()=>{
 const {createSimulation}=require('../assets/simulation/node');const {physics:P}=createSimulation();
 for(const [name,change] of [['speed',{speed:4}],['direction',{direction:300}],['both',{speed:15,direction:200}]]){
  const env={speed:10,direction:250,gusts:.4,waveHeight:.3,chop:.3,shelter:false,boatId:'yacht'};
  const state=P.createState({boatId:'yacht',x:2100,y:-9000,time:3600,theta:0},env),mark={x:state.x,y:state.y};
  const read=()=>P.windAt(mark.x,mark.y,state.time,Settings.live(now,state),2);
  let now=env;const quiet=[],during=[];
  const run=(steps,into)=>{for(let i=0;i<steps;i++){const was=read().gust;state.time+=1/60;Settings.advanceWind(state,now,1/60);into.push(Math.abs(read().gust-was)*60);}};
  run(300,quiet);now={...env,...change};run(600,during);
  // How fast the gust can change at one place in the steady wind: a few tenths a second.
  assert.ok(Math.max(...during)<.9,`${name}: the gust changes by ${Math.max(...during).toFixed(2)} a second, ${Math.max(...quiet).toFixed(2)} before`);
  // The mean wind has settled, and the shift stays where it was left.
  assert.ok(Math.abs(state.windClimate.speed-now.speed)<.02);
  const kept={...state.windClimate};Settings.advanceWind(state,now,1/60);
  assert.equal(state.windClimate.gustAlong,kept.gustAlong);
 }
});
