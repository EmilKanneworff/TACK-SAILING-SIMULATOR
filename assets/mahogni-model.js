/* Mahogni V12, drawn over the lines the simulation floats on. The deck, the
   screen, the seats and the chrome were read off photographs of varnished
   runabouts from the 1960s. Everything fixed is merged into a few meshes; the
   wheel, the levers, the propellers, the rudders and the skipper follow the
   simulation. */
(function(global){
  'use strict';
  const {loft,pipe,frames,eye,pad:cushion,wiper,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const IVORY='#ece3cb',PIPING='#1c7f8a',TURQUOISE='#268592',CHROME='#e6eaec',DARK='#14100d',BOTTOM='#d4d4ca',PALE='#f7f4ea',BRONZE='#b98f55',STEEL='#b9c0c2',SHIRT='#efe9da',TROUSERS='#c9bd9f';
  // Tints laid over the picture of the wood.
  const WOOD='#ffffff',BOARD='#ffe9d6',KING='#b98a7c';
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n)),lines=()=>global.PowerboatLines.LINES.mahogni;
  const P3=(x,y,z)=>({x,y,z}),less=(a,b)=>a.map((v,k)=>v-b[k]),plus=(a,b,t=1)=>a.map((v,k)=>v+b[k]*t),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];},cross=(a,b)=>unit([a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]);
  const STERN=-4.15,STEM=4.30,RAKE=.15,BULGE=.09,FLOOR=-.06;
  // Wheel, levers and the seat behind them, on the port side.
  const HELM={wheel:[.62,.765,-.46],lean:-.42,rim:.19,lever:[.985,.615,-.055],hip:[.10,.445,-.46]};
  // The dashboard: x and y down its face, and the way it looks.
  const DASH={top:[1.060,.822],low:[1.000,.580],up:[.2406,.9706,0],out:[-.9706,.2406,0]};
  const onDash=(z,y,w=0)=>{const t=(DASH.top[1]-y)/(DASH.top[1]-DASH.low[1]);return [mix(DASH.top[0],DASH.low[0],t)+DASH.out[0]*w,y+DASH.out[1]*w,z];};
  // Foot of the ensign's staff. Its lower third is under the deck.
  const STAFF=[-3.72,.255,0];

  /* ---- The shape ------------------------------------------------------- */
  // Up the side at x: 0 at the chine, 1 where she is widest, 2 at the deck.
  // Hollow and flared forward, round and falling in aft.
  function flank(x,t){
    const L=lines(),cy=L.chineY(x),cz=L.chineZ(x),sy=L.side.y(x),sz=L.side.z(x),hy=L.sheer.y(x),hz=L.sheer.z(x),h=sy-cy,w=sz-cz,f=smooth(.4,2.9,x),lean=mix(0,.46,f)*w,rise=.35*h;
    if(t<=1){const u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return [x,a*cy+b*(cy+.36*h)+c*(sy-rise)+d*sy,a*cz+b*(cz+w*mix(.72,.10,f))+c*(sz-lean)+d*sz];}
    const q=t-1,u=1-q,l=Math.hypot(lean,rise)||1,k=(hy-sy)*.5;
    return [x,u*u*sy+2*u*q*(sy+rise/l*k)+q*q*hy,u*u*sz+2*u*q*(sz+lean/l*k)+q*q*hz];
  }
  // A point on her side at a height, and the way the side faces there.
  function onSide(x,y,out=0,side=1){
    const at=(X,Y)=>{let a=0,b=2;for(let i=0;i<22;i++){const m=(a+b)/2;if(flank(X,m)[1]<Y)a=m;else b=m;}return flank(X,(a+b)/2);};
    const p=at(x,y),d=.004,n=cross(less(at(x+d,y),at(x-d,y)),less(at(x,y+d),at(x,y-d))),s=n[2]<0?-1:1;
    return {p:[p[0]+n[0]*s*out,p[1]+n[1]*s*out,(p[2]+n[2]*s*out)*side],n:[n[0]*s,n[1]*s,n[2]*s*side]};
  }
  const raked=(x,y)=>{const L=lines(),a=L.chineY(x),b=L.sheer.y(x);return x+RAKE*clamp((y-a)/(b-a),0,1)**1.2*Math.max(0,1-(x-STERN)/.6);};
  // The aft edge of the deck, curved like the transom under it.
  const tail=z=>STERN+RAKE-BULGE*(1-Math.min(1,Math.abs(z)/.9)**2);
  const CROWN=.085,LIFT=.036,ROUND=.075,crown=x=>CROWN*Math.min(1,lines().sheer.z(x)/1.2);
  function deckAt(x,z){
    const L=lines(),w=L.sheer.z(x),r=Math.abs(z),q=1-clamp((w-r)/Math.min(ROUND,w*.7),0,1),a=Math.min(1,r/w),s=1-clamp((x-tail(z))/.07,0,1),k=Math.sqrt(1-s*s);
    return L.sheer.y(x)+LIFT*Math.min(1,w/.25)*Math.sqrt(1-q*q)*k+crown(x)*(1-a*a)*(.5+.5*k);
  }
  const deckNormal=p=>{const [x,,z]=p,d=.0015,w=lines().sheer.z(x),a=Math.min(z+d,w),b=Math.max(z-d,-w),c=Math.max(x-d,tail(z));return unit([-(deckAt(x+d,z)-deckAt(c,z))/(x+d-c),1,-(deckAt(x,a)-deckAt(x,b))/(a-b)]);};
  // Where the glass stands on deck, seen from above.
  const screenAt=z=>1.66-.60*Math.min(1.1,Math.abs(z)/.98)**2.5;
  const boot=x=>.060+.055*((x-STERN)/8.45)**2;

  /* ---- Sheets of points ------------------------------------------------ */
  // Rows of [x,y,z] or [x,y,z,u,v], turned so that they face `out`.
  function skin(T,rows,out,normal){
    const w=rows[0].length,position=[],uv=[],index=[],g=new T.BufferGeometry();
    for(const row of rows)for(const p of row){position.push(p[0],p[1],p[2]);if(p.length>3)uv.push(p[3],p[4]);}
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<w-1;j++){const a=i*w+j,b=a+w;index.push(a,b,a+1,a+1,b,b+1);}
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();
    const n=g.attributes.normal,p=g.attributes.position;let way=0;
    for(let i=0;i<n.count;i++){const at=[p.getX(i),p.getY(i),p.getZ(i)];way+=dot([n.getX(i),n.getY(i),n.getZ(i)],typeof out==='function'?out(at):out);}
    if(way<0){for(let i=0;i<index.length;i+=3){const a=index[i+1];index[i+1]=index[i+2];index[i+2]=a;}g.setIndex(index);for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));}
    if(normal)for(let i=0;i<n.count;i++)n.setXYZ(i,...normal([p.getX(i),p.getY(i),p.getZ(i)]));
    if(uv.length){g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.userData.grain=true;}
    return g;
  }
  const sheet=(kit,rows,color,out,normal)=>kit.add(skin(kit.T,rows,out,normal),color);
  const mirror=(side,rows)=>side>0?rows:rows.map(r=>r.map(p=>[p[0],p[1],-p[2],...p.slice(3)]));
  /* Cuts a sheet along the lines where `level` passes the given limits, so each
     band has its own colour and a clean edge. `lay` names kit and colour from
     the lowest band up; a third entry leaves the place in the wood to the kit. */
  function bands(T,g,level,limits,lay){
    const p=g.attributes.position,n=g.attributes.normal,t=g.attributes.uv,index=g.index,out=lay.map(()=>[]);
    const read=i=>[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),t?t.getX(i):0,t?t.getY(i):0],at=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k));
    const keep=(poly,limit,above)=>{const list=[];poly.forEach((a,i)=>{const b=poly[(i+1)%poly.length],u=(level(a)-limit)*above,v=(level(b)-limit)*above;if(u>=0)list.push(a);if(u*v<0)list.push(at(a,b,u/(u-v)));});return list;};
    for(let i=0;i<index.count;i+=3){const face=[read(index.getX(i)),read(index.getX(i+1)),read(index.getX(i+2))];
      lay.forEach((_,k)=>{let poly=face;if(k)poly=keep(poly,limits[k-1],1);if(k<limits.length&&poly.length)poly=keep(poly,limits[k],-1);for(let j=1;j<poly.length-1;j++)out[k].push(poly[0],poly[j],poly[j+1]);});}
    out.forEach((list,k)=>{if(!list.length)return;const [kit,color,own]=lay[k],h=new T.BufferGeometry(),flat=(a,b)=>new T.Float32BufferAttribute(list.flatMap(v=>v.slice(a,b)),b-a);
      h.setAttribute('position',flat(0,3));h.setAttribute('normal',flat(3,6));if(t&&!own){h.setAttribute('uv',flat(6,8));h.userData.grain=true;}kit.add(h,color);});
    g.dispose();
  }
  // A shape of [inwards, up] carried along a path of {p:[x,z], n:[x,z], y}.
  const sweep=(kit,path,shape,color,out)=>sheet(kit,path.map((q,i)=>shape(q,i).map(([a,b])=>[q.p[0]+q.n[0]*a,q.y+b,q.p[1]+q.n[1]*a])),color,out);
  // A block with rounded edges, three faces to a side.
  function block(kit,x,y,z,sx,sy,sz,color,{r=.01,rx=0,ry=0,rz=0}={}){
    const T=kit.T,h=[sx/2,sy/2,sz/2],R=Math.min(r,...h),g=new T.BoxGeometry(2,2,2,3,3,3),p=g.attributes.position,n=g.attributes.normal;
    for(let i=0;i<p.count;i++){const inner=[p.getX(i),p.getY(i),p.getZ(i)].map((v,k)=>Math.sign(v)*(h[k]-R)),d=unit([p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.abs(v)>.9?v:0));p.setXYZ(i,...plus(inner,d,R));n.setXYZ(i,...d);}
    kit.place(g,color,x,y,z,rx,ry,rz);
  }
  // A thin tube through points that already lie on a smooth line.
  function hose(kit,points,r,color,sides=6){
    const T=kit.T,rings=frames(T,points).map(f=>range(0,Math.PI*2,sides).map(a=>f.p.clone().addScaledVector(f.side,Math.cos(a)*r).addScaledVector(f.lift,Math.sin(a)*r).toArray())),g=skin(T,rings,[0,1,0]),n=g.attributes.normal,p=g.attributes.position,w=sides+1;
    rings.forEach((ring,i)=>ring.forEach((_,j)=>{const k=i*w+j,c=points[i];n.setXYZ(k,(p.getX(k)-c[0])/r,(p.getY(k)-c[1])/r,(p.getZ(k)-c[2])/r);}));
    // The turning of the faces follows from the first one.
    const x=g.index,at=i=>[p.getX(x.getX(i)),p.getY(x.getX(i)),p.getZ(x.getX(i))],m=cross(less(at(1),at(0)),less(at(2),at(0)));if(dot(m,[n.getX(x.getX(0)),n.getY(x.getX(0)),n.getZ(x.getX(0))])<0){const list=[];for(let i=0;i<x.count;i+=3)list.push(x.getX(i),x.getX(i+2),x.getX(i+1));g.setIndex(list);}
    kit.add(g,color);
  }
  /* An upholstered pad: a across the channels, b along them, c out of it. */
  function pad(kit,{o,a,b,c},W,D,H,color,{n=0,p=7,deep=.012,round=10,rows=8}={}){
    const across=n?[...range(-1,1,n*3),-.99,-.965,.965,.99]:[-1,-.985,-.95,-.88,-.6,0,.6,.88,.95,.985,1],e=2/p;across.sort((x,y)=>x-y);
    const list=across.map(u=>{const end=Math.max(0,1-Math.abs(u)**round)**.25,ridge=n?deep*(Math.abs(Math.sin((u+1)/2*n*Math.PI))**.6-1):0;
      return range(0,Math.PI,rows).map(t=>{const k=Math.cos(t),s=Math.sin(t),v=Math.sign(k)*Math.abs(k)**e*(.96+.04*end),h=Math.max(0,s)**e*(H+ridge)*end;return o.map((q,i)=>q+a[i]*u*W/2+b[i]*v*D/2+c[i]*h);});});
    sheet(kit,list,color,c);
  }

  /* ---- Wood ------------------------------------------------------------ */
  // Along her the picture repeats after 4.3 m. The planks of the side fill the
  // upper three quarters of it, one plain board the rest.
  const TILE=4.3,fold=t=>{const q=((t%2)+2)%2;return .012+.226*(q>1?2-q:q);},plain=(u,k)=>[u/TILE,fold(k)];
  // A kit that also remembers where in the wood each point lies.
  function timber(T){
    const kit=new global.SailingBoatDetails.Kit(T),uv=[],add=kit.add,build=kit.build;kit.along='x';
    kit.add=(geometry,color,matrix)=>{
      const own=geometry.userData.grain&&Array.from(geometry.attributes.uv.array),from=kit.position.length;add.call(kit,geometry,color,matrix);if(own){for(const v of own)uv.push(v);return;}
      for(let i=from;i<kit.position.length;i+=3){const [x,y,z]=kit.position.slice(i,i+3),[nx,ny]=kit.normal.slice(i,i+2);
        uv.push(...(kit.along==='x'?plain(x,(Math.abs(ny)>.6?z:y)/.30+3):plain(z+7.3,(Math.abs(nx)>.6?y:x)/.30+3)));}};
    kit.build=material=>{const mesh=build.call(kit,material);mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return mesh;};
    return kit;
  }
  let pictures;
  function woods(T){
    if(pictures)return pictures;let seed=8451;const next=()=>(seed=seed*16807%2147483647)/2147483647,between=(a,b)=>a+(b-a)*next();
    const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d');};
    // Fine lines along the board, drawn again one length on so the ends meet.
    const grain=(q,w,y0,h,count,tones)=>{q.save();q.beginPath();q.rect(0,y0,w,h);q.clip();
      for(let i=0;i<count;i++){const [ink,low,high]=tones[Math.floor(next()*tones.length)],x=between(0,w),l=between(.10,.55)*w,y=y0+between(0,h),b=between(-5,5),d=between(-3,3);q.strokeStyle=ink;q.globalAlpha=between(low,high);q.lineWidth=between(.6,2.4);
        for(const s of [-w,0]){q.beginPath();q.moveTo(x+s,y);q.bezierCurveTo(x+s+l*.3,y+b,x+s+l*.7,y-b,x+s+l,y+d);q.stroke();}}
      q.restore();};
    // Broad bands across the board, where the light turns in the wood.
    const figure=(q,w,y0,h,count)=>{q.save();q.beginPath();q.rect(0,y0,w,h);q.clip();for(let i=0;i<count;i++){const x=between(0,w),r=between(30,150),c=next()>.5?'214,120,62':'42,12,4',a=between(.05,.15);for(const s of [-w,0,w]){const g=q.createLinearGradient(x+s-r,0,x+s+r,0);g.addColorStop(0,`rgba(${c},0)`);g.addColorStop(.5,`rgba(${c},${a})`);g.addColorStop(1,`rgba(${c},0)`);q.fillStyle=g;q.fillRect(x+s-r,y0,2*r,h);}}q.restore();};
    const q=canvas(2048,1024),reds=['#6a220b','#752910','#5e1f09','#7e3012','#66200b','#70270e','#61210a','#782c11'],red=[['#200803',.10,.34],['#381006',.10,.30],['#a5502a',.05,.17]];
    for(let i=0;i<9;i++){const y=i*96,h=i<8?96:256;q.fillStyle=reds[i%8];q.fillRect(0,y,2048,h);figure(q,2048,y,h,i<8?16:30);grain(q,2048,y,h,i<8?130:330,red);}
    for(let i=0;i<9;i++){const y=i*96;q.globalAlpha=.85;q.fillStyle='#230a04';q.fillRect(0,y-1.2,2048,2.4);q.globalAlpha=.22;q.fillStyle='#d98a55';q.fillRect(0,y+1.6,2048,1.1);
      if(i<8){const x=between(200,1900);q.globalAlpha=.6;q.fillStyle='#230a04';q.fillRect(x,y,2,96);}}
    const d=canvas(1024,512),honey=['#b9824a','#c08a50','#af7840','#c69158','#b47d45','#bc874e','#ad7841','#c28e56'],tan=[['#7d5026',.08,.24],['#94652f',.08,.24],['#ecca92',.08,.22]];
    for(let i=0;i<8;i++){const y=i*64;d.fillStyle=honey[i];d.fillRect(0,y,1024,64);grain(d,1024,y,64,70,tan);d.globalAlpha=.55;d.fillStyle='#5b3417';d.fillRect(between(80,940),y,2.2,64);d.globalAlpha=1;}
    for(let i=0;i<=8;i++){const y=i*64;d.fillStyle='#f1e2bd';d.fillRect(0,y-4,1024,8);d.globalAlpha=.4;d.fillStyle='#6b4120';d.fillRect(0,y+4,1024,1.4);d.fillRect(0,y-5.4,1024,1.4);d.globalAlpha=1;}
    const map=c=>{const t=new T.CanvasTexture(c.canvas);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.userData.sharedGraphics=true;return t;};
    return pictures={red:map(q),deck:map(d)};
  }

  /* ---- Hull and decks -------------------------------------------------- */
  function hull(T,wood,paint){
    const L=lines(),xs=[...range(STERN,-3.55,8),...range(-3.35,2.2,26),...range(2.4,3.9,12),...range(3.96,STEM,8)],height=p=>p[1]-boot(p[0]);
    const limits=[0,.036,.078,.084],lay=[[paint,BOTTOM],[paint,PALE],[paint,TURQUOISE],[paint,DARK],[wood,WOOD]];
    const ts=[...range(0,1,9),1.25,1.5,1.75,2],plank=t=>.25+.75*(t<1?.86*t:.86+.14*(t-1));
    const low=xs.map(x=>range(0,1,3).map(k=>[x,mix(L.keel(x),L.chineY(x),k),k*L.chineZ(x),x/TILE,fold(.1+k*.7)])),high=xs.map(x=>ts.map(t=>{const y=flank(x,t)[1],X=raked(x,y),p=flank(X,t);return [X,p[1],p[2],X/TILE,plank(t)];}));
    for(const side of [-1,1]){bands(T,skin(T,mirror(side,low),[0,-1,0]),height,limits,lay);bands(T,skin(T,mirror(side,high),[0,0,side]),height,limits,lay);}
    // The transom: raked, and curved from side to side.
    const edge=[...low[0].slice(0,-1),...high[0]],a=L.chineY(STERN),b=L.sheer.y(STERN+RAKE),across=range(-1,1,18);
    bands(T,skin(T,edge.map(([x,y,z])=>{const r=clamp((y-a)/(b-a),0,1);return across.map(k=>{const u=1-k*k;return [x-BULGE*u*smooth(0,.25,r),y+.5*crown(STERN+RAKE)*u*r**3,k*z,(k*z+1.4)/TILE,fold(y/.8+.4)];});}),[-1,0,0]),height,limits,lay);
  }
  // Boards that lie on the curve of the deck, both sides, between columns z(x).
  function boards(kit,xs,columns,color,place,cut){
    const T=kit.T,rows=xs.map(x=>columns(x).map((z,j)=>[x,deckAt(x,z),z,...place(x,z,j)]));
    for(const side of [-1,1]){const g=skin(T,mirror(side,rows),[0,1,0],deckNormal);if(cut)bands(T,g,...cut);else kit.add(g,color);}
  }
  const outer=[0,.003,.013,.030,.052,.078];
  function decks(T,wood,deck){
    const w=x=>lines().sheer.z(x),king=.078,margin=x=>Math.max(king,w(x)-.155),edge=(x,inner)=>[...outer.map(d=>w(x)-Math.min(d,w(x)*.5*d/.078)),mix(w(x)-.078,inner,.5),inner].map(z=>Math.max(z,0));
    const board=(x,z,j)=>plain(x,.15+.11*j),strip=(x,z)=>[x/2.2,(z-king)/.36],mid=(x,z,j)=>plain(x+1.7,.2+.5*j);
    // Covering boards from the transom to the stem.
    boards(wood,range(1.06,4.06,22),x=>edge(x,Math.min(margin(x),w(x))),BOARD,board);
    for(const [a,b,n,inner] of [[-1.44,1.06,16,.93],[-3.00,-1.44,10,.66]]){boards(wood,range(a,b,n),x=>edge(x,w(x)-.155),BOARD,board);boards(wood,range(a,b,n),x=>[w(x)-.155,mix(w(x)-.155,inner,.5),inner],WOOD,board);}
    boards(wood,range(-3.80,-3.00,8),x=>edge(x,w(x)-.155),BOARD,board);
    // Pale strips on either side of a king plank, cut off along the screen.
    const screen=p=>p[0]-screenAt(p[2]),fore=range(1.06,4.06,32);
    boards(deck,fore,x=>range(king,margin(x),6),WOOD,strip,[screen,[0],[[wood,WOOD,true],[deck,WOOD]]]);boards(wood,fore,()=>[0,king/2,king],KING,mid,[screen,[0],[[wood,WOOD],[wood,KING]]]);
    boards(deck,range(-3.80,-3.00,8),x=>range(king,w(x)-.155,6),WOOD,strip);boards(wood,range(-3.80,-3.00,8),()=>[0,king/2,king],KING,mid);
    // The board that rolls down into the transom.
    const S=[0,.4,.66,.78,.86,.92,.96,.985,1],A=[0,.2,.4,.6,.75,.85,.914,.945,.967,.986,.997,1];
    for(const side of [-1,1])wood.add(skin(T,mirror(side,S.map(s=>A.map(a=>{const x=mix(-3.80,tail(a*.9),s),z=a*w(x);return [x,deckAt(x,z),z,(z+2.9)/TILE,fold(.1+s*.8)];}))),[0,1,0],deckNormal),WOOD);
    // Across between the seat and the sun bed.
    boards(wood,range(-1.52,-1.16,4),()=>range(0,.94,5),WOOD,(x,z)=>[(z+1.1)/TILE,fold(x/.4)]);
  }

  /* ---- Cockpit --------------------------------------------------------- */
  // The edge of the cockpit from the dashboard round the after seat and back,
  // in even steps, with the way in.
  function rim(step,{z=.945,aft=-1.23,r=.34,from=1.02}={}){
    const half=[...range(from,aft+r,20).map(x=>[x,-z]),...range(0,Math.PI/2,14).slice(1).map(a=>[aft+r-r*Math.sin(a),-z+r-r*Math.cos(a)]),...range(-z+r,0,8).slice(1).map(q=>[aft,q])],all=[...half,...half.slice(0,-1).reverse().map(([x,q])=>[x,-q])],run=[0];
    for(let i=1;i<all.length;i++)run.push(run[i-1]+Math.hypot(all[i][0]-all[i-1][0],all[i][1]-all[i-1][1]));
    const total=run.at(-1),n=2*Math.round(total/step/2);let i=1;
    return range(0,total,n).map(at=>{while(i<all.length-1&&run[i]<at-1e-9)i++;const a=all[i-1],b=all[i],l=run[i]-run[i-1],t=clamp((at-run[i-1])/l,0,1),p=[mix(a[0],b[0],t),mix(a[1],b[1],t)];
      // Going aft on the port side, starboard is to the left: that is inwards.
      return {p,n:[-(b[1]-a[1])/l,(b[0]-a[0])/l].map(v=>-v),run:at,y:deckAt(...p)};});
  }
  function cockpit(T,kit,wood,deck,chrome){
    const inward=p=>[-.1-p[0],0,-p[2]*1.4];
    // Sole of pale strips, the walls, and the wall ahead of the feet. The outer
    // boards of the sole turn up along the bilge: the sea is drawn up to a line
    // a little above the bottom there, and they stay above it at any heel.
    const BILGE=[[-1.25,.875,.005],[0,.83,.035],[.8,.757,.085],[1.45,.64,.185]],bilge=x=>{const i=BILGE.findIndex(b=>x<=b[0]),b=BILGE[Math.max(1,i)],a=BILGE[Math.max(1,i)-1],k=(x-a[0])/(b[0]-a[0]);return [mix(a[1],b[1],k),mix(a[2],b[2],k)];};
    for(const side of [-1,1])deck.add(skin(T,mirror(side,[-1.25,0,.8,1.125,1.45].map(x=>{const [h,top]=bilge(x);return [[0,FLOOR],[h-.02,FLOOR],[h+.02,mix(FLOOR,top,.04/(.95-h))],[.95,top]].map(([z,y])=>[x,y,z,x/2.2,z/.36+.5]);})),[0,1,-side*.2]),'#b9a99a');
    sweep(kit,rim(.10),q=>[[0,-.004],[.004,-.03],[.012,-.12],[.012,.44-q.y],[.018,(q.p[0]>.55?0:FLOOR)-q.y]],IVORY,inward);
    for(const side of [-1,1]){sheet(kit,mirror(side,[1.0,1.225,1.45].map(x=>[[x,deckAt(x,.945)-.012,.945],[x,0,.935]])),'#8f8878',[0,0,-side]);
      hose(kit,range(-.50,1.44,4).map(x=>[x,.44,side*.932]),.006,PIPING,5);
      // A band of varnished wood low on the side.
      wood.along='x';block(wood,.02,.125,side*.925,1.90,.18,.022,WOOD,{r:.008});}
    sheet(kit,[-.95,-.8,-.64,-.32,0,.32,.64,.8,.95].map(z=>[[1.45,mix(FLOOR,.185,Math.max(0,Math.abs(z)-.64)/.31),z],[1.45,deckAt(1.45,z)-.012,z]]),'#5d574c',[-1,0,0]);
    // The after seat: a back in one sweep with upright channels, a cushion, and
    // a front of varnished wood.
    const back=rim(.0327).filter(q=>q.p[0]<-.52),L=back.at(-1).run-back[0].run,ch=Math.round(L/.098);
    sweep(kit,back,q=>{const t=(q.run-back[0].run)/L,e=Math.min(1,Math.min(t,1-t)/.03)**.5,d=e*(1-.055*(1-Math.abs(Math.sin(t*ch*Math.PI))**.6));return [[.006,.005],[.055*d+.006,.012],[.105*d+.006,-.012],[.128*d+.006,-.07],[.150*d+.006,-.24],[.165*d+.006,.30-q.y]];},IVORY,inward);
    pad(kit,{o:[-.845,.17,0],a:[0,0,1],b:[1,0,0],c:[0,1,0]},1.80,.56,.155,IVORY,{n:16,p:6,round:26});
    wood.along='z';block(wood,-.585,.05,0,.03,.25,1.80,WOOD,{r:.01});pipe(kit,[[-.572,.205,-.88],[-.572,.205,.88]],.008,PIPING,{sides:6});
    // The turquoise pad on the edge of the cockpit, wide aft, tapering forward.
    const top=rim(.055,{from:-.36}),N=top.length-1;
    sweep(kit,top,(q,i)=>{const e=Math.min(1,Math.min(i,N-i)/2.2)**.5+.02,k=.105+.11*smooth(-.75,-1.2,q.p[0]);return [[.030,-.035],[.036,-.005],[.030,.020],[.010,.036],[-.25*k,.043],[-.72*k,.036],[-.94*k,.020],[-k,-.006]].map(([a,b])=>[a>0?a:a*e,b*(b>0?e:1)]);},TURQUOISE,[0,1,0]);
    for(const side of [-1,1]){for(const k of [.030,.062])hose(chrome,range(-.95,-.50,3).map(x=>[x,deckAt(x,.945+k)+.046,side*(.945+k)]),.005,CHROME,5);
      // Ivory bead between the pad and the dashboard.
      hose(kit,range(-.36,1.02,6).map(x=>[x,deckAt(x,.94)+.004,side*.94]),.016,IVORY,7);seat(kit,wood,chrome,side);}
  }
  // One of the two front seats.
  function seat(kit,wood,chrome,side){
    const z=side*.46,l=.20,up=[-Math.sin(l),Math.cos(l),0],fore=[Math.cos(l),Math.sin(l),0],hinge=[-.145,.235,z],at=(u,v,w=0)=>plus(plus(plus(hinge,up,u),fore,w),[0,0,1],v);
    wood.along='x';block(wood,.155,.045,z,.46,.21,.44,WOOD,{r:.02});
    pad(kit,{o:[.160,.150,z],a:[0,0,1],b:[1,0,0],c:[0,1,0]},.55,.60,.185,IVORY,{n:6,p:6});
    pad(kit,{o:at(.265,0,.0),a:[0,0,1],b:up,c:fore},.55,.58,.115,IVORY,{n:6,p:7});
    pad(kit,{o:at(.265,0,.002),a:[0,0,1],b:up,c:fore.map(v=>-v)},.56,.60,.055,TURQUOISE,{p:8});
    // The turquoise pad along the top, a panel of pale wood behind, and piping.
    pad(kit,{o:at(.490,0,.03),a:[0,0,1],b:fore,c:up},.572,.185,.090,TURQUOISE,{p:3.2});
    const c=at(.215,0,-.0565);block(wood,...c,.012,.27,.36,'#ffd9b0',{r:.006,rz:l});
    pipe(kit,[[-.10,.262,z-.272],[.445,.262,z-.268],[.445,.262,z+.268],[-.10,.262,z+.272]],.0065,PIPING,{round:.05,sides:5});
    for(const s of [-1,1])chrome.rod(at(.02,s*.285,.02),at(.02,s*.300,.02),.022,CHROME,12);
  }
  function sunbed(T,kit,wood,chrome){
    const y=deckAt(-2.24,.35),slope=(deckAt(-1.6,.35)-deckAt(-2.88,.35))/1.28,fore=unit([1,slope,0]),lift=[-fore[1],fore[0],0],at=(u,h,v)=>[-2.24+fore[0]*u+lift[0]*h,y+fore[1]*u+lift[1]*h,v];
    // A frame of wood on the deck, a pale edge, and the two halves of the bed.
    wood.along='x';block(wood,...at(0,.002,0),1.53,.085,1.47,WOOD,{r:.012,rz:Math.atan(slope)});block(kit,...at(0,.046,0),1.47,.050,1.42,IVORY,{r:.022,rz:Math.atan(slope)});
    for(const side of [-1,1]){pad(kit,{o:at(0,.058,side*.350),a:[0,0,1],b:fore,c:lift},.686,1.40,.092,TURQUOISE,{n:6,p:6,deep:.010,round:6});
      // A headrest roll at the forward end, a hinge on the frame there and a lifting handle aft.
      cushion(kit,...at(.535,.158,side*.350),.20,.075,.56,IVORY,{p:4,sides:20,piping:PIPING});
      block(chrome,...at(.752,.047,side*.40),.028,.010,.10,CHROME,{r:.004,rz:Math.atan(slope)});
      pipe(chrome,[at(-.750,.040,side*.24),at(-.758,.068,side*.26),at(-.758,.068,side*.40),at(-.750,.040,side*.42)],.0065,CHROME,{round:.02,sides:5,steps:2,caps:false});
      pipe(kit,[at(-.69,.088,side*.010),at(-.69,.088,side*.692),at(.69,.088,side*.692),at(.69,.088,side*.010)],.0075,IVORY,{round:.05,sides:5});
      // Rail beside it on posts.
      const w=x=>lines().sheer.z(x)-.200,by=(x,h)=>[x,deckAt(x,w(x))+h,side*w(x)],line=[by(-3.02,.004),by(-2.93,.105),...range(-2.75,-1.75,5).map(x=>by(x,.125)),by(-1.56,.105),by(-1.46,.004)];
      for(const ends of [line.slice(0,2),line.slice(-2)]){chrome.rod(...ends,.0125,CHROME,8);chrome.ball(...ends[line[0]===ends[0]?1:0],.0125,.0125,.0125,CHROME,8);}hose(chrome,line.slice(1,-1),.0125,CHROME,8);for(const x of [-2.75,-2.25,-1.75]){chrome.rod(by(x,0),by(x,.122),.0085,CHROME,7);chrome.drum(...by(x,.004),.024,.010,CHROME,.018,9);}
      for(const x of [-3.02,-1.46])chrome.drum(...by(x,.004),.026,.010,CHROME,.020,10);}
  }

  /* ---- Screen and dashboard -------------------------------------------- */
  const FOOT=[[1.66,0],[1.605,.36],[1.42,.70],[1.10,.945],[.68,1.035],[.12,1.070],[-.40,1.062]],HEAD=[[1.03,1.385,0],[.995,1.380,.34],[.885,1.360,.62],[.655,1.300,.83],[.32,1.170,.960],[-.05,.980,1.030],[-.40,.792,1.062]];
  function screen(scene,T,kit,chrome){
    const curve=half=>new T.CatmullRomCurve3([...half.slice(1).reverse().map(([x,y,z])=>new T.Vector3(x,y,-z)),...half.map(([x,y,z])=>new T.Vector3(x,y,z))]);
    const foot=curve(FOOT.map(([x,z])=>[x,deckAt(x,z)+.010,z])),head=curve(HEAD),n=36,at=(c,t)=>c.getPoint(t).toArray(),F=range(0,1,n).map(t=>at(foot,t)),H=range(0,1,n).map(t=>at(head,t));
    const glass=new global.SailingBoatDetails.Kit(T);sheet(glass,F.map((p,i)=>range(0,1,5).map(k=>{const m=p.map((v,j)=>mix(v,H[i][j],k)),b=.030*Math.sin(k*Math.PI)*Math.hypot(...less(p,H[i]));return [m[0]+b*1.2,m[1]+b*.8,m[2]*(1+b*.5)];})),'#ffffff',[1,.6,0]);
    hose(chrome,H,.0145,CHROME,7);hose(chrome,F,.0115,CHROME,5);
    // A wiper resting low on each of the two front panes, just outside the glass.
    const onGlass=(t,k)=>{const a=at(foot,t),b=at(head,t),g=.030*Math.sin(k*Math.PI)*Math.hypot(...less(a,b))+.009;return [mix(a[0],b[0],k)+g*1.2,mix(a[1],b[1],k)+g*.8,mix(a[2],b[2],k)*(1+g*.5)];};
    for(const t of [.405,.595])wiper(chrome,onGlass(t+.035,.02),onGlass(t-.055,.27),onGlass(t+.030,.31),CHROME,DARK);
    // Pale bead inside the foot, and posts in the middle and at the corners.
    hose(kit,F.slice(4,-4).map(p=>[p[0]-.024,p[1]-.004,p[2]*.977]),.009,IVORY,5);
    for(const t of [.25,.5,.75]){const a=at(foot,t),b=at(head,t);pipe(chrome,[a,a.map((v,k)=>(v+b[k])/2+(k===1?.012:0)),b],.0125,CHROME,{round:.1,sides:8,caps:false});}
    for(const side of [-1,1]){const x=1.23,z=side*.40,y=deckAt(x,z);pipe(chrome,[[x,y,z],[x-.02,y+.26,z],[.985,1.372,z*.98]],.0095,CHROME,{round:.16,sides:8,caps:false});chrome.drum(x,y+.005,z,.028,.012,CHROME,.019,14);}
    // Mirror, and a lamp on a stalk at the port corner.
    block(chrome,.965,1.335,0,.024,.050,.150,CHROME,{r:.012,rz:.12});
    global.SailingBoatDetails.mark('lights',[chrome,kit],()=>{
    const s=[1.02,deckAt(1.02,1.075),-1.075];chrome.rod(s,[1.02,1.235,-1.075],.010,CHROME,9);chrome.drum(s[0],s[1]+.006,s[2],.032,.014,CHROME,.020,14);chrome.ball(1.005,1.285,-1.075,.066,.062,.062,CHROME,12);chrome.place(new T.TorusGeometry(.058,.008,4,16),CHROME,1.052,1.285,-1.075,0,Math.PI/2,0);
    kit.place(new T.CylinderGeometry(.054,.054,.006,20),'#eef3ef',1.056,1.285,-1.075,0,0,Math.PI/2);
    });
    const paint=new T.MeshPhysicalMaterial({color:'#bcd6d2',transparent:true,opacity:.15,roughness:.02,envMapIntensity:1.3,depthWrite:false,side:T.DoubleSide});
    // Clear seen straight through, and a mirror of the sky at a slant.
    paint.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','float slant=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.6);diffuseColor.a=mix(diffuseColor.a,.75,slant);\n#include <opaque_fragment>');};paint.customProgramCacheKey=()=>'mahogni-glass';
    const panes=glass.build(paint);panes.castShadow=false;panes.name='mahogni-glass';panes.renderOrder=2;scene.hull.add(panes);
  }
  const DIALS=[[-.655,.700,.060],[-.460,.704,.070],[-.265,.700,.060],[.130,.708,.042],[.245,.708,.042],[.360,.708,.042]];
  function dash(T,kit,wood,chrome){
    // From the deck over a rounded lip, down the face and under.
    const shape=z=>{const y=deckAt(1.10,z)+.001;return [[1.10,y],[1.055,y],[1.036,y-.004],[1.026,y-.013],[1.030,y-.024],[1.062,.829],[1.0605,.8245],DASH.top,[1.0275,.692],[DASH.low[0]+.003,DASH.low[1]+.012],[DASH.low[0],DASH.low[1]-.003],[1.003,.562],[1.017,.550],[1.040,.546],[1.13,.546]];};
    sheet(wood,range(-.945,.945,16).map(z=>shape(z).map(([x,y],j)=>[x,y,z,(z+1.9)/TILE,fold(.12+.075*j)])),WOOD,[-1,.4,0]);
    for(const [z,y,r] of DIALS)chrome.place(new T.TorusGeometry(r+.003,.0065,4,18),CHROME,...onDash(z,y,.004),0,-Math.PI/2,-.243);
    const knob=(z,y,r)=>{const b=onDash(z,y,.020);chrome.rod(onDash(z,y),b,r*.55,CHROME,5);chrome.ball(...b,r,r,r,CHROME,5);};
    for(let i=0;i<4;i++)knob(-.115+i*.048,.765,.0095);for(let i=0;i<3;i++)knob(.045,.735-i*.045,.0095);for(const z of [-.79,-.86])knob(z,.72,.011);knob(.455,.708,.013);
    // Locker on the starboard side, with its handle.
    wood.along='z';block(wood,...onDash(.68,.695,.004),.010,.165,.36,'#e9cdbb',{r:.004,rz:-.243});knob(.68,.745,.010);
    for(const y of [.779,.611])block(chrome,...onDash(.68,y,.010),.004,.005,.37,CHROME,{r:.002,rz:-.243});
    pipe(chrome,[onDash(.38,.792),onDash(.40,.790,.040),onDash(.58,.790,.040),onDash(.60,.792)],.0075,CHROME,{round:.03,sides:6,steps:2,caps:false});
    // Compass on the cowl, and the steering column.
    const y=deckAt(1.24,-.46);kit.drum(1.24,y+.010,-.46,.075,.024,IVORY,.066,24);kit.drum(1.24,y+.026,-.46,.060,.012,DARK,.055,24);chrome.ball(1.24,y+.030,-.46,.046,.040,.046,'#1b1e20',13);
    const w=HELM.wheel,ax=[Math.cos(HELM.lean),Math.sin(HELM.lean),0];chrome.rod(plus(w,ax,.02),plus(w,ax,.46),.026,CHROME,14,.032);chrome.rod(plus(w,ax,.34),plus(w,ax,.375),.050,CHROME,18,.044);
    const [lx,ly,lz]=HELM.lever;block(chrome,lx+.018,ly,lz,.050,.060,.150,CHROME,{r:.018,rz:-.24});
  }
  // The dials, written afresh a few times a second for the player on board.
  function instruments(T){
    const c=document.createElement('canvas');c.width=768;c.height=512;const q=c.getContext('2d'),map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const cell=i=>[128+256*(i%3),128+256*Math.floor(i/3)],faces=[[60,10,'OMDR'],[50,10,'KNOB'],[60,10,'OMDR'],[10,5,'OLIE'],[120,40,'TEMP'],[4,2,'BENSIN']];
    const from=Math.PI*.75,turn=Math.PI*1.5;let last='';
    const needle=(i,k)=>{const [x,y]=cell(i),a=from+turn*clamp(k,0,1);q.strokeStyle='#f3efe2';q.lineWidth=6;q.lineCap='round';q.beginPath();q.moveTo(x-18*Math.cos(a),y-18*Math.sin(a));q.lineTo(x+86*Math.cos(a),y+86*Math.sin(a));q.stroke();q.fillStyle='#c9ced0';q.beginPath();q.arc(x,y,11,0,7);q.fill();};
    const draw=(speed,port,starboard,running)=>{const key=[speed,port,starboard,running].join();if(key===last)return;last=key;
      q.fillStyle='#0c0e0f';q.fillRect(0,0,768,512);q.textAlign='center';q.textBaseline='middle';
      faces.forEach(([most,step,name],i)=>{const [x,y]=cell(i),fine=i<3?5:4,n=most/step*fine;q.strokeStyle='#e9e5d6';q.fillStyle='#e9e5d6';q.lineCap='butt';
        for(let k=0;k<=n;k++){const a=from+turn*k/n,big=k%fine===0;q.lineWidth=big?5:2;q.beginPath();q.moveTo(x+(big?94:104)*Math.cos(a),y+(big?94:104)*Math.sin(a));q.lineTo(x+114*Math.cos(a),y+114*Math.sin(a));q.stroke();if(big){q.font='600 '+(i<3?23:27)+'px Arial, sans-serif';q.fillText(Math.round(k/fine*step*10)/10,x+76*Math.cos(a),y+76*Math.sin(a));}}
        q.font='600 '+(i<3?17:22)+'px Arial, sans-serif';q.fillText(name,x,y+(i<3?62:54));if(i<3&&i!==1){q.font='600 14px Arial, sans-serif';q.fillText('× 100',x,y+42);}});
      needle(0,port/6000);needle(1,speed/50);needle(2,starboard/6000);needle(3,running?.46:0);needle(4,running?.52:.12);needle(5,.78);map.needsUpdate=true;};
    draw(0,0,0,false);
    // Seen from the seat, starboard is to the right.
    const position=[],normal=[],uv=[],index=[];DIALS.forEach(([z,y,r],i)=>{const base=position.length/3,[u,v]=cell(i),o=onDash(z,y,.0035);position.push(...o);normal.push(...DASH.out);uv.push(u/768,1-v/512);
      for(let k=0;k<=24;k++){const a=k/24*Math.PI*2,s=Math.sin(a),h=Math.cos(a);position.push(o[0]+DASH.up[0]*h*r,o[1]+DASH.up[1]*h*r,o[2]+s*r);normal.push(...DASH.out);uv.push((u+s*124)/768,1-(v-h*124)/512);if(k)index.push(base,base+k+1,base+k);}});
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    const mesh=new T.Mesh(g,new T.MeshPhysicalMaterial({map,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:.18,roughness:.5,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:.6}));mesh.receiveShadow=true;mesh.name='mahogni-dials';return {mesh,draw,due:0};
  }

  /* ---- Chrome ---------------------------------------------------------- */
  // A shell on her side with ribs towards its open after end.
  function shell(chrome,x,y,side,k){
    const {p,n}=onSide(x,y,-.003,side),L=lines(),along=unit([1,(L.sheer.y(x+.2)-L.sheer.y(x-.2))/.4,0]),fore=unit(plus(along,n,-dot(along,n))),up=cross(n,fore),lift=up[1]<0?up.map(v=>-v):up;
    sheet(chrome,range(-1,1,11).map(s=>{const w=Math.sqrt(Math.max(0,1-s*s))*(s<0?1:1-.25*s),rib=s>-.1?1-.16*(.5+.5*Math.cos(s*Math.PI*7)):1;return range(0,Math.PI,6).map(a=>plus(plus(plus(p,fore,-s*.085*k),lift,Math.cos(a)*w*.046*k),n,Math.sin(a)*w*rib*.040*k));}),CHROME,n);
  }
  // Where the two pipes come out through the transom.
  const exhaustX=()=>STERN+RAKE*((.225+.12)/.64)**1.2-BULGE*(1-(.44/1.05)**2);
  // A point on the raked, curved transom, `out` proud of it.
  function onTransom(z,y,out=0){
    const L=lines(),a=L.chineY(STERN),b=L.sheer.y(STERN+RAKE),u=1-Math.min(1,(z/1.05)**2);
    // The middle of the transom is lifted with the crown of the deck: undo that to find the height on her side.
    let r=clamp((y-a)/(b-a),0,1);for(let i=0;i<2;i++)r=clamp((y-.5*crown(STERN+RAKE)*u*r**3-a)/(b-a),0,1);
    return [STERN+RAKE*r**1.2-BULGE*u*smooth(0,.25,r)-out,y,z];
  }
  function transomFittings(T,chrome){
    const L=lines(),w=L.sheer.z(STERN+RAKE);
    // The rub strake goes on round the stern and softens its upper edge.
    const edge=range(-1,1,28).map(k=>{const z=k*w,x=tail(z);return [x,deckAt(x+1e-4,z),z];});
    sheet(chrome,edge.map(([x,y,z])=>[[.004,-.017],[-.010,-.014],[-.015,-.005],[-.015,.005],[-.009,.015],[.006,.018]].map(([o,h])=>[x+o,y+h,z])),CHROME,[-1,.1,0]);
    // A hand rail low in the middle to climb aboard by, on two feet.
    const rail=[-.24,-.22,.22,.24].map((z,i)=>onTransom(z,.335,i===1||i===2?.055:0));
    pipe(chrome,rail,.012,CHROME,{round:.045,sides:7,caps:false});
    for(const z of [rail[0][2],rail[3][2]])chrome.place(new T.CylinderGeometry(.026,.030,.012,10),CHROME,...onTransom(z,.335,.004),0,0,Math.PI/2);
    // Lifting rings out towards the corners.
    for(const z of [-.76,.76]){chrome.place(new T.CylinderGeometry(.030,.034,.012,10),CHROME,...onTransom(z,.50,.004),0,0,Math.PI/2);chrome.place(new T.TorusGeometry(.030,.007,4,12),CHROME,...onTransom(z,.478,.018),0,Math.PI/2,0);}
  }
  function brightwork(T,kit,chrome,metal,profile){
    const L=lines(),xs=[...range(-3.99,3.7,32),...range(3.8,4.24,7)],flat=(g,n)=>{const a=unit(plus([1,.06,0],n,-dot([1,.06,0],n)));return g.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(...a),new T.Vector3(...cross(n,a)),new T.Vector3(...n)));};
    for(const side of [-1,1]){
      // Rub strake along the edge of the deck.
      const face=x=>unit([-(L.sheer.z(x+.01)-L.sheer.z(x-.01))/.02,0,1]);
      sheet(chrome,mirror(side,xs.map(x=>{const f=face(x);return [[-.004,-.017],[.009,-.014],[.0135,-.005],[.0135,.005],[.009,.014],[-.004,.017]].map(([o,h])=>[x+f[0]*o,L.sheer.y(x)+h,L.sheer.z(x)+f[2]*o]);})),CHROME,[0,0,side]);
      // Four shells down the after side, on a thin rod.
      const high=x=>L.sheer.y(x)-.185;for(const [x,k] of [[-1.92,1.12],[-2.42,.98],[-2.88,.84],[-3.29,.70]])shell(chrome,x,high(x),side,k);
      hose(chrome,range(-3.74,-1.52,14).map(x=>onSide(x,high(x),.003,side).p),.0048,CHROME,5);
      // Cleats forward and aft.
      global.SailingBoatDetails.mark('moor',[chrome],()=>{
      for(const [x,z,turn] of [[3.32,.44,.42],[-3.62,.80,0]]){const y=deckAt(x,z);block(chrome,x,y+.008,side*z,.135,.018,.046,CHROME,{r:.008,ry:side*turn});for(const s of [-1,1]){const a=[x+s*.045*Math.cos(turn),z-s*.045*Math.sin(turn)];chrome.rod([a[0],y,side*a[1]],[a[0],y+.045,side*a[1]],.009,CHROME,8);}
        chrome.place(new T.CapsuleGeometry(.0095,.135,2,7),CHROME,x,y+.050,side*z,0,side*turn,Math.PI/2);}
      });
      // Round lights in the foredeck, vents and filler caps on the after deck.
      const eye=[2.42,deckAt(2.42,.40)+.004,side*.40],n=deckNormal(eye);chrome.place(flat(new T.TorusGeometry(.072,.011,4,20),n),CHROME,...eye);kit.place(flat(new T.CircleGeometry(.070,22),n),'#2a3a3d',...eye);
      const v=[-3.36,deckAt(-3.36,.36),side*.36];sheet(chrome,range(0,1,9).map(s=>range(0,Math.PI,9).map(a=>{const w=Math.sin(Math.min(1,s*1.12+.02)*Math.PI*.5)**.7;return [v[0]+.115-.235*s,v[1]-.004+Math.sin(a)*w*.088,v[2]+Math.cos(a)*w*.078];})),CHROME,p=>[p[0]-v[0],p[1]-v[1]+.05,p[2]-v[2]]);
      kit.ball(v[0]-.118,v[1]+.028,v[2],.006,.046,.062,'#0b0c0d',12);
      const cap=deckAt(-3.10,.56);chrome.drum(-3.10,cap+.006,side*.56,.044,.014,CHROME,.040,16);chrome.drum(-3.10,cap+.014,side*.56,.026,.006,CHROME,.024,16);
      // Exhausts through the transom, over the stripe.
      const h=.225,z=side*.44,q=exhaustX();
      chrome.place(new T.CylinderGeometry(.062,.068,.085,16,1,true),CHROME,q-.022,h,z,0,0,Math.PI/2,1,1,1.25);chrome.place(new T.TorusGeometry(.063,.009,5,18),CHROME,q-.064,h,z,0,Math.PI/2,0,1.25,1,1);chrome.place(new T.TorusGeometry(.080,.008,4,18),CHROME,q-.002,h,z,0,Math.PI/2-.2,0,1.2,1,1);
      kit.place(new T.CylinderGeometry(.059,.059,.004,16),'#070606',q-.010,h,z,0,0,Math.PI/2,1,1,1.25);kit.place(new T.CylinderGeometry(.055,.055,.075,16,1,true).scale(-1,1,1),'#120f0d',q-.020,h,z,0,0,Math.PI/2,1,1,1.25);
      // Oval port in the bow.
      const o=onSide(2.78,.735,.004,side);chrome.place(flat(new T.TorusGeometry(.036,.007,4,16).scale(1.9,1,1),o.n),CHROME,...o.p);kit.place(flat(new T.SphereGeometry(1,12,6).scale(.064,.033,.003),o.n),'#17100c',...o.p);
    }
    transomFittings(T,chrome);
    // The cap over the stem head: one rounded shell that follows her sheer and closes at the tip.
    // Its section runs from low on the side, round over the edge, to the middle of the deck.
    const bow=x=>{const X=Math.min(x,4.285),y=L.sheer.y(X),w=L.sheer.z(X)+.017,h=deckAt(X,0)-y+.014,low=Math.max(y-mix(.045,.095,smooth(4.05,4.18,x)),L.chineY(X)+.004),z=Math.min(w,onSide(X,low,.009).p[2]);
      return [[x,low,z],[x,mix(low,y,.55),mix(z,w,.75)],[x,y-.004,w],[x,y+.014,w*.97],[x,y+h*.66,w*.82],[x,y+h*.9,w*.55],[x,y+h*.98,w*.27],[x,y+h,0]];};
    const strip=x=>{const X=Math.min(x,4.29),k=L.keel(X),rise=L.chineY(X)-k,f=unit([(L.keel(X+.01)-L.keel(X-.01))/.02,-1,0]),h=Math.min(.024,rise*.9),z=L.chineZ(X)*h/Math.max(.01,rise);return [[x+f[0]*.008,k+f[1]*.008,0],[x+f[0]*.007,k+f[1]*.007+.003,.006],[x+f[0]*.003,k+h,Math.max(.008,z+.003)],[x-.004,k+h+.003,Math.max(.005,z-.003)]];};
    const tongue=range(3.82,4.05,7).map(x=>{const t=(x-3.82)/.23,w=mix(.006,L.sheer.z(x)*.8,t**2);return [0,.25,.5,.75,1].map(k=>[x,deckAt(x,w*k)+.007,w*k]);});
    for(const side of [-1,1]){sheet(chrome,mirror(side,tongue),CHROME,[0,1,side*.2]);
      const cap=[4.045,4.085,4.125,4.165,4.20,4.235,4.265,4.29,4.31,4.325,4.337].map(bow);sheet(chrome,mirror(side,cap),CHROME,p=>[.3,.6,p[2]*8]);
      // Fairleads at the bow and on the quarters.
      for(const [x,in_] of [[3.78,.065],[-3.93,.11]]){const z=L.sheer.z(x)-in_;global.SailingBoatDetails.mark('moor',[chrome],()=>eye(chrome,x,deckAt(x,z),side*z,CHROME,{size:.052,wire:.010}));}
      const nose=cap.at(-1);sheet(chrome,mirror(side,[nose,nose.map(([,y])=>[4.346,mix(y,.975,.5),0])]),CHROME,[1,0,side*.2]);sheet(chrome,mirror(side,[...range(3.42,4.29,15).map(strip),[[4.338,.945,0],[4.337,.945,.005],[4.328,.950,.013],[4.318,.952,.012]]]),CHROME,[.4,-.2,side]);}
    {let x=3.7;while(L.keel(x)<.30)x+=.01;chrome.place(new T.TorusGeometry(.026,.007,6,16),CHROME,x+.026,.285,0);}
    // Bow light on the king plank with a short staff, and a horn beside it.
    const x=3.50,y=deckAt(x,0);block(chrome,x,y+.010,0,.20,.022,.088,CHROME,{r:.010});loft(chrome,[{x,y:y+.015,a:.062,b:.034},{x,y:y+.060,a:.052,b:.032},{x:x+.004,y:y+.078,a:.030,b:.020},{x:x+.004,y:y+.084,a:.008,b:.006}],CHROME,{sides:16});
    for(const side of [-1,1])kit.ball(x+.030,y+.042,side*.027,.022,.015,.012,side<0?'#b3241c':'#12884a',10);
    chrome.rod([x-.045,y+.02,0],[x-.105,y+.42,0],.0075,CHROME,8,.005);chrome.ball(x-.107,y+.432,0,.013,.013,.013,CHROME,10);
    const hx=2.06,hy=deckAt(2.06,.20)+.060;chrome.place(new T.CylinderGeometry(.044,.013,.19,14,1,true),CHROME,hx+.02,hy,.20,0,0,-Math.PI/2);chrome.place(new T.TorusGeometry(.044,.006,4,16),CHROME,hx+.115,hy,.20,0,Math.PI/2,0);chrome.ball(hx-.095,hy,.20,.034,.030,.030,CHROME,12);kit.place(new T.CylinderGeometry(.030,.030,.004,16),'#101112',hx+.07,hy,.20,0,0,Math.PI/2);for(const s of [-.05,.05])chrome.rod([hx+s,hy-.065,.20],[hx+s,hy-.005,.20],.008,CHROME,7);
    // A second, shorter trumpet beside it: they sound as a pair.
    chrome.place(new T.CylinderGeometry(.036,.011,.14,12,1,true),CHROME,hx+.01,hy-.012,.29,0,0,-Math.PI/2);chrome.place(new T.TorusGeometry(.036,.005,4,14),CHROME,hx+.08,hy-.012,.29,0,Math.PI/2,0);chrome.ball(hx-.070,hy-.012,.29,.026,.023,.023,CHROME,9);kit.place(new T.CylinderGeometry(.024,.024,.004,12),'#101112',hx+.048,hy-.012,.29,0,0,Math.PI/2);chrome.rod([hx,hy-.065,.29],[hx,hy-.018,.29],.007,CHROME,6);
    global.SailingBoatDetails.mark('moor',[chrome],()=>{
    const p=deckAt(2.98,0);block(chrome,2.98,p+.010,0,.17,.020,.050,CHROME,{r:.009});for(const s of [-.05,.05])chrome.rod([2.98+s,p,0],[2.98+s,p+.050,0],.010,CHROME,8);chrome.place(new T.CapsuleGeometry(.0105,.17,2,7),CHROME,2.98,p+.056,0,0,0,Math.PI/2);
    });
    // Bright staff for the ensign, in its socket, round the shared one of wood.
    const s=STAFF,up=k=>[s[0]-.52*k,s[1]+1.16*k,0],low=up((deckAt(-3.90,0)-s[1])/1.16);chrome.rod(low,up(1.01),.0175,CHROME,10,.0168);chrome.ball(...up(1.02),.026,.026,.026,CHROME,12);chrome.drum(low[0],low[1]+.006,0,.045,.014,CHROME,.036,18);chrome.rod(low,[low[0]-.045,low[1]+.10,0],.027,CHROME,14,.023);
    // Shafts out of the bottom, each in a strut ahead of its propeller.
    const {slope,positions}=profile.propulsion,bottom=(X,z)=>global.PowerboatLines.bottom(profile,X,z);
    for(const {x:X,y:Y,z} of positions){const at=u=>[X+u,Y+Math.tan(slope)*u,z],root=1.55;metal.rod(at(-.02),at(root),.019,STEEL,12);metal.rod(at(root-.28),at(root+.10),.036,BRONZE,12,.030);metal.rod(at(.09),at(.21),.040,BRONZE,14,.034);
      for(const t of [-1,1]){const a=at(.15),b=z+t*.13;loft(metal,[{x:a[0],y:a[1]+.02,z:z+t*.012,a:.045,b:.008},{x:a[0]+.02,y:bottom(a[0],b)+.006,z:b,a:.052,b:.009}],BRONZE,{sides:12});}
      metal.drum(profile.rudderX,bottom(profile.rudderX,z)-.02,z,.030,.080,BRONZE,.034,14);}
  }

  // Her name in bright script, and her number at the bow.
  function lettering(scene,T){
    const c=document.createElement('canvas');c.width=1024;c.height=320;const q=c.getContext('2d');q.textBaseline='middle';q.fillStyle='#ffffff';q.strokeStyle='#ffffff';q.lineJoin='round';
    const fit=(font,text,x,y,wide)=>{q.font=font;const k=Math.min(1,wide/q.measureText(text).width);q.save();q.translate(x,y);q.scale(k,1);q.lineWidth=3;q.strokeText(text,0,0);q.fillText(text,0,0);q.restore();};
    fit('italic 700 150px "Snell Roundhand","Segoe Script","Brush Script MT","Apple Chancery",cursive','Mahogni V12',34,96,940);q.fillRect(40,176,930,6);fit('600 100px Arial, sans-serif','DK 845',24,262,500);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;const position=[],normal=[],uv=[],index=[],L=lines();
    const lay=(x0,x1,low,high,[a0,b0,a1,b1])=>{for(const side of [-1,1]){const n=14,base=position.length/3;
      for(let i=0;i<=n;i++)for(let k=0;k<=4;k++){const x=mix(x0,x1,i/n),s=onSide(x,mix(low(x),high(x),k/4),.0025,side),t=side>0?i/n:1-i/n;position.push(...s.p);normal.push(...s.n);uv.push(mix(a0,a1,t)/1024,1-mix(b1,b0,k/4)/320);}
      for(let i=0;i<n;i++)for(let k=0;k<4;k++){const a=base+i*5+k;if(side>0)index.push(a,a+5,a+1,a+1,a+5,a+6);else index.push(a,a+1,a+5,a+1,a+6,a+5);}}};
    lay(-1.46,-.18,x=>L.sheer.y(x)-.290,x=>L.sheer.y(x)-.060,[0,0,1010,200]);lay(3.02,3.52,x=>L.sheer.y(x)-.200,x=>L.sheer.y(x)-.085,[0,205,520,320]);
    // And across the transom, where the person behind reads it.
    {const n=14,base=position.length/3;
      for(let i=0;i<=n;i++)for(let k=0;k<=4;k++){const z=mix(-.38,.38,i/n),y=mix(.425,.575,k/4);position.push(...onTransom(z,y,.009));normal.push(...unit([-1,.22,2*BULGE*z/1.1]));uv.push(mix(0,1010,i/n)/1024,1-mix(200,0,k/4)/320);}
      for(let i=0;i<n;i++)for(let k=0;k<4;k++){const a=base+i*5+k;index.push(a,a+5,a+1,a+1,a+5,a+6);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,color:CHROME,metalness:.85,roughness:.22,envMapIntensity:1.25,polygonOffset:true,polygonOffsetFactor:-2}),scene.hull);mesh.name='mahogni-name';mesh.receiveShadow=true;
  }

  /* ---- Moving parts ---------------------------------------------------- */
  function steering(scene,T,mats){
    const Kit=global.SailingBoatDetails.Kit,rimKit=new Kit(T),bright=new Kit(T),wheel=new T.Group(),turn=new T.Group(),R=HELM.rim;
    // A two-coloured rim with thin spokes and a dished hub.
    for(const [from,color] of [[0,TURQUOISE],[.5,IVORY],[1,TURQUOISE],[1.5,IVORY]])rimKit.add(new T.TorusGeometry(R,.0125,8,11,Math.PI*.5).rotateZ(from*Math.PI).rotateY(Math.PI/2),color);
    for(const a of [Math.PI,Math.PI*5/3,Math.PI/3])for(const d of [-.045,.045])bright.rod([.022,.035*Math.cos(a+d*4),.035*Math.sin(a+d*4)],[0,R*Math.cos(a+d),R*Math.sin(a+d)],.0042,CHROME,6);
    bright.place(new T.CylinderGeometry(.040,.030,.046,20),CHROME,.024,0,0,0,0,Math.PI/2);rimKit.ball(-.004,0,0,.013,.031,.031,IVORY,16);
    const parts=[rimKit.build(mats.paint),bright.build(mats.chrome)];parts[0].name='mahogni-wheel';parts[1].name='mahogni-spokes';turn.add(...parts);wheel.add(turn);wheel.position.set(...HELM.wheel);wheel.rotation.z=HELM.lean;scene.hull.add(wheel);
    // Two throttles with dark knobs, and two gear levers with bright ones.
    const [x,y,z]=HELM.lever,levers=[-.048,-.018,.018,.048].map((d,i)=>{const kit=new Kit(T),h=i>1?.095:.115;kit.rod([0,0,0],[0,h,0],.0055,CHROME,7,.0045);kit.ball(0,h+.007,0,.014,.016,.014,i>1?CHROME:'#101214',8);const mesh=kit.build(mats.chrome);mesh.name=i>1?'mahogni-gear':'mahogni-throttle';mesh.position.set(x+.004,y+.012,z+d);scene.hull.add(mesh);return mesh;});
    return {wheel,turn,throttles:levers.slice(0,2),gears:levers.slice(2)};
  }
  function drive(scene,T,mats){
    const Kit=global.SailingBoatDetails.Kit,m=scene.model,{slope,positions,diameter}=m.propulsion;
    return positions.map(({x,y,z},i)=>{
      const hand=z>0?1:-1,screw=new Kit(T);screw.place(new T.CylinderGeometry(.028,.036,.115,14),BRONZE,0,0,0,0,0,Math.PI/2);screw.place(new T.ConeGeometry(.028,.055,14),BRONZE,-.084,0,0,0,0,Math.PI/2);
      // Three wide blades, twisted more at the root than at the tip.
      for(let b=0;b<3;b++){const a=b*Math.PI*2/3,rows=range(0,1,6).map(k=>{const r=mix(.026,diameter/2,k),c=.108*Math.sqrt(Math.max(.004,1-(k-.42)**2/.337)),pitch=Math.atan(.066/Math.max(.035,r));return range(-1,1,5).map(u=>[r,u*c/2+.012*k,.006*(1-u*u)*(1-k*.7),pitch]);});
        for(const face of [1,-1])sheet(screw,rows.map(q=>q.map(([r,s,f,p])=>{const n=hand*(Math.cos(p)*s-f*face*Math.sin(p))/r+a;return [Math.sin(p)*s+f*face*Math.cos(p),r*Math.cos(n),r*Math.sin(n)];})),BRONZE,[face,0,0]);}
      const mount=new T.Group(),propeller=screw.build(mats.bronze);propeller.name='mahogni-propeller';mount.position.set(x,y,z);mount.rotation.z=slope;mount.add(propeller);scene.hull.add(mount);
      // The rudder hangs behind it on its own stock.
      const kit=new Kit(T),foil=(h,lead,trail,t)=>({x:(lead+trail)/2,y:h,a:(lead-trail)/2,b:t,p:2});
      loft(kit,[foil(-.285,.045,-.115,.004),foil(-.262,.060,-.150,.012),foil(-.20,.076,-.163,.016),foil(-.08,.078,-.162,.018),foil(0,.072,-.158,.019),foil(.006,.066,-.152,.012)],BRONZE,{sides:20});kit.drum(0,.028,0,.017,.075,BRONZE,.017,12);
      const rudder=new T.Group(),blade=kit.build(mats.bronze);blade.name='mahogni-rudder';rudder.position.set(m.rudderX,m.rudderRootY,z);rudder.add(blade);scene.hull.add(rudder);
      return {propeller,rudder,hand,spin:i*.9};
    });
  }

  /* Summer clothes for the shared figure: a pale shirt with short sleeves,
     light trousers and dark glasses. Only this one person is changed. */
  function dress(T,person){
    const kit=new global.SailingBoatDetails.Kit(T),ring=(y,a,b,z=0)=>({y,a,b,z,p:2.3});
    loft(kit,[ring(-.60,.150,.104),ring(-.44,.158,.110),ring(-.20,.160,.110,.004),ring(.04,.172,.116,.006),ring(.22,.190,.114,.004),ring(.34,.194,.104),ring(.42,.168,.090),ring(.485,.092,.070),ring(.545,.062,.062),ring(.545,.062,.062),ring(.52,.080,.074),ring(.50,.086,.080)],SHIRT,{sides:16,cap:false});
    // The front opening with its buttons, and the open collar.
    kit.box(0,.20,.1195,.030,.46,.004,'#e2dbc9');for(let i=0;i<4;i++)kit.ball(0,.36-i*.115,.1225,.0055,.011,.003,'#b9ad93',6);
    for(const s of [-1,1])kit.quad(...(s>0?[[.010,.44,.098],[.075,.44,.090],[.066,.545,.058],[.030,.52,.082]]:[[-.030,.52,.082],[-.066,.545,.058],[-.075,.44,.090],[-.010,.44,.098]]),'#f6f1e4');
    // The round of the shoulders, inside the tops of the sleeves.
    for(const s of [-1,1])kit.ball(s*.182,.405,-.020,.061,.126,.061,SHIRT,8);
    person.torso.geometry=kit.build(null).geometry;person.torso.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,envMapIntensity:.22,side:T.DoubleSide});
    for(const part of person.vestDetails)part.count=0;
    // Arms are the second half of the mesh. The sleeve ends above the elbow.
    const skin=person.neck.material.color,own=person.rig.mesh.geometry=person.rig.mesh.geometry.clone(),p=own.attributes.position,c=own.attributes.color,half=p.count/2,shirt=new T.Color(SHIRT),cloth=new T.Color(TROUSERS),tone=new T.Color();own.userData={};
    for(let i=0;i<p.count;i++){const shade=c.getX(i);if(i<half)tone.copy(cloth);else{let d=.45-p.getY(i);const x=p.getX(i),mid=Math.sign(x)*.19,fit=k=>{p.setX(i,mid+(x-mid)*k);p.setZ(i,p.getZ(i)*k);};if(d<.13)fit(.90);if(d>.235&&d<.255){d=.148;p.setY(i,.45-d);fit(.84);}tone.copy(d<.146?shirt:skin);}c.setXYZ(i,tone.r*shade,tone.g*shade,tone.b*shade);}
    own.computeVertexNormals();person.rig.mesh.material.color.set('#ffffff');person.belt.material.color.set('#b8ab8c');for(const foot of person.feet)foot.material.color.set('#e6dfcf');person.cap.material.color.set('#e9e2d0');
    const wear=new global.SailingBoatDetails.Kit(T);for(const s of [-1,1]){wear.place(new T.SphereGeometry(1,10,5).scale(.030,.0215,.007).rotateY(s*.26),'#1a1310',s*.0345,.001,.0705);wear.rod([s*.064,.008,.062],[s*.076,.004,-.020],.0035,'#2a1a10',5);}wear.rod([-.010,.007,.076],[.010,.007,.076],.0035,'#2a1a10',5);
    person.glasses.geometry=wear.build(null).geometry;person.glasses.material=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.16,clearcoat:1,envMapIntensity:1.1});
  }

  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,{red,deck:pale}=woods(T),wood=timber(T),deck=timber(T),paint=new Kit(T),chrome=new Kit(T),meter=instruments(T),L=lines();
    // Lacquer: the wood under it is dull, the clear coat over it a mirror.
    const mats={wood:new T.MeshPhysicalMaterial({map:red,vertexColors:true,roughness:.46,specularIntensity:.30,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.25}),
      deck:new T.MeshPhysicalMaterial({map:pale,vertexColors:true,roughness:.55,specularIntensity:.5,clearcoat:.55,clearcoatRoughness:.16,envMapIntensity:.62}),
      paint:new T.MeshPhysicalMaterial({vertexColors:true,roughness:.36,clearcoat:.8,clearcoatRoughness:.06,envMapIntensity:.62}),
      chrome:new T.MeshStandardMaterial({vertexColors:true,roughness:.07,metalness:1,envMapIntensity:1.12}),
      bronze:new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.85,envMapIntensity:.7})};
    scene.deckMaterial=mats.deck;hull(T,wood,paint);
    // The skeg along the after bottom.
    const foot=scene.model.keelBottomY,mid=scene.model.daggerX,half=scene.model.daggerChord/2;loft(paint,[{x:mid-.02,y:foot,a:half-.10,b:.013,p:5},{x:mid,y:foot+.012,a:half-.03,b:.020,p:5},{x:mid,y:L.keel(mid)+.03,a:half,b:.026,p:5}],BOTTOM,{sides:28});
    lettering(scene,T);scene.hull.add(meter.mesh);
    const helm=steering(scene,T,mats),drives=drive(scene,T,mats);scene.rudder=drives[1].rudder;
    // The skipper is the same figure that sails the other boats.
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;if(person.cap)dress(T,person);
    const lamp=(x,y,z,color,r)=>{const mesh=scene.mesh(new T.SphereGeometry(r,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;},y=deckAt(3.50,0)+.042;
    const lamps=[lamp(3.53,y,.030,'#3dff8b',.018),lamp(3.53,y,-.030,'#ff4030',.018),lamp(1.064,1.285,-1.075,'#fff6d8',.050),lamp(STAFF[0]-.52*1.02,STAFF[1]+1.16*1.02+.03,0,'#fffbe0',.028)];
    const effects=new global.TackFastWater(scene);
    scene.craft={loose:{wood,deck,paint,chrome,mats},...helm,drives,meter,lamps,person,ride:new Ride(),effects,helm:null,time:null,top:1.4,grips:grips(lamps),lit:{bridge:[helm.wheel,...helm.throttles,...helm.gears]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(lamps){
    const [x,y,z]=HELM.wheel,[lx,ly,lz]=HELM.lever,list=[{part:'bridge',a:[x,y-.2,z],b:[x,y+.2,z],r:.22},{part:'bridge',a:[lx-.05,ly,lz],b:[lx-.05,ly+.15,lz],r:.10}];
    for(const {position:p} of lamps)list.push({part:'lights',a:[p.x,p.y-.03,p.z],b:[p.x,p.y+.03,p.z],r:.10});
    const at=(X,Z)=>[X,deckAt(X,Z)+.04,Z];list.push({part:'moor',a:at(2.90,0),b:at(3.06,0),r:.12});
    for(const side of [-1,1])list.push({part:'motor',a:at(-2.75,side*.34),b:at(-1.75,side*.34),r:.30},{part:'moor',a:at(3.26,side*.46),b:at(3.38,side*.42),r:.12},{part:'moor',a:at(-3.70,side*.80),b:at(-3.54,side*.80),r:.12});
    return ()=>list;
  }

  /* The shoulders turn some of the way with the wheel. When a hand still cannot
     reach the rim, the chest goes after it. */
  function reach(q){
    const c=Math.cos(q.twist),n=Math.sin(q.twist),{pelvis:h,up:u}=q;
    for(let step=0;step<8;step++){
      const l=Math.hypot(u.x,u.y,u.z);u.x/=l;u.y/=l;u.z/=l;const k=.49/Math.hypot(u.x+q.bow,u.y,u.z);let ax=0,ay=0,az=0;
      for(let i=0;i<2;i++){const side=i?-.19:.19,p=q.hands[i],x=p.x-h.x-(u.x+q.bow)*k+.02*c-side*n,y=p.y-h.y-u.y*k+.045,z=p.z-h.z-u.z*k-.02*n-side*c,d=Math.hypot(x,y,z),short=(d-.60)/d;if(short>0){ax+=x*short;ay+=y*short;az+=z*short;}}
      if(!ax&&!ay&&!az)break;u.x+=ax*1.9;u.y+=ay*1.9;u.z+=az*1.9;
    }
    return q;
  }
  // In the seat, with both hands on the rim. They follow the wheel a little way
  // and then let it slide.
  function pose(scene,f,s){
    const ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(scene.T,ride,scene.hull,.55),hip=HELM.hip,[wx,wy,wz]=HELM.wheel,c=Math.cos(HELM.lean),n=Math.sin(HELM.lean),R=HELM.rim+.030,glance=clamp((s.angularVelocity??s.yawRate??0)*.75,-.55,.55);
    const turned=clamp(f.helm*1.5,-.62,.62),angle=[1.02-turned,-1.02-turned],hands=angle.map(a=>P3(wx-n*R*Math.cos(a)-.026,wy+c*R*Math.cos(a),wz+R*Math.sin(a))),along=angle.map(a=>P3(-n*Math.sin(a),c*Math.sin(a),-Math.cos(a)));
    const give=clamp(ride.sink*.28,-.030,.035),q=reach({hands,twist:-turned*.28,pelvis:P3(hip[0],hip[1]+give,hip[2]+.02*up.z),up:P3(up.x-.10,up.y,up.z+clamp(f.helm*.10,-.08,.08)),bow:.05+.3*Math.max(0,-give)});
    const {pelvis,twist}=q,l=Math.hypot(q.up.x,q.up.y,q.up.z)||1,feet=[P3(.80,.012,hip[2]+.135),P3(.76,.012,hip[2]-.135)],joint=global.SailingBoats.jointBetween,elbow=P3(-.35,-.8,0);
    const p=f.pose=body({pelvis,up:P3(q.up.x/l,q.up.y/l,q.up.z/l),feet,hands,bow:q.bow,lookDown:.04-.25*Math.max(0,-give),lookYaw:glance,elbow,spread:.45});
    p.knees=p.hips.map((h,i)=>joint(h,p.feet[i],.47,.47,P3(.55,1,i?-.25:.25)));p.knuckles=along;p.bootPitch=[.30,.22];
    if(twist){const cs=Math.cos(twist),sn=Math.sin(twist);p.facing=twist;for(let i=0;i<2;i++){const side=i?-1:1,a=p.shoulders[i]=P3(p.chest.x-.02*cs+side*.19*sn,p.chest.y-.045,p.chest.z+.02*sn+side*.19*cs),b=hands[i],d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),k=Math.min(1,.625/d);p.hands[i]=P3(mix(a.x,b.x,k),mix(a.y,b.y,k),mix(a.z,b.z,k));p.elbows[i]=joint(a,p.hands[i],.32,.31,P3(elbow.x,elbow.y,side*.45));}}
    scene.posePerson(f.person,p);for(const foot of f.person.feet)foot.rotation.y=0;
    // Seen from the seat, the camera stands where the head is.
    const own=f.person,inside=!scene.isRemoteActor&&scene.cameraMode===2;own.head.visible=own.cap.visible=own.brim.visible=!inside;if(inside)own.glasses.visible=false;
  }
  // Two V8s rock her unevenly at idle, and the wheel and levers with her.
  function shake(scene,s,f){
    const b=global.TackShake.hull('mahogni',scene,s,Math.abs(s.motor?.engines?.[0]?.rpm||0));
    f.throttles[0].rotation.x=-5*b.roll;f.throttles[1].rotation.x=5*b.roll;
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;const ease=(now,to,tau)=>dt&&now!=null?now+(to-now)*(1-Math.exp(-dt/tau)):to;
    f.helm=ease(f.helm,(s.rudder||0)/c.rudderMax,.06);f.turn.rotation.x=f.helm*Math.PI*1.5;
    for(const [i,d] of f.drives.entries()){
      const own=m.engines?.[i]||{},rpm=Math.abs(own.rpm||0),gear=own.gear||0;d.rudder.rotation.y=s.rudder||0;
      // Fast blades are a blur: turn them by an odd share of a turn each picture.
      const turns=rpm/60/c.propulsion.gear*(gear?1:0);d.spin=(d.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37+i):turns*dt)*Math.PI*2*(gear<0?-1:1)*d.hand)%(Math.PI*2);d.propeller.rotation.x=d.spin;
      f.throttles[i].rotation.z=ease(f.throttles[i].rotation.z,1.02-.85*clamp(Math.abs(own.order??m.order??0),0,1),.08);f.gears[i].rotation.z=ease(f.gears[i].rotation.z,.72-.38*Math.sign(gear),.08);
    }
    shake(scene,s,f);
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    if(!scene.isRemoteActor&&(s.time>f.meter.due||s.time<f.meter.due-1)){f.meter.due=s.time+.2;const rev=i=>Math.round((m.engines?.[i]?.shown||0)/50)*50;f.meter.draw(Math.round(Math.hypot(s.vx||0,s.vy||0)*3.888)/2,rev(0),rev(1),rev(0)+rev(1)>300);}
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
    const x=exhaustX()-.085;global.TackExhaust.inboard(scene,s,dt,env,[{x,y:.225,z:-.44},{x,y:.225,z:.44}]);
  }
  // Fixed gear: cloth, leather and dull metal go into the shared kits.
  function fittings(kit,metal,scene){
    const T=scene.T,{wood,deck,paint,chrome,mats}=scene.craft.loose;
    decks(T,wood,deck);cockpit(T,kit,wood,deck,chrome);global.SailingBoatDetails.mark('motor',[kit,wood,chrome],()=>sunbed(T,kit,wood,chrome));dash(T,kit,wood,chrome);screen(scene,T,kit,chrome);brightwork(T,kit,chrome,metal,scene.model);
    const parts={wood:wood.build(mats.wood),deck:deck.build(mats.deck),paint:paint.build(mats.paint),chrome:chrome.build(mats.chrome)};for(const [name,mesh] of Object.entries(parts)){mesh.name='mahogni-'+name;scene.hull.add(mesh);}
    // Wood and paint both darken where the sea wets them.
    scene.hullMesh=parts.wood;scene.laserHullSurfaces=[parts.wood,parts.paint];scene.craft.loose=null;
    return {vane:false,vaneAt:[1,1,0],vaneSize:.01,staff:STAFF,flag:[.50,.38]};
  }
  global.TackMahogni={build,update,fittings,HELM};
  Object.assign(global.TackBoatViews??={},{mahogni:global.TackMahogni});
})(globalThis);
