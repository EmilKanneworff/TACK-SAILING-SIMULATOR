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

// Compass 232 to 358 degrees: west to north of Faaborg harbour.
const towardsBay=(east,north)=>{const a=(Math.atan2(east,north)*180/Math.PI+360)%360;return a>225&&a<358;};
const BAY={x:-20,y:130,far:14000};

test('the bay north west of Faaborg has its true shape, without a fold',()=>{
  // Points on the mapped shore of the bay, metres from the map origin: the
  // north shore, the inner west end and the west shore.
  for(const [x,y] of [[-670,930],[-321,621],[-1083,-469],[-1450,558],[-1800,200]]){
    const p=map.fromMetric(x,y),off=Math.hypot(p.x-(x+15),p.y-(y-97.5));
    assert.ok(off<25,`${x}, ${y} is ${off.toFixed(0)} m off`);
  }
  for(let a=233;a<358;a+=3){
    const c=Math.sin(a*Math.PI/180),s=Math.cos(a*Math.PI/180);let last=0;
    for(let r=10;r<=BAY.far;r+=10){
      const p=map.fromMetric(BAY.x+r*c,BAY.y+r*s),value=Math.hypot(p.x-BAY.x*quarter,p.y-BAY.y*quarter);
      assert.ok(value>last,`${a} degrees keeps its order at ${r}`);
      last=value;
    }
    assert.ok(Math.abs(last-BAY.far*quarter)<1e-6,'quarter scale far out');
  }
});

