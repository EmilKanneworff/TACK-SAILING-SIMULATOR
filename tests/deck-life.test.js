const assert=require('node:assert/strict'),{test}=require('node:test');
const {heap,wetness}=require('../assets/deck-life.js');

test('a rope end keeps to the floor it was given and is as long as asked',()=>{
  const area=[-2,-1.2,.1,.7];
  for(let seed=1;seed<30;seed++){
    const points=heap(seed,area,5,.02,.006);
    let length=0;
    for(const [i,p] of points.entries()){
      assert(p[0]>=area[0]&&p[0]<=area[1]&&p[2]>=area[2]&&p[2]<=area[3],`seed ${seed} leaves the floor`);
      assert(p[1]>=.02&&p[1]<.08,`seed ${seed} lies ${p[1]} up`);
      if(i)length+=Math.hypot(p[0]-points[i-1][0],p[2]-points[i-1][2]);
    }
    assert(length>4&&length<5.1,`seed ${seed} is ${length.toFixed(2)} m`);
    assert.deepEqual(points,heap(seed,area,5,.02,.006),'the same heap every time');
  }
});

test('a deck is dry in a calm, wet in rain and spray, and dries again in minutes',()=>{
  const run=(wet,seconds,sea)=>{for(let t=0;t<seconds;t+=1/60)wet=wetness(wet,1/60,sea);return wet;};
  const rail=.95,wind=5;
  assert.equal(run(0,60,{thrown:1.5,rail,wind}),0,'a bow wave below the rail stays outside');
  assert(run(0,20,{thrown:5.5,rail,wind:12})>.6,'spray that clears the rail soaks her in seconds');
  assert(run(0,60,{rain:1,rail,wind})>.8,'and so does a shower');
  const after=[60,300,1200].map(t=>run(.9,t,{rail,wind,sun:.7}));
  assert(after[0]>.6&&after[1]<.45&&after[2]<.05,`${after}`);
  assert(run(.9,300,{rail,wind:12})<run(.9,300,{rail,wind:2}),'a breeze dries her sooner');
});
