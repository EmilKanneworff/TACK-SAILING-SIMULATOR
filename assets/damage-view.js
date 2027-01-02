/* What one sees and hears of a damaged craft: wreckage, fire, smoke, sparks,
 * the crew jumping clear, the sound of each stage and a short camera that
 * follows. The rules are in assets/simulation/damage.js. Everything here is
 * driven from one call per frame, TackDamageView.frame(scene, s, env, dt), and
 * reads the boat (SAILING_GAME.state) or the flying craft (TackAirMode). No
 * craft is named here.
 *
 * Damage is local: in a shared game it is off, for the others would not see it.
 */
(function(global){
'use strict';
const D=()=>global.TackDamage,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),rnd=(a,b)=>a+Math.random()*(b-a);
const NAMES=['','Let skade','Hård skade','Voldsomt havari'];
const WORDS={sail:['','skrammer og ryk','revne i skroget og knækket bom','masten knækkede'],
 inflatable:['','hun hoppede tilbage','en ponton er punkteret','hun væltede rundt'],
 motor:['','skrammer i siden','hul i skroget: hun tager vand ind og synker','motorbrand'],
 big:['','et tungt stød','stævnen er bulet','brand om bord'],
 jetski:['','føreren røg i vandet','maskinen rullede rundt','brand'],
 seaplane:['','et hårdt slag på pontonerne','knækket vinge','hun eksploderede'],
 helicopter:['','hård landing på mederne','rotoren knækkede','hun blev revet fra hinanden']};
const CAMERA_SECONDS=[0,3,7,10];
let run=null,lastTime=performance.now();

// ---- One wreck at a time -----------------------------------------------------
function begin(scene,key,card,air){
 end();const T=scene.T;
 run={scene,key,card,air,d:D().create(card),parts:[],puffs:[],people:[],group:new T.Group(),n:0,prev:null,hole:null,camera:null,hidden:[],kept:[],bent:[],rig:null,fireAt:null,burst:0,world:null,shown:[]};
 scene.scene.add(run.group);
 warm(scene);
}
// The drawing programs a wreck needs (the smoke and fire clouds, the splinters,
// the hole, the fallen rig) are asked for when she is taken out, so the moment
// of the blow does not stand still while the graphics card builds them. The
// materials are kept, so that their programs stay.
const warmed=new WeakSet();let warmKit=null;
function warm(scene){
 const Ahead=global.TackShaderAhead;if(!Ahead||warmed.has(scene)||!scene.renderer)return;warmed.add(scene);
 const T=scene.T;
 if(!warmKit){
  const holder=new T.Group(),box=new T.BoxGeometry(.01,.01,.01);
  const smoke=cloud(T,holder,T.NormalBlending),glow=cloud(T,holder,T.AdditiveBlending);
  warmKit=[smoke.mesh,glow.mesh,...[new T.MeshLambertMaterial(),new T.MeshStandardMaterial(),new T.MeshBasicMaterial({side:T.DoubleSide})].map(m=>new T.Mesh(box,m))];
 }
 try{Ahead.compile(scene,warmKit);}catch(error){global.TackCrashLog?.record('contained',error,{part:'havari-forvarmning'});}
}
function end(){
 const r=run;run=null;if(!r)return;
 r.group.parent?.remove(r.group);for(const c of [r.cloud,r.glow])if(c){c.geometry.dispose();c.material.dispose();}
 for(const o of [r.hole,r.rig]){if(!o)continue;o.parent?.remove(o);release(o);}
 release(r.group);
 for(const [mesh,was] of r.bent){mesh.geometry.dispose();mesh.geometry=was;}
 for(const o of r.hidden)o.visible=true;

}

// Frees what was made here; copies that share the model's own shapes are left.
function release(root){root.traverse(o=>{if(o.geometry?.userData.own)o.geometry.dispose();});}
// A cloned shape shares its userData with the model's own, so it gets a new one.
const own=g=>(g.userData={...g.userData,own:true},g);

// Bends her shape: `move` is given each corner of each still mesh, in the frame
// of `ref`, and returns true if it moved it. The model's own shapes are kept
// and put back afterwards.
function bend(root,ref,move){
 const r=run,T=r.scene.T,v=new T.Vector3();ref.updateWorldMatrix(true,true);root.updateWorldMatrix(true,true);
 const into=ref.matrixWorld.clone().invert();
 root.traverse(o=>{const at=o.geometry?.attributes.position;
  if(!o.isMesh||o.isInstancedMesh||!o.visible||!at||at.usage===T.DynamicDrawUsage||o.parent===r.hole||o===r.hole)return;
  const to=into.clone().multiply(o.matrixWorld),back=to.clone().invert();let copy=null;
  for(let i=0;i<at.count;i++){v.fromBufferAttribute(at,i).applyMatrix4(to);if(!move(v))continue;
   copy??=o.geometry.clone();v.applyMatrix4(back);copy.attributes.position.setXYZ(i,v.x,v.y,v.z);}
  if(copy){copy.computeVertexNormals();copy.computeBoundingSphere();r.bent.push([o,o.geometry]);o.geometry=copy;}
 });
}

// The rig comes down: copies of all that stands high are laid over the side
// about the mast's foot, and the standing ones are put away.
function fellRig(){
 const r=run,T=r.scene.T,hull=r.scene.hull,rig=r.scene.rig||{},deck=r.card.deckY||.3,top=rig.mastTop||r.card.mastTop||6;
 hull.updateWorldMatrix(true,true);
 const into=hull.matrixWorld.clone().invert(),box=new T.Box3(),found=[];
 const crew=new Set();for(const o of [r.scene.sailor,...(r.scene.racingCrew||[]).map(c=>c.person?.group)])o?.traverse(c=>crew.add(c));
 const boom=new Set();r.scene.boomPivot?.traverse(c=>boom.add(c));
 hull.traverse(o=>{if(!(o.isMesh||o.isLine)||!o.visible||!o.geometry?.attributes.position||crew.has(o)||o===r.hole||o.parent===r.hole)return;
  o.geometry.computeBoundingBox();const to=into.clone().multiply(o.matrixWorld);box.copy(o.geometry.boundingBox).applyMatrix4(to);
  if(boom.has(o)||box.max.y>deck+(top-deck)*.3&&box.max.y+box.min.y>2*(deck+.3))found.push([o,to]);});
 const foot=new T.Vector3(rig.mastX??r.card.mastX??0,deck+.25,0),pivot=new T.Group(),inner=new T.Group();
 pivot.position.copy(foot);inner.position.copy(foot).negate();pivot.add(inner);
 for(const [o,to] of found){const c=o.clone(false);c.matrixAutoUpdate=false;c.matrix.copy(to);c.visible=true;c.frustumCulled=false;inner.add(c);o.visible=false;r.kept.push(o);r.hidden.push(o);}
 hull.add(pivot);r.rig=pivot;
}

// The boom snaps: two pieces stand in for it, the outer one down, and what was
// set on it (sail, cover, lines) sags with it. Her own are put away.
function breakBoom(){
 const r=run,T=r.scene.T,pivot=r.scene.boomPivot,whole=r.scene.boom,length=r.scene.rig?.boomLength||r.card.boomLength,hull=r.scene.hull;
 if(!pivot||!length||!pivot.visible)return;
 let material=whole?.isMesh?whole.material:null;pivot.traverse(o=>{if(!material&&o.isMesh)material=o.material;});
 material??=new T.MeshStandardMaterial({color:'#3b3f44'});
 const group=new T.Group(),radius=Math.max(.03,length*.016),drop=Math.max(.4,((r.scene.rig?.boomY??1.5)-(r.card.deckY||.3))*.9);
 const snap=.45,slope=Math.atan2(drop,length*(1-snap));
 const piece=(from,to,angle)=>{const long=to-from,g=own(new T.CylinderGeometry(radius,radius,long,8));g.rotateZ(Math.PI/2);g.translate(-long/2,0,0);const m=new T.Mesh(g,material);m.position.x=-from;m.rotation.z=angle;group.add(m);};
 piece(0,length*snap,0);piece(length*(snap+.03),length*1.02,slope);
 pivot.updateWorldMatrix(true,true);hull.updateWorldMatrix(true,true);
 const into=pivot.matrixWorld.clone().invert(),box=new T.Box3(),mid=new T.Vector3(),v=new T.Vector3();
 const crew=new Set();for(const o of [r.scene.sailor,...(r.scene.racingCrew||[]).map(c=>c.person?.group)])o?.traverse(c=>crew.add(c));
 const found=[];
 hull.traverse(o=>{if(!(o.isMesh||o.isLine)||o.isInstancedMesh||!o.visible||!o.geometry?.attributes.position||crew.has(o)||o===r.hole)return;
  o.geometry.computeBoundingBox();const to=into.clone().multiply(o.matrixWorld);box.copy(o.geometry.boundingBox).applyMatrix4(to);box.getCenter(mid);
  if(o===whole||mid.x<-.15&&box.min.x<-length*snap&&box.min.x>-length*1.5&&mid.y>-.4&&Math.abs(mid.z)<length*.4)found.push([o,to]);});
 for(const [o,to] of found){
  o.visible=false;r.kept.push(o);r.hidden.push(o);if(o===whole)continue;
  const g=own(o.geometry.clone()),at=g.attributes.position;g.applyMatrix4(to);
  for(let i=0;i<at.count;i++){v.fromBufferAttribute(at,i);const u=-v.x/length;if(u<=snap)continue;at.setY(i,v.y-Math.min(1,(u-snap)/(1-snap))*drop*clamp(1-v.y/(length*1.3),0,1));}
  g.computeVertexNormals();const copy=o.clone(false);copy.geometry=g;copy.position.set(0,0,0);copy.quaternion.identity();copy.scale.set(1,1,1);copy.matrixAutoUpdate=true;copy.visible=true;copy.frustumCulled=false;group.add(copy);
 }
 pivot.add(group);r.rig=group;
 const q=pivot.localToWorld(new T.Vector3(-length*snap,0,0));splinters(10,[q.x,-q.z,q.y],'#20272b',3,1,.22);
}

// Cuts a merged model into chunks and throws them: for craft whose still parts
// are one mesh. Each chunk keeps its colour.
function shatter(model,throwAt,most=30){
 const T=run.scene.T,cells=new Map(),v=new T.Vector3();model.updateMatrixWorld(true);
 const into=model.matrixWorld.clone().invert();
 model.traverse(o=>{const g=o.geometry,at=g?.attributes.position;if(!o.isMesh||!o.visible||!at||o.material?.transparent&&o.material.opacity<.6)return;
  const to=into.clone().multiply(o.matrixWorld),index=g.index,count=index?index.count:at.count,names=Object.keys(g.attributes);
  for(let i=0;i+2<count;i+=3){const ids=[0,1,2].map(k=>index?index.getX(i+k):i+k);v.fromBufferAttribute(at,ids[0]).applyMatrix4(to);
   const key=o.uuid+':'+Math.round(v.x/1.6)+':'+Math.round(v.y/1.4)+':'+Math.round(v.z/1.8);
   let c=cells.get(key);if(!c)cells.set(key,c={o,names,ids:[]});c.ids.push(...ids);}
 });
 const list=[...cells.values()].sort((a,b)=>b.ids.length-a.ids.length).slice(0,most);
 for(const c of list){
  const g=own(new T.BufferGeometry());
  for(const name of c.names){const a=c.o.geometry.attributes[name],n=a.itemSize,data=new Float32Array(c.ids.length*n);
   c.ids.forEach((id,i)=>{data[i*n]=a.getX(id);if(n>1)data[i*n+1]=a.getY(id);if(n>2)data[i*n+2]=a.getZ(id);if(n>3)data[i*n+3]=a.getW(id);});g.setAttribute(name,new T.BufferAttribute(data,n,false));}
  g.applyMatrix4(c.o.matrixWorld);g.computeBoundingBox();const mid=g.boundingBox.getCenter(new T.Vector3()),size=g.boundingBox.getSize(new T.Vector3());g.translate(-mid.x,-mid.y,-mid.z);
  const material=c.o.material,wrap=new T.Group();wrap.add(new T.Mesh(g,material));
  part(wrap,{x:mid.x,y:-mid.z,z:mid.y,size:Math.min(1.2,Math.max(size.x,size.y,size.z)),floats:Math.random()<.7,drag:.25,...throwAt({at:mid})});
 }
 return list.length;
}

// ---- Smoke, fire and sparks: two clouds of soft dots, two draw calls ---------
const MAX_PUFFS=420,LOW_PUFFS=180;
function cloud(T,parent,blending){
 const g=new T.BufferGeometry(),make=(name,n)=>{const a=new T.BufferAttribute(new Float32Array(MAX_PUFFS*n),n).setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a;};
 make('position',3);make('tint',4);make('size',1);make('seed',1);g.setDrawRange(0,0);
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending,uniforms:{pixels:{value:700},rough:{value:blending===T.AdditiveBlending?.5:.9}},
  vertexShader:`attribute vec4 tint;attribute float size;attribute float seed;uniform float pixels;varying vec4 c;varying float sd;
   void main(){c=tint;sd=seed;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]/max(.5,-q.z),1.,256.);}`,
  // A billow, not a round dot: two layers of value noise eat into the edge, a
  // different pattern per puff, so a column of them reads as rolling smoke.
  fragmentShader:`varying vec4 c;varying float sd;uniform float rough;
   float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
   void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;
    float b=n(p*2.3+sd*17.)*.65+n(p*5.1+sd*41.)*.35;float a=clamp(1.-r-(b-.45)*rough,0.,1.);if(a<=0.)discard;
    gl_FragColor=vec4(c.rgb*(1.-(b-.5)*rough*.35),c.a*a*(2.-a));}`});
 const mesh=new T.Points(g,material);mesh.frustumCulled=false;mesh.renderOrder=6;parent.add(mesh);
 return {geometry:g,material,mesh};
}
const KINDS={
 //       life  size grow rise  colour from      colour to        alpha
 // A fuel fire's smoke: black at the root, a column that climbs fast, widens
 // and greys as it thins, and leans away with the wind.
 smoke:{life:9,size:.8,grow:6,rise:3.2,from:[.03,.028,.026],to:[.3,.29,.28],alpha:.7},
 fire:{life:.7,size:.9,grow:-.5,rise:2.6,from:[1,.72,.2],to:[.85,.16,.02],alpha:.95,glow:true},
 ball:{life:1.3,size:2.2,grow:3.5,rise:2,from:[1,.66,.18],to:[.5,.08,.01],alpha:.95,glow:true},
 spark:{life:.8,size:.12,grow:0,rise:-9,from:[1,.85,.5],to:[1,.3,.05],alpha:1,glow:true},
 chip:{life:1.2,size:.14,grow:0,rise:-9,from:[.9,.9,.86],to:[.7,.7,.68],alpha:1},
 dust:{life:1.8,size:.6,grow:2.2,rise:.3,from:[.5,.45,.37],to:[.6,.57,.5],alpha:.55}
};
function puff(kind,x,y,z,vx=0,vy=0,vz=0,scale=1){
 const low=run.scene.quality==='low'||run.scene.quality==='minimum';
 if(run.puffs.length>=(low?LOW_PUFFS:MAX_PUFFS))run.puffs.shift();
 run.puffs.push({k:KINDS[kind],x,y,z,vx,vy,vz,age:0,scale,seed:Math.random()});
}
function burst(kind,n,at,speed,up=1,scale=1){for(let i=0;i<n;i++){const a=rnd(0,6.283),v=rnd(.2,1)*speed;puff(kind,at[0]+rnd(-.4,.4),at[1]+rnd(-.4,.4),at[2]+rnd(-.2,.4),Math.cos(a)*v,Math.sin(a)*v,rnd(0,speed*up),scale*rnd(.7,1.3));}}
function drawPuffs(dt,wind){
 const r=run,n=[0,0],T=r.scene.T;if(!r.cloud){if(!r.puffs.length)return;r.cloud=cloud(T,r.group,T.NormalBlending);r.glow=cloud(T,r.group,T.AdditiveBlending);}
 for(let i=r.puffs.length-1;i>=0;i--){const p=r.puffs[i];p.age+=dt;if(p.age>=p.k.life)r.puffs.splice(i,1);}
 for(const p of r.puffs){const k=p.k,t=p.age/k.life,drag=Math.exp(-dt*1.6);
  // Air takes hold: a puff ends up going with the wind; sparks and chips fall.
  if(k.rise>=0){p.vx=p.vx*drag+wind[0]*(1-drag);p.vy=p.vy*drag+wind[1]*(1-drag);p.vz=p.vz*drag+k.rise*(1-drag);}else p.vz+=k.rise*dt;
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
  const c=k.glow?r.glow:r.cloud,j=n[k.glow?1:0]++,g=c.geometry,pos=g.attributes.position.array,tint=g.attributes.tint.array;
  pos[j*3]=p.x;pos[j*3+1]=p.z;pos[j*3+2]=-p.y;
  for(let q=0;q<3;q++)tint[j*4+q]=k.from[q]+(k.to[q]-k.from[q])*t;
  tint[j*4+3]=k.alpha*Math.min(1,p.age*12)*(1-t);
  g.attributes.size.array[j]=Math.max(.04,(k.size+k.grow*t)*p.scale);g.attributes.seed.array[j]=p.seed;
 }
 [r.cloud,r.glow].forEach((c,q)=>{const g=c.geometry;g.setDrawRange(0,n[q]);for(const a of Object.values(g.attributes))a.needsUpdate=true;c.material.uniforms.pixels.value=r.scene.renderer.domElement.height/2;});
}

