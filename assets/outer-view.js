/* How the land round the first map looks: the ground's colour from the mapped
 * woods, towns and meadows, trees in the woods, and Skjoldnæs Fyr. The painted
 * map of the first area does not reach out here, so it goes into the corners of
 * the terrain and costs nothing per frame. World x=east, y=north. */
(function(g){
'use strict';
const CELL=10,KINDS=['open','meadow','marsh','town','wood','sand'];
const hash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);};
const FIELDS=['#938a4c','#8a8a46','#a3914f','#587434','#6b813c','#4c6a2f','#7b8140','#857552'];
const COLOURS={meadow:'#647c3a',marsh:'#6a7246',town:'#72784e',wood:'#34452a',sand:'#b3a582'};
let grid,columns,rows,box;
// Every mapped shape filled into one grid, the later kinds over the earlier.
function cells(){
 if(grid)return grid;
 const data=g.OuterMapData;box=data.box;
 columns=Math.ceil((box.maxX-box.minX)/CELL);rows=Math.ceil((box.maxY-box.minY)/CELL);
 grid=new Uint8Array(columns*rows);
 for(const [value,kind] of KINDS.entries())for(const steps of data.cover[kind]||[]){
  const ring=[];for(let i=0,x=0,y=0;i<steps.length;i+=2)ring.push([x+=steps[i],y+=steps[i+1]]);
  const ys=ring.map(p=>p[1]),from=Math.max(0,Math.ceil((Math.min(...ys)-box.minY)/CELL-.5)),to=Math.min(rows-1,Math.floor((Math.max(...ys)-box.minY)/CELL-.5));
  for(let row=from;row<=to;row++){
   const y=box.minY+(row+.5)*CELL,cross=[];
   for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,ay]=ring[j],[bx,by]=ring[i];
    if(ay>y!==by>y)cross.push(ax+(y-ay)/(by-ay)*(bx-ax));
   }
   cross.sort((a,b)=>a-b);
   for(let i=0;i+1<cross.length;i+=2){
    const a=Math.max(0,Math.ceil((cross[i]-box.minX)/CELL-.5)),b=Math.min(columns-1,Math.floor((cross[i+1]-box.minX)/CELL-.5));
    if(b>=a)grid.fill(value,row*columns+a,row*columns+b+1);
   }
  }
 }
 return grid;
}
function kindAt(x,y){
 cells();
 const i=Math.floor((x-box.minX)/CELL),j=Math.floor((y-box.minY)/CELL);
 return i<0||j<0||i>=columns||j>=rows?'open':KINDS[grid[j*columns+i]];
}
// Where the painted map does not reach.
function outside(x,y){
 const b=g.SailingLandCover?.BOX;
 return !!g.OuterMapData&&!!b&&(x<b.x0||x>b.x1||y<b.y0||y>b.y1);
}
// Fields lie in blocks about a hundred real metres across, a little askew.
function colourAt(x,y){
 const kind=kindAt(x,y);
 if(kind!=='open')return COLOURS[kind];
 const u=(x*.94+y*.34)/55,v=(y*.94-x*.34)/38;
 return FIELDS[Math.floor(hash(Math.floor(u),Math.floor(v+hash(Math.floor(u),7)))*FIELDS.length)];
}
// The crowns of the mapped woods. The scene builds them sector by sector as
// the boat comes near.
function trees(){
 if(!g.OuterMapData)return [];
 cells();
 const found=[],wood=KINDS.indexOf('wood'),step=11;
 for(let y=box.minY;y<box.maxY;y+=step)for(let x=box.minX;x<box.maxX;x+=step){
  const px=x+step*hash(x,y),py=y+step*hash(y,x),i=Math.floor((px-box.minX)/CELL),j=Math.floor((py-box.minY)/CELL);
  if(grid[j*columns+i]!==wood||!outside(px,py))continue;
  found.push({x:px,y:py,size:5+4*hash(px,py)});
 }
 return found;
}
// The ground under a tree is read when the trees of its sector are built, not
// for the whole sea at the start. False for a crown over the water.
function root(tree){
 if(tree.h!==undefined)return true;
 const world=g.SailingWorld,height=world.heightAt(tree.x,tree.y);
 if(height<.8)return false;
 tree.h=world.shownHeight(tree.x,tree.y,height)-.1;
 return true;
}
// Skjoldnæs Fyr: a granite tower on the north point of Ærø, 22 m to the lantern.
function lighthouse(T,x,y,base){
 const positions=[],colours=[],colour=new T.Color();
 const add=(geometry,tint,level)=>{
  const part=geometry.toNonIndexed(),p=part.attributes.position;colour.set(tint);
  for(let i=0;i<p.count;i++){positions.push(x+p.getX(i),base+level+p.getY(i),-y+p.getZ(i));colours.push(colour.r,colour.g,colour.b);}
  geometry.dispose();part.dispose();
 };
 add(new T.CylinderGeometry(2.9,3.2,2.4,8),'#66625d',.9);
 add(new T.CylinderGeometry(1.85,2.4,18,8),'#6e6a66',11);
 add(new T.CylinderGeometry(2.75,2.3,.9,8),'#4f4c49',20.4);
 add(new T.CylinderGeometry(1.55,1.55,2.3,10),'#d8dcd8',22);
 add(new T.ConeGeometry(1.9,1.7,10),'#3d4a46',24);
 // The keeper's houses, red brick under slate.
 for(const [dx,dz] of [[-8,3],[8,3]]){
  add(new T.BoxGeometry(7,3.4,4.6).translate(dx,0,dz),'#9b4a39',1.6);
  add(new T.CylinderGeometry(0,3.6,2,4,1).rotateY(Math.PI/4).scale(1.4,1,.95).translate(dx,0,dz),'#414a50',4.3);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 geometry.computeVertexNormals();geometry.computeBoundingSphere();
 return new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
}
function build(scene){
 const mark=g.OuterMapData?.landmarks.find(m=>m.id==='skjoldnaes-fyr'),world=g.SailingWorld;
 if(!mark)return;
 // The mapped tower stands a little inland. Keep its foot on dry ground.
 const mesh=lighthouse(scene.T,mark.x,mark.y,Math.max(.3,world.shownHeight(mark.x,mark.y)));
 mesh.name='Skjoldnæs Fyr';scene.coast.add(mesh);
}
g.TackOuterView={outside,colourAt,kindAt,trees,root,build};
})(globalThis);
