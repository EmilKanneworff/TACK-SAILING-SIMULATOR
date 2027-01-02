'use strict';
// node scripts/extract-night-lights.cjs lights.json
// lights.json is Overpass JSON of every lit seamark round the game area:
//  [out:json];(nwr[~"^seamark:light(:[0-9]+)?:(character|colour)$"~"."](54.80,9.90,55.25,10.80););out center;
// © OpenStreetMap contributors, ODbL. Writes assets/night-lights-data.js.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),scope={};
for(const name of ['archipelago','sea-chart','archipelago-relief','simulation/terrain'])require(path.join(root,'assets',name+'.js'))(scope);
const map=scope.ArchipelagoData,bounds=scope.SailingWorld.bounds,chart=scope.SeaChart;
const drawn=new Map([...chart.marks,...chart.shoreMarks||[],...chart.ports.flatMap(p=>p.beacons||[])].map(m=>[m[0],[m[1],m[2]]]));
const COLOURS={white:'w',red:'r',green:'g',yellow:'y',amber:'y',orange:'y',blue:'b'};
const out=[];
for(const e of JSON.parse(fs.readFileSync(process.argv[2],'utf8')).elements){
 const t=e.tags||{},at=e.lat!=null?e:e.center;if(!at)continue;
 const q=map.fromLatLon(at.lat,at.lon),[x,y]=drawn.get(e.id)||[+q.x.toFixed(1),+q.y.toFixed(1)];
 if(x<bounds.minX||x>bounds.maxX||y<bounds.minY||y>bounds.maxY)continue;
 const buoy=/^buoy/.test(t['seamark:type']),lamps=[];
 // A single light is written without a number, several with 1, 2, 3.
 for(const n of ['',...Array.from({length:12},(_,i)=>(i+1)+':')]){
  const of=k=>t['seamark:light:'+n+k];
  if(!of('colour')&&!of('character'))continue;
  const sector=of('sector_start')!=null&&of('sector_end')!=null?[+of('sector_start'),+of('sector_end')]:null;
  for(const colour of (of('colour')||'white').split(';'))if(COLOURS[colour.trim()])
   lamps.push([COLOURS[colour.trim()],of('character')||'F',of('group')||'',+of('period')||0,+of('height')||(buoy?2.5:5),+of('range')||(buoy?2:4),...sector||[]]);
 }
 if(lamps.length)out.push([e.id,x,y,lamps]);
}
out.sort((a,b)=>a[0]-b[0]);
fs.writeFileSync(path.join(root,'assets/night-lights-data.js'),
 '/* Lit seamarks and lighthouses with their real characteristics. © OpenStreetMap\n * contributors, ODbL (seamark:light tags). Made by scripts/extract-night-lights.cjs.\n * [OSM id, x, y, [[colour, character, group, period s, height m, range M, sector from, sector to]]] */\n(function(g){g.TackNightLightsData='+
 JSON.stringify(out).replace(/\],\[(?=\d{7,},)/g,'],\n[')+';})(typeof globalThis!==\'undefined\'?globalThis:this);\n');
console.error('lit marks',out.length,'lamps',out.reduce((n,m)=>n+m[3].length,0),'matched to the chart',out.filter(m=>drawn.has(m[0])).length);