// ---- Wreckage ----------------------------------------------------------------
function part(mesh,p){run.group.add(mesh);D().addPart(run.parts,{mesh,...p});}
// A torn piece of skin: a thin plate with a jagged outline, longer one way, as
// broken glass fibre, aluminium or planking come away. Not a box.
function shard(T,s){
 const long=s*rnd(.5,1.25),wide=s*rnd(.2,.5),n=5+(Math.random()*4|0),shape=new T.Shape();
 for(let i=0;i<n;i++){const a=i/n*6.283+rnd(-.25,.25),r=rnd(.55,1);const x=Math.cos(a)*long*r,y=Math.sin(a)*wide*r;i?shape.lineTo(x,y):shape.moveTo(x,y);}
 const g=new T.ExtrudeGeometry(shape,{depth:Math.max(.006,s*rnd(.04,.09)),bevelEnabled:false,curveSegments:1});
 g.rotateX(Math.PI/2);return g;
}
function splinters(n,at,colour,speed,up,size){
 const T=run.scene.T,mat=new T.MeshLambertMaterial({color:colour,side:T.DoubleSide});
 for(let i=0;i<n;i++){const s=rnd(.5,1.5)*size,m=new T.Mesh(own(shard(T,s)),mat),a=rnd(0,6.283),v=rnd(.3,1)*speed;
  part(m,{x:at[0],y:at[1],z:at[2],vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:rnd(.3,1)*speed*up,wx:rnd(-8,8),wy:rnd(-8,8),wz:rnd(-8,8),size:s,floats:i%4!==3,drag:.4});}
}
// Cuts real pieces off a model: copies of its meshes, thrown from where they
// sit. `pick` chooses which; the biggest first, never more than `most`.
function tear(model,pick,throwAt,most=28){
 const T=run.scene.T,found=[],box=new T.Box3(),size=new T.Vector3(),mid=new T.Vector3();
 model.updateMatrixWorld(true);
 model.traverse(o=>{if(!o.isMesh||!o.visible||o.material?.transparent&&o.material.opacity<.6)return;
  box.setFromObject(o);if(box.isEmpty())return;box.getSize(size);box.getCenter(mid);const big=Math.max(size.x,size.y,size.z);
  if(big>.2&&pick(big,mid,size))found.push({o,big,at:mid.clone()});});
 found.sort((a,b)=>b.big-a.big);
 for(const f of found.slice(0,most)){
  const wrap=new T.Group(),m=f.o.clone(false);f.o.matrixWorld.decompose(m.position,m.quaternion,m.scale);m.position.sub(f.at);wrap.add(m);
  const way=throwAt(f);part(wrap,{x:f.at.x,y:-f.at.z,z:f.at.y,size:Math.min(1.2,f.big),floats:f.big<2.5&&Math.random()<.7,drag:.25,...way});
  f.o.visible=false;run.hidden.push(f.o);
 }
 return found.length;
}

