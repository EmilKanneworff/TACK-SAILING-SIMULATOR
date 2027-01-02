// A boat baked over the budget (fleet.js bake) is made in the picture she is
// first needed, so it must be quick, and look as three.js itself would draw her.
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const T=require('../assets/three-r160.min.js');
// In this context, not a new one: there every call of Math is slow, and the
// times below would say nothing.
globalThis.TackSimulation={physics:{},cloth:{}};
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../assets/fleet.js'),'utf8'));
const scene={T,scene:new T.Group(),mesh(geometry,material,parent){const made=new T.Mesh(geometry,material);parent.add(made);return made;}};

// A hull with every sort of mesh bake reads: indexed and not, mirrored, painted,
// on the boom, a sail and a sailor.
function boat(fine){
 const hull=new T.Group(),boomPivot=new T.Group(),sailor=new T.Group();
 hull.position.set(1,2,3);hull.rotation.set(.1,.7,-.05);boomPivot.position.set(.4,1.1,0);boomPivot.rotation.y=.35;
 hull.add(boomPivot,sailor);
 const add=(parent,geometry,options,at)=>{const m=new T.Mesh(geometry,new T.MeshLambertMaterial(options));m.position.set(...at);m.rotation.set(.3,at[0],.2);parent.add(m);return m;};
 add(hull,new T.SphereGeometry(1,fine,fine),{color:'#3366aa'},[0,0,0]);
 add(hull,new T.BoxGeometry(1,2,3).toNonIndexed(),{color:'#aa6633'},[2,0,1]).scale.set(-1,1,1);
 const painted=new T.PlaneGeometry(2,2,fine,fine),colours=new Float32Array(painted.getAttribute('position').count*3).map((_,i)=>(i%7)/7);
 painted.setAttribute('color',new T.BufferAttribute(colours,3));
 add(hull,painted,{color:'#ffffff',vertexColors:true},[0,3,0]);
 add(boomPivot,new T.CylinderGeometry(.1,.1,4,fine),{color:'#777777'},[1,0,0]);
 add(hull,new T.PlaneGeometry(3,5,fine,fine),{color:'#eeeeee'},[0,4,0]).userData.grid=true;
 add(sailor,new T.SphereGeometry(.3,fine,8),{color:'#cc2222'},[-1,1,0]);
 return {boatId:'test',hull,boomPivot,sailor};
}

// The plain way: every corner through three.js, the normals by computeVertexNormals.
function plain(actor){
 const {hull,boomPivot:pivot}=actor;hull.updateWorldMatrix(true,true);
 const fromHull=hull.matrixWorld.clone().invert(),fromBoom=new T.Matrix4().makeTranslation(pivot.position).multiply(pivot.matrixWorld.clone().invert());
 const parts={fixed:[],crew:[],boom:[],sails:[]},point=new T.Vector3();
 const within=(o,group)=>{for(;o&&o!==hull;o=o.parent)if(o===group)return true;return false;};
 hull.traverseVisible(o=>{
  if(!o.isMesh)return;
  const name=within(o,pivot)?'boom':within(o,actor.sailor)?'crew':o.userData.grid?'sails':'fixed',out=parts[name];
  const position=o.geometry.getAttribute('position'),index=o.geometry.index,painted=o.material.vertexColors&&o.geometry.getAttribute('color');
  const local=new T.Matrix4().multiplyMatrices(name==='boom'?fromBoom:fromHull,o.matrixWorld),flip=local.determinant()<0,{r,g,b}=o.material.color;
  for(let i=0;i<(index||position).count;i++){
   const turned=flip&&i%3?i+(i%3===1?1:-1):i,v=index?index.getX(turned):turned;
   point.fromBufferAttribute(position,v).applyMatrix4(local);
   out.push(point.x,point.y,point.z,painted?r*painted.getX(v):r,painted?g*painted.getY(v):g,painted?b*painted.getZ(v):b);
  }
 });
 return Object.values(parts).map(values=>{
  const geometry=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(new Float32Array(values),6);
  geometry.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0));
  geometry.setAttribute('color',new T.InterleavedBufferAttribute(buffer,3,3));
  geometry.computeVertexNormals();return geometry;
 });
}
const bake=actor=>globalThis.FriVindFleet.prototype.bake.call({},scene,actor);

test('a baked boat is, number for number, what three.js itself would make of her',()=>{
 const actor=boat(16),expected=plain(actor),lite=bake(actor);
 assert.strictEqual(lite.meshes.length,expected.length);
 lite.meshes.forEach((mesh,i)=>{for(const name of ['position','color','normal']){
  const got=mesh.geometry.getAttribute(name),want=expected[i].getAttribute(name);
  assert.deepStrictEqual((got.data||got).array,(want.data||want).array,name+' of mesh '+i);
 }});
});

test('a boat of a hundred thousand corners is baked in far less than the plain way',()=>{
 const actor=boat(96),time=f=>{const all=[];for(let i=0;i<9;i++){const t=performance.now();f(actor);all.push(performance.now()-t);}return all.sort((a,b)=>a-b)[4];};
 assert.ok(bake(actor).meshes.reduce((n,m)=>n+m.geometry.getAttribute('position').count,0)>1e5);
 const slow=time(plain),quick=time(bake);
 assert.ok(quick<slow*.6,`bake ${quick.toFixed(1)} ms against ${slow.toFixed(1)} ms`);
});
