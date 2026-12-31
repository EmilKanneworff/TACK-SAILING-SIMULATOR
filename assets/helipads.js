/* Informal helicopter landing places: an "H" painted on the grass of a field by
 * a village. One for every inhabited island, two where its villages lie far
 * apart. Where they are is worked out beforehand (scripts/bake-helipads.cjs) and
 * read from assets/helipad-data.js. World x=east, y=north, z=up.
 *
 * TackHelipads.list() → [{id, island, x, y, z, ground, radius, heading}]
 *   z       height of the drawn land at the middle
 *   ground  SailingWorld.heightAt there, the height the physics uses. Away from
 *           the harbours the land is drawn lower than that on hills.
 *   radius  metres kept free of houses, trees, hedges and roads
 *   heading the way the top of the H points: radians, 0 north, clockwise */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const RADIUS=15;
const hash=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v);};
// Another map than the South Funen one has no landing places yet.
const list=()=>g.TackRegion?.world?[]:(g.TackHelipadData||[]).map(p=>({...p}));
// The paint and the things round it, as triangles about the middle of one place:
// [along right, along the top of the H, height over the ground, colour, shade].
function sketch(seed){
 const paint=[],sock=[];
 // A patch of ground, cut small enough to follow the land. Worn: some bits are
 // thin and greenish, a few are gone.
 const patch=(a,b,c,d,n,m)=>{
  const at=(u,v)=>[0,1].map(k=>(a[k]*(1-u)+b[k]*u)*(1-v)+(d[k]*(1-u)+c[k]*u)*v);
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
   const wear=hash(seed+i*7.3+a[0],j*3.1+a[1]);if(wear<.04)continue;
   const colour=wear<.2?'#c4c7ab':wear<.45?'#dedecf':'#eceade';
   const q=[at(i/n,j/m),at((i+1)/n,j/m),at((i+1)/n,(j+1)/m),at(i/n,(j+1)/m)];
   for(const k of [0,1,2,0,2,3])paint.push([q[k][0],q[k][1],.09,colour,.93+.07*hash(i,j+seed)]);
  }
 };
 const bar=(x0,y0,x1,y1)=>patch([x0,y0],[x1,y0],[x1,y1],[x0,y1],Math.ceil((x1-x0)/.8),Math.ceil((y1-y0)/.8));
 bar(-2.8,-3.6,-1.6,3.6);bar(1.6,-3.6,2.8,3.6);bar(-1.6,-.6,1.6,.6);
 const ring=(k,r,n)=>[r*Math.cos(k*2*Math.PI/n),r*Math.sin(k*2*Math.PI/n)];
 for(let k=0;k<56;k++)patch(ring(k,7.3,56),ring(k,7.9,56),ring(k+1,7.9,56),ring(k+1,7.3,56),1,1);
 // A thing that stands up: its foot follows the ground where it stands.
 const solid=(list,x,y,corners,faces,colour)=>{for(const f of faces)for(const k of f){const [u,v,h]=corners[k];list.push([x+u,y+v,h,colour,1,x,y]);}};
 // Painted stones round the ring.
 for(let k=0;k<8;k++){
  const [x,y]=ring(k+.5,9.6,8),s=.32+.12*hash(seed,k);
  solid(paint,x,y,[[-s,0,0],[0,-s,0],[s,0,0],[0,s,0],[0,0,s*1.1]],[[0,1,4],[1,2,4],[2,3,4],[3,0,4]],'#dedbd0');
 }
 // A small wind sock on a pole, just outside.
 const [x,y]=[-10.5,9];
 solid(sock,x,y,[[-.07,-.04,0],[.07,-.04,0],[0,.08,0],[-.07,-.04,3.4],[.07,-.04,3.4],[0,.08,3.4]],[[0,1,4],[0,4,3],[1,2,5],[1,5,4],[2,0,3],[2,3,5]],'#8d8f8c');
 for(let s=0;s<4;s++){
  const corners=[];for(const k of [0,1]){const r=.34-.06*(s+k),u=(s+k)*.45,drop=3.35-.09*(s+k)**2;for(let j=0;j<5;j++){const a=j*2*Math.PI/5;corners.push([u,r*Math.cos(a),drop+r*Math.sin(a)]);}}
  solid(sock,x,y,corners,[0,1,2,3,4].flatMap(j=>[[j,(j+1)%5,5+(j+1)%5],[j,5+(j+1)%5,5+j]]),s%2?'#ece9df':'#e0631f');
 }
 return {paint,sock};
}
function build(scene){
 const T=scene.T,here=list();
 if(!here.length)return;
 const plans=here.map((pad,i)=>{
  const sin=Math.sin(pad.heading),cos=Math.cos(pad.heading),turn=(u,v)=>[pad.x+u*cos+v*sin,pad.y-u*sin+v*cos];
  const {paint,sock}=sketch(i*31+1);
  return {pad,most:paint.length,points:[...paint,...sock].map(([u,v,h,colour,shade,fu,fv])=>({at:turn(u,v),foot:fu===undefined?turn(u,v):turn(fu,fv),h,colour,shade}))};
 });
 // Only the few tiles of ground under a place are looked through: all of them
 // would be felt at the start.
 const near=scene.coastTerrain.filter(({geometry:{boundingBox:b}})=>here.some(p=>p.x+RADIUS>b.min.x&&p.x-RADIUS<b.max.x&&-p.y+RADIUS>b.min.z&&-p.y-RADIUS<b.max.z));
 const ground=g.SailingCoast.drawn(near,plans.flatMap(p=>p.points.map(q=>q.foot)),Infinity);
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6});
 material.onBeforeCompile=shader=>{
  scene.simpleLandMaterial.onBeforeCompile(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
 };
 const colour=new T.Color();
 scene.helipads=plans.map(({pad,most,points})=>{
  const at=[],tint=[];
  for(const {at:[x,y],foot,h,colour:hex,shade} of points){
   at.push(x,(ground(...foot)??pad.z)+h,-y);
   colour.set(hex);tint.push(colour.r*shade,colour.g*shade,colour.b*shade);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(at,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geometry.computeVertexNormals();
  // The paint and the stones are lit from the sky.
  for(let i=0;i<most;i++)geometry.attributes.normal.setXYZ(i,0,1,0);
  const mesh=scene.mesh(geometry,material,scene.coastDecorations);
  mesh.name='Landingsplads '+pad.island;mesh.receiveShadow=true;
  mesh.userData.painted=most;scene.coastDetail(mesh,2);
  return mesh;
 });
 quality(scene);
}
// Low leaves out the wind sock: it is the last part of each mesh.
function quality(scene){
 for(const mesh of scene.helipads||[])mesh.geometry.setDrawRange(0,scene.quality==='low'?mesh.userData.painted:Infinity);
}
g.TackHelipads={list,build,level:quality};
});
