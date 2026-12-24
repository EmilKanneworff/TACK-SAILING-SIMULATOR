/* The Laser's hull, deck and fixed gear. Under the gunwale every point lies on
   the measured surface the water works on (boats.js, lines). Deck, cockpit and
   fittings follow the class's own deck diagram and photographs of real boats. */
(function(global){
  'use strict';
  const WHITE='#f3f4f0',DECK='#eef0eb',BLACK='#1b2023',STEEL='#c3ccce',GREY='#8e979a',ROPE='#e6e8e4';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const boats=()=>global.SailingBoats,range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  // The transom leans aft from the bottom to the top, and the edge of the deck
  // stands out over it and over the stem.
  const RAKE=.045,LIP={stern:-2.0516,bow:2.1784,corner:.045,high:.024,round:.018};
  const ACROSS=[0,.25,.5,.75,1];

  // Triangles collected in groups. A group gets smooth normals of its own, so
  // two groups that meet make a sharp edge.
  class Mesh{
    constructor(shade){this.shade=shade;this.position=[];this.normal=[];this.index=[];}
    grid(T,rows,flip=false){
      const n=rows[0].length,index=[];
      for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){
        const a=i*n+j,b=a+n;
        index.push(...flip?[a,a+1,b,a+1,b+1,b]:[a,b,a+1,a+1,b,b+1]);
      }
      this.add(T,rows.flat(),index);
    }
    // A flat or nearly flat outline, given in the plane it is cut from, with
    // its face the way it should point.
    sheet(T,points,plane,facing){
      const faces=T.ShapeUtils.triangulateShape(plane.map(p=>new T.Vector2(...p)),[]),area=new T.Vector3();
      for(const [a,b,c] of faces){
        const [p,q,r]=[a,b,c].map(i=>new T.Vector3(...points[i]));area.add(q.sub(p).cross(r.sub(p)));
      }
      const flip=area.dot(new T.Vector3(...facing))<0;
      this.add(T,points,faces.flatMap(([a,b,c])=>flip?[a,c,b]:[a,b,c]));
    }
    add(T,points,index){
      const g=new T.BufferGeometry(),base=this.position.length/3;
      g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setIndex(index);g.computeVertexNormals();
      for(const v of g.attributes.position.array)this.position.push(v);
      for(const v of g.attributes.normal.array)this.normal.push(v);
      for(const i of index)this.index.push(base+i);
    }
    build(T,name){
      const g=new T.BufferGeometry(),uv=[];
      for(let i=0;i<this.position.length;i+=3)uv.push(this.position[i],this.position[i+2]);
      g.setAttribute('position',new T.Float32BufferAttribute(this.position,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(this.index);
      if(this.shade){
        const color=[];
        for(let i=0;i<this.position.length;i+=3){const c=this.shade(...this.position.slice(i,i+3));color.push(c,c,c);}
        g.setAttribute('color',new T.Float32BufferAttribute(color,3));
      }
      g.name=name;g.userData.sharedGraphics=true;return g;
    }
  }

  function stations(m){
    const from=m.hullSections[0][0],to=m.hullSections.at(-1)[0],xs=[from,-1.90,-1.80];
    // One of the frames stands where the boat is widest.
    const [widest]=m.hullSections.reduce((a,b)=>b[1]>a[1]?b:a),first=widest-.145*Math.floor((widest+1.70)/.145);
    for(let x=first;x<1.56;x+=.145)xs.push(x);
    return xs.concat([1.60,1.68,1.74,1.79,1.82,1.845,1.87,1.90,1.94,1.98,2.02,2.055,2.09,to]);
  }
  // Half beam at the corner under the gunwale, carried on over the transom.
  function cornerAt(m,x){
    const x0=m.hullSections[0][0],B=boats();
    return x<x0?m.hullSections[0][1]-(B.halfBeamAt(m,x0+.1)-m.hullSections[0][1])*(x0-x)/.1:B.halfBeamAt(m,Math.min(x,m.hullSections.at(-1)[0]));
  }
  const cornerY=(m,x)=>boats().deckAt(m,x)-m.gunwale;
  // Underside of the gunwale. Across the transom it follows the crowned deck.
  const underY=(m,x,z)=>x>m.hullSections[0][0]?cornerY(m,x):boats().deckAt(m,x,z)-m.gunwale;
  // One frame from keel to corner, with the points closest where it bends most.
  function frame(m,x,count){
    const B=boats(),w=B.halfBeamAt(m,x),n=96,line=range(n+1,i=>[i/n*w,B.hullBottom(m,x,i/n*w)]),sum=[0];
    let last=0;
    for(let i=1;i<=n;i++){
      const dz=line[i][0]-line[i-1][0],dy=line[i][1]-line[i-1][1],angle=Math.atan2(dy,dz);
      sum.push(sum[i-1]+Math.hypot(dz,dy)+.26*Math.abs(angle-last));last=angle;
    }
    return range(count,k=>{
      const at=sum[n]*k/(count-1);let i=1;while(i<n&&sum[i]<at)i++;
      const t=(at-sum[i-1])/Math.max(1e-9,sum[i]-sum[i-1]);
      return [mix(line[i-1][0],line[i][0],t),mix(line[i-1][1],line[i][1],t)];
    });
  }

  // Outer edge of the deck seen from above: across the transom, round its
  // corner, along the side and round the bow. [x, z, inward x, inward z]
  function gunwale(m,breaks){
    const over=m.gunwaleOverhang,side=x=>cornerAt(m,x)+over,r=LIP.corner,line=[];
    const slopeAft=(side(LIP.stern+r+.1)-side(LIP.stern+r))/.1,turn=Math.PI/2+Math.atan(slopeAft);
    const cz=side(LIP.stern+r)-r;
    for(const t of ACROSS)line.push([LIP.stern,t*cz,1,0]);
    for(let i=1;i<=5;i++){const a=turn*i/5;line.push([LIP.stern+r-r*Math.cos(a),cz+r*Math.sin(a),Math.cos(a),-Math.sin(a)]);}
    // The bow is a part of a circle that the two sides touch.
    const xb=2.06,k=(side(xb+.02)-side(xb-.02))/.04,q=Math.hypot(1,k),c=side(xb)-k*xb;
    const R=(c+k*LIP.bow)/(q+k),cx=LIP.bow-R,from=Math.atan2(1,-k);
    const xs=[...new Set([...stations(m).filter(x=>x>LIP.stern+r+.05&&x<xb-.01),...breaks,xb])].sort((a,b)=>a-b);
    for(const x of xs){
      // Along the cockpit straight in, so the deck keeps the same stations.
      const turned=smooth((x-.6)/.9)+smooth((-1.3-x)/.5),slope=(side(x+.02)-side(x-.02))/.04*turned,l=Math.hypot(1,slope);
      line.push([x,side(x),slope/l,-1/l]);
    }
    for(let i=0;i<=6;i++){const a=from*(1-i/6);line.push([cx+R*Math.cos(a),i===6?0:R*Math.sin(a),-Math.cos(a),-Math.sin(a)]);}
    return line;
  }
  const deckY=(m,x,z)=>boats().deckAt(m,x,z);
  // The recess in front of the well is a soft dish round the daggerboard slot.
  function shelfY(m,x,z){
    const B=boats(),half=B.cockpitHalfAt(m,x),edge=deckY(m,x,half),deep=Math.max(0,edge-B.cockpitFloorAt(m,x));
    return edge-deep*smooth((half-Math.abs(z))/(1.25*deep+.012));
  }

  // Less of the sky reaches the bottom of the well and the back of the recess.
  const shadeOf=m=>(x,y,z)=>{
    const deep=clamp((deckY(m,x,z)-y)/(deckY(m,x,0)-m.cockpit.floorY),0,1);
    return 1-.30*deep*(1-.35*smooth((m.cockpit.halfWidth-Math.abs(z))/.24));
  };

  let shape;
  function shapes(T,m){
    if(shape)return shape;
    const B=boats(),c=m.cockpit,r=c.radius,hull=new Mesh(),deck=new Mesh(shadeOf(m)),mirror=rows=>rows.map(row=>[...row.slice(1).reverse().map(([x,y,z])=>[x,y,-z]),...row]);
    const both=(mesh,rows,flip)=>{mesh.grid(T,rows,flip);mesh.grid(T,rows.map(row=>row.map(([x,y,z])=>[x,y,-z])),!flip);};

    // The shell, from corner to corner under the keel.
    const xs=stations(m),x0=xs[0],keel=B.hullBottom(m,x0,0),top=cornerY(m,x0);
    const lean=(x,y)=>x-RAKE*clamp((y-keel)/(top-keel),0,1)*(1-smooth((x-x0)/.42));
    hull.grid(T,mirror(xs.map(x=>frame(m,x,13).map(([z,y])=>[lean(x,y),y,z]))));
    const end=frame(m,x0,13),arch=ACROSS.slice(1,-1).map(t=>t*end.at(-1)[0]),under=z=>[z,underY(m,x0,z)];
    const outline=[...end.slice(1).reverse().map(([z,y])=>[-z,y]),...end,...arch.slice().reverse().map(under),under(0),...arch.map(z=>under(-z))];
    hull.sheet(T,outline.map(([z,y])=>[x0-RAKE*(y-keel)/(top-keel),y,z]),outline,[-1,0,0]);

    // The gunwale: the deck moulding turned down over the edge of the hull.
    const arc=range(5,i=>c.minX+r-r*Math.cos(Math.PI/2*i/4)),nose=.03,tip=range(4,i=>c.noseX-nose+nose*Math.sin(Math.PI/2*i/3));
    const well=[...arc,...range(5,i=>mix(c.minX+r,c.maxX,(i+1)/6)),c.maxX],shelf=[c.maxX,...range(4,i=>mix(c.maxX,c.noseX-nose,(i+1)/5)),...tip];
    const edge=gunwale(m,[...well,...shelf]),last=m.hullSections.at(-1)[0],inset=LIP.round+.002;
    const lip=edge.map(([x,z,ix,iz])=>{
      const inX=clamp(x,x0-RAKE,last),y=underY(m,x,z),at=(d,h)=>[x+ix*d,h,z+iz*d];
      const inZ=Math.min(z,cornerAt(m,inX)),under=[inX,underY(m,inX,inZ),inZ];
      const deckAt=at(inset,0);deckAt[1]=deckY(m,deckAt[0],deckAt[2]);
      return [under,at(.003,y),at(0,y+.005),at(0,y+LIP.high),at(inset*.134,mix(y+LIP.high,deckAt[1],.5)),at(inset*.5,mix(y+LIP.high,deckAt[1],.866)),deckAt];
    });
    both(hull,lip,false);

    // The deck, one row of points across for every point along its edge.
    const wide=B.cockpitHalfAt(m,c.minX),aft=[],fore=[];
    const outer=lip.slice(ACROSS.length-1).map(row=>row.at(-1));
    const across=(x,from,zo)=>ACROSS.map(t=>{const z=mix(from,zo,t);return [x,deckY(m,x,z),z];});
    for(const [x,,zo] of outer){
      const inner=Math.min(wide,zo*.6),beside=across(x,B.cockpitHalfAt(m,x),zo);beside[4]=[x,deckY(m,x,zo),zo];
      if(x<c.minX+1e-6){const row=across(x,Math.abs(x-c.minX)<1e-6?wide:inner,zo);aft.push([[x,deckY(m,x,0),0],[x,deckY(m,x,row[0][2]/2),row[0][2]/2],...row]);}
      if(x>c.minX-1e-6)fore.push(beside);
    }
    deck.grid(T,mirror(aft),true);both(deck,fore,true);

    // Rounded edge, walls and floor of the well.
    const rim=[[c.minX,0,1,0],[c.minX,wide/2,1,0],...arc.map((x,i)=>{const a=Math.PI/2*i/4;return [x,wide+r*Math.sin(a),Math.cos(a),-Math.sin(a)];}),...well.slice(5).map(x=>[x,c.halfWidth,0,-1])];
    const R=.012,F=.028,wall=rim.map(([x,z,ix,iz])=>{
      const y=deckY(m,x,z),at=(d,h)=>[x+ix*d,h,Math.max(0,z+iz*d)];
      return [at(0,y),at(R*.5,y-R*.134),at(R,y-R),at(R+.016,c.floorY+F),at(R+.016+F*.29,c.floorY+F*.29),at(R+.016+F,c.floorY)];
    });
    both(deck,wall,false);
    const floor=[...wall.map(row=>row.at(-1)),[c.maxX,c.floorY,0]];
    deck.sheet(T,[...floor.map(([x,y,z])=>[x,y,-z]),...floor.slice(1,-1).reverse()],[...floor.map(([x,,z])=>[x,-z]),...floor.slice(1,-1).reverse().map(([x,,z])=>[x,z])],[0,1,0]);
    // The shelf and the front wall under it.
    const DISH=[0,.08,.17,.28,.42,.7,1],dish=shelf.map(x=>{const half=B.cockpitHalfAt(m,x);return DISH.map(d=>{const z=half*(1-d);return [x,shelfY(m,x,z),z];});});
    both(deck,dish,false);
    const front=[...dish[0].slice().reverse(),...wall.at(-1).slice(1),[c.maxX,c.floorY,0]];
    for(const side of [-1,1])deck.sheet(T,front.map(([x,y,z])=>[x,y,side*z]),front.map(([,y,z])=>[side*z,y]),[-1,0,0]);
    return shape={hull:hull.build(T,'laser-hull'),deck:deck.build(T,'laser-deck')};
  }

  function lettering(scene,material){
    const T=scene.T,m=scene.model,B=boats(),canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
    const q=canvas.getContext('2d');q.fillStyle='#fff';q.fillRect(0,0,512,128);q.fillStyle='#1d2b38';q.font='900 132px "Arial Black", Arial, sans-serif';q.textBaseline='middle';q.textAlign='center';q.fillText('Laser',256,68,496);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const position=[],uv=[],index=[],n=8,rows=4,from=1.08,to=1.41,low=.150,high=.232;
    // The place on the topside at a given height.
    const side=(x,y)=>{let a=0,b=B.halfBeamAt(m,x);for(let i=0;i<22;i++){const z=(a+b)/2;if(B.hullBottom(m,x,z)<y)a=z;else b=z;}return b;};
    for(const s of [-1,1]){
      const base=position.length/3;
      for(let i=0;i<=n;i++)for(let j=0;j<=rows;j++){
        const x=mix(from,to,i/n),y=mix(low,high,j/rows)+.055*(x-from);
        position.push(x,y-.001,s*(side(x,y)+.0025));uv.push(s>0?i/n:1-i/n,j/rows);
      }
      for(let i=0;i<n;i++)for(let j=0;j<rows;j++){const a=base+i*(rows+1)+j,b=a+rows+1;index.push(...s>0?[a,b,a+1,a+1,b,b+1]:[a,a+1,b,a+1,b+1,b]);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
    const paint=material.clone();paint.map=map;paint.polygonOffset=true;paint.polygonOffsetFactor=-2;paint.polygonOffsetUnits=-2;paint.name='Laser lettering';
    return new T.Mesh(g,paint);
  }

  function build(scene){
    const T=scene.T,{hull,deck}=shapes(T,scene.model),group=new T.Group();group.name='Laser · Hull';
    const gelcoat=new T.MeshPhysicalMaterial({color:WHITE,roughness:.32,clearcoat:.55,clearcoatRoughness:.22,envMapIntensity:.52});
    scene.hullMesh=new T.Mesh(hull,gelcoat);scene.hullMesh.name='laser-shell';
    const name=lettering(scene,gelcoat);name.name='laser-name';group.add(scene.hullMesh,name);
    scene.deckMaterial=new T.MeshStandardMaterial({color:DECK,roughness:.57,envMapIntensity:.45,vertexColors:true,bumpMap:scene.detailTexture('deck'),bumpScale:.0016});
    const moulding=new T.Mesh(deck,scene.deckMaterial);moulding.name='laser-deck';
    for(const mesh of [scene.hullMesh,moulding])mesh.castShadow=mesh.receiveShadow=true;
    scene.hull.add(group,moulding);scene.laserHullSurfaces=group.children;
    // Where the moving gear is made fast.
    const c=scene.model.cockpit,x=c.maxX+.05;
    scene.sheetFoot=scene.V(x,shelfY(scene.model,x,0)+.066,0);
    scene.travelerX=LIP.stern+.262;scene.travelerHalfWidth=.49;
    scene.boardHead=.292;
  }

  // Everything screwed to the boat, merged with the other deck gear.
  function fittings(kit,metal,scene){
    const T=scene.T,m=scene.model,c=m.cockpit,at=(x,z,h=0)=>[x,deckY(m,x,z)+h,z],wellZ=c.halfWidth-.012;
    // Eye for the painter at the stem.
    kit.box(...at(1.852,0,.006),.085,.012,.032,BLACK);kit.place(new T.TorusGeometry(.016,.0042,6,14,Math.PI),BLACK,...at(1.852,0,.010),0,0,0);
    // Mast step, and the plate with turning blocks right behind it.
    const mast=deckY(m,m.mastX,0);
    kit.place(new T.TorusGeometry(.041,.0075,6,20),DECK,m.mastX,mast+.002,0,Math.PI/2);
    kit.drum(m.mastX,mast+.001,0,.040,.004,BLACK,.040,20);
    kit.box(...at(.872,0,.004),.044,.008,.090,BLACK);
    for(const z of [-.026,.026]){kit.place(new T.CylinderGeometry(.017,.017,.014,12),BLACK,...at(.872,z,.026),Math.PI/2);metal.rod([.872,deckY(m,.872,z)+.026,z-.010],[.872,deckY(m,.872,z)+.026,z+.010],.005,STEEL);}
    // Two cam cleats for downhaul and outhaul, with the lines led to them.
    kit.box(...at(.432,0,.005),.075,.010,.120,BLACK);
    for(const z of [-.032,.032]){
      kit.box(...at(.432,z,.020),.050,.022,.038,BLACK);kit.box(...at(.432,z,.033),.040,.006,.026,z<0?'#b8352c':'#2b62a3');
      const a=at(.872,z*.8,.043),b=at(.444,z,.030);kit.rod(a,b,.0026,z<0?'#c9493d':'#2f6fa8',5);
      // The tails lie loose on deck beside the recess.
      kit.tube([b,...range(12,i=>{const x=.40-.50*i/11;return at(x,Math.sign(z)*(boats().cockpitHalfAt(m,x)+.034+.012*Math.sin(i*.9)),.004);})],.0026,z<0?'#c9493d':'#2f6fa8',5);
    }
    // Slot for the daggerboard, open right through the boat.
    const slot=(y,color,normal)=>{const xs=range(7,i=>mix(.028,.362,i/6));for(let i=0;i<6;i++){
      const [a,b]=[xs[i],xs[i+1]],w=q=>.021*Math.sqrt(1-Math.max(0,Math.abs(q-.195)/.167)**6)+.002;
      const p=[[a,y(a),-w(a)],[a,y(a),w(a)],[b,y(b),w(b)],[b,y(b),-w(b)]];kit.quad(...normal>0?p:p.reverse(),color);
    }};
    slot(x=>shelfY(m,x,0)+.0016,'#22282a',1);slot(x=>boats().hullBottom(m,x,0)-.0016,'#22282a',-1);
    // Base of the mainsheet block and the pad under it.
    kit.box(scene.sheetFoot.x,scene.sheetFoot.y-.062,0,.075,.010,.052,BLACK);
    metal.rod([scene.sheetFoot.x,scene.sheetFoot.y-.058,0],[scene.sheetFoot.x,scene.sheetFoot.y-.030,0],.008,STEEL);
    // Flat hand rails on short brackets along both sides of the well.
    for(const side of [-1,1]){
      const y=x=>deckY(m,x,wellZ)-.030,z=side*(wellZ-.019);
      for(let i=0;i<4;i++){
        const a=mix(-1.165,-.235,i/4),b=mix(-1.165,-.235,(i+1)/4),middle=(a+b)/2;
        kit.box(middle,y(middle),z,b-a+.001,.024,.013,GREY,side*-.12,0,Math.atan2(y(b)-y(a),b-a));kit.box(middle,y(middle),side*(wellZ-.006),.030,.018,.020,GREY);
      }
    }
    // One strap from the front wall to two eyes in the aft wall.
    const strap=[[-.150,shelfY(m,-.150,0)+.003],[-.186,.205],[-.225,.192],[-.72,.200],[-1.150,.182],[-1.185,.176]];
    for(let i=1;i<strap.length;i++){
      const [xa,ya]=strap[i-1],[xb,yb]=strap[i],w=.034;
      kit.quad([xa,ya,-w],[xa,ya,w],[xb,yb,w],[xb,yb,-w],BLACK);kit.quad([xa,ya-.005,w],[xa,ya-.005,-w],[xb,yb-.005,-w],[xb,yb-.005,w],BLACK);
      for(const z of [-w,w])kit.quad(...z<0?[[xa,ya,z],[xb,yb,z],[xb,yb-.005,z],[xa,ya-.005,z]]:[[xa,ya-.005,z],[xb,yb-.005,z],[xb,yb,z],[xa,ya,z]],BLACK);
    }
    const rope=(points,r=.0032,color=ROPE)=>kit.tube(points,r,color,5);
    for(const z of [-.045,.045]){rope([[-1.183,.174,z*.5],[-1.224,.172,z]]);metal.box(-1.223,.172,z,.008,.030,.018,STEEL);}
    // Self-bailer at the aft end of the well, and its wedge under the bottom.
    metal.box(-1.115,c.floorY+.003,0,.115,.006,.052,STEEL);kit.box(-1.10,c.floorY+.008,0,.060,.006,.030,'#8b9396');
    const under=boats().hullBottom(m,-1.12,0);metal.box(-1.12,under-.001,0,.12,.006,.052,STEEL,0,0,.02);metal.box(-1.165,under-.010,0,.040,.016,.040,STEEL,0,0,.25);
    // Fairleads, the cleat behind the cockpit and the traveller between them.
    const tx=scene.travelerX,tz=scene.travelerHalfWidth,cleat=at(-1.315,0,.013);
    for(const side of [-1,1]){
      kit.box(...at(tx,side*tz,.004),.050,.008,.020,BLACK,side*-.10,side*.12);
      kit.place(new T.TorusGeometry(.0095,.0042,6,12),BLACK,...at(tx,side*tz,.014),0,Math.PI/2);
      rope([at(tx,side*tz,.014),at(-1.55,side*.225,.009),[cleat[0]-.03,cleat[1]+.004,side*.004]]);
    }
    kit.box(cleat[0],cleat[1]-.006,0,.090,.012,.024,BLACK);kit.box(cleat[0],cleat[1]+.007,.007,.080,.014,.006,BLACK);kit.box(cleat[0],cleat[1]+.007,-.007,.080,.014,.006,BLACK);
    rope([[cleat[0]+.04,cleat[1]+.004,0],at(-1.268,.03,.006),at(-1.285,.11,.006),at(-1.35,.13,.006)]);
    // Gudgeons, drain plug and the strap's lashing on the transom.
    const back=y=>-1.967-RAKE*clamp(y/.18,0,1);
    for(const y of [.172,.045]){
      kit.box(back(y)-.003,y,0,.008,y>.1?.032:.072,y>.1?.110:.022,BLACK);
      kit.box((back(y)+m.rudderX)/2,y,0,back(y)-m.rudderX+.010,.012,.026,BLACK);kit.drum(m.rudderX,y,0,.0125,.020,BLACK,.0125,12);
    }
    metal.rod([m.rudderX,.030,0],[m.rudderX,.186,0],.0045,STEEL,8);
    kit.place(new T.CylinderGeometry(.021,.021,.010,16),BLACK,back(.038)-.004,.038,.205,0,0,Math.PI/2);
    kit.box(back(.038)-.010,.038,.205,.008,.007,.026,BLACK);
  }

  // Rudder head: two cheeks round the blade, cut away under the edge of the
  // deck so the tiller can pass forward above it.
  function rudderHead(scene,bottom){
    const T=scene.T,y0=scene.rudder.position.y,p=new T.Shape(),low=bottom-y0,line=[[-.014,-.075],[-.014,low+.05],[-.030,low],[-.135,low+.012],[-.150,low+.07],[-.132,-.02],[-.122,.088],[-.108,.098],[-.034,.098],[-.026,.090],[-.026,.040],[-.034,.022],[-.034,-.062]];
    p.moveTo(...line[0]);for(const q of line.slice(1))p.lineTo(...q);p.closePath();
    const g=new T.ExtrudeGeometry(p,{depth:.036,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.004,bevelThickness:.004});g.translate(0,0,-.018);g.type='LaserRudderHead';
    const mesh=scene.mesh(g,scene.mat('#8f989b',{roughness:.46,metalness:.45}),scene.rudder);mesh.castShadow=true;mesh.name='rudder-head';return mesh;
  }

  global.TackLaser={build,fittings,rudderHead,shelfY,deckY};
})(globalThis);
