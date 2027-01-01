'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const createRuntime=require('../assets/simulation/runtime');

// Each map is its own world, loaded the way the game loads it.
function load(map){
  const scope={performance,TackFieldSamplers:{},SailingSettings:require('../assets/settings'),location:{search:'?kort='+map}};
  const files=[...require('../assets/simulation/boat-modules').map(n=>'simulation/'+n),'simulation/boats','simulation/guests',
    ...(map==='faaborg'?[]:[map+'-data']),'regions','archipelago','sea-chart','sea-depth-data','region-apply','kanal','archipelago-relief',
    'outer-map-data','outer-map','simulation/slipway','simulation/town','simulation/pickup','simulation/tow','simulation/terrain',
    'coast-data','coast','sleepers','simulation/contact'];
  for(const name of files)require('../assets/'+name)(scope);
  return scope;
}
const worlds=['faaborg','oeresund'].map(map=>[map,load(map)]);
require('../assets/harbour-close');

test('no quay number or ring sits on a mole or in the ground, in any harbour',()=>{
  let numbers=0,rings=0;
  for(const [,scope] of worlds){
    const W=scope.SailingWorld;globalThis.SailingWorld=W;globalThis.SailingContact=scope.SailingContact;
    for(const port of scope.SeaChart.ports){
      const made=globalThis.TackShoreParts.layout(port);
      // The white figures on the quay faces; the jetty letters are another white.
      const figures=made.part.filter(p=>p.color==='#f2efe4');
      numbers+=figures.length;rings+=made.ring.length;
      for(const p of [...figures,...made.ring]){
        assert.ok(W.shownHeight(p.x,p.y)<=p.h,`${port.id}: in the ground at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
        for(const [id,stone,path,width=1.45,closed] of port.docks||[]){
          if(!stone)continue;
          let inside=false;
          if(closed)for(let i=0,j=path.length-1;i<path.length;j=i++){const [a,b]=path[i],[u,v]=path[j];if((b>p.y)!==(v>p.y)&&p.x<(u-a)*(p.y-b)/(v-b)+a)inside=!inside;}
          let near=Infinity;
          for(let i=1;i<path.length;i++){
            const [a,b]=path[i-1],dx=path[i][0]-a,dy=path[i][1]-b,t=Math.max(0,Math.min(1,((p.x-a)*dx+(p.y-b)*dy)/(dx*dx+dy*dy||1)));
            near=Math.min(near,Math.hypot(p.x-a-dx*t,p.y-b-dy*t));
          }
          assert.ok(!inside&&near>width/2,`${port.id}: on the mole ${id} at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
        }
      }
    }
  }
  assert.ok(numbers>500&&rings>500,`quays keep their marks: ${numbers} dots, ${rings} rings`);
});