// ---- People jumping clear ----------------------------------------------------
// A person standing, 1.8 m, built as the guests aboard are (one merged mesh
// with its colours in it), in a life vest. The arms are their own, hung from
// the shoulder, so that they can be thrown out and swim.
const CLOTHES={top:['#3d5873','#5b6b4a','#7d4a3c','#c8685a','#4f8f8c'],legs:['#2e343b','#31465a','#3a4046'],hair:['#4a3423','#a9672f','#33261c','#8a8378']};
function person(T){
 const Kit=global.SailingBoatDetails?.Kit,pick=a=>a[Math.random()*a.length|0],top=pick(CLOTHES.top),legs=pick(CLOTHES.legs),hair=pick(CLOTHES.hair);
 const SKIN='#d7a27e',VEST='#e8642c',DARK='#20262c',g=new T.Group();
 const paint=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.85,envMapIntensity:.2});
 const made=kit=>{const m=kit.build(paint());own(m.geometry);return m;};
 if(!Kit){const m=new T.Mesh(own(new T.CylinderGeometry(.2,.17,1.7,8)),new T.MeshLambertMaterial({color:VEST}));m.position.y=.85;g.add(m);}
 else{
  const k=new Kit(T);
  k.ball(0,.95,0,.13,.12,.17,legs,9);k.ball(0,1.13,0,.12,.17,.155,top,9);
  // The vest over the chest and back, its collar behind the neck.
  k.ball(.035,1.3,0,.15,.2,.2,VEST,10);k.ball(-.035,1.32,0,.13,.19,.19,VEST,10);k.ball(-.06,1.47,0,.06,.07,.12,VEST,8);
  k.rod([.15,1.2,-.14],[.15,1.2,.14],.014,'#22282c');k.ball(.01,1.44,-.2,.07,.07,.06,top,7);k.ball(.01,1.44,.2,.07,.07,.06,top,7);
  k.rod([.01,1.48,0],[.02,1.58,0],.045,SKIN);
  k.ball(.02,1.66,0,.09,.115,.08,SKIN,12);k.ball(.11,1.655,0,.018,.022,.014,SKIN,6);
  for(const z of [-.03,.03])k.ball(.102,1.68,z,.008,.01,.01,DARK,5);
  k.ball(-.002,1.705,0,.095,.094,.09,hair,12);
  g.add(made(k));
 }
 for(const s of [-1,1]){
  const arm=new T.Group();arm.position.set(.01,1.44,s*.21);
  if(Kit){const k=new Kit(T);k.rod([0,0,0],[0,-.29,s*.03],.05,top,7,.043);k.ball(0,-.29,s*.03,.043,.043,.043,top,6);k.rod([0,-.29,s*.03],[.04,-.55,s*.03],.041,top,7,.031);k.ball(.04,-.58,s*.03,.038,.035,.03,SKIN,6);arm.add(made(k));}
  arm.rotation.x=-s*.5;g.add(arm);g.userData['arm'+s]=arm;
 }
 // The legs too: a thigh hung from the hip and a shin from the knee, so that
 // they can push off, tuck and kick.
 if(Kit)for(const s of [-1,1]){
  const z=s*.1,hip=new T.Group(),knee=new T.Group();hip.position.set(0,.9,z*.9);
  let k=new Kit(T);k.rod([0,0,0],[.01,-.4,z*.15],.08,legs,7,.065);k.ball(.01,-.4,z*.15,.062,.062,.062,legs,7);hip.add(made(k));
  knee.position.set(.01,-.4,z*.15);k=new Kit(T);k.rod([0,0,0],[-.01,-.44,-z*.05],.062,legs,7,.06);k.ball(.05,-.47,-z*.05,.13,.05,.055,DARK,7);knee.add(made(k));
  hip.add(knee);g.add(hip);g.userData['leg'+s]={hip,knee};
 }
 return g;
}
// Legs: how far the thigh swings forward at the hip and the shin back at the knee.
function legs(m,hip,knee,s=1){const l=m.userData['leg'+s];if(!l)return;l.hip.rotation.z=hip;l.knee.rotation.z=-knee;}
// They go the way she was going, about 0.8 of her speed in metres (2-12 m),
// as people are thrown from a boat that stops dead; off to the side if that
// would put them on what she hit.
function jump(from,towards,count=2,speed=0,way=null,side=1){
 const T=run.scene.T,world=run.world;
 if(way!=null&&speed>1.5){const ahead=[from[0]+Math.cos(way)*speed*.8,from[1]+Math.sin(way)*speed*.8],g=world?.ground?.(ahead[0],ahead[1]),sea=world?.water?.(ahead[0],ahead[1],0)??0;towards=g!=null&&g>sea?way+side*1.2:way;}
 // Each goes from her side that way and lands well clear of it, and they go
 // together: one who waited would still be aboard as she turned over.
 const L=run.card?.length||6,B=run.card?.beam||2,h=way??towards;
 for(let i=0;i<count;i++){const m=person(T),a=towards+(i-(count-1)/2)*.9,edge=Math.min(L/2/Math.max(.05,Math.abs(Math.cos(a-h))),B/2/Math.max(.05,Math.abs(Math.sin(a-h)))),
  far=Math.max(edge+2,way!=null&&speed>1.5?clamp(speed*.8,2,12)*rnd(.85,1.1):rnd(4.5,7));run.group.add(m);
  const go=[from[0]+Math.cos(a)*edge*.5,from[1]+Math.sin(a)*edge*.5,from[2]];
  run.people.push({m,from:go,to:[from[0]+Math.cos(a)*far,from[1]+Math.sin(a)*far],t:-i*.08,phase:rnd(0,6)});}
}
function movePeople(dt,world,time){
 // Out fast from the push, slowing through the air, so the hull turning
 // over behind them does not catch them up.
 for(const p of run.people){p.t+=dt;const k=clamp(p.t/1.1,0,1),out=1-(1-k)**3,x=p.from[0]+(p.to[0]-p.from[0])*out,y=p.from[1]+(p.to[1]-p.from[1])*out;
  const g=world.ground(x,y),sea=world.water(x,y,time),wet=g==null||g<sea,rest=wet?sea-1.18+Math.sin(time*2+p.phase)*.07:g;
  const z=p.from[2]+(rest-p.from[2])*k+Math.sin(Math.PI*k)*2.2;
  p.m.position.set(x,z,-y);p.m.rotation.set(0,Math.atan2(p.to[1]-p.from[1],p.to[0]-p.from[0]),k<1?-Math.sin(Math.PI*k)*.9:0);p.m.visible=p.t>=0;
  const right=p.m.userData.arm1,left=p.m.userData['arm-1'];
  if(k>=1){right.rotation.set(-1.4-Math.sin(time*5+p.phase)*.4*(wet?1:0),0,0);left.rotation.set(1.4+Math.sin(time*5+p.phase+2)*.4*(wet?1:0),0,0);}
  // In the air the arms swing forward over the head, as one dives clear.
  else{const lift=Math.sin(Math.PI/2*Math.min(1,k*1.4))*2.6;right.rotation.set(-.2,0,lift);left.rotation.set(.2,0,lift);}
  // They crouch and push off, fold a little in the air and reach straight
  // for the water; in it they tread water, and ashore they stand.
  for(const s of [-1,1]){
   if(k<1){const crouch=1-Math.min(1,k/.25),fold=Math.sin(Math.PI*k)*(1-k)*.9;legs(p.m,.7*crouch+.5*fold+(s>0?.08:0),1.3*crouch+.9*fold,s);}
   else if(wet){const w=time*3.2+p.phase+(s>0?Math.PI:0);legs(p.m,.45+.3*Math.sin(w),.7+.35*Math.sin(w+1.1),s);}
   else legs(p.m,0,0,s);
  }
  if(k>=1&&wet&&!p.splashed){p.splashed=true;splash([x,y,sea],10,2.5);noise(.45,900,'bandpass',.5);}
 }
}

