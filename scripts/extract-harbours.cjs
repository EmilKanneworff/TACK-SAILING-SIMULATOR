'use strict';
// node scripts/extract-harbours.cjs faaborg.json dyreborg.json bjorno.json quarter-chart.js
// The first three files are Overpass JSON ("out body geom") around each port:
// buildings, man_made, natural=coastline, highway, parking and ferry routes.
// The fourth is the quarter-scale chart with seamarks and the small island
// ports: git show 02b297b:assets/sea-chart.js > quarter-chart.js
// Rewrites the shore inside the 1:1 zones of assets/archipelago.js and all
// of assets/sea-chart.js. Running it twice gives the same files.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),files=process.argv.slice(2);
const mapFile=path.join(root,'assets/archipelago.js'),chartFile=path.join(root,'assets/sea-chart.js');
const install=file=>{delete require.cache[require.resolve(file)];return require(file);};
const loadMap=()=>{const scope={};install(mapFile)(scope);return scope.ArchipelagoData;};
let map=loadMap();
const {origin,fromMetric}=map,quarter=map.horizontalScale,round=(n,d=1)=>+n.toFixed(d);
const metric=p=>[(p.lon-origin.lon)*63703.5624,(p.lat-origin.lat)*111325];
const game=([x,y],d=1)=>{const p=fromMetric(x,y);return [round(p.x,d),round(p.y,d)];};
const hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
const segmentDistance=([x,y],[a,b],[u,v])=>{
 const dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(x-a-t*dx,y-b-t*dy);
};
const lineDistance=(p,line)=>Math.min(...line.slice(1).map((q,i)=>segmentDistance(p,line[i],q)));
function simplify(points,tolerance){
 if(points.length<3)return points;
 let far=0,index=0;
 for(let i=1;i<points.length-1;i++){
  const d=segmentDistance(points[i],points[0],points.at(-1));
  if(d>far){far=d;index=i;}
 }
 if(far<=tolerance)return [points[0],points.at(-1)];
 return [...simplify(points.slice(0,index+1),tolerance).slice(0,-1),...simplify(points.slice(index),tolerance)];
}

