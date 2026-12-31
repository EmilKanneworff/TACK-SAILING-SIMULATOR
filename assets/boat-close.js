/* Small gear on the player's own boat that only shows close to, on High and
   Ultra: blocks with cheeks and sheaves where the sheets run, shackles, cleats,
   winch drums, track screws, stanchion feet and the grip on the tiller. What
   never moves is merged into two meshes; the blocks and the grip rings are
   instanced. Four draw calls, none when the camera is far off. */
(function(g){
'use strict';
const BLACK='#171d21',STEEL='#c9d1d4',DARK='#3b454a',WHITE='#e7eae6';
// Seen from here or closer, in metres, a boat this long shows its small gear.
const reach=length=>12+2.6*length;

// A block of unit size: cheeks either side of the sheave, hung from the eye
// at the top. The line runs through it along x, the eye points up.
function blockGeometry(T,Kit){
  const kit=new Kit(T);
  for(const z of [-.34,.34]){
    kit.place(new T.CylinderGeometry(1,1,.14,12),BLACK,0,0,z,Math.PI/2);
    kit.place(new T.CylinderGeometry(.62,.62,.05,10),DARK,0,0,z*1.27,Math.PI/2);
    for(let i=0;i<4;i++){const a=i*Math.PI*.5+.4;kit.place(new T.CylinderGeometry(.085,.085,.05,4),STEEL,.8*Math.cos(a),.8*Math.sin(a),z*1.24,Math.PI/2);}
    kit.box(0,.72,z*.86,.34,.72,.09,STEEL);
  }
  kit.place(new T.TorusGeometry(.66,.17,4,14),STEEL,0,0,0);
  kit.place(new T.CylinderGeometry(.19,.19,1.0,6),STEEL,0,0,0,Math.PI/2);
  kit.box(0,1.12,0,.36,.16,.76,STEEL);
  kit.place(new T.TorusGeometry(.34,.10,3,10),STEEL,0,1.48,0,0,Math.PI/2);
  return kit;
}
function screw(kit,x,y,z,r=.0065){kit.drum(x,y,z,r,r*.55,STEEL,r*.8,5);kit.box(x,y+r*.35,z,r*1.3,r*.25,r*.28,BLACK);}
function plate(kit,x,y,z,sx,sz){
  kit.box(x,y+.003,z,sx,.006,sz,DARK);
  for(const a of [-1,1])for(const b of [-1,1])screw(kit,x+a*sx*.38,y+.008,z+b*sz*.34);
}
// Two toothed jaws with a guide over them, the line running along x.
function camCleat(kit,metal,x,y,z,k=1){
  plate(kit,x,y,z,.085*k,.085*k);
  for(const side of [-1,1]){
    kit.drum(x,y+.022*k,z+side*.021*k,.017*k,.026*k,BLACK,.015*k,12);
    for(let i=0;i<5;i++){const a=(i-2)*.38;kit.box(x+Math.sin(a)*.017*k,y+.022*k,z+side*(.021*k-Math.cos(a)*.016*k),.005*k,.022*k,.007*k,DARK,0,-a*side,0);}
    screw(metal,x,y+.037*k,z+side*.021*k,.006*k);
  }
  metal.tube([[x+.036*k,y,z-.030*k],[x+.040*k,y+.052*k,z-.018*k],[x+.040*k,y+.052*k,z+.018*k],[x+.036*k,y,z+.030*k]],.004*k,STEEL,6);
}
function hornCleat(kit,metal,x,y,z,k=1,yaw=0){
  const c=Math.cos(yaw),s=Math.sin(yaw),at=(along,up)=>[x+c*along*k,y+up*k,z-s*along*k];
  for(const along of [-.028,.028])metal.rod(at(along,0),at(along,.040),.013*k,STEEL,6,.010*k,true);
  metal.rod(at(-.045,.043),at(.045,.043),.0105*k,STEEL,6,.0105*k,true);
  for(const end of [-1,1])metal.rod(at(end*.045,.043),at(end*.096,.054),.0105*k,STEEL,6,.004*k);
  kit.box(x,y+.002,z,.10*k,.004,.034*k,DARK,0,yaw,0);
}
// A U-shaped shackle and its pin.
function shackle(metal,x,y,z,k=1){
  metal.place(new metal.T.TorusGeometry(.019*k,.0048*k,6,14,Math.PI),STEEL,x,y+.012*k,z);
  for(const side of [-1,1])metal.rod([x+side*.019*k,y+.012*k,z],[x+side*.019*k,y-.016*k,z],.0048*k,STEEL,6);
  metal.rod([x-.029*k,y-.016*k,z],[x+.029*k,y-.016*k,z],.0055*k,STEEL,8);
  metal.ball(x+.031*k,y-.016*k,z,.009*k,.009*k,.009*k,STEEL,8);
}
// Ribs up the drum, the self-tailing jaws on top and bolts round the foot.
function winch(kit,metal,x,y,z,r,h){
  // Only the outer face of each rib can be seen.
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,p=(turn,up)=>[x+Math.cos(a+turn)*r*1.04,y+h*up,z+Math.sin(a+turn)*r*1.04];
    metal.quad(p(-.06,.11),p(-.06,.73),p(.06,.73),p(.06,.11),STEEL);
  }
  for(const [at,k] of [[.06,1.13],[.80,1.10]])metal.place(new metal.T.TorusGeometry(r*k,r*.07,3,18),STEEL,x,y+h*at,z,Math.PI/2);
  metal.place(new metal.T.TorusGeometry(r*.93,r*.07,3,18),STEEL,x,y+h*1.02,z,Math.PI/2);
  kit.drum(x,y+h*1.01,z,r*.80,h*.10,BLACK,r*.80,14);
  kit.drum(x,y+h*1.17,z,r*.46,h*.12,DARK,r*.34,10);
  metal.box(x+r*.82,y+h*1.06,z,r*.62,h*.07,r*.20,STEEL);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.3;screw(metal,x+Math.cos(a)*r*1.34,y+.006,z+Math.sin(a)*r*1.34,r*.10);}
}
// Screws along a track and a stop at each end.
function track(kit,metal,points,gap=.12){
  for(let i=1;i<points.length;i++){
    const [a,b]=[points[i-1],points[i]],d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],n=Math.floor(Math.hypot(...d)/gap);
    for(let j=1;j<n;j++)screw(metal,a[0]+d[0]*j/n,a[1]+d[1]*j/n+.017,a[2]+d[2]*j/n,.0075);
  }
  for(const end of [points[0],points.at(-1)]){kit.box(end[0],end[1]+.012,end[2],.042,.040,.042,BLACK);screw(metal,end[0],end[1]+.036,end[2],.009);}
}
function foot(kit,metal,x,y,z,k=1){
  metal.drum(x,y+.005,z,.038*k,.010*k,STEEL,.036*k,7);metal.drum(x,y+.030*k,z,.021*k,.045*k,STEEL,.017*k,6);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+.78;screw(metal,x+Math.cos(a)*.028*k,y+.012*k,z+Math.sin(a)*.028*k,.0055*k);}
}

