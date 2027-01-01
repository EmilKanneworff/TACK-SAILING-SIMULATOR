'use strict';
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const {check,all,rough,records,asset}=require('../scripts/husfabrik-beskriv.cjs');
const stored=require('../assets/house-details.js'),parts=require('../assets/house-parts.js');
const made=Object.fromEntries(Object.entries(stored).map(([id,r])=>{
 const house=parts.unpack(r);
 // A roughly read house gets its openings from the boxes it is built in.
 return [id,house.grov?parts.rules(house,[[0,0,20,9]],.3,5):house];
}));
const root=path.resolve(__dirname,'..');
const CELL=new Proxy({},{get:()=>0});
// A writer that only notes what is drawn.
function writer(){
 const points=[];
 return {points,face:v=>points.push(...v),box:(x,y,z,...rest)=>points.push([x,y,z]),spar:(a,b)=>points.push(a,b),solid(){},mesh(){}};
}
const draw=(house,far)=>{
 const out=writer(),boxes=house.floeje_rammer?[[0,0,20,16]]:house.floeje.map((w,i)=>[i*25,0,20,9]);
 const counts=parts.house(out,CELL,house,boxes,.3,{eaves:5,ridge:8,level:()=>({floor:1,base:0}),far});
 return {out,counts};
};

