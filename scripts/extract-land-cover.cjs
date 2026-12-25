'use strict';
// node scripts/extract-land-cover.cjs land.json
// The file is Overpass JSON ("out body geom") of the area 54.995-55.150 N, 10.105-10.400 E: natural wood, scrub,
// grassland, wetland and tree rows; landuse forest, farmland, meadow, grass, residential, farmyard and orchard;
// barrier=hedge; leisure park, pitch and golf_course. Writes assets/land-cover-data.js: the real woods, fields and
// hedges in the coordinates of the game, in the order they are painted. Running it twice gives the same file.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),scope={};
require(path.join(root,'assets/archipelago.js'))(scope);
const map=scope.ArchipelagoData,{origin}=map;
const TOLERANCE=1.1,BOX={x0:-2300,x1:2620,y0:-2560,y1:980},SMALLEST=26;
const game=p=>{const q=map.fromMetric((p.lon-origin.lon)*63703.5624,(p.lat-origin.lat)*111325);return [q.x,q.y];};
const away=([x,y],[a,b],[u,v])=>{const dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a-t*dx,y-b-t*dy);};
function simplify(points,tolerance){
  if(points.length<3)return points;
  let far=0,index=0;
  for(let i=1;i<points.length-1;i++){const d=away(points[i],points[0],points.at(-1));if(d>far){far=d;index=i;}}
  if(far<=tolerance)return [points[0],points.at(-1)];
  return [...simplify(points.slice(0,index+1),tolerance).slice(0,-1),...simplify(points.slice(index),tolerance)];
}
const area=ring=>ring.reduce((sum,[x,y],i)=>{const [u,v]=ring[(i+1)%ring.length];return sum+(x*v-u*y)/2;},0);
function ring(points){ // An open ring without its closing point, simplified from its two farthest corners.
  if(Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])<1e-6)points=points.slice(0,-1);
  if(points.length<3)return null;
  let far=0,at=0;points.forEach((p,i)=>{const d=Math.hypot(p[0]-points[0][0],p[1]-points[0][1]);if(d>far){far=d;at=i;}});
  const one=simplify(points.slice(0,at+1),TOLERANCE),two=simplify([...points.slice(at),points[0]],TOLERANCE);
  const out=[...one.slice(0,-1),...two.slice(0,-1)];return out.length<3?null:out;
}
function clip(points){ // Sutherland-Hodgman against the box
  const sides=[[p=>p[0]-BOX.x0,0,BOX.x0],[p=>BOX.x1-p[0],0,BOX.x1],[p=>p[1]-BOX.y0,1,BOX.y0],[p=>BOX.y1-p[1],1,BOX.y1]];
  for(const [inside] of sides){
    const out=[];
    points.forEach((p,i)=>{const q=points[(i+1)%points.length],a=inside(p),b=inside(q);
      if(a>=0)out.push(p);
      if(a>=0!==b>=0){const t=a/(a-b);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}});
    points=out;if(points.length<3)return null;
  }
  return points;
}
function join(ways){ // The ways of a relation, end to end
  const rings=[],left=ways.map(way=>way.slice()),same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6;
  while(left.length){
    let line=left.shift();
    for(let grown=true;grown&&!same(line[0],line.at(-1));){
      grown=false;
      for(let i=0;i<left.length;i++){
        const next=left[i],end=line.at(-1);
        if(same(end,next[0]))line=[...line,...next.slice(1)];
        else if(same(end,next.at(-1)))line=[...line,...next.slice(0,-1).reverse()];
        else continue;
        left.splice(i,1);grown=true;break;
      }
    }
    rings.push(line);
  }
  return rings;
}
const KIND={'landuse=forest':'wood','natural=wood':'wood','natural=scrub':'scrub','natural=heath':'scrub','landuse=orchard':'orchard','landuse=plant_nursery':'orchard',
  'landuse=farmland':'field','landuse=meadow':'meadow','natural=grassland':'meadow','natural=wetland':'marsh','landuse=grass':'lawn','leisure=park':'lawn','leisure=pitch':'lawn',
  'leisure=golf_course':'lawn','landuse=recreation_ground':'lawn','landuse=cemetery':'lawn','tourism=camp_site':'lawn','landuse=residential':'town','landuse=farmyard':'town',
  'landuse=industrial':'town','landuse=commercial':'town','landuse=allotments':'town'};
const areas={town:[],field:[],meadow:[],lawn:[],marsh:[],orchard:[],scrub:[],wood:[]},hedges=[];
const source=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const number=v=>Math.round(v);
const pack=points=>{let x=0,y=0;return points.flatMap(p=>{const a=number(p[0]),b=number(p[1]),out=[a-x,b-y];x=a;y=b;return out;});};
for(const item of source.elements){
  const tags=item.tags||{},key=['natural','landuse','leisure','tourism'].map(k=>k+'='+tags[k]).find(k=>KIND[k]);
  if(tags.barrier==='hedge'||tags.natural==='tree_row'){
    const line=simplify((item.geometry||[]).map(game),TOLERANCE).filter(([x,y])=>x>BOX.x0&&x<BOX.x1&&y>BOX.y0&&y<BOX.y1);
    const length=line.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-line[i][0],p[1]-line[i][1]),0);
    if(line.length>1&&length>7)hedges.push([line,length]);
    continue;
  }
  if(!key)continue;
  const parts=item.type==='way'?[[(item.geometry||[]).map(game)],[]]
    :['outer','inner'].map(role=>join((item.members||[]).filter(m=>m.type==='way'&&m.geometry&&(m.role||'outer')===role).map(m=>m.geometry.map(game))));
  const shapes=parts.map(rings=>rings.map(points=>{const r=points.length>3&&clip(points);return r&&ring(r);}).filter(r=>r&&Math.abs(area(r))>SMALLEST));
  if(!shapes[0].length)continue;
  // Every outline of a shape is filled together: the holes of a wood lie inside its edge.
  const size=shapes[0].reduce((sum,r)=>sum+Math.abs(area(r)),0);
  areas[KIND[key]].push([[...shapes[0],...shapes[1]],size,item.id]);
}
const lines=[];
for(const [kind,list] of Object.entries(areas)){
  list.sort((a,b)=>b[1]-a[1]||a[2]-b[2]);
  lines.push(` ${kind}:[${list.map(([rings])=>'['+rings.map(r=>'['+pack(r)+']').join()+']').join(',\n  ')}]`);
  console.log(kind,list.length,'areas',list.reduce((n,[r])=>n+r.reduce((m,q)=>m+q.length,0),0),'corners',Math.round(list.reduce((n,[,s])=>n+s,0)),'square metres in the game');
}
hedges.sort((a,b)=>b[1]-a[1]);
console.log('hedges',hedges.length,hedges.reduce((n,[l])=>n+l.length,0),'corners',Math.round(hedges.reduce((n,[,l])=>n+l,0)),'metres in the game');
lines.push(` hedges:[${hedges.map(([line])=>'['+pack(line)+']').join()}]`);
const text=`/* Woods, fields and hedges of the South Funen Archipelago. © OpenStreetMap contributors, ODbL 1.0.
   Generated by scripts/extract-land-cover.cjs. Whole metres in the game: first corner, then steps. */
(function(install){const g=globalThis;if(typeof module==='object'&&module.exports)module.exports=install;else install(g);})(function(g){
'use strict';
g.TackLandCoverData={
${lines.join(',\n')}
};
});
`;
fs.writeFileSync(path.join(root,'assets/land-cover-data.js'),text);
console.log((text.length/1024).toFixed(0)+' KB');