/* Per boat: fixed gear into kit and metal, and the list of blocks. A block is
   [size, where it sits, what it hangs from], both as functions of the boat. */
const ofLine=(line,i,out)=>{const p=line?.geometry.attributes.position;if(!p||!line.visible)return null;return out.fromBufferAttribute(p,i<0?p.count+i:i);};
const BOATS={
  laser(kit,metal,scene){
    const m=scene.model,deck=(x,z=0)=>g.TackLaser.deckY(m,x,z),tx=scene.travelerX,tz=scene.travelerHalfWidth;
    plate(kit,.872,deck(.872),0,.075,.125);
    for(const z of [-.032,.032]){camCleat(kit,metal,.432,deck(.432,z)+.008,z,.55);}
    for(const side of [-1,1]){
      plate(kit,tx,deck(tx,side*tz)+.002,side*tz,.062,.040);
      shackle(metal,tx,deck(tx,side*tz)+.028,side*tz,.62);
    }
    hornCleat(kit,metal,-1.315,deck(-1.315)+.010,0,.55);
    const eye=new scene.T.Vector3();
    const boom=i=>[.040,o=>scene.hull.worldToLocal(scene.sheetBlocks[i].getWorldPosition(o)),null];
    return {blocks:[boom(0),boom(1),
      [.036,o=>o.copy(scene.sheetLead.position),null],[.030,o=>o.copy(scene.travelerBlock.position),null],
      [.026,o=>ofLine(scene.vang,0,o),o=>ofLine(scene.vang,-1,o)],[.026,o=>ofLine(scene.vang,-1,o),o=>ofLine(scene.vang,0,o)]],
      shackles:()=>scene.sailGrommets?.map(ring=>eye.copy(ring.mesh.position)),
      tiller:{group:scene.rudder,tip:[scene.tillerLength,.13,0],stick:scene.extension,r:.015}};
  },
  dinghy(kit,metal,scene){
    const m=scene.model,c=scene.cockpitFor(),deck=m.deckY,bow=m.hullSections.at(-1)[0]-.25,mast=m.mastX;
    for(const w of scene.winches||[])winch(kit,metal,w.x,(w.y??deck+.285)-.20,w.z,.122,.16);
    track(kit,metal,[[c.x1-.40,deck+.028,-c.halfWidth*.87],[c.x1-.40,deck+.028,c.halfWidth*.87]]);
    for(const side of [-1,1]){
      track(kit,metal,[[.15,deck+.022,side*.80],[1.05,deck+.022,side*.62]]);
      camCleat(kit,metal,c.x1-.22,deck+.062,side*(c.halfWidth+.075),1.05);
      hornCleat(kit,metal,bow-.55,deck+.012,side*(scene.halfBeamAt(bow-.55)-.14),1.3);
      hornCleat(kit,metal,c.x0+.30,deck+.012,side*(scene.halfBeamAt(c.x0+.30)-.12),1.3);
      for(const x of [mast+.30,mast+1.34,bow-.18])foot(kit,metal,x,deck,side*(scene.halfBeamAt(x)-.045));
      // A plate and four screws under each bank of clutches.
      plate(kit,c.x1+.36,deck+.001,side*.33,.20,.28);
    }
    const at=(line,i)=>o=>ofLine(line(),i,o);
    const main=()=>scene.mainSheet,vang=()=>scene.vang,jib=i=>()=>scene.jibSheets?.[i];
    return {blocks:[
      [.062,at(main,0),at(main,-1)],[.070,at(main,-1),at(main,0)],
      [.046,at(vang,0),at(vang,-1)],[.046,at(vang,-1),at(vang,0)],
      [.050,at(jib(0),0),at(jib(0),-1)]],
      shackles:null,fixed:metal=>{shackle(metal,m.jibTackX??4.55,deck+.085,0,1.6);shackle(metal,mast,deck+.11,.13,1.3);},
      tiller:{group:scene.racerTiller,tip:[1.02,.12,0],stick:scene.racerTillerExtension,r:.018}};
  },
  yacht(kit,metal,scene){
    const shape=scene.yachtShape,{D,deck,beam,roof,bow}=shape,range=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
    for(const w of scene.winches||[])winch(kit,metal,w.x,D+.145,w.z,.082,.17);
    for(const side of [-1,1]){
      winch(kit,metal,-.72,roof(-.72,.62)-.004,side*.62,.066,.14);
      for(const x of range(-4.42,4.95,6).slice(1,-1))foot(kit,metal,x,deck(x),side*(beam(x)-.075),1.1);
      for(const x of [5.0,-4.3])hornCleat(kit,metal,x,deck(x)+.004,side*(beam(x)-.17),1.8);
    }
    const travel=scene.travellerAt;
    if(travel)track(kit,metal,[[travel.x,travel.y-.03,-.80],[travel.x,travel.y-.03,.80]]);
    const at=(line,i)=>o=>ofLine(line(),i,o);
    const main=()=>scene.mainSheet,vang=()=>scene.vang,jib=i=>()=>scene.jibSheets?.[i];
    return {blocks:[
      [.085,at(main,0),at(main,1)],[.075,at(main,1),at(main,0)],[.085,at(main,2),at(main,3)],[.075,at(main,3),at(main,2)],
      [.060,at(vang,0),at(vang,-1)],[.060,at(vang,-1),at(vang,0)],
      [.070,at(jib(0),2),at(jib(0),1)],[.070,at(jib(1),2),at(jib(1),1)]],
      shackles:null,fixed:metal=>{shackle(metal,bow-.25,deck(bow-.25)+.10,0,2.0);}};
  }
};

