/* The windsurfer: a wide board with a fin or a foil, a rig that stands on a
   rubber joint, and a sailor who hangs from the boom.
   The board lies in the axes of the hull: x forward, y up from the still
   waterline, z starboard. The rig has a frame of its own with the origin in the
   joint: y up along the mast, the clew at -x, z to starboard when sheeted in. */
(function(global){
  'use strict';
  const {clamp,mix,smooth,soft,loft,pipe,frames}=global.TackCraftKit;
  const PETROL='#0e4650',DEEP='#0a2f37',ORANGE='#ef7d22',BLACK='#15191b',CARBON='#23282b',PALE='#e8ece6',STEEL='#aeb7ba';
  const P3=(x,y,z)=>({x,y,z}),range=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
  // A smooth line through [x,y] points that never overshoots them.
  function fair(list){
    const n=list.length,h=[],d=[],m=[];
    for(let i=0;i<n-1;i++){h[i]=list[i+1][0]-list[i][0];d[i]=(list[i+1][1]-list[i][1])/h[i];}
    for(let i=0;i<n;i++)m[i]=i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i]);
    return x=>{x=clamp(x,list[0][0],list[n-1][0]);let i=0;while(i<n-2&&x>list[i+1][0])i++;const t=(x-list[i][0])/h[i],u=1-t;
      return (1+2*t)*u*u*list[i][1]+t*u*u*h[i]*m[i]+t*t*(3-2*t)*list[i+1][1]-t*t*u*h[i]*m[i+1];};
  }

  /* ---- The rig in numbers ---------------------------------------------- */
  const LUFF=[3.78,4.12,4.42,4.70,4.95,5.18],BOOM=[1.52,1.66,1.80,1.95,2.10,2.25],BATTENS=[5,6,6,7,7,7],FOOT=[.17,.085,0],HEIGHT=1.42;
  const bySize=(list,S)=>{const q=clamp(S,4,9)-4,i=Math.min(4,Math.floor(q));return mix(list[i],list[i+1],q-i);};
  const luffOf=S=>bySize(LUFF,S),boomOf=S=>bySize(BOOM,S);
  // The boom falls a little towards the clew, and is widest before the middle.
  const boomY=d=>HEIGHT-.11*d;
  const boomHalf=(B,d)=>{const q=clamp(d/(B+.05),0,1);return .030+.178*B/2.1*Math.sin(Math.PI*q**.74)**.80;};
  const RIG={luff:luffOf,boom:boomOf,height:HEIGHT,foot:FOOT,
    // A point on the boom in the frame of the rig, d metres from the mast.
    grip:(S,d,side)=>[-d,boomY(d),side*boomHalf(boomOf(S),d)]};
  const girth=fair([[0,1],[.21,.945],[.47,.825],[.74,.635],[.87,.515],[.95,.405],[1,.235]]);
  const sleeveWidth=fair([[0,.16],[.10,.24],[.27,.33],[.5,.30],[.75,.21],[.9,.13],[1,.055]]);
  const draftAt=fair([[0,.040],[.12,.075],[.25,.090],[.55,.088],[.8,.062],[1,.030]]);
  const CLEW=.22,P=.38;
  const camber=s=>s<=0?0:s<P?(2*P*s-s*s)/(P*P):(1-2*P+2*P*s-s*s)/((1-P)*(1-P));

  // Where the sail lies when it is spread out flat: row r from foot to head.
  function cut(S){
    const L=luffOf(S),B=boomOf(S),n=BATTENS[Math.round(clamp(S,4,9))-4],clew=B-.07,clewY=boomY(clew)-.01,tack=.13,slim=.12*clamp((8-S)/4,0,1);
    const bend=y=>-.03*L*(clamp(y,0,L)/L)**2.1,luffY=r=>r<CLEW?mix(tack,1.50,r/CLEW):mix(1.50,L,(r-CLEW)/(1-CLEW));
    const leech=r=>{if(r<CLEW){const k=r/CLEW;return [mix(.81*B,clew,k**.85),mix(.15+.085*B,clewY,k)];}
      const k=(r-CLEW)/(1-CLEW);return [clew*girth(k)*(1-slim*k),mix(clewY,L-.015,k)];};
    const battens=[.105,.238,...range(.365,.905,n-3)],keep=[0,.172,.262,.955,.985,1,...battens].sort((a,b)=>a-b),rows=[];
    keep.forEach((r,i)=>{rows.push(r);if(i<keep.length-1){const gap=keep[i+1]-r,extra=Math.ceil(gap/.062)-1;for(let j=1;j<=extra;j++)rows.push(r+gap*j/(extra+1));}});
    const spot=(r,s)=>{const [d,y]=leech(r),h=mix(luffY(r),y,s)-(r<.1?.035*Math.sin(Math.PI*s)*(1-r/.1):0);return [s*d,h];};
    return {S,L,B,n,clew,clewY,bend,luffY,leech,battens,rows,spot,sleeve:r=>sleeveWidth(luffY(r)/L)*B/2.1};
  }

  /* ---- The board ------------------------------------------------------- */
  const TAIL=-1.10,NOSE=1.10,WIDE=-.25;
  const halfWidth=x=>{if(x>WIDE){const q=clamp((x-WIDE)/(NOSE-WIDE),0,1);return .475*(1-q**2.45)**.52;}
    const q=(WIDE-x)/(WIDE-TAIL),e=clamp((TAIL+.05-x)/.05,0,1);return .475-.130*q**2.1-.045*(1-Math.sqrt(1-e*e));};
  const bottomY=x=>-.060+(x>.15?.100*((x-.15)/.95)**2.3:0)+.020*clamp((TAIL+.06-x)/.06,0,1)**2;
  const topY=fair([[-1.10,.050],[-1.0,.062],[-.6,.074],[0,.076],[.5,.078],[.9,.086],[1.04,.081],[1.10,.066]]);
  // Across the board, from the middle of the bottom round the rail to the
  // middle of the deck: share of the half width, share of the thickness.
  const SECTION=[[0,0],[.30,.012],[.62,.03],[.86,.05],[.945,.10],[.985,.21],[1,.36],[.985,.52],[.945,.655],[.86,.77],[.70,.875],[.46,.95],[.22,.988],[0,1]];
  const deckAt=(x,z)=>{const r=clamp(Math.abs(z)/Math.max(.001,halfWidth(x)),0,1),b=bottomY(x),T=topY(x)-b;let i=SECTION.length-1;while(i>7&&SECTION[i-1][0]<r)i--;const a=SECTION[i],c=SECTION[i-1];return b+T*mix(a[1],c[1],clamp((r-a[0])/(c[0]-a[0]),0,1));};
  // Shared corners get one normal where the faces meet softly and one each where
  // they meet at an edge.
  function creased(T,g,limit=.80){
    const s=g.index?g.toNonIndexed():g,p=s.attributes.position,n=p.count,face=[],at=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),out=new Float32Array(n*3);
    for(let i=0;i<n;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);const f=b.clone().cross(c),area=f.length();f.normalize();
      for(let k=0;k<3;k++){const key=[p.getX(i+k),p.getY(i+k),p.getZ(i+k)].map(v=>Math.round(v*2e4)).join();face.push([f,area]);(at.get(key)||at.set(key,[]).get(key)).push(i+k);}}
    for(const list of at.values())for(const i of list){a.set(0,0,0);for(const j of list)if(face[i][0].dot(face[j][0])>limit)a.addScaledVector(face[j][0],face[j][1]);a.normalize().toArray(out,i*3);}
    s.setAttribute('normal',new T.BufferAttribute(out,3));if(s!==g)g.dispose();return s;
  }
  const ATLAS=[1536,1280];
  // The deck lies in the upper half of the picture and the bottom in the lower.
  // How far the edge of a foam pad draws in by x, so that its corners are round.
  const PAD_ROUND=.055;
  const padIn=(x,x0,x1)=>{const e=clamp((PAD_ROUND-Math.min(x-x0,x1-x))/PAD_ROUND,0,1);return PAD_ROUND*(1-Math.sqrt(1-e*e));};
  // Stations along a pad, close together where it turns the corner.
  const padRows=(x0,x1)=>[0,.008,.030,.055,...[.25,.42,.58,.75].map(t=>t*(x1-x0)),x1-x0-.055,x1-x0-.030,x1-x0-.008,x1-x0].map(d=>x0+d);
  const skinUv=(x,z,under)=>[(x-TAIL)/2.2,(under?0:.5)+.5*(.5-z/.96)];
  function boardShape(T){
    const position=[],uv=[],index=[],xs=[-1.10,-1.095,-1.085,-1.07,-1.05,-.98,-.9,-.861,-.859,-.74,-.6,-.45,-.3,-.15,0,.15,.3,.45,.58,.70,.80,.88,.945,.995,1.035,1.065,1.083,1.093,1.098,1.10];
    const add=(x,y,z,under)=>{position.push(x,y,z);uv.push(...skinUv(x,z,under));return position.length/3-1;};
    // Steps in the bottom beside the fin, so that the tail lets go of the water.
    const CUT=.205,lift=(x,z)=>x<-.86&&Math.abs(z)>CUT?.034*(1-smooth(.92,1,Math.abs(z)/halfWidth(x))):0;
    const ring=x=>{const w=halfWidth(x),b=bottomY(x),T=topY(x)-b,list=[];
      for(const side of [1,-1]){const half=SECTION.map(([r,h],i)=>({z:r*w,y:b+T*h,under:i<7}));
        half.splice(1,2,{z:Math.min(CUT*.55,w*.5),y:b+T*.009,under:true},{z:Math.min(CUT-.0005,w*.8),y:b+T*.018,under:true},{z:Math.min(CUT+.0005,w*.81),y:b+T*.018+lift(x,CUT+.001),under:true},{z:Math.min(mix(CUT,w*.86,.6),w*.84),y:b+T*.034+lift(x,mix(CUT,w*.86,.6)),under:true});
        list.push(half.map(q=>add(x,q.y,side*q.z,q.under)));}
      return list;};
    const rows=xs.map(ring);
    for(let i=0;i<rows.length-1;i++)for(const k of [0,1])for(let j=0;j<rows[i][k].length-1;j++){
      const a=rows[i][k][j],b=rows[i+1][k][j],c=rows[i][k][j+1],d=rows[i+1][k][j+1];
      if(k)index.push(a,c,b,c,d,b);else index.push(a,b,c,c,b,d);}
    // The square end of the tail.
    for(const k of [0,1]){const r=rows[0][k],m=r.length;for(let j=0;j<m-1;j++){const u=j,v=m-1-j;if(v-1<=u)break;const [a,b,c,d]=[r[u],r[u+1],r[v],r[v-1]];if(k)index.push(a,c,b,b,c,d);else index.push(a,b,c,b,d,c);}}
    // Pads of soft foam, laid on the deck.
    const pad=(x0,x1,z0,z1)=>{const X=padRows(x0,x1),Z=k=>x=>mix(z0+padIn(x,x0,x1),Math.min(z1,halfWidth(x)*.90)-padIn(x,x0,x1),k),up=.007,row=X.map(x=>[0,0,.25,.5,.75,1,1].map((k,j)=>{const z=Z(k)(x),edge=j===0||j===6;return [x,deckAt(x,z)+(edge?-.002:up),z];}));
      const all=[row[0].map(p=>[p[0]-.004,p[1]-up-.002,p[2]]),...row,row.at(-1).map(p=>[p[0]+.004,p[1]-up-.002,p[2]])];
      for(const side of [1,-1]){const id=all.map(r=>r.map(p=>add(p[0],p[1],side*p[2],false)));for(let i=0;i<id.length-1;i++)for(let j=0;j<6;j++){const a=id[i][j],b=id[i+1][j],c=id[i][j+1],d=id[i+1][j+1];if(side>0)index.push(a,c,b,c,d,b);else index.push(a,b,c,c,b,d);}}};
    pad(-1.045,-.60,.035,.36);pad(-.585,-.13,.035,.42);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);return creased(T,g);
  }
  let skins;
  // Matt paint, the stripe, grooves in the pads, and the bare bottom.
  function boardSkin(T){
    if(skins)return skins;
    const canvas=document.createElement('canvas');[canvas.width,canvas.height]=ATLAS;
    const q=canvas.getContext('2d'),W=ATLAS[0],H=ATLAS[1]/2,X=x=>(x-TAIL)/2.2*W,Z=z=>H*(.5+z/.96),m=W/2.2;
    q.fillStyle='#124a54';q.fillRect(0,0,W,H);
    const shade=q.createLinearGradient(0,0,W,0);shade.addColorStop(0,'rgba(4,20,25,.45)');shade.addColorStop(.55,'rgba(4,20,25,.10)');shade.addColorStop(1,'rgba(4,20,25,0)');q.fillStyle=shade;q.fillRect(0,0,W,H);
    const area=(points,color)=>{q.fillStyle=color;q.beginPath();points.forEach(([x,z],i)=>i?q.lineTo(X(x),Z(z)):q.moveTo(X(x),Z(z)));q.closePath();q.fill();};
    // One broad warm stripe across the nose and one along each rail.
    area([[.80,-.5],[.95,-.5],[.67,.5],[.52,.5]],ORANGE);area([[.98,-.5],[1.005,-.5],[.725,.5],[.70,.5]],ORANGE);
    for(const s of [-1,1])area([...range(TAIL,.42,30).map(x=>[x,s*halfWidth(x)*1.01]),...range(.42,TAIL,30).map(x=>[x,s*(halfWidth(x)*1.01-.046*smooth(.42,-.10,x))])],ORANGE);
    q.save();q.translate(X(.43),Z(0));q.rotate(Math.PI/2);q.textAlign='center';q.textBaseline='middle';q.fillStyle=PALE;q.font=`italic 800 ${.110*m}px "Helvetica Neue",Arial,sans-serif`;q.fillText('TACK',0,0);q.font=`600 ${.024*m}px "Helvetica Neue",Arial,sans-serif`;q.fillText('220 × 95   196 L',0,.075*m);q.restore();
    // The pads, with grooves both ways.
    for(const [x0,x1,z1] of [[-1.05,-.597,.36],[-.588,-.126,.42]])for(const s of [-1,1]){
      const inner=.033,X2=padRows(x0,x1),outline=X2.map(x=>[x,s*(Math.min(z1,halfWidth(x)*.905)-padIn(x,x0,x1))]),edge=[...X2.map(x=>[x,s*(inner+padIn(x,x0,x1))]).reverse()];
      area([...outline,...edge],'#24292b');
      q.save();q.beginPath();[...outline,...edge].forEach(([x,z],i)=>i?q.lineTo(X(x),Z(z)):q.moveTo(X(x),Z(z)));q.closePath();q.clip();
      q.lineWidth=2.4;for(let k=-1.6;k<1.6;k+=.020){q.strokeStyle='rgba(8,10,11,.75)';q.beginPath();q.moveTo(X(-1.1),Z(k));q.lineTo(X(0),Z(k+s*.55));q.stroke();q.beginPath();q.moveTo(X(-1.1),Z(k));q.lineTo(X(0),Z(k-s*.55));q.stroke();}
      q.strokeStyle='rgba(239,125,34,.9)';q.lineWidth=.006*m;q.beginPath();q.moveTo(X(x0),Z(s*(inner+.018)));q.lineTo(X(x1),Z(s*(inner+.018)));q.stroke();q.restore();}
    // Fine salt and wear, so that the paint is not one even tone.
    let seed=17;const next=()=>(seed=seed*16807%2147483647)/2147483647;for(let i=0;i<2600;i++){q.fillStyle=`rgba(${next()<.5?'220,235,235':'0,12,16'},${(.03+.05*next()).toFixed(3)})`;q.fillRect(next()*W,next()*H,1+2*next(),1+2*next());}
    // The bottom: dark, with a warm tail that shows when she lifts.
    q.save();q.translate(0,H);q.fillStyle='#172a30';q.fillRect(0,0,W,H);area([[-1.12,-.5],[-.62,-.5],[-.80,0],[-.62,.5],[-1.12,.5]],ORANGE);area([[-.58,-.5],[-.53,-.5],[-.71,0],[-.53,.5],[-.58,.5],[-.76,0]],ORANGE);
    q.save();q.translate(X(.15),Z(0));q.textAlign='center';q.textBaseline='middle';q.fillStyle=PALE;q.font=`italic 800 ${.30*m}px "Helvetica Neue",Arial,sans-serif`;q.scale(1,-1);q.fillText('TACK',0,0);q.restore();q.restore();
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.userData.sharedGraphics=true;return skins=map;
  }
  // A blade from root to tip. Each row: [x of the leading edge, y, z, chord, thickness, dx, dy, dz of the thick way].
  function blade(kit,rows,color,sides=7){
    const T=kit.T,position=[],index=[],around=2*sides,wing=u=>2.6*(.2969*Math.sqrt(u)-.126*u-.3516*u*u+.2843*u*u*u-.1015*u**4);
    for(const [x,y,z,chord,thick,dx,dy,dz] of rows)for(let j=0;j<around;j++){const k=j<=sides?j:around-j,u=(1-Math.cos(Math.PI*k/sides))/2,h=(j<=sides?1:-1)*wing(u)*thick*1.9;position.push(x-u*chord+dx*h,y+dy*h,z+dz*h);}
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<around;j++){const k=(j+1)%around,a=i*around+j,b=a+around,c=i*around+k,d=c+around;index.push(a,b,c,c,b,d);}
    const tip=position.length/3,last=(rows.length-1)*around;position.push(0,0,0);for(let k=0;k<3;k++){let v=0;for(let j=0;j<around;j++)v+=position[(last+j)*3+k];position[tip*3+k]=v/around;}
    for(let j=0;j<around;j++)index.push(last+j,tip,last+(j+1)%around);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
  }
  const FIN=-.95;
  function fin(kit){
    blade(kit,range(0,1,9).map(t=>{const c=mix(.125,.045,t**1.15)*(t>.98?.6:1);return [FIN+.0625-.155*t**1.5,-.055-.565*t,0,c,mix(.0135,.005,t),0,0,1];}),CARBON);
  }
  function foilGear(kit){
    const x=FIN+.060,y=-1.01;
    blade(kit,range(0,1,4).map(t=>[x,-.055-.945*t,0,.120,.0155,0,0,1]),CARBON);
    kit.box(FIN,-.062,0,.17,.012,.045,BLACK);
    pipe(kit,[[-.47,y,0],[-1.42,y+.004,0]],.0165,BLACK,{sides:10});
    kit.place(new kit.T.ConeGeometry(.0165,.075,10),BLACK,-.4325,y,0,0,0,-Math.PI/2);
    const wing=(x0,yy,span,root,tip,sweep,drop,thick,color)=>{for(const s of [-1,1])blade(kit,range(0,1,7).map(t=>[x0-sweep*t**1.8,yy+drop*t*t,s*t*span/2,mix(root,tip,t**1.7)*(t>.98?.55:1),mix(thick,thick*.45,t),0,s,0]),color);};
    wing(-.495,y+.008,.95,.122,.058,.060,-.045,.0125,CARBON);wing(-1.345,y+.012,.42,.070,.036,.030,.018,.0065,CARBON);
    // A warm line on the mast, where it goes in under the board.
    kit.box(FIN,-.105,0,.125,.030,.0165,ORANGE);
  }
  // A padded strap over the foot, between two screws with their washers.
  function strap(kit,metal,x,z,turn,span=.165,high=.078){
    const T=kit.T,a=[Math.cos(turn),Math.sin(turn)],n=14,position=[],index=[],band=[],base=deckAt(x,z)+.006;
    const around=[[-1,-.4],[-1,.5],[-.78,.95],[-.36,1.12],[.36,1.12],[.78,.95],[1,.5],[1,-.4]],m=around.length;
    for(let i=0;i<=n;i++){const t=i/n,e=t*Math.PI,c=-Math.cos(e),h=Math.sin(e)**.72,w=mix(.019,.036,Math.sin(e)**.6),u=c*span/2,X=x+a[0]*u,Z=z+a[1]*u,floor=deckAt(X,Z)+.007,y=mix(floor,base+high,h),nx=c*.9,l=Math.hypot(nx,h)||1,k=.0068;
      const at=(side,out)=>{const o=out*k;return [X-a[1]*side*w+a[0]*nx/l*o,y+h/l*o,Z+a[0]*side*w+a[1]*nx/l*o];};
      for(const [side,out] of around)position.push(...at(side,out));
      if(i>2&&i<n-2)band.push([at(-.22,1.30),at(.22,1.30)]);}
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){const k=(j+1)%m,p=i*m+j,q=p+m,r=i*m+k,t=r+m;index.push(p,q,r,r,q,t);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();
    // The right way out, whichever way the strap lies.
    const v=g.attributes.normal;let up=0;for(let i=0;i<v.count;i++)up+=v.getY(i)*(i%m===3||i%m===4?1:0);const flip=up<0;if(flip){index.reverse();g.setIndex(index);g.computeVertexNormals();}
    kit.add(g,'#1d2123');
    for(let i=0;i<band.length-1;i++){const [p,q]=band[i],[r,t]=band[i+1];if(flip)kit.quad(p,r,t,q,ORANGE);else kit.quad(p,q,t,r,ORANGE);}
    for(const s of [-1,1]){const at=(d,off)=>[x+a[0]*s*d,z+a[1]*s*d,off],[X,Z]=at(span/2);
      kit.drum(X,deckAt(X,Z)+.009,Z,.019,.006,'#1d2123',.016,10);
      metal.drum(X,deckAt(X,Z)+.0135,Z,.0095,.005,STEEL,.008,8);metal.drum(X,deckAt(X,Z)+.0165,Z,.0038,.002,'#3b4448',.0038,6);
      // The next hole out, for a strap set wider.
      const [X2,Z2]=at(span/2+.036);kit.drum(X2,deckAt(X2,Z2)+.0085,Z2,.0085,.003,'#0e1112',.0075,8);}
  }
  const STRAPS=[[-.42,.33,.62],[-.80,.33,.22]];

  /* ---- The sail -------------------------------------------------------- */
  let yarns;
  // Crossed threads between two films, drawn once for all sails.
  function weave(T){
    if(yarns)return yarns;const n=512,canvas=document.createElement('canvas');canvas.width=canvas.height=n;const q=canvas.getContext('2d');q.fillStyle='#000';q.fillRect(0,0,n,n);
    q.lineCap='square';for(const [step,width,tone] of [[64,4,'#808080'],[256,7,'#ffffff']]){q.strokeStyle=tone;q.lineWidth=width;for(let k=-n;k<=2*n;k+=step){q.beginPath();q.moveTo(k,-2);q.lineTo(k+n/2,n+2);q.stroke();q.beginPath();q.moveTo(k,-2);q.lineTo(k-n/2,n+2);q.stroke();}}
    yarns=new T.CanvasTexture(canvas);yarns.wrapS=yarns.wrapT=T.RepeatWrapping;yarns.anisotropy=8;yarns.repeat.set(13.5,31);yarns.userData.sharedGraphics=true;return yarns;
  }
  const paints=new Map(),PAINT=[768,1792];
  /* One picture for each size: the sail spread out flat, the mast along the
     left edge and the foot at the bottom. What is painted thinly is clear film. */
  function sailPaint(T,C){
    const key=C.S.toFixed(1);if(paints.has(key))return paints.get(key);
    const canvas=document.createElement('canvas');[canvas.width,canvas.height]=PAINT;
    const q=canvas.getContext('2d'),[W,H]=PAINT,X=d=>d/(1.03*C.B)*W,Y=y=>H-y/(1.01*C.L)*H,mx=W/(1.03*C.B),my=H/(1.01*C.L);
    const at=(r,s)=>{const [d,y]=C.spot(r,s);return [X(d),Y(y)];},path=list=>{q.beginPath();list.forEach(([x,y],i)=>i?q.lineTo(x,y):q.moveTo(x,y));};
    // A patch between two rows and two lines along the sail.
    const patch=(r0,r1,s0,s1,color,n=14)=>{const a=typeof s0==='function'?s0:()=>s0,b=typeof s1==='function'?s1:()=>s1;q.fillStyle=color;path([...range(r0,r1,n).map(r=>at(r,a(r))),...range(r1,r0,n).map(r=>at(r,b(r))),]);q.closePath();q.fill();};
    const row=(r,s0,s1)=>range(s0,s1,12).map(s=>at(r,s)),stroke=(list,color,width)=>{path(list);q.strokeStyle=color;q.lineWidth=width*mx;q.lineJoin='round';q.stroke();};
    q.clearRect(0,0,W,H);q.fillStyle='rgba(186,206,210,.13)';q.fillRect(0,0,W,H);
    const b=C.battens,n=b.length,up=n===5?3:n-3,top=b[up+1],high=b[up],low=b[up-1],s0=r=>C.sleeve(r)/C.leech(r)[0];
    // Orange in the head, petrol under it, and petrol again round the foot.
    patch(top,1.0,0,1.02,'rgba(246,116,14,.95)');patch(high,top,0,1.02,'rgba(246,116,14,.93)');
    patch(low,high,r=>mix(.92,.40,(r-low)/(high-low)),1.02,'rgba(10,76,90,.88)');
    patch(high,top,r=>mix(.42,.80,(r-high)/(top-high)),1.02,'rgba(10,76,90,.90)');
    patch(0,b[0],0,1.02,'rgba(10,76,90,.88)');patch(b[0],CLEW,r=>mix(.70,.90,(r-b[0])/(CLEW-b[0])),1.02,'rgba(10,76,90,.88)');
    patch(b[0]-.030,b[0],0,1.02,'rgba(246,116,14,.94)');
    // The word stands in the clear panels and reads from the port side.
    const mid=(b[2]+b[1])/2,[wx,wy]=at(mid+.01,.60);q.save();q.translate(wx,wy);q.rotate(-.05);q.textAlign='center';q.textBaseline='middle';q.fillStyle='rgba(12,62,72,.93)';q.font=`italic 900 ${.36*my*(C.L/4.95)}px "Helvetica Neue",Arial,sans-serif`;q.scale(mx/my*.92,1);q.fillText('TACK',0,0);q.restore();
    // Edges: a tape along leech and foot, patches in the corners.
    stroke(range(0,1,60).map(r=>at(r,.985)),'rgba(12,38,44,.96)',.034);stroke(row(0,0,1),'rgba(12,38,44,.96)',.05);
    const corner=(r,s,size,color)=>{const [x,y]=at(r,s);q.fillStyle=color;q.save();q.translate(x,y);q.scale(mx,my);q.beginPath();q.arc(0,0,size,0,7);q.fill();q.restore();};
    corner(CLEW,1,.20,'rgba(12,38,44,.93)');corner(CLEW,1,.13,ORANGE);corner(CLEW,.978,.030,'#c9cfd0');corner(CLEW,.978,.017,'#101415');corner(0,1,.10,'rgba(12,38,44,.93)');
    // Seams, and the pockets the battens lie in.
    for(const r of b){stroke(row(r,0,1),'rgba(12,38,44,.95)',.040);stroke(row(r,s0(r),1),'rgba(40,58,62,.95)',.026);}
    for(let i=1;i<n;i++){const r=(b[i-1]+b[i])/2;stroke(row(r,.86,1),'rgba(12,38,44,.85)',.018);}
    stroke(range(b[0],high,20).map(r=>at(r,mix(s0(r)+.20,s0(r)+.30,r))),'rgba(12,38,44,.35)',.006);
    // The size by the foot.
    const [lx,ly]=at(b[1]+(b[2]-b[1])*.30,.80);q.save();q.translate(lx,ly);q.scale(mx,my);q.textAlign='center';q.textBaseline='middle';q.fillStyle='rgba(232,236,230,.94)';q.font='italic 800 .15px "Helvetica Neue",Arial,sans-serif';q.scale(1,1);q.fillText(C.S.toFixed(1),0,0);q.restore();
    // The sleeve round the mast: petrol, warm towards the head.
    patch(0,1,0,r=>s0(r)+.004,PETROL,40);patch(b[2]+.02,1,0,r=>s0(r)*clamp((r-b[2]-.02)/.22,0,1),ORANGE,40);patch(0,.05,0,s0,BLACK);
    stroke(range(0,1,50).map(r=>at(r,s0(r))),'rgba(9,24,28,1)',.014);
    // A tensioner at the end of every batten, a cam where the lower ones meet
    // the mast, and the grommet the downhaul pulls on.
    const mark=(r,s,draw)=>{const [x,y]=at(r,s);q.save();q.translate(x,y);q.scale(mx,my);draw();q.restore();};
    const oval=(x,y,rx,ry,color)=>{q.fillStyle=color;q.beginPath();q.ellipse(x,y,rx,ry,0,0,7);q.fill();};
    for(const r of b){mark(r,.975,()=>{oval(-.010,0,.042,.026,'#101517');oval(.004,0,.012,.012,'#c9cfd0');oval(-.028,0,.008,.008,ORANGE);});}
    for(const r of b.slice(0,4))mark(r,s0(r),()=>{oval(0,0,.040,.034,'#0b0e0f');oval(.008,0,.017,.020,'#4a555a');oval(.012,0,.006,.008,'#c9cfd0');});
    mark(.012,s0(.012)*.55,()=>{oval(0,0,.030,.030,'#c9cfd0');oval(0,0,.015,.015,'#101415');});
    // Plain colour for battens and fittings, outside the sail.
    q.fillStyle='#101517';q.fillRect(W-60,0,60,60);q.fillStyle=ORANGE;q.fillRect(W-60,60,60,60);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.userData.sharedGraphics=true;paints.set(key,map);return map;
  }
  function filmMaterial(T){
    const film=new T.MeshStandardMaterial({transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,roughness:.26,envMapIntensity:.42,alphaMap:weave(T)});
    // Threads close the film where they lie. A film seen along its surface hides
    // more, its gloss is as bright as on glass, and the sun shines through it.
    film.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader
      .replace('#include <alphamap_fragment>','float yarn=texture2D(alphaMap,vAlphaMapUv).g,solid=smoothstep(.35,.9,diffuseColor.a);diffuseColor.a=mix(diffuseColor.a,max(diffuseColor.a,mix(.42,.95,solid)),yarn);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*mix(.26,.62,solid),yarn);')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS>0
          reflectedLight.directDiffuse+=max(0.,-dot(normal,directionalLights[0].direction))*directionalLights[0].color*BRDF_Lambert(material.diffuseColor)*.60;
        #endif`)
      .replace('#include <opaque_fragment>','float slant=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.);diffuseColor.a=mix(diffuseColor.a,.85,slant*.6);outgoingLight=totalDiffuse*mix(1.,1.38,solid)+totalSpecular*mix(1.5,.28,solid);\n#include <opaque_fragment>');};
    film.customProgramCacheKey=()=>'windsurf-film';return film;
  }

  const COLS=14,SLEEVE=[1,.62,.30,.11,0,.11,.30,.62,1],SIDE=[1,1,1,1,0,-1,-1,-1,-1],RIBS=11;
  /* The cloth: film, the sleeve round the mast and the battens. Everything that
     does not change is worked out once for each size. */
  class Sail{
    constructor(scene,parent,mats){
      const T=this.T=scene.T;this.parent=parent;this.mats=mats;this.film=new T.Mesh(new T.BufferGeometry(),mats.film);this.skin=new T.Mesh(new T.BufferGeometry(),mats.skin);
      this.film.name='windsurf-film';this.skin.name='windsurf-sleeve';this.film.renderOrder=5;this.film.castShadow=this.skin.castShadow=true;this.film.customDepthMaterial=mats.shade;
      this.film.frustumCulled=this.skin.frustumCulled=false;parent.add(this.film,this.skin);
    }
    set(S){
      const T=this.T,C=this.C=cut(S),R=C.rows,m=R.length,n=C.battens.length,ns=SLEEVE.length;this.m=m;
      const F=a=>new Float32Array(a),uvOf=(d,y)=>[d/(1.03*C.B),y/(1.01*C.L)];
      Object.assign(this,{d:F(m*COLS),y:F(m*COLS),sd:F(m*ns),sy:F(m*ns),sh:F(m*ns),bd:F(n*RIBS),by:F(n*RIBS),chord:F(m),draft:F(m),fall:F(m),near:new Uint8Array(m),part:F(m)});
      this.pose=F(n);this.speed=F(n);this.fresh=true;
      const uv=F(m*COLS*2),index=[],uv2=[],index2=[];
      for(let i=0;i<m;i++){
        const r=R[i],c=this.chord[i]=C.leech(r)[0],y=C.luffY(r),w=Math.min(C.sleeve(r),c*.8);this.draft[i]=draftAt(y/C.L)*c;this.fall[i]=clamp((y-1.2)/(C.L-1.2),0,1)**1.35;
        // Which battens the row lies between.
        let b=0;while(b<n-2&&r>C.battens[b+1])b++;this.near[i]=b;this.part[i]=clamp((r-C.battens[b])/(C.battens[b+1]-C.battens[b]),0,1);
        for(let j=0;j<COLS;j++){const s=mix(w/c,1,(j/(COLS-1))**1.08),[d,h]=C.spot(r,s),k=i*COLS+j;this.d[k]=d;this.y[k]=h;uv.set(uvOf(d,h),k*2);if(i&&j){const a=k-COLS-1;index.push(a,a+1,k-1,k-1,a+1,k);}}
        const front=mix(.047,.026,y/C.L),thick=mix(.052,.022,y/C.L);
        for(let j=0;j<ns;j++){const u=SLEEVE[j],k=i*ns+j,d=u*(w+front)-front,h=C.spot(r,clamp(d/c,0,1))[1];this.sd[k]=d;this.sy[k]=h;this.sh[k]=SIDE[j]*thick*2.6*Math.sqrt(u)*(1-u);uv2.push(...uvOf(Math.max(.004,d),h));
          // The sleeve is open in front where the boom is clamped to the mast.
          if(i&&j){const last=R[i-1],gap=last>=.171&&r<=.2621&&j>2&&j<7,a=k-ns-1;if(!gap)index2.push(a,k-1,a+1,a+1,k-1,k);
            else if(j===6)index2.push(a-3,k-4,a+1,a+1,k-4,k);}}
      }
      const base=m*ns,black=[1-30/PAINT[0],1-30/PAINT[1]];
      for(let b=0;b<n;b++){const r=C.battens[b],c=C.leech(r)[0],w=C.sleeve(r);for(let j=0;j<RIBS;j++){const [d,h]=C.spot(r,mix(w*.80/c,.995,j/(RIBS-1)));this.bd[b*RIBS+j]=d;this.by[b*RIBS+j]=h;
        for(let e=0;e<4;e++){uv2.push(...black);if(j){const q=base+(b*RIBS+j)*4,p=q-4,f=(e+1)%4;index2.push(p+e,p+f,q+e,q+e,p+f,q+f);}}}}
      for(const mesh of [this.film,this.skin])mesh.geometry.dispose();
      const make=(count,uvs,list)=>{const g=new T.BufferGeometry(),p=new T.BufferAttribute(F(count*3),3),v=new T.BufferAttribute(F(count*3),3);p.setUsage(T.DynamicDrawUsage);v.setUsage(T.DynamicDrawUsage);g.setAttribute('position',p);g.setAttribute('normal',v);g.setAttribute('uv',new T.BufferAttribute(uvs instanceof Float32Array?uvs:new Float32Array(uvs),2));g.setIndex(list);return g;};
      this.film.geometry=make(m*COLS,uv,index);this.skin.geometry=make(base+n*RIBS*4,uv2,index2);
      const map=sailPaint(T,C);if(this.mats.film.map!==map){this.mats.film.map=this.mats.skin.map=this.mats.shade.map=map;for(const key of ['film','skin','shade'])this.mats[key].needsUpdate=true;}
    }
    /* The battens hold the shape. When the wind goes round to the other side they
       hang on a moment and then snap over, from the head and down. */
    follow(belly,dt){
      const n=this.pose.length;for(let b=0;b<n;b++){
        if(this.fresh||!(dt>0)){if(this.fresh||Math.sign(belly)===Math.sign(this.pose[b])||!belly)this.pose[b]=belly;this.speed[b]=0;continue;}
        const hold=.10+.55*(1-b/(n-1)),was=this.pose[b],stuck=was*belly<0&&Math.abs(belly)<hold||belly===0&&Math.abs(was)>.02,to=stuck?Math.sign(was)*Math.max(.30,Math.abs(belly)*.5)*(Math.abs(was)>.2?1:Math.abs(was)/.2):belly;
        for(let k=0;k<2;k++){const h=dt/2;this.speed[b]+=((to-this.pose[b])*900-this.speed[b]*34)*h;this.pose[b]+=this.speed[b]*h;}
        this.pose[b]=clamp(this.pose[b],-1.25,1.25);
      }
      this.fresh=false;
    }
    update(rig,time,dt){
      const {C,m,d,y,sd,sy,sh,chord,draft,fall,near,part,pose}=this,ns=SLEEVE.length,wet=clamp(rig.wet||0,0,1),luff=clamp(rig.luff||0,0,1),turn=(4+18*clamp(rig.open||0,0,1))*Math.PI/180;
      this.follow(clamp(rig.belly||0,-1,1)*(1-wet),Math.min(dt,.05));
      const fp=this.film.geometry.attributes.position.array,fn=this.film.geometry.attributes.normal.array,sp=this.skin.geometry.attributes.position.array,sn=this.skin.geometry.attributes.normal.array;
      const bend=C.bend,beat=time*(9+5*luff),shake=.004+.010*clamp(rig.open||0,0,1);
      // How far the cloth stands out from the flat sail, s of the way aft.
      const out=(i,b,s,h)=>{const c=chord[i],lee=clamp(b*1.6,-1,1);return b*draft[i]*camber(s)+lee*Math.sin(turn*fall[i])*s*c
        +luff*c*s*(.022+.050*s)*(Math.sin(8.5*s-beat+h*1.7)+.45*Math.sin(15*s-beat*1.7+h*3.1))+shake*s**6*Math.sin(time*34+h*8)*(1-wet)+wet*.028*Math.sin(2.1*s*c+time*1.3+h*1.6)*s;};
      for(let i=0;i<m;i++){
        const b=mix(pose[near[i]],pose[near[i]+1],part[i]),c=chord[i],a=turn*fall[i]*Math.min(1,Math.abs(b)*1.6),short=1-Math.cos(a);
        for(let j=0;j<COLS;j++){const k=i*COLS+j,q=k*3,s=d[k]/c;fp[q]=bend(y[k])-d[k]*(1-short);fp[q+1]=y[k];fp[q+2]=out(i,b,s,y[k]);}
        for(let j=0;j<ns;j++){const k=i*ns+j,q=k*3,s=Math.max(0,sd[k]/c);sp[q]=bend(sy[k])-sd[k]*(1-short);sp[q+1]=sy[k];sp[q+2]=out(i,b,s,sy[k])+sh[k]*(1-.55*wet);}
      }
      this.normals(fp,fn,COLS,m);this.normals(sp,sn,ns,m);
      // The battens lie on the film: four sides, two of them edges.
      const base=m*ns,n=pose.length;let row=0;
      for(let b=0;b<n;b++){while(row<m-1&&C.rows[row]<C.battens[b]-1e-6)row++;
        const c=chord[row],a=turn*fall[row]*Math.min(1,Math.abs(pose[b])*1.6),short=1-Math.cos(a);
        for(let j=0;j<RIBS;j++){const k=b*RIBS+j,D=this.bd[k],h=this.by[k],x=bend(h)-D*(1-short),z=out(row,pose[b],D/c,h),q=(base+k*4)*3,t=mix(.0075,.0045,j/(RIBS-1));
          sp[q]=x;sp[q+1]=h+.0095;sp[q+2]=z;sp[q+3]=x;sp[q+4]=h;sp[q+5]=z+t;sp[q+6]=x;sp[q+7]=h-.0095;sp[q+8]=z;sp[q+9]=x;sp[q+10]=h;sp[q+11]=z-t;
          sn[q]=0;sn[q+1]=1;sn[q+2]=0;sn[q+3]=0;sn[q+4]=0;sn[q+5]=1;sn[q+6]=0;sn[q+7]=-1;sn[q+8]=0;sn[q+9]=0;sn[q+10]=0;sn[q+11]=-1;}}
      for(const mesh of [this.film,this.skin]){mesh.geometry.attributes.position.needsUpdate=mesh.geometry.attributes.normal.needsUpdate=true;}
    }
    // Normals from the neighbours in the net.
    normals(p,n,cols,rows){
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const k=i*cols+j,a=(j?k-1:k)*3,b=(j<cols-1?k+1:k)*3,c=(i?k-cols:k)*3,e=(i<rows-1?k+cols:k)*3;
        const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[e]-p[c],vy=p[e+1]-p[c+1],vz=p[e+2]-p[c+2];
        let x=vy*uz-vz*uy,y=vz*ux-vx*uz,z=vx*uy-vy*ux;const l=Math.hypot(x,y,z)||1;n[k*3]=x/l;n[k*3+1]=y/l;n[k*3+2]=z/l;}
    }
  }

  // A tube along a curve, in one piece. `r` may change on the way.
  function hose(kit,points,r,color,sides=8){
    const T=kit.T,position=[],normal=[],index=[],wide=typeof r==='function'?r:()=>r;
    frames(T,points).forEach((f,i)=>{const R=wide(i/(points.length-1));for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2,n=f.side.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.lift,Math.sin(a));position.push(f.p.x+n.x*R,f.p.y+n.y*R,f.p.z+n.z*R);normal.push(n.x,n.y,n.z);
      if(i&&j){const b=i*(sides+1)+j,c=b-sides-1;index.push(c-1,c,b-1,c,b,b-1);}}});
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index);kit.add(g,color);
  }
  // How far aft on the boom the harness lines sit. The physics hangs him there.
  const LINES=global.SailingBoard?.HANG.aft??.355;
  // Mast, boom and ropes: stiff, and built again only for another sail.
  function spars(T,C){
    const kit=new global.SailingBoatDetails.Kit(T),{B,L,bend}=C,mast=range(.02,1,18).map(t=>[bend(t*L),t*L,0]);
    hose(kit,mast,t=>mix(.0235,.0125,t),CARBON,10);
    kit.ball(mast.at(-1)[0],L,0,.021,.020,.021,BLACK,8);
    // The foot extension: a cup over the joint, an alloy tube with its row of
    // holes and a collar with a pin, then the downhaul through its two pulleys.
    const wheel=(X,Y,Z,r,rx=Math.PI/2)=>{kit.place(new T.CylinderGeometry(r,r,.006,10),STEEL,X,Y,Z,rx);kit.place(new T.CylinderGeometry(r*.38,r*.38,.008,6),BLACK,X,Y,Z,rx);};
    kit.drum(0,.038,0,.030,.020,BLACK,.028,14);kit.drum(0,.092,0,.0252,.090,'#9aa4a8',.0252,14);
    for(const Y of [.062,.077,.092,.107])for(const s of [-1,1])kit.rod([0,Y,s*.0245],[0,Y,s*.0262],.0044,BLACK,5);
    kit.drum(0,.139,0,.0305,.018,BLACK,.0285,14);kit.rod([0,.139,.028],[0,.139,.044],.0055,ORANGE,8);
    // The lower block on the extension and the upper one at the tack.
    soft(kit,-.040,.070,0,.034,.030,.040,BLACK,{r:.012,seg:3});for(const s of [-1,1])wheel(-.050,.070,s*.0085,.0125);
    soft(kit,-.048,.148,0,.030,.018,.034,'#3a4246',{r:.008,seg:3});for(const s of [-1,1])wheel(-.050,.135,s*.0085,.010);
    for(const z of [-.012,-.004,.004,.012])kit.rod([-.052,.072,z],[-.051,.135,z*.8],.0024,PALE,5);
    // The cleat with its two jaws, and the tail of the rope through it.
    soft(kit,.032,.062,0,.018,.030,.030,BLACK,{r:.007,seg:3});for(const s of [-1,1])soft(kit,.043,.066,s*.008,.010,.022,.007,'#3a4246',{r:.003,seg:3});
    pipe(kit,[[-.048,.060,.014],[-.012,.047,.036],[.030,.050,.022],[.044,.066,0],[.047,.090,-.004],[.040,.062,-.022],[.030,.040,-.016]],.0024,PALE,{sides:4,round:.012,steps:2,caps:false});
    // The boom: a grip of foam forward, bare tube aft.
    const end=B+.05;
    for(const side of [-1,1]){const at=d=>[-d,boomY(d),side*boomHalf(B,d)],line=(a,b,n)=>range(a,b,n).map(at);
      hose(kit,[at(0),...line(.02,.12,3),...line(.17,end*.60,12)],.0158,'#1b2022',9);hose(kit,line(end*.59,end,12),.0138,'#3a4246',9);hose(kit,line(end*.585,end*.605,2),.0174,ORANGE,9);
      for(const d of [.125,end*.575])hose(kit,line(d-.009,d+.009,2),t=>t===.5?.0188:.0172,'#3a4246',10);
      for(const k of [.66,.70,.74,.78]){const q=at(end*k);kit.rod([q[0],q[1]+.013,q[2]],[q[0],q[1]+.0148,q[2]],.0040,STEEL,6);}
      // The straps that hold the harness lines, with a buckle under the tube.
      for(const o of [-.075,.075]){const d=LINES*B+o,q=at(d);hose(kit,line(d-.020,d+.020,4),t=>.0166+.0038*Math.sin(Math.PI*t)**.5,BLACK,9);
        soft(kit,q[0],q[1]-.018,q[2],.026,.016,.016,'#2b3236',{r:.006,seg:3});}}
    // Front: a rounded head that joins the two tubes before the mast, the clamp
    // with its bolt and the lever that locks it.
    const f=bend(HEIGHT),z0=boomHalf(B,0),y0=boomY(0);
    pipe(kit,[[0,y0,-z0],[f+.052,HEIGHT,-z0*.9],[f+.068,HEIGHT,0],[f+.052,HEIGHT,z0*.9],[0,y0,z0]],.0182,BLACK,{sides:9,round:.035,steps:3,caps:false});
    loft(kit,[[-.056,.024,.022],[-.049,.035,.029],[-.034,.044,.038],[-.014,.048,.041],[.014,.048,.041],[.034,.044,.038],[.049,.035,.029],[.056,.024,.022]].map(([h,a,b])=>({x:f-.006,y:HEIGHT+h,a,b,p:2.6})),BLACK,{sides:18});
    soft(kit,f+.050,HEIGHT+.004,.032,.018,.082,.024,ORANGE,{r:.008,rz:-.12,seg:3});
    kit.rod([f+.038,HEIGHT-.030,.018],[f+.038,HEIGHT-.030,.046],.0065,STEEL,8);
    // Back: the tail piece with its pulleys and cleats, and the outhaul to the
    // ring in the clew.
    const e=boomY(end),za=boomHalf(B,end);soft(kit,-end+.01,e,0,.070,.032,.092,BLACK,{r:.015,seg:3});
    for(const s of [-1,1]){kit.ball(-end,e,s*za,.019,.018,.018,BLACK,6);wheel(-end+.046,e,s*.022,.012,0);
      soft(kit,-end+.008,e+.021,s*.028,.028,.012,.014,'#3a4246',{r:.005,seg:3});
      kit.rod([-end+.046,e,s*.022],[-C.clew*.985,C.clewY,s*.004],.0030,ORANGE,5);
      pipe(kit,[[-end+.046,e,s*.034],[-end+.022,e+.026,s*.030],[-end-.002,e+.028,s*.026],[-end-.030,e-.010,s*.022]],.0028,ORANGE,{sides:4,round:.012,steps:2,caps:false});}
    // The uphaul: a thick line with knots, from the clamp to the foot.
    const rope=[...range(0,1,14).map(t=>[f+.066+.016*Math.sin(t*Math.PI)+.004*t,mix(HEIGHT-.035,.17,t),.012*Math.sin(t*7)]),[.055,.115,.008],[.030,.080,.004]];
    hose(kit,rope,.0072,ORANGE,6);for(const i of [3,6,9,12])kit.ball(...rope[i],.013,.015,.013,'#c9641a',7);
    return kit;
  }

  /* The harness lines: a loop on each side of the boom. The one the sailor is
     hooked to runs straight to the hook, the other hangs in the air. */
  const HEAD=[.055,1.36,0],HEEL=[.05,.13,0];
  class Lines{
    constructor(scene,parent){
      const T=scene.T,index=[];this.STEPS=12;this.AROUND=5;const stride=this.AROUND,count=3*(this.STEPS+1)*stride;
      for(let k=0;k<3;k++)for(let i=0;i<this.STEPS;i++)for(let j=0;j<stride;j++){const a=(k*(this.STEPS+1)+i)*stride+j,b=a+stride,c=(k*(this.STEPS+1)+i)*stride+(j+1)%stride,d=c+stride;index.push(a,b,c,c,b,d);}
      const g=new T.BufferGeometry();for(const name of ['position','normal'])g.setAttribute(name,new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage));g.setIndex(index);
      const pale=new T.Color('#d8dcd6'),warm=new T.Color(ORANGE);g.setAttribute('color',new T.BufferAttribute(new Float32Array(Array.from({length:count},(_,i)=>(i<count*2/3?pale:warm).toArray()).flat()),3));
      this.mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.75,envMapIntensity:.25}));this.mesh.name='windsurf-lines';this.mesh.castShadow=true;this.mesh.frustumCulled=false;parent.add(this.mesh);
      this.p=[0,1,2].map(()=>new Float32Array(39));this.tight=[0,0];this.a=new T.Vector3();this.b=new T.Vector3();this.c=new T.Vector3();
    }
    // `down`, `hook` and `haul` are in the frame of the rig. `haul` is where the
    // hands hold the rope while the rig is pulled up; without it there is none.
    update(B,down,hook,hooked,haul,dt){
      const N=this.STEPS,g=this.mesh.geometry,pos=g.attributes.position.array,nor=g.attributes.normal.array,near=hook&&hooked?Math.sign(hook.z)||1:0;
      for(let k=0;k<3;k++){
        const p=this.p[k];if(k===2)this.pull(p,down,haul);else this.loop(p,k,B,down,hook,near,dt);
        const {a,b,c}=this;b.set(0,.2,1);
        for(let i=0;i<=N;i++){const i0=Math.max(0,i-1)*3,i1=Math.min(N,i+1)*3;a.set(p[i1]-p[i0],p[i1+1]-p[i0+1],p[i1+2]-p[i0+2]).normalize();b.addScaledVector(a,-a.dot(b)).normalize();c.crossVectors(a,b);
          for(let j=0;j<this.AROUND;j++){const e=j/this.AROUND*Math.PI*2,q=((k*(N+1)+i)*this.AROUND+j)*3,cs=Math.cos(e),sn=Math.sin(e),x=b.x*cs+c.x*sn,y=b.y*cs+c.y*sn,z=b.z*cs+c.z*sn,w=k===2?.0075:.0048;nor[q]=x;nor[q+1]=y;nor[q+2]=z;pos[q]=p[i*3]+x*w;pos[q+1]=p[i*3+1]+y*w;pos[q+2]=p[i*3+2]+z*w;}}
      }
      g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true;
    }
    // From the head of the boom to the hands, and slack from there to the foot of
    // the mast, where its other end is made fast.
    pull(p,down,haul){
      const N=this.STEPS,grip=5;
      const spare=haul?clamp(2-Math.hypot(haul.x-HEAD[0],haul.y-HEAD[1],haul.z-HEAD[2])-Math.hypot(haul.x-HEEL[0],haul.y-HEEL[1],haul.z-HEEL[2]),0,1):0;
      for(let i=0;i<=N;i++){const u=Math.min(1,i/grip),v=Math.max(0,i-grip)/(N-grip);for(let q=0;q<3;q++){const axis='xyz'[q],from=HEAD[q];p[i*3+q]=haul?mix(mix(from,haul[axis],u),HEEL[q],v)+down[axis]*(.02*4*u*(1-u)+(.06+.34*spare)*4*v*(1-v)):from;}}
    }
    loop(p,k,B,down,hook,near,dt){
      const N=this.STEPS,mid=LINES*B,side=k?-1:1,want=near===side?1:0;
      this.tight[k]+=(want-this.tight[k])*(dt>0?1-Math.exp(-dt/.09):1);const t=this.tight[k];
      const d0=mid-.075,d1=mid+.075,z0=side*boomHalf(B,d0),z1=side*boomHalf(B,d1),y0=boomY(d0)-.012,y1=boomY(d1)-.012;
      for(let i=0;i<=N;i++){const u=i/N,v=1-Math.abs(2*u-1),sag=4*u*(1-u),lx=mix(-d0,-d1,u),ly=mix(y0,y1,u),lz=mix(z0,z1,u);
        let x=lx+down.x*.33*sag**.62,y=ly+down.y*.33*sag**.62,z=lz+down.z*.33*sag**.62;
        if(t>.001&&hook){const w=Math.min(1,v*1.04),ex=u<.5?-d0:-d1,ey=u<.5?y0:y1,ez=u<.5?z0:z1;x=mix(x,mix(ex,hook.x,w),t);y=mix(y,mix(ey,hook.y,w),t);z=mix(z,mix(ez,hook.z,w),t);}
        p[i*3]=x;p[i*3+1]=y;p[i*3+2]=z;}
    }
  }

  /* ---- The sailor ------------------------------------------------------ */
  const HOOK=[0,.075,.150];
  let rubber;
  // Legs in the upper half of the picture and arms in the lower; the outside of
  // the limb lies along both edges.
  function suitPaint(T){
    if(rubber)return rubber;const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;const q=canvas.getContext('2d');q.fillStyle='#1b2023';q.fillRect(0,0,256,512);
    for(const [y0,h,joint] of [[0,256,.545],[256,256,.56]]){
      // A smoother panel on the inside, pads over the joint, and cuffs.
      q.fillStyle='#14181a';q.fillRect(70,y0,116,h);q.fillStyle='#30383b';q.beginPath();q.ellipse(y0?192:64,y0+h*joint,30,h*.085,0,0,7);q.fill();q.beginPath();q.ellipse(y0?64:192,y0+h*joint,30,h*.085,0,0,7);q.fill();
      q.fillStyle='#2c3336';q.fillRect(0,y0+h*.955,256,h*.045);
      q.fillStyle=ORANGE;for(const x of [0,247])q.fillRect(x,y0+(y0?h*.10:h*.12),9,h*.80);q.fillStyle='#0c0f10';for(const x of [13,241])q.fillRect(x,y0,2,h);}
    rubber=new T.CanvasTexture(canvas);rubber.colorSpace=T.SRGBColorSpace;rubber.wrapS=T.RepeatWrapping;rubber.channel=1;rubber.anisotropy=4;rubber.userData.sharedGraphics=true;return rubber;
  }
  /* A black wetsuit with a warm seam, a slim vest, a harness round the waist and
     a helmet for the shared figure. Only this one person is changed. */
  function dress(T,person){
    const Kit=global.SailingBoatDetails.Kit,kit=new Kit(T),ring=(y,a,b,z=0,p=2.3)=>({y,a,b,z,p});
    const suit='#1b2023';
    loft(kit,[ring(-.60,.140,.100),ring(-.44,.150,.106),ring(-.18,.150,.104,.004),ring(.0,.158,.110,.006),ring(.10,.166,.112,.006)],suit,{sides:18,cap:false});
    // The vest: thin foam in panels, with the seam between them.
    loft(kit,[ring(-.10,.150,.106,.004),ring(-.10,.170,.124,.006,2.5),ring(.08,.178,.130,.008,2.5),ring(.24,.190,.128,.006,2.5),ring(.36,.182,.110,.002),ring(.44,.150,.094),ring(.49,.095,.076),ring(.49,.080,.066)],'#1d4f59',{sides:20,cap:false});
    loft(kit,[ring(.075,.1755,.1275,.008,2.5),ring(.075,.1815,.1335,.008,2.5),ring(.105,.1825,.1335,.008,2.5),ring(.105,.1765,.1275,.008,2.5)],ORANGE,{sides:20,cap:false});
    loft(kit,[ring(.42,.100,.080),ring(.52,.074,.071),ring(.60,.066,.067),ring(.625,.063,.064),ring(.625,.055,.056)],suit,{sides:14,cap:false});
    kit.box(0,.21,.137,.010,.44,.006,'#0d1011');
    person.torso.geometry=kit.build(null).geometry;person.torso.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,envMapIntensity:.28,side:T.DoubleSide});
    for(const part of person.vestDetails)part.count=0;
    // Arms and legs: smooth black rubber with a warm line down the outside. The
    // tubes are closed at shoulder and hip, where the shared ones are open.
    const old=person.rig.mesh.geometry,own=person.rig.mesh.geometry=old.clone(),p=own.attributes.position,around=13,tube=p.count/4,list=Array.from(own.index.array),uv=new Float32Array(p.count*2);own.userData={};
    for(let k=0;k<4;k++)for(let j=1;j<around-2;j++)list.push(k*tube,k*tube+j+1,k*tube+j);
    for(let i=0;i<p.count;i++){const leg=i<p.count/2,x=p.getX(i),drop=(leg?0:.45)-p.getY(i);uv[i*2]=(i%tube%around)/12+(x<0?.5:0);uv[i*2+1]=1-(leg?0:.5)-.5*clamp((drop+.10)/(leg?1.05:.75),0,1);}
    own.setIndex(list);own.setAttribute('uv1',new T.BufferAttribute(uv,2));
    const cloth=person.rig.mesh.material;cloth.map=suitPaint(T);cloth.color.set('#ffffff');cloth.roughness=.62;cloth.envMapIntensity=.32;cloth.needsUpdate=true;
    for(const foot of person.feet){foot.material.color.set('#1b2022');foot.material.side=T.DoubleSide;}
    // The harness: a broad belt, the bar across the front, and the hook.
    const belt=new Kit(T);loft(belt,[ring(-.055,.150,.104,.002),ring(-.045,.166,.120,.002,2.5),ring(.100,.170,.122,.003,2.5),ring(.112,.152,.106,.003)],'#22282a',{sides:20,cap:false});
    loft(belt,[ring(.018,.166,.1185,.002,2.5),ring(.018,.1705,.1235,.002,2.5),ring(.050,.1715,.1240,.002,2.5),ring(.050,.167,.119,.002,2.5)],ORANGE,{sides:20,cap:false});
    belt.box(0,.030,.128,.215,.050,.012,STEEL);belt.rod([0,.030,.134],[0,.045,.162],.0060,STEEL,6);belt.rod([0,.045,.162],[0,.085,.158],.0060,STEEL,6);
    person.belt.geometry=belt.build(null).geometry;person.belt.scale.set(1,1,1);person.belt.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.70,envMapIntensity:.35,side:T.DoubleSide});
    // The helmet: a round shell down over the ears, with a warm band.
    const shell=new Kit(T),n=22,rows=10,position=[],index=[];
    for(let i=0;i<=rows;i++)for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,front=Math.max(0,Math.sin(a)),ear=Math.abs(Math.cos(a))**3,back=Math.max(0,-Math.sin(a)),low=1.42+.42*ear+.34*back-.12*front,t=.015+i/rows*low,e=Math.sin(Math.min(t,1.57))*(t>1.57?1-.10*(t-1.57):1);position.push(-Math.cos(a)*e*.101,-.012+Math.cos(t)*.118,Math.sin(a)*e*.122-.006);}
    for(let i=0;i<rows;i++)for(let j=0;j<n;j++){const b=i*(n+1)+j,d=b+n+1;index.push(b,d,b+1,b+1,d,d+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();shell.add(g,PALE);
    const band=range(-1.35,1.45,16).map(t=>[-.026,.026].map(x=>[x,-.012+Math.cos(t)*.1205*(1-(x/.101)**2*.40),Math.sin(t)*.1246-.006]));for(let i=0;i<band.length-1;i++)shell.quad(band[i][0],band[i+1][0],band[i+1][1],band[i][1],ORANGE);
    for(const s of [-1,1])shell.rod([s*.088,-.060,.012],[s*.045,-.125,.052],.0042,BLACK,4);
    person.cap.geometry=shell.build(null).geometry;person.cap.scale.set(1,1,1);person.cap.material=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.40,clearcoat:.5,envMapIntensity:.5,side:T.DoubleSide});
    person.brim.visible=false;
    // The shared hands are drawn for a grip from below. Seen from above, the
    // thumbs belong on the other side.
    person.hands.forEach((hand,i)=>{hand.scale.x=i?1:-1;});
  }

  /* ---- All of it ------------------------------------------------------- */
  const REST={tilt:0,rake:.05,sheet:.35,belly:.8,open:.2,luff:0,wet:0,hooked:0};
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit;
    const mats={board:new T.MeshStandardMaterial({map:boardSkin(T),roughness:.62,envMapIntensity:.45}),carbon:new T.MeshPhysicalMaterial({vertexColors:true,roughness:.34,clearcoat:.7,clearcoatRoughness:.12,envMapIntensity:.55}),
      spars:new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.10,envMapIntensity:.45}),film:filmMaterial(T),skin:new T.MeshStandardMaterial({roughness:.58,envMapIntensity:.35,side:T.DoubleSide}),shade:new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,alphaTest:.55,side:T.DoubleSide})};
    const board=scene.mesh(boardShape(T),mats.board,scene.hull);board.name='windsurf-board';board.castShadow=board.receiveShadow=true;
    scene.deckMaterial=mats.board;scene.hullMesh=board;scene.laserHullSurfaces=[board];
    const blades=scene.rudder=new T.Group(),a=new Kit(T),b=new Kit(T);fin(a);foilGear(b);const finMesh=a.build(mats.carbon),foil=b.build(mats.carbon);finMesh.name='windsurf-fin';foil.name='windsurf-foil';foil.visible=false;blades.add(finMesh,foil);scene.hull.add(blades);
    const rig=new T.Group();rig.position.set(...FOOT);rig.name='windsurf-rig';scene.hull.add(rig);
    const sail=new Sail(scene,rig,mats),lines=new Lines(scene,rig);
    // The sailor is the same figure that sails the other boats.
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;if(person.cap)dress(T,person);
    const effects=global.TackFastWater&&new global.TackFastWater(scene);
    const f=scene.craft={mats,effects,rig,sail,lines,person,fin:finMesh,foil,spars:null,size:0,time:null,top:1.5,basis:new T.Matrix4(),v:Array.from({length:11},()=>new T.Vector3()),turn:new T.Quaternion(),grips:()=>[],
      setSail:S=>setSail(scene,S),detach:()=>{mats.shade.dispose();effects?.dispose();}};
    scene.boatRoot.userData.ferry=f;setSail(scene,8);
  }
  function setSail(scene,S){
    const f=scene.craft,T=scene.T;S=clamp(S||8,4,9);if(f.size===S)return;f.size=S;f.sail.set(S);
    if(f.spars){f.rig.remove(f.spars);f.spars.geometry.dispose();}
    f.spars=spars(T,f.sail.C).build(f.mats.spars);f.spars.name='windsurf-spars';f.rig.add(f.spars);f.dirty=true;
  }
  // Straps, joint, track and screws, into the shared kits.
  function fittings(kit,metal,scene){
    const T=scene.T,[x,y]=FOOT,deck=deckAt(x,0);
    for(const [X,Z,turn] of STRAPS)for(const side of [1,-1])strap(kit,metal,X,side*Z,side*turn);
    // The track for the mast foot with round ends, the plate that slides in it,
    // and the joint: a waisted tendon of rubber between two collars.
    const slot=(a,b,y0,y1,color)=>loft(kit,[{x:.14,y:y0,a,b,p:5},{x:.14,y:y1,a,b,p:5}],color,{sides:24});
    slot(.172,.022,deck-.006,deck+.0025,'#20272a');slot(.152,.006,deck+.002,deck+.0034,'#050607');
    for(const s of [-1,1])metal.drum(.14+s*.158,deck+.004,0,.006,.003,STEEL,.005,8);
    soft(metal,x,deck+.007,0,.108,.012,.064,STEEL,{r:.02,seg:3});
    for(const s of [-1,1])metal.drum(x+s*.038,deck+.015,0,.007,.004,'#5d676b',.006,8);
    kit.drum(x,deck+.016,0,.033,.010,BLACK,.030,16);
    const low=deck+.020,top=y+.026,ring=(t,a)=>({x,y:mix(low,top,t),a,b:a});
    loft(kit,[ring(0,.026),ring(.10,.026),ring(.10,.020),ring(.30,.0145),ring(.52,.0128),ring(.74,.0145),ring(.90,.020),ring(.90,.026),ring(1,.026)],'#2b3032',{sides:16});
    kit.rod([x+.022,low+.003,0],[x+.040,low+.003,0],.0065,ORANGE,8);
    // The box the fin and the foil are screwed into.
    soft(kit,FIN,bottomY(FIN)+.001,0,.215,.012,.052,'#0c1012',{r:.02,seg:3});
    metal.drum(.52,deckAt(.52,.0)+.001,0,.011,.005,STEEL,.011,10);for(const d of [-.035,.035]){const Y=deckAt(FIN+d,0);kit.drum(FIN+d,Y+.001,0,.0145,.004,'#0e1112',.0135,12);metal.drum(FIN+d,Y+.004,0,.009,.005,STEEL,.008,8);metal.drum(FIN+d,Y+.0072,0,.0038,.0016,'#3b4448',.0038,6);}
    return {vane:false};
  }
  // The frame of the rig from its three angles.
  function stand(f,rig){
    const [up,base,side,chord,out]=f.v,st=Math.sin(rig.tilt||0),ct=Math.cos(rig.tilt||0),sr=Math.sin(rig.rake||0),cr=Math.cos(rig.rake||0),cs=Math.cos(rig.sheet||0),ss=Math.sin(rig.sheet||0);
    up.set(-sr,cr*ct,cr*st);base.set(-1,0,0).addScaledVector(up,-sr).normalize();side.crossVectors(up,base);if(side.z<0&&Math.abs(rig.tilt||0)<1.5)side.negate();
    chord.copy(base).multiplyScalar(-cs).addScaledVector(side,-ss);out.copy(base).multiplyScalar(-ss).addScaledVector(side,cs);
    f.rig.quaternion.setFromRotationMatrix(f.basis.makeBasis(chord,up,out));f.rig.updateMatrix();
  }
  /* Both hands lie over the boom, palms down, with the tube in the crook of the
     fingers. The joints come from the physics; what is left between hand and
     boom is taken up in the elbow. */
  const CROOK=[.031,.026];
  function hold(f,joints){
    const B=f.sail.C.B,[,,,,,v,along,way,palm]=f.v,back=f.turn.copy(f.rig.quaternion).invert(),joint=global.SailingBoats.jointBetween;
    for(let i=0;i<2;i++){
      const h=joints.hands[i],s=joints.shoulders[i],e=joints.elbows[i];v.set(h.x-FOOT[0],h.y-FOOT[1],h.z-FOOT[2]).applyQuaternion(back);const d=clamp(-v.x,.06,B),side=v.z<0?-1:1,y=boomY(d),z=side*boomHalf(B,d);
      if(Math.hypot(v.x+d,v.y-y,v.z-z)>.17)continue;
      along.set(-1,-.11,side*(boomHalf(B,d+.04)-boomHalf(B,d-.04))/.08).normalize().applyQuaternion(f.rig.quaternion);v.set(-d,y,z).applyQuaternion(f.rig.quaternion);v.x+=FOOT[0];v.y+=FOOT[1];v.z+=FOOT[2];
      const bend=P3(e.x-(s.x+h.x)/2,e.y-(s.y+h.y)/2,e.z-(s.z+h.z)/2);let elbow=e,hand=h;
      for(let k=0;k<3;k++){
        way.set(hand.x-elbow.x,hand.y-elbow.y,hand.z-elbow.z);way.addScaledVector(along,-way.dot(along)*.999).normalize();palm.crossVectors(along,way).normalize();if(palm.y>0){along.negate();palm.negate();}
        hand=P3(v.x-way.x*CROOK[0]-palm.x*CROOK[1],v.y-way.y*CROOK[0]-palm.y*CROOK[1],v.z-way.z*CROOK[0]-palm.z*CROOK[1]);elbow=joint(s,hand,.32,.31,bend);
      }
      if(Math.hypot(hand.x-s.x,hand.y-s.y,hand.z-s.z)>.640)continue;
      joints.hands[i]=hand;joints.elbows[i]=elbow;joints.knuckles[i]=P3(along.x,along.y,along.z);
    }
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},rig=m.rig||REST;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    // The sea is left out inside a shape with a square edge, and this board has a
    // round rail and a lifted nose. It is closed, so that shape may be the smaller.
    if(!scene.isRemoteActor&&scene.waterUniforms){const box=scene.waterUniforms.hullBounds.value;box.x=TAIL+.03;box.y=NOSE-.10;box.w=.024;}
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;if(f.time!=null&&(s.time<f.time||s.time-f.time>=.5))f.sail.fresh=true;f.time=s.time;
    if(m.sail)setSail(scene,m.sail);
    f.fin.visible=!m.foil;f.foil.visible=!!m.foil;stand(f,rig);f.sail.update(rig,s.time||0,dt);f.effects?.update(scene,s,dt,env);
    // Another player's sailor comes without joints. They follow from the rig.
    const j=s.crewJoints||(m.rig&&m.rider?global.SailingBoats.crewPoseAt(s):null),back=f.turn,down=f.v[9],hook=f.v[10];
    if(j){
      const joints={...j,hands:[...j.hands],elbows:[...j.elbows],knuckles:j.knuckles?[...j.knuckles]:[]};hold(f,joints);
      scene.posePerson(f.person,joints);const p=f.person;p.glasses.visible=false;
      for(let i=0;i<2;i++)if(j.footYaw)p.feet[i].rotation.y=j.footYaw[i];
      // Seen from the board, the camera stands where the head is.
      const inside=!scene.isRemoteActor&&scene.cameraMode===2;p.head.visible=p.cap.visible=!inside;
      hook.set(...HOOK).applyQuaternion(p.belt.quaternion).add(p.belt.position);
    }
    back.copy(f.rig.quaternion).invert();if(j){hook.x-=FOOT[0];hook.y-=FOOT[1];hook.z-=FOOT[2];hook.applyQuaternion(back);}
    // In light air he pulls the rig up by its rope, taut from the boom to his hands.
    let haul=null;
    if(j?.haul)haul=f.v[8].set(j.haul.x-FOOT[0],j.haul.y-FOOT[1],j.haul.z-FOOT[2]).applyQuaternion(back);
    // Straight down, as it is in the frame of the rig.
    down.set(0,-1,0).applyAxisAngle(f.v[5].set(0,0,1),-(s.pitch||0)).applyAxisAngle(f.v[5].set(1,0,0),-(s.heel||0)).applyQuaternion(back);
    f.lines.update(f.sail.C.B,down,j?hook:null,(rig.hooked||0)>.5,haul,dt);
  }
  global.TackWindsurf={build,update,fittings,RIG};
  Object.assign(global.TackBoatViews??={},{windsurfer:global.TackWindsurf});
})(globalThis);
