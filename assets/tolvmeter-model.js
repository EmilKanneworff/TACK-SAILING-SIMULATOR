/* 12 Metre above and below the water: a long narrow hull with low freeboard and
   long overhangs, a flush teak deck with one long working well, varnished
   skylights and coamings, a wheel, two pedestal grinders, and a tall rig with
   three pairs of spreaders. Shapes and colours follow photographs of Vim and
   other classic 12 Metres; what is not seen in them is estimated. What never
   moves is merged by material. */
(function(global){
  'use strict';
  const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  const PAINT='#dfe7ec',GOLD='#c9a54a',ANTIFOUL='#7e2e26',BOOT='#2b4668',VARNISH='#8f4a1e',DEEP='#5f2d10',
    TEAK='#c7a77a',TEAK_SEAM='#8d744f',BRONZE='#b08d52',STEEL='#c3cacc',SPAR='#e6e2d6',BLACK='#1b1e20',GLASS='#33525e';
  const WHEEL={x:-6.72,y:1.32,radius:.56},GRINDERS=[-4.6,-2.2],SPREADERS=[.30,.55,.77];

  // A plain triangle soup with colours, built from grids of points.
  function soup(){
    const position=[],color=[],index=[],uv=[];
    return {grid(T,rows,tint){
        const base=position.length/3,n=rows[0].length,c=new T.Color();
        rows.forEach((row,j)=>row.forEach((p,i)=>{position.push(...p);uv.push(.5,(p[1]+1.8)/3.6);c.set(tint(p,j,i));color.push(c.r,c.g,c.b);}));
        for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){const a=base+j*n+i,b=a+n;index.push(a,b,a+1,a+1,b,b+1);}
      },
      build(T){
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));
        g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
      }};
  }

  const stations=m=>{const a=m.hullSections[0][0],b=m.hullSections.at(-1)[0];return range(0,1,36).map(t=>mix(a,b,.5*t+.25*(1-Math.cos(Math.PI*t))));};

  // The shell: rounded sections from the sheer down to the middle, and the
  // narrow transom at the end of the counter.
  function shell(T,m){
    const B=global.SailingBoats,out=soup(),xs=stations(m);
    const half=x=>Math.max(.008,B.halfBeamAt(m,x));
    const section=(x,side)=>range(0,1,16).map(t=>{const r=1-t**1.8,z=r*half(x);return [x,B.hullBottom(m,x,z),side*z];});
    for(const side of [-1,1]){
      const rows=xs.map(x=>[[x,B.deckAt(m,x,half(x)),side*half(x)],...section(x,side)]);
      out.grid(T,side>0?rows:rows.slice().reverse(),()=>'#ffffff');
    }
    const aft=xs[0],w=half(aft);
    out.grid(T,range(-1,1,10).map(f=>[[aft,B.hullBottom(m,aft,Math.abs(f)*w),f*w],[aft,B.deckAt(m,aft,f*w),f*w]]),()=>'#ffffff');
    return out.build(T);
  }

  // Red bottom, blue boot top and the pale blue-grey topsides, painted by height.
  function paint(T){
    const canvas=document.createElement('canvas');canvas.width=4;canvas.height=1024;
    const q=canvas.getContext('2d'),row=y=>1024*(1-(y+1.8)/3.6);
    q.fillStyle=PAINT;q.fillRect(0,0,4,1024);
    q.fillStyle=ANTIFOUL;q.fillRect(0,row(.04),4,1024);
    q.fillStyle=BOOT;q.fillRect(0,row(.13),4,row(.04)-row(.13));
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    return new T.MeshStandardMaterial({map,roughness:.28,metalness:.04,envMapIntensity:.55,side:T.DoubleSide});
  }

  // Teak laid fore and aft, with the long well cut out.
  function deck(T,m,mould){
    const B=global.SailingBoats,c=m.cockpit,bow=m.hullSections.at(-1)[0],aft=m.hullSections[0][0];
    const xs=[...range(aft,c.x0-.001,4),c.x0,...range(c.x0+.3,c.x1-.3,6),c.x1,c.x1+.001,...range(c.x1+.4,bow,11)];
    const half=x=>Math.max(.008,B.halfBeamAt(m,x)),open=x=>x>=c.x0&&x<=c.x1,planks=9;
    for(const side of [-1,1])for(let k=0;k<planks;k++){
      const rows=xs.map(x=>{const w=half(x),inner=open(x)?Math.min(c.halfWidth,w-.12):0;
        return [mix(inner,w,k/planks),mix(inner,w,(k+.9)/planks),mix(inner,w,(k+1)/planks)].map(z=>[x,B.deckAt(m,x,z),side*z]);});
      const turned=rows.map(r=>[r[0],r[1]]),seam=rows.map(r=>[r[1],r[2]]);
      const order=list=>side>0?list.slice().reverse():list;
      const wood=new T.Color(TEAK).multiplyScalar(1-.045*((k*5)%3));
      mould.grid(T,order(turned),()=>wood);mould.grid(T,order(seam),()=>TEAK_SEAM);
    }
  }

  // The well: varnished sides, a teak floor and two bulkheads. Towards the
  // stern the hull rises, and the floor stays inside its planking.
  function well(T,m,mould){
    const B=global.SailingBoats,c=m.cockpit,z=x=>Math.min(c.halfWidth,Math.max(.02,B.halfBeamAt(m,x)-.12)),xs=range(c.x0,c.x1,12);
    const low=x=>{let w=z(x)-.05;while(w>.05&&B.hullBottom(m,x,w+.05)>c.floorY-.03)w-=.02;return w;};
    for(const side of [-1,1]){
      const wall=xs.map(x=>[[x,B.deckAt(m,x,z(x)),side*z(x)],[x,c.floorY,side*low(x)]]);
      mould.grid(T,side>0?wall:wall.slice().reverse(),()=>VARNISH);
    }
    mould.grid(T,range(-1,1,12).map(f=>xs.map(x=>[x,c.floorY,f*low(x)])),(p,j)=>j%2?TEAK_SEAM:TEAK);
    for(const x of [c.x0,c.x1])mould.grid(T,[-1,1].map(f=>[[x,c.floorY,f*low(x)],[x,B.deckAt(m,x,z(x)),f*z(x)]]),()=>DEEP);
  }

  function extrude(T,outline,depth){
    const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,bevelSize:.05,bevelThickness:.05,steps:1});
    g.translate(0,0,-depth/2);return g;
  }

  function hull(scene){
    const T=scene.T,m=scene.model,B=global.SailingBoats;
    const skin=scene.mesh(shell(T,m),paint(T),scene.hull);skin.name='tolv-hull';skin.castShadow=skin.receiveShadow=true;
    scene.hullMesh=skin;
    const mould=soup();deck(T,m,mould);well(T,m,mould);
    const moulding=scene.mesh(mould.build(T),new T.MeshStandardMaterial({vertexColors:true,roughness:.6,envMapIntensity:.3,side:T.DoubleSide}),scene.hull);
    moulding.name='tolv-deck';moulding.castShadow=moulding.receiveShadow=true;scene.cabin=moulding;
    scene.deckMaterial=moulding.material;
    // The long keel with the lead along its foot.
    const under=range(3.4,-4.5,20).map(x=>[x,B.hullBottom(m,x,0)+.10]);
    const keel=scene.mesh(extrude(T,[[3.4,-1.45],[2.2,-2.05],[1.2,-2.66],[-2.6,-2.70],[-4.45,-1.0],...under.slice().reverse()],.20),
      scene.mat(ANTIFOUL,{roughness:.6}),scene.hull);
    keel.name='tolv-keel';keel.castShadow=true;keel.userData.physicalDepth=2.7;scene.keel=keel;
    const lead=scene.mesh(new T.SphereGeometry(1,16,8),keel.material,scene.hull);
    lead.scale.set(2.3,.36,.34);lead.position.set(-.6,-2.34,0);lead.castShadow=true;lead.name='tolv-lead';
  }

  // The rudder hangs behind the keel; the returned pivot is what turns.
  function rudder(scene){
    const T=scene.T,hinge=new T.Group();hinge.position.set(scene.model.rudderX,0,0);scene.hull.add(hinge);
    const pivot=new T.Group();hinge.add(pivot);
    const blade=scene.mesh(extrude(T,[[.30,-.30],[-.35,-.40],[-.85,-1.55],[-.70,-2.35],[-.20,-2.45],[.30,-1.0]],.07),
      scene.mat(ANTIFOUL,{roughness:.5}),pivot);
    blade.castShadow=true;return pivot;
  }

  function rig(scene){
    const T=scene.T,m=scene.model,B=global.SailingBoats;
    // The wheel on its pedestal. It turns about the boat's length.
    const wheel=scene.helmWheel=new T.Group();wheel.position.set(WHEEL.x,WHEEL.y,0);wheel.userData.radius=WHEEL.radius;scene.hull.add(wheel);
    const wood=scene.mat(VARNISH,{roughness:.3});
    const rim=scene.mesh(new T.TorusGeometry(WHEEL.radius,.032,6,24),wood,wheel);rim.rotation.y=Math.PI/2;rim.castShadow=true;
    for(let i=0;i<8;i++){const a=i*TAU/8;scene.cylinder([0,0,0],[0,Math.cos(a)*(WHEEL.radius+.10),Math.sin(a)*(WHEEL.radius+.10)],.018,wood,wheel);}
    scene.cylinder([WHEEL.x+.03,m.cockpit.floorY,0],[WHEEL.x+.03,WHEEL.y,0],.075,scene.mat(BRONZE,{metalness:.7,roughness:.35}),scene.hull);
    scene.winches=[];
    // A tall mast, tapering above the hounds and bending with the sail.
    const spar=scene.sparMaterial=new T.MeshStandardMaterial({color:SPAR,roughness:.35,metalness:.25,envMapIntensity:.5});
    const sides=8,rows=16,foot=m.cockpit.floorY,position=[],index=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=sides;i++){
      const a=-i/sides*TAU,r=.16*mix(1,.45,Math.max(0,j/rows-.5)*2);position.push(Math.cos(a)*r*1.25,j/rows,Math.sin(a)*r);
      if(j<rows&&i<sides){const p=j*(sides+1)+i,q=p+sides+1;index.push(p,q,p+1,p+1,q,q+1);}
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setIndex(index);geometry.computeVertexNormals();
    const mast=scene.mesh(geometry,spar,scene.hull);mast.name='tolv-mast';mast.castShadow=true;mast.frustumCulled=false;
    scene.mast=[];
    scene.tolv={mast,foot,sides,rows,rest:geometry.attributes.position.array.slice(),
      spreaders:SPREADERS.map(()=>scene.line([[0,0,0],[0,0,0],[0,0,0]],'#cfcabc',scene.hull)),
      shrouds:[-1,1].map(()=>scene.line(Array.from({length:5},()=>[0,0,0]),'#6b8189',scene.hull))};
  }
  function sails(scene){
    scene.sailMesh.material.color.set('#f6f2e8');scene.jibMesh.material.color.set('#f6f2e8');
    scene.boom.material=scene.sparMaterial;
    // Thicker than the cruiser's. Its length is the scale along y and stays.
    scene.boom.scale.x*=1.6;scene.boom.scale.z*=1.6;
  }

  // Runs after the index has laid its lines; the rig of this boat is her own.
  function update(scene,s){
    const f=scene.tolv,m=scene.model,V=scene.V,position=f.mast.geometry.attributes.position,rest=f.rest,D=m.deckY,B=global.SailingBoats;
    const spar=y=>scene.foilerMastPoint(y,s),top=scene.rig.mastTop,hounds=m.jibHeadY;
    for(let j=0,k=0;j<=f.rows;j++){
      const where=spar(mix(f.foot,top,j/f.rows));
      for(let i=0;i<=f.sides;i++,k++)position.setXYZ(k,where.x+rest[k*3],where.y,where.z+rest[k*3+2]);
    }
    position.needsUpdate=true;
    const tips=SPREADERS.map((share,n)=>{
      const mid=spar(share*top),reach=[1.25,1.0,.72][n];
      const ends=[-1,1].map(side=>mid.clone().add(V(-.22,0,side*reach)));
      scene.updateLine(f.spreaders[n],[ends[0],mid,ends[1]]);return ends;
    });
    for(let i=0;i<2;i++){
      const side=i?1:-1,x=m.mastX-.55,z=side*(B.halfBeamAt(m,x)-.08),plate=V(x,B.deckAt(m,x,z),z);
      // Cap shrouds over the spreader ends to the hounds, and a lower one.
      scene.updateLine(scene.shrouds[i],[V(x+.35,plate.y,z),spar(SPREADERS[0]*top),spar(SPREADERS[0]*top)]);
      scene.updateLine(f.shrouds[i],[plate,tips[0][i],tips[1][i],tips[2][i],spar(hounds)]);
    }
    const stern=m.hullSections[0][0]+.35;
    scene.updateLine(scene.backstay,[V(stern,D+.12,0),spar(top),V(stern,D+.12,0)]);
    // Main sheet from the boom to a car on the deck abaft the wheel.
    const cloth=scene.clothView(false),cos=Math.cos(s.boom),sin=Math.sin(s.boom),boomY=scene.rig.boomY,car=clamp(scene.travellerZ||0,-.8,.8);
    const reach=scene.rig.boomLength,hang=d=>cloth?cloth.boomAt(d,.14):V(m.mastX-cos*d,boomY-.14,sin*d),base=V(-8.45,D+.14,car);
    scene.updateLine(scene.mainSheet,[hang(reach-.5),base.clone().add(V(0,0,.06)),hang(reach-.2),base.clone().add(V(0,0,-.06))]);
    scene.updateLine(scene.vang,[V(m.mastX-.2,D+.10,0),cloth?cloth.boomAt(2.2,.10):V(m.mastX-cos*2.2,boomY-.10,sin*2.2)]);
    if(scene.jibSheets[0].visible){
      const clew=scene.jibFoilerPoint(1,0,s),lee=Math.sign(clew.z)||1;
      scene.jibSheets.forEach((line,i)=>{
        const side=i?1:-1,at=x=>side*(B.halfBeamAt(m,x)-.18),lead=V(-1.6,B.deckAt(m,-1.6,at(-1.6))+.08,at(-1.6)),end=V(GRINDERS[1],D+.22,side*(m.cockpit.halfWidth+.14));
        scene.updateLine(line,side===lee?[clew,clew.clone().lerp(lead,.5),lead,end]:[clew,V(m.mastX+.5,D+.55,side*.35),V(m.mastX-.6,D+.45,at(m.mastX-.6)),end]);
      });
    }
  }

  // Fixed gear, merged into the shared painted and metal fittings.
  function fittings(kit,metal,scene){
    const T=scene.T,m=scene.model,B=global.SailingBoats,D=m.deckY,c=m.cockpit,bow=m.hullSections.at(-1)[0],aft=m.hullSections[0][0];
    const {pipe,plank,loft}=global.TackCraftKit,{discs}=global.TackBoatParts,{winch,eye}=global.TackRigParts;
    const xs=stations(m),rim=x=>Math.max(.01,B.halfBeamAt(m,x)),level=x=>B.deckAt(m,x,rim(x));
    for(const side of [-1,1]){
      // Low varnished toe rail, rounded over, and the gold cove line under it.
      pipe(kit,xs.map(x=>[x,level(x)+.040,side*Math.max(.01,rim(x)-.035)]),.042,VARNISH,{steps:0,sides:5,caps:false});
      for(let i=1;i<xs.length-2;i++){const [a,b]=[xs[i],xs[i+1]],p=(x,v)=>[x,level(x)-.15+v,side*(rim(x)+.008)],q=[p(a,-.013),p(b,-.013),p(b,.013),p(a,.013)];
        kit.quad(...(side>0?q:q.reverse()),GOLD);}
      // Coaming round the well.
      const sill=range(c.x0,c.x1,16).map(x=>{const z=Math.min(c.halfWidth,rim(x)-.12)+.04;return [x,B.deckAt(m,x,z)+.07,side*z];});
      pipe(kit,sill,.055,VARNISH,{steps:0,sides:5});
      // Winches on the side deck by the grinders, and on the after deck.
      for(const [x,size] of [[-5.2,.15],[-3.4,.17],[-1.4,.14],[-7.9,.11]]){
        const z=side*Math.min(c.halfWidth+.24,rim(x)-.2),y=B.deckAt(m,x,z);
        winch(metal,x,y,z,size*.92,.24,BRONZE,{handle:size>.16?side*2.3:undefined,sides:8});
      }
      // Chainplates.
      metal.box(m.mastX-.55,level(m.mastX-.55)+.04,side*(rim(m.mastX-.55)-.08),.3,.08,.03,STEEL);
    }
    kit.box(aft+.02,level(aft)+.04,0,.06,.07,rim(aft)*2,VARNISH);
    // Coffee grinders: a pedestal in the well with a handle at each side.
    for(const x of GRINDERS){
      metal.rod([x,c.floorY,0],[x,D+.28,0],.09,BRONZE,10,.07);
      metal.rod([x,D+.32,-.34],[x,D+.32,.34],.035,STEEL,6);
      for(const z of [-.34,.34]){const up=z>0?.17:-.17;metal.rod([x,D+.32,z],[x+up*.5,D+.32+up,z],.028,STEEL,6);metal.rod([x+up*.5,D+.32+up,z-.09],[x+up*.5,D+.32+up,z+.09],.033,BLACK,6);}
    }
    // Skylights and hatches: varnished boxes with glass under bars.
    for(const [x,long,wide] of [[3.1,1.1,.72],[5.0,.7,.6],[.55,.55,.8],[-9.0,.6,.55]]){
      const y=B.deckAt(m,x,0);
      plank(kit,x,y+.09,0,long,.19,wide,VARNISH,{p:8,e:.035,sides:10});kit.box(x,y+.19,0,long-.14,.025,wide-.14,GLASS);
      for(const z of [-.14,0,.14])metal.box(x,y+.208,z,long-.12,.012,.016,BRONZE);
    }
    // Stem head, tack fitting, and the pole lying along the fore deck.
    metal.box(bow-.25,level(bow-.25)+.05,0,.4,.07,.12,BRONZE);
    metal.box(m.jibTackX,B.deckAt(m,m.jibTackX,0)+.05,0,.22,.09,.12,STEEL);
    // Sheet track for the main, abaft the wheel.
    metal.rod([-8.45,D+.11,-.85],[-8.45,D+.11,.85],.03,BRONZE,6);
    global.SailingBoatDetails.mark('berth',[kit],()=>{
      for(const {x} of m.cleats)for(const side of [-1,1]){
        const z=side*Math.max(.1,rim(x)-.2),y=B.deckAt(m,x,z);
        metal.rod([x-.08,y,z],[x-.08,y+.08,z],.022,BRONZE,5);metal.rod([x+.08,y,z],[x+.08,y+.08,z],.022,BRONZE,5);
        metal.rod([x-.2,y+.09,z],[x+.2,y+.09,z],.028,BRONZE,6);
      }
    });
    const on=(x,z)=>B.deckAt(m,x,z);
    // Two cowl vents by the mast, turned to catch the air.
    for(const side of [-1,1]){
      const x=m.mastX-1.5,z=side*.55,y=on(x,z);
      pipe(kit,[[x,y,z],[x,y+.30,z],[x+.20,y+.34,z]],.085,'#eceae2',{round:.14,sides:7,caps:false,steps:3});
      kit.place(new T.TorusGeometry(.092,.018,5,14),BRONZE,x+.21,y+.342,z,0,Math.PI/2,0);
      kit.place(new T.CircleGeometry(.08,12),'#9c2f22',x+.205,y+.342,z,0,Math.PI/2,0);
      // Halyard winches by the mast, sheet leads on their tracks and a fairlead aft.
      winch(metal,m.mastX-.55,on(m.mastX-.55,side*.34),side*.34,.085,.17,BRONZE,{sides:8});
      const track=side*(rim(-.9)-.22);
      metal.box(-1.6,on(-1.6,track)+.022,track,2.0,.025,.05,BRONZE);
      metal.box(-1.6,on(-1.6,track)+.065,track,.20,.06,.09,BRONZE);
      eye(metal,aft+.55,level(aft+.55)+.01,side*(rim(aft+.55)-.14),BRONZE,{size:.09,wire:.018});
    }
    // The binnacle before the wheel: a varnished column with the compass under its dome.
    const bx=WHEEL.x+.55;
    loft(kit,[[0,.17],[.10,.13],[.90,.12],[.98,.17],[1.06,.17]].map(([v,r])=>({x:bx,y:c.floorY+v*.86,a:r,b:r})),VARNISH,{sides:12});
    metal.ball(bx,c.floorY+.92,0,.13,.085,.13,BRONZE,8);
    discs(metal,bx,c.floorY+1.006,0,[[.075,'#e9e6da'],[.012,BLACK,.004]],{axis:'y',way:1,sides:10});
    // The companionway's sliding hatch at the fore end of the well.
    const hx=c.x1+.55;plank(kit,hx,on(hx,0)+.07,0,.85,.14,.80,VARNISH,{p:6,e:.05,sides:12});
    plank(kit,hx-.06,on(hx,0)+.155,0,.62,.05,.62,DEEP,{p:6,e:.02,sides:12});
    // The spinnaker pole along the deck in its chocks, and the collar at the mast.
    const px=[m.mastX+.6,m.mastX+4.4],py=x=>on(x,.42)+.11;
    metal.rod([px[0],py(px[0]),.42],[px[1],py(px[1]),.42],.05,SPAR,8);
    for(const x of px){metal.rod([x-.09,py(x),.42],[x+.09,py(x),.42],.062,BRONZE,8);kit.box(x,py(x)-.075,.42,.09,.07,.16,VARNISH);}
    kit.place(new T.TorusGeometry(.21,.045,4,12),BLACK,m.mastX,on(m.mastX,0)+.03,0,Math.PI/2,0,0,1.2,1,1);
    // The anchor is stowed on the fore deck.
    const anchor=new global.SailingBoatDetails.Kit(T),x=7.0,y=B.deckAt(m,x,0)+.06,iron='#59636a';
    anchor.rod([x-.55,y,0],[x+.4,y,0],.028,iron);anchor.rod([x+.4,y,-.26],[x+.4,y,.26],.028,iron);anchor.rod([x-.5,y,-.3],[x-.5,y,.3],.03,iron);
    return {anchor,staff:[aft+.15,D+.1,0],flag:[1.2,.75],vaneSize:1.3,ropes:[['mainSheet',.020,'#e4dcc4'],['jibSheets',.020,'#e4dcc4'],['shrouds',.012,'#59666b'],['backstay',.008,'#59666b'],['forestay',.014,'#59666b']]};
  }

  global.TackTolvMeter={hull,rudder,rig,sails,fittings,update};
  Object.assign(global.TackBoatViews??={},{'12metre':global.TackTolvMeter});
})(globalThis);
