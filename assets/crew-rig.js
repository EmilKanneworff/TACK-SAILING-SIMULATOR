/* Original FRI VIND clothing mesh. Skin weights blend at shoulders, elbows,
   hips, knees and cuffs. The boat's articulated pose drives the skeleton. */
(function (global) {
  'use strict';

  const limbs = [
    { start: 'hips', middle: 'knees', end: 'feet', first: .47, second: .47, girth: [.102,.117,.087,.071,.076,.042], x: .16, y: 0 },
    { start: 'shoulders', middle: 'elbows', end: 'hands', first: .32, second: .31, girth: [.063,.076,.063,.051,.053,.027], x: .19, y: .45 }
  ];
  const limit = (value, min, max) => Math.max(min, Math.min(max, value));
  const blend = value => { const t=limit(value,0,1);return t*t*(3-2*t); };
  const garmentMeshes=new Map();

  class CrewRig {
    constructor(T, material, seated, plain) {
      this.T=T;
      this.down=new T.Vector3(0,-1,0);
      this.direction=new T.Vector3();
      this.inverse=new T.Quaternion();
      this.root=new T.Bone();
      this.upperBody=new T.Bone();
      this.upperBody.position.y=.49;
      this.root.add(this.upperBody);
      this.chain=[];
      this.bones=[this.root,this.upperBody];
      const vertices=[], colors=[], indices=[], skinIndices=[], weights=[],uv=[];
      // A plain figure, one of many aboard, has coarser limbs. A number sets them.
      const sides=typeof plain==='number'?plain:plain?8:12,stride=sides+1,shape=`${!!seated} ${sides}`;
      const cached=garmentMeshes.get(shape);

      for(const limb of limbs)for(const side of [0,1]){
        const leg=limb.start==='hips';
        const first=seated?(leg?.35:.27):limb.first,second=seated?(leg?.41:.25):limb.second;
        const chain={limb,side};
        const parent=leg?this.root:this.upperBody;
        const x=limb.x*(side===0?-1:1);
        const start=this.makeBone(parent,x,leg?limb.y:limb.y-.49,0);
        const middle=this.makeBone(start,0,-first,0);
        const end=this.makeBone(middle,0,-second,0);
        Object.assign(chain,{start,middle,end,parent});
        this.chain.push(chain);
        if(cached)continue;
        const b=this.bones.indexOf(start),base=vertices.length/3,length=first+second;
        // Six measured girths, joined by a smooth curve. The sleeve closes in a
        // round cap at the shoulder and the hip, so no open end shows.
        const stations=[0,first*.17,first*.76,first,first+second*.32,length];
        const girthAt=d=>{
          let i=0;while(i<4&&d>stations[i+1])i++;
          return limb.girth[i]+(limb.girth[i+1]-limb.girth[i])*blend((d-stations[i])/(stations[i+1]-stations[i]));
        };
        const top=limb.girth[0],rows=[[-top,0],[-top*.78,top*.62],[-top*.42,top*.90]];
        for(const d of [0,.17,.45,.76].map(k=>k*first).concat(first-.045,first,first+.045,first+second*.32,first+second*.65,length))rows.push([d,girthAt(d)]);
        const ring=(distance,radius,rowWeights,row)=>{
          for(let j=0;j<=sides;j++){
            const angle=2*Math.PI*j/sides,folded=radius*(1+.03*Math.cos(angle*3+row));
            vertices.push(x+Math.cos(angle)*folded,limb.y-distance,Math.sin(angle)*folded*(leg?.92:.95));
            uv.push(j/sides*1.8,distance*5);
            const seam=j===2||j===8,shade=(seam?.78:.93)+.05*Math.cos(angle+row*.45);
            colors.push(shade,shade,shade);
            skinIndices.push(b,b+1,b+2,leg?0:1);weights.push(...rowWeights);
          }
        };
        for(const [row,[distance,radius]] of rows.entries()){
          const hinged=blend((distance-first+.04)/.08),cuff=blend((distance-length+.064)/.064);
          ring(distance,radius,[1-hinged,(1-cuff)*hinged,cuff*hinged,0],row);
        }
        // Two tubes that meet at an angle pinch flat. A ball in the joint keeps
        // the knee and the elbow round however far they bend.
        const joint=limb.girth[3]*1.03,ball=[-1,-.72,-.26,.26,.72,1];
        const ballBase=vertices.length/3;
        for(const [row,k] of ball.entries())ring(first+k*joint,Math.sqrt(1-k*k)*joint,[.5,.5,0,0],row);
        const tubes=[[base,rows.length],[ballBase,ball.length]];
        for(const [from,count] of tubes)for(let row=0;row<count-1;row++)for(let j=0;j<sides;j++){
          const a=from+row*stride+j,b=a+stride,c=a+1;
          indices.push(a,c,b,c,c+stride,b);
        }
      }
      const geometry=cached||new T.BufferGeometry();
      if(!cached){
        geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIndices,4));
        geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
        geometry.setIndex(indices);geometry.computeVertexNormals();
        geometry.userData.sharedGraphics=true;
        garmentMeshes.set(shape,geometry);
      }
      this.mesh=new T.SkinnedMesh(geometry,material);
      this.mesh.name='FRI VIND · rigget sejldragt';
      this.mesh.castShadow=true;
      this.mesh.receiveShadow=true;
      this.mesh.frustumCulled=false;
      this.mesh.add(this.root);
      this.mesh.updateMatrixWorld(true);
      this.mesh.bind(new T.Skeleton(this.bones));
    }

    makeBone(parent,x,y,z){
      const bone=new this.T.Bone();
      bone.position.set(x,y,z);
      bone.visualRotation=new this.T.Quaternion();
      parent.add(bone);
      this.bones.push(bone);
      return bone;
    }

    pose(body,bodyRotation){
      const {pelvis,chest}=body;
      this.root.position.set(pelvis.x,pelvis.y,pelvis.z);
      this.root.quaternion.copy(bodyRotation);
      this.inverse.copy(bodyRotation).invert();
      this.upperBody.position.set(chest.x-pelvis.x,chest.y-pelvis.y,chest.z-pelvis.z).applyQuaternion(this.inverse);
      for(const chain of this.chain){
        const {side,limb,start,middle,end}=chain;
        const a=body[limb.start][side],b=body[limb.middle][side],c=body[limb.end][side];
        this.setBone(start,a,b,chain.parent===this.root?pelvis:chest,bodyRotation);
        this.setBone(middle,b,c,a,start.visualRotation);
        this.setBone(end,c,null,b,middle.visualRotation);
      }
    }

    setBone(bone,point,next,parentPoint,parentRotation){
      const inverse=this.inverse.copy(parentRotation).invert();
      bone.position.set(point.x-parentPoint.x,point.y-parentPoint.y,point.z-parentPoint.z).applyQuaternion(inverse);
      if(next){
        this.direction.set(next.x-point.x,next.y-point.y,next.z-point.z).normalize();
        bone.visualRotation.setFromUnitVectors(this.down,this.direction);
      }else bone.visualRotation.copy(parentRotation);
      bone.quaternion.copy(inverse).multiply(bone.visualRotation);
    }
  }

  global.SailingCrewRig=CrewRig;
})(globalThis);