test('each harbour is 1:1 locally and joins the quarter-scale map without a fold',()=>{
  assert.deepEqual(map.harbours.map(h=>h.id),MAPPED);
  for(const h of map.harbours){
    const cx=h.x/quarter,cy=h.y/quarter,outer=h.outer/quarter;
    for(let k=0;k<16;k++){
      const c=Math.cos(k*Math.PI/8),s=Math.sin(k*Math.PI/8);
      // Towards the bay north west of Faaborg the true scale reaches further;
      // that is checked by itself below.
      if(h.id==='faaborg-havn'&&towardsBay(c,s))continue;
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
    if(towardsBay(x-BAY.x,y-BAY.y)&&Math.hypot(x-BAY.x,y-BAY.y)<BAY.far)continue;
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
  // The walls follow the list as the sleeping boats left it.
  const F=sim.chart.ports.find(p=>p.id==='faaborg-havn');
  assert.ok(F.boats.length>60);
  for(const [x,y] of F.boats){
    assert.equal(W.dockClear(F.cx+x,F.cy+y,.1),false);
    assert.ok(W.heightAt(F.cx+x,F.cy+y)<-1);
  }
  for(const [x,y] of F.piles)assert.equal(W.dockClear(F.cx+x,F.cy+y,.1),false);
});

test('the production fields are baked from the same quays and basins',()=>{
  // The chart carries the reefs and shoals, so the build bakes with it.
  const plain={};
  for(const name of ['archipelago','sea-chart','sea-depth-data','archipelago-relief','simulation/terrain'])require('../assets/'+name)(plain);
  for(const h of map.harbours)for(let i=0;i<300;i++){
    const r=h.outer*Math.sqrt((i*.618)%1),x=h.x+r*Math.cos(i*2.4),y=h.y+r*Math.sin(i*2.4);
    assert.equal(plain.SailingWorld.heightAt(x,y),W.heightAt(x,y));
  }
  assert.ok(bakeFields().packed.length>1000);
});

test('the mapped reefs and shoals are shallow water and the beacons stand ashore',()=>{
  const {hazards,shoreMarks}=globalThis.SeaChart??scope.SeaChart;
  assert.equal(hazards.length,12);assert.equal(shoreMarks.length,14);
  for(const [id,name,kind,depth,points] of hazards){
    // Every corner of the outline is at least as shallow as the assumed depth.
    for(const [x,y] of points)assert.ok(W.heightAt(x,y)>=-depth-.05,`${name||id} ${kind}`);
  }
  // Beacons ashore go with the shore where an island is drawn larger.
  for(const [id,x,y] of shoreMarks){const p=map.grown(x,y);assert.ok(W.heightAt(p.x,p.y)>0,String(id));}
});

test('no harbour building stands in the water',()=>{
  for(const p of chart.ports)for(const [id,,,,,...parts] of [...p.buildings||[],...p.town||[]])
    for(let k=0;k<parts.length;k+=4)assert.ok(W.heightAt(p.cx+parts[k],p.cy+parts[k+1])>0,`${p.id} ${id}`);
});

test('no moored boat and no ferry berth lies on land',()=>{
  for(const p of chart.ports){
    for(const [x,y] of p.boats||[])assert.ok(W.heightAt(p.cx+x,p.cy+y)<0,`${p.id} moored boat ${x},${y}`);
    for(const b of [p.ferryBerth,p.carBerth])if(b)assert.ok(W.heightAt(b.x,b.y)<0,`${p.id} berth`);
  }
});

test('Avernakø\'s houses west of the mole stand where the photograph shows them, on a shore that reaches them',()=>{
  const p=port('avernako-havn');
  // GeoDanmark's footprints in game metres: the café, the red house, the big shed.
  for(const [id,x,y] of [[93978412,144,-1513],[93978018,132,-1499],[448846329,89,-1483]]){
    const [,,,,,...parts]=p.buildings.find(b=>b[0]===id);let u=0,v=0,a=0;
    for(let k=0;k<parts.length;k+=4){const area=parts[k+2]*parts[k+3];u+=(p.cx+parts[k])*area;v+=(p.cy+parts[k+1])*area;a+=area;}
    assert.ok(Math.hypot(u/a-x,v/a-y)<3,`${id} is ${Math.hypot(u/a-x,v/a-y).toFixed(1)} m off`);
    assert.ok(W.sample(u/a,v/a).distance<-6,`${id} is too near the water`);
  }
});

test('the few people on the quays stand on firm ground, or sit on something that is there',()=>{
  require('../assets/harbour-model');
  const {FURNITURE}=globalThis.TackHarbourModel;
  for(const id of MAPPED){
    const p=port(id),F=FURNITURE[id],bollards=W.mooringsOf(id).filter(m=>m.what==='bollard');
    const jetty=(x,y)=>p.docks.some(([,stone,path,width,closed])=>!stone&&!closed&&path.some(([u,v],i)=>{
      if(!i)return false;
      const [a,b]=path[i-1],dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
      return Math.hypot(x-a-t*dx,y-b-t*dy)<=width/2;
    }));
    const firm=(x,y,reach)=>[[0,0],[1,0],[-1,0],[0,1],[0,-1]].every(([i,j])=>{const u=p.cx+x+i*reach,v=p.cy+y+j*reach;return jetty(u,v)||W.heightAt(u,v)>=p.deck-.05;});
    const house=(x,y)=>[...p.buildings,...p.town].some(([,,,,angle,...parts])=>{
      for(let k=0;k<parts.length;k+=4){const dx=x-parts[k],dy=y-parts[k+1],c=Math.cos(angle),s=Math.sin(angle);if(Math.abs(dx*c+dy*s)<parts[k+2]/2&&Math.abs(dy*c-dx*s)<parts[k+3]/2)return true;}
      return false;
    });
    assert.ok(F.people.length>=4&&F.people.length<=14,`${id}: few, not a crowd`);
    for(const [x,y,,jacket,seat] of F.people){
      const where=`${id} ${x}, ${y}`;
      assert.ok(jacket>=0&&jacket<6,where);
      assert.ok(firm(x,y,seat?0:.25)&&!house(x,y),where);
      // The ferry's gate comes down here.
      const {quayX,quayY}=p.ferryBerth;assert.ok(Math.hypot(p.cx+x-quayX,p.cy+y-quayY)>5,where);
      if(!seat){for(const m of bollards)assert.ok(Math.hypot(p.cx+x-m.x,p.cy+y-m.y)>.5,where);continue;}
      const near=list=>Math.min(...(list||[]).map(([u,v])=>Math.hypot(u-x,v-y)));
      const on=[[near(bollards.map(m=>[m.x-p.cx,m.y-p.cy])),.2,.52],[near(F.benches),.8,.5],[near(F.tables),1.1,.49]].find(([d,reach])=>d<reach);
      assert.ok(on,where+' sits on nothing');assert.equal(seat,on[2],where);
    }
    for(const [x,y] of F.coils)assert.ok(firm(x,y,.25)&&!house(x,y),`${id} coil ${x}, ${y}`);
    for(const [x,y] of F.boxes)assert.ok(firm(x,y,.35)&&!house(x,y),`${id} boxes ${x}, ${y}`);
    for(const [x,y] of F.bicycles)assert.ok(firm(x,y,.6)&&!house(x,y),`${id} bicycle ${x}, ${y}`);
  }
});

test('Lyø and Avernakø grow about their harbours in their real shape and leave the sea alone',()=>{
  const lands=id=>map.lands.find(l=>l.id===id).points;
  for(const z of map.growths){
    const before=z.before.points;
    // The harbour's own water and works are as they were.
    // Avernakø's marina is in full size and was drawn after the island had grown.
    if(z.id==='lyo')for(const [,,path] of port(z.id+'-havn').docks)for(const [x,y] of path){const p=map.grown(x,y);assert.deepEqual([p.x,p.y],[x,y],z.id+' dock');}
    // Away from it every bit of the coast is `s` times as far off, in the same direction.
    let same=0;
    for(const {x,y} of before){
      const d=Math.hypot(x-z.x,y-z.y),p=map.grown(x,y);
      if(d>z.r1&&d<z.R){same++;assert.ok(Math.hypot(p.x-z.x-z.s*(x-z.x),p.y-z.y-z.s*(y-z.y))<1e-6);}
    }
    assert.ok(same>before.length/3,z.id+' keeps its shape');
    // What lies far off, like Korshavn, is where it was.
    for(const {x,y} of before)if(Math.hypot(x-z.x,y-z.y)>=z.end){const p=map.grown(x,y);assert.ok(Math.hypot(p.x-x,p.y-y)<1e-6);}
    // The order along every line from the harbour is kept, so there is no fold.
    let last=0;
    for(let r=0;r<z.end+50;r+=2){const x=z.x+r;const p=r<=z.r0?{x}:{x:z.x+(r<z.R?r*(1+(z.s-1)*Math.min(1,(r-z.r0)/(z.r1-z.r0))**2*(3-2*Math.min(1,(r-z.r0)/(z.r1-z.r0)))):r>=z.end?r:z.s*z.R+(r-z.R)*(z.end-z.s*z.R)/(z.end-z.R))};assert.ok(p.x-z.x>=last,z.id+' folds at '+r);last=p.x-z.x;}
    assert.ok(lands(z.id).length>before.length);
  }
  // No mark or route is taken by the land, and the shared launch area is clear.
  const wet=(x,y,id)=>assert.ok(W.heightAt(x,y)<0,id+' at '+Math.round(x)+', '+Math.round(y));
  for(const [id,x,y] of chart.marks)if(map.growths.some(z=>Math.hypot(x-z.x,y-z.y)<z.end))wet(x,y,id);
  for(let k=0;k<12;k++)assert.ok(W.sample(-1500+90*Math.cos(k*Math.PI/6),-2420+90*Math.sin(k*Math.PI/6)).distance>100);
});

test('the villages stand with houses in full size on their own shore',()=>{
  require('../assets/island-towns')(globalThis);
  // Beside the sea that came later, what stood out in it is left out.
  globalThis.SailingWorld??=W;require('../assets/outer-towns')(globalThis);
  for(const id of ['lyo-by','avernako-by','bjorno-by','svendborgvej-1'])assert.ok(IslandTowns.some(t=>t.id===id),id);
  for(const town of IslandTowns){
    // The villages on the two grown islands are whole; elsewhere there are only
    // the houses the quarter map has room for.
    if(['lyo-by','avernako-by'].includes(town.id))assert.ok(town.houses.length>=40,town.id+' has '+town.houses.length);
    else assert.ok(town.houses.length>0,town.id);
    for(const [id,,,,,x,y] of town.houses)assert.ok(W.sample(x,y).distance<0,id+' stands ashore');
  }
});

test('Avernakø Havn has its marina in full size where the map data has it',()=>{
  const p=port('avernako-havn');
  assert.equal(p.scale,1);
  const dock=id=>p.docks.find(d=>d[0]===id);
  // The two rubble moles, the three jetties and the ferry's pier with its dolphins.
  for(const id of [264780688,264780689,93193543,93193478,93193428,170393258,619763887,619763888])assert.ok(dock(id),'dock '+id);
  const long=id=>{const xs=dock(id)[2].map(q=>q[0]),ys=dock(id)[2].map(q=>q[1]);return Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));};
  assert.ok(long(264780689)>100&&long(93193478)>90,'a metre of the harbour is a metre in the game');
  for(const id of [93978018,93978412,93978263,448846329,1558472813])assert.ok(p.buildings.some(b=>b[0]===id),'house '+id);
  // Houses stand ashore, boats lie afloat and clear of one another.
  for(const b of p.buildings)assert.ok(W.sample(p.cx+b[5],p.cy+b[6]).distance<0,b[0]+' stands ashore');
  assert.ok(p.boats.length>=25,'boats '+p.boats.length);
  for(const [i,[x,y]] of p.boats.entries()){
    assert.ok(W.heightAt(p.cx+x,p.cy+y)<-1.5,'boat '+i+' afloat');
    for(const [u,v] of p.boats.slice(i+1))assert.ok(Math.hypot(x-u,y-v)>3,'boats apart');
  }
  // The way in between the mole heads is open water, and so are the buoys off it.
  for(const [x,y] of [[281,-1465],[310,-1459],[349,-1447]])assert.ok(W.heightAt(x,y)<-1.5,x+', '+y);
  for(const id of [1815255317,865381652]){const [,x,y]=chart.marks.find(m=>m[0]===id);assert.ok(W.heightAt(x,y)<-1.5,'buoy '+id);}
});

test('the close detail is built square by square and only around the player',()=>{
  require('../assets/harbour-close');
  const written=()=>{let n=0;const add=()=>n++;return {face:add,box:add,spar:add,moor(){},mesh:()=>({visible:true,parts:n})};};
  const window_=(x,z)=>({from:[x,2,z],to:[x+2.4,2,z],top:4.9,cell:1});
  const near=globalThis.TackHarbourClose.plan({openings:[window_(0,0),window_(300,0)],roofs:[],quays:[],boats:[],bollards:[],writer:written}),meshes=[],group={add:m=>meshes.push(m)};
  near.show(group,0,0,false);
  assert.equal(meshes.length,0,'nothing is built while it is switched off');
  near.show(group,0,0,true);
  assert.equal(meshes.length,1,'only the square by the player');
  assert.ok(meshes[0].parts>10);
  near.show(group,300,0,true);
  assert.deepEqual(meshes.map(m=>m.visible),[false,true]);
});
