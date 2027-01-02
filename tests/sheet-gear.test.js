'use strict';
// The sheets on the winches: one shared piece of code, told by the boat's data. The
// turns follow the phases of a tack, and what is hauled in lands in the tail.
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const THREE=require('../assets/three-r160.min.js');
const {createSimulation}=require('../assets/simulation/node');
const TackPhase=require('../assets/simulation/tack-phase.js'),{cloth:SailingCloth,profiles:SailingBoats}=createSimulation();

const picture={getContext:()=>({fillRect(){}})};
const page={SailingCloth,SailingBoats,TackPhase,
 SailingDeckLife:require('../assets/deck-life.js'),document:{createElement:()=>({...picture})}};
vm.runInNewContext(readFileSync(require.resolve('../assets/sail-view.js'),'utf8'),page);
const {SheetGear}=page.SailView;

// A boat with winches and her sheets led as the game leads them.
function rig(id){
 const B=SailingBoats,own=B.get(id),model={...own,sheetGear:own.sheetGear??B.get('yacht').sheetGear},D=model.deckY;
 const line=points=>{const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p))),l=new THREE.Line(g);return l;};
 const winches=[-1,1].map(side=>({...B.jibWinch(model,side),y:D+.345,drum:{y:D+.178,top:D+.334}}));
 const sheet=(side,clew)=>line([clew,[(clew[0]+.12)/2,D+.5,side*1.4],[.12,D+.1,side*1.5],[winches[(side+1)/2].x,D+.245,winches[(side+1)/2].z]]);
 const scene={T:THREE,model,hull:new THREE.Group(),winches,graphicsProfile:{detailRanges:[80]},V:(x,y,z)=>new THREE.Vector3(x,y,z),
  mesh:(g,m,parent)=>{const mesh=new THREE.Mesh(g,m);parent.add(mesh);return mesh;},
  mainSheet:line([[-1,2,0],[-.6,1.5,0],[-1.2,2,0],[-.6,1.5,0]]),jibSheets:[-1,1].map(side=>sheet(side,[1,2,.6]))};
 const move=(x)=>{for(const side of [-1,1]){const p=scene.jibSheets[(side+1)/2].geometry.attributes.position;p.setX(0,x);p.setX(1,(x+.12)/2);}};
 return {scene,move};
}
const boats=SailingBoats.LIST.map(c=>c.id).filter(id=>SailingBoats.get(id).winchX);
const state=time=>({time,theta:0,boom:.4,wind:{twa:1,awa:.8},rudder:0});

test('the tail grows by what is hauled in, and the drum turns with it, on every boat with winches',()=>{
 assert.ok(boats.length>1,boats.join());
 for(const id of boats){
  const {scene,move}=rig(id),gear=new SheetGear(scene);let t=1;
  const run=(x,seconds)=>{move(x);for(let i=0;i<seconds*20;i++)gear.update(state(t+=.05));return gear.jib[1];};
  const eased={...run(2.5,4)},hauled={...run(1,4)},again={...run(2.5,4)};
  // The sheet to starboard draws: the boom is out to that side.
  const taken=eased.used-hauled.used;
  assert.ok(taken>.4,id+' hauled '+taken);
  assert.ok(Math.abs(hauled.tail-eased.tail-taken)<.02,id+' tail '+(hauled.tail-eased.tail)+' of '+taken);
  assert.ok(Math.abs(again.tail-eased.tail)<.02,id+' tail back');
  assert.ok(hauled.drum>eased.drum+1,id+' drum');
  assert.ok(Math.abs(again.drum-hauled.drum)<.1,id+' the drum does not run back');
  assert.equal(hauled.turns,3.5,id);
  assert.ok([...gear.mesh.geometry.attributes.position.array].every(Number.isFinite),id);
  assert.ok(gear.mesh.geometry.index.count/3<6500,id+' triangles '+gear.mesh.geometry.index.count/3);
 }
});

test('the turns on the drums follow the tack',()=>{
 const turns=SheetGear.turnsFor;
 assert.equal(turns('saet',true),3.5);assert.equal(turns('saet',false),1);
 // Ready about: the winch that is to take the sheet gets its turns.
 assert.equal(turns('klar',false),2);
 // The old one is thrown off, the new one is filled up as the load comes on.
 assert.equal(turns('slip',false,0),.4);assert.equal(turns('slip',true,.5),2);assert.equal(turns('hal',true,3),3.5);
});

test('on Low and far off the boat keeps her plain lines',()=>{
 const {scene}=rig('yacht'),gear=new SheetGear(scene);
 gear.update(state(1));assert.equal(gear.on,true);assert.equal(scene.jibSheets[0].userData.dressed,true);
 scene.graphicsProfile={compactSails:true,detailRanges:[38]};gear.update(state(1.05));
 assert.equal(gear.mesh.visible,false);assert.equal(scene.jibSheets[0].userData.dressed,false);
 scene.graphicsProfile={detailRanges:[80]};scene.camera={position:new THREE.Vector3(200,20,0)};gear.update(state(1.1));
 assert.equal(gear.on,false);
});
