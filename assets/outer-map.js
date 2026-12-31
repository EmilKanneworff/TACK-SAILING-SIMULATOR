/* The sea round the first map: more islands, Ærø's north coast and Fyn's coasts
 * out to Bøjden and Rantzausminde. It only adds to the first map: what lay
 * there lies as before, and the grids of wind, shelter and near depth keep
 * their reach. Data in outer-map-data.js. World x=east, y=north. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const map=g.ArchipelagoData,data=g.OuterMapData;
if(!map||!data||map.outerBounds)return;
const point=([x,y])=>({x,y}),east=data.fyn.east.map(point),west=data.fyn.west.map(point);
// Fyn's outline ran east to (2475,875), west along the top and down again. The
// two corners at the top give way to the real coasts east and west.
function wider(land){
 const points=[land.points[0],...east,...west,...land.points.slice(3)],added=points.length-land.points.length;
 const move=list=>list?.map(([from,to,...rest])=>[from+(from>2?added:0),to+(to>2?added:0),...rest]);
 return {points,added,quays:move(land.quays),banks:move(land.banks)};
}
const at=map.lands.findIndex(l=>l.id==='fyn');
if(at>=0){
 const fyn=map.lands[at],whole=fyn.whole||fyn,out=wider(fyn),all=wider(whole);
 const chart=fyn.chartCoast&&[...data.fyn.chartEast.map(point),...fyn.chartCoast,...data.fyn.chartWest.map(point)];
 const shared={points:all.points,quays:all.quays,open:whole.open?.map(([a,b])=>[a+(a>2?all.points.length-whole.points.length:0),b+(b>2?all.points.length-whole.points.length:0)])};
 // The stones along Fyn's shore are laid out by its outline, so they keep the old one.
 const stones={points:whole.points};
 // `added` says how far the old corners have moved along the list.
 map.lands[at]={...fyn,points:out.points,added:out.added,quays:out.quays,banks:out.banks,chartCoast:chart,whole:fyn.whole&&shared,stones};
 const quarter=map.lands.find(l=>l.id==='faaborg-havnekvarter');
 if(quarter){quarter.whole=map.lands[at].whole;quarter.stones=stones;}
}
for(const land of data.lands)map.lands.push({id:land.id,name:land.name,hill:land.hill,forest:land.forest,outer:true,points:land.points.map(point)});
const {box}=data;
map.outerBounds=box;
map.bounds={minX:Math.min(map.bounds.minX,box.minX),maxX:Math.max(map.bounds.maxX,box.maxX),minY:Math.min(map.bounds.minY,box.minY),maxY:Math.max(map.bounds.maxY,box.maxY)};
map.landmarks=[...map.landmarks,...data.landmarks];
// Names that stand on the sea chart only, at OpenStreetMap's place nodes.
for(const [name,lat,lon] of [['Millinge',55.13042,10.21578],['Svanninge',55.12523,10.22975],['Diernæs',55.10613,10.29222],
  ['Bjerne',55.10033,10.18365],['Kaleko',55.10102,10.26779],['Pejrup',55.09470,10.34953],['Bådsted',55.04984,10.15755],
  ['Åstrup',55.07915,10.34182],['Vester Åby',55.08521,10.37758]])
 map.landmarks.push({name,kind:'name',...map.fromLatLon(lat,lon)});

// Heights beyond the first relief, on a grid of 80 real metres.
const near=g.ArchipelagoRelief;
if(near){
 const {minX,minY,step,width,height}=data.relief,cells=atob(data.relief.data);
 g.ArchipelagoRelief={sample(x,y){
  const p=map.terrainMetric(x,y);
  if(p.x>=-8700&&p.x<10090&&p.y>=-10200&&p.y<3590)return near.sample(x,y);
  const u=(p.x-minX)/step,v=(p.y-minY)/step;
  if(u<0||v<0||u>=width-1||v>=height-1)return 0;
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*width+i;
  return .5*((cells.charCodeAt(k)*(1-a)+cells.charCodeAt(k+1)*a)*(1-b)+(cells.charCodeAt(k+width)*(1-a)+cells.charCodeAt(k+width+1)*a)*b);
 }};
}
const chart=g.SeaChart;
if(chart){
 const have=new Set(chart.ports.map(p=>p.id));
 chart.ports.push(...data.ports.filter(p=>!have.has(p.id)));
 chart.marks.push(...data.marks);
 // The lakes, in real metres from the map origin.
 chart.lakes=(data.lakes||[]).map(steps=>{let x=0,y=0;return Array.from({length:steps.length/2},(_,i)=>({x:x+=steps[i*2],y:y+=steps[i*2+1]}));});
}
});
