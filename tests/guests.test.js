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

// Full throttle from rest; seconds to each speed, and the bow while she climbs.
function launch(guests,{lean=false,seats,seconds=45}={}){
  const sim=createSimulation(),env={speed:0,direction:0,gusts:0,waves:0,waveHeight:0,chop:0,shelter:false,difficulty:'easy'};
  const s=sim.createBoat('gummi',{x:0,y:-13000,theta:0,vx:0,vy:0,...(guests?{guests}:{}),...(seats?{seats}:{})},env);
  for(let i=0;i<180;i++)sim.stepBoat(s,{motor:{throttle:0}},env,1/60);
  const heading=s.theta;let t12=null,t15=null;
  for(let i=1;i<=seconds*60&&t15==null;i++){sim.stepBoat(s,{motor:{throttle:1,lean}},env,1/60);const v=Math.hypot(s.vx,s.vy)/.514444;if(t12==null&&v>=12)t12=i/60;if(v>=15)t15=i/60;}
  return {t12,t15,turned:Math.abs(s.theta-heading),heel:s.heel};
}

test('with three and four grown-ups she comes free of the water and planes, only slower',()=>{
  const two=launch('1'),three=launch('2'),four=launch('3');
  for(const [who,r] of [['two',two],['three',three],['four',four]])assert.ok(r.t15!=null&&r.t15<35,who+': 15 knots after '+r.t15);
  assert.ok(two.t15<three.t15&&three.t15<four.t15,[two.t15,three.t15,four.t15].join(' '));
});

test('left to themselves the guests hold her level, so she runs straight',()=>{
  for(const guests of ['1','2','3']){
    const r=launch(guests,{seconds:20});
    assert.ok(Math.abs(r.heel)<.02&&r.turned<.2,guests+': heel '+r.heel+', turned '+r.turned);
  }
});

test('leaning forward gets four persons up onto the plane sooner',()=>{
  const back=launch('3'),forward=launch('3',{lean:true});
  // With the pull her propeller now has at low speed the four are up in eight
  // seconds sitting back, so leaning forward saves less than it did.
  assert.ok(forward.t12<back.t12-.5&&forward.t15<back.t15-.4,'back '+back.t12+'/'+back.t15+', forward '+forward.t12+'/'+forward.t15);
});

test('a guest moved by hand weighs where he now sits, and nobody shares a place',()=>{
  const base=B.get('gummi'),spots=G.spots('gummi');
  const start=G.places('gummi','2'),bow=spots.indexOf(G.BOATS.gummi.dog);
  const key=G.move('gummi','2',1,bow);
  assert.notEqual(key,'2');
  const after=G.places('gummi',key);
  assert.equal(after[1].spot,bow);assert.equal(after[0].spot,start[0].spot);
  // A taken place is refused.
  assert.equal(G.move('gummi',key,0,bow),key);
  const cg=c=>c.massPoints.slice(base.massPoints.length).reduce((a,m)=>a+m.mass*m.x,0);
  assert.ok(cg(B.get({boatId:'gummi',guests:'2',seats:key.split('@')[1]}))>cg(B.get({boatId:'gummi',guests:'2'})));
  // Two on one tube make her heel.
  const side=spots.findIndex(q=>q.z>.5),aft=spots.findIndex(q=>q.z<-.5&&q.x<-.5),other=spots.findIndex(q=>q.z<-.5&&q.x>-.5);
  const lopsided=G.move('gummi',G.move('gummi','2',0,aft),1,other);
  assert.ok(side>=0&&lopsided!=='2');
  assert.ok(Math.abs(launch('2',{seats:lopsided.split('@')[1],seconds:10}).heel)>.03);
});
