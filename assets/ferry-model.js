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
  function wall(kit,glass,at,outline,windows=[],{color=WHITE,inner=INNER,flip=false,thick=.05,radius=.07,screws}={}){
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
      const hole=holes[k],rim=rounded(swell(w,.044),radius+.04),n=hole.length;
      global.TackCraftKit.frame(kit,at,hole,rim,'#aab1b1',{flip});
      for(let i=0;i<n;i++){
        const j=(i+1)%n,depth=[at(...hole[i],-.008),at(...hole[i],thick),at(...hole[j],thick),at(...hole[j],-.008)];
        kit.quad(...(flip?depth.slice().reverse():depth),GREY);
      }
      // Where the screws of the surround sit.
      if(screws){const mid=swell(w,.022);for(const p of mid)screws.push(at(...p.map((v,d)=>v+(w.reduce((a,c)=>a+c[d],0)/w.length-v)*.03),-.024));}
      glass.add(...face(hole,[],.018,'#1a2a32',false));
    });
  }
  const box=(u0,u1,y0,y1,fore=0,aft=0)=>[[u0,y0],[u1,y0],[u1+fore,y1],[u0+aft,y1]];
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new (global.SailingBoatDetails.Kit)(T),both=[-1,1],x0=scene.model.hullSections[0][0],screws=scene.ferryScrews=[];
    const {soft,cap,pipe,bend}=global.TackCraftKit,small=(x,y,z,sx,sy,sz,color,o={})=>soft(kit,x,y,z,sx,sy,sz,color,{seg:3,r:.025,...o});
    // A rail: straight runs, round at the corners named.
    const rail=(into,points,corners,r=.021,sides=7,color=STEEL,round=.14)=>{
      const line=points.flatMap((p,i)=>corners.includes(i)?bend([points[i-1],p,points[i+1]],round,4).slice(1,-1):[p]);
      pipe(into,line,r,color,{steps:0,sides,caps:false});
    };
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
    small(x0-.16,.93,0,.34,.06,3.30,WHITE);small(x0-.34,.93,0,.08,.11,3.36,BLACK,{r:.035});
    for(const s of both){small(x0-.16,.93,s*1.68,.34,.11,.08,BLACK,{r:.035});kit.quad(...(s>0?[[x0,.62,1.5],[x0-.30,.90,1.5],[x0,.90,1.5],[x0,.62,1.5]]:[[x0,.62,-1.5],[x0,.90,-1.5],[x0-.30,.90,-1.5],[x0,.62,-1.5]]),WHITE);}
    // Aft deck, bulwark lining and rail cap.
    const lining=(x,s)=>widthAt(scene,x,1.65,s)-.10;
    for(let i=0;i<8;i++){const a=mix(-6.13,-1.80,i/8),b=mix(-6.13,-1.80,(i+1)/8);kit.box((a+b)/2,GATE.y-.03,0,b-a+.01,.06,2*Math.min(widthAt(scene,a,GATE.y-.06),widthAt(scene,b,GATE.y-.06))-.06,DECK);}
    for(const s of both){
      const face=(...p)=>kit.quad(...(s>0?p:p.slice().reverse()),WHITE),stops=[x0,-5.48,-5.38,-5.33,-4.97,-4.92,-4.2,-3.5,-2.8,-2.09];
      for(let i=0;i<stops.length-1;i++){
        const a=stops[i],b=stops[i+1],p=(x,z,y)=>[x,y,s*z],ya=sheer(a,s),yb=sheer(b,s),oa=widthAt(scene,a,ya,s),ob=widthAt(scene,b,yb,s),ia=lining(a,s),ib=lining(b,s);
        face(p(b,ib,.40),p(a,ia,.40),p(a,ia,ya),p(b,ib,yb));face(p(a,oa,ya),p(b,ob,yb),p(b,ib,yb),p(a,ia,ya));
      }
      // Folding bench along each side of the open deck, two slats wide.
      for(const d of [-.095,.095])small(-3.75,.86,s*1.50+d,2.9,.05,.17,'#8d6b45',{r:.022});
      for(const x of [-5,-3.8,-2.6])small(x,.63,s*1.50,.05,.42,.30,GREY,{r:.018});
      // Corner posts of the gate, a mooring post and a cleat on each quarter.
      small(x0+.03,1.21,s*(GATE.half+.07),.16,1.58,.14,WHITE,{r:.05});
      global.SailingBoatDetails.mark('moor',[metal],()=>{metal.drum(-5.72,2.02,s*1.80,.05,.22,'#59646a');metal.ball(-5.72,2.135,s*1.80,.068,.032,.068,'#59646a',10);pipe(metal,[[-5.72,2.085,s*1.66],[-5.72,2.085,s*1.94]],.017,'#59646a',{sides:6});});
      // The stern rail, turned down at both ends.
      rail(metal,[[-1.93,1.42,s*1.86],[-1.93,2.14,s*1.86],[-2.95,2.14,s*1.90],[-3.20,1.78,s*1.90]],[1,2]);metal.rod([-2.5,2.14,s*1.88],[-2.5,1.75,s*1.89],.018,STEEL,5);
      pipe(metal,[[-4.08,1.85,s*1.92],[-3.72,1.85,s*1.92]],.017,'#8d9598',{sides:6});for(const d of [-.08,.08])metal.drum(-3.9+d,1.80,s*1.92,.018,.09,'#8d9598',.015,8);
      // Freeing ports in the side.
      for(const x of [-2.45,-3.05])kit.box(x,.78,s*(widthAt(scene,x,.78)+.004),.07,.07,.02,BLACK);
    }
    // The bulwarks end in a rounded cap, not in a knife edge, and meet at the stem.
    for(const s of both){
      const end=s<0?CABIN.port:CABIN.starboard,xs=[x0,-5.48,-5.38,-5.33,-4.97,-4.92,-4.2,-3.5,-2.8,-2.09,-1.97,-1.2,-.4,end,end+.18,1.5,2.3,3.1,3.9,4.6,5.2,5.6,5.85];
      pipe(kit,[...xs.map(x=>{const y=sheer(x,s);return [x,y,s*(widthAt(scene,x,y-.004,s)-(x<end?.048:.022))];}),[stemX(1.98)-.02,sheer(5.98,s),0]],.04,WHITE,{steps:0,sides:8});
    }
    // Winch in the starboard quarter.
    metal.place(new T.CylinderGeometry(.13,.13,.34,14),'#8b9599',-5.12,1.86,1.42,Math.PI/2);for(const z of [1.22,1.62])kit.place(new T.CylinderGeometry(.21,.21,.03,16),'#6d777b',-5.12,1.86,z,Math.PI/2);small(-5.12,1.50,1.42,.30,.44,.44,GREY,{r:.06});
    for(const z of [1.22,1.62])kit.place(new T.TorusGeometry(.20,.016,4,14),'#6d777b',-5.12,1.86,z);
    // Foredeck, trunk, bitts, windlass and the roller for the anchor.
    // The wheelhouse has a floor of its own, a step lower.
    const deckX=Array.from({length:15},(_,i)=>mix(-.05,5.98,i/14)).concat(.08,2.98).sort((a,b)=>a-b);
    for(let i=1;i<deckX.length;i++){const a=deckX[i-1],b=deckX[i],w=Math.max(.04,Math.min(widthAt(scene,a,FORE),widthAt(scene,b,FORE))-.03),x=(a+b)/2;
      if(x<.08||x>2.98)kit.box(x,FORE-.03,0,b-a+.01,.06,w*2,DECK);else for(const s of both)kit.box(x,FORE-.03,s*(w+1.34)/2,b-a+.01,.06,w-1.34,DECK);}
    const trunk=(x0,x1,w)=>[[x0,-w],[x1,-w],[x1,w],[x0,w]];
    cap(kit,trunk(3.05,4.22,.62),trunk(3.05,4.10,.56),FORE,2.42,WHITE,{under:INNER,r:.06,corner:.11});
    cap(kit,trunk(3.29,3.95,.33),trunk(3.31,3.93,.31),2.415,2.47,GREY,{r:.025,corner:.08,steps:3});metal.box(3.37,2.485,0,.04,.03,.22,STEEL);
    for(const z of [-.20,.20])pipe(metal,[[4.175,1.98,z-.07],[4.205,2.04,z-.07],[4.205,2.04,z+.07],[4.175,1.98,z+.07]],.01,STEEL,{round:.03,sides:5,caps:false,steps:2});
    metal.place(new T.CylinderGeometry(.11,.11,.34,14),'#7d878b',4.78,FORE+.24,0,Math.PI/2);for(const z of [-.18,.18])metal.place(new T.CylinderGeometry(.15,.15,.035,16),'#8b9599',4.78,FORE+.24,z,Math.PI/2);
    small(4.78,FORE+.10,0,.42,.20,.30,'#4a5357',{r:.06});
    for(const s of both){metal.drum(5.02,FORE+.16,s*.62,.045,.34,'#8b9599');metal.ball(5.02,FORE+.335,s*.62,.058,.025,.058,'#8b9599',10);pipe(metal,[[5.02,FORE+.27,s*.62-.11],[5.02,FORE+.27,s*.62+.11]],.017,'#8b9599',{sides:6});}
    cap(metal,[[5.62,-.13],[6.62,-.09],[6.62,.09],[5.62,.13]],[[5.62,-.16],[6.66,-.12],[6.66,.12],[5.62,.16]],1.98,2.09,'#5f696d',{r:.025,corner:.04,steps:2});
    metal.place(new T.CylinderGeometry(.055,.055,.20,12),'#8d9598',6.60,2.08,0,Math.PI/2);
    const anchor=new global.SailingBoatDetails.Kit(T);
    anchor.rod([5.9,2.10,0],[6.66,2.02,0],.032,'#8d9598');anchor.rod([6.64,2.03,0],[6.46,1.72,0],.040,'#4a5357');
    for(const s of both){anchor.rod([6.46,1.74,0],[6.55,1.92,s*.30],.045,'#3a4347',6,.012);anchor.quad(...(s>0?[[6.44,1.72,0],[6.50,1.76,.24],[6.57,1.96,.33],[6.52,1.90,.06]]:[[6.52,1.90,-.06],[6.57,1.96,-.33],[6.50,1.76,-.24],[6.44,1.72,0]]),'#3a4347');}

    /* Cabin. Its sides lean in from the ledge on the topside to the roof. */
    const cabinWall=(s,y)=>(u,h,i)=>[u,h,s*(cabinSide(h)-i)];
    for(const s of both){
      const x1=s<0?CABIN.port:CABIN.starboard,back=y=>cabinBack(y);
      wall(kit,glass,cabinWall(s),[[back(LEDGE),LEDGE-.02],[x1+.02,LEDGE-.02],[x1-.14,ROOF],[back(ROOF),ROOF]],
        [[[-.36,1.96],[.12,1.96],[.30,2.62],[-.36,2.62]],[[-1.42,1.96],[-.76,1.96],[-.76,2.62],[-1.14,2.62]]],{flip:s<0,screws});
      // The corners of the deckhouse are rounded off.
      pipe(kit,[[back(GATE.y),GATE.y,s*(cabinSide(LEDGE)-.02)],[back(LEDGE),LEDGE,s*(cabinSide(LEDGE)-.02)],[back(ROOF),ROOF,s*(cabinSide(ROOF)-.012)]],.034,WHITE,{steps:0,sides:10,caps:false});
      pipe(kit,[[x1+.012,LEDGE,s*(cabinSide(LEDGE)-.012)],[x1-.148,ROOF,s*(cabinSide(ROOF)-.012)]],.034,WHITE,{sides:10,caps:false});
      // Forward face, beside the wheelhouse.
      wall(kit,glass,(u,h,i)=>[x1+.02-.16*(h-LEDGE)/(ROOF-LEDGE)-i,h,s*u],[[1.33,LEDGE],[cabinSide(LEDGE),LEDGE],[cabinSide(ROOF),ROOF],[1.33,ROOF]],[],{flip:s>0,inner:null});
      small(-1.33,2.68,s*(cabinSide(2.68)+.006),.28,.09,.024,'#aeb5b2',{r:.012,rx:s*-.21});
    }
    // The louvred grille of the engine room.
    small(.72,1.96,1.415,.38,.34,.04,'#8f9894',{r:.016});for(let i=0;i<6;i++)kit.box(.72,1.845+i*.046,1.437,.31,.014,.014,'#3a4347',-.5);
    wall(kit,glass,(u,h,i)=>[cabinBack(h)+i,h,u],[[-cabinSide(LEDGE)+.02,GATE.y],[cabinSide(LEDGE)-.02,GATE.y],[cabinSide(LEDGE)-.02,LEDGE],[cabinSide(ROOF),ROOF],[-cabinSide(ROOF),ROOF],[-cabinSide(LEDGE)+.02,LEDGE]],[box(-1.12,-.42,1.70,2.36)],{flip:true,screws});
    const roofRing=(d,x)=>[[-1.78+d,-1.80+d],[CABIN.port+.24-d,-1.80+d],[CABIN.port+.24-d,-1.30],[.10,-1.30],[.10,1.30],[CABIN.starboard-.06-d,1.30],[CABIN.starboard-.06-d,1.80-d],[-1.78+d,1.80-d]];
    cap(kit,roofRing(0),roofRing(.05),ROOF-.02,CABIN.roof,ORANGE,{under:INNER,r:.06,corner:.14});
    // Aft door, open towards the passengers.
    const tilt=-Math.atan(CABIN.lean/(ROOF-GATE.y));small(cabinBack(1.45)-.01,1.45,.45,.06,1.98,.78,GREY,{r:.028,rz:tilt});small(cabinBack(1.40)-.03,1.40,.45,.05,1.78,.62,'#22313a',{r:.022,rz:tilt});
    pipe(metal,[[cabinBack(1.55)-.07,1.55,.70],[cabinBack(1.40)-.07,1.40,.70]],.014,STEEL,{sides:6});

    /* Wheelhouse: three windows forward, lights along the sides, a sliding
       door to starboard and the exhaust of the heater to port. */
    const sideWall=s=>(u,h,i)=>[u,h,s*(houseSide(h)-i)],edge=(h,s)=>houseFront(h,houseSide(h));
    const lights={1:[box(2.40,2.88,2.60,3.24,.12,0),box(1.80,2.24,1.86,3.24),box(1.22,1.62,2.60,3.24),box(.52,.98,2.60,3.24,0,.08)],[-1]:[box(2.30,2.84,2.60,3.24,.10,0),box(1.56,2.16,2.60,3.24),box(1.14,1.42,2.60,3.24),box(.52,.94,2.92,3.22)]};
    for(const s of both){
      wall(kit,glass,sideWall(s),[[HOUSE.x0,FORE-.05],[edge(FORE),FORE-.05],[edge(HOUSE.sill),HOUSE.sill],[edge(HOUSE.top),HOUSE.top],[HOUSE.x0,HOUSE.top]],lights[s],{flip:s<0,screws});
      const post=(h,x)=>[x,h,s*(houseSide(h)-.008)];
      pipe(kit,[FORE-.05,HOUSE.sill,HOUSE.top].map(h=>post(h,edge(h)-.008)),.032,WHITE,{steps:0,sides:10,caps:false});
      pipe(kit,[post(FORE-.05,HOUSE.x0),post(HOUSE.top,HOUSE.x0)],.032,WHITE,{sides:10,caps:false});
      // Below the sill the front is plain; above, three panes meet at corners.
      const c=HOUSE.corner,front=(h,z,i)=>[houseFront(h,z)-i,h,z];
      wall(kit,glass,(u,h,i)=>front(h,s*u,i),[[c,FORE-.05],[houseSide(FORE),FORE-.05],[houseSide(HOUSE.sill),HOUSE.sill],[c,HOUSE.sill]],[],{flip:s>0});
      wall(kit,glass,(u,h,i)=>front(h,s*u,i),[[c,HOUSE.sill],[houseSide(HOUSE.sill),HOUSE.sill],[houseSide(HOUSE.top),HOUSE.top],[c,HOUSE.top]],[box(c+.10,houseSide(2.9)-.13,2.64,3.24)],{flip:s>0,screws});
    }
    {const c=HOUSE.corner,front=(u,h,i)=>[houseFront(h,0)-i,h,-u];
      wall(kit,glass,front,box(-c,c,FORE-.05,HOUSE.sill));wall(kit,glass,front,box(-c,c,HOUSE.sill,HOUSE.top),[box(-c+.07,c-.07,2.64,3.24)],{screws});}
    wall(kit,glass,(u,h,i)=>[HOUSE.x0+i,h,u],[[-houseSide(ROOF),ROOF],[houseSide(ROOF),ROOF],[houseSide(HOUSE.top),HOUSE.top],[-houseSide(HOUSE.top),HOUSE.top]],[box(-1.05,-.35,3.0,3.26),box(.35,1.05,3.0,3.26)],{flip:true,screws});
    const brim=(front,side,back)=>[[back,-side],[front-.24,-side],[front,-.55],[front,.55],[front-.24,side],[back,side]];
    cap(kit,brim(3.56,1.52,-.02),brim(3.28,1.41,.02),HOUSE.top-.03,HOUSE.roof,ORANGE,{under:INNER,r:.09,corner:.2});
    const panes=glass.build(new T.MeshStandardMaterial({color:'#223740',transparent:true,opacity:.66,roughness:.06,envMapIntensity:1.5,depthWrite:false}));panes.castShadow=false;panes.name='ferry-glass';scene.hull.add(panes);
    // Door rail and handle, wipers, and lamps under the brim.
    metal.box(1.75,3.31,1.375,1.35,.035,.03,STEEL);metal.box(1.88,2.45,houseSide(2.45)+.02,.03,.16,.04,BLACK);
    for(const z of [-.90,0,.90]){const x=houseFront(3.26,z)+.025;kit.box(x,3.29,z,.08,.06,.14,BLACK);kit.rod([x,3.27,z],[houseFront(2.80,z)+.03,2.80,z+.16],.011,BLACK,4);kit.rod([houseFront(3.10,z)+.03,3.12,z+.20],[houseFront(2.68,z)+.03,2.66,z+.14],.012,BLACK,4);}
    kit.box(3.12,2.20,-.75,.10,.20,.16,'#b7bdb9');
    // Portholes in the topside, three to port and two to starboard.
    for(const s of both)for(const x of s<0?[2.12,3.88,4.86]:[3.88,4.86]){const y=1.64,z=widthAt(scene,x,y,s)+.004,turn=-s*Math.atan2(widthAt(scene,x+.1,y,s)-widthAt(scene,x-.1,y,s),.2);
      metal.place(new T.TorusGeometry(.135,.034,6,20),STEEL,x,y,s*z,0,turn,0);
      for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,u=.15*Math.cos(a);screws.push([x+u*Math.cos(turn),y+.15*Math.sin(a),s*z-u*Math.sin(turn)+s*.022]);}kit.place(new T.CylinderGeometry(.125,.125,.03,18).rotateX(Math.PI/2),GLASS,x,y,s*z,0,turn,0);
    }
    // The tunnel opening of the bow thruster.
    const jet=scene.model.propulsion.bowPosition;for(const s of both)kit.place(new T.CylinderGeometry(.13,.13,.05,14),'#141a1c',jet.x,jet.y,s*(widthAt(scene,jet.x,jet.y)-.005),Math.PI/2);
    interior(kit,metal);
    // Two life rafts lie fore and aft on the cabin roof, in cradles.
    for(const [x,z] of [[-.82,-.66],[-.72,.40]]){const y=CABIN.roof+.40;
      kit.place(new T.CapsuleGeometry(.29,.62,6,18),'#f4f4ef',x,y,z,0,0,Math.PI/2);for(const d of [-.24,0,.24])kit.place(new T.TorusGeometry(.292,.016,3,18),'#8f9894',x+d,y,z,0,Math.PI/2);
      for(const d of [-.30,.30]){metal.box(x+d,CABIN.roof+.07,z,.05,.05,.58,'#8d9598');for(const q of [-.22,.22])metal.box(x+d,CABIN.roof+.12,z+q,.05,.16,.04,'#8d9598');}}
    pipe(metal,[[-1.66,CABIN.roof,-.78],[-1.66,CABIN.roof+.70,-.78],[-1.66,CABIN.roof+.70,.78],[-1.66,CABIN.roof,.78]],.019,STEEL,{round:.16,sides:6,caps:false,steps:4});
    pipe(metal,[[.02,CABIN.roof,-.52],[.02,CABIN.roof+1.02,-.52],[-.44,CABIN.roof+1.02,-.52],[-.50,CABIN.roof+.3,-.52]],.019,STEEL,{round:.16,sides:6,caps:false,steps:4});
    metal.rod([-1.56,CABIN.roof,-1.30],[-1.56,CABIN.roof+.95,-1.30],.030,STEEL,7);kit.drum(-1.56,CABIN.roof+1.0,-1.30,.05,.10,'#f2f2ea');
    // Main exhaust behind the cabin, and the heater's beside the wheelhouse.
    global.SailingBoatDetails.mark('motor',[metal,kit],()=>{
    pipe(metal,[[-1.90,1.40,-1.42],[-1.90,4.16,-1.42],[-2.20,4.52,-1.42]],.062,'#8d9598',{round:.26,sides:12,caps:false,steps:6});kit.rod([-2.17,4.484,-1.42],[-2.25,4.58,-1.42],.070,'#22272a',12);
    for(const y of [2.30,3.62])metal.place(new T.TorusGeometry(.064,.012,6,16),'#6d777b',-1.90,y,-1.42,Math.PI/2);
    });
    metal.rod([1.06,FORE,-1.55],[1.06,3.72,-1.55],.058,'#8d9598',12);metal.ball(1.06,3.725,-1.55,.072,.038,.072,'#6d777b',12);for(const y of [1.9,2.7])metal.box(1.06,y,-1.47,.14,.05,.10,STEEL);
    // Mast on two forward legs: lights on an arm forward, radars on brackets.
    const mx=.52,roof=HOUSE.roof;metal.rod([mx,CABIN.roof,0],[mx,6.55,0],.062,STEEL,10,.036);kit.rod([mx,6.5,0],[mx,7.95,0],.013,'#e8eae6',5,.005);
    for(const s of both)metal.rod([mx+.06,5.55,s*.04],[mx+1.08,roof,s*.86],.024,STEEL,6);
    const lantern=(x,y,z)=>{kit.drum(x,y,z,.052,.10,'#b9221c');kit.drum(x,y+.06,z,.055,.02,BLACK);kit.drum(x,y-.06,z,.055,.02,BLACK);};
    for(const y of [5.72,6.80]){metal.tube([[mx,y-.12,0],[mx+.50,y-.06,.30]],.016,STEEL,5);metal.tube([[mx,y-.34,0],[mx+.42,y-.09,.26]],.012,STEEL,5);global.SailingBoatDetails.mark('lights',[kit],()=>lantern(mx+.50,y+.03,.30));}
    metal.rod([mx,5.58,0],[mx-.42,5.62,-.42],.028,STEEL,6);kit.rod([mx-.42,5.6,-.42],[mx-.42,6.95,-.42],.012,'#e8eae6',5,.006);kit.rod([mx-.12,5.6,-.08],[mx-.12,7.05,-.08],.010,'#e8eae6',5,.006);
    const dome=(y,r,h,band)=>{metal.box(mx+.27,y-.10,0,.50,.05,.16,'#8d9598');metal.rod([mx,y-.30,0],[mx+.40,y-.11,0],.018,STEEL,5);kit.drum(mx+.46,y-.045,0,r,.06,band,r*.98,22);kit.drum(mx+.46,y+h*.35,0,r,h*.75,'#f4f5f1',r*.93,22);kit.drum(mx+.46,y+h*.80,0,r*.93,h*.18,'#f4f5f1',r*.70,22);};
    dome(4.58,.31,.22,'#a8443a');dome(5.26,.25,.20,'#2f4f9a');
    kit.rod([mx+.98,roof,-.55],[mx+.98,roof+1.30,-.55],.011,'#e8eae6',5,.006);
    // Horn, searchlight, two ventilators and the forward lamp on the roof.
    global.SailingBoatDetails.mark('horn',[metal],()=>{
    metal.place(new T.ConeGeometry(.11,.34,14,1,true),STEEL,mx+.52,4.22,.10,0,0,Math.PI/2);
    });
    global.SailingBoatDetails.mark('searchlight',[metal,kit],()=>{
    metal.drum(2.86,roof+.14,.18,.045,.28,'#e4e6e2');kit.place(new T.CylinderGeometry(.15,.11,.20,18),'#dfe3e0',2.88,roof+.42,.18,0,0,-Math.PI/2);kit.place(new T.CylinderGeometry(.135,.135,.02,18),'#f8f3d8',2.99,roof+.42,.18,0,0,-Math.PI/2);
    });
    for(const [x,z] of [[2.72,-.78],[2.08,-.92]]){small(x,roof+.11,z,.44,.22,.28,BLACK,{r:.06});for(let i=0;i<3;i++)kit.box(x,roof+.065+i*.055,z,.475,.018,.315,'#3a4347');soft(kit,x,roof+.235,z,.48,.05,.32,BLACK,{seg:3,r:.025});}
    kit.drum(2.5,roof+.08,.85,.06,.16,'#30383c');kit.ball(2.5,roof+.16,.85,.066,.04,.066,'#30383c',10);
    // Rail round the foredeck, in three heights. It stands on the bulwark.
    const foot=(q,s)=>{const x=Math.min(q,5.93),y=sheer(x,s);return [x,y,s*Math.max(.05,widthAt(scene,x,y-.01,s)-.05)];};
    // Each height is one tube round the bow. The top one turns down to the deck
    // at both ends.
    const run=(h,s,from,to,n=16)=>Array.from({length:n+1},(_,i)=>{const [x,y,z]=foot(mix(from,to,i/n),s);return [x+h*.10*smooth(4,6,x),y+h,z];});
    const from={1:2.62,[-1]:1.0};
    for(const h of [.88,.60,.30]){
      const line=[...run(h,1,from[1],5.93),...run(h,-1,from[-1],5.93).reverse()],bow=[16,17];
      if(h===.88){line.unshift(foot(from[1],1));line.push(foot(from[-1],-1));rail(metal,line,[1,...bow.map(i=>i+1),line.length-2],.024,6,STEEL,.16);}
      else rail(metal,line,bow,.019,6,STEEL,.16);
    }
    for(const s of both){
      if(s>0){rail(metal,[foot(.75,s),...run(.42,s,.75,1.75,3),foot(1.75,s)],[1,4],.021,6,STEEL,.12);metal.tube(run(.20,s,.75,1.75,3),.017,STEEL,5);}
      for(const x of [...(s<0?[1.9,2.8]:[]),3.7,4.6,5.4,5.93]){const [a,b,c]=foot(x,s);metal.rod([a,b,c],[a+.88*.10*smooth(4,6,a),b+.88,c],.019,STEEL,6);}
      small(2.55,1.96,s*1.92,.28,.035,.06,'#8d9598',{r:.015});}
    // Keel, skeg and propeller shaft.
    kit.box(-1.1,-1.45,0,5.6,1.16,.22,RED);kit.box(-4.55,-1.98,0,2.6,.10,.18,RED);kit.box(-4.1,-1.2,0,.8,.65,.30,RED);metal.rod([-4.2,-1.35,0],[-5.0,-1.35,0],.05,'#a58a4c',8);
    kit.place(new T.TorusGeometry(.30,.065,8,22),'#ef5a2a',cabinBack(1.75)-.06,1.75,-.05,0,Math.PI/2,0);
    return {anchor,vaneAt:[mx,6.62,0],vaneSize:.6,staff:[-5.95,1.95,1.55],ferry:true};
  }
  // The bridge as the skipper sees it. The front windows look over the desk.
  function interior(kit,metal){
    const floor=global.TackFerryPeople.FLOOR;kit.box(1.52,floor-.02,0,2.92,.05,2.72,'#4f4a42');for(const s of [-1,1])kit.box(1.52,(floor+FORE)/2-.02,s*1.35,2.92,FORE-floor+.02,.03,GREY);for(const x of [.6,1.4,2.2])kit.box(x,3.318,0,.03,.015,2.5,'#c9c3b2');
    // Desk: a low front and a sloping top with the instruments.
    kit.box(2.62,(floor+FORE+.76)/2,0,.36,FORE+.76-floor,2.40,WOOD);kit.quad([2.41,2.36,1.20],[2.88,2.52,1.20],[2.88,2.52,-1.20],[2.41,2.36,-1.20],DARK);kit.box(2.43,2.33,0,.06,.07,2.42,WOOD);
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
    kit.box(.80,2.18,.0,.46,.09,.50,DARK);kit.box(.58,2.52,.0,.08,.62,.48,DARK,0,0,.12);metal.drum(.80,(floor+2.14)/2,0,.045,2.14-floor,STEEL);
    kit.box(.45,1.98,-1.08,.95,.08,.42,'#2f4a5a');kit.box(.45,(floor+1.94)/2,-1.08,.95,1.94-floor,.38,WOOD);
    kit.box(1.6,3.31,0,.30,.03,.14,'#fffbe8');
  }
  // Small things that only show close to, on High and Ultra: seams in the decks
  // and the plating, bolts in the fender, coiled lines, rails on the roofs,
  // boards behind the sidelights and the bands of the lifebuoy. One mesh.
  function closeDetail(scene){
    const T=scene.T,kit=new global.SailingBoatDetails.Kit(T),both=[-1,1],x0=scene.model.hullSections[0][0],SEAM='#566264',PLATE='#d9dbd6',{soft,pipe}=global.TackCraftKit;
    // Planks on the open deck aft and on the foredeck.
    for(let z=-1.55;z<=1.56;z+=.22)kit.box(-4.02,GATE.y+.002,z,4.1,.004,.014,SEAM);
    for(let z=-1.1;z<=1.11;z+=.22){const end=Math.abs(z)<.6?4.9:4.4;kit.box((3.1+end)/2,FORE+.002,z,end-3.1,.004,.014,SEAM);}
    for(const s of both){
      // Bolt heads along the upper fender and welded seams in the plating.
      for(let x=x0+.3;x<6;x+=.34){const y=fender(x);kit.box(x,y,s*(widthAt(scene,x,y)+.078),.035,.035,.012,'#8b9295');}
      for(let x=-5.6;x<5;x+=1.15){
        const low=fender(x)+.09,high=Math.min(sheer(x,s),1.85)-.05;
        for(let k=0;k<5;k++){const a=mix(low,high,k/5),b=mix(low,high,(k+1)/5);if(b>low+.01)kit.rod([x,a,s*(widthAt(scene,x,a,s)+.002)],[x,b,s*(widthAt(scene,x,b,s)+.002)],.006,PLATE,4);}
      }
      // Draught marks at stem and quarter.
      for(const x of [-5.75,5.2])for(let k=0;k<5;k++){const y=.16+k*.17;kit.box(x,y,s*(widthAt(scene,x,y,s)+.004),k%2?.09:.15,.035,.008,'#e8e8e2');}
      // A rail along the cabin roof, clear of the rafts.
      for(let x=-1.12;x<-.5;x+=.56)kit.rod([x,CABIN.roof,s*1.70],[x,CABIN.roof+.34,s*1.70],.014,STEEL,5);
      pipe(kit,[[-1.66,CABIN.roof,s*1.70],[-1.66,CABIN.roof+.34,s*1.70],[0,CABIN.roof+.34,s*1.70],[0,CABIN.roof,s*1.70]],.018,STEEL,{round:.14,sides:6,caps:false,steps:4});
      // Grab rail along the wheelhouse roof and a board behind each sidelight.
      for(let x=1.1;x<=2.0;x+=.8)kit.rod([x,HOUSE.roof,s*1.20],[x,HOUSE.roof+.12,s*1.20],.012,STEEL,5);
      pipe(kit,[[.3,HOUSE.roof,s*1.20],[.3,HOUSE.roof+.12,s*1.20],[2.7,HOUSE.roof+.12,s*1.20],[2.7,HOUSE.roof,s*1.20]],.015,STEEL,{round:.08,sides:6,caps:false,steps:3});
      soft(kit,2.46,3.50,s*1.555,.42,.22,.03,BLACK,{seg:3,r:.014});soft(kit,2.27,3.50,s*1.60,.03,.22,.11,BLACK,{seg:3,r:.014});
      // Coiled lines by the mooring posts.
      for(const [x,y,z] of [[-5.45,GATE.y,1.30],[4.55,FORE,.80]])for(let i=0;i<4;i++)kit.place(new T.TorusGeometry(.20-.012*i-.03*(i%2),.018,5,18),'#d3c59e',x,y+.02+.03*i,s*z,Math.PI/2);
    }
    // Screw heads round the windows and portholes.
    for(const p of scene.ferryScrews||[])kit.place(new T.OctahedronGeometry(.011),'#5d666a',...p);
    // White bands and the line round the lifebuoy on the cabin.
    const bx=cabinBack(1.75)-.06;
    for(let i=0;i<4;i++)kit.place(new T.TorusGeometry(.30,.069,10,5,.34).rotateZ(i*Math.PI/2+.6).rotateY(Math.PI/2),'#f4f2ea',bx,1.75,-.05);
    // Mushroom vents and a hatch with its hinges on the roofs and foredeck.
    for(const [x,z] of [[-1.35,1.05],[-1.0,1.15]]){kit.drum(x,CABIN.roof+.09,z,.05,.18,'#8d9598');kit.ball(x,CABIN.roof+.19,z,.11,.05,.11,'#c9cecc',10);}
    soft(kit,4.70,FORE+.04,-.55,.5,.08,.5,'#c3c8c4',{seg:3,r:.035});for(const d of [-.16,.16])kit.box(4.45,FORE+.08,-.55+d,.06,.025,.09,DARK);
    const mesh=kit.build(scene.deckMaterial);mesh.name='ferry-close';mesh.castShadow=false;return mesh;
  }
  const JACKETS=['#b2503c','#33506b','#657a4e','#c39b45','#4c4a57','#8d9fa8'];
  // Nobody in particular. She looks along x; the people on the quays are the same.
  const JACKET='#ffffff',LEGS='#39434a',SKIN='#d3a184',HAIR='#4d3a2c',SHOE='#23282b';
  function figure(kit,seated=false){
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
    return kit;
  }
  function vehicle(scene,material,c='#3f6f91'){
    const Kit=global.SailingBoatDetails.Kit,kit=new Kit(scene.T);
    kit.box(0,.52,0,3.4,.52,1.52,c);kit.box(-.15,1.02,0,1.85,.52,1.36,GLASS);kit.box(-.15,1.30,0,1.70,.06,1.34,c);
    for(const x of [-1.08,1.08])for(const z of [-.72,.72])kit.place(new scene.T.CylinderGeometry(.29,.29,.18,14),'#17191a',x,.29,z,Math.PI/2);
    for(const z of [-.55,.55]){kit.box(1.71,.60,z,.03,.13,.26,'#f7f3dd');kit.box(-1.71,.62,z,.03,.13,.22,'#a92a24');}
    const mesh=kit.build(material);mesh.name='ferry-car';return mesh;
  }
  function build(scene){
    const T=scene.T,m=scene.model,Kit=global.SailingBoatDetails.Kit;
    scene.hullMesh=shell(scene);lettering(scene);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.6,envMapIntensity:.3});scene.deckMaterial=paint;
    const gate=new Kit(T);gate.box(0,GATE.length/2,0,.07,GATE.length,GATE.half*2-.04,WHITE);gate.box(.045,GATE.length/2,0,.03,GATE.length-.08,GATE.half*2-.2,DECK);
    for(let i=1;i<6;i++)gate.box(.068,i*.25,0,.02,.04,GATE.half*2-.25,'#a8b2b2');gate.box(-.045,.93,0,.03,.09,GATE.half*2-.04,BLACK);gate.box(-.045,.70,0,.03,.08,GATE.half*2-.04,BLACK);
    const ramp=new T.Group();ramp.position.set(GATE.x,GATE.y,0);ramp.add(gate.build(paint));scene.hull.add(ramp);ramp.name='ferry-gate';
    // The flap hangs folded on the outside while the gate is up.
    const lip=new Kit(T),reach=global.TackFerryPeople.GATE.flap;lip.box(0,reach/2,0,.045,reach,GATE.half*2-.30,WHITE);lip.box(.028,reach/2,0,.02,reach-.06,GATE.half*2-.42,DECK);
    const flap=lip.build(paint);flap.position.set(-.02,GATE.length,0);ramp.add(flap);
    const wires=[-1,1].map(()=>scene.mesh(new T.CylinderGeometry(.013,.013,1,5),new T.MeshStandardMaterial({color:'#4a5458',roughness:.6}),scene.hull));
    const blade=new Kit(T);blade.box(-.42,-.62,0,.85,1.24,.07,RED);blade.rod([0,.1,0],[0,.9,0],.045,'#7c8589');
    scene.rudder=new T.Group();scene.rudder.position.set(m.rudderX+.2,-.72,0);scene.rudder.add(blade.build(paint));scene.hull.add(scene.rudder);
    const screw=new Kit(T);screw.place(new T.CylinderGeometry(.09,.06,.24,10),'#a58a4c',0,0,0,0,0,Math.PI/2);
    for(let i=0;i<4;i++){const a=i*Math.PI/2;screw.box(0,.27*Math.cos(a),.27*Math.sin(a),.05,.36,.20,'#a58a4c',a,.55,0);}
    const propeller=screw.build(paint);propeller.position.set(-5.12,-1.35,0);scene.hull.add(propeller);
    // The skipper and the passengers are in ferry-people.js.
    const P=global.TackFerryPeople,people=new P.People(scene,paint),skipper=P.skipper(scene);
    const car=vehicle(scene,paint);car.position.set(-4.0,GATE.y,0);car.rotation.y=Math.PI;car.visible=false;scene.hull.add(car);
    const shoreCar=vehicle(scene,paint);shoreCar.visible=false;scene.scene.add(shoreCar);
    const leftCar=vehicle(scene,paint);leftCar.visible=false;scene.scene.add(leftCar);
    const coats=[car.geometry,...['#8d3a33','#c9cac4'].map(c=>vehicle(scene,paint,c).geometry)];
    const lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.07,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(2.5,3.50,1.60,'#3dff8b'),lamp(2.5,3.50,-1.60,'#ff4030'),lamp(1.08,5.75,.30,'#fffbe0'),lamp(-6.1,2.05,0,'#fffbe0')];
    // A beam only shows in what hangs in the air: soft at its sides, strongest at the lamp.
    const beam=scene.mesh(new T.ConeGeometry(2.6,24,20,1,true),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{strength:{value:.02}},
      vertexShader:'varying vec2 along;varying vec3 face,eye;void main(){along=uv;vec4 mv=modelViewMatrix*vec4(position,1.);face=normalMatrix*normal;eye=-mv.xyz;gl_Position=projectionMatrix*mv;}',
      fragmentShader:'uniform float strength;varying vec2 along;varying vec3 face,eye;void main(){float side=abs(dot(normalize(face),normalize(eye)));gl_FragColor=vec4(vec3(1.,.93,.70),strength*pow(side,1.6)*along.y*along.y);\n#include <colorspace_fragment>\n}'}),scene.hull);
    // Over the sea, which is drawn after it would otherwise be.
    beam.renderOrder=5;
    beam.rotation.z=Math.PI/2-.10;beam.position.set(14.8,2.85,.62);beam.visible=false;
    // Wheel and engine lever move with the ship.
    const wheelKit=new Kit(T);wheelKit.place(new T.TorusGeometry(.23,.018,7,26),WOOD,0,0,0,0,Math.PI/2,0);for(let i=0;i<6;i++){const a=i*Math.PI/3;wheelKit.rod([0,0,0],[0,Math.cos(a)*.27,Math.sin(a)*.27],.011,i?'#b98a4a':'#f3efe2',5);}
    // The king spoke: up when the wheel is amidships.
    wheelKit.ball(0,.255,0,.026,.034,.034,'#f3efe2',8);wheelKit.ball(0,0,0,.03,.04,.04,'#c9a24e',8);
    const wheel=wheelKit.build(paint);wheel.rotation.order='ZXY';wheel.rotation.z=.25;wheel.position.set(2.30,2.52,0);scene.hull.add(wheel);
    const leverKit=new Kit(T);leverKit.rod([0,0,0],[0,.17,0],.011,STEEL,6);leverKit.ball(0,.18,0,.03,.03,.03,'#1b1f22',8);const lever=leverKit.build(paint);lever.position.set(2.53,2.43,.42);scene.hull.add(lever);
    // The skipper's eyes, for the camera in the wheelhouse.
    const head=new T.Object3D();head.position.set(1.18,3.16,.0);head.rotation.y=Math.PI/2;scene.hull.add(head);scene.helmPerson={head,cap:new T.Object3D(),brim:new T.Object3D(),glasses:new T.Object3D()};
    scene.ferry={lit:{ramp:[ramp],bridge:[wheel,lever],motor:[propeller]},wheel,lever,skipper,effects:new global.TackFerryEffects(scene),ramp,flap,wires,propeller,people,car,shoreCar,leftCar,coats,lamps,beam,spin:0,time:0,detach:()=>{scene.scene.remove(shoreCar);scene.scene.remove(leftCar);coats.forEach(g=>g.dispose());people.dispose();scene.ferry.effects.dispose();}};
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
  // Metres of lift and radians of roll when the screw fights the water.
  const SHUDDER={lift:.00255,roll:.00102};
  // The big diesels shake her slowly and heavily.
  function shake(scene,s,f,m){
    const b=global.TackShake.hull('ferry',scene,s,m.diesels?.[0]?.rpm||0);f.lever.rotation.x=b.roll*9;f.wheel.rotation.y=b.pitch*9;
    // With the screw fighting her way a fine tremor runs through the stern: she
    // turns about a point at the stem, a few millimetres aft and none forward.
    const a=m.shudder||0;if(!a)return;
    const y=a*SHUDDER.lift*Math.sin(s.time*2*Math.PI*9);scene.hull.position.y+=y;
    if(scene.cameraMode!==global.SailingSettings?.FIRST_PERSON_CAMERA){scene.hull.rotation.z-=y/6;scene.hull.rotation.x+=a*SHUDDER.roll*Math.sin(s.time*2*Math.PI*11);}
  }
  function update(scene,s,env){
    const f=scene.ferry,m=s.motor||{},P=global.TackFerryPeople,{ramp}=f;
    // The close detail is made the first time it is wanted.
    const fine=scene.quality==='high';
    if(fine&&!f.close){f.close=closeDetail(scene);scene.hull.add(f.close);}
    if(f.close)f.close.visible=fine;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    f.spin=(f.spin+dt*(m.shaft||0)*scene.model.propulsion.revs*Math.PI*2)%(Math.PI*2);f.propeller.rotation.x=f.spin;
    scene.rudder.rotation.y=s.rudder||0;turnWheel(f,s,dt);f.lever.rotation.z=-(m.order||0)*.75;
    shake(scene,s,f,m);
    // The skipper would block the view from the skipper's own eyes.
    f.skipper.group.visible=scene.isRemoteActor||scene.cameraMode!==4;P.pose(scene,f.skipper,f,s,m,dt);
    f.effects.update(scene,s,dt,env);
    // Down means a slope up to the quay, which lies above the aft deck.
    const b=global.SailingFerry.nearestBerth(s),near=!!b&&b.distance<140,open=m.ramp||0;ramp.rotation.z=open*(Math.PI/2-P.slope(scene,b));f.flap.rotation.z=(1-smooth(.45,.92,open))*Math.PI*.985;
    for(const [i,side] of [-1,1].entries()){
      const a=ramp.rotation.z;scene.rod(f.wires[i],[GATE.x+.05,1.86,side*(GATE.half+.02)],[GATE.x-Math.sin(a)*1.30,GATE.y+Math.cos(a)*1.30,side*(GATE.half-.05)]);
    }
    for(const lamp of f.lamps)lamp.visible=!!m.lights;f.beam.visible=!!m.searchlight;
    const air=scene.atmosphere,haze=Math.min(1,1.6*Math.max(air?.fog||0,.6*(air?.sunWarmth||0),.25*Math.max(0,(air?.clouds||0)-.5)));
    f.beam.material.uniforms.strength.value=.03+.32*haze;
    f.people.update(s,m,b,near,ramp.rotation.z);P.car(scene,f,s,m,b,near,dt,ramp.rotation.z);
  }
  global.TackFerry={build,update,fittings,figure,FIGURE:{JACKET,LEGS,SKIN,HAIR,SHOE,JACKETS}};
  Object.assign(global.TackBoatViews??={},{ferry:global.TackFerry});
})(globalThis);
