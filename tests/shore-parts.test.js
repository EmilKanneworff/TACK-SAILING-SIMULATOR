'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../assets/three-r160.min.js');
const {createSimulation}=require('../assets/simulation/node');
const sim=createSimulation(),{terrain:W,contact}=sim;
// The drawing reads the same world as the simulation.
const scope={};require('../assets/sea-chart')(scope);
globalThis.SailingWorld=W;globalThis.SailingContact=contact;
require('../assets/harbour-close');
const parts=globalThis.TackShoreParts,port=scope.SeaChart.ports.find(p=>p.id==='faaborg-havn');

test('a stone bank stops a hull at the water\'s edge',()=>{
  const list=contact.banks(port);
  assert.ok(list.length>5);
  for(const q of list){
    const x=(q.ax+q.bx)/2,y=(q.ay+q.by)/2;
    assert.ok(W.heightAt(x+q.nx*3,y+q.ny*3)<0,'the normal points to the water');
    const stones=out=>contact.shapesNear(x+q.nx*out,y+q.ny*out).filter(s=>s.what==='mole'&&s.stuff==='stone'&&
      s.px.every((_,i)=>s.nx[i]*(x+q.nx*out-s.px[i])+s.ny[i]*(y+q.ny*out-s.py[i])<=0));
    assert.ok(stones(.4).length,'solid where the stones are drawn');
    assert.equal(stones(3.5).length,0,'and free further out');
  }
});

test('a port gets its parts from its own data',()=>{
  const made=parts.layout(port);
  for(const kind of ['stone','round','tuft','gull','part','ring','boat','foam','patch'])assert.ok(made[kind].length>0,kind);
  for(const kind of ['stone','round','tuft','gull','part','ring','boat'])for(const p of made[kind])assert.ok([p.x,p.y,p.h].every(Number.isFinite),kind);
  // Boats and timber lie on land, rings hang on a face with water before them.
  for(const p of made.boat)assert.ok(W.heightAt(p.x,p.y)>.5,'boat ashore');
  // A new harbour gets mole stones and jetty fittings with no code of its own.
  const other=parts.layout({id:'new',docks:[[1,1,[[-100,-200],[-60,-200]],4],[2,0,[[0,-300],[0,-270]],2]]});
  assert.ok(other.stone.length&&other.part.length&&!other.tuft.length);
});

test('nothing is made or drawn on Low, and only a few meshes otherwise',()=>{
  const group=new T.Group(),plan=parts.plan(T,port),[b]=contact.banks(port);
  plan.show(group,b.ax,b.ay,false);
  assert.equal(group.children.length,0);
  plan.show(group,b.ax,b.ay,true);
  const [made]=group.children;
  assert.ok(made.visible&&made.children.length<=9);
  for(const mesh of made.children)if(mesh.isInstancedMesh)for(const i of [0,mesh.count-1])if(i>=0){
    const m=new T.Matrix4();mesh.getMatrixAt(i,m);assert.ok(m.elements.every(Number.isFinite));
  }
  plan.show(group,b.ax,b.ay,false);
  assert.equal(made.visible,false);
});

test('a keelboat stops before a flat boat, and neither gets through',()=>{
  const bank=contact.banks(port),nearest={};
  for(const boat of ['yacht','rib'])for(const i of [1,9])for(const speed of [3,6]){
    const q=bank[i],x=(q.ax+q.bx)/2,y=(q.ay+q.by)/2,bow=sim.profiles.CONFIGS[boat].hullSections.at(-1)[0];
    const env={speed:0,direction:0,boatId:boat,courseType:'gates',gustStrength:0,waveHeight:0,current:0},s=sim.createBoat(boat,{},env);
    Object.assign(s,{x:x+q.nx*16,y:y+q.ny*16,theta:Math.atan2(-q.ny,-q.nx),vx:-q.nx*speed,vy:-q.ny*speed});
    let min=Infinity;
    for(let step=0;step<600;step++){sim.stepBoat(s,{},env,1/60);min=Math.min(min,(s.x-x)*q.nx+(s.y-y)*q.ny+bow*(Math.cos(s.theta)*q.nx+Math.sin(s.theta)*q.ny));}
    assert.ok(min>0&&min<1.3,`${boat} at ${speed} m/s stops at the stones, ${min.toFixed(2)} m out`);
    nearest[boat]=Math.min(nearest[boat]??Infinity,min);
  }
  assert.ok(nearest.yacht>nearest.rib);
});

test('a beach and a promenade follow the water\'s edge wherever they are drawn',()=>{
  const [bank]=contact.banks(port).filter(q=>q.len>40),from=[bank.ax,bank.ay],to=[bank.bx,bank.by];
  const edge=parts.edge(from,to,5);
  assert.ok(edge.length>5);
  for(const p of edge){assert.ok(W.heightAt(p.x,p.y)>0,'dry');assert.ok(W.heightAt(p.x+p.nx*.6,p.y+p.ny*.6)<=.02,'water just outside');}
  const made=parts.layout({id:'new',docks:[],shore:{beaches:[{from,to,boats:4,huts:20,flags:[.5]}],promenades:[{from,to}]}});
  for(const kind of ['round','stone','boat','part'])assert.ok(made[kind].length,kind);
  for(const p of made.boat)assert.ok(W.heightAt(p.x,p.y)>0,'boats lie ashore');
  const [x,y]=from;
  assert.ok(parts.near({id:'new',shore:{beaches:[{from,to}]}},x,y));
  assert.ok(!parts.near({id:'new',shore:{beaches:[{from,to}]}},x+2000,y));
});
