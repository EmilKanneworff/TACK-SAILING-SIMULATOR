// The sea round the first map: the islands lie where they are, the first map is
// as it was, and what was added stays small.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const load=names=>{const g={};for(const name of names)require('../assets/'+name)(g);return g;};
const FIRST=['simulation/boats','archipelago','sea-chart','sea-depth-data','archipelago-relief','simulation/terrain'];
const BOTH=['simulation/boats','archipelago','sea-chart','sea-depth-data','archipelago-relief','outer-map-data','outer-map','simulation/terrain'];
const first=load(FIRST),world=load(BOTH);
const at=(g,lat,lon)=>{const p=g.ArchipelagoData.fromLatLon(lat,lon);return g.SailingWorld.sample(p.x,p.y);};

test('the new islands and coasts are land at their real places',()=>{
  for(const [name,lat,lon,id] of [['Drejø By',54.970,10.420,'drejoe'],['Skarø',55.008,10.470,'skaroe'],['Hjortø',54.9635,10.4881,'hjortoe'],
    ['Haven på Ærø',54.956,10.224,'aeroe'],['Søby',54.939,10.256,'aeroe'],['Bøjden',55.1038,10.1052,'fyn'],['Vester Skerninge',55.073,10.451,'fyn']]){
    const sample=at(world,lat,lon);
    assert.ok(sample.height>0,name+' is at '+sample.height.toFixed(1));assert.equal(sample.island,id,name);
  }
  for(const [name,lat,lon] of [['between Ærø and Lyø',54.99,10.19],['south of Drejø',54.955,10.40],['off Skjoldnæs',54.978,10.205]])
    assert.ok(at(world,lat,lon).height<-3,name+' is open water');
});

test('the chart reaches the new coasts and names them',()=>{
  const b=world.SailingWorld.bounds;
  for(const [lat,lon] of [[54.9427,10.2587],[54.970,10.437],[55.1065,10.097],[55.069,10.50]]){
    const p=world.ArchipelagoData.fromLatLon(lat,lon);
    assert.ok(p.x>b.minX&&p.x<b.maxX&&p.y>b.minY&&p.y<b.maxY);
  }
  for(const name of ['Skjoldnæs Fyr','Drejø By','Søby'])assert.ok(world.SailingWorld.LANDMARKS.some(m=>m.name===name),name);
  for(const id of ['drejoe-havn','soeby-havn','boejden-faerge','skaroe-havn'])assert.ok(world.SeaChart.ports.some(p=>p.id===id),id);
});

test('the first map lies as it did',()=>{
  for(const [lat,lon] of [[55.0945,10.2425],[55.0697,10.2111],[55.066,10.251],[55.045,10.155],[55.030,10.275],[55.06,10.30],[55.08,10.24]]){
    const a=at(first,lat,lon),b=at(world,lat,lon);
    assert.ok(Math.abs(a.height-b.height)<.001,lat+' '+lon+': '+a.height+' and '+b.height);
  }
  const fyn=g=>g.ArchipelagoData.lands.find(l=>l.id==='fyn');
  const quays=g=>fyn(g).quays.map(([from,to])=>[fyn(g).points[from],fyn(g).points[to]]);
  assert.deepEqual(quays(world),quays(first));
  assert.deepEqual(fyn(world).stones.points,fyn(first).whole.points);
});

test('what was added stays within its budget',()=>{
  const size=name=>fs.statSync(path.join(__dirname,'../assets',name+'.js')).size;
  assert.ok(size('outer-map-data')<350e3&&size('outer-towns')<250e3);
  const corners=world.ArchipelagoData.lands.reduce((n,l)=>n+l.points.length,0)-first.ArchipelagoData.lands.reduce((n,l)=>n+l.points.length,0);
  assert.ok(corners<1200,corners+' corners added to the coasts');
  const towns={IslandTowns:[]};require('../assets/outer-towns')(towns);
  assert.ok(towns.IslandTowns.reduce((n,t)=>n+t.houses.length,0)<700);
});
