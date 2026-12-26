'use strict';
// How the hulls move in waves, towed at steady speed through regular head seas
// as in a towing tank, and held against figures from real tanks:
//  - Bordogna, TU Delft 2013, figures D.25-27 and D.37-39: heave and pitch of
//    two yacht models, a wide shallow one (43) and a narrow deep one (45).
//    https://repository.tudelft.nl/file/File_43455de2-88b5-4246-934d-21210b33f5e0
//  - Fridsma, Davidson Laboratory report 1275, 1969: a planing hull with 20
//    degrees of deadrise, his tables as given in tables 5 to 8 of
//    https://pantheon.ufrj.br/bitstream/11422/23174/1/943250.pdf
//  - Combourieu, University of Liege 2013: the wave that pitches a yacht lying
//    still the most is 1.2485 waterlines + 0.03 m long.
//    https://matheo.uliege.be/bitstream/2268.2/6115/1/Combourieu%20Adrien%20%28EMSHIP%20Thesis%20Feb%202013%29%20UNIGE.pdf
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node.js');
const G=9.81,DEG=Math.PI/180;
const wave={a:0,k:1,way:-1};
// Head seas on a boat that points along +x, or following seas with way 1.
const sea=(x,y,t,env,depth=0)=>{
  const {k,way}=wave,a=wave.a*Math.min(1,t/6),w=Math.sqrt(G*k),q=way*k*x-w*t,sin=Math.sin(q),cos=Math.cos(q),down=Math.exp(-k*Math.max(0,depth||0));
  return {height:a*sin,dx:way*a*k*cos,dy:0,velocity:-a*w*cos,waterVx:way*a*w*sin*down,waterVy:0,waterVz:-a*w*cos*down,
    waterAx:-way*a*w*w*cos*down,waterAy:0,waterAz:-a*w*w*sin*down,curvature:a*k*k*sin};
};
const sim=createSimulation({water:sea}),P=sim.physics;
const calmEnv=id=>({...P.DEFAULT_ENV,boatId:id,speed:0,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false,difficulty:'hard',autoBalance:false,ironsHelp:false});
const waterline=id=>P.configFor(id).referenceWaterline;
const drive=(s,env)=>P.step(s,{steer:0,trim:0,crewPose:1,crewInput:0,crew:0},env,1/60);

// Free to heave and pitch, everything else held. Heave per wave amplitude,
// pitch per wave slope, the bow's acceleration in g and the mean force ahead.
function tow(id,froude,ratio,steepness=.03,way=-1){
  const L=waterline(id),U=froude*Math.sqrt(G*L),env=calmEnv(id);
  let T=4;wave.way=way;
  if(ratio){wave.k=2*Math.PI/(ratio*L);wave.a=steepness*ratio*L/2;T=2*Math.PI/Math.abs(Math.sqrt(G*wave.k)-way*wave.k*U);}else wave.a=0;
  const s=sim.createBoat(id,{x:0,y:-9000,theta:0,sheet:0,crewPose:1,vx:U},env),bow=P.configFor(id).hullSections.at(-1)[0];
  const settle=Math.round(Math.max(14,7*T)*60),count=Math.round(6*T*60),turn=2*Math.PI/T/60;
  const heave=[0,0],pitch=[0,0];let square=0,ahead=0,before=0;
  for(let i=0;i<settle+count;i++){
    drive(s,env);
    Object.assign(s,{vx:U,vy:0,theta:0,omega:0,heel:0,heelRate:0,y:-9000,rudder:0});
    const speed=s.heaveVelocity+s.pitchRate*bow,acceleration=(speed-before)*60;before=speed;
    if(i<settle)continue;
    const c=Math.cos(i*turn),q=Math.sin(i*turn);
    heave[0]+=s.heave*c;heave[1]+=s.heave*q;pitch[0]+=s.pitch*c;pitch[1]+=s.pitch*q;
    square+=acceleration**2;ahead+=s.forces.world.x;
  }
  const size=v=>2*Math.hypot(...v)/count;
  return {heave:size(heave)/wave.a,pitch:size(pitch)/(wave.a*wave.k),pitchPerMetre:size(pitch)/wave.a/DEG,bow:Math.sqrt(2*square/count)/G,ahead:ahead/count,wave:ratio*L};
}
// Let go from a lifted bow in flat water: the time of one whole swing.
function pitchPeriod(id){
  wave.a=0;
  const env=calmEnv(id),s=sim.createBoat(id,{x:0,y:-9000,theta:0,sheet:0,crewPose:1},env);
  for(let i=0;i<15*60;i++)drive(s,env);
  const rest=s.pitch;s.pitch+=2*DEG;s.pitchRate=0;s.massMotion=null;
  const turns=[];let last=s.pitch,way=-1;
  for(let i=1;i<8*60&&turns.length<3;i++){drive(s,env);const now=Math.sign(s.pitch-last);if(now&&now!==way){turns.push([i/60,s.pitch-rest]);way=now;}last=s.pitch;}
  return 2*(turns[1][0]-turns[0][0]);
}