// What the footprints do not record: quay stretches, berths and appearance.
// Coordinates are real metres east and north of the map origin.
const PORTS=[
 {id:'faaborg-havn',land:'fyn',
  quays:[[[-191,104],[121,5]],[[131,109],[190,37]]],
  berth:{quay:[-42.1,181.4],heading:64.8},route:25844837,
  moorings:[[27144321,3],[27144323,3],[65410442,3],[65407695,1],[544385976,1]],
  alongside:[[[24,109],[-10,80],11],[[-14,77],[-46,50],12],[[-164,96],[-128,65],10]],town:85,
  marina:[379785890,379785892,65403955,379785896,65403959,65403948,65403949,65403946,379780169,379780171,379780173,221136349,379793104,379793105]},
 {id:'dyreborg-havn',land:'fyn',
  quays:[[[-1489,-2343],[-1414,-2304]]],
  berth:{quay:[-1475.55,-2342.95],heading:20},
  route:[[-1474,-2340],[-1469,-2338],[-1455,-2338],[-1440,-2341],[-1430.5,-2348],[-1427.5,-2353.6],[-1432,-2368],[-1429,-2420],[-1400,-2500]],
  moorings:[[69354515,3],[69354510,1],[[[-1426.5,-2305],[-1413,-2338]],2],[[[-1473,-2321],[-1443,-2305.5]],2]],
  alongside:[[[-1465,-2361],[-1447,-2354],9]],town:34},
 {id:'bjorno-havn',land:'bjorno',
  quays:[[[747,-2838],[708.5,-2825]]],
  berth:{quay:[736.2,-2798.6],heading:106},route:25844837,
  moorings:[],alongside:[[[728.5,-2814],[719.5,-2823],8]],town:20,first:[195733089,195733064,1155021568,195733105,195733095,195733092,195733103,195733071]}
];
// Palette numbers are defined in assets/harbours.js. Eaves are metres.
// Appearance follows photographs and is approximate; footprints are mapped.
// [wall, eaves in metres, roof]. Eaves of the harbour fronts were measured on
// open aerial photographs calibrated against these footprints (about 1 m).
const LOOKS={
 // Faaborg: sheds on the peninsula, dark timber houses, Det Hvide Pakhus.
 287557308:[5,3.6,3],287557307:[5,3.2,1],376425860:[6,6.4,5],376425861:[6,6.4,5],376425859:[2,4,1],
 376425862:[11,6,1],376425863:[11,6,1],376425858:[2,3.5,1],586255401:[2,3.4,1],379780897:[12,6.2,0],
 586253904:[2,2.6,2],586257241:[2,2.6,2],
 // Old seed store (Øhavsmuseet), smokehouse and the western yard.
 692533336:[4,5.2,1],369928415:[5,2.8,1],379780176:[5,4,3],379780195:[5,3.6,3],379780177:[5,3.2,1],
 379780196:[4,5.6,1],379780898:[5,2.8,1],1363037121:[7,3,1],586256846:[5,3,0],
 544385970:[5,4.2,1],544385969:[10,4.6,0],544385977:[8,3.2,2],379780182:[7,3.6,2],
 586257918:[13,5.4,0],586257579:[2,3.6,0],586259488:[2,3.4,0],
 586257465:[1,6,0],586254458:[1,6,0],586256107:[1,3,0],379793693:[2,7,2],379793694:[2,7,1],586254782:[0,14,9],
 // Dyreborg: boathouses, winch house, kiosk and the first row of houses.
 1264103396:[5,2.7,1],197795087:[4,2.7,0],1264103395:[5,2.3,1],379797021:[4,2.3,0],197795095:[7,2.4,3],
 197793752:[5,2.7,1],379797132:[5,2.5,1],379797135:[14,2.3,1],
 197777814:[2,3.6,0],197777818:[13,2.7,4],197777812:[13,2.7,4],1264103384:[13,2.7,4],197777826:[2,3.4,0],
 446068769:[2,3.4,0],197777822:[2,2.8,4],197777810:[13,3,0],197777816:[2,3,0],197777820:[2,3,1],
 // Bjørnø: the white house, the farm and its neighbours above the quay.
 195733105:[1,3.2,0],195733092:[2,3,1],195733103:[2,3,1],195733071:[4,3.2,0],195733110:[2,3.2,1],
 195733089:[2,3.4,0],195733064:[2,3.4,1],195733095:[2,3.2,0],1155021568:[2,2.8,1]
};
// Fronts inside the merged town blocks: outline from..to, depth, then
// [width, wall, eaves, roof] per house from left to right seen from inside.
// Larger vessels with a fixed place, and ground cover that is not mapped.
// Both are read from the same photographs. Coordinates from the zone centre.
// Vessel: x, y, bearing, length, type (2 schooner, 5 tug, 6 workboat).
const VESSELS={'faaborg-havn':[[-39.3,5.9,-15,29,2],[-108.1,-59.5,-40,18,5],[-22.9,-73.3,40.5,23,6]]};
// Ground: 0 grass, 1 sett paving, 2 sand.
const GROUND={
 'faaborg-havn':[[0,-13,37,2,31,11,13,1,10,-23,17],[0,15,19,14,6,36,0,40,8],[0,-157,155,-109,232,-92,231,-92,209,-112,190,-105,163,-136,148],
  [0,-71,-90,-72,-97,-41,-105,-40,-101],[1,24,118,60,84,52,60,34,72,12,98]],
 'dyreborg-havn':[[0,-62,38,-20,56,20,72,8,46,-18,30],[0,60,42,105,66,112,30,78,14,62,20],[2,66,16,76,20,104,34,108,24,74,6]],
 'bjorno-havn':[[0,-30,-66,-12,-34,-22,-52,-50,-92,-64,-84],[0,-60,-92,-90,-96,-86,-112,-52,-104],[2,-14,-26,-9,-62,2,-96,-6,-97,-20,-60,-24,-30]]
};
const ROWS=[
 {from:[-19.5,288.1],to:[9.1,256.1],depth:9,houses:[[15.2,1,4.2,0],[10.6,0,6.2,0],[8.8,9,6.2,0],[8.3,0,6.2,0]]},
 {from:[31.5,239.4],to:[53.4,229],depth:9.6,houses:[[11.4,2,8.4,0],[7.1,3,9,0],[5.7,1,9,0]]},
 {from:[67.4,196],to:[101.8,187.5],depth:11,houses:[[13.6,4,9.8,0],[21.8,0,10.6,0]]},
 {from:[101.8,187.5],to:[115,185],depth:11,houses:[[13.4,4,13,0]]},
 {from:[18.2,278.2],to:[39.8,272.9],depth:10,houses:[[22.2,13,3,0]]},
 {from:[39.8,272.9],to:[57.2,269],depth:9,houses:[[17.8,13,5.4,0]]},
 {from:[5.6,308.7],to:[19.9,305.2],depth:9,houses:[[14.7,13,6,0]]}
];
const read=file=>JSON.parse(fs.readFileSync(file,'utf8')).elements;
const layers=files.slice(0,3).map(read);
const byId=(list,id)=>list.find(e=>e.id===id&&(e.geometry||e.members));

