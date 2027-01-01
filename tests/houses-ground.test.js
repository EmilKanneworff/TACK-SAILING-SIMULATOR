'use strict';
// No house floats, is dug in, or stands inside another: every house of an
// area, found by its data. A new town is one more line in AREAS.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const asset=name=>require(path.resolve(__dirname,'../assets',name));
const g=globalThis,T=asset('three-r160.min.js');
for(const name of ['archipelago','sea-chart','sea-depth-data','landmark-houses','kanalvej','kanalvej16','kanal','town-streets','ferry-landing','island-towns',
  'road-data','roads','harbour-model','archipelago-relief','outer-map-data','outer-map','simulation/slipway','simulation/town','simulation/terrain','outer-towns',
  'house-factory','house-details','house-parts']){const install=asset(name);if(typeof install==='function')install(g);}
// The pictures of the ground are not looked at here; a canvas that takes anything will do.
const canvas=()=>new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:canvas(),apply:()=>canvas(),set:()=>true});
g.document={createElement:canvas};

// Metres, x east and y north. Every harbour and village house inside is checked.
const AREAS=[{name:'Faaborg',outline:[[-400,-300],[400,-300],[1000,-750],[1450,-750],[1450,450],[-400,450]]}];
const FLOAT=.3,DUG=1.5,SHARED=1;

const {SailingWorld:W,SeaChart,IslandTowns,TackHarbourModel:M,TackLandmarks}=g;
const inside=(line,x,y)=>line.reduce((is,[ax,ay],i)=>{const [bx,by]=line.at(i-1);return (ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax?!is:is;},false);
// The walls of a house in the world, one box per wing.
const boxes=([,,,,angle,...parts],cx,cy)=>Array.from({length:parts.length/4},(_,k)=>{
  const [x,y,w,d]=parts.slice(k*4,k*4+4),c=Math.cos(angle),s=Math.sin(angle);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[cx+x+i*w/2*c-j*d/2*s,cy+y+i*w/2*s+j*d/2*c]);
});
function housesOf({outline}){
  const list=[];
  const add=(house,cx,cy,set)=>{const walls=boxes(house,cx,cy);if(inside(outline,...walls[0][0]))list.push({id:house[0],house,cx,cy,walls,...set});};
  for(const port of SeaChart.ports)for(const house of [...port.buildings||[],...port.town||[]])add(house,port.cx,port.cy,{port});
  for(const town of IslandTowns)for(const house of town.houses)add(house,0,0,{town});
  return list;
}
// The ground that is seen: the harbour's own where it is drawn, else the land's.
const harbours=new Map();
function harbourGround(port){
  if(harbours.has(port))return harbours.get(port);
  const {geometry}=M.build(T,port,1).parts[0],{position}=geometry.attributes,index=geometry.index.array,CELL=8,cells=new Map();
  for(let n=0;n<index.length;n+=3){
    const t=[0,1,2].map(k=>{const i=index[n+k];return [position.getX(i),-position.getZ(i),position.getY(i)];});
    const span=a=>[Math.floor(Math.min(...t.map(p=>p[a]))/CELL),Math.floor(Math.max(...t.map(p=>p[a]))/CELL)],[i0,i1]=span(0),[j0,j1]=span(1);
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const key=i+':'+j;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(t);}
  }
  const ground=(x,y)=>{
    let best=-Infinity;
    for(const [a,b,c] of cells.get(Math.floor(x/CELL)+':'+Math.floor(y/CELL))||[]){
      const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(!d)continue;
      const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)best=Math.max(best,u*a[2]+v*b[2]+(1-u-v)*c[2]);
    }
    // At its rim the harbour's ground dips under the land, which is seen there.
    const rim=Math.hypot(x-port.cx,y-port.cy)>port.radius-6;
    return best===-Infinity?W.shownHeight(x,y):rim?Math.max(best,W.shownHeight(x,y)):best;
  };
  harbours.set(port,ground);return ground;
}
// How far the lowest thing drawn at each corner stands over the ground.
function gap({id,house,cx,cy,walls,port},ground,far){
  const p=M.alone(T,house,W.shownHeight,cx,cy,!!port&&port.radius>200,far).attributes.position;
  // A house built one by one (TackLandmarks) does not follow its mapped outline to the metre.
  const reach=TackLandmarks[id]?3:1.2;
  let worst=-Infinity;
  for(const box of walls)for(const [x,y] of box){
    let low=Infinity;
    for(let i=0;i<p.count;i++)if(p.getY(i)<low&&(p.getX(i)-x)**2+(-p.getZ(i)-y)**2<reach*reach)low=p.getY(i);
    worst=Math.max(worst,low-ground(x,y));
  }
  return worst;
}
const area=line=>Math.abs(line.reduce((sum,[x,y],i)=>{const [u,v]=line[(i+1)%line.length];return sum+x*v-u*y;},0))/2;
// The part of one convex outline that lies inside another.
function common(a,b){
  return b.reduce((part,[x,y],i)=>{
    const [u,v]=b[(i+1)%b.length],side=([p,q])=>(u-x)*(q-y)-(v-y)*(p-x),out=[];
    part.forEach((p,j)=>{const q=part[(j+1)%part.length],m=side(p),n=side(q);if(m>=0)out.push(p);if((m>=0)!==(n>=0))out.push([p[0]+(q[0]-p[0])*m/(m-n),p[1]+(q[1]-p[1])*m/(m-n)]);});
    return out;
  },a);
}