// The game's own spray. It needs a boat-like record to start from.
function splash(at,n,speed){
 const r=run,s=global.SAILING_GAME?.state;if(!r.scene.shedDrops||!s)return;const by={...s,vx:0,vy:0};
 for(let i=0;i<n;i++){const a=rnd(0,6.283),v=rnd(.3,1)*speed;r.scene.shedDrops(by,{x:at[0]+Math.cos(a)*rnd(0,1),y:at[1]+Math.sin(a)*rnd(0,1),h:at[2]+.1,vx:Math.cos(a)*v,vy:Math.sin(a)*v,vh:rnd(.6,1.5)*speed,ax:0,ay:0,strength:1,heft:1.1,life:1.8},3,.6,.03);}
}

// ---- Sound: made here, through the game's own master volume ------------------
let buffer=null;
const audio=()=>{const a=global.SAILING_GAME?.audio;return a?.ctx&&a.master?a:null;};
function noiseBuffer(ctx){
 if(buffer?.sampleRate===ctx.sampleRate)return buffer;
 buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=buffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return buffer;
}
function noise(gain,freq,type='lowpass',seconds=.4,delay=0){
 const a=audio();if(!a)return;const c=a.ctx,t=c.currentTime+delay,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
 src.buffer=noiseBuffer(c);src.loop=true;f.type=type;f.frequency.value=freq;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
 src.connect(f).connect(g).connect(a.master);src.start(t,rnd(0,1.5));src.stop(t+seconds+.05);
}
function thud(gain,from,to,seconds){
 const a=audio();if(!a)return;const c=a.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();
 o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+seconds);g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
 o.connect(g).connect(a.master);o.start(t);o.stop(t+seconds+.05);
}
const SOUND=[null,
 // A knock and a scrape, clearly over the engine (measured: it was 3 dB over).
 ()=>{thud(.85,140,60,.28);noise(.3,2200,'bandpass',.5,.02);},
 // A crack and splitting: a run of short sharp bursts.
 ()=>{thud(.9,110,38,.5);noise(.7,1500,'bandpass',.18);for(let i=0;i<9;i++)noise(rnd(.15,.45),rnd(900,4200),'bandpass',rnd(.04,.12),i*rnd(.04,.09));},
 // A blast, rumbling away.
 ()=>{thud(1,90,24,1.6);noise(1,520,'lowpass',2.6);noise(.6,3000,'highpass',.3);for(let i=0;i<20;i++)noise(rnd(.1,.35),rnd(600,3500),'bandpass',rnd(.03,.1),.2+i*rnd(.05,.12));}];
function crackle(dt){
 // Fire: a low roar and pops.
 run.burst-=dt;if(run.burst>0)return;run.burst=rnd(.05,.16);
 noise(rnd(.05,.2),rnd(1200,5000),'bandpass',rnd(.02,.07));if(Math.random()<.3)noise(.12,260,'lowpass',.7);
}