// Replace the simplified coast inside each zone by the mapped one.
let source=fs.readFileSync(mapFile,'utf8');
const zones=PORTS.map((port,i)=>{
 const h=map.harbours.find(z=>z.id===port.id);
 return {...port,layer:layers[i],x:h.x/quarter,y:h.y/quarter,radius:h.radius,deck:h.deck};
});
const same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.25;
function detail(points,zone){
 const coast=zone.layer.filter(e=>e.tags?.natural==='coastline'&&e.geometry).map(e=>e.geometry.map(metric));
 // Join ways that share an end, so a zone can span two of them.
 for(let i=0;i<coast.length;i++)for(let j=0;j<coast.length;j++){
  if(i===j||!same(coast[i].at(-1),coast[j][0]))continue;
  coast[i]=[...coast[i],...coast[j].slice(1)];coast.splice(j,1);i=-1;break;
 }
 const near=p=>Math.hypot(p[0]-zone.x,p[1]-zone.y)<zone.radius+12;
 for(const way of coast){
  const hits=way.flatMap((p,i)=>near(p)?[i]:[]);
  if(!hits.length)continue;
  const match=(from,step)=>{
   for(let i=from;i>=0&&i<way.length;i+=step){
    const k=points.findIndex(q=>same(q,way[i]));
    if(k>=0&&!near(points[k]))return [i,k];
   }
  };
  const a=match(hits[0],-1),b=match(hits.at(-1),1);
  if(!a||!b||a[1]>=b[1])continue;
  const inside=simplify(way.slice(a[0],b[0]+1),.25).map(p=>p.map(n=>round(n)));
  const clean=inside.filter((p,i)=>!i||Math.hypot(p[0]-inside[i-1][0],p[1]-inside[i-1][1])>.5);
  return [...points.slice(0,a[1]),...clean,...points.slice(b[1]+1)];
 }
 throw Error('No coast through '+zone.id);
}
for(const id of ['fyn','bjorno']){
 const start=source.indexOf('{"id":"'+id+'"'),from=source.indexOf('points:',start)+7,to=source.indexOf(']]',from)+2;
 let points=JSON.parse(source.slice(from,to));
 const ports=zones.filter(z=>z.land===id);
 for(const zone of ports)points=detail(points,zone);
 const nearest=p=>points.reduce((best,q,i)=>Math.hypot(q[0]-p[0],q[1]-p[1])<Math.hypot(points[best][0]-p[0],points[best][1]-p[1])?i:best,0);
 const quays=ports.flatMap(z=>z.quays.map(([a,b])=>[nearest(a),nearest(b)])).sort((a,b)=>a[0]-b[0]);
 let head=source.slice(start,from).replace(/"quays":\[\[.*?\]\],/,'').replace('points:','"quays":'+JSON.stringify(quays)+',points:');
 let line=head+JSON.stringify(points),end=to;
 if(id==='fyn'){
  const mark=source.indexOf('chartCoast',to),open=source.indexOf('[[',mark),close=source.indexOf(']]',open)+2;
  // The chart runs from east to west, without the artificial inland corners.
  const [east,...shore]=points.filter(p=>p[1]<3400);
  line+=source.slice(to,open)+JSON.stringify([east,...shore.reverse()]);end=close;
 }
 source=source.slice(0,start)+line+source.slice(end);
}
fs.writeFileSync(mapFile,source);
map=loadMap();