for(const zone of AREAS){
  const houses=housesOf(zone);
  test(`${zone.name}: no house floats, near or far`,t=>{
    t.diagnostic(houses.length+' houses');assert.ok(houses.length>0);
    const floating=[];
    for(const h of houses){
      // Harbour houses are never swapped for a far model; described villages are.
      for(const far of h.town&&h.town.houses.some(([id])=>g.HouseFactory[id]||g.HouseDetails[id])?[false,true]:[false]){
        const over=gap(h,h.port?harbourGround(h.port):W.shownHeight,far);
        if(over>FLOAT)floating.push(`${h.id}${far?' far':''} ${over.toFixed(2)} m`);
      }
    }
    assert.deepEqual(floating,[],floating.length+' float');
  });
  test(`${zone.name}: no house is dug into its slope`,()=>{
    const dug=[];
    for(const h of houses){
      const ground=h.port?harbourGround(h.port):W.shownHeight,[,,,,angle,...parts]=h.house;
      h.walls.forEach((box,k)=>{
        const [x,y,w,d]=parts.slice(k*4,k*4+4),{floor}=M.level(W.shownHeight,h.cx,h.cy,x,y,w,d,angle);
        const deep=Math.max(...box.map(([u,v])=>ground(u,v)))-floor;
        if(deep>DUG)dug.push(`${h.id} ${deep.toFixed(2)} m`);
      });
    }
    assert.deepEqual(dug,[],dug.length+' dug in');
  });
  test(`${zone.name}: no two houses share ground`,()=>{
    const clashes=[],reach=h=>Math.max(...h.walls.flat().map(([x,y])=>Math.hypot(x-h.walls[0][0][0],y-h.walls[0][0][1])));
    const far=houses.map(reach);
    for(let i=0;i<houses.length;i++)for(let j=i+1;j<houses.length;j++){
      const a=houses[i],b=houses[j];
      if(Math.hypot(a.walls[0][0][0]-b.walls[0][0][0],a.walls[0][0][1]-b.walls[0][0][1])>far[i]+far[j])continue;
      let shared=0;for(const p of a.walls)for(const q of b.walls){const part=common(p,q);if(part.length>2)shared+=area(part);}
      if(shared>SHARED)clashes.push(`${a.id} and ${b.id} ${shared.toFixed(1)} m²`);
    }
    assert.deepEqual(clashes,[],clashes.length+' overlap');
  });
}
