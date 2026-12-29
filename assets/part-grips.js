/* Where to take hold of each function on each boat. gear-view.js knows the gear
   it draws itself. Here is the rest: sails that are down, crew, wheel, cleats,
   foils and all of the ferry. A grip is a line through the part and how thick
   it is, in the hull (x forward, y up, z to starboard) or, with world set, in
   the scene. Also the soft light on parts that have no paint of their own. */
(function(global){
  'use strict';
  const GLOW='#7ae4cf',BOTH=[-1,1];
  // Only sails that have come down need another place to be pressed.
  const spread=(parts,sail)=>parts.state?global.SailingBoats.sailSpread(parts.scene.model,sail,parts.state):1;

  // What a boat built earlier has left on the scene is no part of this one.
  const attached=(scene,node)=>{while(node&&node!==scene.hull)node=node.parent;return !!node;};
  const people=scene=>[...(scene.foilingCrew||[]).map(c=>c.person),scene.person,...(scene.racingCrew||[]).map(c=>c.person)]
    .filter(person=>person?.torso&&attached(scene,person.torso));

  function ferry(scene){
    const m=scene.model,p=m.propulsion,f=scene.ferry,list=[],add=(part,a,b,r)=>list.push({part,a,b,r});
    const up=f.ramp.rotation.z,hinge=f.ramp.position,tip=k=>[hinge.x-Math.sin(up)*k,hinge.y+Math.cos(up)*k];
    add('ramp',[...tip(.8),-.8],[...tip(.8),.8],.62);
    add('bridge',[.7,3.0,0],[2.7,3.0,0],.95);
    add('searchlight',[2.8,3.8,.18],[2.95,4.15,.18],.2);
    add('horn',[.88,4.22,.10],[1.2,4.22,.10],.2);
    for(const lamp of f.lamps){const {x,y,z}=lamp.position;add('lights',[x,y-.05,z],[x,y+.05,z],.18);}
    add('motor',[-1.9,3.1,-1.42],[-2.1,4.5,-1.42],.18);add('motor',[-5.2,p.position.y,0],[-4.8,p.position.y,0],.45);
    for(const side of BOTH){
      const x=p.bowPosition.x,z=side*global.SailingBoats.sideBeamAt(m,x);
      add('thruster',[x,p.bowPosition.y,z*.9],[x,.75,z],.32);
      add('moor',[-5.72,1.95,side*1.8],[-5.72,2.25,side*1.8],.24);
    }
    return list;
  }

  function sailing(parts){
    const {scene}=parts,m=scene.model,deck=m.deckY,laser=m.id==='laser',list=[],add=(part,a,b,r)=>list.push({part,a,b,r});
    const thin=laser?.06:m.length>18?.35:.13,bow=parts.bow;
    if(scene.boomPivot&&!m.rigidWing){
      const angle=scene.boomPivot.rotation.y,reach=m.boomLength,boomY=scene.rig.boomY;
      add('main',[m.mastX-.25*reach*Math.cos(angle),boomY,.25*reach*Math.sin(angle)],[m.mastX-reach*Math.cos(angle),boomY,reach*Math.sin(angle)],thin);
      // The Laser's sail is rolled round the mast.
      if(laser&&spread(parts,'main')<.5)add('main',[m.mastX,deck+.4,0],[m.mastX,m.boomY+2.4,0],.1);
    }
    if(m.jibArea&&spread(parts,'jib')<.5){
      const at=t=>[m.jibTackX+(m.jibHeadX-m.jibTackX)*t,m.jibTackY+((m.drawnRig?.jibHeadY??m.jibHeadY)-m.jibTackY)*t,0];
      add('jib',at(.03),at(.6),thin*1.3);
    }
    if(m.extraSails)if(m.gennakerTackX)add('bag',[bow+.35,deck+.09,0],[m.gennakerTackX-.1,deck+.12,0],.15);
      else add('bag',[m.jibTackX-2.1,deck+.12,0],[m.jibTackX-1.1,deck+.12,0],.24);
    // A line from the boom to the foredeck, as long as it is set.
    const rope=parts.preventer;if(rope?.mesh.visible){const p=rope.path,k=p.length-3;list.push({part:'preventer',a:[p[0],p[1],p[2]],b:[p[k],p[k+1],p[k+2]],r:.1});}
    if(!parts.hinge){
      const blade=m.waterBlades?.rudder,top=blade?blade.root:deck,tip=blade?blade.tip:m.rudderY;
      for(const z of m.rudderOffsets||(m.hullOffsets?m.hullOffsets:[0]))add('rudder',[m.rudderX,top,z],[m.rudderX,tip,z],m.length>18?.4:.2);
    }
    if(scene.helmWheel){const {x,y,z}=scene.helmWheel.position;add('pilot',[x,y-.25,z],[x,y+.45,z],.42);}
    if(parts.has.has('engine')&&m.oars){
      for(const side of BOTH){const z=side*global.SailingBoats.sideBeamAt(m,0);add('engine',[m.oars.from,deck+.3,z],[m.oars.to,deck+.3,z],.3);}
    }else if(parts.has.has('engine')){
      const z=-scene.halfBeamAt(parts.stern)*.55;
      add('engine',[parts.stern-.04,.42,z-.3],[parts.stern-.04,.42,z+.3],.22);const {x,y}=global.SailingGear.ENGINE[m.id].position;add('engine',[x,y,0],[x+.2,y+.22,0],.3);
    }
    for(const [key,visual] of Object.entries(scene.foilVisuals||{}))if(!visual.isRudder&&visual.pose){
      const {hinge,elbow,wingCentre:wing}=visual.pose,at=p=>[p.x,p.y,p.z],from=elbow||hinge;
      add('foils',at(hinge),at(from),.45);add('foils',at(from),at(wing),.45);
    }
    // Cleats at both bows and both quarters.
    const hull=m.hullOffsets?.at(-1)||0;
    for(const side of BOTH)for(const x of [m.length*(laser?.34:.42),-m.length*(laser?.36:.42)]){
      const z=side*(hull+global.SailingBoats.sideBeamAt(m,x)*.92);add('berth',[x-.1,deck+.05,z],[x+.1,deck+.05,z],laser?.07:m.length>18?.35:.15);
    }
    for(const person of people(scene)){
      const h=person.belt?.position||person.torso.position,t=person.torso.position;
      add('crew',[h.x,h.y,h.z],[2*t.x-h.x,2*t.y-h.y+.15,2*t.z-h.z],.2);
    }
    return list;
  }

  // Everything that can be pressed besides what gear-view.js has found itself.
  function grips(parts){
    const {scene}=parts,list=scene.craft?scene.craft.grips():scene.ferry?scene.ferry.grips?.()||ferry(scene):sailing(parts);
    // Hung out, a fender covers its own length of the side. Stowed, the place
    // on the rail where it belongs is what one takes hold of.
    if(parts.fender)for(const {x,side} of parts.fender.places){
      const m=scene.model,out=parts.fenders.visible,y=m.kind==='motor'?(x>-1?1.75:1.25):m.deckY,z=side*global.SailingBoats.sideBeamAt(m,x);
      list.push({part:'fenders',a:[x,y,z],b:[x,out?y-parts.fender.drop-parts.fender.length:y-.1,z],r:.17});
    }
    // The lines ashore, and the one to a buoy, which comes last.
    const buoy=parts.shownMooring;
    parts.ropes.forEach((rope,i)=>{if(!rope.mesh.visible)return;const p=rope.path,k=p.length-3,part=buoy&&!parts.ropes[i+1]?.mesh.visible?'mooring':scene.model.kind==='motor'?'moor':'berth';
      list.push({part,a:[p[0],p[1],p[2]],b:[p[k],p[k+1],p[k+2]],r:.1,world:true});});
    return list;
  }

  // ---- Where a part is on the screen ----------------------------------------
  const SAILS=['main','jib','code0','gennaker','spinnaker'];
  // A sail that is down is found where it is kept.
  const KEPT={code0:'bag',gennaker:'bag',spinnaker:'bag'};
  let work=null;
  function screen(scene,point,out,floor=Infinity){
    const box=work.box,p=work.at.copy(point).project(scene.camera);
    out.x=box.left+(p.x+1)/2*box.width;out.y=box.top+(1-p.y)/2*box.height;
    out.seen=p.z<1&&out.x>box.left&&out.x<box.right&&out.y>box.top&&out.y<Math.min(box.bottom,floor);return out;
  }
  // The middle of a sail that is up, or else the nearest grip in sight. Below
  // the floor lies the dock, and nothing is seen there.
  function locate(scene,part,floor,list=scene.boatRoot?.userData.gear?.grips()){
    const parts=scene.boatRoot?.userData.gear;if(!parts)return null;
    const T=scene.T;work||={at:new T.Vector3(),a:new T.Vector3(),b:new T.Vector3()};
    work.box=scene.canvas.getBoundingClientRect();scene.hull.updateWorldMatrix(true,false);
    const mesh=SAILS.includes(part)&&parts.sail(part);
    if(mesh?.visible){
      mesh.geometry.computeBoundingSphere();const s=mesh.geometry.boundingSphere;
      if(s.radius>.3){mesh.updateWorldMatrix(true,false);return screen(scene,work.a.copy(s.center).applyMatrix4(mesh.matrixWorld),{},floor);}
    }
    let near=Infinity,best=null;const eye=scene.camera.position;
    for(const grip of list)if(grip.part===part){
      work.a.fromArray(grip.a).add(work.b.fromArray(grip.b)).multiplyScalar(.5);if(!grip.world)work.a.applyMatrix4(scene.hull.matrixWorld);
      const far=work.a.distanceTo(eye),at=screen(scene,work.a,{},floor),d=far+(at.seen?0:1e4);if(d<near){near=d;best=at;}
    }
    if(best)return best;
    if(part==='mooring'){
      const own=scene.boatRoot.position;let buoy=null;
      for(const child of scene.scene.getObjectByName('mooring-buoys')?.children||[])if(child.visible){const d=child.position.distanceTo(own);if(d<near&&d<120){near=d;buoy=child;}}
      return buoy?screen(scene,work.a.copy(buoy.position),{},floor):null;
    }
    return KEPT[part]?locate(scene,KEPT[part],floor,list):null;
  }
  // The room the hull, and hull and sails together, take up on the screen.
  function outline(scene){
    const parts=scene.boatRoot?.userData.gear;if(!parts)return null;
    locate(scene,'anchor');
    const m=scene.model,half=m.beam/2,bow=m.stemHead?.x||m.hullSections.at(-1)[0],stern=m.hullSections[0][0],top=scene.craft?.top??(scene.ferry?2.4:.7),p=new scene.T.Vector3(),q={};
    const around=(matrix,points,box)=>{for(const [x,y,z] of points){screen(scene,p.set(x,y,z).applyMatrix4(matrix),q);box.left=Math.min(box.left,q.x);box.right=Math.max(box.right,q.x);box.top=Math.min(box.top,q.y);box.bottom=Math.max(box.bottom,q.y);}return box;};
    const hull=around(scene.hull.matrixWorld,[bow,stern].flatMap(x=>BOTH.flatMap(side=>[0,m.deckY+top].map(y=>[x,y,side*half*(x>0?.3:.9)]))),{left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}),rig={...hull};
    for(const name of SAILS){
      const mesh=parts.sail(name);if(!mesh?.visible)continue;
      mesh.geometry.computeBoundingBox();mesh.updateWorldMatrix(true,false);const {min,max}=mesh.geometry.boundingBox;
      if(max.y-min.y>.5)around(mesh.matrixWorld,[min.x,max.x].flatMap(x=>[min.y,max.y].flatMap(y=>[min.z,max.z].map(z=>[x,y,z]))),rig);
    }
    return {hull,rig};
  }

  // ---- Light on a part that has no paint of its own --------------------------
  function halo(parts,part){
    const {scene}=parts,T=scene.T;
    if(coat(parts,part)||!part){if(parts.halo)parts.halo.visible=false;return;}
    if(!parts.halo){
      parts.halo=new T.InstancedMesh(new T.SphereGeometry(1,14,10),new T.MeshBasicMaterial({color:GLOW,transparent:true,opacity:.45,toneMapped:false,depthTest:false,depthWrite:false,fog:false}),24);
      parts.halo.name='part-halo';parts.halo.frustumCulled=false;parts.halo.renderOrder=9;scene.hull.add(parts.halo);
      parts.haloPose=new T.Object3D();
    }
    const pose=parts.haloPose,a=new T.Vector3(),b=new T.Vector3(),x=new T.Vector3(1,0,0);let n=0;
    for(const grip of parts.grips())if(grip.part===part&&n<24&&!grip.world){
      a.fromArray(grip.a);b.fromArray(grip.b);pose.position.copy(a).add(b).multiplyScalar(.5);
      const length=b.sub(a).length();if(length>.001)pose.quaternion.setFromUnitVectors(x,b.divideScalar(length));
      pose.scale.set(length/2+grip.r*.7,grip.r,grip.r);pose.updateMatrix();parts.halo.setMatrixAt(n++,pose.matrix);
    }
    parts.halo.count=n;parts.halo.instanceMatrix.needsUpdate=true;parts.halo.visible=n>0;
  }
  // A part that can be found on the boat is lit itself: a thin coat of light
  // over its own surfaces, which moves with it, instead of a shape laid round
  // it. Either a model names the objects that are the part, or it has marked
  // them where they are drawn into a larger piece (SailingBoatDetails.mark).
  function sailingParts(parts,part){
    const {scene}=parts;
    if(part==='crew')return people(scene).flatMap(p=>[p.torso,p.belt,p.harness,p.neck,p.head,p.cap,p.brim,p.glasses,p.rig?.mesh,...p.feet,...p.hands]);
    const foils=rudder=>Object.values(scene.foilVisuals||{}).filter(v=>!!v.isRudder===rudder).flatMap(v=>Object.values(v).filter(o=>o?.isObject3D));
    if(part==='foils')return foils(false);
    // The blade is under water, so the tiller is lit with it.
    if(part==='rudder')return [...scene.yachtRudders||[],...foils(true),scene.racerTiller,scene.racerTillerExtension];
    if(part==='pilot')return [scene.helmWheel];
    if(part==='preventer')return [parts.preventer?.mesh];
    if(part==='engine'&&scene.longship)return [scene.longship.oars];
    return [];
  }
  // The pieces marked for a part inside the merged meshes of the hull, cut out
  // once and kept with the mesh they lie in, on whose points they are drawn.
  function marked(parts,part){
    const list=[];
    parts.scene.hull.traverse(node=>{
      const marks=node.userData.marks?.filter(m=>m[0]===part&&m[2]>m[1]);if(!marks?.length)return;
      const cut=node.userData.cuts??={};
      if(!cut[part]){
        const T=parts.scene.T,from=node.geometry,index=[];
        for(let i=0;i<from.index.count;i+=3){const k=from.index.getX(i);if(marks.some(m=>k>=m[1]&&k<m[2]))index.push(k,from.index.getX(i+1),from.index.getX(i+2));}
        const geometry=new T.BufferGeometry();geometry.setAttribute('position',from.attributes.position);geometry.setIndex(index);geometry.boundingSphere=from.boundingSphere;
        cut[part]=glowOn(parts,node,geometry);
      }
      list.push(cut[part]);
    });
    return list;
  }
  function glowOn(parts,node,geometry){
    const T=parts.scene.T;
    parts.coatMaterial??=new T.MeshBasicMaterial({color:GLOW,transparent:true,opacity:.5,toneMapped:false,fog:false,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
    let glow;
    // A sailor's suit bends on its bones, and the oars are many in one.
    if(node.isSkinnedMesh){glow=new T.SkinnedMesh(geometry,parts.coatMaterial);glow.bind(node.skeleton,node.bindMatrix);}
    else if(node.isInstancedMesh){glow=new T.InstancedMesh(geometry,parts.coatMaterial,node.instanceMatrix.count);glow.instanceMatrix=node.instanceMatrix;glow.count=node.count;}
    else glow=new T.Mesh(geometry,parts.coatMaterial);
    glow.userData.coat=true;glow.name='part-coat';glow.frustumCulled=false;glow.castShadow=glow.receiveShadow=false;glow.renderOrder=9;glow.raycast=()=>{};node.add(glow);
    return glow;
  }
  // Lights up what there is of the part and tells how much that was.
  function coat(parts,part){
    const {scene}=parts;
    for(const mesh of parts.coats||[])mesh.visible=false;parts.coats=[];if(!part)return 0;
    const own=scene.craft?.lit?.[part]||scene.ferry?.lit?.[part]||(scene.craft||scene.ferry?[]:sailingParts(parts,part).filter(node=>attached(scene,node)));
    // The lines ashore are part of mooring her.
    const lines=part==='moor'||part==='berth'?parts.ropes.filter(rope=>rope.mesh.visible).map(rope=>rope.mesh):[];
    for(const root of [...own,...lines])root?.traverse(node=>{
      if(!node.geometry||node.userData.coat===true||node.material?.visible===false||!(node.isMesh||node.drawnTogether))return;
      const glow=node.userData.coatMesh??=glowOn(parts,node,node.geometry);
      // Far off a sailor is drawn with plainer shapes.
      glow.geometry=node.geometry;parts.coats.push(glow);
    });
    parts.coats.push(...marked(parts,part));
    // What works under water is seen through it, as the light laid round it was.
    const under=part==='rudder'||part==='foils'||part==='motor'&&!!scene.ferry;
    if(under&&!parts.throughMaterial){parts.throughMaterial=parts.coatMaterial?.clone();if(parts.throughMaterial)parts.throughMaterial.depthTest=false;}
    for(const glow of parts.coats){glow.visible=true;glow.material=under?parts.throughMaterial:parts.coatMaterial;}
    return parts.coats.length;
  }
  global.TackPartGrips={grips,locate,outline,halo};
})(globalThis);
