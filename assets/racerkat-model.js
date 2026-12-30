/* Racerkat 40, drawn over the lines the simulation floats on: two narrow
   sponsons with sharp noses, a wing deck between them that starts a little aft
   of the bows, an open cockpit far aft behind a low wrap-round screen, two
   fairings behind the heads, louvred engine covers and two surface drives out
   behind the transom. Red with white flashes and a dark centre deck; the
   shapes are from photographs of offshore catamarans of about 40 feet, the
   name and colours are her own. Wheel, levers, drives and driver follow the
   simulation. */
(function(global){
  'use strict';
  const {soft,pipe,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const RED='#b3141c',DARKRED='#7e0d13',WHITE='#eef0ec',CARBON='#1c1f23',BOTTOM='#d9dbd8',SEAT='#26292e',PIPING='#c7ccd0',CHROME='#d5dcde',DRIVE='#2a2f33',GLASS='#10151a',DARK='#101315';
  const data=()=>global.SailingRacerkat,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // The cockpit and the engine covers, and the driver's place to starboard.
  const WELL={aft:-4.55,fore:-2.05,half:.98,floor:.40};
  const HELM={x:-3.05,z:.46,wheel:[-2.47,.82,.46],lever:[-2.52,.72,.02]};
  const DRIVE_AT={x:-6.10,y:-.20};
  // The top of the deck: all but flat, with a long low swell towards the cockpit.
  const swell=(x,z)=>.15*smooth(5.2,-1.6,x)*(1-smooth(.5,1.7,Math.abs(z)));
  const top=(x,z)=>data().LINES.sheer.y(x)+swell(x,z);
  // Where the wing deck ends forward, at this distance from the middle.
  const nose=z=>3.35+1.35*clamp(Math.abs(z)/data().HULLS,0,1)**2;

  // A grid of points made into one surface, with its own colour for each cell.
  function grid(kit,rows,color){
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<rows[i].length-1;j++){
      const q=[rows[i][j],rows[i+1][j],rows[i+1][j+1],rows[i][j+1]],c=color(i,j);
      if(c)kit.quad(q[0],q[1],q[2],q[3],c);
    }
  }
  // Both sponsons: V-bottom, chine, side with its white flash, deck edge, and
  // the flat transom that closes each.
  function sponsons(kit){
    const {LINES:L,HULLS}=data(),xs=[...range(L.transom,2.6,18),...range(3.0,L.stem-.002,16)];
    // The flash rises from low aft to the deck edge at the bow.
    const section=x=>{
      const k=L.keel(x),cy=L.chineY(x),cz=L.chineZ(x),sy=L.side.y(x),sz=Math.max(cz+.008,L.side.z(x)),hy=L.sheer.y(x),hz=L.sheer.z(x);
      const low=mix(.10,.80,smooth(-5,5.6,x)),up=u=>[mix(cy,sy,u),mix(cz,sz,Math.sin(u*Math.PI/2))];
      return [[k,0],[mix(k,cy,.5),cz*.5],[cy,cz],up(clamp(low-.34,.04,1)),up(clamp(low,.08,1)),up(Math.max(.94,low)),[hy,hz]];
    };
    const PAINT=[BOTTOM,BOTTOM,CARBON,WHITE,RED,DARKRED];
    for(const hull of [-HULLS,HULLS])for(const side of [-1,1]){
      const rows=xs.map(x=>section(x).map(([y,z])=>[x,y,hull+side*z]));
      grid(kit,rows,(i,j)=>PAINT[j]);
      // The deck of the sponson, from its edge to its middle.
      grid(kit,xs.map(x=>[0,.5,1].map(t=>{const z=hull+side*L.sheer.z(x)*(1-t);return [x,top(x,z),z];})),()=>side*Math.sign(hull)>0?RED:DARKRED);
      const x=L.transom,edge=section(x);
      for(let j=0;j<edge.length-1;j++){const [a,b]=[edge[j],edge[j+1]];kit.quad([x,a[0],hull],[x,b[0],hull],[x,b[0],hull+side*b[1]],[x,a[0],hull+side*a[1]],j<2?BOTTOM:RED);}
    }
  }
  // The wing deck over the tunnel: its top with the cockpit cut out of it, its
  // underside, the rounded leading edge and the after end.
  function wing(kit){
    const {HULLS,TUNNEL_ROOF:ROOF,LINES:L}=data(),zs=[-HULLS,-WELL.half,-.62,-.30,0,.30,.62,WELL.half,HULLS];
    const xs=[L.transom,-5.3,WELL.aft,-3.7,-2.9,WELL.fore,-1.2,0,1.2,2.2];
    const rows=[...xs.map(x=>zs.map(z=>[x,top(x,z),z])),...[.25,.55,.8,1].map(t=>zs.map(z=>{const x=mix(2.2,nose(z),t);return [x,top(x,z),z];}))];
    grid(kit,rows,(i,j)=>{
      const x=rows[i][j][0],inWell=x>=WELL.aft-.01&&x<WELL.fore-.01&&j>=1&&j<=6;
      return inWell?null:j===3||j===4?CARBON:j===2||j===5?WHITE:RED;
    });
    // Underneath, flat, rising in a soft curve to meet the top at the front.
    const under=[...[L.transom,0,1.8].map(x=>zs.map(z=>[x,ROOF,z])),...[.4,.75,1].map(t=>zs.map(z=>{const x=mix(1.8,nose(z),t);return [x,mix(ROOF,top(x,z),t**2.4),z];}))];
    grid(kit,under,()=>CARBON);
    const end=rows[0];for(let j=0;j<zs.length-1;j++)kit.quad([L.transom,ROOF,zs[j]],end[j],end[j+1],[L.transom,ROOF,zs[j+1]],DARKRED);
  }
  function cockpit(kit){
    const {aft,fore,half,floor}=WELL,T=kit.T;
    kit.quad([aft,floor,-half],[fore,floor,-half],[fore,floor,half],[aft,floor,half],CARBON);
    const wall=(a,b)=>kit.quad([a[0],floor,a[1]],[b[0],floor,b[1]],[b[0],top(b[0],b[1]),b[1]],[a[0],top(a[0],a[1]),a[1]],SEAT);
    const xs=[aft,-3.7,-2.9,fore],zs=[-half,-.62,0,.62,half];
    for(const s of [-1,1])for(let i=0;i<xs.length-1;i++)wall([xs[i],s*half],[xs[i+1],s*half]);
    for(const x of [aft,fore])for(let j=0;j<zs.length-1;j++)wall([x,zs[j]],[x,zs[j+1]]);
    // Four shell seats in two rows, and the hood over the instruments.
    for(const x of [-3.12,-4.22])for(const z of [-.46,.46]){
      soft(kit,x,floor+.17,z,.50,.14,.52,SEAT,{r:.06});
      soft(kit,x-.26,floor+.43,z,.14,.56,.52,SEAT,{r:.06,rz:.16});
      for(const s of [-1,1])soft(kit,x-.06,floor+.30,z+s*.27,.46,.22,.08,DARKRED,{r:.03});
      kit.box(x-.20,floor+.46,z,.02,.40,.05,PIPING,0,0,.16);
      // The fairing behind the head.
      soft(kit,x-.42,top(x,z)+.09,z,.42,.20,.42,RED,{r:.09,taper:.6});
    }
    soft(kit,-2.26,.74,0,.34,.14,1.84,CARBON,{r:.05,rz:.12});
    for(const z of [.28,.46,.64])kit.place(new T.CylinderGeometry(.06,.06,.02,14),PIPING,-2.43,.77,z,0,0,Math.PI/2);
    kit.box(-2.44,.75,-.46,.012,.11,.34,'#1f5570',0,0,.12);
  }
  // Louvred covers over the two engines, a hatch forward and non-slip strips.
  function fittingsOnDeck(kit,metal){
    const {HULLS,LINES:L}=data();
    for(const s of [-1,1]){
      const z=s*.62;
      soft(kit,-5.35,top(-5.3,z)+.07,z,1.30,.18,.80,CARBON,{r:.08,taper:.86});
      for(let i=0;i<6;i++)kit.box(-5.85+i*.20,top(-5.3,z)+.165,z,.07,.012,.54,DARK);
      // A skid strip along the deck of each sponson and its cleats.
      kit.box(1.6,L.sheer.y(1.6)+.006,s*HULLS,3.6,.008,.16,CARBON);
      for(const x of [-5.8,-.9,4.4]){const out=s*(HULLS+L.sheer.z(x)-.07);metal.box(x,L.sheer.y(x)+.03,out,.20,.035,.04,CHROME);}
      pipe(metal,[[-4.5,top(-4.5,s*1.0),s*1.06],[-4.38,top(-4.4,s*1.0)+.13,s*1.06],[-2.3,top(-2.3,s*1.0)+.13,s*1.06],[-2.18,top(-2.2,s*1.0),s*1.06]],.016,CHROME,{round:.05,sides:6});
    }
    soft(kit,1.5,top(1.5,0)+.012,0,.70,.03,.56,WHITE,{r:.01});
  }
  // The screen: low and dark, round the front of the cockpit and back along its sides.
  const SCREEN=[[-3.55,1.04,.13],[-2.7,1.04,.31],[-2.05,.98,.41],[-1.78,.62,.45],[-1.68,.22,.46],[-1.66,0,.46]];
  function screen(metal,glass){
    for(const side of [-1,1]){
      const B=SCREEN.map(([x,z])=>[x,top(x,z),z*side]),U=SCREEN.map(([x,z,h])=>[x-h*.75,top(x,z)+h,z*side*.95]);
      for(let i=0;i<B.length-1;i++){const q=[B[i],B[i+1],U[i+1],U[i]];glass.quad(...(side>0?q:q.reverse()),'#24343f');}
      pipe(metal,U,.016,CARBON,{round:.15,sides:6,caps:false});
    }
  }
  // A surface drive: the housing on the transom, the shaft that runs straight
  // out aft, a cleaver propeller half out of the water and a rudder behind it.
  function drive(scene,side,paint,steel){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T),pk=new Kit(T),z=side*data().HULLS;
    const tilt=new T.Group(),steer=new T.Group(),propeller=new T.Group();
    tilt.position.set(DRIVE_AT.x,DRIVE_AT.y,z);tilt.add(steer);
    soft(k,-.09,.0,0,.20,.30,.34,DRIVE,{r:.06});
    k.rod([-.10,-.08,0],[-.46,-.32,0],.062,DRIVE,10,.045);
    k.box(-.30,-.08,0,.46,.022,.30,DRIVE);
    soft(k,-.72,-.20,0,.18,.62,.035,CHROME,{r:.012,taper:1.2});
    k.box(-.52,.08,0,.46,.03,.06,DRIVE);
    steer.add(k.build(paint));
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;pk.place(new T.BoxGeometry(.045,.17,.012),'#c3cbcd',0,Math.cos(a)*.11,Math.sin(a)*.11,a,.5,0);}
    pk.place(new T.ConeGeometry(.045,.12,10),'#c3cbcd',-.06,0,0,0,0,Math.PI/2);
    propeller.add(pk.build(steel));propeller.position.set(-.50,-.32,0);steer.add(propeller);
    scene.hull.add(tilt);tilt.name='racerkat-drive';
    return {tilt,steer,propeller,spin:0};
  }
  function wheel(scene,paint){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T);
    k.place(new T.TorusGeometry(.16,.018,8,28),DARK,0,0,0,0,Math.PI/2,0);
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3;k.rod([0,0,0],[0,Math.cos(a)*.15,Math.sin(a)*.15],.011,'#aeb7b9',6);}
    const group=new T.Group(),rim=k.build(paint);group.add(rim);group.position.set(...HELM.wheel);group.rotation.z=.45;scene.hull.add(group);
    const levers=[-1,1].map(side=>{const lk=new Kit(T);lk.rod([0,0,0],[0,.15,0],.011,'#b9c2c4',6);soft(lk,0,.17,0,.035,.05,.05,side<0?RED:'#1f7a46',{r:.014});const lever=lk.build(paint);lever.position.set(HELM.lever[0],HELM.lever[1],HELM.lever[2]+side*.05);scene.hull.add(lever);return lever;});
    return {group,rim,levers};
  }
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,kit=new Kit(T);
    const gloss=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.26,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:.65,side:T.DoubleSide});
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,envMapIntensity:.35}),steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.22,metalness:.9,envMapIntensity:.9});
    sponsons(kit);wing(kit);
    scene.deckMaterial=gloss;scene.hullMesh=kit.build(gloss);scene.hullMesh.name='racerkat-hull';scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;scene.hull.add(scene.hullMesh);
    scene.laserHullSurfaces=[scene.hullMesh];
    const drives=[-1,1].map(side=>drive(scene,side,paint,steel));scene.rudder=drives[1].steer;
    const helm=wheel(scene,paint);
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const {LINES:L,HULLS}=data(),lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.035,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(4.6,L.sheer.y(4.6)+.05,HULLS,'#3dff8b'),lamp(4.6,L.sheer.y(4.6)+.05,-HULLS,'#ff4030'),lamp(-6.0,1.20,0,'#fffbe0')];
    const effects=new global.TackFastWater(scene);
    scene.craft={drives,wheel:helm,lamps,person,ride:new Ride(),effects,helm:0,time:null,trim:null,top:1.6,grips:grips(lamps),lit:{motor:drives.map(d=>d.tilt),bridge:[helm.group,...helm.levers]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(lamps){
    const [x,y,z]=HELM.wheel,h=data().HULLS,list=[{part:'bridge',a:[x,y-.2,z],b:[x,y+.2,z],r:.22},...[-h,h].map(s=>({part:'motor',a:[DRIVE_AT.x-.7,-.52,s],b:[DRIVE_AT.x,-.1,s],r:.22})),{part:'moor',a:[5.2,.8,h],b:[5.6,.8,h],r:.16}];
    for(const {position:p} of lamps)list.push({part:'lights',a:[p.x,p.y-.03,p.z],b:[p.x,p.y+.03,p.z],r:.12});
    return ()=>list;
  }
  // Strapped low in the starboard seat: left hand on the wheel, right on the levers.
  function pose(scene,f,s){
    const T=scene.T,ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull,.5),deck=WELL.floor+.01;
    const feet=[{x:-2.55,y:deck,z:HELM.z-.13},{x:-2.57,y:deck,z:HELM.z+.13}],sink=Math.min(0,ride.sink)*.2;
    const pelvis={x:HELM.x+up.x*.06,y:WELL.floor+.29+sink,z:HELM.z+up.z*.04};
    const w=f.wheel.group.position,tilt=f.wheel.group.rotation.z,rim=.16,a=-.95-clamp(f.helm,-.9,.9),c=Math.cos(a),q=Math.sin(a);
    const left={x:w.x-Math.sin(tilt)*c*rim-.02,y:w.y+Math.cos(tilt)*c*rim,z:w.z+q*rim};
    const l=f.wheel.levers[1],angle=l.rotation.z,right={x:l.position.x-Math.sin(angle)*.16-.03,y:l.position.y+Math.cos(angle)*.16,z:l.position.z};
    const glance=clamp((s.omega??0)*.6,-.5,.5);
    f.pose=body({pelvis,up:{x:up.x-.22,y:up.y,z:up.z},feet,hands:[right,left],bow:.05,lookDown:.02,lookYaw:glance,knee:{x:.2,y:1,z:0},elbow:{x:-.45,y:-.75,z:0},spread:.22});
    f.pose.knuckles=[{x:0,y:.2,z:1},{x:0,y:c,z:q}];
    scene.posePerson(f.person,f.pose);
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=(s.rudder||0)/c.rudderMax;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.06)):helm;f.wheel.rim.rotation.x=f.helm*Math.PI*1.2;
    const trim=m.trim||0;f.trim=dt?mix(f.trim??trim,trim,1-Math.exp(-dt/.18)):trim;
    for(const [i,e] of f.drives.entries()){
      const own=m.engines?.[i]||{},rpm=Math.abs(own.rpm||0),way=(own.gear||0)<0?-1:1;
      global.TackShake.outboard('racerkat',s,e,i,f.trim,rpm);e.steer.rotation.y=s.rudder||0;
      const turns=rpm/60/c.propulsion.gear*(own.gear?1:0);e.spin=(e.spin+(turns*dt>.19?.19+.04*Math.sin(s.time*37+i):turns*dt)*Math.PI*2*way*(i?-1:1))%(Math.PI*2);e.propeller.rotation.x=e.spin;
      f.wheel.levers[i].rotation.z=-global.TackShake.notch(own.order??m.order??0,own.gear||0)*.62+.05;
    }
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
  }
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new global.SailingBoatDetails.Kit(T);
    cockpit(kit);fittingsOnDeck(kit,metal);screen(metal,glass);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#1b2830',transparent:true,opacity:.72,roughness:.05,metalness:.2,envMapIntensity:1.7,depthWrite:false,side:T.DoubleSide}));panes.castShadow=false;panes.name='racerkat-glass';scene.hull.add(panes);
    return {vane:false,staff:[-6.0,.80,0],flag:[.42,.30]};
  }
  global.TackRacerkat={build,update,fittings,HELM};
})(globalThis);
