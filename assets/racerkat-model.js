/* Racerkat 40, drawn over the lines the simulation floats on: two narrow
   sponsons with sharp noses, a wing deck between them that starts a little aft
   of the bows, an open cockpit far aft behind a low wrap-round screen,
   fairings behind the heads and two V8 racing outboards on the transoms, the
   RIB's engine with a badge of their own. Red with white flashes and a dark centre deck; the
   shapes are from photographs of offshore catamarans of about 40 feet, the
   name and colours are her own. Wheel, levers, drives and driver follow the
   simulation. */
(function(global){
  'use strict';
  const {soft,loft,pipe,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit,{curve,hornCleat:cleat,discs,seat}=global.TackCraftKit;
  const RED='#a80f18',DARKRED='#6c090f',SILVER='#8d969c',WHITE='#eef0ec',CARBON='#1c1f23',BOTTOM='#d9dbd8',SEAT='#26292e',PIPING='#c7ccd0',CHROME='#d5dcde',DRIVE='#2a2f33',GLASS='#10151a',DARK='#101315';
  const data=()=>global.SailingRacerkat,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // The cockpit and the engine covers, and the driver's place to starboard.
  const WELL={aft:-4.55,fore:-2.05,half:.98,floor:.40};
  const HELM={x:-3.05,z:.46,wheel:[-2.47,.82,.46],lever:[-2.52,.72,.02]};
  // Where the outboards' brackets hang; their propellers lie .6 m aft of this
  // and 1.12 m under it.
  const ENGINE={x:-6.45,y:.60};
  // The deck edge as she is drawn: it falls away to a low, sharp nose and a
  // little towards the transoms. The sea still floats her on the lines above.
  const edge=x=>data().LINES.sheer.y(x)-.30*smooth(2.4,6.4,x)-.10*smooth(-4.8,-6.4,x);
  // The top of the deck: all but flat, with a long low swell towards the cockpit.
  const swell=(x,z)=>.15*smooth(5.2,-1.6,x)*(1-smooth(.5,1.7,Math.abs(z)));
  const top=(x,z)=>edge(x)+swell(x,z);
  // Where the wing deck ends forward, at this distance from the middle.
  const nose=z=>3.55+1.40*clamp(Math.abs(z)/data().HULLS,0,1)**2;

  // A grid of points made into one surface, with its own colour for each cell.
  // The shading runs smoothly over it, except across the columns named in `folds`.
  function grid(kit,rows,color,folds=[]){
    const T=kit.T,sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const normal=(i,j,cj)=>{
      const left=folds.includes(j)&&cj===j?j:Math.max(0,j-1),right=folds.includes(j)&&cj<j?j:Math.min(rows[i].length-1,j+1);
      const n=cross(sub(rows[Math.min(rows.length-1,i+1)][j],rows[Math.max(0,i-1)][j]),sub(rows[i][right],rows[i][left])),l=Math.hypot(...n)||1;
      return n.map(v=>v/l);
    };
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<rows[i].length-1;j++){
      const c=color(i,j);if(!c)continue;
      const at=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]],g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(at.flatMap(([u,v])=>rows[u][v]),3));
      g.setAttribute('normal',new T.Float32BufferAttribute(at.flatMap(([u,v])=>normal(u,v,j)),3));
      g.setIndex([0,1,2,0,2,3]);kit.add(g,c);
    }
  }
  // Half a sponson's section at x, keel to deck edge, as [height, breadth]: the
  // V of the bottom, the chine, a full rounded topside and a soft shoulder.
  function section(x){
    const L=data().LINES,dip=smooth(4.6,6.4,x),k=L.keel(x)-.22*dip,cy=L.chineY(x)-.20*dip,cz=L.chineZ(x),sy=L.side.y(x)-.14*dip,sz=Math.max(cz+.008,L.side.z(x)),hy=edge(x),hz=L.sheer.z(x);
    const full=Math.max(sz,hz)+.035*Math.min(1,hz/.4),h=u=>mix(cy,hy,u);
    return [[k,0],[mix(k,cy,.5),cz*.52],[cy,cz],[cy+.012,cz+(sz-cz)*.8],[h(.22),mix(sz,full,.6)],[h(.40),full],[h(.55),full*.998],[h(.70),mix(full,hz,.15)],[h(.83),mix(full,hz,.45)],[h(.93),hz*.985],[hy,hz*.93],[hy+.012,hz*.80]];
  }
  // The bottom, the chine and the red of her sides; the rest of the graphics is
  // painted on in livery().
  const shade=j=>j<2?BOTTOM:j===2?CARBON:j>7?DARKRED:RED;
  function sponsons(kit){
    const {LINES:L,HULLS}=data(),xs=[...range(L.transom,2.4,34),...range(2.62,L.stem-.002,22)];
    for(const hull of [-HULLS,HULLS])for(const side of [-1,1]){
      const rows=xs.map(x=>section(x).map(([y,z])=>[x,y,hull+side*z]));
      grid(kit,rows,(i,j)=>shade(j),[2,3]);
      // The deck of the sponson, from its shoulder to its middle.
      grid(kit,xs.map(x=>[1,.6,.3,0].map(t=>{const z=hull+side*L.sheer.z(x)*.80*t;return [x,t===1?edge(x)+.012:top(x,z)+.012*t,z];})),(i,j)=>deck(xs[i],hull+side*L.sheer.z(xs[i])*.80*(1-j/3)));
      const x=L.transom,cut=section(x);
      for(let j=0;j<cut.length-1;j++){const [a,b]=[cut[j],cut[j+1]];kit.quad([x,a[0],hull],[x,b[0],hull],[x,b[0],hull+side*b[1]],[x,a[0],hull+side*a[1]],j<2?BOTTOM:CARBON);}
    }
  }
  // The deck's paint: a black centre, black nose and tail, red between.
  function deck(x,z){
    if(Math.abs(z)<.34&&x>-1.7&&x<3.9)return CARBON;
    return x>4.9||x<-5.6?CARBON:RED;
  }
  // Two sweeps of white and silver along the deck of each sponson.
  function sweeps(kit){
    for(const s of [-1,1])for(const [from,to,off,half,color] of [[-2.2,5.6,0,.075,WHITE],[-3.4,4.4,.24,.055,SILVER]]){
      const rows=range(from,to,32).map(x=>{const a=1.52-.11*(x+1.5)-off,w=half*Math.sin(Math.PI*clamp((x-from)/(to-from),.04,.96))**.4;return [a-w,a+w].map(z=>[x,top(x,z)+(x>4?.016:.008),s*z]);});
      grid(kit,rows,()=>color);
    }
  }
  // The wing deck over the tunnel: its top with the cockpit cut out of it, its
  // underside, the rounded leading edge and the after end.
  function wing(kit){
    const {HULLS,TUNNEL_ROOF:ROOF,LINES:L}=data();
    const zs=[...range(-HULLS,-WELL.half,1),...range(-.84,.84,14),...range(WELL.half,HULLS,1)];
    const xs=[L.transom,-5.3,...range(WELL.aft,WELL.fore,5),...range(-1.5,2.2,12)];
    const rows=[...xs.map(x=>zs.map(z=>[x,top(x,z),z])),...[.2,.4,.6,.8,1].map(t=>zs.map(z=>{const x=mix(2.2,nose(z),t);return [x,top(x,z),z];}))];
    grid(kit,rows,(i,j)=>{
      const x=(rows[i][j][0]+rows[i+1][j][0])/2,z=(zs[j]+zs[j+1])/2;
      return x>WELL.aft&&x<WELL.fore&&Math.abs(z)<WELL.half?null:deck(x,z);
    });
    // Underneath, flat, rising in a soft curve to meet the top at the front.
    const under=[...[L.transom,0,1.8].map(x=>zs.map(z=>[x,ROOF,z])),...[.4,.75,1].map(t=>zs.map(z=>{const x=mix(1.8,nose(z),t);return [x,mix(ROOF,top(x,z),t**2.4),z];}))];
    grid(kit,under,()=>CARBON);
    const end=rows[0];for(let j=0;j<zs.length-1;j++)kit.quad([L.transom,ROOF,zs[j]],end[j],end[j+1],[L.transom,ROOF,zs[j+1]],CARBON);
    coaming(kit);sweeps(kit);
    // The board between the transoms, with its step.
    soft(kit,L.transom-.03,.55,0,.12,.34,1.30,CARBON,{r:.04});soft(kit,L.transom-.14,.36,0,.26,.05,1.10,SEAT,{r:.02});
    // Engine vents aft, and air scoops ahead of the screen.
    for(const s of [-1,1]){
      for(let i=0;i<5;i++)kit.box(-5.05-.17*i,top(-5.4,s*.58)+.052,s*.58,.07,.012,.46-.03*i,DARK,0,0,-.08);
      const z=s*.66;kit.quad([-.55,top(-.55,z)+.075,z-.16],[-.55,top(-.55,z)+.075,z+.16],[.45,top(.45,z)+.006,z+.04],[.45,top(.45,z)+.006,z-.04],DARK);
      for(const w of [-1,1])kit.quad([-.55,top(-.55,z)+.004,z+w*.16],[-.55,top(-.55,z)+.078,z+w*.16],[.45,top(.45,z)+.008,z+w*.04],[.45,top(.45,z)+.004,z+w*.04],RED);
    }
  }
  // The raised lip round the cockpit: high by the screen, running out aft.
  const lip=x=>.19*smooth(-5.3,-3.1,x);
  function coaming(kit){
    const xs=[...range(-5.3,-2.4,10),-2.05,-1.82,-1.62];
    for(const s of [-1,1]){
      const rows=xs.map(x=>{const h=lip(x)*(1-smooth(-2.1,-1.6,x));return [[WELL.half,0],[WELL.half+.008,h*.62],[WELL.half+.035,h*.96],[WELL.half+.11,h*1.08],[WELL.half+.23,h*.85],[WELL.half+.36,h*.50],[WELL.half+.54,0]].map(([z,y])=>[x,top(x,z)+y+.004,s*z]);});
      grid(kit,rows,(i,j)=>j<2?SEAT:j<3?CARBON:j===3?RED:DARKRED,[2]);
    }
  }
  function cockpit(kit){
    const {aft,fore,half,floor}=WELL,T=kit.T;
    kit.quad([aft,floor,-half],[fore,floor,-half],[fore,floor,half],[aft,floor,half],CARBON);
    const wall=(a,b)=>kit.quad([a[0],floor,a[1]],[b[0],floor,b[1]],[b[0],top(b[0],b[1]),b[1]],[a[0],top(a[0],a[1]),a[1]],SEAT);
    const xs=[aft,-3.7,-2.9,fore],zs=[-half,-.62,0,.62,half];
    for(const s of [-1,1])for(let i=0;i<xs.length-1;i++)wall([xs[i],s*half],[xs[i+1],s*half]);
    for(const x of [aft,fore])for(let j=0;j<zs.length-1;j++)wall([x,zs[j]],[x,zs[j+1]]);
    // Four moulded seats in two rows: a rounded cushion, a back that leans aft
    // with a narrow waist and a headrest, side bolsters and white piping.
    for(const x of [-3.12,-4.22])for(const z of [-.46,.46]){
      const {front:back}=seat(kit,x,floor,z,{color:SEAT,bolster:DARKRED,piping:PIPING,sides:14});
      kit.quad([back(.33)+.09,floor+.33,z-.085],[back(.33)+.09,floor+.33,z+.085],[back(.53)+.076,floor+.53,z+.072],[back(.53)+.076,floor+.53,z-.072],RED);
      kit.quad([back(.70)+.068,floor+.70,z-.08],[back(.70)+.068,floor+.70,z+.08],[back(.79)+.062,floor+.79,z+.075],[back(.79)+.062,floor+.79,z-.075],CARBON);
      // The low fairing behind the head, drawn out aft to a point.
      const h=top(x,z);
      loft(kit,[[0,.62,.19],[.06,.54,.17],[.11,.32,.12],[.135,.08,.05]].map(([y,a,b])=>({x:x-.66-y*.8,y:h+y-.01,z,a,b,p:2.2,nose:.45})),CARBON,{sides:12,cap:false});
    }
    soft(kit,-2.26,.74,0,.34,.14,1.84,CARBON,{r:.05,rz:.12});
    for(const z of [.28,.64])discs(kit,-2.43,.77,z,[[.062,CHROME],[.050,DARK,.004]],{thick:.02});
    for(const [z,w] of [[.46,.19],[-.40,.36],[0,.17]]){kit.box(-2.437,.755,z,.012,.125,w+.025,CHROME,0,0,.12);kit.box(-2.446,.755,z,.006,.108,w,'#1f5570',0,0,.12);kit.box(-2.451,.775,z-w*.12,.002,.008,w*.6,'#8fe0d0',0,0,.12);}
    for(let i=0;i<6;i++)kit.box(-2.45,.685,-.78+i*.065,.02,.022,.03,i===5?RED:PIPING,0,0,.12);
    // A padded edge on the hood, and grab handles ahead of the co-driver.
    pipe(kit,[[-2.40,.815,-.92],[-2.40,.815,.92]],.028,SEAT,{sides:8});
    // Cup holders and speakers in the sides of the cockpit.
    for(const s of [-1,1])for(const x of [-2.55,-3.70])discs(kit,x,floor+.22,s*(half-.008),[[.085,CHROME],[.064,DARK,.006]],{axis:'z',way:-s,sides:10});
  }
  // Two lockers aft, a hatch forward and non-slip strips.
  function fittingsOnDeck(kit,metal){
    const {HULLS,LINES:L}=data();
    for(const s of [-1,1]){
      const z=s*.62;
      soft(kit,-5.45,top(-5.4,z)+.02,z,1.20,.06,.66,CARBON,{r:.025});
      // A skid strip along the deck of each sponson and its cleats.
      // Running lights in the nose, a round port in each bow and the fuel caps.
      for(const x of [3.9,-4.9])metal.ball(x,top(x,s*HULLS)+.012,s*HULLS,.055,.012,.055,CHROME,10);
      metal.place(new kit.T.CylinderGeometry(.075,.075,.02,14),CHROME,3.7,edge(3.7)-.17,s*(HULLS+L.side.z(3.7)+.028),Math.PI/2);
      metal.place(new kit.T.CylinderGeometry(.055,.055,.02,14),DARK,3.7,edge(3.7)-.17,s*(HULLS+L.side.z(3.7)+.036),Math.PI/2);
      // The bright rail along the deck edge, both sides of the sponson.
      for(const w of [-1,1])metal.tube(range(-6.35,6.3,21).map(x=>[x,edge(x)+.004,s*HULLS+w*L.sheer.z(x)*.985]),.016,w===s?CHROME:CARBON,5);
      for(const x of [-6.1,-.9,4.6])cleat(metal,x,edge(x)+.012,s*(HULLS+L.sheer.z(x)-.07),CHROME,{size:1.15});
      // A rubbing strake along the chine, outer side.
      pipe(metal,range(L.transom+.05,5.9,16).map(x=>{const [y,z]=section(x)[2];return [x,y,s*(HULLS+z+.006)];}),.018,CARBON,{round:.02,sides:5,caps:false});
      // Bright eye in each nose, hinges and latches on the engine hatches.
      metal.ball(L.stem-.30,edge(L.stem-.30)+.015,s*HULLS,.06,.02,.022,CHROME,8);
      for(const w of [-.22,.22]){metal.box(-4.86,top(-4.86,z+w)+.055,z+w,.07,.022,.05,CHROME);metal.box(-6.04,top(-6.04,z+w)+.05,z+w,.05,.018,.10,CHROME);}
      // On the transom: a trim tab, drain plugs, and the hoses over to the engine.
      const x0=L.transom,lift=data().HULLS;
      soft(metal,x0-.11,L.keel(x0)+.17,s*(lift+.30),.24,.022,.24,SILVER,{r:.008,rz:.08});
      metal.rod([x0,L.keel(x0)+.40,s*(lift+.30)],[x0-.15,L.keel(x0)+.18,s*(lift+.30)],.022,CHROME,6);
      metal.place(new kit.T.CylinderGeometry(.035,.035,.016,10),CHROME,x0-.008,.36,s*(lift-.30),0,0,Math.PI/2);
      for(const w of [-.07,.07])pipe(kit,[[x0+.05,.80,s*(lift-.34)+w],[x0-.12,.86,s*(lift-.30)+w],[x0-.22,.70,s*(lift-.14)+w*.5]],.022,DARK,{round:.14,sides:6,caps:false});
      pipe(metal,[[-4.5,top(-4.5,s*1.0),s*1.06],[-4.38,top(-4.4,s*1.0)+.13,s*1.06],[-2.3,top(-2.3,s*1.0)+.13,s*1.06],[-2.18,top(-2.2,s*1.0),s*1.06]],.016,CHROME,{round:.05,sides:6});
    }
    soft(kit,1.5,top(1.5,0)+.012,0,.70,.03,.56,CARBON,{r:.01});
    // A radar dome and two whip aerials behind the cockpit.
    kit.ball(-4.95,top(-4.95,0)+.16,0,.19,.09,.19,WHITE,10);kit.drum(-4.95,top(-4.95,0)+.05,0,.05,.12,CARBON);
    for(const s of [-1,1])metal.rod([-5.15,top(-5.15,s*.3),s*.3],[-5.45,top(-5.15,s*.3)+1.05,s*.3],.008,CARBON,5);
  }
  // The screen: low and dark, round the front of the cockpit and back along its sides.
  const SCREEN=[[-4.05,1.10,.06],[-3.35,1.08,.24],[-2.7,1.05,.40],[-2.05,.98,.50],[-1.74,.66,.54],[-1.62,.30,.55],[-1.60,0,.55]];
  function screen(metal,glass){
    for(const side of [-1,1]){
      const sill=(x,z)=>top(x,z)+lip(x)*(1-smooth(-2.1,-1.6,x))*(Math.abs(z)>.9?1:.25);
      const run=curve(SCREEN),B=run.map(([x,z])=>[x,sill(x,z),z*side]),U=run.map(([x,z,h])=>[x-h*.95,sill(x,z)+h,z*side*.90]);
      for(let i=0;i<B.length-1;i++){const q=[B[i],B[i+1],U[i+1],U[i]];glass.quad(...(side>0?q:q.reverse()),'#24343f');}
      metal.tube(U,.032,CARBON,7);metal.tube(B,.019,CHROME,5);metal.tube(U.map(([x,y,z])=>[x,y+.028,z]),.008,CHROME,4);
      for(const i of [4,8])metal.rod(B[i],U[i],.024,CARBON,6);
    }
  }
  // The graphics on both outer sides: black nose and tail, a white and a silver
  // blade running forward and up, her name and number. One canvas, a row for
  // each side, laid on the painted surface.
  function livery(scene){
    const T=scene.T,{HULLS,LINES:L}=data(),W=2048,H=256,canvas=global.document.createElement('canvas');canvas.width=W;canvas.height=H*2;
    const g=canvas.getContext('2d');
    for(const [row,side] of [[0,1],[1,-1]]){
      // u runs forward along her, v up her side; on the port side the nose is to the left.
      const X=u=>(side>0?u:1-u)*W,Y=v=>(row+1-v)*H,shape=(points,color)=>{g.beginPath();points.forEach(([u,v],i)=>g[i?'lineTo':'moveTo'](X(u),Y(v)));g.closePath();g.fillStyle=color;g.fill();};
      const blade=(low,rise,width,from,to,color)=>{const at=range(from,to,30),mid=u=>low+rise*u*u,w=u=>width*Math.sin(Math.PI*clamp((u-from)/(to-from),.03,.97))**.5;
        shape([...at.map(u=>[u,mid(u)+w(u)]),...at.reverse().map(u=>[u,mid(u)-w(u)])],color);};
      shape([[0,0],[.07,0],[.23,1],[0,1]],CARBON);shape([[.90,1],[.72,0],[1,0],[1,1]],CARBON);
      blade(.20,.62,.05,.12,.95,WHITE);blade(.03,.62,.04,.08,.74,SILVER);blade(.40,.56,.018,.30,.86,CARBON);
      g.save();g.textBaseline='middle';g.lineJoin='round';
      // Where her name starts, in metres from the middle, read from either side.
      const at=(x)=>((side>0?x+6.4:6.4-x)/12.8)*W,y=Y(.52);
      g.font='italic 900 104px "Arial Black", Arial, sans-serif';g.lineWidth=12;g.strokeStyle=WHITE;
      const start=at(side>0?-2.9:1.5);g.strokeText('RACERKAT',start,y,4.4/12.8*W);g.fillStyle=DARK;g.fillText('RACERKAT',start,y,4.4/12.8*W);
      const badge=at(side>0?2.2:-3.5);g.fillStyle=WHITE;g.beginPath();g.ellipse(badge,y,42,66,0,0,7);g.fill();g.fillStyle=RED;g.beginPath();g.ellipse(badge,y,33,54,0,0,7);g.fill();
      g.fillStyle=WHITE;g.textAlign='center';g.font='italic 900 52px Arial';g.fillText('40',badge-2,y+3,56);g.restore();
    }
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
    const position=[],uv=[],index=[],xs=range(L.transom+.01,L.stem-.01,46),cuts=[3,4,5,6,7,8,9,10];
    for(const side of [-1,1]){
      const base=position.length/3,n=cuts.length,row=side>0?0:1;
      xs.forEach((x,i)=>{
        const cut=section(x),u=(x+6.4)/12.8;
        cuts.forEach((j,k)=>{const [y,z]=cut[j];position.push(x,y+.003,side*(HULLS+z+.005));uv.push(side>0?u:1-u,1-(row+1-k/(n-1))/2);});
        if(i<xs.length-1)for(let k=0;k<n-1;k++){const a=base+i*n+k,q=[a,a+n,a+n+1,a,a+n+1,a+1];index.push(...(side>0?q:q.reverse()));}
      });
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,new T.MeshPhysicalMaterial({map:texture,transparent:true,depthWrite:false,roughness:.26,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:.65,polygonOffset:true,polygonOffsetFactor:-2}));
    mesh.name='racerkat-livery';mesh.receiveShadow=true;scene.hull.add(mesh);
  }
  function wheel(scene,paint){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T);
    k.place(new T.TorusGeometry(.16,.019,8,28),DARK,0,0,0,0,Math.PI/2,0);k.place(new T.TorusGeometry(.137,.008,6,24),CHROME,-.008,0,0,0,Math.PI/2,0);
    k.ball(-.018,0,0,.022,.042,.042,CHROME,10);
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
    const at={...ENGINE,z:data().HULLS},drives=[-1,1].map(side=>global.TackRib.engine(scene,side,paint,gloss,steel,at,'500R'));scene.rudder=drives[1].steer;
    // Racing outboards: a bigger, deeper cowl than the RIB's, and its badge with it.
    for(const {steer} of drives){const [cowl,,,badge]=steer.children;cowl.scale.set(1.22,1.10,1.24);badge.position.x*=1.22;badge.position.y*=1.10;badge.scale.set(1.25,1.25,1.25);}
    livery(scene);
    const helm=wheel(scene,paint);
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const {LINES:L,HULLS}=data(),lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.035,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(4.6,L.sheer.y(4.6)+.05,HULLS,'#3dff8b'),lamp(4.6,L.sheer.y(4.6)+.05,-HULLS,'#ff4030'),lamp(-6.3,1.20,0,'#fffbe0')];
    const effects=new global.TackFastWater(scene);
    scene.craft={drives,wheel:helm,lamps,person,ride:new Ride(),effects,helm:0,time:null,trim:null,top:1.6,grips:grips(lamps),lit:{motor:drives.map(d=>d.tilt),bridge:[helm.group,...helm.levers]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(lamps){
    const [x,y,z]=HELM.wheel,h=data().HULLS,list=[{part:'bridge',a:[x,y-.2,z],b:[x,y+.2,z],r:.22},...[-h,h].map(s=>({part:'motor',a:[ENGINE.x-.3,ENGINE.y-.9,s],b:[ENGINE.x-.2,ENGINE.y+.8,s],r:.3})),{part:'moor',a:[5.2,.8,h],b:[5.6,.8,h],r:.16}];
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
      global.TackCraftKit.sizeEngine(scene.T,c,e,{...e.parts,apart:2*data().HULLS});
      // Past one blade's turn a frame the eye sees only a blur.
      const turns=rpm/60/c.propulsion.gear*(own.gear?1:0);e.spin=(e.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37+e.side):turns*dt)*Math.PI*2*way*-e.side)%(Math.PI*2);e.propeller.rotation.x=e.spin;
      f.wheel.levers[i].rotation.z=-global.TackShake.notch(own.order??m.order??0,own.gear||0)*.62+.05;
    }
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
    global.TackExhaust.outboard(scene,s,dt,env,f.drives,.55);
  }
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new global.SailingBoatDetails.Kit(T);
    cockpit(kit);fittingsOnDeck(kit,metal);screen(metal,glass);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#1b2830',transparent:true,opacity:.72,roughness:.05,metalness:.2,envMapIntensity:1.7,depthWrite:false,side:T.DoubleSide}));panes.castShadow=false;panes.name='racerkat-glass';scene.hull.add(panes);
    return {vane:false,staff:[-6.3,.80,0],flag:[.42,.30]};
  }
  global.TackRacerkat={build,update,fittings,HELM};
  Object.assign(global.TackBoatViews??={},{racerkat:global.TackRacerkat});
})(globalThis);
