/* Langskibet: a long clinker built oak ship with high stem and stern, one
   square sail on a yard, thirty oars a side and a steering oar over the
   starboard quarter. Axes of the hull: x forward, y up from the still
   waterline, z starboard. Below the gunwale the shell is the very surface the
   buoyancy is worked out from; the sheer and the posts rise above it.
   What moves (oars, rowers' bodies, heads and arms) is drawn as instances;
   everything else that does not move, the rowers' legs and sea chests too, is
   merged into the two meshes of the fittings. */
(function(global){
  'use strict';
  const {clamp,mix,smooth}=global.TackCraftKit;
  const D=Math.PI/180,B=()=>global.SailingBoats,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
  const OAK=['#8c6035','#80562e','#966a3c','#85592f'],TAR='#2b2119',INSIDE=['#a97d4d','#9c7043'],POST='#6e4826',DARK='#2a1f16',WOOL='#e4d8bb';
  const STRAKES=8,LAP=.06;
  // Oars: how high the port is, how far they sweep and dip.
  const PORT_Y=.82,CATCH=28*D,FINISH=-24*D,DIP=14*D,LIFT=-3*D;
  // The blade is the outer part of the oar. In the drive its neck lies this deep,
  // so that all of the blade is covered and none of the loom; in the recovery its
  // tip clears the water by this much. The ports allow no more than these angles.
  const BLADE=.9,COVER=.10,CLEAR=.42,DIP_MIN=-17*D,DIP_MAX=36*D;
  // The nearest a handle comes to the middle line.
  const HANDLE_GAP=.04;
  // Rowers: seat, hip and where the hip sits forward of the port.
  const SEAT=.62,HIP=.73,AFT_OF_PORT=.40;
  const TUNICS=['#7b3f2e','#3f5560','#6a6a42','#8a7350','#4c4440','#9a5b35','#566b52','#6f5a6e'];
  const SKIN='#b97f5c',IRON='#4a4641',ROPE='#8d7a55',CARVE='#3a2616';
  // Half the shoulders of a rower, and the two bones of his arm.
  const SHOULDER=.19,UPPER=.31,FORE=.32;
  // Three kinds of head, so the benches do not look cast in one mould.
  const HEADS=[{beard:'#7a5634',helmet:true},{hair:'#c49a52',beard:'#b88c4a',long:true},{hair:'#5a3a24',beard:'#8a4a28'}];

  const sheer=x=>1.05*clamp((Math.abs(x)-6.5)/8.15,0,1)**2.1;
  const gunwale=(m,x)=>m.deckY+sheer(x);
  // Half breadth of the shell at one height.
  function breadthAt(m,x,y){
    const w=B().halfBeamAt(m,x);if(y>=m.deckY)return w;
    let low=0,high=w;
    for(let i=0;i<20;i++){const mid=(low+high)/2;if(B().hullBottom(m,x,mid)<y)low=mid;else high=mid;}
    return low;
  }
  // One section from the keel to the gunwale as [y,z], with its girth.
  function section(m,x){
    const w=B().halfBeamAt(m,x),points=[];
    for(let i=0;i<=28;i++){const z=w*Math.sin(i/28*Math.PI/2);points.push([B().hullBottom(m,x,z),z]);}
    const top=gunwale(m,x);
    for(let i=1;i<=6;i++)points.push([mix(m.deckY,top,i/6),w]);
    const length=[0];for(let i=1;i<points.length;i++)length.push(length[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
    return t=>{
      const s=clamp(t,0,1)*length.at(-1);let k=1;while(k<points.length-1&&length[k]<s)k++;
      const f=clamp((s-length[k-1])/Math.max(1e-6,length[k]-length[k-1]),0,1),[ya,za]=points[k-1],[yb,zb]=points[k],y=mix(ya,yb,f),z=mix(za,zb,f);
      // The way out of the planking here.
      const dy=yb-ya,dz=zb-za,l=Math.hypot(dy,dz)||1;return {y,z,ny:-dz/l,nz:dy/l};
    };
  }

  // Rows of points [x,y,z] joined into one surface, each point its colour.
  function sheet(T,rows,tint,flip,into){
    const base=into.position.length/3,n=rows[0].length;
    rows.forEach((row,i)=>row.forEach((p,j)=>{into.position.push(...p);const c=new T.Color(tint(i,j,p));into.color.push(c.r,c.g,c.b);}));
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){const a=base+i*n+j,b=a+n;if(flip)into.index.push(a,b,a+1,a+1,b,b+1);else into.index.push(a,a+1,b,a+1,b+1,b);}
  }
  function finish(scene,into,material,name){
    const T=scene.T,g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(into.position,3));g.setAttribute('color',new T.Float32BufferAttribute(into.color,3));
    g.setIndex(into.index);g.computeVertexNormals();
    const mesh=scene.mesh(g,material,scene.hull);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;return mesh;
  }
  const empty=()=>({position:[],color:[],index:[]});

  /* ---- The shell --------------------------------------------------------- */
  function shell(scene){
    const T=scene.T,m=scene.model,end=m.hullSections.at(-1)[0];
    // Stations lie closer towards the ends, where she turns fastest.
    const xs=range(-1,1,54).map(q=>end*Math.sin(q*Math.PI/2*.94)/Math.sin(Math.PI/2*.94)),sections=xs.map(x=>section(m,x));
    const out=empty(),inside=empty();
    for(const side of [-1,1])for(let k=0;k<STRAKES;k++){
      const t0=k/STRAKES,t1=(k+1)/STRAKES;
      const at=(i,t,off)=>{const q=sections[i](t);return [xs[i],q.y+q.ny*off,side*(q.z+q.nz*off)];};
      // A plank: its lower edge stands proud over the plank below.
      const face=xs.map((x,i)=>[at(i,t0,LAP),at(i,mix(t0,t1,.18),LAP*.82),at(i,mix(t0,t1,.66),LAP*.34),at(i,t1,.004)]);
      // Each catches the light on its lower edge and lies in shade under the next.
      const lit=[1.22,1.04,.86,.56];
      const lip=xs.map((x,i)=>[at(i,t0,0),at(i,t0,LAP)]);
      // Planks are scarfed from shorter lengths, each with its own tone.
      const tone=(x,y)=>y<.04?TAR:OAK[(k+Math.floor((x+31+k*2.3)/6.1))%OAK.length];
      sheet(T,face,(i,j,p)=>new T.Color(tone(p[0],p[1])).multiplyScalar(lit[j]),side<0,out);
      sheet(T,lip,(i,j,p)=>p[1]<.04?'#17110d':DARK,side<0,out);
      sheet(T,xs.map((x,i)=>[at(i,t0,-.055),at(i,t1,-.055)]).filter((_,i)=>i%2===0||i===xs.length-1),(i,j,p)=>INSIDE[k%2],side>0,inside);
    }
    const material=scene.materials.shell=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,envMapIntensity:.25,side:T.DoubleSide,bumpMap:scene.detailTexture('deck'),bumpScale:.002});
    for(const part of [out,inside]){part.uv=[];for(let i=0;i<part.position.length;i+=3)part.uv.push(part.position[i]*.5,part.position[i+1]*2);}
    for(const [part,name] of [[out,'longship-shell'],[inside,'longship-ceiling']]){
      const mesh=finish(scene,part,material,name);mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(part.uv,2));
      if(name==='longship-shell')scene.hullMesh=mesh;
    }
  }

  /* ---- The square sail --------------------------------------------------- */
  const COLS=24,ROWS=20;
  function cloth(scene){
    const T=scene.T,map=scene.sailPaint(1024,1024,q=>{
      q.fillStyle=WOOL;q.fillRect(0,0,1024,1024);
      // Broad stripes of madder dyed wool, and the narrow widths sewn together.
      for(let i=0;i<9;i++)if(i%2){q.fillStyle='#9c4a2c';q.fillRect(i*1024/9,0,1024/9,1024);}
      let n=7;const rnd=()=>(n=(n*16807)%2147483647)/2147483647;
      for(let i=0;i<9000;i++){q.fillStyle=rnd()<.5?'rgba(60,40,20,.07)':'rgba(255,248,225,.08)';q.fillRect(rnd()*1024,rnd()*1024,2+rnd()*5,6+rnd()*26);}
      q.strokeStyle='rgba(70,45,25,.35)';q.lineWidth=2.5;
      for(let i=1;i<18;i++){q.beginPath();q.moveTo(i*1024/18,0);q.lineTo(i*1024/18,1024);q.stroke();}
      q.strokeStyle='rgba(70,48,28,.8)';q.lineWidth=14;q.strokeRect(7,7,1010,1010);
    });
    const position=new Float32Array((COLS+1)*(ROWS+1)*3),uv=[],index=[];
    for(let j=0;j<=ROWS;j++)for(let i=0;i<=COLS;i++)uv.push(i/COLS,1-j/ROWS);
    for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){const a=j*(COLS+1)+i,b=a+COLS+1;index.push(a,b,a+1,a+1,b,b+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(position,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    const material=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.92,envMapIntensity:.25,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.07});
    const mesh=scene.mesh(g,material,scene.boomPivot);mesh.name='longship-sail';mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  // A point of the sail in the axes of the yard: u across, v down from the yard.
  function sailPoint(scene,u,v,set){
    const m=scene.model,head=m.boomY+m.sailLuff*set.scale,width=m.boomLength*mix(.97,.93,v),across=(u-.5)*width;
    const round=Math.sin(Math.PI*clamp(.06+u*.88,0,1)),down=Math.sin(Math.PI*clamp(v*.72,0,1));
    const belly=set.belly*(.15+.85*round)*down*(v>.001?1:0);
    const flog=set.flog*v*(.35+.65*Math.abs(u-.5)*2)*Math.sin(set.phase*1.7+u*14+v*5)*.55+set.flog*v*Math.sin(set.phase*2.9-u*23+v*11)*.18;
    // A full sail lifts its foot; the corners are held down by their sheets.
    const lift=Math.abs(set.belly)*.22*v*v*Math.sin(Math.PI*u);
    return [set.side*.27+belly+flog,head-.12-v*(head-.12-m.boomY-.25)+lift,across];
  }
  function trimSail(scene,s,dt){
    const L=scene.longship,sail=s.sail?.main,luff=clamp(sail?.luff??0,0,1),fill=clamp(s.rig?.fill??(1-luff),0,1);
    const side=clamp(s.rig?.sideBlend??(Math.sign(s.boom)||1),-1,1),aws=s.wind?.aws??0;
    L.phase+=dt*(2+aws*.55);
    const scale=clamp(sail?.luffScale??1,.15,1),set={scale,side,belly:side*1.75*fill*(1-.7*luff)*smooth(.3,5,aws),flog:luff*smooth(.8,7,aws),phase:L.phase};
    const p=L.sail.geometry.attributes.position;
    for(let j=0,k=0;j<=ROWS;j++)for(let i=0;i<=COLS;i++,k++)p.setXYZ(k,...sailPoint(scene,i/COLS,j/ROWS,set));
    p.needsUpdate=true;L.sail.geometry.computeVertexNormals();
    L.yard.position.set(side*.27,scene.model.boomY+scene.model.sailLuff*scale,0);
    return set;
  }

  /* ---- Instances --------------------------------------------------------- */
  // Parts of one instance, merged into one geometry with their own colours.
  function moulded(scene,build){const kit=new global.SailingBoatDetails.Kit(scene.T);build(kit);const mesh=kit.build(null);return mesh.geometry;}
  function instances(scene,geometry,count,material,name,shadow=true){
    const mesh=new scene.T.InstancedMesh(geometry,material,count);mesh.name=name;mesh.frustumCulled=false;mesh.castShadow=shadow;mesh.receiveShadow=true;scene.hull.add(mesh);return mesh;
  }
  function seats(m){
    const o=m.oars,list=[];
    for(const side of [-1,1])for(let i=0;i<o.each;i++){
      const x=mix(o.from,o.to,i/(o.each-1)),port=breadthAt(m,x,PORT_Y);
      // Where the oar lies when it is taken in.
      const cx=clamp(x,-8.4,8.4),room=Math.min(breadthAt(m,cx-2.6,1),breadthAt(m,cx+2.6,1),breadthAt(m,cx,1));
      list.push({side,i,x,port,hip:Math.max(.30,port-1.02),
        // Which head he has, and how far it is turned.
        kind:(i*2+(side>0?1:0)+(i>>2))%HEADS.length,turned:((i*7+(side>0?3:0))%9-4)*.07,
        stow:[cx-1.35+(i%2?.18:-.18),.99+.05*(i%4),side*Math.max(.12,room-.14-.075*(i%3))]});
    }
    return list;
  }
  // Darkens or colours the points of a moulded part between two heights.
  function paintBand(T,g,from,to,color,keep=0){
    const p=g.attributes.position,c=g.attributes.color,tone=new T.Color(color);
    for(let i=0;i<p.count;i++){const y=p.getY(i);if(y>=from&&y<=to)c.setXYZ(i,mix(tone.r,c.getX(i),keep),mix(tone.g,c.getY(i),keep),mix(tone.b,c.getZ(i),keep));}
    return g;
  }
  // The trunk of a rower, seen from the hip, facing aft (towards -x): the skirt
  // of his tunic, a belted waist and broad shoulders.
  function torso(scene){
    const K=global.TackCraftKit,ring=(y,a,b,x=0)=>({x,y,a,b,p:2.4});
    return paintBand(scene.T,moulded(scene,kit=>K.loft(kit,[ring(-.08,.135,.175),ring(.035,.103,.140),ring(.075,.098,.132),ring(.115,.102,.140),ring(.30,.128,.172,-.012),ring(.43,.112,.215),ring(.505,.082,.182),ring(.55,.05,.066)],'#ffffff',{sides:7})),.06,.09,'#4a4038');
  }
  function head(scene,look){
    const T=scene.T;
    return moulded(scene,kit=>{
      const dome=(x,y,z,sx,sy,sz,color,to,rz=0,sides=7,rows=3)=>kit.place(new T.SphereGeometry(1,sides,rows,0,Math.PI*2,0,to),color,x,y,z,0,0,rz,sx,sy,sz);
      kit.rod([0,.52,0],[-.004,.61,0],.047,SKIN,5,.043,true);
      kit.place(new T.SphereGeometry(1,7,4),SKIN,-.012,.672,0,0,0,0,.094,.116,.090);
      // Nose and eyes, on the side he faces.
      kit.place(new T.ConeGeometry(.019,.052,3,1,true),SKIN,-.108,.668,0,0,0,.35);
      for(const z of [-.031,.031])kit.quad([-.107,.686,z-.010],[-.107,.686,z+.010],[-.105,.699,z+.010],[-.105,.699,z-.010],'#2a1d15');
      // The beard hangs from the jaw onto the chest.
      kit.place(new T.SphereGeometry(1,5,3),look.beard,-.062,.605,0,0,0,-.28,.050,.070,.066);
      if(look.helmet){
        dome(-.008,.698,0,.113,.114,.107,IRON,Math.PI*.54);
        kit.box(-.111,.680,0,.016,.062,.022,'#6a645c');
      }else{
        dome(.004,.690,0,.106,.112,.103,look.hair,Math.PI*.55,-.45);
        kit.place(new T.SphereGeometry(1,5,3),look.hair,.052,look.long?.615:.655,0,0,0,.2,.058,look.long?.115:.075,.088);
      }
    });
  }
  // A sleeve from the shoulder to the elbow, and a bare forearm ending in a
  // fist. Both are one unit long along y and are stretched to the joints.
  function limb(scene,rings,sides){
    const K=global.TackCraftKit;
    return moulded(scene,kit=>K.loft(kit,rings.map(([y,r])=>({y,a:r,b:r})),'#ffffff',{sides,cap:false}));
  }
  function crew(scene){
    const T=scene.T,m=scene.model,L=scene.longship,list=L.seats,n=list.length;
    const wood=new T.MeshStandardMaterial({vertexColors:true,roughness:.7,envMapIntensity:.2}),cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,envMapIntensity:.18});
    const out=m.oars.length-m.oars.loom,inboard=m.oars.loom;
    L.oars=instances(scene,moulded(scene,kit=>{
      kit.rod([-inboard,0,0],[-inboard+.35,0,0],.028,'#b08858',5);
      kit.rod([-inboard+.35,0,0],[.5,0,0],.052,'#b8925f',4,.052,true);
      kit.rod([.5,0,0],[out-.86,0,0],.045,'#b8925f',4,.030,true);
      // A long narrow blade that swells from the neck, its tip painted.
      kit.place(new T.CylinderGeometry(.092,.036,.82,6,1,true),'#c4a06c',out-.47,0,0,0,0,-Math.PI/2,1,1,.15);
      kit.place(new T.CylinderGeometry(.045,.092,.10,6),'#7c3b26',out-.01,0,0,0,0,-Math.PI/2,1,1,.15);
    }),n,wood,'longship-oars');
    L.bodies=instances(scene,torso(scene),n,cloth,'longship-rowers');
    L.heads=HEADS.map((look,kind)=>instances(scene,head(scene,look),list.filter(q=>q.kind===kind).length,cloth,'longship-heads-'+kind));
    L.arms=instances(scene,limb(scene,[[-.60,.012],[-.50,.072],[-.08,.060],[.54,.044]],4),n*2,cloth,'longship-arms',false);
    L.forearms=instances(scene,paintBand(T,limb(scene,[[-.56,.012],[-.48,.047],[.34,.028],[.44,.047],[.60,.014]],4),-1,1,SKIN),n*2,cloth,'longship-forearms',false);
    const tint=new T.Color(),used=HEADS.map(()=>0);
    list.forEach((q,k)=>{
      q.slot=used[q.kind]++;
      tint.set(TUNICS[(q.i*3+(q.side>0?1:0))%TUNICS.length]);L.bodies.setColorAt(k,tint);
      tint.multiplyScalar(.86);L.arms.setColorAt(2*k,tint);L.arms.setColorAt(2*k+1,tint);
    });
  }

  // The angle below level that puts the point `r` metres out along the oar at a
  // height `rise` over the port, on a hull that heels and pitches: `a` and `up`
  // are how much the oar's level and downward parts point at the sky.
  function dipFor(rise,r,a,up){
    const length=Math.hypot(a,up);
    return clamp(Math.atan2(a,up)-Math.asin(clamp(rise/(r*length),-1,1)),DIP_MIN,DIP_MAX);
  }

  /* ---- What the blades do to the water ----------------------------------- */
  // Drops where a blade goes in or comes out. `way` is how fast the blade moves
  // through the water there, in the sim's east and north.
  function burst(cloud,s,x,y,h,count,catching,wx,wy){
    for(let i=0;i<count;i++){
      const big=i<2,rx=Math.random()-.5,ry=Math.random()-.5,up=(catching?.5:.35)+Math.random()*(catching?1.5:1),throwing=catching?.25:.5;
      cloud.add(x+rx*.45,y+ry*.45,h+.04,s.vx*.4+wx*throwing+rx*1.1,s.vy*.4+wy*throwing+ry*1.1,big?up*.45:up,s.time-Math.random()*.04,
        big?.9:.45+.35*Math.random(),big?.17+.08*Math.random():.035+.06*Math.random()**2,big?.35:.02,big?.55:.9,.97+2,big?5:9.8,h+.02,wx*.3+rx,wy*.3+ry);
    }
  }
  // The eddies a blade leaves lie on the sea itself: they are laid in the foam
  // picture (foam-map.js), which keeps them where they are while she draws away.
  function puddle(L,x,z,catching){
    if(L.puddleCount>=L.puddles.length/3)return;
    const k=L.puddleCount++*3;L.puddles[k]=x;L.puddles[k+1]=z;L.puddles[k+2]=catching?1:0;
  }

  // One bone of an arm, laid from one joint to the next.
  function segment(t,mesh,i,from,to){
    const length=t.shaft.subVectors(to,from).length()||1;
    t.at.position.copy(from).addScaledVector(t.shaft,.5);t.at.quaternion.setFromUnitVectors(t.up,t.shaft.divideScalar(length));
    t.at.scale.set(1,length,1);t.at.updateMatrix();mesh.setMatrixAt(i,t.at.matrix);t.at.scale.copy(t.one);
  }

  // Oars and rowers for one instant of the stroke. Without `s` they are not yet
  // at sea and take no notice of the water.
  function row(scene,oars,s,env){
    const L=scene.longship,m=scene.model,T=scene.T;
    const out=clamp(oars?.out??0,0,1),phase=((oars?.phase??0)%1+1)%1,turn=oars?.turn??0;
    // Out on the sea the blades follow it, so they move with the clock as well.
    const key=out.toFixed(3)+'|'+(out?phase.toFixed(3)+'|'+(s?.time??''):'')+'|'+(Math.abs(turn)>.5?Math.sign(turn):0);
    if(s)L.now=s.time;
    if(key===L.key)return;L.key=key;
    const drive=phase<.4,p=drive?smooth(0,.4,phase):1-smooth(.4,1,phase),wet=phase<.5?1-smooth(.36,.46,phase):smooth(.93,1,phase),run=smooth(0,1,out);
    // The blade is turned square before it goes in, and flat only once it is out.
    const square=phase<.5?1-smooth(.42,.50,phase):smooth(.84,.93,phase);
    // The sea as it is drawn: the waves, and the hulls' own on top of them.
    const sea=s&&out>0?scene.P.waterForInstant(s.time,env)?.height??scene.P.waveHeightAt:null,hulls=scene.hullWater;
    const dt=s&&L.rowed!=null?clamp(s.time-L.rowed,0,.1):0;L.rowed=s?.time??null;
    let M=null,cloud=null,rowing=false,much=1;
    if(sea){
      scene.hull.updateWorldMatrix(true,false);M=scene.hull.matrixWorld.elements;
      rowing=out>=1&&(oars?.rate??0)>2&&dt>0;
      if(rowing){
        cloud=global.TackExhaust?.cloud(scene);cloud?.tick(s.time,s.wind,scene.renderer);
        const quality=scene.graphicsProfile?.id;much=(quality==='high'||quality==='ultra'?1:quality==='balanced'?.7:.45)*(scene.isRemoteActor?.4:1);
      }
    }
    L.puddleCount=0;
    const t=L.scratch??={at:new T.Object3D(),X:new T.Vector3(),Y:new T.Vector3(),Z:new T.Vector3(),up:new T.Vector3(0,1,0),frame:new T.Matrix4(),row:new T.Quaternion(),
      pivot:new T.Vector3(),hip:new T.Vector3(),shoulder:new T.Vector3(),elbow:new T.Vector3(),bend:new T.Vector3(),turned:new T.Quaternion(),hand:new T.Vector3(),rest:new T.Vector3(),feather:new T.Quaternion(),shaft:new T.Vector3(),axisX:new T.Vector3(1,0,0),axisZ:new T.Vector3(0,0,1),one:new T.Vector3(1,1,1),arm:new T.Vector3()};
    const time=s?.time;
    L.seats.forEach((q,k)=>{
      // Turning on the spot, one side backs water.
      const back=Math.abs(turn)>.5&&q.side===-Math.sign(turn),stroke=back?1-p:p;
      const sweep=mix(CATCH,FINISH,stroke);
      let dip=mix(LIFT,DIP,wet),water=0,level=0,a=0;
      if(sea){
        // Where the neck of the blade is, and the water under it. It is looked for
        // where the oar pointed in the last picture.
        const was=L.dip[k],reach=Math.cos(sweep)*Math.cos(was),r=m.oars.length-m.oars.loom-BLADE+Math.max(0,(HANDLE_GAP-q.port-.02)/reach+m.oars.loom);
        const hx=q.x+r*Math.sin(sweep)*Math.cos(was),hy=PORT_Y-r*Math.sin(was),hz=q.side*(q.port+.02+r*Math.cos(sweep)*Math.cos(was));
        const wx=M[0]*hx+M[4]*hy+M[8]*hz+M[12],wz=M[2]*hx+M[6]*hy+M[10]*hz+M[14];
        water=sea(wx,-wz,time,env)+(hulls?hulls.contactHeight(wx,-wz):0);
        level=M[13]+M[1]*q.x+M[5]*PORT_Y+M[9]*q.side*(q.port+.02);
        a=M[1]*Math.sin(sweep)+M[9]*q.side*Math.cos(sweep);
        // Each man lifts his oar over the crests and reaches down into the troughs.
        // The tip is looked at too: over a short sea it may lie in a trough while
        // the neck lies under a crest, and then it is the tip that must reach down.
        const tr=r+BLADE,tx=q.x+tr*Math.sin(sweep)*Math.cos(was),ty=PORT_Y-tr*Math.sin(was),tz=q.side*(q.port+.02+tr*Math.cos(sweep)*Math.cos(was));
        const ux=M[0]*tx+M[4]*ty+M[8]*tz+M[12],uz=M[2]*tx+M[6]*ty+M[10]*tz+M[14];
        const tipWater=sea(ux,-uz,time,env)+(hulls?hulls.contactHeight(ux,-uz):0);
        const buried=Math.max(dipFor(water-COVER-level,r,a,M[5]),dipFor(tipWater-COVER-level,tr,a,M[5])),clear=dipFor(Math.max(water,tipWater)+CLEAR-level,tr,a,M[5]);
        dip=mix(dip,mix(clear,buried,wet),run);L.dip[k]=dip;
      }
      t.X.set(Math.sin(sweep)*Math.cos(dip),-Math.sin(dip),q.side*Math.cos(sweep)*Math.cos(dip));
      t.Z.crossVectors(t.X,t.up).normalize();t.Y.crossVectors(t.Z,t.X);
      // The blade stands square in the water and lies flat in the air.
      t.row.setFromRotationMatrix(t.frame.makeBasis(t.X,t.Y,t.Z)).multiply(t.feather.setFromAxisAngle(t.axisX,(1-square)*Math.PI/2));
      t.pivot.set(q.x,PORT_Y,q.side*(q.port+.02));
      // Towards the ends she is narrower than the loom is long. There the man
      // lets his oar out through the port, clear of the one from the other side.
      const reach=t.X.z*q.side,slid=Math.max(0,(HANDLE_GAP-q.port-.02)/reach+m.oars.loom);t.pivot.addScaledVector(t.X,slid);
      t.hand.copy(t.pivot).addScaledVector(t.X,-(m.oars.loom-.12));
      t.at.position.fromArray(q.stow).lerp(t.pivot,run);t.at.quaternion.copy(t.row);t.at.scale.copy(t.one);
      if(run<1){
        // Running out, the oar swings from fore and aft to athwartships with its
        // blade held a little high, over the heads of the next men.
        const yaw=run*(Math.PI/2-sweep),up=run*-dip+.22*Math.sin(Math.PI*run);
        t.shaft.set(Math.cos(yaw)*Math.cos(up),Math.sin(up),q.side*Math.sin(yaw)*Math.cos(up));
        t.Z.crossVectors(t.shaft,t.up).normalize();t.Y.crossVectors(t.Z,t.shaft);
        t.at.quaternion.setFromRotationMatrix(t.frame.makeBasis(t.shaft,t.Y,t.Z)).multiply(t.feather.setFromAxisAngle(t.axisX,Math.PI/2));
      }t.at.updateMatrix();L.oars.setMatrixAt(k,t.at.matrix);
      if(sea){
        // Does the tip of the blade go through the surface here?
        const tip=level+(m.oars.length-m.oars.loom+slid)*(a*Math.cos(dip)-M[5]*Math.sin(dip))-water,under=L.under[k]?tip<.03:tip<-.03;
        L.depth[k]=tip;
        if(rowing&&under!==!!L.under[k]){
          t.hand.copy(t.pivot).addScaledVector(t.X,m.oars.length-m.oars.loom-.3).applyMatrix4(scene.hull.matrixWorld);
          const x=t.hand.x,y=-t.hand.z;
          // In the drive the blade goes aft through the water; backing, forward.
          const way=(under?0:1)*(back?-1:1),ax=-M[0]*way,ay=M[2]*way;
          if(cloud)burst(cloud,s,x,y,water,Math.round((under?9:11)*much),under,ax*1.3,ay*1.3);
          puddle(L,x,-y,under);L.wetAt=time;
          t.hand.copy(t.pivot).addScaledVector(t.X,-(m.oars.loom-.12));
        }
        L.under[k]=under?1:0;
        // Water runs off the blade as it comes back through the air.
        if(cloud&&!under&&phase>.42&&phase<.82){
          L.drip[k]+=dt*16*much*(1-smooth(.5,.82,phase));
          if(L.drip[k]>=1){
            L.drip[k]%=1;
            t.shaft.copy(t.pivot).addScaledVector(t.X,m.oars.length-m.oars.loom-BLADE*Math.random()**2).applyMatrix4(scene.hull.matrixWorld);
            cloud.add(t.shaft.x,-t.shaft.z,t.shaft.y-.06,s.vx*.9,s.vy*.9,-.1,time,.6,.028+.025*Math.random(),.01,.85,.97+4,9.8,water,s.vx*.05,s.vy*.05);
          }
        }
      }
      // He faces aft and lays back into the drive.
      const lean=mix(.10,mix(.46,-.30,stroke),run);
      t.hip.set(q.x+AFT_OF_PORT,HIP,q.side*q.hip);
      t.at.position.copy(t.hip);t.at.quaternion.setFromAxisAngle(t.axisZ,lean);t.at.updateMatrix();
      L.bodies.setMatrixAt(k,t.at.matrix);
      t.at.quaternion.multiply(t.turned.setFromAxisAngle(t.up,q.turned));t.at.updateMatrix();L.heads[q.kind].setMatrixAt(q.slot,t.at.matrix);
      for(let j=0;j<2;j++){
        const z=j?SHOULDER:-SHOULDER;
        t.shoulder.set(-Math.sin(lean)*.45,Math.cos(lean)*.45,z).add(t.hip);
        t.rest.set(t.hip.x-.33,HIP+.10,t.hip.z+z*.6);
        t.arm.copy(t.hand);t.arm.x+=(j?1:-1)*q.side*.10*Math.sin(sweep);t.arm.z-=(j?1:-1)*.10;
        t.rest.lerp(t.arm,run);
        // The elbow: down and a little out. A reach longer than the arm stretches it.
        const far=t.arm.subVectors(t.rest,t.shoulder).length()||1,more=Math.max(1,far/(UPPER+FORE-.004)),a1=UPPER*more,a2=FORE*more;
        t.arm.divideScalar(far);
        const along=(a1*a1-a2*a2+far*far)/(2*far),off=Math.sqrt(Math.max(0,a1*a1-along*along));
        t.bend.set(0,-1,z>0?.8:-.8);t.bend.addScaledVector(t.arm,-t.bend.dot(t.arm)).normalize();
        t.elbow.copy(t.shoulder).addScaledVector(t.arm,along).addScaledVector(t.bend,off);
        segment(t,L.arms,2*k+j,t.shoulder,t.elbow);segment(t,L.forearms,2*k+j,t.elbow,t.rest);
      }
    });
    for(const mesh of [L.oars,L.bodies,...L.heads,L.arms,L.forearms])mesh.instanceMatrix.needsUpdate=true;
  }

  /* ---- Steering oar ------------------------------------------------------ */
  // Slung from the quarter and out to where the physics has its blade.
  function steering(scene){
    const T=scene.T,m=scene.model,x=m.rudderX,side=m.rudderOffsets[0];
    const head=new T.Vector3(x,1.78,breadthAt(m,x,1.1)+.17),foot=new T.Vector3(x,m.deckY-m.rudderDepth,side);
    const axis=head.clone().sub(foot),length=axis.length();axis.normalize();
    const pivot=new T.Group();pivot.position.copy(foot);scene.hull.add(pivot);
    const geometry=moulded(scene,kit=>{
      const c=m.rudderChord;
      kit.rod([0,.9,0],[0,length,0],.085,'#9b7246',8,.06);
      // Leading edge just ahead of the shaft, the broad of the blade behind it.
      const shape=new T.Shape([[.09,1.55],[.11,.80],[.10,.30],[.07,.08],[0,0],[-c*.32,-.02],[-c*.68,.09],[-c*.93,.32],[-c*.98,.62],[-c*.86,1.02],[-c*.52,1.34],[-.07,1.6]].map(p=>new T.Vector2(...p)));
      const g=new T.ExtrudeGeometry(shape,{depth:.07,bevelEnabled:true,bevelSize:.015,bevelThickness:.015,bevelSegments:1});g.translate(0,0,-.035);
      if(!g.index)g.setIndex([...Array(g.attributes.position.count).keys()]);
      kit.add(g,'#8c6238');
      // The withy that slings it from the quarter, and the grip at its head.
      for(const y of [1.78,2.30,2.37,2.44])if(y<length-.1)kit.place(new T.TorusGeometry(.094,.016,4,9),ROPE,0,y,0,Math.PI/2,0,0);
      kit.ball(0,length+.02,0,.085,.07,.085,'#6f4a29',7);
    });
    const oar=scene.mesh(geometry,scene.longship.wood,pivot);oar.castShadow=true;oar.name='longship-steering-oar';
    const lean=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis);oar.quaternion.copy(lean);
    // The tiller goes inboard from the head of the oar and turns with it.
    const grip=new T.Vector3(.12,-.02,-(head.z-.28)),tiller=scene.cylinder([0,0,0],[grip.x,grip.y,grip.z],.033,scene.longship.wood2,scene.hull);
    return {pivot,oar,lean,axis,head,grip,tiller,turn:new T.Quaternion()};
  }
  function helmsman(scene,angle){
    const J=B().jointBetween,L=scene.longship,r=L.rudder,m=scene.model,p=(x,y,z)=>({x,y,z});
    const hold=L.hold.copy(r.grip).applyAxisAngle(L.up,angle).add(r.head);
    scene.rod(r.tiller,r.head,hold);
    const x=m.rudderX+.55,z=.12,f=m.cockpitFloorY,pelvis=p(x,f+.93,z),chest=p(x+.02,f+1.42,z),head=p(x+.02,f+1.645,z);
    const hips=[1,-1].map(k=>p(x,pelvis.y,z+k*.12)),feet=[1,-1].map(k=>p(x+k*.08,f+.10,z+k*.17));
    const knees=hips.map((h,i)=>J(h,feet[i],.47,.47,p(1,0,0)));
    const shoulders=[-1,1].map(k=>p(chest.x,chest.y-.035,z+k*.19));
    const hands=[p(x+.24,f+1.12,z-.24),p(hold.x,hold.y,hold.z)];
    const elbows=shoulders.map((sh,i)=>J(sh,hands[i],.32,.31,p(-.3,-1,i?.4:-.4)));
    scene.posePerson(scene.person,{pelvis,chest,head,hips,knees,feet,shoulders,elbows,hands,side:1,facing:0,lookYaw:Math.PI/2});
  }

  /* ---- Putting her together ---------------------------------------------- */
  const FLOOR_END=12.4;
  function build(scene){
    const T=scene.T,m=scene.model;
    const n=m.oars.each*2;
    const L=scene.longship={phase:0,time:null,key:null,seats:seats(m),
      // Where each blade is against the water, and the eddies laid this picture.
      under:new Uint8Array(n),depth:new Float32Array(n),dip:new Float32Array(n).fill(DIP),drip:Float32Array.from({length:n},()=>Math.random()),
      puddles:new Float32Array(n*3),puddleCount:0,rowed:null,now:0,wetAt:-Infinity,up:new T.Vector3(0,1,0),hold:new T.Vector3()};
    L.wood=new T.MeshStandardMaterial({vertexColors:true,roughness:.65,envMapIntensity:.22});L.wood2=scene.mat('#8c6238',{roughness:.7});
    scene.deckMaterial=L.wood2;
    shell(scene);crew(scene);
    // The mast, and the yard with its sail turning about it.
    const spar=scene.mat('#8d6b45',{roughness:.62});
    scene.mast=[scene.cylinder([m.mastX,m.cockpitFloorY,0],[m.mastX,m.mastTop,0],.19,spar,scene.hull,.10)];scene.mast[0].castShadow=true;
    scene.boomPivot=new T.Group();scene.boomPivot.position.set(m.mastX,0,0);scene.hull.add(scene.boomPivot);
    const head=m.boomY+m.sailLuff,half=m.boomLength/2+.25;
    L.yard=new T.Group();L.yard.position.y=head;scene.boomPivot.add(L.yard);
    for(const side of [-1,1]){const part=scene.cylinder([0,0,0],[0,0,side*half],.14,spar,L.yard,.065);part.castShadow=true;scene.boom??=part;}
    L.sail=scene.sailMesh=cloth(scene);
    // Running and standing rigging. boat-details.js gives it a thickness.
    const points=n=>Array.from({length:n},()=>[0,0,0]);
    L.braces=[0,1].map(()=>scene.line(points(2),'#8d7a55',scene.hull));
    L.sheets=[0,1].map(()=>scene.line(points(2),'#8d7a55',scene.hull));
    const rail=x=>gunwale(m,x),edge=x=>B().halfBeamAt(m,x)-.04,top=[m.mastX,m.mastTop-.15,0];
    L.shrouds=[];for(const side of [-1,1])for(const x of [-.5,-1.7])L.shrouds.push(scene.line([top,[x,rail(x),side*edge(x)]],'#5a4a33',scene.hull));
    L.stays=[scene.line([top,[14.82,2.95,0]],'#5a4a33',scene.hull),scene.line([top,[-14.82,2.95,0]],'#5a4a33',scene.hull),scene.line([[m.mastX-.2,m.mastTop-.2,0],[-4.2,rail(-4.2),0]],'#8d7a55',scene.hull)];
    L.rudder=steering(scene);scene.rudder=L.rudder.pivot;scene.yachtRudders=[L.rudder.pivot];
    // The man at the steering oar.
    scene.buildSailor();scene.person.torso.material.color.set('#7b3f2e');
    for(const part of [...scene.person.vestDetails,scene.person.glasses])part.material=part.material.clone(),part.material.visible=false;
    scene.racingCrew=[];
    row(scene,null);
  }

  /* ---- Each picture ------------------------------------------------------ */
  function update(scene,s,env){
    const m=scene.model,L=scene.longship,V=(x,y,z)=>scene.V(x,y,z);
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=L.time==null||s.time<L.time||s.time-L.time>.4?0:s.time-L.time;L.time=s.time;
    const angle=s.boom??m.boomMax;
    scene.boomPivot.rotation.y=angle-Math.PI/2;
    const set=trimSail(scene,s,dt);
    // Braces from the ends of the yard and sheets from the corners of the sail.
    const turn=scene.boomPivot.rotation.y,c=Math.cos(turn),si=Math.sin(turn),swing=([x,y,z])=>V(m.mastX+x*c+z*si,y,-x*si+z*c);
    const half=m.boomLength/2+.2,head=L.yard.position.y;
    [-1,1].forEach((end,i)=>{
      const yard=swing([L.yard.position.x,head,end*half]),clew=swing(sailPoint(scene,(end+1)/2,1,set)),side=Math.sign(yard.z)||end;
      const along=(x,z)=>V(x,gunwale(m,x),z*(B().halfBeamAt(m,x)-.05));
      // Whichever way the yard is braced, its ends never cross their leads.
      const lead=Math.abs(yard.z)<1.2?end*-Math.sign(Math.cos(angle)||1):side;
      scene.updateLine(L.braces[i],[yard,along(-8.5,lead)]);
      scene.updateLine(L.sheets[i],[clew,along(clamp(clew.x-3.2,-9,9),Math.sign(clew.z)||end)]);
    });
    const r=L.rudder;r.turn.setFromAxisAngle(r.axis,s.rudder);r.oar.quaternion.copy(r.turn).multiply(r.lean);
    row(scene,s.oars,s,env);
    helmsman(scene,s.rudder);
    scene.visibleCrewCG=(s.crewJoints||B().crewPoseAt(s)).cg;scene.updateWaterMask(s,env);
  }

  /* ---- The small things --------------------------------------------------- */
  // A stem or stern post: a deep, narrow timber that tapers into its curl, with
  // carved beads along both faces, bands round it and a snake's head.
  function stem(kit,T,points,way){
    const K=global.TackCraftKit,last=points.length-1,fat=i=>smooth(.25,1,i/last);
    K.sweep(kit,points,i=>[mix(.19,.055,fat(i)),mix(.105,.045,fat(i))],POST,{sides:7,up:[0,0,1]});
    for(const face of [-1,1])for(const inset of [-.5,.5]){
      const along=K.frames(T,points,[0,0,1]).map((f,i)=>f.p.clone().addScaledVector(f.side,inset*mix(.19,.055,fat(i))).add(new T.Vector3(0,0,face*(mix(.105,.045,fat(i))*.92))).toArray());
      K.sweep(kit,along.filter((_,i)=>i>5&&i%2===0),()=>[.016,.016],CARVE,{sides:3,up:[0,0,1],caps:false});
    }
    for(const [f,i] of K.frames(T,points,[0,0,1]).map((f,i)=>[f,i]))if(i>7&&i<last-2&&i%5===0){
      const band=new T.TorusGeometry(1,.09,3,8),a=mix(.19,.055,fat(i)),b=mix(.105,.045,fat(i));
      kit.add(band,CARVE,new T.Matrix4().makeBasis(f.side,f.lift,f.t).scale(new T.Vector3(a,b,a*.6)).setPosition(f.p));
    }
    const [x,y]=points[last],[px,py]=points[last-1],turn=Math.atan2(y-py,x-px);
    kit.place(new T.SphereGeometry(1,7,4),POST,x,y,0,0,0,turn,.13,.09,.07);
    for(const z of [-.062,.062])kit.ball(x+.03*way,y+.02,z,.022,.022,.016,'#d8c79a',6);
  }
  // Iron nails clenched through each lap, the mark of a clinker built hull.
  function rivets(kit,m){
    for(const side of [-1,1])for(let k=3;k<STRAKES;k++)for(let x=-13.2+(k%2)*.35;x<13.2;x+=.70){
      const t=(k+.09)/STRAKES,at=(x,t)=>{const q=section(m,x)(t);return [x,q.y+q.ny*(LAP+.006),side*(q.z+q.nz*(LAP+.006))];};
      const c=[at(x-.022,t),at(x,t-.0035),at(x+.022,t),at(x,t+.0035)];
      kit.quad(...(side>0?c:c.reverse()),'#231d18');
    }
  }
  // The batten the shields are hung on, with its blocks, and the few shields that
  // stay up at the ends, where they are clear of the oars.
  function shieldRack(kit,metal,scene,side){
    const T=scene.T,m=scene.model,o=m.oars,step=(o.to-o.from)/(o.each-1);
    const out=(x,y,d)=>[x,y,side*(breadthAt(m,x,y)+d)],low=x=>gunwale(m,x)-.055;
    global.TackCraftKit.sweep(kit,range(-1,1,32).map(q=>{const x=q*13.4;return out(x,low(x),LAP+.045);}),()=>[.028,.018],'#5e3d20',{sides:4,up:[0,0,1]});
    for(let i=0;i<o.each-1;i+=2){const x=o.from+step*(i+.5);kit.box(...out(x,low(x),LAP+.02),.09,.10,.06,DARK);}
    [-13.15,-12.5,12.55,13.2].forEach((x,i)=>{
      const y=gunwale(m,x)-.10,z=breadthAt(m,x,y)+LAP+.10,yaw=(side>0?0:Math.PI)-Math.atan((breadthAt(m,x+.2,y)-breadthAt(m,x-.2,y))/.4);
      const at=new T.Matrix4().compose(new T.Vector3(x,y,side*z),new T.Quaternion().setFromEuler(new T.Euler(0,yaw,0)),new T.Vector3(1,1,1));
      const disc=new T.CylinderGeometry(.29,.29,.03,12);disc.rotateX(Math.PI/2);kit.add(disc,(i+(side>0?0:1))%2?'#9c4a2c':WOOL,at);
      kit.add(new T.TorusGeometry(.29,.018,3,12),'#3a2a1c',at);
      const boss=new T.SphereGeometry(.075,8,3,0,Math.PI*2,0,Math.PI/2);boss.rotateX(Math.PI/2);boss.translate(0,0,.014);metal.add(boss,'#8d8a82',at);
    });
  }
  // The mast fish: a great fish shaped block of oak that steadies the mast.
  function mastFish(kit,m){
    const plan=(grow)=>[[-1.75,.20],[-1.45,.04],[-1.15,.09],[-.55,.22],[.15,.27],[.65,.18],[.95,0],[.65,-.18],[.15,-.27],[-.55,-.22],[-1.15,-.09],[-1.45,-.04],[-1.75,-.20],[-1.62,0]].map(([x,z])=>[m.mastX+x*grow,z*grow]);
    global.TackCraftKit.cap(kit,plan(1),plan(.93),.93,1.08,'#8a6239',{r:.045,corner:.08,steps:2});
    for(const z of [-.11,.11])kit.ball(m.mastX+.62,1.08,z,.035,.016,.035,CARVE,6);
  }
  // Legs, sea chests and oar ports: they never move, so they cost no draw call.
  function rowersBelow(kit,scene){
    const T=scene.T,m=scene.model,f=m.cockpitFloorY;
    for(const q of scene.longship.seats){
      const x=q.x+AFT_OF_PORT,z=q.side*q.hip;
      for(const d of [-.10,.10]){
        const knee=[x-.40,HIP+.04,z+d*1.2];
        kit.rod([x,HIP,z+d*.8],knee,.078,'#4d4436',3,.064,true);kit.rod(knee,[x-.62,HIP-.45,z+d*1.1],.064,'#3d362c',3,.046,true);
        kit.box(x-.66,HIP-.47,z+d*1.1,.21,.075,.095,DARK);
      }
      // His sea chest, with a barrel lid.
      kit.box(x,f+.15,z,.42,.30,.56,'#6f4b2b');
      kit.place(new T.CylinderGeometry(.23,.23,.60,3,1,false,0,Math.PI),'#8a6239',x,f+.30,z,-Math.PI/2,0,0,1,1,.34);
      // The port, flat on the planking and facing out.
      const beam=breadthAt(m,q.x,PORT_Y),ahead=(breadthAt(m,q.x+.2,PORT_Y)-breadthAt(m,q.x-.2,PORT_Y))/.4;
      const at=new T.Matrix4().compose(new T.Vector3(q.x,PORT_Y,q.side*(beam+LAP+.012)),new T.Quaternion().setFromEuler(new T.Euler(0,(q.side>0?0:Math.PI)-Math.atan(ahead),0)),new T.Vector3(1,1,1));
      kit.add(new T.TorusGeometry(.085,.022,3,6),'#3a2817',at);
      const hole=new T.CircleGeometry(.082,6);hole.translate(0,0,.008);kit.add(hole,'#0f0b08',at);
    }
  }
  // Wooden horn cleats inside the rail, where the braces and sheets are made fast.
  function cleats(kit,m){
    for(const side of [-1,1])for(const x of [-8.5,-5.2,1.9,4.4,9]){
      const y=gunwale(m,x)-.09,z=side*(B().halfBeamAt(m,x)-.10);
      for(const d of [-.06,.06])kit.rod([x+d,y-.07,z],[x+d,y+.01,z],.022,'#5e3d20',5,.022,true);
      kit.rod([x-.17,y+.04,z],[x,y+.015,z],.018,'#5e3d20',5,.032);kit.rod([x,y+.015,z],[x+.17,y+.04,z],.032,'#5e3d20',5,.018);
    }
  }

  /* ---- Fittings that never move ------------------------------------------ */
  function fittings(kit,metal,scene){
    const T=scene.T,m=scene.model,f=m.cockpitFloorY,end=m.hullSections.at(-1)[0];
    const bottom=x=>B().hullBottom(m,x,0),along=(a,b,n,y,z,r,color,sides=6)=>kit.tube(range(a,b,n).map(x=>[x,y(x),z(x)]),r,color,sides);
    // Keel, and the stem and stern posts curling up from it.
    along(-13.4,13.4,32,x=>bottom(x)-.07,()=>0,.085,POST,5);
    const post=[[13.4,bottom(13.4)-.05],[14.2,.16],[14.6,.7],[14.72,1.4],[14.74,2.05],[14.86,2.7],[14.80,3.22],[14.52,3.52],[14.20,3.48],[14.05,3.22],[14.16,3.0],[14.38,3.03]];
    const curve=new T.CatmullRomCurve3(post.map(p=>new T.Vector3(p[0],p[1],0)),false,'centripetal');
    for(const way of [-1,1])stem(kit,T,curve.getPoints(32).map(p=>[way*p.x,p.y,0]),way);
    rivets(kit,m);
    for(const side of [-1,1]){
      const z=(x,y)=>side*(breadthAt(m,x,y)-.02);
      // The gunwale, and a rubbing strake under the ports.
      kit.tube(range(-1,1,46).map(q=>{const x=q*end*.995;return [x,gunwale(m,x)+.02,z(x,9)];}),.055,'#5e3d20',6);
      shieldRack(kit,metal,scene,side);
      kit.tube(range(-1,1,44).map(q=>{const x=q*12.6;return [x,.62,side*(breadthAt(m,x,.62)+LAP+.01)];}),.03,DARK,4);
      // Stringer inside, on which the beams rest.
      along(-12.6,12.6,24,()=>.55,x=>z(x,.55)-side*.11,.04,'#6f4a29',4);
    }
    // Frames up the inside, a beam under every other pair of thwarts.
    const o=m.oars,step=(o.to-o.from)/(o.each-1);
    for(let i=-1;i<o.each;i+=2){
      const x=o.from+step*(i+.5),w=B().halfBeamAt(m,x),top=gunwale(m,x)-.03;
      for(const side of [-1,1]){const rib=range(0,1,4).map(t=>{const z=w*Math.sin(t*Math.PI/2);return [x,B().hullBottom(m,x,z)+.09,side*Math.max(0,z-.09)];});rib.push([x,top,side*(w-.09)]);kit.tube(rib,.05,'#7a522d',4);}
      kit.box(x,.56,0,.13,.09,2*breadthAt(m,x,.56)-.16,'#6a4626');
    }
    // Loose floor boards.
    for(let i=0;i<60;i++){
      const a=-FLOOR_END+i*FLOOR_END/30,b=a+FLOOR_END/30,x=(a+b)/2,wa=breadthAt(m,a,f)-.07,wb=breadthAt(m,b,f)-.07;
      if(Math.min(wa,wb)<.05)continue;
      kit.quad([a,f,-wa],[a,f,wa],[b,f,wb],[b,f,-wb],['#9a7248','#8c653e','#a37b50'][i%3]);
    }
    // Small decks at both ends.
    for(const way of [-1,1])for(let i=0;i<5;i++){
      const a=way*(12.4+i*.32),b=way*(12.4+(i+1)*.32),y=.62,wa=breadthAt(m,a,y)-.07,wb=breadthAt(m,b,y)-.07,q=[[a,y,-wa],[a,y,wa],[b,y,wb],[b,y,-wb]];
      kit.quad(...(way>0?q:q.reverse()),i%2?'#8c653e':'#9a7248');
    }
    // The mast step, the beam that holds the mast and the mast fish on it.
    kit.box(m.mastX,f+.08,0,1.7,.16,.5,'#5e3d20');kit.box(m.mastX-.12,.88,0,.34,.12,2*breadthAt(m,m.mastX,.9)-.2,'#7a522d');
    mastFish(kit,m);
    rowersBelow(kit,scene);
    cleats(kit,m);
    // Lines coiled down on the small decks and by the mast.
    for(const [x,y,z,r] of [[-12.75,.63,-.25,.17],[-13.1,.63,.18,.13],[12.8,.63,.16,.17],[m.mastX+.75,f+.02,.02,.19]])
      for(let i=0;i<2;i++)kit.place(new T.TorusGeometry(r*(1-.24*i),.02,3,11),i%2?'#9d8a62':ROPE,x,y+.018+i*.018,z,Math.PI/2,0,0);
    // Spare spars and a water butt amidships.
    for(const z of [-.17,.17])kit.rod([-6.5,f+.09,z],[5.5,f+.09,z],.055,'#9b7a50',6);
    kit.drum(3.4,f+.34,0,.30,.66,'#6f4b2b',.27,10);
    for(const y of [f+.14,f+.55])metal.tube(range(0,1,12).map(t=>[3.4+.305*Math.cos(t*Math.PI*2),y,.305*Math.sin(t*Math.PI*2)]),.012,'#3a3936',4);
    // Block the steering oar turns against, and the iron band round the mast.
    // It reaches from the planking out to the shaft.
    const x=m.rudderX,y=.6,w=breadthAt(m,x,y),headZ=breadthAt(m,x,1.1)+.17,foot=m.deckY-m.rudderDepth,shaft=mix(m.rudderOffsets[0],headZ,(y-foot)/(1.78-foot));
    kit.rod([x,y,w-.2],[x,y,shaft-.06],.17,'#5e3d20',8,.11);
    metal.tube(range(0,1,10).map(t=>[m.mastX+.125*Math.cos(t*Math.PI*2),m.mastTop-.3,.125*Math.sin(t*Math.PI*2)]),.02,'#3a3936',4);
    return {vaneAt:[m.mastX,m.mastTop+.12,0],vaneSize:1.3,ropes:[['braces',.022,'#8d7a55'],['sheets',.026,'#8d7a55'],['shrouds',.018,'#4e4030'],['stays',.022,'#4e4030']]};
  }
  // buildRopes looks the lines up by name on the scene.
  function rigged(scene){for(const name of ['braces','sheets','shrouds','stays'])scene[name]=scene.longship[name];}

  global.TackLongship={build(scene){build(scene);rigged(scene);},update,fittings,breadthAt,sheer};
  Object.assign(global.TackBoatViews??={},{longship:global.TackLongship});
})(globalThis);
