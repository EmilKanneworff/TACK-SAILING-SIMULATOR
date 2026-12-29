/* Minijet 22, drawn over the lines the simulation sails on: a small welded
   aluminium jet boat with flat panels and hard chines, a raked pointed stem,
   a flat foredeck with rails, an angular framed windscreen, two seats side by
   side and a long engine hatch over the pump. Below the water she is the hull the
   physics floats; her shapes above it follow photographs of a ten-foot boat of
   that kind. She carries no maker's marks. Nozzle,
   bucket, wheel and driver follow the simulation. */
(function(global){
  'use strict';
  const {soft,pipe,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const STEEL='#c4ccce',DARK='#0d0f10';
  const lines=()=>global.PowerboatLines.LINES.minijet,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // A monotone line through a few points, as the simulation draws its own.
  const fair=points=>global.PowerboatLines.line(points);
  // The gunwale in plan and the sheer, which falls away over the stern.
  const GUNWALE=fair([[-1.469,.65],[-.76,.71],[0,.71],[.42,.675],[.85,.55],[1.22,.34],[1.581,.018]]);
  const SHEER=fair([[-1.469,.39],[-1.15,.52],[-.5,.535],[.35,.55],[1.0,.575],[1.581,.60]]);
  // The driver sits to starboard (+z) beside the other seat, wheel before him.
  const SEAT_X=-.30,SEAT_Z=.24,FEET=.41;
  const WELL={aft:-.70,fore:.42,half:.55,floor:.05},WHEEL={x:.12,y:.60,z:SEAT_Z,r:.16,tilt:.9},COLUMN=[.46,.52];
  const C={bottom:'#9aa1a4',chine:'#e6e9ea',side:'#b4babd',top:'#d9dddf',deck:'#a7adb0',floor:'#596064',face:'#2a2f32',
    frame:'#737b80',mat:'#655d52',groove:'#38332d',seat:'#23272a',seatEdge:'#3b4145'};
  // Strips between rows of points of the same length, on both sides.
  function surface(kit,rows,color,{flip=false,colors=null}={}){
    const T=kit.T,n=rows[0].length;
    for(const side of [-1,1])for(let j=0;j<n-1;j++){
      const position=[],index=[];
      rows.forEach(r=>{for(const q of [r[j],r[j+1]])position.push(q[0],q[1],q[2]*side);});
      for(let i=0;i<rows.length-1;i++){const a=i*2;if((side>0)!==flip)index.push(a,a+2,a+1,a+1,a+2,a+3);else index.push(a,a+1,a+2,a+1,a+3,a+2);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,colors?colors(j):color);
    }
  }
  // Outside of the hull, a flat panel between each pair of points: V bottom,
  // chine flat, side, the angled top strake. The bottom is what the simulation
  // floats on; forward, above the water, it is cut to a raked straight stem.
  const RAKE=1.05;
  function section(x){
    const L=lines(),s=SHEER(x),w=L.chineZ(x),g=Math.max(w+.01,GUNWALE(x));
    const rise=x>RAKE?mix(L.keel(RAKE),SHEER(L.stem)-.02,(x-RAKE)/(L.stem-RAKE)):-1;
    const k=Math.min(s,Math.max(L.keel(x),rise)),c=Math.min(s,Math.max(L.chineY(x),k)),flat=Math.min(s,c+.025);
    return [[x,k,0],[x,c,w],[x,flat,Math.min(g,w+.026)],[x,Math.max(flat,s-.13),g],[x,s,Math.max(.012,g-.065)]];
  }
  // The inner edge of the gunwale, and the low ridge along the foredeck.
  const edge=x=>Math.max(.012,GUNWALE(x)-.065);
  const ridge=x=>SHEER(x)+.075*(1-smooth(1.12,1.58,x));
  const foreAt=(x,t)=>mix(ridge(x),SHEER(x),t);
  function shell(kit){
    const L=lines(),xs=[...range(L.transom,1.05,34),...range(1.085,L.stem-.004,13)],rows=xs.map(section);
    surface(kit,rows,C.side,{colors:j=>[C.bottom,C.chine,C.side,C.top][j]});
    // The transom and the closed tip of the stem, one flat plate each.
    for(const [x,flip] of [[L.transom,true],[xs.at(-1),false]]){const e=section(x);
      for(const side of [-1,1])for(let j=0;j<e.length-1;j++){const a=e[j],b=e[j+1],q=[[x,a[1],0],[x,b[1],0],[x,b[1],b[2]*side],[x,a[1],a[2]*side]];
        kit.quad(...((side>0)===flip?q.reverse():q),C.side);}}
    // The welded bead along the knuckle and the capping on the gunwale.
    for(const side of [-1,1]){
      pipe(kit,xs.map(x=>{const q=section(x)[3];return [q[0],q[1],q[2]*side];}),.010,C.chine,{round:.01,sides:6});
      pipe(kit,xs.map(x=>{const q=section(x)[4];return [q[0],q[1]+.003,q[2]*side];}),.016,C.top,{round:.01,sides:6});}
  }
  // Flat plates: the aft deck, the side decks, the ridged foredeck and the well.
  function deck(kit){
    const L=lines();
    const flat=(xs,z0,z1,y,color)=>surface(kit,xs.map(x=>[[x,y(x,0),z0(x)],[x,y(x,1),z1(x)]]),color,{flip:true});
    flat(range(L.transom,WELL.aft,8),()=>0,edge,x=>SHEER(x),C.deck);
    flat(range(WELL.aft,WELL.fore,10),()=>WELL.half,edge,x=>SHEER(x),C.deck);
    flat(range(WELL.fore,L.stem-.003,18),()=>0,edge,(x,t)=>foreAt(x,t),C.deck);
    // The engine hatch: a raised lid with two latches.
    const x0=-1.36,x1=-.80,a=Math.atan2(SHEER(x1)-SHEER(x0),x1-x0),x=(x0+x1)/2,y=(SHEER(x0)+SHEER(x1))/2;
    kit.box(x,y+.02,0,x1-x0,.036,.88,C.top,0,0,a);
    for(const s of [-1,1])kit.box(x-.18,y+.043,s*.32,.06,.016,.035,C.face,0,0,a);
    // The bulkheads at both ends of the well, and its sides and floor.
    const dash=WELL.fore,knee=dash+.14;
    for(const side of [-1,1]){
      const z=WELL.half*side,q=[[dash,ridge(dash),0],[knee,WELL.floor,0],[knee,WELL.floor,z],[dash,foreAt(dash,WELL.half/edge(dash)),z]];
      kit.quad(...(side>0?q.reverse():q),C.face);
      const b=[[WELL.aft,SHEER(WELL.aft),0],[WELL.aft,WELL.floor,0],[WELL.aft,WELL.floor,z],[WELL.aft,SHEER(WELL.aft),z]];
      kit.quad(...(side>0?b:b.reverse()),C.floor);
    }
    // The walls run on under the foredeck to where the slanted dash meets the floor.
    const xs=range(WELL.aft,knee,12);
    surface(kit,xs.map(x=>[[x,WELL.floor,WELL.half-.015],[x,SHEER(x),WELL.half]]),C.floor,{flip:true});
    surface(kit,range(WELL.aft,knee,12).map(x=>[[x,WELL.floor,0],[x,WELL.floor,WELL.half-.015]]),C.floor,{flip:true});
  }
  // The grooved non-slip mat on the foredeck, and the bow and stern rails.
  function trim(kit,metal){
    const at=(x,t,up=.004)=>[x,foreAt(x,t)+up,edge(x)*t];
    for(const side of [-1,1]){
      const xs=range(.76,1.40,12),t=side*.82;
      for(let i=0;i<xs.length-1;i++){const q=[at(xs[i],0),at(xs[i],t),at(xs[i+1],t),at(xs[i+1],0)];
        kit.quad(...(side>0?q:q.reverse()),C.mat);}
      for(const u of [.2,.4,.6])pipe(kit,xs.map(x=>at(x,side*u,.006)),.0022,C.groove,{round:.01,sides:4,caps:false});
      const rail=(x0,x1,y)=>pipe(metal,[[x0,y(x0),side*(edge(x0)-.018)],[x0+.04,y(x0)+.075,side*(edge(x0+.04)-.018)],
        [x1-.04,y(x1)+.075,side*(edge(x1-.04)-.018)],[x1,y(x1),side*(edge(x1)-.018)]],.015,STEEL,{round:.045,sides:6});
      rail(.74,1.24,SHEER);rail(-1.40,-1.0,SHEER);
    }
    // A bow eye on the stem and two lifting eyes on the transom.
    metal.box(1.43,SHEER(1.43)-.21,0,.06,.05,.04,STEEL);
    for(const s of [-1,1])metal.box(lines().transom-.016,.16,s*.41,.02,.09,.045,STEEL);
  }
  // The angular windscreen: a middle pane, two corner panes and a side window
  // each way that runs aft to a point on the side deck, all in grey frames.
  function screen(scene,frame){
    const T=scene.T,position=[];
    const base=x=>SHEER(x)+.008;
    for(const s of [-1,1]){
      const a=[.72,ridge(.72)+.008,0],b=[.72,foreAt(.72,.26/edge(.72))+.008,s*.26],c=[.50,base(.50)+.018,s*(WELL.half+.015)],d=[-.25,base(-.25),s*(WELL.half+.038)];
      const e=[.47,.95,0],f=[.47,.95,s*.235],g=[.32,.905,s*.44],h=[.11,base(.11),s*(WELL.half+.027)],i=[.17,.80,s*.482];
      for(const p of [[a,b,f],[a,f,e],[b,c,g],[b,g,f],[c,h,i],[c,i,g],[h,d,i]])position.push(...p.flat());
      for(const line of [[a,b,c,h,d],[e,f,g,i,d],[b,f],[c,g],[h,i]])pipe(frame,line,.018,C.frame,{round:.018,sides:6});
    }
    const glass=new T.BufferGeometry();glass.setAttribute('position',new T.Float32BufferAttribute(position,3));glass.computeVertexNormals();
    const m=new T.Mesh(glass,new T.MeshPhysicalMaterial({color:'#8fb4c4',roughness:.04,metalness:.1,transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false}));
    m.name='minijet-screen';m.renderOrder=2;scene.hull.add(m);
  }
  // Two seats side by side, each on its own pedestal on the floor of the well.
  function seat(kit){
    for(const s of [-1,1]){const z=s*SEAT_Z;
      soft(kit,SEAT_X,WELL.floor+.05,z,.22,.10,.22,C.seatEdge,{r:.02});
      soft(kit,SEAT_X,WELL.floor+.15,z,.42,.11,.40,C.seat,{r:.04});
      soft(kit,SEAT_X-.25,WELL.floor+.45,z,.11,.54,.40,C.seat,{r:.05,rz:.22});
      for(const e of [-1,1])soft(kit,SEAT_X-.21,WELL.floor+.42,z+e*.185,.13,.40,.05,C.seatEdge,{r:.02,rz:.22});
    }
  }
  // Wheel on a column out of the dash.
  function wheel(scene,metal){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T),group=new T.Group(),turn=new T.Group();
    group.position.set(WHEEL.x+.10,WHEEL.y-.06,WHEEL.z);group.rotation.z=WHEEL.tilt-Math.PI/2;turn.position.set(0,.09,0);group.add(turn);
    k.place(new T.TorusGeometry(WHEEL.r,.016,8,32),DARK,0,0,0,Math.PI/2,0,0);
    for(const a of [0,Math.PI*2/3,Math.PI*4/3])k.rod([0,0,0],[Math.cos(a)*WHEEL.r*.92,0,Math.sin(a)*WHEEL.r*.92],.010,'#2a2f32',6);
    k.drum(0,0,0,.035,.03,'#2a2f32');
    const rim=k.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.55,envMapIntensity:.4}));turn.add(rim);
    metal.rod([COLUMN[0],COLUMN[1],WHEEL.z],[WHEEL.x+.10,WHEEL.y-.06,WHEEL.z],.022,'#2a2f32',8);
    scene.hull.add(group);return {group,turn};
  }
  /* The nozzle out of the transom: a ring on a ball, and the bucket over it. */
  function drive(scene,metal){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,p=scene.model.propulsion.nozzle,k=new Kit(T),b=new Kit(T);
    metal.drum(lines().transom-.03,p.y,0,.105,.06,'#2b3033');
    const steer=new T.Group();steer.position.set(p.x+.03,p.y,0);steer.scale.setScalar(1.6);
    k.place(new T.CylinderGeometry(.038,.050,.12,16,1,true),'#2b3033',-.06,0,0,0,0,Math.PI/2);k.place(new T.TorusGeometry(.038,.006,6,16),STEEL,-.12,0,0,0,Math.PI/2,0);
    const bucket=new T.Group();bucket.position.set(-.03,.06,0);
    b.place(new T.CylinderGeometry(.065,.065,.06,14,1,true,-1.3,2.6),'#2b3033',-.12,-.06,0,0,0,Math.PI/2);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.3,envMapIntensity:.6,side:T.DoubleSide});
    steer.add(k.build(paint),bucket);bucket.add(b.build(paint));scene.hull.add(steer);steer.name='minijet-nozzle';
    return {steer,bucket};
  }
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,kit=new Kit(T);
    // Bare brushed aluminium; the mat is dull.
    const alloy=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.30,metalness:.88,clearcoat:.2,clearcoatRoughness:.3,envMapIntensity:1.25,side:T.DoubleSide});
    shell(kit);deck(kit);
    scene.deckMaterial=alloy;scene.hullMesh=kit.build(alloy);scene.hullMesh.name='minijet-hull';scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;scene.hull.add(scene.hullMesh);
    scene.laserHullSurfaces=[scene.hullMesh];
    const metal=new Kit(T),mats=new Kit(T),bars=wheel(scene,metal),jet=drive(scene,metal);
    trim(mats,metal);screen(scene,metal);
    scene.hull.add(mats.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide})));
    const fixed=metal.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.4,envMapIntensity:.6}));scene.hull.add(fixed);
    scene.rudder=jet.steer;
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const effects=new global.TackFastWater(scene);
    scene.craft={bars,jet,person,ride:new Ride(),effects,helm:0,time:null,bucket:null,top:.7,grips:grips(scene),lit:{motor:[jet.steer],bridge:[bars.turn]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(scene){
    const n=scene.model.propulsion.nozzle,list=[{part:'bridge',a:[WHEEL.x,WHEEL.y-.05,WHEEL.z-.13],b:[WHEEL.x,WHEEL.y+.05,WHEEL.z+.13],r:.14},{part:'motor',a:[n.x-.16,n.y-.06,0],b:[n.x+.05,n.y+.06,0],r:.16},{part:'moor',a:[1.40,.57,0],b:[1.581,.62,0],r:.14}];
    return ()=>list;
  }
  // Seated low, legs out under the cover, both hands on the wheel. Thrown out,
  // the driver treads water beside her, then climbs back over the side.
  function pose(scene,f,s,m){
    const T=scene.T,ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull,.6),r=m.rider||{on:true};
    const sink=Math.min(0,ride.sink)*.25,pelvis={x:SEAT_X-.02+up.x*.12,y:WELL.floor+.25+sink,z:SEAT_Z+up.z*.05};
    f.bars.group.updateMatrix();f.bars.turn.updateMatrix();
    const at=(x,z)=>{const v=new T.Vector3(x,0,z).applyMatrix4(f.bars.turn.matrix).applyMatrix4(f.bars.group.matrix);return {x:v.x,y:v.y,z:v.z};};
    const hands=[at(.0,WHEEL.r*.92),at(.0,-WHEEL.r*.92)],feet=[{x:FEET,y:WELL.floor+.06,z:SEAT_Z+.12},{x:FEET,y:WELL.floor+.06,z:SEAT_Z-.12}];
    const glance=clamp((s.omega??0)*.4,-.4,.4);
    let q=body({pelvis,up:{x:up.x-.30,y:up.y,z:up.z},feet,hands,bow:.05,lookDown:.04,lookYaw:glance,knee:{x:.3,y:1,z:0},elbow:{x:-.3,y:-.7,z:0},spread:.16});
    if(!r.on){
      // Beside her in the water, upright in the life jacket.
      const away=r.away||0,side=r.side||1,back=global.SailingJet?.BACK??4.6,climb=smooth(back*.75,back,away),x=mix(-.3,SEAT_X,climb),z=mix(side*1.25,SEAT_Z,climb),y=mix(-.30,WELL.floor+.25,climb)+.02*Math.sin(s.time*3);
      q=body({pelvis:{x,y,z},up:{x:0,y:1,z:-side*.2*climb},feet:[{x:x+.05,y:y-.80*(1-climb)+(.0),z:z+.14},{x:x-.05,y:y-.78*(1-climb),z:z-.14}],hands:[{x:x+.25,y:y+.25,z:z+.35},{x:x+.25,y:y+.25,z:z-.35}],bow:0,lookDown:0,lookYaw:-side*.6*(1-climb)});
    }
    q.knuckles=[{x:0,y:1,z:0},{x:0,y:1,z:0}];f.pose=q;scene.posePerson(f.person,q);
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=(s.rudder||0)/c.rudderMax;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.05)):helm;
    const bucket=m.bucket??1;f.bucket=dt&&f.bucket!=null?f.bucket+(bucket-f.bucket)*(1-Math.exp(-dt/.06)):bucket;
    // Two and a half turns lock to lock would hide the hands; half a turn reads.
    f.bars.turn.rotation.y=-f.helm*1.6;f.jet.steer.rotation.y=s.rudder||0;
    f.jet.bucket.rotation.z=-1.2*clamp((1-f.bucket)/2,0,1);
    global.TackShake.hull('minijet',scene,s,Math.abs(m.engines?.[0]?.rpm||0));
    pose(scene,f,s,m);
    // Seen from the seat, the camera is where the head is.
    const p=f.person,inside=scene.cameraMode===2&&m.rider?.on!==false;for(const part of [p.head,p.cap,p.brim,p.glasses])if(part)part.visible=!inside;
    f.effects.update(scene,s,dt,env);
  }
  function fittings(kit,metal,scene){
    seat(kit);
    return {vane:false,vaneAt:[-1,.5,0],vaneSize:.01};
  }
  global.TackMinijet={build,update,fittings,WHEEL,LOOK:'scout',LOOKS:['scout']};
})(globalThis);
