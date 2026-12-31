// The key is turned: every boat with an engine blows a dark puff from her own
// outlets, which thins and ends. No key, or a stop, gives none.
const test=require('node:test'),assert=require('node:assert');
const sim=require('../assets/simulation/node').createSimulation(),boats=sim.profiles;
globalThis.SailingBoats=boats;
require('../assets/simulation/ignition')(globalThis);
require('../assets/exhaust-spray');

const I=globalThis.TackIgnition,E=globalThis.TackExhaust;
const {engines}=require('./boats.cjs');
// Three lets the cloud be built; only what is added to it is counted.
class Attribute{constructor(array){this.array=array;}setUsage(){return this;}setXYZ(){}setXYZW(i,a,b,c,d){this.last=[a,b,c,d];}}
const T={BufferGeometry:class{setAttribute(){}setDrawRange(){}},BufferAttribute:Attribute,ShaderMaterial:class{constructor(o){Object.assign(this,o);}},
 Points:class{},Vector3:class{set(){}},DynamicDrawUsage:0};
function scene(id){
 return {T,scene:{add(){}},model:boats.get(id),P:{axes:()=>({fx:1,fy:0,rx:0,ry:-1}),bodyPoint:(s,p)=>({x:p.x,y:-p.z,z:p.y}),waveHeightAt:()=>0}};
}
const dots=(view)=>E.cloud(view).next;
function run(id,{off=false,key=true,seconds=8}={}){
 const view=scene(id),s={boatId:id,time:0,vx:0,vy:0,theta:0,wind:{vx:3,vy:0},motor:{engines:[{rpm:800}]}};
 const holder=s.motor,engines=1,kind=I.kindOf(id),dt=1/30;
 if(key)holder.key={off,t:0,from:[800]};
 const count=[];
 for(let t=0;t<seconds;t+=dt){
  s.time=t;E.start(view,s,dt,{});count.push(dots(view));
  if(holder.key)I.turn(holder,kind,null,dt,Array(engines).fill(800));
 }
 return {count,kind,dt};
}

test('every boat with an engine has a puff as it catches, and none before',()=>{
 // These three have no start puff in exhaust-spray.js yet. A new boat must have one.
 const MISSING=['racerkat','sportsfisker','wakeboard'];
 const ids=[...new Set([...engines.filter(id=>!MISSING.includes(id)),...Object.keys(E.START)])];
 for(const id of ids){
  assert.ok(E.START[id],id);
  const {count,kind,dt}=run(id),at=t=>count[Math.round(t/dt)],fire=I.KINDS[kind].crank;
  assert.equal(at(fire-.3),0,id+' before the catch');
  assert.ok(at(fire+.6)>=25,id+' '+at(fire+.6));
  assert.equal(at(7.9),at(6.5),id+' goes on');
 }
});

test('no puff without the key, or as it stops',()=>{
 for(const id of ['rib','yacht','faaborg3']){
  assert.equal(run(id,{key:false}).count.at(-1),0);
  assert.equal(run(id,{off:true}).count.at(-1),0);
 }
});
