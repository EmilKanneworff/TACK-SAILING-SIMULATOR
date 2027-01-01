/* Gummibåd 380, drawn over the lines the simulation sails on. Tubes, bands,
   floor, seat and engine were placed from photographs of a 3.8 m inflatable
   with an aluminium floor. The engine is black, with a tiller: the hand pushes
   it one way and the bow goes the other. The engine, its propeller, the tiller
   and the one at the tiller follow the simulation. No names or marks. */
(function(global){
  'use strict';
  const {soft,plank,dRing,valve,loft,pipe,frames,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const TUBE='#d3d3cc',WORN='#dedfd8',SEAM='#b4b5ae',BAND='#262c4f',RED='#c8322a',HULL='#c9cdca',STRAKE='#262c4f',BEAD='#4b5176',RUBBER='#3b4042',ALU='#bcc2c3',PAD='#c9ccc9',FLOOR='#a9b0b2',RIBBED='#959c9f',SEAT='#d2d5d2',BLACK='#121516',GLOSS='#08090a',STEEL='#c9d1d3',OAR='#b8bdbd',BLADE='#d9dcda';
  // The point the engine swings about, and the hand on the tiller.
  const PIVOT={x:-1.56,y:.30},TILLER=.60,SEATS=[-.62,.32],FLOOR_Y=-.02;
  const lines=()=>global.PowerboatLines.LINES.gummi,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));

  // The outline of the tubes from the port cone round the bow to the starboard one.
  function tubePath(){
    const v=lines().tube,xs=[...range(-1.88,-1.62,10),...range(-1.58,1.2,34),...range(1.24,1.90,30)],port=xs.map(x=>[x,v.y(x),-v.z(x),v.radius(x)]);
    let path=[...port,...port.slice(0,-1).reverse().map(([x,y,z,r])=>[x,y,-z,r])];
    for(let pass=0;pass<46;pass++)path=path.map((p,i)=>{
      const near=smooth(1.15,1.80,p[0]);if(!near||!path[i-1]||!path[i+1])return p;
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
    // The cloth is glued to the tube: its upper edge lies just inside the skin
    // of the tube as it is drawn, so the sea never shows between them.
    const path=tubePath(),seal=(x,y,z)=>{let near=null,d=1e9;for(const p of path){const q=Math.hypot(x-p[0],y-p[1],z-p[2]);if(p[2]>=-.001&&q<d){d=q;near=p;}}
      const t=Math.min(1,(near[3]-.015)/d);return [mix(near[0],x,t),Math.max(0,mix(near[2],z,t)),mix(near[1],y,t)];};
    const section=x=>{const k=L.keel(x),c=L.chineY(x),w=L.chineZ(x),top=seal(x,c,w);return [[x,0,k],[x,w*.5,mix(k,c,.5)-.004],[x,w,c],top];};
    // At the stem the whole end of the bottom is drawn up into the tubes.
    const rows=[...xs.map(section),section(L.stem).map(([x,z,y])=>seal(x,y,z))],n=rows[0].length;
    for(const s of [-1,1])for(let j=0;j<n-1;j++){
      const base=position.length/3,c=j===n-2?dark:light;
      rows.forEach(row=>{for(const q of [row[j],row[j+1]]){position.push(q[0],q[2],s*q[1]);color.push(c.r,c.g,c.b);}});
      for(let i=0;i<rows.length-1;i++){const a=base+i*2;if(s>0)index.push(a,a+2,a+1,a+1,a+2,a+3);else index.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.5,envMapIntensity:.5,side:T.DoubleSide}),scene.hull);mesh.castShadow=mesh.receiveShadow=true;mesh.name='gummi-hull';mesh.userData.unmirrored=true;return mesh;
  }

  // The transom stands by itself and is left out of the mirror in the water:
  // calm water showed it as a light floor between the tubes, with the leg
  // standing on it.
  function transom(scene,paint){
    const kit=new global.SailingBoatDetails.Kit(scene.T),L=lines();
    // The transom: a board in the same light grey cloth as the boat, cut to the
    // V of the bottom below and to the round of the tubes at its sides, so that
    // nothing of it hangs below the hull. A rubber cap along its top, and a pad
    // where the clamps bite.
    {
      const x=L.transom,k=L.keel(x),c=L.chineY(x),w=L.chineZ(x),tz=L.tube.z(x),ty=L.tube.y(x),r=L.tube.radius(x),top=.385;
      const inner=a=>[tz-r*Math.cos(a)+.006,ty+r*Math.sin(a)];
      const half=[[0,k+.004],[w*.5,mix(k,c,.5)],[w-.01,c+.004],...[-.5,-.25,0,.25,.5,.75].map(inner),[tz-r*.55,top]];
      const shape=new kit.T.Shape();[...half,...half.slice().reverse().map(([z,y])=>[-z,y])].forEach(([z,y],i)=>shape[i?'lineTo':'moveTo'](z,y));
      const board=new kit.T.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:true,bevelThickness:.006,bevelSize:.006,bevelSegments:1,curveSegments:4});
      board.rotateY(Math.PI/2).translate(x-.046,0,0);kit.add(board,'#c2c6c3');
      const wide=tz-r*.55;
      // A rounded rubber cap along the top, and the ribbed pad in its frame.
      plank(kit,x-.026,top+.008,0,.066,.024,2*wide+.02,RUBBER,{p:8,e:.01});
      soft(kit,x-.050,.29,0,.014,.16,.32,'#9ea4a6',{r:.006,seg:3});
      for(const y of [.245,.275,.305,.335])kit.box(x-.058,y,0,.004,.008,.28,'#848a8c');
      // The drain plug low in the middle, a D-ring and a hand grip each side.
      kit.rod([x-.046,k+.05,0],[x-.066,k+.05,0],.022,RUBBER,10);kit.rod([x-.066,k+.05,0],[x-.076,k+.05,0],.012,'#16191a',8);
      for(const s of [-1,1]){
        dRing(kit,[x-.048,.16,s*.27],[-1,0,0],[0,0,1],STEEL,.032);soft(kit,x-.048,.19,s*.27,.008,.05,.08,PAD,{r:.003,seg:3});
        pipe(kit,[[x-.04,.33,s*.23],[x-.085,.33,s*.23],[x-.085,.33,s*.33],[x-.04,.33,s*.33]],.009,RUBBER,{round:.025,sides:6,caps:false,steps:2});
        soft(kit,x-.028,top-.03,s*(wide-.02),.072,.09,.05,PAD,{r:.02,seg:3});
      }
    }
    const mesh=kit.build(paint);mesh.name='gummi-transom';mesh.userData.unmirrored=true;mesh.castShadow=mesh.receiveShadow=true;scene.hull.add(mesh);
  }

  // Floor boards, seat, tank and oars.
  function inside(kit,metal,list){
    const L=lines(),half=x=>Math.max(.04,Math.min(L.chineZ(x)+.02,L.tube.z(x)-L.tube.radius(x)+.01));
    // Aluminium boards, ribbed, with the joins between them.
    const xs=range(-1.40,1.25,14);
    for(let i=0;i<xs.length-1;i++){const [a,b]=[xs[i],xs[i+1]],ya=Math.max(FLOOR_Y,L.keel(a)+.11),yb=Math.max(FLOOR_Y,L.keel(b)+.11);kit.quad([a,ya,half(a)],[b,yb,half(b)],[b,yb,-half(b)],[a,ya,-half(a)],FLOOR);}
    const floorY=x=>Math.max(FLOOR_Y,L.keel(x)+.11);
    for(const x of [-.72,0,.62])pipe(kit,[[x,floorY(x)-.001,-half(x)+.02],[x,floorY(x)-.001,half(x)-.02]],.009,RIBBED,{sides:6});
    // The rounded aluminium edge round the boards, closed across the bow end.
    const edge=range(-1.40,1.25,11).map(x=>[x,floorY(x)+.004,half(x)-.014]);
    pipe(kit,[...edge,...edge.slice().reverse().map(([x,y,z])=>[x,y,-z])],.015,ALU,{round:.07,sides:8,steps:2});
    for(let k=-3;k<=3;k++)kit.box(-.25,FLOOR_Y+.003,k*.1,2.1,.004,.008,RIBBED);
    // Two seats across the boat, their ends on the tubes, each in a grey loop.
    for(const x of SEATS){const y=L.tube.y(x)+.10,w=2*(L.tube.z(x)-.02);
      // A rounded board with its stiffening rail under it.
      plank(kit,x,y,0,.22,.031,w,SEAT,{p:3.2,e:.015,sides:32});
      for(const d of [-.108,.108])pipe(kit,[[x+d,y,-w/2+.03],[x+d,y,w/2-.03]],.0175,ALU,{sides:10});
      plank(kit,x,y-.03,0,.19,.03,w-.5,'#c3c7c4',{p:3.2,e:.014,sides:20});
      for(const s of [-1,1]){plank(kit,x,y+.004,s*(w/2-.13),.272,.044,.10,'#aeb3b0',{p:5,e:.016,sides:20});for(const d of [-.085,.085])kit.drum(x+d,y+.027,s*(w/2-.13),.011,.006,STEEL,.009,8);}}
    // The red tank on the floor, strapped down, its hose to the engine.
    soft(kit,.08,FLOOR_Y+.11,-.10,.34,.21,.24,RED,{r:.04});soft(kit,.08,FLOOR_Y+.23,-.10,.16,.03,.06,'#a9261f',{r:.015});kit.drum(.22,FLOOR_Y+.23,-.02,.032,.03,BLACK);
    for(const x of [-.02,.18])soft(kit,x,FLOOR_Y+.11,-.10,.035,.222,.252,'#2a2e30',{r:.04,seg:3});
    pipe(kit,[[.20,FLOOR_Y+.17,.0],[.20,FLOOR_Y+.03,.24],[-.6,FLOOR_Y+.03,.20],[-1.2,FLOOR_Y+.06,.10],[-1.40,.30,.05]],.008,BLACK,{round:.12,sides:5,caps:false,steps:3});
    // Two oars stowed low along the inside of the tubes, blades aft, under the
    // thwarts and the legs: people sit on top of the tubes.
    for(const s of [-1,1]){
      const at=x=>{const r=L.tube.radius(x)+.02,d=.12+.035*smooth(.2,.6,x);return [x,L.tube.y(x)-d,s*(L.tube.z(x)-Math.sqrt(r*r-d*d))];};
      pipe(metal,range(-.55,.92,7).map(at),.016,OAR,{sides:8,caps:false,steps:0});
      const blade=at(-.70);kit.ball(blade[0],blade[1]+.03,blade[2],.21,.048,.012,BLADE,16);
      kit.rod(at(.86),at(1.0),.022,BLACK,10);
      // The straps that hold it.
      for(const x of [-.40,.45]){const [,y,z]=at(x);soft(kit,x,y+.008,z+s*.006,.035,.05,.046,RUBBER,{r:.014,seg:3});}
      // The oarlock stands ready on top of the tube, between the places.
      const x=.40,r=L.tube.radius(x),y=L.tube.y(x)+r*.974,z=s*(L.tube.z(x)-r*.227);
      plank(kit,x,y+.004,z,.11,.02,.08,RUBBER,{p:3,e:.008,sides:16});
      pipe(kit,[[x-.026,y+.008,z],[x-.026,y+.04,z],[x,y+.05,z],[x+.026,y+.04,z],[x+.026,y+.008,z]],.009,'#16191a',{round:.02,sides:6,caps:false,steps:1});
    }
  }
  // Bands, handles, rubbing strake and lifeline on the tubes.
  function trimmings(kit,metal,list){
    const total=list.at(-1).run,at=run=>list.reduce((a,f)=>Math.abs(f.run-run)<Math.abs(a.run-run)?f:a),both=(from,to,...rest)=>{patch(kit,list,from,to,...rest);patch(kit,list,total-to,total-from,...rest);};
    // The navy band over the top and down the inside of each tube, broken at
    // the shoulder, and a red flash on the outside aft.
    // As on the boat in the photograph: navy over the top and the inside of the
    // after half, cut off on a slant, and the cones navy on top.
    both(.04,1.95,1.20,2.95,.008,BAND,10);both(1.95,2.25,1.45,2.95,.008,BAND,8);both(2.25,2.45,1.80,2.95,.008,BAND,6);
    // The rubbing strake: a broad navy rubber low along the outside, with a
    // raised bead down its middle.
    both(.05,total/2-.01,-.44,-.18,.016,STRAKE,3);both(.08,total/2-.04,-.34,-.28,.024,BEAD,2);
    // The taped seams where the lengths of cloth are joined, and at the cones.
    for(const q of [.34,.62,1.55,2.55]){both(q-.03,q+.03,-1.25,-.46,.003,SEAM,4);both(q-.03,q+.03,-.16,1.18,.003,SEAM,7);}
    // A valve to each chamber, on the inside where no one sits on it.
    for(const run of [1.36,total-1.36,total/2-.55]){const f=at(run),p=onTube(f,2.75),n=p.clone().sub(f.p);valve(kit,p.toArray(),n.toArray(),PAD,'#2a2e30');}
    // Handles on the bands, and on the cones aft.
    for(const [run,angle] of [[.55,.05],[1.5,.05],[2.9,.05],[1.0,2.2],[2.1,2.2]])for(const f of [at(run),at(total-run)]){
      const a=onTube(at(f.run-.07),angle,.012),b=onTube(at(f.run+.07),angle,.012),up=onTube(f,angle,.05);patch(kit,list,f.run-.11,f.run+.11,angle-.16,angle+.16,.005,PAD,3);pipe(kit,[a.toArray(),a.clone().lerp(up,.9).toArray(),b.clone().lerp(up,.9).toArray(),b.toArray()],.012,'#b3b8b5',{round:.035,sides:6,caps:false,steps:2});
      // The black grip round the middle of the strap.
      pipe(kit,[a.clone().lerp(up,.9).lerp(b.clone().lerp(up,.9),.2).toArray(),a.clone().lerp(up,.9).lerp(b.clone().lerp(up,.9),.8).toArray()],.017,RUBBER,{sides:6,caps:false});}
    // The lifeline round the outside, from eye to eye.
    const eyes=[.45,.95,1.45,1.95,2.45,2.95,3.45,total/2-.02];
    for(const start of [0,1]){let last=null;for(const run of eyes){
      const f=at(start?total-run:run),p=onTube(f,.85,.012);dRing(metal,p.toArray(),p.clone().sub(f.p).toArray(),f.t.toArray(),STEEL,.03);patch(kit,list,f.run-.06,f.run+.06,.66,1.04,.004,PAD,3);
      if(last!=null){const n=7,q=[];for(let i=0;i<=n;i++){const t=i/n,g=at(mix(start?total-last:last,f.run,t));q.push(onTube(g,.85-.30*4*t*(1-t),.014).toArray());}pipe(kit,q,.008,'#1d2448',{sides:5,caps:false,round:.02,steps:1});}
      last=run;}}
    // Bow handle and towing eye.
    const L=lines(),y=L.tube.y(1.78)+L.tube.radius(1.78);global.SailingBoatDetails.mark('moor',[kit,metal],()=>{plank(kit,1.74,y+.01,0,.17,.03,.11,'#b9bdba',{p:3,sides:18});pipe(kit,[[1.70,y+.02,-.035],[1.70,y+.055,-.025],[1.70,y+.055,.025],[1.70,y+.02,.035]],.008,RUBBER,{round:.02,sides:6,caps:false,steps:2});metal.place(new metal.T.TorusGeometry(.028,.007,6,14),STEEL,1.92,.30,0,0,0,0);});
  }

  /* The engine, drawn about the point it steers round: a black cowl over a
     short leg, a three-blade propeller, and a tiller with a twist grip. */
  function engine(scene,paint,gloss,metalPaint){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,cowl=new Kit(T),leg=new Kit(T),bright=new Kit(T),X=-.10,ring=(y,a,b,x=X,tilt=0,p=4)=>({x,y,a,b,p,tilt});
    // Cowl: a round back and crown over a lower pan, with a rubber seal between.
    loft(cowl,[ring(.176,.13,.095,X+.02,0,2.6),ring(.186,.165,.12,X+.02,0,2.8),ring(.22,.208,.148,X,0,3),ring(.29,.224,.160,X,0,3.2)],BLACK,{cap:true,sides:34});
    loft(cowl,[ring(.286,.232,.167,X,0,3.2),ring(.298,.232,.167,X,0,3.2)],'#3a3f42',{sides:34,cap:false});
    loft(cowl,[ring(.298,.226,.162,X,0,3.2),ring(.31,.232,.167,X,0,3.3),ring(.40,.236,.170,X,0,3.4),ring(.47,.232,.166,X-.004,-.02,3.2),ring(.51,.218,.154,X-.008,-.04,3),ring(.538,.19,.132,X-.01,-.05,2.8),ring(.556,.15,.10,X-.012,-.045,2.5),ring(.567,.095,.058,X-.013,-.03,2.2),ring(.571,.04,.024,X-.014,-.015,2)],GLOSS,{sides:34});
    // The silver stripe along each side, the air intake and the carrying handle
    // at the back, and the latch and starter grip at the front.
    for(const s of [-1,1]){pipe(cowl,[[X-.17,.355,s*.163],[X-.05,.362,s*.171],[X+.12,.385,s*.163]],.006,'#8b9498',{sides:5,round:.1,steps:4});soft(cowl,X-.06,.485,s*.158,.13,.022,.012,'#26292b',{r:.005,seg:3});}
    soft(cowl,X-.228,.355,0,.016,.028,.16,'#26292b',{r:.008});
    pipe(cowl,[[X-.215,.335,-.075],[X-.265,.33,-.06],[X-.265,.33,.06],[X-.215,.335,.075]],.012,'#26292b',{round:.03,sides:8,caps:false,steps:3});
    soft(cowl,X+.228,.295,0,.028,.05,.05,'#4a5054',{r:.01,seg:3});
    cowl.rod([X+.215,.39,.05],[X+.262,.39,.05],.010,STEEL,8);soft(cowl,X+.272,.39,.05,.03,.032,.085,'#16191a',{r:.014});
    // Leg, plate, gearcase and skeg.
    loft(leg,[ring(-.44,.13,.035,-.06,0,2),ring(-.10,.12,.040,-.05,0,2.2),ring(.10,.15,.07,X+.02,0,2.6),ring(.18,.16,.10,X+.02,0,3)],BLACK,{sides:22});
    soft(leg,-.10,-.445,0,.34,.012,.17,BLACK,{r:.005});
    leg.place(new T.SphereGeometry(1,16,10),BLACK,-.10,-.70,0,0,0,0,.20,.045,.045);leg.place(new T.CylinderGeometry(.044,.036,.08,14),BLACK,-.23,-.70,0,0,0,Math.PI/2);
    loft(leg,[ring(-.86,.035,.004,-.12,0,2),ring(-.78,.06,.006,-.10,0,2),ring(-.68,.10,.010,-.08,0,2)],BLACK,{sides:14});
    loft(leg,[ring(-.70,.06,.022,-.05,0,2),ring(-.44,.06,.022,-.05,0,2)],BLACK,{sides:14});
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
    const tiller=arm.build(paint),propeller=screw.build(metalPaint),head=cowl.build(gloss),lower=leg.build(paint);propeller.position.set(-.29,-.70,0);steer.add(head,lower,tiller,propeller);
    const power=global.SailingBoatDetails.badge(T,'20 hk',.22,.085);power.position.set(X-.236,.455,0);steer.add(power);scene.hull.add(tilt,hinge);tilt.name='gummi-engine';
    // Where cooling water leaves her; exhaust-spray.js draws it while she runs.
    const jet=new T.Object3D();jet.position.set(X-.13,.12,.06);steer.add(jet);
    return {tilt,steer,propeller,jet,tiller,spin:0,parts:{head:[head],leg:[lower],badge:power,outlets:[jet],propeller}};
  }

  function build(scene){
    const T=scene.T,list=tubeFrames(T);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,envMapIntensity:.35}),gloss=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.35,metalness:0,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:.55}),steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.85,envMapIntensity:.95});
    scene.deckMaterial=paint;scene.hullMesh=shell(scene);const skin=tubes(scene,list);
    scene.laserHullSurfaces=[scene.hullMesh,skin];transom(scene,paint);
    const motor=engine(scene,paint,gloss,steel);scene.rudder=motor.steer;
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const effects=new global.TackFastWater(scene);
    scene.craft={list,engines:[motor],motor,person,ride:new Ride(),effects,helm:0,time:null,trim:null,top:.9,grips:grips(),lit:{motor:[motor.tilt],bridge:[motor.tiller]},detach:()=>effects.dispose()};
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
    // Sitting on the inner side of the starboard tube by the engine, his back to
    // the water, both legs inside and his feet on the floor. The body is drawn
    // facing ahead and turned in about the hips.
    const L=lines(),seat=L.tube.y(-1.05)+L.tube.radius(-1.05)+.03,lean=s.motor?.lean||0,pelvis={x:-1.02+up.x*.2+.20*lean,y:seat-.01+Math.min(0,ride.sink)*.3,z:.54};
    const turn=1.05,c=Math.cos(turn),n=Math.sin(turn);
    // From the boat's axes into the body's, and back.
    const into=p=>{const x=p.x-pelvis.x,z=p.z-pelvis.z;return {x:pelvis.x+x*c-z*n,y:p.y,z:pelvis.z+x*n+z*c};};
    const out=p=>{const x=p.x-pelvis.x,z=p.z-pelvis.z;return {x:pelvis.x+x*c+z*n,y:p.y,z:pelvis.z-x*n+z*c};};
    const ahead=(a,side)=>out({x:pelvis.x+a,y:FLOOR_Y+.03,z:pelvis.z+side});
    const feet=[ahead(.50,.17),ahead(.46,-.15)];
    // Left hand on the tiller, the right on the tube beside the hip.
    const g=grip(f),left={x:g.x,y:g.y+.02,z:g.z},right={x:-.86,y:seat-.03,z:.74};
    // Leaning forward (F) he bends from the hips towards the bow.
    const glance=clamp((s.angularVelocity??s.yawRate??0)*.6,-.5,.5),u=into({x:pelvis.x+up.x+.42*lean,y:up.y,z:pelvis.z+up.z});
    const pose=body({pelvis,up:{x:u.x-pelvis.x,y:up.y,z:u.z-pelvis.z},feet:feet.map(into),hands:[right,left].map(into),bow:.20+.20*lean,lookDown:.06-.10*lean,lookYaw:glance+.25,knee:{x:1,y:.6,z:0},elbow:{x:-.2,y:-.8,z:0},spread:.22});
    for(const k of ['chest','head'])pose[k]=out(pose[k]);
    for(const k of ['hips','feet','shoulders','hands','knees','elbows'])pose[k]=pose[k].map(out);
    pose.facing=turn;pose.lookYaw+=turn;f.pose=pose;
    f.pose.knuckles=[{x:0,y:1,z:0},{x:0,y:0,z:-1}];
    scene.posePerson(f.person,f.pose);
  }
  // A small twin shakes on its clamps, and rocks on them when the gear bites.
  const shake=(s,e,trim,rpm)=>global.TackShake.outboard('gummi',s,e,0,trim,rpm);
  // Drawn only. At half speed a small inflatable stands with her bow up over her
  // own bow wave. The simulation planes her through that range almost at once,
  // so the drawing lifts the bow there, about the foot of the transom, and leaves
  // her forces and her speed alone. Metres a second in, radians out.
  const BOW_UP=9*Math.PI/180,TRANSOM=1.8;
  const bowUp=(speed,pitch)=>smooth(3,4.1,speed)*(1-smooth(5.6,7.7,speed))*Math.max(0,BOW_UP-pitch);
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model,e=f.motor,own=m.engines?.[0]||{},rpm=Math.abs(own.rpm||0);
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const rise=bowUp(Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0)),s.pitch||0);
    f.rise=f.time!=null&&s.time>f.time&&s.time-f.time<.5?f.rise+(rise-f.rise)*(1-Math.exp(-(s.time-f.time)/.4)):rise;
    scene.hull.rotation.z+=f.rise;scene.boatRoot.position.y+=TRANSOM*Math.sin(f.rise);
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=s.rudder||0;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.05)):helm;
    const trim=m.trim||0;f.trim=dt?mix(f.trim??trim,trim,1-Math.exp(-dt/.18)):trim;
    e.steer.rotation.y=f.helm;shake(s,e,f.trim,rpm);
    global.TackCraftKit.sizeEngine(scene.T,c,e,e.parts);
    const turns=rpm/60/c.propulsion.gear*(own.gear?1:0),way=(own.gear||0)<0?-1:1;
    e.spin=(e.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37):turns*dt)*Math.PI*2*way)%(Math.PI*2);e.propeller.rotation.x=e.spin;
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
    global.TackExhaust.outboard(scene,s,dt,env,[e],.3);
  }
  function fittings(kit,metal,scene){
    const list=scene.craft.list;inside(kit,metal,list);trimmings(kit,metal,list);
    return {vaneAt:[-1.5,.9,-.5],vaneSize:.2,vane:false};
  }
  global.TackGummi={build,update,fittings,PIVOT,bowUp};
  Object.assign(global.TackBoatViews??={},{gummi:global.TackGummi});
})(globalThis);
