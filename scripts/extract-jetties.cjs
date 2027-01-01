'use strict';
// node scripts/extract-jetties.cjs piers.json
// piers.json is an Overpass answer ("out body geom") with every man_made=pier
// way of the first map. Adds the wooden and floating jetties that the harbour
// extracts did not reach to the harbours' docks in assets/sea-chart.js. Run it
// after extract-harbours.cjs, extract-avernako.cjs and extract-outer-map.cjs.
// Running it twice gives the same file.
//
// A dock is [id, stone, path, width, closed, floating, added]: the last two are
// written here, so that what this script added is taken out before it runs again.
// Map data © OpenStreetMap contributors, ODbL 1.0.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),chartFile=path.join(root,'assets/sea-chart.js');
const scope={};
for(const name of ['archipelago','archipelago-relief','simulation/terrain','sea-chart'])require(path.join(root,'assets',name+'.js'))(scope);
const {ArchipelagoData:map,SailingWorld:world,SeaChart:chart}=scope;
const round=n=>+n.toFixed(2),metric=p=>[(p.lon-map.origin.lon)*63703.5624,(p.lat-map.origin.lat)*111325];
const game=p=>{const q=map.fromMetric(...metric(p));return [round(q.x),round(q.y)];};
const elements=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).elements;
const ways=new Map(elements.filter(e=>e.type==='way'&&e.geometry&&e.tags?.man_made==='pier').map(e=>[e.id,e]));
// How far from a harbour's middle, beyond its own radius, a jetty still counts
// as that harbour's.
const BEYOND=200,SHORTEST=4;
// Outside a harbour's own circle the map is squeezed: jetties that were far
// apart would stand in a comb. There each needs this much water to the next.
const ROOM=8;

const segment=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);};
const along=(line,step=.4)=>line.slice(1).flatMap((b,i)=>{const a=line[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(len/step));return Array.from({length:n+1},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);});
const length=line=>line.slice(1).reduce((n,b,i)=>n+Math.hypot(b[0]-line[i][0],b[1]-line[i][1]),0);
const inside=(x,y,poly)=>{let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[u,v]=poly[j];if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)hit=!hit;}return hit;};
const centre=p=>[p.cx??p.x,p.cy??p.y];
// The outlines of a harbour's houses, in the game's metres.
const houses=port=>{const [cx,cy]=centre(port);return [...port.buildings||[],...port.town||[]].flatMap(b=>{
 const a=b[4],c=Math.cos(a),s=Math.sin(a),out=[];
 for(let k=5;k+3<b.length;k+=4){const [x,y,w,d]=b.slice(k,k+4);out.push([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[cx+x+i*w/2*c-j*d/2*s,cy+y+i*w/2*s+j*d/2*c]));}
 return out;
});};
// Why a jetty cannot stand in this harbour as the chart has it, or null.
function blocked(port,line,width){
 const [cx,cy]=centre(port),half=width/2,points=along(line),total=points.length;
 if(points.filter(([x,y])=>world.heightAt(x,y)>.6).length>total*.5)return 'on land';
 const walls=houses(port);
 if(points.some(([x,y])=>walls.some(q=>inside(x,y,q))))return 'a house';
 // A jetty may leave a mole or a quay it starts from, not run along or across it.
 const stone=(port.docks||[]).filter(d=>d[1]);
 if(points.filter(([x,y])=>stone.some(([,,p,w=1.45,closed])=>closed&&inside(x,y,p)||p.slice(1).some((b,i)=>segment(x,y,p[i],b)<w/2+half))).length*.4>3)return 'a mole';
 for(const [bx,by,bearing,len,kind] of port.boats||[]){
  const a=bearing*Math.PI/180,side=len*(kind===2||kind>3?.11:.15),reach=len/2-side,c=Math.cos(a)*reach,s=Math.sin(a)*reach;
  const hull=along([[cx+bx-c,cy+by-s],[cx+bx+c,cy+by+s]],.3);
  if(hull.some(([x,y])=>line.slice(1).some((b,i)=>segment(x,y,line[i],b)<half+side+.05)))return 'a moored boat';
 }
 const lane=chart.ferryRoute||[];
 if(points.some(([x,y])=>lane.slice(1).some((b,i)=>segment(x,y,lane[i],b)<8.5+half)))return 'the ferry lane';
 for(const f of [port.ferryBerth,port.carBerth])if(f&&points.some(([x,y])=>Math.hypot(x-f.x,y-f.y)<14||Math.hypot(x-f.quayX,y-f.quayY)<6))return 'a ferry berth';
 return null;
}

let added=0,floating=0;const left=[];
for(const port of chart.ports){
 port.docks=(port.docks||[]).filter(d=>!d[6]);
 // What the map calls floating floats, whoever brought it in.
 for(const d of port.docks){const afloat=ways.get(d[0])?.tags.floating==='yes';d.length=Math.min(d.length,5);if(afloat){while(d.length<5)d.push(0);d[5]=1;floating++;}}
}
const have=new Set(chart.ports.flatMap(p=>p.docks.map(d=>d[0])));
// The longest first, so that where there is no room the biggest stays.
for(const e of [...ways.values()].map(e=>({...e,size:length(e.geometry.map(game))})).sort((a,b)=>b.size-a.size||a.id-b.id)){
 if(have.has(e.id))continue;
 const line=e.geometry.map(game),closed=e.nodes?.[0]===e.nodes?.at(-1);
 const [port,far]=chart.ports.map(p=>{const [x,y]=centre(p);return [p,Math.hypot(line[0][0]-x,line[0][1]-y)-(p.radius||0)];}).sort((a,b)=>a[1]-b[1])[0];
 if(far>BEYOND)continue;
 // The quarter-scale harbours draw their jetties at the map's scale.
 // A short jetty that starts on another one is a finger, a metre wide. A short
 // one of its own from the shore is a bathing jetty, narrower than a harbour's.
 const joined=[line[0],line.at(-1)].some(([x,y])=>[...ways.values()].some(o=>{if(o.id===e.id)return false;const q=o.geometry.map(game);return q.slice(1).some((b,i)=>segment(x,y,q[i],b)<1.5);}));
 const usual=port.scale!==1?1.2:length(line)>=(joined?16:40)?2:joined?1:1.4;
 const width=closed?.3:Math.max(1,Math.min(4,parseFloat(e.tags.width)||usual));
 if(length(line)<SHORTEST)continue;
 const squeezed=port.scale===1&&far>0&&!joined&&port.docks.some(d=>!d[1]&&along(line,1).some(([x,y])=>d[2].slice(1).some((b,i)=>segment(x,y,d[2][i],b)<ROOM)));
 const why=squeezed?'no room on the squeezed shore':blocked(port,line,width);
 if(why){left.push([port.id,e.id,why,Math.round(length(line))]);continue;}
 const afloat=e.tags.floating==='yes'?1:0;
 port.docks.push([e.id,0,line,width,closed?1:0,afloat,1]);added++;floating+=afloat;
 // A mooring pile that would now stand in the planks goes.
 if(port.piles){const [cx,cy]=centre(port);port.piles=port.piles.filter(([x,y])=>line.slice(1).every((b,i)=>segment(cx+x,cy+y,line[i],b)>width/2+.15));}
}
const source=fs.readFileSync(chartFile,'utf8'),from=source.indexOf('g.SeaChart=')+11,to=source.lastIndexOf(';\n});');
fs.writeFileSync(chartFile,source.slice(0,from)+JSON.stringify(chart).replace(/\],\[(?=\d{7,},)/g,'],\n[')+source.slice(to));
console.error('added',added,'floating',floating);for(const l of left)console.error('left out',...l);