test('a hull swings slowly because it carries water with it',()=>{
  // The water a hull sets in motion weighs more than the hull. Without it the
  // yacht nodded in 1.4 s, the Racer in 1.2 s and the Laser in .7 s.
  for(const [id,low,high] of [['yacht',1.8,2.4],['dinghy',1.45,1.95],['laser',.9,1.3]]){
    const period=pitchPeriod(id),{water}=P.hullStrips(id);
    assert.ok(period>low&&period<high,`${id}: ${period.toFixed(2)} s`);
    assert.ok(water>P.configFor(id).mass,`${id} carries ${water.toFixed(0)} kg`);
  }
});

test('yachts heave and pitch in head waves as the models did in the Delft tank',t=>{
  // Wave length over waterline, then heave and pitch of model 43 and model 45.
  const tank=[[1.17,.61,.71,.40,.47],[1.46,1.09,1.57,.825,1.05],[2.05,1.22,1.44,1.15,1.50]];
  for(const id of ['yacht','dinghy'])for(const [ratio,h43,h45,p43,p45] of tank){
    const r=tow(id,.325,ratio);
    t.diagnostic(`${id} ${ratio}: heave ${r.heave.toFixed(2)} (${h43}-${h45}), pitch ${r.pitch.toFixed(2)} (${p43}-${p45})`);
    // Beam over draught is 3.0 and 5.3 here against 6.3 and 2.8 for the models.
    // The game takes one value of carried water and damping for all wave
    // lengths, and may lie up to a fifth outside the tank's figures for that.
    assert.ok(r.heave>.8*Math.min(h43,h45)&&r.heave<1.2*Math.max(h43,h45),`${id} at ${ratio}: heave ${r.heave.toFixed(2)}`);
    assert.ok(r.pitch>.8*Math.min(p43,p45)&&r.pitch<1.2*Math.max(p43,p45),`${id} at ${ratio}: pitch ${r.pitch.toFixed(2)}`);
  }
});

test('a hull cuts through waves shorter than itself',()=>{
  for(const id of ['yacht','dinghy','laser']){
    const r=tow(id,.325,.75);
    assert.ok(r.heave<.15&&r.pitch<.15,`${id}: heave ${r.heave.toFixed(2)}, pitch ${r.pitch.toFixed(2)}`);
    assert.ok(r.bow<.2,`${id}: the bow takes ${r.bow.toFixed(2)} g`);
  }
});

test('long waves carry the boat up and down with the surface',()=>{
  for(const id of ['yacht','laser']){
    // A light hull nods a little more than the wave slopes: Fridsma measured .99
    // in heave and 1.21 in pitch at four lengths and Froude .35.
    const r=tow(id,.325,4);
    assert.ok(Math.abs(r.heave-1)<.12&&r.pitch>.88&&r.pitch<1.25,`${id}: heave ${r.heave.toFixed(2)}, pitch ${r.pitch.toFixed(2)}`);
  }
});

test('steeper waves do not throw a light hull higher for each centimetre of wave',()=>{
  // Fridsma's light hull never rose more than 1.23 times the wave at Froude .35 and .69.
  for(const id of ['laser','dinghy']){
    const [low,usual,steep]=[.004,.03,.06].map(steepness=>tow(id,.43,1.5,steepness).heave),at=`${id}: ${[low,usual,steep].map(x=>x.toFixed(2))}`;
    assert.ok(usual<1.2*low&&steep<1.2*low&&Math.max(low,usual,steep)<1.35,at);
  }
});

test('lying still, she pitches the most in waves a quarter longer than her waterline',()=>{
  const L=waterline('yacht'),rows=[1,1.1,1.2,1.3,1.4,1.5,1.7].map(ratio=>tow('yacht',0,ratio)),top=rows.reduce((a,b)=>b.pitchPerMetre>a.pitchPerMetre?b:a);
  assert.ok(Math.abs(top.wave-(1.2485*L+.033))<.15*L,`most pitch at ${top.wave.toFixed(1)} m`);
});

test('pitching costs speed, most in waves near her own length',()=>{
  for(const id of ['yacht','dinghy','laser']){
    const calm=tow(id,.325,0).ahead,near=calm-tow(id,.325,1.32).ahead,L=waterline(id),near2=near/(1025*G*L*wave.a**2);
    const long=calm-tow(id,.325,3).ahead,long2=long/(1025*G*L*wave.a**2);
    // The models lost .16 to .34 in these units near the peak.
    assert.ok(near2>.07&&near2<.40,`${id}: ${near2.toFixed(2)}`);
    assert.ok(long2>=0&&long2<.5*near2,`${id}: ${long2.toFixed(3)} in long waves`);
  }
});

