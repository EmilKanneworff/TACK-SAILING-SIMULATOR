'use strict';
// A ferry out on her line lifts a lying boat as she passes, on the grid of the
// hulls' water near by and by her arms (wakes.js) further off.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../assets/simulation/node.js').createSimulation();
const L=S.ferries,DEG=180/Math.PI;
const calm={...S.DEFAULT_ENV,waveHeight:0,chop:0,waveCurrent:0,speed:0,gusts:0,shelter:false,waterCurrentSpeed:0};

// `boat` lies still `off` metres to one side of the line's first leg while she
// passes: the heave she is given, from lowest to highest, m.
function lifted(boat,line,off,passes){
  const b=L.build(line),mid=Math.ceil(1.7e9/b.period)*b.period+b.legs[0].time*.55,p=L.at(line,mid);
  const x=p.x+Math.sin(p.theta)*off,y=p.y-Math.cos(p.theta)*off,env={...calm,boatId:boat};
  const s=S.createBoat(boat,{x,y,theta:p.theta,vx:0,vy:0},env),ferry=S.createBoat(line.boat,{x:p.x,y:p.y,theta:p.theta},env);
  const water=new S.boatWater.BoatWater({depth:()=>60}),set=S.wakes();s.time=1;
  let low=Infinity,high=-Infinity,clock=mid-70;
  for(let i=0;i<150*60;i++){
    clock+=1/60;const at=L.at(line,clock);
    Object.assign(ferry,{x:at.x,y:at.y,theta:at.theta,vx:at.vx,vy:at.vy,time:s.time});
    water.main=s;water.peers=passes?[ferry]:[];
    if(passes&&i%6===0)water.ships=L.wakes(set,clock,s.time,s,L.LINES.filter(l=>l!==line).map(l=>l.boat),water.size*water.cell/2);
    else set.time=s.time;
    S.stepBoat(s,{},{...env,boatWater:water},1/60);
    Object.assign(s,{x,y,theta:p.theta,vx:0,vy:0,omega:0});
    if(i>300){low=Math.min(low,s.heave);high=Math.max(high,s.heave);}
  }
  return high-low;
}

for(const line of L.LINES)for(const boat of ['rib','laser'])
  test(`${line.name} lifts a lying ${boat} a hundred metres off`,t=>{
    const still=lifted(boat,line,100,false),passed=lifted(boat,line,100,true);
    t.diagnostic(`uden ${still.toFixed(3)} m, med ${passed.toFixed(3)} m`);
    assert.ok(passed>still+.08,`${passed} mod ${still}`);
    assert.ok(passed<1,`${passed}`);
  });

test('every window reckons the same wake from the clock alone',()=>{
  const line=L.LINES[1],b=L.build(line),mid=Math.ceil(1.7e9/b.period)*b.period+b.legs[0].time*.55,p=L.at(line,mid-40);
  const state=S.createBoat('laser',{x:p.x+Math.sin(p.theta)*60,y:p.y-Math.cos(p.theta)*60},calm);
  const heights=time=>{const read=L.wakes(S.wakes(),mid,time,state,[],48);return [-8,0,8,16].map(d=>read.height(state.x+d,state.y+d));};
  const one=heights(12),other=heights(900);
  assert.ok(one.some(h=>Math.abs(h)>.01),'no wave');
  one.forEach((h,i)=>assert.ok(Math.abs(h-other[i])<1e-6,`${h} mod ${other[i]}`));
});
