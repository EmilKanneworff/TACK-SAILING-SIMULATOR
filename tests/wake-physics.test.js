'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {sail}=require('./fixtures/wake-rig');
const G=9.81,KNOT=1/1.944;
// All measurements read the height the water is drawn at, not the formulas.
const froudeOf=(w,v)=>v/Math.sqrt(G*(w.model.referenceWaterline??w.length*.91));
const peak=(f,from,to,step=.05)=>{let best=0;for(let x=from;x<=to;x+=step)best=Math.max(best,f(x));return best;};
function crests(f,from,to,step=.05){
  const found=[];
  for(let x=from+step;x<to;x+=step){
    const a=f(x-step),b=f(x),c=f(x+step);
    if(b>a&&b>=c&&b>.0015)found.push(x+step*.5*(a-c)/(a-2*b+c));
  }
  return found;
}
// Half angle of the outer edge of the arms. Kelvin's wedge ends where the Airy
// function that describes the crests passes zero argument. There the energy has
// fallen to (Ai(0)/max Ai)² = (.355/.536)² = .44 of its highest value.
function wedge(w,v,from,to){
  const L=w.length,wave=Math.min(2*Math.PI*v*v/G,L*1.2),points=[];
  for(let back=from*L;back<to*L;back+=L*.1){
    const row=[];
    for(let side=.14*back;side<back*.9;side+=L*.02){
      let energy=0;
      for(let k=0;k<12;k++)energy+=w.at(-(back+(k/12-.5)*wave),side)**2;
      row.push([side,energy]);
    }
    const top=Math.max(...row.map(r=>r[1])),at=row.findIndex(r=>r[1]===top);
    points.push([back,row.slice(at).find(r=>r[1]<.44*top)[0]]);
  }
  const mean=k=>points.reduce((sum,p)=>sum+p[k],0)/points.length,mx=mean(0),my=mean(1);
  return Math.atan(points.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/points.reduce((s,p)=>s+(p[0]-mx)**2,0))*180/Math.PI;
}

test('crests along the track stand 2πV²/g apart',t=>{
  for(const [boat,knots] of [['laser',3.5],['laser',4.5],['dinghy',5],['dinghy',7.5],['yacht',5],['yacht',8],['ac75',10],['ferry',6]]){
    // The ferry's wake is in the hulls' water, a coarser grid with less of the
    // track in it; the others are drawn from their track.
    const motor=boat==='ferry';
    const v=knots*KNOT,w=sail(boat,v),wave=2*Math.PI*v*v/G;
    const found=crests(x=>w.at(-x,0),w.length*.55+wave*(motor?1.6:.9),w.length*.55+wave*(motor?4.2:4.6));
    assert.ok(found.length>=(motor?2:3),`${boat} ${knots} kn: ${found.length} crests`);
    const spacing=(found.at(-1)-found[0])/(found.length-1);
    t.diagnostic(`${boat} ${knots} kn: ${spacing.toFixed(2)} m, theory ${wave.toFixed(2)} m`);
    assert.ok(Math.abs(spacing/wave-1)<(motor?.1:.05),`${boat} ${knots} kn: ${spacing} against ${wave}`);
  }
});

test('the arms follow the Kelvin angle and close in at high Froude number',t=>{
  for(const [boat,knots] of [['laser',4.5],['dinghy',7.5],['yacht',8],['ferry',8.5]]){
    const v=knots*KNOT,w=sail(boat,v),angle=wedge(w,v,1,3.5);
    t.diagnostic(`${boat} Fn ${froudeOf(w,v).toFixed(2)}: ${angle.toFixed(1)}°`);
    assert.ok(Math.abs(angle-19.47)<2.5,`${boat} ${angle}`);
  }
  // A hull makes no waves much longer than itself. A crest of length L that keeps
  // up with the boat, left at group speed, lies at tan a = √(2πF²-1)/(4πF²-1).
  for(const [boat,knots,planing] of [['laser',10,.5],['dinghy',12,.4]]){
    const v=knots*KNOT,w=sail(boat,v,{planing}),angle=wedge(w,v,1,3.5);
    const f=2*Math.PI*froudeOf(w,v)**2,theory=Math.atan(Math.sqrt(f-1)/(2*f-1))*180/Math.PI;
    t.diagnostic(`${boat} Fn ${froudeOf(w,v).toFixed(2)}: ${angle.toFixed(1)}°, theory ${theory.toFixed(1)}°`);
    assert.ok(angle<17&&Math.abs(angle-theory)<2,`${boat} ${angle} ${theory}`);
  }
});