test('every reading can be built, and a broken one is refused',()=>{
 const houses=all();
 assert.ok(houses.length>=40);
 assert.equal(new Set(houses.map(h=>h.s)).size,houses.length,'one reading a house');
 for(const house of houses)check(house);
 const bad=structuredClone(houses[0]);bad.t[1]='grey';
 assert.throws(()=>check(bad),/roof/);
 const gap=structuredClone(houses[0]);gap.f[0]={S:{w:[[[1.4],1,1,1]]}};
 assert.throws(()=>check(gap),/window row/);
});
test('the file the game loads holds what the readings say, and nothing about the reading',()=>{
 assert.deepStrictEqual(stored,JSON.parse(JSON.stringify(asset(records()))));
 assert.ok(JSON.stringify(stored).length/Object.keys(stored).length<1500,'a house stays small to download');
});
test('a count of windows spreads them evenly',()=>{
 assert.deepStrictEqual(parts.unpack({v:['#ffffff','puds'],so:[0,'#000000'],e:1,t:['sadel','#000000','tegl'],f:[{S:{w:[[4,1,1,1]]}}]}).floeje[0].sider.S.vinduer[0].x,[.125,.375,.625,.875]);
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
test('the close houses take the place of the simple ones near the player, as one mesh',()=>{
 const array=Uint16Array.from({length:12},(_,i)=>i),simple={geometry:{index:{array,needsUpdate:false}},layers:{mask:1}};
 class Attribute{constructor(array,itemSize){this.array=array;this.itemSize=itemSize;this.count=array.length/itemSize;}}
 class Geometry{constructor(){this.attributes={};}setAttribute(n,a){this.attributes[n]=a;}setIndex(i){this.index=i;}computeBoundingSphere(){}dispose(){}}
 class Mesh{constructor(geometry){this.geometry=geometry||new Geometry();this.layers={mask:0};this.visible=true;}}
 let built=0;
 const make=()=>{built++;const m=new Mesh();m.geometry.setAttribute('position',new Attribute(new Float32Array(9),3));m.geometry.index={array:[0,1,2]};return m;};
 const list=[{x:0,y:0,from:3,to:6,make},{x:5,y:0,from:6,to:9,make}],held=new Set(),group={add:m=>held.add(m),remove:m=>held.delete(m)};
 parts.near(list,simple,group,parts.REACH+10,0,true);
 parts.near(list,simple,group,0,0,false);
 assert.equal(built,0,'nothing is built far away or on Low');
 parts.near(list,simple,group,2,0,true);
 assert.deepStrictEqual([...array],[0,1,2,3,3,3,6,6,6,9,10,11]);
 assert.equal(held.size,1,'one draw call for both');
 assert.deepStrictEqual([...held][0].geometry.index,[0,1,2,3,4,5]);
 parts.near(list,simple,group,parts.REACH+10,0,true);
 assert.deepStrictEqual([...array],[0,1,2,3,4,5,6,7,8,9,10,11]);
 assert.equal(list.mesh.visible,false);
 parts.near(list,simple,group,2,0,true);
 assert.equal(built,2,'each built once');
 assert.equal(held.size,1);
});
test('the page loads the descriptions and the parts',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),at=name=>html.indexOf('assets/'+name);
 assert.ok(at('house-details.js')>0&&at('house-details.js')<at('house-parts.js'));
 assert.ok(at('house-parts.js')>0);
});
const triangles=(house,far)=>{
 let n=0;const out={face:v=>n+=v.length-2,box:()=>n+=12,spar:()=>n+=12};
 parts.house(out,CELL,house,house.floeje_rammer?[[0,0,20,16]]:house.floeje.map((w,i)=>[i*25,0,20,9]),.3,{eaves:5,ridge:8,level:()=>({floor:1,base:0}),far});
 return n;
};
test('from afar a house is the same shell with far less in it',()=>{
 for(const house of Object.values(made)){
  const near=draw(house),far=draw(house,true);
  assert.deepStrictEqual(far.counts,near.counts,'the same openings in both');
  assert.ok(triangles(house,true)<triangles(house)*.75);
 }
});
test('every face of an arched window looks out of its wall',()=>{
 const faces=[],out={face:v=>faces.push(v),box(){},spar(){}};
 const at=(t,h,o=0)=>[t*10,h,o];
 parts.parts.window(out,{p:at,length:10},.5,1,{b:1.2,h:2,bue:1,fag:2});
 for(const [a,b,c] of faces.filter(f=>f.length===3))assert.ok((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0,'a face turned inward is not drawn');
});
test('a round outline is a tank, not a house',()=>{
 const world={};for(const name of ['archipelago','sea-chart','island-towns','house-factory'])require('../assets/'+name)(world);
 const tanks=Object.entries(world.HouseFactory).filter(([,h])=>h.type==='tank');
 assert.ok(tanks.some(([id])=>id==='396312365'),'the slurry tank on Lyo');
 for(const [id,h] of tanks){assert.ok(h.across>5&&h.across<30,id);assert.equal(made[id],undefined);}
});
test('the reader asks only for houses not yet read from these photographs',()=>{
 const reader=require('../scripts/husfabrik-laes.cjs'),done=[{i:'1',d:'2025-04-01'},{i:'2',d:'2023-04-01'}];
 assert.deepStrictEqual(reader.todo(['1','2','3'],{1:'2025-04-01',2:'2025-04-01',3:'2025-04-01'},done),['2','3']);
 assert.deepStrictEqual(reader.groups([1,2,3,4,5],2),[[1,2],[3,4],[5]]);
 assert.deepStrictEqual(reader.answers('Here:\n{"i":"1"}\n\n {"i":"2"}\ndone'),[{i:'1'},{i:'2'}]);
 assert.deepStrictEqual(reader.answers('```json\n{"i":"3",\n "q":["a } brace"]}\n```'),[{i:'3',q:['a } brace']}]);
 assert.equal(reader.imageTokens([280,281]),110);
 const calls=Array(10).fill({own:1000,houses:4}),cheap=reader.estimate(calls,700,'claude-haiku-5-5'),dear=reader.estimate(calls,700,'claude-sonnet-5-6');
 assert.ok(cheap.usd<dear.usd&&cheap.usd<cheap.most,'the ceiling is above the guess');
 assert.throws(()=>reader.estimate(calls,700,'some-model'),/No price/);
});
test('gables can be turned, and stepped gables stand above the roof',()=>{
 const wing=more=>parts.unpack({v:['#ffffff','puds'],so:[0,'#000000'],e:1,t:['sadel','#000000','tegl'],f:[{S:{},...more}]});
 const span=house=>{const points=[],out={face:v=>points.push(...v),spar(){},box:(x,y,z,w,h)=>points.push([x,y+h,z])};parts.house(out,CELL,house,[[0,0,12,8]],0,{eaves:3,ridge:6,level:()=>({floor:0,base:0})});const at=Math.max(...points.map(p=>p[1]));return [at,points.filter(p=>p[1]>5.9&&p[1]<6.01&&Math.abs(p[0])<.01).length>0];};
 assert.ok(span(wing({}))[0]<6.3,'ridge at its height');
 assert.equal(span(wing({gavle:'N'}))[1],true,'the ridge now runs north');
 assert.ok(span(wing({kam:1}))[0]>6.3);
});
test('a reading scores 100 against itself and less when it differs',()=>{
 const {score}=require('../scripts/husfabrik-score.cjs'),house=all().find(h=>h.sk&&h.f[0].S?.w);
 assert.equal(Math.round(score(house,house).total),100);
 const worse=structuredClone(house);delete worse.sk;worse.t[0]=worse.t[0]==='fladt'?'sadel':'fladt';worse.f[0].S.w=[];
 const got=score(house,worse);
 assert.ok(got.total<80&&got.fields.skorstene===0&&got.fields.tagform===0&&got.fields.vinduer<1);
 assert.equal(score(house,undefined).total,0);
});
test('no house is kept twice',()=>{
 const ids=all().map(r=>r.i);assert.strictEqual(new Set(ids).size,ids.length);
});
test('balconies, barrel dormers and many-sided wings are built on any house',()=>{
 const house={v:['#e0d0a0','puds'],so:[0.3,'#555555'],e:2,t:['sadel','#aa6655','tegl'],
  f:[{S:{w:[[2,1,1,1]]}}],al:[[0,'S',0.5,3,3]],kv:[[0,'N',0.5,2,1.5,'toende',1]]};
 const build=r=>draw(parts.unpack(r)),plain=build({...house,al:undefined,kv:undefined}),both=build(house),eight=build({...house,al:undefined,kv:undefined,f:[{kanter:8,S:{w:[[1,0.7,1,1]]},SE:{w:[[1,0.7,1,1]]},NW:{d:[[0.5,1,2]]}}]});
 assert.equal(both.counts.altaner,1);assert.equal(both.counts.kviste,1);
 assert.ok(both.out.points.length>plain.out.points.length+40);
 assert.deepStrictEqual([eight.counts.vinduer,eight.counts.doere],[2,1]);
 for(const {out} of [both,eight])for(const p of out.points)assert.ok(p.every(Number.isFinite));
});
test('a round footprint is known from its outline',()=>{
 const {round}=require('../scripts/husfabrik-beskriv.cjs');
 const many=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4)*3,Math.sin(i*Math.PI/4)*3]);
 assert.ok(round(many));assert.ok(!round([[0,0],[6,0],[6,5],[0,5]]));
});
test('every roof form a reading may name is built with nothing more said',()=>{
 for(const form of ['sadel','valm','halvvalm','fladt','ensidig']){
  const house=parts.unpack({v:['#e0d0a0','puds'],so:[0.3,'#555555'],e:1,t:[form,'#aa6655','pap'],f:[{S:{w:[[2,1,1,1]]}}]});
  const {out}=draw(house);
  assert.ok(out.points.length>50,form);
  for(const p of out.points)assert.ok(p.every(Number.isFinite),form);
 }
});
test('a roughly read block can carry balconies on its long walls',()=>{
 const record={k:'blok',v:['#ffffff','puds'],t:['fladt','#80817e','pap'],e:3,do:'S',al:1};
 check({i:'x',s:1,...record});
 const made=parts.rules(parts.unpack(record),[[0,0,60,12]],0,6.4);
 assert.ok(draw(made).counts.altaner>0);
 assert.ok(made.altaner.length>=20&&made.altaner.every(q=>q.z>0&&q.z<6.4&&q.x>0&&q.x<1));
 assert.equal(new Set(made.altaner.map(q=>q.side)).size,2);
 assert.equal(parts.rules(parts.unpack({...record,al:undefined}),[[0,0,60,12]],0,6.4).altaner,undefined);
});
test('a roughly read house gets openings for its real walls, whatever its kind',()=>{
 for(const kind of Object.keys(parts.KINDS))for(const [w,d] of [[3,2.5],[9,22],[40,11]])for(const eaves of [1.8,3,6.5]){
  const record={k:kind,v:['#ffffff','puds'],t:['sadel','#aa6655','tegl'],e:1.5,do:'S',sk:2,kv:{N:2},ov:{S:2},p:{E:2}};
  check({i:'x',s:1,...record});
  const made=parts.rules(parts.unpack(record),[[0,0,w,d]],.3,eaves);
  for(const side of Object.values(made.floeje[0].sider)){
   for(const row of side.vinduer||[])assert.ok(row.h>0&&row.b>0&&row.z>=0&&row.x.every(x=>x>0&&x<1),kind);
   for(const q of [...side.doere||[],...side.porte||[]])assert.ok(q.h>0&&q.b>0&&q.x>0&&q.x<1,kind);
  }
  const {out}=draw(made);
  for(const p of out.points)assert.ok(p.every(Number.isFinite),kind+' '+w+'x'+d);
 }
 assert.ok(rough().every(r=>r.d&&r.s),'each says which house and which photographs');
 assert.equal(new Set(rough().map(r=>r.s)).size,rough().length,'one rough reading a house');
 const world={};for(const name of ['archipelago','sea-chart','island-towns','outer-towns'])require('../assets/'+name)(world);
 const game=new Set([...world.SeaChart.ports.flatMap(p=>[...p.buildings||[],...p.town||[]]),...world.IslandTowns.flatMap(t=>t.houses)].map(h=>h[0]));
 require('../assets/oeresund-data')(world);
 for(const port of world.TackRegionData.oeresund.chart.ports)for(const h of [...port.buildings||[],...port.town||[]])game.add(h[0]);
 for(const r of rough())assert.ok(game.has(r.s),'a house the game does not have: '+r.s);
});

test('sheds and small roughly read houses are the simple house from afar, others are not',()=>{
 require('../assets/house-parts.js');const {slight}=globalThis.TackHouseParts;
 assert.ok(slight({k:'skur'},[0,0,20,10]));
 assert.ok(slight({k:'hus'},[0,0,10,8]));
 assert.ok(!slight({k:'hus'},[0,0,20,10]));
 assert.ok(!slight({k:'hus'},[0,0,10,8,5,0,10,8]),'the wings count together');
 assert.ok(!slight({},[0,0,6,4]),'a house read in full keeps its own model');
});