// Said a moment later, so that it follows the knock's own words and stays.
function say(text,later=900){
 const mine=run,show=hold=>()=>{const t=document.getElementById('toast');if(run!==mine||!t)return;t.textContent=text;t.hidden=false;clearTimeout(mine.toast);mine.toast=setTimeout(()=>t.hidden=true,hold);};
 // Twice: the knock's own words may come in between.
 for(const id of mine.words||[])clearTimeout(id);mine.words=[setTimeout(show(6000),later),setTimeout(show(5000),later+1800)];
}

// ---- Boats -------------------------------------------------------------------
const SPARS=new Set(['mast','boom','sprit']);
function boatBlow(s,speedBefore){
 const r=run,t=s.touch,dmg=D(),mass=r.card.mass*(s.massScale||1);let blow=null;
 // A spar that swings against a quay is no blow to her hull: only what the hull
 // itself meets counts (a boom tip sweeps much faster than the boat goes).
 if(t&&t.n>r.n){r.n=t.n;const l=t.last;if(l&&!SPARS.has(l.part))blow={speed:l.speed,soft:l.soft,along:t.slide||0,target:l.against,x:l.x,side:l.side,nx:l.nx,ny:l.ny};}
 // Running onto the shore or a rock: no knock is written, only the bed is met.
 // Sand is soft and stone is not (damage.js).
 const bed=!!(s.ground?.contact&&!s.ground.dockId);
 if(!blow&&bed&&!r.bed&&!s.tow)blow=dmg.bedBlow(s,speedBefore,r.card.length);
 r.bed=bed;
 if(!blow)return;
 const stage=dmg.stageFor(r.d.cls,{...blow,mass});
 if(dmg.hit(r.d,stage,{target:blow.target,x:blow.x,side:blow.side||1,nx:blow.nx,ny:blow.ny,speed:blow.speed})){shove(s,stage);r.shown.push(stage);}
}
// What the blow does to the boat herself. It is done in the game's fixed step
// (fixed below), so she moves the same at any number of frames a second.
function shove(state,stage){
 const d=run.d;
 if(d.cls==='inflatable'&&stage===1){const v=Math.min(4,(d.speed||2)*.6);state.vx+=(d.nx||0)*v;state.vy+=(d.ny||0)*v;}
}
// Where the blow landed on her. The hull is found with rays from outside, so
// that the hole lies on her own skin whatever shape she has.
function skin(x,y,side){
 const r=run,T=r.scene.T,hull=r.scene.hull,half=(r.card.beam||2)/2;
 const from=hull.localToWorld(new T.Vector3(x,y,side*(half+2))),to=hull.localToWorld(new T.Vector3(x,y,0));
 // The first ray searches the whole hull; the many after it (a hole's rim, a
 // scratch) only the part it found, which is much quicker on a detailed hull.
 const ray=new T.Raycaster(from,to.sub(from).normalize(),0,half+2),ok=h=>h.object.isMesh&&h.object.visible&&!h.object.material?.transparent;
 let found=r.skinPart&&ray.intersectObject(r.skinPart,false).find(ok);
 if(!found){found=ray.intersectObject(hull,true).find(ok);if(found)r.skinPart=found.object;}
 return found?hull.worldToLocal(found.point.clone()):null;
}
function hullPoint(s){
 const r=run,d=r.d,half=(r.card.beam||2)/2,x=clamp(d.x??0,-r.card.length*.4,r.card.length*(d.cls==='big'?.4:.2));
 const T=r.scene.T,hull=r.scene.hull,y=(r.card.deckY||.8)*.5;
 hull.updateWorldMatrix(true,true);
 const local=skin(x,y,d.side)||new T.Vector3(x,y,d.side*half*.85);
 return {local,world:hull.localToWorld(local.clone())};
}
// What shows round a hole, by the skin on the boat's card, and its cracks.
const SKIN_BREAK={laminate:['#cfc6b0','#3a3633'],tube:['#cfc6b0','#3a3633'],plastic:['#d6d3cc','#45423e'],wood:['#c49a6c','#2e2016'],steel:['#85898b',null]};
// A torn hole: splintered edge and dark inside, each ring laid onto the hull.
function makeHole(at,side,size){
 // A dark hole with a torn, uneven edge, and round it what the skin is made of
 // where its paint came off: pale frayed fibre, raw wood or bare steel. Glass
 // fibre, plastic and wood crack out from it; steel is bent, not cracked.
 const r=run,T=r.scene.T,g=new T.Group(),n=28,skinOf=global.SailingBoatCards?.CARDS?.[r.card.id]?.skin?.name;
 const [band,crack]=SKIN_BREAK[skinOf]||SKIN_BREAK.laminate;
 const on=(dx,dy,out)=>{const p=skin(at.x+dx,at.y+dy,side)||new T.Vector3(at.x+dx,at.y+dy,at.z);return [p.x,p.y,p.z+out*side];};
 const paint=colour=>new T.MeshBasicMaterial({color:colour,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4});
 // middle: a second colour for the centre, shaded out to the edge, so the dark
 // reads as a hollow and the edge as the broken skin's thickness.
 const ring=(scale,colour,out,tear,middle)=>{
  // Each corner its own distance, a little like its neighbour, so the edge is torn, not a star.
  let k=1;const points=[[0,0]];
  for(let i=0;i<n;i++){k=k*.45+rnd(1-tear,1)*.55;const a=i/n*6.283,d=k*size*scale;points.push([Math.cos(a)*d*1.4,Math.sin(a)*d*.8]);}
  const v=points.map(([dx,dy])=>on(dx,dy,out)),geo=new T.BufferGeometry(),flat=[],tint=[];
  const edge=new T.Color(colour),deep=new T.Color(middle||colour);
  for(let i=1;i<=n;i++){flat.push(...v[0],...v[i],...v[i%n+1]);tint.push(deep.r,deep.g,deep.b,edge.r,edge.g,edge.b,edge.r,edge.g,edge.b);}
  geo.setAttribute('position',new T.Float32BufferAttribute(flat,3));
  if(middle){geo.setAttribute('color',new T.Float32BufferAttribute(tint,3));const m=paint('#ffffff');m.vertexColors=true;g.add(new T.Mesh(own(geo),m));}
  else g.add(new T.Mesh(own(geo),paint(colour)));
 };
 ring(1.05,band,.04,.35);ring(.66,'#4a4239',.05,.5,'#000000');ring(.5,'#0b0a09',.06,.55,'#000000');
 // Cracks in the gelcoat, out from the edge.
 const flat=[];
 for(let c=0,m=crack?5+(Math.random()*3|0):0;c<m;c++){
  const a=rnd(0,6.283),long=size*rnd(.6,1.3),w=size*.025;let x=Math.cos(a)*size*.8*1.4,y=Math.sin(a)*size*.8*.8,dir=a;
  for(let i=0;i<4;i++){const step=long/4,nx=x+Math.cos(dir)*step*1.4,ny=y+Math.sin(dir)*step*.8,s=w*(1-i/4);
   const px=-Math.sin(dir)*s,py=Math.cos(dir)*s,q=[on(x+px,y+py,.05),on(x-px,y-py,.05),on(nx,ny,.05)];flat.push(...q[0],...q[1],...q[2]);
   x=nx;y=ny;dir+=rnd(-.5,.5);}
 }
 const cracks=new T.BufferGeometry();cracks.setAttribute('position',new T.Float32BufferAttribute(flat,3));g.add(new T.Mesh(own(cracks),paint(crack||'#000')));
 r.hole?.parent?.remove(r.hole);r.scene.hull.add(g);r.hole=g;
}
// Long scrapes in the paint, laid onto her skin the same way.
function makeScratches(at,side,colour='#4a4038',jag=0){
 const r=run,T=r.scene.T,flat=[];
 for(const [dy,from,to,w] of [[.34,-.8,.55,.03],[.24,-.5,.85,.05],[.15,-.7,.25,.025]]){
  const line=[];for(let i=0;i<=8;i++){const dx=from+(to-from)*i/8,thin=w*Math.sin(Math.PI*(i+.5)/9),zig=(i%2?jag:-jag);
   line.push([1,-1].map(k=>{const p=skin(at.x+dx,at.y+dy+dx*.07+k*thin+zig,side)||new T.Vector3(at.x+dx,at.y+dy,at.z);return [p.x,p.y,p.z+.025*side];}));}
  for(let i=0;i<8;i++){const [a,b]=line[i],[c,d]=line[i+1];flat.push(...a,...b,...c,...b,...d,...c);}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(flat,3));
 r.hole?.parent?.remove(r.hole);r.hole=new T.Mesh(own(geo),new T.MeshBasicMaterial({color:colour,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4}));r.scene.hull.add(r.hole);
}
function boatStage(s,stage){
 const r=run,d=r.d,at=hullPoint(s),p=[at.world.x,-at.world.z,at.world.y],out=Math.atan2(d.ny??0,d.nx??1),cls=d.cls;
 const L=r.card.length||6,beam=r.card.beam||2,deck=r.card.deckY||.5,T=r.scene.T,paint=cls==='sail'?'#e9e6dc':'#d9d6cc';
 SOUND[stage]();r.camera={t:0,seconds:CAMERA_SECONDS[stage],stage,bearing:s.theta-d.side*1.35};
 say(NAMES[stage]+': '+(WORDS[cls]?.[stage]||'')+'. Tryk R for at starte forfra.');
 if(stage>=D().CLASSES[cls].jumpAt)jump([s.x,s.y,p[2]+.3],out,cls==='jetski'?1:cls==='big'?4:2,d.speed||0,r.way??s.theta,d.side||1);
 if(cls==='inflatable'&&stage===1){splash(p,10,3);return;}
 if(cls==='jetski'&&stage===1){splash(p,10,3);return;}
 if(stage===1){if(cls!=='big')makeScratches(at.local,d.side);burst('chip',cls==='big'?40:26,p,3,1);burst('spark',8,p,3,1);return;}
 splash(p,cls==='big'?20:8,cls==='big'?5:3);burst('chip',50,p,5,1.2);
 splinters(stage===2?10:22,p,paint,stage===2?4:8,1,(stage===2?.28:.42)*Math.min(2,Math.max(1,L/9)));
 // What breaks, by class.
 if(cls==='sail'){
  if(stage===2){makeScratches(at.local,d.side,'#120d0a',.05);breakBoom();}
  else{fellRig();splinters(14,[s.x,s.y,p[2]+deck+1],'#20272b',5,1,.45);if(d.fate==='sink'){r.holeAt=at.local;makeHole(at.local,d.side,.45);}}
 }
 if(cls==='motor'){r.holeAt=at.local;makeHole(at.local,d.side,stage===2?.45:.6);}
 if(cls==='big'){
  const from=L*.33,depth=L*(stage===2?.085:.11);
  bend(r.scene.boatRoot,r.scene.hull,v=>{if(v.x<=from)return false;const k=Math.min(1,(v.x-from)/(L*.14)),crease=Math.sin(v.y*7+v.z*5);v.x-=depth*k*(.7+.3*crease);v.z*=1-.3*k*Math.max(0,crease);v.y-=depth*.2*k;return true;});
  const scrape=skin(L*.3,deck*.55,d.side);if(scrape&&stage===2)makeScratches(scrape,d.side,'#2b211b',.07);
 }
 if(cls==='inflatable'&&stage>=2){
  // The tube on the struck side goes flat and hangs, creased, from the hull.
  const x0=clamp(d.x??0,-L*.12,L*.12),reach=L*.38,side=d.side;
  bend(r.scene.boatRoot,r.scene.hull,v=>{const u=(v.x-x0)/reach;if(u*u>=1||v.z*side<beam*.27||v.y>deck+.4)return false;const k=Math.min(1,(1-u*u)*1.6),crease=Math.sin(v.x*11)*Math.sin(v.y*23+v.z*9);
   const low=deck*.05;if(v.y>low)v.y-=(v.y-low)*.85*k;v.y-=k*(.12+.07*crease);v.z+=side*k*(.04*crease-.1);return true;});
 }
 if(stage===3&&d.fire){
  const c=Math.cos(s.theta),sn=Math.sin(s.theta),back=-L*(cls==='big'?.12:.33),up=(s.heave||0)+(cls==='big'?deck+1.5:deck*.9);r.fireAt=back;
  const engine=[s.x+c*back,s.y+sn*back,up];
  // A boat's fuel fire is not a fireball: a short flash and black smoke from
  // the engine first, then flames that take hold over a quarter of a minute.
  burst('fire',8,engine,2,1,.8);burst('smoke',18,engine,2,1,1);splinters(12,engine,'#3a2a1c',9,1.2,.35);
 }
}
const ease=k=>{k=clamp(k,0,1);return k*k*(3-2*k);};
// She comes down flat on the water: a sheet of spray and a slap.
function wetSlap(scene,s,world,L){
 const q=scene.boatRoot.position;splash([q.x,-q.z,world.water(q.x,-q.z,s.time)],Math.min(24,10+L*1.5),3.5);noise(.5,700,'lowpass',.45);
}
// The names the people aboard are drawn under (guests-view.js, ferry-people.js).
const PEOPLE=['guests','ferry-passengers'];
function boatFrame(scene,s,state,env,dt,world){
 const r=run,d=r.d,dmg=D();
 // The blows were taken in the fixed step; here they are only drawn.
 while(r.shown.length)boatStage(s,r.shown.shift());
 dmg.step(d,dt);
 if(!d.stage)return;
 const L=r.card.length||6,beam=r.card.beam||2,deck=r.card.deckY||.5;
 if(d.stage>=dmg.CLASSES[d.cls].jumpAt){
  // Nobody is left aboard (the engine and her way: see fixed).
  for(const o of [scene.sailor,...(scene.racingCrew||[]).map(c=>c.person?.group)])if(o){if(o.visible)r.hidden.push(o);o.visible=false;}
  // Guests and passengers leave her too, whatever craft she is. Their own code
  // shows them each frame, so they are hidden again every frame (kept).
  if(!r.peopleGone){r.peopleGone=true;for(const name of PEOPLE)for(const root of [scene.boatRoot,scene.scene]){const o=root.getObjectByName(name);if(o&&!r.kept.includes(o)){r.kept.push(o);r.hidden.push(o);}}}
 }
 for(const o of r.kept)o.visible=false;
 const open=()=>scene.waterUniforms?.hullBounds?.value.set(1e6,-1e6,0,-1e6);
 if(r.rig&&d.stage===3){r.rig.rotation.x=d.side*ease(d.t/3)**1.6*1.75;}
 if(d.cls==='big'&&d.t<3){scene.hull.rotation.x+=Math.sin(d.t*13)*Math.exp(-d.t*1.8)*.012*d.stage;scene.hull.rotation.z+=Math.sin(d.t*9)*Math.exp(-d.t*2)*.008*d.stage;}
 if(d.cls==='inflatable'&&d.stage===2){scene.hull.rotation.x+=d.side*ease(d.t/3)*.12;}
 if(d.fate==='flip'||d.fate==='roll'){
  // A burning jet ski comes round right way up; a flipped tube goes over bow
  // first, the bow digging in as she turns.
  const turns=d.fate==='roll'?(d.fire?2:3)*Math.PI:Math.PI,k=ease(d.t/(d.fate==='roll'?2.2:1.4));
  scene.hull.rotation.x+=d.side*turns*k;scene.boatRoot.position.y+=Math.sin(Math.PI*k)*beam*.7+k*deck*.9;open();
  if(d.fate==='flip')scene.hull.rotation.z-=Math.sin(Math.PI*k)*.6;
  if(k>.85&&!r.landed){r.landed=true;wetSlap(scene,s,world,L);}
 }
 if(d.fate==='capsize'){const k=ease((d.t-.6)/2.4);scene.hull.rotation.x+=d.side*1.5*k;scene.boatRoot.position.y+=k*.15;if(k>.2)open();if(k>.8&&!r.landed){r.landed=true;wetSlap(scene,s,world,L);}}
 if(d.flood>0){
  const f=ease(d.flood);
  scene.boatRoot.position.y-=f*(deck+1.1+L*.04);
  scene.hull.rotation.x+=d.side*f*.35;scene.hull.rotation.z+=((d.x??0)>0?-1:1)*f*.22;
  // Full of water, she no longer keeps the sea out of her own shape.
  if(d.flood>.2)open();
  if(d.flood<.95&&Math.random()<dt*14){const q=r.holeAt?scene.hull.localToWorld(r.holeAt.clone()):scene.boatRoot.position;splash([q.x,-q.z,world.water(q.x,-q.z,s.time)],1,1.1);}
  if(d.flood>=1&&!r.gone){r.gone=true;say('Båden er gået ned. Besætningen er i sikkerhed. Tryk R for at starte forfra.',0);}
 }
 if(d.fire){
  const q=scene.hull.localToWorld(new scene.T.Vector3(r.fireAt??-L*.33,d.cls==='big'?deck+1.3:deck*.75,0)),big=d.cls==='big'?2:1,grow=.15+.85*ease(d.t/15);
  for(let i=0;i<3*big;i++)if(Math.random()<dt*26*grow)puff('fire',q.x+rnd(-.5,.5)*big,-q.z+rnd(-.5,.5)*big,q.y+rnd(0,.3),0,0,rnd(.5,1.5),rnd(.6,1.2)*big*(.5+.5*grow));
  for(let i=0;i<2;i++)if(Math.random()<dt*12)puff('smoke',q.x+rnd(-.3,.3)*big,-q.z+rnd(-.3,.3)*big,q.y+.7,0,0,2.5,rnd(.7,1.2)*big);
  crackle(dt);
 }
}

