'use strict';
const test=require('node:test'),assert=require('node:assert');
const {createSimulation}=require('../assets/simulation/node.js');
const S=createSimulation(),P=S.physics,c=S.profiles.get('longship'),D=Math.PI/180;
const env={boatId:'longship',speed:0,gusts:0,waves:0,autoRecovery:true};
const boat=()=>P.createState({boatId:'longship',x:0,y:-20000},env);
// Holds her at one heel and lets the water come and go for a while.
function lie(s,heel,seconds){
 for(let i=0;i<seconds*60;i++){s.heel=heel*D;s.heelRate=0;P.step(s,{},env,1/60);}
 return s.bilge||0;
}

test('the longship ships no water until her rail is near the sea',()=>{
 assert.equal(lie(boat(),22,4),0);
});

test('with the rail under she fills, and the crew bail her dry again',()=>{
 const s=boat(),water=lie(s,34,6);
 assert.ok(water>.5,'water '+water);
 assert.ok(s.shipping>.05);
 lie(s,0,water/c.swamp.bail+2);
 assert.equal(s.bilge,0);
});

test('full of water she is lost, and is put right again empty',()=>{
 const s=boat();s.bilge=c.swamp.capacity;
 P.step(s,{},env,1/60);
 assert.ok(s.capsized&&s.swamped);
 let now=0;
 for(let i=0;i<60*30&&(s.capsized||s.recovering);i++){P.step(s,{},env,1/60);S.recovery.update(s,env,now+=1000/60);}
 assert.ok(!s.capsized&&!s.recovering);
 assert.equal(s.bilge,0);
 assert.equal(s.swamped,false);
});
