/* Extra detail for the Ultra setting: a sharp sky, leafy trees and wider shore
   textures. Nothing here is built or fetched on the other settings. */
(function(g){
'use strict';
const NEAR=230, FAR=1500, STEP=18, MOST_NEAR=260, MOST_FAR=1500;
const base=(document.querySelector('script[src*="ultra.js"]')?.getAttribute('src')||'assets/ultra.js').replace(/ultra\.js.*$/,'');
const random=seed=>()=>{seed=seed*16807%2147483647;return seed/2147483647;};
let skyFile;
function fetchSky(){
  return skyFile??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=base+'ultra-sky.js';
    script.onload=()=>resolve(g.TACK_ULTRA_SKY);
    script.onerror=()=>{skyFile=undefined;reject(Error('Ultra-himlen kunne ikke hentes.'));};
    document.head.append(script);
  });
}
// One spray of leaves, drawn once. Only its brightness and shape are used.
function leafTexture(T){
  const size=256,canvas=document.createElement('canvas'),next=random(71);
  canvas.width=canvas.height=size;
  const c=canvas.getContext('2d');
  for(let i=0;i<230;i++){
    const a=next()*Math.PI*2,r=Math.sqrt(next())*size*.41*(.72+.28*Math.sin(a*5+1)),light=Math.round(105+150*next()*(.45+.55*i/230));
    c.save();c.translate(size/2+r*Math.cos(a),size/2+r*Math.sin(a));c.rotate(a+(next()-.5)*2.2);
    c.fillStyle=`rgb(${light},${light},${light})`;
    c.beginPath();c.moveTo(-11,0);c.quadraticCurveTo(-1,-6.5,12,0);c.quadraticCurveTo(-1,6.5,-11,0);c.fill();c.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.premultiplyAlpha=true;map.anisotropy=8;return map;
}
// Cards on a lobed crown. Normals point out from the crown, so the whole tree
// takes the sun as one round body.
function crownGeometry(T,cards,size,seed){
  const next=random(seed),position=[],normal=[],uv=[],shade=[],index=[];
  const out=new T.Vector3(),side=new T.Vector3(),up=new T.Vector3(),p=new T.Vector3(),turn=new T.Quaternion();
  for(let i=0;i<cards;i++){
    const y=1-1.86*(i+.5)/cards,a=i*2.39996+next()*.5,ring=Math.sqrt(1-y*y);
    out.set(ring*Math.cos(a),y,ring*Math.sin(a));
    // A quarter of the cards fill the crown, so no hollow shows through.
    const lobe=(i%4===0?.52:.84)+.17*Math.sin(a*3+y*4)*Math.cos(y*5+1)+.12*next();
    side.set(-Math.sin(a),0,Math.cos(a));up.crossVectors(out,side).normalize();
    turn.setFromAxisAngle(out,next()*6.28);side.applyQuaternion(turn);up.applyQuaternion(turn);
    const tilt=(next()-.5)*1.1,tip=(next()-.5)*.9,half=size*(.8+.45*next())*.5;
    side.addScaledVector(out,tilt).normalize();up.addScaledVector(out,tip).normalize();
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      p.copy(out).multiplyScalar(lobe).addScaledVector(side,u*half).addScaledVector(up,v*half);
      position.push(p.x,p.y,p.z);normal.push(out.x,out.y*.8+.2,out.z);uv.push((u+1)/2,(v+1)/2);
      shade.push(Math.max(.16,Math.min(1,.10+.42*(p.y+1)*.5+.62*Math.max(0,p.length()-.45))));
    }
    const k=i*4;index.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('leafShade',new T.Float32BufferAttribute(shade,1));
  geometry.setIndex(index);return geometry;
}
class SailingUltra{
  constructor(scene){
    this.scene=scene;this.on=false;this.trees=[];this.plain=[];this.known=new Set();this.eye=null;this.time={value:0};this.wind={value:0};
  }
  // Every tree in the world registers its place, whatever the setting.
  plant({x,y,z,size,wide=.47,tall=.43,seed=0}){
    const key=Math.round(x*4)+':'+Math.round(z*4);
    if(this.known.has(key))return;
    this.known.add(key);this.trees.push({x,y,z,size,wide,tall,seed:Math.abs(Math.sin(seed*127.1+x*.31+z*.17)*43758.5453)%1});
    this.eye=null;
  }
  // The plain round crowns step aside while the leafy ones are shown.
  replaces(crowns){
    crowns.userData.trees=crowns.count;this.plain.push(crowns);
    if(this.on)crowns.count=0;
  }
  set(on){
    if(on===this.on)return;
    this.on=on;this.eye=null;
    if(on){this.build();this.sharpenSky();}
    if(this.near)this.near.visible=this.far.visible=on;
    this.applySky();
    this.scene.surfaceAssets.reach.value=on?2600:260;
    for(const crowns of this.plain)crowns.count=on?0:crowns.userData.trees;
    const shadow=this.scene.sun.shadow,size=on?3072:1024;
    if(shadow.mapSize.x!==size){shadow.mapSize.set(size,size);shadow.map?.dispose();shadow.map=null;}
  }
  sharpenSky(){
    if(this.sky)return;
    const scene=this.scene,T=scene.T;
    if(scene.renderer.capabilities.maxTextureSize<8192)return;
    this.sky=fetchSky().then(async data=>{
      const load=async source=>{
        const image=new Image();image.src=source;await image.decode();
        const map=new T.Texture(image);map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.anisotropy=4;map.needsUpdate=true;
        return map;
      };
      this.skyMaps={floor:data.floor,daylight:await load(data.daylight),overcast:await load(data.overcast)};
      delete g.TACK_ULTRA_SKY;
      this.applySky();
    }).catch(error=>{this.sky=null;console.warn(error.message);});
  }
  applySky(){
    const uniforms=this.scene.sky.material.uniforms,plain=this.scene.surfaceAssets.maps,sharp=this.on&&this.skyMaps;
    uniforms.skyPhoto.value=sharp?sharp.daylight:plain.daylight;
    uniforms.skyOvercast.value=sharp?sharp.overcast:plain.overcast;
    uniforms.skyFloor.value=sharp?sharp.floor:0;
  }
  build(){
    if(this.near)return;
    const T=this.scene.T,map=leafTexture(T);
    const material=new T.MeshLambertMaterial({color:'#8ba765',map,side:T.DoubleSide,alphaToCoverage:true});
    material.onBeforeCompile=shader=>{
      shader.uniforms.leafTime=this.time;shader.uniforms.leafWind=this.wind;
      shader.vertexShader='attribute float leafShade;varying float vLeaf;uniform float leafTime,leafWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vLeaf=leafShade;
        float leafPhase=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17;
        float bend=leafWind*(position.y+1.);
        transformed.x+=bend*(.020*sin(leafTime*1.3+leafPhase)+.010*sin(leafTime*4.1+leafPhase*3.+position.z*5.));
        transformed.y+=leafWind*.012*sin(leafTime*5.3+leafPhase+position.x*7.);`);
      shader.fragmentShader='varying float vLeaf;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`vec4 leaf=texture2D(map,vMapUv);
          float cover=clamp((leaf.a-.42)/max(fwidth(leaf.a),.0001)+.5,0.,1.);
          if(cover<.02)discard;
          diffuseColor.rgb*=vLeaf*(.55+.85*leaf.r/max(leaf.a,.05));diffuseColor.a=cover;`)
        .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
    };
    const layer=(cards,size,count,name)=>{
      const mesh=new T.InstancedMesh(crownGeometry(T,cards,size,17),material,count);
      mesh.setColorAt(0,new T.Color(1,1,1));
      mesh.name=name;mesh.count=0;mesh.frustumCulled=false;this.scene.scene.add(mesh);return mesh;
    };
    this.near=layer(230,.54,MOST_NEAR,'Løvtræer tæt på');
    this.far=layer(44,.98,MOST_FAR,'Løvtræer på afstand');
  }
  update(time,wind){
    if(!this.on)return;
    this.time.value=time%3600;this.wind.value=Math.min(1.6,(wind||0)/9);
    const {x,z}=this.scene.camera.position;
    if(this.eye&&Math.hypot(x-this.eye.x,z-this.eye.z)<STEP)return;
    this.eye={x,z};
    const T=this.scene.T,matrix=new T.Matrix4(),at=new T.Vector3(),turn=new T.Quaternion(),scale=new T.Vector3(),up=new T.Vector3(0,1,0),tone=new T.Color();
    const places=[];
    for(const tree of this.trees){const d=Math.hypot(tree.x-x,tree.z-z);if(d<FAR)places.push([d,tree]);}
    places.sort((a,b)=>a[0]-b[0]);
    this.near.count=this.far.count=0;
    for(const [d,tree] of places){
      const mesh=d<NEAR&&this.near.count<MOST_NEAR?this.near:this.far.count<MOST_FAR?this.far:null;
      if(!mesh)break;
      const i=mesh.count++,s=tree.seed;
      at.set(tree.x,tree.y,tree.z);turn.setFromAxisAngle(up,s*6.28);
      scale.set(tree.size*tree.wide*(.94+.2*s),tree.size*tree.tall*(1.10-.14*s),tree.size*tree.wide*(1.1-.18*s));
      mesh.setMatrixAt(i,matrix.compose(at,turn,scale));
      mesh.setColorAt(i,tone.setHSL(.175+.085*((s*7)%1),.13+.15*((s*13)%1),.33+.15*((s*29)%1)));
    }
    for(const mesh of [this.near,this.far]){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  }
}
g.SailingUltra=SailingUltra;
})(globalThis);
