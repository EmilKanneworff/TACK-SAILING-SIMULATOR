'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node');
const {bakeFields}=require('../server/bake-fields');
const sim=createSimulation(),{map,terrain:W}=sim,scope={};
require('../assets/sea-chart')(scope);
const chart=scope.SeaChart,port=id=>chart.ports.find(p=>p.id===id);
const MAPPED=['faaborg-havn','dyreborg-havn','bjorno-havn'];
const quarter=map.horizontalScale;

test('each harbour is 1:1 locally and joins the quarter-scale map without a fold',()=>{
  assert.deepEqual(map.harbours.map(h=>h.id),MAPPED);
  for(const h of map.harbours){
    const cx=h.x/quarter,cy=h.y/quarter,outer=h.outer/quarter;
    for(let k=0;k<16;k++){
      const c=Math.cos(k*Math.PI/8),s=Math.sin(k*Math.PI/8);
      const at=r=>{const p=map.fromMetric(cx+r*c,cy+r*s);return (p.x-h.x)*c+(p.y-h.y)*s;};
      assert.ok(Math.abs(at(h.radius)-h.radius)<1e-9,'true scale at the inner edge');
      let last=0,slope=1;
      for(let r=2;r<=outer+20;r+=2){
        const value=at(r),next=(value-last)/2;
        assert.ok(next>.04,h.id+' keeps its order at '+r);
        assert.ok(Math.abs(next-slope)<.09,h.id+' changes scale smoothly at '+r);
        if(r<=h.radius)assert.ok(Math.abs(value-r)<1e-9);
        if(r>=outer)assert.ok(Math.abs(value-r*quarter)<1e-9);
        last=value;slope=next;
      }
    }
  }
  for(const [i,a] of map.harbours.entries())for(const b of map.harbours.slice(i+1))
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>a.outer+b.outer,'zones stay apart');
});

test('the map can be inverted and is unchanged outside the harbour zones',()=>{
  for(let i=0;i<4000;i++){
    const x=-7000+15000*((i*.6180339887)%1),y=-9500+10500*((i*.7548776662)%1);
    const p=map.fromMetric(x,y),q=map.toMetric(p.x,p.y);
    assert.ok(Math.hypot(q.x-x,q.y-y)<1e-6);
    if(map.harbours.every(h=>Math.hypot(x*quarter-h.x,y*quarter-h.y)>h.outer))
      assert.deepEqual(p,{x:x*quarter,y:y*quarter});
  }
});

test('mapped buildings and piers have their real dimensions',()=>{
  const F=port('faaborg-havn'),find=id=>F.buildings.find(b=>b[0]===id);
  // Mapped outline 14.6 m wide and 42.4 m long.
  const [,,,,,,,w,d]=find(376425862);
  assert.ok(Math.abs(Math.max(w,d)-46.5)<3&&Math.abs(Math.min(w,d)-14)<1.5,`${w} x ${d}`);
  const tower=find(586254782);
  assert.ok(tower&&Math.min(tower[7],tower[8])>8&&Math.max(tower[7],tower[8])<15);
  const pier=F.docks.find(d=>d[0]===27144323)[2],length=Math.hypot(pier[1][0]-pier[0][0],pier[1][1]-pier[0][1]);
  assert.ok(Math.abs(length-88)<1.5,String(length));
  for(const id of MAPPED){
    const p=port(id);
    for(const [building,,,,,...parts] of p.buildings){
      const at=W.sample(p.cx+parts[0],p.cy+parts[1]);
      assert.ok(at.distance<1.5,`${building} stands ashore`);
    }
  }
});

