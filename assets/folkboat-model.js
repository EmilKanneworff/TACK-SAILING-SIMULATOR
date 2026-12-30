/* Small gear that more than one sailing boat carries. It lives here, in the
   first of those model files to load, and belongs in craft-kit.js. The shared
   shapes are looked up when a boat is built, as they load after this file. */
(function(global){
  'use strict';
  // A winch or a small capstan standing on (x,y,z): flared foot, waisted drum
  // and a cap. With a handle's bearing given, the handle lies in it.
  function winch(kit,x,y,z,r,h,color,{handle,grip='#1b1e20',sides=10}={}){
    global.TackCraftKit.loft(kit,[[0,1.18],[.16,.80],[.68,.84],[.80,1.08],[.94,.88],[1,.45],[1,.03]].map(([v,k])=>({x,y:y+v*h,z,a:r*k,b:r*k})),color,{sides,cap:false});
    if(handle==null)return;
    const end=[x+Math.cos(handle)*r*3,y+h*1.12,z+Math.sin(handle)*r*3];
    kit.rod([x,y+h,z],[x,y+h*1.12,z],r*.22,color,5);kit.rod([x,y+h*1.12,z],end,r*.14,color,5);
    kit.rod(end,[end[0],end[1]+h*.6,end[2]],r*.2,grip,6);
  }
  // A block: two cheeks and the sheave between them, seen from the side.
  function block(kit,x,y,z,color,{r=.035,sheave='#c3cacc',axis='z'}={}){
    global.TackBoatParts.discs(kit,x,y,z,[[r,color,-r*.34],[r,color,r*.34],[r*.72,sheave,0]],{axis,way:1,sides:8,thick:r*.2});
  }
  // A fairlead or pad eye: a closed loop standing on the deck, along x.
  function eye(kit,x,y,z,color,{size=.05,wire=.009}={}){
    global.TackCraftKit.pipe(kit,[[x-size,y,z],[x-size*.6,y+size*.8,z],[x+size*.6,y+size*.8,z],[x+size,y,z]],wire,color,{steps:0,sides:5,caps:false});
  }
  // A lifebuoy lying flat, open towards a bearing when it is a horseshoe.
  function lifebuoy(kit,x,y,z,r,color,{band='#f4f2ea',open=0,turn=0,rx=Math.PI/2}={}){
    const T=kit.T,arc=Math.PI*2-open;
    kit.place(new T.TorusGeometry(r,r*.27,6,18,arc),color,x,y,z,rx,0,turn);
    for(let i=0;i<3;i++)kit.place(new T.TorusGeometry(r,r*.29,6,2,.22),band,x,y,z,rx,0,turn+arc*(i+.5)/3-.11);
  }
  global.TackRigParts={winch,block,eye,lifebuoy};
})(globalThis);
/* Nordisk Folkebåd above and below the water: clinker planks that overlap, a
   flat raked transom, a long keel with the rudder hung on its sternpost, a
   tiller, a small wooden cabin and a fractional rig with jumper struts on a
   wooden mast. Shapes and sizes follow Tord Sundén's lines and sail plan of
   1941 and the class rules; colours follow photographs of Danish boats. What
   never moves is merged by material. */
