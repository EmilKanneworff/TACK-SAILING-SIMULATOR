/* What grows where: the mapped woods, fields and hedges, and grids to look them up in. */
(function(install){const g=globalThis;if(typeof module==='object'&&module.exports)module.exports=install;else install(g);})(function(g){
'use strict';
const BOX=g.TackRegion?.data?.coverBox||{x0:-2300,x1:2620,y0:-2560,y1:980},CELL=g.TackRegion?.data?.coverCell||4,COLUMNS=(BOX.x1-BOX.x0)/CELL,ROWS=(BOX.y1-BOX.y0)/CELL;
const unpack=steps=>{const line=[];for(let i=0,x=0,y=0;i<steps.length;i+=2)line.push([x+=steps[i],y+=steps[i+1]]);return line;};
let shapes;
// The woods and fields grow with Lyø and Avernakø. Long edges are cut up first.
function grown(points,closed){ // closed null: separate places, not a line
  const move=g.ArchipelagoData.grown,out=[];
  points.forEach(([x,y],i)=>{
    const next=closed===null?null:points[i+1]||(closed?points[0]:null),n=next?Math.max(1,Math.ceil(Math.hypot(next[0]-x,next[1]-y)/25)):1;
    for(let k=0;k<n;k++){const u=k?x+(next[0]-x)*k/n:x,v=k?y+(next[1]-y)*k/n:y,p=move(u,v);out.push([p.x,p.y]);}
  });
  return out.every((p,i)=>points[i]&&p[0]===points[i][0]&&p[1]===points[i][1])?points:out;
}
// Every kind of land as {rings, seed}. The seed is the same on every machine.
function areas(){
  if(shapes)return shapes;
  shapes={};
  for(const [kind,list] of Object.entries(g.TackLandCoverData))if(!['hedges','groves','singles'].includes(kind))
    shapes[kind]=list.map((rings,i)=>({rings:rings.map(r=>grown(unpack(r),true)),seed:Math.abs(Math.sin((rings[0][0]*.37+rings[0][1]*1.31+i)*12.9898)*43758.5453)%1}));
  shapes.hedges=g.TackLandCoverData.hedges.map(l=>grown(unpack(l),false));
  // Trees mapped one by one, and small groups of them, each a place.
  for(const kind of ['groves','singles'])shapes[kind]=grown(unpack(g.TackLandCoverData[kind]||[]),null);
  return shapes;
}
// Fills the cells whose centre lies inside a shape. Holes are left open.
function fill(grid,{rings},value){
  let low=Infinity,high=-Infinity;
  for(const ring of rings)for(const [,y] of ring){low=Math.min(low,y);high=Math.max(high,y);}
  const from=Math.max(0,Math.ceil((low-BOX.y0)/CELL-.5)),to=Math.min(ROWS-1,Math.floor((high-BOX.y0)/CELL-.5)),cross=[];
  for(let row=from;row<=to;row++){
    const y=BOX.y0+(row+.5)*CELL;cross.length=0;
    for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [ax,ay]=ring[j],[bx,by]=ring[i];
      if(ay>y!==by>y)cross.push(ax+(y-ay)/(by-ay)*(bx-ax));
    }
    cross.sort((a,b)=>a-b);
    for(let i=0;i+1<cross.length;i+=2){
      const a=Math.max(0,Math.ceil((cross[i]-BOX.x0)/CELL-.5)),b=Math.min(COLUMNS-1,Math.floor((cross[i+1]-BOX.x0)/CELL-.5));
      if(b>=a)grid.fill(value,row*COLUMNS+a,row*COLUMNS+b+1);
    }
  }
}
const KINDS=['open','town','field','meadow','lawn','marsh','orchard','scrub','wood'];
let grid;
function kinds(){
  if(grid)return grid;
  grid=new Uint8Array(COLUMNS*ROWS);
  const all=areas();
  KINDS.forEach((kind,value)=>{for(const shape of all[kind]||[])fill(grid,shape,value);});
  return grid;
}
function kindAt(x,y){
  const i=Math.floor((x-BOX.x0)/CELL),j=Math.floor((y-BOX.y0)/CELL);
  return i<0||j<0||i>=COLUMNS||j>=ROWS?'open':KINDS[kinds()[j*COLUMNS+i]];
}
g.SailingLandCover={BOX,CELL,COLUMNS,ROWS,KINDS,areas,kinds,kindAt};
});
