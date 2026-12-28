/* The cameras outside keep the boat in sight. When a house, a quay, trees or a
 * moored boat come between, the eye rises and draws in until the view is free,
 * and eases back when it is. What stands in the way is kept as a map of heights,
 * one metre to a square, made once from the meshes that are drawn, a little at a
 * time. A look a dozen times a second along a few lines through that map is all
 * it costs; no rays are cast against the meshes. */
(function(global){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const SOLID=/^(Bygninger og kajer|Huse i .*|Pæle og fortøjede både|Udstyr, kviste og biler|Skov samlet|Skov og hegn|slip-works)$/,CROWNS='Trækroner i havnen';
const SIZE=64,NONE=-1e9;
// How often the view is looked over, how far up and in the eye may go, and how
// fast: up briskly, down only after it has been free for a while.
const TICK=1/12,STEPS=8,HIGHEST=1.2,DRAW=.45,UP=4.5,DOWN=1.4,WAIT=.9,BUDGET=.7,NEAR=260;

class CameraClear{
  constructor(){this.tiles=new Map();this.ground=new Map();this.seen=new WeakSet();this.queue=[];this.at=0;this.scan=0;this.tick=0;this.goal=0;this.t=0;this.speed=0;this.free=0;this.mode=null;}
  // ---- The map of what stands ------------------------------------------------
  tile(map,i,j,fill){const k=(i+32768)*65536+j+32768;let t=map.get(k);if(!t)map.set(k,t=new Float32Array(SIZE*SIZE).fill(fill));return t;}
  put(x,z,h){
    const i=Math.floor(x),j=Math.floor(z),t=this.tile(this.tiles,i>>6,j>>6,NONE),n=(j&63)*SIZE+(i&63);
    if(h>t[n])t[n]=h;
  }
  // The height of what stands at x, z of the scene: houses and the like, or the ground.
  height(x,z){
    const i=Math.floor(x),j=Math.floor(z),n=(j&63)*SIZE+(i&63),k=(i>>6)+32768,l=(j>>6)+32768,key=k*65536+l,built=this.tiles.get(key);
    const a=i>>1,b=j>>1,m=(b&63)*SIZE+(a&63),land=this.tile(this.ground,a>>6,b>>6,NaN);
    let h=land[m];if(h!==h)h=land[m]=global.SailingWorld.shownHeight(2*a+1,-(2*b+1));
    return built&&built[n]>h?built[n]:h;
  }
  triangle(ax,ay,az,bx,by,bz,cx,cy,cz){
    const area=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);if(Math.abs(area)<.1)return;
    const i0=Math.ceil(Math.min(ax,bx,cx)-.5),i1=Math.floor(Math.max(ax,bx,cx)-.5),j0=Math.ceil(Math.min(az,bz,cz)-.5),j1=Math.floor(Math.max(az,bz,cz)-.5);
    if(i1-i0>200||j1-j0>200)return;
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const x=i+.5,z=j+.5,v=((x-ax)*(cz-az)-(cx-ax)*(z-az))/area,w=((bx-ax)*(z-az)-(x-ax)*(bz-az))/area;
      if(v>=-.001&&w>=-.001&&v+w<=1.001)this.put(x,z,ay+(by-ay)*v+(cy-ay)*w);
    }
  }
  // Crowns of the trees are round things, one for each instance.
  crowns(mesh){
    const e=mesh.instanceMatrix.array,w=mesh.matrixWorld.elements;
    for(let n=0;n<mesh.count;n++){
      const o=n*16,x=e[o+12]+w[12],y=e[o+13]+w[13],z=e[o+14]+w[14],wide=Math.hypot(e[o],e[o+1],e[o+2]),tall=Math.hypot(e[o+4],e[o+5],e[o+6]);
      if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
      const size=mesh.geometry.boundingSphere.radius,r=.8*wide*size;
      for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++)if(dx*dx+dz*dz<=r*r)this.put(x+dx,z+dz,y+tall*size*.8);
    }
  }
  // New meshes near the boat are taken into the map, within a small share of each frame.
  learn(scene,x,z,dt,all){
    if((this.scan-=dt)<=0||all){
      this.scan=.5;
      for(const root of [scene.coast,scene.scene.getObjectByName('slipway')])root?.traverse(mesh=>{
        if(!mesh.isMesh||!mesh.geometry.attributes.position?.count||this.seen.has(mesh.geometry)||!(SOLID.test(mesh.name)||mesh.name===CROWNS))return;
        const g=mesh.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
        mesh.updateWorldMatrix(true,false);const c=g.boundingSphere.center.clone().applyMatrix4(mesh.matrixWorld);
        if(mesh.name!==CROWNS&&Math.hypot(c.x-x,c.z-z)-g.boundingSphere.radius>NEAR)return;
        this.seen.add(mesh.geometry);if(mesh.name===CROWNS)this.crowns(mesh);else this.queue.push(mesh);
      });
    }
    if(!this.queue.length)return;
    const end=performance.now()+BUDGET;
    do{
      const mesh=this.queue[0],g=mesh.geometry,p=g.attributes.position,index=g.index,m=mesh.matrixWorld.elements,total=(index?index.count:p.count)/3;
      const world=this.corners??=new Float64Array(9);
      for(const stop=Math.min(total,this.at+400);this.at<stop;this.at++){
        for(let k=0;k<3;k++){
          const v=index?index.getX(this.at*3+k):this.at*3+k,px=p.getX(v),py=p.getY(v),pz=p.getZ(v);
          world[k*3]=m[0]*px+m[4]*py+m[8]*pz+m[12];world[k*3+1]=m[1]*px+m[5]*py+m[9]*pz+m[13];world[k*3+2]=m[2]*px+m[6]*py+m[10]*pz+m[14];
        }
        this.triangle(world[0],world[1],world[2],world[3],world[4],world[5],world[6],world[7],world[8]);
      }
      if(this.at>=total){this.queue.shift();this.at=0;}
    }while(this.queue.length&&performance.now()<end);
  }
  // ---- The view --------------------------------------------------------------
  // Whether anything stands on the line from the boat out to the eye. What the
  // boat herself is under or right against does not count.
  blocked(cx,cy,cz,ex,ey,ez,skip,spare){
    const dx=ex-cx,dy=ey-cy,dz=ez-cz,flat=Math.hypot(dx,dz),long=Math.hypot(flat,dy);
    if(long<skip+1)return false;
    const step=Math.max(.9,(long-skip)/56);
    for(let d=skip;d<long;d+=step){const q=d/long;if(this.height(cx+dx*q,cz+dz*q)>cy+dy*q-spare)return true;}
    return this.height(ex,ez)>ey-spare-.4;
  }
  // The eye at step t of the way up and in: written into out.
  place(c,arm,t,out){
    const e=arm.height+(Math.max(arm.height,HIGHEST)-arm.height)*t,r=arm.long*(1-DRAW*t),flat=Math.cos(e)*r;
    return out.set(c.x+arm.x*flat,c.y+Math.sin(e)*r,c.z+arm.z*flat);
  }
  clearAt(c,arm,t,skip,spare,out){
    const p=this.place(c,arm,t,out),side=1.1;
    // The middle of the boat, and a little to each side, so that a corner is met
    // before it covers her.
    return !this.blocked(c.x,c.y,c.z,p.x,p.y,p.z,skip,spare)&&!this.blocked(c.x,c.y,c.z,p.x-arm.z*side,p.y,p.z+arm.x*side,skip,spare)&&!this.blocked(c.x,c.y,c.z,p.x+arm.z*side,p.y,p.z-arm.x*side,skip,spare);
  }
  // The lowest step that gives a free view. To go down again it must be free
  // with room to spare, so that the eye does not hunt at a corner.
  search(c,arm,skip,out){
    for(let i=0;i<=STEPS;i++){
      const t=i/STEPS;
      if(this.clearAt(c,arm,t,skip,t<this.goal-1e-6?.9:.25,out))return t;
    }
    // Nothing helps, as under a bridge: stay as we are.
    return null;
  }
  // Moves the camera that has been set for this frame. `centre` is what it must
  // see, `skip` how far from there things may stand without being in the way.
  apply(scene,centre,skip,dt,reset,mode){
    const {camera}=scene,dx=camera.position.x-centre.x,dy=camera.position.y-centre.y,dz=camera.position.z-centre.z,flat=Math.hypot(dx,dz),long=Math.hypot(flat,dy);
    this.learn(scene,centre.x,centre.z,dt,false);
    const jump=reset||mode!==this.mode||!this.last||Math.hypot(centre.x-this.last.x,centre.z-this.last.z)>25;
    this.mode=mode;(this.last??=centre.clone()).copy(centre);
    if(flat<.5||long<2)return;
    const arm=this.arm??={};arm.x=dx/flat;arm.z=dz/flat;arm.long=long;arm.height=Math.asin(clamp(dy/long,-1,1));
    const out=this.out??=centre.clone();
    if(jump){this.goal=0;this.t=this.speed=this.free=0;this.tick=0;}
    if((this.tick-=dt)<=0){
      this.tick=TICK;const found=this.search(centre,arm,skip,out);
      if(found!==null){
        if(found>=this.goal){this.goal=found;this.free=0;}
        else if((this.free+=TICK)>=WAIT){this.goal=found;}
      }
      if(jump)this.t=this.goal;
    }
    // A damped spring: it sets off gently and settles without passing the mark.
    const w=this.goal>this.t?UP:DOWN,step=Math.min(dt,.05),k=1+w*step+.48*w*w*step*step+.235*w*w*w*step*step*step,gap=this.t-this.goal,push=(this.speed+w*gap)*step;
    this.speed=(this.speed-w*push)/k;this.t=clamp(this.goal+(gap+push)/k,0,1);
    if(this.t<.002&&this.goal===0){this.t=this.speed=0;return;}
    // Look at what was looked at, leaning towards the boat the higher it goes.
    const far=Math.max(1,long),aim=camera.getWorldDirection(this.aim??=centre.clone()).multiplyScalar(far).add(camera.position).lerp(centre,this.t*this.t*(3-2*this.t));
    this.place(centre,arm,this.t,camera.position);camera.lookAt(aim);
  }
}
global.TackCameraClear=CameraClear;
})(globalThis);
