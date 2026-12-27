/* Gummibåd 380, drawn over the lines the simulation sails on. Tubes, bands,
   floor, seat and engine were placed from photographs of a 3.8 m inflatable
   with an aluminium floor. The engine is black, with a tiller: the hand pushes
   it one way and the bow goes the other. The engine, its propeller, the tiller
   and the one at the tiller follow the simulation. No names or marks. */
(function(global){
  'use strict';
  const {soft,loft,pipe,frames,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const TUBE='#d6d9d6',WORN='#e4e6e2',SEAM='#b9bdba',BAND='#1f2a55',RED='#c8322a',HULL='#c9cdca',FLOOR='#a9b0b2',RIBBED='#959c9f',SEAT='#d2d5d2',BLACK='#121516',GLOSS='#08090a',STEEL='#c9d1d3',OAR='#b8bdbd',BLADE='#d9dcda';
  // The point the engine swings about, and the hand on the tiller.
  const PIVOT={x:-1.56,y:.30},TILLER=.60,SEAT_X=-.40,FLOOR_Y=-.02;
  const lines=()=>global.PowerboatLines.LINES.gummi,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));

  // The outline of the tubes from the port cone round the bow to the starboard one.
  function tubePath(){
    const v=lines().tube,xs=[...range(-1.88,-1.62,10),...range(-1.58,1.2,34),...range(1.24,1.88,30)],port=xs.map(x=>[x,v.y(x),-v.z(x),v.radius(x)]);
    let path=[...port,...port.slice(0,-1).reverse().map(([x,y,z,r])=>[x,y,-z,r])];
    for(let pass=0;pass<30;pass++)path=path.map((p,i)=>{
      const near=smooth(1.25,1.75,p[0]);if(!near||!path[i-1]||!path[i+1])return p;
      return p.map((c,k)=>k===3?c:mix(c,(path[i-1][k]+path[i+1][k])/2,.5*near));});
    const out=[path[0]];let left=.045;
    for(let i=1;i<path.length;i++){
      let a=path[i-1],b=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      while(l>=left){const t=left/l;a=a.map((c,k)=>mix(c,b[k],t));out.push(a);l-=left;left=a[0]<-1.66?.02:.045;}
      left-=l;
    }
    out.push(path.at(-1));return out;
  }
  function tubeFrames(T){
    const path=tubePath(),list=frames(T,path,[0,1,0]);let run=0;
    list.forEach((f,i)=>{f.r=path[i][3];if(i)run+=f.p.distanceTo(list[i-1].p);f.run=run;f.lift.set(0,0,0).crossVectors(f.t,f.side).multiplyScalar(-1);if(f.lift.y<0)f.lift.negate();});
    return list;
  }
  // A point on the skin of the tube. Angle 0 is outboard, a quarter turn is up.
  const onTube=(f,angle,out=0)=>f.p.clone().addScaledVector(f.side,Math.cos(angle)*(f.r+out)).addScaledVector(f.lift,Math.sin(angle)*(f.r+out));
  function tubes(scene,list){
    const T=scene.T,n=24,position=[],color=[],index=[],base=new T.Color(TUBE),seam=new T.Color(SEAM),worn=new T.Color(WORN);
    const total=list.at(-1).run,seams=[.62,1.55,2.55];
    for(const f of list){
      const near=Math.min(...seams.flatMap(q=>[Math.abs(f.run-q),Math.abs(total-f.run-q)]));
      for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,p=onTube(f,a);position.push(p.x,p.y,p.z);
        const c=base.clone().lerp(worn,Math.max(0,Math.sin(a))*.6);if(near<.025)c.lerp(seam,.7);color.push(c.r,c.g,c.b);}
    }
    for(let i=0;i<list.length-1;i++)for(let j=0;j<n;j++){const a=i*(n+1)+j,b=a+n+1;index.push(a,b,a+1,a+1,b,b+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.55,envMapIntensity:.5,side:T.DoubleSide}),scene.hull);mesh.castShadow=mesh.receiveShadow=true;mesh.name='gummi-tubes';return mesh;
  }
  // A strip that lies on the tube between two runs and two angles.
  function patch(kit,list,from,to,a0,a1,out,color,steps=6){
    const position=[],index=[],ends=list.filter(f=>f.run>=from&&f.run<=to);if(ends.length<2)return;
    const ring=[[a0,-.003],...range(a0,a1,steps).map((a,i,q)=>[a,out*(i===0||i===q.length-1?.6:1)]),[a1,-.003]],w=ring.length,T=kit.T;
    ends.forEach(f=>ring.forEach(([a,o])=>{const p=onTube(f,a,o);position.push(p.x,p.y,p.z);}));
    // Wound so that the face looks out from the tube.
    for(let i=0;i<ends.length-1;i++)for(let j=0;j<w-1;j++){const a=i*w+j,b=a+w;index.push(a,a+1,b,a+1,b+1,b);}
    for(const [row,up] of [[0,false],[ends.length-1,true]])for(let j=1;j<w-2;j++){const b=row*w;if(up)index.push(b,b+j,b+j+1);else index.push(b,b+j+1,b+j);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
  }

  /* The bottom: a shallow V of rubbered cloth over the air keel, and the cloth
     up to the tubes. */
  function shell(scene){
    const T=scene.T,L=lines(),xs=[...range(L.transom,1.2,24),...range(1.25,L.stem,14)],position=[],color=[],index=[],light=new T.Color(HULL),dark=new T.Color('#b4b8b5');
    const section=x=>{const k=L.keel(x),c=L.chineY(x),w=L.chineZ(x);return [[0,k],[w*.5,mix(k,c,.5)-.004],[w,c],[Math.max(.01,Math.min(w+.02,L.tube.z(x)-.02)),Math.max(c+.02,L.tube.y(x)-.12)]];};
    const rows=xs.map(section),n=rows[0].length;
    for(const s of [-1,1])for(let j=0;j<n-1;j++){
      const base=position.length/3,c=j===n-2?dark:light;
      xs.forEach((x,i)=>{for(const q of [rows[i][j],rows[i][j+1]]){position.push(x,q[1],s*q[0]);color.push(c.r,c.g,c.b);}});
      for(let i=0;i<xs.length-1;i++){const a=base+i*2;if(s>0)index.push(a,a+2,a+1,a+1,a+2,a+3);else index.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.5,envMapIntensity:.5,side:T.DoubleSide}),scene.hull);mesh.castShadow=mesh.receiveShadow=true;mesh.name='gummi-hull';return mesh;
  }

  // Floor boards, transom, seat, tank and oars.
  function inside(kit,metal,list){
    const L=lines(),half=x=>Math.max(.04,Math.min(L.chineZ(x)+.02,L.tube.z(x)-L.tube.radius(x)+.01));
    // Aluminium boards, ribbed, with the joins between them.
    const xs=range(-1.40,1.25,14);
    for(let i=0;i<xs.length-1;i++){const [a,b]=[xs[i],xs[i+1]],ya=Math.max(FLOOR_Y,L.keel(a)+.11),yb=Math.max(FLOOR_Y,L.keel(b)+.11);kit.quad([a,ya,half(a)],[b,yb,half(b)],[b,yb,-half(b)],[a,ya,-half(a)],FLOOR);}
    for(const x of [-.72,0,.62])kit.box(x,FLOOR_Y+.004,0,.012,.006,2*half(x)-.02,RIBBED);
    for(let k=-3;k<=3;k++)kit.box(-.25,FLOOR_Y+.003,k*.1,2.1,.004,.008,RIBBED);
    // The transom: a board between the tubes, with a cap and two plates for the clamps.
    kit.box(L.transom-.02,.135,0,.045,.53,.86,'#c5c9c6');kit.box(L.transom-.02,.405,0,.06,.025,.88,'#9ea4a2');
    for(const z of [-.12,.12])kit.box(L.transom-.045,.33,z,.01,.12,.10,'#aab0ae');
    // The seat across the boat, slung in loops on the tubes.
    soft(kit,SEAT_X,.27,0,.24,.035,1.02,SEAT,{r:.012});for(const s of [-1,1])soft(kit,SEAT_X,.30,s*.50,.28,.05,.08,'#b9bdba',{r:.02});
    // The red tank on the floor, strapped down, its hose to the engine.
    soft(kit,.30,FLOOR_Y+.13,.05,.34,.25,.24,RED,{r:.04});soft(kit,.30,FLOOR_Y+.27,.05,.16,.035,.06,'#a9261f',{r:.015});kit.drum(.44,FLOOR_Y+.27,.13,.035,.03,BLACK);
    kit.box(.30,FLOOR_Y+.10,.05,.03,.012,.62,'#5b6266');
    pipe(kit,[[.42,FLOOR_Y+.20,.17],[.20,FLOOR_Y+.03,.24],[-.6,FLOOR_Y+.03,.20],[-1.2,FLOOR_Y+.06,.10],[-1.40,.30,.05]],.008,BLACK,{round:.12,sides:5});
    // Two oars along the sides, in their holders.
    for(const s of [-1,1]){metal.rod([-1.05,.17,s*.34],[.55,.17,s*.36],.016,OAR,7);soft(kit,.72,.17,s*.36,.42,.012,.13,BLADE,{r:.006});kit.drum(-1.08,.17,s*.34,.022,.04,BLACK);}
  }
  // Bands, handles, rubbing strake and lifeline on the tubes.
  function trimmings(kit,metal,list){
    const total=list.at(-1).run,at=run=>list.reduce((a,f)=>Math.abs(f.run-run)<Math.abs(a.run-run)?f:a),both=(from,to,...rest)=>{patch(kit,list,from,to,...rest);patch(kit,list,total-to,total-from,...rest);};
    // The navy band over the top and down the inside of each tube, broken at
    // the shoulder, and a red flash on the outside aft.
    both(.30,2.06,1.15,2.55,.008,BAND,8);both(2.14,3.05,1.10,2.45,.008,BAND,8);both(.40,.95,.70,1.08,.009,RED,4);
    // A thin navy line low along the outside.
    both(.05,total/2-.04,-.36,-.27,.006,BAND,2);
    // Handles on the bands, and on the cones aft.
    for(const run of [1.10,1.85,2.45,2.85])for(const f of [at(run),at(total-run)]){
      const a=onTube(at(f.run-.07),1.75,.012),b=onTube(at(f.run+.07),1.75,.012),up=onTube(f,1.75,.05);pipe(kit,[a.toArray(),a.clone().lerp(up,.9).toArray(),b.clone().lerp(up,.9).toArray(),b.toArray()],.011,SEAT,{round:.02,sides:6});}
    // The lifeline round the outside, from eye to eye.
    const eyes=[.55,1.0,1.45,1.9,2.35,2.8];
    for(const start of [0,1]){let last=null;for(const run of eyes){
      const f=at(start?total-run:run),p=onTube(f,.85,.012);kit.ball(p.x,p.y,p.z,.016,.016,.016,'#8b9294',8);
      if(last!=null){const n=7,q=[];for(let i=0;i<=n;i++){const t=i/n,g=at(mix(start?total-last:last,f.run,t));q.push(onTube(g,.85-.30*4*t*(1-t),.014).toArray());}pipe(kit,q,.005,'#3b4675',{sides:5,caps:false,round:.02});}
      last=run;}}
    // Bow handle and towing eye.
    const L=lines(),y=L.tube.y(1.78)+L.tube.radius(1.78);soft(kit,1.74,y+.01,0,.16,.03,.10,'#b9bdba',{r:.012});metal.place(new metal.T.TorusGeometry(.028,.007,6,14),STEEL,1.92,.30,0,0,0,0);
  }

  /* The engine, drawn about the point it steers round: a black cowl over a
     short leg, a three-blade propeller, and a tiller with a twist grip. */
  function engine(scene,paint,gloss,metalPaint){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,cowl=new Kit(T),leg=new Kit(T),bright=new Kit(T),X=-.10,ring=(y,a,b,x=X,tilt=0,p=4)=>({x,y,a,b,p,tilt});
    // Cowl: rounded at the front, with a lower pan and a parting line.
    loft(cowl,[ring(.18,.16,.12,X+.02),ring(.22,.21,.15),ring(.29,.225,.16),ring(.29,.225,.16)],BLACK,{cap:true});
    loft(cowl,[ring(.295,.23,.165),ring(.295,.23,.165),ring(.40,.235,.168),ring(.48,.228,.162,X-.005,-.04),ring(.53,.20,.14,X-.01,-.05),ring(.555,.14,.09,X-.012,-.04),ring(.562,.06,.035,X-.014,-.02)],GLOSS);
    soft(cowl,X-.09,.42,0,.10,.012,.30,'#26292b',{r:.004});for(const s of [-1,1])soft(cowl,X-.04,.36,s*.166,.20,.012,.006,'#3a3f42',{r:.003});
    // Leg, plate, gearcase and skeg.
    loft(leg,[ring(-.44,.13,.035,-.06,0,2),ring(-.10,.12,.040,-.05,0,2.2),ring(.10,.15,.07,X+.02,0,2.6),ring(.18,.16,.10,X+.02,0,3)],'#151819',{sides:22});
    soft(leg,-.10,-.445,0,.34,.012,.17,BLACK,{r:.005});
    leg.place(new T.SphereGeometry(1,16,10),BLACK,-.10,-.70,0,0,0,0,.20,.045,.045);leg.place(new T.CylinderGeometry(.044,.036,.08,14),BLACK,-.23,-.70,0,0,0,Math.PI/2);
    loft(leg,[ring(-.86,.035,.004,-.12,0,2),ring(-.78,.06,.006,-.10,0,2),ring(-.68,.10,.010,-.08,0,2)],BLACK,{sides:14});
    loft(leg,[ring(-.70,.06,.022,-.05,0,2),ring(-.44,.06,.022,-.05,0,2)],'#151819',{sides:14});
    // Clamp bracket on the transom, with its two screws and the tilt lever.
    for(const s of [-1,1]){soft(bright,.08,.02,s*.07,.07,.20,.018,'#25292b',{r:.008});bright.rod([.14,.08,s*.07],[.20,.08,s*.07],.007,STEEL,6);soft(bright,.20,.08,s*.07,.012,.035,.035,BLACK,{r:.008});}
    bright.rod([.09,.10,-.09],[.09,.10,.09],.018,'#25292b',8);
    // The tiller: an arm forward from under the cowl, a twist grip at its end.
    const arm=new Kit(T);arm.rod([.02,.20,0],[TILLER-.14,.26,0],.020,BLACK,8);arm.place(new T.CylinderGeometry(.020,.022,.15,12),'#2a2e30',TILLER-.07,.265,0,0,0,Math.PI/2+.1);
    soft(arm,.04,.205,0,.10,.05,.07,BLACK,{r:.02});arm.ball(TILLER,.27,0,.022,.022,.022,'#2a2e30',10);
    const screw=new Kit(T);screw.place(new T.CylinderGeometry(.020,.032,.09,12),STEEL,0,0,0,0,0,Math.PI/2);screw.ball(-.045,0,0,.018,.020,.020,STEEL,8);
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3,blade=new T.SphereGeometry(1,10,6);blade.scale(.008,.058,.046);blade.rotateY(.60);blade.translate(0,.07,0);blade.rotateX(a);screw.add(blade,STEEL);}
    // The tilt hinge sits on the transom; the steering axis just aft of it.
    const tilt=new T.Group(),steer=new T.Group(),hinge=new T.Group();tilt.position.set(PIVOT.x+.10,PIVOT.y,0);steer.position.set(-.10,0,0);tilt.add(steer);hinge.position.set(PIVOT.x,PIVOT.y,0);hinge.add(bright.build(paint));
    const tiller=arm.build(paint),propeller=screw.build(metalPaint);propeller.position.set(-.29,-.70,0);steer.add(cowl.build(gloss),leg.build(paint),tiller,propeller);scene.hull.add(tilt,hinge);tilt.name='gummi-engine';
    const jet=scene.mesh(new T.CylinderGeometry(.004,.008,.22,6).translate(0,-.11,0),new T.MeshBasicMaterial({color:'#eef6f6',transparent:true,opacity:.6,depthWrite:false}),steer);jet.position.set(X-.13,.12,.06);jet.rotation.z=-.6;jet.castShadow=false;
    return {tilt,steer,propeller,jet,tiller,spin:0};
  }

  function build(scene){
    const T=scene.T,list=tubeFrames(T);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,envMapIntensity:.35}),gloss=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.35,metalness:0,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:.55}),steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.85,envMapIntensity:.95});
    scene.deckMaterial=paint;scene.hullMesh=shell(scene);const skin=tubes(scene,list);
    scene.laserHullSurfaces=[scene.hullMesh,skin];
    const motor=engine(scene,paint,gloss,steel);scene.rudder=motor.steer;
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const effects=new global.TackFastWater(scene);
    scene.craft={list,engines:[motor],motor,person,ride:new Ride(),effects,helm:0,time:null,trim:null,top:.9,grips:grips(),detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(){
    const list=[{part:'bridge',a:[PIVOT.x+.1,.50,0],b:[PIVOT.x+TILLER,.57,0],r:.12},{part:'motor',a:[PIVOT.x-.1,-.2,0],b:[PIVOT.x-.1,.9,0],r:.24},{part:'moor',a:[1.70,.4,0],b:[1.92,.5,0],r:.12}];
    return ()=>list;
  }
  // Where the tiller's grip is now, in the boat's frame.
  function grip(f){
    const e=f.motor,a=e.steer.rotation.y,t=-e.tilt.rotation.z,x0=TILLER,y0=.27;
    const rx=x0*Math.cos(a)-.10,rz=-x0*Math.sin(a),cx=Math.cos(t),sx=Math.sin(t);
    return {x:PIVOT.x+.10+rx*cx-y0*sx,y:PIVOT.y+rx*sx+y0*cx,z:rz};
  }
  function pose(scene,f,s){
    const T=scene.T,ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull,.5);
    // Sitting on the starboard tube by the engine, turned a little inboard.
    const seat=lines().tube.y(-1.05)+lines().tube.radius(-1.05)+.05,pelvis={x:-1.05+up.x*.2,y:seat-.03+Math.min(0,ride.sink)*.3,z:.44};
    const feet=[{x:-.60,y:FLOOR_Y+.03,z:.30},{x:-.68,y:FLOOR_Y+.03,z:.06}];
    // Left hand on the tiller, the right on the lifeline beside the hip.
    const g=grip(f),left={x:g.x,y:g.y+.02,z:g.z},right={x:-.80,y:seat+.04,z:.68};
    const glance=clamp((s.angularVelocity??s.yawRate??0)*.6,-.5,.5);
    f.pose=body({pelvis,up,feet,hands:[right,left],bow:.22,lookDown:.04,lookYaw:glance-.12,knee:{x:1,y:.5,z:0},elbow:{x:-.4,y:-.8,z:0},spread:.30});
    f.pose.knuckles=[{x:0,y:1,z:0},{x:0,y:0,z:-1}];
    scene.posePerson(f.person,f.pose);
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model,e=f.motor,own=m.engines?.[0]||{},rpm=Math.abs(own.rpm||0);
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=s.rudder||0;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.05)):helm;
    const trim=m.trim||0;f.trim=dt?mix(f.trim??trim,trim,1-Math.exp(-dt/.18)):trim;
    e.tilt.rotation.z=-f.trim;e.steer.rotation.y=f.helm;
    const turns=rpm/60/c.propulsion.gear*(own.gear?1:0),way=(own.gear||0)<0?-1:1;
    e.spin=(e.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37):turns*dt)*Math.PI*2*way)%(Math.PI*2);e.propeller.rotation.x=e.spin;
    // A small twin shakes on its clamps at idle.
    e.steer.position.y=rpm>200&&rpm<1500?.0022*Math.sin(s.time*53):0;e.jet.visible=rpm>200;
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
  }
  function fittings(kit,metal,scene){
    const list=scene.craft.list;inside(kit,metal,list);trimmings(kit,metal,list);
    return {vaneAt:[-1.5,.9,-.5],vaneSize:.2,staff:[-1.62,.62,-.40],flag:[.30,.20]};
  }
  global.TackGummi={build,update,fittings,PIVOT};
})(globalThis);
