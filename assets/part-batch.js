/* Small rigid parts of a boat that share a shape and a finish, drawn in one
   call. Eight sailors have eight caps, eight noses and sixteen boots, and each
   piece used to cost a draw call of its own. The parts stay in the boat's tree:
   the model moves, hides and reshapes them as before. Only the drawing is ours. */
(function(global){
'use strict';
const FINISH=['type','side','vertexColors','roughness','metalness','envMapIntensity','emissiveIntensity','transparent','opacity','depthWrite','depthTest',
  'flatShading','clearcoat','clearcoatRoughness','bumpScale','wireframe','alphaTest','transmission','fog','toneMapped'];
const PICTURES=['map','normalMap','bumpMap','roughnessMap','metalnessMap','emissiveMap','aoMap','alphaMap','envMap'];
// Two materials with the same finish differ in colour only. A material with a
// shader of its own is only like itself.
function finish(m){
  if(Object.prototype.hasOwnProperty.call(m,'onBeforeCompile'))return m.uuid;
  return [...FINISH.map(k=>m[k]),...PICTURES.map(k=>m[k]?.uuid),m.normalScale?.x,m.normalScale?.y,m.emissive?.getHex()].join();
}
function alike(a,b){
  if(a===b)return true;
  const x=a.attributes,y=b.attributes,same=(p,q)=>p===q||!!p&&!!q&&p.array.length===q.array.length&&p.array.every((v,i)=>v===q.array[i]);
  const names=Object.keys(x);return names.length===Object.keys(y).length&&same(a.index,b.index)&&names.every(k=>same(x[k],y[k]));
}
// Rods and boxes of every size are one shape, drawn long or thick. The size is
// trusted only when it gives back the very corners the part was made with.
const plain=new Map();
function sized(T,g){
  const p=g.parameters||{},rod=g.type==='CylinderGeometry';if(!rod&&g.type!=='BoxGeometry')return null;
  const size=rod?[p.radiusBottom,p.height,p.radiusBottom]:[p.width,p.height,p.depth];if(!size.every(v=>v>0))return null;
  const like=rod?[p.radiusTop/p.radiusBottom,1,1,p.radialSegments,p.heightSegments,p.openEnded,p.thetaStart,p.thetaLength]:[1,1,1,p.widthSegments,p.heightSegments,p.depthSegments];
  const key=g.type+like.map(v=>typeof v==='number'?v.toFixed(5):v);
  if(!plain.has(key)){const unit=new T[g.type](...like);unit.userData.sharedGraphics=true;plain.set(key,unit);}
  const unit=plain.get(key),a=g.attributes.position.array,b=unit.attributes.position.array;
  return a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i]*size[i%3])<1e-5)?{unit,scale:new T.Vector3(...size)}:null;
}
class PartBatch{
  /* `root` carries every part, and `reach` is how far from it they can be.
     `whole` is for parts that change shape: all of one finish go together. */
  constructor(T,root,parts,reach,whole=false){
    this.root=root;this.shapes=[];this.kinds=new Map();this.work=new T.Matrix4();this.each=new T.Matrix4();this.T=T;this.reach=reach;
    this.sizes=new Map();const kinds=new Map(),known=[];
    for(const part of parts){
      const g=part.geometry;if(!this.sizes.has(g))this.sizes.set(g,sized(T,g));
      let shape=this.sizes.get(g)?.unit??known.find(k=>alike(k,g));if(!shape)known.push(shape=g);
      const key=[whole?'':shape.uuid,finish(part.material),part.castShadow,part.receiveShadow,part.renderOrder,part.layers.mask].join('|');
      if(!kinds.has(key))kinds.set(key,{parts:[],drawn:[],room:0});
      const kind=kinds.get(key);kind.parts.push(part);kind.room+=part.isInstancedMesh?part.count:1;
    }
    this.group=new T.Group();this.group.name='drawn-together';this.group.matrixAutoUpdate=false;
    for(const kind of kinds.values()){
      if(kind.parts.length<2)continue;
      const first=kind.parts[0].material;kind.own=kind.parts.every(p=>p.material===first);
      kind.material=kind.own?first:first.clone();if(!kind.own)kind.material.color.set('#ffffff');
      for(const part of kind.parts){part.isMesh=false;part.drawnTogether=true;}
      this.kinds.set(kind,kind);
    }
    // The scene works out all matrices just before it is drawn. The parts come
    // before this group in the tree, so theirs are ready by now.
    const batch=this;this.group.updateMatrixWorld=function(force){batch.place();T.Object3D.prototype.updateMatrixWorld.call(this,force);};
    root.add(this.group);
  }
  // A part can change shape with the distance, so the shape is looked up.
  shape(kind,geometry){
    for(const s of kind.drawn)if(s.geometries.has(geometry))return s;
    for(const s of kind.drawn)if(alike(s.mesh.geometry,geometry)){s.geometries.add(geometry);return s;}
    const T=this.T,mesh=new T.InstancedMesh(geometry,kind.material,kind.room),like=kind.parts[0];mesh.layers.mask=like.layers.mask;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.castShadow=like.castShadow;mesh.receiveShadow=like.receiveShadow;mesh.renderOrder=like.renderOrder;
    if(!kind.own)mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(kind.room*3).fill(-1),3);
    mesh.boundingSphere=new T.Sphere(new T.Vector3(),this.reach);mesh.matrixAutoUpdate=false;mesh.raycast=()=>{};mesh.count=0;
    const s={mesh,geometries:new Set([geometry]),n:0};kind.drawn.push(s);this.group.add(mesh);return s;
  }
  add(kind,part,matrix){
    const size=this.sizes.get(part.geometry),s=this.shape(kind,size?size.unit:part.geometry),i=s.n++,m=s.mesh.instanceMatrix.array;
    matrix.toArray(m,i*16);
    if(size)for(let k=0;k<12;k++)m[i*16+k]*=k<4?size.scale.x:k<8?size.scale.y:size.scale.z;
    if(kind.own)return;
    const {array}=s.mesh.instanceColor,c=part.material.color;
    if(array[i*3]!==Math.fround(c.r)||array[i*3+1]!==Math.fround(c.g)||array[i*3+2]!==Math.fround(c.b)){c.toArray(array,i*3);s.mesh.instanceColor.needsUpdate=true;}
  }
  place(){
    const {root,work,each}=this;
    for(const kind of this.kinds.values()){
      for(const s of kind.drawn)s.n=0;
      for(const part of kind.parts){
        if(!(part.layers.mask&1)||!part.visible)continue;
        let seen=true,matrix=part.matrix;
        for(let node=part.parent;node!==root;node=node.parent){
          if(!node||!node.visible){seen=false;break;}
          matrix=work.multiplyMatrices(node.matrix,matrix);
        }
        if(!seen)continue;
        if(!part.isInstancedMesh)this.add(kind,part,matrix);
        else for(let i=0;i<part.count;i++){part.getMatrixAt(i,each);this.add(kind,part,each.premultiply(matrix));}
      }
      for(const {mesh,n} of kind.drawn){mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=n>0;}
    }
  }
}
/* Ropes, battens and telltales the same way. They bend from frame to frame, so
   their points are gathered into one strip of pairs instead of being placed. */