const scope={};
for(const name of ['archipelago','archipelago-relief','simulation/terrain'])install(path.join(root,'assets',name+'.js'))(scope);
const world=scope.SailingWorld;

const segmentsOf=e=>(e.geometry?[e.geometry]:e.members.map(m=>m.geometry).filter(Boolean)).flatMap(g=>{
 const pts=g.map(metric);return pts.slice(1).map((p,i)=>[pts[i],p]);
});
// Oriented rectangles covering a footprint. A plain house is one rectangle;
// wings of an L-shaped or courtyard building get one each.
function wings(e){
 const edges=segmentsOf(e);
 const [a,b]=edges.reduce((best,s)=>Math.hypot(s[1][0]-s[0][0],s[1][1]-s[0][1])>Math.hypot(best[1][0]-best[0][0],best[1][1]-best[0][1])?s:best);
 const angle=Math.atan2(b[1]-a[1],b[0]-a[0]),c=Math.cos(angle),s=Math.sin(angle);
 const local=edges.map(pair=>pair.map(([x,y])=>[x*c+y*s,y*c-x*s]));
 const u=local.flat().map(p=>p[0]),v=local.flat().map(p=>p[1]),step=.5;
 const u0=Math.min(...u),u1=Math.max(...u),v0=Math.min(...v),v1=Math.max(...v);
 const cols=Math.max(1,Math.round((u1-u0)/step)),rows=Math.max(1,Math.round((v1-v0)/step));
 const du=(u1-u0)/cols,dv=(v1-v0)/rows,grid=new Uint8Array(cols*rows);
 let count=0;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=u0+(i+.5)*du,y=v0+(j+.5)*dv;let inside=0;
  for(const [p,q] of local)if((p[1]>y)!==(q[1]>y)&&x<(q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])inside^=1;
  grid[j*cols+i]=inside;count+=inside;
 }
 const area=count*du*dv,out=[];
 const add=(i,j,w,d)=>{
  const x=u0+(i+w/2)*du,y=v0+(j+d/2)*dv;
  out.push([x*c-y*s,x*s+y*c,w*du,d*dv]);
 };
 if(count>.83*cols*rows){add(0,0,cols,rows);return {angle,area,out};}
 for(let left=count;left>.13*count&&out.length<9;){
  // Largest rectangle under a histogram, row by row.
  const height=new Int32Array(cols+1);let best=null;
  for(let j=0;j<rows;j++){
   const stack=[];
   for(let i=0;i<=cols;i++){
    if(i<cols)height[i]=grid[j*cols+i]?height[i]+1:0;
    while(stack.length&&height[stack.at(-1)]>=(i<cols?height[i]:0)){
     const h=height[stack.pop()],from=stack.length?stack.at(-1)+1:0,w=i-from;
     if(Math.min(w*du,h*dv)>=2.4&&(!best||w*h>best[2]*best[3]))best=[from,j-h+1,w,h];
    }
    stack.push(i);
   }
  }
  if(!best)break;
  add(...best);
  for(let j=best[1];j<best[1]+best[3];j++)for(let i=best[0];i<best[0]+best[2];i++)grid[j*cols+i]=0;
  left-=best[2]*best[3];
 }
 if(!out.length)add(0,0,cols,rows);
 return {angle,area,out};
}
function look(e,area,zone){
 if(LOOKS[e.id])return LOOKS[e.id];
 const t=e.tags,levels=Number(t['building:levels'])||0,town=zone.id==='faaborg-havn',n=hash(e.id%9973);
 const attic=Number(t['roof:levels'])||0;
 const eaves=levels?levels*2.8+(attic?.4:.2):area<25?2.2:area<60?2.5:town&&area<420?(n<.5?5.6:3.5):town&&area<1400?6.4:area<420?2.8:3.8;
 if(area<60)return [n<.4?5:n<.7?2:7,eaves,1];
 // Shares counted by eye on the views from the bell tower.
 const wall=[[.2,0],[.33,9],[.5,1],[.74,2],[.87,4],[.91,3],[.96,12],[1,13]].find(([limit])=>n<limit)[1],m=hash(e.id%7919);
 return [wall,eaves,t['roof:shape']==='flat'?2:m>.9?1:0];
}
function boxCorners([x,y,w,d],angle,pad=0){
 const c=Math.cos(angle),s=Math.sin(angle);
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{const a=i*(w/2+pad),b=j*(d/2+pad);return [x+a*c-b*s,y+a*s+b*c];});
}
function overlap(p,q){
 for(const poly of [p,q])for(let i=0;i<4;i++){
  const a=poly[i],b=poly[(i+1)%4],nx=b[1]-a[1],ny=a[0]-b[0];
  const range=pts=>{const v=pts.map(r=>r[0]*nx+r[1]*ny);return [Math.min(...v),Math.max(...v)];};
  const [a0,a1]=range(p),[b0,b1]=range(q);
  if(a1<=b0||b1<=a0)return false;
 }
 return true;
}

