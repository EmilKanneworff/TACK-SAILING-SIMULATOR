'use strict';
// The Folkboat's planks are laid from the shape of her hull, asked for in many
// places. Asking for the same place again and again stood the picture still
// for most of a second at the first switch to her, on a slow computer.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {createSimulation}=require('../assets/simulation/node');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('each section of the Folkboat is worked out once',()=>{
  const THREE=require('../assets/three-r160.min.js'),sim=createSimulation(),B={...sim.profiles};
  let asked=0,sections=0;const bottom=B.hullBottom,section=B.hullSection;B.hullBottom=(...a)=>{asked++;return bottom(...a);};
  B.hullSection=(...a)=>{sections++;return section(...a);};
  const ink={fillRect(){}},context={SailingBoats:B,document:{createElement:()=>({getContext:()=>ink})},console};
  context.globalThis=context;vm.createContext(context);vm.runInContext(read('assets/folkboat-model.js'),context);
  const meshes=[],scene={T:THREE,model:{...B.get('folkboat')},hull:{},mat:()=>({}),
    mesh:(geometry,material)=>{const mesh={geometry,material,userData:{}};meshes.push(mesh);return mesh;}};
  context.TackFolkboat.hull(scene);
  assert.ok(sections<6000,sections+' sections were worked out');
  assert.ok(asked<20000,'the hull was asked for single points '+asked+' times');
  const planks=meshes[0].geometry,hash=crypto.createHash('sha1');
  for(const value of planks.getAttribute('position').array)hash.update(value.toFixed(5)+',');
  assert.equal(planks.getAttribute('position').count+' '+hash.digest('hex'),'7705 71c10a2f7a4b6a824a1fdac561df2e62c9393358');
});

test('a section of a hull says what the hull itself says, on every boat',()=>{
  const B=createSimulation().profiles;
  for(const boat of B.ALL){
    const p=B.get(boat.id),from=p.hullSections[0][0],to=p.hullSections.at(-1)[0];
    for(let i=0;i<=20;i++){
      const x=from+(to-from)*i/20,half=B.halfBeamAt(p,x),section=B.hullSection(p,x);
      for(let k=-10;k<=12;k++){const z=half*k/10;assert.equal(section(z),B.hullBottom(p,x,z),boat.id+' at '+x+', '+z);}
    }
  }
});
