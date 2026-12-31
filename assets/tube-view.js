/* The towed tube as it is seen: a red and yellow deck tube on its rope behind
 * the boat, and the people on it lying on their fronts with their hands on the
 * handles. One who has let go floats in the water in a life jacket and swims
 * back. Everything is drawn from SailingTube.read, so the tube never moves
 * before the simulation has moved it. In the scene: x east, y height, z south.
 */
(function(global){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const RED='#d8342c',YELLOW='#f2c230',BLUE='#2c5a9a',VEST='#e8642c',SKIN='#d7a27e',HAIR='#4a3423',SUIT='#24303c';
// Where each rider lies, across the deck, for one, two or three aboard.
const PLACES=[[0],[-.34,.34],[-.48,0,.48]];

function pillow(T,length,width,depth,round){
  const s=new T.Shape(),l=length/2-round,w=width/2-round;
  s.moveTo(-l,-w-round);s.lineTo(l,-w-round);s.quadraticCurveTo(l+round,-w-round,l+round,-w);s.lineTo(l+round,w);s.quadraticCurveTo(l+round,w+round,l,w+round);
  s.lineTo(-l,w+round);s.quadraticCurveTo(-l-round,w+round,-l-round,w);s.lineTo(-l-round,-w);s.quadraticCurveTo(-l-round,-w-round,-l,-w-round);
  const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:depth*.9,bevelSize:round*.8,bevelSegments:5,curveSegments:10});
  g.rotateX(-Math.PI/2);g.translate(0,-depth/2,0);return g;
}
// Foam where the tube meets the water: a ragged white rim round it, and on the
// plane a trail of broken water behind it. Drawn once on a canvas.
function foamTexture(T,trail){
  const c=document.createElement('canvas');c.width=128;c.height=trail?256:128;const g=c.getContext('2d');
  let seed=trail?11:7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,dot=(x,y,r,o)=>{g.fillStyle=`rgba(255,255,255,${o})`;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();};
  if(!trail){
    // A soft band hugging the tube, broken up by bubbles.
    const band=g.createRadialGradient(64,64,40,64,64,64);band.addColorStop(0,'rgba(255,255,255,0)');band.addColorStop(.25,'rgba(255,255,255,.55)');band.addColorStop(.6,'rgba(255,255,255,.25)');band.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=band;g.fillRect(0,0,128,128);
    for(let i=0;i<1400;i++){const a=rnd()*Math.PI*2,r=.66+rnd()*.32;dot(64+Math.cos(a)*62*r,64+Math.sin(a)*62*r,1.2+rnd()*2.8,.35+rnd()*.6);}
  }
  // The wake, its start at the top: two arms that leave the corners of the
  // stern and spread as a V, broken water close behind that dies out astern.
  // Its arms are clumps of foam with gaps between them, never a ruled line.
  else{for(let i=0;i<260;i++){const f=Math.pow(rnd(),1.2),side=rnd()<.5?-1:1,arm=18+f*40,wide=2+9*f,x=64+side*(arm+wide*(rnd()-.5)),y=f*250;
      for(let k=0;k<6;k++)dot(x+(rnd()-.5)*wide,y+(rnd()-.5)*11,.6+rnd()*1.8,(.9-.8*f)*(.3+rnd()*.7));}
    for(let i=0;i<900;i++){const f=rnd()*.55;dot(64+(rnd()-.5)*40*(1+f),f*250,.8+rnd()*1.6,(.7-1.2*f)*rnd());}}
  const tex=new T.CanvasTexture(c);if(T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;return tex;
}
function material(T,color,more){return new T.MeshStandardMaterial({color,roughness:.55,envMapIntensity:.4,...more});}

// One person, built along +x with the head forward. Lying on the deck when
// aboard; upright in the water when not.
function rider(T){
  const group=new T.Group(),body=new T.Group(),vest=material(T,VEST,{roughness:.8}),suit=material(T,SUIT,{roughness:.85}),skin=material(T,SKIN,{roughness:.7});
  const add=(geometry,mat,x,y,z,parent=body)=>{const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;};
  const torso=add(new T.CapsuleGeometry(.15,.42,4,10),vest,.10,0,0);torso.rotation.z=Math.PI/2;torso.scale.set(1,1,1.25);
  add(new T.SphereGeometry(.105,12,10),skin,.52,.04,0);add(new T.SphereGeometry(.108,12,8,0,Math.PI*2,0,Math.PI*.55),material(T,HAIR,{roughness:.9}),.50,.07,0).rotation.z=-.5;
  const legs=[],arms=[];
  for(const side of [-1,1]){
    const leg=add(new T.CapsuleGeometry(.065,.62,3,8),suit,-.52,-.02,side*.10);leg.rotation.z=Math.PI/2;legs.push(leg);
    const arm=add(new T.CapsuleGeometry(.048,.40,3,8),suit,.52,.02,side*.25);arm.rotation.z=Math.PI/2;arm.rotation.y=side*.18;arms.push(arm);
  }
  group.add(body);return {group,body,legs,arms,bob:Math.random()*6};
}

class Tube{
  constructor(scene){
    const T=this.T=scene.T;this.scene=scene;
    this.group=new T.Group();this.group.name='tow-tube';scene.scene.add(this.group);
    const red=material(T,RED,{roughness:.42}),yellow=material(T,YELLOW,{roughness:.45}),blue=material(T,BLUE,{roughness:.5});
    this.tube=new T.Group();this.group.add(this.tube);
    // It floats a fifth of its depth in the water, more with people on it.
    const base=new T.Mesh(pillow(T,1.93,1.55,.16,.36),red);base.position.y=.06;
    const deck=new T.Mesh(pillow(T,1.55,1.18,.05,.26),yellow);deck.position.y=.22;
    const nose=new T.Mesh(new T.CylinderGeometry(.17,.17,1.40,16,1),blue);nose.rotation.x=Math.PI/2;nose.position.set(.82,.26,0);
    for(const m of [base,deck,nose]){m.castShadow=true;m.receiveShadow=true;this.tube.add(m);}
    // Handles along each side and the towing bridle at the nose.
    const handle=new T.TorusGeometry(.07,.016,6,12,Math.PI),dark=material(T,'#1e2328',{roughness:.8});
    for(const side of [-1,1])for(const x of [.55,.05,-.45]){const h=new T.Mesh(handle,dark);h.position.set(x,.33,side*.62);this.tube.add(h);}
    this.ropeMat=new T.MeshStandardMaterial({color:'#e8e2c8',roughness:.85});
    this.rope=new T.Mesh(new T.BufferGeometry(),this.ropeMat);this.rope.frustumCulled=false;this.group.add(this.rope);
    this.ropeN=28;this.ropeSides=5;this.buildRope();
    this.riders=[];this.a=new T.Vector3();this.time=null;
    // Foam on the water round it, and behind it a small V of its own wake.
    const foam=(trail,shift)=>{const m=new T.MeshBasicMaterial({map:foamTexture(T,trail),transparent:true,depthWrite:false,opacity:0,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
      const g=new T.PlaneGeometry(1,1);g.rotateZ(-Math.PI/2);g.rotateX(-Math.PI/2);g.translate(shift,0,0);const mesh=new T.Mesh(g,m);mesh.renderOrder=3;mesh.frustumCulled=false;this.group.add(mesh);return mesh;};
    this.rim=foam(false,0);this.trail=foam(true,-.5);
  }
  buildRope(){
    const T=this.T,n=this.ropeN+1,k=this.ropeSides,index=[];
    this.ropePos=new T.BufferAttribute(new Float32Array(n*k*3),3).setUsage(T.DynamicDrawUsage);
    this.ropeNorm=new T.BufferAttribute(new Float32Array(n*k*3),3).setUsage(T.DynamicDrawUsage);
    for(let i=0;i<n-1;i++)for(let j=0;j<k;j++){const a=i*k+j,b=i*k+(j+1)%k;index.push(a,b,a+k,b,b+k,a+k);}
    this.rope.geometry.setAttribute('position',this.ropePos);this.rope.geometry.setAttribute('normal',this.ropeNorm);this.rope.geometry.setIndex(index);
    this.path=new Float32Array(n*3);
  }
  drawRope(){
    const p=this.path,n=this.ropeN+1,k=this.ropeSides,out=this.ropePos.array,nor=this.ropeNorm.array,r=.006;
    for(let i=0;i<n;i++){
      const a=Math.max(0,i-1)*3,b=Math.min(n-1,i+1)*3;let tx=p[b]-p[a],ty=p[b+1]-p[a+1],tz=p[b+2]-p[a+2];const l=Math.hypot(tx,ty,tz)||1;tx/=l;ty/=l;tz/=l;
      let ux=-tz,uz=tx,m=Math.hypot(ux,uz);if(m<.02){ux=1;uz=0;m=1;}ux/=m;uz/=m;
      const vx=ty*uz,vy=tz*ux-tx*uz,vz=-ty*ux;
      for(let j=0;j<k;j++){const an=j/k*Math.PI*2,c=Math.cos(an),s=Math.sin(an),q=(i*k+j)*3,nx=ux*c+vx*s,ny=vy*s,nz=uz*c+vz*s;
        nor[q]=nx;nor[q+1]=ny;nor[q+2]=nz;out[q]=p[i*3]+nx*r;out[q+1]=p[i*3+1]+ny*r;out[q+2]=p[i*3+2]+nz*r;}
    }
    this.ropePos.needsUpdate=this.ropeNorm.needsUpdate=true;
  }
  update(s,env){
    const t=global.SailingTube.read(s),{scene}=this;
    this.group.visible=!!t;if(!t)return;
    const step=this.time==null?0:clamp(s.time-this.time,0,.2);this.time=s.time;
    const water=(x,y)=>global.SailingTube.waterAt(s,env,x,y).h;
    // The tube on the water, banked a little away from the turn and nosed up as it planes.
    const speed=Math.hypot(t.vx||0,t.vy||0);
    // On the plane the rope lifts its nose; lying still it is level.
    const plane=clamp((speed-2)/5,0,1);
    // Loaded it sits low in the water; empty it rides on top of it.
    const load=t.riders.reduce((n,r)=>n+(r.on?1:0),0),sink=((t.draught??.05)-.05)*.6;
    this.tube.position.set(t.x,t.z-sink,-t.y);this.tube.rotation.set(0,t.theta,0);
    this.tube.rotateZ(plane*clamp(.035+.0025*speed,0,.09));this.tube.rotateX(clamp((t.lean||0)*.35,-.35,.35));
    // The foam: a faint rim when it lies still, a trail behind it on the plane
    // that follows the way it is going, not the way it points.
    const course=speed>.5?Math.atan2(t.vy,t.vx):t.theta,level=water(t.x,t.y)+.03,wet=t.air?0:1;
    this.rim.position.set(t.x,level,-t.y);this.rim.rotation.set(0,t.theta,0);this.rim.scale.set(2.8+.12*load+.3*plane,1,2.4+.12*load+.2*plane);
    this.rim.material.opacity=wet*(.1+.35*clamp((speed-.5)/5,0,1));
    this.trail.position.set(t.x-Math.cos(course)*.8,level,-(t.y-Math.sin(course)*.8));this.trail.rotation.set(0,course,0);
    const long=2+load*1.6+(3+load)*clamp(speed/12,0,1);
    this.trail.scale.set(long,1,1.7+long*.32);this.trail.material.opacity=wet*clamp((speed-1)/4,0,1)*(.35+.15*load);
    // The rope: from the towing eye on her transom to the bridle at the nose.
    // Tight it runs straight; slack it lies on the water.
    const eye=global.SailingTube.TOW[s.boatId];scene.hull.updateWorldMatrix(true,false);
    const a=this.a.set(eye.x,eye.y,eye.z).applyMatrix4(scene.hull.matrixWorld);
    const nx=t.x+Math.cos(t.theta)*.95,ny=t.y+Math.sin(t.theta)*.95,nz=t.z+.30-sink,tight=clamp(t.tension/120,0,1);
    const p=this.path,n=this.ropeN;
    for(let i=0;i<=n;i++){
      const f=i/n,wx=mix(a.x,nx,f),wy=mix(-a.z,ny,f),straight=mix(a.y,nz,f),lying=Math.max(water(wx,wy)+.01,straight-1.2*Math.sin(Math.PI*f));
      p[i*3]=wx;p[i*3+1]=mix(lying,straight-.08*Math.sin(Math.PI*f)*(1-tight*.8),tight);p[i*3+2]=-wy;
    }
    this.drawRope();
    // The riders.
    while(this.riders.length<t.riders.length){const r=rider(this.T);this.group.add(r.group);this.riders.push(r);}
    this.riders.forEach((view,i)=>{
      const r=t.riders[i];view.group.visible=!!r;if(!r)return;
      view.bob+=step*2.2;
      if(r.on){
        const places=PLACES[clamp(t.riders.length,1,3)-1],z=places[i]??0,loose=1-clamp(r.grip,0,1),slide=loose*.35*Math.sign(z||1);
        if(view.group.parent!==this.tube)this.tube.add(view.group);
        view.group.position.set(-.22,.43,z+slide);view.group.rotation.set(0,0,0);view.body.rotation.set(-slide*1.2,0,0);
        view.arms.forEach((arm,k)=>{arm.rotation.set(0,(k?1:-1)*.18,Math.PI/2);});
      }else{
        if(view.group.parent!==this.group)this.group.add(view.group);
        const h=water(r.x,r.y),toward=Math.atan2(t.y-r.y,t.x-r.x);
        // Upright in the water to the shoulders, turned to the tube, arms stroking.
        view.group.position.set(r.x,h-.32+.03*Math.sin(view.bob),-r.y);view.group.rotation.set(0,toward,0);
        view.body.rotation.set(0,0,Math.PI/2-.35);
        view.arms.forEach((arm,k)=>{arm.rotation.set(Math.sin(view.bob*1.3+k*Math.PI)*.5,(k?1:-1)*1.1,Math.PI/2+1.2);});
        if(r.climb>0){const c=clamp(r.climb/2.2,0,1);view.group.position.y+=c*.55;view.body.rotation.z=mix(Math.PI/2-.35,0,c);}
      }
    });
  }
  dispose(){this.group.removeFromParent();}
}

function update(scene,s,env){
  if(!global.SailingTube||!scene?.T||!scene.scene)return;
  const t=s?.gear?.tube;
  if(!t){if(scene.tubeView)scene.tubeView.group.visible=false;return;}
  (scene.tubeView??=new Tube(scene)).update(s,env);
}
global.TackTubeView={update,PLACES};
})(globalThis);
