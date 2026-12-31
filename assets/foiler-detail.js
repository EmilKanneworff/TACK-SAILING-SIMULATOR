/* The two foiling boats as drawn: rounded hulls, crew trenches, streamlined
   beams, and a crew that stands or sits where the work is. The physics keeps its
   own hull stations and crew masses in boats.js; nothing here feeds back to it.
   Below the design waterline the shell is the physical hull. Above it the shell
   is only ever fuller, so the water mask always stays inside the drawn skin. */
(function(global){
  'use strict';
  const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  const CARBON='#16232b',DARK='#0f181d',FLOOR='#28373d',STEEL='#c3ccce',RED='#c93b30';

  // Lowest point of the topsides, just above the waterline each boat rests at.
  const LOOKS={ac72:{base:.13,full:.55,bow:.10,stern:.05},ac75:{base:-.30,full:.62,bow:.10,stern:.05}};
  const shapes=new Map();
  function shapeOf(m){
    if(shapes.has(m.id))return shapes.get(m.id);
    const look=LOOKS[m.id],line=global.SailingBoats.fairLine(m.hullSections,144),deck=m.deckY,power=m.chinePower;
    const stern=line[0][0],bow=line.at(-1)[0],step=(bow-stern)/144;
    const beam=x=>{const t=clamp((x-stern)/step,0,143.999),i=Math.floor(t);return mix(line[i][1],line[i+1][1],t-i);};
    const full=(m.hullBeam||m.beam)*.25,keel=x=>{const u=x/(m.length*.52),w=beam(x);return deck-(m.hullDepth-m.rocker*u*u)*(.58+.42*Math.min(1,w/full));};
    // Where the bow gets narrow the physical keel turns up in a corner. The
    // drawn forefoot leaves the same point in one curve and meets the stem.
    let knee=bow;while(knee>0&&beam(knee)<full)knee-=.02;
    const low=keel(knee),rise=keel(bow)-low,foot=x=>x<=knee?keel(x):Math.min(keel(x),low+rise*((x-knee)/(bow-knee))**1.5);
    // Half breadth of the drawn skin at height y.
    const half=(x,y)=>{
      const bottom=foot(x),w=beam(x);if(y<=bottom)return 0;
      const r=(clamp(1-(deck-y)/(deck-bottom),0,1))**(1/power),base=Math.max(look.base,bottom);
      if(y<=base)return w*r;
      const t=(y-base)/(deck-base),r0=(clamp(1-(deck-base)/(deck-bottom),0,1))**(1/power);
      const round=1-(1-r0)*(1-Math.min(1,t/look.full))**2.4,lip=clamp((deck-y)/.12,0,1);
      return w*Math.max(r,mix(r,round,smooth(0,.3,t)))+.045*Math.min(1,w/.3)*smooth(.2,.7,t)*Math.sqrt(1-(1-lip)**2);
    };
    const section=x=>{
      const bottom=foot(x),base=Math.max(look.base,bottom),side=[];
      const r0=(clamp(1-(deck-base)/(deck-bottom),0,1))**(1/power);
      for(let i=0;i<=6;i++)side.push(bottom+(deck-bottom)*(r0*i/6)**power);
      for(const t of [.035,.11,.22,.37,.56,.80])side.push(mix(base,deck,t));
      for(const d of [.075,.030,.007,0])side.push(Math.max(side.at(-1),deck-d));
      const at=side.map(y=>[y,half(x,y)]);
      return at.slice().reverse().map(([y,z])=>[x,y,-z]).concat(at.slice(1).map(([y,z])=>[x,y,z]));
    };
    const shape={stern,bow,deck,beam,foot,half,section,look,knee};shapes.set(m.id,shape);return shape;
  }

  // Rows of points become one smooth surface. A closed row meets itself.
  function skin(T,rows,{closed=false,flip=false}={}){
    const n=rows[0].length,index=[],g=new T.BufferGeometry();
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<(closed?n:n-1);i++){
      const a=j*n+i,b=a+n,c=j*n+(i+1)%n,d=c+n;
      if(flip)index.push(a,c,b,c,d,b);else index.push(a,b,c,c,b,d);
    }
    g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));g.setIndex(index);g.computeVertexNormals();return g;
  }
  function hullGeometry(T,m){
    const s=shapeOf(m),xs=range(s.stern,s.bow-2.4,28).concat(range(s.bow-2.4,s.bow,12).slice(1)),rows=xs.map(s.section);
    // Rounded edges at the stem and the transom, then a flat cap behind them.
    const nose=(row,sign,reach,lift)=>range(.25,1.45,3).map(a=>row.map(([x,y,z])=>[x+sign*reach*Math.sin(a),y+(s.deck-y)*lift*(1-Math.cos(a)),z*(sign>0?Math.cos(a):1-.10*(1-Math.cos(a)))]));
    rows.unshift(...nose(rows[0],-1,s.look.stern,.05).reverse());rows.push(...nose(rows.at(-1),1,s.look.bow,.30));
    const g=skin(T,rows),n=rows[0].length,p=[...g.attributes.position.array],normal=[...g.attributes.normal.array],index=[...g.index.array];
    for(const [row,sign] of [[rows[0],-1],[rows.at(-1),1]]){
      const base=p.length/3;p.push(row[0][0],s.deck,0);normal.push(sign,0,0);
      for(const q of row){p.push(...q);normal.push(sign,0,0);}
      for(let j=1;j<n;j++)index.push(...(sign>0?[base,base+j+1,base+j]:[base,base+j,base+j+1]));
    }
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index);return g;
  }
  // A strip that lies on the topsides, for lettering and painted lines.
  function decal(T,m,x0,x1,y0,y1,side,offset=0,columns=12){
    const s=shapeOf(m),rows=[],uv=[];
    for(const v of range(0,1,5)){rows.push(range(x0,x1,columns).map(x=>{const y=mix(y0,y1,v);return [x,y,offset+side*(s.half(x,y)+.012)];}));for(const u of range(0,1,columns))uv.push(side>0?u:1-u,v);}
    const g=skin(T,rows,{flip:side>0});g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return g;
  }
  function lettering(scene,text,x0,x1,y0,y1,offsets){
    const T=scene.T,canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;
    const q=canvas.getContext('2d');q.fillStyle='#f0f0e9';q.font='700 108px Arial';q.fillText(text,20,122,984);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const parts=offsets.flatMap(offset=>[-1,1].map(side=>decal(T,scene.model,x0,x1,y0,y1,side,offset))),position=[],uv=[],index=[];
    for(const g of parts){const base=position.length/3;position.push(...g.attributes.position.array);uv.push(...g.attributes.uv.array);index.push(...[...g.index.array].map(i=>i+base));g.dispose();}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    const mesh=scene.mesh(g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),scene.hull);mesh.name='hull-lettering';return mesh;
  }
  function deckGeometry(scene,holes){
    const T=scene.T,s=shapeOf(scene.model),xs=range(s.stern-s.look.stern,s.bow+s.look.bow*.9,96),shape=new T.Shape();
    const w=x=>x>s.bow?s.beam(s.bow)*Math.sqrt(Math.max(0,1-((x-s.bow)/s.look.bow)**2)):s.beam(Math.max(s.stern,x));
    xs.forEach((x,i)=>shape[i?'lineTo':'moveTo'](x,w(x)));xs.slice().reverse().forEach(x=>shape.lineTo(x,-w(x)));shape.closePath();
    shape.holes.push(...holes);const g=new T.ShapeGeometry(shape,12);g.rotateX(-Math.PI/2);return g;
  }
  // The rim of an opening as points with outward normals in the deck plane.
  function rimOf(path){
    let p=path.getPoints(5).map(q=>[q.x,q.y]);if(Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<1e-6)p.pop();
    p=p.filter((q,i)=>i===0||Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1])>1e-5);
    // Long straight sides need points of their own for the height to vary along.
    p=p.flatMap((q,i)=>{const r=p[(i+1)%p.length],n=Math.max(1,Math.round(Math.hypot(r[0]-q[0],r[1]-q[1])/.65));return range(0,1,n).slice(0,-1).map(t=>[mix(q[0],r[0],t),mix(q[1],r[1],t)]);});
    let area=0;p.forEach((q,i)=>{const r=p[(i+1)%p.length];area+=q[0]*r[1]-r[0]*q[1];});if(area<0)p.reverse();
    return p.map((q,i)=>{const a=p[(i+p.length-1)%p.length],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);return {x:q[0],z:q[1],nx:dz/l,nz:-dx/l};});
  }
  const RIM=[[0,-.02],[0,.60],[.06,.90],[.22,1],[.46,.86],[.76,.40],[1,-.03]];
  function coaming(kit,rim,deck,height,width,color,offset=0){
    const rows=RIM.map(([u,v])=>rim.map(p=>{const w=width(p),h=height(p);return [p.x+p.nx*w*u,deck+(v<0?v*.6:h*v),offset+p.z+p.nz*w*u];}));
    kit.add(skin(kit.T,rows,{closed:true,flip:true}),color);
  }
  // Walls and floor under an opening. inset(p) moves the foot of the wall in.
  function well(kit,rim,deck,floor,inset,offset=0){
    const T=kit.T,rows=[0,.5,1].map(t=>rim.map(p=>{const q=inset(p);return [mix(p.x,q[0],t),mix(deck,floor,t),offset+mix(p.z,q[1],t)];}));
    kit.add(skin(T,rows,{closed:true}),'#1b2930');
    const g=new T.ShapeGeometry(new T.Shape(rim.map(p=>{const q=inset(p);return new T.Vector2(q[0],-q[1]);})));g.rotateX(-Math.PI/2);
    kit.place(g,FLOOR,0,floor,offset);
  }
  // Faired spar: an oval section carried along z or x.
  function spar(kit,stations,color,axis='z',power=1,sides=12){
    const rows=stations.map(({at,x,y,chord,height})=>range(0,TAU,sides).slice(0,-1).map(a=>{
      const c=Math.cos(a),s=Math.sin(a),u=x+chord*.5*Math.sign(c)*Math.abs(c)**power,v=y+height*.5*Math.sign(s)*Math.abs(s)**power;
      return axis==='z'?[u,v,at]:[at,v,u];
    }));
    kit.add(skin(kit.T,rows,{closed:true,flip:axis==='z'}),color);
  }
  function structure(scene,kit){
    const T=scene.T,mesh=kit.build(new T.MeshPhysicalMaterial({vertexColors:true,roughness:.36,metalness:.16,clearcoat:.35,clearcoatRoughness:.3,envMapIntensity:.55}));
    mesh.name='foiler-structure';scene.hull.add(mesh);return mesh;
  }

  // A low rail along the edge of a deck, from x0 to x1.
  function toeRail(kit,s,x0,x1,offset){
    for(const side of [-1,1])global.TackCraftKit.pipe(kit,range(x0,x1,14).map(x=>[x,s.deck+.022,offset+side*Math.max(0,s.beam(x)-.055)]),.018,'#46565d',{steps:0,sides:5,caps:false});
  }
  // Eyes in the deck, each on a small plate.
  function padeyes(kit,list,y){
    for(const [x,z] of list){kit.box(x,y+.008,z,.13,.014,.09,DARK);global.TackCraftKit.dRing(kit,[x,y+.015,z],[0,1,0],[1,0,0],STEEL,.04);}
  }
  // A hydraulic ram between two points: barrel, rod and both eyes.
  function ram(kit,a,b,r){
    const m=a.map((v,k)=>mix(v,b[k],.6));
    kit.rod(a,m,r,'#202b31',8);kit.rod(m,b,r*.55,STEEL,6);
    for(const p of [a,b])kit.box(p[0],p[1],p[2],r*2.6,r*2.6,r*2.6,DARK);
  }
  function monohullGear(kit,s){
    const K=global.TackCraftKit,deck=s.deck,{x0,x1,z0,floor}=TRENCH;
    toeRail(kit,s,s.stern+.3,s.bow-.5,0);
    // Seams between the deck panels, outside the trenches.
    for(const x of [x0-.75,x1+.45,1.55,4.15,6.6])kit.box(x,deck+.004,0,.035,.006,s.beam(x)*2-.16,'#0c1418');
    for(const side of [-1,1]){
      K.winch(kit,1.95,deck,side*.88,.085);K.winch(kit,-8.05,deck,side*.55,.075);
      K.deckHatch(kit,.75,deck,side*1.55,.55,.40);K.deckHatch(kit,-8.35,deck,side*1.05,.50,.38);
      padeyes(kit,[-8.9,-7.6,-1.3,2.7,4.6,6.9].map(x=>[x,side*(s.beam(x)-.20)]),deck);
      // In the trench: hydraulic rams and lines along the inner wall, a
      // display on it and a block for each pair of feet to push against.
      const wall=side*(z0+.06);
      ram(kit,[x0+.5,.78,wall],[x0+1.45,.78,wall],.045);ram(kit,[x1-1.5,.70,wall],[x1-.55,.70,wall],.045);
      for(const [y,color] of [[.90,'#6fcfbc'],[.96,RED]])K.pipe(kit,[[x0+.3,y,wall],[x1-.35,y,wall]],.013,color,{steps:0,sides:5,caps:false});
      for(const x of [-4.55,-2.45]){K.soft(kit,x,1.10,wall,.26,.15,.05,DARK,{seg:3,r:.02});kit.box(x,1.10,wall+side*.028,.21,.10,.006,'#5fb9b4');}
      for(const x of [-6.0,-4.9,-3.8,-2.7])for(const q of [-1,1])K.soft(kit,x,floor+.04,side*1.2+q*.23,.10,.08,.18,DARK,{seg:3,r:.02,rx:0,rz:.45});
    }
    K.deckHatch(kit,6.0,deck,0,.60,.46);
    K.winch(kit,3.95,deck,0,.10);
  }
  function catamaranGear(kit,s,c,offsets,fore,aft){
    const K=global.TackCraftKit,deck=s.deck;
    for(const offset of offsets){
      const out=Math.sign(offset),half=offset*out;
      toeRail(kit,s,s.stern+.3,s.bow-.5,offset);
      for(const x of [-9.2,-7.9,3.6,6.7,9.3])kit.box(x,deck+.004,offset,.035,.006,Math.max(.1,s.beam(x)*2-.16),'#0c1418');
      K.deckHatch(kit,-8.5,deck,offset,.60,.42);K.deckHatch(kit,3.0,deck,offset,.56,.40);
      padeyes(kit,[-10.0,-7.6,4.3,9.0].map(x=>[x,offset+out*Math.max(0,s.beam(x)-.20)]),deck);
      K.winch(kit,fore+1.15,deck,offset-out*.18,.11);K.winch(kit,aft-.95,deck,offset,.095);
      // Saddles where the beams land on the hull, with their strap bolts.
      for(const x of [fore,aft]){
        K.pad(kit,x-.1,deck+.075,offset-out*.12,x===fore?2.0:1.5,.15,.90,CARBON,{p:3,sides:12});
        for(const q of [-.62,.62])for(const w of [-.30,.30])kit.drum(x-.1+q,deck+.14,offset-out*.12+w,.032,.035,STEEL,.026,6);
      }
      // In the cockpit: foot straps, rams and lines along the inboard wall.
      const wall=offset-out*(c.halfWidth-.045),y=c.floorY;
      for(let x=c.x0+.8;x<c.x1-.5;x+=1.25)K.pipe(kit,[[x,y+.02,offset-.22],[x,y+.09,offset-.10],[x,y+.09,offset+.10],[x,y+.02,offset+.22]],.022,'#10181c',{steps:0,sides:4,caps:false});
      ram(kit,[c.x0+.5,y+.45,wall],[c.x0+1.7,y+.45,wall],.05);ram(kit,[c.x1-1.8,y+.45,wall],[c.x1-.6,y+.45,wall],.05);
      for(const [h,color] of [[.62,'#d9e0d9'],[.69,RED]])K.pipe(kit,[[c.x0+.3,y+h,wall],[c.x1-.3,y+h,wall]],.014,color,{steps:0,sides:5,caps:false});
      for(const x of [-4.95,-2.55]){K.soft(kit,x,deck-.16,wall,.30,.17,.05,DARK,{seg:3,r:.02});kit.box(x,deck-.16,wall+out*.028,.24,.11,.006,'#5fb9b4');}
      // Rams that work the lifting boards, on the collar.
      ram(kit,[1.75,deck+.16,offset-.20],[1.05,deck+.33,offset-.20],.05);ram(kit,[1.75,deck+.16,offset+.20],[1.05,deck+.33,offset+.20],.05);
    }
    // The pod down the middle: seam bands, a hatch and an instrument box.
    for(const x of [-5.0,-2.6,-.2])K.pipe(kit,range(0,1,8).map(t=>{const a=t*Math.PI,f=Math.sqrt(Math.max(0,1-Math.abs(2*((x-aft+.42)/(fore+1.92-aft))-1)**3.2));return [x,deck+.22+Math.sin(a)*.252*mix(.55,1,f)*f,Math.cos(a)*.462*f];}),.014,'#46565d',{steps:0,sides:5,caps:false});
    K.soft(kit,-3.8,deck+.47,0,.55,.14,.34,'#202c31',{seg:3,r:.05});
    // Striker under the forward beam, with its two stays.
    kit.rod([fore,deck+.02,0],[fore,deck-.85,0],.045,CARBON,8);
    for(const side of [-1,1])kit.rod([fore,deck-.85,0],[fore,deck-.05,side*3.2],.012,STEEL,4);
  }

  // AC75: two trenches along the sides with the deck running between them.
  const TRENCH={x0:-7.15,x1:-1.95,z0:.70,z1:1.70,floor:.45,seat:1.01};
  function monohull(scene,paint,deckPaint){
    const T=scene.T,m=scene.model,s=shapeOf(m),deck=m.deckY,kit=new global.SailingBoatDetails.Kit(T),{x0,x1,z0,z1,floor,seat}=TRENCH;
    const shell=hullGeometry(T,m);scene.finishTopsides(shell,paint);
    scene.hullMesh=scene.mesh(shell,paint,scene.hull);scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;
    const paths=[-1,1].map(side=>scene.roundedPath(x0,x1,side>0?z0:-z1,side>0?z1:-z0,.24));
    // Shape y becomes -z once laid flat, and the two trenches mirror each other.
    const top=scene.mesh(deckGeometry(scene,paths),deckPaint,scene.hull);top.position.y=deck;top.castShadow=top.receiveShadow=true;
    paths.forEach((path,i)=>{
      const side=i?1:-1,rim=rimOf(path),out=p=>smooth(z0+.25,z1-.1,Math.abs(p.z)),fore=p=>smooth(x1-.25,x1,p.x);
      // The outer edge and the fore end carry the fairing that shelters the crew.
      const along=p=>Math.sqrt(Math.max(0,Math.sin(Math.PI*clamp((p.x-x0+.10)/(x1-x0+.6),0,1))));
      coaming(kit,rim,deck,p=>.035+Math.max(.25*out(p)*along(p),.20*fore(p)),p=>.07+Math.max(out(p)*Math.min(.40,s.beam(p.x)-z1-.12),.62*fore(p)*(1-out(p))),CARBON);
      well(kit,rim,deck,floor,p=>[mix((x0+x1)*.5,p.x,.985),Math.abs(p.z)>1.2?p.z-side*.20*(Math.abs(p.z)-1.2)/.5:p.z]);
      // A narrow beam to sit astride, so the feet stand on the floor either side.
      spar(kit,range(-7.0,-2.35,8).map((x,j)=>({at:x,x:side*1.2,y:(floor+seat-.13)*.5,chord:j%8?.21:.15,height:seat-.13-floor+.02})),'#0f1a20','x',.35,12);
    });
    // Low fairing between the trenches, from the sheet track to the mast.
    const spine=x=>smooth(-7.6,-5.4,x)*(1-smooth(1.4,2.7,x));
    kit.add(skin(T,range(-7.6,2.7,24).map(x=>range(-1,1,10).map(u=>[x,deck-.01+(.04+.20*smooth(-4,-.6,x))*spine(x)*(1-u*u)**.8,u*mix(.18,.52,spine(x))])),{flip:true}),'#1a2f38');
    monohullGear(kit,s);
    structure(scene,kit);
    lettering(scene,'TACK  /  75',-3.9,1.1,deck-.92,deck-.36,[0]);
    scene.deckMaterial=deckPaint;
  }

  // AC72: two slim hulls, wing-shaped beams and a pod down the middle.
  function catamaranHulls(scene,paint,deckPaint){
    const T=scene.T,m=scene.model,s=shapeOf(m),deck=m.deckY,c=scene.cockpitFor(),kit=new global.SailingBoatDetails.Kit(T);
    const shell=hullGeometry(T,m);scene.finishTopsides(shell,paint);
    const path=scene.roundedPath(c.x0,c.x1,-c.halfWidth,c.halfWidth,c.radius),flat=deckGeometry(scene,[path]),rim=rimOf(path);
    for(const [i,offset] of m.hullOffsets.entries()){
      const group=new T.Group();group.name=i?'hull_starboard':'hull_port';group.position.z=offset;group.userData.hullOffset=offset;scene.hull.add(group);
      const side=scene.mesh(shell,paint,group),top=scene.mesh(flat,deckPaint,group);side.name=group.name+'_shell';top.position.y=deck;
      side.castShadow=side.receiveShadow=top.castShadow=top.receiveShadow=true;
      coaming(kit,rim,deck,p=>.17+.20*smooth(c.x1-.7,c.x1,p.x),p=>Math.min(.17,s.beam(p.x)-c.halfWidth-.03)+.45*smooth(c.x1-.05,c.x1,p.x),RED,offset);
      well(kit,rim,deck,c.floorY,p=>[p.x,p.z],offset);
      kit.box((c.x0+c.x1)*.5,c.floorY+.012,offset,c.x1-c.x0-.5,.02,.20,DARK);
      scene.catHulls.push({group,shell:side,deck:top,offset});
    }
    scene.hullMesh=scene.catHulls[0].shell;
    const half=m.hullOffsets[1],[fore,aft]=m.crossbeamX||[2.35,-7.0];
    for(const x of [fore,aft]){
      const grow=x===fore?.75:.30,reach=half+.64;
      const at=z=>{const a=Math.abs(z),root=smooth(half-1.7,half-.35,a),end=Math.sqrt(Math.max(.0004,1-clamp((a-half+.05)/.69,0,1)**2));
        return {at:z,x:x-.12*root*(x===fore?1:.8),y:deck+.18-.05*root,chord:(.92+grow*root)*mix(.35,1,end),height:(.40+.06*root)*end};};
      const stops=[-1,1].flatMap(side=>range(half-1.8,reach,10).map(z=>side*z)).concat(range(-half+2.1,half-2.1,4)).sort((a,b)=>a-b);
      spar(kit,stops.map(at),CARBON);
      // Painted leading edge.
      kit.add(skin(T,stops.filter(z=>Math.abs(z)<half+.35).map(z=>{const b=at(z);return range(-.35,.85,4).map(a=>[b.x+(b.chord*.5+.006)*Math.cos(a),b.y+(b.height*.5+.006)*Math.sin(a),z]);}),{flip:true}),RED);
    }
    spar(kit,range(0,1,20).map(t=>{const x=mix(aft-.42,fore+1.5,t),f=Math.sqrt(Math.max(.0006,1-Math.abs(2*t-1)**3.2));return {at:x,x:0,y:deck+.22,chord:.92*f,height:.50*mix(.55,1,f)*f};}),CARBON,'x',.82);
    // Collars where the lifting boards pass through the deck.
    for(const z of m.hullOffsets)spar(kit,range(0,1,6).map(t=>({at:z+mix(-.34,.34,t),x:m.foilX??m.foilHingeX??.8,y:deck+.10,chord:1.35*Math.sqrt(Math.max(.02,1-(2*t-1)**4)),height:.30*Math.sqrt(Math.max(.02,1-(2*t-1)**4))})),'#3b474c','z',1,12);
    catamaranGear(kit,s,c,m.hullOffsets,fore,aft);
    structure(scene,kit);
    lettering(scene,'TACK  /  72',-3.9,1.9,deck-1.0,deck-.36,m.hullOffsets);
  }
  // Board or rudder blade with a rounded nose, a thin tail and a rounded head.
  function blade(T,chord,depth,thickness,nose){
    const outline=range(0,1,9).map(t=>{const u=1-(1-t)**2;return [u,.5*2.9*(.2969*Math.sqrt(u)-.126*u-.3516*u*u+.2843*u**3-.1015*u**4)/.30];});
    const ring=outline.map(([u,h])=>[.5-u,h]).concat(outline.slice(1,-1).reverse().map(([u,h])=>[.5-u,-h])),kit=new global.SailingBoatDetails.Kit(T);
    const rows=[0,.25,.5,.75].map(t=>[t*(depth-.3),1]).concat(range(0,1.45,6).map(a=>[depth-.3+.3*Math.sin(a),Math.cos(a)]));
    kit.add(skin(T,rows.map(([y,f])=>ring.map(([x,z])=>[(x*mix(.55,1,f)-(1-f)*.10)*chord,y,z*thickness*f])),{closed:true}),CARBON);
    const g=kit.build(null).geometry,color=g.attributes.color,p=g.attributes.position,red=new T.Color(nose);
    for(let i=0;i<p.count;i++)if(p.getX(i)>chord*.36)color.setXYZ(i,red.r,red.g,red.b);
    return g;
  }

  // ---- Crew ---------------------------------------------------------------
  // Drawn places on the AC72. Ten of them lie within half a metre of the
  // physical stations; the eleventh mass stays on the centreline in boats.js
  // while its sailor trims the wing from the starboard hull.
  const CAT_CREW=[
    ...[-2.08,-3.24,-3.66,-4.82].flatMap((x,i)=>[-1,1].map(side=>({role:'grind',x,z:side*6.15,facing:i%2?0:Math.PI,post:i<2?-2.66:-4.24}))),
    ...[-1,1].map(side=>({role:'helm',x:-5.62,z:side*6.15,facing:0})),
    {role:'trim',x:-6.17,z:6.27,facing:Math.PI/2}
  ];
  const CRANK={cat:{r:.17,inner:.20,outer:.31,y:1.96},mono:{r:.11,inner:.21,outer:.21,y:1.24}};
  const WHEEL={cat:{r:.30,ahead:.50,y:2.10},mono:{r:.20,ahead:.45,y:1.33}};
  // The boom of the AC75 is drawn this high: over the fairings round the
  // trenches, the handles and the wheels, and low enough for everybody to duck.
  const BOOM=1.76,BOOM_RADIUS=.11;
  function rig(scene){const r=scene.rig;r.luff-=BOOM-r.boomY;r.boomY=BOOM;}
  const TURNS=2;

  function wheel(scene,look,floor){
    const T=scene.T,{Kit}=global.SailingBoatDetails,kit=new Kit(T),post=new Kit(T),mount=new T.Group();
    kit.place(new T.TorusGeometry(look.r,.022,6,28),DARK,0,0,0,0,Math.PI/2,0);kit.place(new T.TorusGeometry(look.r-.012,.008,4,28),STEEL,-.012,0,0,0,Math.PI/2,0);
    for(let i=0;i<3;i++){const a=i*TAU/3;kit.rod([0,0,0],[0,look.r*Math.cos(a),look.r*Math.sin(a)],.011,STEEL,6);}
    global.TackCraftKit.soft(kit,0,0,0,.05,.09,.13,DARK,{seg:3,r:.02});kit.box(-.028,0,0,.006,.055,.09,'#5fb9b4');
    const down=floor-look.y;post.rod([.05,0,0],[.12,down,0],.035,DARK,9,.055);post.rod([0,0,0],[.07,0,0],.028,STEEL,8);
    const rim=kit.build(scene.crewGear),column=post.build(scene.crewGear);
    mount.add(rim,column);scene.hull.add(mount);return {rim,mount,look};
  }
  function crew(scene){
    const T=scene.T,m=scene.model,cat=scene.isCat,count=m.crewStations.length;
    scene.crewGear=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.45,envMapIntensity:.6});
    for(let i=0;i<count;i++){
      const at=m.crewStations[i],slot=cat?CAT_CREW[i]:{role:i>=count-2?'helm':'grind',x:at.x,z:Math.sign(at.z)*1.2,facing:0};
      scene.buildSailor();const person=scene.person;
      global.TackCraftKit.raceCrew(scene,person,{seated:!cat});
      person.torso.material.color.set(cat?(slot.role==='helm'?'#d8dad2':'#c74035'):slot.role==='helm'?'#d1653f':'#51b5aa');
      const member={group:scene.sailor,person,slot,centre:{x:at.x,y:at.y,z:at.z},body:null,grips:null,duck:0};
      if(slot.role==='helm'){
        scene.helmPerson??=person;member.helm=wheel(scene,WHEEL[cat?'cat':'mono'],cat?m.cockpitFloorY:TRENCH.floor);
        member.wheel=member.helm.rim;scene.acHelmWheels.push(member.wheel);
      }
      scene.foilingCrew.push(member);
    }
    if(cat){
      // Small winch on the inner coaming for the wing sheet.
      const kit=new global.SailingBoatDetails.Kit(T),t=CAT_CREW[10],z=t.z-.60;
      kit.drum(t.x,m.deckY+.17,z,.16,.08,DARK,.14,18);kit.drum(t.x,m.deckY+.27,z,.085,.15,STEEL,.10,18);kit.drum(t.x,m.deckY+.36,z,.11,.03,DARK,.11,18);
      const mesh=kit.build(scene.crewGear);mesh.name='wing-winch';scene.hull.add(mesh);
    }
    place(scene,{...global.SailingBoats.foilerCrewPositions({boatId:m.id})},{},0);
    for(const member of scene.foilingCrew)scene.posePerson(member.person,member.body);
    scene.drawCrewTogether(scene.foilingCrew.map(member=>member.person));
  }
  // One pedestal for each pair on the AC72, one for each grinder on the AC75.
  function pedestals(scene,metal){
    const T=scene.T,{Kit}=global.SailingBoatDetails,look=CRANK[scene.isCat?'cat':'mono'],list=[],floor=scene.isCat?scene.model.cockpitFloorY:.86;
    for(const member of scene.foilingCrew){
      if(member.slot.role!=='grind')continue;
      const {slot}=member,x=slot.post??slot.x+.43,shared=list.find(p=>p.x0===x&&p.z===slot.z);
      if(shared){member.crank=shared;continue;}
      const kit=new Kit(T),foot=new Kit(T),{r}=look,w=look.inner-.09,end=look.outer+.055;
      kit.rod([0,0,-w],[0,0,w],.024,STEEL,8);
      for(const side of [-1,1]){
        // Crank arm, handle and the two collars that hold the grip in place.
        kit.rod([0,0,side*w],[side*r,0,side*w],.019,STEEL,6);kit.rod([side*r,0,side*(w-.02)],[side*r,0,side*end],.021,DARK,8);
        for(const z of [w+.004,end-.006])kit.rod([side*r,0,side*(z-.008)],[side*r,0,side*(z+.008)],.030,STEEL,8);
        kit.rod([0,0,side*(w-.035)],[0,0,side*w],.048,DARK,10);
      }
      foot.rod([0,floor-look.y,0],[0,-.02,0],.062,DARK,12,.040);foot.ball(0,0,0,.062,.062,.075,'#2a363b');foot.drum(0,floor-look.y+.02,0,.12,.03,DARK,.10,14);
      // Gear housing and oil pump at the foot, with the lines to the deck.
      global.TackCraftKit.soft(foot,.03,floor-look.y+.14,0,.22,.20,.15,'#202c31',{seg:3,r:.04});
      for(const [q,color] of [[-1,'#c93b30'],[1,'#6fcfbc']])global.TackCraftKit.pipe(foot,[[.12,floor-look.y+.20,q*.04],[.20,floor-look.y+.12,q*.07],[.24,floor-look.y+.01,q*.07]],.012,color,{steps:0,sides:4,caps:false});
      const mesh=kit.build(metal),post=foot.build(metal);mesh.name='grinder-crank';post.name='grinder-post';scene.hull.add(mesh,post);
      const crank={mesh,post,radius:r,angle:0,x0:x,x,y:look.y,z:slot.z,phase:list.length*.7};
      member.crank=crank;member.lead=true;list.push(crank);
    }
    return scene.foilingCrew.filter(member=>member.lead);
  }
  // How hard the grinders work: hauling, manoeuvres and oil for the foils.
  function demand(s,haul){
    if(s.capsized||s.recovering)return 0;
    const speed=Math.hypot(s.vx||0,s.vy||0),flying=smooth(5.5,10,speed);
    return clamp(.62*flying+haul+.55*smooth(.05,.22,Math.abs(s.omega||0))*smooth(2,5,speed)+(s.foiling?.swapping?.6:0),0,1);
  }

  const point=(x,y,z)=>({x,y,z});
  // Feet stay planted while the crew shifts, and then step one after the other.
  const STEP=.34;
  function stride(shift,foot){
    const u=shift/STEP,k=Math.floor(u+1e-9),f=clamp((u-k)*2-foot,0,1),t=f*f*(3-2*f);
    return {along:STEP*(k+t)-shift,lift:.05*Math.sin(Math.PI*f)};
  }
  function bodyAt(base,facing){
    const c=Math.cos(facing),s=Math.sin(facing);
    return (f,y,l)=>point(base.x+f*c+l*s,base.y+y,base.z-f*s+l*c);
  }
  function joints(body,upper,lower,arm,fore,at){
    const J=global.SailingBoats.jointBetween,o=at(0,0,0),dir=(f,y,l)=>{const p=at(f,y,l);return point(p.x-o.x,p.y-o.y,p.z-o.z);};
    body.knees=[0,1].map(i=>J(body.hips[i],body.feet[i],upper,lower,dir(1,.15,i?.18:-.18)));
    body.elbows=[0,1].map(i=>J(body.shoulders[i],body.hands[i],arm,fore,dir(-.25,-.8,i?.7:-.7)));
  }
  // Standing sailor, limbs as long as on the other boats. hip is the height of
  // the hips above the ankles, lean the angle of the back from the vertical.
  function stand({x,z,floor,facing,hip,lean,grips,shift=0,follow=.3,stance=.17,bob=0,aside=0}){
    const at=bodyAt(point(x+shift,floor+.105,z),facing),ahead=Math.cos(facing),s=Math.sin(lean),c=Math.cos(lean),body={facing};
    hip+=bob;body.pelvis=at(0,hip,0);
    const cf=.47*s,cy=hip+.47*c;body.chest=at(cf,cy,aside*.6);
    body.head=at(cf+.23*Math.sin(lean*.85),cy+.23*Math.cos(lean*.85),aside);
    body.hips=[-1,1].map(q=>at(0,hip,q*.11));
    body.feet=[-1,1].map((q,i)=>{const step=stride(shift,i);return at(.10+(i?-.17:.17)+step.along*ahead,step.lift,q*stance+step.along*Math.sin(facing));});
    const mid=grips&&point((grips[0].x+grips[1].x)/2,(grips[0].y+grips[1].y)/2,(grips[0].z+grips[1].z)/2);
    // Each shoulder goes a little of the way with its own hand.
    body.shoulders=[-1,1].map((q,i)=>{const p=at(cf-.035*s,cy-.035*c,q*.18+aside*.6);if(mid){p.x+=follow*(grips[i].x-mid.x);p.y+=follow*(grips[i].y-mid.y);}return p;});
    body.hands=grips?grips.map(p=>({...p})):[-1,1].map(q=>at(.35,hip+.05,q*.2));
    joints(body,.47,.47,.32,.31,at);
    body.lookLift=.02-.22*Math.max(0,lean-.35);body.cg=point(body.pelvis.x,body.pelvis.y,body.pelvis.z);return body;
  }
  // Under the boom they push themselves aft along the beam and fold in over the
  // hands, which stay where they are.
  const BACK=.33,FOLD=1.10;
  function sit({x,z,seat,floor,lean,grips,shift=0,duck=0}){
    lean=mix(lean,FOLD,duck);
    const slide=BACK*duck,at=bodyAt(point(x+shift-slide,seat,z),0),s=Math.sin(lean),c=Math.cos(lean),body={facing:0};
    body.pelvis=at(0,0,0);const cf=.47*s,cy=.47*c;body.chest=at(cf,cy,0);body.head=at(cf+.23*Math.sin(lean*.8),cy+.23*Math.cos(lean*.8),0);
    body.hips=[-1,1].map(q=>at(0,0,q*.13));
    body.feet=[-1,1].map((q,i)=>{const step=stride(shift,i);return at(.25+slide+step.along,floor-seat+.085+step.lift,q*.21);});
    body.shoulders=[-1,1].map(q=>at(cf-.035*s,cy-.035*c,q*.18));
    body.hands=grips.map(p=>({...p}));
    joints(body,.35,.41,.27,.25,at);body.lookLift=.02-.35*Math.max(0,lean-.2);body.cg={...body.pelvis};return body;
  }
  // 1 where the boom or the foot of the wing is over a sailor or will be within
  // the next .8 s. The whole way it sweeps counts.
  const SOON=.8;
  function overhead(scene,s,x,z){
    const rate=s.boomRate||0,looks=clamp(Math.ceil(Math.abs(rate)*24),1,24);let near=Infinity;
    for(let i=0;i<=looks;i++){
      const angle=(s.boom??0)+rate*SOON*i/looks,dx=x-scene.mastX,along=clamp(-dx*Math.cos(angle)+z*Math.sin(angle),0,scene.model.boomLength);
      near=Math.min(near,Math.hypot(dx+along*Math.cos(angle),z-along*Math.sin(angle)));
    }
    return 1-smooth(.36,.80,near);
  }
  // Down in half a second and up a little slower, without a jerk.
  function bend(member,target,dt){
    if(!(dt>0)){member.duck=target;member.dip=0;return;}
    const most=target>member.duck?2.6:1.5,want=clamp((target-member.duck)*7,-most,most);
    member.dip=(member.dip||0)+clamp(want-(member.dip||0),-14*dt,14*dt);
    member.duck=clamp(member.duck+member.dip*dt,0,1);
  }
  // The hand closes round a bar: its palm faces n, a little outside the bar
  // itself, and the knuckles lie along the bar, square to the facing direction.
  function clasp(p,facing,n){
    const f=point(Math.cos(facing),0,-Math.sin(facing));
    return {at:point(p.x-.034*n.x-.018*f.x,p.y-.034*n.y,p.z-.034*n.z-.018*f.z),
      across:point(f.y*n.z-f.z*n.y,f.z*n.x-f.x*n.z,f.x*n.y-f.y*n.x)};
  }
  const DOWN=point(0,-1,0);
  function place(scene,stations,s,dt){
    const m=scene.model,cat=scene.isCat,floor=m.cockpitFloorY,work=scene.grindWork??0,turn=(s.rudder||0)*TURNS,time=s.time||0;
    scene.foilingCrew.forEach((member,i)=>{
      const p=stations[i],rest=m.crewStations[i],{slot}=member,{role,facing}=slot;
      member.centre={x:p.x,y:p.y,z:p.z};
      // The whole crew moves fore and aft with its gear. Sideways the masses
      // move further than there is room for in the drawn cockpits.
      const shift=p.x-rest.x,side=(p.z-rest.z)*(cat?.30:.28),x=slot.x,z=slot.z+side;
      bend(member,overhead(scene,s,x+shift+.2,z),dt);
      let grips,wrap,body;const duck=member.duck,breath=.006*Math.sin(time*1.7+i*1.4);
      if(role==='grind'){
        const crank=member.crank,back=Math.cos(facing)<0,look=CRANK[cat?'cat':'mono'],r=look.r,wide=back?look.outer:look.inner;
        const cx=(slot.post??slot.x+.43)+shift,a=crank?.angle??0;
        if(crank&&(member.lead||!cat)){crank.x=cx;crank.z=slot.z+(cat?0:side);crank.mesh.position.set(crank.x,crank.y,crank.z);crank.post.position.copy(crank.mesh.position);crank.mesh.rotation.z=a;}
        const cz=slot.z+(cat?0:side);
        // The handle on starboard points along the crank, the one to port the other way.
        const fist=q=>point(cx+q*r*Math.cos(a),look.y+q*r*Math.sin(a),cz+q*wide);
        wrap=(back?[fist(1),fist(-1)]:[fist(-1),fist(1)]).map(p=>clasp(p,facing,DOWN));grips=wrap.map(q=>q.at);
        // Two who face each other over a pedestal each keep to their own left.
        if(cat)body=stand({x,z,floor,facing,shift,grips,aside:-.10,hip:mix(mix(.84,.76,work),.44,duck),lean:mix(mix(.52,.74,work),.85,duck),bob:breath+.012*work*Math.sin(2*a+(back?1:0))});
        else body=sit({x,z,shift,grips,duck,seat:TRENCH.seat+breath*.4,floor:TRENCH.floor,lean:mix(.12,.30,work)+.05*work*Math.sin(a)});
      }else if(role==='helm'){
        const {mount,rim,look}=member.helm;rim.rotation.x=turn;
        mount.position.set(x+shift+look.ahead,look.y,slot.z+(cat?0:side));
        wrap=[-1,1].map(q=>{const a=q*1.18+turn,c=Math.cos(a),d=Math.sin(a);return clasp(point(mount.position.x,mount.position.y+look.r*c,mount.position.z+look.r*d),0,point(0,-c,-d));});grips=wrap.map(q=>q.at);
        body=cat?stand({x,z,floor,facing,shift,grips,follow:.12,hip:mix(.87,.44,duck)+breath,lean:mix(.20,1.1,duck)})
          :sit({x,z,shift,grips,duck,seat:TRENCH.seat+breath*.4,floor:TRENCH.floor,lean:.10});
      }else{
        const pull=work*.03*Math.sin(time*3.1),wz=slot.z-.60;
        grips=[point(x+shift+.10,m.deckY+.40,wz+.04+pull),point(x+shift-.10,m.deckY+.36,wz+.13-pull)].reverse();wrap=grips.map(p=>clasp(p,facing,DOWN));
        body=stand({x,z,floor,facing,shift,grips,hip:mix(.82,.44,duck)+breath,lean:mix(.46,1.1,duck),stance:.15});
      }
      body.knuckles=wrap.map(q=>q.across);
      member.grips=grips;member.body=body;
    });
  }
  global.TackFoiler={shapeOf,hullGeometry,monohull,catamaranHulls,blade,crew,pedestals,demand,place,rig,BOOM,BOOM_RADIUS};
})(globalThis);