// ---- Aircraft ----------------------------------------------------------------
// The craft's own crash is the way in (s.crashed, s.broken; air-helicopter.js).
// How fast she was going just before says how bad it is.
function airFrame(scene,air,env,dt,world){
 const r=run,d=r.d,s=air.s,dmg=D(),before=r.prev,model=air.model;
 const now={v:Math.hypot(s.vx,s.vy,s.vz),sink:-s.vz,crashed:!!s.crashed,onGround:!!s.onGround,landing:s.landing},rotor=!!r.card.rotor;
 const was=before||now;
 // Keep the speed she had before the ground took it from her.
 r.prev={...now,fast:Math.max(now.v,(was.fast||0)-30*dt)};
 let stage=0,info=null;
 const g=world.ground(s.x,s.y),sea=world.water(s.x,s.y,s.time),wet=g==null||g<sea,why=s.crashed||'';
 const target=wet?'water':/hus|tag/.test(why)?'house':/kaj|pæl/.test(why)?'quay':/bro/.test(why)?'bridge':'land';
 if(now.crashed&&!was.crashed)stage=dmg.airStage(d.cls,{speed:was.fast??was.v,broken:s.broken,crashed:true,target}),info={speed:was.fast??was.v,target};
 else if(!now.crashed&&now.onGround&&before&&!before.onGround)stage=dmg.airStage(d.cls,{speed:was.v,sink:was.sink}),info={speed:was.v,target};
 // A float plane says herself how she met the water.
 else if(!now.crashed&&now.landing==='hård'&&was.landing!=='hård')stage=1,info={speed:was.v,target};
 const at=[s.x,s.y,s.z];
 if(stage&&dmg.hit(d,stage,info)){
  if(stage>=2)dmg.breakBlades(s);
  SOUND[stage]();r.camera={t:0,seconds:CAMERA_SECONDS[stage],stage,bearing:(s.hitBearing??Math.atan2(-s.vy,-s.vx))+1.2};
  say(NAMES[stage]+': '+WORDS[d.cls][stage]+'. Tryk R for at starte forfra.');
  const floor=wet?sea:g;
  if(stage===1){burst(wet?'chip':'dust',24,[s.x,s.y,floor+.2],3,.3);}
  if(stage===2&&!rotor){
   // A wing breaks and hangs.
   const side=Math.random()<.5?-1:1,z0=side*r.card.span*.17,y0=r.card.wing.height,c=Math.cos(.7),sn=Math.sin(.7);
   bend(model.group,model.group,v=>{if(v.y<y0-.4||v.z*side<=z0*side)return false;const dz=v.z-z0,dy=v.y-y0;v.y=y0+dy*c-Math.abs(dz)*sn;v.z=z0+dz*c+side*dy*sn;return true;});
   const q=model.group.localToWorld(new scene.T.Vector3(0,y0,z0));
   splinters(14,[q.x,-q.z,q.y],'#e8e4da',7,.8,.35);burst('spark',20,[q.x,-q.z,q.y],7,.6);
  }
  if(stage===2&&rotor){
   burst('spark',40,[s.x,s.y,s.z+1.2],9,.6);burst(wet?'chip':'dust',26,[s.x,s.y,floor+.3],4,.5);
   // The blades fly off as whole pieces, each its own way.
   const R=r.card.rotor?.radius||3;
   tear(model.group,(big,mid)=>big>R*.55&&mid.y>s.z+.8,f=>{const a=rnd(0,6.283);return {vx:s.vx*.3+Math.cos(a)*rnd(7,14),vy:s.vy*.3+Math.sin(a)*rnd(7,14),vz:rnd(2,6),wx:rnd(-3,3),wy:rnd(8,16),wz:rnd(-3,3),floats:true,drag:.5};},6);
   splinters(10,[s.x,s.y,s.z+1.3],'#2c3236',9,.7,.3);
  }
  if(stage===3){
   const mid=new scene.T.Vector3(s.x,s.z,-s.y),speed=Math.min(18,info.speed);
   const fling=f=>{const away=f.at.clone().sub(mid),a=Math.atan2(-away.z,away.x)+rnd(-.5,.5),v=rnd(3,6)+speed*.25;
    return {vx:s.vx*.35+Math.cos(a)*v,vy:s.vy*.35+Math.sin(a)*v,vz:rnd(2,8)+away.y*2,wx:rnd(-9,9),wy:rnd(-9,9),wz:rnd(-9,9)};};
   if(rotor)tear(model.group,()=>true,fling,34);else shatter(model.group,fling,34);
   model.group.visible=false;r.hidden.push(model.group);
   splinters(14,at,'#b9c2c6',12,.9,.3);burst('spark',60,at,12,.7);burst(wet?'chip':'dust',30,[s.x,s.y,floor+.4],6,.6,1.6);
   if(d.fire){burst('ball',40,[s.x,s.y,floor+1],5,.8,1.4);burst('smoke',34,[s.x,s.y,floor+1],4,1,1.5);r.fireAt=[s.x,s.y,floor+.4];}
  }
  if(wet&&stage>1){splash([s.x,s.y,sea],30,6);r.wetAt=[s.x,s.y];}
  if(stage>1)jump([s.x,s.y,Math.max(s.z,floor+.5)],Math.atan2(-s.vy,-s.vx)+rnd(-.6,.6));
 }
 dmg.step(d,dt);
 // A rotor that meets the sea goes on throwing it up for a few seconds, as in
 // the ditchings filmed.
 if(rotor&&r.wetAt&&d.t<3.5&&Math.random()<dt*24){const k=1-d.t/3.5;splash([r.wetAt[0]+rnd(-2,2),r.wetAt[1]+rnd(-2,2),world.water(r.wetAt[0],r.wetAt[1],s.time)],3,1+5*k);}
 if(!rotor){}
 else if(d.stage===1&&d.t<8){
  // Splayed skids: she sits low and a little askew.
  const k=Math.min(1,d.t*6);model.body.position.y-=.09*k;model.body.rotation.z+=.035*k;model.body.rotation.x+=.02*k;
 }else if(d.stage===1){model.body.position.y-=.09;model.body.rotation.z+=.035;model.body.rotation.x+=.02;}
 if(d.stage>=2){model.head&&(model.head.visible=false);for(const arm of model.arms||[])arm.visible=false;}
 if(d.fire&&r.fireAt&&d.t<30){
  const q=r.fireAt,fade=clamp((30-d.t)/10,0,1);
  for(let i=0;i<4;i++)if(Math.random()<dt*22*fade)puff('fire',q[0]+rnd(-.8,.8),q[1]+rnd(-.8,.8),q[2]+rnd(0,.4),0,0,rnd(.5,1.8),rnd(.7,1.4));
  if(Math.random()<dt*14*fade)puff('smoke',q[0]+rnd(-.5,.5),q[1]+rnd(-.5,.5),q[2]+1.2,0,0,1.2,rnd(1,1.6));
  if(fade>0)crackle(dt);
 }
}

