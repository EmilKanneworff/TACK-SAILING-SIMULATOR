'use strict';
// node scripts/extract-land-cover.cjs [--bbox west,south,east,north] [--data dir] [--osm land-cover-data.js|land.json]
// Writes assets/land-cover-data.js for the area (degrees; default the South Funen Archipelago): the real woods,
// fields, hedges and trees in the coordinates of the game, in the order they are painted.
// Woods, scrub, hedges and single trees come from GeoDanmark (Klimadatastyrelsen, CC BY 4.0). OpenStreetMap gives
// the fields, meadows, towns and lawns, and the woods and hedges only where GeoDanmark has nothing.
// --data  where the GeoDanmark GeoPackage is kept (outside the repo). Fetched there if missing, with the key in
//         DATAFORSYNING_TOKEN or ~/Documents/TACK-referencer/byer/dataforsyningen-token.txt. The key is never printed.
// --osm   the OpenStreetMap side: by default the file as it was built from OpenStreetMap alone (read from git), or
//         Overpass JSON ("out body geom") of natural wood, scrub, grassland, wetland and tree rows; landuse forest,
//         farmland, meadow, grass, residential, farmyard and orchard; barrier=hedge; leisure park, pitch, golf_course.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),scope={};
require(path.join(root,'assets/archipelago.js'))(scope);
const map=scope.ArchipelagoData,{origin}=map;
const option=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i<0?fallback:process.argv[i+1];};
const AREA=option('bbox','10.105,54.995,10.400,55.150').split(',').map(Number);
const DATA=path.resolve(option('data',path.join(os.homedir(),'Documents/TACK-referencer/data-klodser/landdaekke',AREA.join('_'))));
const OSM_ONLY='f41ae15'; // The last commit where the file holds OpenStreetMap alone.
if(DATA.startsWith(root+path.sep))throw Error('Rådata må ikke ligge i repoet');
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
const number=v=>Math.round(v);
const pack=points=>{let x=0,y=0;return points.flatMap(p=>{const a=number(p[0]),b=number(p[1]),out=[a-x,b-y];x=a;y=b;return out;});};
const unpack=steps=>{const line=[];for(let i=0,x=0,y=0;i<steps.length;i+=2)line.push([x+=steps[i],y+=steps[i+1]]);return line;};
const lengthOf=line=>line.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-line[i][0],p[1]-line[i][1]),0);
const inBox=([x,y])=>x>BOX.x0&&x<BOX.x1&&y>BOX.y0&&y<BOX.y1;
function addArea(kind,parts,id){
  const shapes=parts.map(rings=>rings.map(points=>{const r=points.length>3&&clip(points);return r&&ring(r);}).filter(r=>r&&Math.abs(area(r))>SMALLEST));
  if(!shapes[0].length)return;
  // Every outline of a shape is filled together: the holes of a wood lie inside its edge.
  const size=shapes[0].reduce((sum,r)=>sum+Math.abs(area(r)),0);
  areas[kind].push([[...shapes[0],...shapes[1]],size,id]);
}
function addHedge(points){
  const line=simplify(points,TOLERANCE).filter(inBox),length=lengthOf(line);
  if(line.length>1&&length>7)hedges.push([line,length]);
}
// The OpenStreetMap side, either Overpass JSON or a file already in the form of the game.
function openStreetMap(){
  const file=option('osm');
  const text=file?fs.readFileSync(file,'utf8'):execFileSync('git',['show',OSM_ONLY+':assets/land-cover-data.js'],{cwd:root,encoding:'utf8',maxBuffer:1<<26});
  const found={areas:[],hedges:[],done:false}; // done: already cut, thinned and in order
  if(!text.trimStart().startsWith('{')){
    const own={},wrapper={exports:{}};new Function('module',text)(wrapper);wrapper.exports(own);
    for(const [kind,list] of Object.entries(own.TackLandCoverData))if(areas[kind])list.forEach((rings,i)=>found.areas.push({kind,rings:rings.map(unpack),id:i}));
    found.hedges=own.TackLandCoverData.hedges.map(unpack);found.done=true;
    return found;
  }
  for(const item of JSON.parse(text).elements){
    const tags=item.tags||{},key=['natural','landuse','leisure','tourism'].map(k=>k+'='+tags[k]).find(k=>KIND[k]);
    if(tags.barrier==='hedge'||tags.natural==='tree_row'){found.hedges.push((item.geometry||[]).map(game));continue;}
    if(!key)continue;
    const parts=item.type==='way'?[[(item.geometry||[]).map(game)],[]]
      :['outer','inner'].map(role=>join((item.members||[]).filter(m=>m.type==='way'&&m.geometry&&(m.role||'outer')===role).map(m=>m.geometry.map(game))));
    found.areas.push({kind:KIND[key],rings:parts[0],holes:parts[1],id:item.id});
  }
  return found;
}
// --- GeoDanmark ---
const SERVER='https://download.dataforsyningen.dk',PROCESS='danmarks-geografi---geodanmark:a2c2f901';
// The service takes at most 10 km² at a time, so the area is cut in tiles of about
// 1.5 km, and only those with land on them are ordered, four in each job.
function tiles(){
  const [w,s,e,n]=AREA,dx=1500/63703.5624,dy=1500/111325,list=[];
  const onLand=(x,y)=>map.lands.some(({points})=>{let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if(a.y>y!==b.y>y&&x<a.x+(y-a.y)/(b.y-a.y)*(b.x-a.x))inside=!inside;}return inside;});
  for(let lon=w;lon<e;lon+=dx)for(let lat=s;lat<n;lat+=dy){
    let dry=false;
    for(let i=0;i<=10&&!dry;i++)for(let j=0;j<=10&&!dry;j++){const [x,y]=game({lon:lon+dx*i/10,lat:lat+dy*j/10});dry=inBox([x,y])&&onLand(x,y);}
    if(dry)list.push([lon,lat,Math.min(e,lon+dx),Math.min(n,lat+dy)].map(v=>+v.toFixed(6)));
  }
  return list;
}
async function fetchGeoDanmark(){
  const key=(process.env.DATAFORSYNING_TOKEN||fs.readFileSync(path.join(os.homedir(),'Documents/TACK-referencer/byer/dataforsyningen-token.txt'),'utf8')).trim();
  const call=async(url,init={})=>{const r=await fetch(url,{...init,headers:{Authorization:'Bearer '+key,...init.headers}});if(!r.ok)throw Error('Download-API svarede '+r.status+' på '+new URL(url).pathname);return r.json();};
  const all=tiles();fs.mkdirSync(DATA,{recursive:true});
  console.log(all.length,'felter med land hentes fra GeoDanmark');
  for(let at=0;at<all.length;at+=4){
    const file=path.join(DATA,`felt-${String(at/4).padStart(3,'0')}.gpkg`);
    if(fs.existsSync(file))continue;
    const started=await call(`${SERVER}/processes/${PROCESS}/execution`,{method:'POST',headers:{'Content-Type':'application/json',Prefer:'respond-async'},
      body:JSON.stringify({inputs:{area:all.slice(at,at+4).map(bbox=>({bbox,crs:'CRS84'})),clip:'soft',format:'gpkg',outputCrs:'CRS84'}})});
    let job=started;
    for(let i=0;i<300&&['accepted','running'].includes(job.status);i++){await new Promise(done=>setTimeout(done,3000));job=await call(`${SERVER}/jobs/${started.jobID}`);}
    if(job.status!=='successful')throw Error('Jobbet endte som '+job.status);
    const links=[];(function find(v){if(!v||typeof v!=='object')return;if(typeof v.href==='string')links.push(v.href);Object.values(v).forEach(find);})(await call(`${SERVER}/jobs/${started.jobID}/results`));
    if(!links.length)throw Error('Ingen fil i svaret');
    const r=await fetch(links[0]);if(!r.ok)throw Error('Filen kunne ikke hentes: '+r.status); // the file link needs no key
    let body=Buffer.from(await r.arrayBuffer());
    if(body.subarray(0,2).toString()==='PK'){fs.writeFileSync(file+'.zip',body);body=execFileSync('unzip',['-p',file+'.zip','*.gpkg'],{maxBuffer:1<<28});fs.unlinkSync(file+'.zip');}
    fs.writeFileSync(file,body);
    console.log(path.basename(file),(body.length/1048576).toFixed(1),'MB');
  }
  fs.writeFileSync(path.join(DATA,'hentet.txt'),new Date().toISOString()+'\n');
}
// The rings, lines or point of a GeoPackage geometry, each a list of [lon,lat].
function shape(blob){
  const b=Buffer.from(blob);let at=8+[0,32,48,48,64][(b[3]>>1)&7];
  function read(){
    const little=b[at++]===1,u32=()=>{const v=little?b.readUInt32LE(at):b.readUInt32BE(at);at+=4;return v;};
    const f64=()=>{const v=little?b.readDoubleLE(at):b.readDoubleBE(at);at+=8;return v;};
    const code=u32(),type=code%1000,size=2+[0,1,1,2][Math.floor(code/1000)];
    const point=()=>{const p=[f64(),f64()];at+=8*(size-2);return p;},list=()=>Array.from({length:u32()},point);
    if(type===1)return [[point()]];
    if(type===2)return [list()];
    if(type===3)return Array.from({length:u32()},list);
    return Array.from({length:u32()},read).flat();
  }
  return read();
}
function geoDanmark(){
  const {DatabaseSync}=require('node:sqlite'),files=fs.readdirSync(DATA).filter(f=>f.endsWith('.gpkg'));
  if(!files.length)throw Error('Ingen GeoPackage i '+DATA);
  const found={skov:[],kratbevoksning:[],hede:[],hegn:[],traegruppe:[],trae:[]},seen=new Set();
  for(const file of files){
    const db=new DatabaseSync(path.join(DATA,file),{readOnly:true});
    for(const table of Object.keys(found)){
      if(!db.prepare('select 1 from sqlite_master where name=?').get(table))continue;
      for(const row of db.prepare(`select * from ${table}`).iterate()){
        const id=table+row.id_lokalid;
        if(!row.geometri||seen.has(id)||row.virkningtil||row.status&&row.status!=='Anlagt')continue;
        if(table==='hegn'&&row.hegnstype!=='Levende')continue; // wire and board fences are too thin to be seen
        seen.add(id);found[table].push({id:Number(row.id_lokalid)||0,parts:shape(row.geometri).map(line=>line.map(([lon,lat])=>game({lon,lat})))});
      }
    }
    db.close();
  }
  return found;
}
// Cells of 4 game metres, to see where the one map already covers the other.
const CELL=4,WIDE=(BOX.x1-BOX.x0)/CELL,HIGH=(BOX.y1-BOX.y0)/CELL;
function cellsIn(rings,visit){
  let low=Infinity,high=-Infinity;for(const r of rings)for(const [,y] of r){low=Math.min(low,y);high=Math.max(high,y);}
  for(let row=Math.max(0,Math.ceil((low-BOX.y0)/CELL-.5));row<=Math.min(HIGH-1,Math.floor((high-BOX.y0)/CELL-.5));row++){
    const y=BOX.y0+(row+.5)*CELL,cross=[];
    for(const r of rings)for(let i=0,j=r.length-1;i<r.length;j=i++){const [ax,ay]=r[j],[bx,by]=r[i];if(ay>y!==by>y)cross.push(ax+(y-ay)/(by-ay)*(bx-ax));}
    cross.sort((a,b)=>a-b);
    for(let i=0;i+1<cross.length;i+=2)for(let c=Math.max(0,Math.ceil((cross[i]-BOX.x0)/CELL-.5));c<=Math.min(WIDE-1,Math.floor((cross[i+1]-BOX.x0)/CELL-.5));c++)visit(row*WIDE+c);
  }
}
function along(line,step){
  const out=[line[0]];
  for(let i=1;i<line.length;i++){const [ax,ay]=line[i-1],[bx,by]=line[i],n=Math.ceil(Math.hypot(bx-ax,by-ay)/step);for(let k=1;k<=n;k++)out.push([ax+(bx-ax)*k/n,ay+(by-ay)*k/n]);}
  return out;
}
// Is there anything within `reach` of a place? Points are kept in squares of that side.
function near(reach){
  const squares=new Map(),key=(i,j)=>i*100000+j;
  return {
    add([x,y]){const k=key(Math.floor(x/reach),Math.floor(y/reach));(squares.get(k)||squares.set(k,[]).get(k)).push([x,y]);},
    has([x,y]){for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const [u,v] of squares.get(key(Math.floor(x/reach)+i,Math.floor(y/reach)+j))||[])if(Math.hypot(u-x,v-y)<reach)return true;return false;}
  };
}
// The villages have hedges and garden trees of their own (assets/island-towns.js), in the grown islands.
function villages(){
  const own={ArchipelagoData:map},hedge=near(6),tree=near(6);
  for(const name of ['island-towns','outer-towns'])require(path.join(root,'assets',name+'.js'))(own);
  for(const town of own.IslandTowns||[]){
    for(const line of town.hedges||[])for(const p of along(Array.from({length:line.length/2},(_,i)=>[line[2*i],line[2*i+1]]),3))hedge.add(p);
    for(const [x,y] of town.trees||[])tree.add([x,y]);
  }
  const moved=([x,y])=>{const p=map.grown(x,y);return [p.x,p.y];};
  return {hedge:p=>hedge.has(moved(p)),tree:p=>tree.has(moved(p))};
}
async function main(){
  if(!fs.existsSync(path.join(DATA,'hentet.txt')))await fetchGeoDanmark();
  const official=geoDanmark(),open=openStreetMap(),village=villages(),tally={};
  const covered=new Uint8Array(WIDE*HIGH),lined=near(6);
  for(const [table,kind] of [['skov','wood'],['kratbevoksning','scrub'],['hede','scrub']])for(const {id,parts} of official[table]){
    addArea(kind,[parts,[]],id);cellsIn(parts,c=>covered[c]=1);
  }
  for(const {parts} of official.hegn)for(const line of parts){
    for(const p of along(line,3))lined.add(p);
    const own=along(line,3);
    if(own.filter(village.hedge).length<own.length*.6)addHedge(line);
  }
  tally['levende hegn fra GeoDanmark']=hedges.length;
  tally['skov og krat fra GeoDanmark']=areas.wood.length+areas.scrub.length;
  const cells=()=>{const g=new Uint8Array(WIDE*HIGH);for(const [rings] of [...areas.wood,...areas.scrub])cellsIn(rings,c=>g[c]=1);return g.reduce((a,b)=>a+b,0);},fromGd=cells();
  // OpenStreetMap fills the holes: a wood or a hedge that GeoDanmark does not have at all.
  let woods=0,extra=0;
  for(const {kind,rings,holes=[],id} of open.areas){
    if(kind==='wood'||kind==='scrub'){
      let all=0,had=0;cellsIn([...rings,...holes],c=>{all++;had+=covered[c];});
      if(!all||had>all*.2)continue;
      woods++;
    }
    if(open.done)areas[kind].push([rings,rings.reduce((sum,r)=>sum+Math.abs(area(r)),0),id]);
    else addArea(kind,[rings,holes],id);
  }
  for(const line of open.hedges){
    const own=along(line.length?line:[[0,0]],3);
    if(line.length<2||own.filter(p=>lined.has(p)||inBox(p)&&covered[Math.floor((p[1]-BOX.y0)/CELL)*WIDE+Math.floor((p[0]-BOX.x0)/CELL)]).length>own.length*.3)continue;
    const before=hedges.length;
    if(open.done)hedges.push([line,lengthOf(line)]);else addHedge(line);
    extra+=hedges.length-before;
  }
  tally['andel af skovarealet fra GeoDanmark']=+(fromGd/cells()).toFixed(2);
  tally['skov og krat fra OpenStreetMap (huller)']=woods;tally['hegn fra OpenStreetMap (huller)']=extra;
  // Trees that GeoDanmark has mapped one by one, and small groups of them.
  const stands={},taken=near(3);
  for(const [name,table] of [['groves','traegruppe'],['singles','trae']]){
    const list=[];
    for(const {parts} of official[table]){
      const p=parts[0][0].map(number);
      if(!inBox(p)||taken.has(p)||village.tree(p))continue;
      taken.add(p);list.push(p);
    }
    // In narrow strips, up and down in turn, so the steps stay small.
    list.sort((a,b)=>Math.floor(a[0]/40)-Math.floor(b[0]/40)||(Math.floor(a[0]/40)%2?b[1]-a[1]:a[1]-b[1])||a[0]-b[0]);
    stands[name]=list;tally[table]=list.length;
  }
  const lines=[];
  for(const [kind,list] of Object.entries(areas)){
    // What only OpenStreetMap has is left in its order: the crop of a field goes by it.
    if(!open.done||kind==='wood'||kind==='scrub')list.sort((a,b)=>b[1]-a[1]||a[2]-b[2]);
    lines.push(` ${kind}:[${list.map(([rings])=>'['+rings.map(r=>'['+pack(r)+']').join()+']').join(',\n  ')}]`);
    console.log(kind,list.length,'areas',list.reduce((n,[r])=>n+r.reduce((m,q)=>m+q.length,0),0),'corners',Math.round(list.reduce((n,[,s])=>n+s,0)),'square metres in the game');
  }
  hedges.sort((a,b)=>b[1]-a[1]||a[0][0][0]-b[0][0][0]||a[0][0][1]-b[0][0][1]);
  console.log('hedges',hedges.length,hedges.reduce((n,[l])=>n+l.length,0),'corners',Math.round(hedges.reduce((n,[,l])=>n+l,0)),'metres in the game');
  console.log(tally);
  lines.push(` hedges:[${hedges.map(([line])=>'['+pack(line)+']').join()}]`);
  for(const [name,list] of Object.entries(stands))lines.push(` ${name}:[${pack(list)}]`);
  const text=`/* Woods, fields, hedges and trees of the South Funen Archipelago.
   Woods, scrub, hedges and trees: GeoDanmark, Klimadatastyrelsen, CC BY 4.0.
   Fields, towns, meadows and the rest: © OpenStreetMap contributors, ODbL 1.0.
   Generated by scripts/extract-land-cover.cjs. Whole metres in the game: first corner, then steps. */
(function(install){const g=globalThis;if(typeof module==='object'&&module.exports)module.exports=install;else install(g);})(function(g){
'use strict';
g.TackLandCoverData={
${lines.join(',\n')}
};
});
`;
  const target=path.join(root,'assets/land-cover-data.js'),before=fs.existsSync(target)?fs.statSync(target).size:0;
  fs.writeFileSync(target,text);
  console.log('KB før',(before/1024).toFixed(0),'efter',(Buffer.byteLength(text)/1024).toFixed(0));
}
main().catch(error=>{console.error(error.message);process.exit(1);});
