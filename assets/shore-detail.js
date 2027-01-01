/* The edge between land and water, seen close to on High and Ultra: reeds in
   patches, stones along natural shores, the sand dark where the water has
   been, and weed where a quay goes into the water. Only for the eye: nothing
   here is felt by a boat. Three draw calls, filled anew as the camera moves. */
(function(g){
'use strict';
const CELL=48,STEP=16,MOST={reeds:2400,stones:1500,band:5200};
const RANGE={reeds:170,stones:120,band:260};
const hash=(x,y,n=0)=>{const a=Math.sin(x*127.1+y*311.7+n*74.7)*43758.5453;return a-Math.floor(a);};
const smoothNoise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,h=y-j,u=f*f*(3-2*f),v=h*h*(3-2*h);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;};
// A clump of reed: thin blades that lean apart, some with a brown plume.
function clump(T){
  const position=[],color=[],base=new T.Color('#59632f'),top=new T.Color('#a8995f'),head=new T.Color('#735a3c');
  const tri=(a,b,c,ca,cb,cc)=>{for(const [p,k] of [[a,ca],[b,cb],[c,cc]]){position.push(...p);color.push(k.r,k.g,k.b);}};
  for(let i=0;i<30;i++){
    const a=hash(i,1)*6.28,r=Math.sqrt(hash(i,2))*.6,x=r*Math.cos(a),z=r*Math.sin(a),h=.6+.4*hash(i,3),w=.010+.008*hash(i,4);
    const lean=[(hash(i,5)-.5)*.3+x*.2,(hash(i,6)-.5)*.3+z*.2],side=[Math.sin(a)*w,-Math.cos(a)*w];
    // Straight most of the way, then bowed over toward the tip.
    const mid=[x+lean[0]*.4,h*.7,z+lean[1]*.4],tip=[x+lean[0]*1.5,h*(.96+.04*hash(i,7)),z+lean[1]*1.5];
    const half=base.clone().lerp(top,.6);
    tri([x-side[0],0,z-side[1]],[x+side[0],0,z+side[1]],[mid[0]+side[0]*.7,mid[1],mid[2]+side[1]*.7],base,base,half);
    tri([x-side[0],0,z-side[1]],[mid[0]+side[0]*.7,mid[1],mid[2]+side[1]*.7],[mid[0]-side[0]*.7,mid[1],mid[2]-side[1]*.7],base,half,half);
    tri([mid[0]-side[0]*.7,mid[1],mid[2]-side[1]*.7],[mid[0]+side[0]*.7,mid[1],mid[2]+side[1]*.7],tip,half,half,top);
    if(i%6===0){
      const low=[tip[0],tip[1]-.02,tip[2]],high=[tip[0]+lean[0]*.1,tip[1]+.13,tip[2]+lean[1]*.1],wide=[side[0]*1.7,side[1]*1.7];
      tri(low,[tip[0]+wide[0],tip[1]+.05,tip[2]+wide[1]],high,head,head,top);
      tri(low,high,[tip[0]-wide[0],tip[1]+.05,tip[2]-wide[1]],head,top,head);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  const up=new Float32Array(position.length);for(let i=1;i<up.length;i+=3)up[i]=1;
  geometry.setAttribute('normal',new T.BufferAttribute(up,3));
  return geometry;
}
// A stone worn round, not quite evenly.
function pebble(T){
  const geometry=new T.IcosahedronGeometry(1,1),p=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.78+.4*hash(Math.round(x*9),Math.round(y*9),Math.round(z*9));
    p.setXYZ(i,x*k,y*k,z*k);n.setXYZ(i,x,y,z);
  }
  return geometry;
}
class ShoreDetail{
  constructor(scene){this.scene=scene;this.on=false;this.time={value:0};this.wind={value:0};this.cells=new Map();this.eye=null;}
  set(on){
    if(on===this.on)return;
    this.on=on;this.eye=null;
    if(on&&!this.group)this.build();
    if(this.group)this.group.visible=on;
  }
  // Every stretch of shore, filed under the cells it runs through.
  index(){
    this.edges=new Map();
    for(const island of g.SailingWorld.ISLANDS){
      const pts=island.points,n=pts.length,quay=new Uint8Array(n);
      for(const [from,to] of island.quays||[])for(let i=from+1;i<=to;i++)quay[i%n]=1;
      for(let k=0;k<n;k++){
        const a=pts[(k+n-1)%n],b=pts[k],length=Math.hypot(b.x-a.x,b.y-a.y);
        if(length<.05)continue;
        const pieces=Math.ceil(length/CELL*2);
        for(let s=0;s<pieces;s++){
          const from=s/pieces,to=(s+1)/pieces,x=a.x+(b.x-a.x)*(from+to)/2,y=a.y+(b.y-a.y)*(from+to)/2,key=Math.floor(x/CELL)+':'+Math.floor(y/CELL);
          if(!this.edges.has(key))this.edges.set(key,[]);
          this.edges.get(key).push({a,b,from,to,length,quay:!!quay[k]});
        }
      }
    }
  }
  // In a harbour, by a jetty or with a quay within a stone's throw, the shore is built.
  built(x,y){
    if((g.ArchipelagoData?.harbours||[]).some(p=>(x-p.x)**2+(y-p.y)**2<p.radius**2))return true;
    for(const port of g.SeaChart?.ports||[])for(const [,,path,,,,mapped] of port.docks||[])for(let i=mapped?path.length:1;i<path.length;i++){
      const [ax,ay]=path[i-1],[bx,by]=path[i],dx=bx-ax,dy=by-ay,u=x-(port.cx??port.x),v=y-(port.cy??port.y);
      const t=Math.max(0,Math.min(1,((u-ax)*dx+(v-ay)*dy)/(dx*dx+dy*dy||1)));
      if(Math.hypot(u-ax-t*dx,v-ay-t*dy)<30)return true;
    }
    const i=Math.floor(x/CELL),j=Math.floor(y/CELL);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const e of this.edges.get((i+a)+':'+(j+b))||[]){
      if(!e.quay)continue;
      const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,t=Math.max(0,Math.min(1,((x-e.a.x)*dx+(y-e.a.y)*dy)/(e.length*e.length)));
      if(Math.hypot(x-e.a.x-dx*t,y-e.a.y-dy*t)<28)return true;
    }
    return false;
  }
  // What stands on the shore of one cell. Worked out once, when first near.
  cell(key){
    let made=this.cells.get(key);
    if(made)return made;
    made={reeds:[],stones:[],band:[]};this.cells.set(key,made);
    const W=g.SailingWorld,slip=g.SailingSlipway,height=(x,y)=>W.heightAt(x,y);
    for(const e of this.edges.get(key)||[]){
      const dx=(e.b.x-e.a.x)/e.length,dy=(e.b.y-e.a.y)/e.length;
      // Toward the land, told by the ground a few metres to either side.
      const mx=e.a.x+dx*e.length*(e.from+e.to)/2,my=e.a.y+dy*e.length*(e.from+e.to)/2;
      const side=height(mx-dy*2.5,my+dx*2.5)>=height(mx+dy*2.5,my-dx*2.5)?1:-1,nx=-dy*side,ny=dx*side;
      const metres=e.length*(e.to-e.from),count=Math.max(1,Math.round(metres/2.2));
      let before=null;
      for(let i=0;i<=count;i++){
        const along=e.length*(e.from+(e.to-e.from)*i/count),x=e.a.x+dx*along,y=e.a.y+dy*along;
        if(slip?.over(x,y)){before=null;continue;}
        if(e.quay){
          // Weed and the dark of the splash on the face of the quay.
          const p={x:x-nx*.05,y:y-ny*.05},ragged=.16+.22*smoothNoise(along*.9,7);
          const here=[[p.x,-.35,-p.y],[p.x,ragged,-p.y]];
          if(before)made.band.push({corners:[before[0],here[0],here[1],before[1]],tint:[.055,.085,.045],alpha:[.92,.92,.0,.0]});
          before=here;continue;
        }
        const wave=(smoothNoise(x*.35,y*.35)-.5)*1.1;
        const at=(off,lift)=>{const px=x+nx*off,py=y+ny*off;return [px,Math.max(-.12,Math.min(1.2,height(px,py)))+lift,-py];};
        const here=[at(-.5+wave*.3,.035),at(.45+wave*.5,.05),at(1.7+wave,.045)];
        if(before){
          made.band.push({corners:[before[0],here[0],here[1],before[1]],tint:[.16,.125,.075],alpha:[.0,.0,.66,.66]});
          made.band.push({corners:[before[1],here[1],here[2],before[2]],tint:[.16,.125,.075],alpha:[.66,.66,.0,.0]});
        }
        before=here;
      }
      if(e.quay||this.built(mx,my))continue;
      // What the shore is made of decides what stands on it, where that is known.
      const kind=g.SailingCoast?.typeAt(mx,my),stony={sand:.08,reed:.2,grass:.45}[kind]??1,reedy={sand:0,shingle:0,stone:0,cliff:0,grass:.15}[kind]??1;
      for(let i=0,m=Math.round(metres*1.5*stony);i<m;i++){
        const along=e.length*(e.from+(e.to-e.from)*(i+hash(mx,i))/m),off=-.9+2.4*hash(my,i,1)**1.5;
        const x=e.a.x+dx*along+nx*off,y=e.a.y+dy*along+ny*off;
        // Stones lie in drifts, with bare sand between.
        if(smoothNoise(x*.09,y*.09)<.46||slip?.over(x,y))continue;
        const size=.07+.34*hash(x,y,2)**3,h=height(x,y);
        if(h>1.2)continue;
        made.stones.push({x,z:-y,y:Math.max(-.2,h)+size*.18,size,turn:hash(x,y,3)*6.28,flat:.45+.35*hash(x,y,4),tone:(h<.06?.5:.8)+.3*hash(x,y,5)});
      }
      for(let i=0,m=Math.round(metres*1.8*reedy);i<m;i++){
        const along=e.length*(e.from+(e.to-e.from)*(i+hash(my,i,6))/m),off=-2.4+3.2*hash(mx,i,7);
        const x=e.a.x+dx*along+nx*off,y=e.a.y+dy*along+ny*off;
        if(smoothNoise(x*.028+11,y*.028)<(kind==='reed'?.25:.63)||slip?.over(x,y))continue;
        const h=height(x,y);
        if(h>.7||h<-1.4)continue;
        made.reeds.push({x,z:-y,y:Math.max(-.55,h)-.05,size:.9+.7*hash(x,y,8),wide:.9+.5*hash(x,y,9),turn:hash(x,y,10)*6.28,tone:.82+.3*hash(x,y,11)});
      }
    }
    return made;
  }
  build(){
    const T=this.scene.T;this.index();
    this.group=new T.Group();this.group.name='Bredden tæt på';this.scene.scene.add(this.group);
    const reed=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    reed.onBeforeCompile=shader=>{
      // Both sides of a blade are lit from the sky, not the back from below.
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
      shader.uniforms.reedTime=this.time;shader.uniforms.reedWind=this.wind;
      shader.vertexShader='uniform float reedTime,reedWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float reedPhase=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23+position.x*2.;
        float bend=reedWind*position.y*position.y;
        transformed.x+=bend*(.13+.07*sin(reedTime*1.7+reedPhase));transformed.z+=bend*.04*sin(reedTime*2.3+reedPhase*1.7);`);
    };
    const instanced=(geometry,material,count,name)=>{
      const mesh=new T.InstancedMesh(geometry,material,count);mesh.setColorAt(0,new T.Color(1,1,1));
      mesh.name=name;mesh.count=0;mesh.frustumCulled=false;this.group.add(mesh);return mesh;
    };
    this.reeds=instanced(clump(T),reed,MOST.reeds,'Siv');
    this.stones=instanced(pebble(T),new T.MeshLambertMaterial({color:'#746f63'}),MOST.stones,'Strandsten');
    const geometry=new T.BufferGeometry(),n=MOST.band;
    const stream=(name,size)=>{const a=new T.BufferAttribute(new Float32Array(n*4*size),size);a.setUsage(T.DynamicDrawUsage);geometry.setAttribute(name,a);return a;};
    stream('position',3);stream('color',4);
    const index=new Uint32Array(n*6);for(let q=0;q<n;q++)index.set([q*4,q*4+1,q*4+2,q*4,q*4+2,q*4+3],q*6);
    geometry.setIndex(new T.BufferAttribute(index,1));geometry.setDrawRange(0,0);
    this.band=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));
    this.band.name='Våd bred';this.band.frustumCulled=false;this.band.renderOrder=2;this.group.add(this.band);
  }
  update(time,wind){
    if(!this.on)return;
    this.time.value=time%3600;this.wind.value=Math.min(1.6,(wind||0)/9);
    const {x,z}=this.scene.camera.position,east=x,north=-z;
    // Cells are worked out a few at a time, so no picture is held up by them.
    if(this.waiting?.length){
      const until=performance.now()+2.5;
      while(this.waiting.length&&performance.now()<until)this.cell(this.waiting.pop());
      if(!this.waiting.length)this.fill(east,north);
      return;
    }
    if(this.eye&&Math.hypot(east-this.eye.x,north-this.eye.y)<STEP)return;
    this.eye={x:east,y:north};
    const reach=Math.ceil(RANGE.band/CELL),i=Math.floor(east/CELL),j=Math.floor(north/CELL),near=[];
    for(let a=-reach;a<=reach;a++)for(let b=-reach;b<=reach;b++){
      const d=Math.hypot((i+a+.5)*CELL-east,(j+b+.5)*CELL-north),key=(i+a)+':'+(j+b);
      if(d<RANGE.band&&this.edges.has(key))near.push([d,key]);
    }
    near.sort((a,b)=>a[0]-b[0]);this.near=near;
    this.waiting=near.filter(([,key])=>!this.cells.has(key)).map(([,key])=>key).reverse();
    if(!this.waiting.length)this.fill(east,north);
  }
  fill(east,north){
    const T=this.scene.T,matrix=new T.Matrix4(),at=new T.Vector3(),turn=new T.Quaternion(),scale=new T.Vector3(),up=new T.Vector3(0,1,0),tone=new T.Color();
    const {reeds,stones,band}=this,position=band.geometry.getAttribute('position'),color=band.geometry.getAttribute('color');
    let quads=0;reeds.count=stones.count=0;
    // Toward the edge of its range a thing shrinks away, so none pops up.
    const fade=(p,range)=>Math.max(0,Math.min(1,(range-Math.hypot(p.x-east,-p.z-north))/(range*.22)));
    const put=(mesh,p,sx,sy,sz)=>{const i=mesh.count++;at.set(p.x,p.y,p.z);turn.setFromAxisAngle(up,p.turn);scale.set(sx,sy,sz);
      mesh.setMatrixAt(i,matrix.compose(at,turn,scale));mesh.setColorAt(i,tone.setRGB(p.tone,p.tone,p.tone));};
    for(const [d,key] of this.near){
      const made=this.cells.get(key);
      for(const p of made.reeds){const k=fade(p,RANGE.reeds);if(k>0&&reeds.count<MOST.reeds)put(reeds,p,p.wide,p.size*k,p.wide);}
      for(const p of made.stones){const k=fade(p,RANGE.stones);if(k>0&&stones.count<MOST.stones)put(stones,p,p.size*k,p.size*p.flat*k,p.size*.85*k);}
      if(d<RANGE.band-CELL*.5)for(const q of made.band){
        if(quads>=MOST.band)break;
        for(let c=0;c<4;c++){position.setXYZ(quads*4+c,...q.corners[c]);color.setXYZW(quads*4+c,q.tint[0],q.tint[1],q.tint[2],q.alpha[c]);}
        quads++;
      }
    }
    band.geometry.setDrawRange(0,quads*6);position.needsUpdate=color.needsUpdate=true;
    for(const mesh of [reeds,stones]){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  }
}
g.SailingShoreDetail=ShoreDetail;
})(globalThis);