// ---- The camera that follows -------------------------------------------------
function follow(scene,target,length,dt,world){
 const c=run.camera;if(!c)return;c.t+=dt;if(c.t>c.seconds){run.camera=null;return;}
 const T=scene.T,cam=scene.camera,far=clamp(length*1.5+(c.stage===3?6:3),9,70),a=c.bearing+c.t*.14;
 const want=new T.Vector3(target.x+Math.cos(a)*far,target.y+far*.36,target.z-Math.sin(a)*far);
 want.y=Math.max(want.y,Math.max(world.water(want.x,-want.z,c.t),world.ground(want.x,-want.z)??-99)+1.4);
 // It swings out from where the helm's camera was, and back again at the end.
 const k=Math.min(1,c.t/.7,(c.seconds-c.t)/.8),s=k*k*(3-2*k),eye=cam.position.clone().lerp(want,s);
 const look=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion).multiplyScalar(cam.position.distanceTo(target)).add(cam.position).lerp(target.clone().setY(target.y+.6),s);
 cam.position.copy(eye);cam.up.set(0,1,0);cam.lookAt(look);cam.updateMatrixWorld(true);
}

// ---- One call a frame --------------------------------------------------------
// The flying craft's view of the world is used for boats too: sea, land, and
// all that stands (houses, masts, quays, hulls), so that wreckage stops at it.
function frame(scene,s,env){
 const dmg=D();if(!dmg||!scene?.T)return;
 // Real time between frames: the scene's own dt is zero on a paused picture.
 const now=performance.now(),dt=global.SAILING_GAME?.paused?0:Math.min(.1,(now-lastTime)/1000);lastTime=now;
 const air=global.TackAirMode?.active?global.TackAirMode.mode:null;
 const key=air?air.s:global.SAILING_GAME?.state;if(!key)return;
 // "Reparér båd?": asked also of a flying craft in a shared game.
 global.TackRepairPrompt?.frame(dt,air,run?.key===key?run.d:null,key);
 if(!dmg.enabled()||global.FriVindLobby?.fleet?.inWorld){end();return;}
 const card=air?air.s.card:global.SailingBoats.get(key.boatId);
 if(!run||run.key!==key||run.scene!==scene||run.card.id!==card.id){if(air&&!air.model){end();return;}begin(scene,key,card,!!air);run.n=air?0:key.touch?.n||0;}
 const r=run;
 const world=air?air.world:(r.world??=global.TackAirMode.worldFor(env,s));
 if(!air){world.now.env=env;world.now.boat=key;}
 if(air)airFrame(scene,air,env,dt,world);else boatFrame(scene,s,key,env,dt,world);
 if(!r.d.stage)return;
 let wind=[0,0];try{const w=scene.P.windAt(key.x,key.y,key.time||s.time,env,3);wind=[w.vx,w.vy];}catch{}
 dmg.stepParts(r.parts,world,dt,s.time,wind);
 for(const p of r.parts){p.mesh.position.set(p.x,p.z,-p.y);p.mesh.rotation.set(p.rx,p.ry,p.rz);
  if(p.splash){if(p.splash>3)splash([p.x,p.y,world.water(p.x,p.y,s.time)],Math.min(5,p.splash|0),Math.min(5,p.splash*.4));p.splash=0;}}
 for(const m of r.group.children.slice())if(!r.parts.some(p=>p.mesh===m)&&!r.people.some(p=>p.m===m)&&!m.isPoints){r.group.remove(m);release(m);}
 movePeople(dt,world,s.time);drawPuffs(dt,wind);
 follow(scene,air?air.model.group.position.clone():scene.boatRoot.position.clone().setY(Math.max(0,scene.boatRoot.position.y)),card.length||8,dt,world);
}
// ---- One call a fixed step ---------------------------------------------------
// Everything that changes the boat herself: the blow is read from the contact
// the step wrote, and when she is out of the game her engine dies and her way
// goes off her, by the step's own time, not by the frames drawn.
function fixed(state,dt){
 const r=run,dmg=D();
 if(!r||r.air||r.key!==state||!dmg?.enabled()||global.FriVindLobby?.fleet?.inWorld)return;
 boatBlow(state,r.prev??0);r.prev=Math.hypot(state.vx,state.vy);
 // Which way she was going, for those thrown from her at the next blow.
 if(r.prev>1)r.way=Math.atan2(state.vy,state.vx);
 if(r.d.stage>=dmg.CLASSES[r.d.cls].jumpAt){
  const e=state.gear?.engine;if(e){e.order=0;e.shaft=0;e.rpm=0;}
  const k=Math.exp(-dt*.9);state.vx*=k;state.vy*=k;
 }
}
// For tests and videos: a blow of the given stage where she lies now.
function force(stage,info={}){
 const r=run,s=global.SAILING_GAME?.state;if(!r||r.air)return false;
 const t=s.theta;if(!D().hit(r.d,stage,{target:'quay',x:(r.card.length||6)*.3,side:1,nx:-Math.cos(t),ny:-Math.sin(t),speed:D().CLASSES[r.d.cls].at[stage-1],...info}))return false;
shove(s,stage);boatStage(s,stage);return true;
}

