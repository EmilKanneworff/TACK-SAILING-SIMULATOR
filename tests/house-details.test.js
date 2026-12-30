'use strict';
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const {check,all}=require('../scripts/husfabrik-beskriv.cjs');
const made=require('../assets/house-details.js'),parts=require('../assets/house-parts.js');
const root=path.resolve(__dirname,'..');
const CELL=new Proxy({},{get:()=>0});
// A writer that only notes what is drawn.
function writer(){
 const points=[];
 return {points,face:v=>points.push(...v),box:(x,y,z,...rest)=>points.push([x,y,z]),spar:(a,b)=>points.push(a,b),solid(){},mesh(){}};
}
const draw=house=>{
 const out=writer(),boxes=house.floeje_rammer?[[0,0,20,16]]:house.floeje.map((w,i)=>[i*25,0,20,9]);
 const counts=parts.house(out,CELL,house,boxes,.3,{eaves:5,ridge:8,level:()=>({floor:1,base:0})});
 return {out,counts};
};

test('every value in a description says where it came from',()=>{
 const houses=all();
 assert.ok(houses.length>=10);
 for(const house of houses)check(house,house.id);
 const bad=structuredClone(houses[0]);bad.etager={v:2,kilde:'set'};
 assert.throws(()=>check(bad,'x'),/Unknown source/);
 const bare=structuredClone(houses[0]);bare.floeje[0].sider[Object.keys(bare.floeje[0].sider)[0]].vaeg='#ffffff';
 assert.throws(()=>check(bare,'x'),/without a source/);
});
test('the file the game loads holds what the descriptions say',()=>{
 const expected={};
 for(const house of all()){const {spil,...rest}=check(house,house.id);expected[spil]=rest;}
 assert.deepStrictEqual(made,JSON.parse(JSON.stringify(expected)));
});
test('every described house is built from the parts, with numbers only',()=>{
 const sum=list=>(list||[]).reduce((n,row)=>n+row.x.length,0);
 for(const house of Object.values(made)){
  const {out,counts}=draw(house);
  assert.ok(out.points.length>50);
  for(const p of out.points)assert.ok(p.every(Number.isFinite),'not a number in a house');
  assert.equal(counts.skorstene,(house.skorstene||[]).length);
  assert.equal(counts.porte,house.floeje.reduce((n,w)=>n+Object.values(w.sider||{}).reduce((m,s)=>m+(s.porte||[]).length,0),0));
  const facade=house.floeje.reduce((n,w)=>n+Object.values(w.sider||{}).reduce((m,s)=>m+sum(s.vinduer),0),0);
  assert.ok(counts.vinduer>=facade);
 }
});
test('the close house takes the place of the simple one near the player only',()=>{
 const array=Uint16Array.from({length:12},(_,i)=>i),simple={geometry:{index:{array,needsUpdate:false}},layers:{mask:1}};
 let built=0;
 const list=[{x:0,y:0,from:3,to:9,make(){built++;return {layers:{mask:0},visible:true};}}],group={add(){}};
 parts.near(list,simple,group,parts.REACH+1,0,true);
 parts.near(list,simple,group,0,0,false);
 assert.equal(built,0,'nothing is built far away or on Low');
 parts.near(list,simple,group,10,0,true);
 assert.deepStrictEqual([...array],[0,1,2,3,3,3,3,3,3,9,10,11]);
 parts.near(list,simple,group,parts.REACH+1,0,true);
 assert.deepStrictEqual([...array],[0,1,2,3,4,5,6,7,8,9,10,11]);
 assert.equal(list[0].mesh.visible,false);
 parts.near(list,simple,group,10,0,true);
 assert.equal(built,1,'built once');
});
test('the page loads the descriptions and the parts',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),at=name=>html.indexOf('assets/'+name);
 assert.ok(at('house-details.js')>0&&at('house-details.js')<at('house-parts.js'));
 assert.ok(at('house-parts.js')>0);
});
