/* RIB 600, drawn over the lines the simulation sails on. The places of the
   tubes, console, seats, arch and engines were read off photographs and film of
   a 9.5 m working RIB. Everything fixed is merged into a few meshes; the
   engines, propellers, wheel, levers and helmsman follow the simulation. */
(function(global){
  'use strict';
  const {soft,pad,dRing,valve,cap,loft,extrude,pipe,bend,frames,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const BOTTOM='#d3d8d6',SIDE='#30373a',TUBE='#2b3033',PATCH='#3b4245',STRAKE='#666e71',FLOOR='#747e80',GREY='#667175',PALE='#8c9799',BLACK='#171b1d',CUSHION='#1f2427',PIPING='#77838a',STEEL='#c9d1d3',ORANGE='#e8642c',WHITE='#eef0ec';
  const FLOOR_Y=.14,WELL=-3.70,FORE=2.80,ENGINE={x:-4.42,y:.40,z:.38},HELM={x:-1.10,wheel:[-.70,1.16,0],lever:[-.60,1.06,.36]};
  const SEAMS=[1.55,3.25,4.95,6.65];
  const lines=()=>global.PowerboatLines.LINES.rib,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));

  // The outline of the tubes from the port cone round the bow to the starboard
  // one. The two sides meet in a round nose, not in a mitre.
  function tubePath(){
    const v=lines().tube,xs=[...range(-4.72,-4.1,10),...range(-4,2.4,40),...range(2.5,4.45,40)],port=xs.map(x=>[x,v.y(x),-v.z(x),v.radius(x)]);
    let path=[...port,...port.slice(0,-1).reverse().map(([x,y,z,r])=>[x,y,-z,r])];
    for(let pass=0;pass<34;pass++)path=path.map((p,i)=>{
      const near=smooth(3.1,4.1,p[0]);if(!near||!path[i-1]||!path[i+1])return p;
      return p.map((c,k)=>k===3?c:mix(c,(path[i-1][k]+path[i+1][k])/2,.5*near));});
    // Even spacing keeps the seams and the shading even too.
    const out=[path[0]];let left=.085;
    for(let i=1;i<path.length;i++){
      let a=path[i-1],b=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      while(l>=left){const t=left/l;a=a.map((c,k)=>mix(c,b[k],t));out.push(a);l-=left;left=a[0]<-4.05?.04:.085;}
      left-=l;
    }
    out.push(path.at(-1));return out;
  }
  function tubeFrames(T){
    const path=tubePath(),list=frames(T,path,[0,1,0]);let run=0;
    list.forEach((f,i)=>{f.r=path[i][3];if(i)run+=f.p.distanceTo(list[i-1].p);f.run=run;f.lift.set(0,0,0).crossVectors(f.t,f.side).multiplyScalar(-1);if(f.lift.y<0)f.lift.negate();});
    return list;
  }
  // The skin needs rings close together only where the tube turns or has a seam.
  function thin(list,seams,total){
    const out=[list[0]];
    for(let i=1;i<list.length-1;i++){const f=list[i],last=out.at(-1);
      if(f.run-last.run>.17||f.t.angleTo(last.t)>.045||Math.abs(f.r-last.r)>.006||seams.some(q=>Math.abs(f.run-q)<.09||Math.abs(total-f.run-q)<.09))out.push(f);}
    out.push(list.at(-1));return out;
  }
  // A point on the skin of the tube. Angle 0 is outboard, a quarter turn is up.
  const onTube=(f,angle,out=0)=>f.p.clone().addScaledVector(f.side,Math.cos(angle)*(f.r+out)).addScaledVector(f.lift,Math.sin(angle)*(f.r+out));
  function tubes(scene,list){
    const T=scene.T,n=26,position=[],color=[],index=[],base=new T.Color(TUBE),seam=new T.Color('#191d1f'),worn=new T.Color('#363c3f');
    const total=list.at(-1).run,rings=thin(list,SEAMS,total);
    for(const f of rings){
      const near=Math.min(...SEAMS.flatMap(q=>[Math.abs(f.run-q),Math.abs(total-f.run-q)]));
      for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,p=onTube(f,a);position.push(p.x,p.y,p.z);
        // Dust and sun pale the top a little.
        const c=base.clone().lerp(worn,Math.max(0,Math.sin(a))*.75);if(near<.05)c.lerp(seam,.75);color.push(c.r,c.g,c.b);}
    }
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){const a=i*(n+1)+j,b=a+n+1;index.push(a,b,a+1,a+1,b,b+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.52,envMapIntensity:.55,side:T.DoubleSide}),scene.hull);mesh.castShadow=mesh.receiveShadow=true;mesh.name='rib-tubes';return mesh;
  }
  // A strip that lies on the tube between two runs and two angles.
  function patch(kit,list,from,to,a0,a1,out,color,steps=6){
    const T=kit.T,position=[],index=[],all=list.filter(f=>f.run>=from&&f.run<=to);if(all.length<2)return;
    const ends=all.filter((f,i)=>{if(!i||i===all.length-1)return true;return Math.floor(f.run/.16)!==Math.floor(all[i-1].run/.16);});
    const ring=[[a0,-.004],...range(a0,a1,steps).map((a,i,q)=>[a,out*(i===0||i===q.length-1?.65:1)]),[a1,-.004]],w=ring.length;
    ends.forEach(f=>ring.forEach(([a,o])=>{const p=onTube(f,a,o);position.push(p.x,p.y,p.z);}));
    for(let i=0;i<ends.length-1;i++)for(let j=0;j<w-1;j++){const a=i*w+j,b=a+w;index.push(a,b,a+1,a+1,b,b+1);}
    for(const [row,up] of [[0,false],[ends.length-1,true]])for(let j=1;j<w-2;j++){const b=row*w;if(up)index.push(b,b+j+1,b+j);else index.push(b,b+j,b+j+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
  }

  /* The hard bottom: a deep V with two spray rails and a turned-down chine on
     each side, as the simulation reads it, and the side up to the tubes. */
  function shell(scene){
    const T=scene.T,L=lines(),xs=[...range(L.transom,2.4,34),...range(2.52,L.stem,26)],position=[],color=[],index=[],light=new T.Color(BOTTOM),dark=new T.Color(SIDE);
    const section=x=>{
      const k=L.keel(x),c=L.chineY(x),w=L.chineZ(x),up=z=>k+(c-k)*z/Math.max(.02,w),fade=smooth(3.75,2.9,x),out=[[0,k]];
      for(const t of [.37,.70]){const z=t*w,b=Math.min(.055*fade,w*.1)+.001;out.push([z,up(z)],[z+b,up(z)-.006*fade],[z+b+.004,up(z+b+.004)]);}
      const lip=.052*smooth(4.3,3.4,x)+.002;
      out.push([w,c],[w+lip,c-.014*smooth(4.3,3.4,x)],[w+lip-.004,c+.05*smooth(4.45,4.0,x)],[Math.max(.01,Math.min(w+lip-.01,L.tube.z(x)-.02)),Math.max(c+.06*smooth(4.45,4.0,x),L.tube.y(x)-.05)]);
      return out;
    };
    const rows=xs.map(section),n=rows[0].length;
    for(const s of [-1,1])for(let j=0;j<n-1;j++){
      const base=position.length/3,c=j>=n-3?dark:light;
      xs.forEach((x,i)=>{for(const q of [rows[i][j],rows[i][j+1]]){position.push(x,q[1],s*q[0]);color.push(c.r,c.g,c.b);}});
      for(let i=0;i<xs.length-1;i++){const a=base+i*2;if(s>0)index.push(a,a+2,a+1,a+1,a+2,a+3);else index.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    // The transom, cut low between the tubes where the engines hang.
    const edge=rows[0],top=.44,base=position.length/3,ring=[...edge.map(q=>[-q[0],q[1]]).reverse(),...edge.slice(1)],put=(z,y)=>{position.push(L.transom,y,z);const c=y>.0?dark:light;color.push(c.r,c.g,c.b);};
    put(0,.1);ring.forEach(([z,y])=>put(z,y));put(1.0,top);put(-1.0,top);const m=ring.length+2;for(let j=0;j<m;j++)index.push(base,base+1+(j+1)%m,base+1+j);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.26,envMapIntensity:.7,side:T.DoubleSide}),scene.hull);mesh.castShadow=mesh.receiveShadow=true;mesh.name='rib-hull';return mesh;
  }

  // Name on both sides, laid on the skin of the tubes.
  function lettering(scene,list){
    const T=scene.T,canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128;const q=canvas.getContext('2d');
    q.textBaseline='middle';q.font='italic 700 104px Arial, sans-serif';q.fillStyle='#e9ecea';q.fillText('RIB 600',24,68);q.fillStyle=ORANGE;q.beginPath();q.moveTo(470,22);q.lineTo(1000,22);q.lineTo(982,46);q.lineTo(452,46);q.fill();
    q.fillStyle='#aab3b4';q.font='600 44px Arial, sans-serif';q.fillText('TO MOTORER · 600 HK',448,88);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const position=[],uv=[],index=[],total=list.at(-1).run,from=.95,to=3.05;
    for(const side of [0,1]){
      const part=list.filter(f=>{const r=side?total-f.run:f.run;return r>=from&&r<=to;}),b=position.length/3;
      part.forEach(f=>{const r=side?total-f.run:f.run,u=(r-from)/(to-from);
        for(const [a,v] of [[.30,0],[.48,.33],[.66,.66],[.85,1]]){const p=onTube(f,a,.006);position.push(p.x,p.y,p.z);uv.push(side?u:1-u,v);}});
      for(let i=0;i<part.length-1;i++)for(let j=0;j<3;j++){const a=b+i*4+j;index.push(a,a+4,a+1,a+1,a+4,a+5);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.6,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),scene.hull);mesh.name='rib-name';
  }

  // Floor, foredeck, motor well and the walls between them.
  function decks(kit){
    const L=lines(),strip=(xs,half,y,color)=>{for(let i=0;i<xs.length-1;i++){const [a,b]=[xs[i],xs[i+1]];kit.quad([a,y(a),half(a)],[b,y(b),half(b)],[b,y(b),-half(b)],[a,y(a),-half(a)],color);}};
    strip(range(-4.0,FORE+.02,16),x=>Math.min(L.chineZ(x)+.05,L.tube.z(x)-.10),()=>FLOOR_Y,FLOOR);
    // Grip boards underfoot, with the seams of the hatches between them.
    for(const [a,b,h] of [[-3.55,-2.72,.62],[-2.66,-1.72,.62],[-1.66,-.62,.62]])cap(kit,[[a,-h],[b,-h],[b,h],[a,h]],[[a+.008,-h+.008],[b-.008,-h+.008],[b-.008,h-.008],[a+.008,h-.008]],FLOOR_Y-.003,FLOOR_Y+.011,'#59646a',{r:.006,corner:.07,steps:2});
    const deck=x=>L.tube.y(x)+.045,edge=x=>Math.max(.03,L.tube.z(x)-.10);
    strip(range(FORE,4.28,12),edge,deck,GREY);
    const w=edge(FORE);kit.quad([FORE,FLOOR_Y,-w],[FORE,deck(FORE),-w],[FORE,deck(FORE),w],[FORE,FLOOR_Y,w],GREY);
    // Hatch with its hinges, and the post for the anchor line.
    soft(kit,3.13,deck(3.13)+.012,0,.46,.03,.50,'#454f53',{r:.012,rz:.09,seg:3});soft(kit,3.13,deck(3.13)+.026,0,.38,.012,.42,'#525d61',{r:.006,rz:.09,seg:3});
    for(const z of [-.15,.15])kit.box(3.38,deck(3.38)+.026,z,.05,.018,.07,'#c9d1d3',0,0,.09);
    kit.box(2.795,.36,0,.012,.26,.52,'#3b4549');for(const z of [-.09,.09])kit.drum(2.79,.36,z,.018,.05,'#c9d1d3');
    // Motor well: a moulded locker with a cushion against it, and steps at the quarters.
    const slab=(x0,x1,h,d=0)=>[[x0+d,-h+d],[x1-d,-h+d],[x1-d,h-d],[x0+d,h-d]];
    cap(kit,slab(WELL-.13,WELL+.09,.86),slab(WELL-.13,WELL+.09,.86,.025),.13,.67,GREY,{r:.05,corner:.10});
    cap(kit,slab(WELL-.41,WELL-.07,.86),slab(WELL-.41,WELL-.07,.86,.012),.445,.497,GREY,{r:.02,corner:.09});
    soft(kit,WELL+.12,.42,0,.07,.36,1.30,CUSHION,{r:.035,rz:.1,seg:3});for(const z of [-.22,.22])kit.box(WELL+.156,.415,z,.012,.33,.008,'#333a3e',0,0,.1);
    for(const s of [-1,1]){cap(kit,[[-4.30,s*.86-.18],[-3.74,s*.86-.18],[-3.74,s*.86+.18],[-4.30,s*.86+.18]],[[-4.29,s*.86-.17],[-3.75,s*.86-.17],[-3.75,s*.86+.17],[-4.29,s*.86+.17]],.575,.625,WHITE,{r:.018,corner:.06});for(let i=0;i<4;i++)kit.box(-4.20+i*.12,.627,s*.86,.05,.006,.28,'#9aa4a5');}
  }

  // The body of the console: one moulding, round in plan, its brow falling forward.
  function moulding(kit){
    const ring=(y,aft,fore,b,tilt=0,p=4.4)=>({x:(aft+fore)/2,y,a:(fore-aft)/2,b,p,tilt});
    // A dark plinth, a waist, a raised joint between the two mouldings and a rolled brow.
    loft(kit,[ring(.14,-.575,.475,.475),ring(.19,-.565,.465,.468),ring(.19,-.565,.465,.468)],'#4b565a',{sides:34,cap:false});
    loft(kit,[ring(.19,-.550,.450,.455),ring(.40,-.530,.420,.448),ring(.69,-.520,.405,.462),ring(.69,-.520,.405,.462)],GREY,{sides:34,cap:false});
    loft(kit,[ring(.69,-.530,.418,.476),ring(.725,-.530,.416,.476),ring(.725,-.530,.416,.476)],PALE,{sides:34,cap:false});
    loft(kit,[ring(.725,-.520,.398,.462),ring(.90,-.495,.355,.455),ring(1.02,-.470,.305,.445,-.02),ring(1.10,-.455,.190,.428,-.055,4),ring(1.165,-.445,.035,.405,-.07,3.6),ring(1.205,-.420,-.14,.370,-.035,3.2),ring(1.225,-.37,-.23,.28,0,2.6)],GREY,{sides:34});
  }
  function console_(kit,metal,glass){
    moulding(kit);
    extrude(kit,[[-.557,.73],[-.44,.73],[-.35,1.165],[-.458,1.165]],.78,BLACK,{bevel:.03});
    // A padded brow over the instruments.
    pipe(kit,[[-.452,1.10,-.41],[-.450,1.185,-.33],[-.450,1.185,.33],[-.452,1.10,.41]],.028,CUSHION,{round:.10,sides:8,steps:3});
    // Two screens, gauges for the two engines, and a row of switches.
    const face=(z,y,w,h,color,out=.004)=>{const t=(y-.72)/.44;kit.box(-.560+.10*t-out,y,z,.02,h,w,color,0,0,-.225);};
    face(-.21,.99,.30,.21,'#262c2f');face(-.21,.99,.265,.175,'#1c5f86',.014);face(.12,.99,.24,.18,'#262c2f');face(.12,.99,.205,.145,'#17734f',.014);
    for(const z of [-.28,-.16,-.04,.08]){kit.place(new kit.T.CylinderGeometry(.045,.045,.02,18),'#e9ebe6',-.555+.012,.815,z,0,0,Math.PI/2-.225);metal.place(new metal.T.TorusGeometry(.047,.006,3,12),STEEL,-.553,.816,z,0,Math.PI/2,-.225);}
    for(let i=0;i<6;i++)face(.20+i*.032,.80,.018,.035,i%3?'#d6dad8':ORANGE,.012);
    // A compass on top.
    kit.drum(-.10,1.205,0,.075,.06,BLACK,.06,20);kit.ball(-.10,1.242,0,.052,.035,.052,'#b9c9cd',14);
    // Round vents, a locker door and a grab rail along each side, a seat in front.
    for(const s of [-1,1]){
      for(const [x,y] of [[-.34,.40],[-.34,.59]]){kit.place(new kit.T.CylinderGeometry(.085,.085,.012,20),BLACK,x,y,s*.452,Math.PI/2);kit.place(new kit.T.TorusGeometry(.086,.010,6,20),'#4b565a',x,y,s*.458);}
      pipe(metal,[[-.42,.90,s*.445],[-.42,.93,s*.50],[.20,.86,s*.50],[.20,.83,s*.445]],.013,STEEL,{round:.05,sides:7,steps:3,caps:false});
      soft(kit,.08,.41,s*.449,.36,.44,.014,'#5a6569',{r:.007,seg:3});soft(kit,.20,.43,s*.459,.028,.075,.010,STEEL,{r:.004,seg:3});
    }
    // The seat in front: a rounded locker, a cushion and a backrest against the console.
    pad(kit,.56,.40,0,.36,.52,.63,GREY,{p:6,dome:.25});pad(kit,.575,.69,0,.37,.11,.62,CUSHION,{p:5,piping:PIPING});soft(kit,.415,.90,0,.08,.32,.60,CUSHION,{r:.04,rz:.22,seg:3});
    for(const z of [-.10,.10])kit.box(.458,.895,z,.012,.29,.010,'#343b3f',0,0,.22);
    screen(metal,glass);
    // A leaning seat for the helmsman, on one leg.
    pad(kit,-1.50,.34,0,.32,.40,.45,GREY,{p:6,dome:.2});pad(kit,-1.50,.90,0,.32,.15,.57,CUSHION,{p:3.6,piping:PIPING});metal.drum(-1.50,.68,0,.05,.32,STEEL);metal.drum(-1.50,.548,0,.085,.016,STEEL);
    soft(kit,-1.655,1.06,0,.085,.24,.54,CUSHION,{r:.042,rz:.10,seg:3});for(const s of [-1,1])pipe(metal,[[-1.60,.88,s*.29],[-1.42,.90,s*.31],[-1.40,1.06,s*.31],[-1.62,1.08,s*.29]],.013,STEEL,{round:.07,sides:7,steps:3,caps:false});
  }
  // The windscreen wraps round three sides in one bent steel frame.
  function screen(metal,glass){
    const half=[[-.46,1.19,-.41],[.02,1.15,-.40],[.24,1.085,-.30],[.27,1.07,0]],top=[[-.40,1.74,-.37],[-.04,1.73,-.36],[.085,1.71,-.27],[.11,1.705,0]];
    const whole=h=>{const q=bend(h,.26,4);return [...q,...q.slice(0,-1).reverse().map(([x,y,z])=>[x,y,-z])];};
    const foot=whole(half),head=whole(top);
    pipe(metal,bend([foot[0],head[0],head[1]],.07,3),.014,STEEL,{steps:0,sides:8,caps:false});
    pipe(metal,head.slice(1,-1),.014,STEEL,{steps:0,sides:8,caps:false});
    pipe(metal,bend([head.at(-2),head.at(-1),foot.at(-1)],.07,3),.014,STEEL,{steps:0,sides:8,caps:false});
    pipe(metal,foot,.018,BLACK,{steps:0,sides:6});
    const n=foot.length;for(let i=0;i<n-1;i++)glass.quad(foot[i],foot[i+1],head[i+1],head[i],'#243238');
    // A stay on each shoulder.
    for(const i of [6,n-7])pipe(metal,[foot[i],head[i]],.009,STEEL,{sides:6,caps:false});
  }
  function seats(kit,metal){
    // Ten saddles in pairs, narrower towards the bow, each with a handle.
    for(const [i,x] of [.98,1.42,1.86,2.24,2.58].entries())for(const s of [-1,1]){
      const z=s*mix(.38,.27,i/4);
      pad(kit,x,.33,z,.34,.40,.24,GREY,{p:4,sides:16,waist:.8});pad(kit,x+.005,.585,z,.41,.14,.28,CUSHION,{p:3,sides:18,piping:PIPING});
      soft(kit,x-.17,.70,z,.075,.20,.25,CUSHION,{r:.036,rz:.12,seg:3});
      pipe(metal,[[x-.20,.55,z-.10],[x-.23,.88,z-.10],[x-.23,.88,z+.10],[x-.20,.55,z+.10]],.012,STEEL,{round:.07,sides:6,steps:3,caps:false});
    }
    // Two bucket seats behind the helm.
    for(const s of [-1,1]){const z=s*.40,x=-2.62;
      metal.drum(x,.26,z,.05,.26,STEEL);metal.drum(x,.148,z,.11,.018,STEEL);pad(kit,x,.42,z,.47,.15,.46,CUSHION,{p:3.6,sides:18,piping:PIPING});for(const k of [-1,1])soft(kit,x+.02,.50,z+k*.20,.42,.12,.09,CUSHION,{r:.044,seg:3});
      soft(kit,x-.25,.76,z,.12,.66,.42,CUSHION,{r:.058,rz:.16,taper:.86,seg:3});for(const k of [-1,1])soft(kit,x-.21,.74,z+k*.19,.11,.46,.085,CUSHION,{r:.042,rz:.16,seg:3});
      soft(kit,x-.305,1.17,z,.10,.20,.27,CUSHION,{r:.048,rz:.16,seg:3});kit.box(x-.225,1.02,z,.012,.04,.14,'#394246',0,0,.16);
      kit.box(x-.185,.80,z,.012,.34,.10,ORANGE,0,0,.16);}
  }
  // The arch of steel tubes over the stern, with everything that must be high.
  function arch(kit,metal){
    const top=1.92,zt=.66;
    for(const s of [-1,1]){
      pipe(metal,[[-4.10,.62,s*.98],[-3.78,top,s*zt],[-2.78,top,s*zt],[-2.36,.62,s*.93]],.024,STEEL,{round:.22,sides:10,caps:false});
      // A grab handle on each leg.
      pipe(metal,[[-2.56,1.22,s*.79],[-2.47,1.25,s*.77],[-2.40,1.02,s*.83],[-2.49,.99,s*.86]],.012,STEEL,{round:.04,sides:6,steps:2,caps:false});
      pipe(metal,[[-3.98,1.12,s*.86],[-2.52,1.12,s*.83]],.016,STEEL,{sides:8});
      for(const [x,z] of [[-4.10,.98],[-2.36,.93]]){metal.drum(x,.625,s*z,.055,.014,STEEL);metal.drum(x,.645,s*z,.034,.035,STEEL,.028);}
      kit.place(new kit.T.CylinderGeometry(.085,.065,.12,18),BLACK,-2.74,top+.12,s*.56,0,0,-Math.PI/2);kit.place(new kit.T.CylinderGeometry(.078,.078,.012,18),'#f3efd8',-2.675,top+.12,s*.56,0,0,-Math.PI/2);metal.rod([-2.76,top,s*.56],[-2.76,top+.07,s*.56],.012,STEEL,6);
    }
    for(const x of [-3.74,-3.42,-3.10,-2.80])metal.rod([x,top,-zt],[x,top,zt],.018,STEEL,8);
    cap(kit,[[-3.52,-.34],[-3.04,-.34],[-3.04,.34],[-3.52,.34]],[[-3.50,-.32],[-3.06,-.32],[-3.06,.32],[-3.50,.32]],top+.014,top+.038,WHITE,{r:.01,corner:.10,steps:2});
    // Ladder up the starboard quarter.
    for(const y of [.86,1.12,1.38,1.64]){const t=(y-.62)/(top-.62);metal.rod([mix(-4.10,-3.78,t),y,mix(.98,.66,t)],[mix(-4.10,-3.78,t)+.05,y,mix(.98,.66,t)-.34],.014,STEEL,7);}
    metal.rod([-4.05,.62,.64],[-3.75,top,.32],.018,STEEL,8);
    // Radar, aerials, a lamp on a stalk, and the lifebuoy under the roof.
    kit.drum(-3.28,top+.10,0,.27,.12,WHITE,.285,26);kit.drum(-3.28,top+.20,0,.285,.09,WHITE,.20,26);kit.drum(-3.28,top+.065,0,.272,.014,'#59646a',.272,26);
    kit.rod([-3.70,top,-.52],[-3.86,top+1.35,-.52],.010,'#e9ece8',6,.004);kit.drum(-3.70,top+.03,-.52,.022,.08,BLACK);
    metal.rod([-3.70,top,.40],[-3.70,top+.42,.40],.012,STEEL,6);kit.drum(-3.70,top+.46,.40,.028,.07,'#f6f3e2');
    kit.place(new kit.T.TorusGeometry(.265,.062,8,20),ORANGE,-3.02,top-.115,0,Math.PI/2);for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;kit.place(new kit.T.TorusGeometry(.066,.010,6,12),WHITE,-3.02+.265*Math.cos(a),top-.115,.265*Math.sin(a),0,-a,0);}
  }
  // A horn cleat: two feet and a bar with rounded ends.
  function horn(metal,x,y,z){
    for(const d of [-.035,.035])metal.drum(x+d,y+.015,z,.013,.03,STEEL,.011,8);
    pipe(metal,[[x-.10,y+.040,z],[x-.055,y+.034,z],[x+.055,y+.034,z],[x+.10,y+.040,z]],.013,STEEL,{sides:7,round:.03,steps:2});
  }
  function trimmings(kit,metal,list){
    const total=list.at(-1).run,at=run=>list.reduce((a,f)=>Math.abs(f.run-run)<Math.abs(a.run-run)?f:a),sides=run=>[at(run),at(total-run)];
    // Rubber strakes along the widest line of the tubes.
    patch(kit,list,.62,total-.62,-.32,.12,.034,STRAKE,5);patch(kit,list,.62,total-.62,-.62,-.44,.018,'#4d5558',2);
    // The taped seams round the tubes, and a valve in each chamber.
    for(const run of SEAMS)for(const f of sides(run))patch(kit,list,f.run-.09,f.run+.09,.14,2.9,.005,PATCH,8);
    for(const run of [1.25,3.6,5.3,7.0])for(const f of sides(run))valve(kit,onTube(f,1.75,0).toArray(),onTube(f,1.75,1).sub(onTube(f,1.75,0)).toArray(),BLACK,'#8c9799');
    for(const run of [.95,3.35,5.05,6.75])for(const f of sides(run))patch(kit,list,f.run-.26,f.run+.26,1.18,1.96,.007,PATCH,5);
    // Lifting handles on the inner side, and a lifeline that sags between eyes.
    for(const run of [2.35,4.15,5.85,7.55])for(const f of sides(run)){
      patch(kit,list,f.run-.14,f.run+.14,1.95,2.45,.008,BLACK,4);
      const a=onTube(at(f.run-.09),2.2,.01),b=onTube(at(f.run+.09),2.2,.01),up=onTube(f,2.2,.055);pipe(kit,[a.toArray(),a.clone().lerp(up,.9).toArray(),b.clone().lerp(up,.9).toArray(),b.toArray()],.013,BLACK,{round:.04,sides:6,steps:2,caps:false});}
    const eyes=[3.35,4.40,5.45,6.50,7.55,8.60];
    for(const start of [0,1]){let last=null;for(const run of eyes){
      const f=at(start?total-run:run),p=onTube(f,.62,.012);dRing(metal,p.toArray(),onTube(f,.62,1).sub(onTube(f,.62,0)).toArray(),f.t.toArray(),STEEL,.038);patch(kit,list,f.run-.07,f.run+.07,.42,.82,.006,PATCH,3);
      if(last!=null){const n=8,q=[];for(let i=0;i<=n;i++){const t=i/n,g=at(mix(start?total-last:last,f.run,t));q.push(onTube(g,.62-.42*4*t*(1-t),.018).toArray());}pipe(kit,q,.0075,'#c9ccc4',{sides:5,caps:false,steps:0});}
      last=run;}}
    // Post, bow eye and cleats.
    const L=lines(),y=L.tube.y(3.66)+.045;global.SailingBoatDetails.mark('moor',[metal],()=>{metal.drum(3.66,y+.16,0,.042,.32,STEEL);metal.rod([3.66,y+.25,-.13],[3.66,y+.25,.13],.017,STEEL,8);metal.drum(3.66,y+.008,0,.09,.016,STEEL);metal.ball(3.66,y+.32,0,.043,.02,.043,STEEL,12);});
    metal.place(new metal.T.TorusGeometry(.045,.011,7,16),STEEL,4.36,.36,0,0,0,0);
    global.SailingBoatDetails.mark('moor',[metal],()=>{
    for(const s of [-1,1])horn(metal,-3.98,.625,s*.72);
    });
    // Cleats amidships, on the shoulders of the foredeck.
    for(const s of [-1,1])horn(metal,2.96,L.tube.y(2.96)+.05,s*(L.tube.z(2.96)-L.tube.radius(2.96)-.07));
    // Name plate lamps: red to port and green to starboard, on the console.
    global.SailingBoatDetails.mark('lights',[kit],()=>{
    for(const s of [-1,1])soft(kit,.262,1.035,s*.375,.05,.055,.036,BLACK,{r:.016,seg:3});
    kit.ball(.28,1.035,-.38,.028,.022,.022,'#c8281f',8);kit.ball(.28,1.035,.38,.028,.022,.022,'#1f9b4f',8);
    });
  }

  /* One of the two engines, drawn about the point it steers round. `at` is
     where its bracket hangs; another boat with the same engine passes its own,
     and the power on its badge. */
  function engine(scene,side,paint,gloss,metalPaint,at=ENGINE,power='300 hk'){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,cowl=new Kit(T),leg=new Kit(T),bright=new Kit(T),X=-.22;
    // Cowling: full at the shoulders, falling away aft, over a pan with a lip.
    const GLOSS='#080a0b',ring=(y,a,b,x=X,tilt=0,p=4.2)=>({x,y,a,b,p,tilt});
    loft(cowl,[ring(.02,.250,.165,X+.03),ring(.07,.330,.235,X+.015),ring(.16,.372,.268,X+.005),ring(.235,.382,.274),ring(.235,.382,.274)],'#0d1011',{cap:true});
    loft(cowl,[ring(.243,.388,.279),ring(.243,.388,.279),ring(.40,.395,.283),ring(.56,.390,.277,X-.004,-.03),ring(.66,.376,.264,X-.008,-.05),ring(.715,.362,.249,X-.012,-.06),ring(.715,.362,.249,X-.012,-.06)],GLOSS);
    // Air intakes: thin shelves with dark gaps under a rounded lid.
    for(let i=0;i<4;i++){const y=.730+i*.030,k=1-.035*i;loft(cowl,[ring(y,.336*k,.224*k,X-.012,-.06),ring(y+.014,.336*k,.224*k,X-.012,-.06)],'#020303');loft(cowl,[ring(y+.014,.362*k,.249*k,X-.012,-.06),ring(y+.014,.362*k,.249*k,X-.012,-.06),ring(y+.030,.360*k,.247*k,X-.012,-.06),ring(y+.030,.360*k,.247*k,X-.012,-.06)],'#0b0e0f');}
    loft(cowl,[ring(.852,.322,.220,X-.012,-.06),ring(.885,.316,.214,X-.012,-.06),ring(.915,.288,.188,X-.014,-.06),ring(.934,.215,.130,X-.016,-.05),ring(.941,.10,.055,X-.018,-.02)],GLOSS);
    // A carrying grip aft, latches on the pan and a flush plug, on her own engines.
    if(at===ENGINE){
      pipe(cowl,[[X-.34,.66,-.11],[X-.41,.665,-.09],[X-.41,.665,.09],[X-.34,.66,.11]],.016,'#0d1011',{round:.05,sides:7,steps:2,caps:false});
      for(const s of [-1,1])for(const x of [X-.22,X+.20])cowl.box(x,.232,s*.272,.055,.045,.016,'#8f999b');
      cowl.ball(X,.944,0,.035,.010,.028,'#8f999b',10);
    }
    for(const s of [-1,1]){soft(cowl,X-.10,.445,s*.287,.44,.018,.012,ORANGE,{r:.004});soft(cowl,X-.13,.412,s*.288,.34,.010,.010,'#dfe4e2',{r:.003});soft(leg,X+.10,.205,s*.283,.09,.035,.012,'#8f999b',{r:.005});}
    // Midsection down to the plate, the gear case and the skeg.
    loft(leg,[ring(-.98,.085,.006,-.43,0,2),ring(-.62,.20,.011,-.36,0,2)],BLACK,{sides:18});
    loft(leg,[ring(-1.10,.20,.03,-.30,0,2),ring(-.86,.17,.036,-.29,0,2),ring(-.80,.17,.045,-.285,0,2),ring(-.40,.165,.062,-.25,0,2.2),ring(-.16,.185,.090,-.21,0,2.5),ring(-.02,.245,.150,X+.03,0,2.8),ring(.05,.29,.20,X+.01,0,3)],'#1a1f21',{sides:24});
    soft(leg,-.36,-.845,0,.60,.016,.24,BLACK,{r:.007});soft(leg,-.33,-.62,0,.42,.012,.16,BLACK,{r:.005});
    leg.place(new T.SphereGeometry(1,18,12),BLACK,-.28,-1.12,0,0,0,0,.34,.074,.074);leg.place(new T.CylinderGeometry(.070,.052,.16,16),BLACK,-.50,-1.12,0,0,0,Math.PI/2);
    loft(leg,[ring(-1.40,.050,.004,-.42,0,2),ring(-1.30,.095,.008,-.38,0,2),ring(-1.14,.15,.014,-.33,0,2)],BLACK,{sides:16});
    // The bracket it swings in, hoses to the hull.
    for(const s of [-1,1])soft(bright,.10,-.10,s*.115,.10,.52,.030,'#30383b',{r:.012});bright.rod([.09,.02,-.14],[.09,.02,.14],.030,'#30383b',10);
    pipe(leg,[[.10,.14,-side*.10],[.26,.24,-side*.12],[.44,.18,-side*.20],[.52,.02,-side*.24]],.032,'#0e1112',{round:.09,sides:9});
    const screw=new Kit(T);screw.place(new T.CylinderGeometry(.034,.055,.15,14),STEEL,0,0,0,0,0,Math.PI/2);screw.ball(-.075,0,0,.030,.033,.033,STEEL,10);
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3,blade=new T.SphereGeometry(1,12,8);blade.scale(.012,.085,.072);blade.rotateY(.60);blade.translate(0,.112,0);blade.rotateX(a);screw.add(blade,STEEL);}
    const tilt=new T.Group(),steer=new T.Group(),hinge=new T.Group();tilt.position.set(at.x+.12,at.y,side*at.z);steer.position.set(-.12,0,0);tilt.add(steer);hinge.position.set(at.x,at.y,side*at.z);hinge.add(bright.build(paint));
    const parts=[cowl.build(gloss),leg.build(paint)],propeller=screw.build(metalPaint);propeller.position.set(-.60,-1.12,0);steer.add(...parts,propeller);scene.hull.add(tilt,hinge);
    const badge=global.SailingBoatDetails.badge(T,power,.40,.13);badge.position.set(X-.398,.56,0);steer.add(badge);
    tilt.name='rib-engine-'+(side<0?'port':'starboard');
    // Where cooling water leaves her; exhaust-spray.js draws it while she runs.
    const jet=new T.Object3D();jet.position.set(X-.33,.16,side*.17);steer.add(jet);
    return {tilt,steer,propeller,jet,side,spin:side*.7,parts:{head:[parts[0]],leg:[parts[1]],badge,outlets:[jet],propeller}};
  }

  function build(scene){
    const T=scene.T,m=scene.model,Kit=global.SailingBoatDetails.Kit,list=tubeFrames(T);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,envMapIntensity:.35}),gloss=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.38,metalness:.0,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:.55}),steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.85,envMapIntensity:.95});
    scene.deckMaterial=paint;scene.hullMesh=shell(scene);const skin=tubes(scene,list);
    // Hull and tubes both darken where the sea wets them.
    scene.laserHullSurfaces=[scene.hullMesh,skin];lettering(scene,list);
    const engines=[-1,1].map(side=>engine(scene,side,paint,gloss,steel));scene.rudder=engines[1].steer;
    const wheelKit=new Kit(T);wheelKit.place(new T.TorusGeometry(.185,.016,10,34),BLACK,0,0,0,0,Math.PI/2,0);for(let i=0;i<3;i++){const a=i*Math.PI*2/3;wheelKit.rod([0,0,0],[0,Math.cos(a)*.18,Math.sin(a)*.18],.010,'#aeb7b9',6);}
    wheelKit.ball(-.012,0,0,.022,.045,.045,BLACK,12);wheelKit.ball(-.004,.185,0,.018,.018,.030,ORANGE,8);
    const wheel=new T.Group(),rim=wheelKit.build(paint);wheel.add(rim);wheel.position.set(...HELM.wheel);wheel.rotation.z=.42;scene.hull.add(wheel);
    const base=new Kit(T);soft(base,-.57,1.05,.36,.10,.12,.14,BLACK,{r:.03});base.rod([-.52,1.10,0],HELM.wheel,.020,BLACK,8);const foot=base.build(paint);scene.hull.add(foot);
    const levers=[-1,1].map(side=>{const k=new Kit(T);k.rod([0,0,0],[0,.13,0],.008,'#b9c2c4',6);soft(k,0,.145,-side*.012,.030,.045,.046,BLACK,{r:.013});const mesh=k.build(paint);mesh.position.set(HELM.lever[0],HELM.lever[1]+.03,HELM.lever[2]+side*.036);scene.hull.add(mesh);return mesh;});
    // The helmsman is the same figure that sails the other boats.
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.040,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(.29,1.035,.38,'#3dff8b'),lamp(.29,1.035,-.38,'#ff4030'),lamp(-3.70,2.38,.40,'#fffbe0')];
    const effects=new global.TackFastWater(scene);
    scene.craft={list,engines,wheel,rim,levers,lamps,person,ride:new Ride(),effects,helm:0,time:null,trim:null,top:1.6,grips:grips(lamps),lit:{motor:engines.map(e=>e.tilt),bridge:[wheel,...levers]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(lamps){
    const [x,y,z]=HELM.wheel,[lx,ly,lz]=HELM.lever,list=[{part:'bridge',a:[x,y-.2,z],b:[x,y+.2,z],r:.22},{part:'bridge',a:[lx,ly,lz],b:[lx,ly+.2,lz],r:.12}];
    for(const {position:p} of lamps)list.push({part:'lights',a:[p.x,p.y-.03,p.z],b:[p.x,p.y+.03,p.z],r:.12});
    const post=lines().tube.y(3.66);list.push({part:'moor',a:[3.66,post,0],b:[3.66,post+.37,0],r:.12});
    for(const side of [-1,1])list.push({part:'motor',a:[ENGINE.x-.10,ENGINE.y-.2,side*ENGINE.z],b:[ENGINE.x-.10,ENGINE.y+.85,side*ENGINE.z],r:.30},{part:'moor',a:[-4.06,.66,side*.72],b:[-3.90,.66,side*.72],r:.12});
    return ()=>list;
  }
  function pose(scene,f,s,m){
    const T=scene.T,ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull),deck=FLOOR_Y+.055;
    // Feet apart, one a little ahead. The knees take the slams.
    const feet=[{x:HELM.x+.10,y:deck,z:.20},{x:HELM.x-.08,y:deck,z:-.20}],stand=.885+ride.sink,centre={x:HELM.x,y:deck,z:0};
    const pelvis={x:centre.x+up.x*stand*.72-.05-.35*Math.min(0,ride.sink)*-1,y:deck+stand,z:centre.z+up.z*stand*.72};
    // Left hand on the wheel, right hand on the levers.
    const turn=f.helm,a=-.95-clamp(turn,-.9,.9),w=f.wheel.position,tilt=f.wheel.rotation.z,rim=.185;
    const c=Math.cos(a),q=Math.sin(a),left={x:w.x-Math.sin(tilt)*c*rim-.02,y:w.y+Math.cos(tilt)*c*rim,z:w.z+q*rim};
    const l=f.levers[1],angle=l.rotation.z,right={x:l.position.x-Math.sin(angle)*.15-.03,y:l.position.y+Math.cos(angle)*.15,z:l.position.z-.02};
    const glance=clamp((s.angularVelocity??s.yawRate??0)*.7,-.5,.5);
    f.pose=body({pelvis,up,feet,hands:[right,left],bow:.14+.10*Math.min(1,Math.max(0,-ride.sink)*4),lookDown:.05,lookYaw:glance,elbow:{x:-.45,y:-.75,z:0},spread:.30});
    f.pose.knuckles=[{x:0,y:.2,z:1},{x:0,y:c,z:q}];
    scene.posePerson(f.person,f.pose);
  }
  // The engines shake and rock in their mounts, and the wheel feels a little of it.
  const shake=(s,e,i,trim,rpm)=>global.TackShake.outboard('rib',s,e,i,trim,rpm);
  function tremble(s,f){f.wheel.rotation.x=global.TackShake.buzz(global.TackShake.LOOK.rib,s.time,Math.abs(s.motor?.engines?.[0]?.rpm||0)).roll*.8;}
  // With the screws fighting the water the whole hull shakes.
  function churn(scene,s){
    const a=s.motor?.churn||0,own=scene.cameraMode===global.SailingSettings?.FIRST_PERSON_CAMERA;
    scene.hull.position.y=a*.03*Math.sin(s.time*2*Math.PI*11);
    if(a&&!own){scene.hull.rotation.x+=a*.012*Math.sin(s.time*2*Math.PI*9.3);scene.hull.rotation.z+=a*.006*Math.sin(s.time*2*Math.PI*13.7);}
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=(s.rudder||0)/c.rudderMax;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.06)):helm;f.rim.rotation.x=f.helm*Math.PI*1.6;
    const trim=m.trim||0;f.trim=dt?mix(f.trim??trim,trim,1-Math.exp(-dt/.18)):trim;
    for(const [i,e] of f.engines.entries()){
      const own=m.engines?.[i]||{},rpm=Math.abs(own.rpm||0),way=(own.gear||0)<0?-1:1;
      e.steer.rotation.y=s.rudder||0;shake(s,e,i,f.trim,rpm);
      global.TackCraftKit.sizeEngine(scene.T,c,e,{...e.parts,apart:2*ENGINE.z});
      // Fast blades are a blur: turn them by an odd share of a turn each picture.
      const turns=rpm/60/c.propulsion.gear*(own.gear?1:0);e.spin=(e.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37+i):turns*dt)*Math.PI*2*way*(i?1:-1))%(Math.PI*2);e.propeller.rotation.x=e.spin;
      f.levers[i].rotation.z=-global.TackShake.notch(own.order??m.order??0,own.gear||0)*.62+.12;
    }
    tremble(s,f);churn(scene,s);
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    pose(scene,f,s,m);
    f.effects.update(scene,s,dt,env);
    global.TackExhaust.outboard(scene,s,dt,env,f.engines,.55);
  }
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new global.SailingBoatDetails.Kit(T),list=scene.craft.list;
    decks(kit);console_(kit,metal,glass);seats(kit,metal);arch(kit,metal);trimmings(kit,metal,list);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#5b7480',transparent:true,opacity:.26,roughness:.05,metalness:.1,envMapIntensity:1.7,depthWrite:false,side:T.DoubleSide}));panes.castShadow=false;panes.name='rib-glass';scene.hull.add(panes);
    return {vaneAt:[-2.86,2.30,-.40],vaneSize:.42,staff:[-3.95,1.18,-.80],flag:[.52,.39]};
  }
  global.TackRib={build,update,fittings,HELM,engine};
  Object.assign(global.TackBoatViews??={},{rib:global.TackRib});
})(globalThis);
