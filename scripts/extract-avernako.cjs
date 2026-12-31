'use strict';
// node scripts/extract-avernako.cjs avernako-osm.json
// The marina of Avernakø in full size, as Faaborg's harbours are drawn: moles,
// pontoons and berths from OpenStreetMap, the houses round them placed by hand
// after GeoDanmark's footprints and the vertical photograph of 2025. The ferry
// pier, its berth and whatever else the chart holds for the harbour are kept. Run it again after extract-harbours.cjs.
// Overpass query: way[building], way[man_made] and node["seamark:type"] in
// 55.000,10.230,55.055,10.340 with "out body geom".
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),chartFile=path.join(root,'assets/sea-chart.js');
const elements=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).elements;
const scope={};require(chartFile)(scope);
const chart=scope.SeaChart,port=chart.ports.find(p=>p.id==='avernako-havn');
const round=(n,d=2)=>+n.toFixed(d),hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
const metric=p=>[(p.lon-10.2402)*63703.5624,(p.lat-55.09265)*111325];
// The root of the western mole is where it was on the quarter-scale map. From
// there a metre of the harbour is a metre in the game.
const AT=[191.4,-1473.8],FROM=[765.8,-5895.3];
const game=([x,y])=>[AT[0]+x-FROM[0],AT[1]+y-FROM[1]];
const CENTRE=[215,-1495],RADIUS=150;
const local=([x,y])=>[round(x-CENTRE[0]),round(y-CENTRE[1])];
const way=id=>elements.find(e=>e.type==='way'&&e.id===id).geometry.map(metric).map(game);
const segment=([x,y],[a,b],[u,v])=>{const dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return [Math.hypot(x-a-t*dx,y-b-t*dy),a+t*dx,b+t*dy];};

// Docks: [id, stone, path, width, closed]. The two moles are rubble, mapped as
// outlines; the three jetties are planks.
const flat=p=>p.map(q=>q.map(v=>round(v)));
const marina=[[264780688,1],[264780689,1],[93193543,0,2.2],[93193478,0,2.4],[93193428,0,2]].map(([id,stone,width])=>
 stone?[id,1,flat(way(id)),.3,1]:[id,0,flat(way(id)),width]);
const ferry=port.docks.filter(d=>[170393258,619763887,619763888].includes(d[0])).map(([id,stone,p])=>[id,stone,p,.3,1]);
port.docks=[...marina,...ferry];

// Boats and the piles off their outer ends, from the mapped berths.
const world={};for(const name of ['archipelago','archipelago-relief','simulation/terrain'])require(path.join(root,'assets',name+'.js'))(world);
const W=world.SailingWorld;
const planks=marina.filter(d=>!d[1]),boats=[],piles=[];
const clearOfDocks=(p,room)=>marina.every(([,stone,line])=>line.slice(1).every((q,i)=>segment(p,line[i],q)[0]>room));
const berths=elements.filter(e=>e.type==='node'&&e.tags?.['seamark:type']==='mooring').sort((a,b)=>a.id-b.id).map(e=>game(metric(e)));
berths.forEach((p,n)=>{
 let near=[Infinity];
 for(const [,,line] of planks)for(let i=1;i<line.length;i++){const s=segment(p,line[i-1],line[i]);if(s[0]<near[0])near=s;}
 if(near[0]>14||near[0]<.4)return;
 const u=(p[0]-near[1])/near[0],v=(p[1]-near[2])/near[0],length=round(6.2+3.6*hash(n+.3),1),off=1.6+length/2;
 const x=near[1]+u*off,y=near[2]+v*off,end=[near[1]+u*(off+length/2+1.1),near[2]+v*(off+length/2+1.1)];
 const pile=[end[0]-v*1.7,end[1]+u*1.7];
 if(clearOfDocks(pile,1.2)&&!piles.some(q=>Math.hypot(q[0]-pile[0],q[1]-pile[1])<1.6))piles.push(pile);
 // About every other berth is empty out of the high season.
 if(hash(n+.7)<.2||W.heightAt(x,y)>-1.8||!clearOfDocks([x,y],2)||!clearOfDocks(end,.7)||boats.some(b=>Math.hypot(b[0]-x,b[1]-y)<3.1))return;
 const bow=Math.atan2(v,u)+(hash(n+.9)<.5?Math.PI:0);
 boats.push([x,y,Math.round(bow*180/Math.PI),length,hash(n+.1)<.68?0:1]);
});
port.boats=boats.map(([x,y,...rest])=>[...local([x,y]),...rest]);
port.piles=piles.map(local);