class LineBatch{
  constructor(T,root,lines,reach){
    this.root=root;this.work=new T.Matrix4();this.T=T;this.reach=reach;
    this.group=new T.Group();this.group.name='lines-together';this.group.matrixAutoUpdate=false;
    // What can be seen through is drawn after what can not.
    this.sets=[false,true].map(clear=>({clear,lines:lines.filter(l=>l.material.transparent===clear),room:0,mesh:null})).filter(set=>set.lines.length>1);
    for(const set of this.sets){
      for(const line of set.lines)line.isLine=false;
      set.mesh=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({vertexColors:true,transparent:set.clear}));
      set.mesh.matrixAutoUpdate=false;set.mesh.raycast=()=>{};this.group.add(set.mesh);
    }
    const batch=this;this.group.updateMatrixWorld=function(force){batch.place();T.Object3D.prototype.updateMatrixWorld.call(this,force);};
    root.add(this.group);
  }
  grow(set,room){
    const T=this.T,g=set.mesh.geometry;g.dispose();set.room=room=Math.ceil(room*1.2);
    for(const [name,size] of [['position',3],['color',4]])g.setAttribute(name,new T.BufferAttribute(new Float32Array(room*size),size).setUsage(T.DynamicDrawUsage));
    g.boundingSphere=new T.Sphere(new T.Vector3(),this.reach);set.look='';
  }
  place(){
    const {root,work}=this;
    for(const set of this.sets){
      const shown=[];let points=0,look='';
      for(const line of set.lines){
        const count=line.geometry.attributes.position?.count||0;if(!line.visible||!(line.layers.mask&1)||count<2)continue;
        let seen=true;for(let node=line.parent;node!==root;node=node.parent)if(!node||!node.visible){seen=false;break;}
        if(!seen)continue;
        shown.push(line);points+=(count-1)*2;look+=count+','+line.material.color.getHex()+','+line.material.opacity.toFixed(2)+' ';
      }
      set.mesh.visible=points>0;if(!points)continue;
      if(points>set.room)this.grow(set,points);
      const {position,color}=set.mesh.geometry.attributes,to=position.array,tint=look===set.look?null:color.array;let at=0;
      for(const line of shown){
        let m=line.matrix;for(let node=line.parent;node!==root;node=node.parent)m=work.multiplyMatrices(node.matrix,m);
        const from=line.geometry.attributes.position.array,e=m.elements,c=line.material.color,n=from.length/3,start=at;
        for(let i=0;i<n;i++){
          const x=from[i*3],y=from[i*3+1],z=from[i*3+2],X=e[0]*x+e[4]*y+e[8]*z+e[12],Y=e[1]*x+e[5]*y+e[9]*z+e[13],Z=e[2]*x+e[6]*y+e[10]*z+e[14];
          // The end of one piece is the beginning of the next.
          for(let k=i&&i<n-1?2:1;k;k--){to[at*3]=X;to[at*3+1]=Y;to[at*3+2]=Z;at++;}
        }
        if(tint)for(let i=start;i<at;i++){tint[i*4]=c.r;tint[i*4+1]=c.g;tint[i*4+2]=c.b;tint[i*4+3]=set.clear?line.material.opacity:1;}
      }
      position.needsUpdate=true;if(tint){color.needsUpdate=true;set.look=look;}
      set.mesh.geometry.setDrawRange(0,at);
    }
  }
}
global.TackPartBatch=PartBatch;global.TackLineBatch=LineBatch;
})(globalThis);
