/* Close-up detail of the true-size harbours on High and Ultra: sills, lintels
 * and door steps, gutters and downpipes, coping, wales and tyres along the
 * quays, round bollards, rails, fenders and lines on the moored boats, and
 * the small parts of the parked cars.
 * Geometry only, in squares of ground that are built when the player first
 * comes near and hidden again behind him. x east, z south, y up. Metres. */
(function(g){
 'use strict';
 const PI=Math.PI,hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
 // Side of a square, and how far from the player a square is still drawn,
 // measured to its middle.
 const SIDE=32,REACH=62;
 // Openings painted on each texture cell, in its 128 pixels:
 // left, top, width, height.
 const WINDOWS={1:[[39,27,50,68]],21:[[37,31,54,62]],9:[[36,21,56,78]],11:[[73,13,42,46]],12:[[37,29,54,54]],22:[[21,19,38,90],[71,19,38,90]]};
 const DOORS={2:[38,26,52,102],24:[36,24,56,104],13:[22,24,84,104],3:[38,24,52,84]};
 const STONE='#cfc9bb',FRAME='#efece2',ZINC='#737a7d',TIMBER='#6e5c45',IRON='#26292b',TYRE='#1b1c1e',ROPE='#d6ccb0',STEEL='#c3c8ca';

 // A slab standing proud of a wall. `p(t,h,out)` is a point on the wall.
 function slab(out,p,t0,t1,h0,h1,deep,color){
  const q=(t,h,o)=>p(t,h,o);
  out.face([q(t0,h0,deep),q(t1,h0,deep),q(t1,h1,deep),q(t0,h1,deep)],color);
  out.face([q(t0,h1,deep),q(t1,h1,deep),q(t1,h1,0),q(t0,h1,0)],color);
  out.face([q(t0,h0,0),q(t1,h0,0),q(t1,h0,deep),q(t0,h0,deep)],color);
  out.face([q(t0,h0,0),q(t0,h0,deep),q(t0,h1,deep),q(t0,h1,0)],color);
  out.face([q(t1,h0,deep),q(t1,h0,0),q(t1,h1,0),q(t1,h1,deep)],color);
 }
 function opening(out,{from,to,top,cell},seed){
  const dx=to[0]-from[0],dz=to[2]-from[2],width=Math.hypot(dx,dz)||1,floor=from[1],storey=top-floor;
  const nx=-dz/width,nz=dx/width,p=(t,h,o)=>[from[0]+dx*t+nx*o,h,from[2]+dz*t+nz*o];
  const t=x=>x/128,h=y=>top-storey*Math.max(0,Math.min(1,(y/128-.02)/.96));
  for(const [x,y,w,hh] of WINDOWS[cell]||[]){
   const l=t(x),r=t(x+w),high=h(y),low=h(y+hh),lip=.05/width;
   slab(out,p,l-lip*2,r+lip*2,low-.08,low,.11,STONE);
   slab(out,p,l-lip,r+lip,high,high+.09,.07,cell===9||cell===22?STONE:FRAME);
   slab(out,p,l-lip,l,low,high,.05,FRAME);slab(out,p,r,r+lip,low,high,.05,FRAME);
   // A few windows stand with flowers on the sill.
   if(hash(seed+x)<.12&&low-floor<1.6){
    slab(out,p,l,r,low,low+.13,.14,'#7b4a38');
    for(let k=0;k<4;k++)slab(out,p,l+(r-l)*(k+.1)/4,l+(r-l)*(k+.85)/4,low+.13,low+.2+.07*hash(seed+k),.12,k%2?'#4f7a3c':hash(seed)<.5?'#b8403a':'#d9b9c4');
   }
  }
  const door=DOORS[cell];
  if(door){
   const [x,y,w]=door,l=t(x),r=t(x+w),high=h(y),lip=.07/width;
   slab(out,p,l-lip*3,r+lip*3,high+.02,high+.13,.3,cell===3?TIMBER:'#8d9093');
   slab(out,p,l-lip,l,floor,high,.07,FRAME);slab(out,p,r,r+lip,floor,high,.07,FRAME);
   if(cell!==3){
    slab(out,p,l-lip*2,r+lip*2,floor-.14,floor+.03,.42,'#9b968b');
    slab(out,p,l+(r-l)*.72,l+(r-l)*.8,floor+.98,floor+1.06,.09,'#c8a85a');
   }
  }
 }
 function roof(out,r,seed){
  const {x,y,at,w,d,angle,top,base,rise,over,drop,tone}=r,a=w/2,b=d/2,eave=top-drop;
  if(r.roof===4)return;
  for(const v of [-1,1]){
   out.spar(at(-a-over,v*(b+over+.06),eave-.02),at(a+over,v*(b+over+.06),eave-.02),.13,ZINC);
   out.spar(at(-a-over,v*(b+over-.03),eave-.14),at(a+over,v*(b+over-.03),eave-.14),.11,FRAME);
   // A downpipe at one end of each gutter, bent in under the eaves.
   const u=(hash(seed+v)<.5?-1:1)*(a-.16);
   out.spar(at(u,v*(b+over),eave-.08),at(u,v*(b+.07),eave-.45),.07,ZINC);
   out.spar(at(u,v*(b+.07),eave-.45),at(u,v*(b+.07),base+.35),.08,ZINC);
  }
  // Ridge tiles, along the shorter ridge of a half-hipped roof.
  const ridge=w-2*(r.hip||0),n=Math.max(1,Math.round(ridge/1.1));
  for(let i=0;i<n;i++){
   const u=-ridge/2+ridge*i/n,s=u+ridge/n-.04;
   out.spar(at(u,0,top+rise+.02+.015*(i%2)),at(s,0,top+rise+.02+.015*(i%2)),.19,tone);
  }
 }
 // Eight sides round an upright.
 function post(out,x,z,low,high,r,color,lid=r){
  const ring=(q,h)=>Array.from({length:8},(_,i)=>[x+q*Math.cos(-i*PI/4),h,z+q*Math.sin(-i*PI/4)]);
  const a=ring(r,low),b=ring(lid,high);
  for(let i=0;i<8;i++){const j=(i+1)%8;out.face([a[j],a[i],b[i],b[j]],color);out.face([b[j],b[i],[x,high,z]],color);}
 }
 // A tyre hung against a wall: `p(u,h,o)` is along the wall, up and out.
 function tyre(out,p,h,seed){
  const ring=(r,o)=>Array.from({length:10},(_,i)=>p(r*Math.cos(i*PI/5),h+r*Math.sin(i*PI/5),o));
  const rim=ring(.5,.3),face=ring(.44,.43),bore=ring(.2,.41),back=ring(.18,.31);
  for(let i=0;i<10;i++){
   const j=(i+1)%10;
   out.face([rim[i],rim[j],face[j],face[i]],'#2b2e31');out.face([face[i],face[j],bore[j],bore[i]],'#43474a');out.face([bore[i],bore[j],back[j],back[i]],'#101112');
  }
  for(const u of [-.22,.22])out.spar(p(u,h+.36,.4),p(u*1.15,1.55,.2),.035,IRON);
 }
 // One stretch of quay between `run` and `end` metres along a face.
 function quay(out,q,run,end,info){
  const {at,len,angle}=q,{deck,tyres,landing}=info;
  // The face of the quay is wound to show to the water; `o` is out from it.
  const p=(s,h,o)=>at(s/len,h,o);
  // The parts of a stretch from a to b that the ferry's ramp leaves standing.
  const ground=s=>{const c=p(s,0,0);return {x:c[0],y:-c[2]};};
  const beside=(a,b)=>landing?landing.open(ground(a),ground(b)).map(part=>part.map(c=>a+Math.hypot(c.x-ground(a).x,c.y-ground(a).y))):[[a,b]];
  // Coping stones with joints between them, over the plain kerb.
  for(let s=run;s<end-.3;s+=1.5){
   const e=Math.min(end,s+1.5)-.05,shade=['#c4bdac','#b9b2a1','#cbc4b3'][Math.floor(hash(s+len)*3)];
   for(const [a,b] of beside(s,e)){
    const c=p((a+b)/2,deck+.2,-.1);
    if(!g.SailingSlipway?.over(c[0],-c[2]))out.box(c[0],c[1],c[2],b-a,.07,.46,angle,shade);
   }
  }
  // A wale of heavy timber with the bolts that hold it.
  const wet=(s)=>{const c=p(s,0,.2);return !g.SailingSlipway?.over(c[0],-c[2])&&!g.TackFerryLanding?.within(c[0],-c[2]);};
  if(wet(run)&&wet(end)){
   for(const [a,b] of beside(run,end-.04))out.spar(p(a,deck-.38,.09),p(b,deck-.38,.09),.2,TIMBER);
   for(let s=run+.5;s<end;s+=2){const c=p(s,0,.2);if(!g.TackFerryLanding?.within(c[0],-c[2]))out.box(...p(s,deck-.43,.21),.09,.09,.04,angle,IRON);}
  }
  // Round tyres over the flat fenders, where Faaborg has them.
  if(tyres)for(let s=5;s<len-1;s+=5.5)if(s>=run&&s<end){
   const c=p(s,.6,.2);if(!g.TackFerryLanding?.within(c[0],-c[2]))tyre(out,(u,h,o)=>p(s+u,h,o),.625,s);
  }
 }
 // The nearest point of a quay edge to (x,z), if one is within `most` metres.
 function nearest(quays,x,z,most){
  let best=null,far=most;
  for(const q of quays){
   if(q.gone||q.skip)continue;
   const a=q.at(0,0),b=q.at(1,0),dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));
   const px=a[0]+dx*t,pz=a[2]+dz*t,d=Math.hypot(x-px,z-pz);
   if(d<far){far=d;best=[px,pz];}
  }
  return best;
 }
 function moored(out,hull,info){
  const {at,plan,length:L,B,deck,sheer,kind,seed}=hull,line=info.rim(plan,9);
  // The edge of the deck at a share of the length from amidships.
  const edge=(u,side,up=0,inset=1)=>{
   let i=1;while(i<line.length-1&&line[i][0]<u)i++;
   const [a,v,r]=line[i-1],[b,w,s]=line[i],f=Math.max(0,Math.min(1,(u-a)/(b-a||1)));
   return at(u*L,side*(v+(w-v)*f)*B*inset,deck+(r+(s-r)*f)*sheer+up);
  };
  const h=n=>hash(seed*5.3+n),wood=h(1)<.5?'#8a6238':'#5c6266';
  out.moor(hull.moored);
  for(const side of [-1,1]){
   // Rubbing strake and toe rail round the sheer.
   for(let k=0;k<10;k++){const u=-.5+k*.098,v=u+.104;out.spar(edge(u,side,.02,1.01),edge(v,side,.02,1.01),L>9?.11:.07,wood);}
   for(const u of [-.45,.33])out.spar(edge(u-.025,side,.1,.86),edge(u+.025,side,.1,.86),.055,STEEL);
  }
  // Fenders hung over the side.
  for(const side of [-1,1])for(const u of L<7.2?[-.1]:[-.24,.02,.24])if(h(u+side)<.75){
   const [x,y,z]=edge(u,side,0,1.07);
   post(out,x,z,y-.58,y-.14,.11,h(3)<.6?'#eceae4':'#27406b',.11);
   out.spar([x,y-.14,z],edge(u,side,.05,.97),.025,ROPE);
  }
  // Lines from bow and stern to the quay, where one lies close enough.
  for(const u of [.45,-.47]){
   const cleat=edge(u,1,.06,0),ashore=nearest(info.quays,cleat[0],cleat[2],4.5);
   if(!ashore)continue;
   const side=(ashore[0]-cleat[0])*(at(0,1,0)[0]-at(0,0,0)[0])+(ashore[1]-cleat[2])*(at(0,1,0)[2]-at(0,0,0)[2])<0?-1:1,from=edge(u,side,.06,.6);
   const to=[ashore[0],info.deck+.24,ashore[1]],sag=[(from[0]+to[0])/2,(from[1]+to[1])/2-.16,(from[2]+to[2])/2];
   out.spar(from,sag,.03,ROPE);out.spar(sag,to,.03,ROPE);
  }
  if(kind===1&&L<7.2){
   // The head of the outboard. These hulls are decked or covered over, so
   // they get no thwarts or loose oars.
   out.spar(at(-.5*L-.14,0,.4),at(-.5*L-.14,0,.82),.3,'#1f2224',.75);out.spar(at(-.5*L-.1,0,.75),at(-.38*L,.04,deck+.2),.05,IRON);
   return;
  }
  // Pulpit, pushpit and the stanchions between them, on the larger boats.
  if(kind<2||kind===4){
   const stations=[-.47,-.3,-.1,.1,.28,.4];
   for(const side of [-1,1]){
    for(const u of stations)out.spar(edge(u,side,0,.93),edge(u,side,.56,.93),.035,STEEL);
    for(let k=1;k<stations.length;k++)out.spar(edge(stations[k-1],side,.56,.93),edge(stations[k],side,.56,.93),.022,STEEL);
    out.spar(edge(.4,side,.56,.93),edge(.485,side,.62,.5),.035,STEEL);
   }
   out.spar(edge(.485,-1,.62,.5),edge(.485,1,.62,.5),.035,STEEL);out.spar(edge(-.47,-1,.56,.93),edge(-.47,1,.56,.93),.035,STEEL);
  }else{
   // A working boat has a solid rail on posts.
   for(const side of [-1,1])for(let k=0;k<8;k++){
    const u=-.46+k*.11;out.spar(edge(u,side,0,.95),edge(u,side,.75,.95),.09,wood);out.spar(edge(u,side,.75,.95),edge(u+.11,side,.75,.95),.09,wood);
   }
  }
  // Anchor on the bow and a hatch on the foredeck.
  const [x,y,z]=edge(.36,1,0,0),bearing=Math.atan2(at(0,0,0)[2]-at(1,0,0)[2],at(1,0,0)[0]-at(0,0,0)[0]);
  out.box(x,y,z,.55,.08,.55,bearing,'#4a5459');
  out.spar(edge(.44,1,.08,0),edge(.515,1,.06,0),.07,ZINC);
 }

 // A parked car: mirrors, window posts, door gaps and handles, wheel arches and
 // spokes, number plates, grille and wipers. `u` forward, `v` to the side.
 function parked(out,{x,h,y,a,colour,seed}){
  const c=Math.cos(a),s=Math.sin(a),at=(u,v,z)=>[x+u*c-v*s,h+z,-(y+u*s+v*c)],DARK='#15171a',TRIM='#2a2d30';
  for(const v of [-1,1]){
   out.spar(at(.86,v*.82,.92),at(.84,v*.94,.98),.05,TRIM);
   out.box(...at(.82,v*.99,.93),.13,.13,.2,a,colour);
   for(const [u0,w0,u1,w1,size] of [[1.02,.765,.3,.625,.08],[-.45,.775,-.45,.648,.09],[-1.85,.782,-1.43,.672,.13]])out.spar(at(u0,v*w0,.9),at(u1,v*w1,1.425),size,colour);
   out.spar(at(1.02,v*.765,.905),at(-1.85,v*.782,.905),.035,TRIM);
   for(const u of [.94,-.45,-1.5])out.spar(at(u,v*.87,.5),at(u,v*.812,.92),.018,DARK);
   for(const u of [-.22,-1.27])out.box(...at(u,v*.84,.76),.17,.035,.045,a,TRIM);
   out.spar(at(.9,v*.875,.42),at(-.9,v*.875,.42),.09,TRIM);
   for(const u of [-1.32,1.32]){
    const arch=k=>at(u+.4*Math.cos(k*PI/6),v*.885,.32+.4*Math.sin(k*PI/6));
    for(let k=0;k<6;k++)out.spar(arch(k),arch(k+1),.07,TRIM);
    for(let k=0;k<5;k++){const t=k*PI*.4+seed;out.spar(at(u,v*.9,.32),at(u+.17*Math.cos(t),v*.9,.32+.17*Math.sin(t)),.032,TRIM);}
    out.box(...at(u,v*.895,.29),.07,.03,.06,a,'#cfd2d4');
   }
  }
  // Yellow-white plates front and back, a grille under the bonnet, wipers.
  for(const [u,z,k] of [[2.135,.3,1],[-2.15,.58,-1]]){
   out.face([[-k,0],[k,0],[k,.12],[-k,.12]].map(([v,w])=>at(u,v*.27,z+w)),'#e8e8e2');
   out.face([[-k,.03],[k,.03],[k,.09],[-k,.09]].map(([v,w])=>at(u+.006*k,v*.2,z+w)),'#3a3d40');
  }
  for(const z of [.47,.52,.57])out.spar(at(2.12-(z-.46)*.8+.015,-.3,z),at(2.12-(z-.46)*.8+.015,.3,z),.022,DARK);
  for(const v of [-.12,.42])out.spar(at(.99,v,.93),at(.78,v-.42,1.085),.018,DARK);
  out.spar(at(-1.2,0,1.47),at(-1.42,0,1.62),.025,DARK);
 }
 // Everything sorted into squares of ground, each built on first need.
 function plan(data){
  const squares=new Map();
  const put=(x,z,make)=>{
   const i=Math.floor(x/SIDE),j=Math.floor(z/SIDE),key=i+','+j;
   let square=squares.get(key);
   if(!square)squares.set(key,square={x:(i+.5)*SIDE,y:-(j+.5)*SIDE,jobs:[],mesh:null});
   square.jobs.push(make);
  };
  data.openings.forEach((o,i)=>put(o.from[0],o.from[2],out=>opening(out,o,i)));
  data.roofs.forEach((r,i)=>put(r.x,-r.y,out=>roof(out,r,i)));
  for(const q of data.quays){
   if(q.skip||q.bank&&q.len<.5)continue;
   for(let run=0;run<q.len;run+=12){
    const end=Math.min(q.len,run+12),c=q.at((run+end)/2/q.len,0);
    put(c[0],c[2],out=>quay(out,q,run,end,data));
   }
  }
  for(const m of data.bollards)put(m.x,-m.y,out=>{
   post(out,m.x,-m.y,m.height-.34,m.height+.1,.25,IRON,.21);post(out,m.x,-m.y,m.height+.1,m.height+.2,.33,IRON,.28);
  });
  for(const b of data.boats)put(b.moored[0],b.moored[1],out=>moored(out,b,data));
  for(const c of data.cars||[])put(c.x,-c.y,out=>parked(out,c));
  return {
   // Shows the squares within reach of (x,y) and builds those still missing.
   show(group,x,y,on){
    for(const square of squares.values()){
     const near=on&&Math.hypot(square.x-x,square.y-y)<REACH;
     if(near&&!square.mesh){
      const out=data.writer();for(const job of square.jobs)job(out);
      square.mesh=out.mesh(data.material,'Nærdetaljer');group.add(square.mesh);
     }
     if(square.mesh)square.mesh.visible=near;
    }
   },
   squares
  };
 }
 g.TackHarbourClose={plan,SIDE,REACH};
})(typeof globalThis!=='undefined'?globalThis:this);
