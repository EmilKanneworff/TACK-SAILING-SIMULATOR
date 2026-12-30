/* Hobie 16: two white banana hulls with a red stripe, two aluminium beams on
   short pylons, a dark trampoline, a mast that turns with the boom, a fully
   battened main and jib, two kick-up rudders on one tiller bar and two on the
   wire. Axes of the hull: x forward, y up from the still waterline, z starboard.
   The hulls are the very surface the buoyancy is worked out from. */
(function(global){
  'use strict';
  const {clamp,mix}=global.TackCraftKit;
  const WHITE='#f2f1ea',RED='#c4332b',YELLOW='#f0b62a',ALU='#c6cbce',BLACK='#171b1e',MESH='#23282c';
  const B=()=>global.SailingBoats,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
  const FRONT=.55,AFT=-1.80,HOUND=.80,BATTENS=[.10,.22,.35,.48,.61,.74,.86];
  const beamY=m=>m.deckY+.13;

  // A grid of points [x,y,z] as one surface. `tint` gives each point its colour.
  function sheet(T,rows,{flip=false,tint=null}={}){
    const n=rows[0].length,position=[],color=[],index=[];
    rows.forEach((row,i)=>row.forEach((p,j)=>{position.push(...p);
      if(tint){const c=new T.Color(tint(i,j,p));color.push(c.r,c.g,c.b);}}));
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j,b=a+n;if(flip)index.push(a,b,a+1,a+1,b,b+1);else index.push(a,a+1,b,a+1,b+1,b);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    if(tint)g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    g.setIndex(index);g.computeVertexNormals();return g;
  }
  // Both hulls: the sides down to the keel, a rounded deck and the two ends.
  function hulls(scene){
    const T=scene.T,m=scene.model,x0=m.hullSections[0][0],x1=m.hullSections.at(-1)[0];
    const xs=range(0,1,60).map(u=>x0+.001+(x1-x0-.002)*u);
    const material=scene.materials.shell=new T.MeshPhysicalMaterial({color:'#ffffff',vertexColors:true,roughness:.32,clearcoat:.5,clearcoatRoughness:.25,envMapIntensity:.4,side:T.DoubleSide});
    for(const offset of m.hullOffsets){
      const rows=xs.map(x=>{const w=B().halfBeamAt(m,x),deck=B().deckAt(m,x);
        const half=range(0,1,16).map(t=>{const z=w*(1-(1-t)**2);return [z,B().hullBottom(m,x,z)];});
        const crown=range(1,0,8).slice(1).map(t=>[w*t,deck+.045*(1-t*t)]);
        const one=[...half,...crown];
        return [...one.slice(1).reverse().map(([z,y])=>[x,y,offset-z]),...one.map(([z,y])=>[x,y,offset+z])];});
      const stripe=(i,j,p)=>{const d=m.deckY-p[1];return d>.045&&d<.115?RED:d>.135&&d<.150?YELLOW:WHITE;};
      const mesh=scene.mesh(sheet(T,rows,{tint:stripe}),material,scene.hull);mesh.name='beachcat-hull';mesh.castShadow=mesh.receiveShadow=true;
      scene.hullMesh??=mesh;
      for(const end of [0,rows.length-1]){
        const ring=rows[end],mid=[ring[0][0],m.deckY-.05,offset];
        scene.mesh(sheet(T,[ring,ring.map(()=>mid)],{tint:()=>WHITE,flip:!end}),material,scene.hull);
      }
    }
  }
  // Beams, pylons, trampoline and the striker under the mast step.
  function platform(scene){
    const T=scene.T,m=scene.model,mat=scene.materials,y=beamY(m),z=Math.max(...m.hullOffsets),half=z-m.hullBeam*.35;
    mat.alu=scene.mat(ALU,{roughness:.34,metalness:.75});
    for(const x of [FRONT,AFT]){
      scene.cylinder([x,y,-z-.02],[x,y,z+.02],.045,mat.alu,scene.hull).castShadow=true;
      for(const side of m.hullOffsets)scene.cylinder([x,m.deckY,side],[x,y,side],.050,mat.alu,scene.hull);
    }
    for(const side of m.hullOffsets)scene.cylinder([AFT,y-.02,side*.985],[FRONT,y-.02,side*.985],.020,mat.alu,scene.hull);
    const cloth=scene.mat(MESH,{roughness:.95,side:T.DoubleSide,bumpMap:scene.detailTexture('deck'),bumpScale:.002});
    const rows=range(AFT+.04,FRONT-.05,12).map(x=>range(-1,1,14).map(q=>[x,y+.012-.03*(1-q*q)*Math.sin(Math.PI*clamp((x-AFT)/(FRONT-AFT),0,1)),q*half]));
    const net=scene.mesh(sheet(T,rows),cloth,scene.hull);net.name='beachcat-trampoline';net.receiveShadow=net.castShadow=true;
    // Laced along the middle.
    scene.line(range(0,1,24).map((t,i)=>[mix(AFT+.1,FRONT-.1,t),y+.02-.03*Math.sin(Math.PI*t),i&1?.035:-.035]),'#d8d8d0',scene.hull);
    scene.line([[FRONT,y-.04,-.75],[FRONT,y-.24,0],[FRONT,y-.04,.75]],'#aab2b6',scene.hull);
    scene.cylinder([FRONT,y-.24,0],[FRONT,y-.02,0],.016,mat.alu,scene.hull);
  }
  function blade(scene,{root,tip,chord},material,parent){
    const T=scene.T,shape=new T.Shape();
    shape.moveTo(chord*.35,root);shape.lineTo(chord*.20,tip+.12);shape.quadraticCurveTo(0,tip-.02,-chord*.50,tip+.10);shape.lineTo(-chord*.65,root);shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:.022,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:1});
    const mesh=scene.mesh(g,material,parent);mesh.position.z=-.011;mesh.castShadow=true;return mesh;
  }
  // Main and jib: light cloth with coloured panels, the class mark and a number.
  function cloth(scene,jib){
    return scene.sailPaint(1024,1536,q=>{
      const w=1024,h=1536;
      q.fillStyle='#e9ecea';q.fillRect(0,0,w,h);q.canvas.sailTone='#e9ecea';
      const panel=(points,color)=>{q.fillStyle=color;q.beginPath();points.forEach((p,i)=>i?q.lineTo(p[0]*w,(1-p[1])*h):q.moveTo(p[0]*w,(1-p[1])*h));q.closePath();q.fill();};
      const seam=(v,width,color)=>{q.strokeStyle=color;q.lineWidth=width;q.beginPath();q.moveTo(0,(1-v-.012)*h);q.lineTo(w,(1-v)*h);q.stroke();};
      if(jib){
        panel([[0,0],[1,0],[1,.22],[0,.12]],YELLOW);panel([[0,.12],[1,.22],[1,.34],[0,.24]],RED);
        for(const v of [.42,.62,.80])seam(v,8,'rgba(40,52,64,.35)');
      }else{
        panel([[0,0],[1,0],[1,.20],[0,.12]],YELLOW);panel([[0,.12],[1,.20],[1,.30],[0,.22]],RED);panel([[0,.88],[1,.86],[1,1],[0,1]],RED);
        for(const v of BATTENS)seam(v,13,'rgba(40,52,64,.42)');
        q.textAlign='center';q.fillStyle='#1c2b3c';
        q.font='italic 700 120px Arial';scene.markSail(q,'HOBIE',520,h*(1-.70),640);
        q.font='700 250px Arial';scene.markSail(q,'16',520,h*(1-.55),620);
        q.font='700 96px Arial';scene.markSail(q,'DEN 2612',520,h*(1-.40),780);
      }
    });
  }
  const clothOf=(scene,map)=>new scene.T.MeshPhysicalMaterial({map,color:'#f4f6f8',side:scene.T.DoubleSide,roughness:.6,transparent:true,opacity:.95,depthWrite:true,userData:{through:.62}});

  function build(scene){
    const T=scene.T,m=scene.model,mat=scene.materials,top=scene.rig.mastTop,foot=beamY(m)+.05;
    mat.carbon=scene.mat(BLACK,{roughness:.4,metalness:.25});
    hulls(scene);platform(scene);
    // Two rudders with their tiller arms, joined by one bar.
    const plate=scene.mat('#e8e6dc',{roughness:.35,side:T.DoubleSide}),steer=m.waterBlades.rudder,deck=m.deckY;
    scene.yachtRudders=m.hullOffsets.map(z=>{const pivot=new T.Group();pivot.position.set(m.rudderX,deck,z);scene.hull.add(pivot);
      blade(scene,{root:steer.root-deck+.08,tip:steer.tip-deck,chord:steer.chord},plate,pivot);
      scene.cylinder([0,-.30,0],[0,.10,0],.022,mat.carbon,pivot);scene.cylinder([0,.09,0],[.55,.16,0],.016,mat.alu,pivot);return pivot;});
    scene.rudder=scene.yachtRudders[0];
    scene.tillerBar=scene.cylinder([0,0,0],[1,0,0],.014,mat.alu,scene.hull);
    scene.racerTillerExtension=scene.cylinder([0,0,0],[1,0,0],.011,mat.carbon,scene.hull);scene.racerTillerExtension.name='beachcat-tiller-extension';
    // The mast, an oval section that turns with the boom, and the boom.
    scene.mast=[];for(let i=0;i<14;i++){const part=scene.cylinder([0,i,0],[0,i+1,0],mix(.042,.030,i/13),mat.alu,scene.hull,mix(.042,.030,(i+1)/14));part.castShadow=true;scene.mast.push(part);}
    scene.boomPivot=new T.Group();scene.boomPivot.position.set(scene.mastX,scene.rig.boomY,0);scene.hull.add(scene.boomPivot);
    scene.boom=scene.cylinder([-.03,-.035,0],[-scene.rig.boomLength,-.035,0],.032,mat.alu,scene.boomPivot);scene.boom.castShadow=true;
    scene.sailView=new global.SailView(scene);
    scene.sailRows=34;scene.sailCols=22;scene.sailMesh=scene.makeSailGrid(34,22,clothOf(scene,cloth(scene,false)));scene.jibMesh=scene.makeSailGrid(26,16,clothOf(scene,cloth(scene,true)));
    const points=n=>Array.from({length:n},()=>[0,0,0]);
    scene.sailEdge=scene.line(points(67),'#40505f',scene.hull,.7);scene.jibEdge=scene.line(points(59),'#40505f',scene.hull,.7);
    scene.mainBattens=BATTENS.map(v=>({v,line:scene.line(points(17),'#3b444a',scene.hull,.8)}));
    scene.telltales=[];for(const jib of [false,true])for(const v of [.35,.66])for(const side of [-1,1])scene.telltales.push({jib,v,side,line:scene.line(points(9),side<0?'#d94a35':'#1f9d6b',scene.hull)});
    // Standing rigging: the forestay ends in a bridle to the two bows.
    scene.forestay=scene.line(points(2),'#4a565b',scene.hull);scene.bridle=scene.line(points(3),'#4a565b',scene.hull);
    scene.shrouds=[-1,1].map(()=>scene.line(points(2),'#5d686d',scene.hull));
    scene.mainSheet=scene.line(points(2),RED,scene.hull);scene.sheetTail=scene.line(points(3),RED,scene.hull);
    scene.jibSheets=[-1,1].map(()=>scene.line(points(3),'#2f6fa8',scene.hull));
    scene.spinnakerLines=[];
    scene.buildSailor();scene.person.torso.material.color.set('#e8b021');
    const helm=scene.person,group=scene.sailor;scene.buildSailor();scene.person.torso.material.color.set('#2c5d8f');scene.racingCrew=[{person:scene.person,index:1}];scene.person=helm;scene.sailor=group;
    scene.trapezeLines=[0,1].map(()=>{const line=scene.line(points(2),'#c9d0d0',scene.hull,.95);line.visible=false;return line;});
    scene.rightingLines=[0,1].map(()=>{const line=scene.line(points(4),'#d9462f',scene.hull,.95);line.visible=false;return line;});
    return foot;
  }

  function update(scene,s,env,dt){
    const m=scene.model,V=(x,y,z)=>scene.V(x,y,z),top=scene.rig.mastTop,foot=beamY(m)+.05,apart=Math.max(...m.hullOffsets);
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const cloth=scene.clothView(false);scene.clothStep=dt;
    if(cloth){cloth.read(s,env,dt);cloth.swing(scene.boomPivot);}else scene.boomPivot.rotation.set(0,s.boom,0);
    for(const r of scene.yachtRudders)r.rotation.y=s.rudder;
    const mast=y=>scene.foilerMastPoint(y,s),n=scene.mast.length;
    for(let i=0;i<n;i++){const part=scene.mast[i];scene.rod(part,mast(foot+(top-foot)*i/n),mast(foot+(top-foot)*(i+1)/n));part.rotateY(s.boom*.85);part.scale.x=1.9;}
    const jibUp=(s.sail?.jib?.area??m.jibArea)>.005;scene.jibMesh.visible=scene.jibEdge.visible=jibUp;
    scene.updateSailGrid(scene.sailMesh,s,false);if(jibUp)scene.updateSailGrid(scene.jibMesh,s,true);
    if(cloth){
      cloth.outline(scene.sailEdge);if(jibUp)scene.clothView(true).outline(scene.jibEdge);
      for(const b of scene.mainBattens){const p=b.line.geometry.attributes.position;for(let i=0;i<17;i++){const q=cloth.at(.02+.97*i/16,b.v);p.setXYZ(i,q.x,q.y,q.z+.006);}p.needsUpdate=true;}
    }else{
      for(const [line,jib] of [[scene.sailEdge,false],[scene.jibEdge,true]]){
        if(jib&&!jibUp)continue;const p=line.geometry.attributes.position,count=p.count,half=Math.ceil(count/2);
        for(let i=0;i<count;i++){const u=i<half?1:0,v=i<half?i/(half-1):(count-1-i)/(count-half-1),q=jib?scene.jibFoilerPoint(u,v,s):scene.mainFoilerPoint(u,v,s);p.setXYZ(i,q.x,q.y,q.z);}
        p.needsUpdate=true;
      }
      for(const b of scene.mainBattens){const p=b.line.geometry.attributes.position,row=scene.mainFoilerRow(b.v,s);for(let i=0;i<17;i++){const q=scene.sailRowPoint(row,.02+.97*i/16,0);p.setXYZ(i,q.x,q.y,q.z+.006);}p.needsUpdate=true;}
    }
    const hound=mast(top*HOUND),bow=m.hullSections.at(-1)[0]-.35,tack=scene.jibFoilerPoint(0,0,s,true);
    scene.updateLine(scene.forestay,[tack,scene.jibFoilerPoint(0,1,s,true)]);
    scene.updateLine(scene.bridle,[V(bow,B().deckAt(m,bow)+.02,-apart),tack,V(bow,B().deckAt(m,bow)+.02,apart)]);
    [-1,1].forEach((side,i)=>scene.updateLine(scene.shrouds[i],[V(.20,m.deckY+.05,side*(apart+.12)),hound]));
    const co=Math.cos(s.boom),si=Math.sin(s.boom),along=cloth?(d,y=0)=>cloth.boomAt(d,.035-y):(d,y=0)=>V(scene.mastX-co*d,scene.rig.boomY-.035+y,si*d);
    const block=V(AFT,beamY(m)+.08,0);
    scene.updateLine(scene.mainSheet,[along(scene.rig.boomLength*.94,-.03),block]);
    const clew=jibUp?scene.jibFoilerPoint(1,0,s):null;
    scene.jibSheets.forEach((line,i)=>{const side=i?1:-1;line.visible=jibUp;if(jibUp)scene.updateLine(line,[clew,V(.95,beamY(m)+.1,side*.55),V(.20,beamY(m)+.05,side*.35)]);});
    for(const t of scene.telltales){t.line.visible=!t.jib||jibUp;if(!t.line.visible)continue;scene.updateTelltale(t,t.jib?scene.jibFoilerPoint(.26,t.v,s):scene.mainFoilerPoint(.26,t.v,s),s,.26);}
    // The tiller bar lies between the two arms.
    const a=s.rudder,tip=z=>V(m.rudderX+.55*Math.cos(a),m.deckY+.16,z-.55*Math.sin(a));
    scene.rod(scene.tillerBar,tip(-apart),tip(apart));
    const own=s.crewJoints,body=own?.members?.length===2?own:B().crewPoseAt(s),helm=scene.animatedCrewPose(body.members[0],s,0),crew=scene.animatedCrewPose(body.members[1],s,1);
    const end=tip(clamp(helm.pelvis.z,-apart*.55,apart*.55)),afloat=!s.capsized&&!s.recovering;
    scene.racerTillerExtension.visible=afloat;
    if(afloat)scene.rod(scene.racerTillerExtension,end,scene.grasp(helm,[end])[0]);
    scene.posePerson(scene.person,helm);scene.posePerson(scene.racingCrew[0].person,crew);
    const people=[scene.person,scene.racingCrew[0].person];
    scene.trapezeLines.forEach((line,i)=>{
      const wire=body.members[i].wire??0;line.visible=afloat&&wire>.02;if(!line.visible)return;
      line.material.opacity=.95*clamp(wire*4,0,1);line.material.transparent=true;
      scene.updateLine(line,[hound.clone().add(V(-.03,-.06+.05*i,0)),people[i].harness.position]);});
    // Standing on the lower hull, each leans back on a line from the high one.
    const right=s.crewRight??0;
    scene.rightingLines.forEach((line,i)=>{
      line.visible=!afloat&&right>1.7&&right<3.6;if(!line.visible)return;
      const [p,q]=people[i].hands.map(h=>h.position),side=Math.sign(p.z+q.z)||1,edge=V((p.x+q.x)/2,m.wings.low+.03,side*m.wings.outer);
      const [near,far]=p.distanceTo(edge)<q.distanceTo(edge)?[p,q]:[q,p];scene.updateLine(line,[edge,near,far,far.clone().add(V(0,-.06*side*Math.sin(s.heel),side*.30*Math.cos(s.heel)))]);});
    const hand=people[0].hands[1].position,turn=hand.clone().lerp(block,.5);turn.y-=.10;
    scene.updateLine(scene.sheetTail,[block,turn,hand]);scene.sheetTail.visible=afloat;
    scene.visibleCrewCG=body.cg;scene.visibleCrewPose=body;scene.updateWaterMask(s,env);
  }

  // Fittings that never move.
  function fittings(kit,metal,scene){
    const T=scene.T,m=scene.model,y=beamY(m),z=Math.max(...m.hullOffsets),half=z-m.hullBeam*.35,deck=x=>B().deckAt(m,x),top=x=>deck(x)+.043;
    const {pipe,plank,loft}=global.TackCraftKit,{cleat,discs}=global.TackBoatParts,{block,eye}=global.TackRigParts;
    const STRAP='#3a4248',TRIM='#8d979c';
    for(const side of m.hullOffsets){
      // Rounded castings where the beams end and where the pylons enter the hull.
      for(const x of [FRONT,AFT]){
        const out=Math.sign(side);
        metal.ball(x,y,out*(z+.03),.052,.052,.038,ALU,10);
        loft(kit,[[0,.092,.078],[.018,.092,.078],[.055,.064,.058],[.056,.01,.01]].map(([v,a,b])=>({x,y:top(x)-.012+v,z:side,a,b,p:3})),TRIM,{sides:12,cap:false});
      }
      // A round inspection hatch on each deck, ringed and with its two grips.
      discs(kit,1.02,top(1.02)+.006,side,[[.095,BLACK],[.078,'#dcdcd4',.007],[.012,BLACK,.01]],{axis:'y',way:1,sides:16});
      kit.box(1.02,top(1.02)+.02,side,.10,.006,.014,TRIM);
      // Tang for the bridle at the bow, a drain plug and the gudgeons aft.
      const bow=m.hullSections.at(-1)[0]-.35,stern=m.hullSections[0][0];
      metal.box(bow,deck(bow)+.04,side,.07,.035,.010,ALU);
      discs(kit,stern-.004,deck(stern)-.12,side,[[.024,TRIM],[.013,BLACK,.007]],{sides:10});
      for(const v of [-.04,-.18])metal.box(m.rudderX+.03,deck(stern)+v,side,.07,.02,.05,ALU);
      // A dark sealing strip where the deck meets the hull's side.
      const xs=range(stern+.04,m.hullSections.at(-1)[0]-.12,18);
      for(const e of [-1,1])pipe(kit,xs.map(x=>[x,deck(x)+.003,side+e*B().halfBeamAt(m,x)*.985]),.007,TRIM,{steps:0,sides:4,caps:false});
    }
    for(const side of [-1,1]){
      // Shroud chainplates with their adjuster holes.
      metal.box(.20,m.deckY+.05,side*(z+.12),.07,.03,.012,ALU);
      metal.rod([.20,m.deckY+.06,side*(z+.12)],[.20,m.deckY+.20,side*(z+.115)],.009,ALU,5);
      // Jib sheet cleats and blocks on the front beam.
      block(kit,.95,y+.075,side*.55,BLACK,{axis:'x'});
      cleat(metal,FRONT,y+.040,side*.30,ALU,{size:.85});
      // Padded toe straps along the trampoline, held down at each end.
      pipe(kit,[[AFT+.05,y+.02,side*.30],[AFT+.30,y+.07,side*.34],[-.40,y+.07,side*.34],[-.15,y+.02,side*.30]],.022,BLACK,{round:.12,sides:6,steps:3});
      for(const x of [AFT+.05,-.15])kit.box(x,y+.02,side*.31,.06,.012,.09,STRAP);
      // The side lacing: a tube along each edge of the cloth and grommets in it.
      pipe(metal,[[AFT+.04,y+.008,side*half],[FRONT-.05,y+.008,side*half]],.016,ALU,{steps:0,sides:6,caps:false});
      pipe(kit,range(0,1,20).map((t,i)=>[mix(AFT+.1,FRONT-.1,t),y+.026,side*(half-(i&1?.075:.01))]),.0045,'#d8d8d0',{steps:0,sides:3,caps:false});
      // A sheet pocket sewn to the cloth at each side of the mast.
      plank(kit,.22,y+.028,side*.55,.34,.035,.24,STRAP,{p:4,e:.015,sides:16});
      kit.box(.22,y+.048,side*.55,.28,.006,.014,BLACK);
    }
    // Grommets along the middle lacing.
    for(let i=0;i<12;i++){const t=(i+.5)/12;for(const side of [-1,1])kit.drum(mix(AFT+.1,FRONT-.1,t),y+.016-.03*Math.sin(Math.PI*t),side*.055,.014,.006,TRIM,.014,6);}
    // The rear track with the mainsheet car, its block and cam cleat.
    metal.tube(range(-1,1,8).map(q=>[AFT-.02,y+.055,q*.85]),.012,ALU,6);
    for(const q of [-.87,.87])kit.box(AFT-.02,y+.055,q,.05,.035,.035,BLACK);
    plank(kit,AFT-.02,y+.072,0,.10,.032,.15,BLACK,{sides:14});
    block(kit,AFT,y+.125,0,BLACK,{r:.045});block(kit,AFT+.09,y+.085,0,BLACK,{r:.026,sheave:'#c4332b'});
    for(const side of [-1,1])kit.box(AFT+.15,y+.062,side*.035,.05,.03,.026,TRIM);
    // Mast step ball and rotator arm, and the lines coiled on the cloth.
    metal.ball(m.mastX,y+.055,0,.045,.045,.045,ALU,10);
    kit.drum(m.mastX,y+.025,0,.085,.03,BLACK,.07,14);
    metal.rod([m.mastX,y+.11,0],[m.mastX-.24,y+.11,0],.012,ALU,6);
    kit.coil(-.05,y+.012,-.62,.11,'#2f6fa8',3);
    pipe(kit,[[-.05,y+.02,-.51],[.20,y+.03,-.45],[.34,y+.02,-.30],[FRONT-.04,y+.05,-.30]],.005,'#2f6fa8',{round:.1,sides:4,caps:false,steps:3});
    // The righting line, lying along the front beam.
    pipe(kit,[[FRONT+.04,y+.04,-.45],[FRONT+.06,y+.01,-.15],[FRONT+.05,y+.02,.20],[FRONT+.04,y+.04,.45]],.011,'#d9462f',{round:.1,sides:5,caps:false,steps:3});
    return {strut:.012,vaneSize:.5,vaneAt:[m.mastX,m.mastTop+.12,0],ropes:[['mainSheet',.0045,RED],['sheetTail',.0045,RED],['shrouds',.0032,'#7c878b'],['bridle',.0032,'#7c878b'],['forestay',.0032,'#7c878b'],['jibSheets',.0040,'#2f6fa8'],['trapezeLines',.0032,'#c4cccd']]};
  }

  global.TackBeachcat={build,update,fittings};
})(globalThis);
