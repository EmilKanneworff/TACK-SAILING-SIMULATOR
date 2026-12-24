/* M/F Lillebjørn, modelled from photographs. Lengths along and above the
   waterline were read off two beam-on photographs scaled by the published
   12.50 m. Everything fixed is merged into a few meshes; the gate, propeller,
   rudder, people and car follow the simulation. */
(function(global){
  'use strict';
  const WHITE='#f1f2ee',CREAM='#e4e4d8',ORANGE='#ec5528',GLASS='#1c2c34',BLACK='#1b2023',STEEL='#b9c2c5',RED='#8e2420',DECK='#6f7d80',GREY='#d3d7d3',INNER='#d9d5c8',WOOD='#7a5535',DARK='#20272b';
  const FORE=1.62,GATE={x:-6.14,y:.42,half:1.22,length:1.52};
  const mix=(a,b,t)=>a+(b-a)*t,unit=t=>Math.max(0,Math.min(1,t)),smooth=(a,b,x)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t);};
  // The cabin fills the ship from side to side and its walls carry on from the
  // topside. To port it reaches further forward, outside the wheelhouse.
  const LEDGE=1.40,ROOF=2.76,CABIN={back:-1.95,lean:.30,port:.74,starboard:.44,roof:2.94};
  const cabinBack=y=>CABIN.back+CABIN.lean*(y-GATE.y)/(ROOF-GATE.y),cabinSide=y=>1.99-.29*(y-LEDGE)/(ROOF-LEDGE);
  // The front of the wheelhouse leans forward, so rain runs clear of the glass.
  const HOUSE={x0:.04,sill:2.58,top:3.36,roof:3.66,corner:.47},houseSide=y=>1.42-.045*(y-FORE);
  const houseFront=(y,z)=>3.04+.10*(y-FORE)+.24*Math.max(0,y-HOUSE.sill)-.20*Math.max(0,Math.abs(z)-HOUSE.corner)/.9;

  /* The shell. Under water it is the hull of the simulation. Above, every
     frame leans out to the big fender, the widest line of the ship, and the
     bulwark leans in again. The stem rakes forward .85 m on the way. */
  const STEM={water:5.425,rake:.555,knuckle:1.55,tip:6.285};
  const stemX=y=>y<=0?STEM.water:y<STEM.knuckle?STEM.water+STEM.rake*y:STEM.tip-.55*(y-STEM.knuckle);
  const fender=x=>x>-.9?1.06+.0104*(x+.9)**2:1.06+.0076*(x+.9)**2;
  const PLAN=global.SailingBoats.CONFIGS.ferry.strake;
  function planAt(x){
    let i=0;while(i<PLAN.length-2&&x>PLAN[i+1][0])i++;
    const [x0,a]=PLAN[i],[x1,b]=PLAN[i+1],h=x1-x0,t=unit((x-x0)/h),slope=j=>j<=0||j>=PLAN.length-1?0:(PLAN[j+1][1]-PLAN[j-1][1])/(PLAN[j+1][0]-PLAN[j-1][0]);
    const end=i===PLAN.length-2?(b-a)/h*1.6:slope(i+1);
    return a+(b-a)*t*t*(3-2*t)+h*(slope(i)*t*(1-t)**2-end*t*t*(1-t));
  }
  const spread=xb=>unit((xb-.8)/(STEM.water-.8))**2;
  const forward=(xb,y)=>xb+(stemX(y)-STEM.water)*spread(xb);
  // The station whose frame passes through x at this height.
  const stationAt=(x,y)=>{let a=-6.4,b=STEM.water;for(let i=0;i<24;i++){const m=(a+b)/2;if(forward(m,y)<x)a=m;else b=m;}return (a+b)/2;};
  const crease=x=>mix(.72,.80,smooth(2.4,6.2,x));
  function underWater(scene,x,y){
    const m=scene.model,w=scene.halfBeamAt(x),depth=m.deckY-scene.bottomAt(x,0);
    return w*Math.max(0,1-(m.deckY-y)/Math.max(.01,depth))**(1/m.chinePower);
  }
  // Top of the side: level bulwark forward, the foot of the cabin wall
  // amidships, and aft a low bulwark with a step up at the corner.
  function sheer(x,side=1){
    const end=side<0?CABIN.port:CABIN.starboard;
    if(x>end+.18)return 1.89+.10*smooth(1,6,x);
    if(x>end)return mix(LEDGE,1.89,(x-end)/.18);
    if(x>-1.97)return LEDGE;
    const low=1.75+.018*(-1.97-x);
    return x>-4.92?mix(LEDGE,low,unit((-1.97-x)/.12)):x>-5.38?low-.08*Math.min(1,(-4.92-x)/.05,(x+5.38)/.05):mix(low,1.93,unit((-5.38-x)/.10));
  }
  const ledge=x=>Math.max(fender(x)+.10,LEDGE-.012*Math.max(0,-1.97-x));
  // How far the bulwark aft stands in from the side.
  const inset=(x,side)=>.10*(1-smooth(side<0?CABIN.port:CABIN.starboard,(side<0?CABIN.port:CABIN.starboard)+.18,x));
  function sideAt(scene,xb,y,side=1){
    if(y<=0)return underWater(scene,xb,y);
    const x=forward(xb,y),f=fender(x),full=planAt(forward(xb,f));
    if(y>f)return Math.max(.02,full-.11*(y-f)-inset(x,side)*smooth(ledge(x),ledge(x)+.06,y));
    const low=underWater(scene,xb,0),h=y/f,k=crease(x),bow=spread(xb)**.6;
    const round=(underWater(scene,xb,Math.min(y,1.149))-low)/Math.max(.001,underWater(scene,xb,1.149)-low)*Math.min(1,y/1.149);
    const flare=h<k?.93*(h/k)**1.12:.93+.07*(h-k)/(1-k);
    return mix(low,full,unit(mix(round,flare,bow)));
  }
  const widthAt=(scene,x,y,side=1)=>sideAt(scene,stationAt(x,y),y,side);
  // White paint goes under forward; aft the red bottom just shows.
  const paintLine=x=>.045-.0125*x;
  function shell(scene){
    const T=scene.T,m=scene.model,x0=m.hullSections[0][0],xs=[];
    const breaks=[-5.48,-5.38,-5.33,-4.97,-4.92,-2.09,-1.97,CABIN.starboard,CABIN.starboard+.18,CABIN.port,CABIN.port+.18];
    for(let i=0;i<=44;i++)xs.push(mix(x0,STEM.water,1-(1-i/44)**1.35));
    for(const x of breaks)xs.push(x);xs.sort((a,b)=>a-b);
    const stations=xs.filter((x,i)=>!i||x-xs[i-1]>.012);
    const position=[],color=[],index=[],tone=[RED,CREAM,WHITE].map(c=>new T.Color(c));
    // Heights of one frame. A height given twice makes a sharp edge there.
    const rows=(xb,side)=>{
      const low=scene.bottomAt(xb,0)+.004,p=Math.max(low+.01,paintLine(xb)),f=fender(forward(xb,1.2)),k=f*crease(forward(xb,1)),x=forward(xb,1.6),l=ledge(x),top=Math.max(l+.02,sheer(x,side)),lip=Math.min(top,l+.06);
      return [low,...[.10,.24,.46,.72].map(t=>mix(low,p,t)),p,p,...[.12,.36,.68].map(t=>mix(p,k,t)),k,k,f,f,l,l,lip,lip,top];
    };
    const count=19,FOLD=[5,10,12,14,16];
    for(const side of [-1,1]){
      const base=position.length/3;
      for(const xb of stations)rows(xb,side).forEach((y,j)=>{
        position.push(forward(xb,y),y,side*sideAt(scene,xb,y,side));
        const c=j<6?tone[0]:tone[1].clone().lerp(tone[2],unit(.15+y*.8));color.push(c.r,c.g,c.b);
      });
      for(let i=0;i<stations.length-1;i++)for(let j=0;j<count-1;j++){
        if(FOLD.includes(j))continue;
        const a=base+i*count+j,b=a+count;
        if(side>0)index.push(a,b,a+1,a+1,b,b+1);else index.push(a,a+1,b,a+1,b+1,b);
      }
    }
    // Both sides end on the stem and are closed there, from keel to rail.
    const last=stations.length-1,ends=[0,1].map(k=>(k*stations.length+last)*count);
    for(let j=0;j<count-1;j++)if(!FOLD.includes(j)){const [p,q]=ends;index.push(p+j,q+j,p+j+1,p+j+1,q+j,q+j+1);}
    // Transom below the gate and the two corner pieces beside it.
    const wall=(levels,from)=>{for(let i=0;i<levels.length-1;i++){
      const b=position.length/3,c=levels[i+1]<=paintLine(x0)+.001?tone[0]:tone[1].clone().lerp(tone[2],unit(.15+levels[i]*.8));
      for(const side of from==null?[0]:[-1,1]){
        const n=position.length/3,out=y=>sideAt(scene,x0,y),quad=side===0?[[levels[i],-out(levels[i])],[levels[i],out(levels[i])],[levels[i+1],out(levels[i+1])],[levels[i+1],-out(levels[i+1])]]
          :[[levels[i],side*from],[levels[i],side*out(levels[i])],[levels[i+1],side*out(levels[i+1])],[levels[i+1],side*from]];
        for(const [y,z] of quad){position.push(x0,y,z);color.push(c.r,c.g,c.b);}
        if(side<0)index.push(n,n+2,n+1,n,n+3,n+2);else index.push(n,n+1,n+2,n,n+2,n+3);
      }
    }};
    wall([scene.bottomAt(x0,0),-.5,-.3,-.1,paintLine(x0),GATE.y]);wall([GATE.y,.8,1.1,1.3,1.5,sheer(x0)],GATE.half);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,envMapIntensity:.55,side:T.DoubleSide});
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
    // Text reads from left to right on both sides and follows the line at(x).
    const decal=(side,x0,x1,y0,y1,u,v0,v1,u0=0,at=()=>0)=>{
      const b=position.length/3,n=10;
      for(let i=0;i<=n;i++)for(const top of [0,1]){
        const t=i/n,x=side>0?mix(x0,x1,t):mix(x1,x0,t),y=(top?y1:y0)+at(x);
        const z=y>LEDGE&&x<(side<0?CABIN.port:CABIN.starboard)?cabinSide(y):widthAt(scene,x,y,side);
        position.push(x,y,side*(z+.014));uv.push(u0+(u-u0)*t,top?v1:v0);
      }
      for(let i=0;i<n;i++){const a=b+i*2;index.push(a,a+2,a+1,a+1,a+2,a+3);}
    };
    decal(-1,-1.20,.02,1.47,1.79,.56,.5,1);decal(1,1.02,2.24,1.50,1.82,.56,.5,1);
    for(const side of [-1,1]){decal(side,3.46,4.86,-.33,-.09,.70,0,.5,0,x=>fender(x));decal(side,3.21,3.49,.42,.70,.9375,0,.5,.8125);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
    const mesh=scene.mesh(g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),scene.hull);mesh.name='ferry-name';
  }
  // A polygon with round corners. Points are [u,y], counter-clockwise.
  function rounded(points,r){
    const out=[];
    points.forEach((p,i)=>{
      const a=points.at(i-1),b=points[(i+1)%points.length],la=Math.hypot(a[0]-p[0],a[1]-p[1]),lb=Math.hypot(b[0]-p[0],b[1]-p[1]);
      const s=[p[0]+(a[0]-p[0])*r/la,p[1]+(a[1]-p[1])*r/la],e=[p[0]+(b[0]-p[0])*r/lb,p[1]+(b[1]-p[1])*r/lb];
      for(let k=0;k<=4;k++){const t=k/4;out.push([0,1].map(d=>(1-t)**2*s[d]+2*t*(1-t)*p[d]+t*t*e[d]));}
    });
    return out;
  }
  const swell=(points,d)=>{const n=points.length,c=[0,1].map(k=>points.reduce((q,p)=>q+p[k],0)/n);return points.map(p=>[p[0]+Math.sign(p[0]-c[0])*d,p[1]+Math.sign(p[1]-c[1])*d]);};
  // A flat piece of wall with windows. at(u,y,inset) lays it on the ship;
  // flip says that u runs the other way, seen from outside.
  function wall(kit,glass,at,outline,windows=[],{color=WHITE,inner=INNER,flip=false,thick=.05,radius=.07}={}){
    const T=kit.T;
    const face=(edge,holes,inset,c,back)=>{
      const shape=new T.Shape(edge.map(p=>new T.Vector2(...p)));shape.holes=holes.map(h=>new T.Path(h.map(p=>new T.Vector2(...p))));
      const g=new T.ShapeGeometry(shape),p=g.attributes.position;
      for(let i=0;i<p.count;i++)p.setXYZ(i,...at(p.getX(i),p.getY(i),inset));
      if(back!==flip){const q=g.index;for(let i=0;i<q.count;i+=3){const t=q.getX(i+1);q.setX(i+1,q.getX(i+2));q.setX(i+2,t);}}
      g.computeVertexNormals();return [g,c];
    };
    const holes=windows.map(w=>rounded(w,radius));
    kit.add(...face(outline,holes,0,color,false));if(inner)kit.add(...face(outline,holes,thick,inner,true));
    windows.forEach((w,k)=>{
      const hole=holes[k],rim=rounded(swell(w,.032),radius+.028),n=hole.length;
      for(let i=0;i<n;i++){
        const j=(i+1)%n,ring=[at(...hole[i],-.012),at(...hole[j],-.012),at(...rim[j],-.012),at(...rim[i],-.012)],depth=[at(...hole[i],-.012),at(...hole[i],thick),at(...hole[j],thick),at(...hole[j],-.012)];
        kit.quad(...(flip?ring:ring.slice().reverse()),'#aab1b1');kit.quad(...(flip?depth.slice().reverse():depth),GREY);
      }
      glass.add(...face(hole,[],.018,'#1a2a32',false));
    });
  }
  // A slab between two outlines of [x,z], such as a roof with a sloping brim.
  function slab(kit,lower,upper,y0,y1,color,under=INNER){
    const T=kit.T,n=lower.length;
    for(let i=0;i<n;i++){const j=(i+1)%n,a=lower[i],b=lower[j],c=upper[j],d=upper[i];kit.quad([a[0],y0,a[1]],[d[0],y1,d[1]],[c[0],y1,c[1]],[b[0],y0,b[1]],color);}
    for(const [ring,y,c] of [[upper,y1,color],[lower,y0,under]]){
      const g=new T.ShapeGeometry(new T.Shape(ring.map(p=>new T.Vector2(...p)))),p=g.attributes.position;
      for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i),y,p.getY(i));
      if(y===y1){const q=g.index;for(let i=0;i<q.count;i+=3){const t=q.getX(i+1);q.setX(i+1,q.getX(i+2));q.setX(i+2,t);}}
      g.computeVertexNormals();kit.add(g,c);
    }
  }
  const box=(u0,u1,y0,y1,fore=0,aft=0)=>[[u0,y0],[u1,y0],[u1+fore,y1],[u0+aft,y1]];
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new (global.SailingBoatDetails.Kit)(T),both=[-1,1],x0=scene.model.hullSections[0][0];
    // Three rubber fenders. The two short ones end in a slant under the name.
    const strip=(from,to,drop,h,out)=>{for(const s of both){
      const n=40,ring=Array.from({length:n+1},(_,i)=>{const x=mix(from,to,i/n),y=fender(x)-drop;
        return [[-h/2,-.03],[-h/2,out*.7],[-h*.18,out],[h*.18,out],[h/2,out*.7],[h/2,-.03]].map(([dy,dz])=>{const at=Math.max(x0,x+(drop&&i?dy*.9:0));return [at,y+dy,s*(widthAt(scene,at,y+dy,s)+dz)];});});
      for(let i=0;i<n;i++)for(let j=0;j<5;j++){const q=[ring[i][j],ring[i+1][j],ring[i+1][j+1],ring[i][j+1]];kit.quad(...(s>0?q:q.reverse()),BLACK);}
      for(const [e,turn] of [[ring[0],s<0],[ring[n],s>0]])for(const q of [[0,1,4,5],[1,2,3,4]]){const f=q.map(k=>e[k]);kit.quad(...(turn?f:f.reverse()),BLACK);}
    }};
    strip(x0,6.27,0,.115,.075);strip(x0,2.75,.205,.085,.055);strip(x0,2.62,.40,.085,.055);
    // A steel bar down the stem, and the fender carried round it.
    const stem=[];for(let i=0;i<=12;i++){const y=mix(-.25,1.99,i/12);stem.push([stemX(y)+.012,y,0]);}metal.tube(stem,  .024,'#6d777b',7);
    kit.ball(6.325,fender(6.27),0,.06,.058,.075,BLACK,10);
    // Stern platform with its own fender, under the gate.
    kit.box(x0-.16,.93,0,.34,.06,3.30,WHITE);kit.box(x0-.34,.93,0,.07,.11,3.36,BLACK);
    for(const s of both){kit.box(x0-.16,.93,s*1.68,.34,.11,.07,BLACK);kit.quad(...(s>0?[[x0,.62,1.5],[x0-.30,.90,1.5],[x0,.90,1.5],[x0,.62,1.5]]:[[x0,.62,-1.5],[x0,.90,-1.5],[x0-.30,.90,-1.5],[x0,.62,-1.5]]),WHITE);}
    // Aft deck, bulwark lining and rail cap.
    const lining=(x,s)=>widthAt(scene,x,1.65,s)-.10;
    for(let i=0;i<8;i++){const a=mix(-6.13,-1.80,i/8),b=mix(-6.13,-1.80,(i+1)/8);kit.box((a+b)/2,GATE.y-.03,0,b-a+.01,.06,2*Math.min(widthAt(scene,a,GATE.y-.06),widthAt(scene,b,GATE.y-.06))-.06,DECK);}
    for(const s of both){
      const face=(...p)=>kit.quad(...(s>0?p:p.slice().reverse()),WHITE),stops=[x0,-5.48,-5.38,-5.33,-4.97,-4.92,-4.2,-3.5,-2.8,-2.09];
      for(let i=0;i<stops.length-1;i++){
        const a=stops[i],b=stops[i+1],p=(x,z,y)=>[x,y,s*z],ya=sheer(a,s),yb=sheer(b,s),oa=widthAt(scene,a,ya,s),ob=widthAt(scene,b,yb,s),ia=lining(a,s),ib=lining(b,s);
        face(p(b,ib,.40),p(a,ia,.40),p(a,ia,ya),p(b,ib,yb));face(p(a,oa,ya),p(b,ob,yb),p(b,ib,yb),p(a,ia,ya));
      }
      // Folding bench along each side of the open deck.
      kit.box(-3.75,.86,s*1.50,2.9,.05,.36,'#8d6b45');for(const x of [-5,-3.8,-2.6])kit.box(x,.63,s*1.50,.05,.42,.30,GREY);
      // Corner posts of the gate, a mooring post and a cleat on each quarter.
      kit.box(x0+.03,1.21,s*(GATE.half+.07),.16,1.58,.14,WHITE);metal.drum(-5.72,2.03,s*1.80,.05,.24,'#59646a');metal.box(-5.72,2.10,s*1.80,.05,.03,.26,'#59646a');
      metal.tube([[-1.93,2.14,s*1.86],[-2.95,2.14,s*1.90],[-3.20,1.78,s*1.90]],.021,STEEL,6);metal.rod([-2.5,2.14,s*1.88],[-2.5,1.75,s*1.89],.018,STEEL,5);
      metal.box(-3.9,1.85,s*1.92,.30,.03,.06,'#8d9598');for(const d of [-.08,.08])metal.box(-3.9+d,1.80,s*1.92,.03,.08,.04,'#8d9598');
      // Freeing ports in the side.
      for(const x of [-2.45,-3.05])kit.box(x,.78,s*(widthAt(scene,x,.78)+.004),.07,.07,.02,BLACK);
    }
    // Winch in the starboard quarter.
    metal.place(new T.CylinderGeometry(.13,.13,.34,14),'#8b9599',-5.12,1.86,1.42,Math.PI/2);for(const z of [1.22,1.62])kit.place(new T.CylinderGeometry(.21,.21,.03,16),'#6d777b',-5.12,1.86,z,Math.PI/2);kit.box(-5.12,1.50,1.42,.30,.44,.44,GREY);
    // Foredeck, trunk, bitts, windlass and the roller for the anchor.
    const deckN=14;for(let i=0;i<deckN;i++){const a=mix(-.05,5.98,i/deckN),b=mix(-.05,5.98,(i+1)/deckN),w=Math.max(.04,Math.min(widthAt(scene,a,FORE),widthAt(scene,b,FORE))-.03);kit.box((a+b)/2,FORE-.03,0,b-a+.01,.06,w*2,DECK);}
    slab(kit,[[3.05,-.62],[4.22,-.62],[4.22,.62],[3.05,.62]],[[3.05,-.56],[4.10,-.56],[4.10,.56],[3.05,.56]],FORE,2.42,WHITE);
    kit.box(3.62,2.44,0,.62,.04,.62,GREY);metal.box(3.33,2.48,0,.05,.05,.24,STEEL);
    metal.place(new T.CylinderGeometry(.12,.12,.34,14),'#7d878b',4.78,FORE+.24,0,Math.PI/2);kit.box(4.78,FORE+.10,0,.42,.20,.30,'#4a5357');
    for(const s of both){metal.drum(5.02,FORE+.16,s*.62,.045,.34,'#8b9599');metal.box(5.02,FORE+.27,s*.62,.04,.035,.22,'#8b9599');}
    slab(metal,[[5.62,-.13],[6.62,-.09],[6.62,.09],[5.62,.13]],[[5.62,-.16],[6.66,-.12],[6.66,.12],[5.62,.16]],1.98,2.09,'#5f696d','#5f696d');
    metal.place(new T.CylinderGeometry(.055,.055,.20,12),'#8d9598',6.60,2.08,0,Math.PI/2);
    const anchor=new global.SailingBoatDetails.Kit(T);
    anchor.rod([5.9,2.10,0],[6.66,2.02,0],.032,'#8d9598');anchor.rod([6.64,2.03,0],[6.46,1.72,0],.040,'#4a5357');
    for(const s of both){anchor.rod([6.46,1.74,0],[6.55,1.92,s*.30],.045,'#3a4347',6,.012);anchor.quad(...(s>0?[[6.44,1.72,0],[6.50,1.76,.24],[6.57,1.96,.33],[6.52,1.90,.06]]:[[6.52,1.90,-.06],[6.57,1.96,-.33],[6.50,1.76,-.24],[6.44,1.72,0]]),'#3a4347');}

    /* Cabin. Its sides lean in from the ledge on the topside to the roof. */
    const cabinWall=(s,y)=>(u,h,i)=>[u,h,s*(cabinSide(h)-i)];
    for(const s of both){
      const x1=s<0?CABIN.port:CABIN.starboard,back=y=>cabinBack(y);
      wall(kit,glass,cabinWall(s),[[back(LEDGE),LEDGE-.02],[x1+.02,LEDGE-.02],[x1-.14,ROOF],[back(ROOF),ROOF]],
        [[[-.36,1.96],[.12,1.96],[.30,2.62],[-.36,2.62]],[[-1.42,1.96],[-.76,1.96],[-.76,2.62],[-1.14,2.62]]],{flip:s<0});
      // Forward face, beside the wheelhouse.
      wall(kit,glass,(u,h,i)=>[x1+.02-.16*(h-LEDGE)/(ROOF-LEDGE)-i,h,s*u],[[1.33,LEDGE],[cabinSide(LEDGE),LEDGE],[cabinSide(ROOF),ROOF],[1.33,ROOF]],[],{flip:s>0,inner:null});
      kit.box(-1.33,2.68,s*(cabinSide(2.68)+.006),.28,.09,.02,'#aeb5b2',s*-.21);
    }
    kit.box(.72,1.96,1.415,.36,.32,.03,'#8f9894');
    wall(kit,glass,(u,h,i)=>[cabinBack(h)+i,h,u],[[-cabinSide(LEDGE)+.02,GATE.y],[cabinSide(LEDGE)-.02,GATE.y],[cabinSide(LEDGE)-.02,LEDGE],[cabinSide(ROOF),ROOF],[-cabinSide(ROOF),ROOF],[-cabinSide(LEDGE)+.02,LEDGE]],[box(-1.12,-.42,1.70,2.36)],{flip:true});
    const roofRing=(d,x)=>[[-1.78+d,-1.80+d],[CABIN.port+.24-d,-1.80+d],[CABIN.port+.24-d,-1.30],[.10,-1.30],[.10,1.30],[CABIN.starboard-.06-d,1.30],[CABIN.starboard-.06-d,1.80-d],[-1.78+d,1.80-d]];
    slab(kit,roofRing(0),roofRing(.05),ROOF-.02,CABIN.roof,ORANGE);
    // Aft door, open towards the passengers.
    const tilt=-Math.atan(CABIN.lean/(ROOF-GATE.y));kit.box(cabinBack(1.45)-.01,1.45,.45,.05,1.98,.78,GREY,0,0,tilt);kit.box(cabinBack(1.40)-.03,1.40,.45,.05,1.78,.62,'#22313a',0,0,tilt);

    /* Wheelhouse: three windows forward, lights along the sides, a sliding
       door to starboard and the exhaust of the heater to port. */
    const sideWall=s=>(u,h,i)=>[u,h,s*(houseSide(h)-i)],edge=(h,s)=>houseFront(h,houseSide(h));
    const lights={1:[box(2.40,2.88,2.60,3.24,.12,0),box(1.80,2.24,1.86,3.24),box(1.22,1.62,2.60,3.24),box(.52,.98,2.60,3.24,0,.08)],[-1]:[box(2.30,2.84,2.60,3.24,.10,0),box(1.56,2.16,2.60,3.24),box(1.14,1.42,2.60,3.24),box(.52,.94,2.92,3.22)]};
    for(const s of both){
      wall(kit,glass,sideWall(s),[[HOUSE.x0,FORE-.05],[edge(FORE),FORE-.05],[edge(HOUSE.sill),HOUSE.sill],[edge(HOUSE.top),HOUSE.top],[HOUSE.x0,HOUSE.top]],lights[s],{flip:s<0});
      // Below the sill the front is plain; above, three panes meet at corners.
      const c=HOUSE.corner,front=(h,z,i)=>[houseFront(h,z)-i,h,z];
      wall(kit,glass,(u,h,i)=>front(h,s*u,i),[[c,FORE-.05],[houseSide(FORE),FORE-.05],[houseSide(HOUSE.sill),HOUSE.sill],[c,HOUSE.sill]],[],{flip:s>0});
      wall(kit,glass,(u,h,i)=>front(h,s*u,i),[[c,HOUSE.sill],[houseSide(HOUSE.sill),HOUSE.sill],[houseSide(HOUSE.top),HOUSE.top],[c,HOUSE.top]],[box(c+.10,houseSide(2.9)-.13,2.64,3.24)],{flip:s>0});
    }
    {const c=HOUSE.corner,front=(u,h,i)=>[houseFront(h,0)-i,h,-u];
      wall(kit,glass,front,box(-c,c,FORE-.05,HOUSE.sill));wall(kit,glass,front,box(-c,c,HOUSE.sill,HOUSE.top),[box(-c+.07,c-.07,2.64,3.24)]);}
    wall(kit,glass,(u,h,i)=>[HOUSE.x0+i,h,u],[[-houseSide(ROOF),ROOF],[houseSide(ROOF),ROOF],[houseSide(HOUSE.top),HOUSE.top],[-houseSide(HOUSE.top),HOUSE.top]],[box(-1.05,-.35,3.0,3.26),box(.35,1.05,3.0,3.26)],{flip:true});
    const brim=(front,side,back)=>[[back,-side],[front-.24,-side],[front,-.55],[front,.55],[front-.24,side],[back,side]];
    slab(kit,brim(3.56,1.52,-.02),brim(3.28,1.41,.02),HOUSE.top-.03,HOUSE.roof,ORANGE);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#223740',transparent:true,opacity:.66,roughness:.06,envMapIntensity:1.5,depthWrite:false}));panes.castShadow=false;panes.name='ferry-glass';scene.hull.add(panes);
    // Door rail and handle, wipers, and lamps under the brim.
    metal.box(1.75,3.31,1.375,1.35,.035,.03,STEEL);metal.box(1.88,2.45,houseSide(2.45)+.02,.03,.16,.04,BLACK);
    for(const z of [-.90,0,.90]){const x=houseFront(3.26,z)+.025;kit.box(x,3.29,z,.08,.06,.14,BLACK);kit.rod([x,3.27,z],[houseFront(2.80,z)+.03,2.80,z+.16],.011,BLACK,4);kit.rod([houseFront(3.10,z)+.03,3.12,z+.20],[houseFront(2.68,z)+.03,2.66,z+.14],.012,BLACK,4);}
    kit.box(3.12,2.20,-.75,.10,.20,.16,'#b7bdb9');
    // Portholes in the topside, three to port and two to starboard.
    for(const s of both)for(const x of s<0?[2.12,3.88,4.86]:[3.88,4.86]){const y=1.64,z=widthAt(scene,x,y,s)+.004,turn=-s*Math.atan2(widthAt(scene,x+.1,y,s)-widthAt(scene,x-.1,y,s),.2);
      metal.place(new T.TorusGeometry(.135,.024,8,20),STEEL,x,y,s*z,0,turn,0);kit.place(new T.CylinderGeometry(.125,.125,.03,18).rotateX(Math.PI/2),GLASS,x,y,s*z,0,turn,0);
    }
    // The tunnel opening of the bow thruster.
    const jet=scene.model.propulsion.bowPosition;for(const s of both)kit.place(new T.CylinderGeometry(.13,.13,.05,14),'#141a1c',jet.x,jet.y,s*(widthAt(scene,jet.x,jet.y)-.005),Math.PI/2);
    interior(kit,metal);
    // Two life rafts lie fore and aft on the cabin roof, in cradles.
    for(const [x,z] of [[-.82,-.66],[-.72,.40]]){const y=CABIN.roof+.40;
      kit.place(new T.CapsuleGeometry(.29,.62,6,18),'#f4f4ef',x,y,z,0,0,Math.PI/2);for(const d of [-.24,0,.24])kit.place(new T.CylinderGeometry(.302,.302,.045,18),'#dfe2dd',x+d,y,z,0,0,Math.PI/2);
      for(const d of [-.30,.30]){metal.box(x+d,CABIN.roof+.07,z,.05,.05,.58,'#8d9598');for(const q of [-.22,.22])metal.box(x+d,CABIN.roof+.12,z+q,.05,.16,.04,'#8d9598');}}
    metal.tube([[-1.66,CABIN.roof,-.78],[-1.66,CABIN.roof+.70,-.78],[-1.66,CABIN.roof+.70,.78],[-1.66,CABIN.roof,.78]],.019,STEEL,6);
    metal.tube([[.02,CABIN.roof,-.52],[.02,CABIN.roof+1.02,-.52],[-.44,CABIN.roof+1.02,-.52],[-.50,CABIN.roof+.3,-.52]],.019,STEEL,6);
    metal.rod([-1.56,CABIN.roof,-1.30],[-1.56,CABIN.roof+.95,-1.30],.030,STEEL,7);kit.drum(-1.56,CABIN.roof+1.0,-1.30,.05,.10,'#f2f2ea');
    // Main exhaust behind the cabin, and the heater's beside the wheelhouse.
    metal.tube([[-1.90,1.40,-1.42],[-1.90,4.12,-1.42],[-1.95,4.24,-1.42],[-2.20,4.52,-1.42]],.062,'#8d9598',10);kit.rod([-2.17,4.49,-1.42],[-2.25,4.58,-1.42],.066,'#22272a',10);
    metal.rod([1.06,FORE,-1.55],[1.06,3.72,-1.55],.058,'#8d9598',10);for(const y of [1.9,2.7])metal.box(1.06,y,-1.47,.14,.05,.10,STEEL);
    // Mast on two forward legs: lights on an arm forward, radars on brackets.
    const mx=.52,roof=HOUSE.roof;metal.rod([mx,CABIN.roof,0],[mx,6.55,0],.062,STEEL,10,.036);kit.rod([mx,6.5,0],[mx,7.95,0],.013,'#e8eae6',5,.005);
    for(const s of both)metal.rod([mx+.06,5.55,s*.04],[mx+1.08,roof,s*.86],.024,STEEL,6);
    const lantern=(x,y,z)=>{kit.drum(x,y,z,.052,.10,'#b9221c');kit.drum(x,y+.06,z,.055,.02,BLACK);kit.drum(x,y-.06,z,.055,.02,BLACK);};
    for(const y of [5.72,6.80]){metal.tube([[mx,y-.12,0],[mx+.50,y-.06,.30]],.016,STEEL,5);metal.tube([[mx,y-.34,0],[mx+.42,y-.09,.26]],.012,STEEL,5);lantern(mx+.50,y+.03,.30);}
    metal.rod([mx,5.58,0],[mx-.42,5.62,-.42],.028,STEEL,6);kit.rod([mx-.42,5.6,-.42],[mx-.42,6.95,-.42],.012,'#e8eae6',5,.006);kit.rod([mx-.12,5.6,-.08],[mx-.12,7.05,-.08],.010,'#e8eae6',5,.006);
    const dome=(y,r,h,band)=>{metal.box(mx+.27,y-.10,0,.50,.05,.16,'#8d9598');metal.rod([mx,y-.30,0],[mx+.40,y-.11,0],.018,STEEL,5);kit.drum(mx+.46,y-.045,0,r,.06,band,r*.98,22);kit.drum(mx+.46,y+h*.35,0,r,h*.75,'#f4f5f1',r*.93,22);kit.drum(mx+.46,y+h*.80,0,r*.93,h*.18,'#f4f5f1',r*.70,22);};
    dome(4.58,.31,.22,'#a8443a');dome(5.26,.25,.20,'#2f4f9a');
    kit.rod([mx+.98,roof,-.55],[mx+.98,roof+1.30,-.55],.011,'#e8eae6',5,.006);
    // Horn, searchlight, two ventilators and the forward lamp on the roof.
    metal.place(new T.ConeGeometry(.11,.34,14,1,true),STEEL,mx+.52,4.22,.10,0,0,Math.PI/2);
    metal.drum(2.86,roof+.14,.18,.045,.28,'#e4e6e2');kit.place(new T.CylinderGeometry(.15,.11,.20,18),'#dfe3e0',2.88,roof+.42,.18,0,0,-Math.PI/2);kit.place(new T.CylinderGeometry(.135,.135,.02,18),'#f8f3d8',2.99,roof+.42,.18,0,0,-Math.PI/2);
    for(const [x,z] of [[2.72,-.78],[2.08,-.92]]){kit.box(x,roof+.12,z,.46,.24,.30,BLACK);for(let i=0;i<4;i++)kit.box(x,roof+.05+i*.05,z,.475,.012,.315,'#3a4347');}
    kit.drum(2.5,roof+.08,.85,.06,.16,'#30383c');
    // Rail round the foredeck, in three heights. It stands on the bulwark.
    const foot=(q,s)=>{const x=Math.min(q,5.93),y=sheer(x,s);return [x,y,s*Math.max(.05,widthAt(scene,x,y-.01,s)-.05)];};
    const railAt=(h,s,from,to)=>metal.tube(Array.from({length:21},(_,i)=>{const [x,y,z]=foot(mix(from,to,i/20),s);return [x+h*.10*smooth(4,6,x),y+h,z];}),.021,STEEL,6);
    for(const s of both){const from=s<0?1.0:2.62;for(const h of [.88,.60,.30])railAt(h,s,from,5.93);if(s>0)for(const h of [.42,.20])railAt(h,s,.75,1.75);
      for(const x of [from,...(s<0?[1.9,2.8]:[]),3.7,4.6,5.4,5.93]){const [a,b,c]=foot(x,s);metal.rod([a,b,c],[a+.88*.10*smooth(4,6,a),b+.88,c],.019,STEEL,5);}
      if(s>0)for(const x of [.75,1.75]){const [a,b,c]=foot(x,s);metal.rod([a,b,c],[a,b+.42,c],.019,STEEL,5);}
      metal.box(2.55,1.96,s*1.92,.28,.03,.06,'#8d9598');}
    for(const h of [.88,.60,.30]){const p=foot(5.93,1),q=foot(5.93,-1);metal.rod([p[0]+h*.10,p[1]+h,p[2]],[q[0]+h*.10,q[1]+h,q[2]],.021,STEEL,6);}
    // Keel, skeg and propeller shaft.
    kit.box(-1.1,-1.45,0,5.6,1.16,.22,RED);kit.box(-4.55,-1.98,0,2.6,.10,.18,RED);kit.box(-4.1,-1.2,0,.8,.65,.30,RED);metal.rod([-4.2,-1.35,0],[-5.0,-1.35,0],.05,'#a58a4c',8);
    kit.place(new T.TorusGeometry(.30,.065,8,20),'#ef5a2a',cabinBack(1.75)-.06,1.75,-.05,0,Math.PI/2,0);
    return {anchor,vaneAt:[mx,6.62,0],vaneSize:.6,staff:[-5.95,1.95,1.55],ferry:true};
  }
  // The bridge as the skipper sees it. The front windows look over the desk.
  function interior(kit,metal){
    kit.box(1.52,FORE-.02,0,2.92,.05,2.72,'#4f4a42');for(const x of [.6,1.4,2.2])kit.box(x,3.318,0,.03,.015,2.5,'#c9c3b2');
    // Desk: a low front and a sloping top with the instruments.
    kit.box(2.62,FORE+.38,0,.36,.76,2.40,WOOD);kit.quad([2.41,2.36,1.20],[2.88,2.52,1.20],[2.88,2.52,-1.20],[2.41,2.36,-1.20],DARK);kit.box(2.43,2.33,0,.06,.07,2.42,WOOD);
    const face=(z,w,h,c,lift=.0)=>kit.box(2.715,2.60+lift,z,.03,h,w,c,0,0,-.35);
    // Radar, chart plotter and engine gauges.
    kit.box(2.82,2.62,-.62,.16,.30,.42,'#d8d9d3',0,0,-.25);face(-.62,.34,.22,'#0c3a2c',.03);
    kit.box(2.82,2.60,.72,.13,.25,.36,DARK,0,0,-.25);face(.72,.30,.19,'#1d5577',.02);
    for(const z of [-.16,0,.16]){kit.place(new kit.T.CylinderGeometry(.055,.055,.03,14),'#e9e7dc',2.63,2.445,z,0,0,-.28);kit.box(2.625,2.463,z,.05,.004,.008,'#b32a20',0,.6*z*6,-.28);}
    // Compass on the desk, VHF and a switch panel.
    kit.drum(2.85,2.56,.30,.075,.07,DARK);kit.ball(2.85,2.60,.30,.065,.045,.065,'#c9d6d8',12);
    kit.box(2.58,2.44,-1.0,.16,.06,.20,DARK,0,0,.28);kit.rod([2.53,2.47,-1.02],[2.45,2.40,-1.12],.012,DARK,4);
    for(let i=0;i<6;i++)kit.box(2.57,2.432,.98+.04*(i-2.5),.03,.02,.022,i%3?'#d9d9d2':'#c0392b',0,0,.28);
    // Chair, bench and a lamp in the ceiling.
    kit.box(.80,2.18,.0,.46,.09,.50,DARK);kit.box(.58,2.52,.0,.08,.62,.48,DARK,0,0,.12);metal.drum(.80,1.88,0,.045,.52,STEEL);
    kit.box(.45,1.98,-1.08,.95,.08,.42,'#2f4a5a');kit.box(.45,1.78,-1.08,.95,.32,.38,WOOD);
    kit.box(1.6,3.31,0,.30,.03,.14,'#fffbe8');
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
    const place=new T.Object3D();place.position.set(1.72,FORE,.0);place.updateMatrix();skipper.setMatrixAt(0,place.matrix);skipper.count=1;
    const car=vehicle(scene,paint);car.position.set(-4.0,GATE.y,0);car.visible=false;scene.hull.add(car);
    const shoreCar=vehicle(scene,paint);shoreCar.visible=false;scene.scene.add(shoreCar);
    const lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.07,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(2.5,3.50,1.60,'#3dff8b'),lamp(2.5,3.50,-1.60,'#ff4030'),lamp(1.08,5.75,.30,'#fffbe0'),lamp(-6.1,2.05,0,'#fffbe0')];
    const beam=scene.mesh(new T.ConeGeometry(2.6,24,20,1,true),new T.MeshBasicMaterial({color:'#fff6d0',transparent:true,opacity:.09,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),scene.hull);
    beam.rotation.z=Math.PI/2-.10;beam.position.set(14.8,2.85,.62);beam.visible=false;
    // Wheel and engine lever move with the ship.
    const wheelKit=new Kit(T);wheelKit.place(new T.TorusGeometry(.23,.018,7,26),WOOD,0,0,0,0,Math.PI/2,0);for(let i=0;i<6;i++){const a=i*Math.PI/3;wheelKit.rod([0,0,0],[0,Math.cos(a)*.27,Math.sin(a)*.27],.011,i?'#b98a4a':'#f3efe2',5);}
    // The king spoke: up when the wheel is amidships.
    wheelKit.ball(0,.255,0,.026,.034,.034,'#f3efe2',8);wheelKit.ball(0,0,0,.03,.04,.04,'#c9a24e',8);
    const wheel=wheelKit.build(paint);wheel.rotation.order='ZXY';wheel.rotation.z=.25;wheel.position.set(2.30,2.52,0);scene.hull.add(wheel);
    const leverKit=new Kit(T);leverKit.rod([0,0,0],[0,.17,0],.011,STEEL,6);leverKit.ball(0,.18,0,.03,.03,.03,'#1b1f22',8);const lever=leverKit.build(paint);lever.position.set(2.53,2.43,.42);scene.hull.add(lever);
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
