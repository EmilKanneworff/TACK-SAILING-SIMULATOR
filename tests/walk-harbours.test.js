// Going ashore in every harbour of the chart, by the harbour's own jetties and
// land: from the shore out along a jetty on foot, on both maps.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Walk=require('../assets/walk'),createRuntime=require('../assets/simulation/runtime');

const STEP=.25;
function load(kort){
  const g={performance,TackFieldSamplers:{},SailingSettings:require('../assets/settings'),location:{search:'?kort='+kort}};
  for(const name of [...require('../assets/simulation/boat-modules').map(n=>'simulation/'+n),'simulation/boats','simulation/guests',
    ...kort==='faaborg'?[]:[kort+'-data','regions'],'archipelago','sea-chart','sea-depth-data',...kort==='faaborg'?[]:['region-apply'],
    'kanal','archipelago-relief','outer-map-data','outer-map','simulation/slipway','simulation/town','simulation/pickup','simulation/tow',
    'simulation/terrain','island-towns'])require('../assets/'+name)(g);
  const walk=Walk.rules({town:g.SailingTown,slip:g.SailingSlipway,world:g.SailingWorld,tow:g.SailingTow,ports:g.SeaChart.ports,villages:g.IslandTowns});
  return {walk,world:g.SailingWorld,ports:g.SeaChart.ports};
}
// The way from a spot out on a jetty, over water, to ground well inside the shore.
function ashoreWay({walk,world},[x,y]){
  const from=new Map([['0,0',null]]),open=[[0,0,walk.stand(x,y)]];
  for(let n=0;n<open.length&&n<40000;n++){
    const [i,j,h]=open[n];
    if(world.sample(x+i*STEP,y+j*STEP).distance<-3){
      const way=[];for(let k=i+','+j;k;k=from.get(k)){const [a,b]=k.split(',').map(Number);way.push([x+a*STEP,y+b*STEP]);}
      return way;
    }
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const u=i+a,v=j+b,k=u+','+v;if(from.has(k))continue;
      const z=walk.stand(x+u*STEP,y+v*STEP);if(z===null||Math.abs(z-h)>.8)continue;
      from.set(k,i+','+j);open.push([u,v,z]);
    }
  }
}
// A point on a jetty of the harbour, well out over water, with a way ashore.
function walkOut(map,id){
  const port=map.ports.find(p=>p.id===id);assert.ok(port,id);
  const spots=[];
  for(const [,stone,path] of port.docks)if(!stone)for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],n=Math.ceil(Math.hypot(u-a,v-b)/2);
    for(let k=0;k<=n;k++){const p=[a+(u-a)*k/n,b+(v-b)*k/n],off=map.world.sample(...p).distance;if(off>3&&map.walk.stand(...p)!==null)spots.push({p,off});}
  }
  spots.sort((p,q)=>p.off-q.off);
  for(const {p} of spots.slice(0,40)){
    const way=ashoreWay(map,p);if(!way)continue;
    // Walked as a player does, from the shore and out.
    const end=way[0];let at={x:p[0],y:p[1],h:map.walk.stand(...p)};
    let there={x:end[0],y:end[1],h:map.walk.stand(...end)};
    for(const [x,y] of way.slice(1))there=map.walk.move(there,x-there.x,y-there.y);
    assert.ok(Math.hypot(there.x-at.x,there.y-at.y)<.6,`${id}: he stopped ${Math.hypot(there.x-at.x,there.y-at.y).toFixed(1)} m short`);
    assert.ok(map.world.sample(there.x,there.y).distance>3,id+': out over water');
    assert.equal(map.walk.harbour(there.x,there.y)?.id,id);
    return;
  }
  assert.fail(id+': no jetty with a way ashore');
}

for(const [kort,harbours] of [['faaborg',['faaborg-havn','dyreborg-havn','avernako-havn','fjellebroen-havn','lyo-havn','soeby-havn']],
  ['oeresund',['helsingborg-norra','sletten-havn','espergaerde-havn','rungsted-havn','helsingoer-nordhavn','nivaa-havn']]]){
  const map=load(kort);
  for(const id of harbours)test(`${id}: from the shore out along a jetty`,()=>walkOut(map,id));
}

// The chart's jetties may stop short of the shore and be drawn too narrow for
// two feet: the world carries each walk of them ashore, and no plank is narrow.
test('every wooden jetty is wide enough to walk, on both maps',()=>{
  for(const kort of ['faaborg','oeresund'])for(const port of load(kort).ports)for(const [id,stone,,width,closed] of port.docks)
    if(!stone&&!closed&&width!==undefined)assert.ok(width>=.85,`${id} is ${width} m wide`);
});

test('no walking out at sea',()=>{
  const map=load('faaborg');
  assert.equal(map.walk.harbour(0,-16000),null);
  assert.equal(map.walk.stand(0,-16000),null);
});