const old={};install(path.resolve(files[3]))(old);
const real=([x,y])=>[x/quarter,y/quarter];
// Follow the curved scale along long legs instead of cutting across it.
function leg(points){
 const dense=points.slice(1).reduce((out,q,i)=>{
  const p=points[i],n=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/60));
  for(let k=1;k<=n;k++)out.push([p[0]+(q[0]-p[0])*k/n,p[1]+(q[1]-p[1])*k/n]);
  return out;
 },[points[0]]).map(p=>game(p,2));
 return simplify(dense,.4);
}
const chart={
 marks:old.SeaChart.marks.map(([id,x,y,type])=>[id,...game(real([x,y]),2),type]),
 routes:old.SeaChart.routes.map(([id,leading,points])=>[id,leading,leg(points.map(real))]),
 ports:old.SeaChart.ports.map(p=>{const {x,y}=map.landmarks.find(m=>m.id===p.id);return {...p,x:round(x,3),y:round(y,3)};})
};
const pierWidth={27144321:2.4,27144323:2.4,65410442:2.4,65407695:2,544385976:2,69354510:2,69354512:1.6,69354513:1.6,69354515:2.4,
 215783033:4.5,215783035:3,84458657:2.6};
for(const zone of zones){
 const {layer}=zone,near=(p,pad=0)=>Math.hypot(p[0]-zone.x,p[1]-zone.y)<zone.radius+pad;
 const port=chart.ports.find(p=>p.id===zone.id),local=p=>[round(p[0]-zone.x),round(p[1]-zone.y)];
 Object.assign(port,{houses:[],docks:[],beacons:[],scale:1,cx:round(zone.x*quarter,3),cy:round(zone.y*quarter,3),radius:zone.radius,deck:zone.deck});
 const route=(typeof zone.route==='number'?byId(layers[0],zone.route).geometry.map(metric):zone.route).filter(p=>near(p,60));
 const docks=[];
 for(const e of layer){
  const t=e.tags||{};
  if(e.type==='way'&&['pier','breakwater','quay'].includes(t.man_made)&&e.geometry){
   const pts=e.geometry.map(metric);if(!pts.every(p=>near(p,10)))continue;
   const closed=e.nodes?.[0]===e.nodes?.at(-1),stone=t.man_made==='pier'?0:1;
   docks.push({id:e.id,pts});
   port.docks.push([e.id,stone,simplify(pts,.12).map(p=>game(p)),closed?.3:pierWidth[e.id]||2,...closed?[1]:[]]);
  }
  if(e.type==='node'&&(t['seamark:type']==='beacon_lateral'||t['seamark:type']==='beacon_special_purpose')&&near(metric(e))){
   const lateral=t['seamark:type']==='beacon_lateral',colour=t['seamark:light:colour']||t['seamark:beacon_lateral:colour'];
   port.beacons.push([e.id,...game(metric(e),2),lateral?colour||'green':'leading',Number(t['seamark:light:height'])||4]);
  }
 }
 const inGame=p=>({x:p[0]-zone.x+port.cx,y:p[1]-zone.y+port.cy});
 // The western marina lies in the compressed ring. Its jetties follow the
 // compressed map and carry fewer boats of true size.
 const marina=[];
 for(const id of zone.marina||[]){
  const pts=byId(layer,id).geometry.map(p=>{const q=fromMetric(...metric(p));return [q.x-port.cx+zone.x,q.y-port.cy+zone.y];});
  const length=pts.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1]),0);
  if(length<6)continue;
  docks.push({id,pts});marina.push([pts,3]);
  port.docks.push([id,0,pts.map(p=>{const q=inGame(p);return [round(q.x,2),round(q.y,2)];}),2]);
 }
 // Moored boats: position, bearing of the bow, length and type
 // (0 sail, 1 motor cruiser, 3 fishing boat, others see VESSELS).
 const boats=[],piles=layer.filter(e=>e.tags?.['seamark:type']==='pile').map(metric).filter(p=>near(p));
 const land=pts=>pts.every(p=>{const q=inGame(p);return world.sample(q.x,q.y).distance>.25;});
 const place=(x,y,angle,length,kind)=>{
  const large=kind===2||kind>3,box=boxCorners([x,y,length,length*(large?.23:.32)],angle);
  if(!land(box)||world.heightAt(x-zone.x+port.cx,y-zone.y+port.cy)>-1.5||box.some(p=>lineDistance(p,route)<8.5)||lineDistance([x,y],route)<10)return false;
  if(boats.some(b=>overlap(box,b.box)))return false;
  if(docks.some(d=>lineDistance([x,y],d.pts)<length*.16+.7||box.some(p=>lineDistance(p,d.pts)<.45)))return false;
  boats.push({box,out:[round(x-zone.x),round(y-zone.y),round(angle*180/Math.PI,0),round(length),kind]});
  return true;
 };
 for(const [x,y,bearing,length,kind] of VESSELS[zone.id]||[])if(!place(x+zone.x,y+zone.y,bearing*Math.PI/180,length,kind))console.error('no room for vessel type',kind);
 let serial=0;
 for(const [id,sides] of [...zone.moorings,...marina]){
  const pts=typeof id==='number'?byId(layer,id).geometry.map(metric):id,key=typeof id==='number'?id:7;
  for(let i=1;i<pts.length;i++){
   const [a,b]=pts[i-1],[u,v]=pts[i],len=Math.hypot(u-a,v-b),dx=(u-a)/len,dy=(v-b)/len;
   for(const side of [1,2])if(sides&side)for(let at=2.6;at<len-1.4;at+=3.9){
    const n=hash(++serial+key%997),sign=side===1?1:-1,length=6.4+4.4*hash(serial*3+key%89)**1.4;
    const nx=-dy*sign,ny=dx*sign,off=1.9+length/2,x=a+dx*at+nx*off,y=b+dy*at+ny*off;
    const angle=Math.atan2(ny,nx)+(n<.45?Math.PI:0);
    const pile=[a+dx*(at+1.95)+nx*11.9,b+dy*(at+1.95)+ny*11.9];
    if(land([pile])&&lineDistance(pile,route)>9&&docks.every(d=>lineDistance(pile,d.pts)>1.6))piles.push(pile);
    if(n>.2)place(x,y,angle,length,hash(serial*7)<.72?0:1);
   }
  }
 }
 for(const [a,b,length] of zone.alongside){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len;
  for(let at=length/2;at+length/2<=len;at+=length+2.5){
   const x=a[0]+dx*at,y=a[1]+dy*at,angle=Math.atan2(dy,dx),beam=length*.16+.55;
   // The side facing open water is the one with the greater depth.
   const options=[[x-dy*beam,y+dx*beam],[x+dy*beam,y-dx*beam]];
   options.some(p=>place(...p,angle,length,3));
  }
 }
 port.boats=boats.map(b=>b.out);
 const kept=[];
 for(const p of piles)if(!kept.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<1.2)&&!boats.some(b=>overlap(boxCorners([...p,.5,.5],0),b.box)))kept.push(p);
 port.piles=kept.map(local);

 const buildings=layer.filter(e=>e.tags?.building&&(e.geometry||e.members)&&!['roof'].includes(e.tags.building)).map(e=>{
  const w=wings(e),box=w.out.reduce((a,b)=>a[2]*a[3]>b[2]*b[3]?a:b);
  const pts=segmentsOf(e).flat(),centre=[(Math.min(...pts.map(p=>p[0]))+Math.max(...pts.map(p=>p[0])))/2,(Math.min(...pts.map(p=>p[1]))+Math.max(...pts.map(p=>p[1])))/2];
  return {e,...w,box,centre};
 }).filter(b=>b.area>9);
 // [id, wall, roof, eaves dm, angle, x, y, width, depth, ... one group per wing]
 const placed=[],ashore=pts=>pts.every(p=>{const q=fromMetric(...p);return world.sample(q.x,q.y).distance<.4;});
 const rows=[];let house=100;
 if(zone.id==='faaborg-havn')for(const row of ROWS){
  const [a,b]=row.from,dx=row.to[0]-a,dy=row.to[1]-b,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,angle=Math.atan2(uy,ux);
  const scale=len/row.houses.reduce((n,h)=>n+h[0],0);let at=0;
  for(const [width,wall,eaves,roof] of row.houses){
   const w=width*scale,m=at+w/2,x=a+ux*m-uy*row.depth/2,y=b+uy*m+ux*row.depth/2;at+=w;
   rows.push({box:boxCorners([...local([x,y]),w,row.depth],angle),out:[house++,wall,roof,Math.round(eaves*10),round(angle,3),...local([x,y]),round(w),row.depth]});
  }
 }
 const covered=w=>{const box=boxCorners([...local(w),w[2]*.6,w[3]*.6],w[4]);return rows.some(r=>overlap(box,r.box));};
 port.buildings=buildings.filter(b=>near(b.centre,-4)).map(b=>{
  b.out=b.out.filter(w=>!covered([...w,b.angle]));if(!b.out.length)return null;
  const [wall,eaves,roof]=look(b.e,b.area,zone);
  for(const w of b.out)placed.push(boxCorners([...local(w),w[2],w[3]],b.angle));
  if(!ashore([b.centre]))console.error('In water: '+b.e.id);
  return [b.e.id,wall,roof,Math.round(eaves*10),round(b.angle,3),...b.out.flatMap(w=>[...local(w),round(w[2]),round(w[3])])];
 }).filter(Boolean);
 port.buildings.push(...rows.map(r=>r.out));for(const r of rows)placed.push(r.box);
 // The compressed ring has room for only some houses. They keep their true
 // size and bearing, and are left out where neighbours would overlap.
 const town=[],rank=b=>{const i=(zone.first||[]).indexOf(b.e.id);return i<0?99:i;};
 for(const b of buildings.filter(b=>!near(b.centre,-4)&&b.area>45&&b.area<1100).sort((p,q)=>rank(p)-rank(q)||q.area-p.area)){
  const p=fromMetric(...b.centre),[,,w,d]=b.box,at=[p.x-port.cx,p.y-port.cy];
  if(Math.hypot(...at)<zone.radius||Math.hypot(...at)>zone.radius+Math.max(95,zone.radius*.62))continue;
  const known=rank(b)<99,box=boxCorners([...at,w,d],b.angle,known?.5:2.5);
  if(placed.some(q=>overlap(box,q))||!box.every(([x,y])=>world.sample(x+port.cx,y+port.cy).distance<-1.5))continue;
  // Skip slopes that would need a tall foundation.
  const heights=[at,...boxCorners([...at,w,d],b.angle)].map(([x,y])=>world.heightAt(x+port.cx,y+port.cy));
  if(Math.max(...heights)-Math.min(...heights)>(known?2.6:1.5))continue;
  placed.push(box);
  const [wall,eaves,roof]=look(b.e,b.area,zone);
  town.push([b.e.id,wall,roof,Math.round(eaves*10),round(b.angle,3),round(at[0]),round(at[1]),round(w),round(d)]);
  if(town.length>=zone.town)break;
 }
 port.town=town;
 const widths={tertiary:7,secondary:7.5,unclassified:5.5,residential:5.5,living_street:5,pedestrian:5,service:4,footway:1.8,cycleway:2,path:1.4,track:2.6};
 port.roads=layer.filter(e=>e.type==='way'&&widths[e.tags?.highway]&&e.geometry.some(p=>near(metric(p)))).map(e=>
  [widths[e.tags.highway],...simplify(e.geometry.map(metric).filter(p=>near(p,60)),.6).flatMap(p=>local(p).map(Math.round))]).filter(r=>r.length>4);
 port.parking=layer.filter(e=>e.type==='way'&&e.tags?.amenity==='parking'&&e.geometry.every(p=>near(metric(p)))).map(e=>
  simplify(e.geometry.map(metric).slice(0,-1),.6).flatMap(p=>local(p).map(Math.round))).filter(p=>p.length>5);
 const cover=e=>{const t=e.tags||{};return ['grass','recreation_ground','meadow','cemetery','forest','orchard'].includes(t.landuse)||['grassland','wetland'].includes(t.natural)?0:t.surface==='sett'||t.surface==='cobblestone'?1:-1;};
 port.areas=layer.filter(e=>e.type==='way'&&!e.tags?.highway&&!e.tags?.amenity&&cover(e)>=0&&e.geometry.some(p=>near(metric(p)))).map(e=>
  [cover(e),...simplify(e.geometry.map(metric).slice(0,-1),1).flatMap(p=>local(p).map(Math.round))]).filter(r=>r.length>6);
 port.areas.push(...GROUND[zone.id]);
 // Moored stern to the quay with a 1.5 m ramp hinged 6.1 m aft of centre.
 const {quay,heading}=zone.berth,theta=heading*Math.PI/180,reach=6.95;
 const q=fromMetric(...quay);
 port.ferryBerth={x:round(q.x+reach*Math.cos(theta),2),y:round(q.y+reach*Math.sin(theta),2),heading:round(theta,4),quayX:round(q.x,2),quayY:round(q.y,2)};
 console.error(zone.id,'buildings',port.buildings.length,'wings',port.buildings.reduce((n,b)=>n+(b.length-5)/4,0),'town',town.length,'boats',boats.length,'piles',port.piles.length,'berth',JSON.stringify(port.ferryBerth));
}
// The sailable ferry route between the two berths, in game metres.
const ferry=byId(layers[0],25844837).geometry.map(metric).reverse();
chart.ferryRoute=leg(ferry);
// Marks and hazards added by extract-sea-marks.cjs stay.
const current={};install(chartFile)(current);
const known=new Set(chart.marks.map(m=>m[0]));
chart.marks.push(...current.SeaChart.marks.filter(m=>!known.has(m[0])));
Object.assign(chart,{shoreMarks:current.SeaChart.shoreMarks||[],hazards:current.SeaChart.hazards||[]});
fs.writeFileSync(chartFile,'/* © OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright\n * Local game coordinates. Generated by scripts/extract-harbours.cjs. */\n'
 +'(function(install){if(typeof module!=="undefined"&&module.exports)module.exports=install;else install(globalThis);})(function(g){\n'
 +'g.SeaChart='+JSON.stringify(chart).replace(/\],\[(?=\d{7,},)/g,'],\n[')+';\n});\n');
