/* The boat's gear as it is seen: board, kick-up rudder, anchor and rode,
   mooring lines, fenders, vang, traveller, preventer, furled headsail and the
   wash of the yacht's engine. Everything is drawn from SailingGear.read, so a
   part never moves before the simulation has moved it.
   Also finds the part under the pointer. Coordinates in the hull: x forward,
   y up, z to starboard. In the scene: x east, y height, z south. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const GLOW='#2f9d8c',SIDES=5,SAILS=['main','jib','code0','gennaker','spinnaker'];
  // Propeller speed as a share of full speed, negative astern.
  const shaftOf=e=>clamp(e.shaft||0,-1,1);

  // A rope of fixed topology. Its vertices are rewritten in place.
  class Rope{
    constructor(T,parent,segments,radius,color,extra){
      this.n=segments+1;this.radius=radius;
      this.path=new Float32Array(this.n*3);
      const g=this.geometry=new T.BufferGeometry(),index=[];
      this.position=new T.BufferAttribute(new Float32Array(this.n*SIDES*3),3).setUsage(T.DynamicDrawUsage);
      this.normal=new T.BufferAttribute(new Float32Array(this.n*SIDES*3),3).setUsage(T.DynamicDrawUsage);
      for(let i=0;i<segments;i++)for(let j=0;j<SIDES;j++){
        const a=i*SIDES+j,b=i*SIDES+(j+1)%SIDES;index.push(a,b,a+SIDES,b,b+SIDES,a+SIDES);
      }
      g.setAttribute('position',this.position);g.setAttribute('normal',this.normal);g.setIndex(index);
      this.material=new T.MeshStandardMaterial({color,roughness:.8,envMapIntensity:.25,side:T.DoubleSide,...extra});
      this.mesh=new T.Mesh(g,this.material);this.mesh.frustumCulled=false;this.mesh.visible=false;parent.add(this.mesh);
    }
    // A line between two points that hangs `sag` metres below the straight one.
    // `cleat` is where its inboard end is made fast, behind the first point.
    hang(ax,ay,az,bx,by,bz,sag,cleat){
      const p=this.path,first=cleat?1:0;
      if(cleat){p[0]=cleat.x;p[1]=cleat.y;p[2]=cleat.z;}
      for(let i=first;i<this.n;i++){
        const t=(i-first)/(this.n-1-first);
        p[i*3]=mix(ax,bx,t);p[i*3+1]=mix(ay,by,t)-4*sag*t*(1-t);p[i*3+2]=mix(az,bz,t);
      }
      this.draw();
    }
    // Any number of world points {x,y,height}, spread evenly along the rope.
    follow(points){
      const p=this.path,last=points.length-1;
      for(let i=0;i<this.n;i++){
        const at=i/(this.n-1)*last,k=Math.min(last-1,Math.floor(at)),f=at-k,a=points[k],b=points[k+1];
        p[i*3]=mix(a.x,b.x,f);p[i*3+1]=mix(a.height,b.height,f);p[i*3+2]=-mix(a.y,b.y,f);
      }
      this.draw();
    }
    draw(){
      const p=this.path,n=this.n,out=this.position.array,normals=this.normal.array,r=this.radius;
      for(let i=0;i<n;i++){
        const a=Math.max(0,i-1)*3,b=Math.min(n-1,i+1)*3;
        let tx=p[b]-p[a],ty=p[b+1]-p[a+1],tz=p[b+2]-p[a+2];
        const l=Math.hypot(tx,ty,tz)||1;tx/=l;ty/=l;tz/=l;
        // One axis across the rope, level where that is possible.
        let ux=-tz,uz=tx,m=Math.hypot(ux,uz);
        if(m<.02){ux=1;uz=0;m=1;}
        ux/=m;uz/=m;
        const vx=ty*uz,vy=tz*ux-tx*uz,vz=-ty*ux;
        for(let j=0;j<SIDES;j++){
          const angle=j/SIDES*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle),k=(i*SIDES+j)*3;
          const nx=ux*c+vx*s,ny=vy*s,nz=uz*c+vz*s;
          normals[k]=nx;normals[k+1]=ny;normals[k+2]=nz;
          out[k]=p[i*3]+nx*r;out[k+1]=p[i*3+1]+ny*r;out[k+2]=p[i*3+2]+nz*r;
        }
      }
      this.position.needsUpdate=this.normal.needsUpdate=true;
    }
    dispose(){this.mesh.removeFromParent();this.geometry.dispose();this.material.dispose();}
  }

  function anchorMesh(scene,scale){
    const kit=new global.SailingBoatDetails.Kit(scene.T);
    // Shank along the y axis, so the anchor hangs from its rode.
    kit.rod([0,0,0],[0,-.62,0],.026,'#a3adaf',6);
    for(const side of [-1,1]){
      kit.quad([.02,-.68,0],[-.10,-.30,side*.20],[.10,-.28,side*.05],[.16,-.60,0],side>0?'#98a2a4':'#7f8a8d');
      kit.quad([.16,-.60,0],[.10,-.28,side*.05],[-.10,-.30,side*.20],[.02,-.68,0],side>0?'#7f8a8d':'#98a2a4');
    }
    const mesh=kit.build(new scene.T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.65,envMapIntensity:.7,side:scene.T.DoubleSide}));
    mesh.name='anchor-out';mesh.scale.setScalar(scale);mesh.visible=false;return mesh;
  }

  // The light diesel of the yacht. It borrows the ferry's water and smoke.
  let Wash=null;
  const washClass=()=>Wash||=class extends global.TackFerryEffects{
    update(scene,s,dt,env,engine){
      const m=scene.model,shaft=engine.shaft,power=Math.abs(shaft),stern=m.hullSections[0][0],cheap=scene.graphicsProfile?.reflectionSize===0;
      if(dt>0&&power>.02){
        this.due.race+=dt*(cheap?.5:1)*11*clamp(power*1.6,0,1);
        while(this.due.race>1){
          this.due.race--;
          const across=(Math.random()-.5)*2;
          if(shaft>0){
            const bend=.6*(s.rudder||0),v=(.6+2.1*power)*(1-.45*across*across);
            this.emitWater(scene,s,stern-.25-.8*Math.random(),across*(.40+.3*power),-v*Math.cos(bend),v*Math.sin(bend)+across*(.25+.3*power),.55+.5*power,8,.35+.5*power,.08,true);
          }else{
            const side=across<0?-1:1,under=Math.random();
            this.emitWater(scene,s,stern+.3+2.4*under,side*(scene.halfBeamAt(stern+1+under)+.15+.3*Math.random()),(.5+1.4*power)*(.5+.4*under),side*(.35+.5*Math.random()),.55+.45*power,6,.35+.4*power,.09,true);
          }
        }
      }
      global.TackExhaust.sail(scene,s,dt,env,engine);
      this.drawWater(scene,s,dt,env);
    }
  };

  // Yellow mooring buoys with a steel eye and a pick-up line on a small float.
  class Buoys{
    constructor(scene){
      const T=scene.T,kit=new global.SailingBoatDetails.Kit(T);
      this.scene=scene;
      kit.ball(0,.16,0,.42,.40,.42,'#f0b521',18);kit.drum(0,.17,0,.425,.07,'#24506b',.425,18);
      kit.drum(0,.58,0,.055,.12,'#7d888b');kit.place(new T.TorusGeometry(.085,.020,6,16),'#a4adaf',0,.70,0);
      kit.tube([[0,.62,.04],[.30,.42,.22],[.52,.10,.36],[.72,.03,.48],[1.02,.02,.60]],.016,'#e7e3d2',5);
      kit.ball(1.10,.06,.63,.12,.09,.09,'#e2572f',10);
      const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,envMapIntensity:.3}),first=kit.build(material);
      this.group=new T.Group();this.group.name='mooring-buoys';scene.scene.add(this.group);
      this.items=(global.SailingGear.buoys||[]).map((buoy,i)=>{
        const mesh=i?new T.Mesh(first.geometry,material):first;
        mesh.name='mooring-buoy';mesh.castShadow=true;mesh.position.set(buoy.x,0,-buoy.y);this.group.add(mesh);
        return {buoy,mesh,placed:false};
      });
    }
    update(s,env,mooring){
      const held=mooring?.phase==='fast'?mooring.buoy?.id??mooring.buoy:null;
      for(const item of this.items){
        const {buoy,mesh}=item,distance=Math.hypot(buoy.x-s.x,buoy.y-s.y);
        mesh.visible=distance<900;
        if(!mesh.visible||distance>260&&item.placed)continue;
        item.placed=true;
        const fast=buoy.id===held,wind=s.wind||{};
        const run=this.scene.dragFloat(item,buoy.x,buoy.y,distance,s.time,fast?0:.7,s,buoy.id);
        mesh.position.set(buoy.x+run.offX,this.scene.P.waveHeightAt(buoy.x,buoy.y,s.time,env)-(fast?.10:0)-run.dip,-buoy.y-run.offY);
        // The pick-up line streams to leeward; a moored boat pulls the buoy.
        mesh.rotation.set(.10*Math.sin(s.time*1.3+buoy.x),fast?Math.atan2(s.y-buoy.y,s.x-buoy.x):Math.atan2(wind.vy||0,wind.vx||1),.08*Math.sin(s.time*1.7+buoy.y));
      }
    }
  }
  let buoys=null;

  // Navy vinyl with pale ends and two moulded seams, so that one sees it roll.
  function fenderSkin(T,ferry){
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=128;
    const c=canvas.getContext('2d');c.fillStyle=ferry?'#262f33':'#dfe3e2';c.fillRect(0,0,64,128);
    c.fillStyle=ferry?'#3b474c':'#1f3f63';c.fillRect(0,0,64,23);c.fillRect(0,105,64,23);
    c.fillStyle=ferry?'#4d5a60':'#b9c1c2';for(const x of [0,31])c.fillRect(x,0,2,128);
    if(!ferry){c.fillStyle='#1f3f63';for(const x of [13,18,45,50])c.fillRect(x,30,2,68);}
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
  }
  // The kicker as it is rigged on each boat. It runs between the ends of the
  // line the boat model draws from mast to boom, so the boom is always where the
  // sail has it: a haul only takes rope out of the tackle and into the tail.
  //   t: blocks and parts      c: cascade, two purchases behind a wire
  //   s: rigid strut with a gas spring and a tackle under it
  //   g: the skiff's strut above the boom, its boom end drawn to the mast by a cascade
  // rope and block are radii in metres, gap the width of a tackle, tail how far
  // the loose end runs out from slack to hard.
  const KICKER={laser:{kind:'t',parts:3,rope:.0055,block:.030,gap:.026,tail:.55},
    optimist:{kind:'t',parts:2,rope:.0045,block:.022,gap:.022,tail:.35},
    dinghy:{kind:'c',rope:.009,block:.052,gap:.040,tail:.70},
    yacht:{kind:'s',rope:.010,block:.060,gap:.046,tail:.80},
    skiff:{kind:'g',rope:.005,block:.028,gap:.022,tail:.50},
    '29er':{kind:'g',rope:.0045,block:.024,gap:.018,tail:.40}};
  const HEMP='#d8be7d',BLUE='#3d6fa8',WIRE='#59656a',STROP='#24292c';

  class Kicker{
    constructor(scene){
      const T=this.T=scene.T,kit=new global.SailingBoatDetails.Kit(T);
      this.scene=scene;this.spec=KICKER[scene.model.id]||KICKER.laser;
      // One block of unit size, lying along its line: cheeks, sheave pin, shackles.
      for(const z of [-.45,.45])kit.ball(0,0,z,.72,1,.20,'#1d2327',10);
      kit.rod([0,0,-.68],[0,0,.68],.24,'#d9dcd8',8);
      kit.rod([0,.85,0],[0,1.35,0],.16,'#c3ccce',6);kit.rod([0,-.85,0],[0,-1.35,0],.16,'#c3ccce',6);
      const block=kit.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.35,envMapIntensity:.5})).geometry;
      const make=(geometry,material,count,name)=>{
        const mesh=new T.InstancedMesh(geometry,material,count);mesh.name=name;mesh.frustumCulled=false;mesh.castShadow=true;scene.hull.add(mesh);return mesh;
      };
      this.legs=make(new T.CylinderGeometry(1,1,1,6,1,true),new T.MeshStandardMaterial({roughness:.7,envMapIntensity:.3}),48,'vang-tackle');
      this.blocks=make(block,new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.35,envMapIntensity:.5}),10,'vang-blocks');
      // The colours are set once for every place, so the shader is built with them.
      const white=new T.Color('#ffffff');for(let i=0;i<48;i++)this.legs.setColorAt(i,white);
      this.pose=new T.Object3D();this.up=new T.Vector3(0,1,0);this.paint=new T.Color();
      this.a=new T.Vector3();this.b=new T.Vector3();this.was=[];
      // What is drawn, for picking and for the tests.
      this.from=new T.Vector3();this.to=new T.Vector3();this.length=0;this.tail=0;
    }
    leg(p,q,r,color){
      const {pose}=this,i=this.legs.count++,d=q.clone().sub(p),long=d.length();
      pose.position.copy(p).add(q).multiplyScalar(.5);pose.scale.set(r,Math.max(1e-4,long),r);
      pose.quaternion.setFromUnitVectors(this.up,d.divideScalar(long||1));pose.updateMatrix();
      this.legs.setMatrixAt(i,pose.matrix);this.legs.setColorAt(i,this.paint.set(color));
      return long;
    }
    block(at,along,size){
      const {pose}=this;pose.position.copy(at);pose.scale.setScalar(size);
      pose.quaternion.setFromUnitVectors(this.up,along);pose.updateMatrix();this.blocks.setMatrixAt(this.blocks.count++,pose.matrix);
    }
    // A frame on the line from a to b: `at(t,off,drop)` is t metres along it,
    // off to the side and drop under it, hanging `sag` in the middle. The parts of
    // a tackle lie in the plane of mast and boom, so that they are seen apart from
    // the side; `flat` lays them side by side instead, as on top of a boom.
    frame(a,b,sag,flat){
      const u=b.clone().sub(a),D=u.length()||1;u.divideScalar(D);
      const w=u.clone().cross(this.up);if(w.lengthSq()<1e-6)w.set(0,0,1);w.normalize();
      const n=w.clone().cross(u).normalize();if(n.y>0)n.negate();
      const side=flat?1:.3,in_=flat?0:1,at=(t,off=0,drop=0)=>{const f=clamp(t/D,0,1),p=a.clone().addScaledVector(u,t).addScaledVector(w,off*side).addScaledVector(n,off*in_+drop);p.y-=4*sag*f*(1-f);return p;};
      return {D,u,at};
    }
    // A rope between two places on the frame, in pieces so that it can hang.
    run(frame,t0,o0,t1,o1,r,color,drop=0){
      let last=frame.at(t0,o0,drop),long=0;
      for(let i=1;i<=3;i++){const f=i/3,next=frame.at(mix(t0,t1,f),mix(o0,o1,f),drop);long+=this.leg(last,next,r,color);last=next;}
      return long;
    }
    // The free end: from the lower block to its cleat, and along the deck aft.
    loose(from,v){
      const {spec}=this,cleat=from.clone(),end=from.clone();
      cleat.x-=.16;cleat.y-=.035;cleat.z+=.05;
      this.tail=.12+spec.tail*v;end.copy(cleat);end.x-=this.tail;end.y-=.02;end.z+=.07;
      this.leg(from,cleat,spec.rope,HEMP);this.leg(cleat,end,spec.rope,HEMP);
      const knot=end.clone();knot.x-=.03;this.leg(end,knot,spec.rope*2,HEMP);
    }
    tackle(a,b,v,slack){
      const s=this.spec,f=this.frame(a,b,slack*slack*.07),{D,u,at}=f,low=s.block*2.4,high=D-Math.min(.2*D,.16);
      this.leg(at(0),at(low),s.rope*.9,STROP);this.leg(at(high),at(D),s.rope*1.2,STROP);
      let long=0;
      for(let i=0;i<s.parts;i++){const off=(i/(s.parts-1)-.5)*2*s.gap;long+=this.run(f,low,off*.7,high,off,s.rope,HEMP);}
      this.block(at(low),u,s.block);this.block(at(high),u,s.block*.85);
      this.loose(at(low),v);return long/s.parts;
    }
    // Two purchases in a row behind a wire. The first floating block moves with
    // the boom, the second twice as far.
    cascade(a,b,level,v,slack,flat){
      const s=this.spec,f=this.frame(a,b,flat?0:slack*slack*.06,flat),{D,u,at}=f,low=s.block*2.2,span=level-low;
      const first=clamp(D-.34*span,low+.45*span,D-.08),second=clamp(low+.34*span+2*(D-level),low+3*s.block,first-3*s.block),g=s.gap;
      this.leg(at(first),at(D),s.rope*.8,WIRE);
      let long=this.run(f,low*.5,-g*1.8,first,-g*.6,s.rope,BLUE)+this.run(f,first,g*.6,second,g*1.2,s.rope,BLUE);
      for(const off of [-g*.8,0,g*.8])long+=this.run(f,low,off*.7,second,off,s.rope*.9,HEMP)/3;
      this.leg(at(0),at(low),s.rope*1.2,STROP);this.leg(at(0),at(low*.5,-g*1.8),s.rope,STROP);
      this.block(at(low),u,s.block);this.block(at(second),u,s.block*.9);this.block(at(first),u,s.block*.8);
      this.loose(at(low),v);return long;
    }
    strut(a,b,level,v,slack){
      const s=this.spec,f=this.frame(a,b,0),{D,u,at}=f,sleeve=.60*level,low=.10,high=D-.16,drop=.12;
      // The sleeve on the mast side, and in it the rod from the boom with its gas spring.
      this.leg(at(0),at(sleeve),.040,'#2c363b');this.leg(at(sleeve-.07),at(sleeve),.050,'#c3ccce');
      this.leg(at(D-.62*level),at(D),.025,'#e4e8e8');this.leg(at(D-.10),at(D),.040,'#2c363b');
      this.block(at(0),u,.05);this.block(at(D),u,.05);
      const t=this.frame(at(low,0,drop),at(high,0,drop),slack*slack*.05);
      let long=0;
      for(const off of [-1,-.33,.33,1])long+=this.run(t,0,off*s.gap*.7,t.D,off*s.gap,s.rope,off<0?HEMP:BLUE)/4;
      this.leg(at(low),t.at(0),s.rope*1.3,STROP);this.leg(at(high),t.at(t.D),s.rope*1.3,STROP);
      this.block(t.at(0),t.u,s.block);this.block(t.at(t.D),t.u,s.block*.85);
      this.loose(t.at(0),v);return long;
    }
    // The strut is pinned to the mast and keeps its length, so its other end
    // slides in a shoe on the boom. The purchase draws the shoe towards the mast,
    // which brings the boom down.
    gnav(a,b,v,slack){
      const s=this.spec,goose=this.scene.V(this.scene.model.mastX,this.scene.rig.boomY-.005,0);
      const u=b.clone().sub(goose).normalize(),g=a.clone().sub(goose),along=u.dot(g),long=Math.hypot(.83,.86);
      const d=along+Math.sqrt(Math.max(0,along*along+long*long-g.lengthSq())),shoe=goose.clone().addScaledVector(u,d);
      this.leg(a,shoe,.017,'#1c2226');this.leg(a.clone().lerp(shoe,.93),shoe,.024,'#c3ccce');
      this.block(shoe,u,s.block*1.5);
      const rest=0.86,top=shoe.clone(),foot=goose.clone();top.y+=.012;foot.y+=.012;
      return this.cascade(foot,top,rest,v,slack,true);
    }
    update(a,b,v){
      // Nothing is rewritten while boom and kicker are still.
      const w=this.was;
      if(w.length&&Math.abs(w[0]-b.x)+Math.abs(w[1]-b.y)+Math.abs(w[2]-b.z)+Math.abs(w[3]-v)+Math.abs(w[4]-a.y)<1e-4)return;
      w[0]=b.x;w[1]=b.y;w[2]=b.z;w[3]=v;w[4]=a.y;
      this.from.copy(a);this.to.copy(b);this.legs.count=this.blocks.count=0;
      const slack=1-v,kind=this.spec.kind,level=Math.hypot(b.x-a.x,this.scene.rig.boomY-a.y,b.z-a.z);
      this.length=kind==='t'?this.tackle(a,b,v,slack):kind==='c'?this.cascade(a,b,level,v,slack):kind==='s'?this.strut(a,b,level,v,slack):this.gnav(a,b,v,slack);
      this.legs.instanceMatrix.needsUpdate=this.blocks.instanceMatrix.needsUpdate=this.legs.instanceColor.needsUpdate=true;
    }
    dispose(){for(const mesh of [this.legs,this.blocks]){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}}
  }

  class Parts{
    constructor(scene){
      const T=scene.T,m=scene.model;
      this.scene=scene;this.T=T;this.has=new Set(global.SailingGear.list(m.id));
      this.a=new T.Vector3();this.b=new T.Vector3();this.pose=new T.Object3D();
      this.time=null;this.lit=null;this.materials={};this.lines=[];this.ropes=[];this.shown={preventer:0,lines:[]};
      this.bow=m.hullSections.at(-1)[0];this.stern=m.hullSections[0][0];
      scene.travellerZ=0;
      if(this.has.has('board')&&scene.daggerboard)this.buildBoard();
      if(this.has.has('rudder')&&scene.rudder)this.buildRudder();
      if(this.has.has('anchor'))this.buildAnchor();
      if(this.has.has('vang')&&scene.vang)this.buildVang();
      if(this.has.has('traveller')&&scene.mainSheet)this.buildTraveller();
      if(this.has.has('fenders'))this.buildFenders();
      if(global.SailingGear.ENGINE[m.id]?.bow)this.thruster=new global.TackBowThruster(scene,global.SailingGear.ENGINE[m.id].bow);
      if(scene.jibMesh&&scene.forestay&&!scene.isCat)this.buildRoll();
      for(const sail of SAILS){const mesh=this.sail(sail);if(mesh)this.materials[sail]=[mesh.material];}
    }
    sail(name){return this.scene[name==='main'?'sailMesh':name+'Mesh'];}
    // Shared paint would light up the whole boat, so a part gets its own.
    own(part,meshes){this.materials[part]=meshes.map(mesh=>mesh.material=mesh.material.clone());}
    buildBoard(){
      const {scene}=this,m=scene.model;
      this.board=scene.daggerboard;this.boardY=this.board.position.y;
      // Up means flush with the bottom, still held by its case.
      // A Laser's boom stops the board a little before that.
      this.boardLift=Math.min(m.waterBlades.board.root-m.waterBlades.board.tip-.05,m.boomY-.05-scene.boardHead);
      const grip=scene.mesh(scene.boardGrip?.()??new this.T.BoxGeometry(m.daggerChord*.72,.035,.055),scene.materials.black,this.board);
      grip.position.set(0,scene.boardHead+.005,.014);grip.name='board-handle';
      this.own('board',[this.board,grip]);
    }
    buildRudder(){
      const {scene,T}=this,blade=scene.model.waterBlades.rudder,group=scene.rudder;
      // The blade swings aft about the bolt in the rudder head.
      const hinge=this.hinge=new T.Group();hinge.name='rudder-hinge';
      hinge.position.set(-.05,blade.root-group.position.y+.02,0);
      const mesh=group.children.find(o=>o.isMesh&&o.geometry.type==='ExtrudeGeometry');
      group.add(hinge);
      if(mesh){mesh.position.sub(hinge.position);hinge.add(mesh);this.own('rudder',[mesh]);}
      scene.mesh(new T.CylinderGeometry(.014,.014,.062,10),scene.materials.dark,hinge).rotation.x=Math.PI/2;
    }
    buildAnchor(){
      const {scene}=this,m=scene.model,heavy=m.hullRigMass>2000,laser=m.id==='laser';
      this.stowed=scene.fittings?.anchor||null;
      this.anchor=anchorMesh(scene,heavy?1:laser?.45:.7);scene.scene.add(this.anchor);
      this.rode=new Rope(this.T,scene.scene,scene.isRemoteActor?14:36,heavy?.020:laser?.007:.011,heavy?'#8c9597':'#e3dcc4',heavy?{metalness:.55,roughness:.45}:{});
      this.rode.mesh.name='anchor-rode';this.lines.push(this.rode);
      this.materials.anchor=[this.anchor.material,this.rode.material];
      if(this.stowed)this.materials.anchor.push(this.stowed.material=this.stowed.material.clone());
    }
    buildVang(){
      this.vang=new Kicker(this.scene);this.lines.push(this.vang);
      this.materials.vang=[this.vang.legs.material,this.vang.blocks.material];
    }
    buildTraveller(){
      // A boat model that builds its own track gives the place in travellerAt.
      const {scene}=this,m=scene.model,c=scene.cockpitFor(),own=scene.travellerAt,x=own?.x??c.x1-.40,y=own?.y??m.deckY+.03;
      this.track={x,span:own?.span??c.halfWidth*.78};
      if(!m.racingYacht&&!own){
        const bridge=scene.mesh(new this.T.BoxGeometry(.13,.05,c.halfWidth*2.06),scene.materials.white,scene.hull);
        bridge.position.set(x,m.deckY-.02,0);bridge.name='traveller-bridge';
        scene.cylinder([x,y,-c.halfWidth*.92],[x,y,c.halfWidth*.92],.022,scene.materials.metal,scene.hull);
      }
      const kit=new global.SailingBoatDetails.Kit(this.T);
      if(own?.car)own.car(kit);else{kit.box(0,.012,0,.15,.05,.17,'#20292d');kit.place(new this.T.TorusGeometry(.042,.014,6,14),'#d9dcd8',0,.065,0);}
      this.car=kit.build(new this.T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.3,envMapIntensity:.5}));
      this.car.name='traveller-car';this.car.position.set(x,y,0);scene.hull.add(this.car);
      this.carLines=[-1,1].map(()=>{const rope=new Rope(this.T,scene.hull,1,.006,'#3d6fa8');rope.mesh.visible=true;this.lines.push(rope);return rope;});
      this.materials.traveller=[this.car.material];
    }
    buildFenders(){
      // The same fenders in the same places as the physics presses on.
      const {scene,T}=this,m=scene.model,ferry=m.kind==='motor'&&!m.vee,{across,length}=global.SailingGear.FENDER[m.id],r=across/2;
      const places=global.SailingGear.fenderPlaces(m).map(({x,side})=>({x,side}));
      this.fender={r,length,drop:ferry?.35:Math.max(.02,m.deckY*.22-(m.hullLift||0)),places,spin:places.map(()=>0),press:places.map(()=>0),lean:places.map(()=>0),turn:new T.Matrix4()};
      this.fenders=new T.InstancedMesh(new T.CapsuleGeometry(r,length-r*2,5,18),
        new T.MeshStandardMaterial({map:fenderSkin(T,ferry),roughness:.45,envMapIntensity:.4}),places.length);
      this.lanyards=new T.InstancedMesh(new T.CylinderGeometry(.009,.009,1,5),new T.MeshStandardMaterial({color:'#ece8da',roughness:.8}),places.length);
      for(const mesh of [this.fenders,this.lanyards]){mesh.frustumCulled=false;mesh.visible=false;scene.hull.add(mesh);}
      this.fenders.name='fenders';this.fenders.castShadow=true;this.materials.fenders=[this.fenders.material];
    }
    // The rolled part of the headsail wraps the forestay.
    buildRoll(){
      const {scene}=this;
      this.roll=scene.mesh(new this.T.CylinderGeometry(.5,1,1,9),new this.T.MeshStandardMaterial({color:scene.isFoiler?'#2a3438':'#e9e7db',roughness:.8,envMapIntensity:.2}),scene.hull);
      this.roll.name='rolled-headsail';this.roll.castShadow=true;this.roll.visible=false;
    }

    update(s,env,gear){
      // A restart, another boat or a long gap starts from the state itself.
      const fresh=this.time===null||s.time<this.time-.02||s.time-this.time>3;
      if(fresh){this.shown.preventer=gear.preventer?.on?1:0;this.shown.lines=gear.berth?.phase==='fast'?[1,1,1,1]:[];}
      const step=fresh?0:Math.max(0,s.time-this.time);this.time=s.time;this.state=s;this.hullPlaced=false;
      if(this.board)this.board.position.y=this.boardY+(1-gear.board)*this.boardLift;
      if(this.hinge)this.hinge.rotation.z=-(1-gear.rudderDown)*1.72;
      if(this.vang)this.updateVang(gear);
      if(this.car)this.updateTraveller(gear);
      if(this.has.has('preventer'))this.updatePreventer(s,gear,step);
      if(this.fenders)this.updateFenders(gear,step);
      this.thruster?.update(s.gear?.engine,step);
      if(this.scratches||s.touch?.marks.length)(this.scratches||=new global.TackKnocks.Scratches(this.scene)).update(s);
      if(this.roll)this.updateRoll(s,gear);
      if(this.anchor)this.updateAnchor(gear,s,env);
      this.updateShoreLines(s,gear,step);
      global.TackExhaust?.start(this.scene,s,step,env);
      if(this.has.has('engine')&&this.scene.model.kind!=='motor')this.updateEngine(s,env,step,gear);
    }
    // Hull coordinates to the scene, with the pose worked out once per frame.
    toWorld(x,y,z,out){
      if(!this.hullPlaced){this.scene.hull.updateWorldMatrix(true,false);this.hullPlaced=true;}
      return out.set(x,y,z).applyMatrix4(this.scene.hull.matrixWorld);
    }
    updateVang(gear){
      const {scene}=this,p=scene.vang.geometry.attributes.position,{a,b}=this.vang;
      // The plain line and the fixed strut of the boat model give way to the rig.
      scene.vang.visible=false;if(scene.fittings?.strut)scene.fittings.strut.visible=false;
      this.vang.update(a.fromBufferAttribute(p,0),b.fromBufferAttribute(p,p.count-1),clamp(gear.vang,0,1));
    }
    updateTraveller(gear){
      const {x,span}=this.track,z=clamp(gear.traveller,-1,1)*span,y=this.car.position.y+.02;
      this.scene.travellerZ=z;this.car.position.z=z;
      for(let i=0;i<2;i++){const side=i?1:-1;this.carLines[i].hang(x+.05,y,z+side*.08,x+.05,y,side*span*1.16,.004);}
    }
    updatePreventer(s,gear,step){
      const p=gear.preventer||{};
      const amount=this.shown.preventer=clamp(this.shown.preventer+(p.on?1:-1)*step/1.6,0,1);
      if(!amount){if(this.preventer)this.preventer.mesh.visible=false;return;}
      const {scene}=this,m=scene.model;
      if(!this.preventer){
        this.preventer=new Rope(this.T,scene.hull,14,.012,'#c4472f');this.preventer.mesh.name='preventer';
        this.lines.push(this.preventer);
      }
      // From the boom, outside the shrouds, to a block on the foredeck.
      const reach=m.boomLength*.66,side=Math.sign(s.boom)||1,ex=(m.jibTackX??this.bow-1)-1.1;
      const bx=m.mastX-Math.cos(s.boom)*reach,by=m.boomY-.08,bz=Math.sin(s.boom)*reach;
      const load=clamp(p.load>1?p.load/2500:p.load||0,0,1);
      // The crew leads it forward, then takes up the slack.
      this.preventer.mesh.visible=true;
      this.preventer.hang(bx,by,bz,mix(bx,ex,amount),mix(by-.7,m.deckY+.06,amount),mix(bz,side*(scene.halfBeamAt(ex)-.12),amount),.22*(1-load)*amount*(1.6-amount));
    }
    updateFenders(gear,step){
      const f=gear.fenders||{},out=clamp(f.out||0,0,1);
      this.fenders.visible=this.lanyards.visible=out>.004;
      if(out<=.004)return;
      const {scene,fender,pose}=this,m=scene.model,quick=step?1-Math.exp(-step/.05):1,slow=step?1-Math.exp(-step/.25):1;
      // Lifted from the deck, over the rail and down along the side.
      const lift=mix(Math.PI*.96,-Math.PI/2,out*out*(3-2*out)),c=Math.cos(lift),t=Math.sin(lift);
      for(let i=0;i<fender.places.length;i++){
        const {x,side}=fender.places[i],rail=global.SailingBoats.sideBeamAt(m,x)+.03,y=m.vee?global.PowerboatLines.LINES[m.id].sheer.y(x)+.02:m.id==='faaborg3'?2.3:m.kind==='motor'?(x>-1?1.75:1.25):m.deckY+.03;
        // Squeezed it keeps the length of its skin: thinner one way, wider the
        // other. Caught between two sides it rolls, and drags its lanyard aft.
        const given=f.press?.[i]||0,pressed=fender.press[i]+=(given-fender.press[i])*quick,along=given?f.slide||0:0;
        fender.spin[i]+=side*along*step*.5/fender.r;fender.lean[i]+=(clamp(-along*.5,-.45,.45)-fender.lean[i])*slow;
        const thin=Math.max(.1,1-pressed),rest=clamp((out-.8)*5,0,1)*fender.r*thin,near=fender.drop,far=near+fender.length*.5,lean=fender.lean[i];
        pose.rotation.set(side*(lift+Math.PI/2),0,lean,'XZY');
        pose.position.set(x+Math.sin(lean)*far,y+t*far*Math.cos(lean),side*(rail+c*far+rest));
        pose.scale.set(1+.571*pressed,1,thin);pose.updateMatrix();pose.matrix.multiply(fender.turn.makeRotationY(fender.spin[i]));this.fenders.setMatrixAt(i,pose.matrix);
        pose.position.set(x+Math.sin(lean)*near*.5,y+t*near*.5*Math.cos(lean),side*(rail+c*near*.5+rest*.5));
        pose.scale.set(1,near,1);pose.updateMatrix();this.lanyards.setMatrixAt(i,pose.matrix);
      }
      this.fenders.instanceMatrix.needsUpdate=this.lanyards.instanceMatrix.needsUpdate=true;
    }
    updateRoll(s,gear){
      const {scene}=this,spread=global.SailingBoats.sailSpread(scene.model,'jib',s);
      const rolled=Math.max(1-spread,this.has.has('furl')?gear.furl||0:0);
      this.roll.visible=rolled>.02;
      if(!this.roll.visible)return;
      scene.rod(this.roll,scene.jibFoilerPoint(0,.01,s,true),scene.jibFoilerPoint(0,.96,s,true));
      const size=scene.isFoiler?.13:scene.model.racingYacht?.05:.075;
      this.roll.scale.x=this.roll.scale.z=.018+size*Math.sqrt(rolled);
    }
    updateAnchor(gear,s,env){
      const a=gear.anchor,out=!!a&&a.phase!=='stowed'&&a.line?.length>1;
      if(this.stowed)this.stowed.visible=!out;
      this.anchor.visible=this.rode.mesh.visible=out;
      if(out||this.water)(this.water||=new global.TackGearEffects.AnchorWater(this.scene)).update(s,env,a,a.line);
      if(!out)return;
      this.rode.follow(a.line);
      // The anchor sits at whichever end of the rode is the lower.
      const p=this.rode.path,last=(this.rode.n-1)*3,end=p[last+1]<p[1]?last:0;
      this.anchor.position.set(p[end],p[end+1],p[end+2]);
      // On its way it hangs from the line; on the bottom it lies along it.
      this.anchor.rotation.set(a.phase==='down'||a.stage==='hauling'||a.stage==='breaking'?1.35:0,Math.atan2(p[last]-p[0],p[last+2]-p[2]),0,'YXZ');
    }
    shoreRope(i){
      if(!this.ropes[i]){
        const {scene}=this,laser=scene.model.id==='laser',heavy=scene.model.hullRigMass>2000;
        const rope=this.ropes[i]=new Rope(this.T,scene.scene,scene.isRemoteActor?8:16,heavy?.021:laser?.007:.013,'#e9e2cd');
        rope.mesh.name='mooring-line';this.lines.push(rope);
      }
      return this.ropes[i];
    }
    // Lines to the quay and the single line to a mooring buoy.
    updateShoreLines(s,gear,step){
      const {berth,mooring}=gear,shown=this.shown.lines,{scene}=this;let n=0;
      if(berth&&berth.phase!=='free'&&berth.lines)for(const line of berth.lines){
        if(!line?.from||!line.to)continue;
        const grow=shown[n]=clamp((shown[n]||0)+step/1.3,0,1),rope=this.shoreRope(n++),a=this.toWorld(line.from.x,line.from.y,line.from.z,this.a);
        const tx=line.to.x,ty=line.to.height,tz=-line.to.y;
        // Thrown ashore in an arc, then taken up until it holds the boat.
        rope.hang(a.x,a.y,a.z,mix(a.x,tx,grow),mix(a.y,ty,grow)+.9*Math.sin(Math.PI*grow)*(1-grow),mix(a.z,tz,grow),(line.sag||0)*grow,line.cleat&&this.toWorld(line.cleat.x,line.cleat.y,line.cleat.z,this.b));
        rope.mesh.visible=true;
      }
      const at=mooring?.phase==='fast'&&buoys?.scene.scene===scene.scene?buoys.items.find(q=>q.buoy.id===(mooring.buoy?.id??mooring.buoy)):null;
      if(at){
        const rope=this.shoreRope(n++),head=scene.model.stemHead,a=this.toWorld(head?.x??this.bow-.18,head?.y??scene.model.deckY+.06,0,this.a),q=at.mesh.position;
        rope.hang(a.x,a.y,a.z,q.x,q.y+.70,q.z,Math.max(0,.30-.05*Math.hypot(q.x-a.x,q.z-a.z))+.03);
        rope.mesh.visible=true;
      }
      this.shownMooring=!!at;shown.length=n;
      for(let i=n;i<this.ropes.length;i++)this.ropes[i].mesh.visible=false;
    }
    updateEngine(s,env,step,gear){
      const e=gear.engine||{},running=(e.rpm||0)>50;
      global.TackExhaust.tick(this.scene,s);
      global.TackShake.aux(this.scene,s);
      if(!this.wash){
        if(!running)return;
        this.wash=new (washClass())(this.scene);this.motor={shaft:0,running:false};
        this.wash.waterMesh.name='engine-wash';
      }
      this.motor.shaft=shaftOf(e);this.motor.running=running;
      if(running||this.wash.live)this.wash.update(this.scene,s,step,env,this.motor);
    }

    light(part,on){
      for(const material of this.materials[part]||[])if(material.emissive){
        material.emissive.set(on?GLOW:'#000000');material.emissiveIntensity=on?(SAILS.includes(part)?.35:1.1):1;
      }
    }
    // Nothing to see of it now: stowed, rolled up or taken down.
    away(part){
      const own=part==='anchor'?[this.stowed,this.anchor]:part==='fenders'?[this.fenders]:SAILS.includes(part)?[this.sail(part)]:null;
      return !!own&&!own.some(mesh=>mesh?.visible);
    }
    highlight(part){
      if(part===this.lit)return;
      if(this.lit)this.light(this.lit,false);
      this.lit=part;if(part)this.light(part,true);
      // What has no paint of its own gets a soft light around it instead.
      global.TackPartGrips?.halo(this,this.materials[part]&&!this.away(part)?null:part);
    }
    dispose(){
      for(const rope of this.lines)rope.dispose();
      if(this.anchor){this.anchor.removeFromParent();this.anchor.geometry.dispose();this.anchor.material.dispose();}
      this.wash?.dispose();this.water?.dispose();
    }

    // Places to take hold of: a line through the part and its thickness.
    grips(){
      const m=this.scene.model,deck=m.deckY,laser=m.id==='laser',list=[];
      if(this.board)list.push({part:'board',a:[m.daggerX,deck-.02,0],b:[m.daggerX,deck+.08+this.board.position.y-this.boardY,0],r:.13});
      if(this.hinge){
        const up=clamp(-this.hinge.rotation.z/1.72,0,1);
        list.push({part:'rudder',a:[m.rudderX-.05,deck+.05,0],b:[m.rudderX-.05-up*.75,mix(-.12,this.hinge.position.y+deck-.1,up),0],r:.13});
      }
      if(this.anchor)list.push({part:'anchor',a:[this.bow-.35,deck+.08,0],b:[this.bow+.18,deck+.02,0],r:laser?.10:.26});
      if(this.car){const z=this.car.position.z;list.push({part:'traveller',a:[this.track.x,deck+.05,z-.1],b:[this.track.x,deck+.05,z+.1],r:.16});}
      if(this.vang)list.push({part:'vang',a:this.vang.from.toArray(),b:this.vang.to.toArray(),r:laser?.07:.13});
      return list.concat(global.TackPartGrips?.grips(this)||[]);
    }
  }

  function partsOf(scene){
    const root=scene.boatRoot;
    if(!root||!global.SailingGear)return null;
    return root.userData.gear||(root.userData.gear=new Parts(scene));
  }
  function update(scene,s,env){
    const parts=partsOf(scene);if(!parts)return;
    const gear=global.SailingGear.read(s,env);
    if(!scene.isRemoteActor){
      if(buoys?.scene!==scene)buoys=new Buoys(scene);
      buoys.update(s,env,gear.mooring);
    }
    parts.update(s,env,gear);
  }

  // The part under the pointer. Small parts win over the sails behind them.
  let ray=null;
  function pick(scene,x,y,reach=16){
    const parts=scene.boatRoot?.userData.gear;if(!parts)return null;
    const T=scene.T,box=scene.canvas.getBoundingClientRect(),camera=scene.camera;
    ray||={caster:new T.Raycaster(),at:new T.Vector2(),p:new T.Vector3(),q:new T.Vector3(),on:new T.Vector3(),line:new T.Vector3(),hits:[]};
    const {caster,at,p,q,on,line,hits}=ray;
    at.set((x-box.left)/box.width*2-1,1-(y-box.top)/box.height*2);caster.setFromCamera(at,camera);
    const perPixel=2*Math.tan(camera.fov*Math.PI/360)/box.height;
    let best=null,score=Infinity;
    // On the part itself comes first, and then what is nearest on the screen.
    const test=(part,r)=>{
      const off=Math.sqrt(caster.ray.distanceSqToSegment(p,q,on,line)),pixels=off/(perPixel*on.distanceTo(camera.position)),near=off<r?off/r:pixels<reach?1+pixels:Infinity;
      if(near<score){score=near;best=part;}
    };
    scene.hull.updateWorldMatrix(true,false);
    for(const {part,a,b,r,world} of parts.grips()){
      p.fromArray(a);q.fromArray(b);if(!world){p.applyMatrix4(scene.hull.matrixWorld);q.applyMatrix4(scene.hull.matrixWorld);}
      test(part,r);
    }
    if(buoys?.scene===scene&&parts.has.has('mooring'))for(const {mesh} of buoys.items){
      if(!mesh.visible||mesh.position.distanceTo(camera.position)>160)continue;
      p.copy(mesh.position);q.copy(p);q.y+=.6;test('mooring',.45);
    }
    if(best)return best;
    let nearest=Infinity;
    for(const sail of SAILS){
      const mesh=parts.sail(sail);if(!mesh?.visible)continue;
      hits.length=0;mesh.geometry.computeBoundingSphere();caster.intersectObject(mesh,false,hits);
      if(hits[0]?.distance<nearest){nearest=hits[0].distance;best=sail;}
    }
    return best;
  }
  const highlight=(scene,part)=>scene.boatRoot?.userData.gear?.highlight(part);

  // The ferry's voice with one small four-cylinder diesel, for the auxiliary engine.
  const own={shown:0,load:0,under:1,exhaust:0},voice={boatId:'ferry',time:0,motor:{voice:'four',water:'sail',full:3000,diesels:[own],shaft:0,throttle:0,thrust:0,bow:0,horn:0,ramp:0,moored:null}};
  function engineVoice(s,env){
    const G=global.SailingGear;
    if(!s?.gear||!G||s.boatId==='ferry'||!G.list(s.boatId).includes('engine'))return null;
    if(!(s.gear.engine?.rpm>50))return null;
    const e=G.read(s,env).engine;
    if(!(e?.rpm>50))return null;
    const shaft=shaftOf(e);voice.time=s.time;Object.assign(voice.motor,{kick:s.gear.engine.kick??null,shaft,throttle:e.order||0,thrust:e.thrust||0,bow:e.bow||0,bowWet:e.bow?clamp(Math.abs(e.bowForce)/(.4*Math.abs(e.bow)*(G.ENGINE[s.boatId]?.bow?.thrust||Infinity)),0,1):1});
    Object.assign(own,{shown:e.shown,under:e.under,exhaust:e.exhaust,load:clamp(.12+.6*Math.abs(e.thrust||0)/3200+.7*Math.max(0,Math.abs(e.order)-Math.abs(shaft)),0,1)});
    return voice;
  }

  global.SailingGearView={update,pick,highlight,engineVoice};
})(globalThis);
