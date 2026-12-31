'use strict';
// The roads of every village on both maps: on the ground, turned up, no holes
// in the numbers, and cheap on Low. They go into the houses' mesh, so they
// add no draw call; the triangles are what is held to a limit.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const asset=name=>require(path.resolve(__dirname,'../assets',name));
const T=asset('three-r160.min.js');
function world(map){
 const g={};
 if(map==='oeresund'){
  asset('oeresund-data')(g);const data=g.TackRegionData.oeresund;g.TackRegion={id:map,data,world:data.world};
  for(const n of ['oeresund-roads','archipelago','sea-chart','archipelago-relief','simulation/terrain'])asset(n)(g);
  g.SeaChart=data.chart;g.IslandTowns=data.towns;asset('roads')(g);
 }else for(const n of ['archipelago','sea-chart','sea-depth-data','archipelago-relief','outer-map-data','outer-map','simulation/terrain','island-towns','outer-towns','road-data','roads'])asset(n)(g);
 return g;
}
for(const [map,total] of [['faaborg',{full:160000,low:20000}],['oeresund',{full:650000,low:70000}]]){
 test(`the roads of ${map} lie on the ground within their budget`,()=>{
  const g=world(map),height=g.SailingWorld.shownHeight;
  for(const lean of [false,true]){
   let triangles=0,bad=0,off=0,down=0,most=0;
   for(const town of g.IslandTowns){
    const before=triangles;
    g.TackRoads.lay(T,{face(p){
     triangles+=p.length-2;
     for(const [x,y,z] of p){
      if(![x,y,z].every(Number.isFinite)){bad++;continue;}
      // Every corner lies on the ground, a few centimetres up.
      const above=y-height(x,-z);if(above<.02||above>.3)off++;
     }
     // As the houses' mesh cuts a face: a fan from its first corner.
     for(let i=2;i<p.length;i++){const a=p[0],b=p[i-1],c=p[i];if((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<-1e-4)down++;}
    }},g.TackRoads.of(town),town.houses,height,lean);
    most=Math.max(most,triangles-before);
   }
   assert.equal(bad,0);assert.equal(off,0);assert.equal(down,0);
   assert.ok(triangles>1000,'roads are drawn');
   assert.ok(triangles<(lean?total.low:total.full),`${triangles} triangles`);
   assert.ok(most<(lean?3000:22000),`${most} triangles in one village`);
  }
 });
}
test('every village road has a width, a sort and whole numbers',()=>{
 for(const map of ['faaborg','oeresund']){
  const data=world(map).TackRoadData[map];
  for(const [id,{roads,paved}] of Object.entries(data.towns)){
   for(const [width,kind,walk,...line] of roads){
    assert.ok(width>=1.5&&width<=9,id+' width '+width);assert.ok([0,1,2].includes(kind)&&[0,1,2,3].includes(walk),id);
    assert.ok(line.length>=4&&line.length%2===0&&line.every(Number.isFinite),id);
   }
   for(const ring of paved)assert.ok(ring.length>=6&&ring.every(Number.isFinite),id);
  }
 }
});
