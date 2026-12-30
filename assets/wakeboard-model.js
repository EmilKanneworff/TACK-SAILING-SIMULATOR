/* Wakeboard 23, drawn over the lines the simulation floats on: a deep,
   high-sided bowrider in blue and black, seats in the open bow, a walk-through
   screen, the helm to starboard, a wraparound sofa aft over the engine locker,
   a swim platform, a folding wake tower with speakers and board racks, two
   surf gates and a wedge on the transom, and under her the shaft, propeller and
   rudder. Shapes and proportions are from photographs of boats of her kind;
   name and colours are her own. Fixed parts are merged into a few meshes; the
   wheel, the lever, the propeller, the rudder, the gates, the wedge and the
   driver follow the simulation. */
(function(global){
  'use strict';
  const {soft,pipe,extrude,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const HULL='#2f7fb5',NAVY='#17202e',ACCENT='#e4e7e6',BOTTOM='#10161f',RUB='#8b9297',DECK='#eceee9',TEAK='#8d8f8a',GROOVE='#4a4c49',
    CUSHION='#d8d6cf',PIPING='#1b2a4a',DARK='#101315',DASH='#232a33',GLASS='#14191c',CHROME='#d5dcde',TOWER='#1d2024',BRONZE='#b08a52',BOARD='#e8b32a',BOARD2='#2a8fa0';
  const lines=()=>global.PowerboatLines.LINES.wakeboard,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // The cockpit and the open bow, and how the foredeck domes between them.
  const WELL={aft:-2.05,fore:.62,floor:.20,rim:.17},BOW={aft:1.0,fore:2.85,floor:.55,rim:.15};
  const HELM={x:-.30,z:.55,wheel:[.08,1.12,.55],lever:[.13,1.00,.86]};
  const inner=(x,rim=WELL.rim)=>Math.max(.05,lines().sheer.z(x)-rim);
  const crown=x=>mix(.20,.04,smooth(.8,3.75,x));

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
  // Keel, V-bottom, chine, the tall topsides with a navy lower half and a thin
  // orange line, the rubbing strake and the rounded shoulder to the deck edge.
  function section(x){
    const L=lines(),k=L.keel(x),cy=L.chineY(x),cz=L.chineZ(x),sy=L.side.y(x),sz=Math.max(cz+.01,L.side.z(x)),hy=L.sheer.y(x),hz=L.sheer.z(x);
    const up=cy+.02,face=u=>[x,mix(up,sy-.05,u),mix(Math.min(cz+.04,sz),sz,Math.sin(u*Math.PI/2))],split=mix(.62,.26,smooth(-1.2,3.2,x)),lip=Math.min(1,hz*4);
    return [[x,k,0],[x,mix(k,cy,.5),cz*.5],[x,cy,cz],[x,up,cz+.04*Math.min(1,cz*3)],face(split*.5),face(split),face(split+.07),face(mix(split+.07,.9,.5)),face(.92),[x,sy-.05,sz+.004*lip],[x,sy-.02,sz+.034*lip],[x,sy+.02,sz+.004*lip],[x,mix(sy,hy,.55),mix(sz,hz,.35)+.026*lip],[x,hy,hz]];
  }
  const PAINT=[BOTTOM,BOTTOM,NAVY,NAVY,NAVY,ACCENT,HULL,HULL,HULL,RUB,RUB,NAVY,NAVY];
  function shell(kit){
    const L=lines(),xs=[...range(L.transom,2.3,30),...range(2.38,L.stem-.004,14)],rows=xs.map(section);
    surface(kit,rows,HULL,{colors:j=>PAINT[j]});
    const edge=section(L.transom),x=L.transom;
    for(const side of [-1,1])for(let j=0;j<edge.length-1;j++){
      const a=edge[j],b=edge[j+1],q=[[x,a[1],0],[x,b[1],0],[x,b[1],b[2]*side],[x,a[1],a[2]*side]];
      kit.quad(...(side>0?q.reverse():q),j<5?NAVY:j<6?ACCENT:HULL);
    }
  }
  // Deck: the aft deck over the engine locker, the walkways round both wells,
  // the dash bulkhead and the closed bow.
  function deck(kit){
    const L=lines(),y=x=>L.sheer.y(x),xs=range(L.transom,WELL.aft,6);
    surface(kit,xs.map(x=>range(1,0,6).map(t=>[x,y(x)+crown(x)*(1-t*t)*.4,L.sheer.z(x)*t])),DECK,{flip:true});
    const rim=(from,to,r,n)=>surface(kit,range(from,to,n).map(x=>[[x,y(x),L.sheer.z(x)],[x,y(x)+.04,mix(L.sheer.z(x),inner(x,r),.5)],[x,y(x)+.02,inner(x,r)]]),DECK);
    rim(WELL.aft,WELL.fore,WELL.rim,24);
    const cap=(from,to,n)=>surface(kit,range(from,to,n).map(x=>range(1,0,8).map(t=>[x,y(x)+crown(x)*(1-t*t),L.sheer.z(x)*t])),DECK,{flip:true});
    cap(WELL.fore,BOW.aft,4);
    rim(BOW.aft,BOW.fore,BOW.rim,18);
    cap(BOW.fore,L.stem-.004,12);
    // Walls and floors of the two wells, and the bulkheads at their ends.
    const well=(W,n)=>{
      const wx=range(W.aft,W.fore,n);
      surface(kit,wx.map(x=>[[x,W.floor,inner(x,W.rim)-.02],[x,y(x)+.02,inner(x,W.rim)]]),DECK,{flip:true});
      surface(kit,wx.map(x=>[[x,W.floor,0],[x,W.floor,inner(x,W.rim)-.02]]),TEAK,{flip:true});
      for(let i=-6;i<=6;i++)kit.box((W.aft+W.fore)/2,W.floor+.003,i*.11,W.fore-W.aft-.1,.002,.006,GROOVE);
      for(const [x,toward] of [[W.aft,1],[W.fore,-1]]){const w=inner(x,W.rim)-.01,top=range(-1,1,10).map(u=>[x,y(x)+.02+(x===WELL.fore||x===BOW.aft?crown(x)*(1-(u*w/L.sheer.z(x))**2):0),u*w]);
        for(let i=0;i<10;i++){const p=top[i],q=top[i+1],f=[[x,W.floor,q[2]],[x,W.floor,p[2]],p,q];kit.quad(...(toward<0?f:f.reverse()),DECK);}}
    };
    well(WELL,28);well(BOW,20);
  }
  // A pad of upholstery with a dark seam along its top.
  const pad=(kit,x,y,z,sx,sy,sz,o={})=>{soft(kit,x,y,z,sx,sy,sz,CUSHION,{r:Math.min(.07,sy*.4,sx*.4,sz*.4),...o});kit.box(x,y+sy/2+.002,z,sx*.8,.004,.012,PIPING,o.rx||0,o.ry||0,o.rz||0);};
  function furniture(kit,metal){
    const L=lines(),f=WELL.floor,y=x=>L.sheer.y(x);
    // The sofa: across the stern and along both sides.
    const a=WELL.aft+.26;
    soft(kit,a,f+.19,0,.52,.38,1.95,DECK,{r:.05});pad(kit,a,f+.45,0,.50,.14,1.93);
    soft(kit,WELL.aft+.07,f+.74,0,.16,.48,1.94,CUSHION,{r:.07,rz:.16});
    for(const s of [-1,1]){
      const w=inner(-1.0)-.26,len=s<0?1.25:.72,x=a+.20+len/2;
      soft(kit,x,f+.19,s*w,len,.38,.46,DECK,{r:.05});pad(kit,x,f+.45,s*w,len,.14,.46);
      soft(kit,x,f+.74,s*(w+.19),len,.44,.13,CUSHION,{r:.06});
      // A speaker and a grab handle in the side panel.
      metal.ball(-1.5,f+.62,s*(inner(-1.5)-.03),.09,.09,.015,DARK,14);
    }
    // Wide sun pad on the engine locker.
    pad(kit,-2.55,y(-2.55)+.13,0,.78,.10,1.55);
    // Dash and the passenger's console, either side of the walk-through.
    for(const s of [-1,1]){
      const z=s*.66;soft(kit,.40,f+.40,z,.42,.80,.68,DECK,{r:.08});
      soft(kit,.37,f+.90,z,.34,.18,.66,DASH,{r:.06,rz:.22});
      if(s>0){
        kit.box(.195,f+.93,z-.02,.012,.16,.30,CHROME,0,0,.22);kit.box(.186,f+.931,z-.02,.008,.135,.27,'#1f5a78',0,0,.22);
        for(const dz of [-.22,.22])kit.place(new kit.T.CylinderGeometry(.046,.046,.016,16),CHROME,.20,f+.92,z+dz,0,0,Math.PI/2+.22);
        for(let i=0;i<6;i++)kit.box(.19,f+.72,z-.16+i*.06,.012,.025,.03,DARK);
      }else{soft(kit,.19,f+.62,z,.02,.26,.46,CUSHION,{r:.008});pipe(metal,[[.20,f+.80,z-.18],[.13,f+.83,z],[.20,f+.80,z+.18]],.013,CHROME,{round:.08,sides:8});}
    }
    // The two seats at the helm and opposite it.
    for(const s of [-1,1]){
      const sx=HELM.x-.08,sz=s*HELM.z;
      metal.rod([sx,f,sz],[sx,f+.38,sz],.055,CHROME,12);metal.drum(sx,f+.015,sz,.15,.03,CHROME);
      pad(kit,sx,f+.46,sz,.46,.14,.52);
      soft(kit,sx-.26,f+.76,sz,.14,.58,.50,CUSHION,{r:.07,rz:.14});
      soft(kit,sx-.31,f+1.06,sz,.08,.10,.36,PIPING,{r:.03,rz:.14});
    }
    // Seats along both sides of the open bow, with back rests.
    for(const s of [-1,1]){
      const xs=[1.35,1.95,2.5];
      xs.forEach(x=>{const w=inner(x,BOW.rim)-.22;soft(kit,x,BOW.floor+.13,s*w,.62,.26,.40,DECK,{r:.04});pad(kit,x,BOW.floor+.31,s*w,.60,.11,.40);
        soft(kit,x,BOW.floor+.55,s*(w+.15),.60,.30,.10,CUSHION,{r:.045});});
    }
    soft(kit,2.72,BOW.floor+.13,0,.22,.26,.62,DECK,{r:.04});pad(kit,2.72,BOW.floor+.31,0,.24,.11,.62);
  }
  // Swim platform, the fixed rails, cleats, lights and the running gear.
  function platform(kit,metal){
    const L=lines(),x0=L.transom,y=.06,w=1.18,R=.34,back=x0-.62;
    const edge=z=>{const d=Math.max(0,Math.abs(z)-(w-R));return back+R-Math.sqrt(Math.max(0,R*R-d*d));},zs=range(-w,w,36);
    for(let i=0;i<zs.length-1;i++){
      const a=zs[i],b=zs[i+1],xa=edge(a),xb=edge(b),top=x0-.04;
      kit.quad([xa,y,a],[xb,y,b],[top,y,b],[top,y,a],TEAK);
      kit.quad([xa,y-.09,a],[top,y-.09,a],[top,y-.09,b],[xb,y-.09,b],DARK);
      kit.quad([xa,y-.09,a],[xb,y-.09,b],[xb,y,b],[xa,y,a],DARK);
    }
    for(const s of [-1,1])kit.quad([edge(s*w),y-.09,s*w],[x0-.04,y-.09,s*w],[x0-.04,y,s*w],[edge(s*w),y,s*w],DARK);
    for(let i=-9;i<=9;i++)kit.box((edge(i*.12)+x0-.04)/2,y+.004,i*.12,x0-.09-edge(i*.12),.002,.007,GROOVE);
    for(const s of [-1,1])metal.rod([x0,y-.04,s*.7],[x0-.30,y-.06,s*.7],.022,CHROME,8);
    // The tow eye on the transom, grab rails on the bow and cleats.
    pipe(metal,[[x0+.01,.92,-.14],[x0-.09,.92,-.06],[x0-.09,.92,.06],[x0+.01,.92,.14]],.020,CHROME,{round:.06,sides:8});
    for(const s of [-1,1]){
      const at=(x,h)=>[x,L.sheer.y(x)+h,s*Math.max(.07,L.sheer.z(x)-.09)];
      pipe(metal,[at(2.0,.02),at(2.25,.11),at(2.9,.11),at(3.3,.10),at(3.4,.02)],.016,CHROME,{round:.08,sides:8});
      for(const x of [-2.9,-.9,3.0])metal.box(x,L.sheer.y(x)+.05,s*Math.max(.07,L.sheer.z(x)-.13),.16,.03,.04,CHROME);
    }
    metal.box(3.55,L.sheer.y(3.55)+.07,0,.14,.04,.07,CHROME);
    // Exhaust tips, the shaft strut and the tracking fins.
    for(const s of [-1,1])kit.place(new kit.T.CylinderGeometry(.075,.075,.09,14),CHROME,x0-.01,.02,s*.55,0,0,Math.PI/2);
    const k=L.keel;
    metal.rod([-1.5,k(-1.5)-.02,0],[-2.45,-.56,0],.028,CHROME,10);
    soft(metal,-2.32,(k(-2.32)-.56)/2,0,.16,Math.abs(-.56-k(-2.32))+.03,.022,BRONZE,{r:.008});
    for(const x of [-.9,1.2])soft(kit,x,k(x)-.06,0,.42,.14,.02,DARK,{r:.008});
  }
  // The folding tower: two legs a side that meet in a hoop over the cockpit,
  // with a bimini frame, speakers and two boards in their racks.
  function tower(kit,metal){
    const L=lines(),top=2.55,z=.86;
    for(const s of [-1,1]){
      const base=x=>[x,L.sheer.y(x)+.02,s*(L.sheer.z(x)-.08)];
      pipe(metal,[base(.45),[-.05,1.75,s*1.0],[-.60,top-.06,s*z]],.052,TOWER,{round:.25,sides:10});
      pipe(metal,[base(-.85),[-.95,1.8,s*.99],[-1.00,top-.08,s*z]],.052,TOWER,{round:.25,sides:10});
      metal.rod([-.22,1.90,s*.985],[-.93,1.62,s*.99],.026,TOWER,8);
      for(const x of [.45,-.85])metal.box(x,L.sheer.y(x)+.05,s*(L.sheer.z(x)-.08),.20,.07,.11,CHROME);
      // Speakers, two a side, under the hoop.
      for(const dx of [-.66,-.93]){metal.place(new metal.T.CylinderGeometry(.11,.085,.24,16),TOWER,dx,top-.22,s*(z-.06),0,0,Math.PI/2);
        metal.place(new metal.T.CylinderGeometry(.088,.088,.02,16),CHROME,dx-.125,top-.22,s*(z-.06),0,0,Math.PI/2);
        metal.place(new metal.T.CylinderGeometry(.06,.06,.022,16),DARK,dx-.135,top-.22,s*(z-.06),0,0,Math.PI/2);}
      // A board lying in its rack on the outside of the legs.
      const bz=s*1.07,color=s<0?BOARD:BOARD2;
      // A wakeboard's outline: round ends and a slight waist.
      const half=[[-.68,0],[-.66,.10],[-.56,.185],[-.34,.21],[0,.19],[.34,.21],[.56,.185],[.66,.10],[.68,0]];
      extrude(kit,[...half,...half.slice(1,-1).reverse().map(([x,y])=>[x,-y])].map(([x,y])=>[-.55+x,1.82+y-x*.05]),.05,color,{z:bz,bevel:.012});
      extrude(kit,[[-1.10,1.86],[-.02,1.80],[-.02,1.76],[-1.10,1.82]],.062,DARK,{z:bz,bevel:.004});
      for(const x of [-.78,-.34])soft(kit,x,1.82,bz+s*.05,.13,.24,.07,DARK,{r:.03,rz:-.05});
      for(const x of [-.98,-.12])metal.rod([x,1.60,s*1.00],[x,1.62,s*1.11],.016,TOWER,6);
    }
    for(const [x,y] of [[-.60,top-.04],[-1.00,top-.06]])pipe(metal,[[x,y,-z],[x,y+.10,-.6],[x,y+.12,0],[x,y+.10,.6],[x,y,z]],.052,TOWER,{round:.2,sides:10});
    // The canvas top and the white stern light on its stalk.
    soft(kit,-.82,top+.17,0,.82,.045,1.55,NAVY,{r:.02});
    metal.rod([-1.0,top+.08,0],[-1.0,top+.36,0],.012,CHROME,6);
    // The pylon the board rider's line is made fast to.
    metal.rod([-.95,top+.05,0],[-.95,top+.12,0],.03,CHROME,8);
  }
  // The screen: in two halves, leaning aft, with the walk-through between.
  const SCREEN=[[.98,.22,.40],[.95,.55,.40],[.84,.85,.39],[.55,1.03,.35],[.20,1.12,.24],[-.12,1.14,.05]];
  function screen(metal,glass){
    const L=lines();
    for(const side of [-1,1]){
      const base=SCREEN.map(([x,z])=>[x,L.sheer.y(x)+.02+crown(x)*Math.max(0,1-(z/L.sheer.z(x))**2)*(x>WELL.fore?1:0),z*side]);
      const head=base.map(([x,y,z],i)=>[x-.26*SCREEN[i][2]/.4,y+SCREEN[i][2],z*.95]);
      for(let i=0;i<SCREEN.length-1;i++){const q=[base[i],base[i+1],head[i+1],head[i]];glass.quad(...(side>0?q:q.reverse()),'#2e4049');}
      pipe(metal,head,.020,TOWER,{round:.15,sides:8,caps:false});
      pipe(metal,base,.014,CHROME,{round:.15,sides:6,caps:false});
      metal.rod(base[0],head[0],.016,TOWER,8);metal.rod(base[3],head[3],.011,TOWER,6);
    }
  }
  function moving(scene,paint,steel){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,make=()=>new Kit(T),add=(kit,material,at,name)=>{const mesh=kit.build(material);if(name)mesh.name=name;const group=new T.Group();group.position.set(...at);group.add(mesh);scene.hull.add(group);return group;};
    // Four blades on the shaft, and the rudder behind them.
    const p=make();p.place(new T.CylinderGeometry(.045,.035,.14,12),BRONZE,0,0,0,0,0,Math.PI/2);
    for(let i=0;i<4;i++){const a=i*Math.PI/2;p.place(new T.BoxGeometry(.045,.17,.11),BRONZE,0,Math.cos(a)*.11,Math.sin(a)*.11,a,.6,0);}
    const blade=p.build(steel),propeller=new T.Group(),mount=new T.Group();propeller.add(blade);mount.position.set(-2.45,-.56,0);mount.rotation.z=scene.model.propulsion.slope;mount.add(propeller);scene.hull.add(mount);
    const r=make(),m=scene.model;soft(r,-.04,-.36,0,.24,.34,.022,BRONZE,{r:.008});r.rod([0,.02,0],[0,-.22,0],.018,CHROME,8);
    const rudder=add(r,steel,[m.rudderX,m.rudderRootY,0],'wakeboard-rudder');
    // A gate each side of the transom, hinged at its forward edge.
    const gates=[-1,1].map(side=>{const g=make();soft(g,-.17,0,0,.34,.52,.035,NAVY,{r:.015});g.box(-.17,.0,side*.02,.26,.03,.006,ACCENT);return Object.assign(add(g,paint,[lines().transom-.015,.20,side*1.16],'wakeboard-gate'),{side});});
    const w=make();soft(w,-.17,0,0,.34,.035,.72,CHROME,{r:.014});for(const z of [-.34,.34])w.box(-.17,-.04,z,.30,.07,.015,CHROME);
    const wedge=add(w,steel,[m.wedge.x,m.wedge.y+.12,0],'wakeboard-wedge');
    const wk=make();wk.place(new T.TorusGeometry(.18,.018,10,32),DARK,0,0,0,0,Math.PI/2,0);
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3;wk.rod([0,0,0],[0,Math.cos(a)*.17,Math.sin(a)*.17],.010,'#aeb7b9',6);}
    wk.ball(-.012,0,0,.022,.042,.042,DARK,12);
    const rim=wk.build(paint),group=new T.Group();group.add(rim);group.position.set(...HELM.wheel);group.rotation.z=.55;scene.hull.add(group);
    const lk=make();lk.rod([0,0,0],[0,.13,0],.009,'#b9c2c4',6);soft(lk,0,.145,0,.032,.042,.05,DARK,{r:.012});
    const lever=lk.build(paint);lever.position.set(...HELM.lever);scene.hull.add(lever);
    return {propeller,rudder,gates,wedge,wheel:{group,rim,lever},spin:0};
  }
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,kit=new Kit(T);
    const gloss=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.32,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:.6,side:T.DoubleSide});
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.6,envMapIntensity:.35}),steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.85,envMapIntensity:.9});
    shell(kit);deck(kit);
    scene.deckMaterial=gloss;scene.hullMesh=kit.build(gloss);scene.hullMesh.name='wakeboard-hull';scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;scene.hull.add(scene.hullMesh);
    scene.laserHullSurfaces=[scene.hullMesh];
    const gear=moving(scene,paint,steel);scene.rudder=gear.rudder;
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.035,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const L=lines(),lamps=[lamp(3.3,L.sheer.y(3.3)+.09,L.sheer.z(3.3)-.05,'#3dff8b'),lamp(3.3,L.sheer.y(3.3)+.09,-L.sheer.z(3.3)+.05,'#ff4030'),lamp(-1.0,2.93,0,'#fffbe0')];
    const effects=new global.TackFastWater(scene);
    scene.craft={gear,wheel:gear.wheel,lamps,person,ride:new Ride(),effects,helm:0,time:null,side:0,wedge:0,top:2.9,grips:grips(lamps),lit:{motor:[gear.wheel.lever],bridge:[gear.wheel.group,gear.wheel.lever]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(lamps){
    const [x,y,z]=HELM.wheel,list=[{part:'bridge',a:[x,y-.2,z],b:[x,y+.2,z],r:.22},{part:'motor',a:[-3.0,1.2,0],b:[-2.3,1.3,0],r:.35},{part:'moor',a:[3.0,1.2,0],b:[3.4,1.25,0],r:.14}];
    for(const {position:p} of lamps)list.push({part:'lights',a:[p.x,p.y-.03,p.z],b:[p.x,p.y+.03,p.z],r:.12});
    return ()=>list;
  }
  // Seated to starboard: left hand on the wheel, right on the lever.
  function pose(scene,f,s){
    const T=scene.T,ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull,.7),deck=WELL.floor+.01;
    const feet=[{x:.06,y:deck,z:HELM.z-.12},{x:.02,y:deck,z:HELM.z+.14}],sink=Math.min(0,ride.sink)*.3;
    const pelvis={x:HELM.x+up.x*.10,y:WELL.floor+.66+sink,z:HELM.z+up.z*.06};
    const w=f.wheel.group.position,tilt=f.wheel.group.rotation.z,rim=.18,a=-.95-clamp(f.helm,-.9,.9),c=Math.cos(a),q=Math.sin(a);
    const left={x:w.x-Math.sin(tilt)*c*rim-.02,y:w.y+Math.cos(tilt)*c*rim,z:w.z+q*rim};
    const l=f.wheel.lever,angle=l.rotation.z,right={x:l.position.x-Math.sin(angle)*.14-.03,y:l.position.y+Math.cos(angle)*.14,z:l.position.z-.02};
    f.pose=body({pelvis,up:{x:up.x-.10,y:up.y,z:up.z},feet,hands:[right,left],bow:.08,lookDown:.04,lookYaw:clamp((s.omega??0)*.6,-.5,.5),knee:{x:.3,y:1,z:0},elbow:{x:-.45,y:-.75,z:0},spread:.26});
    f.pose.knuckles=[{x:0,y:.2,z:1},{x:0,y:c,z:q}];
    scene.posePerson(f.person,f.pose);
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model,g=s.gear||{};
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=(s.rudder||0)/c.rudderMax;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.06)):helm;f.wheel.rim.rotation.x=f.helm*Math.PI*1.6;
    const e=f.gear,own=m.engines?.[0]||{},rpm=Math.abs(own.rpm||0),gear=own.gear||0;e.rudder.rotation.y=s.rudder||0;
    const turns=rpm/60/c.propulsion.gear*(gear?1:0);e.spin=(e.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37):turns*dt)*Math.PI*2*(gear<0?-1:1))%(Math.PI*2);e.propeller.rotation.x=e.spin;
    // The gate on the other side from the wave swings out; the wedge tips down.
    for(const gate of e.gates)gate.rotation.y=gate.side*Math.max(0,-(g.surf||0)*gate.side)*.42;
    e.wedge.rotation.z=(g.wedge||0)*c.wedge.angle;
    f.wheel.lever.rotation.z=-global.TackShake.notch(own.order??m.order??0,gear)*.62+.12;
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
  }
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new global.SailingBoatDetails.Kit(T);
    furniture(kit,metal);platform(kit,metal);tower(kit,metal);screen(metal,glass);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#25343c',transparent:true,opacity:.62,roughness:.05,metalness:.1,envMapIntensity:1.7,depthWrite:false,side:T.DoubleSide}));panes.castShadow=false;panes.name='wakeboard-glass';scene.hull.add(panes);
    return {vaneAt:[-.82,2.95,0],vaneSize:.30,staff:[-2.95,1.2,-.85],flag:[.45,.32]};
  }
  global.TackWakeboard={build,update,fittings,HELM};
})(globalThis);
