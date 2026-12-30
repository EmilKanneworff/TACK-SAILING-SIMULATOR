const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const load=()=>{const frames=[],world={TackSimulation:{physics:{},cloth:{}},performance,requestAnimationFrame:f=>frames.push(f),clearTimeout};
 vm.createContext(world);vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/fleet.js'),'utf8'),world);
 const fleet=new world.FriVindFleet({},()=>{}),taken=[];fleet.session=1;fleet.receive=state=>taken.push(state.time);
 const send=n=>fleet.onMessage({session:1,type:'snapshot',seq:n,state:{time:n,boats:{}}});
 return {fleet,taken,frames,send};};

test('a fast machine takes every picture at once and replays every step',()=>{
 const {fleet,taken,frames,send}=load();fleet.replayMs=3;fleet.stepCost=.5;fleet.pending=Array.from({length:18},(_,i)=>i);
 send(1);send(2);
 assert.deepStrictEqual(taken,[1,2]);assert.strictEqual(frames.length,0);assert.strictEqual(fleet.replayable().length,18);
});

test('a slow machine takes the newest picture once a frame and replays the newest steps',()=>{
 const {fleet,taken,frames,send}=load();fleet.replayMs=80;fleet.stepCost=8;fleet.pending=Array.from({length:18},(_,i)=>i);
 send(1);send(2);send(3);
 assert.deepStrictEqual(taken,[]);assert.strictEqual(frames.length,1);
 frames.shift()();
 assert.deepStrictEqual(taken,[3]);
 assert.deepStrictEqual([...fleet.replayable()],[14,15,16,17]);
});
