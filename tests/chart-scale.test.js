'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const world={};
for(const name of ['archipelago','sea-chart','sea-depth-data','archipelago-relief','outer-map-data','outer-map'])require(path.join(__dirname,'..','assets',name+'.js'))(world);
const map=world.ArchipelagoData;
const real=(lat,lon)=>({x:(lon-map.origin.lon)*63703.5624,y:(lat-map.origin.lat)*111325});

test('the chart shows every place at its real distance, at one scale',()=>{
  // Faaborg harbour (built 1:1), Lyø harbour (grown) and open water.
  for(const [lat,lon] of [[55.0946,10.2395],[55.0523,10.1586],[55.03,10.2]]){
    const metric=real(lat,lon),at=map.fromMetric(metric.x,metric.y),shown=map.chartPoint(at.x,at.y);
    assert.ok(Math.hypot(shown.x-metric.x*.25,shown.y-metric.y*.25)<.5,`${lat},${lon}`);
  }
});

test('a tap on the chart finds the place it was drawn from',()=>{
  for(let x=-2400;x<=2400;x+=163)for(let y=-2600;y<=900;y+=151){
    const shown=map.chartPoint(x,y),back=map.chartPlace(shown.x,shown.y),again=map.chartPoint(back.x,back.y);
    assert.ok(Math.hypot(again.x-shown.x,again.y-shown.y)<.5,`${x},${y}`);
  }
});

test('the fade round a grown island makes no jump of its own',()=>{
  // What the chart adds to the world's own warp changes slowly.
  const added=(x,y)=>{const a=map.chartPoint(x,y),b=map.toMetric(x,y);return [a.x-b.x*.25,a.y-b.y*.25];};
  for(const z of map.growths)for(let turn=0;turn<12;turn++){
    let last=null;
    for(let r=0;r<330;r+=2){
      const p=added(z.x+r*Math.cos(turn*Math.PI/6),z.y+r*Math.sin(turn*Math.PI/6));
      if(last)assert.ok(Math.hypot(p[0]-last[0],p[1]-last[1])<6,`${z.id} ${turn} ${r}`);
      last=p;
    }
  }
});
