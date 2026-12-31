'use strict';
// A propeller's stream does not run through land or a quay wall: a boat on the
// far side feels nothing of it, while the same boat in open water is pushed.
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node');
const Sim=createSimulation(),W=Sim.propWash,T=Sim.terrain;
const env={speed:2,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false};
const make=(id,x,y,theta)=>{const field={...env,boatId:id},s=Sim.createBoat(id,{x,y,theta},field);Sim.stepBoat(s,{steer:0,motor:{throttle:0}},field,1/60);
 return Object.assign(s,{x,y,theta,vx:0,vy:0,omega:0,heel:0,pitch:0,rudder:0});};
// A narrow strip of land with open water close on both sides of it.
function strip(){
 // By Dyreborg, where the land is 1:1 and the strip is narrower than the old step.
 for(let x=-600;x<-400;x+=2)for(let y=-900;y<-600;y+=2)
  if(T.heightAt(x,y)>1.5&&T.heightAt(x-14,y)<-1.5&&T.heightAt(x+14,y)<-1.5&&T.heightAt(x-24,y)<-1.5)return [x,y];
 return null;
}
const pushed=(x0,y0,theta)=>{const f=make('ferry',x0-14,y0,theta);Object.assign(f.motor,{shaft:1,thrust:60000,bow:0,bowForce:0});
 const b=make('gummi',x0+14,y0,0);for(let i=0;i<120;i++)W.pushOn(b,[f,b],1/60);return Math.hypot(b.waterX||0,b.waterY||0);};

test('the line from a stream to a boat is closed by land and open over water',()=>{
 const at=strip();assert.ok(at,'a strip of land between two waters');
 assert.equal(W.open(at[0]-14,at[1],at[0]+14,at[1]),false);
 assert.equal(W.open(at[0]-24,at[1],at[0]-14,at[1]),true);
});
test('a ferry\'s screw race reaches a boat over open water but not across the land',()=>{
 const at=strip();
 // Find the heading that sends her race at the boat in open water.
 let best=0,theta=0;for(const t of [0,Math.PI/2,Math.PI,-Math.PI/2]){const v=pushed(0,-9000,t);if(v>best){best=v;theta=t;}}
 assert.ok(best>.05,'in open water the race moves the boat: '+best);
 assert.equal(pushed(at[0],at[1],theta),0);
});