test('short waves take little of her speed, and following waves give her next to none',()=>{
  // The waves that the slices of a long hull send out cancel each other. Added
  // up along the hull (Maruo 1960) they leave .05 of these units in head seas
  // and .03 in following seas. Every slice on its own would give .16 and .29.
  for(const id of ['yacht','dinghy']){
    const L=waterline(id),unit=1025*G*L*(.03*.75*L/2)**2;
    const head=(tow(id,.325,0).ahead-tow(id,.325,.75).ahead)/unit;
    const following=(tow(id,.2,.75,.03,1).ahead-tow(id,.2,0).ahead)/unit;
    assert.ok(head>.02&&head<.11,`${id} in head seas: ${head.toFixed(3)}`);
    assert.ok(Math.abs(following)<.08,`${id} in following seas: ${following.toFixed(3)}`);
  }
});

test('a boat thrown up on her end comes down again with sound numbers',()=>{
  const open=createSimulation(),D=DEG;
  const starts=['laser','dinghy'].flatMap(id=>[-89,-80,80,87].flatMap(pitch=>[0,60,150].flatMap(heel=>[0,1.5].map(omega=>({id,pitch,heel,omega})))));
  for(const id of ['yacht','ac75','ac72'])for(const pitch of [-89,87])for(const heel of [0,60])starts.push({id,pitch,heel,omega:1.5});
  for(const {id,pitch,heel,omega} of starts){
    const env={...open.physics.DEFAULT_ENV,boatId:id,difficulty:'hard',speed:14,direction:0,shelter:false,waveHeight:1,chop:.35,gusts:.28,windSeed:318031,ironsHelp:false,autoRecovery:false};delete env.waves;
    const s=open.createBoat(id,{x:0,y:-9000,theta:.7,vx:1,vy:0,sheet:.2,crewPose:1,crew:1,capsized:true},env),at=JSON.stringify({id,pitch,heel,omega});
    Object.assign(s,{pitch:pitch*D,heel:heel*D,omega,pitchRate:.8*Math.sign(pitch),heave:id==='laser'?1:id.startsWith('ac')?5:2});
    for(let i=0;i<6*60;i++){
      open.stepBoat(s,{steer:0,crew:1,crewPose:1,difficulty:'hard',trim:0},env,1/60);
      const fastest=Math.hypot(s.vx,s.vy,s.heaveVelocity);assert.ok(fastest<25,`${at} ${fastest} m/s after ${i/60} s`);
    }
    // The big catamaran can rest upside down on her bows and her floating wing.
    if(id!=='ac72')assert.ok(Math.abs(s.pitch)<65*D,`${at} still on end: ${s.pitch/D}`);
  }
});

test('a Laser blown over in a gale soon loses her way',()=>{
  // She bears away under a reefed sail in 16.8 m/s, rolls over on her helmsman and
  // lies on her side with him in the water. He is half of all the weight there is
  // to stop, and the water takes hold of him, her deck edge and her transom. Her way
  // is read as he comes into the water. With a sail of cloth she goes over in half a
  // second, and most of her way is gone before he is all the way in.
  const open=createSimulation(),Q=open.physics,env={boatId:'laser',speed:16.8,direction:90,gusts:0,waveHeight:0,chop:0,shelter:false,difficulty:'hard',autoRecovery:false};
  for(const side of [-1,1]){
    const theta=-side*50*DEG,course=Q.axes(theta-side*.09);let down=null,fell=0,later=0;
    const s=open.createBoat('laser',{x:0,y:-3500,theta,vx:3.91*course.fx,vy:3.91*course.fy,heel:side*28*DEG,sheet:Q.sheetFromTrim(.519,'laser'),crewPose:3,crewSide:-side,cruiserRig:{reef:2,reefTarget:2}},env);
    for(let i=0;i<600&&!later;i++){
      open.stepBoat(s,{steer:side,trim:i>=69&&i<189?-1:0,trimFast:true,crewPose:3,rig:{reef:2}},env,1/60);
      const cg=Q.pointMotion(s,Q.bodyOffset(s,s.hydro.cg),Q.axes(s.theta)),speed=Math.hypot(cg.x,cg.y);
      if(!fell&&s.crewSwim>.1)fell=speed;
      if(down===null&&s.crewSwim>.9)down=i;
      if(down!==null&&i===down+90)later=speed;
    }
    const at=JSON.stringify({side,down,fell,later});
    assert.ok(fell>2.7,at);assert.ok(later<.55*fell,at);
  }
});