// Playable ferry: 12.5 x 4.23 m, draught 2.03 m.
function hullClear(x,y,heading,margin=0){
  const c=Math.cos(heading),s=Math.sin(heading);
  for(let f=-6.25;f<=6.26;f+=1.25)for(let r=-2.115;r<=2.12;r+=.705){
    const a=x+c*f+s*r,b=y+s*f-c*r;
    if(!(W.heightAt(a,b)<-2.6)||!W.dockClear(a,b,.05+margin))return false;
  }
  return true;
}
test('the ferry berths are deep, clear and level with their quay',()=>{
  for(const id of MAPPED){
    const {x,y,heading,quayX,quayY}=port(id).ferryBerth;
    assert.ok(hullClear(x,y,heading),id);
    const c=Math.cos(heading),s=Math.sin(heading),ahead=(x-quayX)*c+(y-quayY)*s,aside=(y-quayY)*c-(x-quayX)*s;
    // The ramp reaches from 6.1 to 7.6 m aft of the centre.
    assert.ok(ahead>6.3&&ahead<7.4&&Math.abs(aside)<.05,id);
    assert.ok(W.sample(quayX-c*.8,quayY-s*.8).distance<0,'the ramp lands ashore at '+id);
    assert.equal(W.sample(quayX-c*2.5,quayY-s*2.5).height>1,true,id);
  }
});

test('the ferry has 1.5 m of clear water on each side for the first 25 m out',()=>{
  for(const id of MAPPED){
    const {x,y,heading}=port(id).ferryBerth,c=Math.cos(heading),s=Math.sin(heading);
    for(let along=-6.25;along<=31.25;along+=.25)for(const side of [-1,1])for(const gap of [0,.5,1,1.5]){
      const across=side*(2.115+gap),px=x+along*c-across*s,py=y+along*s+across*c;
      assert.ok(W.dockClear(px,py,.01)&&W.sample(px,py).distance>0&&W.heightAt(px,py)<-2.6,`${id} ${along} ${across}`);
    }
  }
});

test('the ferry can sail berth to berth between Faaborg and Bjørnø',()=>{
  const from=port('faaborg-havn').ferryBerth,to=port('bjorno-havn').ferryBerth,route=chart.ferryRoute;
  // Along the mapped route the ferry fits at every heading in between.
  let length=0;
  const path=[[from.x,from.y],...route.filter(([x,y])=>Math.hypot(x-from.quayX,y-from.quayY)>14&&Math.hypot(x-to.quayX,y-to.quayY)>14),[to.x,to.y]];
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],leg=Math.hypot(u-a,v-b),n=Math.ceil(leg);
    length+=leg;
    for(let k=0;k<=n;k++){
      const x=a+(u-a)*k/n,y=b+(v-b)*k/n;
      const berth=Math.hypot(x-from.x,y-from.y)<10?from:Math.hypot(x-to.x,y-to.y)<30?to:null;
      assert.ok(hullClear(x,y,berth?berth.heading:Math.atan2(v-b,u-a),berth?0:.6),`${x.toFixed(1)}, ${y.toFixed(1)}`);
    }
  }
  assert.ok(length>800&&length<1400,String(length));
});

test('moored boats and piles are solid and keep the ferry lane free',()=>{
  const F=port('faaborg-havn');
  assert.ok(F.boats.length>60);
  for(const [x,y] of F.boats){
    assert.equal(W.dockClear(F.cx+x,F.cy+y,.1),false);
    assert.ok(W.heightAt(F.cx+x,F.cy+y)<-1);
  }
  for(const [x,y] of F.piles)assert.equal(W.dockClear(F.cx+x,F.cy+y,.1),false);
});

test('the production fields are baked from the same quays and basins',()=>{
  // The build bakes without the chart; land and depth must not depend on it.
  const plain={};
  for(const name of ['archipelago','archipelago-relief','simulation/terrain'])require('../assets/'+name)(plain);
  for(const h of map.harbours)for(let i=0;i<300;i++){
    const r=h.outer*Math.sqrt((i*.618)%1),x=h.x+r*Math.cos(i*2.4),y=h.y+r*Math.sin(i*2.4);
    assert.equal(plain.SailingWorld.heightAt(x,y),W.heightAt(x,y));
  }
  assert.ok(bakeFields().packed.length>1000);
});