// [id, wall, roof, eaves dm, angle, x, y, width, depth, ... wings]. Walls:
// 2 white, 5 red timber. Roofs: 0 tiles, 5 black seam.
const house=(id,wall,roof,eaves,angle,...parts)=>[id,wall,roof,eaves,angle,...parts.flatMap(([x,y,w,d])=>[...local([x,y]),w,d])];
port.buildings=[
 // The red house with two tiled gables, and the café with its solar panels.
 house(93978018,5,0,27,-1.06,[129.8,-1497.5,9.5,5.6],[134.7,-1500.2,9.5,5.6]),
 house(93978412,5,5,29,-.68,[143,-1514.6,11.7,6.4],[147,-1509.1,5.5,4.6]),
 // Sheds west of the road from the ramp.
 house(93978263,5,0,24,-.63,[86.7,-1473.8,5.7,3.9]),
 house(448846329,5,5,23,-1.02,[89.3,-1483,8.9,5.2]),
 house(448846332,5,5,22,.51,[94.2,-1490.8,4.8,3]),
 // Three small huts for those sleeping ashore, and the red toilet house.
 house(1558472813,6,5,17,.65,[186.3,-1508.4,3.6,3.5]),
 house(1558472814,6,5,17,.65,[191.7,-1516.1,3.6,3.6]),
 house(1558472815,6,5,17,.65,[199,-1525.8,3.6,3.6]),
 house(1558472816,5,5,21,.78,[200.8,-1511,2.4,1.8])
];
port.town=[];
port.houses=[];
const roadTo=(width,...p)=>[width,...p.flatMap(local)];
port.roads=[
 // The road from the ramp inland.
 roadTo(5.5,[170.8,-1470],[170.3,-1474],[172,-1482],[174,-1486],[177,-1491],[180,-1497],[190,-1511],[197,-1526],[205,-1545],[216,-1572]),
 // Gravel to the moles and past the huts.
 roadTo(2.6,[172,-1481],[184,-1480],[194,-1481],[203,-1488],[213,-1497],[226,-1509],[238,-1522]),
 roadTo(2.6,[180,-1497],[196,-1498],[213,-1497])
];
port.parking=[[[165,-1475],[171,-1476],[176,-1492],[170,-1494]].flatMap(local)];
const area=(kind,...p)=>[kind,...p.flatMap(local)];
// Gravel and sand: the harbour ground, and the beach at the head of the basin.
port.areas=[
 area(2,[172,-1477],[191,-1474],[205,-1485],[216,-1496],[233,-1512],[247,-1531],[246,-1542],[232,-1536],[214,-1520],[196,-1516],[180,-1500]),
 area(1,[158,-1466],[171,-1469],[176,-1475],[170,-1484],[156,-1478]),
 // West of the road: the café's yard, the sheds' gravel and the beach.
 area(2,[170,-1498],[141,-1534],[134,-1528],[117,-1498],[135,-1488]),
 area(1,[118,-1504],[107,-1506],[78,-1476],[70,-1455],[97,-1451],[105,-1459],[123,-1464],[118,-1487]),
 area(2,[172,-1483],[149,-1490],[118,-1487],[121,-1477],[150,-1482],[171,-1479])
];
Object.assign(port,{scale:1,cx:CENTRE[0],cy:CENTRE[1],radius:RADIUS,deck:1.25,over:true});

// The two buoys off the entrance and the leading line go round the new moles.
const BUOYS={1815255317:[383,-1436],865381652:[318,-1352]};
for(const mark of chart.marks)if(BUOYS[mark[0]])[mark[1],mark[2]]=BUOYS[mark[0]];
for(const route of chart.routes)if(route[0]===1204826417){
 const out=route[2].findIndex(([x,y])=>x>340&&y>-1350);
 route[2]=[[250,-1482],[281,-1465],[310,-1459],[334,-1460],[349,-1447],[368,-1428],...route[2].slice(out)];
}
fs.writeFileSync(chartFile,'/* © OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright\n * Local game coordinates. Generated by scripts/extract-harbours.cjs. */\n'
 +'(function(install){if(typeof module!=="undefined"&&module.exports)module.exports=install;else install(globalThis);})(function(g){\n'
 +'g.SeaChart='+JSON.stringify(chart).replace(/\],\[(?=\d{7,},)/g,'],\n[')+';\n});\n');
console.error('boats',port.boats.length,'piles',port.piles.length);

// The village behind it: roof colours measured on Dataforsyningen's photographs
// of 2025, and the tree groups and hedges of GeoDanmark (CC BY 4.0). Roofs as
// in harbour-model.js: 0 tiles, 1 slate, 3 grey sheet, 6 black tiles.
const townFile=path.join(root,'assets/island-towns.js'),towns={};require(townFile)(towns);
const survey=require('./avernako-village.json');
const village=towns.IslandTowns.find(t=>t.id==='avernako-by');
const rooms=village.houses.flatMap(h=>{const r=[];for(let k=5;k<h.length;k+=4)r.push([h[k],h[k+1],Math.hypot(h[k+2],h[k+3])/2]);return r;});
const clear=([x,y],room)=>W.sample(x,y).distance<-4&&!rooms.some(([u,v,q])=>Math.hypot(x-u,y-v)<q*.8+room)
 &&!village.roads.some(([width,,...p])=>{for(let k=2;k<p.length;k+=2)if(segment([x,y],[p[k-2],p[k-1]],[p[k],p[k+1]])[0]<width/2+room)return true;return false;});
for(const h of village.houses){const roof=survey.roofs[h[0]];if(roof!==undefined)h[2]=roof+(h[2]>=10?10:0);}
// Trees and hedges from an earlier run are told apart by their count.
village.trees.length=village.mappedTrees??village.trees.length;village.mappedTrees=village.trees.length;
village.hedges.length=village.mappedHedges??village.hedges.length;village.mappedHedges=village.hedges.length;
for(const [n,p] of survey.trees.entries()){
 const r=round(2+1.8*hash(n+.4),1);
 if(clear(p,r*.7)&&!village.trees.some(([u,v])=>Math.hypot(p[0]-u,p[1]-v)<3.5))village.trees.push([round(p[0],1),round(p[1],1),r]);
}
for(const line of survey.hedges){
 let run=[];
 for(let k=0;k<line.length;k+=2){
  if(clear([line[k],line[k+1]],.6))run.push(line[k],line[k+1]);
  else{if(run.length>2)village.hedges.push(run);run=[];}
 }
 if(run.length>2)village.hedges.push(run);
}
const header=fs.readFileSync(townFile,'utf8').split('g.IslandTowns=')[0];
fs.writeFileSync(townFile,header+'g.IslandTowns='+JSON.stringify(towns.IslandTowns).replace(/\],\[(?=\d{7,},)/g,'],\n[')+';\n});\n');
console.error('village trees',village.trees.length,'hedges',village.hedges.length);