(function(global){
  'use strict';
  const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  const PAINT='#eef0ea',SHADE='#8f9690',VARNISH='#9a4f1f',DEEP='#6f3513',SPRUCE='#b98445',CANVAS='#d8d2bd',TEAK='#a8743e',
    ANTIFOUL='#7b2c22',BOOT='#e8e6dc',BRONZE='#b08d52',BLACK='#1b1e20',STEEL='#c3cacc',GLASS='#1d3038';
  const PLANKS=14,LAP=.022;           // strakes a side, and how far each stands over the one below (m)
  // The raked transom: its place along the boat at a height over the water.
  const transom=y=>-3.37-.63*clamp(y,0,.75);
  // The sternpost the rudder hangs on, from the bottom of the keel up and aft.
  const HEEL={x:-2.20,y:-1.12},RAKE={x:-.680,y:.733};
  // The class rudder: distance up the leading edge from its lower end, and width.
  const BLADE=[[0,.105],[.289,.24],[.640,.385],[.991,.47],[1.22,.49],[1.342,.48],[1.528,.415],[1.693,.27],[2.006,.16],[2.62,.14]];
  // The lower edge of the keel and of the wood under the stem, after the lines plan.
  const KEEL=[[-2.20,-1.12],[-1.89,-1.19],[-.85,-1.19],[.29,-1.18],[.64,-1.02],[1.16,-.72],[1.65,-.45],[2.14,-.25],[2.64,-.07],[3.12,.17]];
  const ROOF_AFT=-1.08,ROOF_NOSE=.86,SIDE_NOSE=1.34,TILLER={x:-3.80,y:.76},MAST_FOOT=.55;

  const spot=(m,x)=>{
    const B=global.SailingBoats,w=Math.max(.012,B.halfBeamAt(m,x)),deck=B.deckAt(m,x,0),edge=B.deckAt(m,x,w);
    // Height of the hull at r, from the middle (0) to the gunwale (1).
    return {w,deck,edge,y:r=>B.hullBottom(m,x,r*w)};
  };
  // The girth of the section at x as a list of [r, share of the girth from the top].
  function girth(m,x){
    const s=spot(m,x),n=60,list=[];let length=0,py=s.y(1),pz=s.w;
    for(let i=0;i<=n;i++){const r=1-(i/n)**1.7,y=s.y(r),z=r*s.w;length+=Math.hypot(y-py,z-pz);list.push([r,length]);py=y;pz=z;}
    for(const p of list)p[1]/=length||1;
    return {s,list};
  }
  function at(g,share){
    const a=g.list;let i=1;while(i<a.length-1&&a[i][1]<share)i++;
    const [r0,u0]=a[i-1],[r1,u1]=a[i],r=mix(r0,r1,clamp((share-u0)/((u1-u0)||1),0,1));
    return {y:g.s.y(r),z:r*g.s.w};
  }

  // A plain triangle soup with colours, built from grids of points.
  function soup(){
    const position=[],color=[],index=[];
    const uv=[];
    return {position,color,index,
      grid(T,rows,tint){
        const base=position.length/3,n=rows[0].length,c=new T.Color();
        rows.forEach((row,j)=>row.forEach((p,i)=>{position.push(...p);uv.push(.5,(p[1]+.8)/1.8);c.set(tint(p,j,i));color.push(c.r,c.g,c.b);}));
        for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){const a=base+j*n+i,b=a+n;index.push(a,b,a+1,a+1,b,b+1);}
      },
      build(T){
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));
        g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
      }};
  }

  function planking(T,m){
    const out=soup(),bow=m.hullSections.at(-1)[0];
    const stations=range(0,1,44).map(t=>.5*t+.5*(1-(1-t)**2));
    // Where the planks end aft: on the transom, at their own height.
    const sample=(t,share,side,push)=>{
      let x=mix(-3.6,bow,t),p;
      for(let k=0;k<5;k++){const g=girth(m,x);p=at(g,share);const from=transom(p.y);x=mix(from,bow,t);}
      // Outward from the middle and a little down, so a plank laps over the next.
      const fade=Math.min(1,(bow-x)/.5);
      return [x,p.y-push*.35*fade,side*(p.z+push*fade)];
    };
    for(const side of [-1,1])for(let k=0;k<PLANKS;k++){
      const a=k/PLANKS,b=(k+1)/PLANKS,cache=g=>stations.map(g);
      const top=cache(t=>sample(t,a,side,0)),shaded=cache(t=>sample(t,mix(a,b,.24),side,LAP*.24)),middle=cache(t=>sample(t,mix(a,b,.6),side,LAP*.6)),
        low=cache(t=>sample(t,b,side,LAP)),under=cache(t=>sample(t,b,side,0));
      // Each plank has its own cut of wood, and lies in the shadow of the one above
      // along its upper edge. The sheer strake is varnished.
      const grain=1-.05*((k*7)%3)/3,wood=new T.Color(k===0?VARNISH:PAINT).multiplyScalar(grain),shadow=wood.clone().multiplyScalar(k===0?1:.55);
      const rows=list=>side>0?list:list.slice().reverse();
      out.grid(T,rows([top,shaded,middle,low]),p=>k&&top.includes(p)?shadow:wood);
      // The lower edge of the plank.
      out.grid(T,rows([low.map(p=>p.slice()),under]),()=>k===0?DEEP:SHADE);
    }
    // The transom, flat and varnished, closed row by row between its two sides.
    const edge=range(0,1,PLANKS*2).map(share=>sample(0,share,1,0));
    out.grid(T,edge.map(([x,y,z])=>[-1,-.5,0,.5,1].map(f=>[x-.006,y,z*f])),()=>VARNISH);
    return out.build(T);
  }

  // Deck of painted canvas, crowned, with the well cut out.
  function deck(T,m,mould){
    const B=global.SailingBoats,c=m.cockpit,bow=m.hullSections.at(-1)[0],aft=transom(B.deckAt(m,-3.75,0));
    const xs=[aft,-3.6,-3.4,-3.15,c.x0-.001,c.x0,...range(c.x0+.2,c.x1-.2,6),c.x1,c.x1+.001,...range(c.x1+.25,bow,22)];
    const half=x=>B.halfBeamAt(m,x)+.008,open=x=>x>=c.x0&&x<=c.x1;
    for(const side of [-1,1]){
      const rows=xs.map(x=>{const w=half(x),inner=open(x)?Math.min(c.halfWidth,w-.1):0;
        return range(0,1,6).map(t=>{const z=mix(w,inner,t);return [x,B.deckAt(m,x,z),side*z];});});
      mould.grid(T,side>0?rows:rows.slice().reverse(),()=>CANVAS);
    }
  }

  // Wall of boards that stands on a line along the boat, on both sides.
  function boards(T,out,points,tint,thick=.022){
    for(const side of [-1,1]){
      const face=z=>points.map(([x,w,low,high])=>[[x,low,side*(w+z)],[x,high,side*(w+z-.0)]]);
      const outer=face(thick/2),inner=face(-thick/2),cap=points.map(([x,w,,high])=>[[x,high,side*(w+thick/2)],[x,high,side*(w-thick/2)]]);
      out.grid(T,side>0?outer:outer.slice().reverse(),()=>tint);
      out.grid(T,side>0?inner.slice().reverse():inner,()=>tint);
      out.grid(T,side>0?cap:cap.slice().reverse(),()=>DEEP);
    }
  }

  function cabin(T,m,mould){
    const B=global.SailingBoats,D=x=>B.deckAt(m,x,0),c=m.cockpit,edge=x=>B.halfBeamAt(m,x);
    const width=x=>Math.min(edge(x)-.27,mix(.82,.56,clamp((x-ROOF_AFT)/(SIDE_NOSE-ROOF_AFT),0,1)));
    const height=x=>mix(.27,.17,clamp((x-ROOF_AFT)/(ROOF_NOSE-ROOF_AFT),0,1))*(1-clamp((x-ROOF_NOSE)/(SIDE_NOSE-ROOF_NOSE),0,1));
    const crown=x=>.15*clamp((SIDE_NOSE-x)/(SIDE_NOSE-ROOF_NOSE+.25),0,1);
    const base=x=>B.deckAt(m,x,width(x))-.004;
    const xs=[...range(ROOF_AFT,ROOF_NOSE,8),...range(ROOF_NOSE,SIDE_NOSE,4).slice(1)];
    boards(T,mould,xs.map(x=>[x,width(x),base(x),base(x)+Math.max(.012,height(x))]),VARNISH);
    // Arched roof under painted canvas, with a teak edge.
    const roof=(x,z)=>{const w=width(x),t=clamp(Math.abs(z)/w,0,1);return base(x)+height(x)+crown(x)*(1-t*t);};
    mould.grid(T,xs.map(x=>range(-1,1,12).map(f=>{const z=f*(width(x)+.016);return [x,roof(x,z)+.008,z];})),()=>CANVAS);
    // The after face, with the companionway doors.
    const w=width(ROOF_AFT),face=range(-1,1,16).map(f=>{const z=f*w;return [[ROOF_AFT,Math.max(c.floorY,B.hullBottom(m,ROOF_AFT,Math.abs(z)+.04)),z],[ROOF_AFT,roof(ROOF_AFT,z),z]];});
    mould.grid(T,face,p=>Math.abs(p[2])<.30?DEEP:VARNISH);
    m.folkCabin={width,roof,base,height};
    // Coamings round the well, fair into the cabin sides and low aft.
    const rail=range(c.x0,ROOF_AFT,14).map(x=>{
      const t=clamp((x-c.x0)/(ROOF_AFT-c.x0),0,1),z=mix(Math.min(c.halfWidth,edge(x)-.1),width(ROOF_AFT),t**5);
      return [x,z+.012,B.deckAt(m,x,z)-.01,B.deckAt(m,x,z)+mix(.085,.215,t*t)];
    });
    boards(T,mould,rail,VARNISH);
    mould.grid(T,[rail[0]].map(([x,z,low,high])=>x).map(x=>[[x,D(x)-.01,-rail[0][1]],[x,rail[0][3],-rail[0][1]]]).concat([[[c.x0,D(c.x0)-.01,rail[0][1]],[c.x0,rail[0][3],rail[0][1]]]]),()=>VARNISH);
  }

  // The well: sides down to the floor boards, a bench along each side.
  function well(T,m,mould){
    const B=global.SailingBoats,c=m.cockpit,z=x=>Math.min(c.halfWidth,B.halfBeamAt(m,x)-.1);
    // How wide the hull is inside at a height, so that the floor stays within the planks.
    const inside=(x,y,most)=>{let w=most;while(w>.05&&B.hullBottom(m,x,w+.04)>y)w-=.01;return w;};
    const low=x=>inside(x,c.floorY,z(x)-.03),sill=x=>Math.min(inside(x,m.deckY-.20,z(x)-.29),low(x));
    const xs=range(c.x0,c.x1,12),seat=m.deckY-.20;
    for(const side of [-1,1]){
      const wall=xs.map(x=>[[x,B.deckAt(m,x,z(x)),side*z(x)],[x,c.floorY,side*low(x)]]);
      mould.grid(T,side>0?wall:wall.slice().reverse(),()=>'#b9b4a2');
      const bench=xs.map(x=>[[x,seat,side*inside(x,seat,z(x)-.02)],[x,seat,side*sill(x)]]);
      mould.grid(T,side>0?bench:bench.slice().reverse(),()=>TEAK);
      const front=xs.map(x=>[[x,seat,side*sill(x)],[x,c.floorY,side*sill(x)]]);
      mould.grid(T,side>0?front:front.slice().reverse(),()=>VARNISH);
    }
    const floor=range(-1,1,10).map(f=>xs.map(x=>[x,c.floorY,f*low(x)]));
    mould.grid(T,floor,(p,j)=>j%2?'#8d6234':TEAK);
    for(const x of [c.x0,c.x1])mould.grid(T,[-1,1].map(f=>[[x,c.floorY,f*low(x)],[x,B.deckAt(m,x,z(x)),f*z(x)]]),()=>VARNISH);
  }

  function extrude(T,outline,depth){
    const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,bevelSize:.02,bevelThickness:.025,steps:1});
    g.translate(0,0,-depth/2);return g;
  }

  function hull(scene){
    const T=scene.T,m=scene.model,B=global.SailingBoats;
    // Bottom paint and boot stripe are level lines, so they are painted by height.
    const bands=document.createElement('canvas');bands.width=4;bands.height=512;const q=bands.getContext('2d'),row=y=>512*(1-(y+.8)/1.8);
    q.fillStyle='#ffffff';q.fillRect(0,0,4,512);q.fillStyle='#c4453a';q.fillRect(0,row(.02),4,512);q.fillStyle=BOOT;q.fillRect(0,row(.075),4,row(.02)-row(.075));
    const level=new T.CanvasTexture(bands);level.colorSpace=T.SRGBColorSpace;level.anisotropy=4;
    const paint=new T.MeshStandardMaterial({map:level,vertexColors:true,roughness:.42,envMapIntensity:.4,side:T.DoubleSide});
    const shell=scene.mesh(planking(T,m),paint,scene.hull);shell.name='folkboat-planking';shell.castShadow=shell.receiveShadow=true;
    scene.hullMesh=shell;
    const mould=soup();deck(T,m,mould);cabin(T,m,mould);well(T,m,mould);
    const moulding=scene.mesh(mould.build(T),new T.MeshStandardMaterial({vertexColors:true,roughness:.55,envMapIntensity:.3,side:T.DoubleSide}),scene.hull);
    moulding.name='folkboat-deck';moulding.castShadow=moulding.receiveShadow=true;scene.cabin=moulding;
    // The long keel: wood down to the ballast, and the iron along its bottom.
    const under=range(3.12,-2.20,26).map(x=>[x,B.hullBottom(m,x,0)+.05]);
    const post=[[-3.35,0],[HEEL.x,HEEL.y]];
    const keel=scene.mesh(extrude(T,[...KEEL.slice(1),...under,...post],.11),
      scene.mat(ANTIFOUL,{roughness:.7}),scene.hull);
    keel.name='folkboat-keel';keel.castShadow=true;keel.userData.physicalDepth=1.2;scene.keel=keel;
    scene.deckMaterial=moulding.material;
  }

  // The rudder turns on the raked sternpost; the returned pivot is what turns.
  function rudder(scene){
    const T=scene.T,hinge=new T.Group();hinge.position.set(HEEL.x,HEEL.y,0);hinge.rotation.z=Math.atan2(-RAKE.x,RAKE.y);scene.hull.add(hinge);
    const pivot=new T.Group();hinge.add(pivot);
    const under=BLADE.filter(p=>p[0]<1.6),top=BLADE.filter(p=>p[0]>=1.5);
    const part=(rows,color)=>{const blade=scene.mesh(extrude(T,[...rows.map(([l,w])=>[-w,l]),...rows.slice().reverse().map(([l])=>[0,l])],.03),scene.mat(color,{roughness:.45}),pivot);blade.castShadow=true;};
    part(under,ANTIFOUL);part(top,VARNISH);
    return pivot;
  }

  function rig(scene){
    const T=scene.T,m=scene.model,shape=m.folkCabin;
    // The tiller of ash, over the transom and into the well.
    const tiller=scene.racerTiller=new T.Group();tiller.position.set(TILLER.x,TILLER.y,0);scene.hull.add(tiller);
    const ash=scene.mat('#c29052',{roughness:.4});
    scene.cylinder([-.08,0,0],[.55,.085,0],.033,ash,tiller,.028).name='folkboat-tiller';
    scene.cylinder([.55,.085,0],[1.04,.12,0],.028,ash,tiller,.019);
    // She has no extension on it. The helm's hand goes to the end.
    scene.racerTillerExtension=new T.Object3D();
    scene.winches=[];
    // A wooden mast, round, bending as a whole with the sail.
    const spar=scene.sparMaterial=new T.MeshStandardMaterial({color:SPRUCE,roughness:.35,envMapIntensity:.5});
    const sides=10,foot=shape.roof(m.mastX,0)-.45,position=[],index=[];
    for(let j=0;j<=16;j++)for(let i=0;i<=sides;i++){
      const a=-i/sides*TAU,r=.057*mix(1,.6,Math.max(0,j/16-.5)*2);position.push(Math.cos(a)*r*1.1,j/16,Math.sin(a)*r);
      if(j<16&&i<sides){const p=j*(sides+1)+i,q=p+sides+1;index.push(p,q,p+1,p+1,q,q+1);}
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setIndex(index);geometry.computeVertexNormals();
    const mast=scene.mesh(geometry,spar,scene.hull);mast.name='folkboat-mast';mast.castShadow=true;mast.frustumCulled=false;
    scene.mast=[];scene.folk={mast,foot,sides,rest:geometry.attributes.position.array.slice()};
    // Jumper struts and their wires.
    scene.folk.jumpers=[-1,1].map(()=>scene.line([[0,0,0],[0,0,0],[0,0,0]],'#6b8189',scene.hull));
    scene.folk.struts=scene.line([[0,0,0],[0,0,0],[0,0,0]],'#8a6a44',scene.hull);
  }
  function sails(scene){
    scene.sailMesh.material.color.set('#f7f3e6');scene.jibMesh.material.color.set('#f7f3e6');
    scene.boom.material=scene.sparMaterial;scene.boom.scale.z=.6;
  }

  // Runs after the index has laid its lines; the rig of this boat is her own.
  function update(scene,s){
    const f=scene.folk,m=scene.model,V=scene.V,position=f.mast.geometry.attributes.position,rest=f.rest,D=m.deckY;
    const spar=y=>scene.foilerMastPoint(y,s),top=scene.rig.mastTop,hounds=D+6.5;
    for(let j=0,k=0;j<=16;j++){
      const where=spar(mix(f.foot,top,j/16));
      for(let i=0;i<=f.sides;i++,k++)position.setXYZ(k,where.x+rest[k*3],where.y,where.z+rest[k*3+2]);
    }
    position.needsUpdate=true;
    const strut=D+6.55,mid=spar(strut),reach=[-1,1].map(side=>mid.clone().add(V(.10,0,side*.45)));
    scene.updateLine(f.struts,[reach[0],mid,reach[1]]);
    for(let i=0;i<2;i++){
      const side=i?1:-1;
      // Shrouds to the chainplates just aft of the mast, up to where the forestay meets it.
      scene.updateLine(scene.shrouds[i],[V(m.mastX-.34,global.SailingBoats.deckAt(m,m.mastX-.34,.95),side*.95),spar(hounds),spar(hounds)]);
      scene.updateLine(f.jumpers[i],[spar(D+3.2),reach[i],spar(top-1)]);
    }
    scene.updateLine(scene.backstay,[V(-3.74,D+.10,-.30),spar(top),V(-3.74,D+.10,-.30)]);
    // Sheet from the boom end down to a horse on the deck aft of the well.
    const cloth=scene.clothView(false),cos=Math.cos(s.boom),sin=Math.sin(s.boom),z=scene.travellerZ||0,boomY=scene.rig.boomY;
    const hang=d=>cloth?cloth.boomAt(d,.07):V(m.mastX-cos*d,boomY-.07,sin*d),car=D+.19;
    scene.updateLine(scene.mainSheet,[hang(3.12),V(-2.10,m.cockpit.floorY+.30,z+.04),hang(3.28),V(-2.10,m.cockpit.floorY+.30,z-.04)]);
    scene.updateLine(scene.vang,[V(m.mastX-.08,car+.18,0),cloth?cloth.boomAt(.9,.05):V(m.mastX-cos*.9,boomY-.05,sin*.9)]);
    if(scene.jibSheets[0].visible){
      const clew=scene.jibFoilerPoint(1,0,s),lee=Math.sign(clew.z)||1;
      scene.jibSheets.forEach((line,i)=>{
        const side=i?1:-1,lead=V(.02,global.SailingBoats.deckAt(m,.02,.86)+.04,side*.86),end=V(m.cockpit.x1-.20,D+.20,side*(m.cockpit.halfWidth+.03));
        scene.updateLine(line,side===lee?[clew,clew.clone().lerp(lead,.5),lead,end]:[clew,V(m.mastX+.25,m.folkCabin.roof(m.mastX+.25,0)+.06,side*.2),V(.2,D+.44,side*.66),end]);
      });
    }
  }

  // Fixed gear, merged into the shared painted and metal fittings.
  function fittings(kit,metal,scene){
    const T=scene.T,m=scene.model,B=global.SailingBoats,D=m.deckY,shape=m.folkCabin,bow=m.hullSections.at(-1)[0],c=m.cockpit;
    const aft=transom(B.deckAt(m,-3.75,0)),xs=[aft,...range(-3.4,3.4,20),3.65,bow];
    const rim=x=>B.halfBeamAt(m,x),level=x=>B.deckAt(m,x,rim(x));
    for(const side of [-1,1]){
      // Rubbing strake round the sheer and the toe rail on top of it.
      kit.tube(xs.map(x=>[x,level(x)-.028,side*(rim(x)+.014)]),.017,DEEP,6);
      kit.tube(xs.map(x=>[x,level(x)+.018,side*Math.max(.01,rim(x)-.01)]),.014,TEAK,5);
      // Chainplates, and the jib lead on its short track.
      metal.box(m.mastX-.34,B.deckAt(m,m.mastX-.34,.95)+.03,side*.95,.05,.07,.012,STEEL);
      metal.rod([-.30,B.deckAt(m,-.30,.87)+.012,side*.87],[.35,B.deckAt(m,.35,.86)+.012,side*.86],.010,BLACK,5);
      kit.box(.02,B.deckAt(m,.02,.86)+.038,side*.86,.09,.04,.05,BLACK);
      // Two oval portholes in a bronze ring on each cabin side.
      for(const x of [-.62,.12]){
        const z=side*(shape.width(x)+.014),y=shape.base(x)+shape.height(x)*.55;
        kit.place(new T.CylinderGeometry(1,1,1,16),GLASS,x,y,z,Math.PI/2,0,0,.13,.008,.058);
        metal.place(new T.TorusGeometry(1,.09,5,20),BRONZE,x,y,z+side*.006,0,0,0,.135,.064,.06);
      }
      // Hand rail along the roof.
      const rail=range(-.85,.55,4).map(x=>[x,shape.roof(x,shape.width(x)*.8)+.055,side*shape.width(x)*.8]);
      kit.tube(rail,.014,TEAK,5);for(const [x,y,z] of rail)kit.rod([x,y-.05,z],[x,y,z],.012,TEAK,5);
    }
    const {pipe,plank,loft}=global.TackCraftKit,{cleat,discs}=global.TackBoatParts,{winch,block,eye,lifebuoy}=global.TackRigParts;
    // Sliding hatch on its two runners, washboards, and the knobs on the doors.
    const top=shape.roof(ROOF_AFT,0);
    plank(kit,ROOF_AFT+.30,shape.roof(ROOF_AFT+.30,0)+.032,0,.60,.042,.62,VARNISH,{e:.018,sides:20});
    for(const z of [-.34,.34])kit.rod([ROOF_AFT,shape.roof(ROOF_AFT,z)+.016,z],[ROOF_AFT+.82,shape.roof(ROOF_AFT+.82,z)+.016,z],.014,TEAK,6);
    for(const z of [-.12,.12])kit.box(ROOF_AFT+.04,shape.roof(ROOF_AFT+.04,z)+.062,z,.035,.016,.06,BRONZE);
    for(let k=1;k<=4;k++)kit.box(ROOF_AFT-.004,mix(c.floorY+.05,top,k/5),0,.006,.008,.56,DEEP);
    kit.box(ROOF_AFT-.006,(c.floorY+top)/2,0,.008,top-c.floorY-.05,.012,BRONZE);
    for(const z of [-.05,.05])metal.ball(ROOF_AFT-.02,top-.18,z,.016,.016,.016,BRONZE,8);
    // Forehatch with rounded corners, hinges and a handle.
    const hatch=B.deckAt(m,2.05,0);
    plank(kit,2.05,hatch+.025,0,.50,.055,.48,VARNISH,{e:.018,sides:20});
    plank(kit,2.05,hatch+.054,0,.40,.014,.38,CANVAS,{e:.006,sides:20});
    for(const z of [-.13,.13])metal.box(2.29,hatch+.058,z,.07,.012,.045,BRONZE);
    eye(metal,1.83,hatch+.06,0,BRONZE,{size:.04});
    // Stem head fitting, and the horse for the mainsheet.
    metal.box(bow-.10,B.deckAt(m,bow-.1,0)+.03,0,.18,.035,.06,BRONZE);
    metal.rod([-2.10,c.floorY+.28,-.55],[-2.10,c.floorY+.28,.55],.014,BRONZE,6);
    for(const z of [-.55,.55])metal.rod([-2.10,c.floorY,z],[-2.10,c.floorY+.28,z],.014,BRONZE,6);
    // The stem, a strip of oak down the front of the planks.
    kit.tube([3.12,3.45,3.68,bow].map(x=>[x+.012,B.hullBottom(m,x,0)-.01,0]),.022,DEEP,6);
    global.SailingBoatDetails.mark('berth',[kit],()=>{
      for(const {x} of m.cleats)for(const side of [-1,1]){
        const z=side*(rim(x)-.13),y=B.deckAt(m,x,z);
        cleat(metal,x,y,z,BRONZE,{size:1.15});
      }
    });
    // Fairleads in the toe rail forward and aft, and the straps of the rudder head.
    for(const side of [-1,1]){
      for(const x of [3.25,-3.55]){const z=side*Math.max(.03,rim(x)-.05);eye(metal,x,B.deckAt(m,x,z)+.012,z,BRONZE);}
      for(const y of [.22,.52])metal.box(transom(y)-.012,y,side*.06,.012,.05,.07,BRONZE,0,0,-.55);
    }
    // Round capping on the coamings, and a winch for each jib sheet on top.
    for(const side of [-1,1]){
      const sill=range(c.x0,ROOF_AFT,12).map(x=>{const t=clamp((x-c.x0)/(ROOF_AFT-c.x0),0,1),z=mix(Math.min(c.halfWidth,rim(x)-.1),shape.width(ROOF_AFT),t**5)+.012;
        return [x,B.deckAt(m,x,z-.012)+mix(.085,.215,t*t)+.004,side*z];});
      pipe(kit,sill,.021,TEAK,{steps:0,sides:6});
      const x=c.x1-.20,z=side*(c.halfWidth+.035),y=B.deckAt(m,x,z)+.125;
      plank(kit,x,y,z,.19,.03,.15,VARNISH,{sides:14});
      winch(metal,x,y+.015,z,.058,.10,BRONZE,{handle:side*2.4});
      // A block for the sheet on its track, and the jib car's eye.
      block(kit,.02,B.deckAt(m,.02,.86)+.092,side*.86,BLACK);
    }
    for(const z of [-.04,.04])block(kit,-2.10,c.floorY+.325,z,BLACK,{r:.038});
    // Compass in a brass ring beside the doors.
    const dial=(c.floorY+top)/2+.14;
    discs(metal,ROOF_AFT-.012,dial,.40,[[.082,BRONZE],[.064,'#e9e6da',.008],[.014,BLACK,.014]],{sides:16});
    kit.box(ROOF_AFT-.028,dial,.40,.004,.10,.012,'#b8342a',.6);
    // Mushroom ventilator, the boat hook lashed along the roof, and the mast's boot.
    const vy=shape.roof(.52,0);
    loft(metal,[[0,.055],[.05,.055],[.055,.105],[.085,.095],[.105,.04],[.106,.004]].map(([v,r])=>({x:.52,y:vy+v,a:r,b:r})),BRONZE,{sides:14,cap:false});
    const hook=range(-.75,.70,3).map(x=>[x,shape.roof(x,.36)+.035,-.36]);
    pipe(kit,hook,.017,'#c29052',{steps:0,sides:6});
    pipe(metal,[hook.at(-1),[.79,hook.at(-1)[1],-.36],[.81,hook.at(-1)[1],-.31],[.75,hook.at(-1)[1],-.30]],.008,BRONZE,{round:.03,sides:5,steps:3});
    for(const x of [-.5,.45])kit.box(x,shape.roof(x,.36)+.035,-.36,.035,.045,.07,DEEP);
    kit.place(new T.TorusGeometry(.066,.022,6,14),BLACK,m.mastX,shape.roof(m.mastX,0)+.012,0,Math.PI/2);
    for(const z of [-.14,.14])cleat(metal,m.mastX-.14,shape.roof(m.mastX-.14,z)+.008,z,BRONZE,{size:.8});
    // A horseshoe buoy on the after deck, and the tail of the sheet coiled below.
    lifebuoy(kit,-3.24,B.deckAt(m,-3.24,-.34)+.06,-.34,.17,'#e2571e',{open:1.5,turn:.75,rx:Math.PI/2});
    kit.coil(c.x0+.45,c.floorY+.02,.30,.12,'#cfc6ac',3);
    // The anchor lies on the foredeck.
    const anchor=new global.SailingBoatDetails.Kit(T),x=2.75,y=B.deckAt(m,x,0)+.035,iron='#8e979a';
    anchor.rod([x-.32,y,0],[x+.22,y,0],.014,iron);anchor.rod([x+.22,y,-.14],[x+.22,y,.14],.014,iron);anchor.rod([x-.30,y,-.17],[x-.30,y,.17],.016,iron);
    return {anchor,staff:[-3.78,D+.02,.34],flag:[.46,.33],vaneSize:.8,ropes:[['mainSheet',.010,'#cfc6ac'],['jibSheets',.009,'#cfc6ac'],['shrouds',.005,'#59666b'],['backstay',.004,'#59666b'],['forestay',.006,'#59666b']]};
  }

  global.TackFolkboat={hull,rudder,rig,sails,fittings,update};
})(globalThis);