// R puts a damaged boat back as new (a flying craft has its own R).
global.addEventListener?.('keydown',e=>{
 if(e.code!=='KeyR'||e.repeat||global.TackAirMode?.active||!run?.d.stage||e.target?.closest?.('input,textarea,select'))return;
 e.stopImmediatePropagation();e.preventDefault();end();document.getElementById('restartButton')?.click();
},true);

// The switch in the settings.
// The same on/off switch as the menu's other rows (menu-choices.js), made here
// with no select under it, so the menu does not build a second one for it.
function setting(){
 const near=document.getElementById('cameraResponse')?.closest('.setting');if(!near||document.getElementById('damageOn'))return;
 const row=document.createElement('div');row.className='weather-row as-switch';
 row.innerHTML='<label for="damageOn">Skader ved sammenstød<small>Slå fra, hvis båden altid skal være hel</small></label><div class="choice-switch"><button type="button" id="damageOn" role="switch" aria-label="Skader ved sammenstød"></button></div>';
 near.after(row);
 const toggle=row.querySelector('button'),show=()=>toggle.setAttribute('aria-checked',String(D().enabled()));
 show();toggle.onclick=()=>{D().setEnabled(!D().enabled());show();};
}
if(global.document)document.readyState==='loading'?document.addEventListener('DOMContentLoaded',setting):setting();

global.TackDamageView={frame,fixed,end,force,get run(){return run;}};
})(globalThis);
