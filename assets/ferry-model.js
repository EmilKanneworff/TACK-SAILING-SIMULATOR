/* M/F Lillebjørn, modelled from photographs. Lengths along and above the
   waterline were read off a beam-on photograph scaled by the published 12.50 m.
   Everything fixed is merged into two meshes; the gate, propeller, rudder,
   people and car follow the simulation. */
(function(global){
  'use strict';
  const WHITE='#e9ebe6',ORANGE='#e8562f',GLASS='#1c2c34',BLACK='#1d2427',STEEL='#b9c2c5',RED='#8e2420',DECK='#6f7d80',GREY='#d3d7d3',INNER='#d9d5c8',WOOD='#7a5535',DARK='#20272b';
  const HOUSE={x0:-.05,x1:3.35,w:1.42,roof:3.55},CABIN={x0:-2.0,x1:-.05,w:1.52,roof:2.88};
  // The after wall of the cabin leans forward.
  const LEAN=.30,cabinBack=y=>CABIN.x0+LEAN*(y-.42)/(CABIN.roof-.12-.42);
  const FORE=1.62,GATE={x:-6.14,y:.42,half:1.22,length:1.52};
  const mix=(a,b,t)=>a+(b-a)*t;
  // Top of the bulwark: level aft, a short step up to the foredeck, then a sweep to the stem.
  const sheer=x=>x<-.4?1.90:x<.3?mix(1.90,2.00,(x+.4)/.7):2.00+.36*Math.max(0,(x-.3)/5.9)**2;
  // The fender follows its own curve: lowest abaft midships, highest at the bow.
  const fender=x=>1.22+.0059*(x+3.5)**2;
  // The stem leans forward all the way up from the water.
  const rakeAt=(x,y)=>x>3.6?.78*((x-3.6)/2.6)**2*Math.max(0,y-.10)/2.2:0;
  function widthAt(scene,x,y){
    const m=scene.model,w=scene.halfBeamAt(x);
    if(y>=m.deckY){
      // The bow flares out over the water; it closes again at the stem.
      const t=Math.max(0,Math.min(1,(x-.6)/(m.hullSections.at(-1)[0]-.6)));
      return w+.05*Math.min(1,(y-m.deckY)/.5)+.62*t*(1-t)*Math.max(0,y-m.deckY);
    }
    const depth=m.deckY-scene.bottomAt(x,0);
    return w*Math.max(.02,1-(m.deckY-y)/depth)**(1/(m.chinePower||2.35));
  }
  function shell(scene){
    const T=scene.T,m=scene.model,x0=m.hullSections[0][0],x1=m.hullSections.at(-1)[0],xs=[];
    for(let i=0;i<=48;i++){const u=i/48;xs.push(mix(x0,x1,1-(1-u)**1.25));}
    const heights=x=>{const low=scene.bottomAt(x,0)+.004;return [low,...[.12,.28,.5,.74].map(t=>mix(low,.10,t)),.10,.101,.40,.72,m.deckY,1.5,sheer(x)];};
    const position=[],color=[],index=[],white=new T.Color(WHITE),red=new T.Color(RED),count=12;
    for(const side of [-1,1]){
      const base=position.length/3;
      for(const x of xs){
        const ys=heights(x);
        ys.forEach((y,j)=>{
          position.push(x+rakeAt(x,y),y,side*widthAt(scene,x,y));const c=j<6?red:white;color.push(c.r,c.g,c.b);});
      }
      for(let i=0;i<xs.length-1;i++)for(let j=0;j<count-1;j++){
        const a=base+i*count+j,b=a+count;
        if(side>0)index.push(a,b,a+1,a+1,b,b+1);else index.push(a,a+1,b,a+1,b+1,b);
      }
    }
    // Transom below the gate and the two corner pieces beside it.
    const stern=(y0,y1,z0,z1,c)=>{const b=position.length/3;for(const [y,z] of [[y0,z0],[y0,z1],[y1,z1],[y1,z0]]){position.push(x0,y,z);color.push(c.r,c.g,c.b);}index.push(b,b+1,b+2,b,b+2,b+3);};
    const levels=[scene.bottomAt(x0,0),-.55,-.2,.10,GATE.y];
    for(let i=0;i<levels.length-1;i++){
      const b=position.length/3,c=i<3?red:white,a0=widthAt(scene,x0,levels[i]),a1=widthAt(scene,x0,levels[i+1]);
      for(const [y,z] of [[levels[i],-a0],[levels[i],a0],[levels[i+1],a1],[levels[i+1],-a1]]){position.push(x0,y,z);color.push(c.r,c.g,c.b);}
      index.push(b,b+1,b+2,b,b+2,b+3);
    }
    const outer=widthAt(scene,x0,1.5);stern(GATE.y,sheer(x0),-outer,-GATE.half,white);stern(GATE.y,sheer(x0),GATE.half,outer,white);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,envMapIntensity:.45,side:T.DoubleSide});
    const mesh=scene.mesh(g,paint,scene.hull);mesh.castShadow=mesh.receiveShadow=true;mesh.name='ferry-hull';return mesh;
  }
  function lettering(scene){
    const T=scene.T,canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
    const q=canvas.getContext('2d');q.fillStyle='#20282b';q.textBaseline='middle';
    q.font='600 118px Arial, sans-serif';q.fillText('Lillebjørn',8,64);q.font='600 92px Arial, sans-serif';q.fillText('P.925 Pass. 20',8,194);
    // The thruster mark: a ring round a four-bladed cross.
    q.lineWidth=16;q.strokeStyle='#20282b';q.beginPath();q.arc(896,192,50,0,7);q.stroke();
    for(let k=0;k<4;k++){q.beginPath();q.moveTo(896,192);q.arc(896,192,36,k*Math.PI/2+.45,k*Math.PI/2+1.15);q.fill();}
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const position=[],uv=[],index=[];
    const decal=(x0,x1,y0,y1,u,v0,v1,u0=0)=>{for(const side of [-1,1]){
      const b=position.length/3,n=8;
      for(let i=0;i<=n;i++)for(const top of [0,1]){
        // Text reads from left to right on both sides of the boat.
        const t=i/n,x=side>0?mix(x0,x1,t):mix(x1,x0,t),y=top?y1:y0;
        position.push(x+rakeAt(x,y),y,side*(widthAt(scene,x,y)+.014));uv.push(u0+(u-u0)*t,top?v1:v0);
      }
      for(let i=0;i<n;i++){const a=b+i*2;index.push(a,a+2,a+1,a+1,a+2,a+3);}
    }};
    decal(.35,1.85,1.50,1.86,.56,.5,1);decal(2.75,4.35,.98,1.24,.70,0,.5);decal(3.98,4.36,.30,.68,.9375,0,.5,.8125);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),scene.hull);mesh.name='ferry-name';
  }
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const glass=new (global.SailingBoatDetails.Kit)(scene.T);
    const side=[-1,1],m=scene.model,x0=m.hullSections[0][0];
    const strip=(from,to,drop,h,out,color)=>{for(const s of side){
      const n=30,ring=Array.from({length:n+1},(_,i)=>{const x=mix(from,to,i/n),y=fender(x)-drop,z=widthAt(scene,x,y),px=x+rakeAt(x,y);
        return [[px,y-h/2,z-.02],[px,y-h/2,z+out],[px,y+h/2,z+out],[px,y+h/2,z-.02]].map(q=>[q[0],q[1],s*q[2]]);});
      for(let i=0;i<n;i++)for(let j=0;j<3;j++){const q=[ring[i][j],ring[i+1][j],ring[i+1][j+1],ring[i][j+1]];kit.quad(...(s>0?q:q.reverse()),color);}
      for(const [e,turn] of [[ring[0],s<0],[ring[n],s>0]])kit.quad(...(turn?e:e.slice().reverse()),color);}};
    strip(-6.2,6.19,0,.10,.055,BLACK);strip(-6.2,2.6,.22,.075,.035,BLACK);strip(-6.2,2.6,.44,.075,.035,BLACK);
    // Aft deck, bulwark lining and rail cap.
    for(let i=0;i<8;i++){const a=mix(-6.13,-1.98,i/8),b=mix(-6.13,-1.98,(i+1)/8);kit.box((a+b)/2,GATE.y-.03,0,b-a+.01,.06,2*Math.min(widthAt(scene,a,GATE.y-.06),widthAt(scene,b,GATE.y-.06))-.06,DECK);}
    for(const s of side){
      // The cap follows the side of the hull in one unbroken line.
      const n=20;for(let i=0;i<n;i++){
        const a=mix(-6.2,-.4,i/n),b=mix(-6.2,-.4,(i+1)/n);
        const at=x=>Math.min(widthAt(scene,x,1.6),widthAt(scene,x,GATE.y))-.115,cap=(x,out,y)=>[x,y,s*(widthAt(scene,x,1.9)+out)];
        const face=(...p)=>kit.quad(...(s>0?p:p.slice().reverse()),GREY);
        kit.quad(...(s>0?[[b,.40,at(b)],[a,.40,at(a)],[a,1.9,at(a)],[b,1.9,at(b)]]:[[a,.40,-at(a)],[b,.40,-at(b)],[b,1.9,-at(b)],[a,1.9,-at(a)]]),WHITE);
        face(cap(a,.03,1.935),cap(b,.03,1.935),cap(b,-.17,1.935),cap(a,-.17,1.935));
        face(cap(a,.03,1.885),cap(b,.03,1.885),cap(b,.03,1.935),cap(a,.03,1.935));
        face(cap(b,-.17,1.885),cap(a,-.17,1.885),cap(a,-.17,1.935),cap(b,-.17,1.935));
      }
      // Folding bench along each side of the open deck.
      kit.box(-3.75,.86,s*1.50,2.9,.05,.36,'#8d6b45');for(const x of [-5,-3.8,-2.6])kit.box(x,.63,s*1.50,.05,.42,.30,GREY);
      kit.box(x0+.02,1.15,s*(GATE.half+.05),.10,1.5,.10,WHITE);
    }
    // Foredeck, hatch, windlass and anchor.
    const deckN=14;for(let i=0;i<deckN;i++){const a=mix(-.05,6.05,i/deckN),b=mix(-.05,6.05,(i+1)/deckN),w=Math.max(.05,Math.min(widthAt(scene,a,FORE),widthAt(scene,b,FORE))-.03);kit.box((a+b)/2,FORE-.03,0,b-a+.01,.06,w*2,DECK);}
    kit.box(4.05,FORE+.22,0,.95,.44,1.05,WHITE);kit.box(4.05,FORE+.46,0,1.0,.05,1.1,GREY);kit.box(5.25,FORE+.15,0,.34,.30,.30,BLACK);
    metal.box(6.62,2.38,0,.72,.07,.36,'#8d9598');
    const anchor=new global.SailingBoatDetails.Kit(scene.T);
    anchor.rod([6.55,2.32,0],[7.02,1.96,0],.045,'#4a5357');
    for(const s of side)anchor.rod([7.00,1.94,0],[6.82,2.06,s*.22],.05,'#3a4347',5,.015);
    // Lower cabin and wheelhouse. Walls lean slightly inwards.
    const wall=(at,length,y0,y1,holes,lit)=>{
      // at(u,y,inset) maps a flat panel to the hull. Each panel has an outer
      // and an inner skin, so the room can be seen from both sides.
      const panel=(u0,u1,b,t)=>{if(u1-u0<.004||t-b<.004)return;
        kit.quad(at(u0,b,0),at(u1,b,0),at(u1,t,0),at(u0,t,0),WHITE);kit.quad(at(u1,b,.05),at(u0,b,.05),at(u0,t,.05),at(u1,t,.05),lit||INNER);};
      if(!holes.length){panel(0,length,y0,y1);return;}
      const low=holes[0].y0,high=holes[0].y1;panel(0,length,y0,low);panel(0,length,high,y1);
      let u=0;for(const h of holes){panel(u,h.u0,low,high);u=h.u1;
        // Reveal round the opening, and the pane itself.
        const edge=(p,q)=>{kit.quad(at(...p,0),at(...q,0),at(...q,.05),at(...p,.05),GREY);kit.quad(at(...q,0),at(...p,0),at(...p,.05),at(...q,.05),GREY);};
        edge([h.u0,low],[h.u1,low]);edge([h.u1,low],[h.u1,high]);edge([h.u1,high],[h.u0,high]);edge([h.u0,high],[h.u0,low]);
        glass.quad(at(h.u0,low,.015),at(h.u1,low,.015),at(h.u1,high,.015),at(h.u0,high,.015),'#1a2a32');}
      panel(u,length,low,high);
    };
    const room=(b,base,side,front,back)=>{
      const h=b.roof-.12,lean=.10,rake=b===HOUSE?.20:0,slant=b===CABIN?LEAN:0,len=b.x1-b.x0,k=y=>(y-base)/(h-base);
      // Starboard (+z) runs aft to forward, port the other way, so every panel faces outwards.
      wall((u,y,i)=>[b.x0+slant*k(y)+u*(1-(rake+slant)*k(y)/len),y,b.w-lean*k(y)-i],len,base,h,side);
      wall((u,y,i)=>[b.x1-rake*k(y)-u*(1-(rake+slant)*k(y)/len),y,-(b.w-lean*k(y)-i)],len,base,h,side.map(q=>({...q,u0:len-q.u1,u1:len-q.u0})).reverse());
      const W=2*b.w;
      wall((u,y,i)=>[b.x1-rake*k(y)-i,y,(b.w-u)*(1-lean*k(y)/b.w)],W,base,h,front);
      wall((u,y,i)=>[b.x0+slant*k(y)+i,y,(u-b.w)*(1-lean*k(y)/b.w)],W,base,h,back);
    };
    const hole=(c,w,y0,y1)=>({u0:c-w/2,u1:c+w/2,y0,y1}),HX=HOUSE.x0,CX=CABIN.x0;
    room(HOUSE,FORE,[hole(.42-HX,.50,2.62,3.22),hole(1.27-HX,.50,2.62,3.22),hole(2.02-HX,.62,2.62,3.22),hole(2.78-HX,.50,2.62,3.22)],
      [-.88,0,.88].map(z=>hole(z+HOUSE.w,.78,2.60,3.24)),[-.7,.7].map(z=>hole(z+HOUSE.w,.70,2.98,3.28)));
    room(CABIN,GATE.y,[hole(-1.42-CX,.62,1.88,2.56),hole(-.58-CX,.62,1.88,2.56)],[],[hole(CABIN.w-.75,.62,1.75,2.36)]);
    kit.box((CABIN.x0+LEAN+CABIN.x1)/2-.06,CABIN.roof-.05,0,2.08-LEAN+.04,.16,3.0,ORANGE);
    kit.box(1.63,HOUSE.roof-.10,0,3.62,.12,2.86,ORANGE);kit.box(1.60,HOUSE.roof,0,3.32,.12,2.62,ORANGE);
    const pane=(x,y,s,w,h,z,tilt)=>{kit.box(x,y,s*z,w+.09,h+.09,.03,GREY,s*tilt);kit.box(x,y,s*(z+.012),w,h,.03,GLASS,s*tilt);};
    for(const s of side){
      // Sliding door to the bridge.
      for(const x of [.94,1.60])kit.box(x,2.52,s*1.378,.035,1.72,.03,GREY,-s*.055);kit.box(1.27,1.78,s*1.418,.62,.03,.03,GREY);kit.box(1.03,2.42,s*1.40,.03,.16,.05,BLACK);
      for(const x of [3.05,3.95,4.75]){const y=fender(x)+.29,z=widthAt(scene,x,y)+.005,px=x+rakeAt(x,y),turn=-s*Math.atan2(widthAt(scene,x+.1,y)-widthAt(scene,x-.1,y),.2);metal.place(new kit.T.CylinderGeometry(.135,.135,.05,16).rotateX(Math.PI/2),STEEL,px,y,s*z,0,turn,0);kit.place(new kit.T.CylinderGeometry(.098,.098,.06,16).rotateX(Math.PI/2),GLASS,px,y,s*z,0,turn,0);}
      // The tunnel opening; its mark is painted above with the name.
      kit.place(new kit.T.CylinderGeometry(.13,.13,.05,14),'#141a1c',4.15,-.55,s*(widthAt(scene,4.15,-.55)-.005),Math.PI/2);
    }
    for(const z of [-.88,0,.88]){kit.rod([3.36,3.18,z+.2],[3.40,2.80,z+.05],.010,BLACK,4);}
    // Aft door, open towards the passengers.
    const tilt=-Math.atan(LEAN/(CABIN.roof-.54));kit.box(cabinBack(1.45)-.01,1.45,.35,.05,1.98,.78,GREY,0,0,tilt);kit.box(cabinBack(1.40)-.03,1.40,.35,.05,1.78,.62,'#22313a',0,0,tilt);interior(kit,metal);
    const panes=glass.build(new scene.T.MeshStandardMaterial({color:'#16262d',transparent:true,opacity:.72,roughness:.08,envMapIntensity:1.1,depthWrite:false}));panes.castShadow=false;panes.name='ferry-glass';scene.hull.add(panes);
    // Life rafts, exhaust, ladder, crane and mast.
    for(const z of [-.62,.62]){kit.place(new kit.T.CylinderGeometry(.27,.27,1.12,14),'#f3f3ee',-1.02,CABIN.roof+.33,z,0,0,Math.PI/2);for(const x of [-1.35,-.70])kit.place(new kit.T.CylinderGeometry(.278,.278,.05,14),GREY,x,CABIN.roof+.33,z,0,0,Math.PI/2);kit.box(-1.02,CABIN.roof+.06,z,.9,.08,.40,'#7b4a35');}
    metal.tube([[-2.02,1.0,-1.30],[-2.02,4.05,-1.30],[-2.14,4.24,-1.30],[-2.36,4.30,-1.30]],.065,'#7e8588',9);
    metal.tube([[-1.70,CABIN.roof,.95],[-1.70,CABIN.roof+.72,.95],[-1.70,CABIN.roof+.72,.40],[-1.70,CABIN.roof,.40]],.018,STEEL,5);
    const mastX=.55;metal.rod([mastX,HOUSE.roof,0],[mastX,6.35,0],.055,STEEL,8,.03);
    for(const s of side)metal.rod([mastX+.95,HOUSE.roof,s*.62],[mastX,4.85,0],.020,STEEL,5);
    metal.rod([mastX,4.95,-.55],[mastX,4.95,.55],.022,STEEL,5);metal.rod([mastX-.45,5.55,0],[mastX+.45,5.55,0],.018,STEEL,5);
    for(const z of [-.5,.5])metal.rod([mastX,4.95,z],[mastX,6.55,z],.008,'#d9dcd8',4,.004);
    for(const y of [5.02,6.42])kit.drum(mastX,y,0,.06,.14,'#c02a22');
    kit.drum(1.05,HOUSE.roof+.42,0,.10,.34,ORANGE);kit.drum(1.05,HOUSE.roof+.66,0,.32,.20,'#f2f3ef',.29,20);
    kit.drum(2.75,HOUSE.roof+.24,.62,.05,.36,ORANGE);kit.box(2.80,HOUSE.roof+.52,.62,.24,.24,.22,'#e8eae6');kit.box(2.93,HOUSE.roof+.52,.62,.02,.19,.17,'#f8f3d8');
    metal.place(new kit.T.ConeGeometry(.09,.34,10,1,true),STEEL,1.72,HOUSE.roof+.17,-.35,0,0,Math.PI/2);
    // Rail round the foredeck.
    const railFoot=(x,y,s)=>{const q=Math.min(x,6.0),top=sheer(q);return [q+rakeAt(q,top)+(y-top)*.10*Math.max(0,(q-3.6)/2.6),y,s*Math.max(.12,widthAt(scene,q,top)-.09)];};
    const railAt=(h,from,to)=>{for(const s of side)metal.tube(Array.from({length:15},(_,i)=>{const x=mix(from,to,i/14);return railFoot(x,sheer(x)+h,s);}),.021,STEEL,6);};
    railAt(.90,1.7,5.95);railAt(.60,.1,5.95);railAt(.30,.1,5.95);
    for(const s of side)for(const x of [.1,1.7,2.7,3.7,4.7,5.5,5.95])metal.rod(railFoot(x,sheer(x)-.03,s),railFoot(x,sheer(x)+(x<1?.60:.90),s),.019,STEEL,5);
    // Keel, skeg and propeller shaft.
    kit.box(-1.1,-1.45,0,5.6,1.16,.22,RED);kit.box(-4.55,-1.98,0,2.6,.10,.18,RED);kit.box(-4.1,-1.2,0,.8,.65,.30,RED);metal.rod([-4.2,-1.35,0],[-5.0,-1.35,0],.05,'#a58a4c',8);
    for(const s of side)for(const x of [-5.6,-2.6])metal.drum(x,2.02,s*1.86,.055,.20,'#59646a');
    kit.place(new kit.T.TorusGeometry(.30,.065,8,20),'#ef5a2a',cabinBack(1.75)-.06,1.75,-1.0,0,Math.PI/2,0);
    return {anchor,vaneAt:[mastX,6.60,0],vaneSize:.8,staff:[-5.95,1.95,1.55],ferry:true};
  }
  // The bridge as the skipper sees it. The front windows look over the desk.
  function interior(kit,metal){
    kit.box(1.62,FORE-.02,0,3.25,.05,2.72,'#4f4a42');kit.box(1.60,3.372,0,3.02,.02,2.56,'#ece8dc');for(const x of [.6,1.4,2.2])kit.box(x,3.358,0,.03,.015,2.5,'#c9c3b2');
    // Desk: a low front and a sloping top with the instruments.
    kit.box(2.88,FORE+.38,0,.46,.76,2.40,WOOD);kit.quad([2.58,2.36,1.20],[3.14,2.52,1.20],[3.14,2.52,-1.20],[2.58,2.36,-1.20],DARK);kit.box(2.60,2.33,0,.06,.07,2.42,WOOD);
    const face=(z,w,h,c,lift=.0)=>kit.box(2.915,2.60+lift,z,.03,h,w,c,0,0,-.35);
    // Radar, chart plotter and engine gauges.
    kit.box(3.02,2.62,-.62,.16,.30,.42,'#d8d9d3',0,0,-.25);face(-.62,.34,.22,'#0c3a2c',.03);
    kit.box(3.02,2.60,.72,.13,.25,.36,DARK,0,0,-.25);face(.72,.30,.19,'#1d5577',.02);
    for(const z of [-.16,0,.16]){kit.place(new kit.T.CylinderGeometry(.055,.055,.03,14),'#e9e7dc',2.80,2.445,z,0,0,-.28);kit.box(2.795,2.463,z,.05,.004,.008,'#b32a20',0,.6*z*6,-.28);}
    // Compass on the desk, VHF and a switch panel.
    kit.drum(3.02,2.56,.30,.075,.07,DARK);kit.ball(3.02,2.60,.30,.065,.045,.065,'#c9d6d8',12);
    kit.box(2.75,2.44,-1.0,.16,.06,.20,DARK,0,0,.28);kit.rod([2.70,2.47,-1.02],[2.62,2.40,-1.12],.012,DARK,4);
    for(let i=0;i<6;i++)kit.box(2.74,2.432,.98+.04*(i-2.5),.03,.02,.022,i%3?'#d9d9d2':'#c0392b',0,0,.28);
    // Chair, bench and a lamp in the ceiling.
    kit.box(.80,2.18,.0,.46,.09,.50,DARK);kit.box(.58,2.52,.0,.08,.62,.48,DARK,0,0,.12);metal.drum(.80,1.88,0,.045,.52,STEEL);
    kit.box(.45,1.98,-1.08,.95,.08,.42,'#2f4a5a');kit.box(.45,1.78,-1.08,.95,.32,.38,WOOD);
    kit.box(1.6,3.345,0,.30,.03,.14,'#fffbe8');
  }
  const JACKETS=['#b2503c','#33506b','#657a4e','#c39b45','#4c4a57','#8d9fa8'];
  // The jacket is the only part drawn in pure white, so each passenger's own
  // colour lands there and not on the face.
  function crowdPaint(material){
    const paint=material.clone();
    paint.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',
      'vColor=color;\n#ifdef USE_INSTANCING_COLOR\nif(min(color.r,min(color.g,color.b))>.995)vColor*=instanceColor;\n#endif');};
    paint.customProgramCacheKey=()=>'ferry-crowd';return paint;
  }
  function people(scene,material,parent,count,seated=false){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,kit=new Kit(T),JACKET='#ffffff',LEGS='#39434a',SKIN='#d3a184',HAIR='#4d3a2c',SHOE='#23282b';
    // Hips in the origin's plane: a seat is .45 m up, standing hips are .92 m up.
    const hip=seated?.55:.92;
    for(const z of [-1,1]){
      const knee=seated?[.44,.52,z*.12]:[.03,.49,z*.095],foot=seated?[.42,.07,z*.12]:[0,.08,z*.10];
      kit.rod([0,hip,z*.09],knee,.082,LEGS,8,.060);kit.ball(...knee,.062,.062,.062,LEGS,8);kit.rod(knee,foot,.060,LEGS,8,.043);
      kit.ball(foot[0]+.05,.045,foot[2],.135,.048,.052,SHOE,8);
      const shoulder=[0,hip+.46,z*.185],elbow=[seated?.10:-.03,hip+.20,z*.245],hand=seated?[.32,hip+.06,z*.12]:[.12,hip+.02,z*.20];
      kit.ball(...shoulder,.068,.068,.062,JACKET,8);kit.rod(shoulder,elbow,.056,JACKET,7,.048);kit.ball(...elbow,.048,.048,.048,JACKET,7);kit.rod(elbow,hand,.046,JACKET,7,.036);kit.ball(...hand,.045,.042,.032,SKIN,7);
    }
    kit.ball(0,hip+.01,0,.125,.12,.165,LEGS,10);
    kit.ball(.005,hip+.16,0,.118,.20,.158,JACKET,12);kit.ball(0,hip+.35,0,.122,.20,.178,JACKET,12);
    kit.rod([0,hip+.48,0],[.012,hip+.60,0],.050,SKIN,8);kit.ball(.02,hip+.69,0,.093,.120,.078,SKIN,12);kit.ball(.112,hip+.68,0,.018,.022,.014,SKIN,6);
    kit.ball(-.008,hip+.735,0,.098,.098,.087,HAIR,12);
    const paint=crowdPaint(material),source=kit.build(paint),mesh=new T.InstancedMesh(source.geometry,paint,count);mesh.count=0;mesh.castShadow=true;mesh.frustumCulled=false;parent.add(mesh);
    const tint=new T.Color();for(let i=0;i<count;i++)mesh.setColorAt(i,tint.set(JACKETS[(i*5+(seated?0:2))%JACKETS.length]).lerp(new T.Color('#fff'),.12));
    return mesh;
  }
  function vehicle(scene,material){
    const Kit=global.SailingBoatDetails.Kit,kit=new Kit(scene.T),c='#3f6f91';
    kit.box(0,.52,0,3.4,.52,1.52,c);kit.box(-.15,1.02,0,1.85,.52,1.36,GLASS);kit.box(-.15,1.30,0,1.70,.06,1.34,c);
    for(const x of [-1.08,1.08])for(const z of [-.72,.72])kit.place(new scene.T.CylinderGeometry(.29,.29,.18,14),'#17191a',x,.29,z,Math.PI/2);
    for(const z of [-.55,.55]){kit.box(1.71,.60,z,.03,.13,.26,'#f7f3dd');kit.box(-1.71,.62,z,.03,.13,.22,'#a92a24');}
    const mesh=kit.build(material);mesh.name='ferry-car';return mesh;
  }
  // Six on each bench, their backs to the bulwark; the others stand on deck.
  const BENCH=12,PLACES=Array.from({length:20},(_,i)=>{const side=i%2?1:-1;
    return i<BENCH?{x:-2.55-(i>>1)*.48,y:.42,z:side*1.42,turn:side*Math.PI/2+.22*Math.sin(i*2.4)}
      :{x:-2.65-((i-BENCH)>>1)*.72,y:.42,z:side*.40+.08*Math.sin(i*3.1),turn:i*1.7};});
  function build(scene){
    const T=scene.T,m=scene.model,Kit=global.SailingBoatDetails.Kit;
    scene.hullMesh=shell(scene);lettering(scene);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.6,envMapIntensity:.3});scene.deckMaterial=paint;
    const gate=new Kit(T);gate.box(0,GATE.length/2,0,.07,GATE.length,GATE.half*2-.04,WHITE);gate.box(.045,GATE.length/2,0,.03,GATE.length-.08,GATE.half*2-.2,DECK);
    for(let i=1;i<6;i++)gate.box(.068,i*.25,0,.02,.04,GATE.half*2-.25,'#a8b2b2');gate.box(-.045,.93,0,.03,.09,GATE.half*2-.04,BLACK);gate.box(-.045,.70,0,.03,.08,GATE.half*2-.04,BLACK);
    const ramp=new T.Group();ramp.position.set(GATE.x,GATE.y,0);ramp.add(gate.build(paint));scene.hull.add(ramp);ramp.name='ferry-gate';
    const wires=[-1,1].map(()=>scene.mesh(new T.CylinderGeometry(.013,.013,1,5),new T.MeshStandardMaterial({color:'#4a5458',roughness:.6}),scene.hull));
    // Mooring lines from the quarters to the quay.
    const lines=[-1,1].map(()=>{const line=scene.mesh(new T.CylinderGeometry(.028,.028,1,6),new T.MeshStandardMaterial({color:'#d9cfae',roughness:.9}),scene.boatRoot);line.visible=false;line.name='mooring-line';return line;});
    const blade=new Kit(T);blade.box(-.42,-.62,0,.85,1.24,.07,RED);blade.rod([0,.1,0],[0,.9,0],.045,'#7c8589');
    scene.rudder=new T.Group();scene.rudder.position.set(m.rudderX+.2,-.72,0);scene.rudder.add(blade.build(paint));scene.hull.add(scene.rudder);
    const screw=new Kit(T);screw.place(new T.CylinderGeometry(.09,.06,.24,10),'#a58a4c',0,0,0,0,0,Math.PI/2);
    for(let i=0;i<4;i++){const a=i*Math.PI/2;screw.box(0,.27*Math.cos(a),.27*Math.sin(a),.05,.36,.20,'#a58a4c',a,.55,0);}
    const propeller=screw.build(paint);propeller.position.set(-5.12,-1.35,0);scene.hull.add(propeller);
    // The skipper stands at the wheel, visible through the open side door.
    const crowd=people(scene,paint,scene.hull,20-BENCH),bench=people(scene,paint,scene.hull,BENCH,true),skipper=people(scene,paint,scene.hull,1),shore=people(scene,paint,scene.scene,20);
    const place=new T.Object3D();place.position.set(1.85,FORE,.0);place.updateMatrix();skipper.setMatrixAt(0,place.matrix);skipper.count=1;
    const car=vehicle(scene,paint);car.position.set(-4.0,GATE.y,0);car.visible=false;scene.hull.add(car);
    const shoreCar=vehicle(scene,paint);shoreCar.visible=false;scene.scene.add(shoreCar);
    const lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.07,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(2.0,3.66,1.42,'#3dff8b'),lamp(2.0,3.66,-1.42,'#ff4030'),lamp(.55,5.9,0,'#fffbe0'),lamp(-6.1,2.05,0,'#fffbe0')];
    const beam=scene.mesh(new T.ConeGeometry(2.6,24,20,1,true),new T.MeshBasicMaterial({color:'#fff6d0',transparent:true,opacity:.09,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),scene.hull);
    beam.rotation.z=Math.PI/2-.10;beam.position.set(14.8,2.85,.62);beam.visible=false;
    // Wheel and engine lever move with the ship.
    const wheelKit=new Kit(T);wheelKit.place(new T.TorusGeometry(.23,.018,7,26),WOOD,0,0,0,0,Math.PI/2,0);for(let i=0;i<6;i++){const a=i*Math.PI/3;wheelKit.rod([0,0,0],[0,Math.cos(a)*.27,Math.sin(a)*.27],.011,i?'#b98a4a':'#f3efe2',5);}
    // The king spoke: up when the wheel is amidships.
    wheelKit.ball(0,.255,0,.026,.034,.034,'#f3efe2',8);wheelKit.ball(0,0,0,.03,.04,.04,'#c9a24e',8);
    const wheel=wheelKit.build(paint);wheel.rotation.order='ZXY';wheel.rotation.z=.25;wheel.position.set(2.47,2.52,0);scene.hull.add(wheel);
    const leverKit=new Kit(T);leverKit.rod([0,0,0],[0,.17,0],.011,STEEL,6);leverKit.ball(0,.18,0,.03,.03,.03,'#1b1f22',8);const lever=leverKit.build(paint);lever.position.set(2.70,2.43,.42);scene.hull.add(lever);
    // The skipper's eyes, for the camera in the wheelhouse.
    const head=new T.Object3D();head.position.set(1.18,3.16,.0);head.rotation.y=Math.PI/2;scene.hull.add(head);scene.helmPerson={head,cap:new T.Object3D(),brim:new T.Object3D(),glasses:new T.Object3D()};
    scene.ferry={lines,wheel,lever,skipper,effects:new global.TackFerryEffects(scene),ramp,wires,propeller,crowd,bench,shore,car,shoreCar,lamps,beam,place,shown:'',shoreShown:'',spin:0,time:0,detach:()=>{for(const item of [shore,shoreCar])scene.scene.remove(item);shore.dispose();scene.ferry.effects.dispose();}};
    scene.boatRoot.userData.ferry=scene.ferry;
  }
  // Over to starboard the top of the wheel goes to starboard, and so does the
  // bow. The skipper turns it to the order at once and the steering gear brings
  // the rudder after. Hard over is a full turn from amidships.
  function turnWheel(f,s,dt){
    const c=global.SailingBoats.CONFIGS.ferry,rudder=s.rudder||0,ordered=Number.isFinite(s.helmTarget)?s.helmTarget:rudder;
    const reach=c.rudderRate*1.8*dt;
    f.helm=dt?f.helm+Math.max(-reach,Math.min(reach,ordered-f.helm)):Number.isFinite(f.helm)?f.helm:rudder;
    if(!Number.isFinite(f.helm))f.helm=rudder;
    f.wheel.rotation.x=f.helm/c.rudderMax*Math.PI*2;
  }
  function update(scene,s,env){
    const f=scene.ferry,m=s.motor||{},T=scene.T,{ramp,place}=f;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    f.spin=(f.spin+dt*(m.shaft||0)*scene.model.propulsion.revs*Math.PI*2)%(Math.PI*2);f.propeller.rotation.x=f.spin;
    scene.rudder.rotation.y=s.rudder||0;turnWheel(f,s,dt);f.lever.rotation.z=-(m.order||0)*.75;
    // The skipper would block the view from the skipper's own eyes.
    f.skipper.visible=scene.isRemoteActor||scene.cameraMode!==4;
    f.effects.update(scene,s,dt,env);
    // Down means a slope up to the quay, which lies above the aft deck.
    const open=m.ramp||0;ramp.rotation.z=open*(Math.PI/2-.30);
    for(const [i,side] of [-1,1].entries()){
      const a=ramp.rotation.z;scene.rod(f.wires[i],[GATE.x+.05,1.86,side*(GATE.half+.02)],[GATE.x-Math.sin(a)*1.30,GATE.y+Math.cos(a)*1.30,side*(GATE.half-.05)]);
    }
    const at=m.moored&&global.SailingFerry.berths().find(q=>q.id===m.moored);
    for(const [i,side] of [-1,1].entries()){
      const line=f.lines[i];line.visible=!!at;if(!at)continue;
      const ax=-Math.cos(at.heading),ay=-Math.sin(at.heading),px=at.quayX+ax*1.1-ay*side*3.4,py=at.quayY+ay*1.1+ax*side*3.4;
      const from=scene.P.bodyPoint(s,{x:-6.0,y:1.95,z:side*1.95}),height=Math.max(.98,global.SailingWorld.heightAt(px,py)||0)+.35;
      scene.rod(line,[from.x-s.x,from.z-s.heave,s.y-from.y],[px-s.x,height-s.heave,s.y-py]);
    }
    const key=(m.passengers||0)+'/'+!!m.car;
    if(key!==f.shown){f.shown=key;f.car.visible=!!m.car;const aboard=Math.min(20,m.passengers||0);
      f.bench.count=Math.min(BENCH,aboard);f.crowd.count=aboard-f.bench.count;
      for(let i=0;i<aboard;i++){const q=PLACES[i],group=i<BENCH?f.bench:f.crowd;place.position.set(q.x,q.y,q.z);place.rotation.y=q.turn;place.updateMatrix();group.setMatrixAt(i<BENCH?i:i-BENCH,place.matrix);}
      f.crowd.instanceMatrix.needsUpdate=f.bench.instanceMatrix.needsUpdate=true;}
    for(const lamp of f.lamps)lamp.visible=!!m.lights;f.beam.visible=!!m.searchlight;
    const F=global.SailingFerry,b=F.nearestBerth(s),near=b&&b.distance<140;f.shore.visible=!!near;
    if(!near){f.shoreCar.visible=false;f.shoreShown='';return;}
    const queue=(m.waiting&&m.waiting[b.id])||F.crowd(b.id,m.trips||0),shoreKey=b.id+queue.passengers+queue.car;
    if(shoreKey===f.shoreShown)return;f.shoreShown=shoreKey;
    const ground=Math.max(.98,global.SailingWorld.heightAt(b.quayX,b.quayY)||0),aft=[-Math.cos(b.heading),-Math.sin(b.heading)];
    f.shore.count=Math.min(20,queue.passengers);
    for(let i=0;i<f.shore.count;i++){const back=2.2+Math.floor(i/4)*.8,off=(i%4-1.5)*.75+2.4;place.position.set(b.quayX+aft[0]*back-aft[1]*off,ground,-(b.quayY+aft[1]*back+aft[0]*off));place.rotation.y=i*1.3;place.updateMatrix();f.shore.setMatrixAt(i,place.matrix);}
    f.shore.instanceMatrix.needsUpdate=true;
    f.shoreCar.visible=!!queue.car;f.shoreCar.position.set(b.quayX+aft[0]*4.5,ground,-(b.quayY+aft[1]*4.5));f.shoreCar.rotation.y=b.heading;
  }
  global.TackFerry={build,update,fittings};
})(globalThis);
