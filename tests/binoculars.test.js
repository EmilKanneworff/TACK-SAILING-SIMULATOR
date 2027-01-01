'use strict';
// The binoculars' bearing, and that their key is nobody else's.
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const glasses=require('../assets/binoculars.js'),assets=path.join(__dirname,'..','assets');

test('bearings are counted from north with the clock, 0 to 359',()=>{
  // three.js: x east, -z north.
  for(const [x,z,want] of [[0,-1,0],[1,0,90],[0,1,180],[-1,0,270]])assert.strictEqual(Math.round(glasses.compass(x,z)),want);
  // A heading is counted from east against the clock.
  assert.strictEqual(Math.round(glasses.ofHeading(0)),90);
  assert.strictEqual(Math.round(glasses.ofHeading(Math.PI/2))%360,0);
});

test('what lies off the bow is said to the right side',()=>{
  assert.strictEqual(glasses.offBow(100,90),'10° til styrbord');
  assert.strictEqual(glasses.offBow(80,90),'10° til bagbord');
  assert.strictEqual(glasses.offBow(5,355),'10° til styrbord');
  assert.strictEqual(glasses.offBow(359.7,0.2),'Lige forude');
  assert.strictEqual(glasses.offBow(270,90),'Lige agterude');
});

test('a drag turns them a seventh as fast and leaves the camera alone',()=>{
  glasses.ready=()=>true;glasses.open(358);
  const look={yaw:70*Math.PI/180,pitch:.07};glasses.steer(look);
  assert.strictEqual(glasses.bearing,8);assert.deepStrictEqual(look,{yaw:0,pitch:0});
  // Nothing held: the number stands.
  glasses.steer(look);assert.strictEqual(glasses.bearing,8);
  glasses.close();const other={yaw:1,pitch:1};glasses.steer(other);assert.strictEqual(other.yaw,1);
});

test('the eye clears every boat, from her length and deck alone',()=>{
  const boats=require('../assets/simulation/node').createSimulation().profiles.ALL;
  assert.ok(boats.length>=17);
  for(const {length} of boats){
    const eye=glasses.eyeOf(length,.6);
    assert.ok(eye.height>=2.4&&eye.near>=3&&eye.near<=30&&(eye.near>=length/2||eye.near===30),length+' m');
  }
});

test('Ø is used for the binoculars and nothing else',()=>{
  const files=[path.join(__dirname,'..','index.html'),...fs.readdirSync(assets,{recursive:true}).filter(f=>f.endsWith('.js')&&!f.includes('.min.')&&!f.includes('.glb.')).map(f=>path.join(assets,f))];
  const users=files.filter(f=>/['"]Quote['"]/.test(fs.readFileSync(f,'utf8'))).map(f=>path.basename(f)).sort();
  assert.deepStrictEqual(users,['air-dock.js','binoculars.js']);
});
