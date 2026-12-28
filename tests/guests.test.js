'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node.js');
const scope={};require('../assets/simulation/powerboat-lines')(scope);require('../assets/simulation/skiff')(scope);require('../assets/simulation/longship')(scope);require('../assets/simulation/boats')(scope);require('../assets/simulation/guests')(scope);
const B=scope.SailingBoats,G=scope.TackGuests;

test('each boat takes no more than it has room for',()=>{
  const most={laser:0,windsurfer:0,skiff:0,ac75:0,ac72:0,ferry:0,jetski:2,minijet:1,dinghy:3,gummi:3,mahogni:5,yacht:6,rib:8,longship:10};
  for(const [id,max] of Object.entries(most)){
    assert.equal(G.max(id),max,id);
    assert.equal(G.total(G.counts(id,'9,9,9,9,9')),max,id);
    const places=G.places(id,'0,0,0,0,99');
    assert.equal(places.length,max,id);
    assert.equal(new Set(places.map(p=>p.seat)).size,max,id+' two on one seat');
  }
});

test('a grown-up weighs 80 kg, a child 35 and a dog 25, where they sit',()=>{
  const base=B.get('rib'),c=G.load(base,'1,1,1,1,1');
  assert.equal(c.mass-base.mass,80+80+35+35+25);
  assert.equal(c.massPoints.length-base.massPoints.length,5);
  assert.ok(c.pitchInertia>base.pitchInertia&&c.rollInertia>base.rollInertia);
  assert.equal(B.get({boatId:'rib',guests:'1,1,1,1,1'}),c);
  assert.equal(B.get({boatId:'rib'}),base);
  assert.equal(G.load(base,''),base);
  assert.equal(G.load(B.get('laser'),'1'),B.get('laser'));
});

test('a loaded boat floats lower and stays upright',()=>{
  const sim=createSimulation(),env={speed:0,direction:0,gusts:0,waves:0,waveHeight:0,difficulty:'easy',crewPose:2};
  const settle=guests=>{
    const s=sim.createBoat('gummi',{x:0,y:0,theta:0,vx:0,vy:0,...(guests?{guests}:{})},env);
    for(let i=0;i<600;i++)sim.stepBoat(s,{motor:{},rig:{},gear:{}},env,1/60);
    return s;
  };
  const alone=settle(),full=settle('3');
  assert.ok(full.heave<alone.heave-.03,'deeper by '+(alone.heave-full.heave));
  assert.ok(!full.capsized&&Math.abs(full.heel)<.1,'heel '+full.heel);
});

test('the small inflatable still gets up and planes with guests, only later',()=>{
  const sim=createSimulation(),env={speed:0,direction:0,gusts:0,waves:0,waveHeight:0,chop:0,shelter:false,difficulty:'easy'};
  let before=0;
  for(const guests of ['','1','2']){
    const s=sim.createBoat('gummi',{x:0,y:-13000,theta:0,vx:0,vy:0,...(guests?{guests}:{})},env);
    let planed=null;
    for(let i=0;i<30*60&&planed==null;i++){sim.stepBoat(s,{motor:{throttle:1}},env,1/60);if(Math.hypot(s.vx,s.vy)>15*.514444)planed=i/60;}
    assert.ok(planed!=null&&planed<22&&planed>before,(guests||0)+' guests: 15 knots after '+planed);
    before=planed;
  }
});

test('in the water they are no weight on her, and aboard again once she is up',()=>{
  const base=B.get('rib'),loaded=G.load(base,'2');
  for(const state of [{capsized:true},{recovering:true}])assert.equal(B.get({boatId:'rib',guests:'2',...state}),base);
  assert.equal(B.get({boatId:'rib',guests:'2'}),loaded);
});
