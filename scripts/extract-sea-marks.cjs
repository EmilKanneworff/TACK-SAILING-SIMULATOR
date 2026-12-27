'use strict';
// node scripts/extract-sea-marks.cjs sea.json
// sea.json is Overpass JSON for the game area:
//  [out:json];(node["seamark:type"~"^(buoy|beacon)_"](54.99,10.09,55.11,10.37);
//  way["natural"~"^(reef|shoal)$"](54.99,10.09,55.11,10.37););out body geom;
// Adds what assets/sea-chart.js lacks: floating marks, beacons on land and
// mapped reefs and shoals. Nothing already charted is moved.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),chartFile=path.join(root,'assets/sea-chart.js');
const scope={};
for(const name of ['archipelago','sea-chart','archipelago-relief','simulation/terrain'])require(path.join(root,'assets',name+'.js'))(scope);
const map=scope.ArchipelagoData,bounds=scope.SailingWorld.bounds,chart=scope.SeaChart;
const elements=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).elements;
const game=(p,d=2)=>{const q=map.fromLatLon(p.lat,p.lon);return [+q.x.toFixed(d),+q.y.toFixed(d)];};
const inArea=([x,y])=>x>=bounds.minX&&x<=bounds.maxX&&y>=bounds.minY&&y<=bounds.maxY;
const charted=new Set([...chart.marks,...chart.shoreMarks||[],...chart.ports.flatMap(p=>p.beacons||[])].map(m=>m[0]));
const shoreMarks=[...chart.shoreMarks||[]];
for(const e of elements){
 const t=e.tags||{},type=t['seamark:type']||'';
 if(e.type!=='node'||charted.has(e.id)||!/^(buoy|beacon)_/.test(type))continue;
 const at=game(e);
 if(!inArea(at)){console.error('outside the game area',e.id,type,at);continue;}
 const kind=type.slice(type.indexOf('_')+1),category=t['seamark:'+type+':category'];
 const shape=t['seamark:topmark:shape']||'';
 // The two kinds found ashore: cable beacons and leading beacons.
 const look=category==='cable'?(shape.includes('rhombus')?'cable-rhombus':'cable-ball'):
  category==='leading'?(shape.includes('down')?'lead-rear':'lead-front'):null;
 if(look&&scope.SailingWorld.heightAt(...at)>0)shoreMarks.push([e.id,...at,look]);
 else if(kind==='lateral'&&['port','starboard'].includes(category))chart.marks.push([e.id,...at,category]);
 else console.error('not added',e.id,type,category);
}
// OpenStreetMap gives no depths. These are assumed depths in metres: a named
// bank can be crossed by a light boat, a reef is nearly awash.
const depthOf=(name,kind)=>name?1.5:kind==='reef'?.3:.6;
const hazards=elements.filter(e=>e.type==='way'&&/^(reef|shoal)$/.test(e.tags?.natural)&&e.geometry).map(e=>{
 const kind=e.tags.natural,name=e.tags.name||'';
 return [e.id,name,kind,depthOf(name,kind),e.geometry.map(p=>game(p,1))];
}).filter(h=>h[4].some(inArea)).sort((a,b)=>a[0]-b[0]);
delete chart.shoreMarks;delete chart.hazards;
const source=fs.readFileSync(chartFile,'utf8'),head=source.slice(0,source.indexOf('g.SeaChart='));
const full={...chart,shoreMarks:shoreMarks.sort((a,b)=>a[0]-b[0]),hazards};
fs.writeFileSync(chartFile,head+'g.SeaChart='+JSON.stringify(full).replace(/\],\[(?=\d{7,},)/g,'],\n[')+';\n});\n');
console.error('shore marks',shoreMarks.length,'hazards',hazards.length);
