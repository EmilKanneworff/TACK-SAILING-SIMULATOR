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
test('crests along the track stand 2πV²/g apart',t=>{
  for(const [boat,knots] of [['laser',4.5],['dinghy',5],['yacht',5],['ferry',6]]){
    const v=knots*KNOT,w=sail(boat,v),wave=2*Math.PI*v*v/G;
    const found=crests(x=>w.at(-x,0),w.length*.55+wave*1.6,w.length*.55+wave*4.2);
    assert.ok(found.length>=2,`${boat} ${knots} kn: ${found.length} crests`);
    const spacing=(found.at(-1)-found[0])/(found.length-1);
    t.diagnostic(`${boat} ${knots} kn: ${spacing.toFixed(2)} m, theory ${wave.toFixed(2)} m`);
    assert.ok(Math.abs(spacing/wave-1)<.1,`${boat} ${knots} kn: ${spacing} against ${wave}`);
  }
});

test('the waves stay inside the Kelvin wedge',t=>{
  // Nothing that keeps up with a boat lies far outside 19.5 degrees. The wedge
  // is a few metres wider here, as the hull is not a point.
  for(const [boat,knots] of [['yacht',8],['ferry',8.5]]){
    const v=knots*KNOT,w=sail(boat,v,{seconds:30});
    const rms=(from,to)=>{let sum=0,n=0;for(let back=14;back<=30;back+=1)for(const side of [-1,1])for(let a=from;a<=to;a+=2){sum+=w.at(-back,side*back*Math.tan(a*Math.PI/180))**2;n++;}return Math.sqrt(sum/n);};
    const inside=rms(6,22),outside=rms(34,46);
    t.diagnostic(`${boat}: ${(100*inside).toFixed(1)} cm inside, ${(100*outside).toFixed(1)} cm outside`);
    assert.ok(outside<inside*.5,`${boat} ${outside} ${inside}`);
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
    assert.ok(heights[0][0]<heights[1][0],boat);
    for(const [light,heavy] of heights.slice(1))assert.ok(heavy>light*1.08&&heavy<light*1.9,`${boat} ${light} ${heavy}`);
  }
  // Nearly the same length and speed, very different weight.
  const v=7*KNOT,ferry=sail('ferry',v),yacht=sail('yacht',v);
  t.diagnostic(`7 kn: ferry ${ferry.model.mass} kg ${sternHeight(ferry,v).toFixed(3)} m, yacht ${yacht.model.mass} kg ${sternHeight(yacht,v).toFixed(3)} m`);
  assert.ok(ferry.model.mass>yacht.model.mass);
  assert.ok(sternHeight(ferry,v)>sternHeight(yacht,v)*.9);
});

test('the wake stays where the boat went when it turns',()=>{
  const v=8*KNOT,turn=t=>t<30?0:Math.min(Math.PI/2,(t-30)*.3);
  const w=sail('yacht',v,{seconds:36.5,course:turn}),h=(x,y)=>w.water.contactHeight(x,y);
  const corner=w.track[30*60];
  // The waves of the old leg are still there when she has turned away from it.
  let old=0;
  for(let i=0;i<40;i++)for(let j=-8;j<=8;j++)old=Math.max(old,Math.abs(h(corner[0]-10-i*.5,corner[1]+j)));
  assert.ok(old>.03,String(old));
});

test('the waves run on when the boat stops, and the foam lies still',()=>{
  const v=8*KNOT,marks=[];
  let running;
  const w=sail('yacht',v,{seconds:36,pace:t=>t<30?v:0,after:({t,s,fx,water,camera})=>{
    if(Math.abs(t-30)<.004){
      camera.position.x=s.x;camera.position.z=-s.y;water.publish(s,camera);
      running=peak(x=>water.contactHeight(s.x-x,s.y),18,40);
      for(const p of fx.tracks.sternPort.slice(5,25))marks.push([p,p.x,p.y]);
    }
  }});
  const later=peak(x=>w.water.contactHeight(w.s.x-x,w.s.y),0,40);
  assert.ok(later>running*.2,`${later} ${running}`);
  assert.equal(marks.length,20);
  for(const [p,x,y] of marks){assert.ok(w.fx.tracks.sternPort.includes(p));assert.deepEqual([p.x,p.y],[x,y]);}
});

test('the two hulls of a catamaran make waves that cross and add up',t=>{
  const v=8*KNOT,both=sail('ac72',v),one=sail('ac72',v,{hulls:[-6.15]});
  // Per unit of the height each hull makes, along the line between them.
  const middle=(w,x)=>w.at(-x,0)/w.fx.waveHeight;
  const together=peak(x=>middle(both,x),12,45),alone=peak(x=>middle(one,x),12,45);
  t.diagnostic(`midway: ${together.toFixed(2)} with two hulls, ${alone.toFixed(2)} with one`);
  assert.ok(together>alone*1.15);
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