class BoatClose{
  constructor(scene){this.scene=scene;this.on=false;this.hull=null;}
  set(on){if(on!==this.on){this.on=on;this.hull=null;}}
  remove(){
    for(const mesh of this.meshes||[]){mesh.removeFromParent();mesh.geometry.dispose();}
    this.meshes=this.parts=null;
  }
  build(){
    const scene=this.scene,T=scene.T,make=BOATS[scene.model.id],{Kit}=g.SailingBoatDetails||{};
    this.remove();
    if(!this.on||!make||!Kit||scene.isRemoteActor)return;
    const kit=new Kit(T),metal=new Kit(T),spec=make(kit,metal,scene);
    spec.fixed?.(metal);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,envMapIntensity:.4});
    const steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.28,metalness:.75,envMapIntensity:.8});
    const fixed=[kit.build(paint),metal.build(steel)];
    fixed[0].name='close-fittings';fixed[1].name='close-metalwork';
    const instanced=(geometry,material,count,name)=>{
      const mesh=new T.InstancedMesh(geometry,material,count);mesh.name=name;mesh.frustumCulled=false;mesh.count=0;return mesh;
    };
    const blockKit=blockGeometry(T,Kit),block=blockKit.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.45,envMapIntensity:.7}));
    const shackles=spec.shackles?.()?.length||0;
    const blocks=instanced(block.geometry,block.material,spec.blocks.length+shackles,'close-blocks');
    const rings=spec.tiller?instanced(new T.CylinderGeometry(1,1,1,10),new T.MeshStandardMaterial({color:BLACK,roughness:.9,envMapIntensity:.2}),16,'close-grip'):null;
    this.meshes=[...fixed,blocks,...rings?[rings]:[]];
    for(const mesh of this.meshes){mesh.castShadow=false;mesh.receiveShadow=true;scene.hull.add(mesh);}
    this.parts={spec,blocks,rings,at:new T.Vector3(),to:new T.Vector3(),size:new T.Vector3(),turn:new T.Quaternion(),matrix:new T.Matrix4(),up:new T.Vector3(0,1,0),eye:new T.Vector3()};
    // The new surfaces get the same finish as the rest of the boat.
    if(scene.finish)scene.finish.boat=null;
  }
  place(){
    const {spec,blocks,rings,at,to,size,turn,matrix,up}=this.parts,scene=this.scene;
    scene.hull.updateWorldMatrix(true,true);
    const put=(mesh,p,s)=>{mesh.setMatrixAt(mesh.count++,matrix.compose(p,turn,s));};
    blocks.count=0;
    for(const [r,where,toward] of spec.blocks){
      const p=where(at);if(!p)continue;
      turn.identity();
      const q=toward?.(to);
      if(q&&q.sub(p).lengthSq()>1e-6)turn.setFromUnitVectors(up,q.normalize());
      put(blocks,p,size.setScalar(r));
    }
    for(const p of spec.shackles?.()||[]){turn.identity();put(blocks,at.copy(p),size.setScalar(.012));}
    blocks.instanceMatrix.needsUpdate=true;
    const tiller=spec.tiller;
    if(!rings||!tiller?.group)return;
    rings.count=0;
    // The universal joint at the tiller's tip.
    tiller.group.updateMatrix();
    at.set(...tiller.tip).applyMatrix4(tiller.group.matrix);turn.copy(tiller.group.quaternion);
    put(rings,at,size.set(tiller.r*1.8,.04,tiller.r*1.8));
    put(rings,at.setY(at.y+.028),size.set(tiller.r*1.1,.03,tiller.r*1.1));
    const stick=tiller.stick;
    if(stick?.visible){
      // Grip rings along the outer part of the extension.
      const length=stick.scale.y;to.set(0,1,0).applyQuaternion(stick.quaternion);turn.copy(stick.quaternion);
      for(let i=0;i<12;i++){at.copy(stick.position).addScaledVector(to,length*(.12+.034*i));put(rings,at,size.set(tiller.r*1.45,.016,tiller.r*1.45));}
    }
    rings.instanceMatrix.needsUpdate=true;
  }
  // Called just before the frame is drawn, when the rig has moved.
  update(){
    const scene=this.scene;
    if(this.hull!==scene.hull){this.hull=scene.hull;if(scene.hull&&scene.model)this.build();}
    if(!this.parts)return;
    const near=scene.camera.position.distanceTo(scene.boatRoot.position)<reach(scene.model.length);
    for(const mesh of this.meshes)mesh.visible=near;
    if(near)this.place();
  }
}
g.SailingBoatClose=BoatClose;
})(globalThis);
