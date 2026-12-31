/* Skiff 49: a narrow white shell with two thin wings, a carbon rig with a wide
   head on the main, and two people out on the wire.
   Everything lies in the axes of the hull: x forward, y up from the still
   waterline, z starboard. The shell is the very surface the buoyancy is worked
   out from, and the wings are the ones in skiff.js. Main and jib are
   drawn as cloth, people as on the other boats. */
(function(global){
  'use strict';
  const {clamp,mix,smooth,pipe,soft,join,cleat,hatch,block}=global.TackCraftKit;
  const WHITE='#f3f4f0',NAVY='#1d3557',YELLOW='#f2b61f',GRIP='#747c7e',CARBON='#1c2124',BLACK='#15191b',STEEL='#b9c2c5';
  // The 49er's own figures. A boat with a `look` of her own takes those instead,
  // and what was placed by hand along the 49er is placed in proportion on her.
  const LOOK={name:'SKIFF 49',number:'49',hull:WHITE,dark:NAVY,letters:NAVY,chain:[-.12,.845],tiller:1};
  const lookOf=m=>m.look??LOOK,sized=m=>m.length/4.99;
  const B=()=>global.SailingBoats,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);

  // A grid of points [x,y,z] as one surface. `tint` gives each point its colour.
  function sheet(T,rows,{flip=false,tint=null,uv=null}={}){
    const n=rows[0].length,position=[],color=[],coord=[],index=[];
    rows.forEach((row,i)=>row.forEach((p,j)=>{position.push(...p);
      if(tint){const c=new T.Color(tint(i/(rows.length-1),j/(n-1),p));color.push(c.r,c.g,c.b);}
      if(uv)coord.push(...uv(i/(rows.length-1),j/(n-1)));}));
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j,b=a+n;if(flip)index.push(a,b,a+1,a+1,b,b+1);else index.push(a,a+1,b,a+1,b+1,b);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    if(tint)g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(coord,2));
    g.setIndex(index);g.computeVertexNormals();return g;
  }

  /* ---- The shell --------------------------------------------------------- */
  // Half a section from the keel to the gunwale, evenly spaced along its girth,
  // so the turn of the bilge is as round as the flat of the bottom is flat.
  function halfSection(m,x,n){
    const w=B().halfBeamAt(m,x),fine=[],length=[0];
    for(let i=0;i<=160;i++){const r=1-(1-i/160)**2,z=r*w;fine.push([z,B().hullBottom(m,x,z)]);if(i)length.push(length[i-1]+Math.hypot(z-fine[i-1][0],fine[i][1]-fine[i-1][1]));}
    const out=[];let k=0;
    for(let j=0;j<=n;j++){const at=length[160]*j/n;while(k<159&&length[k+1]<at)k++;const t=(at-length[k])/Math.max(1e-9,length[k+1]-length[k]);out.push([mix(fine[k][0],fine[k+1][0],t),mix(fine[k][1],fine[k+1][1],t)]);}
    return out;
  }
  const stations=(m,n=58)=>{const a=m.hullSections[0][0],b=m.hullSections.at(-1)[0];return range(0,1,n).map(u=>a+(b-a)*(1-(1-u)**1.35));};
  function shell(scene){
    const T=scene.T,m=scene.model,rows=stations(m).map(x=>{const half=halfSection(m,x,22);
      return [...half.slice(1).reverse().map(([z,y])=>[x,y,-z]),...half.map(([z,y])=>[x,y,z])];});
    // The boat stands on her bottom ashore, so that half is the darker one.
    const look=lookOf(m),paint=(u,v,p)=>{const x=p[0],top=B().hullBottom(m,x,B().halfBeamAt(m,x)),h=(top-p[1]);return h<.018?look.dark:look.hull;};
    const g=sheet(T,rows,{tint:paint}),n=rows[0].length,position=[...g.attributes.position.array],color=[...g.attributes.color.array],index=[...g.index.array];
    // The transom: closed below the floor, open above it between the two tanks.
    const c=scene.cockpitFor(),x=rows[0][0][0],base=position.length/3,open=c.halfWidth*.86,white=new T.Color(look.hull);
    const lift=z=>Math.abs(z)<open?Math.min(B().deckAt(m,x,z),c.floorY):B().deckAt(m,x,z),cut=[];
    for(const p of rows[0])cut.push(p[2]);cut.push(-open-.004,-open+.004,open-.004,open+.004);cut.sort((a,b)=>a-b);
    for(const z of cut)for(const y of [Math.min(B().hullBottom(m,x,z),lift(z)),lift(z)]){position.push(x,y,z);color.push(white.r,white.g,white.b);}
    for(let i=0;i<cut.length-1;i++){const a=base+2*i;index.push(a,a+1,a+2,a+1,a+3,a+2);}
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.deleteAttribute('normal');g.computeVertexNormals();
    const mesh=scene.mesh(g,scene.materials.shell,scene.hull);mesh.name='skiff-shell';mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  const MESH='#a9b1b3';
  // Where the gennaker's sock lies, and a point on it: q from one edge to the other.
  const sockEnds=m=>[m.mastX+.42,1.84*sized(m)],sockHalf=(m,x)=>mix(.085,.175,smooth(...sockEnds(m),x))*sized(m);
  const onSock=(m,x,q,extra=0)=>{const z=q*sockHalf(m,x),from=sockEnds(m)[0];return [x,B().deckAt(m,x,z)+.008+.030*(1-q*q)*smooth(from-.05,from+.25,x)+extra,z];};
  // Decks: the two tanks beside the well, and the crowned deck in front of it.
  function deck(scene){
    const T=scene.T,m=scene.model,c=scene.cockpitFor(),x0=m.hullSections[0][0],bow=m.hullSections.at(-1)[0],parts=[];
    const edge=x=>B().halfBeamAt(m,x)+(m.gunwaleOverhang??0),top=(x,z)=>B().deckAt(m,x,z),inner=x=>x<c.x0+.12?c.halfWidth:B().cockpitHalfAt(m,x);
    const xs=[x0,...range(x0+.06,c.x1-c.radius,16),...range(c.x1-c.radius,c.x1-.001,7).slice(1)];
    const tone=(x,z)=>GRIP_AT(m,x,z)?GRIP:WHITE;
    for(const side of [-1,1]){
      const row=x=>{const a=inner(x),b=edge(x);return range(0,1,9).map(t=>{const z=mix(a,b,t);return [x,top(x,z)-(t===1?.012:0),side*z];});};
      parts.push(sheet(T,xs.map(row),{flip:side<0,tint:(u,v,p)=>v>.04&&v<.9&&p[0]>x0+.1&&p[0]<c.x1-.06?tone(p[0],p[2]):WHITE}));
      // Down the inside of the well.
      parts.push(sheet(T,xs.map(x=>[[x,top(x,inner(x)),side*inner(x)],[x,mix(top(x,inner(x)),c.floorY,.5),side*(inner(x)-.012)],[x,c.floorY,side*(inner(x)-.05)]]),{flip:side>0,tint:()=>WHITE}));
    }
    const nose=inner(c.x1-.001);
    parts.push(sheet(T,[0,.5,1].map(t=>range(-1,1,6).map(q=>[c.x1-.035*(1-t),mix(c.floorY,top(c.x1,q*nose),t),q*nose])),{flip:true,tint:()=>WHITE}));
    const fore=[c.x1,...range(c.x1+.05,bow-.02,26)];
    parts.push(sheet(T,fore.map(x=>range(-1,1,18).map(q=>{const z=q*edge(x);return [x,top(x,z)-(Math.abs(q)===1?.012:0),z];})),{flip:false,tint:()=>WHITE}));
    parts.push(sheet(T,[x0,...range(x0+.05,c.x1,18)].map(x=>range(-1,1,10).map(q=>[x,c.floorY,q*(inner(x)-.05)])),{flip:false,tint:(u,v)=>v>.08&&v<.92&&u>.03&&u<.97?'#8b9394':WHITE}));
    // The long sock on the foredeck that swallows the gennaker: yellow edges, a
    // grey mesh between them and a window to look in by.
    const k=sized(m),across=[-1,-.72,-.70,-.36,0,.36,.70,.72,1];
    parts.push(sheet(T,range(...sockEnds(m),18).map(x=>across.map(q=>onSock(m,x,q))),{tint:(u,v)=>Math.abs(across[Math.round(v*(across.length-1))])>.71||u>.93||u<.04?YELLOW:MESH}));
    const [from,to]=sockEnds(m);
    parts.push(sheet(T,range(mix(from,to,.38),mix(from,to,.62),4).map(x=>range(-.45,.45,4).map(q=>onSock(m,x,q,.004))),{tint:(u,v)=>u<.01||u>.99||v<.01||v>.99?BLACK:'#56646c'}));
    // The rounded edge outside, where the deck is glued to the hull.
    const material=scene.deckMaterial=scene.mat('#ffffff',{vertexColors:true,roughness:.5,side:T.DoubleSide,bumpMap:scene.detailTexture('deck'),bumpScale:.0012});
    for(const g of parts){const p=g.attributes.position,uv=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uv[2*i]=p.getX(i)*1.6;uv[2*i+1]=p.getZ(i)*1.6;}g.setAttribute('uv',new T.BufferAttribute(uv,2));}
    const rims=[-1,1].map(side=>{const at=[x0,...range(x0+.05,bow-.03,44)].map(x=>scene.V(x,top(x)-.012,side*edge(x)));
      return new T.TubeGeometry(new T.CatmullRomCurve3(at,false,'centripetal'),84,.0135,6,false);});
    const mesh=scene.mesh(join(T,[...parts,...rims],[...parts.map(()=>null),'#f4f5ef','#f4f5ef']),material,scene.hull);mesh.receiveShadow=true;mesh.castShadow=true;mesh.name='skiff-deck';
  }
  const GRIP_AT=(m,x)=>x>m.hullSections[0][0]+.1;

  /* ---- The wings --------------------------------------------------------- */
  const ROUND=.24,FORE=.10,AFT=.30;
  const wingEnds=w=>[w.from-AFT,w.to+FORE];
  function wingOuter(w,x){const [a,b]=wingEnds(w),d=Math.min(x-a,b-x),r=x>(a+b)/2?ROUND*1.35:ROUND;return d>=r?w.outer:w.outer-r+Math.sqrt(Math.max(0,r*r-(r-d)**2));}
  const wingY=(w,z)=>w.low+w.rise*(z-w.inner)/(w.outer-w.inner)+.012;
  function wings(scene){
    const T=scene.T,m=scene.model,w=m.wings,[a,b]=wingEnds(w),x0=m.hullSections[0][0];
    const root=x=>B().halfBeamAt(m,Math.max(x0+.001,x))-(x<x0?0:.02);
    const xs=[...range(a,a+ROUND,8),...range(a+ROUND,b-ROUND*1.35,14).slice(1),...range(b-ROUND*1.35,b,10).slice(1)];
    const material=scene.materials.wing=scene.mat('#ffffff',{vertexColors:true,roughness:.46,side:T.DoubleSide});
    const halves=[-1,1].map(side=>{
      const row=x=>{const i=root(x),o=Math.max(i+.004,wingOuter(w,x)),t=.013+.010*clamp((o-i)/.4,0,1),pad=Math.max(i+.002,o-.075),across=[...range(0,1,7).map(q=>mix(i,pad,q)),Math.min(o-.001,pad+.002),o],out=[];
        for(const z of across)out.push([x,wingY(w,z)+t,side*z]);
        for(const q of [.25,.5,.75]){const f=Math.PI*q;out.push([x,wingY(w,o)+t*Math.cos(f),side*(o+t*Math.sin(f))]);}
        for(const z of across.slice().reverse())out.push([x,wingY(w,z)-t*mix(1.6,1,clamp((z-i)/Math.max(.01,o-i),0,1)),side*z]);
        return out;};
      const rows=xs.map(row),n=rows[0].length;
      const tint=(u,v,p)=>{const j=Math.round(v*(n-1)),x=p[0];return j>=8&&j<=11||j<8&&x<a+.075?BLACK:j>0&&j<8&&x>a+.13&&x<b-.16?GRIP:WHITE;};
      return sheet(T,rows,{flip:side<0,tint});
    });
    const mesh=scene.mesh(join(T,halves),material,scene.hull);mesh.name='skiff-wing';mesh.castShadow=mesh.receiveShadow=true;
  }

  /* ---- Letters on the topsides ------------------------------------------- */
  function lettering(scene){
    const T=scene.T,m=scene.model,look=lookOf(m),k=sized(m),paint=scene.sailPaint(1024,128,q=>{
      q.clearRect(0,0,1024,128);q.fillStyle=look.letters;q.font='italic 700 84px Arial';q.textBaseline='middle';q.fillText(look.name,70,68);
      const from=70+q.measureText(look.name).width+38;q.fillStyle=YELLOW;q.beginPath();q.moveTo(from+16,40);q.lineTo(1000,40);q.lineTo(984,56);q.lineTo(from,56);q.fill();
      q.fillStyle=look.letters;q.beginPath();q.moveTo(from-6,64);q.lineTo(976,64);q.lineTo(950,92);q.lineTo(from-34,92);q.fill();});
    const material=new T.MeshStandardMaterial({map:paint,transparent:true,roughness:.4,envMapIntensity:.3,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const halves=[-1,1].map(side=>{
      const rows=range(-.55*k,1.75*k,30).map(x=>{const half=halfSection(m,x,60),y1=half.at(-1)[1]-.045*k,y0=y1-.205*k;
        return range(0,1,8).map(t=>{const y=mix(y0,y1,t);let k=half.length-1;while(k>1&&half[k-1][1]>y)k--;const [a,b]=[half[k-1],half[k]],s=clamp((y-a[1])/Math.max(1e-6,b[1]-a[1]),0,1);return [x,y,side*(mix(a[0],b[0],s)+.003)];});});
      return sheet(T,rows,{flip:side>0,uv:(u,v)=>[side>0?u:1-u,v]});
    });
    scene.mesh(join(T,halves),material,scene.hull).name='skiff-name';
  }

  /* ---- Blades ------------------------------------------------------------ */
  // A blade with a real section: round nose, thickest a third back, thin tail.
  function blade(scene,{root,tip,chord,taper,thick,x=0,lead=.32},material,parent){
    const T=scene.T,ring=[];
    for(let i=0;i<=11;i++){const s=(1-Math.cos(Math.PI*i/11))/2,t=5*thick*(.2969*Math.sqrt(s)-.126*s-.3516*s*s+.2843*s**3-.1036*s**4);ring.push([s,t]);}
    const loop=[...ring,...ring.slice(1,-1).reverse().map(([s,t])=>[s,-t]),ring[0]],rows=[];
    for(let j=0;j<=20;j++){const q=j/20,end=clamp((q-.90)/.10,0,1),c=chord*mix(1,taper,q)*(1-.34*end*end),h=1-.55*end*end;
      rows.push(loop.map(([s,t])=>[x+c*(lead-s)+(end*end*-.05*chord),mix(root,tip,q),t*c*h]));}
    const cap=rows.at(-1),mid=cap.reduce((a,p)=>[a[0]+p[0]/cap.length,p[1],0],[0,0,0]);
    const mesh=scene.mesh(join(T,[sheet(T,rows,{flip:true}),sheet(T,[cap,cap.map(()=>mid)],{flip:true})]),material,parent);mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }

  /* ---- Sailcloth --------------------------------------------------------- */
  // Clear film between dark yarns, held in by broad tapes along the battens, with
  // solid cloth where the crew's shoulders and the boom rub.
  function film(scene,jib){
    const paint=global.SailPaint,number=lookOf(scene.model).number;
    return scene.sailPaint(1024,1536,q=>{
      const w=1024,h=1536;
      paint.membrane(q,{light:'#c9d0d3',dark:'#aab3b8',yarn:'rgba(24,30,36,.46)',tapes:'rgba(24,30,36,.30)',bands:jib?3:5});q.canvas.sailTone='#c0c8cc';
      const panel=(points,color,alpha=1)=>{q.globalAlpha=alpha;q.fillStyle=color;q.beginPath();points.forEach((p,i)=>i?q.lineTo(p[0]*w,(1-p[1])*h):q.moveTo(p[0]*w,(1-p[1])*h));q.closePath();q.fill();q.globalAlpha=1;};
      const curve=(points,color,width)=>{q.strokeStyle=color;q.lineWidth=width;q.lineJoin=q.lineCap='round';q.beginPath();points.forEach((p,i)=>i?q.lineTo(p[0]*w,(1-p[1])*h):q.moveTo(p[0]*w,(1-p[1])*h));q.stroke();};
      if(jib){
        panel([[0,0],[.30,0],[.10,.13],[0,.20]],NAVY,.93);panel([[1,0],[.66,0],[.80,.13],[1,.24]],NAVY,.93);panel([[0,1],[1,1],[1,.93],[0,.90]],NAVY,.9);
        for(const v of [.34,.67])curve([[0,v+.012],[1,v]],YELLOW,16);curve([[.008,0],[.008,1]],NAVY,26);curve([[.992,.22],[.992,1]],YELLOW,12);
      }else{
        panel([[0,0],[.34,0],[.30,.05],[.12,.12],[.05,.26],[0,.30]],NAVY,.95);panel([[1,0],[.70,0],[.80,.07],[.93,.13],[1,.20]],NAVY,.95);
        panel([[0,.86],[1,.84],[1,1],[0,1]],NAVY,.95);
        for(const v of BATTENS)curve([[0,v+.010],[1,v]],v>.8?'#f7e2a0':YELLOW,15);
        curve([[.012,0],[.012,1]],NAVY,42);curve([[.990,.18],[.990,.86]],YELLOW,16);
        q.textAlign='center';q.fillStyle=NAVY;q.font='italic 700 190px Arial';scene.markSail(q,number,545,h*(1-.64),700);
        q.font='700 104px Arial';scene.markSail(q,'DEN 2612',545,h*(1-.505),820);
        q.fillStyle='#f7f7f2';q.font='700 96px Arial';scene.markSail(q,'TACK',515,h*(1-.905),760);
      }
    });
  }
  const BATTENS=[.155,.30,.445,.59,.725,.84];
  // The crew looks out under and through the lower half of the sails.
  const clothOf=(scene,map,through)=>new scene.T.MeshPhysicalMaterial({map,color:'#f4f6f8',side:scene.T.DoubleSide,roughness:.58,transparent:true,opacity:.93,depthWrite:true,userData:{through}});

  /* ---- Putting her together ---------------------------------------------- */
  const CHAIN=m=>{const [x,z]=lookOf(m).chain;return [x,B().deckAt(m,x)+.01,z];},HOUND=.815,SPREAD=.47;
  function build(scene){
    const T=scene.T,m=scene.model,c=scene.cockpitFor(),deckY=m.deckY,foot=B().deckAt(m,m.mastX,0),mat=scene.materials;
    mat.shell=new T.MeshPhysicalMaterial({color:'#ffffff',vertexColors:true,roughness:.30,clearcoat:.55,clearcoatRoughness:.22,envMapIntensity:.4,side:T.DoubleSide});
    mat.carbon=scene.mat(CARBON,{roughness:.38,metalness:.25,bumpMap:scene.detailTexture('carbon'),bumpScale:.0012});
    scene.hullMesh=shell(scene);deck(scene);if(!m.wings.hull)wings(scene);lettering(scene);
    // Board and rudder. The board is hauled up through the well by gear-view.js.
    const down=m.waterBlades.board,steer=m.waterBlades.rudder,plate=scene.mat('#e9ebe6',{roughness:.32,side:T.DoubleSide});
    scene.daggerboard=blade(scene,{root:deckY+.06,tip:down.tip,chord:down.chord,taper:down.taper,thick:.105,x:down.x,lead:.42},plate,scene.hull);scene.daggerboard.name='centreboard';
    // gear-view.js lifts the board by how far its head may rise; without it the board was placed at NaN and never drawn.
    scene.boardHead=deckY+.06;
    scene.rudder=new T.Group();scene.rudder.position.set(m.rudderX,deckY,0);scene.hull.add(scene.rudder);scene.yachtRudders=[scene.rudder];
    blade(scene,{root:steer.root-deckY+.10,tip:steer.tip-deckY,chord:steer.chord,taper:steer.taper,thick:.11},plate,scene.rudder);
    // The stock between two cheek plates that hold the blade, bolted through.
    const head=new global.SailingBoatDetails.Kit(T);
    head.rod([0,-.34,0],[0,.10,0],.020,CARBON,10);
    for(const side of [-1,1]){soft(head,.005,-.175,side*.027,.13,.21,.012,CARBON,{r:.006,seg:3,taper:.78});
      for(const [x,y] of [[-.03,-.23],[.035,-.19],[-.005,-.12]])head.place(new T.CylinderGeometry(.011,.011,.008,8),STEEL,x,y,side*.035,Math.PI/2);}
    const stock=head.build(scene.mat('#ffffff',{vertexColors:true,roughness:.38,metalness:.3}));stock.name='skiff-rudder-head';scene.rudder.add(stock);
    scene.racerTiller=new T.Group();scene.racerTiller.position.set(m.rudderX,deckY+.10,0);scene.hull.add(scene.racerTiller);
    scene.cylinder([-.06,0,0],[1.02*lookOf(m).tiller,.05,0],.017,mat.carbon,scene.racerTiller).name='skiff-tiller';
    scene.racerTillerExtension=scene.cylinder([0,0,0],[1,0,0],.0105,mat.carbon,scene.hull);scene.racerTillerExtension.name='skiff-tiller-extension';
    // Mast, spreaders, boom and the strut that holds the boom down from above.
    // Each section narrows by the same share: one shape, drawn in one call.
    const slim=(.021/.037)**(1/14);
    scene.mast=[];for(let i=0;i<14;i++)scene.mast.push(scene.cylinder([0,i,0],[0,i+1,0],.037*slim**i,mat.carbon,scene.hull,.037*slim**(i+1)));
    scene.spreaders=[-1,1].map(()=>scene.cylinder([0,0,0],[0,1,0],.012,mat.carbon,scene.hull));
    for(const part of [...scene.mast,...scene.spreaders])part.castShadow=true;
    scene.boomPivot=new T.Group();scene.boomPivot.position.set(scene.mastX,scene.rig.boomY,0);scene.hull.add(scene.boomPivot);
    scene.boom=scene.cylinder([-.02,-.035,0],[-scene.rig.boomLength,-.035,0],.030,mat.carbon,scene.boomPivot);scene.boom.castShadow=true;
    // Sails.
    scene.sailView=new global.SailView(scene);
    scene.sailRows=34;scene.sailCols=22;scene.sailMesh=scene.makeSailGrid(34,22,clothOf(scene,film(scene,false),.62));scene.jibMesh=scene.makeSailGrid(26,16,clothOf(scene,film(scene,true),.62));
    const points=n=>Array.from({length:n},()=>[0,0,0]);
    scene.sailEdge=scene.line(points(67),'#2b3f58',scene.hull,.7);scene.jibEdge=scene.line(points(59),'#2b3f58',scene.hull,.7);
    scene.mainBattens=BATTENS.map(v=>({v,line:scene.line(points(17),'#262d31',scene.hull,.8)}));
    scene.telltales=[];for(const jib of [false,true])for(const v of [.35,.66])for(const side of [-1,1])scene.telltales.push({jib,v,side,line:scene.line(points(9),side<0?'#d94a35':'#1f9d6b',scene.hull)});
    const silk=map=>new T.MeshPhysicalMaterial({map,color:'#ffffff',side:T.DoubleSide,roughness:.62,userData:{through:.9}});
    scene.gennakerMesh=scene.makeSailGrid(26,20,silk(scene.sailPaint(768,1024,q=>{
      global.SailPaint.gennaker(q,{base:'#f4bd2c',shade:'#efb21b',accent:'#f8f4e4',patch:NAVY});})));scene.gennakerMesh.name='Gennaker';scene.gennakerMesh.visible=false;
    scene.spinnakerLines=[scene.line(points(2),'#2b3f58',scene.hull),scene.line(points(3),'#d9462f',scene.hull)];
    scene.racerSprit=scene.cylinder([0,0,0],[1,0,0],.036,mat.carbon,scene.hull,.030);scene.racerSprit.castShadow=true;scene.racerSpritReach=null;
    scene.skiffSpritCap=scene.cylinder([0,0,0],[1,0,0],.043,mat.carbon,scene.hull);sprit(scene,0);
    // Wires and ropes. boat-details.js gives them a thickness.
    scene.forestay=scene.line(points(2),'#3a464b',scene.hull);scene.shrouds=[-1,1].map(()=>scene.line(points(3),'#5d686d',scene.hull));scene.lowers=[-1,1].map(()=>scene.line(points(2),'#5d686d',scene.hull));
    scene.mainSheet=scene.line(points(2),'#d9462f',scene.hull);scene.sheetTail=scene.line(points(3),'#d9462f',scene.hull);
    scene.vang=scene.line(points(2),CARBON,scene.hull);scene.jibSheets=[scene.line(points(3),'#2f6fa8',scene.hull)];
    // The two of them, in wetsuits, buoyancy vests and harnesses.
    scene.buildSailor();scene.person.torso.material.color.set('#e8b021');
    const helm=scene.person,group=scene.sailor;scene.buildSailor();scene.person.torso.material.color.set('#2c5d8f');scene.racingCrew=[{person:scene.person,index:1}];scene.person=helm;scene.sailor=group;
    scene.trapezeLines=[0,1].map(()=>{const line=scene.line(points(2),'#c9d0d0',scene.hull,.95);line.visible=false;return line;});
    // The handle and the ring each trapeze wire ends in, above the hook.
    const ring=new T.TorusGeometry(.034,.007,6,14),steel=scene.mat(STEEL,{metalness:.7,roughness:.25});
    scene.trapezeGrips=[0,1].map(()=>{const grip=scene.cylinder([0,0,0],[0,.1,0],.017,mat.carbon,scene.hull),eye=scene.mesh(ring,steel,scene.hull);grip.visible=eye.visible=false;return {grip,eye};});
    scene.rightingLines=[0,1].map(()=>{const line=scene.line(points(4),'#d9462f',scene.hull,.95);line.visible=false;return line;});
    return foot;
  }
  // The pole runs out with the gennaker and slides home again after it.
  function sprit(scene,reach){
    if(scene.racerSpritReach===reach)return;scene.racerSpritReach=reach;
    const m=scene.model,bow=m.hullSections.at(-1)[0],y=B().deckAt(m,bow-.12,0)+.03,out=[m.gennakerTackX,m.gennakerTackY],slope=(out[1]-y)/(out[0]-bow),tip=mix(bow+.10,out[0],reach);
    const at=x=>[x,y+(x-bow)*slope,0];scene.rod(scene.racerSprit,at(mix(bow-1.35,bow-.45,reach)),at(tip));
    if(scene.skiffSpritCap)scene.rod(scene.skiffSpritCap,at(tip-.035),at(tip+.012));
  }

  /* ---- Each picture ------------------------------------------------------ */
  function update(scene,s,env,dt){
    const m=scene.model,V=(x,y,z)=>scene.V(x,y,z),c=scene.cockpitFor(),deckY=m.deckY,foot=B().deckAt(m,m.mastX,0),top=scene.rig.mastTop;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    // The sails from their cloth, or from the table where that is left off.
    const cloth=scene.clothView(false);scene.clothStep=dt;
    if(cloth){cloth.read(s,env,dt);cloth.swing(scene.boomPivot);}else scene.boomPivot.rotation.set(0,s.boom,0);
    scene.rudder.rotation.y=scene.racerTiller.rotation.y=s.rudder;
    const mast=y=>scene.foilerMastPoint(y,s),n=scene.mast.length;
    for(let i=0;i<n;i++)scene.rod(scene.mast[i],mast(foot+(top-foot)*i/n),mast(foot+(top-foot)*(i+1)/n));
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
    // Standing rigging.
    const chain=CHAIN(m),hound=mast(top*HOUND),mid=mast(top*SPREAD);
    scene.updateLine(scene.forestay,[scene.jibFoilerPoint(0,0,s,true),scene.jibFoilerPoint(0,1,s,true)]);
    [-1,1].forEach((side,i)=>{const tip=mid.clone().add(V(-.20,-.03,side*.42)),plate=V(chain[0],chain[1],side*chain[2]);
      scene.rod(scene.spreaders[i],mid,tip);scene.updateLine(scene.shrouds[i],[plate,tip,hound]);scene.updateLine(scene.lowers[i],[plate,mid]);});
    // The boom, held by the sheet in the middle and by the strut from above.
    const co=Math.cos(s.boom),si=Math.sin(s.boom),along=cloth?(d,y=0)=>cloth.boomAt(d,.035-y):(d,y=0)=>V(scene.mastX-co*d,scene.rig.boomY-.035+y,si*d),block=V(-.78*sized(m),c.floorY+.10,0);
    scene.updateLine(scene.vang,[mast(scene.rig.boomY+.86).add(V(-.03,0,0)),along(.86,.03)]);
    scene.updateLine(scene.mainSheet,[along(1.34,-.03),block]);
    if(jibUp){const clew=scene.jibFoilerPoint(1,0,s),z=clamp(clew.z*.62,-.36,.36),x=scene.mastX+.34-.10*(z/.36)**2;scene.updateLine(scene.jibSheets[0],[clew,V(x,foot+.045,z),V(scene.mastX+.12,foot+.03,0)]);}
    scene.jibSheets[0].visible=jibUp;
    for(const t of scene.telltales){t.line.visible=!t.jib||jibUp;if(!t.line.visible)continue;scene.updateTelltale(t,t.jib?scene.jibFoilerPoint(.26,t.v,s):scene.mainFoilerPoint(.26,t.v,s),s,.26);}
    sprit(scene,clamp((s.spinnaker?.hoist??0)*5,0,1));
    scene.updateCruiserSailCloth(s);
    // The people. The helm holds the extension, the crew the sheet; when the
    // gennaker is up the crew plays that, and the helm takes over the main.
    const own=s.crewJoints,body=own?.members?.length===2?own:B().crewPoseAt(s),helm=scene.animatedCrewPose(body.members[0],s,0),crew=scene.animatedCrewPose(body.members[1],s,1);
    const angle=s.rudder,grip=1.02*lookOf(m).tiller,end=scene.racerTiller.position.clone().add(V(grip*Math.cos(angle),.05,-grip*Math.sin(angle))),afloat=!s.capsized&&!s.recovering;
    scene.racerTillerExtension.visible=afloat;
    if(helm!==body.members[0])scene.rod(scene.racerTillerExtension,end,scene.grasp(helm,[end])[0]);
    scene.posePerson(scene.person,helm);scene.posePerson(scene.racingCrew[0].person,crew);
    const people=[scene.person,scene.racingCrew[0].person],kite=(s.spinnaker?.hoist??0)>.5;
    scene.trapezeLines.forEach((line,i)=>{
      const wire=body.members[i].wire??0,{grip,eye}=scene.trapezeGrips[i];line.visible=afloat&&wire>.02;grip.visible=eye.visible=line.visible;if(!line.visible)return;
      line.material.opacity=.95*clamp(wire*4,0,1);line.material.transparent=true;
      const hook=people[i].harness.position,up=hound.clone().add(V(-.03,-.06+.05*i,0));scene.updateLine(line,[up,hook]);
      const along=up.clone().sub(hook).normalize(),on=d=>hook.clone().addScaledVector(along,d);
      scene.rod(grip,on(.24),on(.36));eye.position.copy(on(.07));eye.quaternion.setFromUnitVectors(V(0,1,0),along);});
    // Up on the board each leans back on a line from the edge of the high wing.
    const right=s.crewRight??0;
    scene.rightingLines.forEach((line,i)=>{
      line.visible=!afloat&&right>1.7&&right<3.6;if(!line.visible)return;
      const [a,b]=people[i].hands.map(h=>h.position),side=Math.sign(a.z+b.z)||1,edge=V((a.x+b.x)/2,wingY(m.wings,m.wings.outer)+.03,side*m.wings.outer);
      const [near,far]=a.distanceTo(edge)<b.distanceTo(edge)?[a,b]:[b,a];scene.updateLine(line,[edge,near,far,far.clone().add(V(0,-.06*side*Math.sin(s.heel),side*.30*Math.cos(s.heel)))]);});
    const hand=people[kite?0:1].hands[1].position,turn=hand.clone().lerp(block,.5);turn.y-=.10;
    scene.updateLine(scene.sheetTail,[block,turn,hand]);scene.sheetTail.visible=afloat;
    scene.visibleCrewCG=body.cg;scene.visibleCrewPose=body;scene.updateWaterMask(s,env);
  }

  /* ---- Fittings that never move ------------------------------------------ */
  function fittings(kit,metal,scene){
    const m=scene.model,c=scene.cockpitFor(),w=m.wings,[wa,wb]=wingEnds(w),top=(x,z=0)=>B().deckAt(m,x,z),foot=top(m.mastX),bow=m.hullSections.at(-1)[0],x0=m.hullSections[0][0],k=sized(m),flare=!!w.hull;
    const under=(z,k=.03)=>wingY(w,z)-k;
    for(const side of [-1,1]){
      // Struts from the topside out under the wing, and the wire along its edge.
      for(const x of flare?[]:[w.to-.34,-1.02,w.from+.24]){const hullZ=B().halfBeamAt(m,x);
        metal.rod([x,B().hullBottom(m,x,hullZ*.985)+.02,side*(hullZ-.004)],[x,under(1.24),side*1.24],.0115,'#cfd5d5',7);}
      if(!flare)metal.rod([wb-.42,under(w.outer-.10),side*(w.outer-.10)],[wa+.32,under(w.outer-.10),side*(w.outer-.10)],.003,STEEL,4);
      // Foot loops: two on the rail for the helm, one for the crew, and a line aft.
      // In the flared hull the straps lie along the floor of the well instead.
      if(flare)pipe(kit,[[-1.75,c.floorY+.02,side*.24],[-1.50,c.floorY+.12,side*.27],[-.75,c.floorY+.12,side*.27],[-.50,c.floorY+.02,side*.24]],.009,GRIP,{round:.05,sides:6});
      for(const x of flare?[]:[-1.98,-1.42,-.80]){const z=w.outer-.10,y=wingY(w,z)+.024;pipe(kit,[[x-.12,y,side*z],[x-.09,y+.052,side*(z+.015)],[x+.09,y+.052,side*(z+.015)],[x+.12,y,side*z]],.010,BLACK,{round:.03,sides:6});}
      // The padded bar along the root of the wing, the fairleads and a drain cap
      // on it, and a webbing loop at its after corner.
      if(!flare){const z=side*.93,y=wingY(w,.93)+.052,a=wa+.42,b=wb-.50;
        pipe(kit,[[a,y-.040,z],[a+.09,y,z],[mix(a,b,.5),y+.006,side*.915],[b-.09,y,z],[b,y-.040,z]],.021,GRIP,{round:.06,sides:8,steps:3,caps:false});
        for(const dz of [0,.055])soft(kit,wa+.30,wingY(w,1.02+dz)+.030,side*(1.02+dz),.075,.014,.026,BLACK,{r:.006,seg:3});
        hatch(kit,[wb-.62,wingY(w,1.12)+.024,side*1.12],[0,1,-side*w.rise/(w.outer-w.inner)],STEEL,{r:.032,lid:WHITE});
        pipe(kit,[[wa+.05,wingY(w,1.34)+.015,side*1.30],[wa+.07,wingY(w,1.34)+.075,side*1.34],[wa+.11,wingY(w,1.40)+.015,side*1.39]],.012,BLACK,{round:.05,sides:5,steps:3,caps:false});}
      if(!flare)pipe(kit,[[wa+.10,wingY(w,1.02)+.01,side*1.02],[wa-.20,wingY(w,1.02)+.035,side*1.05],[wa-.20,wingY(w,1.30)+.035,side*1.27],[wa+.10,wingY(w,1.30)+.01,side*1.30]],.011,BLACK,{round:.07,sides:7});
      // Chainplate, control lines along the tank, and a cleat bank on it.
      const [cx,cy,cz]=CHAIN(m);soft(metal,cx,cy+.02,side*cz,.05,.07,.012,STEEL,{r:.006,seg:3});
      for(let i=0;i<3;i++){const z=side*(.50-.035*i)*k,color=['#d9462f','#2f6fa8','#e4dfcf'][i];kit.tube([[m.mastX-.08,foot+.03,side*(.06+.02*i)],[c.x1+.03,top(c.x1+.03,z)+.012,z],[c.x1-.10,top(c.x1,.7)+.010,side*(c.halfWidth+.055+.03*i)],[-1.05*k,top(-1.05*k,.7)+.010,side*(c.halfWidth+.055+.03*i)]],.004,color,5);
        cleat(kit,(-1.02-.095*(i%2))*k,top(-1.0*k,.7)+.004,side*(c.halfWidth+.055+.04*i),BLACK,{size:.85});}
      soft(kit,x0+.04,top(x0+.05,.66*k)+.004,side*.665*k,.06,.022,.05,BLACK,{r:.01,seg:3});
      // In the well: a hatch into each tank and the bailer in the floor. Over the
      // open stern reach the two struts that carry the rudder.
      const wall=side*(B().cockpitHalfAt(m,x0+.55)-.016);
      hatch(kit,[x0+.55,mix(top(x0+.55,Math.abs(wall)),c.floorY,.45),wall],[0,.1,-side],BLACK,{r:.072*k,lid:'#2a3236'});
      hatch(kit,[c.x1-.026,c.floorY+.125,side*.30*k],[-1,.12,0],BLACK,{r:.078*k,lid:'#2a3236'});
      soft(kit,x0+.20,c.floorY+.006,side*.36*k,.13,.012,.085,STEEL,{r:.005,seg:3});
      soft(kit,x0+.20,c.floorY+.014,side*.36*k,.085,.006,.045,BLACK,{r:.002,seg:3});
      pipe(kit,[[x0+.42,top(x0+.42,.56*k)+.012,side*.60*k],[m.rudderX-.075,m.deckY+.005,side*.026]],.013,CARBON,{sides:7,steps:0});
      soft(kit,x0+.43,top(x0+.42,.56*k)+.012,side*.60*k,.07,.03,.045,BLACK,{r:.012,seg:3});
    }
    // Round the mast: step, collar, the curved track of the self-tacking jib.
    kit.drum(m.mastX,foot+.02,0,.075,.045,BLACK,.055);
    metal.tube(range(-1,1,10).map(q=>[m.mastX+.34-.10*q*q,foot+.028,.38*k*q]),.009,STEEL,6);
    for(const q of [-1,1])soft(kit,m.mastX+.24,foot+.028,.38*k*q,.045,.034,.035,BLACK,{r:.012,seg:3});
    // The mouth the gennaker is pulled down through, with a bite of cloth in it,
    // and the lines along the sides of its sock.
    const mouth=1.86*k,lip=top(mouth)+.008;
    pipe(kit,range(0,Math.PI,10).map(a=>[mouth+.055*k*Math.sin(a),lip+.085*Math.sin(a),.185*k*Math.cos(a)]),.016,BLACK,{sides:7,steps:0,caps:false});
    kit.ball(mouth-.012,lip+.006,0,.075*k,.045,.14*k,YELLOW,14);
    for(const side of [-1,1])kit.tube(range(...sockEnds(m),8).map(x=>onSock(m,x,side,.004)),.006,BLACK,4);
    // The collar the pole slides out through.
    kit.place(new scene.T.TorusGeometry(.047,.014,6,16),BLACK,bow-.005,top(bow-.12)+.035,0,0,Math.PI/2,0);
    // Stem fitting, sheet block in the well, slot of the board, gantry for the rudder.
    soft(metal,m.jibTackX,top(m.jibTackX)+.03,0,.09,.05,.016,STEEL,{r:.007,seg:3});
    block(kit,-.78*k,c.floorY,0,BLACK,STEEL,{r:.042});
    // The low spine down the middle of the well with its grey pad, and on the
    // 49er the two webbing straps the crew hook their feet under.
    const aft=x0+.30,fore=-.92*k;
    soft(kit,(aft+fore)/2,c.floorY+.022,0,fore-aft,.052,.15,WHITE,{r:.024,seg:3});
    soft(kit,(aft+fore)/2,c.floorY+.050,0,fore-aft-.12,.010,.085,GRIP,{r:.005,seg:3});
    if(!flare)for(const side of [-1,1]){const z=side*.22*k;
      pipe(kit,[[x0+.34,c.floorY+.008,z],[x0+.50,c.floorY+.075,z],[-1.12*k,c.floorY+.075,z],[-.96*k,c.floorY+.008,z]],.017,BLACK,{round:.09,sides:4,steps:3,caps:false});
      cleat(kit,-.52*k,c.floorY+.004,side*.40*k,BLACK,{ry:side*.35});
      kit.tube([[-.56*k,c.floorY+.03,side*.40*k],[-.88*k,c.floorY+.014,side*.36*k],[-1.20*k,c.floorY+.014,side*.43*k]],.005,side>0?'#d9462f':'#2f6fa8',4);}
    soft(kit,m.daggerX,top(m.daggerX)+.006,0,m.daggerChord+.08,.018,.085,BLACK,{r:.009,seg:3});
    metal.rod([x0+.02,c.floorY+.02,-.09],[m.rudderX+.012,m.deckY-.02,0],.010,'#cfd5d5',6);metal.rod([x0+.02,c.floorY+.02,.09],[m.rudderX+.012,m.deckY-.02,0],.010,'#cfd5d5',6);
    // The loop at the end of the struts.
    kit.place(new scene.T.TorusGeometry(.038,.011,6,14),CARBON,m.rudderX-.11,m.deckY+.005,0,Math.PI/2);
    kit.coil(-1.70*k,c.floorY+.02,.28*k,.07,'#2f6fa8',3);
    return {strut:.013,vaneSize:.5,vaneAt:[m.jibTackX+.02,top(m.jibTackX)+.62,0],ropes:[['mainSheet',.0045,'#d9462f'],['sheetTail',.0045,'#d9462f'],['shrouds',.0024,'#7c878b'],['lowers',.0020,'#7c878b'],['forestay',.0024,'#7c878b'],['jibSheets',.0035,'#2f6fa8'],['trapezeLines',.0032,'#c4cccd'],['spinnakerLines',.0035,'#2f6fa8']]};
  }

  // What a coach in a rubber boat would shout to these two, or nothing. The
  // rudder is the way out of a gust: up towards the wind without the gennaker,
  // and down away from it with it.
  function advice(s,env,{windward,pose}){
    const D=Math.PI/180,touch=global.matchMedia?.('(pointer:coarse)').matches,out=(s.crewCG?.z||0)*windward;
    // A cat is meant to fly her windward hull: that much heel is no warning.
    const speed=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0)),lee=-s.heel*windward/D,rides=(global.SailingBoats?.get(s)?.wings?.rides||0)/D,kite=(s.spinnaker?.fill||0)>.4,down=windward<0?'→':'←',up=windward<0?'←':'→';
    if(!windward||s.capsized||s.recovering)return null;
    if((s.pitch||0)<-5.5*D&&speed>3)return ['Stævnen graver sig ned',env.difficulty==='easy'||touch?'Slæk med ↓, og hold kursen':'Slæk med ↓, og flyt vægten agter med Z',true];
    if(lee>14+rides)return kite?['Gennakeren vælter jer','Fald af med '+down+', så farten tager trykket',true]:['Båden krænger','Slæk lidt med ↓, eller luf lidt op med '+up,true];
    if(env.difficulty==='easy')return null;
    if(lee>7+rides&&pose<3)return ['Mere modvægt',touch?'Vælg '+(pose+1)+' under Vægt':'Tryk '+(pose+1)+(pose===1?' for at sende den ene ud':' for at få begge ud'),true];
    if(lee<-7&&out>.5)return ['Båden vælter ind over jer',pose>1?'Tryk '+(pose-1)+', eller hal ind med ↑':'Hal ind med ↑',true];
    return null;
  }

  global.TackSkiff={build,update,fittings,sprit,advice};
  Object.assign(global.TackBoatViews??={},{skiff:global.TackSkiff,'29er':global.TackSkiff});
})(globalThis);