const sternHeight=(w,v)=>{
  const wave=2*Math.PI*v*v/G,L=w.length;let best=0;
  for(let side=0;side<=L*.5;side+=L*.05)best=Math.max(best,peak(x=>w.at(-x,side),L*.55,L*.55+Math.max(wave,L)*1.5,.1));
  return best;
};
test('waves grow with speed up to hull speed and with displacement',t=>{
  for(const boat of ['laser','dinghy','yacht','ferry']){
    const heights=[.2,.3,.4].map(froude=>{
      const w=sail(boat,.1),v=froude*Math.sqrt(G*(w.model.referenceWaterline??w.length*.91));
      return [sternHeight(sail(boat,v),v),sternHeight(sail(boat,v,{load:1.4}),v)];
    });
    t.diagnostic(`${boat} Fn .2/.3/.4: ${heights.map(h=>h[0].toFixed(3)).join(' / ')} m, 40 % heavier ${heights.map(h=>h[1].toFixed(3)).join(' / ')} m`);
    assert.ok(heights[0][0]<heights[1][0]&&heights[1][0]<heights[2][0],boat);
    for(const [light,heavy] of heights.slice(1))assert.ok(heavy>light*(boat==='ferry'?1.08:1.12)&&heavy<light*(boat==='ferry'?1.9:1.5),`${boat} ${light} ${heavy}`);
  }
  // Nearly the same length and speed, very different weight.
  // Each is measured before the next is sailed: the drawing reads the water of
  // the boat that sailed last.
  const v=7*KNOT,ferry=sail('ferry',v),behindFerry=sternHeight(ferry,v),yacht=sail('yacht',v),behindYacht=sternHeight(yacht,v);
  t.diagnostic(`7 kn: ferry ${ferry.model.mass} kg ${behindFerry.toFixed(3)} m, yacht ${yacht.model.mass} kg ${behindYacht.toFixed(3)} m`);
  assert.ok(ferry.model.mass>yacht.model.mass);
  assert.ok(behindFerry>behindYacht);
});

test('the wake stays where the boat went when it turns',()=>{
  const v=8*KNOT,turn=t=>t<30?0:Math.min(Math.PI/2,(t-30)*.3);
  const w=sail('yacht',v,{seconds:36.5,course:turn}),h=(x,y)=>w.water.contactHeight(x,y);
  const corner=w.track[30*60];
  // On the old leg there are waves, and beside it, where a wake fixed to the
  // boat would have been swung out to, there are none.
  let old=0,swung=0;
  for(let i=0;i<40;i++)for(let j=-3;j<=3;j++){
    old=Math.max(old,Math.abs(h(corner[0]-10-i*.5,corner[1]+j)));
    swung=Math.max(swung,Math.abs(h(w.s.x+j,w.s.y-w.length*.6-34-i*.5)));
  }
  assert.ok(old>.03,String(old));
  assert.ok(swung<old*.25,`${swung} ${old}`);
});

test('the waves run on when the boat stops, and the foam lies still',()=>{
  const v=8*KNOT,marks=[];
  let running;
  const w=sail('yacht',v,{seconds:36,pace:t=>t<30?v:0,after:({t,s,fx,water,camera})=>{
    if(Math.abs(t-30)<.004){
      camera.position.x=s.x;camera.position.z=-s.y;water.publish(s,camera);
      running=peak(x=>water.contactHeight(s.x-x,s.y),8,40);
      for(const p of fx.tracks.sternPort.slice(5,25))marks.push([p,p.x,p.y]);
    }
  }});
  const later=peak(x=>w.water.contactHeight(w.s.x-x,w.s.y),0,40);
  assert.ok(later>running*.25,`${later} ${running}`);
  assert.equal(marks.length,20);
  for(const [p,x,y] of marks){assert.ok(w.fx.tracks.sternPort.includes(p));assert.deepEqual([p.x,p.y],[x,y]);}
});

test('the two hulls of a catamaran make waves that cross and add up',t=>{
  const v=8*KNOT,both=sail('ac72',v),one=sail('ac72',v,{hulls:[-6.15]});
  // Per unit of the height each hull makes, along the line between them.
  const middle=(w,x)=>w.at(-x,0)/w.fx.waveHeight;
  const together=peak(x=>middle(both,x),12,45),alone=peak(x=>middle(one,x),12,45);
  t.diagnostic(`midway: ${together.toFixed(2)} with two hulls, ${alone.toFixed(2)} with one`);
  assert.ok(together>alone*1.5);
  // Out on the side the near hull rules and there is no doubling.
  const outside=w=>peak(x=>w.at(-x,-6.15-x*.33)/w.fx.waveHeight,14,40);
  assert.ok(outside(both)<outside(one)*1.45,`${outside(both)} ${outside(one)}`);
});

test('the wake is the same at 30, 60 and 120 frames a second',t=>{
  for(const [boat,knots] of [['laser',4.5],['yacht',8]]){
    const v=knots*KNOT,runs=[30,60,120].map(rate=>sail(boat,v,{rate}));
    let top=0,worst=0;
    for(let x=0;x<runs[0].length*4;x+=.4)for(let y=-6;y<=6;y+=1){
      const [a,b,c]=runs.map(w=>w.at(-x,y));
      top=Math.max(top,Math.abs(b));worst=Math.max(worst,Math.abs(a-b),Math.abs(c-b));
    }
    t.diagnostic(`${boat}: largest difference ${(100*worst/top).toFixed(1)} % of the highest wave`);
    assert.ok(worst<top*.06,`${boat} ${worst} ${top}`);
    const foam=runs.map(w=>w.fx.tracks.sternPort.reduce((sum,p)=>sum+p.strength,0));
    assert.ok(Math.max(...foam)<Math.min(...foam)*1.04,foam.join(' '));
  }
});
